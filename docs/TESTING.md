# Testing

PonyWhisper separates deterministic unit tests from Electron, hardware, and
provider validation. Unit tests do not read `keys.json`, open an audio device,
or contact an external service.

## Commands

```bash
npm test
npm run typecheck
npm run build
npm run audit
npm run audit:runtime
```

`npm test` runs Vitest in a Node environment against `tests/**/*.test.ts` and `tests/**/*.test.tsx`.
`typecheck` verifies the main/preload and renderer TypeScript projects
explicitly, then validates both test projects. The main process uses bundler
module resolution because Electron Vite resolves and bundles its extensionless
local imports; this keeps VS Code diagnostics aligned with the production
build. `build` runs that typecheck and then produces the Electron bundles.
`audit` checks the complete dependency tree against npm's published security
advisories.

`audit:runtime` checks only production dependencies and fails on high or
critical findings. The full `audit` remains a diagnostic command for the build
toolchain too; that graph can include advisories in development-only packaging
dependencies which are not shipped in PonyWhisper.

## Continuous integration

GitHub Actions runs on every push and pull request with Node 22. The `quality`
job performs a clean install, typecheck, all unit tests, and the browser build.
The separate `runtime-audit` job checks production dependencies without running
install scripts because it does not build or execute the application.
The `windows-helper` job cross-compiles the WASAPI helper with MinGW-w64.
Live capture, device changes, and cleanup still require Windows testing.

## Current coverage

- STT profile resolution: selected modes, default-mode fallback, and provider boundaries;
- `PcmPipeline`: buffering, resampling, PCM16 encoding size, and echo gating.
- `SessionStore`: transcript and answer persistence, resume, empty-session cleanup after finish, interruption, and startup, and retention;
- transcript assembly: final-text deltas, reconnect boundaries, and restoration of interleaved source segments.
- IPC boundary validation: allowlisted audio sources, bounded PCM, explanation inputs, and session IDs.
- STT adapters: provider setup, accepted PCM format, queued audio, interim/final transcript events, WebSocket ping/pong heartbeat timeout, reconnection cancellation, Gemini rotation deduplication, and Gemini finalization after `audioStreamEnd`.
- session UI: start, pause, resume, confirmed stop, history-based switching, and one-channel start failures through an injected host client.
- system-audio capture: Core Audio Tap PCM16-to-Float32 conversion and macOS
  14.2 availability boundary.
- user-visible capture failures: stable failure codes, localized
  copy, and suppression of raw browser or OS error details.
- microphone capture: AudioWorklet module loading and manual validation of PCM,
  level meter, pause, resume, and stop in packaged Electron.

Keep unit tests deterministic. Use fixtures for configuration and generated PCM
arrays for audio processing. Do not add API keys, live provider calls, physical
microphone access, or user SQLite data to this suite.

Manual Electron validation remains necessary for macOS privacy permissions,
system-audio capture, provider credentials, and recognition quality. Manual checks also cover real provider behavior and platform-specific packaging.

## Localization check

When UI text or a user-visible error changes, update the supported language entries in
`src/renderer/src/lib/i18n.ts`. Do not expose raw OS, browser, Electron, or
provider error messages. See [localization](LOCALIZATION.md) for the required
error-code boundary and test expectations.

## Browser and Electron development

`npm run web` starts a browser-only UI with deterministic simulated audio,
transcripts, session and explanation responses. It does not request capture
permissions, read keys or local databases, or contact providers. The renderer
uses the same host interface in browser and Electron modes.

Use `npm run dev` and packaged applications to validate changes involving IPC,
permissions, audio capture, providers, user data, or OS integration. Browser
previews and mocked tests cannot establish that these paths work.

## Interview demo

With `npm run web`, open `/demo` to see a browser-only Russian interview about
fintech development. The sample transcript and explanations are fictional and
render with the normal transcript, session-control and explanation components.
The demo does not capture audio, access local session data, or call providers.
The route is isolated from the packaged Electron application and the regular
browser mock at `/`.

### macOS screenshot demo

Build the isolated screenshot application with `VITE_SCREENSHOT_DEMO=true npm run build` followed by `npx electron-builder --config electron-builder.screenshot-demo.yml --mac dmg --arm64 --publish never`. Its translated sample transcript follows the interface language, while QA requests use the separately configured conversation language and real provider credentials. Playback controls animate simulated meters without capturing audio. The demo uses a separate app identity and user-data directory; do not distribute it as a production build.
