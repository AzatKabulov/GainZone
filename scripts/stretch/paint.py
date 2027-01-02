"""Which muscles light up: signed distance to their outline at every vertex of the rest pose."""

import sys

import numpy as np

from paths import HERE
from skeleton import MID

sys.path.insert(0, str(HERE.parent / 'anatomy'))
import muscle_regions as mr  # noqa: E402


class Paint:
    def __init__(self, rest, faces):
        self.sd = mr.coverage_fields(rest, faces)
        self.x, self.y, self.z = rest.T
        self.ax = np.abs(self.x - MID)

    def side(self, s):  # positive on that side of the middle line
        return self.x - MID if s == 'L' else MID - self.x if s == 'R' else np.full(len(self.x), 9.0)

    def muscle(self, name, s='B'):
        return np.minimum(self.sd[:, mr.MUSCLE_IDS.index(name)], self.side(s))

    def spine(self, lo=0.10, hi=0.70, w=0.052):
        """The two columns beside the spine, tapering to the neck."""
        half = np.interp(self.y, [0.08, 0.16, 0.30, 0.45, 0.60, 0.70], [w * 0.9, w * 1.12, w * 1.05, w * 0.9, w * 0.72, w * 0.5])
        d = np.minimum(half - self.ax, np.minimum(self.y - lo, hi - self.y))
        return np.where(self.z < 0.0, d, -1.0)

    def hip_front(self, s):
        """Front of the hip: from the crest of the pelvis over the groin to the upper thigh."""
        x = self.x - MID
        x = x if s == 'L' else -x
        y = self.y
        cx = np.interp(y, [-0.40, -0.22, -0.10, 0.02, 0.12], [0.142, 0.134, 0.124, 0.113, 0.118])
        half = np.interp(y, [-0.40, -0.33, -0.22, -0.08, 0.04, 0.12], [0.002, 0.022, 0.044, 0.058, 0.050, 0.026])
        d = np.minimum(half - np.abs(x - cx), np.minimum(y + 0.40, 0.118 - y))
        return np.where(self.z > 0.0, d, -1.0)


def inner_thigh(p):
    """The adductors as one clean almond on the inside of the thigh."""
    out = np.full(len(p.x), -1.0)
    for m in (1, -1):
        x = (p.x - MID) * m
        t = np.clip((0.004 - p.y) / 0.459, 0, 1)
        cx = 0.104 + 0.046 * t
        cz = 0.002 - 0.014 * t
        a = np.degrees(np.arctan2(p.z - cz, cx - x))
        r = np.hypot(p.z - cz, cx - x)  # 0 = towards the other leg
        half = np.interp(p.y, [-0.42, -0.34, -0.20, -0.08, -0.02], [4, 26, 50, 62, 62])
        mid = np.interp(p.y, [-0.42, -0.02], [-6, 4])
        d = np.minimum(np.radians(half - np.abs(a - mid)) * r, np.minimum(p.y + 0.425, -0.012 - p.y))
        out = np.maximum(out, np.where(x > -0.004, d, -1.0))
    return out


def union(*f):
    out = f[0]
    for g in f[1:]:
        out = np.maximum(out, g)
    return out
