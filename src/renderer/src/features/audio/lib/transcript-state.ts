import type { AudioSource, SavedTranscriptSegment, TranscriptUpdate } from '../../../../../shared/contracts'

export type TranscriptSegment = { source: AudioSource; text: string; wordOffset: number; characterOffset: number; separateFromPrevious: boolean; sequence: number }
export type TranscriptTexts = Record<AudioSource, string>

export function emptyTranscriptTexts(): TranscriptTexts { return { microphone: '', system: '' } }

/** Derives persistent text and an optional timeline item from one provider update. */
export function applyTranscriptUpdate(input: { previousFinal: string; previousProviderFinal: string | null; previousTimelineSource?: AudioSource; sequence?: number; update: TranscriptUpdate }): { finalText: string; providerFinalText: string; segment?: TranscriptSegment } {
  const previousProviderFinal = input.previousProviderFinal
  const continuesProviderText = previousProviderFinal !== null && input.update.finalText.startsWith(previousProviderFinal)
  const appended = continuesProviderText ? input.update.finalText.slice(previousProviderFinal!.length) : input.update.finalText
  const finalText = continuesProviderText ? `${input.previousFinal}${appended}` : appendTranscript(input.previousFinal, appended)
  const segment = appended ? {
    source: input.update.source,
    text: appended,
    wordOffset: countWords(input.previousFinal),
    characterOffset: input.previousFinal.length,
    separateFromPrevious: !continuesProviderText || input.previousTimelineSource !== input.update.source,
    sequence: input.sequence ?? 0
  } : undefined
  return { finalText, providerFinalText: input.update.finalText, ...(segment ? { segment } : {}) }
}

/** Restores stored final deltas in their cross-source SQLite sequence. */
export function restoreTranscriptSegments(segments: SavedTranscriptSegment[]): { texts: TranscriptTexts; timeline: TranscriptSegment[] } {
  const texts = emptyTranscriptTexts()
  const timeline: TranscriptSegment[] = []
  for (const segment of segments) {
    const previous = texts[segment.source]
    timeline.push({ source: segment.source, text: segment.text, wordOffset: countWords(previous), characterOffset: previous.length, separateFromPrevious: timeline.at(-1)?.source !== segment.source, sequence: segment.sequence })
    texts[segment.source] = `${previous}${segment.text}`
  }
  return { texts, timeline }
}

function countWords(text: string): number { return text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0 }

function appendTranscript(previous: string, appended: string): string {
  if (!previous) return appended
  if (!appended) return previous
  return `${previous.trimEnd()} ${appended.trimStart()}`
}
