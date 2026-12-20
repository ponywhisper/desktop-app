import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionStore } from '../../../src/main/storage/session-store'

let directory = ''
let store: SessionStore

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'ponywhisper-session-store-'))
  store = new SessionStore(join(directory, 'sessions.sqlite'), 0)
})

afterEach(() => {
  store.close()
  rmSync(directory, { recursive: true, force: true })
  vi.useRealTimers()
})

describe('SessionStore', () => {
  it('switches paused sessions without leaving previous sessions active', () => {
    const first = store.createSession('First', 'headphones')
    store.appendTranscriptSegment(first.id, 'microphone', 'First transcript')
    store.finish(first)
    const second = store.createSession('Second', 'speakers')
    store.appendTranscriptSegment(second.id, 'system', 'Second transcript')
    store.finish(second)

    const restoredFirst = store.switchSession(first.id)!
    expect(store.switchSession(first.id, restoredFirst)).toEqual(restoredFirst)
    const restoredSecond = store.switchSession(second.id, restoredFirst)!
    expect(store.getSession(first.id)?.session.status).toBe('finished')
    expect(store.getSession(second.id)?.session.status).toBe('active')
    store.switchSession(first.id, restoredSecond)
    expect(store.listSessions().filter((session) => session.status === 'active').map((session) => session.id)).toEqual([first.id])
    expect(store.getSession(first.id)?.transcriptSegments[0].text).toBe('First transcript')
    expect(store.getSession(second.id)?.transcriptSegments[0].text).toBe('Second transcript')
  })

  it('preserves the current session when a switch fails', () => {
    const current = store.createSession('Current', 'headphones')
    store.appendTranscriptSegment(current.id, 'microphone', 'Current transcript')
    const target = store.createSession('Target', 'speakers')
    store.appendTranscriptSegment(target.id, 'system', 'Target transcript')
    store.finish(target)

    expect(store.switchSession('missing', current)).toBeUndefined()
    vi.spyOn(store, 'resume').mockImplementationOnce(() => { throw new Error('database failure') })
    expect(() => store.switchSession(target.id, current)).toThrow('database failure')
    expect(store.getSession(current.id)?.session.status).toBe('active')
    expect(store.getSession(target.id)?.session.status).toBe('finished')
  })
  it('persists ordered final segments and AI answers, then finishes a non-empty session', () => {
    const session = store.createSession('Design review', 'speakers')
    expect(store.appendTranscriptSegment(session.id, 'microphone', '   ')).toBeUndefined()
    expect(store.appendTranscriptSegment(session.id, 'system', 'Hello')).toMatchObject({ sequence: 1, source: 'system' })
    expect(store.appendTranscriptSegment(session.id, 'microphone', 'Hi')).toMatchObject({ sequence: 2, source: 'microphone' })
    store.saveGptAnswer({ sessionId: session.id, anchor: 'Hello', context: 'Hello', answer: 'Greeting' })
    store.saveGptAnswer({ sessionId: session.id, anchor: 'Hi', context: 'Hi', answer: 'Reply' })
    store.finish(session)

    expect(store.getSession(session.id)).toMatchObject({ session: { status: 'finished', segmentCount: 2 }, transcriptSegments: [{ sequence: 1, text: 'Hello' }, { sequence: 2, text: 'Hi' }] })
    expect(store.listSessions()).toContainEqual(expect.objectContaining({ id: session.id, preview: 'Hello Hi' }))
    expect(store.loadRecentGptAnswers(session.id, 1)).toEqual(['Reply'])
  })

  it('deletes empty sessions when finishing or interrupting and preserves an interrupted transcript', () => {
    const empty = store.createSession('Empty', 'headphones')
    store.finish(empty)
    expect(store.getSession(empty.id)).toBeUndefined()

    const interruptedEmpty = store.createSession('Interrupted empty', 'headphones')
    store.interrupt(interruptedEmpty)
    expect(store.getSession(interruptedEmpty.id)).toBeUndefined()

    const saved = store.createSession('Continue', 'headphones')
    store.appendTranscriptSegment(saved.id, 'microphone', 'Saved text')
    store.interrupt(saved)
    expect(store.getSession(saved.id)?.session.status).toBe('interrupted')
    expect(store.resume(saved.id)).toMatchObject({ id: saved.id, audioMode: 'headphones' })
    expect(store.getSession(saved.id)?.session.status).toBe('active')
  })

  it('cleans up empty records left by earlier application versions at startup', () => {
    const empty = store.createSession('Legacy empty', 'headphones')
    store.close()

    store = new SessionStore(join(directory, 'sessions.sqlite'), 0)
    expect(store.getSession(empty.id)).toBeUndefined()
  })

  it('removes sessions older than the configured retention window at startup', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const old = store.createSession('Old', 'headphones')
    store.appendTranscriptSegment(old.id, 'system', 'Old text')
    store.close()

    vi.setSystemTime(new Date('2026-02-02T00:00:00.000Z'))
    store = new SessionStore(join(directory, 'sessions.sqlite'), 30)
    expect(store.listSessions()).toEqual([])
  })

  it('clears completed history while preserving the active session', () => {
    const completed = store.createSession('Completed', 'headphones')
    store.appendTranscriptSegment(completed.id, 'system', 'Saved text')
    store.finish(completed)
    const active = store.createSession('Active', 'speakers')
    store.appendTranscriptSegment(active.id, 'microphone', 'Current text')

    store.clearHistory()

    expect(store.getSession(completed.id)).toBeUndefined()
    expect(store.getSession(active.id)?.session.status).toBe('active')
  })
})
