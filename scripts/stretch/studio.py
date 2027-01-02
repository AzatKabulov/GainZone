"""A small Blender studio: lights, camera, the skin, and the two renders every picture is made of."""

import hashlib
import math
import os
import pathlib
import sys
import tempfile

import addon_utils
import bpy
import mathutils
import numpy as np
import OpenEXR

from paths import HERE

GLOW = 0.16
KEY, FILL, RIM, TOP, AMBIENT = 230, 26, 300, 60, 0.10


def osl_node(nt, path, inputs, outputs):
    """A Script node for an .osl file. The bpy wheel has the compiler but not the query module that makes the sockets."""
    import _cycles

    out = tempfile.mktemp(suffix='.oso')
    assert _cycles.osl_compile(path, out), 'osl failed'
    n = nt.nodes.new('ShaderNodeScript')
    n.mode = 'INTERNAL'
    code = pathlib.Path(out).read_text()
    os.remove(out)
    n.bytecode = code
    n.bytecode_hash = hashlib.md5(code.encode()).hexdigest()
    for name, kind, val in inputs:
        k = n.inputs.new(type=kind, name=name, identifier=name)
        if val is not None:
            k.default_value = val
    for name, kind in outputs:
        n.outputs.new(type=kind, name=name, identifier=name)
    return n


to_b = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1)
vec = lambda p: mathutils.Vector((p[0], -p[2], p[1]))


class Studio:
    def __init__(self, faces, nverts, samples=24, size=(480, 480)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        addon_utils.enable('cycles')
        sc = self.sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'CPU'
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 4
        sc.cycles.diffuse_bounces = 3
        sc.cycles.glossy_bounces = 2
        sc.render.resolution_x, sc.render.resolution_y = size
        sc.render.film_transparent = True
        sc.view_settings.view_transform = 'Standard'
        sc.cycles.shading_system = True
        w = bpy.data.worlds.new('w')
        sc.world = w
        w.use_nodes = True
        bg = w.node_tree.nodes['Background']
        bg.inputs[0].default_value = (1, 1, 1, 1)
        bg.inputs[1].default_value = AMBIENT
        self.body = self.mesh('body', np.zeros((nverts, 3)), faces, smooth=True)
        self.skin()
        cam = bpy.data.cameras.new('c')
        self.cam = bpy.data.objects.new('c', cam)
        sc.collection.objects.link(self.cam)
        sc.camera = self.cam
        self.lights()

    def mesh(self, name, v, f, smooth=False):
        me = bpy.data.meshes.new(name)
        me.from_pydata(to_b(np.asarray(v, float)).tolist(), [], [list(map(int, t)) for t in f])
        if smooth:
            me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.update()
        ob = bpy.data.objects.new(name, me)
        self.sc.collection.objects.link(ob)
        return ob

    def material(self, name, color, rough, spec):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value = rough
        b.inputs['Specular IOR Level'].default_value = spec
        b.inputs['Base Color'].default_value = (*color, 1)
        return m

    def skin(self):
        m = self.mat_skin = bpy.data.materials.new('skin')
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        self.body.data.materials.append(m)
        F = 'NodeSocketFloat'
        n = self.osl = osl_node(
            nt,
            str(HERE / 'skin.osl'),
            [
                ('Rest', 'NodeSocketVector', None),
                ('Field', F, -1.0),
                ('Abs', F, 0.0),
                ('Obl', F, 0.0),
                ('Skin', F, 0.62),
                ('Shorts', F, 0.045),
                ('Band', F, 0.018),
                ('Ink', F, 0.85),
                ('Cuts', F, 1.0),
                ('Glow', F, GLOW),
                ('Rim', F, 0.5),
            ],
            [('Col', 'NodeSocketColor'), ('Rough', F), ('Mark', F), ('Em', 'NodeSocketColor')],
        )
        for name, sock in (('rest', 'Rest'), ('field', 'Field')):
            a = nt.nodes.new('ShaderNodeAttribute')
            a.attribute_name = name
            nt.links.new(a.outputs['Vector' if name == 'rest' else 'Fac'], n.inputs[sock])
        nt.links.new(n.outputs['Col'], b.inputs['Base Color'])
        nt.links.new(n.outputs['Rough'], b.inputs['Roughness'])
        b.inputs['Specular IOR Level'].default_value = 0.35
        self.lit = b.outputs[0]
        self.out = nt.nodes['Material Output'].inputs['Surface']
        e = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(n.outputs['Mark'], e.inputs['Strength'])
        self.flat = e.outputs[0]
        nt.links.new(n.outputs['Em'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 1.0

    def rest(self, rest):
        a = self.body.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
        a.data.foreach_set('vector', rest.astype(np.float32).ravel())
        self.field(np.full(len(rest), -1.0))

    def field(self, f, **opts):
        me = self.body.data
        a = me.attributes.get('field') or me.attributes.new('field', 'FLOAT', 'POINT')
        a.data.foreach_set('value', f.astype(np.float32))
        for k in ('Abs', 'Obl'):
            self.osl.inputs[k].default_value = float(opts.get(k.lower(), 0))
        for k, v in opts.items():
            if k.capitalize() in self.osl.inputs:
                self.osl.inputs[k.capitalize()].default_value = float(v)

    def lights(self):
        """Key from the front left, a weak fill, two strong rims from behind. az/el in degrees relative to the camera."""
        self.rig = []
        for name, az, el, dist, size, energy in (
            ('key', -38, 48, 4.6, 2.0, KEY),
            ('fill', 62, 12, 5.0, 3.2, FILL),
            ('rimL', -142, 38, 4.4, 1.6, RIM),
            ('rimR', 138, 30, 4.4, 1.6, RIM),
            ('top', 180, 82, 4.0, 2.4, TOP),
        ):
            l = bpy.data.lights.new(name, 'AREA')
            l.energy = energy
            l.size = size
            o = bpy.data.objects.new(name, l)
            self.sc.collection.objects.link(o)
            self.rig.append((o, az, el, dist))

    def light_from(self, target, az):
        for o, a, e, dist in self.rig:
            a, e = math.radians(az + a), math.radians(e)
            p = np.asarray(target, float) + dist * np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)])
            o.location = vec(p)
            o.rotation_euler = (vec(target) - o.location).to_track_quat('-Z', 'Y').to_euler()

    def set_body(self, v):
        self.body.data.vertices.foreach_set('co', to_b(v).astype(np.float32).ravel())
        self.body.data.update()

    def box(self, name, lo, hi, color):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        o = self.mesh(name, v, f)
        o.data.materials.append(self.material(name, color, 0.8, 0.25))
        b = o.modifiers.new('b', 'BEVEL')
        b.width = 0.012
        b.segments = 3
        return o

    def towel(self, vf):
        """(Re)build the towel, or hide it when vf is None."""
        old = bpy.data.objects.get('towel')
        if old:
            m = old.data
            bpy.data.objects.remove(old)
            bpy.data.meshes.remove(m)
        if vf is None:
            return
        o = self.mesh('towel', vf[0], vf[1], smooth=True)
        m = bpy.data.materials.get('towel') or self.material('towel', (0.42, 0.42, 0.42), 0.95, 0.1)
        o.data.materials.append(m)

    def aim(self, target, az, el, dist, lens):
        """az: degrees round the figure, 0 = from the front (+Z), 90 = from its left (+X)."""
        a, e = math.radians(az), math.radians(el)
        d = np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)])
        p = np.asarray(target, float) + d * dist
        self.cam.location = vec(p)
        self.cam.rotation_euler = (vec(target) - vec(p)).to_track_quat('-Z', 'Y').to_euler()
        self.cam.data.lens = lens
        self.light_from(target, az)

    def linear(self, path):
        """Render; hand back the picture as linear premultiplied RGBA and how much of each pixel is highlighted, top row first."""
        sc = self.sc
        cy = sc.cycles
        im = sc.render.image_settings
        im.file_format = 'OPEN_EXR'
        im.color_mode = 'RGBA'
        im.color_depth = '16'
        px = self.read(path)
        # the outline again on its own: no light, the highlight glowing
        keep = cy.samples, cy.max_bounces
        cy.samples, cy.max_bounces, cy.use_denoising = 24, 0, False
        bg = self.sc.world.node_tree.nodes['Background'].inputs[1]
        bg.default_value = 0
        self.link(self.flat)
        for o, *_ in self.rig:
            o.hide_render = True
        mark = self.read(path)[..., 0]
        cy.samples, cy.max_bounces = keep
        cy.use_denoising = True
        bg.default_value = AMBIENT
        self.link(self.lit)
        for o, *_ in self.rig:
            o.hide_render = False
        return px, mark

    def link(self, socket):
        self.mat_skin.node_tree.links.new(socket, self.out)

    def read(self, path):
        """Render to a file and read it back. Blender talks a lot while it renders, so its output is switched off."""
        self.sc.render.filepath = path
        so = os.dup(1)
        dn = os.open(os.devnull, os.O_WRONLY)
        sys.stdout.flush()
        os.dup2(dn, 1)
        try:
            bpy.ops.render.render(write_still=True)
        finally:
            os.dup2(so, 1)
            os.close(so)
            os.close(dn)
        with OpenEXR.File(path, separate_channels=True) as f:
            return np.stack([np.array(f.channels()[c].pixels, np.float32) for c in 'RGBA'], axis=-1)
