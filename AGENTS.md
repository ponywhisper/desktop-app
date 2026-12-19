# Instructions for contributors and coding agents

- Keep project documentation in `/docs` up to date with behaviour and architecture changes.
- Ask only when details materially affect the outcome; explain important architectural decisions and suggest practical improvements.

## Localization

- Every user-visible renderer string, including errors, empty states, button labels, tooltips, confirmations, and accessibility labels, must be defined in `src/renderer/src/lib/i18n.ts` for every supported interface language, including `Russian` and `English`.
- Components and hooks must consume i18n keys or stable error codes. Do not render hard-coded copy or `Error.message` from browsers, macOS, Electron, or providers.
- When adding a failure path, map it to a stable code at the boundary and to localized copy in the renderer. English is the fallback language.
- Add or update a test that exercises new user-facing error copy in the baseline `Russian` and `English` languages, then run the typecheck and relevant tests.
