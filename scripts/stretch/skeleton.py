"""Joints of the mannequin in its rest pose. Model space of anatomyMesh.json: Y up, front +Z, the subject's left is +X."""

import numpy as np

MID = 0.006  # the mesh's middle line
L = {  # left-side joints, mirrored for the right
    'hip': (0.104, 0.004, 0.002),
    'knee': (0.150, -0.455, -0.012),
    'ankle': (0.193, -0.885, -0.046),
    'ball': (0.230, -0.972, 0.100),
    'toe': (0.246, -0.980, 0.190),
    'clav': (0.034, 0.618, -0.020),
    'shoulder': (0.226, 0.556, -0.052),
    'elbow': (0.364, 0.300, -0.058),
    'wrist': (0.502, 0.092, 0.008),
    'knuckle': (0.549, -0.010, 0.010),
    'finger': (0.573, -0.062, 0.004),
    'tip': (0.594, -0.112, -0.004),
}
C = {  # on the middle line
    'pelvis': (MID, 0.020, -0.010),
    's1': (MID, 0.100, -0.030),
    's2': (MID, 0.185, -0.030),
    's3': (MID, 0.275, -0.040),
    's4': (MID, 0.385, -0.070),
    's5': (MID, 0.505, -0.095),
    'neck': (MID, 0.645, -0.070),
    'head': (MID, 0.755, 0.010),
    'top': (MID, 0.990, 0.025),
}
J = {k: np.array(v, float) for k, v in C.items()}
for k, v in L.items():
    J[k + '.L'] = np.array(v, float)
    J[k + '.R'] = np.array([2 * MID - v[0], v[1], v[2]], float)
# bone: (parent, head joint, tail joint)
BONES = {
    'pelvis': (None, 'pelvis', 's1'),
    'spine1': ('pelvis', 's1', 's2'),
    'spine2': ('spine1', 's2', 's3'),
    'spine3': ('spine2', 's3', 's4'),
    'spine4': ('spine3', 's4', 's5'),
    'spine5': ('spine4', 's5', 'neck'),
    'neck': ('spine5', 'neck', 'head'),
    'head': ('neck', 'head', 'top'),
}
for s in ('L', 'R'):
    BONES.update(
        {
            f'clav.{s}': ('spine5', f'clav.{s}', f'shoulder.{s}'),
            f'uarm.{s}': (f'clav.{s}', f'shoulder.{s}', f'elbow.{s}'),
            f'farm.{s}': (f'uarm.{s}', f'elbow.{s}', f'wrist.{s}'),
            f'hand.{s}': (f'farm.{s}', f'wrist.{s}', f'knuckle.{s}'),
            f'fing.{s}': (f'hand.{s}', f'knuckle.{s}', f'finger.{s}'),
            f'ftip.{s}': (f'fing.{s}', f'finger.{s}', f'tip.{s}'),
            f'thigh.{s}': ('pelvis', f'hip.{s}', f'knee.{s}'),
            f'shin.{s}': (f'thigh.{s}', f'knee.{s}', f'ankle.{s}'),
            f'foot.{s}': (f'shin.{s}', f'ankle.{s}', f'ball.{s}'),
            f'toes.{s}': (f'foot.{s}', f'ball.{s}', f'toe.{s}'),
        }
    )
NAMES = list(BONES)
