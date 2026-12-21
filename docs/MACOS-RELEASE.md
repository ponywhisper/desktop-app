# macOS Release Build

PonyWhisper creates a local DMG with `electron-builder`. The current workflow
is intentionally unsigned: it verifies the packaged application before Apple
Developer signing and notarization are configured.

## Build

Run on macOS with Xcode Command Line Tools installed:

```bash
npm install
npm run package:mac
```

The DMG is written to `release/`. The default command targets the host
architecture. Use `npm run package:mac:arm64` or
`npm run package:mac:x64` for a specific Apple Silicon or Intel build.

`npm run package:mac:release` is the distribution command. It fails instead
of producing an unsigned build unless a Developer ID Application identity and
Apple notarization credentials are available. Set either the Apple API-key
variables (`APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`) or one of
electron-builder's other supported credential sets. The `audiotee` executable
is explicitly listed as an additional binary, so electron-builder signs it
before signing the enclosing app bundle.

## Ad-hoc test builds

For an unsigned-by-Apple test build, `npm run package:mac:adhoc` uses a separate
ad-hoc configuration. It signs the app and helper with Hardened Runtime and the
Audio Input entitlement required for microphone access. The ad-hoc entitlement
file also permits loading the Electron frameworks without a shared developer
Team ID; it does not replace Developer ID signing or notarization. Normal signed
builds use the separate `build/entitlements.mac.plist` instead.

Verify both signed app bundles and their embedded Audio Input entitlements, then
manually test microphone and system-audio permissions on both architectures.
macOS may require the user to re-enable permissions after a signature changes.

## Packaged configuration

`build/icon.icns` is the icon of `PonyWhisper.app`; `build/dmg-icon.icns` is
the separate Finder icon of the mounted installation image. Keeping them as
distinct assets allows the installer volume to communicate installation while
the app retains its product mark.

Only `models.json`, the default `settings.json`, and `keys.example.json` are
copied into `PonyWhisper.app/Contents/Resources/config/`. `keys.json` is never
packaged. On first launch, PonyWhisper copies settings and the empty key
template into `<userData>/config/`; later writes remain there.

The package includes `NSMicrophoneUsageDescription` and
`NSAudioCaptureUsageDescription`, so macOS can explain why it requests access
to the microphone and system audio. Its minimum supported macOS version is
14.2 because audio-only Core Audio Tap is unavailable before that release.

## Manual acceptance check

Install the DMG on a Mac with a fresh PonyWhisper user-data directory, then:

1. Confirm `~/Library/Application Support/ponywhisper/config/` contains
   `settings.json` and `keys.json` after the first launch.
2. Add a provider key in Settings, restart, and verify that the key and changed
   settings persist.
3. Start a session and grant microphone plus System Audio Recording Only
   permissions; check both transcript channels.
4. Pause, finish, reopen, export, and delete a saved session.

## Before distribution

Local `package:mac` builds remain unsigned for development. A public release
must use `package:mac:release` with a Developer ID Application certificate and
notarization credentials. Verify the result on a separate machine with
`codesign --verify --deep --strict`, `spctl`, and `stapler validate`; the
helper's System Audio Recording Only permission must persist after installing
an application update. The packaged application uses `build/icon.icns`.

## Updates

Packaged production builds check the stable GitHub Releases channel in
`ponywhisper/desktop-app` at startup and on request. The current macOS mode is
**manual**: Download looks up the same stable release, validates the matching
architecture-specific DMG and opens its direct GitHub download in the default
browser. The browser handles download progress; the user opens the DMG and
replaces the application manually. The app does not install an update or claim
the browser finished downloading. The release tag must be the version or that
version prefixed with `v`, and include `PonyWhisper-<version>.dmg` for Intel and
`PonyWhisper-<version>-arm64.dmg` for Apple Silicon. Drafts and prereleases are
not eligible. Both the updater metadata and GitHub release must refer to the
same version; check again if a new release appears between the two requests.

The automatic macOS implementation remains available in the updater, but must
not be enabled until signed, notarized builds have been tested end to end.
Switch `macUpdateMode` in `src/main/index.ts` to `automatic` only then. In that
mode downloads and installation require explicit user action; installation is
blocked while a session is open, including when paused. Automatic installation
requires a signed application and an update ZIP alongside the DMG.

Build both architectures **in one electron-builder invocation**, such as
`npm run package:mac:all`, so the resulting `latest-mac.yml` lists both ZIPs.
Publish the ZIPs, their blockmaps, DMGs and matching `latest-mac.yml` together
in a stable GitHub release; do not use metadata from the screenshot demo. Test
both architectures, including microphone/system-audio permissions and data
preservation. Neither manual nor signed automatic update has yet been verified
end to end against a production release.
