"""How much every bone moves every vertex: Blender's bone heat, kept in work/heat.npz."""

import bpy
import numpy as np

import gzm
from paths import HEAT, MESH
from skeleton import BONES, J, NAMES

SCALE = 10.0  # bone heat is happier with a larger model


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = gzm.load(MESH)
    to_b = lambda v: [SCALE * c for c in (v[0], -v[2], v[1])]
    me = bpy.data.meshes.new('body')
    me.from_pydata([to_b(v) for v in d['pos']], [], d['faces'].tolist())
    me.update()
    body = bpy.data.objects.new('body', me)
    arm = bpy.data.armatures.new('rig')
    rig = bpy.data.objects.new('rig', arm)
    for o in (body, rig):
        bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        b = arm.edit_bones.new(name)
        b.head, b.tail = to_b(J[head]), to_b(J[tail])
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    body.select_set(True)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    W = np.zeros((len(me.vertices), len(NAMES)))
    bone = {g.index: NAMES.index(g.name) for g in body.vertex_groups}
    for v in me.vertices:
        for g in v.groups:
            W[v.index, bone[g.group]] = g.weight
    total = W.sum(1)
    assert total.min() > 1e-6, f'{(total < 1e-6).sum()} vertices follow no bone'
    HEAT.parent.mkdir(exist_ok=True)
    np.savez_compressed(HEAT, W=W / total[:, None], names=np.array(NAMES))
