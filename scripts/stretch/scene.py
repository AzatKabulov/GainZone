"""One exercise in the studio: its mat, wall and towel, the muscles that light up, and a frame that holds the whole movement."""

import os

import bpy
import numpy as np

import moves
from body import Body, unit
from paint import Paint, inner_thigh, union
from paths import WORK
from pose import solve
from studio import Studio

VIEW = {  # azimuth and elevation of the camera, the mat (x0, x1, z0, z1)
    'cat_cow': (74, 12, (-0.50, 0.50, -1.02, 0.62)),
    'worlds_greatest': (66, 15, (-0.44, 0.52, -1.12, 0.80)),
    'curl_up': (62, 22, (-0.50, 0.50, -1.08, 1.06)),
    'side_plank': (105, 20, (-0.42, 0.50, -1.12, 1.06)),
    'bird_dog': (72, 12, (-0.48, 0.48, -1.14, 1.00)),
    'knee_wall': (112, 9, (-0.50, 0.50, -0.78, moves.WALL)),
    'deep_squat': (28, 10, (-0.62, 0.62, -0.52, 0.56)),
    'hamstring_towel': (58, 14, (-0.50, 0.50, -1.08, 1.06)),
    'hip_flexor': (46, 11, (-0.50, 0.50, -0.98, 0.64)),
    'frog': (165, 16, (-0.74, 0.74, -0.92, 0.98)),
}
DISTANCE = 7.5
AREA = 300_000  # pixels of a frame; its shape follows from the movement
MARGIN = 0.012


def lit(p, name):
    """The muscles that work or stretch: a field over the body, and switches of the shader for the abs and obliques."""
    m = p.muscle
    return {
        'cat_cow': lambda: (p.spine(), {}),
        'worlds_greatest': lambda: (union(p.hip_front('R'), m('glutes', 'L'), m('chest', 'L'), p.spine(0.34, 0.70)), {}),
        'curl_up': lambda: (np.full(len(p.x), -1.0), dict(abs=1)),
        'side_plank': lambda: (m('glutes', 'L'), dict(obl=3)),
        'bird_dog': lambda: (union(p.spine(), m('glutes', 'L')), {}),
        'knee_wall': lambda: (m('calves', 'L'), {}),
        'deep_squat': lambda: (union(inner_thigh(p), m('glutes')), {}),
        'hamstring_towel': lambda: (m('hamstrings', 'L'), {}),
        'hip_flexor': lambda: (p.hip_front('L'), {}),
        'frog': lambda: (inner_thigh(p), {}),
    }[name]()


class Scene:
    def __init__(self, levels, samples):
        """levels: how often the mesh is subdivided; samples: rays per pixel."""
        self.body = Body(levels)
        self.studio = Studio(self.body.sub_faces, len(self.body.sub_rest), samples)
        self.studio.rest(self.body.sub_rest)
        self.paint = Paint(self.body.sub_rest, self.body.sub_faces)
        self.props = []

    def pose(self, u, rough=False):
        handles = moves.MOVES[self.name](float(u))
        v = self.body.deform(solve(handles)[0])
        v = self.body.subs[0] @ v if rough else self.body.subdivide(v)
        return v, moves.ribbon(handles['towel']) if 'towel' in handles else None

    def load(self, name, scale=1):
        """Set up an exercise. Returns the size of its picture, pixels."""
        self.name = name
        az, el, (x0, x1, z0, z1) = VIEW[name]
        corners = lambda lo, hi: np.array([(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        for o in self.props:
            bpy.data.objects.remove(o)
        things = [('mat', (x0, -0.028, z0), (x1, 0, z1), (0.072, 0.072, 0.072))]
        if name == 'knee_wall':
            things.append(('wall', (x0, -0.028, moves.WALL), (x1, 1.66, moves.WALL + 0.045), (0.17, 0.17, 0.17)))
        self.props = [self.studio.box(*t) for t in things]
        pts = [corners(lo, hi) for _, lo, hi, _ in things]
        for u in np.linspace(0, 1, 7):
            v, towel = self.pose(u, rough=True)  # at one subdivision, so that the frame is the same at every quality
            pts.append(v[::7])
            pts += [towel[0]] if towel else []
        p = np.concatenate(pts)

        # the camera looks at the middle of everything; its lens and shift cut off what is empty
        target = (p.min(0) + p.max(0)) / 2
        a, e = np.radians(az), np.radians(el)
        d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
        right = unit(np.cross([0, 1, 0], d))
        up = np.cross(d, right)
        q = p - (target + d * DISTANCE)
        depth = -(q @ d)
        tx, ty = q @ right / depth, q @ up / depth
        gap = MARGIN * max(np.ptp(tx), np.ptp(ty))
        x0, x1, y0, y1 = tx.min() - gap, tx.max() + gap, ty.min() - gap, ty.max() + gap
        W, H = x1 - x0, y1 - y0
        w = int(round(np.sqrt(AREA * W / H) / 4) * 4)  # a multiple of 4, so that scale = 1.75 stays exact
        h = int(round(w * H / W / 4) * 4)
        size = self.studio.sc.render.resolution_x, self.studio.sc.render.resolution_y = int(w * scale), int(h * scale)
        cam = self.studio.cam.data
        cam.type, cam.sensor_fit, cam.sensor_width = 'PERSP', 'HORIZONTAL', 36
        self.studio.aim(target, az, el, DISTANCE, lens=36 / W)
        cam.shift_x = (x0 + x1) / 2 / W
        cam.shift_y = (y0 + y1) / 2 / W

        field, switches = lit(self.paint, name)
        self.studio.field(field, **switches)
        return size

    def frame(self, u):
        """The picture at u, as `layers.layers` takes it."""
        v, towel = self.pose(u)
        self.studio.towel(towel)
        self.studio.set_body(v)
        path = WORK / f'{self.name}-{os.getpid()}.exr'
        out = self.studio.linear(str(path))
        path.unlink()
        return out
