"""Refresh the small reference-mask index when changing public/styles."""
import json
import numpy as np

from .build_samples import STYLES, read
from .engine import HairStudio
from .silhouettes import INDEX, compress


def main():
    studio = HairStudio()
    samples = {}
    try:
        for file in sorted(STYLES.glob("*.png")):
            p = studio.portrait(read(file), "reference")
            studio.segment(p)
            samples[file.stem] = compress(p.hair)
    finally:
        studio.close()
    if not samples:
        raise RuntimeError("No sample portraits found.")
    np.savez_compressed(INDEX, **samples)
    INDEX.with_suffix('.json').write_text(
        json.dumps({k: mask.ravel().tolist() for k, mask in samples.items()}, separators=(',', ':')),
        encoding='utf-8',
    )
    print(f"Saved {len(samples)} mask templates to {INDEX.name}")


if __name__ == "__main__":
    main()
