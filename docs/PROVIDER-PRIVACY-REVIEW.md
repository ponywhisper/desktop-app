# Provider privacy and terms review

Reviewed against the linked provider documents on 17 December 2026. This is a
technical review of the current integration, not a final legal or contractual
approval. Account agreements, region, model, API endpoint, and future changes
can alter the result. Recheck before release and when providers change terms.

| Provider | Current integration | Provider documentation and review notes |
| --- | --- | --- |
| Soniox | Realtime WebSocket transcription; separate active audio streams. | [Security and privacy](https://docs.soniox.com/security-and-privacy): Soniox says it does not train on audio/transcripts or retain them for realtime processing; operational metadata may be logged. Confirm project-specific terms. |
| OpenAI | Realtime transcription and/or Responses explanations. Explanation requests set `store: false`. | [API data controls](https://developers.openai.com/api/docs/guides/your-data): API content is not used for training by default; abuse-monitoring logs may be retained up to 30 days, subject to exceptions and approved controls. `store: false` does not by itself establish zero retention. |
| Deepgram | Nova-3 streaming on the global endpoint; no `mip_opt_out` query parameter is sent. | [Your data](https://developers.deepgram.com/trust-security/your-data): model-improvement participation is the documented default; per-request opt-out or an account agreement can change retention and training. The global endpoint does not guarantee data residency. Decide whether the app should send the opt-out parameter and disclose any associated pricing or account effects before changing behavior. |
| Google | Gemini Live transcription and/or Gemini Developer API GenerateContent explanations. | [Gemini API terms](https://ai.google.dev/gemini-api/terms): unpaid and paid services have different data-use rules, subject to regional provisions. The terms also restrict professional/consumer use, under-18 access and paid-service availability for EEA, UK and Switzerland API clients. A [Google developer forum response](https://discuss.ai.google.dev/t/gemini-api-terms-eea-users-and-consumers-bringing-their-own-api-key-to-a-third-party-app/203827) to a comparable bring-your-own-key question does not settle applicability. Applicability to this app and its intended distribution needs confirmation; do not treat this review as approval to distribute in every region. |
| Anthropic | Messages API for explanations. | [Training](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) and [retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data): commercial API inputs and outputs are not used for training by default; the stated default retention is 30 days with exceptions and different agreements. |

Provider authentication and model readiness checks make additional requests
with the selected credentials. Audio/transcript retention is distinct from
provider operational logs, metadata, legal retention and any account-specific
agreement. See [privacy notice](PRIVACY.md) for the user-facing description.

## Remaining decisions before public distribution

- Verify the project operator's identity and jurisdiction, the contact mailbox,
  applicable privacy-law requirements and any needed rights/consent language.
- Decide whether to opt Deepgram requests out of model improvement, and verify
  its effects on user accounts and pricing before implementing it.
- Review provider agreements and acceptable-use terms in full, including
  commercial use, region, retention, and API-client obligations. This targeted
  privacy review is not a full terms review.
