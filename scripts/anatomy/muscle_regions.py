#!/usr/bin/env python3
"""
Muscle regions of the GainZone mannequin: which vertex belongs to which muscle.

Every muscle is a smooth closed outline drawn on the body surface. For each
vertex we take the signed distance to that outline (positive inside) and store it
as a coverage ramp, 0.5 exactly on the outline. The shader cuts the ramp at 0.5,
so the highlight follows the drawn curve, not the triangle edges.

Outlines live in three unwrapped charts, one side of the body only (mirrored):
  torso  (angle round the vertical axis, height)   0 = front, 180 = back
  arm    (distance down the arm, angle round it)   0 = front, 90 = outer
  leg    (angle round the leg, height)             0 = front, 90 = outer

The thinner lines that part a muscle into its heads are not stored in the mesh:
src/lib/mannequinShader.ts draws them per pixel, with the same arm and leg charts.
Keep the two in step.

Run it to redraw the muscles of an already built mesh (needs only numpy, no
Blender). Positions, normals, shading and triangles are left byte for byte:

    python3 scripts/anatomy/muscle_regions.py src/data/anatomyMesh.json
"""

import base64
import json
import struct
import sys

import numpy as np

MUSCLE_IDS = [
    "chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings",
    "glutes", "calves", "abs", "traps", "forearms", "adductors",
]

# Half width of the coverage ramp. Wider than most triangle edges, so the values
# stay linear across a triangle and the 0.5 line runs smoothly through it.
RAMP = 0.030
# Bare strip left between two neighbouring muscles.
GAP = 0.005

# ── Torso chart ───────────────────────────────────────────────────────────────
# Depth of the torso's vertical axis and its mean radius, by height.
TORSO_Y = [-0.15, 0.0, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.67, 0.72, 0.76]
TORSO_ZC = [0.013, 0.008, 0.017, 0.035, 0.028, 0.008, -0.006, -0.029, -0.037, -0.005, 0.0]
TORSO_R = [0.150, 0.180, 0.170, 0.146, 0.150, 0.180, 0.198, 0.185, 0.130, 0.085, 0.080]

# Control points: ("F", x, y) seen from the front, ("B", x, y) seen from behind,
# ("T", degrees, y) given as an angle. Angles below 0 or above 180 cross the
# middle line, which joins the left and right halves without a seam.
TORSO = {
    "chest": [
        ("F", 0.006, 0.622), ("F", 0.055, 0.640), ("F", 0.122, 0.646), ("F", 0.168, 0.632),
        ("F", 0.182, 0.572), ("F", 0.202, 0.522), ("F", 0.198, 0.484), ("F", 0.170, 0.448),
        ("F", 0.118, 0.424), ("F", 0.062, 0.424), ("F", 0.024, 0.438), ("F", 0.006, 0.458),
        ("F", 0.006, 0.540),
    ],
    "abs": [
        ("T", -12, 0.425), ("F", 0.030, 0.415), ("F", 0.085, 0.398), ("T", 46, 0.402),
        ("T", 68, 0.385), ("T", 80, 0.320), ("T", 93, 0.250), ("T", 95, 0.185),
        ("T", 82, 0.120), ("T", 30, 0.105), ("T", -12, 0.105), ("T", -12, 0.260),
    ],
    "traps": [
        ("T", 188, 0.742), ("T", 140, 0.737), ("T", 96, 0.722), ("F", 0.060, 0.690),
        ("F", 0.078, 0.668), ("F", 0.128, 0.657), ("B", 0.172, 0.650), ("B", 0.140, 0.622),
        ("B", 0.090, 0.596), ("B", 0.052, 0.552), ("B", 0.026, 0.500), ("T", 180, 0.462),
        ("T", 188, 0.500), ("T", 188, 0.640),
    ],
    "back": [
        ("T", 188, 0.480), ("B", 0.040, 0.520), ("B", 0.072, 0.572), ("B", 0.118, 0.612),
        ("B", 0.166, 0.628), ("B", 0.196, 0.570), ("T", 104, 0.490), ("T", 93, 0.420),
        ("T", 97, 0.340), ("T", 105, 0.260), ("T", 108, 0.190), ("T", 106, 0.120),
        ("T", 150, 0.100), ("T", 188, 0.100), ("T", 188, 0.300),
    ],
    "glutes": [
        ("B", 0.010, 0.085), ("B", 0.048, 0.118), ("B", 0.105, 0.122), ("T", 128, 0.092),
        ("T", 102, 0.035), ("T", 101, -0.045), ("T", 120, -0.118), ("B", 0.135, -0.150),
        ("B", 0.072, -0.156), ("B", 0.022, -0.128), ("B", 0.009, -0.050),
    ],
}

# ── Arm chart ─────────────────────────────────────────────────────────────────
# Shoulder joint, elbow, wrist of the right arm (the pose is symmetric).
ARM_AXIS = np.array([[0.252, 0.545, -0.052], [0.362, 0.298, -0.066], [0.502, 0.090, 0.012]])

# (distance from the shoulder joint, angle). 180 is the back of the arm.
ARM = {
    "biceps": [
        (0.070, -15), (0.105, 35), (0.170, 58), (0.230, 42), (0.270, 8),
        (0.262, -28), (0.215, -62), (0.150, -86), (0.095, -62),
    ],
    "triceps": [
        (0.066, 178), (0.092, 125), (0.150, 92), (0.215, 100), (0.270, 145),
        (0.288, 180), (0.270, 218), (0.205, 256), (0.125, 262), (0.078, 228),
    ],
}

# Where the deltoid ends down the arm, by angle: a V pointing down the outside.
DELT_ANGLE = [-180, -90, -45, 0, 45, 90, 135, 180]
DELT_END = [0.112, 0.052, 0.062, 0.100, 0.138, 0.182, 0.140, 0.112]
# Its inner edge (x by height), where it meets the chest in front and the
# trapezius and upper back behind.
DELT_Y = [0.36, 0.45, 0.52, 0.575, 0.625, 0.66]
DELT_FRONT_X = [0.228, 0.222, 0.210, 0.188, 0.164, 0.156]
DELT_BACK_X = [0.238, 0.232, 0.216, 0.200, 0.180, 0.172]

# ── Leg chart ─────────────────────────────────────────────────────────────────
LEG_Y = [-0.85, -0.70, -0.60, -0.50, -0.40, -0.30, -0.20, -0.10, 0.0]
LEG_X = [0.191, 0.182, 0.174, 0.164, 0.142, 0.140, 0.132, 0.128, 0.125]
LEG_Z = [-0.044, -0.053, -0.051, -0.023, 0.000, 0.009, 0.015, 0.015, 0.012]

# (angle, height). 180 is the back of the leg, below 0 faces the other leg.
LEG = {
    "quads": [
        (0, -0.022), (62, -0.030), (116, -0.105), (108, -0.250), (78, -0.350),
        (40, -0.378), (8, -0.368), (-24, -0.378), (-56, -0.390), (-78, -0.358),
        (-60, -0.315), (-34, -0.255), (-12, -0.180), (-8, -0.105),
    ],
    "adductors": [
        (-10, -0.090), (-16, -0.178), (-38, -0.262), (-66, -0.322), (-98, -0.335),
        (-124, -0.262), (-142, -0.150), (-124, -0.082), (-60, -0.062),
    ],
    "hamstrings": [
        (112, -0.140), (170, -0.132), (232, -0.142), (236, -0.250), (228, -0.350),
        (214, -0.400), (197, -0.414), (178, -0.392), (160, -0.414), (142, -0.400),
        (124, -0.342), (112, -0.250),
    ],
    "calves": [
        (182, -0.480), (156, -0.458), (122, -0.495), (102, -0.588), (118, -0.670),
        (146, -0.718), (160, -0.772), (184, -0.796), (206, -0.772), (220, -0.732),
        (244, -0.708), (264, -0.612), (250, -0.500), (210, -0.456),
    ],
}


def smooth_outline(points, steps=14):
    """Closed centripetal Catmull-Rom spline through the control points."""
    p = np.asarray(points, dtype=np.float64)
    scale = p.std(axis=0)
    scale[scale < 1e-9] = 1.0
    q = p / scale
    out = []
    n = len(p)
    for i in range(n):
        ctrl = [q[(i + k - 1) % n] for k in range(4)]
        t = [0.0]
        for a, b in zip(ctrl[:-1], ctrl[1:]):
            t.append(t[-1] + max(np.linalg.norm(b - a), 1e-6) ** 0.5)
        u = np.linspace(t[1], t[2], steps, endpoint=False)[:, None]

        def mix(a, b, ta, tb):
            return (tb - u) / (tb - ta) * a + (u - ta) / (tb - ta) * b

        a1 = mix(ctrl[0], ctrl[1], t[0], t[1])
        a2 = mix(ctrl[1], ctrl[2], t[1], t[2])
        a3 = mix(ctrl[2], ctrl[3], t[2], t[3])
        b1 = mix(a1, a2, t[0], t[2])
        b2 = mix(a2, a3, t[1], t[3])
        out.append(mix(b1, b2, t[1], t[2]))
    return np.concatenate(out) * scale


def signed_distance(u, v, outline, u_scale, v_scale):
    """
    Distance from each point (u, v) to the closed outline, positive inside.
    u_scale / v_scale turn chart units into body units around each point.
    """
    a = outline
    b = np.roll(outline, -1, axis=0)
    inside = np.zeros(len(u), dtype=bool)
    best = np.full(len(u), np.inf)
    for (au, av), (bu, bv) in zip(a, b):
        crosses = (av > v) != (bv > v)
        if crosses.any():
            at = au + (v - av) / (bv - av) * (bu - au)
            inside ^= crosses & (u < at)
        du, dv = (bu - au) * u_scale, (bv - av) * v_scale
        pu, pv = (u - au) * u_scale, (v - av) * v_scale
        t = np.clip((pu * du + pv * dv) / np.maximum(du * du + dv * dv, 1e-12), 0.0, 1.0)
        best = np.minimum(best, np.hypot(pu - t * du, pv - t * dv))
    return np.where(inside, best, -best)


def torso_angle(x, z, y):
    """Degrees round the torso axis: 0 = front middle, 180 = back middle."""
    return np.degrees(np.arctan2(x, z - np.interp(y, TORSO_Y, TORSO_ZC)))


def surface_angle(pos, torso_mask, side, x, y):
    """The angle of the body surface seen at (x, y) from the front or the back."""
    px, py, pz = np.abs(pos[:, 0]), pos[:, 1], pos[:, 2]
    zc = np.interp(py, TORSO_Y, TORSO_ZC)
    facing = torso_mask & ((pz > zc) if side == "F" else (pz < zc))
    d = np.where(facing, np.hypot(px - x, py - y), np.inf)
    near = d <= d.min() + 0.012
    z = pz[near].max() if side == "F" else pz[near].min()
    return float(torso_angle(x, z, y))


def arm_chart(pos):
    """For each vertex: distance down the arm, angle round it, distance off the axis."""
    p = np.stack([np.abs(pos[:, 0]), pos[:, 1], pos[:, 2]], axis=1)
    shoulder, elbow, wrist = ARM_AXIS
    upper = np.linalg.norm(elbow - shoulder)
    d1 = (elbow - shoulder) / upper
    d2 = (wrist - elbow) / np.linalg.norm(wrist - elbow)

    def segment(d):
        """Offset from the axis, the chart's front and outer directions, distance along."""
        front = np.array([0.0, 0.0, 1.0]) - d[2] * d
        front /= np.linalg.norm(front)
        outer = np.cross(front, d)
        if outer[0] < 0:
            outer = -outer
        t = (p - elbow) @ d
        return p - elbow - t[:, None] * d, front, outer, t

    rel1, front1, outer1, t1 = segment(d1)
    rel2, front2, outer2, t2 = segment(d2)
    # Turn the corner at the elbow gradually, so neighbouring vertices never jump.
    bisector = (d1 + d2) / np.linalg.norm(d1 + d2)
    w = np.clip(((p - elbow) @ bisector + 0.06) / 0.12, 0.0, 1.0)
    w = (w * w * (3 - 2 * w))[:, None]
    rel = rel1 * (1 - w) + rel2 * w
    front = front1 * (1 - w) + front2 * w
    outer = outer1 * (1 - w) + outer2 * w
    s = upper + t1 * (1 - w[:, 0]) + t2 * w[:, 0]
    ang = np.degrees(np.arctan2((rel * outer).sum(axis=1), (rel * front).sum(axis=1)))
    off = np.linalg.norm(rel, axis=1)
    return s, ang, off


def smooth_min(a, b, k):
    """Minimum of two distances with the corner between them rounded off."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def lower_arm_mask(pos, faces):
    """The hand and the arm below the armpit: everything joined to the fingertips."""
    keep = (pos[:, 1] < 0.37) & (np.abs(pos[:, 0]) > 0.17)
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    edges = edges[keep[edges].all(axis=1)]
    label = np.zeros(len(pos), dtype=bool)
    label[np.abs(pos[:, 0]) > 0.50] = True
    label &= keep
    while True:
        before = int(label.sum())
        hit = label[edges[:, 0]] | label[edges[:, 1]]
        label[edges[hit].ravel()] = True
        if int(label.sum()) == before:
            return label


def coverage_fields(pos, faces):
    """Signed distance to each muscle's outline for every vertex, (verts, muscles)."""
    pos = np.asarray(pos, dtype=np.float64)
    ax, y, z = np.abs(pos[:, 0]), pos[:, 1], pos[:, 2]
    n = len(pos)
    far = -1.0
    sd = {name: np.full(n, far) for name in MUSCLE_IDS}

    s, ang, off = arm_chart(pos)
    lower_arm = lower_arm_mask(pos, faces)
    # Where the torso ends and the upper arm begins (x by height).
    armpit_x = np.interp(y, [0.36, 0.41, 0.46, 0.52, 0.62], [0.205, 0.210, 0.214, 0.218, 0.222])
    upper_arm = (y >= 0.36) & (y < 0.62) & (ax > armpit_x) & (off < 0.125)
    arm = lower_arm | upper_arm

    # Torso. Upper-arm vertices are measured too: the armpit line below rules them
    # out smoothly, where leaving them out would make the edge follow the triangles.
    torso = ~lower_arm & (y > -0.19) & (y < 0.77) & (ax < 0.30)
    theta = torso_angle(ax, z, y)
    radius = np.interp(y, TORSO_Y, TORSO_R)
    for name, points in TORSO.items():
        ctrl = []
        for kind, a, h in points:
            if kind == "T":
                ctrl.append((a, h))
            else:
                ctrl.append((surface_angle(pos, torso & ~arm, kind, a, h), h))
        d = signed_distance(theta, y, smooth_outline(ctrl), np.radians(radius), np.ones(n))
        # Stop at the armpit along a smooth line, not wherever the arm's vertices begin.
        d = np.where(y > 0.36, np.minimum(d, armpit_x - ax), d)
        if name == "glutes":
            # Only the back half: between the legs the angle flips from back to front.
            d = np.minimum(d, np.interp(y, TORSO_Y, TORSO_ZC) - z + 0.004)
            # And a clean cleft down the middle.
            d = np.minimum(d, ax - 0.006)
        sd[name] = np.where(torso, d, far)

    # Upper arm
    arm_r = np.clip(off, 0.035, 0.085)
    on_arm = lower_arm | ((y > 0.2) & (ax > 0.17) & (off < 0.17))
    for name, points in ARM.items():
        outline = smooth_outline(points)
        centre = float(np.mean([p[1] for p in points]))
        wrapped = (ang - centre + 180.0) % 360.0 - 180.0 + centre
        d = signed_distance(s, wrapped, outline, np.ones(n), np.radians(arm_r))
        # Never past the arm onto the side of the torso.
        d = np.minimum(d, 0.108 - off)
        d = np.where(y > 0.36, np.minimum(d, ax - armpit_x + 0.006), d)
        sd[name] = np.where(on_arm, d, far)

    # Forearm: a sleeve from just under the elbow to the wrist.
    top = np.interp(ang, [-180, -90, 0, 90, 180], [0.282, 0.296, 0.296, 0.268, 0.282])
    sleeve = np.minimum(s - top, 0.502 - s)
    sd["forearms"] = np.where(lower_arm, sleeve, far)

    # Deltoid: outside its inner edge and above its lower V.
    zc_sh = -0.045
    front_mix = np.clip((z - zc_sh + 0.035) / 0.07, 0.0, 1.0)
    edge_x = front_mix * np.interp(y, DELT_Y, DELT_FRONT_X) + (1 - front_mix) * np.interp(y, DELT_Y, DELT_BACK_X)
    end = np.interp(ang, DELT_ANGLE, DELT_END)
    delt = smooth_min(ax - edge_x, end - s, 0.02)
    sd["shoulders"] = np.where((y > 0.34) & (y < 0.71) & (ax > 0.12) & (off < 0.24), delt, far)

    # Legs
    leg = (~lower_arm) & (y < 0.02) & (y > -0.86) & (ax < 0.30)
    cx = np.interp(y, LEG_Y, LEG_X)
    cz = np.interp(y, LEG_Y, LEG_Z)
    leg_ang = np.degrees(np.arctan2(ax - cx, z - cz))
    leg_r = np.clip(np.hypot(ax - cx, z - cz), 0.035, 0.12)
    for name, points in LEG.items():
        outline = smooth_outline(points)
        centre = float(np.mean([p[0] for p in points]))
        wrapped = (leg_ang - centre + 180.0) % 360.0 - 180.0 + centre
        d = signed_distance(wrapped, y, outline, np.radians(leg_r), np.ones(n))
        sd[name] = np.where(leg, d, far)

    # Where two outlines overlap the first one wins and the second stops short of it.
    for winner, loser in (
        ("shoulders", "chest"), ("shoulders", "back"), ("shoulders", "traps"),
        ("shoulders", "biceps"), ("shoulders", "triceps"),
        ("traps", "back"), ("chest", "abs"), ("abs", "back"), ("back", "glutes"),
        ("biceps", "triceps"), ("biceps", "forearms"), ("triceps", "forearms"),
        ("glutes", "hamstrings"), ("quads", "adductors"), ("quads", "hamstrings"),
        ("hamstrings", "adductors"),
    ):
        sd[loser] = smooth_min(sd[loser], -sd[winner] - GAP, 0.008)

    return np.stack([sd[name] for name in MUSCLE_IDS], axis=1)


def muscle_weights(pos, faces):
    """
    Returns the full (verts, muscles) coverage, the two strongest muscles of each
    vertex as (index + 1, coverage) pairs, and each muscle's centre.
    """
    pos = np.asarray(pos, dtype=np.float64)
    weights = np.clip(0.5 + coverage_fields(pos, faces) / (2.0 * RAMP), 0.0, 1.0)
    weights[weights < 0.02] = 0.0
    rows = np.arange(len(pos))
    order = np.argsort(-weights, axis=1, kind="stable")
    pairs = []
    for slot in (0, 1):
        best = order[:, slot]
        value = weights[rows, best]
        pairs.append(np.where(value > 0, best + 1, 0).astype(np.uint8))
        pairs.append(value.astype(np.float32))

    centres = []
    for i, name in enumerate(MUSCLE_IDS):
        core = weights[:, i] > 0.5
        if not core.any():
            raise ValueError(f"muscle {name} has no vertices")
        c = (pos[core] * weights[core, i, None]).sum(axis=0) / weights[core, i].sum()
        centres.append(tuple(float(v) for v in c))
    return weights.astype(np.float32), pairs[0], pairs[1], pairs[2], pairs[3], centres


def redraw(path):
    """Rewrite only the muscle bytes (and centres) of a built GZM2 mesh."""
    with open(path, encoding="utf-8") as f:
        payload = json.load(f)
    buf = bytearray(base64.b64decode(payload["data"]))
    if buf[:4] != b"GZM2":
        raise ValueError("not a GZM2 mesh")
    verts, index_count, muscle_count = struct.unpack_from("<IIB", buf, 4)
    off = 14
    lo = np.array(struct.unpack_from("<3f", buf, off))
    hi = np.array(struct.unpack_from("<3f", buf, off + 12))
    off += 24
    centre_at = {}
    for _ in range(muscle_count):
        length = buf[off]
        name = bytes(buf[off + 1 : off + 1 + length]).decode("ascii")
        off += 1 + length
        centre_at[name] = off
        off += 12
    if list(centre_at) != MUSCLE_IDS:
        raise ValueError("mesh lists other muscles than this script")

    quantised = np.frombuffer(bytes(buf), "<u2", verts * 3, off).reshape(verts, 3)
    pos = lo + quantised * ((hi - lo) / 65535.0)
    # positions, normals, shorts, AO come before the four muscle arrays
    muscles_at = off + verts * 6 + verts * 3 + verts * 2
    faces = np.frombuffer(bytes(buf), "<u2", index_count, muscles_at + verts * 4).reshape(-1, 3).astype(np.int64)

    _, m0, w0, m1, w1, centres = muscle_weights(pos, faces)
    for i, arr in enumerate((m0, w0, m1, w1)):
        data = arr if arr.dtype == np.uint8 else np.clip(np.round(arr * 255.0), 0, 255).astype(np.uint8)
        buf[muscles_at + i * verts : muscles_at + (i + 1) * verts] = data.tobytes()
    for name, centre in zip(MUSCLE_IDS, centres):
        struct.pack_into("<3f", buf, centre_at[name], *centre)

    payload["data"] = base64.b64encode(bytes(buf)).decode("ascii")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    for i, name in enumerate(MUSCLE_IDS):
        print(f"  {name:11s} {int(((m0 == i + 1) & (w0 > 0.5)).sum()):5d} vertices")


if __name__ == "__main__":
    redraw(sys.argv[1] if len(sys.argv) > 1 else "src/data/anatomyMesh.json")
