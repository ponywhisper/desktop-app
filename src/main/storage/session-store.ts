import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { AudioMode, AudioSource, SavedSession, SavedTranscriptSegment, SessionDetails, SessionStatus } from '../../shared/contracts'

export type LocalSession = {
  id: string
  title: string
  startedAt: string
  audioMode: AudioMode
}

export type GptAnswer = {
  id: string
  sessionId: string
  anchor: string
  context: string
  answer: string
  createdAt: string
}

/** Local-only durable session history. Audio is never written to disk. */
export class SessionStore {
  private readonly database: DatabaseSync

  constructor(databasePath: string, retentionDays: number) {
    mkdirSync(dirname(databasePath), { recursive: true })
    this.database = new DatabaseSync(databasePath)
    this.database.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        audio_mode TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('active', 'finished', 'interrupted'))
      );
      CREATE TABLE IF NOT EXISTS gpt_answers (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        anchor TEXT NOT NULL,
        context TEXT NOT NULL,
        answer TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gpt_answers_session ON gpt_answers(session_id, created_at);
      CREATE TABLE IF NOT EXISTS transcript_segments (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        sequence INTEGER NOT NULL,
        source TEXT NOT NULL CHECK(source IN ('microphone', 'system')),
        text TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(session_id, sequence)
      );
      CREATE INDEX IF NOT EXISTS idx_transcript_segments_session ON transcript_segments(session_id, sequence);
    `)
    this.finishStaleSessions()
    this.removeEmptySessions()
    this.removeExpiredSessions(retentionDays)
  }

  createSession(title: string, audioMode: AudioMode): LocalSession {
    const session: LocalSession = { id: randomUUID(), title, startedAt: new Date().toISOString(), audioMode }
    this.database.prepare(`
      INSERT INTO sessions (id, title, started_at, audio_mode, status)
      VALUES (?, ?, ?, ?, 'active')
    `).run(session.id, session.title, session.startedAt, session.audioMode)
    return session
  }

  finish(session: LocalSession): void {
    if (this.deleteIfEmpty(session.id)) return
    this.database.prepare(`
      UPDATE sessions SET status = 'finished', ended_at = ?
      WHERE id = ? AND status = 'active'
    `).run(new Date().toISOString(), session.id)
  }

  interrupt(session: LocalSession): void {
    if (this.deleteIfEmpty(session.id)) return
    this.database.prepare(`
      UPDATE sessions SET status = 'interrupted', ended_at = ?
      WHERE id = ? AND status = 'active'
    `).run(new Date().toISOString(), session.id)
  }

  appendTranscriptSegment(sessionId: string, source: AudioSource, text: string): SavedTranscriptSegment | undefined {
    if (!text.trim()) return undefined
    const createdAt = new Date().toISOString()
    const row = this.database.prepare('SELECT COALESCE(MAX(sequence), 0) + 1 AS next_sequence FROM transcript_segments WHERE session_id = ?').get(sessionId) as { next_sequence?: number } | undefined
    const segment: SavedTranscriptSegment = { id: randomUUID(), sessionId, sequence: Number(row?.next_sequence ?? 1), source, text, createdAt }
    this.database.prepare(`
      INSERT INTO transcript_segments (id, session_id, sequence, source, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(segment.id, segment.sessionId, segment.sequence, segment.source, segment.text, segment.createdAt)
    return segment
  }

  listSessions(): SavedSession[] {
    return this.database.prepare(`
      SELECT sessions.id, sessions.title, sessions.started_at, sessions.ended_at, sessions.audio_mode, sessions.status,
        COUNT(transcript_segments.id) AS segment_count,
        (SELECT group_concat(text, ' ') FROM (
          SELECT text FROM transcript_segments WHERE session_id = sessions.id ORDER BY sequence ASC LIMIT 3
        )) AS preview
      FROM sessions LEFT JOIN transcript_segments ON transcript_segments.session_id = sessions.id
      GROUP BY sessions.id
      ORDER BY sessions.started_at DESC
    `).all().map((row) => toSavedSession(row as Record<string, unknown>))
  }

  getSession(id: string): SessionDetails | undefined {
    const sessionRow = this.database.prepare(`
      SELECT sessions.id, sessions.title, sessions.started_at, sessions.ended_at, sessions.audio_mode, sessions.status,
        COUNT(transcript_segments.id) AS segment_count
      FROM sessions LEFT JOIN transcript_segments ON transcript_segments.session_id = sessions.id
      WHERE sessions.id = ? GROUP BY sessions.id
    `).get(id) as Record<string, unknown> | undefined
    if (!sessionRow) return undefined
    const transcriptSegments = this.database.prepare(`
      SELECT id, session_id, sequence, source, text, created_at
      FROM transcript_segments WHERE session_id = ? ORDER BY sequence ASC
    `).all(id).map((row) => toTranscriptSegment(row as Record<string, unknown>))
    const gptAnswers = this.database.prepare(`
      SELECT anchor, context, answer FROM gpt_answers WHERE session_id = ? ORDER BY created_at ASC
    `).all(id).map((row) => {
      const value = row as Record<string, unknown>
      return { anchor: String(value.anchor), context: String(value.context), answer: String(value.answer) }
    })
    return { session: toSavedSession(sessionRow), transcriptSegments, gptAnswers }
  }

  resume(id: string): LocalSession | undefined {
    const row = this.database.prepare('SELECT id, title, started_at, audio_mode FROM sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!row) return undefined
    this.database.prepare(`UPDATE sessions SET status = 'active', ended_at = NULL WHERE id = ?`).run(id)
    return { id: String(row.id), title: String(row.title), startedAt: String(row.started_at), audioMode: row.audio_mode === 'speakers' ? 'speakers' : 'headphones' }
  }

  /** Switch paused sessions atomically so only the current one remains active. */
  switchSession(id: string, current?: LocalSession): LocalSession | undefined {
    const exists = this.database.prepare('SELECT 1 FROM sessions WHERE id = ?').get(id)
    if (!exists) return undefined
    if (current?.id === id) return current

    this.database.exec('BEGIN IMMEDIATE')
    try {
      if (current) this.finish(current)
      const resumed = this.resume(id)
      this.database.exec('COMMIT')
      return resumed
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  deleteSession(id: string): void { this.database.prepare('DELETE FROM sessions WHERE id = ?').run(id) }

  /** Deletes completed and interrupted sessions while preserving a recording in progress. */
  clearHistory(): void { this.database.prepare("DELETE FROM sessions WHERE status != 'active'").run() }

  /** Applies the configured retention period immediately as well as at startup. */
  applyRetention(retentionDays: number): void { this.removeExpiredSessions(retentionDays) }

  saveGptAnswer(input: Omit<GptAnswer, 'id' | 'createdAt'>): GptAnswer {
    const answer: GptAnswer = { id: randomUUID(), createdAt: new Date().toISOString(), ...input }
    this.database.prepare(`
      INSERT INTO gpt_answers (id, session_id, anchor, context, answer, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(answer.id, answer.sessionId, answer.anchor, answer.context, answer.answer, answer.createdAt)
    return answer
  }

  loadRecentGptAnswers(sessionId: string, limit: number): string[] {
    const safeLimit = Math.max(0, Math.floor(limit))
    return this.database.prepare(`
      SELECT answer FROM (
        SELECT answer, created_at FROM gpt_answers
        WHERE session_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      ) ORDER BY created_at ASC
    `).all(sessionId, safeLimit).map((row) => String(row.answer))
  }

  close(): void {
    this.database.close()
  }

  private finishStaleSessions(): void {
    this.database.prepare(`
      UPDATE sessions SET status = 'interrupted', ended_at = ?
      WHERE status = 'active'
    `).run(new Date().toISOString())
  }

  /** Empty sessions are not useful history, regardless of how they ended. */
  private removeEmptySessions(): void {
    this.database.prepare(`
      DELETE FROM sessions
      WHERE NOT EXISTS (SELECT 1 FROM transcript_segments WHERE transcript_segments.session_id = sessions.id)
    `).run()
  }

  private deleteIfEmpty(sessionId: string): boolean {
    const segmentCount = this.database.prepare('SELECT COUNT(*) AS count FROM transcript_segments WHERE session_id = ?').get(sessionId) as { count?: number } | undefined
    if (Number(segmentCount?.count ?? 0) > 0) return false
    this.deleteSession(sessionId)
    return true
  }

  private removeExpiredSessions(retentionDays: number): void {
    if (!Number.isFinite(retentionDays) || retentionDays <= 0) return
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString()
    this.database.prepare('DELETE FROM sessions WHERE started_at < ?').run(cutoff)
  }
}

function toSavedSession(row: Record<string, unknown>): SavedSession {
  const status: SessionStatus = row.status === 'active' || row.status === 'interrupted' ? row.status : 'finished'
  return {
    id: String(row.id), title: String(row.title), startedAt: String(row.started_at),
    ...(typeof row.ended_at === 'string' ? { endedAt: row.ended_at } : {}),
    audioMode: row.audio_mode === 'speakers' ? 'speakers' : 'headphones', status,
    segmentCount: Number(row.segment_count ?? 0),
    ...(typeof row.preview === 'string' ? { preview: row.preview } : {})
  }
}

function toTranscriptSegment(row: Record<string, unknown>): SavedTranscriptSegment {
  return { id: String(row.id), sessionId: String(row.session_id), sequence: Number(row.sequence), source: row.source === 'microphone' ? 'microphone' : 'system', text: String(row.text), createdAt: String(row.created_at) }
}
