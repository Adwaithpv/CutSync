"""Nearest library silhouette in the common, upright landmark coordinate frame."""
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

INDEX = Path(__file__).with_name("models") / "silhouettes.npz"


def compress(hair):
    return np.rint(cv2.resize(hair, (64, 64), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)


@lru_cache(maxsize=1)
def templates():
    try:
        with np.load(INDEX, allow_pickle=False) as archive:
            ids = list(archive.files)
            masks = np.stack([archive[key] for key in ids]).astype(np.float32) / 255.
        return ids, masks
    except (ValueError, KeyError, OSError):
        return None, None


def rank(hair):
    """Use area-normalised overlap and contour errors. Test both part directions."""
    ids, masks = templates()
    if not ids or masks.shape[1:] != (64, 64):
        return []
    x = compress(hair).astype(np.float32) / 255.
    if x.sum() < 55:
        return []
    # Fringes and the sides distinguish otherwise similar silhouettes.
    importance = np.ones_like(x)
    importance[25:41, 18:46] = 1.6
    importance[36:] *= 1.3
    def compare(candidate):
        delta = np.abs(masks - candidate)
        union = np.maximum(masks, candidate)
        overlap_error = (delta * importance).sum((1, 2)) / (union * importance).sum((1, 2)).clip(1)
        profile = np.abs(masks.sum(1) - candidate.sum(0)).sum(1)
        profile += np.abs(masks.sum(2) - candidate.sum(1)).sum(1)
        return overlap_error * .8 + .2 * profile / ((masks.sum((1, 2)) + candidate.sum()).clip(1))
    errors = np.minimum(compare(x), compare(x[:, ::-1]))
    return sorted(zip(errors.tolist(), ids))


def suggest(hair):
    options = rank(hair)
    if not options or options[0][0] > .375:
        return None
    if len(options) > 1 and options[0][0] > .08 and options[1][0] - options[0][0] < .012:
        return None
    return options[0][1]
