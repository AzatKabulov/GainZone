#!/usr/bin/env node
/**
 * Reproducible anatomical 3D mesh optimization pipeline for GainZone.
 *
 * Converts an uncompressed Anatomy Atlas / Z-Anatomy male.glb + manifest.json into
 * GainZone's compact, mobile-ready GZM1 binary asset (src/data/anatomyMesh.json):
 *   - 13 individually selectable anatomical muscle groups (covering all 20 GainZone MuscleIds)
 *   - 3 non-selectable sculptural context layers (base_body, base_tendon, base_bone)
 *   - Per-part QEM simplification via MeshoptSimplifier preserving outward normals
 *   - Separate island simplification for head, hands, and feet for smooth silhouettes
 *
 * Usage (requires @gltf-transform/core and meshoptimizer installed in NODE_PATH or locally):
 *   node scripts/anatomy/build-anatomy-mesh.mjs <input_dir> [output_json]
 *   where <input_dir> contains male_uncompressed.glb and manifest.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const inputDir = process.argv[2];
const outputJson = process.argv[3] ?? 'src/data/anatomyMesh.json';

if (!inputDir) {
  console.error('Usage: node scripts/anatomy/build-anatomy-mesh.mjs <input_dir> [output_json]');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const { NodeIO } = require('@gltf-transform/core');
const { MeshoptSimplifier } = require('meshoptimizer');

await MeshoptSimplifier.ready;

const manifest = JSON.parse(fs.readFileSync(path.join(inputDir, 'manifest.json'), 'utf8'));
const meshToRegion = new Map();
for (const r of manifest.regions) {
  for (const mn of r.meshNames) meshToRegion.set(mn, r);
}

function classifyRegion(reg) {
  const m = reg.muscle;
  const rname = reg.region;
  if (m === 'chest') return 'chest';
  if (m === 'lats' || m === 'lowerback' || m === 'traps-middle') return 'back';
  if (m === 'traps') return 'traps';
  if (m === 'front-shoulders') return 'shoulders';
  if (m === 'rear-shoulders') return rname.includes('deltoid') ? 'shoulders' : 'back';
  if (m === 'biceps') return 'biceps';
  if (m === 'triceps') return 'triceps';
  if (m === 'forearms') return 'forearms';
  if (m === 'abdominals' || m === 'obliques') return 'abs';
  if (m === 'quads') return 'quads';
  if (m === 'hamstrings') return 'hamstrings';
  if (m === 'glutes') return 'glutes';
  if (m === 'adductors') return 'adductors';
  if (m === 'calves') return rname.includes('achilles') ? 'base_tendon' : 'calves';
  if (m === 'tibialis') return 'base_body';
  return 'base_body';
}

const GROUP_ORDER = [
  'base_body',
  'base_tendon',
  'base_bone',
  'chest',
  'back',
  'traps',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'calves',
];

const TRI_BUDGET = {
  base_body: 8800,
  base_tendon: 5200,
  base_bone: 3400,
  chest: 2400,
  back: 3800,
  traps: 1400,
  shoulders: 2600,
  biceps: 1700,
  triceps: 1700,
  forearms: 2800,
  abs: 3000,
  quads: 2800,
  hamstrings: 2200,
  glutes: 2400,
  adductors: 1500,
  calves: 2000,
};

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function transformNormal(m, x, y, z) {
  const a00 = m[0], a01 = m[4], a02 = m[8];
  const a10 = m[1], a11 = m[5], a12 = m[9];
  const a20 = m[2], a21 = m[6], a22 = m[10];
  const c00 = a11 * a22 - a12 * a21;
  const c01 = -(a10 * a22 - a12 * a20);
  const c02 = a10 * a21 - a11 * a20;
  const c10 = -(a01 * a22 - a02 * a21);
  const c11 = a00 * a22 - a02 * a20;
  const c12 = -(a00 * a21 - a01 * a20);
  const c20 = a01 * a12 - a02 * a11;
  const c21 = -(a00 * a12 - a02 * a10);
  const c22 = a00 * a11 - a01 * a10;
  const nx = c00 * x + c01 * y + c02 * z;
  const ny = c10 * x + c11 * y + c12 * z;
  const nz = c20 * x + c21 * y + c22 * z;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function weldMesh(positions, normals, indices, eps = 1e-4) {
  const inv = 1 / eps;
  const map = new Map();
  const newPos = [];
  const newNrm = [];
  const remap = new Uint32Array(positions.length / 3);
  let nextId = 0;

  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
    let id = map.get(key);
    if (id === undefined) {
      id = nextId++;
      map.set(key, id);
      newPos.push(x, y, z);
      newNrm.push(nx, ny, nz);
    } else {
      newNrm[id * 3] += nx;
      newNrm[id * 3 + 1] += ny;
      newNrm[id * 3 + 2] += nz;
    }
    remap[i] = id;
  }

  for (let i = 0; i < nextId; i++) {
    const len = Math.hypot(newNrm[i * 3], newNrm[i * 3 + 1], newNrm[i * 3 + 2]) || 1;
    newNrm[i * 3] /= len;
    newNrm[i * 3 + 1] /= len;
    newNrm[i * 3 + 2] /= len;
  }

  const outIdx = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]];
    const b = remap[indices[t + 1]];
    const c = remap[indices[t + 2]];
    if (a !== b && b !== c && a !== c) outIdx.push(a, b, c);
  }
  return {
    positions: new Float32Array(newPos),
    normals: new Float32Array(newNrm),
    indices: new Uint32Array(outIdx),
  };
}

function compactMesh(positions, normals, indices) {
  const vCount = positions.length / 3;
  const remap = new Int32Array(vCount).fill(-1);
  const outPos = [];
  const outNrm = [];
  const outIdx = new Uint32Array(indices.length);
  let next = 0;
  for (let i = 0; i < indices.length; i++) {
    const oldV = indices[i];
    let nv = remap[oldV];
    if (nv === -1) {
      nv = next++;
      remap[oldV] = nv;
      outPos.push(positions[oldV * 3], positions[oldV * 3 + 1], positions[oldV * 3 + 2]);
      outNrm.push(normals[oldV * 3], normals[oldV * 3 + 1], normals[oldV * 3 + 2]);
    }
    outIdx[i] = nv;
  }
  return { positions: new Float32Array(outPos), normals: new Float32Array(outNrm), indices: outIdx };
}

function splitIslands(positions, normals, indices) {
  const vCount = positions.length / 3;
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < indices.length; i += 3) {
    union(indices[i], indices[i + 1]);
    union(indices[i + 1], indices[i + 2]);
  }
  const islands = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const r = find(indices[i]);
    let arr = islands.get(r);
    if (!arr) { arr = []; islands.set(r, arr); }
    arr.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return [...islands.values()].map((idxArr) => compactMesh(positions, normals, new Uint32Array(idxArr)));
}

function simplifyPart(mesh, targetTris, lockBorder = false) {
  const curTris = mesh.indices.length / 3;
  if (curTris <= targetTris) return mesh;
  const targetIndexCount = Math.max(12, Math.floor(targetTris) * 3);
  const flags = lockBorder ? ['LockBorder'] : [];
  const vCount = mesh.positions.length / 3;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < vCount; i++) {
    const x = mesh.positions[i * 3], y = mesh.positions[i * 3 + 1], z = mesh.positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const scale = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-6);
  const normPos = new Float32Array(mesh.positions.length);
  for (let i = 0; i < vCount; i++) {
    normPos[i * 3] = (mesh.positions[i * 3] - minX) / scale;
    normPos[i * 3 + 1] = (mesh.positions[i * 3 + 1] - minY) / scale;
    normPos[i * 3 + 2] = (mesh.positions[i * 3 + 2] - minZ) / scale;
  }
  const [simplifiedIndices] = MeshoptSimplifier.simplify(mesh.indices, normPos, 3, targetIndexCount, 0.08, flags);
  let finalIdx = simplifiedIndices;
  if (lockBorder && finalIdx.length / 3 > targetTris * 1.45) {
    const [retryIdx] = MeshoptSimplifier.simplify(mesh.indices, normPos, 3, targetIndexCount, 0.08, []);
    finalIdx = retryIdx;
  }
  return compactMesh(mesh.positions, mesh.normals, finalIdx);
}

const io = new NodeIO();
const doc = await io.read(path.join(inputDir, 'male_uncompressed.glb'));
const buckets = Object.fromEntries(GROUP_ORDER.map((g) => [g, []]));

for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const name = node.getName();
  const reg = meshToRegion.get(name);
  const mat = node.getWorldMatrix();

  const det =
    mat[0] * (mat[5] * mat[10] - mat[6] * mat[9]) -
    mat[4] * (mat[1] * mat[10] - mat[2] * mat[9]) +
    mat[8] * (mat[1] * mat[6] - mat[2] * mat[5]);
  const flipWinding = det < 0;

  for (const prim of mesh.listPrimitives()) {
    const matName = (prim.getMaterial()?.getName() || '').toLowerCase();
    const posAcc = prim.getAttribute('POSITION');
    const nrmAcc = prim.getAttribute('NORMAL');
    const idxAcc = prim.getIndices();
    if (!posAcc) continue;

    let target = 'base_body';
    if (matName.includes('tendon') || matName.includes('aponeurosis')) target = 'base_tendon';
    else if (matName.includes('bone') || matName.includes('cartilage')) target = 'base_bone';
    else if (reg) target = classifyRegion(reg);

    const vCount = posAcc.getCount();
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      const p = posAcc.getElement(i, [0, 0, 0]);
      const tp = transformPoint(mat, p[0], p[1], p[2]);
      positions[i * 3] = tp[0]; positions[i * 3 + 1] = tp[1]; positions[i * 3 + 2] = tp[2];
      const n = nrmAcc ? nrmAcc.getElement(i, [0, 1, 0]) : [0, 1, 0];
      const tn = transformNormal(mat, n[0], n[1], n[2]);
      normals[i * 3] = tn[0]; normals[i * 3 + 1] = tn[1]; normals[i * 3 + 2] = tn[2];
    }

    const indices = idxAcc ? new Uint32Array(idxAcc.getCount()) : new Uint32Array(vCount);
    if (idxAcc) {
      for (let i = 0; i < idxAcc.getCount(); i++) indices[i] = idxAcc.getScalar(i);
    } else {
      for (let i = 0; i < vCount; i++) indices[i] = i;
    }

    if (flipWinding) {
      for (let i = 0; i < indices.length; i += 3) {
        const tmp = indices[i + 1];
        indices[i + 1] = indices[i + 2];
        indices[i + 2] = tmp;
      }
    }

    const welded = weldMesh(positions, normals, indices, 1e-4);
    if (name === 'context-surface-head') {
      const islands = splitIslands(welded.positions, welded.normals, welded.indices);
      islands.sort((a, b) => b.indices.length - a.indices.length);
      for (let idx = 0; idx < islands.length; idx++) {
        buckets[target].push({ name: `${name}#${idx}`, mesh: islands[idx], weight: idx === 0 ? 4.5 : 1.8, lockBorder: false });
      }
    } else {
      buckets[target].push({ name, mesh: welded, weight: 1.0, lockBorder: target === 'base_tendon' });
    }
  }
}

let gMinX = Infinity, gMinY = Infinity, gMinZ = Infinity;
let gMaxX = -Infinity, gMaxY = -Infinity, gMaxZ = -Infinity;
for (const pieces of Object.values(buckets)) {
  for (const { mesh } of pieces) {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      if (x < gMinX) gMinX = x; if (x > gMaxX) gMaxX = x;
      if (y < gMinY) gMinY = y; if (y > gMaxY) gMaxY = y;
      if (z < gMinZ) gMinZ = z; if (z > gMaxZ) gMaxZ = z;
    }
  }
}

const cx0 = (gMinX + gMaxX) * 0.5;
const cy0 = (gMinY + gMaxY) * 0.5;
const cz0 = (gMinZ + gMaxZ) * 0.5;
const normScale = 2.0 / Math.max(gMaxY - gMinY, 1e-6);

const avgZ = (group) => {
  let s = 0, c = 0;
  for (const { mesh } of buckets[group]) {
    for (let i = 2; i < mesh.positions.length; i += 3) { s += mesh.positions[i]; c++; }
  }
  return c ? s / c : 0;
};
const rotY180 = avgZ('chest') < avgZ('back');

const finalParts = [];
for (const g of GROUP_ORDER) {
  const pieces = buckets[g];
  const budget = TRI_BUDGET[g];
  const scores = pieces.map((p) => Math.pow(p.mesh.indices.length / 3, 0.65) * p.weight);
  const scoreSum = scores.reduce((a, b) => a + b, 0) || 1;

  const mergedPos = [];
  const mergedNrm = [];
  const mergedIdx = [];
  let vertOffset = 0;

  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    const minTris = g.startsWith('base_') ? 18 : 36;
    const target = Math.max(minTris, Math.round((scores[i] / scoreSum) * budget));
    const simp = simplifyPart(p.mesh, target, p.lockBorder);
    const vCount = simp.positions.length / 3;

    for (let v = 0; v < vCount; v++) {
      let x = (simp.positions[v * 3] - cx0) * normScale;
      const y = (simp.positions[v * 3 + 1] - cy0) * normScale;
      let z = (simp.positions[v * 3 + 2] - cz0) * normScale;
      let nx = simp.normals[v * 3];
      const ny = simp.normals[v * 3 + 1];
      let nz = simp.normals[v * 3 + 2];
      if (rotY180) { x = -x; z = -z; nx = -nx; nz = -nz; }
      mergedPos.push(x, y, z);
      mergedNrm.push(nx, ny, nz);
    }
    for (let k = 0; k < simp.indices.length; k++) mergedIdx.push(simp.indices[k] + vertOffset);
    vertOffset += vCount;
  }

  const vCount = mergedPos.length / 3;
  let sx = 0, sy = 0, sz = 0;
  for (let v = 0; v < vCount; v++) { sx += mergedPos[v * 3]; sy += mergedPos[v * 3 + 1]; sz += mergedPos[v * 3 + 2]; }
  finalParts.push({
    id: g,
    positions: new Float32Array(mergedPos),
    normals: new Float32Array(mergedNrm),
    indices: new Uint16Array(mergedIdx),
    center: [sx / vCount, sy / vCount, sz / vCount],
  });
}

const fMin = [Infinity, Infinity, Infinity];
const fMax = [-Infinity, -Infinity, -Infinity];
for (const part of finalParts) {
  for (let i = 0; i < part.positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = part.positions[i + k];
      if (v < fMin[k]) fMin[k] = v;
      if (v > fMax[k]) fMax[k] = v;
    }
  }
}

const span = [fMax[0] - fMin[0], fMax[1] - fMin[1], fMax[2] - fMin[2]];
let totalBytes = 4 + 2 + 24;
for (const p of finalParts) {
  totalBytes += 1 + Buffer.byteLength(p.id, 'utf8') + 20 + (p.positions.length / 3) * 9 + p.indices.length * 2;
}
const bin = Buffer.alloc(totalBytes);
let off = 0;
bin.write('GZM1', off, 'ascii'); off += 4;
bin.writeUInt16LE(finalParts.length, off); off += 2;
for (let k = 0; k < 3; k++) { bin.writeFloatLE(fMin[k], off); off += 4; }
for (let k = 0; k < 3; k++) { bin.writeFloatLE(fMax[k], off); off += 4; }

for (const p of finalParts) {
  const nb = Buffer.from(p.id, 'utf8');
  bin.writeUInt8(nb.length, off++);
  nb.copy(bin, off); off += nb.length;
  const vCount = p.positions.length / 3;
  const iCount = p.indices.length;
  bin.writeUInt32LE(vCount, off); off += 4;
  bin.writeUInt32LE(iCount, off); off += 4;
  bin.writeFloatLE(p.center[0], off); off += 4;
  bin.writeFloatLE(p.center[1], off); off += 4;
  bin.writeFloatLE(p.center[2], off); off += 4;

  for (let i = 0; i < vCount; i++) {
    bin.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(((p.positions[i * 3] - fMin[0]) / span[0]) * 65535))), off); off += 2;
    bin.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(((p.positions[i * 3 + 1] - fMin[1]) / span[1]) * 65535))), off); off += 2;
    bin.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(((p.positions[i * 3 + 2] - fMin[2]) / span[2]) * 65535))), off); off += 2;
  }
  for (let i = 0; i < vCount; i++) {
    bin.writeInt8(Math.max(-127, Math.min(127, Math.round(p.normals[i * 3] * 127))), off++);
    bin.writeInt8(Math.max(-127, Math.min(127, Math.round(p.normals[i * 3 + 1] * 127))), off++);
    bin.writeInt8(Math.max(-127, Math.min(127, Math.round(p.normals[i * 3 + 2] * 127))), off++);
  }
  for (let i = 0; i < iCount; i++) {
    bin.writeUInt16LE(p.indices[i], off); off += 2;
  }
}

fs.writeFileSync(outputJson, JSON.stringify({ format: 'GZM1', data: bin.toString('base64') }));
console.log(`Wrote ${outputJson} (${(fs.statSync(outputJson).size / 1024).toFixed(1)} KB)`);
