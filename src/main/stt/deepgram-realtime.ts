import WebSocket, { RawData } from 'ws'
import { baseLanguageCode } from '../../shared/conversation-languages'
import type { AudioSource, PcmFormat, SttStatus, TranscriptUpdate } from '../../shared/contracts'
import type { DeepgramRealtimeProfile } from '../config/load-config'
import { startWebSocketHeartbeat } from './websocket-heartbeat'

type Callbacks = { onStatus(status: SttStatus): void; onTranscript(update: TranscriptUpdate): void }
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Deepgram Nova-3 live WebSocket streams, one per microphone/system source. */
export class DeepgramRealtimeManager {
  private readonly streams = new Map<AudioSource, DeepgramStream>()
  constructor(private readonly profile: DeepgramRealtimeProfile, private readonly apiKey: string, private readonly language: string, private readonly callbacks: Callbacks) {}
  start(source: AudioSource): void { let stream = this.streams.get(source); if (!stream) { stream = new DeepgramStream(source, this.profile, this.apiKey, this.language, this.callbacks); this.streams.set(source, stream) }; stream.start() }
  stop(source: AudioSource): void { this.streams.get(source)?.stop(); this.streams.delete(source) }
  push(source: AudioSource, frame: Uint8Array, format: PcmFormat): void { if (format.encoding !== 'pcm_s16le' || format.sampleRateHz !== 16_000) { this.callbacks.onStatus({ source, provider: 'deepgram', state: 'error', message: 'Deepgram Nova-3 ожидает Linear16 16 кГц.' }); return }; this.streams.get(source)?.push(frame) }
}

class DeepgramStream {
  private socket: WebSocket | undefined; private queue: Buffer[] = []; private finalText = ''; private shouldRun = false; private retryMs = 500; private retryTimer: NodeJS.Timeout | undefined; private stopHeartbeat: (() => void) | undefined
  constructor(private readonly source: AudioSource, private readonly profile: DeepgramRealtimeProfile, private readonly apiKey: string, private readonly language: string, private readonly callbacks: Callbacks) {}
  start(): void { if (this.shouldRun) return; this.shouldRun = true; this.connect() }
  stop(): void { this.shouldRun = false; this.stopHeartbeat?.(); this.stopHeartbeat = undefined; if (this.retryTimer) clearTimeout(this.retryTimer); this.retryTimer = undefined; this.socket?.close(); this.socket = undefined; this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: 'idle' }) }
  push(frame: Uint8Array): void { const data = Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength); if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(data); else { this.queue.push(data); while (this.queue.length > 50) this.queue.shift() } }
  private connect(): void {
    if (!this.shouldRun) return
    this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: this.retryMs > 500 ? 'reconnecting' : 'connecting' })
    const url = new URL(this.profile.endpoint); url.searchParams.set('model', this.profile.apiModel); url.searchParams.set('language', languageCode(this.language)); url.searchParams.set('encoding', 'linear16'); url.searchParams.set('sample_rate', '16000'); url.searchParams.set('channels', '1'); url.searchParams.set('interim_results', 'true'); url.searchParams.set('punctuate', 'true'); url.searchParams.set('smart_format', 'true'); url.searchParams.set('endpointing', String(this.profile.endpointingMs))
    const socket = new WebSocket(url, { headers: { Authorization: `Token ${this.apiKey}` } }); this.socket = socket
    socket.on('open', () => { if (socket !== this.socket || !this.shouldRun) return; this.stopHeartbeat = startWebSocketHeartbeat(socket, () => socket.terminate()); this.retryMs = 500; this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: 'streaming' }); for (const frame of this.queue.splice(0)) socket.send(frame) })
    socket.on('message', (data) => this.handle(data)); socket.on('error', () => undefined); socket.on('close', () => this.connectionLost(socket))
  }
  private handle(data: RawData): void {
    let message: Record<string, unknown>; try { const parsed: unknown = JSON.parse(data.toString()); if (!isRecord(parsed)) return; message = parsed } catch { return }
    if (message.type === 'Error') { this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: 'error' }); return }
    if (message.type !== 'Results' || !isRecord(message.channel) || !Array.isArray(message.channel.alternatives)) return
    const first = message.channel.alternatives[0]; if (!isRecord(first) || typeof first.transcript !== 'string' || !first.transcript.trim()) return
    const text = first.transcript.trim()
    if (message.is_final !== true) { this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: text }); return }
    const delta = this.finalText && !/\s$/u.test(this.finalText) ? ` ${text}` : text; this.finalText += delta; this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: '', finalDelta: delta })
  }
  private connectionLost(socket: WebSocket): void { if (socket !== this.socket || !this.shouldRun) return; this.socket = undefined; this.stopHeartbeat?.(); this.stopHeartbeat = undefined; if (!this.profile.reconnect || this.retryTimer) { this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: 'error', message: 'Deepgram закрыл поток.' }); return }; const delay = this.retryMs; this.retryMs = Math.min(this.profile.maxReconnectDelaySeconds * 1_000, this.retryMs * 2); this.callbacks.onStatus({ source: this.source, provider: 'deepgram', state: 'reconnecting', message: `Повтор через ${(delay / 1_000).toFixed(1)} с.` }); this.retryTimer = setTimeout(() => { this.retryTimer = undefined; this.connect() }, delay) }
}
function languageCode(value: string): string { return baseLanguageCode(value) }
