import WebSocket, { RawData } from 'ws'
import { baseLanguageCode } from '../../shared/conversation-languages'
import type { AudioSource, PcmFormat, SttStatus, TranscriptUpdate } from '../../shared/contracts'
import type { SonioxRealtimeProfile } from '../config/load-config'
import { startWebSocketHeartbeat } from './websocket-heartbeat'

type Callbacks = {
  onStatus(status: SttStatus): void
  onTranscript(update: TranscriptUpdate): void
}

type SonioxToken = {
  text?: unknown
  is_final?: unknown
  start_ms?: unknown
  end_ms?: unknown
}

type SonioxResponse = {
  tokens?: unknown
  error_code?: unknown
  error_type?: unknown
  error_message?: unknown
  seq?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function languageHints(language: string): string[] {
  return [baseLanguageCode(language)]
}

/** A single, source-bound Soniox stream. All API-key handling remains in main. */
class SonioxStream {
  private socket: WebSocket | undefined
  private readonly queue: Buffer[] = []
  private readonly seenFinalTokens = new Set<string>()
  private finalText = ''
  private interimText = ''
  private shouldRun = false
  private retryDelayMs = 500
  private retryTimer: NodeJS.Timeout | undefined
  private keepAliveTimer: NodeJS.Timeout | undefined
  private stopHeartbeat: (() => void) | undefined
  private pingId = 0
  private lastSequence = 0

  constructor(
    private readonly source: AudioSource,
    private readonly profile: SonioxRealtimeProfile,
    private readonly apiKey: string,
    private readonly conversationLanguage: string,
    private readonly callbacks: Callbacks
  ) {}

  start(): void {
    if (this.shouldRun) return
    this.shouldRun = true
    this.connect()
  }

  stop(): void {
    this.shouldRun = false
    this.clearTimers()
    if (!this.socket) return
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send('')
    else this.socket.terminate()
  }

  push(frame: Uint8Array): void {
    const data = Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(data)
      return
    }

    // Keep at most about one second of pending raw audio while a connection opens.
    this.queue.push(data)
    const maxFrames = Math.ceil(1_000 / this.profile.format.chunkMs)
    while (this.queue.length > maxFrames) this.queue.shift()
  }

  private connect(): void {
    if (!this.shouldRun) return
    this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: this.retryDelayMs > 500 ? 'reconnecting' : 'connecting' })
    const socket = new WebSocket(this.profile.endpoint, {
      headers: { Authorization: `Bearer ${this.apiKey}` }
    })
    this.socket = socket

    socket.on('open', () => {
      if (socket !== this.socket || !this.shouldRun) return
      socket.send(JSON.stringify({
        model: this.profile.apiModel,
        audio_format: this.profile.format.encoding,
        sample_rate: this.profile.format.sampleRateHz,
        num_channels: this.profile.format.channels,
        language_hints: languageHints(this.conversationLanguage),
        enable_endpoint_detection: true,
        max_endpoint_delay_ms: this.profile.endpointDelayMs,
        idle_timeout_ms: this.profile.idleTimeoutMs
      }))
      this.retryDelayMs = 500
      this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: 'streaming' })
      for (const frame of this.queue.splice(0)) socket.send(frame)
      this.startKeepAlive(socket)
      this.stopHeartbeat = startWebSocketHeartbeat(socket, () => socket.terminate())
    })

    socket.on('message', (data) => this.handleMessage(data))
    socket.on('error', () => undefined)
    socket.on('close', () => {
      if (socket !== this.socket) return
      this.socket = undefined
      this.clearKeepAlive()
      this.stopHeartbeat?.(); this.stopHeartbeat = undefined
      if (this.shouldRun && this.profile.reconnect) this.scheduleReconnect()
      else if (this.shouldRun) this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: 'error', message: 'Soniox закрыл поток.' })
      else this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: 'idle' })
    })
  }

  private handleMessage(data: RawData): void {
    let message: SonioxResponse
    try {
      message = JSON.parse(data.toString()) as SonioxResponse
    } catch {
      return
    }

    if (typeof message.seq === 'number') {
      if (message.seq <= this.lastSequence) return
      this.lastSequence = message.seq
    }
    if (typeof message.error_code === 'number') {
      this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: 'error' })
      return
    }
    if (!Array.isArray(message.tokens)) return

    const tokens = message.tokens.filter(isRecord) as SonioxToken[]
    const finalParts: string[] = []
    const interimParts: string[] = []
    let endpointDetected = false
    for (const token of tokens) {
      if (typeof token.text !== 'string') continue
      if (token.text === '<end>') {
        endpointDetected = true
        continue
      }
      if (token.is_final === true) {
        const key = `${String(token.start_ms)}:${String(token.end_ms)}:${token.text}`
        if (!this.seenFinalTokens.has(key)) {
          this.seenFinalTokens.add(key)
          finalParts.push(token.text)
        }
      } else {
        interimParts.push(token.text)
      }
    }
    if (finalParts.length === 0 && interimParts.length === 0 && !endpointDetected) return
    this.finalText += finalParts.join('')
    this.interimText = endpointDetected ? '' : interimParts.join('')
    this.callbacks.onTranscript({ source: this.source, finalText: this.finalText, interimText: this.interimText, ...(finalParts.length ? { finalDelta: finalParts.join('') } : {}) })
  }

  private startKeepAlive(socket: WebSocket): void {
    this.clearKeepAlive()
    this.keepAliveTimer = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping', id: ++this.pingId }))
    }, this.profile.keepAliveSeconds * 1_000)
  }

  private scheduleReconnect(): void {
    if (this.retryTimer || !this.shouldRun) return
    const delay = this.retryDelayMs
    this.retryDelayMs = Math.min(this.profile.maxReconnectDelaySeconds * 1_000, this.retryDelayMs * 2)
    this.callbacks.onStatus({ source: this.source, provider: 'soniox', state: 'reconnecting', message: `Повтор через ${(delay / 1_000).toFixed(1)} с.` })
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      this.connect()
    }, delay)
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer) clearInterval(this.keepAliveTimer)
    this.keepAliveTimer = undefined
  }

  private clearTimers(): void {
    this.clearKeepAlive()
    this.stopHeartbeat?.(); this.stopHeartbeat = undefined
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = undefined
  }
}

export class SonioxRealtimeManager {
  private readonly streams = new Map<AudioSource, SonioxStream>()

  constructor(private readonly profile: SonioxRealtimeProfile, private readonly apiKey: string, private readonly conversationLanguage: string, private readonly callbacks: Callbacks) {}

  start(source: AudioSource): void {
    let stream = this.streams.get(source)
    if (!stream) {
      stream = new SonioxStream(source, this.profile, this.apiKey, this.conversationLanguage, this.callbacks)
      this.streams.set(source, stream)
    }
    stream.start()
  }

  stop(source: AudioSource): void {
    // A restarted channel is a new audio stream. Keeping the old instance would leak its
    // accumulated final text into the next recording session and shift renderer word indices.
    const stream = this.streams.get(source)
    stream?.stop()
    this.streams.delete(source)
  }

  push(source: AudioSource, frame: Uint8Array, format: PcmFormat): void {
    if (format.encoding !== this.profile.format.encoding || format.sampleRateHz !== this.profile.format.sampleRateHz) {
      this.callbacks.onStatus({ source, provider: 'soniox', state: 'error', message: 'PCM-формат не совпадает с профилем Soniox.' })
      return
    }
    this.streams.get(source)?.push(frame)
  }
}
