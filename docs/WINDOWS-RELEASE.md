# Windows test builds

`npm run package:win:x64` builds the WASAPI helper with MinGW-w64, builds the
Electron app, and packages an x64 NSIS installer and a ZIP in `release/`.
Cross-building the installer from macOS requires electron-builder's Windows
tooling, which it may download during the build. The builds are unsigned.

The **Windows installer** GitHub Actions workflow can also be started manually
from the Actions tab. It compiles the audio helper on Linux with MinGW, then
builds the x64 NSIS installer on a Windows runner and uploads it as the
`PonyWhisper-Windows-x64-installer` workflow artifact. The artifact expires after
14 days. It is an unsigned build; the workflow does not publish a release. A workflow run validates packaging, not actual
installation or audio capture, which still require Windows testing.

The installer uses the current user's profile, creates a Start menu shortcut,
and supports removal through Windows settings. Uninstall deliberately retains
the user's settings, API keys, and session history. The ZIP also stores user
data in the user's profile; it is not a self-contained portable-data build.
Both installer and uninstaller use `build/installer-sidebar-new.bmp`, a 164×314,
24-bit RGB bitmap, for their welcome and finish screens.
The Windows application and installer icons are generated from
`build/windows-icon-new.png` by electron-builder.

Before distribution, test installation, launch, both audio channels, session
history, upgrade, and uninstallation on Windows. Test on a physical Windows
computer as well as Parallels, and configure code signing before release.

## Isolated update test build

`electron-builder.update-test.yml` describes an independent NSIS test product,
with a distinct app ID, product name and package name, output under
`release/update-test/`, and the public `ponywhisper/updates-test` beta feed.
The main process explicitly sets test userData to `PonyWhisper-Update-Test`
under appData before initializing settings or sessions. The packaged
Windows test product uses its separate beta feed, does not
download or install automatically, and refuses installation while a session
is open, including paused sessions. The feed is public and the test installers
are unsigned: do not use this channel for production. The update flow has been tested on Windows, including the session-installation
lock. Repeat end-to-end validation for release candidates, including data
isolation and interruption handling.
The Updates panel shows download progress and an activity indicator while
preparing to restart for installation.

For an end-to-end test, install the `0.1.0-beta.1` test installer from a local
Windows disk. Publish a GitHub **pre-release** tagged `v0.1.0-beta.2` in the
test repository with the beta.2 installer, its `.blockmap`, and `beta.yml`
from the same build. Launch the test app, download the update in Settings,
and verify that installation is blocked during both recording and pause.
Finish the session, install the update, and verify the version and test data
after restart. Check that the regular installation and its data are unchanged.
Draft releases are not update feeds; releasing these unsigned artifacts publicly
is suitable only for this isolated test.

## Production updates

Packaged production builds check the public `ponywhisper/desktop-app` GitHub Releases stable channel at startup and on request. Downloads and installation require explicit user action; installation is blocked while a session is open, including when paused. Publish the matching installer, blockmap and `latest.yml` together in a non-draft, non-prerelease release. A beta/prerelease is not offered by the stable channel. The isolated update-test and screenshot products never use this feed. Test the complete flow with two production-like versions before public distribution.

## Windows ARM64 test build

`npm run package:win:arm64-test` creates an isolated, unsigned Windows ARM64
installer in `release/windows-arm64-test/`. It uses an ARM64 WASAPI helper,
built with LLVM-MinGW (`aarch64-w64-mingw32-clang++` must be on PATH). Its
app ID, package name and user-data directory differ from the normal product,
and its updater is disabled so it cannot accidentally install an x64 update.
It is a test build, not a production release. Validate installation, microphone,
system audio, session history and uninstallation on Windows ARM64 before
distribution. Production ARM64 updates also need an architecture-safe feed.
