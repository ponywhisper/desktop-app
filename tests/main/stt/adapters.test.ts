import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockWebSocket, sockets } from '../../helpers/mock-websocket'

vi.mock('ws', () => ({ default: MockWebSocket }))

import { DeepgramRealtimeManager } from '../../../src/main/stt/deepgram-realtime'
import { GeminiLiveTranscribeManager } from '../../../src/main/stt/gemini-live-transcribe'
import { OpenAiRealtimeManager } from '../../../src/main/stt/openai-realtime'
import { SonioxRealtimeManager } from '../../../src/main/stt/soniox-realtime'
import type { DeepgramRealtimeProfile, GeminiLiveTranscribeProfile, OpenAiSttProfile, SonioxRealtimeProfile } from '../../../src/main/config/load-config'
import type { PcmFormat, SttStatus, TranscriptUpdate } from '../../../src/shared/contracts'

const pcm16_16k: PcmFormat = { sampleRateHz: 16_000, channels: 1, encoding: 'pcm_s16le', chunkMs: 20 }
const pcm16_24k: PcmFormat = { sampleRateHz: 24_000, channels: 1, encoding: 'pcm_s16le', chunkMs: 20 }
const pcmFloat32: PcmFormat = { sampleRateHz: 48_000, channels: 1, encoding: 'pcm_f32le', chunkMs: 20 }
const sonioxProfile: SonioxRealtimeProfile = { endpoint: 'wss://soniox.test', apiModel: 'stt', keyRef: 'key', format: pcmFloat32, keepAliveSeconds: 5, reconnect: true, maxReconnectDelaySeconds: 8, idleTimeoutMs: 20_000, endpointDelayMs: 900 }
const openAiProfile: OpenAiSttProfile = { adapter: 'openai-realtime-v1', endpoint: 'wss://openai.test', apiModel: 'gpt-live', keyRef: 'key', format: pcm16_24k, commitAfterSilenceMs: 800, reconnect: true, maxReconnectDelaySeconds: 8 }
const deepgramProfile: DeepgramRealtimeProfile = { endpoint: 'wss://deepgram.test/listen', apiModel: 'nova-3', keyRef: 'key', format: pcm16_16k, endpointingMs: 400, reconnect: true, maxReconnectDelaySeconds: 8 }
const geminiProfile: GeminiLiveTranscribeProfile = { endpoint: 'wss://gemini.test', apiModel: 'gemini-live', keyRef: 'key', format: pcm16_16k, mode: 'VERBATIM', startOfSpeechSensitivity: 'HIGH', endOfSpeechSensitivity: 'HIGH', prefixPaddingMs: 200, silenceDurationMs: 500, reconnect: true, maxReconnectDelaySeconds: 8 }

function callbacks(): { statuses: SttStatus[]; transcripts: TranscriptUpdate[]; value: { onStatus(status: SttStatus): void; onTranscript(update: TranscriptUpdate): void } } {
  const statuses: SttStatus[] = []
  const transcripts: TranscriptUpdate[] = []
  return { statuses, transcripts, value: { onStatus: (status) => statuses.push(status), onTranscript: (update) => transcripts.push(update) } }
}

function json(value: unknown): string { return JSON.stringify(value) }

beforeEach(() => { sockets.length = 0 })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('realtime STT adapters', () => {
  it('passes Romanian language hints to transcription providers', () => {
    const cb = callbacks()
    const soniox = new SonioxRealtimeManager(sonioxProfile, 'secret', 'ro', cb.value)
    soniox.start('microphone'); sockets[0].open()
    expect(JSON.parse(String(sockets[0].sent[0])).language_hints).toEqual(['ro'])
    const openai = new OpenAiRealtimeManager(openAiProfile, 'secret', 'ro', cb.value)
    openai.start('microphone'); sockets[1].open()
    expect(JSON.parse(String(sockets[1].sent[0])).session.audio.input.transcription.languages).toEqual(['ro'])
    const deepgram = new DeepgramRealtimeManager(deepgramProfile, 'secret', 'ro', cb.value)
    deepgram.start('microphone')
    expect(new URL(String(sockets[2].url)).searchParams.get('language')).toBe('ro')
    const gemini = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'ro', cb.value)
    gemini.start('microphone'); sockets[3].open()
    expect(JSON.parse(String(sockets[3].sent[0])).setup.inputAudioTranscription.languageCodes).toEqual(['ro-RO'])
  })

  it('passes Dutch language hints to transcription providers', () => {
    const cb = callbacks()
    const soniox = new SonioxRealtimeManager(sonioxProfile, 'secret', 'nl', cb.value)
    soniox.start('microphone'); sockets[0].open()
    expect(JSON.parse(String(sockets[0].sent[0])).language_hints).toEqual(['nl'])
    const openai = new OpenAiRealtimeManager(openAiProfile, 'secret', 'nl', cb.value)
    openai.start('microphone'); sockets[1].open()
    expect(JSON.parse(String(sockets[1].sent[0])).session.audio.input.transcription.languages).toEqual(['nl'])
    const deepgram = new DeepgramRealtimeManager(deepgramProfile, 'secret', 'nl', cb.value)
    deepgram.start('microphone')
    expect(new URL(String(sockets[2].url)).searchParams.get('language')).toBe('nl')
    const gemini = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'nl', cb.value)
    gemini.start('microphone'); sockets[3].open()
    expect(JSON.parse(String(sockets[3].sent[0])).setup.inputAudioTranscription.languageCodes).toEqual(['nl-NL'])
  })

  it('passes Korean language hints to transcription providers', () => {
    const cb = callbacks()
    const soniox = new SonioxRealtimeManager(sonioxProfile, 'secret', 'ko', cb.value)
    soniox.start('microphone'); sockets[0].open()
    expect(JSON.parse(String(sockets[0].sent[0])).language_hints).toEqual(['ko'])
    const openai = new OpenAiRealtimeManager(openAiProfile, 'secret', 'ko', cb.value)
    openai.start('microphone'); sockets[1].open()
    expect(JSON.parse(String(sockets[1].sent[0])).session.audio.input.transcription.languages).toEqual(['ko'])
    const deepgram = new DeepgramRealtimeManager(deepgramProfile, 'secret', 'ko', cb.value)
    deepgram.start('microphone')
    expect(new URL(String(sockets[2].url)).searchParams.get('language')).toBe('ko')
    const gemini = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'ko', cb.value)
    gemini.start('microphone'); sockets[3].open()
    expect(JSON.parse(String(sockets[3].sent[0])).setup.inputAudioTranscription.languageCodes).toEqual(['ko-KR'])
  })

  it('passes Brazilian Portuguese through each provider in its expected format', () => {
    const cb = callbacks()
    const soniox = new SonioxRealtimeManager(sonioxProfile, 'secret', 'pt-BR', cb.value)
    soniox.start('microphone'); sockets[0].open()
    expect(JSON.parse(String(sockets[0].sent[0])).language_hints).toEqual(['pt'])
    const openai = new OpenAiRealtimeManager(openAiProfile, 'secret', 'pt-BR', cb.value)
    openai.start('microphone'); sockets[1].open()
    expect(JSON.parse(String(sockets[1].sent[0])).session.audio.input.transcription.languages).toEqual(['pt'])
    const deepgram = new DeepgramRealtimeManager(deepgramProfile, 'secret', 'pt-BR', cb.value)
    deepgram.start('microphone')
    expect(new URL(String(sockets[2].url)).searchParams.get('language')).toBe('pt')
    const gemini = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'pt-BR', cb.value)
    gemini.start('microphone'); sockets[3].open()
    expect(JSON.parse(String(sockets[3].sent[0])).setup.inputAudioTranscription.languageCodes).toEqual(['pt-BR'])
  })

  it.each([
    ['Soniox', (cb: ReturnType<typeof callbacks>) => new SonioxRealtimeManager(sonioxProfile, 'secret', 'English', cb.value), { error_code: 1, error_message: 'sensitive provider detail' }],
    ['OpenAI', (cb: ReturnType<typeof callbacks>) => new OpenAiRealtimeManager(openAiProfile, 'secret', 'English', cb.value), { type: 'error', error: { message: 'sensitive provider detail' } }],
    ['Deepgram', (cb: ReturnType<typeof callbacks>) => new DeepgramRealtimeManager(deepgramProfile, 'secret', 'English', cb.value), { type: 'Error', description: 'sensitive provider detail' }],
    ['Gemini', (cb: ReturnType<typeof callbacks>) => new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'English', cb.value), { error: { message: 'sensitive provider detail' } }]
  ] as const)('does not expose %s provider error details', (_name, createManager, message) => {
    const cb = callbacks()
    const manager = createManager(cb)
    manager.start('microphone')
    sockets[0].open()
    sockets[0].emit('message', json(message))
    expect(cb.statuses.at(-1)).toMatchObject({ state: 'error' })
    expect(JSON.stringify(cb.statuses)).not.toContain('sensitive provider detail')
  })

  it('configures Soniox, deduplicates final tokens, and cancels a pending reconnect on stop', () => {
    vi.useFakeTimers()
    const cb = callbacks()
    const manager = new SonioxRealtimeManager(sonioxProfile, 'secret', 'Russian', cb.value)
    manager.start('microphone')
    const socket = sockets[0]
    socket.open()
    expect(JSON.parse(String(socket.sent[0]))).toMatchObject({ model: 'stt', language_hints: ['ru'] })
    manager.push('microphone', new Uint8Array([1, 2]), pcmFloat32)
    expect(socket.sent.at(-1)).toBeInstanceOf(Buffer)
    socket.emit('message', json({ tokens: [{ text: 'Hello', is_final: true, start_ms: 0, end_ms: 100 }] }))
    socket.emit('message', json({ tokens: [{ text: 'Hello', is_final: true, start_ms: 0, end_ms: 100 }] }))
    expect(cb.transcripts).toHaveLength(1)
    expect(cb.transcripts[0]).toMatchObject({ finalText: 'Hello', finalDelta: 'Hello' })
    socket.close()
    manager.stop('microphone')
    vi.advanceTimersByTime(1_000)
    expect(sockets).toHaveLength(1)
  })

  it('handles OpenAI setup, interim/final events, and PCM format rejection', () => {
    const cb = callbacks()
    const manager = new OpenAiRealtimeManager(openAiProfile, 'secret', 'Russian', cb.value)
    manager.start('system')
    const socket = sockets[0]
    socket.open()
    expect(JSON.parse(String(socket.sent[0]))).toMatchObject({ type: 'session.update' })
    socket.emit('message', json({ type: 'session.updated' }))
    manager.push('system', new Uint8Array([0, 0]), pcm16_24k)
    expect(JSON.parse(String(socket.sent.at(-1)))).toMatchObject({ type: 'input_audio_buffer.append' })
    socket.emit('message', json({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'one', delta: 'Hel' }))
    socket.emit('message', json({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'one', transcript: 'Hello' }))
    manager.push('system', new Uint8Array(), pcm16_16k)
    expect(cb.transcripts).toMatchObject([{ interimText: 'Hel' }, { finalText: 'Hello', finalDelta: 'Hello' }])
    expect(cb.statuses.at(-1)).toMatchObject({ state: 'error', message: expect.stringContaining('24 кГц') })
  })

  it('flushes Deepgram frames queued before open and emits interim and final text', () => {
    const cb = callbacks()
    const manager = new DeepgramRealtimeManager(deepgramProfile, 'secret', 'English', cb.value)
    manager.start('microphone')
    const socket = sockets[0]
    manager.push('microphone', new Uint8Array([1, 2]), pcm16_16k)
    socket.open()
    expect(socket.sent).toHaveLength(1)
    socket.emit('message', json({ type: 'Results', channel: { alternatives: [{ transcript: 'hello' }] }, is_final: false }))
    socket.emit('message', json({ type: 'Results', channel: { alternatives: [{ transcript: 'hello' }] }, is_final: true }))
    expect(cb.transcripts).toMatchObject([{ interimText: 'hello' }, { finalText: 'hello', finalDelta: 'hello' }])
  })

  it('rotates Gemini Live and drops the replayed final-text prefix', () => {
    vi.useFakeTimers()
    const cb = callbacks()
    const manager = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'Russian', cb.value)
    manager.start('system')
    const first = sockets[0]
    first.open()
    first.emit('message', json({ setupComplete: {} }))
    manager.push('system', new Uint8Array([1, 2]), pcm16_16k)
    first.emit('message', json({ serverContent: { inputTranscription: { text: 'hello world' } } }))
    vi.advanceTimersByTime(9 * 60_000 + 30_000)
    const handoff = sockets[1]
    handoff.open()
    handoff.emit('message', json({ setupComplete: {} }))
    handoff.emit('message', json({ serverContent: { inputTranscription: { text: 'world again' } } }))
    expect(cb.transcripts).toMatchObject([{ finalText: 'hello world', finalDelta: 'hello world' }, { finalText: 'hello world again', finalDelta: ' again' }])
  })

  it('flushes Gemini audio and accepts its final transcript before closing the socket', async () => {
    const cb = callbacks()
    const manager = new GeminiLiveTranscribeManager(geminiProfile, 'secret', 'Russian', cb.value)
    manager.start('system')
    const socket = sockets[0]
    socket.open()
    socket.emit('message', json({ setupComplete: {} }))

    const stopping = manager.stop('system')
    expect(JSON.parse(String(socket.sent.at(-1)))).toEqual({ realtimeInput: { audioStreamEnd: true } })
    expect(socket.readyState).toBe(MockWebSocket.OPEN)
    socket.emit('message', json({ serverContent: { inputTranscription: { text: 'The final words' }, turnComplete: true } }))
    await stopping

    expect(cb.transcripts).toMatchObject([{ source: 'system', finalText: 'The final words', finalDelta: 'The final words' }])
    expect(socket.readyState).toBe(MockWebSocket.CLOSED)
  })
})
