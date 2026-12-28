# CutSync guide

Everything the app can do, in detail. For a short introduction, see the [README](../README.md) or [open the live salon](https://adwaithpv.github.io/CutSync/).

CutSync turns a haircut reference into a preview and a bilingual plan that a customer and barber can review on one device. It includes a local photo engine, a 12-cut library, a before-and-after slider, a saved-cuts gallery and optional Sarvam services for a two-way consultation.

## Use the website

Choose **Hear a sample talk** to hear a barber and a customer agree on a change through Sarvam, no key needed. Choose **Use sample photo** to explore the salon immediately, or take or upload a front-facing photo. The first personal try-on downloads roughly 32 MB of models and WebAssembly. Use a current browser with WebGL enabled. Photos are processed on the device by default. **Saved cuts** stays in this browser profile, so a local installation and the website have separate collections.

The public build uses MediaPipe and Canvas for analysis, three-angle scans, hair transfer and face checks. Its results can differ from the Python and OpenCV version. Public social links can be saved with the plan. For a try-on from a Pin or Reel, add a screenshot or choose a frame from a saved video.

Sarvam is optional. To use it on the website, go to **Settings → Use Sarvam AI**, enter your own key and save. These requests go directly to Sarvam and may use credits. Refreshing the page clears the key.

### Publish changes

The Pages workflow tests and builds pushes to `main` and deploys only `dist-pages/`. On a fork, select **GitHub Actions** under **Settings → Pages**. To verify the browser build from the project directory with Node 22 and Chrome installed, run the following commands.

```sh
npm ci
npm run build:pages
npm run test:pages
npm run test:offline
```

`test:pages` serves the build temporarily under a subdirectory and tests it with the bundled portraits. `test:offline` plans a cut, stops the server and finishes the haircut without it. To check the published CutSync site, run `npm run test:pages -- --live`.

## Launch on Windows

If the studio is already running, open [CutSync on this computer](http://127.0.0.1:4811). To start again, double-click **Start CutSync.cmd**. Keep the terminal open while using the studio. Press Ctrl+C there to stop a foreground session.

For a new installation, extract the ZIP to a writable folder. Install Node.js with npm (Node 22 LTS recommended) and Python 3.12 or uv. Double-click the launcher. The first run downloads open-source dependencies, prepares an isolated Python environment, builds the site and opens your browser. Photo models and the sample haircut library are bundled. No CUDA setup or paid image API is needed. Chrome is recommended for the camera and microphone.

For a manual installation on Windows, Linux or macOS, run the following commands from the CutSync folder.

```sh
npm ci
npm run setup
npm run build
npm start
```

Use `npm run dev` for hot reload during development. For manual installs without uv, the setup script looks for CPython 3.12. The studio uses loopback port 4811 and the worker uses 4812. For a different pair, set PORT and VISION_PORT in a local .env and run npm start. The launcher and browser tests use the default port. The app is designed for a single local user. The mobile layout does not make a laptop's loopback address accessible to a phone.

## At home and at the salon

Choose the cut at home, when you have time. The barber's part starts when you sit in the chair.

- **In the chair, without a plan.** Tap **I’m in the chair now** on the first screen. Choose the language your barber speaks and tap a cut. The barber sees that picture and the usual steps for it straight away. The steps follow the cut, not your own hair, so let the barber say whether your hair is long enough. **More → Choose another cut** goes back to the board.
- **At home.** Take a photo, pick a style, check the preview and read through the plan. Select **Save for the salon**. The cut stays in this browser on this device, so use the phone you will take with you.
- **At the salon.** Open CutSync on the same phone and tap your cut on the first screen, or select **I’m at the salon** in the plan. Pass the phone to your barber. The haircut comes first, as a large picture. Tap **Front**, **Side** or **Back** to turn the customer in the chair, or a small photo to compare. These tabs are in the barber's language. The 3D views show the style on a model, so add your own with **More → Add a side or back photo** when it matters. Each step below is a full sentence in everyday words with a drawing of the part it is about. Tap a step to see that part. **Listen**, **Talk** and **OK** stay under the thumb, in the barber's language with yours beneath. Everything else, such as editing the plan, Monty’s cut map, references, printing and your own language, is behind **More**.
- **During the cut.** Progress is saved at every step. If the phone locks or the browser reloads the page, one tap brings you back to the same step. The screen stays on for ten minutes after each touch where the browser allows it.
- **Poor signal.** The website keeps itself on the phone after the first visit, so a saved plan opens without a connection. Sarvam translation and voices need the internet, and the built-in English, Hindi, Kannada, Tamil, Gujarati, Punjabi and Odia plans do not. A first personal try-on also needs a connection.

## Inside Monty’s Hair Saloon

CutSync opens inside a neighbourhood barbershop in 1994. The whole visit happens inside the shop, like a scene in a game. Monty talks to you from the box at the bottom, and the camera moves to wherever the next step takes place.

- **Photo.** The chair is empty. Take a photo with the stand camera or upload one, check it in the mirror, and the customer walks in, sits down and gets the cape.
- **Style.** The cuts hang as framed pictures on the board. Point at one and the customer in the chair wears it. **Your hair today** sets the hair they start with.
- **Preview.** Monty cuts, the chair turns to the mirror, and your before and after appears in the glass.
- **Barber plan.** Top, sides, skin fade, fringe and neckline are pinned to the customer's head. Point at a line to turn the chair to it. Select it to change it, and the hair in the chair changes too.
- **Finished cut.** The customer looks in the mirror, the cape comes off and the chair turns to show both sides.
- Drag the customer to spin the chair. The camera, radio, TV, saved-cuts album and bell in the shop can be clicked. Every one of these also has an ordinary button, so the app works with a keyboard and a screen reader.
- On phones, the shop stays at the top and the controls sit in a sheet below it.
- The bell button at the top turns the short shop sounds off or on.
- Tap the TV to switch between cricket and a test card.
- The pause button at the top stops the shop animation. The scene also honours your system preference for reduced motion. On browsers without WebGL 2, the shop plays a short render of the same scene. The moving camera, the pictures on the wall and the pinned labels require live rendering. Without it, the same controls appear as ordinary panels.
- Turn **Salon Radio** on at the speaker knob. Drag the radio dial to change volume. The music is *Monty Ki Dukaan* (Monty's Shop), an original instrumental with the feel of 1970s Hindi film songs. Harmonica and a whistle carry the tune over guitars, bongos and tabla, and violins answer. It plays softly and sounds like a small old radio, with a narrow, slightly overdriven tone and some crackle. The instruments come from a free SoundFont, credited in [radio-credits.txt](../public/salon/radio-credits.txt). The radio starts off and pauses while Monty speaks, during microphone use and when the tab is hidden.
- The people and chair use Three.js. The barber reaches with jointed arms, opens and closes the shears and lifts a comb over the customer's hair. The seated character turns, blinks and breathes. This scene uses two fictional studio characters. Taking a photo personalises the preview and hair advice. The 3D customer takes on the hair you describe and the cut you pick, but not your face.

The room is a 3D set built in `src/shop/Room3D.js`. The wall, sign and calendar carry the photographic textures, and the mirror, counter, chairs, TV, radio, camera and bottles have real depth. Monty and the customer are full 3D figures. Their heads are fitted to 468 landmarks of two synthetic portraits, which also supply the skin. Hair, moustache and brows are grown strand by strand. `src/shop/look.js` describes each cut and each line of the plan in lengths, and `src/shop/Hair3D.js` regrows the customer's hair to match, fades included. The shirt, apron, towel and cape were cut and simulated as cloth. Monty has a skeleton: his hands follow the shears and the comb, and the elbows and shoulders follow the hands. Both figures blink, smile and look around. Skin, cloth, hair and eyes each have their own shading, and the room is reflected in chrome and eyes. The renderer uses the depth of the moving surfaces to shade the spaces between fingers, fabric and face. Smaller screens use fewer strands and lighting samples.

The figures are in `public/salon/cast`. [The studio notes](../studio/README.md) explain how to rebuild them.

## A first walkthrough

1. **Photo.** Select **Take a photo** for a mirrored camera with a framing guide or **Upload photo** for a JPG, PNG or WebP up to 24 MB. You can also drop or paste an image here. Keep your whole head in frame. Choose **Scan my hair** to add a side view and a top view, or **Enter manually** to continue with just your front photo. **Use sample photo** lets you explore without a camera or a personal photo.
2. **Style.** Review **Your hair today**. You can edit all four details here or scan again. **For you** shows cuts that pass those checks. Use **Find my style** for a personal pick or **Add a reference** for a Pin, Instagram Reel, screenshot or video.
3. **Preview.** Drag the divider or tap **Before** and **After**. Tap **Compare** to return to the split view. The sliders button lets you adjust size, position and colour matching. **Face protection** reports the checked pixel count. Download the preview as a PNG, choose **Change style** to try another, or select **Create barber plan** when you like it.
4. **Barber plan.** Set the customer and barber languages. Have Monty explain the cut or tap any instruction to edit it. Review suggested settings from a custom reference together. **Angle** adds a side or rear image. At the salon, select **I’m at the salon**. For a consultation, select **Talk** and try “Neeche se zero kar dete hain”. A warning flags the conflict with a no-skin-fade plan. Keep the plan or explicitly approve a change. Confirm measurements together.
5. Tap **OK**. The barber and the customer each say yes once, in their own language, and the cut begins. Review sides, fringe and neckline in turn with the same three buttons. Editing the plan restarts these checks. Add an optional **Final photo** and save the cut or print a bilingual card using **Print or save PDF**.

Use the numbered steps to return to a previous screen without losing the current preview. Canceling a replacement photo leaves your last cut intact. Confirming a different portrait starts a new cut. Choosing a different style creates a new plan. Save any cut you want to keep before making these changes or refreshing the tab.

**Saved cuts** reopens photos and plans directly. Local saves use IndexedDB in this browser profile for this URL. Changing browsers or ports shows a different collection. Clearing site data removes these saves. Downloaded files are separate.

## Scan my hair

Monty reuses the front photo. Keep your hair dry and loose, in even light. Use three current photos of the same haircut. The scan checks framing and repeated images but does not verify identity.

1. Turn to either side to show a temple, one ear and the outline at the back. Take or upload a side photo.
2. Tilt your head forward so the camera can see your hairline and crown. Take or upload a top photo. The three-second timer gives you time to get into position. Tap either thumbnail to replace that view.
3. Select **Analyse hair**. Monty estimates usable length at the front, length at the sides, visible texture and coverage on top. Correct any estimate and tap **Use these details** to update the shortlist. Your manual corrections carry over when scanning the same portrait again. **Reset to photo estimates** clears those corrections in the review.

The default scan runs on this computer. Even with Sarvam enabled, the three photos go to Sarvam only if you opt in to a second opinion for this scan. That can use credits. If the two estimates disagree, Monty favours less length and coverage and leaves conflicting textures **Unsure**. If the provider fails, you can review the local results.

The side and top scan photos are temporary. Leaving the scan discards them from the app. Saving a cut can keep your front photo and accepted hair details. Photos added separately as barber references are saved with the plan. To try all three views without using personal photos, select **Use sample photo**, then **Scan my hair** on the Style screen.

## What can I get today?

With the front photo alone the local engine checks the outline of the top and sides. Texture and coverage start at **Unsure**. The three-view scan uses visible patterns and how much scalp shows through on top. A part, glare, styling products, curl shrinkage or low contrast can skew these estimates. Photos cannot measure exact length, strand density or hair health. If the length is unclear, check how far the front reaches when dry and loose. Use the shortest usable length if the front and crown differ. The app leaves out looks that depend on missing information.

The filters describe the pictured cuts. A close buzz allows an edge tidy-up today. A centre part needs a longer front and length at the temples. The high quiff needs a front that can sweep up and full coverage. Monty considers your goal and estimated face shape after eliminating unsuitable looks. If you opt into Sarvam, the app sends your current hair details, the eligible style names and your photo for a second opinion. CutSync checks the choice against the shortlist.

**All**, **Short**, **Medium** and **Long** include inspiration. Look for labels like **Grow first** or **Check texture**. The preview explains the limiting factors. When a reference needs growth or cannot be verified, the barber plan starts with a conservative tidy-up and opens on your original photo. Maintenance recommendations and cuts for light or uncertain coverage also use the original photo so a fuller overlay cannot imply new growth. Changing your hair details updates the shortlist and pauses access to your previous plan. Use **Undo hair changes** to restore it, or choose a cut again to replace it. Save any plan you want to keep first.

Monty adds instructions for the selected profile, such as preserving temple length, checking a curl after it dries or avoiding thinning shears. Preset instructions work in English, Hindi, Kannada, Tamil, Gujarati, Punjabi and Odia locally. Edited notes are shown in the original English unless you use connected translation.

## Meet Monty

Tap Monty’s illustrated card on the preview screen to open **Monty’s cut guide**. Each library style has a short explanation, a styling tip and a question for the barber. Choose **Listen** for English playback with a compatible local voice. With Sarvam enabled, select a language for translation and Bulbul playback. For an uploaded reference, a matching silhouette can suggest a guide. Check the details with your barber.

Choose **Find my style → Suggest a style** for Monty’s personal pick. Your portrait stays visible while the style is fitted locally. **Your preview** shows the result on your photo. **Hear recommendation** explains the choice. **Try this cut** uses the same fit in Preview and Barber plan, keeping the style reference separate. If a fit fails, **Retry preview** repeats only the local fitting. The initial estimate runs locally. Sending a photo for a second opinion requires an explicit opt-in with Sarvam connected.

Previously saved cuts keep their original preview and instructions. For a fresh recommendation from an older save, return to **Style** and check your hair details. **Adjust fit → Apply changes** rerenders an existing overlay with the current engine. Maintenance plans use the unchanged photo and have no overlay to adjust.

In **Barber plan**, set the barber’s language, then open **Monty’s cut map → Explain full cut**. Monty points to the top, sides, skin fade, fringe and neckline while reading the current instructions. An extra note follows if available in that language. Each numbered marker selects an area. Choose **This part** to replay a single instruction. **Pause**, **Resume** and **Stop** control narration. Exploring the map leaves the cut and approvals unchanged. The diagram illustrates locations across styles and does not track landmarks on your photo.

Choose **Connect Sarvam** to use Bulbul. Monty’s mouth follows the volume of the returned audio clip. When Sarvam is off, the standard plan lines play from Bulbul recordings in English, Hindi, Kannada, Tamil, Gujarati, Punjabi and Odia. Edited notes and other lines use installed device voices with approximate mouth movements. If the device lacks the barber’s voice, **Preview in English** tries a local English voice for this walkthrough without changing the saved languages. Monty follows your system’s reduced-motion setting.

## Pinterest and Instagram

1. Copy the link from the share menu on an individual Pin, Instagram Reel or post. Paste it in **Add a reference** or directly into the Style, Preview or Barber plan screen. Use **Add link only** to keep the link for the barber. The local installation also supports **Load preview** to request a public cover.
2. If the post has no usable public cover, leave the link in the field and paste a screenshot or select a saved video you have permission to use. The app can read JPG, PNG, WebP and browser-supported video, including H.264 MP4 and WebM. Video files must be under 300 MB. Select a clear frame using the timeline and fine adjustments. Use **Crop** to drag a rectangle around a single person.
3. Choose **Try on this cut** to fit a front view and start a new editable plan, or **Add to plan only** to keep an angle or inspiration photo without replacing the current preview. If a fit fails, you can still attach the image. Review the references on the Style, Preview or Barber plan screen. Select **Save cut** to persist up to six references and their source links per cut. Open a thumbnail to edit or remove an attachment. Removing the attachment leaves the fitted preview unchanged.

Loading a preview sends a request for the cleaned public URL to the platform and, if available, its image host. It never uses your account or login cookies. Some links, especially Reels, expose no cover. The importer does not download videos from links. Videos you choose are decoded in your browser. Only the selected frame and its timestamp can be attached. As with other references, only opt into cloud analysis for photos you are allowed to send to Sarvam. Source links may appear on printed plans.

## Enable Sarvam

Use the **Settings** gear or **Connect Sarvam** in Monty’s player. Enable **Use Sarvam AI**, enter a [Sarvam API key](https://dashboard.sarvam.ai/) and save. The tab holds the key in memory. For a private server-side key, copy .env.example to .env, fill in SARVAM_API_KEY, restart and enable Sarvam in the interface. The setting indicates an enabled connection, not a verified account balance. Never put the key in a public file, client build or repository.

**Local mode** supports the camera, three-view scan, mask-based transfer, fitting, approximate recommendations, plan editing, fixed instructions and checkpoints in English, Hindi, Kannada, Tamil, Gujarati, Punjabi and Odia. Typed change detection recognises a limited set of English, Hindi and Hinglish phrases. The standard plan lines are recorded in Bulbul's voice, so they play without a key. Your own notes need a local browser voice in the chosen language.

**Connected mode** adds Sarvam 105B, Prism, Saaras v4, Bulbul v3, Mayura, Sarvam Translate and Gemma 4 via Token Factory. It enables recorded speech, free-form translation, plan updates and independent conflict checks, and adds Telugu, Malayalam, Bengali and Marathi to the language selectors. Numbers and ambiguous proposals require confirmation. If Prism fails the UI reports the remaining 105B check. Voice output uses Sarvam when enabled. See [the service guide](../server/SARVAM.md) for data flow and a live test.

No Sarvam key ships with this build. The sample talk and the plan voices are real Sarvam replies recorded once with `studio/voices.mjs`. The browser integration suite uses simulated provider replies and a simulated microphone. Real provider access, regional pronunciation, latency and billing depend on the account. Review translations with a fluent speaker before relying on them.

## Privacy and limitations

- Input photos are decoded into a working image up to 1280 pixels on the long edge. Transfer and face checking run on your device. Uploaded photos are held in session memory unless you save them. Saved photos are accessible to anyone using this browser profile.
- Connected mode sends requested recordings, consultation text, relevant plan details and translations to Sarvam. The photo recommendation flow needs its own consent before sending photos. Sarvam calls may cost credits. Play audio only when both people agree.
- The preview uses actual reference hair texture and geometric alignment. It is a 2D composite. It cannot infer the unseen back of a head or recreate hidden skin exactly. A radically shorter cut, obstructed head, different angle, highly textured background or overlap around the ears may leave visible seams. The zero-change check compares only the protected central face region against the working photo. Hairline, forehead and ears are outside that check. A matching outline cannot establish a clipper guard, hair texture or real barber result.
- The sample portraits are synthetic studio images. Catalogue previews were computed with the Python transfer engine. Only use client photos you have permission to process. CutSync has no shared accounts.
- See [vision notes](../vision/README.md) for algorithms, model provenance, verification and reproduction. The included model notices are in vision/models. The interface uses React, Vite, Lucide, Fraunces, Manrope and Bricolage Grotesque. Monty’s animated character is drawn and rigged in SVG. The 3D figures start from the CC0 base mesh of [MakeHuman](https://github.com/makehumancommunity/makehuman). The original mascot concept and illustrated profile use AI-generated artwork created for CutSync. Consult the corresponding package licences before redistributing dependencies.

## Verification and maintenance

```sh
npm test
# With the default server running and Google Chrome installed
npm run test:ui
# From the project root using the virtual environment's Python
.venv/Scripts/python.exe -m vision.smoke_test
```

On Linux or macOS use `.venv/bin/python`. The standalone vision smoke test starts its own loopback worker. The browser suite uses an isolated profile with bundled portraits, fake camera and microphone streams, and local provider fixtures. It writes only test evidence to test-results. The suite tests rendering, upload, fit, PNG download, recommendation, speech controls, mouth movement, Hindi narration order, map markers, bilingual review, explicit approvals, progress, persistence, printing and deletion.

If the photo engine is unavailable, close any duplicate CutSync instance, run `npm run setup`, then restart. If the library changed, run `python -m vision.build_silhouettes` and `python -m vision.build_samples` in the virtual environment, followed by `npm run build`. Do not distribute .env, .venv, node_modules, private photos or personal test data.
