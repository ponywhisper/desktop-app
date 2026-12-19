import type { AppBootstrap, AudioMeter, AudioPipelineStatus, AudioSource, ExplanationRequest, PonyWhisperApi, SttStatus, TranscriptUpdate } from '../../../shared/contracts'
import { defaultSettings, initialMeters } from '../../../shared/defaults'
import { supportUrl } from '../../../shared/links'
import type { PonyWhisperClient } from './PonyWhisperClient'

type Listener<T> = (value: T) => void

/** Deterministic desktop-host substitute for browser-only UI work. */
export function createBrowserClient(): PonyWhisperClient {
  const meterListeners = new Set<Listener<AudioMeter>>()
  const pipelineListeners = new Set<Listener<AudioPipelineStatus>>()
  const sttStatusListeners = new Set<Listener<SttStatus>>()
  const transcriptListeners = new Set<Listener<TranscriptUpdate>>()
  const counters: Record<AudioSource, { forwarded: number; gated: number }> = {
    microphone: { forwarded: 0, gated: 0 },
    system: { forwarded: 0, gated: 0 }
  }

  const emit = <T,>(listeners: Set<Listener<T>>, value: T): void => listeners.forEach((listener) => listener(value))
  const subscribe = <T,>(listeners: Set<Listener<T>>, listener: Listener<T>): (() => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  const targetFormat = { sampleRateHz: 48_000, channels: 1 as const, encoding: 'pcm_f32le' as const, chunkMs: 20 }
  const bootstrap: AppBootstrap = { platform: 'browser demo', settings: defaultSettings, meters: initialMeters }

  const api: PonyWhisperApi = {
    app: { bootstrap: async () => bootstrap, saveSettings: async (settings) => { bootstrap.settings = settings; return settings }, openSupport: async () => { try { window.open(supportUrl(bootstrap.settings.interfaceLanguage), '_blank', 'noopener,noreferrer'); return true } catch { return false } } },
    updates: { getStatus: async () => ({ state: 'unavailable', currentVersion: '0.1.0' }), check: async () => {}, download: async () => {}, install: async () => false, onStatus: () => () => {} },
    models: {
      list: async (kind) => kind === 'stt'
        ? [{ id: 'soniox.stt-rt-v6', label: 'Soniox STT RT v6', provider: 'Soniox', kind }]
        : [{ id: 'openai.gpt-6-luna', label: 'OpenAI GPT-6 Luna', provider: 'OpenAI', kind }],
      check: async (_kind, modelId) => ({ state: 'missing-key' as const, provider: modelId.split('.')[0] })
    },
    keys: {
      list: async () => [{ id: 'soniox', label: 'Soniox', configured: false }, { id: 'openai', label: 'OpenAI', configured: false }, { id: 'deepgram', label: 'Deepgram', configured: false }, { id: 'google', label: 'Google', configured: false }, { id: 'anthropic', label: 'Anthropic', configured: false }],
      save: async () => [{ id: 'soniox', label: 'Soniox', configured: true }, { id: 'openai', label: 'OpenAI', configured: false }, { id: 'deepgram', label: 'Deepgram', configured: false }, { id: 'google', label: 'Google', configured: false }, { id: 'anthropic', label: 'Anthropic', configured: false }],
      remove: async () => [{ id: 'soniox', label: 'Soniox', configured: false }, { id: 'openai', label: 'OpenAI', configured: false }, { id: 'deepgram', label: 'Deepgram', configured: false }, { id: 'google', label: 'Google', configured: false }, { id: 'anthropic', label: 'Anthropic', configured: false }],
      check: async () => ({ state: 'available' as const })
    },
    permissions: { requestMicrophone: async () => true },
    audio: {
      startSource: async (source, _sampleRateHz) => {
        emit(sttStatusListeners, { source, provider: 'soniox', state: 'connecting' })
        window.setTimeout(() => {
          emit(sttStatusListeners, { source, provider: 'soniox', state: 'streaming' })
          emitDemoTranscript(source, transcriptListeners)
        }, 350)
        return { source, state: 'waiting', inputLevel: 0, targetFormat, chunksForwarded: 0, chunksGated: 0 }
      },
      stopSource: async (source) => {
        emit(sttStatusListeners, { source, provider: 'soniox', state: 'idle' })
        return { source, state: 'waiting', inputLevel: 0, targetFormat, chunksForwarded: counters[source].forwarded, chunksGated: counters[source].gated }
      },
      pushPcm: (source, _pcm, _sampleRateHz) => {
        counters[source].forwarded += 1
        if (counters[source].forwarded % 8 === 0) {
          emit(pipelineListeners, {
            source,
            state: 'forwarding',
            inputLevel: 0.04,
            targetFormat,
            chunksForwarded: counters[source].forwarded,
            chunksGated: counters[source].gated
          })
        }
      },
      onStatus: (listener) => subscribe(pipelineListeners, listener)
    },
    stt: {
      onStatus: (listener) => subscribe(sttStatusListeners, listener),
      onTranscript: (listener) => subscribe(transcriptListeners, listener)
    },
    explanation: {
      explain: async (request: ExplanationRequest) => ({ ok: true, result: { anchor: request.anchor, context: request.transcriptText, answer: `«${request.anchor}» — тестовое пояснение. В Electron здесь будет ответ выбранной модели OpenAI.` } }),
      explainDetailed: async (answer: string) => ({ ok: true, result: { anchor: 'Details', context: answer, answer: `Подробное тестовое пояснение: ${answer}` } })
    },
  sessions: {
    list: async () => [],
    get: async () => null,
    resume: async () => null,
    delete: async () => undefined,
    clearHistory: async () => undefined,
    finishCurrent: async () => undefined
  },
    capture: {
      start: async (source) => {
        const meter: AudioMeter = { source, state: 'capturing', level: 0.25, sampleRateHz: 48_000, channels: 1 }
        emit(meterListeners, meter)
        return meter
      },
      stop: async (source) => {
        const meter: AudioMeter = { source, state: 'idle', level: 0 }
        emit(meterListeners, meter)
        return meter
      },
      onMeter: (listener) => subscribe(meterListeners, listener)
    }
  }

  return { ...api, runtime: 'browser' }
}

function emitDemoTranscript(source: AudioSource, listeners: Set<Listener<TranscriptUpdate>>): void {
  const text = source === 'microphone'
    ? 'Давайте проверим интерфейс PonyWhisper.'
    : 'Собеседник объясняет технический контекст встречи.'
  const emit = (update: TranscriptUpdate): void => listeners.forEach((listener) => listener(update))
  emit({ source, finalText: '', interimText: text.slice(0, Math.ceil(text.length / 2)) })
  window.setTimeout(() => emit({ source, finalText: text, interimText: '' }), 900)
}
