#!/usr/bin/env python3
"""Split the muscle pictures so their highlight can take the app's accent colour.

Each source picture (assets/muscles/<name>.webp) is a grey body with a lime highlight on black.
It becomes two layers:

  base/<name>.webp   the picture with the lime taken out
  tint/<name>.webp   white, its alpha saying how much highlight each pixel carries

The app draws the base and lays the tint layer over it, coloured with the accent, which keeps the
shading inside the highlight. Run from the repository root (needs Pillow and numpy):

  python3 scripts/muscles/split-accent.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "assets" / "muscles"
# The highlight at full strength. A shaded highlight pixel is a fraction of this.
LIME = np.array([208.0, 250.0, 52.0])
# Green minus blue the grey body can reach through compression noise.
NOISE = 6.0


def split(rgb):
    """How much highlight each pixel holds (0..1), and what is left without it."""
    g, b = rgb[..., 1], rgb[..., 2]
    amount = np.clip((g - b - NOISE) / (LIME[1] - LIME[2] - NOISE), 0.0, 1.0)
    rest = rgb - amount[..., None] * LIME
    # base * (1 - amount) + LIME * amount gives the source picture back
    base = np.clip(rest / np.maximum(1.0 - amount[..., None], 1e-3), 0.0, 255.0)
    base[amount > 0.985] = 0.0
    return amount, base


def main():
    (ROOT / "base").mkdir(exist_ok=True)
    (ROOT / "tint").mkdir(exist_ok=True)
    for source in sorted(ROOT.glob("*.webp")):
        rgb = np.asarray(Image.open(source).convert("RGB"), dtype=np.float64)
        amount, base = split(rgb)
        Image.fromarray(base.round().astype(np.uint8), "RGB").save(
            ROOT / "base" / source.name, quality=92, method=6
        )
        # the whole-body picture has no highlight, so it gets no tint layer
        if amount.max() < 0.2:
            continue
        layer = np.full((*amount.shape, 4), 255, dtype=np.uint8)
        layer[..., 3] = (amount * 255).round().astype(np.uint8)
        Image.fromarray(layer, "RGBA").save(ROOT / "tint" / source.name, lossless=True, method=6)


if __name__ == "__main__":
    main()
