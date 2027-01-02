import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useFrameCallback, useSharedValue, withDelay, withTiming, type FrameInfo, type SharedValue } from 'react-native-reanimated';

import { STRETCH_ART } from '@/data/stretchArt';
import type { Stretch } from '@/data/stretches';
import { poseAt, repPose, type Part } from '@/lib/stretchPose';
import { ACCENTS, useTheme } from '@/theme';

/** The colour of the worked muscles: the accent, but light steel does not show on the light grey figure. */
export function useMuscleColor(): string {
  const { accent, accentKey } = useTheme();
  return accentKey === 'steel' ? ACCENTS.steel.light : accent;
}

/** What the figure stands on: nothing in the dark; in the light theme it needs a darker ground to stand out. */
export function useStage(): string {
  const { c, isDark } = useTheme();
  return isDark ? 'transparent' : c.surface3;
}

/** The stretch itself, standing still on a tile: for lists. */
export function StretchStill({ id, width, height }: { id: string; width: number; height: number }) {
  const { c, isDark } = useTheme();
  const accent = useMuscleColor();
  const art = STRETCH_ART[id];
  // the picture has room for the whole movement; here only the stretch itself is fitted into the tile
  const [x, y, w, h] = art.seen;
  const k = Math.min((width - 8) / w, (height - 8) / h);
  const place = { position: 'absolute', left: (width - w * k) / 2 - x * k, top: (height - h * k) / 2 - y * k, width: art.w * k, height: art.h * k } as const;
  return (
    <View style={{ width, height, borderRadius: 14, overflow: 'hidden', backgroundColor: isDark ? c.bgElevated : c.surface3 }}>
      <Image source={art.still} contentFit="contain" style={place} />
      <Image source={art.stillTint} tintColor={accent} contentFit="contain" style={place} />
    </View>
  );
}

/** One frame of a sheet: the sheet slides behind a window the size of a frame. */
function Sheet({ source, tint, w, h, n, cols, at, onDisplay }: { source: number; tint?: string; w: number; h: number; n: number; cols: number; at: SharedValue<number>; onDisplay: () => void }) {
  const size = { width: w * cols, height: h * Math.ceil(n / cols) };
  const slide = useAnimatedStyle(() => {
    const k = Math.round(at.value * (n - 1));
    return { transform: [{ translateX: -(k % cols) * w }, { translateY: -Math.floor(k / cols) * h }] };
  });
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }}>
      <Animated.View style={[size, slide]}>
        <Image source={source} tintColor={tint} contentFit="fill" onDisplay={onDisplay} style={size} />
      </Animated.View>
    </View>
  );
}

/**
 * The moving model of an exercise, as large as fits. `at` is how far the movement is: 0 the starting position,
 * 1 the stretch. `glow` is how bright the worked muscles are. `mirror` shows the right side.
 */
export const StretchModel = memo(function StretchModel({ id, width, height, at, glow, mirror = false }: { id: string; width: number; height: number; at: SharedValue<number>; glow?: SharedValue<number>; mirror?: boolean }) {
  const accent = useMuscleColor();
  const art = STRETCH_ART[id];
  // a cell is a whole number of device pixels, so a frame never shows a sliver of the next one
  const px = PixelRatio.get();
  const cell = Math.max(1, Math.floor(Math.min(width / art.w, height / art.h) * px)) / px;
  const [x, y, w, h] = art.box.map((v) => v * cell);

  const [base, setBase] = useState(false);
  const [tint, setTint] = useState(false);
  const loaded = base && tint;
  // the sharper picture of the stretch stands in until the sheets are there, and comes back whenever the model holds still
  const still = useSharedValue(1);
  useAnimatedReaction(
    () => !loaded || at.value === 1,
    (on, was) => {
      if (on === was) return;
      if (!on) still.set(0);
      else if (was !== null) still.set(withDelay(600, withTiming(1, { duration: 240 })));
    },
    [loaded],
  );
  const stillStyle = useAnimatedStyle(() => ({ opacity: still.value }));
  // the muscles light up on the way into the stretch
  const light = useAnimatedStyle(() => ({ opacity: (0.78 + 0.22 * at.value) * (glow ? glow.value : 1) }));

  return (
    <View style={{ width: art.w * cell, height: art.h * cell, pointerEvents: 'none', transform: [{ scaleX: mirror ? -1 : 1 }] }}>
      <Sheet source={art.base} w={art.w * cell} h={art.h * cell} n={art.n} cols={art.cols} at={at} onDisplay={() => setBase(true)} />
      <Animated.View style={[{ position: 'absolute', left: x, top: y }, light]}>
        <Sheet source={art.tint} tint={accent} w={w} h={h} n={art.n} cols={art.boxCols} at={at} onDisplay={() => setTint(true)} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, stillStyle]}>
        <Image source={art.still} contentFit="fill" style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, light]}>
          <Image source={art.stillTint} tintColor={accent} contentFit="fill" style={StyleSheet.absoluteFill} />
        </Animated.View>
      </Animated.View>
    </View>
  );
});

/** Seconds since the last frame; after a stop the clock goes on from where it was. */
const since = (f: FrameInfo) => {
  'worklet';
  return Math.min(100, f.timeSincePreviousFrame ?? 0) / 1000;
};

/** Plays an exercise over and over while `running`, beginning at the stretch. */
export function useStretchLoop(s: Stretch, running: boolean): SharedValue<number> {
  const at = useSharedValue(1);
  const t = useSharedValue(0);
  // a hold goes in, stays a while and comes out again
  const [tempo, stay] = 'reps' in s.dose ? [s.dose.tempo, 0.08] : [7, 0.4];
  const frame = useFrameCallback(
    useCallback(
      (f: FrameInfo) => {
        'worklet';
        t.set(t.get() + since(f));
        // the far end of a repetition is where its stay begins
        at.set(repPose(t.get() + (tempo * (0.92 - stay)) / 2, tempo, stay));
      },
      [at, t, tempo, stay],
    ),
    running,
  );
  useEffect(() => frame.setActive(running), [frame, running]);
  return at;
}

/** Plays the part of the routine that runs now. `from` is how much of it is over, seconds; it is read when the part starts, stops or goes on. */
export function useStretchPart(key: string, part: Part, from: number, running: boolean): { at: SharedValue<number>; glow: SharedValue<number> } {
  const at = useSharedValue(1);
  const glow = useSharedValue(1);
  const t = useSharedValue(0);
  const now = useSharedValue({ part, running: false });
  useEffect(() => {
    // a new position begins with its picture
    if (!from && (part.kind === 'ready' || part.kind === 'switch')) at.set(1);
    t.set(from);
    now.set({ part, running });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [key, running]);
  useFrameCallback(
    useCallback(
      (f: FrameInfo) => {
        'worklet';
        const dt = since(f);
        const { part: p, running: go } = now.get();
        if (!go) return;
        t.set(t.get() + dt);
        // after a skip it moves over to the new pose instead of jumping there
        const to = poseAt(p, t.get());
        const gap = to - at.get();
        at.set(Math.abs(gap) <= dt * 2 ? to : at.get() + Math.sign(gap) * dt * 2);
        // the muscles breathe while you hold
        const light = p.kind === 'work' && !p.tempo ? 0.84 + 0.16 * Math.cos((t.get() * 2 * Math.PI) / 3.2) : 1;
        glow.set(glow.get() + (light - glow.get()) * Math.min(1, dt * 6));
      },
      [at, glow, t, now],
    ),
  );
  return { at, glow };
}
