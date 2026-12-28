# CutSync

**Get the haircut you asked for, even when you and your barber don't share a language.**

[**Open the salon**](https://adwaithpv.github.io/CutSync/) and tap **Hear a sample talk**. It runs in the browser, with no account and no key.

![A sample talk: the barber suggests the zero machine in Hindi, CutSync warns that it goes against the plan, and the customer answers in English](docs/talk.webp)

## The problem

You show a photo and say “short on the sides”. The barber hears something else, and hair that is gone takes weeks to come back. It gets harder when you have moved to a city whose language you don't speak.

A new year often starts with a new look. CutSync is for the resolution to finally say what you want in the barber's chair, and to be understood.

**Track: Open Initiative.** None of the listed resolutions covers this one, yet most of us sit in that chair several times a year. Sarvam makes it possible, because the talk between a barber and a customer is spoken, mixed and in Indian languages.

## How it works

**Already in the chair?** Tap **I’m in the chair now**, choose your barber's language, tap a cut and pass the phone across. No photo is needed.

**Planning ahead?** Try cuts on your own photo first.

| At home | At the salon |
| --- | --- |
| ![Choosing a cut in Monty's shop](docs/home.webp) | ![The plan for the barber in Tamil, with a large picture of the cut and three buttons](docs/salon.webp) |
| Take a photo, try cuts on your own face and save the plan. | Hand over the phone. The barber sees the cut as a large picture and reads or hears each step in their language, in full, everyday sentences. Three large buttons, **Listen**, **Talk** and **OK**, are in that language too. |

If either of you wants something different, tap **Talk** and speak. CutSync translates, shows what would change in the plan, and warns before anything that can't be undone, such as cutting down to the skin. Nothing changes until you accept it, and both of you agree before the first cut.

A saved plan opens without a signal, and your photo stays on your device unless you choose to share it.

## What Sarvam does

| Model | Its job in the chair |
| --- | --- |
| **Saaras v4** | Writes down mixed speech such as “side में zero machine लगा दूँ?” |
| **Sarvam 105B** | Translates it with the haircut in mind, so that “zero” is never lost, and sums it up |
| **Prism** | Decides which part of the plan the sentence would change and whether that goes against it. If it isn't sure, CutSync asks |
| **Bulbul v3** | Reads the plan and the translation aloud |
| **Mayura and Sarvam Translate** | Translate notes and other text in ten Indian languages and English |
| **Gemma 4 on Token Factory** | Gives a second opinion on your hair and on which cut suits you, only if you agree to share the photos |

The sample talk and the plan voices are real Sarvam replies, recorded once so that everyone can try them for free. To speak for yourself, add your own key under **Settings**. The [Sarvam notes](server/SARVAM.md) explain each request.

## Run it yourself

You need Node 22, Python 3.12 or uv, and Chrome. On Windows, double-click **Start CutSync.cmd**. Elsewhere:

```sh
npm ci
npm run setup
npm run build
npm start
```

Then open http://127.0.0.1:4811. `npm test` runs the tests.

## Read more

- [Guide](docs/GUIDE.md): every feature, privacy, limits and publishing
- [Sarvam notes](server/SARVAM.md): models, data sent and safety checks
- [Studio](studio/README.md): how the 3D barber, customer and voices were made
- [Vision notes](vision/README.md): how the photo try-on works

The people in the pictures are not real. Monty, the customer and the sample portraits were made for CutSync.
