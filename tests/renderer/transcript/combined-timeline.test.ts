import { describe, expect, it } from 'vitest'
import { combinedEntries } from '../../../src/renderer/src/features/transcript/TranscriptWorkspace'

describe('combined transcript timeline', () => {
  it('keeps an earlier participant interim phrase before a later final microphone phrase', () => {
    const entries = combinedEntries(
      [{ source: 'microphone', text: 'I speak last.', wordOffset: 0, characterOffset: 0, separateFromPrevious: true, sequence: 2 }],
      {
        microphone: { source: 'microphone', finalText: 'I speak last.', interimText: '' },
        system: { source: 'system', finalText: '', interimText: 'Participant draft.' }
      },
      { microphone: null, system: 1 }
    )

    expect(entries.map((entry) => entry.text)).toEqual(['Participant draft.', 'I speak last.'])
    expect(entries.map((entry) => entry.source)).toEqual(['system', 'microphone'])
  })

  it('puts a newer interim phrase after earlier finalized text', () => {
    const entries = combinedEntries(
      [{ source: 'system', text: 'Earlier final.', wordOffset: 0, characterOffset: 0, separateFromPrevious: true, sequence: 1 }],
      {
        microphone: { source: 'microphone', finalText: '', interimText: 'Newer live speech.' },
        system: { source: 'system', finalText: 'Earlier final.', interimText: '' }
      },
      { microphone: 2, system: null }
    )

    expect(entries.map((entry) => entry.text)).toEqual(['Earlier final.', 'Newer live speech.'])
  })
})
