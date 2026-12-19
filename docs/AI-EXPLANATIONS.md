# AI explanations

Clicking a transcript word sends one bounded request for a concise explanation.
The renderer provides the selected word and a bounded local window of its
current transcript text; the Electron main process validates the word position,
builds the final context window, and calls the configured explanation adapter
(OpenAI Responses, Gemini GenerateContent, or Anthropic Messages). Saved API keys are read by the main process from the per-user configuration;
they are not returned to the renderer.

## Request contents

The short request contains the selected anchor, up to
`contextWordsBefore` preceding and `contextWordsAfter` following words, the
meeting topic and language, and the most recent `previousAnswersCount` answers
from the active recording session. Those answers are held in a volatile
in-memory buffer for the duration of recording; persistence-enabled sessions
also store them in SQLite alongside the final transcript segments.

The **Details** action receives only the short answer and treats it as known
context. It asks the model to choose the main term, name, or thesis in that
answer and explain it more deeply without repeating the original text or adding
filler.
Both manually requested answers are stored in `gpt_answers` with their anchor
and bounded context.

## Errors and retry

Provider diagnostics never reach the renderer verbatim. The main process maps
known HTTP failures to stable error codes, and the renderer localizes them for
the selected interface language. This includes temporary provider overload
(`503`), rate limits, invalid credentials, unavailable models, output-budget
exhaustion, and local validation failures. Provider diagnostics are not presented to users; explanation failures are logged using stable codes.

For a temporary overload, the error card exposes a localized **Retry request**
link. It resends the same brief selection or detailed answer without changing
the transcript or the selected word.

## Browser mode

`npm run web` returns a deterministic local explanation mock. It never reads
keys or contacts an AI provider. Use `npm run dev` with the configured provider
key to test the real request path.
