import type { SessionDetails } from '../../../../shared/contracts'

type SpeakerLabels = { microphone: string; system: string }

/** Produces a portable transcript without audio, API keys, or AI answers. */
export function sessionTranscriptText(details: SessionDetails, speakers: SpeakerLabels): string {
  return details.transcriptSegments.map((segment) => `${speakers[segment.source]}: ${segment.text}`).join('\n').trim()
}

export function sessionsTranscriptText(sessions: SessionDetails[], speakers: SpeakerLabels): string {
  return sessions.map((details) => [details.session.title, sessionTranscriptText(details, speakers)].filter(Boolean).join('\n')).filter(Boolean).join('\n\n---\n\n')
}

export function sessionTranscriptFilename(details: SessionDetails): string {
  return `ponywhisper-${safeFilenamePart(details.session.title)}-${datePart(details.session.startedAt)}.txt`
}

export function sessionsTranscriptFilename(): string {
  return `ponywhisper-sessions-${datePart(new Date().toISOString())}.txt`
}

export function downloadTextFile(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function safeFilenamePart(value: string): string {
  const filename = value.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
  return filename || 'session'
}

function datePart(value: string): string { return value.slice(0, 10) || 'session' }
