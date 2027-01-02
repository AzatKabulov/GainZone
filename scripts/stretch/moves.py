"""The ten exercises. Each move gives the body's handles at u: 0 = where it starts, 1 = the stretch or the hold.
World: floor y = 0, units of half the body height. The left side is the one being worked."""

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.optimize import least_squares
from skeleton import MID
from body import rot, unit
from pose import solve, LEN, X, Y, Z

lerp = lambda a, b, u: np.asarray(a, float) * (1 - u) + np.asarray(b, float) * u


ARM = LEN('shoulder.L', 'elbow.L') + LEN('elbow.L', 'wrist.L')
THIGH = LEN('hip.L', 'knee.L')
SHIN = LEN('knee.L', 'ankle.L')
PALM, KNEE, SOLE = 0.028, 0.072, 0.115
PRONE = 90.0


def settle(make, x0, res):
    """Free handles x of a pose, moved until the contacts in res hold."""
    f = lambda x: np.atleast_1d(res(*solve(make(x))))
    r = least_squares(lambda x: np.concatenate([f(x), 1e-3 * (np.asarray(x) - x0)]), x0, diff_step=1e-4)
    return make(r.x)


def bends(a, b, u):
    return [tuple(lerp(p, q, u)) for p, q in zip(a, b)]


flat = lambda *f: [(x, 0, 0) for x in f]


def hand_down(x, z, out=8, m=1, pole=(0.25, 0, -1)):  # palm flat on the floor, fingers ahead
    a = np.radians(out) * m
    return dict(wrist=(x, PALM, z), pole=(pole[0] * m, pole[1], pole[2]), fingers=(np.sin(a), 0, np.cos(a)), palm=(0, -1, 0))


HZ = 0.235  # where the hands stand on all fours


def cat_cow(u):
    sp = bends(flat(-14, -14, -13, -10, -7), flat(13, 15, 18, 18, 14), u)
    tilt = lerp(17, -24, u)

    def make(x):
        return dict(
            pelvis=((MID, KNEE + THIGH * np.cos(np.radians(x[1])), -0.30 + THIGH * np.sin(np.radians(x[1]))), rot(X, PRONE + tilt + x[0])),
            spine=sp,
            neck=(lerp(-18, 22, u), 0, 0),
            head=(lerp(-16, 20, u), 0, 0),
            clav={s: (0, lerp(-12, 16, u)) for s in 'LR'},
            arm={s: hand_down(MID + m * 0.205, HZ, m=m) for s, m in (('L', 1), ('R', -1))},
            leg={
                s: dict(ankle=(MID + m * 0.105, 0.052, -0.30 - SHIN), pole=(0, -1, 0.6), toe=(0, -0.12, -1), up=(0, -1, 0.12))
                for s, m in (('L', 1), ('R', -1))
            },
        )

    return settle(
        make,
        [0.0, 0.0],
        lambda o, p: [
            np.linalg.norm(p['shoulder.L'] - (MID + 0.205, PALM, HZ)) - ARM * 0.988,
            ((p['shoulder.L'][2] - HZ) + 0.02) * 0.25,
        ],
    )


def bird_dog(u):
    """Left leg and right arm reach out, the back does not move."""
    hip_y = KNEE + THIGH
    kz = -0.30
    A = lambda deg: np.array([0, -np.cos(np.radians(deg)), -np.sin(np.radians(deg))])
    P = dict(
        pelvis=((MID, hip_y, kz), rot(X, PRONE + 1)),
        spine=flat(-2, -1, 0, 1, 2),
        neck=(-10, 0, 0),
        head=(-8, 0, 0),
        clav={'L': (0, 4), 'R': (lerp(0, 26, u), lerp(4, 2, u))},
    )
    hip = np.array([MID + 0.098, hip_y, kz])
    knee = hip + THIGH * A(lerp(0, 92.5, u))
    ank = knee + SHIN * A(lerp(92.4, 93.5, u) - 20 * np.sin(np.pi * u))
    shin = unit(ank - knee)
    P['leg'] = {
        'L': dict(
            knee=knee,
            ankle=ank,
            pole=(0, -1, 0.1),
            toe=unit(lerp((0, -0.12, -1), (0, -1, -0.30), u)),
            up=unit(lerp((0, -1, 0.12), -shin, u)),
        ),
        'R': dict(ankle=(MID - 0.105, 0.052, kz - SHIN), pole=(0, -1, 0.6), toe=(0, -0.12, -1), up=(0, -1, 0.12)),
    }
    P['arm'] = {'L': hand_down(MID + 0.205, HZ), 'R': hand_down(MID - 0.205, HZ, m=-1)}
    o, p = solve(P)
    S = p['shoulder.R']
    w0 = np.array([MID - 0.205, PALM, HZ])
    d0 = unit(w0 - S)
    up = np.degrees(np.arctan2(d0[2], -d0[1]))
    a = np.radians(lerp(up, 95, u))
    d = np.array([lerp(d0[0], 0.02, u), -np.cos(a), np.sin(a)])
    r = lerp(np.linalg.norm(w0 - S), ARM * 0.992, u) * (1 - 0.05 * np.sin(np.pi * u))
    P['arm']['R'] = dict(
        wrist=S + unit(d) * r,
        pole=unit(lerp((-0.25, 0, -1), (-0.7, -1, 0), u)),
        fingers=unit(lerp((-0.14, 0, 1), (0.03, 0.06, 1), u) + np.array([0, -0.5, 0]) * np.sin(np.pi * u)),
        palm=unit(lerp((0, -1, 0), (0.95, -0.25, 0), u)),
    )
    return P


def deep_squat(u):
    hip = lerp((MID, 0.78, -0.17), (MID, 0.345, -0.170), u)
    lean = lerp(30, 28, u)
    return dict(
        pelvis=(hip, rot(X, lean)),
        spine=bends(flat(-2, -2, -2, -2, -2), flat(5, 4, 0, -7, -9), u),
        neck=(lerp(-10, -8, u), 0, 0),
        head=(lerp(-8, -8, u), 0, 0),
        leg={
            s: dict(ankle=(MID + m * 0.235, SOLE, -0.02), pole=(m * lerp(0.38, 0.80, u), 0.1, 1), toe=(m * 0.50, 0, 0.87), up=(0, 1, 0))
            for s, m in (('L', 1), ('R', -1))
        },
        arm={
            s: dict(
                wrist=(MID + m * 0.026, lerp(1.06, 0.615, u), lerp(0.43, 0.350, u)),
                pole=(m * lerp(0.8, 0.72, u), -1.0, lerp(-0.1, 0.0, u)),
                fingers=(0, 1, 0.28),
                palm=(-m, 0, 0),
            )
            for s, m in (('L', 1), ('R', -1))
        },
    )


def half_kneeling(u):
    """Left knee down; the hips move forward with the tail tucked under and the trunk upright."""
    kz = -0.20
    a = np.radians(lerp(-9, 24, u))
    hip = np.array([MID, 0.066 + THIGH * np.cos(a), kz + THIGH * np.sin(a)])
    fz = kz + 0.52
    P = dict(
        pelvis=(hip, rot(X, lerp(12, -9, u))),
        spine=bends(flat(-3, -3, -2, 0, 0), flat(2, 2, 2, 2, 1), u),
        neck=(0, 0, 0),
        head=(0, 0, 0),
        leg={
            'L': dict(ankle=(MID + 0.115, 0.046, kz - SHIN), pole=(0, -0.5, 1), toe=(0, -0.12, -1), up=(0, -1, 0.12)),
            'R': dict(ankle=(MID - 0.125, SOLE, fz - 0.02), pole=(-0.12, 0.3, 1), toe=(-0.08, 0, 1), up=(0, 1, 0)),
        },
        arm={s: dict(wrist=(MID, 0.7, 0.3), pole=(1, -0.5, -0.3)) for s in 'LR'},
    )
    o, p = solve(P)
    K, H = p['knee.R'], p['hip.R']
    t = unit(K - H)
    n = unit(np.cross(X, t))
    n = n if n[1] > 0 else -n
    for s, m, back in (('L', 1, 0.115), ('R', -1, 0.155)):  # both hands rest on the front thigh, just above the knee
        P['arm'][s] = dict(
            wrist=K - t * back + n * (0.088 + PALM) + X * m * 0.040,
            pole=(m * 1, -0.35, -0.5),
            fingers=unit(t + np.array([-m * 0.22, 0, 0]) - 0.10 * n),
            palm=-n,
        )
    return P


def knee_wall(u):
    """Left foot near the wall at z = WALL; the knee travels to it, the heel stays down."""
    kz = lerp(0.02, WALL - 0.080, u)
    ky = SOLE + np.sqrt(SHIN**2 - kz**2)
    al = np.radians(lerp(30, 31, u))
    hip = np.array([MID, ky + THIGH * np.cos(al), kz - THIGH * np.sin(al)])
    th = np.radians(lerp(14, 34, u))
    c, n = np.cos(th), np.sin(th)
    back = np.array([MID - 0.11, 0.028 + 0.087 * c + 0.146 * n, -0.46 - 0.146 * c + 0.087 * n])
    return dict(
        pelvis=(hip, rot(X, lerp(9, 3, u))),
        spine=flat(-1, -1, 0, 0, 0),
        neck=(0, 0, 0),
        head=(0, 0, 0),
        leg={
            'L': dict(ankle=(MID + 0.105, SOLE, 0), pole=(0.02, 0, 1), toe=(0.03, 0, 1), up=(0, 1, 0)),
            'R': dict(ankle=back, pole=(-0.1, 0, 1), toe=(-0.05 * c, -n, c), up=(0, c, n), toes=np.degrees(th)),
        },
        arm={
            s: dict(
                wrist=(MID + m * 0.19, lerp(1.40, 1.33, u), WALL - PALM - 0.004),
                pole=(m * 0.55, -1, -0.25),
                fingers=(m * 0.05, 1, 0),
                palm=(0, 0, 1),
            )
            for s, m in (('L', 1), ('R', -1))
        },
    )


WALL = 0.335


def side_plank(u):
    """On the left forearm, chest to the camera (+X), head to -Z; the hips rise into a straight line."""
    F = np.stack([(0, -1, 0), (0, 0, -1), (1, 0, 0)], axis=1).astype(float)  # body's left -> down, up -> -Z, front -> +X
    elbow = np.array([-0.03, 0.052, -0.515])
    sp = [(0, lerp(-7.5, 0.4, u), 0)] * 5

    def make(x):
        R = rot(X, lerp(5, 18, u) + x[2]) @ F
        hip = np.array([0, lerp(0.20, 0.377, u) + x[0], 0.02 + x[1]])
        at = lambda *v: hip + R @ np.array(v)
        return dict(
            pelvis=(hip, R),
            spine=sp,
            neck=(0, lerp(-4, 1, u), 0),
            head=(0, lerp(-4, 1, u), 0),
            clav={'L': (lerp(14, 4, u), 0), 'R': (0, 0)},
            arm={
                'L': dict(wrist=elbow + [0.255, -0.017, -0.03], pole=(-1, -1, 0), fingers=(1, 0, -0.12), palm=(0, -1, 0)),
                'R': dict(
                    wrist=at(-0.245, 0.115, 0.055),
                    pole=unit((-0.55, 1, -0.25)),
                    fingers=R @ unit((0.22, -0.42, 0.88)),
                    palm=R @ unit((0.93, -0.2, -0.3)),
                ),
            },
            leg={
                'L': dict(ankle=(-0.045, 0.076, 0.885), pole=R @ Z, toe=(1, 0.02, 0.05), up=(0, 0.1, -1)),
                'R': dict(ankle=(-0.02, 0.162, 0.875), pole=R @ Z, toe=(1, 0.05, 0.05), up=(0, 0.1, -1)),
            },
        )

    def res(o, p):
        down = -o['pelvis'][0] @ Y
        mid = (p['hip.L'] + p['hip.R']) / 2
        leg = np.array([-0.032, 0.119, 0.88]) - mid
        off = np.cross(unit(leg), down)[0]
        d = p['shoulder.L'] - elbow
        return [d[1] - LEN('shoulder.L', 'elbow.L') * 0.995, d[2] * 0.35, np.linalg.norm(leg) - 0.889 * 0.997, off * 0.8]

    return settle(make, [0.0, 0.0, 0.0], res)


def lying(z=0.0):
    return (MID, 0.143, z), rot(X, -90 + 3.0)


def leg_flat(s, out=0.09):
    m = 1 if s == 'L' else -1
    return dict(ankle=(MID + m * out, 0.076, 0.884), pole=(0, 1, 0.2), toe=unit((m * 0.22, 1, 0.12)), up=unit((0, 0.12, -1)))


def curl_up(u):
    """On the back, hands under the small of it, far knee bent; head and shoulders rise as one."""
    hand = lambda m, z, y: dict(wrist=(MID + m * 0.168, y, z), pole=(m * 1, -0.25, 0), fingers=(-m, 0, m * 0.05), palm=(0, -1, 0))
    return dict(
        pelvis=lying(),
        spine=bends(flat(0, 0, 0, 0, 0), flat(0, 0, 3, 9, 11), u),
        neck=(lerp(-13, 1, u), 0, 0),
        head=(lerp(-11, 1, u), 0, 0),
        arm={'L': hand(1, -0.215, 0.030), 'R': hand(-1, -0.165, 0.034)},
        leg={'L': leg_flat('L'), 'R': dict(ankle=(MID - 0.105, SOLE, 0.40), pole=(0, 1, 0.2), toe=(-0.05, 0, 1), up=(0, 1, 0))},
    )


def hamstring(u):
    """On the back, a towel round the left foot pulls the straight leg up."""
    hip = np.array([MID + 0.098, 0.143, 0])
    a = np.radians(lerp(50, 86, u))
    l = np.array([0, np.sin(a), np.cos(a)])
    t = np.array([0, np.cos(a), -np.sin(a)])
    ank = hip + l * (THIGH + SHIN) * lerp(0.965, 0.9975, u)
    grip = lambda m: np.array([MID + 0.098 + m * 0.125, lerp(0.47, 0.575, u), lerp(-0.14, -0.285, u)])
    foot = unit(t - 0.12 * l)
    up = -l
    P = dict(
        pelvis=lying(),
        spine=flat(0, 0, 0, 0, 0),
        neck=(-13, 0, 0),
        head=(-11, 0, 0),
        leg={'R': leg_flat('R'), 'L': dict(ankle=ank, pole=t, toe=foot, up=up)},
        arm={},
    )
    sole = ank + l * 0.118 + foot * 0.085
    grips = []
    for s, m in (('L', 1), ('R', -1)):  # the towel lies in the palm, the fist is closed over it
        pull = unit(sole + np.array([m * 0.045, 0, 0]) - grip(m))
        fin = unit(pull + np.array([0, 0.10, -0.30]))
        pal = np.array([-m, 0, 0.0])
        pal = unit(pal - fin * (pal @ fin))
        P['arm'][s] = dict(wrist=grip(m) - pull * 0.075, pole=(m * 1, -0.9, 0.1), fingers=fin, palm=pal, curl=(80, 118))
        grips.append(grip(m) + pal * 0.026 + fin * 0.018)
    P['towel'] = dict(sole=sole, along=foot, out=l, grips=grips)
    return P


def frog(u):
    """Knees wide, feet turned out, forearms down; the hips sink back."""
    kz = -0.20
    hy = lerp(0.285, 0.245, u)
    hz = lerp(0.02, -0.235, u)

    def make(x):
        return dict(
            pelvis=((MID, hy + x[0], hz), rot(X, PRONE - lerp(6, 3, u) + x[1])),
            spine=bends(flat(-2, -1, -1, 0, 2), flat(0, 0, 0, 1, 3), u),
            neck=(-10, 0, 0),
            head=(-8, 0, 0),
            clav={s: (0, 6) for s in 'LR'},
            arm={
                s: dict(
                    wrist=(MID + m * lerp(0.16, 0.15, u), 0.032, lerp(0.80, 0.72, u)),
                    pole=(m * 0.5, -1, -0.2),
                    fingers=(-m * 0.1, 0, 1),
                    palm=(0, -1, 0),
                )
                for s, m in (('L', 1), ('R', -1))
            },
            leg={
                s: dict(
                    ankle=(MID + m * 0.46, 0.060, kz - SHIN * 0.985),
                    pole=unit((m * 1, -0.25, 0.35)),
                    toe=unit((m * 1, -0.02, -0.25)),
                    up=unit((0, 0.25, 1)),
                )
                for s, m in (('L', 1), ('R', -1))
            },
        )

    return settle(make, [0.0, 0.0], lambda o, p: [p['knee.L'][1] - 0.060, (p['elbow.L'][1] - 0.056) * 0.7])


def spline(u, *keys):
    """A smooth path through directions that are evenly spaced in time."""
    k = np.array([unit(q) for q in keys])
    return unit(CubicSpline(np.linspace(0, 1, len(k)), k, bc_type='natural')(u))


def greatest(u):
    """Left foot ahead and outside the hands. 0: the left elbow sinks inside the foot; 1: that arm opens to the ceiling."""
    fz = 0.33
    fx = MID + 0.275
    tw = lerp(-4, 16, u)
    hand = np.array([MID - 0.135, PALM, fz + 0.05])

    def make(x):
        P = dict(
            pelvis=((MID, lerp(0.335, 0.350, u), -0.06), rot(Y, lerp(0, 10, u)) @ rot(X, lerp(80, 76, u) + x[0])),
            spine=[(lerp(5, 0, u), 0, tw * f) for f in (0.30, 0.45, 1, 1.25, 1.25)],
            neck=(lerp(-8, -6, u), 0, lerp(0, 28, u)),
            head=(lerp(-6, -4, u), 0, lerp(0, 32, u)),
            clav={'L': (lerp(0, 8, u), lerp(10, -14, u)), 'R': (0, lerp(2, 10, u))},
            leg={
                'L': dict(ankle=(fx, SOLE, fz), pole=(0.22, 0.5, 1), toe=(0.14, 0, 1), up=(0, 1, 0)),
                'R': dict(
                    ankle=(MID - 0.12, 0.212, -0.06 - 0.850),
                    pole=(-0.05, -1, 0.2),
                    toe=unit((-0.02, -1, 0.30)),
                    up=unit((0, 0.30, 1)),
                    toes=60,
                ),
            },
            arm={
                'R': hand_down(hand[0], hand[2], m=-1, out=4, pole=(0.55, 0, -1)),
                'L': dict(wrist=(MID + 0.1, 0.1, fz), pole=(1, 0, -0.4)),
            },
        )
        o, p = solve(P)
        S = p['shoulder.L']
        l1, l2 = LEN('shoulder.L', 'elbow.L'), LEN('elbow.L', 'wrist.L')
        # the arm reaches forward past the foot, then opens out to the side and up
        d0 = unit(np.array([MID + 0.150, 0.06, fz - 0.045]) - S)
        d2 = unit((0.13, 1, -0.02))
        f0 = unit((-0.55, -0.16, 0.80))
        d = spline(u, d0, (0.30, -0.34, 0.88), (0.86, 0.36, 0.42), d2)
        f = spline(u, f0, (0.10, -0.12, 1), (0.78, 0.42, 0.50), d2 + [0, 0, 0.03])
        E = S + l1 * d
        P['arm']['L'] = dict(
            elbow=E,
            wrist=E + l2 * f,
            pole=spline(u, (0.9, 0.25, -0.6), (0.95, 0.3, -0.2), (0.4, -0.9, -0.2), (-0.1, -0.1, -1)),
            fingers=f,
            palm=spline(u, (-0.1, -1, -0.25), (0.10, -1, -0.1), (0.45, -0.80, 0.25), (0.93, -0.1, 0.35)),
        )
        return P

    return settle(make, [0.0], lambda o, p: [np.linalg.norm(p['shoulder.R'] - hand) - ARM * lerp(0.86, 0.985, u)])


def ribbon(t, width=0.095, thin=0.016, rings=90, sides=14):
    """The towel as a closed mesh: from one fist, round the sole, to the other fist, its ends hanging down."""
    c, al, out = t['sole'], t['along'], t['out']
    g1, g2 = t['grips']
    lat = np.cross(al, out)
    lat = lat if lat[0] > 0 else -lat
    e1, e2 = c + lat * 0.078 - out * 0.018, c - lat * 0.058 - out * 0.018
    down = np.array([0, -1, 0.0])
    d1, d2 = unit(g1 - e1), unit(g2 - e2)
    pts = [
        (g1 + d1 * 0.05 + down * 0.10, 0.6, 0.5),
        (g1 + d1 * 0.045, 0.45, 0.8),
        (g1, 0.34, 1.3),
        (lerp(g1, e1, 0.45), 0.8, 0.8),
        (lerp(g1, e1, 0.86), 1, 0.7),
        (e1 + lat * 0.004, 1, 0.7),
        (c + lat * 0.045 + out * 0.008, 1, 0.8),
        (c + out * 0.011, 1, 0.8),
        (c - lat * 0.030 + out * 0.008, 1, 0.8),
        (e2 - lat * 0.004, 1, 0.7),
        (lerp(g2, e2, 0.86), 1, 0.7),
        (lerp(g2, e2, 0.45), 0.8, 0.8),
        (g2, 0.34, 1.3),
        (g2 + d2 * 0.045, 0.45, 0.8),
        (g2 + d2 * 0.05 + down * 0.10, 0.6, 0.5),
    ]
    P = np.array([q[0] for q in pts])
    W = np.array([q[1] for q in pts])
    T = np.array([q[2] for q in pts])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** 0.5)]
    k = np.linspace(0, s[-1], rings)
    along = lambda values: PchipInterpolator(s, values)(k)
    C, w, h = along(P), along(W) * width / 2, along(T) * thin / 2
    tan = np.gradient(C, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    v, f = [], []
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    for i in range(rings):
        b = unit(al - tan[i] * (al @ tan[i]))
        n = np.cross(tan[i], b)
        v.append(C[i] + np.cos(a)[:, None] * b * w[i] + np.sign(np.sin(a))[:, None] * np.abs(np.sin(a))[:, None] ** 0.6 * n * h[i])
    for i in range(rings - 1):
        for m in range(sides):
            n = (m + 1) % sides
            f.append((i * sides + m, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + m))
    f += [tuple(range(sides))[::-1], tuple((rings - 1) * sides + m for m in range(sides))]
    return np.concatenate(v), f


MOVES = {
    'cat_cow': cat_cow,
    'worlds_greatest': greatest,
    'curl_up': curl_up,
    'side_plank': side_plank,
    'bird_dog': bird_dog,
    'knee_wall': knee_wall,
    'deep_squat': deep_squat,
    'hamstring_towel': hamstring,
    'hip_flexor': half_kneeling,
    'frog': frog,
}
