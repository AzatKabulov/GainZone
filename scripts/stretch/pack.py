"""
Frames -> what the app loads: for each exercise a sheet of frames and a sharper picture of the last one, both in two layers
(the grey picture, and the highlight as a white layer that the app colours with the accent).
"""

import re

import numpy as np
from PIL import Image

from layers import mend, to_bytes
from moves import MOVES
from paths import APP, WORK

CELL = 16  # everything is a whole number of these, so the app can scale it to whole device pixels
SIDE = 4096  # no texture is larger than this
GAP = 4  # transparent pixels around a frame, so that it never shows its neighbour
STEP = 4  # frames begin at a multiple of this, which is a whole pixel in the larger picture too


def read(path):
    z = np.load(path)
    return [z[k].astype(np.float32) / 255 for k in ('rgb', 'ab', 'at')]


def bounds(mask):
    y, x = np.where(mask.any(1))[0], np.where(mask.any(0))[0]
    return x[0], y[0], x[-1] + 1, y[-1] + 1


def grid(lo, hi):
    """A span that holds lo..hi with a gap on both sides and is a whole number of cells long."""
    n = -(-(hi - lo + 2 * GAP + STEP - 1) // CELL) * CELL
    start = (lo - (n - (hi - lo) - STEP + 1) // 2) // STEP * STEP
    return start, start + n


def cut(a, box, k=1):
    """A rectangle out of a picture; what lies outside of it is empty."""
    x0, y0, x1, y1 = (round(v * k) for v in box)
    out = np.zeros((y1 - y0, x1 - x0) + a.shape[2:], a.dtype)
    h, w = a.shape[:2]
    sx, sy, ex, ey = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h)
    out[sy - y0 : ey - y0, sx - x0 : ex - x0] = a[sy:ey, sx:ex]
    return out


def sheet(frames):
    """Frames side by side, as many in a row as fit, as close to a square as that allows."""
    n, (h, w) = len(frames), frames[0].shape[:2]
    cols = min(
        (c for c in range(1, n + 1) if c * w <= SIDE and -(-n // c) * h <= SIDE),
        key=lambda c: (c * (-(-n // c)) - n, abs(c * w - -(-n // c) * h)),
    )
    rows = -(-n // cols)
    out = np.zeros((rows * h, cols * w) + frames[0].shape[2:], np.uint8)
    for i, f in enumerate(frames):
        y, x = i // cols * h, i % cols * w
        out[y : y + h, x : x + w] = f
    return out, cols


def grey_layer(rgb, ab, box, k=1):
    alpha = to_bytes(cut(ab, box, k))
    return np.dstack([to_bytes(cut(rgb, box, k)) * (alpha > 0)[..., None], alpha])


def tint_layer(at, box, k=1):
    alpha = to_bytes(cut(at, box, k))
    return np.dstack([np.full(alpha.shape + (3,), 255, np.uint8), alpha])


def pack(name):
    """Write the four pictures of an exercise. Returns what the app has to know about them."""
    fr = [mend(*read(f), reach=1, sigma=1.1) for f in sorted((WORK / 'frames' / name).glob('??.npz'))]
    x0, y0, x1, y1 = bounds(np.max([ab for _, ab, _ in fr], 0) > 0.02)
    (x0, x1), (y0, y1) = grid(x0, x1), grid(y0, y1)
    whole = (x0, y0, x1, y1)

    # the highlight only takes a part of the picture
    bx0, by0, bx1, by1 = bounds(np.max([cut(at, whole) for *_, at in fr], 0) > 0.02)
    down, up = lambda v: max(0, (v - GAP) // CELL), lambda v, end: min(end // CELL, -(-(v + GAP) // CELL))
    bx, by = down(bx0), down(by0)
    bw, bh = up(bx1, x1 - x0) - bx, up(by1, y1 - y0) - by
    part = (x0 + bx * CELL, y0 + by * CELL, x0 + (bx + bw) * CELL, y0 + (by + bh) * CELL)

    grey, cols = sheet([grey_layer(rgb, ab, whole) for rgb, ab, _ in fr])
    tint, tint_cols = sheet([tint_layer(at, part) for *_, at in fr])
    rgb, ab, at = mend(*read(WORK / 'stills' / f'{name}.npz'), reach=2, sigma=1.6)
    k = rgb.shape[1] / fr[0][0].shape[1]
    sx0, sy0, sx1, sy1 = bounds(cut(1 - (1 - ab) * (1 - at), whole, k) > 0.02)
    sx, sy = int(sx0 / k // CELL), int(sy0 / k // CELL)
    seen = [sx, sy, int(-(-sx1 / k // CELL)) - sx, int(-(-sy1 / k // CELL)) - sy]
    total = 0
    for suffix, picture, quality, alpha_quality in (
        ('', grey, 82, 90),
        ('-tint', tint, 60, 80),
        ('-still', grey_layer(rgb, ab, whole, k), 86, 95),
        ('-still-tint', tint_layer(at, whole, k), 60, 90),
    ):
        path = APP / 'assets' / 'stretch' / f'{name}{suffix}.webp'
        path.parent.mkdir(exist_ok=True)
        Image.fromarray(picture).save(path, 'WEBP', method=6, quality=quality, alpha_quality=alpha_quality)
        total += path.stat().st_size
    print(name, 'sheet', grey.shape[1::-1], 'highlight', tint.shape[1::-1], round(total / 1024), 'KB', flush=True)
    return dict(w=(x1 - x0) // CELL, h=(y1 - y0) // CELL, n=len(fr), cols=cols, box=[bx, by, bw, bh], boxCols=tint_cols, seen=seen)


def write(names):
    """Pack these exercises and put them into the app's table; the others stay in it as they are."""
    new = {}
    for n in names:
        numbers = ', '.join(f'{k}: {[int(i) for i in v] if isinstance(v, list) else int(v)}' for k, v in pack(n).items())
        files = ', '.join(
            f"{k}: require('../../assets/stretch/{n}{suffix}.webp')"
            for k, suffix in (('base', ''), ('tint', '-tint'), ('still', '-still'), ('stillTint', '-still-tint'))
        )
        new[n] = f'{{ {numbers}, {files} }}'
    table = APP / 'src' / 'data' / 'stretchArt.ts'  # read only now: a run beside this one may have written its own rows
    rows = dict(re.findall(r'^  (\w+): (\{.*\}),$', table.read_text(), re.M)) if table.exists() else {}
    rows.update(new)
    table.write_text(HEAD + ''.join(f'  {n}: {rows[n]},\n' for n in MOVES if n in rows) + '};\n')


HEAD = """/**
 * The moving models of the stretches, made by scripts/stretch. Each is a sheet of frames from the starting position to the
 * stretch, in two layers: the grey picture, and its highlight as a white layer that takes the accent colour.
 * Sizes are in cells of 16 pixels.
 */
export interface StretchArt {
  /** one frame */
  w: number;
  h: number;
  /** how many frames there are, and how many stand in a row */
  n: number;
  cols: number;
  /** the part of a frame the highlight's sheet covers: x, y, width, height */
  box: [number, number, number, number];
  boxCols: number;
  /** the part of the last frame that is not empty */
  seen: [number, number, number, number];
  base: number;
  tint: number;
  /** the last frame by itself, sharper */
  still: number;
  stillTint: number;
}

export const STRETCH_ART: Record<string, StretchArt> = {
"""
