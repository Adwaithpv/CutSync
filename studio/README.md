# The studio

These scripts build the 3D barber and customer in `public/salon/cast`. The app does not need them to run.

| Script | Makes |
| --- | --- |
| `fit.py` | A body from the MakeHuman base mesh, with the face fitted to a portrait in `public/salon/heads.webp` |
| `skin.py` | Skin and relief textures for the whole head |
| `hair.py` | Strands for hair, moustache, brows and lashes |
| `shirt.py`, `outfit.py`, `customer.py` | Posed figures and simulated clothes |
| `pack.py` | Baked contact shadows, joints and blend shapes in one GLB per figure |
| `guest.py` | What the customer wears under the cape: shirt, trousers, shoes, and arms on the rests. `body.py` is the shape of the body, `drape.py` the cloth simulation, `light.py` the contact shadows |
| `fallback.mjs` | The still and the film for loading and for browsers without WebGL 2 |
| `radio.py` | The salon radio tune, `public/salon/radio.mp3`. `font.py` plays the recorded instruments of a SoundFont |
| `voices.mjs` | The plan lines and the sample talk in `public/voices`, recorded from Sarvam |

`tools.json` holds the shears and comb in the frame of each hand. The fingers close on these shapes. If you change the grip in `src/BarberArms3D.js`, update it too.

## Voices

`node studio/voices.mjs` records every plan line that has no recording yet, in English, Hindi, Kannada, Tamil, Gujarati, Punjabi and Odia, and removes recordings that are no longer used. It needs `SARVAM_API_KEY` in `.env`, uses paid Sarvam credits and needs `ffmpeg`. Add `--plan` to list the missing lines without sending anything, or `--talk` to record the sample talk again. Run it after changing a sentence in `src/plan.js` or `src/hairNotes.js`, or `npm test` will name the missing line.

## Radio

```sh
python studio/radio.py MuseScore_General.sf3 radio.wav
ffmpeg -i radio.wav -b:a 96k -id3v2_version 3 -metadata title="Monty Ki Dukaan" -metadata artist=CutSync public/salon/radio.mp3
```

It needs `soundfile` and [MuseScore_General.sf3](https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/) (40 MB, MIT license, not part of this repository). `old_radio` makes the sound of the small set, and `LEVEL` keeps the music under Monty's voice, because iPhones ignore the volume a page asks for.

The notes are written in sargam near the end of `radio.py`: `P1 D.5` is Pa for one beat and Dha for half a beat.

## Setup

- Python 3.13 with `bpy` 5.3, `numpy`, `scipy`, `trimesh`, `Pillow` and `opencv-python-headless`
- A second Python 3.12 with `mediapipe` for landmarks and hair masks
- A checkout of [MakeHuman](https://github.com/makehumancommunity/makehuman). Set `MAKEHUMAN` to its folder. Only its CC0 mesh, targets and rig are read.
- `npm install --no-save meshoptimizer` for the GLB compression
- `numba` for `guest.py`
- `ffmpeg` and Google Chrome for `fallback.mjs`

## Build

Run from this folder. `work` is any empty folder, and `mp/bin/python` is the Python with MediaPipe.

```sh
for who in monty customer; do
  python fit.py $who work mp/bin/python
  python skin.py $who work mp/bin/python
  python hair.py $who work
done
python shirt.py work 24
python outfit.py work 22
python customer.py work 46
python pack.py monty work
python pack.py customer work
node parts.mjs work
python guest.py work
cd .. && node studio/fallback.mjs
```

Proportions are at the top of `fit.py`, hairstyles in `STYLE` in `hair.py`. After changing only a hairstyle, run `skin.py`, `hair.py` and `pack.py` again.
