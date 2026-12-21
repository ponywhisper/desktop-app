import { describe, expect, it } from 'vitest'
import type { SessionDetails } from '../../../src/shared/contracts'
import { sessionTranscriptFilename, sessionTranscriptText, sessionsTranscriptText } from '../../../src/renderer/src/features/session/session-export'

const details: SessionDetails = {
  session: { id: 'session-id', title: 'Weekly / Sync', startedAt: '2026-12-13T08:10:00.000Z', audioMode: 'headphones', status: 'finished', segmentCount: 2 },
  transcriptSegments: [
    { id: 'first', sessionId: 'session-id', sequence: 1, source: 'microphone', text: 'Первый вопрос.', createdAt: '2026-12-13T08:10:00.000Z' },
    { id: 'second', sessionId: 'session-id', sequence: 2, source: 'system', text: 'Первый ответ.', createdAt: '2026-12-13T08:10:03.000Z' }
  ],
  gptAnswers: [{ anchor: 'вопрос', context: 'Первый вопрос.', answer: 'Пояснение.' }]
}

describe('session transcript exports', () => {
  it('keeps the final transcript order, speakers, and no AI answers', () => {
    expect(sessionTranscriptText(details, { microphone: 'Вы', system: 'Собеседник' })).toBe('Вы: Первый вопрос.\nСобеседник: Первый ответ.')
  })

  it('separates sessions and creates a safe descriptive filename', () => {
    expect(sessionsTranscriptText([details, { ...details, session: { ...details.session, title: 'Другая сессия' } }], { microphone: 'You', system: 'Participant' })).toContain('\n\n---\n\nДругая сессия')
    expect(sessionTranscriptFilename(details)).toBe('ponywhisper-Weekly-Sync-2026-12-13.txt')
  })
})
