# Visual Design System

## Colour tokens

The renderer uses semantic `ui-*` colour tokens declared in
`src/renderer/src/styles.css`. Their values are the only place where the
light and dark palettes are defined.

| Token | Role |
| --- | --- |
| `ui-window` | application canvas |
| `ui-surface` | standard card and dialog content |
| `ui-surface-raised` | elevated surfaces: modals, menus, tooltips and toast |
| `ui-chrome` | headers, sidebars and dialog chrome |
| `ui-control`, `ui-control-border`, `ui-control-hover`, `ui-control-active`, `ui-control-disabled-border` | inputs, segmented controls and interaction states |
| `ui-border`, `ui-border-strong` | standard and emphasis separators |
| `ui-text`, `ui-text-secondary`, `ui-text-meta`, `ui-text-muted`, `ui-text-disabled` | primary, secondary, field value/status, low-emphasis and disabled text/icons |
| `ui-text-on-accent` | text/icons on an opaque semantic action |
| `ui-focus` | keyboard focus indication |
| `ui-list-row-hover`, `ui-list-action-border`, `ui-list-action-hover` | hovered list row and its action-button states |
| `ui-notification` | non-critical unread or available-item indicator |
| `ui-brand-accent` | theme-aware gradient for the product mark and product name |
| `ui-welcome-button`, `ui-welcome-button-hover`, `ui-welcome-button-text` | welcome screen primary action colors |
| `ui-success`, `ui-warning`, `ui-danger`, `ui-danger-hover` | semantic status and destructive actions |
| `ui-scrim` | modal backdrop and neutral shadow base |

The `ui-nav-*` variables are a component-state group for sidebar navigation:
normal text, hover background, selected background and selected text. They are
kept independent from generic controls so a menu can have sufficient contrast
without changing inputs or segmented controls.

Shared interaction primitives live alongside the tokens in `styles.css`:
`ui-button-primary`, `ui-button-secondary`, `ui-button-danger`,
`ui-button-danger-outline`, `ui-field`, `ui-help-button`, `ui-nav-item` and
`ui-icon-button` and `ui-list-action`. They define normal, hover, keyboard-focus and disabled states
once for both themes. Components should compose these primitives rather than
adding theme-specific utility overrides.

## First-launch setup

`WelcomeDialog` composes the shared `DialogContent` primitive; it does not
alter the primitive's layout rules. Its feature-level styles define a three-part
composition — brand hero, initial settings and primary action — so visual rhythm
can evolve without inline dimensions or one-off spacing utilities.

The initial setup is completed only after its primary action successfully saves
`interfaceLanguage`, `conversationLanguage`, and `onboardingCompleted` in the per-user
`settings.json`. This prevents an accidental dismiss from hiding it forever
and makes the dialog a once-per-user-data experience.

## Startup appearance

`src/renderer/index.html` applies the persisted theme before React loads, and
the Electron window remains hidden until `ready-to-show`. A clean install
defaults to `system`; the initial HTML canvas and Electron window background
therefore resolve from the current macOS appearance before React loads.

## Rules for UI work

- Use a semantic `ui-*` token for every new foreground, background, border,
  shadow or focus colour.
- Do not introduce literal hex/RGB colours or `neutral`, `slate`, `white` or
  `black` utility shades in renderer components.
- Choose a role, not a shade. For example, an input uses `ui-control` and
  `ui-control-border`; it does not choose grey values directly.
- Do not create compatibility aliases that silently reinterpret generic colour
  names. Migrate old markup directly to an appropriate semantic role.
- UI copy, including error and state text, must continue to use i18n; palette
  tokens are visual only.
## Settings dropdowns

Settings use the shared `SettingsSelect`, built on the same Base UI Select
primitives as shadcn/ui's Base variant. Long lists use the available popup
height and a themed scrollbar. The Base UI list itself owns scrolling so focus,
keyboard navigation and scroll measurements use the same container. Dialog-contained popups
retain the dialog portal target for focus and keyboard handling, and use the
dialog as their positioning boundary so the list fits within its clipped area.
Fixed positioning avoids a coordinate shift when the popup first opens.
The selected option is brought into view before paint when the list opens.
