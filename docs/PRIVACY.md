# PonyWhisper privacy notice

This notice describes the desktop app as implemented on 17 December 2026. Provider terms and app behavior may change.
Questions about PonyWhisper privacy: [admin@ponywhisper.com](mailto:admin@ponywhisper.com).
Do not send API keys, recordings, or other sensitive material by email.

## How PonyWhisper works

PonyWhisper runs on your device. You choose the transcription and explanation
providers and supply your own API keys. During a session, the app sends the
active microphone and system-audio streams directly to your selected
transcription provider. System audio can include any sound played by the
computer, including other participants' voices. PonyWhisper does not request
screen or video capture for this feature.

When you request an explanation, the app sends the selected word, a portion of
the transcript around it, the selected topic and language, and sometimes prior
brief answers to your chosen explanation provider. A detailed explanation is
requested using the preceding brief answer. Providers return transcripts or
answers to the app. The provider receiving audio can differ from the one
receiving text.

The app uses your keys to contact providers directly; it does not send these
requests through a PonyWhisper-operated backend. Provider connection checks
also contact the configured services using your credentials. Providers may
receive your IP address, request metadata and billing information under their
own terms. Their data-handling rules, including retention and potential model
improvement, are different and may depend on your account or agreement.

## Storage on your device

- **Audio:** the app processes audio in memory and does not intentionally save
  audio recordings or PCM to disk. The operating system or other software may
  handle device data independently.
- **History:** when session saving is enabled, final transcript segments,
  session details and requested explanations are stored in a local SQLite
  database. Interim transcript text is not saved there. The default history
  retention period is 30 days; you can change it or turn automatic deletion off
  in Settings. Cleanup occurs on app startup and when the retention setting is
  saved. Turning off history does not erase previously saved sessions.
- **API keys:** keys are stored as plaintext JSON in the app's user-data
  directory, not in macOS Keychain or Windows Credential Manager. The app
  attempts to restrict file permissions where supported. Anyone with sufficient
  access to your account, computer, or backups may be able to read them.
- **Settings:** the app stores preferences, selected models, and onboarding
  state locally. Theme and other interface state may also be stored by Electron.
- **Exports:** if you export a transcript, the resulting text file is saved to
  your chosen location. It remains there until you remove it independently.

## Delete local data

Delete individual sessions or clear history in the app, and remove individual
API keys in Settings. To remove the app's settings, keys, and history together,
quit PonyWhisper and delete its user-data directory. The location depends on
the platform and build: look under `~/Library/Application Support/` on macOS
or `%APPDATA%` on Windows for the PonyWhisper application folder. The isolated
Windows update-test build uses `PonyWhisper-Update-Test` as its separate folder.
Check the folder name before deleting it. Windows uninstallation does not
remove user data automatically.

Deleting local data or uninstalling the app does not delete provider-side data,
exported files, backups, or copies maintained by the operating system or other
applications. Contact the relevant provider about its records and deletion
options. If a key is exposed, revoke or rotate it with the provider.

## Third-party providers

Only providers you select are used for a session. Read their current API terms
and privacy documentation before submitting conversation data:

- [Soniox security and privacy](https://docs.soniox.com/security-and-privacy)
- [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)
- [Deepgram data handling](https://developers.deepgram.com/trust-security/your-data)
- [Google Gemini API terms](https://ai.google.dev/gemini-api/terms)
- [Anthropic commercial data retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)

### Deepgram

Deepgram states that requests participate in its model-improvement program by
default. PonyWhisper currently does not send the per-request `mip_opt_out=true`
parameter; an account-level opt-out or separate agreement may change how your
requests are handled. With the parameter, Deepgram says request audio and text
are retained only for processing and excluded from model improvement, although
request metadata and usage logs remain. Deepgram states that opting out does
not affect its published Pay as You Go and Growth rates; check your own plan
and agreement. See [Deepgram data handling](https://developers.deepgram.com/trust-security/your-data)
and its [pricing update](https://developers.deepgram.com/changelog/2026/3/5).

### Google Gemini

Google's rules for Gemini API data depend on whether paid or unpaid service
terms apply and on regional provisions. Under Google's unpaid-service terms,
content and responses may be used to improve products and may be reviewed by
people; Google advises against submitting sensitive, confidential or personal
information. Google says paid-service prompts and responses are not used to
improve its products, although limited logging for safety and legal purposes
may apply. See the [Gemini API terms](https://ai.google.dev/gemini-api/terms).

Google's terms also contain restrictions concerning professional or business
use, access by people under 18, available regions and the use of paid services
when API clients are offered in the EEA, Switzerland and the UK. Their
application to PonyWhisper, where each user provides their own API key, remains
under review. A user's own provider account and applicable agreement govern
provider-side processing; consult Google before relying on any particular
interpretation.

Provider rules and pricing can change. Review the current terms for your
account and avoid transmitting sensitive content unless the selected service is
appropriate for it.

## Other network requests

Packaged production builds check GitHub Releases in the `ponywhisper/desktop-app` repository for updates at startup and when requested. GitHub receives normal connection metadata. Updates are downloaded only when requested. On macOS, the application asks GitHub for release details and opens the download in the default browser; the browser handles the download. The separate Windows update-test build uses a different GitHub test feed.

## Your choices and questions

You control which providers, keys, channels and history settings you use.
Before using PonyWhisper in a conversation, inform all participants that you
intend to use an AI assistant to capture and transcribe their speech, send it
to your selected providers, and generate on-demand hints. Obtain their agreement
before starting. You are responsible for complying with applicable privacy and
recording laws and any rules governing the conversation; agreement alone may
not satisfy every applicable requirement.

See the [usage and responsibility notice](USAGE.md) for more information.
If you have a privacy question or request concerning PonyWhisper, contact
[admin@ponywhisper.com](mailto:admin@ponywhisper.com).
Requests about data held by a provider may need to be directed to that provider.
