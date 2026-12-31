#!/usr/bin/env python3
"""
Build the GainZone sculptural 3D athletic mannequin (GZM2 binary format) from
the CC0 1.0 Public Domain Mint Athletic Male Base Mesh.

Pipeline:
1. Import source GLB in Blender 4.0+, weld UV-seam duplicates into a 100% watertight
   manifold mesh, and normalize to Three.js Y-up height 2.0 (Y in [-1, +1], front +Z).
2. Subdivide 1x for high-resolution sculptural editing, completely smooth away the
   original mid-thigh shorts hem ridge so the thighs flow continuously from hip to
   knee, sculpt refined athletic posterior & anterior anatomy (keeping the faceless
   mannequin head velvety smooth), and define sleek compression boxer-brief shorts.
3. Collapse-decimate symmetrically along X to ~27,000 triangles (~13,500 vertices).
4. Bake true 64-ray studio Ambient Occlusion (aAo) per vertex via Blender BVHTree.
5. Compute anatomically accurate, left-right symmetric per-vertex weights for all
   13 GainZone ActivityGroupIds with soft Laplacian feathering and zero cross-bleed.
6. Export compact GZM2 base64 JSON to src/data/anatomyMesh.json and optionally
   render multi-angle Cycles verification previews.
"""

import argparse
import base64
import json
import math
import os
import struct
import sys

import bmesh
import bpy
import mathutils
from mathutils.bvhtree import BVHTree
import numpy as np

MUSCLE_IDS = [
    "chest",
    "back",
    "shoulders",
    "biceps",
    "triceps",
    "quads",
    "hamstrings",
    "glutes",
    "calves",
    "abs",
    "traps",
    "forearms",
    "adductors",
]

MUSCLE_INDEX = {name: i + 1 for i, name in enumerate(MUSCLE_IDS)}


def smoothstep(edge0, edge1, x):
    diff = edge1 - edge0
    denom = np.where(np.abs(diff) < 1e-7, np.where(diff < 0, -1e-7, 1e-7), diff)
    t = np.clip((x - edge0) / denom, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x, center, sigma):
    return np.exp(-0.5 * ((x - center) / sigma) ** 2)


def project_segment(px, py, pz, a, b):
    """Project points onto 3D segment A->B. Returns t in R, closest point, and radial distance."""
    ab = b - a
    ab_len2 = float(np.dot(ab, ab))
    dx = px - a[0]
    dy = py - a[1]
    dz = pz - a[2]
    t = (dx * ab[0] + dy * ab[1] + dz * ab[2]) / ab_len2
    tc = np.clip(t, 0.0, 1.0)
    cx = a[0] + tc * ab[0]
    cy = a[1] + tc * ab[1]
    cz = a[2] + tc * ab[2]
    dist = np.sqrt((px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2)
    return t, cx, cy, cz, dist


def build_adjacency(num_verts, faces):
    """Build edge index arrays for fast vectorized graph-Laplacian smoothing."""
    neighbors = [set() for _ in range(num_verts)]
    for f0, f1, f2 in faces:
        neighbors[f0].add(f1); neighbors[f0].add(f2)
        neighbors[f1].add(f0); neighbors[f1].add(f2)
        neighbors[f2].add(f0); neighbors[f2].add(f1)
    src = []
    dst = []
    deg = np.zeros(num_verts, dtype=np.float32)
    for i, nb in enumerate(neighbors):
        deg[i] = max(1, len(nb))
        for j in nb:
            src.append(i)
            dst.append(j)
    return np.array(src, dtype=np.int32), np.array(dst, dtype=np.int32), deg


def laplacian_smooth_array(arr, src, dst, deg, iters=2, lam=0.5, mask=None):
    """Vectorized graph-Laplacian smoothing of a 1D or 2D per-vertex float array."""
    out = arr.astype(np.float32).copy()
    is_1d = out.ndim == 1
    for _ in range(iters):
        acc = np.zeros_like(out)
        np.add.at(acc, src, out[dst])
        avg = acc / (deg if is_1d else deg[:, None])
        if mask is None:
            out = out * (1.0 - lam) + avg * lam
        else:
            w = mask if is_1d else mask[:, None]
            out = out + (avg - out) * (lam * w)
    return out


def compute_smooth_normals(pos, faces):
    """Area-weighted smooth outward normals in Three.js Y-up space."""
    v0 = pos[faces[:, 0]]
    v1 = pos[faces[:, 1]]
    v2 = pos[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    vn = np.zeros_like(pos, dtype=np.float64)
    np.add.at(vn, faces[:, 0], fn)
    np.add.at(vn, faces[:, 1], fn)
    np.add.at(vn, faces[:, 2], fn)
    lens = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = vn / np.maximum(1e-8, lens)
    return vn.astype(np.float32)


def compute_shorts_mask(pos):
    """
    Sleek athletic compression boxer-brief shorts (matches the reference proportions):
    - Crisp athletic waistband at Y=+0.148 (subtle sporty front dip to +0.138).
    - Tailored compression trunks ending cleanly right below the gluteal fold / upper
      thigh (Y=-0.162 in back, rising subtly to Y=-0.138 on outer-front hip), exposing
      85% of the sculpted quadriceps, hamstrings, and adductors on bare alabaster skin!
    - Note: the exact same algebraic curves are also evaluated per-fragment in Three.js
      GLSL so the fabric seam is infinitely crisp at every screen resolution.
    """
    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]
    ax = np.abs(x)

    not_arm = smoothstep(0.285, 0.255, ax)
    front_factor = smoothstep(-0.04, 0.08, z)
    waist_y = 0.148 - 0.010 * front_factor * np.exp(-((ax / 0.14) ** 2))
    below_waist = smoothstep(waist_y + 0.006, waist_y - 0.006, y)

    # Athletic boxer-brief leg line: covers glutes cleanly down to gluteal fold (-0.162),
    # rises subtly on anterior outer thigh (-0.136) for heroic quad visibility!
    hem_y = -0.162 + 0.012 * front_factor + 0.016 * smoothstep(0.08, 0.21, ax) * front_factor
    above_hem = smoothstep(hem_y - 0.006, hem_y + 0.006, y)

    return np.clip(not_arm * below_waist * above_hem, 0.0, 1.0).astype(np.float32)


def unfold_mid_thigh_cuff(pos, src, dst, deg):
    """
    The source mesh has an inwardly tucked shorts cuff fold at Y in [-0.270, -0.232]
    (radius drops from ~0.10 down to 0.025 inside the tuck).
    Unfold it cleanly BEFORE subdivision by building smooth polar leg-envelope profiles
    directly above (Y in [-0.222, -0.198]) and below (Y in [-0.298, -0.272]) the cuff
    for each leg, projecting tucked cuff vertices onto the smooth interpolated thigh
    surface, and relaxing with 5 gentle Laplacian passes.
    """
    p = pos.astype(np.float32).copy()
    n_bins = 48
    angles = np.linspace(-math.pi, math.pi, n_bins, endpoint=False)

    for sign in (-1.0, 1.0):
        leg_side = (p[:, 0] * sign > 0.012) & (np.abs(p[:, 0]) < 0.275)
        lo_m = leg_side & (p[:, 1] >= -0.302) & (p[:, 1] <= -0.272)
        hi_m = leg_side & (p[:, 1] >= -0.224) & (p[:, 1] <= -0.196)
        if not lo_m.any() or not hi_m.any():
            continue

        cx_lo, cz_lo = float(p[lo_m, 0].mean()), float(p[lo_m, 2].mean())
        cx_hi, cz_hi = float(p[hi_m, 0].mean()), float(p[hi_m, 2].mean())

        def polar_profile(mask, cx, cz):
            dx = p[mask, 0] - cx
            dz = p[mask, 2] - cz
            th = np.arctan2(dz, dx)
            rr = np.hypot(dx, dz)
            prof = np.zeros(n_bins, dtype=np.float32)
            for bi, a0 in enumerate(angles):
                da = np.abs(((th - a0 + math.pi) % (2 * math.pi)) - math.pi)
                w = np.exp(-0.5 * (da / 0.28) ** 2)
                prof[bi] = float((rr * w).sum() / np.maximum(1e-6, w.sum()))
            # Periodic circular smooth for silky cross-section
            prof = 0.25 * np.roll(prof, -1) + 0.50 * prof + 0.25 * np.roll(prof, 1)
            return prof

        r_lo = polar_profile(lo_m, cx_lo, cz_lo)
        r_hi = polar_profile(hi_m, cx_hi, cz_hi)

        # Unfold all vertices in the cuff zone Y in [-0.274, -0.222]
        cuff_m = leg_side & (p[:, 1] >= -0.274) & (p[:, 1] <= -0.222)
        idxs = np.where(cuff_m)[0]
        for vi in idxs:
            y = float(p[vi, 1])
            t = (y - (-0.274)) / ((-0.222) - (-0.274))
            t = max(0.0, min(1.0, t))
            # Smooth feather at ends of band so transition into original thigh is invisible
            blend = math.sin(math.pi * t) ** 0.45
            cx = cx_lo + (cx_hi - cx_lo) * t
            cz = cz_lo + (cz_hi - cz_lo) * t
            dx = float(p[vi, 0]) - cx
            dz = float(p[vi, 2]) - cz
            th = math.atan2(dz, dx)
            # Sample periodic polar profile linearly
            u = ((th + math.pi) / (2.0 * math.pi)) * n_bins
            i0 = int(math.floor(u)) % n_bins
            i1 = (i0 + 1) % n_bins
            frac = u - math.floor(u)
            rl = r_lo[i0] * (1.0 - frac) + r_lo[i1] * frac
            rh = r_hi[i0] * (1.0 - frac) + r_hi[i1] * frac
            target_r = rl + (rh - rl) * t
            cur_r = math.hypot(dx, dz)
            if cur_r < 1e-5:
                continue
            new_r = cur_r + (target_r - cur_r) * blend
            p[vi, 0] = cx + (dx / cur_r) * new_r
            p[vi, 2] = cz + (dz / cur_r) * new_r

    band = (
        smoothstep(-0.290, -0.268, p[:, 1])
        * smoothstep(-0.206, -0.228, p[:, 1])
        * smoothstep(0.275, 0.240, np.abs(p[:, 0]))
    )
    p = laplacian_smooth_array(p, src, dst, deg, iters=6, lam=0.45, mask=band)
    return p


def remove_old_shorts_hem_ridge(pos, src, dst, deg):
    """Gentle post-subdiv polish pass over the unfolded mid-thigh transition."""
    p = pos.astype(np.float32).copy()
    band = (
        smoothstep(-0.290, -0.266, p[:, 1])
        * smoothstep(-0.208, -0.232, p[:, 1])
        * smoothstep(0.275, 0.240, np.abs(p[:, 0]))
    )
    p = laplacian_smooth_array(p, src, dst, deg, iters=5, lam=0.40, mask=band)
    return p


def apply_sculptural_enhancement(pos, faces, src, dst, deg):
    """
    Apply tasteful, smooth, left-right symmetric athletic sculptural relief:
    - Erases old mid-thigh shorts hem step completely.
    - Sculpts gallery-grade posterior anatomy (traps hood, scapular/rhomboid contour,
      sweeping V-taper lats, spinal furrow + twin erector spinae, rear deltoid cap,
      triceps horseshoe, gluteal fold, hamstring sweep, twin gastrocnemius calves).
    - Adds subtle anterior polish (deltopectoral groove, clavicle ridge, quad teardrop
      & rectus femoris sweep, crisp compression-brief waistband).
    - Keeps the faceless mannequin head 100% smooth & untouched.
    """
    p = remove_old_shorts_hem_ridge(pos, src, dst, deg)

    normals = compute_smooth_normals(p, faces)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    nx, ny, nz = normals[:, 0], normals[:, 1], normals[:, 2]

    disp = np.zeros(len(p), dtype=np.float32)

    torso_x_limit = np.where(y < 0.39, 0.205, 0.225 + 0.03 * smoothstep(0.39, 0.56, y))
    is_torso = smoothstep(torso_x_limit + 0.03, torso_x_limit - 0.02, ax)
    is_back = smoothstep(0.02, -0.05, z) * smoothstep(0.15, -0.25, nz)
    is_front = smoothstep(-0.02, 0.05, z) * smoothstep(-0.15, 0.25, nz)

    # ── POSTERIOR SCULPTING ──
    # Central spinal furrow + twin Erector Spinae columns
    spine_groove = (
        is_torso
        * is_back
        * smoothstep(0.145, 0.195, y)
        * smoothstep(0.67, 0.60, y)
        * gauss(ax, 0.0, 0.019)
    )
    disp -= 0.0072 * spine_groove

    erectors = (
        is_torso
        * is_back
        * smoothstep(0.15, 0.21, y)
        * smoothstep(0.47, 0.38, y)
        * gauss(ax, 0.044, 0.022)
    )
    disp += 0.0062 * erectors

    # Trapezius upper hood & mid-trap diamond
    trap_width = 0.022 + 0.142 * smoothstep(0.44, 0.64, y)
    trap_hood = (
        is_back
        * smoothstep(0.44, 0.50, y)
        * smoothstep(0.71, 0.65, y)
        * smoothstep(trap_width + 0.03, trap_width - 0.02, ax)
        * smoothstep(0.008, 0.028, ax)
    )
    disp += 0.0056 * trap_hood
    trap_border = (
        is_torso
        * is_back
        * smoothstep(0.43, 0.59, y)
        * gauss(ax - trap_width, 0.0, 0.016)
    )
    disp -= 0.0028 * trap_border

    # Scapular / Infraspinatus / Rhomboid upper-back mounds
    scapula = is_torso * is_back * gauss(y, 0.515, 0.062) * gauss(ax, 0.125, 0.042)
    disp += 0.0068 * scapula

    # Sweeping V-taper Latissimus Dorsi wings
    lat_center_x = 0.105 + 0.065 * smoothstep(0.25, 0.45, y)
    lats = (
        is_torso
        * smoothstep(0.04, -0.04, z)
        * smoothstep(0.22, 0.30, y)
        * smoothstep(0.49, 0.42, y)
        * gauss(ax, lat_center_x, 0.046)
    )
    disp += 0.0065 * lats

    # Posterior deltoid cap + deltoid-scapula separation groove
    rear_delt_groove = is_back * gauss(y, 0.52, 0.075) * gauss(ax, 0.205, 0.016)
    disp -= 0.0044 * rear_delt_groove
    rear_delt_cap = smoothstep(0.02, -0.05, z) * gauss(y, 0.525, 0.062) * gauss(ax, 0.255, 0.036)
    disp += 0.0052 * rear_delt_cap

    # Upper-arm Triceps horseshoe & Biceps peak
    p_sh = np.array([0.235, 0.545, -0.045], dtype=np.float32)
    p_el = np.array([0.388, 0.235, -0.062], dtype=np.float32)
    t_ua, cx_ua, cy_ua, cz_ua, d_ua = project_segment(ax, y, z, p_sh, p_el)
    on_ua = (
        smoothstep(0.22, 0.34, t_ua)
        * smoothstep(0.96, 0.84, t_ua)
        * smoothstep(0.105, 0.075, d_ua)
        * smoothstep(0.205, 0.235, ax)
    )
    is_arm_back = smoothstep(0.005, -0.025, z - cz_ua) * smoothstep(0.15, -0.25, nz)
    is_arm_front = smoothstep(-0.005, 0.025, z - cz_ua) * smoothstep(-0.15, 0.25, nz)
    disp += 0.0052 * on_ua * is_arm_back * gauss(t_ua, 0.52, 0.22)
    disp -= 0.0026 * on_ua * is_arm_back * gauss(t_ua, 0.72, 0.14) * gauss(ax - cx_ua, 0.0, 0.018)
    disp += 0.0036 * on_ua * is_arm_front * gauss(t_ua, 0.58, 0.20)

    # Glutes fullness + crisp natural gluteal fold
    glute_fold = (
        is_back
        * smoothstep(0.24, 0.19, ax)
        * smoothstep(0.015, 0.055, ax)
        * gauss(y, -0.152, 0.015)
    )
    disp -= 0.0044 * glute_fold
    glute_mound = is_back * gauss(y, -0.022, 0.075) * gauss(ax, 0.115, 0.058)
    disp += 0.0040 * glute_mound

    # Posterior Hamstring sweep (Y: -0.43 .. -0.16)
    leg_mid_x = 0.125 + 0.020 * smoothstep(-0.20, -0.45, y)
    ham_zone = (
        is_back
        * smoothstep(0.25, 0.21, ax)
        * smoothstep(-0.44, -0.37, y)
        * smoothstep(-0.155, -0.21, y)
    )
    disp += 0.0044 * ham_zone * (gauss(ax, leg_mid_x - 0.026, 0.024) + gauss(ax, leg_mid_x + 0.028, 0.026))
    disp -= 0.0020 * ham_zone * gauss(ax, leg_mid_x, 0.014)

    # Twin Gastrocnemius calf heads (Y: -0.75 .. -0.50)
    calf_mid_x = 0.168 + 0.008 * smoothstep(-0.55, -0.75, y)
    calf_back = (
        smoothstep(-0.04, -0.08, z)
        * smoothstep(0.10, -0.25, nz)
        * smoothstep(-0.77, -0.68, y)
        * smoothstep(-0.49, -0.55, y)
    )
    disp += 0.0062 * calf_back * (gauss(ax, calf_mid_x - 0.026, 0.020) + gauss(ax, calf_mid_x + 0.028, 0.022))
    disp -= 0.0028 * calf_back * gauss(ax, calf_mid_x, 0.013) * gauss(y, -0.625, 0.065)

    # ── ANTERIOR SUBTLE CRISPNESS ──
    # Deltopectoral separation groove (frames glowing shoulders cleanly against chest!)
    dp_x = 0.168 + 0.036 * np.clip((0.60 - y) / 0.20, 0.0, 1.0)
    dp_groove = (
        is_front
        * smoothstep(0.39, 0.44, y)
        * smoothstep(0.62, 0.58, y)
        * gauss(ax - dp_x, 0.0, 0.014)
    )
    disp -= 0.0042 * dp_groove

    # Subtle Clavicle ridge
    clavicle = (
        is_front
        * gauss(y, 0.622 - 0.045 * ax, 0.013)
        * smoothstep(0.025, 0.055, ax)
        * smoothstep(0.20, 0.15, ax)
    )
    disp += 0.0028 * clavicle

    # Quadriceps sweep (Vastus Medialis teardrop + Rectus Femoris + Vastus Lateralis)
    quad_zone = (
        is_front
        * smoothstep(0.25, 0.21, ax)
        * smoothstep(-0.435, -0.365, y)
        * smoothstep(-0.10, -0.17, y)
    )
    vmo = quad_zone * gauss(y, -0.365, 0.044) * gauss(ax, 0.100, 0.024)
    rf = quad_zone * gauss(y, -0.265, 0.090) * gauss(ax, 0.132, 0.027)
    vl = quad_zone * gauss(y, -0.255, 0.095) * gauss(ax, 0.188, 0.029)
    disp += 0.0044 * vmo + 0.0038 * rf + 0.0042 * vl

    # Tailored compression shorts subtle fabric thickness (1.6mm)
    shorts = compute_shorts_mask(p)
    disp += 0.0016 * shorts

    # Keep head/face (Y > +0.71) and feet 100% untouched
    safe_mask = smoothstep(0.73, 0.69, y) * smoothstep(-0.88, -0.83, y)
    disp *= safe_mask

    p = p + normals * disp[:, None]
    p = laplacian_smooth_array(p, src, dst, deg, iters=1, lam=0.32, mask=safe_mask * 0.50)
    return p


def bake_raytraced_ao(pos, faces, normals, src, dst, deg, num_rays=64):
    """Bake 64-ray studio BVH Ambient Occlusion per vertex (soft Cycles crevices at 0 runtime cost)."""
    verts_list = [mathutils.Vector((float(v[0]), float(v[1]), float(v[2]))) for v in pos]
    polys_list = [(int(f[0]), int(f[1]), int(f[2])) for f in faces]
    bvh = BVHTree.FromPolygons(verts_list, polys_list, all_triangles=True)

    golden = math.pi * (3.0 - math.sqrt(5.0))
    hemi_dirs = []
    for i in range(num_rays):
        u = (i + 0.5) / num_rays
        r = math.sqrt(u)
        theta = golden * i
        hemi_dirs.append((r * math.cos(theta), r * math.sin(theta), math.sqrt(max(0.0, 1.0 - u))))

    ao = np.ones(len(pos), dtype=np.float32)
    eps = 0.0022
    near_dist = 0.17
    far_dist = 0.44

    for vi in range(len(pos)):
        n = mathutils.Vector((float(normals[vi, 0]), float(normals[vi, 1]), float(normals[vi, 2])))
        if n.length_squared < 1e-8:
            continue
        n.normalize()
        ref = mathutils.Vector((0.0, 1.0, 0.0)) if abs(n.y) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
        t1 = ref.cross(n).normalized()
        t2 = n.cross(t1).normalized()

        origin = verts_list[vi] + n * eps
        occ = 0.0
        for hx, hy, hz in hemi_dirs:
            d = t1 * hx + t2 * hy + n * hz
            hit = bvh.ray_cast(origin, d, far_dist)
            if hit[0] is not None:
                dist = hit[3]
                if dist < near_dist:
                    occ += 0.96 - 0.36 * (dist / near_dist)
                else:
                    occ += 0.60 * (1.0 - (dist - near_dist) / (far_dist - near_dist))
        raw_ao = 1.0 - (occ / num_rays)
        ao[vi] = 0.32 + 0.68 * (max(0.0, min(1.0, raw_ao)) ** 0.88)

    ao = laplacian_smooth_array(ao, src, dst, deg, iters=1, lam=0.35)
    return np.clip(ao, 0.28, 1.0).astype(np.float32)


def compute_muscle_weights(pos, normals, src, dst, deg):
    """
    Compute anatomically accurate, left-right symmetric per-vertex weights for all
    13 GainZone ActivityGroupIds with clean non-overlapping core domains and silky
    studio-feathered borders.
    """
    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]
    ax = np.abs(x)
    nx, ny, nz = normals[:, 0], normals[:, 1], normals[:, 2]
    n_out = nx * np.where(x >= 0, 1.0, -1.0)

    n_verts = len(pos)
    weights = np.zeros((n_verts, len(MUSCLE_IDS)), dtype=np.float32)

    # ── Arm centerline projections (mirrored via ax = |X|) ──
    p_sh = np.array([0.235, 0.545, -0.045], dtype=np.float32)
    p_el = np.array([0.388, 0.235, -0.062], dtype=np.float32)
    p_wr = np.array([0.502, 0.052, +0.004], dtype=np.float32)

    t_ua, cx_ua, cy_ua, cz_ua, d_ua = project_segment(ax, y, z, p_sh, p_el)
    t_fa, cx_fa, cy_fa, cz_fa, d_fa = project_segment(ax, y, z, p_el, p_wr)

    dp_front_x = 0.165 + 0.040 * np.clip((0.61 - y) / 0.21, 0.0, 1.0)
    dp_back_x = 0.178 + 0.028 * np.clip((0.625 - y) / 0.21, 0.0, 1.0)
    z_front_mix = smoothstep(-0.04, 0.04, z)
    sh_seam_x = dp_back_x * (1.0 - z_front_mix) + dp_front_x * z_front_mix

    is_detached_arm = (y < 0.39) & (ax > 0.218)
    is_shoulder_arm = (y >= 0.39) & (y <= 0.668) & (ax > sh_seam_x)
    is_arm = is_detached_arm | is_shoulder_arm

    # ── Leg centerline (non-arm, Y < +0.05) ──
    leg_mid_x = np.interp(
        y,
        [-0.90, -0.75, -0.60, -0.45, -0.30, -0.15, 0.00],
        [0.190, 0.177, 0.172, 0.145, 0.128, 0.118, 0.120],
    )
    leg_mid_z = np.interp(
        y,
        [-0.90, -0.75, -0.60, -0.45, -0.30, -0.15, 0.00],
        [-0.045, -0.068, -0.070, -0.028, -0.003, 0.002, -0.005],
    )

    # ── 1. SHOULDERS (Deltoids — iconic glowing teardrop cap matching reference!) ──
    delt_lat_bonus = 0.12 * smoothstep(0.10, 0.85, n_out)
    delt_max_t = 0.33 + delt_lat_bonus
    delt_mask = (
        is_arm
        & (y >= 0.375)
        & (y <= 0.668)
        & (t_ua <= delt_max_t)
        & (ax > sh_seam_x)
    )
    w_shoulders = np.where(delt_mask, 1.0, 0.0).astype(np.float32)
    w_shoulders *= smoothstep(sh_seam_x - 0.006, sh_seam_x + 0.015, ax)
    w_shoulders *= smoothstep(delt_max_t + 0.035, delt_max_t - 0.045, t_ua)
    weights[:, MUSCLE_INDEX["shoulders"] - 1] = w_shoulders

    # ── 2. BICEPS & 3. TRICEPS (Upper arm cleanly from deltoid V to elbow) ──
    ua_zone = (
        is_arm
        & (~delt_mask)
        & (t_ua >= 0.25)
        & (t_ua <= 1.02)
        & (y >= 0.228)
        & (y <= 0.46)
    )
    dz_ua = z - cz_ua
    biceps_side = (dz_ua > -0.005) & (nz > -0.20)
    triceps_side = ~biceps_side

    w_biceps = np.where(ua_zone & biceps_side, 1.0, 0.0).astype(np.float32)
    w_biceps *= smoothstep(1.03, 0.92, t_ua) * smoothstep(0.24, 0.34, t_ua)
    weights[:, MUSCLE_INDEX["biceps"] - 1] = w_biceps

    w_triceps = np.where(ua_zone & triceps_side, 1.0, 0.0).astype(np.float32)
    w_triceps *= smoothstep(1.04, 0.93, t_ua) * smoothstep(0.24, 0.34, t_ua)
    weights[:, MUSCLE_INDEX["triceps"] - 1] = w_triceps

    # ── 4. FOREARMS (Cleanly meeting elbow/brachioradialis down to wrist — hands neutral!) ──
    fa_zone = (
        is_detached_arm
        & (~ua_zone)
        & (t_fa >= -0.06)
        & (t_fa <= 0.92)
        & (y >= 0.065)
        & (y <= 0.260)
        & (d_fa < 0.098)
    )
    w_forearms = np.where(fa_zone, 1.0, 0.0).astype(np.float32)
    w_forearms *= smoothstep(-0.07, 0.04, t_fa) * smoothstep(0.94, 0.83, t_fa)
    weights[:, MUSCLE_INDEX["forearms"] - 1] = w_forearms

    # ── 5. TRAPS (Upper collar framing neck from front + classic kite/diamond on upper back) ──
    trap_front_collar = (
        (~is_arm)
        & (y >= 0.605)
        & (y <= 0.718)
        & (ax >= 0.046)
        & (ax <= sh_seam_x + 0.010)
        & (z <= 0.036)
        & (ny > 0.16)
    )
    trap_back_width = 0.014 + 0.175 * np.clip((y - 0.448) / 0.185, 0.0, 1.0)
    trap_back_diamond = (
        (~is_arm)
        & (y >= 0.452)
        & (y <= 0.720)
        & (z < -0.010)
        & (nz < 0.12)
        & (ax <= trap_back_width)
    )
    trap_mask = (trap_front_collar | trap_back_diamond) & (y <= 0.718)
    w_traps = np.where(trap_mask, 1.0, 0.0).astype(np.float32)
    w_traps *= smoothstep(0.726, 0.696, y)
    weights[:, MUSCLE_INDEX["traps"] - 1] = w_traps

    # ── 6. CHEST (Full sculptural Pectoralis Major — upper, mid, lower fibers) ──
    pec_bottom = 0.400 + 0.018 * (ax / 0.19) ** 2
    pec_top = 0.624 - 0.068 * ax
    chest_mask = (
        (~is_arm)
        & (~trap_mask)
        & (y >= pec_bottom)
        & (y <= pec_top)
        & (z > 0.010)
        & (nz > 0.05)
        & (ax <= dp_front_x)
    )
    w_chest = np.where(chest_mask, 1.0, 0.0).astype(np.float32)
    w_chest *= smoothstep(pec_bottom - 0.008, pec_bottom + 0.012, y)
    w_chest *= smoothstep(pec_top + 0.010, pec_top - 0.014, y)
    w_chest *= smoothstep(dp_front_x + 0.006, dp_front_x - 0.012, ax)
    weights[:, MUSCLE_INDEX["chest"] - 1] = w_chest

    # ── 7. ABS (Rectus Abdominis 6-pack + External Obliques down to waistband) ──
    abs_top = np.where(ax < 0.12, pec_bottom, pec_bottom - 0.042 * smoothstep(0.12, 0.18, ax))
    abs_waist = 0.146 - 0.010 * np.exp(-((ax / 0.14) ** 2))
    abs_z_cut = -0.026 + 0.030 * smoothstep(0.32, 0.40, y)
    abs_mask = (
        (~is_arm)
        & (~chest_mask)
        & (y >= abs_waist)
        & (y < abs_top)
        & (z > abs_z_cut)
        & (nz > -0.22)
    )
    w_abs = np.where(abs_mask, 1.0, 0.0).astype(np.float32)
    w_abs *= smoothstep(abs_waist - 0.006, abs_waist + 0.012, y)
    w_abs *= smoothstep(abs_top + 0.008, abs_top - 0.012, y)
    weights[:, MUSCLE_INDEX["abs"] - 1] = w_abs

    # ── 8. BACK (Lats · Rhomboids / Mid-Back · Erector Spinae / Lower Back) ──
    back_mask = (
        (~is_arm)
        & (~trap_mask)
        & (~chest_mask)
        & (~abs_mask)
        & (y >= 0.148)
        & (y <= 0.615)
        & (z <= 0.022)
        & (nz <= 0.22)
    )
    w_back = np.where(back_mask, 1.0, 0.0).astype(np.float32)
    w_back *= smoothstep(0.140, 0.162, y)
    weights[:, MUSCLE_INDEX["back"] - 1] = w_back

    # ── 9. GLUTES (Gluteus Maximus + Gluteus Medius, cleanly inside shorts posterior) ──
    glute_back = (
        (~is_arm)
        & (y >= -0.158)
        & (y <= 0.146)
        & (z < -0.008)
        & (nz < 0.14)
    )
    glute_medius = (
        (~is_arm)
        & (y >= 0.005)
        & (y <= 0.142)
        & (ax > 0.148)
        & (z < 0.028)
        & (nz < 0.24)
    )
    glute_mask = glute_back | glute_medius
    w_glutes = np.where(glute_mask, 1.0, 0.0).astype(np.float32)
    w_glutes *= smoothstep(-0.166, -0.142, y) * smoothstep(0.154, 0.132, y)
    weights[:, MUSCLE_INDEX["glutes"] - 1] = w_glutes

    # ── 10. ADDUCTORS (Clean inner-thigh adductor strip facing the midline — zero steal from VMO/quads!) ──
    add_mask = (
        (~is_arm)
        & (~glute_mask)
        & (y >= -0.345)
        & (y <= -0.115)
        & (ax < leg_mid_x - 0.032)
        & (n_out < -0.48)
    )
    w_add = np.where(add_mask, 1.0, 0.0).astype(np.float32)
    w_add *= smoothstep(-0.358, -0.320, y) * smoothstep(-0.105, -0.138, y)
    weights[:, MUSCLE_INDEX["adductors"] - 1] = w_add

    # ── 11. QUADS (Full anterior + outer lateral thigh — exposed cleanly below compression briefs!) ──
    quad_bottom = -0.422 - 0.014 * smoothstep(0.135, 0.085, ax)
    quad_top = -0.045
    quad_front_or_lat = z > (leg_mid_z - 0.032)
    quad_mask = (
        (~is_arm)
        & (~glute_mask)
        & (~add_mask)
        & (y >= quad_bottom)
        & (y <= quad_top)
        & quad_front_or_lat
    )
    w_quads = np.where(quad_mask, 1.0, 0.0).astype(np.float32)
    w_quads *= smoothstep(quad_bottom - 0.010, quad_bottom + 0.015, y)
    w_quads *= smoothstep(quad_top + 0.012, quad_top - 0.022, y)
    weights[:, MUSCLE_INDEX["quads"] - 1] = w_quads

    # ── 12. HAMSTRINGS (Full posterior thigh right below gluteal fold down to back of knee!) ──
    ham_mask = (
        (~is_arm)
        & (~glute_mask)
        & (~add_mask)
        & (~quad_mask)
        & (y >= -0.445)
        & (y < -0.145)
    )
    w_hams = np.where(ham_mask, 1.0, 0.0).astype(np.float32)
    w_hams *= smoothstep(-0.455, -0.425, y) * smoothstep(-0.140, -0.168, y)
    weights[:, MUSCLE_INDEX["hamstrings"] - 1] = w_hams

    # ── 13. CALVES (Full Gastrocnemius + Soleus — only narrow bony front tibial shin excluded!) ──
    narrow_front_shin = (
        (z > leg_mid_z + 0.028)
        & (nz > 0.42)
        & (ax > leg_mid_x - 0.040)
        & (ax < leg_mid_x + 0.036)
    )
    calf_mask = (
        (~is_arm)
        & (y >= -0.825)
        & (y <= -0.488)
        & (~narrow_front_shin)
    )
    w_calves = np.where(calf_mask, 1.0, 0.0).astype(np.float32)
    w_calves *= smoothstep(-0.838, -0.795, y) * smoothstep(-0.478, -0.515, y)
    weights[:, MUSCLE_INDEX["calves"] - 1] = w_calves

    # ── Soft Studio Feathering (2 gentle Laplacian passes) ──
    weights = laplacian_smooth_array(weights, src, dst, deg, iters=2, lam=0.42)

    # Strictly preserve neutral zones (head, hands, ankles/feet)
    neutral_lock = (
        (y > 0.728)
        | (y < -0.855)
        | (is_detached_arm & (t_fa > 0.94))
    )
    weights[neutral_lock, :] = 0.0
    weights[weights < 0.04] = 0.0

    wsum = weights.sum(axis=1, keepdims=True)
    weights = np.where(wsum > 1.0, weights / np.maximum(1e-6, wsum), weights)

    # Extract top-2 muscles per vertex (m0, w0, m1, w1) + anatomical centroids
    m0 = np.zeros(n_verts, dtype=np.uint8)
    w0 = np.zeros(n_verts, dtype=np.float32)
    m1 = np.zeros(n_verts, dtype=np.uint8)
    w1 = np.zeros(n_verts, dtype=np.float32)

    order = np.argsort(-weights, axis=1)
    best0 = order[:, 0]
    best1 = order[:, 1]
    val0 = weights[np.arange(n_verts), best0]
    val1 = weights[np.arange(n_verts), best1]

    has0 = val0 >= 0.05
    has1 = val1 >= 0.05
    m0[has0] = (best0[has0] + 1).astype(np.uint8)
    w0[has0] = val0[has0]
    m1[has1] = (best1[has1] + 1).astype(np.uint8)
    w1[has1] = val1[has1]

    centroids = []
    for i, name in enumerate(MUSCLE_IDS):
        wi = weights[:, i]
        mask = wi > 0.35
        if mask.any():
            c = (pos[mask] * wi[mask, None]).sum(axis=0) / wi[mask].sum()
        else:
            c = np.zeros(3)
        centroids.append((float(c[0]), float(c[1]), float(c[2])))
        print(f"  Muscle {i+1:2d} {name:12s}: {int((wi > 0.35).sum()):5d} core verts, {int((wi > 0.05).sum()):5d} total verts")

    return weights, m0, w0, m1, w1, centroids


def pack_gzm2(pos, normals, faces, shorts, ao, m0, w0, m1, w1, centroids, out_json_path):
    """Pack single seamless mannequin mesh into compact GZM2 binary base64 JSON."""
    vcount = len(pos)
    icount = len(faces) * 3
    assert vcount < 65535, f"Vertex count {vcount} exceeds uint16 limit"

    bmin = pos.min(axis=0).astype(np.float32)
    bmax = pos.max(axis=0).astype(np.float32)
    span = np.maximum(1e-6, bmax - bmin)

    buf = bytearray()
    buf.extend(b"GZM2")
    buf.extend(struct.pack("<IIBB", vcount, icount, len(MUSCLE_IDS), 0))
    buf.extend(struct.pack("<6f", float(bmin[0]), float(bmin[1]), float(bmin[2]), float(bmax[0]), float(bmax[1]), float(bmax[2])))

    for name, c in zip(MUSCLE_IDS, centroids):
        nb = name.encode("ascii")
        buf.append(len(nb))
        buf.extend(nb)
        buf.extend(struct.pack("<3f", c[0], c[1], c[2]))

    qpos = np.clip(np.round((pos - bmin) / span * 65535.0), 0, 65535).astype("<u2")
    buf.extend(qpos.tobytes())

    qnorm = np.clip(np.round(normals * 127.0), -127, 127).astype("i1")
    buf.extend(qnorm.tobytes())

    q_shorts = np.clip(np.round(shorts * 255.0), 0, 255).astype("u1")
    q_ao = np.clip(np.round(ao * 255.0), 0, 255).astype("u1")
    q_w0 = np.clip(np.round(w0 * 255.0), 0, 255).astype("u1")
    q_w1 = np.clip(np.round(w1 * 255.0), 0, 255).astype("u1")

    buf.extend(q_shorts.tobytes())
    buf.extend(q_ao.tobytes())
    buf.extend(m0.astype("u1").tobytes())
    buf.extend(q_w0.tobytes())
    buf.extend(m1.astype("u1").tobytes())
    buf.extend(q_w1.tobytes())

    qidx = faces.astype("<u2")
    buf.extend(qidx.tobytes())

    b64 = base64.b64encode(bytes(buf)).decode("ascii")
    payload = {
        "format": "GZM2",
        "license": "CC0-1.0",
        "source": "Mint Free 3D Models — Athletic Male Base Mesh (CC0 1.0 Public Domain), sculpted and segmented for GainZone",
        "vertCount": int(vcount),
        "triCount": int(len(faces)),
        "muscleGroups": MUSCLE_IDS,
        "byteLength": len(buf),
        "data": b64,
    }

    os.makedirs(os.path.dirname(out_json_path), exist_ok=True)
    with open(out_json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    json_size = os.path.getsize(out_json_path)
    print(f"Wrote {out_json_path}: {vcount} verts, {len(faces)} tris, binary={len(buf)/1024:.1f} KB, JSON={json_size/1024:.1f} KB")


def render_verification_previews(pos, faces, shorts, ao, weights, render_dir):
    """Render studio verification previews in Cycles with crisp analytical shorts shader."""
    os.makedirs(render_dir, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 28
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 540
    scene.render.resolution_y = 820
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.015, 0.016, 0.020, 1.0)
    bg.inputs[1].default_value = 0.7

    bverts = [(float(v[0]), float(-v[2]), float(v[1])) for v in pos]
    bfaces = [(int(f[0]), int(f[1]), int(f[2])) for f in faces]

    mesh = bpy.data.meshes.new("MannequinVerify")
    mesh.from_pydata(bverts, [], bfaces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new("MannequinVerify", mesh)
    scene.collection.objects.link(obj)

    def add_light(name, ltype, loc, rot, energy, color, size=2.0):
        ldata = bpy.data.lights.new(name, type=ltype)
        ldata.energy = energy
        ldata.color = color
        if ltype == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        scene.collection.objects.link(lobj)

    add_light("Key", "AREA", (2.2, -3.2, 2.4), (math.radians(55), 0, math.radians(34)), 195, (1.0, 0.98, 0.96), 2.5)
    add_light("Fill", "AREA", (-2.6, -2.0, 0.8), (math.radians(78), 0, math.radians(-50)), 80, (0.82, 0.90, 1.0), 3.0)
    add_light("RimL", "AREA", (-2.2, 2.8, 1.6), (math.radians(65), 0, math.radians(-145)), 240, (0.72, 0.84, 1.0), 2.0)
    add_light("RimR", "AREA", (2.2, 2.8, 1.6), (math.radians(65), 0, math.radians(145)), 200, (0.75, 0.86, 1.0), 2.0)
    add_light("BackKey", "AREA", (1.6, 3.4, 2.0), (math.radians(62), 0, math.radians(155)), 140, (0.98, 0.98, 1.0), 2.6)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 58
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def aim_camera(angle_deg, elev=0.06, dist=3.65):
        rad = math.radians(angle_deg)
        cam.location = (math.sin(rad) * dist, -math.cos(rad) * dist, elev + 0.08)
        direction = mathutils.Vector((0.0, 0.0, 0.02)) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    mat = bpy.data.materials.new("PreviewMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.40
    bsdf.inputs["Specular IOR Level"].default_value = 0.50

    col_attr = nt.nodes.new("ShaderNodeAttribute")
    col_attr.attribute_name = "Col"
    em_attr = nt.nodes.new("ShaderNodeAttribute")
    em_attr.attribute_name = "Em"

    nt.links.new(col_attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(em_attr.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mesh.materials.append(mat)

    vcol = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    vem = mesh.color_attributes.new(name="Em", type="FLOAT_COLOR", domain="POINT")

    def set_colors(rgb, em_rgb):
        rgba = np.ones((len(pos), 4), dtype=np.float32)
        rgba[:, :3] = np.clip(rgb, 0.0, 1.0)
        vcol.data.foreach_set("color", rgba.ravel())
        ergba = np.ones((len(pos), 4), dtype=np.float32)
        ergba[:, :3] = np.clip(em_rgb, 0.0, 2.0)
        vem.data.foreach_set("color", ergba.ravel())

    def shade_heatmap(intensities_dict, selected_id=None):
        skin = np.array([0.74, 0.77, 0.82], dtype=np.float32)
        sh_col = np.array([0.032, 0.036, 0.044], dtype=np.float32)
        # Rich vibrant linear Ember orange-vermilion (#FF5A2E in sRGB -> ~[1.0, 0.10, 0.028] linear!)
        ember = np.array([1.0, 0.105, 0.026], dtype=np.float32)
        ember_peak = np.array([1.0, 0.165, 0.038], dtype=np.float32)

        sh_crisp = smoothstep(0.42, 0.58, shorts)[:, None]
        base = skin * (1.0 - sh_crisp) + sh_col * sh_crisp
        base *= (0.30 + 0.70 * ao[:, None])

        rgb = base.copy()
        em = np.zeros_like(base)

        for idx, mname in enumerate(MUSCLE_IDS):
            inten = float(intensities_dict.get(mname, 0.0))
            is_sel = mname == selected_id
            if inten <= 0.001 and not is_sel:
                continue
            w = weights[:, idx][:, None]
            # Keep front compression shorts dark & clean (only glutes glow softly through shorts!)
            if mname == "glutes":
                sh_atten = 1.0 - sh_crisp * (0.28 if is_sel else 0.44)
            else:
                sh_atten = 1.0 - sh_crisp * 0.92
            eff = np.clip(w * sh_atten * (0.32 + 0.68 * inten if not is_sel else 0.96), 0.0, 1.0)
            mcol = ember * (1.0 - inten * 0.35) + ember_peak * (inten * 0.35)
            rgb = rgb * (1.0 - eff) + mcol * eff
            em_gain = (0.34 * (inten ** 1.25) + (0.26 if is_sel else 0.0))
            em += mcol * eff * em_gain

        return rgb, em

    # 1. Reference comparison: ONLY Shoulders lit in Ember (direct check vs IMG_7883.jpeg!)
    rgb, em = shade_heatmap({"shoulders": 1.0}, selected_id="shoulders")
    set_colors(rgb, em)
    aim_camera(0)
    scene.render.filepath = os.path.join(render_dir, "verify_shoulders_ref.png")
    bpy.ops.render.render(write_still=True)

    # 2. Front realistic weekly heat map
    demo_heat = {
        "chest": 0.92,
        "shoulders": 0.68,
        "abs": 0.52,
        "biceps": 0.38,
        "quads": 0.88,
        "adductors": 0.28,
        "forearms": 0.25,
        "back": 0.95,
        "traps": 0.54,
        "triceps": 0.74,
        "glutes": 0.68,
        "hamstrings": 0.82,
        "calves": 0.48,
    }
    rgb, em = shade_heatmap(demo_heat)
    set_colors(rgb, em)
    aim_camera(10)
    scene.render.filepath = os.path.join(render_dir, "verify_front_heat.png")
    bpy.ops.render.render(write_still=True)

    # 3. Back realistic weekly heat map
    aim_camera(180)
    scene.render.filepath = os.path.join(render_dir, "verify_back_heat.png")
    bpy.ops.render.render(write_still=True)

    # 4. Distinct 13-region debug map (front & back)
    palette = np.array([
        [0.95, 0.14, 0.10],  # chest - red
        [0.06, 0.38, 0.95],  # back - blue
        [1.00, 0.35, 0.02],  # shoulders - orange
        [0.08, 0.75, 0.28],  # biceps - green
        [0.58, 0.12, 0.92],  # triceps - purple
        [0.96, 0.72, 0.04],  # quads - yellow
        [0.04, 0.72, 0.78],  # hamstrings - cyan
        [0.92, 0.18, 0.55],  # glutes - pink
        [0.36, 0.86, 0.08],  # calves - lime
        [0.95, 0.34, 0.24],  # abs - coral
        [0.30, 0.30, 0.96],  # traps - indigo
        [0.10, 0.56, 0.46],  # forearms - teal
        [0.92, 0.48, 0.74],  # adductors - rose
    ], dtype=np.float32)

    dbg_rgb = np.full((len(pos), 3), 0.74, dtype=np.float32)
    for idx in range(len(MUSCLE_IDS)):
        w = weights[:, idx][:, None]
        dbg_rgb = dbg_rgb * (1.0 - w) + palette[idx] * w
    dbg_rgb *= (0.42 + 0.58 * ao[:, None])
    set_colors(dbg_rgb, np.zeros_like(dbg_rgb))

    aim_camera(0)
    scene.render.filepath = os.path.join(render_dir, "verify_regions_front.png")
    bpy.ops.render.render(write_still=True)

    aim_camera(180)
    scene.render.filepath = os.path.join(render_dir, "verify_regions_back.png")
    bpy.ops.render.render(write_still=True)

    print(f"Rendered 5 Cycles verification previews to {render_dir}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, help="Path to source mint_athletic.glb")
    ap.add_argument("--output", required=True, help="Output path for anatomyMesh.json (GZM2)")
    ap.add_argument("--render-dir", default="", help="Optional directory to render Cycles verification PNGs")
    ap.add_argument("--target-tris", type=int, default=26500, help="Target triangle count after symmetric simplify")
    args = ap.parse_args(argv)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=args.input)

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    assert len(mesh_objs) == 1, f"Expected 1 mesh object, got {len(mesh_objs)}"
    obj = mesh_objs[0]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    raw = np.array([list(v.co) for v in obj.data.vertices], dtype=np.float64)
    zmin, zmax = raw[:, 2].min(), raw[:, 2].max()
    scale = 2.0 / (zmax - zmin)
    zmid = 0.5 * (zmin + zmax)
    torso_mask = (raw[:, 2] > zmin + 0.45 * (zmax - zmin)) & (raw[:, 2] < zmin + 0.78 * (zmax - zmin))
    xmid = float(raw[torso_mask, 0].mean())
    ymid = float(raw[torso_mask, 1].mean())

    for v in obj.data.vertices:
        v.co.x = (v.co.x - xmid) * scale
        v.co.y = (v.co.y - ymid) * scale
        v.co.z = (v.co.z - zmid) * scale
    obj.data.update()

    # Unfold the original mesh's inwardly-tucked mid-thigh shorts cuff BEFORE subdivision
    base_pos = np.array([(v.co.x, v.co.z, -v.co.y) for v in obj.data.vertices], dtype=np.float32)
    base_faces = np.array([list(p.vertices) for p in obj.data.polygons], dtype=np.int32)
    b_src, b_dst, b_deg = build_adjacency(len(base_pos), base_faces)
    base_pos = unfold_mid_thigh_cuff(base_pos, b_src, b_dst, b_deg)
    for i, v in enumerate(obj.data.vertices):
        v.co.x = float(base_pos[i, 0])
        v.co.y = float(-base_pos[i, 2])
        v.co.z = float(base_pos[i, 1])
    obj.data.update()

    sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub.subdivision_type = "CATMULL_CLARK"
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    hi_pos = np.array([(v.co.x, v.co.z, -v.co.y) for v in obj.data.vertices], dtype=np.float32)
    hi_faces = np.array([list(p.vertices) for p in obj.data.polygons], dtype=np.int32)
    hi_src, hi_dst, hi_deg = build_adjacency(len(hi_pos), hi_faces)

    hi_pos = apply_sculptural_enhancement(hi_pos, hi_faces, hi_src, hi_dst, hi_deg)

    for i, v in enumerate(obj.data.vertices):
        v.co.x = float(hi_pos[i, 0])
        v.co.y = float(-hi_pos[i, 2])
        v.co.z = float(hi_pos[i, 1])
    obj.data.update()

    cur_tris = len(obj.data.polygons)
    if cur_tris > args.target_tris:
        dec = obj.modifiers.new(name="Decimate", type="DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = float(args.target_tris) / float(cur_tris)
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    pos = np.array([(v.co.x, v.co.z, -v.co.y) for v in obj.data.vertices], dtype=np.float32)
    faces = np.array([list(p.vertices) for p in obj.data.polygons], dtype=np.int32)
    print(f"Final symmetric mesh: {len(pos)} verts, {len(faces)} tris")

    ymin, ymax = float(pos[:, 1].min()), float(pos[:, 1].max())
    s2 = 2.0 / (ymax - ymin)
    ym2 = 0.5 * (ymin + ymax)
    pos[:, 0] *= s2
    pos[:, 1] = (pos[:, 1] - ym2) * s2
    pos[:, 2] *= s2

    src, dst, deg = build_adjacency(len(pos), faces)
    normals = compute_smooth_normals(pos, faces)

    print("Baking 64-ray studio BVH Ambient Occlusion per vertex...")
    ao = bake_raytraced_ao(pos, faces, normals, src, dst, deg, num_rays=64)
    print(f"AO range: min={ao.min():.3f}, mean={ao.mean():.3f}, max={ao.max():.3f}")

    shorts = compute_shorts_mask(pos)
    print(f"Shorts mask: {(shorts > 0.5).sum()} verts covered")

    print("Computing anatomically accurate 13-muscle-group weights...")
    weights, m0, w0, m1, w1, centroids = compute_muscle_weights(pos, normals, src, dst, deg)

    pack_gzm2(pos, normals, faces, shorts, ao, m0, w0, m1, w1, centroids, args.output)

    if args.render_dir:
        render_verification_previews(pos, faces, shorts, ao, weights, args.render_dir)


if __name__ == "__main__":
    main()
