import type { AudioMeter, AudioSource } from '../../../../../shared/contracts'

type MeterListener = (meter: AudioMeter) => void
type PcmListener = (pcm: ArrayBuffer, sampleRateHz: number) => void

/** Browser-only fake source: no media permissions, no audio output, no network. */
export class BrowserMediaCapture {
  private readonly timers = new Map<AudioSource, number>()

  async start(source: AudioSource, onMeter: MeterListener, onPcm: PcmListener): Promise<AudioMeter> {
    await this.stop(source)
    let phase = source === 'microphone' ? 0 : Math.PI / 3
    const meter: AudioMeter = { source, state: 'capturing', level: 0.2, sampleRateHz: 48_000, channels: 1 }
    const timer = window.setInterval(() => {
      phase += 0.18
      const level = 0.06 + (Math.sin(phase) + 1) * 0.13
      onMeter({ ...meter, level })
      const samples = new Float32Array(960)
      for (let index = 0; index < samples.length; index += 1) samples[index] = Math.sin(phase + index / 13) * level
      onPcm(samples.buffer, 48_000)
    }, 20)
    this.timers.set(source, timer)
    return meter
  }

  async stop(source: AudioSource): Promise<AudioMeter> {
    const timer = this.timers.get(source)
    if (timer !== undefined) window.clearInterval(timer)
    this.timers.delete(source)
    return { source, state: 'idle', level: 0 }
  }
}
