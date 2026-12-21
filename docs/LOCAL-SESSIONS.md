# Local Sessions and Storage

## Lifecycle

With `saveSession: true`, PonyWhisper creates a local session when the first
audio source starts. Starting the second source joins the same session. The
session finishes only after the last active source stops. A saved session can
be opened from History and continued with the same ID. History is ordered from
newest to oldest, with up to the first three final transcript segments joined
as a short preview; raw audio is never used for that preview.

The recording controls have three states: **Play** starts or continues a
session, **Pause** stops capture without finishing it, and **Stop** opens a
choice: cancel, pause the current session, or finish it and prepare a new one.
The last choice finishes the saved session and clears the live transcript.
Opening a historical session restores it in the paused state.
The paused session can be reopened from History. Switching to another saved
session finishes the previous one and restores the selected session in a single
database transaction. The current session cannot be deleted or exported from
an individual history entry while it remains active.

A normal application quit marks a non-empty session `interrupted`. The next
launch also marks any stale non-empty `active` record as `interrupted`, ready
to be opened from History. Sessions with no final transcript segments are
deleted on normal Stop, interruption, and application startup; they never
appear in History.

## SQLite location

The Electron main process uses `app.getPath('userData')` and creates:

```text
<Electron userData>/ponywhisper.sqlite
```

On a standard macOS development installation this is normally beneath:

```text
~/Library/Application Support/ponywhisper/ponywhisper.sqlite
```

The application owns this runtime data. It is not a tracked configuration file
and is distinct from `config/settings.json` and `config/keys.json`.

## Schema

The main tables are:

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  audio_mode TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'finished', 'interrupted'))
);

CREATE TABLE gpt_answers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  anchor TEXT NOT NULL,
  context TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_gpt_answers_session
  ON gpt_answers(session_id, created_at);

CREATE TABLE transcript_segments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('microphone', 'system')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(session_id, sequence)
);
```

`transcript_segments` contains final deltas from the selected STT provider in
their original order.

## Export

History can download one saved session as a UTF-8 `.txt` transcript or export
all currently listed sessions into one `.txt` file. Each transcript preserves
the final-segment order and labels the local microphone and system-audio
participant separately. Exports deliberately omit raw audio, interim text,
API keys, and AI explanations.

## Privacy boundary

SQLite does **not** store raw audio, PCM chunks, or interim transcript tokens.
With `saveSession: true`, it stores final transcript segments, metadata, and
user-requested GPT answers. A TXT file is downloaded only after an explicit
export request from History. With
`saveSession: false`, none of these records are written; the answer context
exists only in memory while recording.

## Retention

On startup, `sessionRetentionDays` from `config/settings.json` deletes sessions
whose `started_at` is older than the cutoff. Foreign-key cascade removes their
related transcript segments and GPT answers. `0` disables automatic deletion.

## Implementation note

The implementation uses Electron's bundled `node:sqlite` (`DatabaseSync`) in
the main process. This avoids a native addon and Electron-specific rebuild
step. Electron currently labels Node SQLite experimental, so its API should be
revalidated whenever Electron is upgraded.
