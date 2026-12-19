# Data handling

This document describes the current implementation for review; it is not yet a
complete published privacy policy. See the [user notice](PRIVACY.md) and
[targeted provider review](PROVIDER-PRIVACY-REVIEW.md). Provider terms, privacy
requirements and the project operator’s details still require release review.

- When capture and transcription are started, microphone and system audio are
  sent as separate streams to the selected transcription provider. Both streams
  may contain other participants' voices; the app captures system audio rather
  than only a particular meeting application.
- When a user requests an explanation, the selected AI provider receives the
  relevant transcript context, selected word and configured prompt settings;
  previous answers may also be included according to the settings.
- The app does not save raw audio locally. When session saving is enabled, final
  transcript segments and explanations are stored in a SQLite database in the
  application's user-data directory. Configured session retention is applied
  on startup and when changed; the default is 30 days. Users can delete sessions
  or clear history in the app.
- Provider API keys are stored as plaintext JSON in `userData/config/keys.json`,
  not in Keychain or Windows Credential Manager. File permissions are restricted
  where supported; Windows access-control behavior needs separate verification.
  Remove individual keys in Settings or remove the user-data directory after
  closing the app to clear local data, including settings and session history.
- The isolated Windows update-test build has a separate user-data directory.
  Its update checker contacts the GitHub test feed. Packaged production builds
  check the separate `ponywhisper/desktop-app` GitHub Releases feed.
- The Windows ARM64 test build uses `PonyWhisper-ARM64-Test` under the user's
  application-data directory and has its update checker disabled.

Review all data flows, provider privacy policies, platform-specific paths,
backups, and applicable requirements before publishing a privacy policy.
