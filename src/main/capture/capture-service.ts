import type { AudioMeter, AudioSource } from '../../shared/contracts'
import { initialMeters } from '../../shared/defaults'
import { SystemAudioTap } from './system-audio-tap'
import { WindowsLoopback } from './windows-loopback'

/** Platform capture implementations will replace this temporary service. */
export class CaptureService {
  private readonly meters = new Map<AudioSource, AudioMeter>(
    initialMeters.map((meter) => [meter.source, meter])
  )
  private readonly systemAudio = process.platform === 'win32' ? new WindowsLoopback() : new SystemAudioTap()

  constructor(private readonly onSystemPcm: (pcm: ArrayBuffer, sampleRateHz: number) => void, private readonly onMeter: (meter: AudioMeter) => void, private readonly systemSampleRateHz: () => number) {}

  getAll(): AudioMeter[] {
    return [...this.meters.values()]
  }

  async start(source: AudioSource): Promise<AudioMeter> {
    if (source === 'system') {
      const sampleRateHz = this.systemSampleRateHz()
      await this.systemAudio.start(
        sampleRateHz,
        (pcm, sampleRateHz, level) => {
          const meter = { source, state: 'capturing', level, sampleRateHz, channels: 1 } satisfies AudioMeter
          this.meters.set(source, meter)
          this.onMeter(meter)
          this.onSystemPcm(pcm, sampleRateHz)
        },
        (code) => this.setError(source, code)
      )
    }
    const meter: AudioMeter = {
      source,
      state: 'capturing',
      level: 0,
      sampleRateHz: source === 'system' ? this.systemSampleRateHz() : 48_000,
      channels: 1
    }
    this.meters.set(source, meter)
    return meter
  }

  async stop(source: AudioSource): Promise<AudioMeter> {
    if (source === 'system') await this.systemAudio.stop()
    const meter: AudioMeter = { source, state: 'idle', level: 0 }
    this.meters.set(source, meter)
    return meter
  }

  private setError(source: AudioSource, error: string): void {
    const meter: AudioMeter = { source, state: 'error', level: 0, error }
    this.meters.set(source, meter)
    this.onMeter(meter)
  }
}
