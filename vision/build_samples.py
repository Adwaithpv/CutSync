"""Rebuild local examples from bundled photos. Run python -m vision.build_samples."""
import json
from pathlib import Path

import cv2
import numpy as np

from .engine import HairStudio, warp


PUBLIC = Path(__file__).parents[1] / 'public'
STYLES = PUBLIC / 'styles'
OUT = PUBLIC / 'previews'


def read(path):
    buffer = np.frombuffer(path.read_bytes(), np.uint8)
    return cv2.imdecode(buffer, cv2.IMREAD_COLOR)[:, :, ::-1].copy()


def main():
    OUT.mkdir(exist_ok=True)
    src = read(STYLES / "model.png")
    stats = {}
    studio = HairStudio()
    try:
        for path in sorted(STYLES.glob("*.png")):
            out = OUT / path.name
            if path.stem == "model":
                p = studio.portrait(src, "selfie")
                lock = warp(p.protected(), p.to_original(), src.shape[1::-1], cv2.INTER_NEAREST).astype(bool)
                notes = []
                out.write_bytes(path.read_bytes())
            else:
                result, lock, notes = studio.transfer(src, read(path), True, 1., 0., 0.)
                ok, png = cv2.imencode(".png", result[:, :, ::-1])
                if not ok:
                    raise RuntimeError(f"Failed to encode {path.name}")
                out.write_bytes(png.tobytes())
            changed = int(np.count_nonzero(np.any(read(out) != src, axis=-1) & lock))
            if changed or not lock.any():
                raise RuntimeError(f"Failed face integrity check for {path.name}")
            stats[path.stem] = {"protectedPixels": int(lock.sum()), "changedProtected": changed,
                                "notes": notes}
            print(path.name, stats[path.stem], flush=True)
        (OUT / "stats.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
    finally:
        studio.close()


if __name__ == "__main__":
    main()
