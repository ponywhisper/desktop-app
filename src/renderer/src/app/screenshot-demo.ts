import type { AudioSource, TranscriptUpdate } from '../../../shared/contracts'
import type { TranscriptSegment } from '../features/audio/useAudioCapture'
import { screenshotDockerQuestion, screenshotInterview, type InterfaceLanguage } from '../lib/i18n'

export function screenshotTranscript(language: InterfaceLanguage): { transcripts: Record<AudioSource, TranscriptUpdate>; timeline: TranscriptSegment[] } {
  const [greeting, introduction, experienceQuestion, experience] = screenshotInterview[language]
  const exchanges: Array<{ source: AudioSource; text: string }> = [
    { source: 'system', text: greeting }, { source: 'microphone', text: introduction },
    { source: 'system', text: experienceQuestion }, { source: 'microphone', text: experience },
    { source: 'system', text: screenshotDockerQuestion[language] }
  ]
  const texts: Record<AudioSource, string> = { microphone: '', system: '' }
  const timeline: TranscriptSegment[] = []
  for (const [sequence, entry] of exchanges.entries()) {
    const text = `${texts[entry.source] ? ' ' : ''}${entry.text}`
    const characterOffset = texts[entry.source].length
    const wordOffset = texts[entry.source].match(/[\p{L}\p{N}]+/gu)?.length ?? 0
    texts[entry.source] += text
    timeline.push({ source: entry.source, text, characterOffset, wordOffset, sequence, separateFromPrevious: sequence > 0 })
  }
  return { transcripts: { microphone: { source: 'microphone', finalText: texts.microphone, interimText: '' }, system: { source: 'system', finalText: texts.system, interimText: '' } }, timeline }
}
