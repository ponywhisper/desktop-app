import WebSocket, { RawData } from 'ws'
import { baseLanguageCode } from '../../shared/conversation-languages'
import type { AudioSource, PcmFormat, SttStatus, TranscriptUpdate } from '../../shared/contracts'
import type { OpenAiSttProfile } from '../config/load-config'
import { startWebSocketHeartbeat } from './websocket-heartbeat'

type Callbacks = { onStatus(status: SttStatus): void; onTranscript(update: TranscriptUpdate): void }
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** OpenAI gpt-live-transcribe adapter, ported from the Swift prototype. */
export class OpenAiRealtimeManager {
  private readonly streams = new Map<AudioSource, OpenAiRealtimeStream>()

  constructor(private readonly profile: OpenAiSttProfile, private readonly apiKey: string, private readonly conversationLanguage: string, private readonly callbacks: Callbacks) {}

  start(source: AudioSource): void {
    let stream = this.streams.get(source)
    if (!stream) { stream = new OpenAiRealtimeStream(source, this.profile, this.apiKey, this.conversationLanguage, this.callbacks); this.streams.set(source, stream) }
    stream.start()
  }
  stop(source: AudioSource): void { this.streams.get(source)?.stop(); this.streams.delete(source) }
  push(source: AudioSource, frame: Uint8Array, format: PcmFormat): void {
    if (format.encoding !== 'pcm_s16le' || format.sampleRateHz !== 24_000) { this.callbacks.onStatus({ source, provider: 'openai', state: 'error', message: 'OpenAI Realtime ожидает PCM16 24 кГц.' }); return }
    this.streams.get(source)?.push(frame)
  }
}

class OpenAiRealtimeStream {
  private socket: WebSocket | undefined
  private shouldRun = false
  private configured = false
  private retryMs = 500
  private retryTimer: NodeJS.Timeout | undefined
  private finalText = ''
  private drafts = new Map<string, string>()
  private pendingSpeech = false
  private lastSpeechAt = 0
  private stopHeartbeat: (() => void) | undefined

  constructor(private readonly source: AudioSource, private readonly profile: OpenAiSttProfile, private readonly apiKey: string, private readonly language: string, private readonly callbacks: Callbacks) {}

  start(): void { if (this.shouldRun) return; this.shouldRun = true; this.connect() }
  stop(): void { this.shouldRun = false; this.configured = false; this.stopHeartbeat?.(); this.stopHeartbeat = undefined; if (this.retryTimer) clearTimeout(this.retryTimer); this.retryTimer = undefined; this.socket?.close(); this.socket = undefined; this.drafts.clear(); this.callbacks.onStatus({ source: this.source, provider: 'openai', state: 'idle' }) }
  push(frame: Uint8Array): void {
    const socket = this.socket
    if (!this.shouldRun || !this.configured || !socket || socket.readyState !== WebSocket.OPEN) return
    const audio = Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)
    this.send(socket, { type: 'input_audio_buffer.append', audio: audio.toString('base64') })
    if (peakPcm16(audio) >= 0.008) { this.pendingSpeech = true; this.lastSpeechAt = Date.now() }
    else if (this.pendingSpeech && Date.now() - this.lastSpeechAt >= this.profile.commitAfterSilenceMs) { this.pendingSpeech = false; this.send(socket, { type: 'input_audio_buffer.commit' }) }
  }

  private connect(): void {
    if (!this.shouldRun) return
    this.callbacks.onStatus({ source: this.source, provider: 'openai', state: this.retryMs > 500 ? 'reconnecting' : 'connecting' })
    const socket = new WebSocket(this.profile.endpoint, { headers: { Authorization: `Bearer ${this.apiKey}` } })
    this.socket = socket
    socket.on('open', () => {
      if (socket !== this.socket || !this.shouldRun) return
      this.stopHeartbeat = startWebSocketHeartbeat(socket, () => socket.terminate())
      this.send(socket, { type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 24_000 }, transcription: { model: this.profile.apiModel, languages: languageHints(this.language) }, turn_detection: null } } } })
    })
    socket.on('message', (data) => this.handle(data))
    socket.on('error', () => undefined)
    socket.on('close', () => this.connectionLost(socket))
  }

  private handle(data: RawData): void {
    let message: Record<string, unknown>
    try { const parsed: unknown = JSON.parse(data.toString()); if (!isRecord(parsed)) return; message = parsed } catch { return }
    const type = message.type
    if (type === 'session.updated') { this.configured = true; this.retryMs = 500; this.callbacks.onStatus({ source: this.source, provider: 'openai', state: 'streaming' }); return }
    if (type === 'conversation.item.input_audio_transcription.delta') {
      const delta = typeof message.delta === 'string' ? message.delta : ''; if (!delta) return
      const id = typeof message.item_id === 'string' ? message.item_id : 'current'; const draft = `${this.drafts.get(id) ?? ''}${delta}`; this.drafts.set(id, draft)
      this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: draft }); return
    }
    if (type === 'conversation.item.input_audio_transcription.completed') {
      const transcript = typeof message.transcript === 'string' ? message.transcript.trim() : ''; if (!transcript) return
      const id = typeof message.item_id === 'string' ? message.item_id : 'current'; this.drafts.delete(id)
      const delta = joinText(this.finalText, transcript); this.finalText += delta
      this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: '', finalDelta: delta }); return
    }
    if (type === 'error') { this.callbacks.onStatus({ source: this.source, provider: 'openai', state: 'error' }) }
  }

  private send(socket: WebSocket, event: unknown): void { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event)) }
  private connectionLost(socket: WebSocket): void {
    if (socket !== this.socket || !this.shouldRun) return
    this.socket = undefined; this.configured = false; this.stopHeartbeat?.(); this.stopHeartbeat = undefined
    if (!this.profile.reconnect || this.retryTimer) { this.callbacks.onStatus({ source: this.source, provider: 'openai', state: 'error', message: 'OpenAI закрыл поток.' }); return }
    const delay = this.retryMs; this.retryMs = Math.min(this.profile.maxReconnectDelaySeconds * 1_000, this.retryMs * 2)
    this.callbacks.onStatus({ source: this.source, provider: 'openai', state: 'reconnecting', message: `Повтор через ${(delay / 1_000).toFixed(1)} с.` })
    this.retryTimer = setTimeout(() => { this.retryTimer = undefined; this.connect() }, delay)
  }
}

function languageHints(value: string): string[] { return [baseLanguageCode(value)] }
function joinText(previous: string, next: string): string { return previous && !/\s$/u.test(previous) && !/^\s/u.test(next) ? ` ${next}` : next }
function peakPcm16(data: Buffer): number { let peak = 0; for (let index = 0; index + 1 < data.length; index += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(index)) / 32_768); return peak }
