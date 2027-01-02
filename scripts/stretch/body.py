"""The mannequin as a poseable body: skinning with twist, smoothing of the joints, contact with the floor, subdivision.
Model space: Y up, front +Z, the subject's left is +X. In posed space the floor is y = 0."""

import numpy as np, scipy.sparse as sp
import gzm
from paths import HEAT, MESH
from skeleton import J, BONES, NAMES, MID

unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-12)


def rot(axis, deg):
    a = unit(axis)
    t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def frame(a, b):
    """Right-handed frame with its first axis along a and its second as near to b as possible."""
    a = unit(a)
    b = np.asarray(b, float)
    b = unit(b - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], axis=1)


def quat(R):
    """Rotation matrix to quaternion (w, x, y, z)."""
    m = R
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        q = [s / 4, (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2
        q = [0, 0, 0, 0]
        q[0] = (m[k, j] - m[j, k]) / s
        q[i + 1] = s / 4
        q[j + 1] = (m[j, i] + m[i, j]) / s
        q[k + 1] = (m[k, i] + m[i, k]) / s
    return np.array(q) / np.linalg.norm(q)


def qmul(a, b):
    w1, x1, y1, z1 = np.moveaxis(np.broadcast_arrays(a, b)[0], -1, 0)
    w2, x2, y2, z2 = np.moveaxis(np.broadcast_arrays(a, b)[1], -1, 0)
    return np.stack(
        [
            w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
            w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
            w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
            w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        ],
        axis=-1,
    )


def twist_about(R, axis):
    """Degrees of the rotation R that turn about the axis."""
    q = quat(R)
    a = unit(axis)
    t = 2 * np.degrees(np.arctan2(q[1:] @ a, q[0]))
    return (t + 180) % 360 - 180


def loop_subdivide(faces, n):
    """One step of Loop subdivision: (sparse matrix from old to new vertices, new faces). Closed mesh."""
    e = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    opp = np.concatenate([faces[:, 2], faces[:, 0], faces[:, 1]])
    key = np.sort(e, axis=1)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    m = len(uniq)
    rows = np.concatenate([np.arange(m), np.arange(m), inv])
    cols = np.concatenate([uniq[:, 0], uniq[:, 1], opp])
    vals = np.concatenate([np.full(2 * m, 3 / 8), np.full(len(opp), 1 / 8)])
    E = sp.csr_matrix((vals, (rows, cols)), shape=(m, n))
    A = sp.csr_matrix((np.ones(2 * m), (np.concatenate([uniq[:, 0], uniq[:, 1]]), np.concatenate([uniq[:, 1], uniq[:, 0]]))), shape=(n, n))
    deg = np.asarray(A.sum(1)).ravel()
    beta = (5 / 8 - (3 / 8 + np.cos(2 * np.pi / deg) / 4) ** 2) / deg
    V = sp.diags(1 - deg * beta) + sp.diags(beta) @ A
    k = len(faces)
    ab, bc, ca = n + inv[:k], n + inv[k : 2 * k], n + inv[2 * k :]
    a, b, c = faces.T
    nf = np.concatenate([np.stack(t, axis=1) for t in ((a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca))])
    return sp.vstack([V, E]).tocsr(), nf


class Body:
    def __init__(self, levels=2):
        d = gzm.load(MESH)
        self.rest = d['pos'].astype(float)
        self.faces = d['faces']
        n = len(self.rest)
        self.src = d
        z = np.load(HEAT)
        W = z['W'].copy()
        assert list(z['names']) == NAMES
        e = np.concatenate([self.faces[:, [0, 1]], self.faces[:, [1, 2]], self.faces[:, [2, 0]]])
        A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
        A = ((A + A.T) > 0).astype(float)
        self.avg = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
        self.rest = self.plain_waist(self.rest)
        self.W = self.tune(W)
        # rest pose, smoothed, with local frames that hold the detail (delta mush)
        nb = A.tocsr()
        self.nb1 = nb.indices[nb.indptr[:-1]]
        self.mush_w = self.mush_mask()
        self.iters = 14
        self.delta = self.local(self.smooth(self.rest), self.rest)
        # parameter along the limb of every vertex, for twist
        self.along = {}
        for s in 'LR':
            for b in (f'uarm.{s}', f'farm.{s}', f'thigh.{s}'):
                h, t = J[BONES[b][1]], J[BONES[b][2]]
                u = t - h
                self.along[b] = np.clip((self.rest - h) @ u / (u @ u), 0, 1)
        self.subs = []
        f = self.faces
        m = n
        for _ in range(levels):
            M, f = loop_subdivide(f, m)
            self.subs.append(M)
            m = M.shape[0]
        self.sub_faces = f
        self.sub_rest = self.subdivide(self.rest)

    def subdivide(self, v):
        for M in self.subs:
            v = M @ v
        return v

    def plain_waist(self, v):
        """The mesh has a ledge at the back where trousers would end; draw it out into an even line."""
        st = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
        y, z = v[:, 1], v[:, 2]
        w = (st(0.085, 0.120, y) * (1 - st(0.190, 0.235, y)) * (1 - st(-0.03, 0.03, z)) * (np.abs(v[:, 0] - MID) < 0.25))[:, None]
        out = v.copy()
        for _ in range(140):
            out = out + 0.7 * w * (self.avg @ out - out)
        return out

    def tune(self, W):
        """Bone heat, corrected where it is off for deep bends: the belly and waist stay with the trunk when a thigh comes up."""
        x, y, z = self.rest.T
        st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
        W = W.copy()
        front = st(-0.05, 0.06, z)
        top = (1 - st(0.005, 0.085, y)) * front + (1 - st(0.03, 0.15, y)) * (1 - front)
        cut = np.zeros(len(x))
        for s in 'LR':
            i = NAMES.index('thigh.' + s)
            m = x - MID if s == 'L' else MID - x
            k = top * st(-0.004, 0.045, m + 0.25 * np.clip(-0.05 - y, 0, 0.1))
            lost = W[:, i] * (1 - k)
            W[:, i] -= lost
            cut += lost
        W[:, NAMES.index('pelvis')] += cut
        for _ in range(3):
            W = 0.5 * W + 0.5 * (self.avg @ W)
        return W / W.sum(1, keepdims=True)

    def mush_mask(self):
        """Where joints are smoothed: everywhere but the hands, feet and head."""
        x, y, z = self.rest.T
        s = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)
        m = np.ones(len(x))
        m *= s(-0.90, -0.80, y)
        m *= 1 - s(0.72, 0.80, y)
        idx = [NAMES.index(b + '.' + k) for b in ('hand', 'fing', 'ftip') for k in 'LR']
        m *= 1 - np.clip(self.W[:, idx].sum(1) * 1.6, 0, 1)
        return m

    def smooth(self, v):
        for _ in range(self.iters):
            v = 0.5 * v + 0.5 * (self.avg @ v)
        return v

    def normals(self, v, f=None):
        f = self.faces if f is None else f
        fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        out = np.zeros_like(v)
        for i in range(3):
            for k in range(3):
                out[:, k] += np.bincount(f[:, i], fn[:, k], len(v))
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)

    def frames(self, v):
        n = self.normals(v)
        t = v[self.nb1] - v
        t -= n * (n * t).sum(1, keepdims=True)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
        return np.stack([n, t, np.cross(n, t)], axis=2)

    def local(self, base, v):
        return np.einsum('nji,nj->ni', self.frames(base), v - base)

    def skin(self, pose, mix=0.6):
        """Blend of dual-quaternion and linear skinning. pose: {bone: (R, head, twist degrees or None, axis)}"""
        n = len(self.rest)
        lin = np.zeros((n, 3))
        qr = np.zeros((n, 4))
        qd = np.zeros((n, 4))
        for i, b in enumerate(NAMES):
            w = self.W[:, i]
            on = w > 1e-4
            if not on.any():
                continue
            R, head, tw, axis = pose[b]
            h0 = J[BONES[b][1]]
            r = self.rest[on] - h0
            v = r @ R.T
            q = np.broadcast_to(quat(R), (on.sum(), 4)).copy()
            if tw is not None:
                # the limb turns about its own axis little by little from one end to the other
                lo, hi = tw
                t = self.along[b][on]
                t = t * t * (3 - 2 * t)
                ang = np.radians(lo + (hi - lo) * t)
                a = unit(axis)
                c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
                v = v * c + np.cross(a, v) * s + a * (v @ a)[:, None] * (1 - c)
                q = qmul(np.concatenate([np.cos(ang / 2)[:, None], np.sin(ang / 2)[:, None] * a], axis=1), q)
            v = v + head
            ww = w[on][:, None]
            lin[on] += ww * v
            # the translation that goes with this rotation: v = q p q* + t
            p = self.rest[on]
            u = q[:, 1:]
            rp = p + 2 * np.cross(u, np.cross(u, p) + q[:, :1] * p)
            t = v - rp
            d = 0.5 * qmul(np.concatenate([np.zeros((len(t), 1)), t], axis=1), q)
            sign = np.sign((qr[on] * q).sum(1, keepdims=True))
            sign[sign == 0] = 1
            qr[on] += ww * sign * q
            qd[on] += ww * sign * d
        ln = np.linalg.norm(qr, axis=1, keepdims=True)
        qr /= ln
        qd /= ln
        u = qr[:, 1:]
        p = self.rest
        rp = p + 2 * np.cross(u, np.cross(u, p) + qr[:, :1] * p)
        t = 2 * (qr[:, :1] * qd[:, 1:] - qd[:, :1] * qr[:, 1:] + np.cross(qr[:, 1:], qd[:, 1:]))
        return mix * (rp + t) + (1 - mix) * lin

    def deform(self, pose, floor=True, mush=True):
        v = self.skin(pose)
        if mush:
            b = self.smooth(v)
            m = b + np.einsum('nij,nj->ni', self.frames(b), self.delta)
            w = self.mush_w[:, None]
            v = v * (1 - w) + m * w
        v = self.ease_creases(v)
        if floor:
            v = self.press(v)
        return v

    def ease_creases(self, v, lo=0.30, hi=0.62, rounds=3):
        """Where a joint folds the skin into less than half its area, smooth the fold away."""
        f = self.faces
        area = lambda p: np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1)
        if not hasattr(self, 'area0'):
            self.area0 = area(self.rest)
        for _ in range(rounds):
            r = area(v) / np.maximum(self.area0, 1e-12)
            w = np.zeros(len(v))
            cnt = np.zeros(len(v))
            for k in range(3):
                w += np.bincount(f[:, k], np.clip((hi - r) / (hi - lo), 0, 1), len(v))
                cnt += np.bincount(f[:, k], None, len(v))
            w = np.clip(1.6 * w / cnt, 0, 1) * self.mush_w
            for _ in range(4):
                w = np.maximum(w, self.avg @ w) * 0.5 + 0.5 * (self.avg @ w)
            b = v
            for _ in range(8):
                b = 0.5 * b + 0.5 * (self.avg @ b)
            v = v + (b - v) * np.clip(w, 0, 1)[:, None]
        return v

    def press(self, v, k=0.012):
        """Flesh meets the floor: nothing below it, and a soft flat patch where it touches."""
        y = v[:, 1]
        out = v.copy()
        low = y < k
        out[low, 1] = k * np.exp((y[low] - k) / k)
        return out
