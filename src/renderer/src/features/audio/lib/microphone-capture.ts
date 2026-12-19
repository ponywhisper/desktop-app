import type { AudioMeter, AudioMode } from '../../../../../shared/contracts'
import { AudioCaptureError } from './audio-capture-error'
import microphoneWorkletUrl from './microphone-worklet.js?url'

type MeterListener = (meter: AudioMeter) => void
type PcmListener = (pcm: ArrayBuffer, sampleRateHz: number) => void

/**
 * Keeps live microphone audio inside Chromium. Raw PCM will be routed to the
 * main-process STT provider only after the audio spike is validated.
 */
export class MicrophoneCapture {
  private stream: MediaStream | undefined
  private audioContext: AudioContext | undefined
  private analyser: AnalyserNode | undefined
  private processor: AudioWorkletNode | undefined
  private silentGain: GainNode | undefined
  private animationFrame: number | undefined
  private meterListener: MeterListener | undefined

  async start(onMeter: MeterListener, audioMode: AudioMode, onPcm: PcmListener): Promise<AudioMeter> {
    this.meterListener = onMeter
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: { ideal: 1 },
        sampleRate: { ideal: 48_000 },
        // With speakers, WebRTC receives the speaker reference and removes
        // its echo from the microphone. Headphones do not need this tradeoff.
        echoCancellation: audioMode === 'speakers',
        noiseSuppression: audioMode === 'speakers',
        autoGainControl: false
      },
      video: false
    })

    const track = this.stream.getAudioTracks()[0]
    if (!track) throw new AudioCaptureError('microphoneTrackMissing')

    const settings = track.getSettings()
    try {
      this.audioContext = new AudioContext()
      const source = this.audioContext.createMediaStreamSource(this.stream)
      this.analyser = this.audioContext.createAnalyser()
      this.analyser.fftSize = 2_048
      source.connect(this.analyser)
      await this.audioContext.audioWorklet.addModule(microphoneWorkletUrl)
      this.processor = new AudioWorkletNode(this.audioContext, 'ponywhisper-microphone', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 })
      this.silentGain = this.audioContext.createGain()
      this.silentGain.gain.value = 0
      this.processor.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
        if (data instanceof ArrayBuffer) onPcm(data, this.audioContext?.sampleRate ?? 48_000)
      }
      source.connect(this.processor)
      this.processor.connect(this.silentGain)
      this.silentGain.connect(this.audioContext.destination)
    } catch {
      await this.stop()
      throw new AudioCaptureError('microphoneProcessingUnavailable')
    }

    const meter: AudioMeter = {
      source: 'microphone',
      state: 'capturing',
      level: 0,
      sampleRateHz: settings.sampleRate ?? this.audioContext.sampleRate,
      channels: settings.channelCount ?? 1
    }
    this.publishLevel(meter)
    return meter
  }

  async stop(): Promise<AudioMeter> {
    if (this.animationFrame !== undefined) cancelAnimationFrame(this.animationFrame)
    this.animationFrame = undefined
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = undefined
    this.processor?.port.close()
    this.processor?.disconnect()
    this.processor = undefined
    this.silentGain?.disconnect()
    this.silentGain = undefined
    await this.audioContext?.close()
    this.audioContext = undefined
    this.analyser = undefined
    this.meterListener = undefined
    return { source: 'microphone', state: 'idle', level: 0 }
  }

  private publishLevel(baseMeter: AudioMeter): void {
    if (!this.analyser || !this.meterListener) return

    const samples = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(samples)
    const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
    const level = Math.min(1, Math.max(0, rms * 7))
    this.meterListener({ ...baseMeter, level })
    this.animationFrame = requestAnimationFrame(() => this.publishLevel(baseMeter))
  }
}
