import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';

const ACircle = Animated.createAnimatedComponent(Circle);

/**
 * A ring that fills clockwise from 12 o'clock like a gauge (value 0–100, null = not rated: just the track).
 * Used for the days of the calendar and the workout rating card; children sit in the middle.
 */
export function MiniRing({
  value,
  size,
  stroke,
  color,
  track,
  halo,
  delay = 0,
  duration = 750,
  dashedTrack = false,
  children,
}: {
  value: number | null;
  size: number;
  stroke: number;
  color: string;
  track: string;
  /** Faint fill inside the ring (e.g. alpha of the colour) for days that have a rating. */
  halo?: string;
  delay?: number;
  duration?: number;
  /** Dotted track for "nothing here yet". */
  dashedTrack?: boolean;
  children?: ReactNode;
}) {
  const c = size / 2;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);

  useEffect(() => {
    p.set(withDelay(delay, withTiming((value ?? 0) / 100, { duration, easing: Easing.out(Easing.cubic) })));
  }, [value, delay, duration, p]);

  const arc = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {halo && value !== null ? <Circle cx={c} cy={c} r={r - stroke / 2} fill={halo} /> : null}
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={track}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={dashedTrack ? `0.1 ${(circ / 22).toFixed(2)}` : undefined}
        />
        {value !== null && value > 0 ? (
          <G rotation={-90} origin={`${c}, ${c}`}>
            <ACircle cx={c} cy={c} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} animatedProps={arc} />
          </G>
        ) : null}
        {/* rated 0%: a dot at 12 o'clock, so "zero" doesn't look like "not rated" */}
        {value === 0 ? <Circle cx={c} cy={stroke / 2} r={stroke / 2} fill={color} /> : null}
      </Svg>
      {children}
    </View>
  );
}
