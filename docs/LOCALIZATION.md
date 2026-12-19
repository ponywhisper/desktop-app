# Localization

PonyWhisper's interface supports Russian, English, Simplified Chinese
(`zh-CN`), Spanish (`es`), Brazilian Portuguese (`pt-BR`), German (`de`), Japanese (`ja`), Turkish (`tr`), Thai (`th`), Vietnamese (`vi`), Indonesian (`id`), French (`fr`), Italian (`it`), Polish (`pl`), Romanian (`ro`), Dutch (`nl`), and Korean (`ko`). Conversation
language is selected independently from 20 options and saved as a stable code;
provider-specific hints are derived from that code. Recognition quality and
coverage depend on the provider. Completing first-run onboarding sets the
conversation language to the chosen interface language; later changes are
independent. The initial interface language is
resolved from the preferred system languages on the first launch; unsupported
locales use English.

Both language selectors display language names in their own language, so
their labels remain recognizable regardless of the current interface language.
Both lists put English first, followed by native names sorted using a stable English collation order.
Long settings dropdowns use the shared themed scrollbar.

A new interface language must cover renderer copy, accessible labels, error
states, and first-launch setup. Keep the English fallback for unsupported system
locales.

## Rules

- Define all renderer-facing text in `src/renderer/src/lib/i18n.ts` for every
  supported interface language.
- Never show raw `Error.message` from macOS, Chromium, Electron, a provider,
  or a browser API. Convert expected failures to stable codes at the boundary
  and map those codes to localized copy in the renderer.
- Include visible errors, empty states, dialog text, tooltips, and accessible
  labels—not only buttons and headings.
- For every newly visible failure, test the localized copy and stable error mapping;
  include the baseline languages required by `AGENTS.md`.

The font stack prefers `Inter` when locally available, then the platform's
system sans-serif fonts. Inter is not bundled with the app. Glyph fallback is
provided by the operating system; verify CJK, Thai and other scripts on target
Windows and macOS installations before assuming consistent coverage or layout.
