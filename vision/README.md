# Local haircut preview

This optional worker runs the same CPU photo pipeline used to prepare the included previews. CutSync launches the worker on loopback. It reads the three bundled model files and has no network dependencies during inference. The worker does not write selfies, references, requests or previews to disk.

## Run separately

Start in the CutSync directory with CPython 3.12 installed. These commands use PowerShell.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r vision\requirements.txt
.venv\Scripts\python.exe -m vision.smoke_test
.venv\Scripts\python.exe -m uvicorn vision.app:app --host 127.0.0.1 --port 4812 --no-access-log
```

Use `.venv/bin/python` on macOS or Linux. Run a single worker. The main app normally starts it automatically. To regenerate examples and pixel counts for the bundled portraits, run `python -m vision.build_samples` with the virtual environment active. That command overwrites matching files in `public/previews`.

## Interface

- `GET /health` returns status once the local models are loaded.
- `POST /analyze` takes a `source` image data URL. Its shape hint uses landmark ratios and is a rough starting point. The additional `closestStyle` value is the ID of a visually similar library silhouette or `null` if the match is weak, ambiguous, or the index is missing. Treat it as an editable suggestion. The matcher cannot recover texture, fade height, guard number, or how the style looks from behind.
- `POST /transfer` takes `source` and `reference` image data URLs. Optional fields are `keepColor` (default true), `scale` (0.7–1.3), `dx` and `dy` (−0.25 to 0.25 of source width and height respectively). The response includes a PNG data URL in `image`, a PNG `mask` with white for protected pixels, `protectedPixels`, `changedProtected` and `notes`.
- Use one unobstructed, forward-facing person per image. Keep the hair and jaw fully in frame. Submit JPG, PNG or WebP at up to 12 MB per image, 2304 px maximum selfie width or height and at most 20 megapixels per image. The main app prepares its own working copies.
- Call this worker on loopback only, behind the main application. It is intended for a single local session.

## What the check verifies

MediaPipe estimates the facial landmarks and two hair maps. CutSync aligns the photographs, uses OpenCV to transfer reference hair texture, optionally shifts the hair towards the user's hair colour, and fills small uncovered regions. It restores a polygon extending from the brows down to the jaw using the original pixels. It decodes the exported PNG and rejects it if any protected RGB value differs from the working selfie. This comparison applies to the oriented, decoded selfie received by this endpoint. The check excludes the hairline, forehead, ears, and pixels outside the polygon.

The result is a 2D preview. A single frontal image cannot reveal the back, guarantee a specific fade, or recreate skin and background hidden by long hair. Tied-back hair, plain backgrounds and matching head angles work best. Expect artefacts for drastic changes in length, heavy fringe removal, hats, cropped heads, complex backgrounds and large pose differences. Colour matching is approximate and retains some texture and highlights.

## Local silhouette matching

CutSync compares a 64×64 aligned hair mask against the library using weighted overlap and row and column profiles, checking both left and right parting directions. The bundled `models/silhouettes.npz` contains only downsampled masks derived from the sample styles. No customer photos enter the index. After changing the library, run `python -m vision.build_silhouettes` from the CutSync directory and restart the worker.

## Models and notices

The Google MediaPipe assets below are distributed unmodified. See [Apache License 2.0](models/LICENSE.txt) and the publisher's model cards for details and limits.

| Local file | Official download | Model card |
| --- | --- | --- |
| face_landmarker.task | [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) | [MediaPipe Face Mesh V2](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf) |
| hair_segmenter.tflite | [Hair segmenter float32 v1](https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite) | [Hair Segmentation](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20-%20Hair%20Segmentation.pdf) |
| selfie_multiclass.tflite | [Multiclass selfie segmenter float32 v1](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite) | [Multiclass Segmentation](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf) |

See [Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) and [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) for API documentation.
