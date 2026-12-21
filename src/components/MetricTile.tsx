import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { alpha, fonts, useTheme } from '@/theme';
import { Press, Txt } from './ui';

/** Height of the chart area inside a tile. */
export const TILE_CHART_H = 48;

/**
 * Dashboard tile: title, small subtitle, a mini chart, then a hairline and the current value with a
 * chevron. Tap opens the detail page. The chart is whatever you put inside (MiniBars, MiniLine, …).
 */
export function MetricTile({
  title,
  subtitle,
  value,
  unit,
  onPress,
  children,
  style,
  corner,
}: {
  title: string;
  subtitle: string;
  /** Big number; null/undefined shows a dash. */
  value?: string | null;
  unit?: string;
  onPress?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Small control in the top-right corner (e.g. add to dashboard). */
  corner?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Press
      scaleTo={0.97}
      onPress={onPress}
      style={[{ flex: 1, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 12, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, style]}
    >
      <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={corner ? { paddingRight: 26 } : undefined}>
        {title.toUpperCase()}
      </Txt>
      {corner ? <View style={{ position: 'absolute', top: 10, right: 10 }}>{corner}</View> : null}
      <Txt variant="label" numberOfLines={1} style={{ fontSize: 9, letterSpacing: 1.3, marginTop: 2 }}>
        {subtitle.toUpperCase()}
      </Txt>
      <View style={{ height: TILE_CHART_H, marginTop: 12, marginBottom: 10 }}>{children}</View>
      <View style={{ height: 1, backgroundColor: c.border }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 9 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.6, color: value ? c.text : c.textFaint }}>{value ?? '—'}</Text>
          {unit ? <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2, color: c.textDim }}>{unit}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={15} color={c.textFaint} />
      </View>
    </Press>
  );
}

/** One thin bar per slot, newest on the right; empty slots show a small stub. */
export function MiniBars({ values, slots = 7, color }: { values: number[]; slots?: number; color?: string }) {
  const { c, accent } = useTheme();
  const col = color ?? accent;
  const shown = values.slice(-slots);
  const cells: (number | null)[] = [...Array<null>(Math.max(0, slots - shown.length)).fill(null), ...shown];
  const max = Math.max(1, ...shown);
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
      {cells.map((v, i) => {
        const last = i === cells.length - 1;
        return (
          <View key={i} style={{ flex: 1, justifyContent: 'flex-end' }}>
            {v ? (
              <View style={{ height: `${Math.max(14, (v / max) * 100)}%`, borderRadius: 4, backgroundColor: last ? col : alpha(col, 0.45) }} />
            ) : (
              <View style={{ height: 3, borderRadius: 2, backgroundColor: c.surface3 }} />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Line through hollow ring points; `i` is the slot (0 = oldest). One point is just a ring; none shows a dashed guide. */
export function MiniLine({ points, slots = 7, color }: { points: { i: number; v: number }[]; slots?: number; color?: string }) {
  const { c, accent } = useTheme();
  const col = color ?? accent;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const r = 3.6;
  const padX = r + 3;
  const padY = r + 4;

  const vals = points.map((p) => p.v);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const x = (i: number) => padX + ((i + 0.5) / slots) * (w - padX * 2);
  const y = (v: number) => (hi === lo ? h / 2 : padY + (1 - (v - lo) / (hi - lo)) * (h - padY * 2));
  const d = points.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {w > 0 ? (
        <Svg width={w} height={h}>
          {points.length === 0 ? <Line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke={c.border} strokeWidth={1.5} strokeDasharray="3 5" /> : null}
          {points.length > 1 ? <Path d={d} stroke={col} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {points.map((p) => (
            <Circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={r} fill={c.surface} stroke={col} strokeWidth={2.4} />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

/** The last days as small squares (3 rows × 10 for 30 days), newest bottom-right; tracked days are filled. */
export function MiniHeat({ days, cols = 10, color }: { days: boolean[]; cols?: number; color?: string }) {
  const { c, accent } = useTheme();
  const col = color ?? accent;
  const rows: boolean[][] = [];
  for (let i = 0; i < days.length; i += cols) rows.push(days.slice(i, i + cols));
  return (
    <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
          {r.map((on, k) => (
            <View key={k} style={{ flex: 1, borderRadius: 3, backgroundColor: on ? col : c.surface3 }} />
          ))}
        </View>
      ))}
    </View>
  );
}
