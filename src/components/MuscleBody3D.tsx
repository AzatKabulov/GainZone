import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import * as THREE from 'three';

import anatomyMeshJson from '@/data/anatomyMesh.json';
import {
  decodeAnatomyGzm2,
  resolveMannequinHitMuscle,
  type DecodedMannequinModel,
} from '@/lib/anatomyMeshLoader';
import { haptic } from '@/lib/haptics';
import { ACTIVITY_GROUP_IDS, type ActivityGroupId } from '@/lib/muscleActivity';
import { useTheme } from '@/theme';

const MUSCLE_COUNT = ACTIVITY_GROUP_IDS.length; // 13
const MUSCLE_SET = new Set<string>(ACTIVITY_GROUP_IDS);

export interface MuscleBody3DProps {
  /** Normalized 0..1 intensity per anatomical muscle group (from real completed working sets). */
  intensities: Record<ActivityGroupId, number>;
  /** Currently selected muscle group, or null for whole-body overview. */
  selected: ActivityGroupId | null;
  /** Called when the user taps an anatomical muscle region (or empty space to clear). */
  onSelect: (id: ActivityGroupId | null) => void;
  /** Optional target yaw (radians) to smoothly rotate to (0 = anterior, PI = posterior). */
  targetYaw?: number | null;
  /** Increment whenever a new programmatic rotation to `targetYaw` is requested. */
  targetNonce?: number;
  /** Called when the visible side flips between anterior ('front') and posterior ('back'). */
  onFacingChange?: (side: 'front' | 'back') => void;
  /** Height of the interactive 3D stage in logical points. */
  height: number;
}

/* ─────────────────────────── Sculptural Studio Mannequin Shaders ─────────────────────────── */

/**
 * Each vertex carries its coverage by up to two muscles (0.5 = on the muscle's outline, see
 * scripts/anatomy/muscle_regions.py). The vertex shader looks up their state (with an unrolled
 * helper, as uniform arrays cannot be indexed freely everywhere) and hands the fragment shader
 * the coverage of the selected muscle and of the others apart, so each keeps a sharp edge.
 */
const MANNEQUIN_VERT = /* glsl */ `
precision highp float;

attribute float aAo;
attribute vec2 aMuscleIdx;
attribute vec2 aMuscleWeight;

// Per-muscle state (index 0..12 corresponds to muscleIdx 1..13):
//   x = blend alpha (0..1)
//   y = emissive glow strength (0..1)
//   z = selected factor (0..1)
//   w = isGlute flag (1.0 for glutes, 0.0 otherwise)
uniform vec4 uMuscleState[13];
uniform vec3 uMuscleColor[13];

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vObjPos;
varying float vAo;
// Sums weighted by coverage. vSel: coverage, alpha, glow, selectedness. vRest: coverage, alpha, glow.
varying vec4 vSel;
varying vec3 vSelColor;
varying vec3 vRest;
varying vec3 vRestColor;
varying float vGluteCover;

void sampleMuscle(float idx, out vec3 col, out vec4 st) {
  col = vec3(0.0);
  st = vec4(0.0);
  if (idx < 0.5) return;
  if (idx < 1.5) { col = uMuscleColor[0]; st = uMuscleState[0]; return; }
  if (idx < 2.5) { col = uMuscleColor[1]; st = uMuscleState[1]; return; }
  if (idx < 3.5) { col = uMuscleColor[2]; st = uMuscleState[2]; return; }
  if (idx < 4.5) { col = uMuscleColor[3]; st = uMuscleState[3]; return; }
  if (idx < 5.5) { col = uMuscleColor[4]; st = uMuscleState[4]; return; }
  if (idx < 6.5) { col = uMuscleColor[5]; st = uMuscleState[5]; return; }
  if (idx < 7.5) { col = uMuscleColor[6]; st = uMuscleState[6]; return; }
  if (idx < 8.5) { col = uMuscleColor[7]; st = uMuscleState[7]; return; }
  if (idx < 9.5) { col = uMuscleColor[8]; st = uMuscleState[8]; return; }
  if (idx < 10.5) { col = uMuscleColor[9]; st = uMuscleState[9]; return; }
  if (idx < 11.5) { col = uMuscleColor[10]; st = uMuscleState[10]; return; }
  if (idx < 12.5) { col = uMuscleColor[11]; st = uMuscleState[11]; return; }
  col = uMuscleColor[12];
  st = uMuscleState[12];
}

void addMuscle(vec3 col, vec4 st, float weight) {
  // A muscle with nothing to show takes no part, so it cannot blur a neighbour's edge.
  float cover = weight * smoothstep(0.0, 0.05, st.x);
  float alpha = cover * st.x;
  if (st.z > 0.004) {
    vSel += vec4(cover, alpha, cover * st.y, cover * st.z);
    vSelColor += col * alpha;
  } else {
    vRest += vec3(cover, alpha, cover * st.y);
    vRestColor += col * alpha;
  }
}

void main() {
  vObjPos = position;
  vAo = aAo;

  vec3 c0; vec4 s0;
  vec3 c1; vec4 s1;
  sampleMuscle(aMuscleIdx.x, c0, s0);
  sampleMuscle(aMuscleIdx.y, c1, s1);

  vSel = vec4(0.0);
  vSelColor = vec3(0.0);
  vRest = vec3(0.0);
  vRestColor = vec3(0.0);
  addMuscle(c0, s0, aMuscleWeight.x);
  addMuscle(c1, s1, aMuscleWeight.y);
  // Only glutes that are showing may shine through the shorts.
  vGluteCover =
    aMuscleWeight.x * s0.w * smoothstep(0.0, 0.05, s0.x) +
    aMuscleWeight.y * s1.w * smoothstep(0.0, 0.05, s1.x);

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

/**
 * Fragment shader renders:
 * - Luminous pearl-alabaster sculptural ceramic physique with baked 64-ray studio AO
 * - Soft wrap studio 4-light shading + satin Blinn-GGX specular + cool studio Fresnel rim halo
 * - Per-fragment analytical compression boxer-brief shorts (vector-sharp waistband & leg hems!)
 * - Muscle highlights cut sharply along their anatomical outlines, with a thin selection rim
 * - Smooth ACES Filmic tone mapping + sRGB gamma output
 */
const MANNEQUIN_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSkinLight;
uniform vec3 uSkinShadow;
uniform vec3 uShortsColor;
uniform vec3 uWaistbandColor;
uniform vec3 uRimColor;
uniform vec3 uAccentLinear;
uniform float uRimStrength;
uniform float uIsDark;
uniform float uHasSelection;
uniform float uPulse;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vObjPos;
varying float vAo;
varying vec4 vSel;
varying vec3 vSelColor;
varying vec3 vRest;
varying vec3 vRestColor;
varying float vGluteCover;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = max(dot(N, V), 0.0);

  // ── 1. Vector-sharp per-fragment athletic compression boxer-brief shorts ──
  float ax = abs(vObjPos.x);
  float y = vObjPos.y;
  float z = vObjPos.z;

  float notArm = smoothstep(0.280, 0.258, ax);
  float frontFactor = smoothstep(-0.04, 0.08, z);

  float waistY = 0.148 - 0.010 * frontFactor * exp(-pow(ax / 0.14, 2.0));
  float belowWaist = smoothstep(waistY + 0.0028, waistY - 0.0028, y);

  float hemY = -0.162 + 0.012 * frontFactor + 0.016 * smoothstep(0.08, 0.21, ax) * frontFactor;
  float aboveHem = smoothstep(hemY - 0.0028, hemY + 0.0028, y);

  float shortsMask = clamp(notArm * belowWaist * aboveHem, 0.0, 1.0);

  // Subtle tailored elastic waistband accent strip & crisp leg-hem trim
  float waistbandMask = shortsMask * smoothstep(waistY - 0.022, waistY - 0.015, y);
  float hemTrimMask = shortsMask * smoothstep(hemY + 0.014, hemY + 0.008, y);
  float shortsTrim = max(waistbandMask, hemTrimMask);

  // Crisp micro-seam occlusion right along waistband & leg-hem edges
  float seamShadow = 1.0
    - 0.16 * notArm * exp(-pow((y - waistY) / 0.0055, 2.0))
    - 0.12 * notArm * exp(-pow((y - hemY) / 0.0055, 2.0));

  // ── 2. Base sculptural surface (pearl alabaster skin vs matte obsidian compression shorts) ──
  vec3 fabricBase = mix(uShortsColor, uWaistbandColor, waistbandMask);
  // Crisp Cycles-style crevice AO contrast (carves out 6-pack abs, pecs, lats, spinal furrow, quads)
  float aoSculpt = mix(0.16, 1.0, pow(clamp(vAo, 0.0, 1.0), 1.85));
  vec3 baseAlbedo = mix(uSkinLight, fabricBase, shortsMask);

  // ── 3. Muscle activity heat + selection highlight ──
  // Coverage crosses 0.5 on a muscle's outline: cut it there, about a pixel wide.
  float aa = clamp(fwidth(vSel.x + vRest.x), 0.02, 0.2);
  float selCover = smoothstep(0.5 - aa, 0.5 + aa, vSel.x);
  float restCover = smoothstep(0.5 - aa, 0.5 + aa, vRest.x) * (1.0 - selCover);
  float selInk = selCover * vSel.y / max(vSel.x, 0.001);
  float restInk = restCover * vRest.y / max(vRest.x, 0.001);
  float muscleAlpha = selInk + restInk;
  vec3 muscleColor =
    (vSelColor / max(vSel.y, 0.001) * selInk + vRestColor / max(vRest.y, 0.001) * restInk) /
    max(muscleAlpha, 0.001);
  float muscleGlow =
    selCover * vSel.z / max(vSel.x, 0.001) + restCover * vRest.z / max(vRest.x, 0.001);
  float selected = selCover * clamp(vSel.w / max(vSel.x, 0.001), 0.0, 1.0);

  // Front compression shorts & tailored waistband/hem stay 100% pure matte charcoal (zero quad bleed);
  // posterior glutes radiate smoothly inside the glute contours while keeping waistband & hem dark!
  float gluteInterior = smoothstep(0.5 - aa, 0.5 + aa, vGluteCover) * (1.0 - shortsTrim * 0.92);
  float shortsSuppress = mix(1.0, mix(0.54, 0.24, selected), gluteInterior);
  float effectiveAlpha = clamp(muscleAlpha * (1.0 - shortsMask * shortsSuppress), 0.0, 1.0);
  float effectiveGlow = muscleGlow * (1.0 - shortsMask * shortsSuppress);

  // Gently subdue neutral skin when a specific muscle is selected so the chosen region commands focus
  float nonSelectedDim = 1.0 - uHasSelection * (1.0 - selected) * (uIsDark > 0.5 ? 0.18 : 0.08);
  vec3 albedo = mix(baseAlbedo * nonSelectedDim, muscleColor, effectiveAlpha);

  // ── 4. Sculptural 4-point raking studio lighting (carves heroic athletic anatomy on front & back!) ──
  vec3 Lkey = normalize(vec3(0.56, 0.78, 0.44));
  vec3 Lfill = normalize(vec3(-0.78, 0.20, 0.48));
  vec3 Lrim = normalize(vec3(-0.12, 0.55, -0.82));
  vec3 Lbounce = normalize(vec3(0.0, -0.90, 0.42));

  // Sculptural studio diffuse with crisp anatomical form modeling
  float diffKey = clamp((dot(N, Lkey) + 0.12) / 1.12, 0.0, 1.0);
  diffKey = pow(diffKey, 1.24);
  float diffFill = clamp((dot(N, Lfill) + 0.22) / 1.22, 0.0, 1.0);
  float diffRim = clamp(dot(N, Lrim), 0.0, 1.0);
  float diffBounce = clamp(dot(N, Lbounce), 0.0, 1.0);

  // Clean studio hemisphere ambient (deeper shadows in dark mode for sculptural marble contrast)
  float hemiT = N.y * 0.5 + 0.5;
  vec3 ambientCol = mix(uSkinShadow, vec3(0.88, 0.92, 1.0), hemiT) * (uIsDark > 0.5 ? 0.22 : 0.42);

  vec3 diffuseLight =
    ambientCol * aoSculpt +
    vec3(1.00, 0.98, 0.96) * diffKey * (uIsDark > 0.5 ? 1.08 : 0.92) * mix(0.32, 1.0, aoSculpt) +
    vec3(0.76, 0.86, 1.00) * diffFill * (uIsDark > 0.5 ? 0.30 : 0.32) * aoSculpt +
    vec3(0.82, 0.90, 1.00) * diffRim * 0.28 +
    vec3(0.55, 0.60, 0.70) * diffBounce * 0.12;

  // Slightly restrain diffuse brightness on saturated muscles so ACES keeps vivid Ember chroma (never peach!)
  float muscleDiffuseScale = mix(1.0, uIsDark > 0.5 ? 0.82 : 0.90, effectiveAlpha);

  // Satin ceramic specular (crisp studio highlight on sculpted muscles, matte microfiber on shorts)
  vec3 Hkey = normalize(Lkey + V);
  vec3 Hfill = normalize(Lfill + V);
  float specPower = mix(mix(42.0, 56.0, effectiveAlpha), 14.0, shortsMask);
  float specStrength = mix(mix(0.28, 0.22, effectiveAlpha), 0.05, shortsMask);
  float spec = pow(max(dot(N, Hkey), 0.0), specPower) * specStrength
             + pow(max(dot(N, Hfill), 0.0), specPower * 0.6) * (specStrength * 0.32);

  vec3 specTint = mix(vec3(0.95, 0.98, 1.0), mix(vec3(1.0), muscleColor, 0.58), effectiveAlpha);
  vec3 lit = albedo * diffuseLight * muscleDiffuseScale * seamShadow + specTint * spec * aoSculpt;

  // ── 5. Signature cool blue-white studio Fresnel rim halo (matching reference silhouette!) ──
  float fresnel = pow(1.0 - NdotV, 2.55);
  float topMask = mix(0.50, 1.0, smoothstep(-0.35, 0.65, N.y));
  float rimAtten = mix(1.0, 0.34, shortsMask) * mix(0.42, 1.0, aoSculpt);
  vec3 rimTint = mix(uRimColor, mix(uRimColor, muscleColor * 1.15, 0.45), effectiveAlpha);
  lit += rimTint * fresnel * uRimStrength * topMask * rimAtten;

  // ── 6. Vivid luminous muscle self-glow + crisp selection edge aura (like reference deltoid glow!) ──
  float sculptPreservation = mix(0.48, 1.0, aoSculpt) * (0.64 + 0.36 * diffKey);
  lit += muscleColor * effectiveGlow * sculptPreservation * (uIsDark > 0.5 ? 0.58 : 0.24);

  // Thin luminous rim just inside the outline of the selected muscle
  float selEdge = selected * (1.0 - smoothstep(0.5 + aa, 0.5 + aa + 0.09, vSel.x));
  float selEdgeBoost = selEdge * (1.0 - shortsMask * (1.0 - 0.2 * gluteInterior)) * (0.34 + 0.16 * uPulse);
  lit += mix(uRimColor, uAccentLinear, 0.32) * selEdgeBoost * (uIsDark > 0.5 ? 0.72 : 0.28);

  // ── 7. Tone-map & encode sRGB ──
  vec3 mapped = acesToneMap(lit * (uIsDark > 0.5 ? 1.04 : 0.98));
  vec3 srgb = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
  gl_FragColor = vec4(srgb, 1.0);
}
`;

/* ─────────────────────────── Runtime Types & Color Helpers ─────────────────────────── */

interface MuscleChannelGoal {
  color: THREE.Color; // linear RGB
  alpha: number;
  glow: number;
  selected: number;
}

interface SceneRuntime {
  bodyGroup: THREE.Group;
  bodyMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  model: DecodedMannequinModel;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  uniforms: {
    uMuscleState: { value: THREE.Vector4[] };
    uMuscleColor: { value: THREE.Color[] };
    uSkinLight: { value: THREE.Color };
    uSkinShadow: { value: THREE.Color };
    uShortsColor: { value: THREE.Color };
    uWaistbandColor: { value: THREE.Color };
    uRimColor: { value: THREE.Color };
    uAccentLinear: { value: THREE.Color };
    uRimStrength: { value: number };
    uIsDark: { value: number };
    uHasSelection: { value: number };
    uPulse: { value: number };
  };
  goals: MuscleChannelGoal[];
  stageMaterials: {
    ring?: THREE.MeshBasicMaterial;
    disc?: THREE.MeshBasicMaterial;
  };
  raycaster: THREE.Raycaster;
  ndc: THREE.Vector2;
  invWorld: THREE.Matrix4;
  localHit: THREE.Vector3;
  yaw: number;
  pitch: number;
  velYaw: number;
  dragging: boolean;
  lastDragX: number;
  lastDragY: number;
  autoYaw: number | null;
  lastFacing: 'front' | 'back';
  clockElapsed: number;
  selected: ActivityGroupId | null;
  reducedMotion: boolean;
}

const _tmpAccent = new THREE.Color();
const _tmpWarmPeak = new THREE.Color();
const _tmpMuted = new THREE.Color();

function shortestAngleDiff(from: number, to: number): number {
  return (((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

/**
 * Compute smooth, theme-aware muscle highlight color, coverage alpha, and luminous glow
 * on the pearl-alabaster mannequin for each of the 13 ActivityGroupIds.
 */
function computeChannelGoal(
  id: ActivityGroupId,
  intensity: number,
  selected: ActivityGroupId | null,
  accentHex: string,
  isDark: boolean,
  out: MuscleChannelGoal,
) {
  const t = Math.max(0, Math.min(1, intensity));
  const isSelected = selected === id;
  const hasSelection = selected !== null;
  const dim = hasSelection && !isSelected;

  // Keep muscle tint pure, vibrant linear accent so ACES never bleaches orange into pale peach!
  _tmpAccent.set(accentHex);
  // Deepen slightly at low volume so subtle tints look warm & muscular rather than chalky pink
  _tmpMuted.copy(_tmpAccent).multiplyScalar(isDark ? 0.72 : 0.85);
  // Vibrant electric core at peak volume
  _tmpWarmPeak.copy(_tmpAccent).multiplyScalar(isDark ? 1.18 : 1.04);

  if (t <= 0.001) {
    if (isSelected) {
      // Untrained muscle tapped: crisp, unmistakable accent highlight without mimicking peak volume
      out.color.copy(_tmpAccent).multiplyScalar(isDark ? 0.92 : 0.95);
      out.alpha = isDark ? 0.78 : 0.72;
      out.glow = isDark ? 0.36 : 0.16;
    } else {
      out.color.copy(_tmpMuted);
      out.alpha = 0;
      out.glow = 0;
    }
  } else {
    // Trained muscle: smooth progression from subtle warm tint -> rich accent -> radiant peak
    if (t < 0.45) {
      const k = t / 0.45;
      out.color.copy(_tmpMuted).lerp(_tmpAccent, k);
    } else {
      const k = (t - 0.45) / 0.55;
      out.color.copy(_tmpAccent).lerp(_tmpWarmPeak, k * 0.65);
    }

    let alpha = 0.36 + 0.60 * Math.pow(t, 0.72);
    let glow = Math.pow(t, 1.25) * (isDark ? 0.62 : 0.24);

    if (isSelected) {
      out.color.copy(_tmpWarmPeak);
      alpha = Math.min(0.98, Math.max(0.88, alpha + 0.18));
      glow = Math.min(isDark ? 0.95 : 0.44, glow + (isDark ? 0.34 : 0.14));
    } else if (dim) {
      // Pull back unselected active muscles cleanly so the selected muscle commands unmistakable focus
      alpha *= 0.28;
      glow *= 0.08;
    }

    out.alpha = alpha;
    out.glow = glow;
  }

  out.selected = isSelected ? 1 : 0;
}

function applyThemeUniforms(rt: SceneRuntime, accentHex: string, isDark: boolean) {
  // Sculptural pearl-alabaster marble in dark mode (rich mid-tones so 6-pack & back relief pop!), warm porcelain in light mode
  rt.uniforms.uSkinLight.value.set(isDark ? '#BCC4D2' : '#DAD4CA');
  rt.uniforms.uSkinShadow.value.set(isDark ? '#1B212E' : '#7D786F');
  rt.uniforms.uShortsColor.value.set(isDark ? '#13161C' : '#24272F');
  rt.uniforms.uWaistbandColor.value.set(isDark ? '#090B0F' : '#16181E');
  rt.uniforms.uRimColor.value.set(isDark ? '#8CB4FF' : '#FFFFFF');
  rt.uniforms.uAccentLinear.value.set(accentHex);
  rt.uniforms.uRimStrength.value = isDark ? 0.96 : 0.44;
  rt.uniforms.uIsDark.value = isDark ? 1 : 0;

  if (rt.stageMaterials.ring) {
    rt.stageMaterials.ring.color.set(accentHex);
    rt.stageMaterials.ring.opacity = isDark ? 0.26 : 0.32;
  }
  if (rt.stageMaterials.disc) {
    rt.stageMaterials.disc.color.set(isDark ? '#9AB4E8' : '#111112');
    rt.stageMaterials.disc.opacity = isDark ? 0.045 : 0.055;
  }
}

/* ─────────────────────────── Component ─────────────────────────── */

/**
 * Real interactive 3D sculptural athletic mannequin rendered via Three.js + Expo GL.
 * Smooth 360° drag rotation with release inertia, anterior/posterior view transitions,
 * barycentric anatomical muscle picking, and studio-lit heat visualization.
 */
export function MuscleBody3D({
  intensities,
  selected,
  onSelect,
  targetYaw = null,
  targetNonce = 0,
  onFacingChange,
  height,
}: MuscleBody3DProps) {
  const { isDark, accent } = useTheme();
  const reducedMotion = useReducedMotion();
  const [glError, setGlError] = useState(false);

  const layoutRef = useRef({ width: 0, height: 0 });
  const runtimeRef = useRef<SceneRuntime | null>(null);
  const rafRef = useRef<number | null>(null);
  const disposedRef = useRef(false);

  const latestRef = useRef({
    intensities,
    selected,
    accent,
    isDark,
    reducedMotion,
    onSelect,
    onFacingChange,
  });

  useEffect(() => {
    latestRef.current = {
      intensities,
      selected,
      accent,
      isDark,
      reducedMotion,
      onSelect,
      onFacingChange,
    };
  }, [intensities, selected, accent, isDark, reducedMotion, onSelect, onFacingChange]);

  // Sync shader uniform goals whenever workout intensities, selected muscle, or theme changes.
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.selected = selected;
    rt.reducedMotion = reducedMotion;

    for (let i = 0; i < MUSCLE_COUNT; i++) {
      const id = ACTIVITY_GROUP_IDS[i];
      computeChannelGoal(id, intensities[id] ?? 0, selected, accent, isDark, rt.goals[i]);
    }
    applyThemeUniforms(rt, accent, isDark);
  }, [intensities, selected, accent, isDark, reducedMotion]);

  // Programmatic smooth rotation (FRONT / BACK toggle or tapping a muscle row in the breakdown list).
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt || targetYaw === null || targetYaw === undefined) return;
    rt.autoYaw = targetYaw;
    rt.velYaw = 0;
  }, [targetYaw, targetNonce]);

  // Clean up GPU buffers, materials, and animation loop on unmount.
  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const rt = runtimeRef.current;
      if (rt) {
        rt.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material?.dispose();
            }
          }
        });
        rt.renderer.dispose();
        runtimeRef.current = null;
      }
    };
  }, []);

  const handleTap = useCallback((x: number, y: number) => {
    const rt = runtimeRef.current;
    const { width, height: h } = layoutRef.current;
    if (!rt || width <= 0 || h <= 0) return;

    rt.ndc.set((x / width) * 2 - 1, -(y / h) * 2 + 1);
    rt.bodyGroup.updateMatrixWorld(true);
    rt.camera.updateMatrixWorld(true);
    rt.raycaster.setFromCamera(rt.ndc, rt.camera);

    const hits = rt.raycaster.intersectObject(rt.bodyMesh, false);
    const hit = hits[0];
    const face = hit?.face;
    if (!hit || !face) {
      if (latestRef.current.selected !== null) {
        haptic.tap();
        latestRef.current.onSelect(null);
      }
      return;
    }

    rt.invWorld.copy(rt.bodyMesh.matrixWorld).invert();
    rt.localHit.copy(hit.point).applyMatrix4(rt.invWorld);

    const rawName = resolveMannequinHitMuscle(
      rt.model,
      rt.localHit,
      face.a,
      face.b,
      face.c,
    );
    const picked = rawName && MUSCLE_SET.has(rawName) ? (rawName as ActivityGroupId) : null;

    haptic.tap();
    if (picked) {
      latestRef.current.onSelect(picked === latestRef.current.selected ? null : picked);
    } else if (latestRef.current.selected !== null) {
      latestRef.current.onSelect(null);
    }
  }, []);

  // Horizontal pan rotates 360° smoothly; vertical swipes outside horizontal pan yield to ScrollView.
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-5, 5],
    failOffsetY: [-20, 20],
    activeCursor: 'grab',
    onActivate: (e) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      rt.dragging = true;
      rt.autoYaw = null;
      rt.velYaw = 0;
      rt.lastDragX = e.translationX;
      rt.lastDragY = e.translationY;
    },
    onUpdate: (e) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      const dx = e.translationX - rt.lastDragX;
      const dy = e.translationY - rt.lastDragY;
      rt.lastDragX = e.translationX;
      rt.lastDragY = e.translationY;

      const deltaYaw = dx * 0.012;
      rt.yaw += deltaYaw;
      rt.pitch = Math.max(-0.22, Math.min(0.24, rt.pitch + dy * 0.0026));
      rt.velYaw = rt.velYaw * 0.55 + deltaYaw * 60 * 0.45;
    },
    onDeactivate: (e) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      rt.dragging = false;
      const flick = (e.velocityX || 0) * 0.006;
      if (Math.abs(flick) > Math.abs(rt.velYaw)) {
        rt.velYaw = Math.max(-10, Math.min(10, flick));
      } else {
        rt.velYaw = Math.max(-10, Math.min(10, rt.velYaw));
      }
    },
    onFinalize: () => {
      const rt = runtimeRef.current;
      if (rt) rt.dragging = false;
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 10,
    maxDuration: 320,
    onDeactivate: (e) => {
      if (!e.canceled) handleTap(e.x, e.y);
    },
  });

  const gesture = useExclusiveGestures(pan, tap);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      const bw = Math.max(1, gl.drawingBufferWidth);
      const bh = Math.max(1, gl.drawingBufferHeight);

      const glWithCanvas = gl as ExpoWebGLRenderingContext & { canvas?: HTMLCanvasElement };
      const canvas =
        glWithCanvas.canvas ??
        ({
          width: bw,
          height: bh,
          clientWidth: bw,
          clientHeight: bh,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as HTMLCanvasElement);

      const renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl as unknown as WebGLRenderingContext,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(bw, bh, false);
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();

      // 33° architectural portrait camera framed with generous headroom beneath top HUD chips.
      const camera = new THREE.PerspectiveCamera(33, bw / bh, 0.1, 20);
      camera.position.set(0, 0.15, 4.46);
      camera.lookAt(0, 0.09, 0);

      const bodyGroup = new THREE.Group();
      scene.add(bodyGroup);

      // Decode bundled offline GZM2 sculptural athletic mannequin (1 seamless draw call).
      const model = decodeAnatomyGzm2(anatomyMeshJson.data);

      const dark = latestRef.current.isDark;
      const accentHex = latestRef.current.accent;

      const uMuscleState: THREE.Vector4[] = [];
      const uMuscleColor: THREE.Color[] = [];
      const goals: MuscleChannelGoal[] = [];

      for (let i = 0; i < MUSCLE_COUNT; i++) {
        const id = ACTIVITY_GROUP_IDS[i];
        const goal: MuscleChannelGoal = {
          color: new THREE.Color(),
          alpha: 0,
          glow: 0,
          selected: 0,
        };
        computeChannelGoal(
          id,
          latestRef.current.intensities[id] ?? 0,
          latestRef.current.selected,
          accentHex,
          dark,
          goal,
        );
        goals.push(goal);
        uMuscleColor.push(goal.color.clone());
        uMuscleState.push(new THREE.Vector4(goal.alpha, goal.glow, goal.selected, id === 'glutes' ? 1 : 0));
      }

      const uniforms: SceneRuntime['uniforms'] = {
        uMuscleState: { value: uMuscleState },
        uMuscleColor: { value: uMuscleColor },
        uSkinLight: { value: new THREE.Color() },
        uSkinShadow: { value: new THREE.Color() },
        uShortsColor: { value: new THREE.Color() },
        uWaistbandColor: { value: new THREE.Color() },
        uRimColor: { value: new THREE.Color() },
        uAccentLinear: { value: new THREE.Color() },
        uRimStrength: { value: dark ? 0.88 : 0.42 },
        uIsDark: { value: dark ? 1 : 0 },
        uHasSelection: { value: latestRef.current.selected ? 1 : 0 },
        uPulse: { value: 0 },
      };

      const bodyMat = new THREE.ShaderMaterial({
        vertexShader: MANNEQUIN_VERT,
        fragmentShader: MANNEQUIN_FRAG,
        uniforms,
      });

      const bodyMesh = new THREE.Mesh(model.geometry, bodyMat);
      bodyMesh.name = 'mannequin_body';
      bodyGroup.add(bodyMesh);

      // Minimal architectural studio floor pedestal beneath the feet.
      const ringGeo = new THREE.RingGeometry(0.47, 0.492, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: dark ? 0.26 : 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.015;
      scene.add(ring);

      const discGeo = new THREE.CircleGeometry(0.47, 56);
      const discMat = new THREE.MeshBasicMaterial({
        color: dark ? '#9AB4E8' : '#111112',
        transparent: true,
        opacity: dark ? 0.045 : 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = -1.017;
      scene.add(disc);

      const rt: SceneRuntime = {
        bodyGroup,
        bodyMesh,
        model,
        camera,
        renderer,
        scene,
        uniforms,
        goals,
        stageMaterials: { ring: ringMat, disc: discMat },
        raycaster: new THREE.Raycaster(),
        ndc: new THREE.Vector2(),
        invWorld: new THREE.Matrix4(),
        localHit: new THREE.Vector3(),
        yaw: 0.14, // subtle 8° sculptural hero stance on open
        pitch: 0.025,
        velYaw: 0,
        dragging: false,
        lastDragX: 0,
        lastDragY: 0,
        autoYaw: null,
        lastFacing: 'front',
        clockElapsed: 0,
        selected: latestRef.current.selected,
        reducedMotion: latestRef.current.reducedMotion,
      };
      applyThemeUniforms(rt, accentHex, dark);
      runtimeRef.current = rt;

      let lastW = bw;
      let lastH = bh;
      let prevTime = Date.now();

      const tick = () => {
        if (disposedRef.current) return;
        rafRef.current = requestAnimationFrame(tick);

        const now = Date.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
        prevTime = now;
        rt.clockElapsed += dt;

        // Keep WebGL viewport & aspect synchronized on Web layout resize.
        const curW = gl.drawingBufferWidth;
        const curH = gl.drawingBufferHeight;
        if (curW > 0 && curH > 0 && (curW !== lastW || curH !== lastH)) {
          lastW = curW;
          lastH = curH;
          renderer.setSize(curW, curH, false);
          camera.aspect = curW / curH;
          camera.updateProjectionMatrix();
        }

        if (!rt.dragging) {
          if (rt.autoYaw !== null) {
            const diff = shortestAngleDiff(rt.yaw, rt.autoYaw);
            if (Math.abs(diff) < 0.003) {
              rt.yaw = rt.autoYaw;
              rt.autoYaw = null;
            } else {
              rt.yaw += diff * (1 - Math.exp(-8.5 * dt));
            }
          } else if (Math.abs(rt.velYaw) > 0.004) {
            rt.yaw += rt.velYaw * dt;
            rt.velYaw *= Math.exp(-5.4 * dt);
          } else {
            rt.velYaw = 0;
          }

          rt.pitch += (0.025 - rt.pitch) * (1 - Math.exp(-5.0 * dt));
        }

        rt.bodyGroup.rotation.y = rt.yaw;
        rt.bodyGroup.rotation.x = rt.pitch;

        const facing: 'front' | 'back' = Math.cos(rt.yaw) >= 0 ? 'front' : 'back';
        if (facing !== rt.lastFacing) {
          rt.lastFacing = facing;
          latestRef.current.onFacingChange?.(facing);
        }

        // Smooth per-muscle uniform interpolation (zero vertex uploads, 1 draw call).
        const blend = rt.reducedMotion ? 1 : 1 - Math.exp(-9.5 * dt);
        const pulse = rt.reducedMotion ? 0 : Math.sin(rt.clockElapsed * 3.2) * 0.5 + 0.5;
        rt.uniforms.uPulse.value = pulse;

        const hasSelGoal = rt.selected !== null ? 1 : 0;
        rt.uniforms.uHasSelection.value += (hasSelGoal - rt.uniforms.uHasSelection.value) * blend;

        for (let i = 0; i < MUSCLE_COUNT; i++) {
          const g = rt.goals[i];
          const c = rt.uniforms.uMuscleColor.value[i];
          const s = rt.uniforms.uMuscleState.value[i];
          c.lerp(g.color, blend);
          s.x += (g.alpha - s.x) * blend;
          const pulseBoost = g.selected > 0.5 ? (pulse - 0.5) * 0.14 : 0;
          s.y += (Math.max(0, g.glow + pulseBoost) - s.y) * blend;
          s.z += (g.selected - s.z) * blend;
        }

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setGlError(true);
    }
  }, []);

  if (glError) {
    return <View style={{ height, alignItems: 'center', justifyContent: 'center' }} />;
  }

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ width: '100%', height, overflow: 'hidden' }}
        onLayout={(e) => {
          layoutRef.current = {
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          };
        }}
      >
        <GLView
          style={StyleSheet.absoluteFill}
          msaaSamples={4}
          onContextCreate={onContextCreate}
        />
      </View>
    </GestureDetector>
  );
}
