import { Text, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { fonts, useTheme } from '@/theme';

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);

const EDGE = 12;
const LABEL_H = 50;

/** Height of the line under the label: a little above the muscle, clear of the chips on top of the stage. */
function lineY(muscleY: number, height: number): number {
  'worklet';
  return Math.max(48 + LABEL_H, Math.min(height - 14, muscleY - 34));
}

/**
 * A line drawn out of a muscle on the 3D body to the side of the stage, with its sets written on it.
 * `x` / `y` (where the muscle is now) and `show` are moved by the model's own frame loop.
 */
export function MuscleCallout({
  x,
  y,
  show,
  side,
  width,
  height,
  title,
  value,
  unit,
}: {
  x: SharedValue<number>;
  y: SharedValue<number>;
  show: SharedValue<number>;
  side: 'left' | 'right';
  width: number;
  height: number;
  title: string;
  value: string;
  unit: string;
}) {
  const { c, accent } = useTheme();
  const right = side === 'right';
  const end = right ? width - EDGE : EDGE;
  const labelW = Math.min(104, width * 0.3);
  const bend = right ? end - labelW : end + labelW;

  const line = useAnimatedProps(() => {
    const px = x.get();
    const py = y.get();
    const ly = lineY(py, height);
    // the flat part starts beyond the muscle, however far out that is
    const bx = right ? Math.min(end, Math.max(bend, px + 14)) : Math.max(end, Math.min(bend, px - 14));
    return { d: `M ${px} ${py} L ${bx} ${ly} L ${end} ${ly}` };
  });
  const dot = useAnimatedProps(() => ({ cx: x.get(), cy: y.get() }));
  const label = useAnimatedStyle(() => ({ top: lineY(y.get(), height) - LABEL_H - 2 }));
  const fade = useAnimatedStyle(() => ({ opacity: show.get() }));

  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityLabel={`${title}, ${value} ${unit}`}
      style={[{ position: 'absolute', top: 0, left: 0, width, height }, fade]}
    >
      <Svg width={width} height={height}>
        <APath animatedProps={line} stroke={c.text} strokeWidth={1.5} strokeLinejoin="round" fill="none" />
        <ACircle animatedProps={dot} r={7} fill="none" stroke={c.text} strokeWidth={1} opacity={0.55} />
        <ACircle animatedProps={dot} r={3.5} fill={c.text} />
      </Svg>
      <Animated.View
        style={[{ position: 'absolute', height: LABEL_H, justifyContent: 'flex-end', alignItems: right ? 'flex-end' : 'flex-start' }, right ? { right: EDGE } : { left: EDGE }, label]}
      >
        <Text numberOfLines={1} style={{ fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.4, color: c.textDim }}>
          {title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 39, color: value === '0' ? c.textDim : accent }}>{value}</Text>
          <Text style={{ fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 1.2, color: c.text }}>{unit}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
