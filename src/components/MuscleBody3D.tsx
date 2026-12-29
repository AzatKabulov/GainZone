import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import * as THREE from 'three';

import anatomyMeshJson from '@/data/anatomyMesh.json';
import { decodeAnatomyGzm1 } from '@/lib/anatomyMeshLoader';
import { haptic } from '@/lib/haptics';
import {
  ACTIVITY_GROUP_IDS,
  activityColorHex,
  type ActivityGroupId,
} from '@/lib/muscleActivity';
import { useTheme } from '@/theme';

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

interface TargetStyle {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  roughness: number;
}

interface SceneRuntime {
  bodyGroup: THREE.Group;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  allMeshes: THREE.Mesh[];
  muscleMeshes: Map<ActivityGroupId, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
  muscleTargets: Map<ActivityGroupId, TargetStyle>;
  baseMaterials: {
    body?: THREE.MeshStandardMaterial;
    tendon?: THREE.MeshStandardMaterial;
    bone?: THREE.MeshStandardMaterial;
    ring?: THREE.MeshBasicMaterial;
    disc?: THREE.MeshBasicMaterial;
  };
  lights: {
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    bounce: THREE.DirectionalLight;
  };
  raycaster: THREE.Raycaster;
  ndc: THREE.Vector2;
  /** Current turntable rotation in radians (0 = front/+Z, PI = back/-Z). */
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

function shortestAngleDiff(from: number, to: number): number {
  const diff = ((to - from + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return diff;
}

function computeTargetStyle(
  id: ActivityGroupId,
  intensity: number,
  selected: ActivityGroupId | null,
  accentHex: string,
  isDark: boolean,
  out: TargetStyle,
) {
  const isSelected = selected === id;
  const hasSelection = selected !== null;
  const dim = hasSelection && !isSelected;

  const baseHex = activityColorHex(intensity, accentHex, isDark);
  out.color.set(baseHex);

  if (intensity > 0.001) {
    out.emissive.set(accentHex);
  } else {
    out.emissive.set(isSelected ? accentHex : '#000000');
  }

  let emissiveStrength = intensity > 0.001 ? Math.pow(intensity, 2.0) * (isDark ? 0.28 : 0.12) : 0;
  let roughness = intensity > 0.001 ? 0.54 - intensity * 0.2 : 0.56;

  if (isSelected) {
    // Crisp, sculptural highlight that preserves 3D anatomical shading grooves on both trained and 0-set muscles.
    const highlightTint = new THREE.Color(isDark ? '#FFF5EE' : accentHex);
    if (intensity <= 0.001) {
      out.color.set(accentHex).lerp(new THREE.Color(isDark ? '#1A1B20' : '#111112'), isDark ? 0.12 : 0.08);
      emissiveStrength = isDark ? 0.22 : 0.12;
    } else {
      out.color.lerp(highlightTint, isDark ? 0.12 : 0.08);
      emissiveStrength = Math.min(isDark ? 0.34 : 0.18, emissiveStrength + 0.14);
    }
    roughness = 0.3;
  } else if (dim) {
    // Pull back unselected regions cleanly so the selected muscle commands unmistakable visual focus.
    const neutral = new THREE.Color(isDark ? '#24262C' : '#C8C3B9');
    out.color.lerp(neutral, intensity > 0.001 ? 0.56 : 0.38);
    emissiveStrength *= 0.14;
    roughness = Math.min(0.68, roughness + 0.12);
  }

  out.emissiveIntensity = emissiveStrength;
  out.roughness = roughness;
}

/**
 * Real interactive 3D anatomical human body rendered via Three.js + Expo GL.
 * Supports smooth 360° touch/mouse rotation with inertia, anterior/posterior transitions,
 * per-muscle raycast selection, and smooth color-intensity transitions driven by training data.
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

  // Keep latest props accessible from imperative GL loop & gesture callbacks without re-creating context.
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

  // Sync target colors, materials, and lighting whenever data, selection, or theme changes.
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.selected = selected;
    rt.reducedMotion = reducedMotion;

    for (const id of ACTIVITY_GROUP_IDS) {
      const target = rt.muscleTargets.get(id);
      if (target) {
        computeTargetStyle(id, intensities[id] ?? 0, selected, accent, isDark, target);
      }
    }

    if (rt.baseMaterials.body) {
      rt.baseMaterials.body.color.set(isDark ? '#2D2F36' : '#B8B3A9');
    }
    if (rt.baseMaterials.tendon) {
      rt.baseMaterials.tendon.color.set(isDark ? '#454851' : '#CBC6BC');
    }
    if (rt.baseMaterials.bone) {
      rt.baseMaterials.bone.color.set(isDark ? '#363840' : '#C1BCB2');
    }
    if (rt.baseMaterials.ring) {
      rt.baseMaterials.ring.color.set(accent);
      rt.baseMaterials.ring.opacity = isDark ? 0.24 : 0.3;
    }
    if (rt.baseMaterials.disc) {
      rt.baseMaterials.disc.color.set(isDark ? '#FFFFFF' : '#111112');
      rt.baseMaterials.disc.opacity = isDark ? 0.035 : 0.05;
    }

    rt.lights.hemi.color.set(isDark ? '#F5F7FF' : '#FFFFFF');
    rt.lights.hemi.groundColor.set(isDark ? '#24262E' : '#8E887E');
    rt.lights.hemi.intensity = isDark ? 0.95 : 1.3;
    rt.lights.key.intensity = isDark ? 2.05 : 1.8;
    rt.lights.fill.intensity = isDark ? 0.95 : 0.9;
    rt.lights.rim.intensity = isDark ? 1.55 : 0.95;
    rt.renderer.toneMappingExposure = isDark ? 1.18 : 1.06;
  }, [intensities, selected, accent, isDark, reducedMotion]);

  // Programmatic smooth rotation (FRONT / BACK button or tapping a muscle row in the breakdown list).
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

    // Test all opaque body meshes non-recursively so front geometry occludes back muscles accurately.
    const hits = rt.raycaster.intersectObjects(rt.allMeshes, false);
    if (!hits.length) {
      if (latestRef.current.selected !== null) {
        haptic.tap();
        latestRef.current.onSelect(null);
      }
      return;
    }

    const first = hits[0];
    let picked = (first.object.userData.muscleId as ActivityGroupId | undefined) ?? null;

    // If the ray grazes a razor-thin superficial tendon strip (e.g. linea alba or thoracolumbar fascia)
    // right in front of a muscle belly (< 0.025 world units), resolve to that underlying superficial muscle.
    if (!picked && first.object.userData.partId === 'base_tendon' && hits.length > 1) {
      const second = hits[1];
      if (second.distance - first.distance < 0.025 && second.object.userData.muscleId) {
        picked = second.object.userData.muscleId as ActivityGroupId;
      }
    }

    haptic.tap();
    if (picked) {
      latestRef.current.onSelect(picked === latestRef.current.selected ? null : picked);
    } else if (latestRef.current.selected !== null) {
      latestRef.current.onSelect(null);
    }
  }, []);

  // Horizontal pan rotates the 3D body smoothly 360°; vertical swipes outside horizontal drag yield cleanly to ScrollView.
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
      rt.pitch = Math.max(-0.24, Math.min(0.26, rt.pitch + dy * 0.0028));
      // Smooth exponential estimate of angular velocity for crisp release momentum.
      rt.velYaw = rt.velYaw * 0.55 + (deltaYaw * 60) * 0.45;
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

      // On Web, gl.canvas is the real HTMLCanvasElement; on Native expo-gl, supply a minimal shim.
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
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = latestRef.current.isDark ? 1.18 : 1.06;

      const scene = new THREE.Scene();

      // 34° architectural portrait FOV framed with generous clearance beneath the top HUD overlay.
      const camera = new THREE.PerspectiveCamera(34, bw / bh, 0.1, 20);
      camera.position.set(0, 0.1, 4.18);
      camera.lookAt(0, 0.06, 0);

      // Studio 4-point lighting rig (fixed in camera space so front and back sculpt identically as you orbit).
      const dark = latestRef.current.isDark;
      const hemi = new THREE.HemisphereLight(dark ? '#F5F7FF' : '#FFFFFF', dark ? '#24262E' : '#8E887E', dark ? 0.95 : 1.3);
      scene.add(hemi);

      const key = new THREE.DirectionalLight('#FFF8F0', dark ? 2.05 : 1.8);
      key.position.set(2.5, 3.1, 3.6);
      scene.add(key);

      const fill = new THREE.DirectionalLight('#D6E4F4', dark ? 0.95 : 0.9);
      fill.position.set(-2.9, 0.9, 2.3);
      scene.add(fill);

      const rim = new THREE.DirectionalLight('#E8EEFF', dark ? 1.55 : 0.95);
      rim.position.set(-0.35, 2.6, -3.5);
      scene.add(rim);

      const bounce = new THREE.DirectionalLight('#9AA2B2', 0.38);
      bounce.position.set(0, -2.5, 1.5);
      scene.add(bounce);

      const bodyGroup = new THREE.Group();
      scene.add(bodyGroup);

      // Decode bundled offline GZM1 anatomical model (13 selectable muscle groups + 3 sculptural context layers).
      const decoded = decodeAnatomyGzm1(anatomyMeshJson.data);
      const allMeshes: THREE.Mesh[] = [];
      const muscleMeshes = new Map<ActivityGroupId, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>();
      const muscleTargets = new Map<ActivityGroupId, TargetStyle>();
      const baseMaterials: SceneRuntime['baseMaterials'] = {};

      for (const part of decoded.parts) {
        if (MUSCLE_SET.has(part.id)) {
          const mid = part.id as ActivityGroupId;
          const target: TargetStyle = {
            color: new THREE.Color(),
            emissive: new THREE.Color(),
            emissiveIntensity: 0,
            roughness: 0.5,
          };
          computeTargetStyle(
            mid,
            latestRef.current.intensities[mid] ?? 0,
            latestRef.current.selected,
            latestRef.current.accent,
            latestRef.current.isDark,
            target,
          );
          muscleTargets.set(mid, target);

          const mat = new THREE.MeshStandardMaterial({
            color: target.color.clone(),
            emissive: target.emissive.clone(),
            emissiveIntensity: target.emissiveIntensity,
            roughness: target.roughness,
            metalness: 0.08,
          });
          const mesh = new THREE.Mesh(part.geometry, mat);
          mesh.name = mid;
          mesh.userData = { partId: mid, muscleId: mid };
          bodyGroup.add(mesh);
          allMeshes.push(mesh);
          muscleMeshes.set(mid, mesh);
        } else {
          let mat: THREE.MeshStandardMaterial;
          if (part.id === 'base_tendon') {
            mat = new THREE.MeshStandardMaterial({
              color: dark ? '#454851' : '#CBC6BC',
              roughness: 0.46,
              metalness: 0.12,
              polygonOffset: true,
              polygonOffsetFactor: 1.5,
              polygonOffsetUnits: 1.5,
            });
            baseMaterials.tendon = mat;
          } else if (part.id === 'base_bone') {
            mat = new THREE.MeshStandardMaterial({
              color: dark ? '#363840' : '#C1BCB2',
              roughness: 0.56,
              metalness: 0.1,
              polygonOffset: true,
              polygonOffsetFactor: 2.5,
              polygonOffsetUnits: 2.5,
            });
            baseMaterials.bone = mat;
          } else {
            mat = new THREE.MeshStandardMaterial({
              color: dark ? '#2D2F36' : '#B8B3A9',
              roughness: 0.62,
              metalness: 0.08,
              polygonOffset: true,
              polygonOffsetFactor: 1.0,
              polygonOffsetUnits: 1.0,
            });
            baseMaterials.body = mat;
          }
          const mesh = new THREE.Mesh(part.geometry, mat);
          mesh.name = part.id;
          mesh.userData = { partId: part.id };
          bodyGroup.add(mesh);
          allMeshes.push(mesh);
        }
      }

      // Subtle architectural turntable ring beneath the feet to anchor spatial orientation.
      const ringGeo = new THREE.RingGeometry(0.46, 0.482, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: latestRef.current.accent,
        transparent: true,
        opacity: dark ? 0.24 : 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.02;
      scene.add(ring);
      baseMaterials.ring = ringMat;

      const discGeo = new THREE.CircleGeometry(0.46, 48);
      const discMat = new THREE.MeshBasicMaterial({
        color: dark ? '#FFFFFF' : '#111112',
        transparent: true,
        opacity: dark ? 0.035 : 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = -1.022;
      scene.add(disc);
      baseMaterials.disc = discMat;

      const rt: SceneRuntime = {
        bodyGroup,
        camera,
        renderer,
        scene,
        allMeshes,
        muscleMeshes,
        muscleTargets,
        baseMaterials,
        lights: { hemi, key, fill, rim, bounce },
        raycaster: new THREE.Raycaster(),
        ndc: new THREE.Vector2(),
        yaw: 0.14, // subtle sculptural 8° hero angle on first appearance
        pitch: 0.03,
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

        // Keep WebGL viewport & camera aspect synced with live drawing buffer dimensions (critical on Web resize).
        const curW = gl.drawingBufferWidth;
        const curH = gl.drawingBufferHeight;
        if (curW > 0 && curH > 0 && (curW !== lastW || curH !== lastH)) {
          lastW = curW;
          lastH = curH;
          renderer.setSize(curW, curH, false);
          camera.aspect = curW / curH;
          camera.updateProjectionMatrix();
        }

        // Rotation kinematics: programmatic shortest-arc focus OR release inertia + smooth pitch recovery.
        if (!rt.dragging) {
          if (rt.autoYaw !== null) {
            const diff = shortestAngleDiff(rt.yaw, rt.autoYaw);
            if (Math.abs(diff) < 0.003) {
              rt.yaw = rt.autoYaw;
              rt.autoYaw = null;
            } else {
              const step = 1 - Math.exp(-8.5 * dt);
              rt.yaw += diff * step;
            }
          } else if (Math.abs(rt.velYaw) > 0.004) {
            rt.yaw += rt.velYaw * dt;
            rt.velYaw *= Math.exp(-5.4 * dt);
          } else {
            rt.velYaw = 0;
          }

          // Gently settle vertical tilt back to neutral studio angle after drag release.
          rt.pitch += (0.03 - rt.pitch) * (1 - Math.exp(-5.0 * dt));
        }

        rt.bodyGroup.rotation.y = rt.yaw;
        rt.bodyGroup.rotation.x = rt.pitch;

        // Report front/back hemisphere flips only when crossing the midline.
        const facing: 'front' | 'back' = Math.cos(rt.yaw) >= 0 ? 'front' : 'back';
        if (facing !== rt.lastFacing) {
          rt.lastFacing = facing;
          latestRef.current.onFacingChange?.(facing);
        }

        // Smooth per-muscle material transitions (period switches & interactive selection).
        const blend = rt.reducedMotion ? 1 : 1 - Math.exp(-9.0 * dt);
        const pulse = rt.reducedMotion ? 0 : Math.sin(rt.clockElapsed * 3.4) * 0.065;

        for (const [id, mesh] of rt.muscleMeshes) {
          const target = rt.muscleTargets.get(id);
          if (!target) continue;
          const mat = mesh.material;
          mat.color.lerp(target.color, blend);
          mat.emissive.lerp(target.emissive, blend);
          const goalEmissive = target.emissiveIntensity + (rt.selected === id ? pulse : 0);
          mat.emissiveIntensity += (Math.max(0, goalEmissive) - mat.emissiveIntensity) * blend;
          mat.roughness += (target.roughness - mat.roughness) * blend;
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
