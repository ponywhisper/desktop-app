import type { AppSettings, AudioPipelineState, AudioPipelineStatus, AudioSource, PcmFormat } from '../../shared/contracts'

type SourceStats = {
  state: AudioPipelineState
  lastEmittedState?: AudioPipelineState
  inputLevel: number
  chunksForwarded: number
  chunksGated: number
  lastStatusAt: number
}

type SystemReference = { level: number; seenAt: number }

const STATUS_INTERVAL_MS = 120
const SYSTEM_ACTIVE_LEVEL = 0.008
const SYSTEM_REFERENCE_WINDOW_MS = 240
const LOCAL_VOICE_FLOOR = 0.028
const LOCAL_TO_SYSTEM_RATIO = 1.45

function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (const sample of samples) sum += sample * sample
  return Math.sqrt(sum / samples.length)
}

function asFloat32(pcm: unknown): Float32Array | undefined {
  if (pcm instanceof ArrayBuffer && pcm.byteLength % Float32Array.BYTES_PER_ELEMENT === 0) {
    return new Float32Array(pcm)
  }
  if (ArrayBuffer.isView(pcm) && pcm.byteLength % Float32Array.BYTES_PER_ELEMENT === 0) {
    return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / Float32Array.BYTES_PER_ELEMENT)
  }
  return undefined
}

function resample(samples: Float32Array, inputRateHz: number, outputRateHz: number): Float32Array {
  if (inputRateHz === outputRateHz) return samples
  const outputLength = Math.max(1, Math.round(samples.length * outputRateHz / inputRateHz))
  const output = new Float32Array(outputLength)
  const scale = inputRateHz / outputRateHz
  for (let index = 0; index < outputLength; index += 1) {
    const position = index * scale
    const lower = Math.min(Math.floor(position), samples.length - 1)
    const upper = Math.min(lower + 1, samples.length - 1)
    output[index] = samples[lower] + (samples[upper] - samples[lower]) * (position - lower)
  }
  return output
}

function encode(samples: Float32Array, format: PcmFormat): Uint8Array {
  if (format.encoding === 'pcm_f32le') return new Uint8Array(samples.buffer.slice(samples.byteOffset, samples.byteOffset + samples.byteLength))

  const output = new Int16Array(samples.length)
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]))
    output[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return new Uint8Array(output.buffer)
}

/**
 * Local, non-persistent audio preparation layer. It is deliberately provider-
 * agnostic: once an STT adapter is added, encoded frames are handed to it here.
 */
export class PcmPipeline {
  private readonly stats = new Map<AudioSource, SourceStats>()
  private readonly pending = new Map<AudioSource, Float32Array>()
  private systemReference: SystemReference = { level: 0, seenAt: 0 }

  constructor(
    private readonly settings: AppSettings,
    private readonly targetFormat: PcmFormat,
    private readonly onFrame: (source: AudioSource, frame: Uint8Array, format: PcmFormat) => void
  ) {}

  start(source: AudioSource): AudioPipelineStatus {
    this.stats.set(source, { state: 'waiting', inputLevel: 0, chunksForwarded: 0, chunksGated: 0, lastStatusAt: 0 })
    this.pending.set(source, new Float32Array())
    return this.status(source)
  }

  stop(source: AudioSource): AudioPipelineStatus {
    this.pending.delete(source)
    const stats = this.getStats(source)
    stats.state = 'waiting'
    stats.inputLevel = 0
    return this.status(source)
  }

  push(source: AudioSource, payload: unknown, inputSampleRateHz: number): AudioPipelineStatus | undefined {
    const samples = asFloat32(payload)
    if (!samples || samples.length === 0 || !Number.isFinite(inputSampleRateHz) || inputSampleRateHz <= 0) return undefined

    const now = Date.now()
    const level = rms(samples)
    const stats = this.getStats(source)
    stats.inputLevel = level

    if (source === 'system') this.systemReference = { level, seenAt: now }

    const gateMicrophone = source === 'microphone' && this.shouldGateMicrophone(level, now)
    stats.state = gateMicrophone ? 'echo-gated' : 'forwarding'
    if (gateMicrophone) {
      stats.chunksGated += 1
    } else {
      stats.chunksForwarded += this.prepareFrames(source, samples, inputSampleRateHz)
    }

    const stateChanged = stats.state !== stats.lastEmittedState
    if (stateChanged || now - stats.lastStatusAt >= STATUS_INTERVAL_MS) {
      stats.lastStatusAt = now
      stats.lastEmittedState = stats.state
      return this.status(source)
    }
    return undefined
  }

  private shouldGateMicrophone(microphoneLevel: number, now: number): boolean {
    if (this.settings.audioMode !== 'speakers') return false
    const systemIsActive = now - this.systemReference.seenAt <= SYSTEM_REFERENCE_WINDOW_MS && this.systemReference.level >= SYSTEM_ACTIVE_LEVEL
    const localVoiceIsClear = microphoneLevel >= Math.max(LOCAL_VOICE_FLOOR, this.systemReference.level * LOCAL_TO_SYSTEM_RATIO)
    return systemIsActive && !localVoiceIsClear
  }

  /** Converts, frames and encodes PCM. Encoded frames are intentionally discarded until an STT sink is connected. */
  private prepareFrames(source: AudioSource, input: Float32Array, inputSampleRateHz: number): number {
    const converted = resample(input, inputSampleRateHz, this.targetFormat.sampleRateHz)
    const previous = this.pending.get(source) ?? new Float32Array()
    const combined = new Float32Array(previous.length + converted.length)
    combined.set(previous)
    combined.set(converted, previous.length)

    const frameLength = Math.max(1, Math.round(this.targetFormat.sampleRateHz * this.targetFormat.chunkMs / 1_000))
    const frameCount = Math.floor(combined.length / frameLength)
    for (let frame = 0; frame < frameCount; frame += 1) {
      const samples = combined.slice(frame * frameLength, (frame + 1) * frameLength)
      this.onFrame(source, encode(samples, this.targetFormat), this.targetFormat)
    }
    this.pending.set(source, combined.slice(frameCount * frameLength))
    return frameCount
  }

  private getStats(source: AudioSource): SourceStats {
    const existing = this.stats.get(source)
    if (existing) return existing
    const fresh: SourceStats = { state: 'waiting', inputLevel: 0, chunksForwarded: 0, chunksGated: 0, lastStatusAt: 0 }
    this.stats.set(source, fresh)
    return fresh
  }

  private status(source: AudioSource): AudioPipelineStatus {
    const stats = this.getStats(source)
    return {
      source,
      state: stats.state,
      inputLevel: stats.inputLevel,
      targetFormat: this.targetFormat,
      chunksForwarded: stats.chunksForwarded,
      chunksGated: stats.chunksGated
    }
  }
}
