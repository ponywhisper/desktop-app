import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { normalizeConversationLanguage } from '../../shared/conversation-languages'
import { join } from 'node:path'
import type { ApiKeyProvider, AppSettings, PcmEncoding, PcmFormat } from '../../shared/contracts'
import { defaultSettings } from '../../shared/defaults'

export type ModelsCatalog = {
  schemaVersion: number
  providers: Record<string, unknown>
}

export type SonioxRealtimeProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  format: PcmFormat
  keepAliveSeconds: number
  reconnect: boolean
  maxReconnectDelaySeconds: number
  idleTimeoutMs: number
  endpointDelayMs: number
}

export type OpenAiResponsesProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  reasoningEffort: string
  verbosity: string
  serviceTier?: string
}

export type GeminiGenerateContentProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  thinkingLevel: string
}

export type AnthropicMessagesProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  thinking: 'adaptive' | 'disabled'
  effort: string
}

export type OpenAiSttProfile = {
  adapter: 'openai-realtime-v1'
  endpoint: string
  apiModel: string
  keyRef: string
  format: PcmFormat
  commitAfterSilenceMs: number
  reconnect: boolean
  maxReconnectDelaySeconds: number
}

export type DeepgramRealtimeProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  format: PcmFormat
  endpointingMs: number
  reconnect: boolean
  maxReconnectDelaySeconds: number
}

export type GeminiLiveTranscribeProfile = {
  endpoint: string
  apiModel: string
  keyRef: string
  format: PcmFormat
  mode: 'VERBATIM' | 'SMART'
  startOfSpeechSensitivity: string
  endOfSpeechSensitivity: string
  prefixPaddingMs: number
  silenceDurationMs: number
  reconnect: boolean
  maxReconnectDelaySeconds: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'))
}

/**
 * Creates writable per-user configuration once, preserving it on later starts.
 * The model catalogue remains in the application bundle, while settings and
 * secrets can safely be updated after the app has been packaged.
 */
export function systemLanguageFromLocales(locales: readonly string[]): AppSettings['interfaceLanguage'] {
  for (const locale of locales) {
    if (/^ru(?:[-_]|$)/iu.test(locale)) return 'Russian'
    if (/^zh(?:$|[-_]CN(?:[-_]|$)|[-_]Hans(?:[-_]|$))/iu.test(locale)) return 'zh-CN'
    if (/^es(?:[-_]|$)/iu.test(locale)) return 'es'
    if (/^de(?:[-_]|$)/iu.test(locale)) return 'de'
    if (/^ja(?:[-_]|$)/iu.test(locale)) return 'ja'
    if (/^tr(?:[-_]|$)/iu.test(locale)) return 'tr'
    if (/^th(?:[-_]|$)/iu.test(locale)) return 'th'
    if (/^vi(?:[-_]|$)/iu.test(locale)) return 'vi'
    if (/^id(?:[-_]|$)/iu.test(locale)) return 'id'
    if (/^fr(?:[-_]|$)/iu.test(locale)) return 'fr'
    if (/^it(?:[-_]|$)/iu.test(locale)) return 'it'
    if (/^pl(?:[-_]|$)/iu.test(locale)) return 'pl'
    if (/^ro(?:[-_]|$)/iu.test(locale)) return 'ro'
    if (/^nl(?:[-_]|$)/iu.test(locale)) return 'nl'
    if (/^ko(?:[-_]|$)/iu.test(locale)) return 'ko'
    if (/^pt[-_]BR(?:[-_]|$)/iu.test(locale)) return 'pt-BR'
    if (/^en(?:[-_]|$)/iu.test(locale)) return 'English'
  }
  return 'English'
}

export function initializeUserConfiguration(sourceDirectory: string, userDirectory: string, systemLanguage: AppSettings['interfaceLanguage'] = 'English'): void {
  mkdirSync(userDirectory, { recursive: true })
  const userSettingsPath = join(userDirectory, 'settings.json')
  if (!existsSync(userSettingsPath) && existsSync(join(sourceDirectory, 'settings.json'))) {
    copyFileSync(join(sourceDirectory, 'settings.json'), userSettingsPath)
    const settings = readJson(userSettingsPath)
    if (isRecord(settings)) writeFileSync(userSettingsPath, `${JSON.stringify({ ...settings, interfaceLanguage: systemLanguage, conversationLanguage: normalizeConversationLanguage(systemLanguage) }, null, 2)}\n`, 'utf8')
  }
  const userKeysPath = join(userDirectory, 'keys.json')
  if (existsSync(userKeysPath)) return
  const sourceKeysPath = join(sourceDirectory, 'keys.json')
  const templateKeysPath = join(sourceDirectory, 'keys.example.json')
  if (existsSync(sourceKeysPath)) copyFileSync(sourceKeysPath, userKeysPath)
  else if (existsSync(templateKeysPath)) copyFileSync(templateKeysPath, userKeysPath)
  else writeFileSync(userKeysPath, '{}\n', { encoding: 'utf8', mode: 0o600 })
  chmodSync(userKeysPath, 0o600)
}

function readText(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Reads only non-secret settings. Secrets remain in keys.json for providers. */
export function loadAppSettings(configDirectory: string): AppSettings {
  const path = join(configDirectory, 'settings.json')
  if (!existsSync(path)) return defaultSettings

  const source = readJson(path)
  if (!isRecord(source) || !isRecord(source.aimodels) || !isRecord(source.aimodels.stt) || !isRecord(source.aimodels.base)) {
    throw new Error('config/settings.json has an invalid structure.')
  }

  const stt = source.aimodels.stt
  const base = source.aimodels.base
  const selectedSttModelId = readText(stt.modelId, defaultSettings.aimodels.stt.modelId)
  const selectedStt = selectedSttModelId === 'openai.gpt-transcribe'
    ? { modelId: 'openai.gpt-live-transcribe', modeId: 'default' }
    : { modelId: selectedSttModelId, modeId: readText(stt.modeId, defaultSettings.aimodels.stt.modeId) }
  return {
    onboardingCompleted: source.onboardingCompleted === true,
    interfaceLanguage: source.interfaceLanguage === 'Russian' || source.interfaceLanguage === 'zh-CN' || source.interfaceLanguage === 'es' || source.interfaceLanguage === 'pt-BR' || source.interfaceLanguage === 'de' || source.interfaceLanguage === 'ja' || source.interfaceLanguage === 'tr' || source.interfaceLanguage === 'th' || source.interfaceLanguage === 'vi' || source.interfaceLanguage === 'id' || source.interfaceLanguage === 'fr' || source.interfaceLanguage === 'it' || source.interfaceLanguage === 'pl' || source.interfaceLanguage === 'ro' || source.interfaceLanguage === 'nl' || source.interfaceLanguage === 'ko' ? source.interfaceLanguage : 'English',
    conversationLanguage: normalizeConversationLanguage(source.conversationLanguage),
    topic: readText(source.topic, defaultSettings.topic),
    briefStyle: readText(source.briefStyle, defaultSettings.briefStyle),
    detailedStyle: readText(source.detailedStyle, defaultSettings.detailedStyle),
    saveSession: typeof source.saveSession === 'boolean' ? source.saveSession : defaultSettings.saveSession,
    audioMode: source.audioMode === 'speakers' ? 'speakers' : 'headphones',
    contextWordsBefore: readNumber(source.contextWordsBefore, defaultSettings.contextWordsBefore),
    contextWordsAfter: readNumber(source.contextWordsAfter, defaultSettings.contextWordsAfter),
    previousAnswersCount: readNumber(source.previousAnswersCount, defaultSettings.previousAnswersCount),
    briefMaxSentences: readNumber(source.briefMaxSentences, defaultSettings.briefMaxSentences),
    // `detailedMaxParagraphs` used two sentences per paragraph. Retain that
    // effective limit for manually maintained configurations from older builds.
    detailedMaxSentences: Math.max(1, readNumber(
      source.detailedMaxSentences,
      Math.max(1, readNumber(source.detailedMaxParagraphs, defaultSettings.detailedMaxSentences / 2) * 2)
    )),
    maxWordsPerSentence: Math.max(1, readNumber(source.maxWordsPerSentence, defaultSettings.maxWordsPerSentence)),
    briefMaxOutputTokens: Math.max(1, readNumber(source.briefMaxOutputTokens, defaultSettings.briefMaxOutputTokens)),
    detailedMaxOutputTokens: Math.max(1, readNumber(source.detailedMaxOutputTokens, defaultSettings.detailedMaxOutputTokens)),
    sessionRetentionDays: readNumber(source.sessionRetentionDays, defaultSettings.sessionRetentionDays),
    aimodels: {
      stt: selectedStt,
      base: {
        modelId: readText(base.modelId, defaultSettings.aimodels.base.modelId),
        modeId: readText(base.modeId, defaultSettings.aimodels.base.modeId)
      }
    }
  }
}

/** Fail early if the provider catalogue was edited into invalid JSON. */
export function loadModelsCatalog(configDirectory: string): ModelsCatalog | undefined {
  const path = join(configDirectory, 'models.json')
  if (!existsSync(path)) return undefined
  const source = readJson(path)
  if (!isRecord(source) || typeof source.schemaVersion !== 'number' || !isRecord(source.providers)) {
    throw new Error('config/models.json has an invalid structure.')
  }
  return { schemaVersion: source.schemaVersion, providers: source.providers }
}

const fallbackSttFormat: PcmFormat = {
  sampleRateHz: 48_000,
  channels: 1,
  encoding: 'pcm_f32le',
  chunkMs: 20
}

/** Resolves mode overrides without leaking untyped catalog JSON into audio code. */
export function resolveSttFormat(catalog: ModelsCatalog | undefined, settings: AppSettings): PcmFormat {
  if (!catalog) return fallbackSttFormat

  const [providerId, modelId] = splitModelId(settings.aimodels.stt.modelId)
  const provider = providerId ? catalog.providers[providerId] : undefined
  if (!isRecord(provider) || !isRecord(provider.stt)) return fallbackSttFormat
  const model = provider.stt[modelId]
  if (!isRecord(model)) return fallbackSttFormat

  const modes = isRecord(model.modes) ? model.modes : {}
  const requestedMode = modes[settings.aimodels.stt.modeId]
  const defaultMode = typeof model.defaultModeId === 'string' ? modes[model.defaultModeId] : undefined
  const modeCapture = isRecord(requestedMode) && isRecord(requestedMode.capture) ? requestedMode.capture
    : isRecord(defaultMode) && isRecord(defaultMode.capture) ? defaultMode.capture
      : undefined
  const capture = modeCapture ?? (isRecord(model.capture) ? model.capture : undefined)
  if (!capture) return fallbackSttFormat

  const encoding: PcmEncoding = capture.targetEncoding === 'pcm_s16le' ? 'pcm_s16le' : 'pcm_f32le'
  const sampleRateHz = readNumber(capture.targetSampleRateHz, fallbackSttFormat.sampleRateHz)
  const chunkMs = readNumber(capture.chunkMs, fallbackSttFormat.chunkMs)
  return {
    sampleRateHz: sampleRateHz > 0 ? sampleRateHz : fallbackSttFormat.sampleRateHz,
    channels: 1,
    encoding,
    chunkMs: chunkMs > 0 ? chunkMs : fallbackSttFormat.chunkMs
  }
}

export function resolveSonioxRealtimeProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): SonioxRealtimeProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.stt.modelId)
  if (providerId !== 'soniox' || !catalog) return undefined

  const provider = catalog.providers.soniox
  if (!isRecord(provider) || !isRecord(provider.stt) || !isRecord(provider.stt[modelId])) return undefined
  const model = provider.stt[modelId]
  const streaming = isRecord(model.streaming) ? model.streaming : {}
  const endpoint = readText(model.endpoint, '')
  const apiModel = readText(model.apiModel, '')
  const keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined

  return {
    endpoint,
    apiModel,
    keyRef,
    format: resolveSttFormat(catalog, settings),
    keepAliveSeconds: Math.max(1, readNumber(streaming.keepAliveSeconds, 5)),
    reconnect: streaming.reconnect !== false,
    maxReconnectDelaySeconds: Math.max(1, readNumber(streaming.maxReconnectDelaySeconds, 8)),
    idleTimeoutMs: Math.min(20_000, Math.max(3_000, readNumber(streaming.idleTimeoutMs, 20_000))),
    endpointDelayMs: Math.min(3_000, Math.max(500, readNumber(streaming.endpointDelayMs, 900)))
  }
}

export function resolveOpenAiSttProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): OpenAiSttProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.stt.modelId)
  if (providerId !== 'openai' || !catalog) return undefined
  const provider = catalog.providers.openai
  if (!isRecord(provider) || !isRecord(provider.stt) || !isRecord(provider.stt[modelId])) return undefined
  const model = provider.stt[modelId]
  const adapter = readText(model.adapter, '')
  if (adapter !== 'openai-realtime-v1') return undefined
  const endpoint = readText(model.endpoint, '')
  const apiModel = readText(model.apiModel, '')
  const keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  const streaming = isRecord(model.streaming) ? model.streaming : {}
  return {
    adapter, endpoint, apiModel, keyRef, format: resolveSttFormat(catalog, settings),
    commitAfterSilenceMs: Math.max(200, readNumber(streaming.commitAfterSilenceMs, 800)),
    reconnect: streaming.reconnect !== false,
    maxReconnectDelaySeconds: Math.max(1, readNumber(streaming.maxReconnectDelaySeconds, 8))
  }
}

export function resolveDeepgramRealtimeProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): DeepgramRealtimeProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.stt.modelId)
  if (providerId !== 'deepgram' || !catalog) return undefined
  const provider = catalog.providers.deepgram
  if (!isRecord(provider) || !isRecord(provider.stt) || !isRecord(provider.stt[modelId])) return undefined
  const model = provider.stt[modelId]
  if (readText(model.adapter, '') !== 'deepgram-realtime-v1') return undefined
  const endpoint = readText(model.endpoint, ''), apiModel = readText(model.apiModel, ''), keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  const streaming = isRecord(model.streaming) ? model.streaming : {}
  return { endpoint, apiModel, keyRef, format: resolveSttFormat(catalog, settings), endpointingMs: Math.max(10, readNumber(streaming.endpointingMs, 400)), reconnect: streaming.reconnect !== false, maxReconnectDelaySeconds: Math.max(1, readNumber(streaming.maxReconnectDelaySeconds, 8)) }
}

/** Resolves Gemini Live Transcribe's WebSocket profile. */
export function resolveGeminiLiveTranscribeProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): GeminiLiveTranscribeProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.stt.modelId)
  if (providerId !== 'google' || !catalog) return undefined
  const provider = catalog.providers.google
  if (!isRecord(provider) || !isRecord(provider.stt) || !isRecord(provider.stt[modelId])) return undefined
  const model = provider.stt[modelId]
  if (readText(model.adapter, '') !== 'gemini-live-transcribe-v1') return undefined
  const endpoint = readText(model.endpoint, ''), apiModel = readText(model.apiModel, ''), keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  const streaming = isRecord(model.streaming) ? model.streaming : {}
  const transcript = isRecord(model.transcript) ? model.transcript : {}
  const vad = isRecord(streaming.automaticActivityDetection) ? streaming.automaticActivityDetection : {}
  return {
    endpoint,
    apiModel,
    keyRef,
    format: resolveSttFormat(catalog, settings),
    mode: readText(transcript.mode, 'VERBATIM') === 'SMART' ? 'SMART' : 'VERBATIM',
    startOfSpeechSensitivity: readText(vad.startOfSpeechSensitivity, 'START_SENSITIVITY_HIGH'),
    endOfSpeechSensitivity: readText(vad.endOfSpeechSensitivity, 'END_SENSITIVITY_HIGH'),
    prefixPaddingMs: Math.max(0, readNumber(vad.prefixPaddingMs, 200)),
    silenceDurationMs: Math.max(100, readNumber(vad.silenceDurationMs, 500)),
    reconnect: streaming.reconnect !== false,
    maxReconnectDelaySeconds: Math.max(1, readNumber(streaming.maxReconnectDelaySeconds, 8))
  }
}

/** Resolves the selected explanation model without exposing raw catalog JSON to callers. */
export function resolveOpenAiResponsesProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): OpenAiResponsesProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.base.modelId)
  if (providerId !== 'openai' || !catalog) return undefined
  const provider = catalog.providers.openai
  if (!isRecord(provider) || !isRecord(provider.base) || !isRecord(provider.base[modelId])) return undefined
  const model = provider.base[modelId]
  if (readText(model.adapter, '') !== 'openai-responses-v1') return undefined
  const modes = isRecord(model.modes) ? model.modes : {}
  const requestedMode = modes[settings.aimodels.base.modeId]
  const defaultMode = typeof model.defaultModeId === 'string' ? modes[model.defaultModeId] : undefined
  const mode = isRecord(requestedMode) ? requestedMode : isRecord(defaultMode) ? defaultMode : undefined
  const endpoint = readText(model.endpoint, '')
  const apiModel = readText(model.apiModel, '')
  const keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  return {
    endpoint,
    apiModel,
    keyRef,
    reasoningEffort: readText(mode?.reasoningEffort, 'none'),
    verbosity: readText(mode?.verbosity, 'low'),
    serviceTier: readText(mode?.serviceTier, '') || undefined
  }
}

/** Resolves the selected Gemini GenerateContent model without exposing catalog JSON. */
export function resolveGeminiGenerateContentProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): GeminiGenerateContentProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.base.modelId)
  if (providerId !== 'google' || !catalog) return undefined
  const provider = catalog.providers.google
  if (!isRecord(provider) || !isRecord(provider.base) || !isRecord(provider.base[modelId])) return undefined
  const model = provider.base[modelId]
  if (readText(model.adapter, '') !== 'gemini-generate-content-v1') return undefined
  const modes = isRecord(model.modes) ? model.modes : {}
  const requestedMode = modes[settings.aimodels.base.modeId]
  const defaultMode = typeof model.defaultModeId === 'string' ? modes[model.defaultModeId] : undefined
  const mode = isRecord(requestedMode) ? requestedMode : isRecord(defaultMode) ? defaultMode : undefined
  const endpoint = readText(model.endpoint, '')
  const apiModel = readText(model.apiModel, '')
  const keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  return {
    endpoint,
    apiModel,
    keyRef,
    thinkingLevel: readText(mode?.thinkingLevel, 'LOW')
  }
}

/** Resolves the selected Anthropic Messages model without exposing catalog JSON. */
export function resolveAnthropicMessagesProfile(catalog: ModelsCatalog | undefined, settings: AppSettings): AnthropicMessagesProfile | undefined {
  const [providerId, modelId] = splitModelId(settings.aimodels.base.modelId)
  if (providerId !== 'anthropic' || !catalog) return undefined
  const provider = catalog.providers.anthropic
  if (!isRecord(provider) || !isRecord(provider.base) || !isRecord(provider.base[modelId])) return undefined
  const model = provider.base[modelId]
  if (readText(model.adapter, '') !== 'anthropic-messages-v1') return undefined
  const modes = isRecord(model.modes) ? model.modes : {}
  const requestedMode = modes[settings.aimodels.base.modeId]
  const defaultMode = typeof model.defaultModeId === 'string' ? modes[model.defaultModeId] : undefined
  const mode = isRecord(requestedMode) ? requestedMode : isRecord(defaultMode) ? defaultMode : undefined
  const endpoint = readText(model.endpoint, '')
  const apiModel = readText(model.apiModel, '')
  const keyRef = readText(provider.keyRef, '')
  if (!endpoint || !apiModel || !keyRef) return undefined
  return {
    endpoint,
    apiModel,
    keyRef,
    thinking: readText(mode?.thinking, 'adaptive') === 'disabled' ? 'disabled' : 'adaptive',
    effort: readText(mode?.effort, 'low')
  }
}

/** Reads secrets only in Electron main. Never expose the returned object through IPC. */
export function loadKeys(configDirectory: string): Record<string, string> {
  const path = join(configDirectory, 'keys.json')
  if (!existsSync(path)) throw new Error('config/keys.json is missing.')
  const source = readJson(path)
  if (!isRecord(source)) throw new Error('config/keys.json has an invalid structure.')
  return Object.fromEntries(Object.entries(source).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0))
}

/** Lists provider-level key state without ever returning a key value. */
export function listApiKeyProviders(catalog: ModelsCatalog | undefined, configDirectory: string): ApiKeyProvider[] {
  if (!catalog) return []
  const keys = existsSync(join(configDirectory, 'keys.json')) ? loadKeys(configDirectory) : {}
  return Object.entries(catalog.providers).flatMap(([id, provider]) => {
    if (!isRecord(provider)) return []
    const keyRef = readText(provider.keyRef, '')
    if (!keyRef) return []
    return [{ id, label: providerLabel(id), configured: Boolean(keys[keyRef]) }]
  })
}

/** Stores one provider key locally. Only the Electron main process may call this. */
export function saveApiKey(catalog: ModelsCatalog | undefined, configDirectory: string, providerId: string, value: string): void {
  const provider = catalog?.providers[providerId]
  const keyRef = isRecord(provider) ? readText(provider.keyRef, '') : ''
  const key = value.trim()
  if (!keyRef) throw new Error('Unknown API-key provider.')
  if (!key || key.length > 4_096) throw new Error('Invalid API key.')
  const path = join(configDirectory, 'keys.json')
  const existing = existsSync(path) ? readJson(path) : {}
  const keys = isRecord(existing) ? existing : {}
  writeFileSync(path, `${JSON.stringify({ ...keys, [keyRef]: key }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  chmodSync(path, 0o600)
}

/** Removes one provider key while preserving other local secret entries. */
export function removeApiKey(catalog: ModelsCatalog | undefined, configDirectory: string, providerId: string): void {
  const provider = catalog?.providers[providerId]
  const keyRef = isRecord(provider) ? readText(provider.keyRef, '') : ''
  if (!keyRef) throw new Error('Unknown API-key provider.')
  const path = join(configDirectory, 'keys.json')
  if (!existsSync(path)) return
  const existing = readJson(path)
  if (!isRecord(existing)) throw new Error('config/keys.json has an invalid structure.')
  const { [keyRef]: _removed, ...remaining } = existing
  writeFileSync(path, `${JSON.stringify(remaining, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  chmodSync(path, 0o600)
}

/** Model names may contain dots; split only the provider prefix. */
function splitModelId(value: string): [string, string] {
  const separator = value.indexOf('.')
  return separator === -1 ? [value, ''] : [value.slice(0, separator), value.slice(separator + 1)]
}

function providerLabel(id: string): string {
  return ({ openai: 'OpenAI', google: 'Google', anthropic: 'Anthropic', deepgram: 'Deepgram', soniox: 'Soniox' } as Record<string, string>)[id] ?? id
}
