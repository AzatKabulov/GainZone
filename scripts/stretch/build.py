#!/usr/bin/env python3
"""
Make the moving models of the stretching exercises (assets/stretch and src/data/stretchArt.ts).

The body is the app's own mannequin, src/data/anatomyMesh.json. It gets a skeleton, is posed from a few handles for each
exercise, and is rendered with Blender's Cycles. Every picture is kept in two layers, the grey figure and its highlighted
muscles, so that the app can colour the muscles with the accent.

  skeleton.py, weights.py    the joints, and how much each bone moves each vertex
  pose.py, body.py           from handles (pelvis, spine, where hands and feet are) to the deformed skin
  moves.py                   the ten exercises: their handles from u = 0 (the start) to u = 1 (the stretch)
  paint.py, skin.osl         which muscles light up, and the skin drawn per pixel from the rest position
  studio.py, scene.py        lights, mat, wall, towel, camera and framing
  layers.py                  a render becomes the two layers
  pack.py                    the frames become the sheets that the app loads

Needs Python 3.13 with bpy 5.3, numpy, scipy, pillow and OpenEXR. Renders are kept in work/ next to this file (not in git):
a run that was stopped goes on where it was, and a picture that is deleted there is made again. All ten exercises take
about an hour on four cores; two runs with different names can work side by side.

  python scripts/stretch/build.py                       everything
  python scripts/stretch/build.py frog,curl_up          only these
  python scripts/stretch/build.py --look frog 0,0.5,1   a few moments of an exercise as a quick picture, in work/
"""

import os
import sys
import time

import numpy as np

import pack
import weights
from layers import layers, over, to_bytes
from paths import HEAT, WORK
from scene import Scene

FRAMES = dict(
    cat_cow=32,
    worlds_greatest=44,
    curl_up=24,
    side_plank=26,
    bird_dog=36,
    knee_wall=28,
    deep_squat=32,
    hamstring_towel=32,
    hip_flexor=22,
    frog=24,
)
EXPOSURE = {'frog': 0.36, 'curl_up': 0.42, 'hamstring_towel': 0.42}  # seen from above, the back and the belly catch more light
STILL = 1.75  # the picture of the last frame is so much larger than the frame


def picture(scene, name, u):
    return layers(*scene.frame(u), exposure=EXPOSURE.get(name, 0.46))


def keep(path, rgb, ab, at):
    """Write under another name first, so that a stopped run leaves no half a file behind."""
    tmp = path.with_suffix('.tmp.npz')
    np.savez_compressed(tmp, rgb=to_bytes(rgb), ab=to_bytes(ab), at=to_bytes(at))
    os.replace(tmp, path)


def frames(names):
    """Every frame, from the start to the stretch in even steps; the app does the easing."""
    todo = {n: [k for k in range(FRAMES[n]) if not (WORK / 'frames' / n / f'{k:02d}.npz').exists()] for n in names}
    if not any(todo.values()):
        return
    scene = Scene(levels=1, samples=28)
    for n, missing in todo.items():
        if not missing:
            continue
        t, size = time.time(), scene.load(n)
        (WORK / 'frames' / n).mkdir(parents=True, exist_ok=True)
        for k in missing:
            keep(WORK / 'frames' / n / f'{k:02d}.npz', *picture(scene, n, k / (FRAMES[n] - 1)))
        print(n, size, len(missing), 'frames', round(time.time() - t), 's', flush=True)


def stills(names):
    """The last frame once more, sharper, in exactly the same framing."""
    todo = [n for n in names if not (WORK / 'stills' / f'{n}.npz').exists()]
    if not todo:
        return
    (WORK / 'stills').mkdir(parents=True, exist_ok=True)
    scene = Scene(levels=2, samples=40)
    for n in todo:
        t, size = time.time(), scene.load(n, STILL)
        keep(WORK / 'stills' / f'{n}.npz', *picture(scene, n, 1))
        print(n, size, 'still', round(time.time() - t), 's', flush=True)


def look(name, moments):
    from PIL import Image

    scene = Scene(levels=1, samples=16)
    scene.load(name)
    row = [over('#131315', *picture(scene, name, u), '#C9F03F') for u in moments]
    path = WORK / f'look-{name}.png'
    Image.fromarray(to_bytes(np.concatenate(row, axis=1))).save(path)
    print(path)


if __name__ == '__main__':
    args = sys.argv[1:]
    if not HEAT.exists():
        weights.build()
    if args[:1] == ['--look']:
        look(args[1], [float(u) for u in (args[2] if len(args) > 2 else '0,0.5,1').split(',')])
    else:
        chosen = args[0].split(',') if args else list(FRAMES)
        frames(chosen)
        stills(chosen)
        pack.write(chosen)
