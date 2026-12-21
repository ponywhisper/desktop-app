import type { AppSettings, ExplanationRequest, ExplanationResult } from '../../shared/contracts'
import { conversationLanguages, normalizeConversationLanguage } from '../../shared/conversation-languages'
import type { AnthropicMessagesProfile, GeminiGenerateContentProfile, ModelsCatalog, OpenAiResponsesProfile } from '../config/load-config'
import { loadKeys, resolveAnthropicMessagesProfile, resolveGeminiGenerateContentProfile, resolveOpenAiResponsesProfile } from '../config/load-config'
import type { LocalSession, SessionStore } from '../storage/session-store'
import type { SessionAnswerHistory } from './session-answer-history'
import { ExplanationServiceError, providerErrorCode } from './explanation-error'

const WORD_PATTERN = /[\p{L}\p{N}]+/gu
const MAX_TRANSCRIPT_CHARACTERS = 20_000

export async function explainSelection(input: { request: ExplanationRequest; settings: AppSettings; catalog: ModelsCatalog | undefined; configDirectory: string; session?: LocalSession; sessionStore?: SessionStore; answerHistory?: SessionAnswerHistory }): Promise<ExplanationResult> {
  const words = getWords(input.request.transcriptText)
  const anchorIndex = findAnchorIndex(words, input.request.anchor, input.request.wordIndex)
  if (anchorIndex === -1) throw new ExplanationServiceError('ai.selectionMissing', 'Selected word was not found in the transcript window.')
  const anchor = words[anchorIndex]
  const lower = Math.max(0, anchorIndex - input.settings.contextWordsBefore)
  const upper = Math.min(words.length, anchorIndex + input.settings.contextWordsAfter + 1)
  const context = words.slice(lower, upper).join(' ')
  const previousAnswers = input.answerHistory?.recent(input.settings.previousAnswersCount) ?? (input.session && input.sessionStore ? input.sessionStore.loadRecentGptAnswers(input.session.id, input.settings.previousAnswersCount) : [])
  const answer = await requestAnswer(createBriefPrompt(anchor, context, previousAnswers, input.settings), input.settings, input.catalog, input.configDirectory, input.settings.briefMaxOutputTokens)
  const result = { anchor, context, answer }
  if (input.session && input.sessionStore) input.sessionStore.saveGptAnswer({ sessionId: input.session.id, ...result })
  input.answerHistory?.add(answer)
  return result
}

export async function explainDetailed(input: { answer: string; settings: AppSettings; catalog: ModelsCatalog | undefined; configDirectory: string; session?: LocalSession; sessionStore?: SessionStore; answerHistory?: SessionAnswerHistory }): Promise<ExplanationResult> {
  const answer = input.answer.trim()
  if (!answer) throw new ExplanationServiceError('ai.noBriefAnswer', 'A brief explanation is required before requesting details.')
  const detailed = limitSentences(
    await requestAnswer(createDetailedPrompt(answer, input.settings), input.settings, input.catalog, input.configDirectory, input.settings.detailedMaxOutputTokens),
    input.settings.detailedMaxSentences
  )
  const result = { anchor: 'Подробнее', context: answer, answer: detailed }
  if (input.session && input.sessionStore) input.sessionStore.saveGptAnswer({ sessionId: input.session.id, ...result })
  input.answerHistory?.add(detailed)
  return result
}

function getWords(text: string): string[] {
  if (text.length > MAX_TRANSCRIPT_CHARACTERS) throw new ExplanationServiceError('ai.transcriptTooLarge', 'Transcript window exceeds the configured explanation limit.')
  return text.match(WORD_PATTERN) ?? []
}

/** STT may finalize an adjacent token between click and IPC delivery. Prefer the intended nearby occurrence. */
function findAnchorIndex(words: string[], requestedAnchor: string, requestedIndex: number): number {
  const normalizedAnchor = normalizeWord(requestedAnchor)
  if (!normalizedAnchor) return -1
  if (normalizeWord(words[requestedIndex] ?? '') === normalizedAnchor) return requestedIndex

  const searchRadius = 12
  for (let distance = 1; distance <= searchRadius; distance += 1) {
    const before = requestedIndex - distance
    const after = requestedIndex + distance
    if (normalizeWord(words[before] ?? '') === normalizedAnchor) return before
    if (normalizeWord(words[after] ?? '') === normalizedAnchor) return after
  }

  return -1
}

function normalizeWord(word: string): string { return word.normalize('NFC').toLocaleLowerCase() }

/** Enforces the user-facing detailed-answer limit after a model response. */
function limitSentences(text: string, maximum: number): string {
  const segments = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)]
  return segments.slice(0, Math.max(1, maximum)).map(({ segment }) => segment.trim()).filter(Boolean).join(' ')
}

async function requestAnswer(prompt: string, settings: AppSettings, catalog: ModelsCatalog | undefined, configDirectory: string, maxOutputTokens: number): Promise<string> {
  const openAiProfile = resolveOpenAiResponsesProfile(catalog, settings)
  if (openAiProfile) return requestOpenAiAnswer(openAiProfile, prompt, configDirectory, maxOutputTokens)
  const geminiProfile = resolveGeminiGenerateContentProfile(catalog, settings)
  if (geminiProfile) return requestGeminiAnswer(geminiProfile, prompt, configDirectory, maxOutputTokens)
  const anthropicProfile = resolveAnthropicMessagesProfile(catalog, settings)
  if (anthropicProfile) return requestAnthropicAnswer(anthropicProfile, prompt, configDirectory, maxOutputTokens)
  throw new ExplanationServiceError('ai.modelUnavailable', 'Selected explanation model is not supported.')
}

async function requestOpenAiAnswer(profile: OpenAiResponsesProfile, prompt: string, configDirectory: string, maxOutputTokens: number): Promise<string> {
  const key = loadKeys(configDirectory)[profile.keyRef]
  if (!key) throw new ExplanationServiceError('ai.configuration', `Missing ${profile.keyRef} in config/keys.json.`)
  const response = await fetch(profile.endpoint, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(responseBody(profile, prompt, maxOutputTokens)) })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new ExplanationServiceError(providerErrorCode(response.status), `OpenAI returned HTTP ${response.status}.`)
  const answer = extractOutput(payload)
  if (!answer) throw emptyOpenAiResponseError(payload)
  return answer.trim()
}

async function requestGeminiAnswer(profile: GeminiGenerateContentProfile, prompt: string, configDirectory: string, maxOutputTokens: number): Promise<string> {
  const key = loadKeys(configDirectory)[profile.keyRef]
  if (!key) throw new ExplanationServiceError('ai.configuration', `Missing ${profile.keyRef} in config/keys.json.`)
  const response = await fetch(profile.endpoint, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens,
        thinkingConfig: { thinkingLevel: profile.thinkingLevel }
      }
    })
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new ExplanationServiceError(providerErrorCode(response.status), `Gemini returned HTTP ${response.status}.`)
  const answer = extractGeminiOutput(payload)
  if (!answer) throw emptyGeminiResponseError(payload)
  return answer.trim()
}

async function requestAnthropicAnswer(profile: AnthropicMessagesProfile, prompt: string, configDirectory: string, maxOutputTokens: number): Promise<string> {
  const key = loadKeys(configDirectory)[profile.keyRef]
  if (!key) throw new ExplanationServiceError('ai.configuration', `Missing ${profile.keyRef} in config/keys.json.`)
  const response = await fetch(profile.endpoint, {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: profile.apiModel,
      max_tokens: maxOutputTokens,
      thinking: { type: profile.thinking },
      output_config: { effort: profile.effort },
      messages: [{ role: 'user', content: prompt }]
    })
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new ExplanationServiceError(providerErrorCode(response.status), `Anthropic returned HTTP ${response.status}.`)
  const answer = extractAnthropicOutput(payload)
  if (!answer) throw emptyAnthropicResponseError(payload)
  return answer.trim()
}

function responseBody(profile: OpenAiResponsesProfile, prompt: string, maxOutputTokens: number): Record<string, unknown> {
  return { model: profile.apiModel, store: false, reasoning: { effort: profile.reasoningEffort }, max_output_tokens: maxOutputTokens, input: prompt, text: { verbosity: profile.verbosity }, ...(profile.serviceTier ? { service_tier: profile.serviceTier } : {}) }
}
function extractOutput(payload: unknown): string | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.output)) return undefined
  for (const item of payload.output) if (isRecord(item) && Array.isArray(item.content)) for (const part of item.content) if (isRecord(part) && part.type === 'output_text' && typeof part.text === 'string') return part.text
  return undefined
}
function extractGeminiOutput(payload: unknown): string | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) return undefined
  for (const candidate of payload.candidates) {
    if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) continue
    const text = candidate.content.parts.flatMap((part) => isRecord(part) && part.thought !== true && typeof part.text === 'string' ? [part.text] : []).join('')
    if (text) return text
  }
  return undefined
}
function extractAnthropicOutput(payload: unknown): string | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.content)) return undefined
  const text = payload.content.flatMap((part) => isRecord(part) && part.type === 'text' && typeof part.text === 'string' ? [part.text] : []).join('')
  return text || undefined
}
function emptyOpenAiResponseError(payload: unknown): ExplanationServiceError {
  if (!isRecord(payload)) return new ExplanationServiceError('ai.unavailable', 'OpenAI returned no explanation text.')
  const incompleteDetails = payload.incomplete_details
  const reason = isRecord(incompleteDetails) ? incompleteDetails.reason : undefined
  if (payload.status === 'incomplete' && reason === 'max_output_tokens') {
    return new ExplanationServiceError('ai.outputLimit', 'OpenAI exhausted max output tokens before producing explanation text.')
  }
  return new ExplanationServiceError('ai.unavailable', 'OpenAI completed without explanation text.')
}
function emptyGeminiResponseError(payload: unknown): ExplanationServiceError {
  if (!isRecord(payload)) return new ExplanationServiceError('ai.unavailable', 'Gemini returned no explanation text.')
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : []
  const finishReason = candidates.find(isRecord)?.finishReason
  if (finishReason === 'MAX_TOKENS') return new ExplanationServiceError('ai.outputLimit', 'Gemini exhausted max output tokens before producing explanation text.')
  return new ExplanationServiceError('ai.unavailable', 'Gemini completed without explanation text.')
}
function emptyAnthropicResponseError(payload: unknown): ExplanationServiceError {
  if (isRecord(payload) && payload.stop_reason === 'max_tokens') {
    return new ExplanationServiceError('ai.outputLimit', 'Anthropic exhausted max output tokens before producing explanation text.')
  }
  return new ExplanationServiceError('ai.unavailable', 'Anthropic completed without explanation text.')
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function createBriefPrompt(anchor: string, context: string, previousAnswers: string[], settings: AppSettings): string {
  const previous = previousAnswers.length ? previousAnswers.map((answer) => `- ${answer}`).join('\n') : '(none)'
  const plain = settings.briefStyle === 'plain' ? 'Explain in plain, everyday language. Define any unavoidable technical term immediately.' : ''
  return `The user selected the term «${anchor}» in a meeting transcript. Explain that term; if nearby words form a complete term, explain the complete term instead.\nNearby transcript: «${context}»\nTopic: ${settings.topic} (use only when helpful). Reply only in ${conversationLanguages[normalizeConversationLanguage(settings.conversationLanguage)].english}, in at most ${settings.briefMaxSentences} concise sentence(s), with at most ${settings.maxWordsPerSentence} words per sentence.\n${plain}\nWrite only the explanation: do not mention this request, its fields, or these instructions. No headings, lists, or JSON.\n\nEarlier explanations, only to avoid needless repetition:\n${previous}`
}
export function createDetailedPrompt(answer: string, settings: AppSettings): string {
  const plain = settings.detailedStyle === 'plain' ? 'Use plain, everyday language. Define any unavoidable technical term immediately and avoid unnecessary jargon.' : ''
  return `The following short explanation is already known to the reader:\n«${answer}»\n\nBased on this explanation, identify the main term, name, or thesis and provide a deeper, more detailed explanation of it without repeating the text above. Be concise and avoid filler.\n\nReply only in ${conversationLanguages[normalizeConversationLanguage(settings.conversationLanguage)].english}. Use at most ${settings.detailedMaxSentences} concise sentences, with at most ${settings.maxWordsPerSentence} words per sentence. Organize them into paragraphs only when it improves readability. Omit introductions, conclusions, repetition, and unnecessary background.\n\n${plain}\n\nWrite only the explanation: do not mention this request or its instructions. No headings, lists, or JSON.`
}
