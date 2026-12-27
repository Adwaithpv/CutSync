"""python landmarks.py image out.npy  -> 478 rows of x, y, z in pixels (MediaPipe)."""
import sys

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision

model = str(__import__('pathlib').Path(__file__).parents[1] / 'vision/models/face_landmarker.task')
with vision.FaceLandmarker.create_from_options(
    vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=model))
) as f:
    for src, dst in zip(sys.argv[1::2], sys.argv[2::2]):
        im = mp.Image.create_from_file(src)
        r = f.detect(im).face_landmarks
        print(src, 'faces', len(r))
        np.save(dst, [[p.x * im.width, p.y * im.height, p.z * im.width] for p in r[0]])
