import { describe, expect, it } from 'vitest'
import { screenshotTranscript } from '../../../src/renderer/src/app/screenshot-demo'
import { copy, type InterfaceLanguage } from '../../../src/renderer/src/lib/i18n'

describe('screenshot interview', () => {
  it('provides a selectable Docker question and candidate experience in every interface language', () => {
    for (const language of Object.keys(copy) as InterfaceLanguage[]) {
      const { transcripts, timeline } = screenshotTranscript(language)
      expect(transcripts.system.finalText).toContain('Docker')
      expect(transcripts.microphone.finalText).toContain('TypeScript')
      expect(timeline.at(-1)?.source).toBe('system')
      expect(timeline.at(-1)?.text).toContain('Docker')
    }
  })
})
