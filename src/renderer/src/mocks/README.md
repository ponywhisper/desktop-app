# Browser Mocks

`platform/browser-client.ts` is the deterministic implementation of
`platform/PonyWhisperClient` for browser-only UI development. It must never
import Electron, Node.js, `config/keys.json`, SQLite, or real audio APIs.

The browser client currently simulates audio meters, PCM forwarding state,
Soniox connection state, and interim/final transcript events. Keep session, explanation, error, and history fixtures representative of
the desktop client.
