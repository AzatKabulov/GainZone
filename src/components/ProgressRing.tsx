import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';

const ACircle = Animated.createAnimatedComponent(Circle);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Ring that fills clockwise from 12 o'clock: `value` 0 = empty, 1 = full.
 * It starts at the current value (no sweep from empty when it first appears) and glides between
 * updates, so a value that ticks several times a second moves smoothly instead of restarting.
 */
export function ProgressRing({
  value,
  size = 112,
  stroke = 9,
  color,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const { c, accent } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(clamp01(value));

  useEffect(() => {
    p.value = withTiming(clamp01(value), { duration: 280, easing: Easing.linear });
  }, [value, p]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circ * (1 - p.value),
    // a zero-length round-capped arc would still draw a dot
    opacity: p.value < 0.004 ? 0 : 1,
  }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface3} strokeWidth={stroke} fill="none" />
        <ACircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={animatedProps}
        />
      </Svg>
      {children}
    </View>
  );
}
