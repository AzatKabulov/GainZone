import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedReaction, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, Path, RadialGradient, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Display, displayWidth } from '@/components/Display';
import { alpha as withAlpha, fonts, useTheme } from '@/theme';
import { mixHex, pointAt, TAU, turnStart, turnTo, turnValue, valueAtPoint, verdict, type Turn } from '@/lib/dial';
import { haptic } from '@/lib/haptics';
import { shade } from '@/lib/productivity';

const ACircle = Animated.createAnimatedComponent(Circle);

/** Glow layers, widest first: how much wider than the ring, and the opacity in dark / light mode. */
const GLOW = [
  { extra: 20, dark: 0.04, light: 0.03 },
  { extra: 12, dark: 0.06, light: 0.045 },
  { extra: 5, dark: 0.1, light: 0.07 },
];

/**
 * A full ring painted as a conic gradient: 120 short arcs, each in its own colour of `ramp`.
 * SVG has no conic gradients, so this is built once (memoised) and the Dial just covers the part
 * of it that the rating hasn't reached.
 */
const GradientRing = memo(function GradientRing({ cx, R, stroke, ramp }: { cx: number; R: number; stroke: number; ramp: (t: number) => string }) {
  const N = 120;
  const segs = Array.from({ length: N }, (_, i) => {
    const a0 = (i / N) * TAU - Math.PI / 2;
    const a1 = ((i + 1) / N) * TAU - Math.PI / 2 + 0.014; // a hair of overlap hides the seams
    const x0 = cx + R * Math.cos(a0);
    const y0 = cx + R * Math.sin(a0);
    const x1 = cx + R * Math.cos(a1);
    const y1 = cx + R * Math.sin(a1);
    return { d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`, color: ramp((i + 0.5) / N) };
  });
  return (
    <G>
      {segs.map((sg, i) => (
        <Path key={i} d={sg.d} stroke={sg.color} strokeWidth={stroke} fill="none" />
      ))}
    </G>
  );
});

/**
 * A round slider for "how was the workout", the same ring as GrindZone's daily check-in:
 * grab it anywhere and turn it.
 *   - starts at 12 o'clock and fills clockwise, 0 → 100, with the number in the middle
 *   - the finger can turn it from anywhere: on the ring, inside it or well outside it. Only the angle
 *     around the centre counts, and only how much it *changes* (see `turnTo` in lib/dial), so it never
 *     jumps: not over 12 o'clock (0 and 100 are hard stops), not through the middle
 *   - touching the ring away from the knob puts the knob there; touching at the knob picks it up where it is
 *   - every percent is a light tick, every 10 a firmer notch, the ends a heavy bump
 *   - nothing is saved while turning; `onCommit` gets the final value when the finger lifts
 *
 * `value` is the saved rating (null = not rated).
 */
export function Dial({
  size,
  value,
  onCommit,
}: {
  size: number;
  value: number | null;
  onCommit: (v: number) => void;
}) {
  const { c, accent, isDark } = useTheme();

  const STROKE = Math.round(size * 0.07);
  const BAND = 10; // tick marks around the outside
  const cx = size / 2;
  const R = size / 2 - BAND - 14 - STROKE / 2;
  const circ = 2 * Math.PI * R;
  const KNOB = STROKE * 0.78;

  // The arc runs from a deeper tone of the accent to a brighter one (the other way round on light paper).
  const ramp = useMemo(() => {
    const [lo, hi] = isDark ? [shade(accent, 0.7), shade(accent, 1.24)] : [shade(accent, 1.22), shade(accent, 0.82)];
    return (t: number) => (t < 0.55 ? mixHex(lo, accent, t / 0.55) : mixHex(accent, hi, (t - 0.55) / 0.45));
  }, [accent, isDark]);

  // Too close to the centre the angle of a finger is noise, so a turn pauses there.
  const DEAD = R * 0.3;

  const p = useSharedValue(value ?? 0);
  const last = useSharedValue(Math.round(value ?? 0));
  const armed = useSharedValue(false);
  const turn = useSharedValue<Turn>({ u: value ?? 0, a: -1 });
  const grab = useSharedValue(0);
  const [shown, setShown] = useState(Math.round(value ?? 0));
  const [touched, setTouched] = useState(false);
  const rated = value !== null || touched;
  const lastHaptic = useRef(0);

  // Saved rating changed (± buttons, clear, sync): glide there. Never while a finger is
  // turning the ring: the finger decides, and the final value is saved when it lifts.
  useEffect(() => {
    if (armed.get()) return;
    p.set(withTiming(value ?? 0, { duration: 480, easing: Easing.out(Easing.cubic) }));
  }, [value, p, armed]);

  // Keep the number in the middle in step with the ring, whatever moved it.
  useAnimatedReaction(
    () => Math.round(p.get()),
    (v, prev) => {
      if (v !== prev) scheduleOnRN(setShown, v);
    },
  );

  const step = (v: number) => {
    const now = Date.now();
    if (v === 0 || v === 100) haptic.heavy();
    else if (v % 10 === 0) haptic.medium();
    else if (now - lastHaptic.current >= 28) haptic.tap();
    else return;
    lastHaptic.current = now;
  };
  const commit = (v: number) => {
    haptic.light();
    onCommit(v);
    // From here on the saved rating (`value`) says whether it is rated, so "Clear" really clears.
    setTouched(false);
  };

  const gesture = usePanGesture({
    minDistance: 0,
    // One finger only. With more, iOS reports the middle of all of them and Android switches to
    // whichever is first, either way a jump; a second finger ends the turn (and saves) instead.
    maxPointers: 1,
    onBegin: (e) => {
      'worklet';
      const dx = e.x - cx;
      const dy = e.y - cx;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // The ring and a generous margin around it; the middle belongs to the number.
      armed.set(dist > R * 0.45 && dist < size / 2 + 24);
      if (!armed.get()) return;
      grab.set(withSpring(1, { damping: 14, stiffness: 320 }));
      // Pick up the knob if the touch is on it, otherwise put the knob under the finger.
      const t = turnStart(p.get(), valueAtPoint(cx, cx, e.x, e.y));
      turn.set(t);
      const v = turnValue(t);
      p.set(v);
      scheduleOnRN(setTouched, true);
      const iv = Math.round(v);
      last.set(iv);
      scheduleOnRN(step, iv);
    },
    onUpdate: (e) => {
      'worklet';
      if (!armed.get()) return;
      const dx = e.x - cx;
      const dy = e.y - cx;
      const t = turnTo(turn.get(), valueAtPoint(cx, cx, e.x, e.y), Math.sqrt(dx * dx + dy * dy), DEAD);
      turn.set(t);
      const next = turnValue(t);
      p.set(next);
      const iv = Math.round(next);
      if (iv !== last.get()) {
        last.set(iv);
        scheduleOnRN(step, iv);
      }
    },
    onFinalize: () => {
      'worklet';
      if (!armed.get()) return;
      armed.set(false);
      grab.set(withSpring(0, { damping: 16, stiffness: 260 }));
      const v = Math.round(p.get());
      p.set(withTiming(v, { duration: 140 }));
      scheduleOnRN(commit, v);
    },
  });

  // Wide, faint arcs under the ring: the glow (a few stacked layers fade out softly).
  const glow = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get() / 100) }));
  // The gradient ring is always drawn in full; this track-coloured arc covers whatever is past the knob.
  const cover = useAnimatedProps(() => ({ strokeDasharray: `0 ${(circ * p.get()) / 100} ${circ} ${circ}` }));
  // Soft light in the middle that gets stronger as the rating goes up.
  const core = useAnimatedProps(() => ({ opacity: 0.3 + 0.7 * (p.get() / 100) }));
  // The knob: a halo, the bead and a dot in it, all riding the ring.
  const halo = useAnimatedProps(() => {
    const pt = pointAt(cx, cx, R, p.get());
    return { cx: pt.x, cy: pt.y, r: KNOB * (1.8 + 0.45 * grab.get()), opacity: 0.75 + 0.25 * grab.get() };
  });
  const bead = useAnimatedProps(() => {
    const pt = pointAt(cx, cx, R, p.get());
    return { cx: pt.x, cy: pt.y, r: KNOB * (1 + 0.18 * grab.get()) };
  });
  const dot = useAnimatedProps(() => {
    const pt = pointAt(cx, cx, R, p.get());
    return { cx: pt.x, cy: pt.y, r: KNOB * 0.3 };
  });

  const ticks = useMemo(
    () =>
      Array.from({ length: 50 }, (_, i) => {
        const v = i * 2;
        const a = (v / 100) * TAU - Math.PI / 2;
        const outer = size / 2 - 2;
        const inner = outer - (v === 0 ? 11 : i % 5 === 0 ? 8 : 4);
        return { v, major: i % 5 === 0, x1: cx + outer * Math.cos(a), y1: cx + outer * Math.sin(a), x2: cx + inner * Math.cos(a), y2: cx + inner * Math.sin(a) };
      }),
    [size, cx],
  );

  const BIG = Math.round(size * 0.36);
  const pctSize = Math.round(BIG * 0.38);
  const pctWidth = displayWidth('%', pctSize) + 4;

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ width: size, height: size }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Workout rating"
        accessibilityValue={{ min: 0, max: 100, now: shown }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onCommit(Math.max(0, Math.min(100, shown + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))}
      >
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="dialCore" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={accent} stopOpacity={isDark ? 0.2 : 0.14} />
              <Stop offset="0.7" stopColor={accent} stopOpacity={isDark ? 0.05 : 0.04} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="dialHalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={accent} stopOpacity={0.5} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* ticks light up in the ring's own colours as the arc passes them */}
          {ticks.map((t) => {
            const lit = rated && t.v <= shown;
            const start = t.v === 0;
            return (
              <Line
                key={t.v}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={lit || start ? ramp(t.v / 100) : t.major ? c.textFaint : c.borderStrong}
                strokeWidth={start ? 2.4 : t.major ? 1.8 : 1.2}
                strokeLinecap="round"
              />
            );
          })}

          {rated ? <ACircle cx={cx} cy={cx} r={R - STROKE / 2} fill="url(#dialCore)" animatedProps={core} /> : null}
          <Circle cx={cx} cy={cx} r={R} stroke={c.surface3} strokeWidth={STROKE} fill="none" />

          {rated ? (
            <>
              <G rotation={-90} origin={`${cx}, ${cx}`}>
                {GLOW.map((g) => (
                  <ACircle
                    key={g.extra}
                    cx={cx}
                    cy={cx}
                    r={R}
                    stroke={withAlpha(accent, isDark ? g.dark : g.light)}
                    strokeWidth={STROKE + g.extra}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${circ} ${circ}`}
                    animatedProps={glow}
                  />
                ))}
              </G>
              <GradientRing cx={cx} R={R} stroke={STROKE} ramp={ramp} />
              <G rotation={-90} origin={`${cx}, ${cx}`}>
                <ACircle cx={cx} cy={cx} r={R} stroke={c.surface3} strokeWidth={STROKE + 1} fill="none" animatedProps={cover} />
              </G>
              {/* rounded start of the arc */}
              <Circle cx={cx} cy={cx - R} r={STROKE / 2} fill={ramp(0)} />
              <ACircle fill="url(#dialHalo)" animatedProps={halo} />
              <ACircle animatedProps={bead} fill={c.text} stroke={withAlpha(accent, 0.9)} strokeWidth={2} />
              <ACircle animatedProps={dot} fill={accent} />
            </>
          ) : (
            <ACircle animatedProps={bead} fill={c.surface2} stroke={c.borderStrong} strokeWidth={2} />
          )}
        </Svg>

        {/* the number in the middle; touches pass through to the ring */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
          {/* invisible twin of the word below, so the number stays exactly in the middle */}
          <View style={{ height: 15 }} />
          {/* the % hangs off the top right; an equal spacer on the left keeps the number itself centred */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
            <View style={{ width: pctWidth - 4 }} />
            <Display size={BIG} color={rated ? c.text : c.textFaint} tracking={0}>
              {String(rated ? shown : 0)}
            </Display>
            <View style={{ width: pctWidth - 4, alignItems: 'flex-start', opacity: rated ? 1 : 0 }}>
              <Display size={pctSize} color={c.textDim} tracking={0}>%</Display>
            </View>
          </View>
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, letterSpacing: 1.8, color: accent, opacity: rated ? 1 : 0 }}>
            {verdict(shown)}
          </Text>
        </View>
      </View>
    </GestureDetector>
  );
}
