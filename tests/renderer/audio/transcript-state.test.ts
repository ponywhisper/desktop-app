import { describe, expect, it } from 'vitest'
import { applyTranscriptUpdate, restoreTranscriptSegments } from '../../../src/renderer/src/features/audio/lib/transcript-state'

describe('transcript state', () => {
  it('appends a provider final-text delta without duplicating prior words', () => {
    const first = applyTranscriptUpdate({ previousFinal: '', previousProviderFinal: '', update: { source: 'system', finalText: 'hello', interimText: '' } })
    const second = applyTranscriptUpdate({ previousFinal: first.finalText, previousProviderFinal: first.providerFinalText, previousTimelineSource: 'system', update: { source: 'system', finalText: 'hello world', interimText: '' } })

    expect(first).toMatchObject({ finalText: 'hello', segment: { wordOffset: 0, characterOffset: 0, separateFromPrevious: true } })
    expect(second).toMatchObject({ finalText: 'hello world', segment: { text: ' world', wordOffset: 1, characterOffset: 5, separateFromPrevious: false } })
  })

  it('separates a fresh provider stream from prior text after reconnecting', () => {
    const result = applyTranscriptUpdate({ previousFinal: 'hello world', previousProviderFinal: null, previousTimelineSource: 'system', update: { source: 'system', finalText: 'again', interimText: '' } })
    expect(result).toMatchObject({ finalText: 'hello world again', segment: { wordOffset: 2, characterOffset: 11, separateFromPrevious: true } })
  })

  it('restores ordered cross-source SQLite segments with stable word and character offsets', () => {
    const restored = restoreTranscriptSegments([
      { id: '1', sessionId: 'session', sequence: 1, source: 'system', text: 'Hello ', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: '2', sessionId: 'session', sequence: 2, source: 'microphone', text: 'Hi', createdAt: '2026-01-01T00:00:01.000Z' },
      { id: '3', sessionId: 'session', sequence: 3, source: 'system', text: 'world', createdAt: '2026-01-01T00:00:02.000Z' }
    ])

    expect(restored.texts).toEqual({ microphone: 'Hi', system: 'Hello world' })
    expect(restored.timeline).toMatchObject([
      { source: 'system', wordOffset: 0, characterOffset: 0, separateFromPrevious: true },
      { source: 'microphone', wordOffset: 0, characterOffset: 0, separateFromPrevious: true },
      { source: 'system', wordOffset: 1, characterOffset: 6, separateFromPrevious: true }
    ])
  })
})
