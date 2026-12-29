import * as THREE from 'three';

export interface DecodedAnatomyPart {
  id: string;
  geometry: THREE.BufferGeometry;
  center: [number, number, number];
  vertCount: number;
  triCount: number;
}

export interface DecodedAnatomyModel {
  parts: DecodedAnatomyPart[];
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
 * Decode a packed GZM1 binary anatomy mesh into ready-to-render Three.js BufferGeometries.
 * Returns fresh geometry instances owned by the caller so each WebGL context can dispose cleanly.
 */
export function decodeAnatomyGzm1(base64Data: string): DecodedAnatomyModel {
  const bytes = decodeBase64(base64Data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const magic = readAscii(bytes, 0, 4);
  if (magic !== 'GZM1') {
    throw new Error(`Invalid anatomy mesh header: ${magic}`);
  }

  let off = 4;
  const partCount = view.getUint16(off, true);
  off += 2;

  const minX = view.getFloat32(off, true);
  const minY = view.getFloat32(off + 4, true);
  const minZ = view.getFloat32(off + 8, true);
  const maxX = view.getFloat32(off + 12, true);
  const maxY = view.getFloat32(off + 16, true);
  const maxZ = view.getFloat32(off + 20, true);
  off += 24;

  const spanX = (maxX - minX) / 65535;
  const spanY = (maxY - minY) / 65535;
  const spanZ = (maxZ - minZ) / 65535;

  const parts: DecodedAnatomyPart[] = [];

  for (let p = 0; p < partCount; p++) {
    const nameLen = bytes[off++];
    const id = readAscii(bytes, off, nameLen);
    off += nameLen;

    const vertCount = view.getUint32(off, true);
    const indexCount = view.getUint32(off + 4, true);
    const cx = view.getFloat32(off + 8, true);
    const cy = view.getFloat32(off + 12, true);
    const cz = view.getFloat32(off + 16, true);
    off += 20;

    const positions = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      const i3 = i * 3;
      const qx = view.getUint16(off, true);
      const qy = view.getUint16(off + 2, true);
      const qz = view.getUint16(off + 4, true);
      off += 6;
      positions[i3] = minX + qx * spanX;
      positions[i3 + 1] = minY + qy * spanY;
      positions[i3 + 2] = minZ + qz * spanZ;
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

    const indices = new Uint16Array(indexCount);
    for (let i = 0; i < indexCount; i++) {
      indices[i] = view.getUint16(off, true);
      off += 2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();

    parts.push({
      id,
      geometry,
      center: [cx, cy, cz],
      vertCount,
      triCount: indexCount / 3,
    });
  }

  return {
    parts,
    bboxMin: [minX, minY, minZ],
    bboxMax: [maxX, maxY, maxZ],
  };
}
