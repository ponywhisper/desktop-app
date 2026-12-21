import type { AppSettings, AudioSource, ExplanationRequest } from '../../shared/contracts'

const MAX_PCM_BYTES = 1_048_576
const MAX_SAMPLE_RATE_HZ = 192_000
const MAX_EXPLANATION_CHARACTERS = 20_000
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu

export function assertAudioSource(value: unknown): asserts value is AudioSource {
  if (value !== 'microphone' && value !== 'system') throw new Error('Invalid IPC audio source.')
}

export function assertSampleRate(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 8_000 || value > MAX_SAMPLE_RATE_HZ) {
    throw new Error('Invalid IPC sample rate.')
  }
}

export function isValidPcm(value: unknown): value is ArrayBuffer {
  return value instanceof ArrayBuffer && value.byteLength > 0 && value.byteLength <= MAX_PCM_BYTES && value.byteLength % Float32Array.BYTES_PER_ELEMENT === 0
}

export function isValidExplanationRequest(value: unknown): value is ExplanationRequest {
  if (!isRecord(value) || !isAudioSource(value.source)) return false
  return typeof value.anchor === 'string' && value.anchor.length > 0 && value.anchor.length <= 256
    && typeof value.wordIndex === 'number' && Number.isInteger(value.wordIndex) && value.wordIndex >= 0
    && typeof value.transcriptText === 'string' && value.transcriptText.length > 0 && value.transcriptText.length <= MAX_EXPLANATION_CHARACTERS
}

export function isValidDetailedAnswer(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_EXPLANATION_CHARACTERS
}

export function assertSessionId(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !SESSION_ID.test(value)) throw new Error('Invalid IPC session identifier.')
}

function isAudioSource(value: unknown): value is AudioSource { return value === 'microphone' || value === 'system' }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }

export function isAppSettings(value: unknown): value is AppSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const settings = value as Record<string, unknown>
  const models = settings.aimodels
  return typeof settings.onboardingCompleted === 'boolean'
    && (settings.interfaceLanguage === 'Russian' || settings.interfaceLanguage === 'English' || settings.interfaceLanguage === 'zh-CN' || settings.interfaceLanguage === 'es' || settings.interfaceLanguage === 'pt-BR' || settings.interfaceLanguage === 'de' || settings.interfaceLanguage === 'ja' || settings.interfaceLanguage === 'tr' || settings.interfaceLanguage === 'th' || settings.interfaceLanguage === 'vi' || settings.interfaceLanguage === 'id' || settings.interfaceLanguage === 'fr' || settings.interfaceLanguage === 'it' || settings.interfaceLanguage === 'pl' || settings.interfaceLanguage === 'ro' || settings.interfaceLanguage === 'nl' || settings.interfaceLanguage === 'ko')
    && typeof settings.conversationLanguage === 'string' && typeof settings.topic === 'string'
    && typeof settings.briefStyle === 'string' && typeof settings.detailedStyle === 'string'
    && typeof settings.saveSession === 'boolean' && (settings.audioMode === 'speakers' || settings.audioMode === 'headphones')
    && ['contextWordsBefore', 'contextWordsAfter', 'previousAnswersCount', 'briefMaxSentences', 'detailedMaxSentences', 'maxWordsPerSentence', 'briefMaxOutputTokens', 'detailedMaxOutputTokens', 'sessionRetentionDays'].every((key) => typeof settings[key] === 'number' && Number.isFinite(settings[key]))
    && !!models && typeof models === 'object' && !Array.isArray(models)
    && typeof (models as { stt?: { modelId?: unknown; modeId?: unknown } }).stt?.modelId === 'string'
    && typeof (models as { stt?: { modelId?: unknown; modeId?: unknown } }).stt?.modeId === 'string'
    && typeof (models as { base?: { modelId?: unknown; modeId?: unknown } }).base?.modelId === 'string'
    && typeof (models as { base?: { modelId?: unknown; modeId?: unknown } }).base?.modeId === 'string'
}
