# CutSync

CutSync turns a haircut reference into a preview and a bilingual plan that a customer and barber can review on one device. It includes a local photo engine, a 12-cut library, a before-and-after slider, a saved-cuts gallery and optional Sarvam services for a two-way consultation.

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

## A first walkthrough

1. Drag the dividing line on the sample model and try **Curtains**. Select **Change photo** to choose a selfie or use the camera. Show the whole head against a plain wall, with both eyes visible. Use photos you have permission to process.
2. Use **Add a reference** for a Pin, Instagram Reel, photo, screenshot or video. Use the sliders icon to change size, position or colour matching. **Face protection** reports the checked pixel count. You can download the preview as a PNG. A low-resolution sample photo can look soft at high zoom.
3. **Find my style** uses a local face-shape estimate and a preference. With Sarvam enabled, opt in to send the photo for a second opinion. 
4. Select **Create barber plan**. A catalogue cut has an editable starting plan. A custom reference is compared with library outlines. An uncertain match starts with conservative defaults. Review the sides and hairline in **Edit plan**. Use **Angle** for a supplementary side or rear image.
5. Set different languages for the two participants. Select **Discuss a change** and choose “Neeche se zero kar dete hain”. When the plan says no skin fade, the warning shows the conflict. Use **Keep plan** or explicitly approve a change. Enter precise measurements manually after confirming what should be cut off and what should remain.
6. In **Agree on cut**, confirm separately for both people. Review sides, fringe and neckline in turn. A plan edit restarts these checks. Attach an optional photo of the finished cut. Save the cut or print a bilingual card using **Print or save PDF**.
7. Reopen or delete a saved cut in **Saved cuts**. Save before refreshing, switching to a new look or replacing a photo. Local saves use IndexedDB in this browser profile for this URL. Changing browsers or ports will show a different collection. Clearing site data removes these saves. Downloaded files are separate.

## Pinterest and Instagram

1. Copy the link from the share menu on an individual Pin, Instagram Reel or post. Paste it in **Add a reference** or directly into the studio. Use **Load preview** to request the public cover, or **Add link only** to keep a link for the barber without requesting a cover.
2. If the post has no usable public cover, leave the link in the field and paste a screenshot or select a saved video you have permission to use. The app can read JPG, PNG, WebP and browser-supported video, including H.264 MP4 and WebM. Video files must be under 300 MB. Select a clear frame using the timeline and fine adjustments. Use **Crop** to drag a rectangle around a single person.
3. Choose **Try on this cut** to fit a front view and start a new editable plan, or **Add to plan only** to keep an angle or inspiration photo without replacing the current preview. If a fit fails, you can still attach the image. Review the references in either the studio or barber mode. Select **Save cut** to persist up to six references and their source links per cut. Open a thumbnail to edit or remove an attachment. Removing the attachment leaves the fitted preview unchanged.

Loading a preview sends a request for the cleaned public URL to the platform and, if available, its image host. It never uses your account or login cookies. Some links, especially Reels, expose no cover. The importer does not download videos from links. Videos you choose are decoded in your browser. Only the selected frame and its timestamp can be attached. As with other references, only opt into cloud analysis for photos you are allowed to send to Sarvam. Source links may appear on printed plans.

## Enable Sarvam

Click **Connect Sarvam**, enable the switch, enter a [Sarvam API key](https://dashboard.sarvam.ai/) and save. The tab holds the key in memory. For a private server-side key, copy .env.example to .env, fill in SARVAM_API_KEY, restart and enable Sarvam in the interface. The setting indicates an enabled connection, not a verified account balance. Never put the key in a public file, client build or repository.

**Local mode** supports the camera, mask-based transfer, fitting, approximate recommendations, plan editing, fixed instructions and checkpoints in English, Hindi, Kannada and Tamil. Typed change detection recognises a limited set of English, Hindi and Hinglish phrases. Playback requires a local browser voice in the chosen language.

**Connected mode** adds Sarvam 105B, Prism, Saaras v4, Bulbul v3, Mayura, Sarvam Translate and Gemma 4 via Token Factory. It enables recorded speech, free-form translation, plan updates and independent conflict checks, and adds Telugu, Malayalam, Bengali and Marathi to the language selectors. Numbers and ambiguous proposals require confirmation. If Prism fails the UI reports the remaining 105B check. Voice output uses Sarvam when enabled. See [the service guide](server/SARVAM.md) for data flow and a live test.

No Sarvam key ships with this build. The browser integration suite uses simulated provider replies and a simulated microphone. Real provider access, regional pronunciation, latency and billing depend on the account. Review translations with a fluent speaker before relying on them.

## Privacy and limitations

- Input photos are decoded into a working image up to 1280 pixels on the long edge. Transfer and face checking run on the computer, using MediaPipe and OpenCV. Uploaded photos are held in session memory unless you save them. Saved photos are accessible to anyone using this browser profile.
- Connected mode sends requested recordings, consultation text, relevant plan details and translations to Sarvam. The photo recommendation flow needs its own consent before sending photos. Sarvam calls may cost credits. Play audio only when both people agree.
- The preview uses actual reference hair texture and geometric alignment. It is a 2D composite. It cannot infer the unseen back of a head or recreate hidden skin exactly. A radically shorter cut, obstructed head, different angle, highly textured background or overlap around the ears may leave visible seams. The zero-change check compares only the protected central face region against the working photo. Hairline, forehead and ears are outside that check. A matching outline cannot establish a clipper guard, hair texture or real barber result.
- The sample portraits are synthetic studio images. Catalogue previews were computed with the same local transfer engine as uploads. Reference photography for real clients and shipping or publishing a hosted version require appropriate permissions. This build has no shared accounts or public deployment.
- See [vision notes](vision/README.md) for algorithms, model provenance, verification and reproduction. The included model notices are in vision/models. The interface uses React, Vite, Lucide, Manrope and Bricolage Grotesque. Consult the corresponding package licences before redistributing dependencies.

## Verification and maintenance

```sh
npm test
# With the default server running and Google Chrome installed
npm run test:ui
# From the project root using the virtual environment's Python
.venv/Scripts/python.exe -m vision.smoke_test
```

On Linux or macOS use `.venv/bin/python`. The standalone vision smoke test starts its own loopback worker. The browser suite uses an isolated profile with bundled portraits, fake camera and microphone streams, and local provider fixtures. It writes only test evidence to test-results. The script tests rendering, upload, fit, PNG download, recommendation, bilingual review, explicit approvals, progress, persistence, printing and deletion.

If the photo engine is unavailable, close any duplicate CutSync instance, run `npm run setup`, then restart. If the library changed, run `python -m vision.build_silhouettes` and `python -m vision.build_samples` in the virtual environment, followed by `npm run build`. Do not distribute .env, .venv, node_modules, private photos or personal test data.

