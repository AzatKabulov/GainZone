"""One render becomes two layers: the grey picture, and the muscles as a white layer that the app colours with the accent."""

import numpy as np
from scipy.ndimage import binary_closing, binary_dilation, binary_erosion, gaussian_filter

CROSS = np.ones((3, 3), bool)
LOW, HIGH = np.array([0.90, 0.96, 1.10]), np.array([1.0, 0.985, 0.955])  # cool shadows, warm lights

srgb = lambda x: np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)
to_bytes = lambda a: (np.clip(a, 0, 1) * 255).round().astype(np.uint8)


def tone(x, e):
    x = np.maximum(x * e, 0)
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)


def layers(px, mark, exposure=0.46, contrast=1.3):
    """
    px: linear premultiplied RGBA of the grey figure with its muscles in pure green; mark: how much of each pixel is muscle.
    Hands back the grey picture, its alpha, and the alpha of the highlight that goes on top of it.
    """
    a = np.clip(px[..., 3], 0, 1)
    inv = 1 / np.maximum(a, 1e-4)
    m = np.clip(mark * inv, 0, 1)
    deep = lambda x: 0.30 * (np.maximum(x, 0) / 0.30) ** contrast
    n = px[..., 0] * inv
    g = np.maximum(px[..., 1] - px[..., 0], 0) * inv / np.maximum(m, 0.05)  # the muscle's own light, without its edge
    grey = srgb(tone(deep(np.where(m > 0.75, n, n / np.maximum(1 - m, 0.25))), exposure))
    t = np.clip(grey, 0, 1)[..., None]
    rgb = np.clip(grey[..., None] * (LOW * (1 - t) + HIGH * t), 0, 1)
    at = np.clip(srgb(np.clip(g, 0, 1)), 0, 1) * np.clip((m - 0.02) / 0.96, 0, 1) * a
    ab = np.clip(1 - (1 - a) / np.maximum(1 - at, 1e-3), 0, 1)
    return rgb, np.where(at >= 0.999, 1.0, ab), at


def spread(value, where, sigma):
    """value as it is where `where` holds, carried on outside of it: from close by, or from further away where nothing is near."""
    total, sure = 0, 0
    for s in (sigma, 2.5 * sigma, 6 * sigma):
        w = gaussian_filter(where.astype(np.float32), s)
        v = np.stack([gaussian_filter(np.where(where, value[..., i], 0), s) for i in range(value.shape[2])], -1)
        share = (1 - sure) * np.clip(w / 0.04, 0, 1)
        total = total + share[..., None] * v / np.maximum(w, 1e-6)[..., None]
        sure = sure + share
    return total / np.maximum(sure, 1e-6)[..., None], sure


def mend(rgb, ab, at, reach, sigma):
    """
    Where a muscle ends, the picture under the highlight has to run smoothly from the skin's grey to the muscle's own dark.
    `layers` switches it at a pixel's edge instead, which shows as a dotted line; this rebuilds that thin band of the picture.
    """
    hit = at > 0.008
    if not hit.any():
        return rgb, ab, at
    inner = binary_erosion(hit, CROSS, iterations=reach)
    inner |= hit & ~binary_dilation(inner, CROSS, iterations=reach + 1) & (at > 0.45)  # also in strips too thin to have an inside
    outer = ~binary_dilation(hit, CROSS) & (ab > 0.99)
    outer |= ~hit & (ab > 0.99) & ~binary_dilation(outer, CROSS, iterations=2)  # and in gaps too thin to have one
    shade, near_in = spread(at[..., None], inner, sigma)
    dark, _ = spread(rgb, inner, sigma)
    grey, near_out = spread(rgb, outer, sigma)

    a = 1 - (1 - ab) * (1 - at)
    s = np.clip(shade[..., 0], 0.05, 1)
    m = np.clip(at / (s * np.maximum(a, 1e-3)), 0, 1)  # how much of what is seen here is muscle
    base = (m * (1 - s))[..., None] * dark + (1 - m)[..., None] * grey
    base *= (a / np.maximum(ab * (1 - at), 1e-3))[..., None]
    use = binary_dilation(hit, CROSS) & ~inner & (ab > 0.02) & (near_in > 0.5) & (near_out > 0.5)
    out = rgb.copy()
    out[use] = np.clip(base[use], 0, 1)
    return calm(out, ab, at, at > 0.5 * np.where(near_in > 0.5, s, 1))


def calm(rgb, ab, at, muscle, width=3, sigma=0.7):
    """A gap between two muscles that is about a pixel wide looks like a string of beads, and crawls in motion: soften only those."""
    pad = np.pad(muscle, width + 1)
    gap = (binary_closing(pad, CROSS, iterations=width) & ~pad)[width + 1 : -width - 1, width + 1 : -width - 1]
    w = np.clip(1.3 * gaussian_filter(binary_dilation(gap, CROSS).astype(np.float32), 0.8), 0, 1)
    soft = lambda v: gaussian_filter(v, sigma) * w + v * (1 - w)
    a, t = soft(1 - (1 - ab) * (1 - at)), soft(at)
    b = np.clip(1 - (1 - a) / np.maximum(1 - t, 1e-3), 0, 1)
    seen = np.stack([soft(ab * (1 - at) * rgb[..., i]) for i in range(3)], -1)  # what each pixel adds to the picture
    new = np.clip(seen / np.maximum(b * (1 - t), 1e-3)[..., None], 0, 1)
    here = w > 1e-3
    return np.where(here[..., None], new, rgb), np.where(here, b, ab), np.where(here, t, at)


def over(background, rgb, ab, at, accent):
    """The two layers on a background, as the app shows them. Colours as '#RRGGBB'."""
    h = lambda c: np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    out = h(background) * (1 - ab[..., None]) + rgb * ab[..., None]
    return out * (1 - at[..., None]) + h(accent) * at[..., None]
