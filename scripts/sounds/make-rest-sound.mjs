// Synthesises assets/sounds/rest-done.wav: one short metallic strike (like a plate or a dumbbell
// being tapped) — an inharmonic set of decaying partials plus a tiny noise click for the attack.
// Usage: node scripts/sounds/make-rest-sound.mjs
import { writeFileSync } from 'node:fs';

const RATE = 44100;
const DUR = 0.55; // seconds
const N = Math.floor(RATE * DUR);

// [frequency Hz, amplitude, decay time-constant s]
const PARTIALS = [
  [1046, 1.0, 0.16],
  [2890, 0.62, 0.11],
  [5650, 0.34, 0.07],
  [9300, 0.16, 0.04],
  [523, 0.45, 0.22], // body under the ring
];

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

const out = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const t = i / RATE;
  let v = 0;
  for (const [f, a, tau] of PARTIALS) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / tau);
  // 4 ms noise click on the attack
  if (t < 0.004) v += 0.9 * rnd() * (1 - t / 0.004);
  // 2 ms fade-in (no pop), 40 ms fade-out
  v *= Math.min(1, t / 0.002) * Math.min(1, (DUR - t) / 0.04);
  out[i] = v;
}

let peak = 0;
for (const v of out) peak = Math.max(peak, Math.abs(v));
const gain = 0.89 / peak; // -1 dBFS

const buf = Buffer.alloc(44 + N * 2);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + N * 2, 4);
buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(RATE, 24);
buf.writeUInt32LE(RATE * 2, 28);
buf.writeUInt16LE(2, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) buf.writeInt16LE(Math.round(out[i] * gain * 32767), 44 + i * 2);

writeFileSync(new URL('../../assets/sounds/rest-done.wav', import.meta.url), buf);
console.log(`rest-done.wav: ${DUR}s, ${buf.length} bytes`);
