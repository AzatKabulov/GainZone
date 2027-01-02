"""From a few handles (pelvis, spine bends, where hands and feet are) to the transform of every bone."""

import numpy as np
from skeleton import J, BONES
from body import rot, frame, unit, twist_about

D = lambda a, b: unit(J[b] - J[a])
LEN = lambda a, b: float(np.linalg.norm(J[b] - J[a]))
X, Y, Z = np.eye(3)
# which way each hinge bends in the rest pose
REST = {}
for s, m in (('L', 1), ('R', -1)):
    REST['elbow.' + s] = unit(np.cross(D('shoulder.' + s, 'elbow.' + s), Z))  # forearm closes to the front
    fwd = np.array([m * np.sin(np.radians(8)), 0, np.cos(np.radians(8))])
    REST['knee.' + s] = unit(np.cross(D('hip.' + s, 'knee.' + s), -fwd))  # shin closes to the back
    REST['foot.' + s] = unit([m * 0.24, 0, 0.97])
    REST['fingers.' + s] = unit(J['tip.' + s] - J['wrist.' + s])
    REST['palm.' + s] = unit([-m * 0.870, -0.408, -0.277])


def two_bone(a, t, l1, l2, pole):
    """Middle joint of a two-bone limb from a to (as near as it reaches) t, bent towards pole."""
    d = t - a
    dist = np.linalg.norm(d)
    u = d / max(dist, 1e-9)
    dist = np.clip(dist, abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995)
    p = np.asarray(pole, float)
    p = p - u * (u @ p)
    p = unit(p)
    x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = np.sqrt(max(l1 * l1 - x * x, 0))
    return a + u * x + p * h, a + u * dist, u


def solve(P):
    """P: pelvis=(pos, R), spine=[(flex, side, twist)]*5, neck, head (same), clav={s:(up, forward)},
    arm={s: dict(wrist, pole, fingers, palm, curl, thumb)}, leg={s: dict(ankle, pole, toe, up, toes)}"""
    out = {}
    pos = {}
    p0, R0 = P['pelvis']
    R0 = np.asarray(R0, float)
    # pelvis=(where the middle of the two hip joints is, R)
    mid = (J['hip.L'] + J['hip.R']) / 2
    head = np.asarray(p0, float) + R0 @ (J['pelvis'] - mid)
    out['pelvis'] = (R0, head, None, None)

    def child(b, R):
        par = BONES[b][0]
        Rp, hp = out[par][0], out[par][1]
        h = hp + Rp @ (J[BONES[b][1]] - J[BONES[par][1]])
        out[b] = (R, h, None, None)
        return h

    bend = lambda f, s, t: rot(Y, t) @ rot(Z, -s) @ rot(X, f)  # + flex: forward, + side: to the left, + twist: to the left
    R = R0
    for i, a in enumerate(P.get('spine', [(0, 0, 0)] * 5)):
        R = R @ bend(*a)
        child(f'spine{i + 1}', R)
    chest = R
    R = R @ bend(*P.get('neck', (0, 0, 0)))
    child('neck', R)
    R = R @ bend(*P.get('head', (0, 0, 0)))
    child('head', R)
    for s, m in (('L', 1), ('R', -1)):
        up, fw = P.get('clav', {}).get(s, (0, 0))
        Rc = chest @ rot(Y, -m * fw) @ rot(Z, m * up)
        child('clav.' + s, Rc)
        a = P['arm'][s]
        S = out['clav.' + s][1] + Rc @ (J['shoulder.' + s] - J['clav.' + s])
        l1, l2 = LEN('shoulder.' + s, 'elbow.' + s), LEN('elbow.' + s, 'wrist.' + s)
        E, Wr, _ = (
            two_bone(S, np.asarray(a['wrist'], float), l1, l2, a['pole'])
            if 'elbow' not in a
            else (S + l1 * unit(a['elbow'] - S), S + l1 * unit(a['elbow'] - S) + l2 * unit(a['wrist'] - a['elbow']), None)
        )
        d1, d2 = unit(E - S), unit(Wr - E)
        h = np.cross(d1, d2)
        h = unit(h) if np.linalg.norm(h) > 0.03 else unit(np.cross(d1, -np.asarray(a['pole'], float)))
        Ru = frame(d1, h) @ frame(D('shoulder.' + s, 'elbow.' + s), REST['elbow.' + s]).T
        Rf = frame(d2, h) @ frame(D('elbow.' + s, 'wrist.' + s), REST['elbow.' + s]).T
        # upper arm: its turn about itself fades out towards the shoulder
        tw = twist_about(Ru @ Rc.T, d1)
        out['uarm.' + s] = (Ru, S, (-0.75 * tw, 0.0), d1)
        pos['elbow.' + s] = E
        pos['shoulder.' + s] = S
        pos['wrist.' + s] = Wr
        if a.get('fingers') is not None:
            Rh = frame(a['fingers'], a['palm']) @ frame(REST['fingers.' + s], REST['palm.' + s]).T
        else:
            Rh = Rf
        tf = twist_about(Rh @ Rf.T, d2)
        out['farm.' + s] = (Rf, E, (0.0, tf), d2)
        out['hand.' + s] = (Rh, Wr, None, None)
        ax = np.cross(REST['fingers.' + s], REST['palm.' + s])
        c1, c2 = a.get('curl', (0, 0))
        R1 = Rh @ rot(ax, c1)
        child('fing.' + s, R1)
        child('ftip.' + s, R1 @ rot(ax, c2))
        g = P['leg'][s]
        H = out['pelvis'][1] + R0 @ (J['hip.' + s] - J['pelvis'])
        l1, l2 = LEN('hip.' + s, 'knee.' + s), LEN('knee.' + s, 'ankle.' + s)
        K, An, _ = (
            two_bone(H, np.asarray(g['ankle'], float), l1, l2, g['pole'])
            if 'knee' not in g
            else (H + l1 * unit(g['knee'] - H), H + l1 * unit(g['knee'] - H) + l2 * unit(g['ankle'] - g['knee']), None)
        )
        d1, d2 = unit(K - H), unit(An - K)
        h = np.cross(d1, d2)
        h = unit(h) if np.linalg.norm(h) > 0.03 else unit(np.cross(d1, -np.asarray(g['pole'], float)))
        Rt = frame(d1, h) @ frame(D('hip.' + s, 'knee.' + s), REST['knee.' + s]).T
        Rs = frame(d2, h) @ frame(D('knee.' + s, 'ankle.' + s), REST['knee.' + s]).T
        # its turn about itself, measured from a straight hip; with the knee at the chest that angle jumps, so from a bent one
        folded = d1 @ R0 @ D('hip.' + s, 'knee.' + s) < np.cos(np.radians(145))
        tw = twist_about(Rt @ (R0 @ rot(X, -90) if folded else R0).T, d1)
        out['thigh.' + s] = (Rt, H, (-0.75 * tw, 0.0), d1)
        out['shin.' + s] = (Rs, K, None, None)
        Rft = frame(g['toe'], g['up']) @ frame(REST['foot.' + s], Y).T if g.get('toe') is not None else Rs
        out['foot.' + s] = (Rft, An, None, None)
        ax = np.cross(Y, REST['foot.' + s])
        child('toes.' + s, Rft @ rot(ax, -g.get('toes', 0)))
        pos['knee.' + s] = K
        pos['ankle.' + s] = An
        pos['hip.' + s] = H
    return out, pos
