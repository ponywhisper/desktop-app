import WebSocket, { RawData } from 'ws'
import { conversationLanguages, normalizeConversationLanguage } from '../../shared/conversation-languages'
import type { AudioSource, PcmFormat, SttStatus, TranscriptUpdate } from '../../shared/contracts'
import type { GeminiLiveTranscribeProfile } from '../config/load-config'
import { startWebSocketHeartbeat } from './websocket-heartbeat'

type Callbacks = { onStatus(status: SttStatus): void; onTranscript(update: TranscriptUpdate): void }
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const ROTATE_AFTER_MS = 9 * 60_000 + 30_000
const ROTATION_RETRY_MS = 5_000
/** Lets Gemini emit the final input-transcription event after audioStreamEnd. */
const FINALIZATION_TIMEOUT_MS = 1_500

/** Gemini Live Transcribe streams independently for microphone and system audio. */
export class GeminiLiveTranscribeManager {
  private readonly streams = new Map<AudioSource, GeminiLiveTranscribeStream>()

  constructor(private readonly profile: GeminiLiveTranscribeProfile, private readonly apiKey: string, private readonly language: string, private readonly callbacks: Callbacks) {}

  start(source: AudioSource): void {
    let stream = this.streams.get(source)
    if (!stream) { stream = new GeminiLiveTranscribeStream(source, this.profile, this.apiKey, this.language, this.callbacks); this.streams.set(source, stream) }
    stream.start()
  }

  async stop(source: AudioSource): Promise<void> {
    const stream = this.streams.get(source)
    if (!stream) return
    await stream.stop()
    this.streams.delete(source)
  }

  push(source: AudioSource, frame: Uint8Array, format: PcmFormat): void {
    if (format.encoding !== 'pcm_s16le' || format.sampleRateHz !== 16_000) {
      this.callbacks.onStatus({ source, provider: 'google', state: 'error', message: 'Gemini Live Transcribe ожидает PCM16 16 кГц.' })
      return
    }
    this.streams.get(source)?.push(frame)
  }
}

class GeminiLiveTranscribeStream {
  private socket: WebSocket | undefined
  private handoffSocket: WebSocket | undefined
  private readonly queue: Buffer[] = []
  private readonly recentFrames: Buffer[] = []
  private shouldRun = false
  private configured = false
  private finalText = ''
  private deduplicateNextFinal = false
  private retryMs = 500
  private retryTimer: NodeJS.Timeout | undefined
  private rotationTimer: NodeJS.Timeout | undefined
  private finalizationTimer: NodeJS.Timeout | undefined
  private resolveFinalization: (() => void) | undefined
  private readonly heartbeatStops = new Map<WebSocket, () => void>()

  constructor(private readonly source: AudioSource, private readonly profile: GeminiLiveTranscribeProfile, private readonly apiKey: string, private readonly language: string, private readonly callbacks: Callbacks) {}

  start(): void { if (this.shouldRun) return; this.shouldRun = true; this.connect() }

  async stop(): Promise<void> {
    this.shouldRun = false
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = undefined
    this.clearRotationTimer()
    await this.finishPendingAudio()
    this.configured = false
    this.socket?.close()
    this.handoffSocket?.close()
    this.clearHeartbeats()
    this.socket = undefined
    this.handoffSocket = undefined
    this.queue.length = 0
    this.recentFrames.length = 0
    this.callbacks.onStatus({ source: this.source, provider: 'google', state: 'idle' })
  }

  push(frame: Uint8Array): void {
    const data = Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)
    if (this.configured && this.socket?.readyState === WebSocket.OPEN) {
      this.remember(data)
      this.sendAudio(this.socket, data)
      return
    }
    this.queue.push(data)
    const maxFrames = Math.ceil(1_000 / this.profile.format.chunkMs)
    while (this.queue.length > maxFrames) this.queue.shift()
  }

  private connect(): void {
    if (!this.shouldRun) return
    this.callbacks.onStatus({ source: this.source, provider: 'google', state: this.retryMs > 500 ? 'reconnecting' : 'connecting' })
    const socket = this.createSocket()
    this.socket = socket
  }

  private rotate(): void {
    if (!this.shouldRun || !this.configured || this.handoffSocket) return
    this.handoffSocket = this.createSocket()
  }

  private createSocket(): WebSocket {
    const socket = new WebSocket(this.profile.endpoint, { headers: { 'x-goog-api-key': this.apiKey } })
    socket.on('open', () => {
      if ((socket !== this.socket && socket !== this.handoffSocket) || !this.shouldRun) return
      this.heartbeatStops.set(socket, startWebSocketHeartbeat(socket, () => socket.terminate()))
      socket.send(JSON.stringify({
        setup: {
          model: `models/${this.profile.apiModel}`,
          generationConfig: { responseModalities: ['TEXT'] },
          realtimeInputConfig: {
            automaticActivityDetection: {
              startOfSpeechSensitivity: this.profile.startOfSpeechSensitivity,
              endOfSpeechSensitivity: this.profile.endOfSpeechSensitivity,
              prefixPaddingMs: this.profile.prefixPaddingMs,
              silenceDurationMs: this.profile.silenceDurationMs
            }
          },
          inputAudioTranscription: { mode: this.profile.mode, languageCodes: languageCodes(this.language) }
        }
      }))
    })
    socket.on('message', (data) => this.handle(data, socket))
    socket.on('error', () => undefined)
    socket.on('close', () => this.connectionLost(socket))
    return socket
  }

  private handle(data: RawData, socket: WebSocket): void {
    let message: Record<string, unknown>
    try { const parsed: unknown = JSON.parse(data.toString()); if (!isRecord(parsed)) return; message = parsed } catch { return }
    if (message.setupComplete !== undefined) {
      if (socket !== this.socket && socket !== this.handoffSocket) return
      const isHandoff = socket === this.handoffSocket
      const previous = this.socket
      this.configured = true
      this.retryMs = 500
      if (isHandoff) {
        for (const frame of this.recentFrames) this.sendAudio(socket, frame)
        this.socket = socket
        this.handoffSocket = undefined
        this.deduplicateNextFinal = true
        previous?.close(1000, 'Rotating Gemini Live session')
      } else {
        this.callbacks.onStatus({ source: this.source, provider: 'google', state: 'streaming' })
        for (const frame of this.queue.splice(0)) this.sendAudio(socket, frame)
      }
      this.scheduleRotation()
      return
    }
    if (isRecord(message.error)) {
      this.callbacks.onStatus({ source: this.source, provider: 'google', state: 'error' })
      return
    }
    if (!isRecord(message.serverContent)) return
    const content = message.serverContent
    const interim = isRecord(content.interimInputTranscription) && typeof content.interimInputTranscription.text === 'string' ? content.interimInputTranscription.text.trim() : ''
    const final = isRecord(content.inputTranscription) && typeof content.inputTranscription.text === 'string' ? content.inputTranscription.text.trim() : ''
    if (final) {
      const delta = this.deduplicateNextFinal ? deduplicateOverlap(this.finalText, final) : joinText(this.finalText, final)
      this.deduplicateNextFinal = false
      if (!delta) return
      this.finalText += delta
      this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: '', finalDelta: delta })
    } else if (interim) {
      this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: interim })
    }
    if (content.turnComplete === true) this.completeFinalization()
  }

  private sendAudio(socket: WebSocket, frame: Buffer): void {
    if (socket.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: frame.toString('base64') } } }))
  }

  private remember(frame: Buffer): void {
    this.recentFrames.push(frame)
    const maxFrames = Math.ceil(1_000 / this.profile.format.chunkMs)
    while (this.recentFrames.length > maxFrames) this.recentFrames.shift()
  }

  private scheduleRotation(delay = ROTATE_AFTER_MS): void {
    this.clearRotationTimer()
    this.rotationTimer = setTimeout(() => { this.rotationTimer = undefined; this.rotate() }, delay)
  }

  private clearRotationTimer(): void {
    if (this.rotationTimer) clearTimeout(this.rotationTimer)
    this.rotationTimer = undefined
  }

  /** Signals an input boundary and keeps the receiver alive for the final server event. */
  private finishPendingAudio(): Promise<void> {
    const socket = this.socket
    if (!this.configured || socket?.readyState !== WebSocket.OPEN) return Promise.resolve()
    return new Promise((resolve) => {
      this.resolveFinalization = resolve
      this.finalizationTimer = setTimeout(() => this.completeFinalization(), FINALIZATION_TIMEOUT_MS)
      socket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }))
    })
  }

  private completeFinalization(): void {
    if (this.finalizationTimer) clearTimeout(this.finalizationTimer)
    this.finalizationTimer = undefined
    const resolve = this.resolveFinalization
    this.resolveFinalization = undefined
    resolve?.()
  }

  private connectionLost(socket: WebSocket): void {
    this.heartbeatStops.get(socket)?.()
    this.heartbeatStops.delete(socket)
    if (!this.shouldRun) return
    if (socket === this.handoffSocket) {
      this.handoffSocket = undefined
      if (this.socket) this.scheduleRotation(ROTATION_RETRY_MS)
      else this.connect()
      return
    }
    if (socket !== this.socket) return
    this.socket = undefined
    this.configured = false
    this.clearRotationTimer()
    if (this.handoffSocket) return
    if (!this.profile.reconnect || this.retryTimer) {
      this.callbacks.onStatus({ source: this.source, provider: 'google', state: 'error', message: 'Gemini Live Transcribe закрыл поток.' })
      return
    }
    const delay = this.retryMs
    this.retryMs = Math.min(this.profile.maxReconnectDelaySeconds * 1_000, this.retryMs * 2)
    this.callbacks.onStatus({ source: this.source, provider: 'google', state: 'reconnecting', message: `Повтор через ${(delay / 1_000).toFixed(1)} с.` })
    this.retryTimer = setTimeout(() => { this.retryTimer = undefined; this.connect() }, delay)
  }

  private clearHeartbeats(): void {
    for (const stop of this.heartbeatStops.values()) stop()
    this.heartbeatStops.clear()
  }
}

function languageCodes(value: string): string[] {
  return [conversationLanguages[normalizeConversationLanguage(value)].gemini]
}

function joinText(previous: string, next: string): string { return previous && !/\s$/u.test(previous) && !/^\s/u.test(next) ? ` ${next}` : next }

/** Removes only the repeated prefix caused by replaying the handoff PCM buffer. */
function deduplicateOverlap(previous: string, next: string): string {
  const limit = Math.min(previous.length, next.length)
  for (let length = limit; length > 0; length -= 1) {
    if (previous.slice(-length).toLocaleLowerCase() !== next.slice(0, length).toLocaleLowerCase()) continue
    const remainder = next.slice(length).trimStart()
    return remainder ? joinText(previous, remainder) : ''
  }
  return joinText(previous, next)
}
