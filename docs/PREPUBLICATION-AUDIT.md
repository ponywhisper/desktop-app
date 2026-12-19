# Pre-publication review

Review of the local repository on 2026-12-16. This is an initial review, not a
security certification or a complete privacy, license, or dependency audit.

## Findings and priorities

1. **Complete secret scanning before publication.** A local pattern scan of 382
   historical text blobs reachable from local refs found no matches for selected
   GitHub, AWS, OpenAI, Google, Slack, and private-key patterns. Binary files,
   other credentials, personal information, remote-only refs, GitHub issues,
   release assets, and repository settings were not covered. A dedicated
   Gitleaks v8.30.1 also scanned 13 commits reachable from all local refs with
   its default rules and found no leaks. Review of remote-only content and
   personal data remains necessary. Do not print matching secrets; revoke or
   rotate confirmed credentials.
2. **Document and reassess local API-key storage.** Keys are stored as plaintext
   JSON in the application's user-data directory. The implementation applies
   `0600` permissions where supported; Windows permission behavior must be
   verified separately. Document this clearly and evaluate OS-backed storage
   as a separate improvement, including migration and recovery behavior.
3. **Review errors and logs at provider boundaries.** STT provider error details
   are no longer forwarded in status events, and explanation failures log only
   stable codes. Continue reviewing other diagnostics for sensitive data.
4. **Review the runtime dependency audit.** `npm run audit:runtime` reports two
   moderate findings in the `electron-updater` / `semver` dependency chain,
   with no fix offered by npm at review time. The script fails only at high
   severity, so its successful exit does not mean zero findings. Assess actual
   exposure, monitor upstream and retest updates rather than blindly overriding.
5. **Keep documentation aligned with the implementation.** Windows capture,
   automated tests and packaging are implemented; review the README and
   platform guides whenever behavior or release readiness changes.
6. **Refactor by responsibility when changing affected code.** `src/main/index.ts`
   combines Electron lifecycle, IPC registration, updater, audio orchestration,
   model checks, and session state. Extract cohesive services and IPC handlers
   incrementally, preserving the existing security boundary and tests. Split
   `config/load-config.ts` into configuration, secrets, and provider profile
   resolution only where this simplifies changes; file length alone is not a bug.

## Existing safeguards

- The Electron window uses context isolation, sandboxing, and disables Node
  integration. The preload provides an explicit API and several IPC inputs are
  validated; this review did not prove every IPC handler safe.
- Local keys, environment files, databases, and build output are ignored by Git.
- The existing test suite passed: 20 files and 88 tests. This does not replace
  end-to-end tests on Windows and macOS or a dedicated security review.

License selection, privacy policy, release signing, and repository settings are
tracked in [the public repository checklist](PUBLIC-REPOSITORY-CHECKLIST.md).

## GitHub material review

- The `ponywhisper/desktop` remote advertised only `main` and no tags at the
  time of review; that commit was included in the local history scan. The
  private repository had no releases and reported zero open issues. The token
  could not list issues or pull requests (HTTP 403), so closed discussions,
  comments and attachments there remain unreviewed. GitHub Discussions was
  disabled according to the repository settings visible to the token.
- All five accessible Actions run logs were scanned with Gitleaks, with no
  matches. Logs are subject to GitHub's own redaction and retention; this is
  not proof that no sensitive data was ever present.
- The public `ponywhisper/updates-test` repository had no listed issues or pull
  requests and one release, `v0.1.0-beta.2`. Its three asset SHA-256 digests
  matched local copies. The bundled application archive and configuration were
  scanned with Gitleaks, with no matches; the bundled example key values were
  empty. This does not inspect every possible binary or detect personal data.
- The Windows CI run contains an installer artifact and a helper artifact.
  Their metadata was visible, but downloading the installer did not complete,
  so its contents were not inspected in this review.
- The public test release is currently marked as a regular release rather than
  a pre-release. Confirm whether this is intended before using the repository
  for any other purpose.
