# Publication and release checklist

Opening the source repository and distributing production installers are
separate steps. The initial review is recorded in
[PREPUBLICATION-AUDIT.md](PREPUBLICATION-AUDIT.md).

## Open items

- [ ] Enable GitHub private vulnerability reporting and verify that the
  reporting link in [SECURITY.md](../SECURITY.md) works after publication.
- [ ] Confirm the operator identity, contact mailbox and applicable privacy
  requirements for the [privacy notice](PRIVACY.md), and complete
  the open [provider terms and privacy review](PROVIDER-PRIVACY-REVIEW.md),
  including the Deepgram opt-out decision.
- [ ] Prepare Windows code signing and check eligibility before applying to
  SignPath Foundation. Unsigned test releases can be published with their
  limitations clearly stated.
- [ ] Configure macOS signing and notarization after enrolling in Apple Developer.
- [ ] Set up and verify the production release and update channels for both
  platforms, including signed artifacts and a safe release process.

## Recorded decisions and completed work

- The project uses GPL-3.0-only for source code; branding is described separately.
- The project owner has accepted the current state of the dependency-license
  review. The observations and limitations remain documented in
  [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md); this decision does not
  constitute a finding that every distribution obligation has been verified.
- The README describes the project, setup, and current release limitations;
  the experimental Windows update channel is distinguished from production.
- The Windows installer workflow and the update installation lock during
  recording and pause were tested.
- Further branch-protection review and Git history cleanup are deferred.
