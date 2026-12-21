# Architecture

## Security boundary

The renderer is an untrusted UI layer. It has no filesystem access, Node.js APIs, SQLite access, or unrestricted Electron IPC. Users can enter API keys in Settings; those values pass through the typed bridge to the main process, but stored keys are not returned to the renderer.

`contextIsolation`, `sandbox`, and `nodeIntegration: false` are enabled in the Electron window. The preload script is bundled as CommonJS because Electron's sandbox reliably supports this preload format, and it exposes only an explicit `window.ponyWhisper` API:

- `app.bootstrap()` reads safe startup data; `app.openSupport()` opens the
  project support URL for the saved interface language in the default browser without accepting a URL from
  the renderer; browser demo mode opens it in a separate protected tab;
- `audio.*` starts and stops a known source, accepts PCM, and reports pipeline state;
- `stt.*` delivers status and transcript updates;
- `explanation.*` requests a brief or detailed explanation;
- `sessions.*` lists, restores, finishes, deletes individual local sessions, and clears completed session history while preserving an active recording.

Provider clients, secret-file access, storage, and prompt construction remain
in the main process. Microphone capture runs in the renderer; system-audio
capture runs in a native helper. The renderer can send PCM from one of
the two known sources and a user-selected word with its transcript context, but
never receives provider keys or arbitrary provider configuration.

IPC boundaries validate relevant inputs independently of their TypeScript declarations: source names are allowlisted, audio sample rates and
PCM payload size are bounded, explanation requests are structurally checked,
and session identifiers must be UUIDs. Invalid audio events are ignored;
invalid request/response calls fail before touching storage or a provider.

## Application lifecycle

PonyWhisper has no menu-bar or background mode. Closing its final application
window quits the process on macOS as well as other platforms. The normal
`before-quit` path interrupts an unfinished session, closes local storage, and
stops the system-audio helper before allowing Electron to exit.

## Audio abstraction

`AudioSource` contains exactly two channels:

- `microphone` — local speaker;
- `system` — remote participant / system audio.

The UI and STT pipeline depend on this common abstraction. Capture is
platform-specific:

- macOS 14.2+: microphone permission plus System Audio Recording Only / Core Audio Tap validation;
- Windows: microphone capture and a native WASAPI loopback helper capture two independent audio streams. Test capture and device changes on target hardware.

This avoids leaking OS-specific audio details into the UI or transcription providers.

### Microphone capture

Microphone capture uses Chromium's `getUserMedia` in the renderer because it is
the browser-owned media API. The renderer receives only the live `MediaStream`,
calculates a level meter, and sends the stream to an `AudioWorkletNode`.
The worklet runs outside the renderer UI thread, mixes it to mono Float32 PCM
in 1,024-sample frames, and transfers those frames through the typed bridge.
Before capture, the renderer asks the main
process to request macOS microphone permission.

### System-audio capture

On Windows, `windows-loopback.exe` captures only the default output device via
WASAPI shared-mode loopback, mixes it to mono float PCM, and reports its actual
sample rate to the main-process pipeline. A stdin command stops the helper. It
does not capture the screen. Device changes currently end the capture and must
be tested on Windows. Build the x64 helper using `npm run build:windows-helper`
with MinGW-w64 installed; `npm run package:win:x64` includes it in the Windows
installer and ZIP.

On macOS 14.2+, system audio is captured in the main process by the bundled
Swift `audiotee` helper. It uses Apple Core Audio Tap, writes mono signed
16-bit PCM to stdout, and the main process converts it to Float32 before
passing it into the common PCM/STT pipeline. The renderer never calls
`getDisplayMedia`; no screen or video data is requested or retained.

Core Audio Tap requires only **System Audio Recording Only** permission and
`NSAudioCaptureUsageDescription` in the packaged app's `Info.plist`. Restart
PonyWhisper after granting that permission. The packaged app declares macOS
14.2 as its minimum supported version because the audio-only API is unavailable
before that release. The helper is launched by the app, so an installed build
is attributed to PonyWhisper rather than to a screen-recording workflow.
Stopping waits for the helper to exit: after five seconds it escalates from
SIGTERM to SIGKILL, and reports a failure if no exit arrives within eight
seconds. A failed stop restores the session controls and preserves the session
instead of remaining indefinitely in the stopping state.

### PCM preparation and echo gate

Microphone PCM passes through the typed preload bridge; the native system-audio helper sends PCM directly to the main process. The main-process `PcmPipeline` resolves the selected STT capture profile from `settings.json` and `models.json`, resamples when required, encodes Float32 or PCM16 frames, and groups them into the profile's target chunk duration.

No PCM is persisted. The main process creates one independent provider stream
per active source. The selected profile determines both the PCM format and its
sink:

| Provider | Models | Transport | Audio contract |
| --- | --- | --- | --- |
| Soniox | `stt-rt-v6` | WebSocket | Float32 PCM, 48 or 24 kHz |
| OpenAI | `gpt-live-transcribe` | Realtime WebSocket | PCM16, 24 kHz |
| Deepgram | `nova-3` | WebSocket | Linear16, 16 kHz |
| Google | `gemini-3.5-transcribe-live` | Live WebSocket | PCM16, 16 kHz |

The combined transcript orders final and still-live (`interim`) fragments by
one renderer-side STT event sequence. An unfinished phrase is therefore shown
where it was last updated, rather than being appended after a later final
phrase from the other source.

Live adapters queue a bounded amount of audio while connecting and reconnect
with exponential backoff when their profile permits it. Each active realtime
WebSocket also receives a protocol `ping` every 5 seconds; no `pong` for 10
seconds terminates that socket and enters the normal reconnect path. Therefore
the UI reports the availability of the selected STT service—not a potentially
stale operating-system internet flag—and shows recovery only after all active
audio-source sockets are streaming again. Gemini rotates each
source connection before its session limit, replays a short audio tail, and
deduplicates the handoff text. At stop, it sends `audioStreamEnd` and keeps the
socket open for a bounded finalization window, so a final input-transcription
event reaches SQLite before the session is finished. Interim text still remains
display-only by design. Provider-specific protocol details belong in their
adapter code and `models.json`, rather than in separate stage documents.

When `audioMode` is `speakers`, the pipeline applies a conservative first echo gate. Recent active system audio suppresses a lower-level microphone chunk; a microphone chunk significantly louder than the system reference still passes, so an interruption is less likely to be lost. The UI shows the localized pipeline status for each source. This is intentionally an audio-level gate, independent of any later transcript duplicate handling.

## AI explanations and local history

When the user selects a transcript word, the main process builds a bounded
context window and asks the configured OpenAI, Gemini, or Anthropic model for a
brief explanation. A detailed request expands the preceding brief answer.
Provider keys remain in `keys.json`; prompt construction and provider errors
never cross the security boundary as raw secrets.

With `saveSession: true`, final transcript deltas and requested explanations
are saved to SQLite in Electron's per-user data directory. Raw audio, PCM, and
interim transcript text are never stored. See [local sessions](LOCAL-SESSIONS.md)
for the lifecycle and retention policy.

## Configuration policy

At first start, the main process migrates `config/settings.json` and local
`config/keys.json` into `<userData>/config/`, then reads and writes only that
writable per-user location. `config/keys.example.json` supplies an empty file
when no local keys exist. `config/models.json` remains a versioned bundled
provider catalogue and is structurally validated at startup. Settings still
reach the renderer only through the safe bootstrap contract.

## Repository layout and dependencies

```text
src/main/       Electron lifecycle, audio, providers, configuration, and storage
src/preload/    Explicit IPC bridge
src/renderer/   React interface, host client, and browser mock
src/shared/     Cross-process contracts and shared language definitions
native/         Windows audio helper source
config/         Bundled defaults and provider catalog; local secrets are ignored
tests/          Main-process and renderer tests
docs/           Maintainer and user-facing reference material
```

Feature components use `PonyWhisperClient`, which selects the Electron bridge
or the browser mock. Main and preload must not depend on renderer code; the
renderer must not access Node.js, SQLite, or arbitrary Electron APIs. Shared
contracts remain platform-independent. Keep feature-specific UI in its feature
folder and shared visual primitives in the renderer components layer.
