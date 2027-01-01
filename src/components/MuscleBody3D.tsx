import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import * as THREE from 'three';

import { MuscleCallout } from '@/components/MuscleCallout';
import anatomyMeshJson from '@/data/anatomyMesh.json';
import {
  decodeAnatomyGzm2,
  muscleAnchors,
  resolveMannequinHitMuscle,
  type DecodedMannequinModel,
  type MuscleAnchor,
} from '@/lib/anatomyMeshLoader';
import { haptic } from '@/lib/haptics';
import { MANNEQUIN_FRAG, MANNEQUIN_VERT } from '@/lib/mannequinShader';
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
  /** Written beside the selected muscle, on a line that comes out of it. */
  callout?: { title: string; value: string; unit: string } | null;
}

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
    uAbsIdx: { value: number };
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
  /** Where the label line of the selected muscle can start. */
  anchors: Record<string, MuscleAnchor[]>;
  /**
   * The line as drawn now: its start, the side its label is on, how visible it is, which point it
   * uses, and what the overlay was last told (so a still model sends it nothing).
   */
  line: { x: number; y: number; side: 'left' | 'right'; show: number; anchor: number; muscle: ActivityGroupId | null; sentX: number; sentY: number; sentShow: number };
}

const _tmpAccent = new THREE.Color();
const _tmpWarmPeak = new THREE.Color();
const _tmpMuted = new THREE.Color();

function shortestAngleDiff(from: number, to: number): number {
  return (((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

const _point = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _toCamera = new THREE.Vector3();

/**
 * Where the selected muscle shows on the stage right now (in points), or null while it is turned away.
 * Of its points the one facing the camera most wins, the right half on a tie; the one in use is
 * held on to so the line doesn't jump about.
 */
function locateMuscle(rt: SceneRuntime, width: number, height: number): { x: number; y: number } | null {
  const anchors = rt.selected ? rt.anchors[rt.selected] : undefined;
  if (!anchors || width <= 0) return null;
  rt.bodyGroup.updateMatrixWorld(true);

  let best = -1;
  let bestScore = -Infinity;
  let bestFacing = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < anchors.length; i++) {
    _point.fromArray(anchors[i].point).applyMatrix4(rt.bodyMesh.matrixWorld);
    _normal.fromArray(anchors[i].normal).transformDirection(rt.bodyMesh.matrixWorld);
    const facing = _normal.dot(_toCamera.copy(rt.camera.position).sub(_point).normalize());
    _point.project(rt.camera);
    const score = facing + 0.3 * _point.x + (i === rt.line.anchor && rt.line.muscle === rt.selected ? 0.25 : 0);
    if (score > bestScore) {
      best = i;
      bestScore = score;
      bestFacing = facing;
      x = ((_point.x + 1) / 2) * width;
      y = ((1 - _point.y) / 2) * height;
    }
  }
  if (bestFacing < 0.25) return null;
  rt.line.anchor = best;
  return { x, y };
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
  callout = null,
}: MuscleBody3DProps) {
  const { isDark, accent } = useTheme();
  const reducedMotion = useReducedMotion();
  const [glError, setGlError] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);
  const [lineSide, setLineSide] = useState<'left' | 'right'>('right');
  const lineX = useSharedValue(0);
  const lineTop = useSharedValue(0);
  const lineShow = useSharedValue(0);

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
        uAbsIdx: { value: model.muscleNames.indexOf('abs') + 1 },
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
        anchors: muscleAnchors(model),
        line: { x: 0, y: 0, side: 'right', show: 0, anchor: -1, muscle: null, sentX: 0, sentY: 0, sentShow: 0 },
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

        // the label line follows its muscle as the body turns
        const at = locateMuscle(rt, layoutRef.current.width, layoutRef.current.height);
        const line = rt.line;
        if (at) {
          // a newly picked muscle, or one coming back into view, starts where it is
          const fresh = line.muscle !== rt.selected || line.show < 0.05;
          const follow = fresh || rt.reducedMotion ? 1 : 1 - Math.exp(-16 * dt);
          line.x = Math.abs(at.x - line.x) < 0.1 ? at.x : line.x + (at.x - line.x) * follow;
          line.y = Math.abs(at.y - line.y) < 0.1 ? at.y : line.y + (at.y - line.y) * follow;
          line.muscle = rt.selected;
          // the label goes to the muscle's side of the body; the margin stops it flickering at the middle
          const middle = layoutRef.current.width / 2;
          const side = at.x > middle + 8 ? 'right' : at.x < middle - 8 ? 'left' : line.side;
          if (side !== line.side) {
            line.side = side;
            setLineSide(side);
          }
          if (line.x !== line.sentX) lineX.set((line.sentX = line.x));
          if (line.y !== line.sentY) lineTop.set((line.sentY = line.y));
        }
        const show = at ? 1 : 0;
        line.show = rt.reducedMotion || Math.abs(show - line.show) < 0.01 ? show : line.show + (show - line.show) * (1 - Math.exp(-12 * dt));
        if (line.show !== line.sentShow) lineShow.set((line.sentShow = line.show));

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setGlError(true);
    }
  }, [lineX, lineTop, lineShow]);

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
          setStageWidth(e.nativeEvent.layout.width);
        }}
      >
        <GLView
          style={StyleSheet.absoluteFill}
          msaaSamples={4}
          onContextCreate={onContextCreate}
        />
        {selected && callout && stageWidth > 0 ? (
          <MuscleCallout
            x={lineX}
            y={lineTop}
            show={lineShow}
            side={lineSide}
            width={stageWidth}
            height={height}
            title={callout.title}
            value={callout.value}
            unit={callout.unit}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
}
