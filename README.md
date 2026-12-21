# PonyWhisper

PonyWhisper is a desktop assistant for conversations, interviews, and meetings.
It transcribes microphone and system audio as separate streams and provides
on-demand AI hints and explanations for selected words in the transcript.

## Features

- Real-time transcription using the configured speech provider.
- Brief hints and detailed explanations using a selected AI model.
- Separate or combined transcript views, with optional local session history and export.
- Localized interface, independently selectable conversation language, and light and dark themes.
- Native system-audio capture on macOS and Windows; no screen recording is requested.

PonyWhisper sends audio to the selected transcription provider and transcript
context to the selected explanation provider. API keys are stored locally as
plaintext JSON; raw audio is not saved locally. Read the [privacy notice](docs/PRIVACY.md) before using the app with
sensitive conversations.

## Requirements and availability

- macOS 14.2 or later (Apple Silicon or Intel), or Windows x64.
- Internet access and API keys for compatible transcription and explanation providers.
- Permission to use the microphone and, on macOS, system audio recording.

The application is in development. Local Windows installers and macOS DMGs are
unsigned; production signing and notarization are not yet set up. Production update support is configured but requires a published release and end-to-end validation.
The isolated Windows update-test build is experimental. See the platform guides
for the current build and release process.

## Getting started

In the app, choose a theme and interface language on first launch. Then open
**Settings**, add the provider API keys you need, and select a transcription
model and an explanation model. The conversation language initially follows the
chosen interface language and can be changed independently later.

To develop locally, install Node.js 22 and run:

```bash
npm ci
npm run dev
```

Add keys through the app settings. For development with a fresh user-data
directory, `config/keys.example.json` can also be copied to the ignored
`config/keys.json` and filled in locally. Never commit keys or post them in issues.
The system-audio helpers require their platform's build tools; see the guides below.

```bash
npm run typecheck       # TypeScript checks
npm test                # automated tests
npm run web             # browser UI with simulated data
npm run build           # Electron bundles
```

Browser mode is for UI work and does not exercise real capture, providers, or
storage. See [testing](docs/TESTING.md) for the full validation process.

## Documentation

| Topic | Guide |
| --- | --- |
| Project layout, process boundaries, and audio | [Architecture](docs/ARCHITECTURE.md) |
| Preferences, providers, and API keys | [Configuration](docs/CONFIGURATION.md) |
| Privacy and local data | [Privacy notice](docs/PRIVACY.md), [data handling](docs/DATA-HANDLING.md), [session storage](docs/LOCAL-SESSIONS.md) |
| Responsible use | [Usage and responsibility](docs/USAGE.md) |
| Translations and interface design | [Localization](docs/LOCALIZATION.md), [design system](docs/DESIGN-SYSTEM.md), [first launch](docs/FIRST-RUN-ONBOARDING.md) |
| AI request and error handling | [AI explanations](docs/AI-EXPLANATIONS.md) |
| Development and checks | [Testing](docs/TESTING.md) |
| Building and shipping | [macOS](docs/MACOS-RELEASE.md), [Windows](docs/WINDOWS-RELEASE.md) |
| Publication readiness | [Checklist](docs/PUBLIC-REPOSITORY-CHECKLIST.md), [review](docs/PREPUBLICATION-AUDIT.md) |

## Security

See the [security policy](SECURITY.md) for how to report vulnerabilities privately.

## License and branding

Project source code is licensed under [GPL-3.0-only](LICENSE). The name and
logo are covered by the [branding policy](BRANDING.md); third-party components
have their own [licenses and notices](docs/THIRD-PARTY-NOTICES.md).
