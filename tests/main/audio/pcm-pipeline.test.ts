import { describe, expect, it, vi } from 'vitest'
import { PcmPipeline } from '../../../src/main/audio/pcm-pipeline'
import { defaultSettings } from '../../../src/shared/defaults'
import type { AudioSource, PcmFormat } from '../../../src/shared/contracts'

const pcm16: PcmFormat = { sampleRateHz: 1_000, channels: 1, encoding: 'pcm_s16le', chunkMs: 10 }

function createPipeline(settings = defaultSettings) {
  const frames: Array<{ source: AudioSource; frame: Uint8Array; format: PcmFormat }> = []
  return { frames, pipeline: new PcmPipeline(settings, pcm16, (source, frame, format) => frames.push({ source, frame, format })) }
}

describe('PcmPipeline', () => {
  it('buffers partial input, emits full PCM16 frames, and keeps the selected format', () => {
    const { pipeline, frames } = createPipeline()
    pipeline.start('microphone')
    vi.spyOn(Date, 'now').mockReturnValueOnce(1_000).mockReturnValueOnce(1_121)
    pipeline.push('microphone', new Float32Array(5).fill(0.5).buffer, 1_000)
    expect(frames).toHaveLength(0)

    const status = pipeline.push('microphone', new Float32Array(5).fill(-0.5).buffer, 1_000)
    expect(frames).toHaveLength(1)
    expect(frames[0]).toMatchObject({ source: 'microphone', format: pcm16 })
    expect(frames[0].frame.byteLength).toBe(20)
    expect(status?.chunksForwarded).toBe(1)
    vi.restoreAllMocks()
  })

  it('resamples audio before framing', () => {
    const { pipeline, frames } = createPipeline()
    pipeline.start('system')
    pipeline.push('system', new Float32Array(20).fill(0.25).buffer, 2_000)
    expect(frames).toHaveLength(1)
    expect(frames[0].frame.byteLength).toBe(20)
  })

  it('gates quiet microphone audio while recent system audio is active in speakers mode', () => {
    const { pipeline, frames } = createPipeline({ ...defaultSettings, audioMode: 'speakers' })
    pipeline.start('system'); pipeline.start('microphone')
    pipeline.push('system', new Float32Array(10).fill(0.04).buffer, 1_000)
    const gated = pipeline.push('microphone', new Float32Array(10).fill(0.01).buffer, 1_000)
    const forwarded = pipeline.push('microphone', new Float32Array(10).fill(0.08).buffer, 1_000)

    expect(gated?.state).toBe('echo-gated')
    expect(gated?.chunksGated).toBe(1)
    expect(forwarded?.state).toBe('forwarding')
    expect(forwarded?.chunksForwarded).toBe(1)
    expect(frames.filter((entry) => entry.source === 'microphone')).toHaveLength(1)
  })
})
