# Sarvam in CutSync

Use Settings to supply a Sarvam API key, or set `SARVAM_API_KEY` in the server environment before starting the app. Get a key from the [Sarvam dashboard](https://dashboard.sarvam.ai/). Keep it out of client builds and version control. Requests can use paid credits. The on-device photo transfer service has no Sarvam dependency.

The shared adapter sends HTTPS requests only to `api.sarvam.ai` with `api-subscription-key` authentication. The local installation runs it in Node. The GitHub Pages build runs it directly in the browser with the visitor's tab-only key. It keeps no data store and does not log keys, audio, images or transcript content. For cloud features, use images and recordings the people involved agree to share with Sarvam.

| CutSync action | Data sent | Provider and behaviour |
| --- | --- | --- |
| `transcribe` | A single clip up to 30 seconds, its language and a short haircut vocabulary | [Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) handles code-mixed speech, including English haircut terms. |
| `speak` | Up to 2,500 characters and a language | [Bulbul v3](https://docs.sarvam.ai/api-reference/text-to-speech/convert) returns WAV audio. Use native Indic script for best pronunciation. |
| `translate` | Text, source and target languages | [Mayura](https://docs.sarvam.ai/api/api-guides-tutorials/models/mayura) uses conversational phrasing for English and Indic pairs up to 1,000 characters. [Sarvam Translate](https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate) supports direct Indic pairs and longer messages up to 2,000 characters. Matching languages return the text locally. The app stores Odia as `or-IN`, the code browsers use, and the adapter sends Sarvam's `od-IN`. |
| `interpret` | One sentence, who said it, source and target languages | [Sarvam 105B](https://docs.sarvam.ai/api/token-factory/chat-completions) translates between barber and customer, knowing that it is about a haircut. A general translation can lose a word such as “zero”, which decides whether skin shows. Falls back to `translate` if the answer is unusable. |
| `hair-opinion` | Front, side and top photos, each separately labelled within a single request | [Gemma 4 on Token Factory](https://docs.sarvam.ai/api/token-factory/models/gemma-4-31b) gives a second estimate for each visible hair detail. This optional action requires permission to share all three photos. |
| `recommend` | Customer portrait, optional reference, reviewed hair details, eligible style names and a preference | [Gemma 4 on Token Factory](https://docs.sarvam.ai/api/token-factory/models/gemma-4-31b) chooses a cut from the shortlist and explains what to keep or trim. Use compressed portraits. The full API request including base64 must fit within 10 MiB. |
| `consult` | Current plan including note, style, speaker, language and utterance | [Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism) chooses what the sentence asks for in each part of the plan, with a probability, and checks for disagreement. [Sarvam 105B](https://docs.sarvam.ai/api/token-factory/chat-completions) writes the summary, the reason and any extra wish. The three requests run at the same time. Prism reads the sentence without the plan beside it, because it then confuses the two far less. |

A setting changes only when Prism gives it a probability of at least 0.9. If it only suspects a change, CutSync asks instead of guessing. Any hint of cutting to the skin is asked about, too. If Prism is unavailable, the adapter returns `prism: false` and uses the edits that 105B proposes. If 105B's words do not arrive, Prism's reading is enough to go on. A proposed change to expose the scalp is always flagged. Do not interpret silence, recognition output or a model response as consent. Show the proposed change to both people before applying it. Confirm any guard number, amount to remove or length to leave.

## Three-view hair estimate

The local scan runs without an API key. With Sarvam connected, the customer can separately opt in to a second opinion. The `hair-opinion` action takes three distinct inline JPEG, PNG or WebP photos. Use `source` for the front, `side` for a side view showing an ear and `crown` for the top. Compress the pictures before sending them. The complete outbound JSON body, including all three base64 images, must fit within 10 MiB. [Gemma 4 limits](https://docs.sarvam.ai/api/token-factory/models/gemma-4-31b)

The response contains `hair` using the categories below, a `confidence` level for each category and a short `evidence` summary built from those checked values. Confidence is a qualitative estimate. Low-confidence answers and the texture of a buzz cut are marked `unknown`. Coverage describes what is visible in the photos. Light, styling and a natural part can change its appearance. Confirm uncertain details manually before choosing a cut. The adapter discards malformed answers and never retries the paid request automatically.

## Hair recommendations

After the customer opts in, `recommend` checks four hair details locally before sending the portrait. The adapter accepts these values for `hair`.

| Field | Accepted values |
| --- | --- |
| `length` | `buzz`, `short`, `medium`, `long`, `unknown` |
| `sides` | `close`, `full`, `overEar`, `unknown` |
| `texture` | `straight`, `wavy`, `curly`, `coily`, `unknown` |
| `density` | `light`, `average`, `full`, `unknown` |

The server intersects the requested names with the cuts eligible for the current hair. Unknown length or an empty shortlist stops the request before a photo leaves the computer. A preference for volume or a longer reference cannot expand the list. Both the prompt and the structured response schema use this same shortlist. If a provider suggests another cut, the adapter discards the answer and returns HTTP 502 with the prefix `[STYLE_NOT_ALLOWED]` so the client can fall back locally. The adapter never retries a paid request automatically.

Earlier clients can omit the entire `hair` object. In that case the server limits its answer to the supplied style names and has no reviewed hair details to check.

## Monty’s voice

Opening the map does not generate speech. With Sarvam connected, **Explain full cut** requests one Bulbul clip per area, plus a final clip for an extra instruction if available. The player requests the next line while the current one plays. **Stop** ends playback immediately, though a request already sent may still incur a charge. Clips are reused in memory for the same text while that dialog, language and plan remain active. **This part** plays just the selected instruction. Monty uses the returned WAV audio to time mouth movement and advances the pointer when the clip finishes. No portrait is needed for speech.

## Test the integration

From the project root run `node --test server/sarvam.test.mjs`. Tests use a simulated provider, require no key and make no network calls.

For a live check with a funded key, use a sample portrait for a style recommendation. Choose a low fade with no visible scalp and ask in Hindi, “नीचे से ज़ीरो कर दें?” Verify the proposed change gets flagged, no settings change until approved, and the translated message can be read aloud. Confirm that “ऊपर से दो इंच छोड़ना” and “ऊपर से दो इंच काटना” are distinguished as leaving and removing length. Ask for clarification before acting on either one.
