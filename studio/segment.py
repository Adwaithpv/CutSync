"""python segment.py image out.npy -> confidence for background, hair, body, face, clothes, other."""
import sys
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision

model = str(Path(__file__).parents[1] / 'vision/models/selfie_multiclass.tflite')
with vision.ImageSegmenter.create_from_options(
    vision.ImageSegmenterOptions(base_options=BaseOptions(model_asset_path=model), output_confidence_masks=True)
) as f:
    for src, dst in zip(sys.argv[1::2], sys.argv[2::2]):
        r = f.segment(mp.Image.create_from_file(src))
        np.save(dst, np.stack([m.numpy_view().squeeze() for m in r.confidence_masks]))
