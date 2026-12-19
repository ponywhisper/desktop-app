# PonyWhisper Configuration

This is the authoritative reference for PonyWhisper configuration. Preferences,
the provider catalogue, and secrets are deliberately separate.

| File | Purpose | Git status | Current runtime status |
| --- | --- | --- | --- |
| `settings.json` in `<userData>/config/` | User preferences and selected models | Local | Loaded at Electron startup |
| `config/models.json` | Provider, model, transport, and capture contracts | Versioned | Structurally validated at Electron startup |
| `keys.json` in `<userData>/config/` | API secrets | Local | Read only by selected STT/AI adapters in Electron main |
| `config/keys.example.json` | Empty secret template | Versioned | Template for a local `keys.json` |

## Where configuration is read

At first launch PonyWhisper copies `config/settings.json` and the local
`config/keys.json` (or `keys.example.json` when no keys exist) into
`<userData>/config/`. Subsequent launches read and write only this per-user
directory, so updating the packaged application never overwrites preferences or
secrets. The initial interface language follows a supported system locale; unsupported
locales fall back to English. On completing first-run setup, the conversation
language follows the selected interface language. No STT or
explanation model is selected by default. `config/models.json` remains bundled
with the application.

For a standard macOS installation, `<userData>` is normally
`~/Library/Application Support/ponywhisper`. During development, editing a
repository `config/settings.json` or `config/keys.json` affects only the first
run for a fresh user-data directory; remove that directory when intentionally
testing first-run migration.

## `settings.json`

`default-settings.json` is the source of defaults used by the settings dialog's
**Reset** action. Reset deliberately preserves both languages, the selected
models, theme, and all API keys.

The dialog's **Save** action validates and writes non-secret settings to this
`settings.json` file through Electron's main-process IPC boundary. Saving is
unavailable while recording is active; `keys.json` is never read or written by
this action.

While recording, the settings dialog is read-only, except for the visual theme,
which applies immediately. Its footer explains that the session must be stopped
before settings can be changed. A paused session has no active streams, so it
is editable like an idle session: saved capture, model, language, and key
changes are applied when recording resumes. A session that was already being
saved continues to persist its transcript until it is finished, even if the
Save history option is changed while paused.

Each time the settings dialog opens, it reloads the current saved configuration
and starts on the General section. Clicking its backdrop or pressing Escape
does not close it. The close button asks whether to save, discard, or continue
editing when the dialog has unsaved changes. The same guarded close is available
through the **Exit** button; **Reset settings** is in the General section's
Default settings block. A toast notification appears in the lower-right corner
after a successful or failed save.

```json
{
    "interfaceLanguage": "English",
    "conversationLanguage": "en",
  "topic": "Web development",
  "briefStyle": "default",
  "detailedStyle": "plain",
  "saveSession": true,
  "audioMode": "speakers",
  "contextWordsBefore": 20,
  "contextWordsAfter": 10,
  "previousAnswersCount": 5,
  "briefMaxSentences": 2,
  "detailedMaxSentences": 4,
  "maxWordsPerSentence": 20,
  "briefMaxOutputTokens": 250,
  "detailedMaxOutputTokens": 300,
  "sessionRetentionDays": 30,
  "aimodels": {
    "stt": { "modelId": "", "modeId": "" },
    "base": { "modelId": "", "modeId": "" }
  }
}
```

| Field | Values | Status and effect |
| --- | --- | --- |
| `interfaceLanguage` | Supported interface language identifier | Selects the renderer localization; see [localization](LOCALIZATION.md). |
| `conversationLanguage` | Language code such as `en`, `ru`, `ja`, or `pt-BR` | Used as an STT language hint where supported and as the AI answer language. Legacy `Russian` and `English` values are read as `ru` and `en`; unsupported values fall back to `en`. |
| `topic` | Any string | Included in brief-explanation prompts to resolve ambiguity. |
| `briefStyle`, `detailedStyle` | `default`, `plain` | Select prompt wording for the two explanation types. |
| `saveSession` | Boolean | Persists the session, final transcript segments and GPT answers in the local SQLite history. With `false`, GPT keeps its answer context only in memory until recording stops. |
| `audioMode` | `speakers`, `headphones` | `speakers` enables WebRTC echo cancellation and noise suppression for the microphone; `headphones` disables them. |
| `contextWordsBefore`, `contextWordsAfter` | Non-negative integers | Bounds the context around the selected word. |
| `previousAnswersCount` | `1`–`10` in the interface | Limits prior answers supplied to the short-explanation prompt. |
| `briefMaxSentences` | Positive integer | Requested limit for a concise AI response. |
| `detailedMaxSentences` | Positive integer | Maximum number of sentences in a detailed explanation. The sentence count is enforced after the response at a sentence boundary. The legacy `detailedMaxParagraphs` is read once as twice as many sentences for compatibility. |
| `maxWordsPerSentence` | Positive integer | Maximum words requested in each brief or detailed sentence. Default: `20`. |
| `briefMaxOutputTokens` | Positive integer | Output-token budget for a short explanation. |
| `detailedMaxOutputTokens` | Positive integer | Output-token budget for a detailed explanation. |
| `sessionRetentionDays` | `0` or a positive integer | Deletes expired local sessions and their GPT answers when PonyWhisper starts and immediately after a new period is saved. `0` disables automatic cleanup. |
| `aimodels.stt` | `modelId`, `modeId` | Selected STT profile. Empty on first launch; choose Soniox, Deepgram Nova-3, OpenAI Realtime `gpt-live-transcribe`, or Gemini Live `gemini-3.5-transcribe-live` in Settings. |
| `aimodels.base` | `modelId`, `modeId` | Selected explanation model. Empty on first launch; choose OpenAI, Gemini, or Anthropic in Settings. |

PonyWhisper validates the required top-level sections. Missing optional values use
built-in defaults; an invalid JSON document or invalid `aimodels` shape prevents
the application from starting, rather than silently using an unknown model.
Older settings that still select `openai.gpt-transcribe` are migrated in memory to
the realtime `openai.gpt-live-transcribe` profile.

The **AI models** settings section rechecks each selected STT and explanation
model whenever it opens. This refreshes the visible success or error marker if
an API key was removed, changed, expired, or the provider no longer allows the
model. The check distinguishes a missing or invalid key, a network connection
failure, provider rate limits, unavailable models, and other provider errors.
The session controls repeat the same check at startup and after model or key
changes: the idle status is shown only when both selected models are available.
The Play control remains disabled until this verification succeeds for both the
STT and explanation models.

## `models.json`

Model IDs use `provider.model`, for example `soniox.stt-rt-v6`. Providers keep
separate `stt` and `base` groups so a transcription model cannot accidentally be
used as an explanation model.

| Purpose | `modelId` | `modeId` | Contract |
| --- | --- | --- | --- |
| STT | `soniox.stt-rt-v6` | `default`, `48k` | Mono Float32 PCM at 48 kHz. |
| STT | `soniox.stt-rt-v6` | `24k` | Local 48 kHz → 24 kHz conversion before sending Float32 PCM. |
| STT | `openai.gpt-live-transcribe` | `default` | Mono Float32 48 kHz → PCM16 24 kHz for OpenAI Realtime. |
| STT | `deepgram.nova-3` | `default` | Mono Float32 48 kHz → Linear16 16 kHz for Deepgram live transcription with 400 ms endpointing. |
| STT | `google.gemini-3.5-transcribe-live` | `default` | Mono Float32 48 kHz → PCM16 16 kHz for Gemini Live. `VERBATIM` transcript mode and automatic VAD use a 500 ms silence threshold for low-latency final segments. Each source rotates its Live WebSocket after 9:30; PonyWhisper waits for the replacement setup, replays one second of PCM, and removes the repeated transcript prefix. |
| Explanations | `openai.gpt-6-luna` | `default` | `reasoningEffort: none`, `verbosity: low`. |
| Explanations | `openai.gpt-6-luna` | `fast` | Same controls with `serviceTier: fast`. |
| Explanations | `google.gemini-3.5-flash-lite` | `fast` | Gemini GenerateContent API with `thinkingLevel: MINIMAL` for the lowest latency. Uses the shared output-token budgets directly. |
| Explanations | `anthropic.claude-haiku-5-5` | `fast` | Anthropic Messages API with `thinking: disabled` and `effort: low` for minimum latency. Uses the shared output-token budgets directly. |

Every model entry declares its adapter, transport, endpoint, API model, capture
format, and supported modes. The live browser capture sends PCM only through
the Electron main process to the active provider; it never exposes a provider
key to the renderer.

`google.gemini-3.5-flash-lite` uses the Gemini Developer API `GenerateContent`
endpoint and authenticates with `googleApiKey` through the `x-goog-api-key`
header. It does not use the OpenAI-compatible endpoint.

`anthropic.claude-haiku-5-5` uses Anthropic's Messages API and authenticates
with `claudeApiKey` through the `x-api-key` header. The `fast` profile disables
thinking, so the complete configured output-token budget is available to the
visible explanation.

When a mode is not selected, profile resolution uses the model’s
`defaultModeId` from this catalog.

## `keys.json`

For local development before the first run, create a repository secret file
from the safe template:

```bash
cp config/keys.example.json config/keys.json
chmod 600 config/keys.json
```

```json
{
  "sonioxApiKey": "",
  "openaiApiKey": "",
  "deepgramApiKey": "",
  "googleApiKey": "",
  "claudeApiKey": ""
}
```

`keyRef` in `models.json` maps a provider to the corresponding key in this
file. Never expose this object through preload, IPC, React state, logs, or Git.
PonyWhisper will read a key only inside the main-process provider adapter.

The **API keys** settings section can add or replace a provider key. The form
sends its value directly to Electron's main process, which writes the matching
`keyRef` to `keys.json`; the renderer receives only the provider name and a
boolean configured status. Existing idle provider adapters are recreated before
the next recording session, so a newly saved key is used immediately. Changing
a key while recording is intentionally unavailable to avoid disrupting a live
stream.

## Audio-mode behaviour

`audioMode` only changes microphone constraints; it never changes or mutes the
separate system-audio stream.

| Mode | Microphone policy | Trade-off |
| --- | --- | --- |
| `headphones` | Echo cancellation and noise suppression off | Most direct microphone signal. Best when the remote audio cannot physically enter the mic. |
| `speakers` | WebRTC echo cancellation and noise suppression on | Reduces remote-speaker leakage; simultaneous speech can slightly affect the local voice. |

This is an audio-level defence. It does not replace provider-side endpointing or
the renderer's handling of transcript updates.

The live PCM pipeline also reads this setting. In `speakers` mode it uses the
system-audio level as a short-lived reference and gates lower-level microphone
chunks before the active STT adapter. The localized echo-suppression indicator means
the raw microphone level can still be visible, but that chunk is not eligible
for STT.
