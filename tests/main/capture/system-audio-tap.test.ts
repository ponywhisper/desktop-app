import { describe, expect, it } from 'vitest'
import { pcm16ToFloat32, supportsSystemAudioTap } from '../../../src/main/capture/system-audio-tap'

describe('Core Audio Tap PCM adapter', () => {
  it('converts signed 16-bit little-endian mono PCM to float samples without losing an odd byte', () => {
    const bytes = new Uint8Array([0x00, 0x80, 0xff, 0x7f, 0x34])
    const result = pcm16ToFloat32(bytes)

    expect([...result.samples]).toEqual([-1, 1])
    expect([...result.remainder]).toEqual([0x34])
  })

  it('requires macOS 14.2 / Darwin 23.2 or newer', () => {
    expect(supportsSystemAudioTap('23.1.0')).toBe(false)
    expect(supportsSystemAudioTap('23.2.0')).toBe(true)
    expect(supportsSystemAudioTap('24.0.0')).toBe(true)
  })
})
