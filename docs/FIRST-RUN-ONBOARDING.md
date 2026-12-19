# First-run onboarding

The welcome dialog appears until the first successful completion of setup in
an application's user-data directory. Reinstalling or switching architecture
does not repeat onboarding if that data remains in place. Removing user data
resets onboarding along with settings, keys, and history.

The dialog lets users choose the theme and interface language. The initial theme
follows the operating system; the initial interface language is resolved from
preferred system locales. Unsupported locales fall back to English. See
[localization](LOCALIZATION.md) for the supported languages.

When the user selects **Get started**, the application saves the selected
interface language and sets the conversation language to match. Subsequent
changes to the two language settings are independent. Onboarding is marked
complete only after the settings are saved successfully.

Model selection and provider keys are configured later in Settings. The app
checks the selected models before a session starts; see
[configuration](CONFIGURATION.md) and [data handling](DATA-HANDLING.md).
