import * as THREE from 'three';

export interface DecodedMannequinModel {
  geometry: THREE.BufferGeometry;
  muscleNames: string[];
  muscleCenters: Record<string, [number, number, number]>;
  /** Per-vertex quantized positions in Three.js Y-up object space. */
  positions: Float32Array;
  /** Per-vertex primary/secondary muscle indices (0 = neutral, 1..N = muscleNames[idx - 1]). */
  primaryIdx: Uint8Array;
  primaryWeight: Uint8Array;
  secondaryIdx: Uint8Array;
  secondaryWeight: Uint8Array;
  indices: Uint16Array;
  vertCount: number;
  triCount: number;
  bboxMin: [number, number, number];
  bboxMax: [number, number, number];
}

const B64_LOOKUP = (() => {
  const table = new Uint8Array(128).fill(255);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < chars.length; i++) {
    table[chars.charCodeAt(i)] = i;
  }
  return table;
})();

/** Pure-JS base64 decoder — works identically on Hermes (iOS/Android) and Web with zero polyfills. */
function decodeBase64(b64: string): Uint8Array {
  let len = b64.length;
  while (len > 0 && b64.charCodeAt(len - 1) === 61) len--;
  const outLen = (len * 3) >> 2;
  const out = new Uint8Array(outLen);
  let p = 0;
  let i = 0;
  while (i < len) {
    const a = B64_LOOKUP[b64.charCodeAt(i++) & 127];
    const b = i < len ? B64_LOOKUP[b64.charCodeAt(i++) & 127] : 0;
    const c = i < len ? B64_LOOKUP[b64.charCodeAt(i++) & 127] : 0;
    const d = i < len ? B64_LOOKUP[b64.charCodeAt(i++) & 127] : 0;
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (p < outLen) out[p++] = (triple >> 16) & 255;
    if (p < outLen) out[p++] = (triple >> 8) & 255;
    if (p < outLen) out[p++] = triple & 255;
  }
  return out;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) s += String.fromCharCode(bytes[offset + i]);
  return s;
}

/**
 * Decode a packed GZM2 seamless sculptural mannequin into a single Three.js BufferGeometry
 * with smooth normals, baked studio AO, shorts fabric mask, and per-vertex muscle coverage.
 */
export function decodeAnatomyGzm2(base64Data: string): DecodedMannequinModel {
  const bytes = decodeBase64(base64Data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const magic = readAscii(bytes, 0, 4);
  if (magic !== 'GZM2') {
    throw new Error(`Invalid mannequin mesh header: ${magic}`);
  }

  let off = 4;
  const vertCount = view.getUint32(off, true);
  const indexCount = view.getUint32(off + 4, true);
  const muscleCount = bytes[off + 8];
  // bytes[off + 9] = reserved flags
  off += 10;

  const minX = view.getFloat32(off, true);
  const minY = view.getFloat32(off + 4, true);
  const minZ = view.getFloat32(off + 8, true);
  const maxX = view.getFloat32(off + 12, true);
  const maxY = view.getFloat32(off + 16, true);
  const maxZ = view.getFloat32(off + 20, true);
  off += 24;

  const muscleNames: string[] = [];
  const muscleCenters: Record<string, [number, number, number]> = {};
  for (let m = 0; m < muscleCount; m++) {
    const nameLen = bytes[off++];
    const name = readAscii(bytes, off, nameLen);
    off += nameLen;
    const cx = view.getFloat32(off, true);
    const cy = view.getFloat32(off + 4, true);
    const cz = view.getFloat32(off + 8, true);
    off += 12;
    muscleNames.push(name);
    muscleCenters[name] = [cx, cy, cz];
  }

  const spanX = (maxX - minX) / 65535;
  const spanY = (maxY - minY) / 65535;
  const spanZ = (maxZ - minZ) / 65535;

  const positions = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    positions[i3] = minX + view.getUint16(off, true) * spanX;
    positions[i3 + 1] = minY + view.getUint16(off + 2, true) * spanY;
    positions[i3 + 2] = minZ + view.getUint16(off + 4, true) * spanZ;
    off += 6;
  }

  const normals = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const nx = view.getInt8(off++) / 127;
    const ny = view.getInt8(off++) / 127;
    const nz = view.getInt8(off++) / 127;
    const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
    normals[i3] = nx * invLen;
    normals[i3 + 1] = ny * invLen;
    normals[i3 + 2] = nz * invLen;
  }

  const shortsU8 = bytes.slice(off, off + vertCount);
  off += vertCount;
  const aoU8 = bytes.slice(off, off + vertCount);
  off += vertCount;
  const primaryIdx = bytes.slice(off, off + vertCount);
  off += vertCount;
  const primaryWeight = bytes.slice(off, off + vertCount);
  off += vertCount;
  const secondaryIdx = bytes.slice(off, off + vertCount);
  off += vertCount;
  const secondaryWeight = bytes.slice(off, off + vertCount);
  off += vertCount;

  const indices = new Uint16Array(indexCount);
  for (let i = 0; i < indexCount; i++) {
    indices[i] = view.getUint16(off, true);
    off += 2;
  }

  const aShorts = new Float32Array(vertCount);
  const aAo = new Float32Array(vertCount);
  const aMuscleIdx = new Float32Array(vertCount * 2);
  const aMuscleWeight = new Float32Array(vertCount * 2);

  for (let i = 0; i < vertCount; i++) {
    aShorts[i] = shortsU8[i] / 255;
    aAo[i] = aoU8[i] / 255;
    const i2 = i * 2;
    aMuscleIdx[i2] = primaryIdx[i];
    aMuscleIdx[i2 + 1] = secondaryIdx[i];
    aMuscleWeight[i2] = primaryWeight[i] / 255;
    aMuscleWeight[i2 + 1] = secondaryWeight[i] / 255;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aShorts', new THREE.BufferAttribute(aShorts, 1));
  geometry.setAttribute('aAo', new THREE.BufferAttribute(aAo, 1));
  geometry.setAttribute('aMuscleIdx', new THREE.BufferAttribute(aMuscleIdx, 2));
  geometry.setAttribute('aMuscleWeight', new THREE.BufferAttribute(aMuscleWeight, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return {
    geometry,
    muscleNames,
    muscleCenters,
    positions,
    primaryIdx,
    primaryWeight,
    secondaryIdx,
    secondaryWeight,
    indices,
    vertCount,
    triCount: indexCount / 3,
    bboxMin: [minX, minY, minZ],
    bboxMax: [maxX, maxY, maxZ],
  };
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _bary = new THREE.Vector3();
const _voteBuf = new Float32Array(16);

/**
 * Resolve an exact raycast hit point (in mannequin local object space) on triangle (a, b, c)
 * to the dominant anatomical muscle group using barycentric interpolation of its coverage.
 * Returns null when tapping neutral regions (head, neck, hands, kneecaps, shins, ankles, feet).
 */
export function resolveMannequinHitMuscle(
  model: DecodedMannequinModel,
  localPoint: THREE.Vector3,
  a: number,
  b: number,
  c: number,
): string | null {
  const pos = model.positions;
  _vA.set(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]);
  _vB.set(pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
  _vC.set(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]);

  THREE.Triangle.getBarycoord(localPoint, _vA, _vB, _vC, _bary);

  const wA = Math.max(0, _bary.x);
  const wB = Math.max(0, _bary.y);
  const wC = Math.max(0, _bary.z);

  _voteBuf.fill(0);

  const addVert = (vi: number, bw: number) => {
    const i0 = model.primaryIdx[vi];
    if (i0 > 0 && i0 < _voteBuf.length) {
      _voteBuf[i0] += (model.primaryWeight[vi] / 255) * bw;
    }
    const i1 = model.secondaryIdx[vi];
    if (i1 > 0 && i1 < _voteBuf.length) {
      _voteBuf[i1] += (model.secondaryWeight[vi] / 255) * bw;
    }
  };

  addVert(a, wA);
  addVert(b, wB);
  addVert(c, wC);

  let bestIdx = 0;
  // Coverage is 0.5 on a muscle's drawn outline; a little under it forgives a finger's aim.
  let bestScore = 0.35;
  for (let i = 1; i <= model.muscleNames.length; i++) {
    if (_voteBuf[i] > bestScore) {
      bestScore = _voteBuf[i];
      bestIdx = i;
    }
  }

  return bestIdx > 0 ? model.muscleNames[bestIdx - 1] : null;
}

export interface MuscleAnchor {
  point: [number, number, number];
  normal: [number, number, number];
}

/**
 * Points on the skin where a label line can start, per muscle: the middle of what it shows to the
 * front, to the back and to the outer side, on each half of the body.
 */
export function muscleAnchors(model: DecodedMannequinModel): Record<string, MuscleAnchor[]> {
  const normals = model.geometry.getAttribute('normal').array;
  const pos = model.positions;
  const patches = new Map<string, { muscle: number; verts: number[] }>();

  for (let v = 0; v < model.vertCount; v++) {
    const muscle = model.primaryIdx[v];
    // well inside the muscle, not on its outline
    if (!muscle || model.primaryWeight[v] < 192) continue;
    const half = pos[v * 3] >= 0 ? 1 : -1;
    const nz = normals[v * 3 + 2];
    const face = nz > 0.7 ? 'front' : nz < -0.7 ? 'back' : normals[v * 3] * half > 0.7 ? 'side' : null;
    if (!face) continue;
    const key = `${muscle}:${half}:${face}`;
    let patch = patches.get(key);
    if (!patch) patches.set(key, (patch = { muscle, verts: [] }));
    patch.verts.push(v);
  }

  const out: Record<string, MuscleAnchor[]> = {};
  for (const { muscle, verts } of patches.values()) {
    if (verts.length < 6) continue;
    const mid = [0, 0, 0];
    for (const v of verts) for (let k = 0; k < 3; k++) mid[k] += pos[v * 3 + k] / verts.length;
    // the middle of a curved patch lies under the skin: take the vertex nearest to it
    let best = verts[0];
    let bestD = Infinity;
    for (const v of verts) {
      const d = Math.hypot(pos[v * 3] - mid[0], pos[v * 3 + 1] - mid[1], pos[v * 3 + 2] - mid[2]);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    (out[model.muscleNames[muscle - 1]] ??= []).push({
      point: [pos[best * 3], pos[best * 3 + 1], pos[best * 3 + 2]],
      normal: [normals[best * 3], normals[best * 3 + 1], normals[best * 3 + 2]],
    });
  }
  return out;
}
