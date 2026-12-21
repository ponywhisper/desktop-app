# Renderer Features

Each feature owns its UI state, user interactions, and feature-specific hooks.
It must communicate with the desktop host only through `platform/PonyWhisperClient`.

| Feature | Responsibility |
| --- | --- |
| `audio` | Channel controls, meters, PCM/echo-gate diagnostics, local media adapters. |
| `transcript` | Two-channel live transcript, a chronological merged view, a word-selection anchor for explanation context, and follow-latest scrolling that pauses while a word is hovered and yields to manual scrolling. |
| `session` | Active session header, lifecycle and history views. |
| `explanation` | Brief and detailed explanation cards. |
| `settings` | Settings editor backed by the safe settings IPC contract. |
| `diagnostics` | Opt-in developer-facing provider and pipeline information. |

Keep a feature independent of implementation details in `src/main`. A UI feature
must work against the browser mock as well as the Electron bridge.
