import { describe, expect, it } from 'vitest'
import { assertAudioSource, assertSampleRate, assertSessionId, isValidDetailedAnswer, isValidExplanationRequest, isValidPcm } from '../../../src/main/ipc/validation'

describe('IPC validation', () => {
  it('accepts only known audio sources and supported sample rates', () => {
    expect(() => assertAudioSource('microphone')).not.toThrow()
    expect(() => assertAudioSource('desktop')).toThrow('Invalid IPC audio source.')
    expect(() => assertSampleRate(48_000)).not.toThrow()
    expect(() => assertSampleRate(0)).toThrow('Invalid IPC sample rate.')
    expect(() => assertSampleRate(192_001)).toThrow('Invalid IPC sample rate.')
  })

  it('bounds PCM payloads before the pipeline receives them', () => {
    expect(isValidPcm(new Float32Array([0, 0]).buffer)).toBe(true)
    expect(isValidPcm(new ArrayBuffer(0))).toBe(false)
    expect(isValidPcm(new ArrayBuffer(6))).toBe(false)
    expect(isValidPcm(new ArrayBuffer(1_048_580))).toBe(false)
  })

  it('validates bounded explanation and session inputs', () => {
    expect(isValidExplanationRequest({ source: 'microphone', anchor: 'term', wordIndex: 0, transcriptText: 'A term' })).toBe(true)
    expect(isValidExplanationRequest({ source: 'unknown', anchor: 'term', wordIndex: 0, transcriptText: 'A term' })).toBe(false)
    expect(isValidExplanationRequest({ source: 'system', anchor: 'term', wordIndex: -1, transcriptText: 'A term' })).toBe(false)
    expect(isValidDetailedAnswer('Explanation')).toBe(true)
    expect(isValidDetailedAnswer('   ')).toBe(false)
    expect(() => assertSessionId('d7e07ab8-7ea0-4e6d-8874-aedeb384913f')).not.toThrow()
    expect(() => assertSessionId('not-a-session')).toThrow('Invalid IPC session identifier.')
  })
})
