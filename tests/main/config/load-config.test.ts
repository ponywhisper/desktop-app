import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { initializeUserConfiguration, loadAppSettings, resolveDeepgramRealtimeProfile, resolveGeminiLiveTranscribeProfile, resolveOpenAiSttProfile, resolveSonioxRealtimeProfile, resolveSttFormat, systemLanguageFromLocales, type ModelsCatalog } from '../../../src/main/config/load-config'
import { defaultSettings } from '../../../src/shared/defaults'

function settingsFor(modelId: string, modeId = 'default') {
  return { ...defaultSettings, aimodels: { ...defaultSettings.aimodels, stt: { modelId, modeId } } }
}

const catalog: ModelsCatalog = { schemaVersion: 1, providers: {
  soniox: { keyRef: 'sonioxApiKey', stt: { realtime: { endpoint: 'wss://soniox.test', apiModel: 'rt-v6', defaultModeId: 'default', capture: { targetSampleRateHz: 48_000, targetEncoding: 'pcm_f32le', chunkMs: 20 }, streaming: { keepAliveSeconds: 5, reconnect: true, maxReconnectDelaySeconds: 8, idleTimeoutMs: 20_000, endpointDelayMs: 900 }, modes: { default: {}, compact: { capture: { targetSampleRateHz: 24_000, targetEncoding: 'pcm_f32le', chunkMs: 40 } } } } } },
  openai: { keyRef: 'openaiApiKey', stt: { live: { adapter: 'openai-realtime-v1', endpoint: 'wss://openai.test', apiModel: 'live', defaultModeId: 'default', capture: { targetSampleRateHz: 24_000, targetEncoding: 'pcm_s16le', chunkMs: 100 }, streaming: {}, modes: { default: {} } } } },
  deepgram: { keyRef: 'deepgramApiKey', stt: { nova: { adapter: 'deepgram-realtime-v1', endpoint: 'wss://deepgram.test', apiModel: 'nova-3', defaultModeId: 'default', capture: { targetSampleRateHz: 16_000, targetEncoding: 'pcm_s16le', chunkMs: 20 }, streaming: { endpointingMs: 400 }, modes: { default: {} } } } },
  google: { keyRef: 'googleApiKey', stt: { live: { adapter: 'gemini-live-transcribe-v1', endpoint: 'wss://google.test', apiModel: 'gemini-live', defaultModeId: 'default', capture: { targetSampleRateHz: 16_000, targetEncoding: 'pcm_s16le', chunkMs: 20 }, streaming: { automaticActivityDetection: { silenceDurationMs: 500 } }, transcript: { mode: 'VERBATIM' }, modes: { default: {} } } } }
} }

describe('STT profile resolution', () => {
  it.each([['Russian', 'ru'], ['English', 'en'], ['pt-BR', 'pt-BR'], ['ja', 'ja']] as const)('reads conversation language %s as %s', (saved, expected) => {
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-language-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, conversationLanguage: saved }))
      expect(loadAppSettings(directory).conversationLanguage).toBe(expected)
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('migrates bundled settings and local keys once without overwriting user changes', () => {
    const root = mkdtempSync(join(tmpdir(), 'ponywhisper-user-config-'))
    const source = join(root, 'source')
    const user = join(root, 'user')
    try {
      // The migration owns creation of the user directory; source mirrors the bundled config folder.
      writeFileSync(join(root, 'source-settings.json'), JSON.stringify({ ...defaultSettings, topic: 'Bundled topic' }))
      writeFileSync(join(root, 'source-keys.json'), JSON.stringify({ openaiApiKey: 'bundled-secret' }))
      mkdirSync(source)
      renameSync(join(root, 'source-settings.json'), join(source, 'settings.json'))
      renameSync(join(root, 'source-keys.json'), join(source, 'keys.json'))

      initializeUserConfiguration(source, user, 'Russian')
      expect(loadAppSettings(user).topic).toBe('Bundled topic')
      expect(loadAppSettings(user).interfaceLanguage).toBe('Russian')
      expect(loadAppSettings(user).conversationLanguage).toBe('ru')
      expect(loadAppSettings(user).onboardingCompleted).toBe(false)
      expect(JSON.parse(readFileSync(join(user, 'keys.json'), 'utf8'))).toEqual({ openaiApiKey: 'bundled-secret' })

      writeFileSync(join(user, 'settings.json'), JSON.stringify({ ...defaultSettings, topic: 'User topic' }))
      initializeUserConfiguration(source, user)
      expect(loadAppSettings(user).topic).toBe('User topic')
      expect(existsSync(join(user, 'keys.json'))).toBe(true)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('uses Russian only for a Russian system locale and otherwise falls back to English', () => {
    expect(systemLanguageFromLocales(['ru-RU', 'en-US'])).toBe('Russian')
    expect(systemLanguageFromLocales(['sv-SE'])).toBe('English')
  })

  it('selects simplified Chinese from supported system locales and preserves it in settings', () => {
    expect(systemLanguageFromLocales(['zh-CN', 'en-US'])).toBe('zh-CN')
    expect(systemLanguageFromLocales(['zh-Hans-SG'])).toBe('zh-CN')
    expect(systemLanguageFromLocales(['zh-TW', 'en-US'])).toBe('English')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-chinese-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'zh-CN' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('zh-CN')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Spanish interface settings', () => {
    expect(systemLanguageFromLocales(['es-MX', 'en-US'])).toBe('es')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-spanish-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'es' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('es')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Brazilian Portuguese interface settings', () => {
    expect(systemLanguageFromLocales(['pt-BR', 'en-US'])).toBe('pt-BR')
    expect(systemLanguageFromLocales(['pt-PT', 'en-US'])).toBe('English')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-portuguese-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'pt-BR' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('pt-BR')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves German interface settings', () => {
    expect(systemLanguageFromLocales(['de-DE', 'en-US'])).toBe('de')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-german-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'de' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('de')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Japanese interface settings', () => {
    expect(systemLanguageFromLocales(['ja-JP', 'en-US'])).toBe('ja')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-japanese-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'ja' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('ja')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Turkish interface settings', () => {
    expect(systemLanguageFromLocales(['tr-TR', 'en-US'])).toBe('tr')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-turkish-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'tr' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('tr')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Thai interface settings', () => {
    expect(systemLanguageFromLocales(['th-TH', 'en-US'])).toBe('th')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-thai-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'th' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('th')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Vietnamese interface settings', () => {
    expect(systemLanguageFromLocales(['vi-VN', 'en-US'])).toBe('vi')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-vietnamese-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'vi' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('vi')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Indonesian interface settings', () => {
    expect(systemLanguageFromLocales(['id-ID', 'en-US'])).toBe('id')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-indonesian-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'id' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('id')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves French interface settings', () => {
    expect(systemLanguageFromLocales(['fr-FR', 'en-US'])).toBe('fr')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-french-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'fr' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('fr')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Italian interface settings', () => {
    expect(systemLanguageFromLocales(['it-IT', 'en-US'])).toBe('it')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-italian-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'it' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('it')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Polish interface settings', () => {
    expect(systemLanguageFromLocales(['pl-PL', 'en-US'])).toBe('pl')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-polish-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'pl' }))
      expect(loadAppSettings(directory).interfaceLanguage).toBe('pl')
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Romanian interface settings', () => {
    expect(systemLanguageFromLocales(['ro-RO', 'en-US'])).toBe('ro')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-romanian-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'ro', conversationLanguage: 'ro' }))
      expect(loadAppSettings(directory)).toMatchObject({ interfaceLanguage: 'ro', conversationLanguage: 'ro' })
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Dutch interface settings', () => {
    expect(systemLanguageFromLocales(['nl-NL', 'en-US'])).toBe('nl')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-dutch-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'nl', conversationLanguage: 'nl' }))
      expect(loadAppSettings(directory)).toMatchObject({ interfaceLanguage: 'nl', conversationLanguage: 'nl' })
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('selects and preserves Korean interface settings', () => {
    expect(systemLanguageFromLocales(['ko-KR', 'en-US'])).toBe('ko')
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-korean-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, interfaceLanguage: 'ko', conversationLanguage: 'ko' }))
      expect(loadAppSettings(directory)).toMatchObject({ interfaceLanguage: 'ko', conversationLanguage: 'ko' })
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })

  it('retains a completed first-launch setup', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-settings-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, onboardingCompleted: true }))
      expect(loadAppSettings(directory).onboardingCompleted).toBe(true)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('migrates the retired buffered OpenAI model to realtime transcription', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ponywhisper-settings-'))
    try {
      writeFileSync(join(directory, 'settings.json'), JSON.stringify({ ...defaultSettings, aimodels: { ...defaultSettings.aimodels, stt: { modelId: 'openai.gpt-transcribe', modeId: 'economical' } } }))
      expect(loadAppSettings(directory).aimodels.stt).toEqual({ modelId: 'openai.gpt-live-transcribe', modeId: 'default' })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('uses a requested capture-mode override for Soniox', () => {
    const settings = settingsFor('soniox.realtime', 'compact')
    expect(resolveSttFormat(catalog, settings)).toEqual({ sampleRateHz: 24_000, channels: 1, encoding: 'pcm_f32le', chunkMs: 40 })
    expect(resolveSonioxRealtimeProfile(catalog, settings)?.keyRef).toBe('sonioxApiKey')
  })

  it('falls back to the model default mode when the requested mode is unavailable', () => {
    const settings = settingsFor('openai.live', 'unknown')
    expect(resolveOpenAiSttProfile(catalog, settings)).toMatchObject({ adapter: 'openai-realtime-v1', keyRef: 'openaiApiKey' })
    expect(resolveSttFormat(catalog, settings)).toEqual({ sampleRateHz: 24_000, channels: 1, encoding: 'pcm_s16le', chunkMs: 100 })
  })

  it('selects provider-specific realtime profiles only for the matching provider', () => {
    expect(resolveDeepgramRealtimeProfile(catalog, settingsFor('deepgram.nova'))).toMatchObject({ apiModel: 'nova-3', endpointingMs: 400 })
    expect(resolveGeminiLiveTranscribeProfile(catalog, settingsFor('google.live'))).toMatchObject({ apiModel: 'gemini-live', mode: 'VERBATIM', silenceDurationMs: 500 })
    expect(resolveDeepgramRealtimeProfile(catalog, settingsFor('google.live'))).toBeUndefined()
  })
})
