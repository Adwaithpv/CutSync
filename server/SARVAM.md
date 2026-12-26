# Sarvam in CutSync

Use Settings to supply a Sarvam API key, or set `SARVAM_API_KEY` in the server environment before starting the app. Get a key from the [Sarvam dashboard](https://dashboard.sarvam.ai/). Keep it out of client builds and version control. Requests can use paid credits. The on-device photo transfer service has no Sarvam dependency.

The Node adapter sends HTTPS requests only to `api.sarvam.ai` with `api-subscription-key` authentication. It keeps no data store and does not log keys, audio, images or transcript content. For cloud features, use images and recordings the people involved agree to share with Sarvam.

| CutSync action | Data sent | Provider and behaviour |
| --- | --- | --- |
| `transcribe` | A single clip up to 30 seconds, its language and a short haircut vocabulary | [Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) handles code-mixed speech, including English haircut terms. |
| `speak` | Up to 2,500 characters and a language | [Bulbul v3](https://docs.sarvam.ai/api-reference/text-to-speech/convert) returns WAV audio. Use native Indic script for best pronunciation. |
| `translate` | Text, source and target languages | [Mayura](https://docs.sarvam.ai/api/api-guides-tutorials/models/mayura) uses conversational phrasing for English and Indic pairs up to 1,000 characters. [Sarvam Translate](https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate) supports direct Indic pairs and longer messages up to 2,000 characters. Matching languages return the text locally. |
| `recommend` | Customer portrait, optional reference, style names and preferences | [Gemma 4 on Token Factory](https://docs.sarvam.ai/api/token-factory/models/gemma-4-31b) chooses a style and describes visible features. Use compressed portraits. The full API request including base64 must fit within 10 MiB. |
| `consult` | Current plan including note, style, speaker, language and utterance | [Sarvam 105B](https://docs.sarvam.ai/api/token-factory/chat-completions) proposes structured edits. [Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism) independently checks for disagreement. This action normally makes two requests. |

The adapter returns `prism: false` if the independent review is unavailable. A proposed change to expose the scalp is always flagged. Do not interpret silence, recognition output or a model response as consent. Show the proposed change to both people before applying it. Confirm any guard number, amount to remove or length to leave.

## Test the integration

From the project root run `node --test server/sarvam.test.mjs`. Tests use a simulated provider, require no key and make no network calls.

For a live check with a funded key, use a sample portrait for a style recommendation. Choose a low fade with no visible scalp and ask in Hindi, “नीचे से ज़ीरो कर दें?” Verify the proposed change gets flagged, no settings change until approved, and the translated message can be read aloud. Confirm that “ऊपर से दो इंच छोड़ना” and “ऊपर से दो इंच काटना” are distinguished as leaving and removing length. Ask for clarification before acting on either one.
