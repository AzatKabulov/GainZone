import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

import { addDays, dateKey, parseKey, startOfWeek, todayKey } from '@/lib/date';
import { weekStreak } from '@/lib/stats';
import type { Workout } from '@/store/data';
import { fonts, useTheme } from '@/theme';
import { Card, Txt } from './ui';

const WEEKS = 53;
const GAP = 2;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * A year of training at a glance, like the GitHub contribution graph: one square per day,
 * columns are weeks (Monday on top). A day with a workout is filled with the accent colour.
 */
export function YearHeatmap({ list }: { list: Workout[] }) {
  const { c, accent } = useTheme();
  const [w, setW] = useState(0);
  const today = todayKey();

  const { days, count, active } = useMemo(() => {
    const set = new Set(list.map((x) => dateKey(new Date(x.started_at))));
    const first = addDays(startOfWeek(today), -(WEEKS - 1) * 7);
    let n = 0;
    for (const x of list) if (dateKey(new Date(x.started_at)) >= first) n++;
    return { days: set, count: n, active: [...set].filter((k) => k >= first).length };
  }, [list, today]);

  const cell = w > 0 ? (w - GAP * (WEEKS - 1)) / WEEKS : 0;
  const top = 16;
  const height = top + 7 * cell + 6 * GAP;
  const start = addDays(startOfWeek(today), -(WEEKS - 1) * 7);

  const rects: { x: number; y: number; on: boolean; key: string }[] = [];
  const labels: { x: number; text: string }[] = [];
  let lastMonth = -1;
  for (let col = 0; col < WEEKS; col++) {
    const monday = addDays(start, col * 7);
    const m = parseKey(monday).getMonth();
    if (m !== lastMonth && parseKey(monday).getDate() <= 7) {
      labels.push({ x: col * (cell + GAP), text: MONTHS[m] });
      lastMonth = m;
    }
    for (let row = 0; row < 7; row++) {
      const k = addDays(monday, row);
      if (k > today) continue;
      rects.push({ x: col * (cell + GAP), y: top + row * (cell + GAP), on: days.has(k), key: k });
    }
  }

  return (
    <Card style={{ borderRadius: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Txt variant="label" numberOfLines={1}>LAST 12 MONTHS</Txt>
          <Txt variant="h1" style={{ marginTop: 4 }}>
            ACTIVITY
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt variant="display" color={accent} style={{ fontSize: 34, lineHeight: 34 }}>
            {count}
          </Txt>
          <Txt variant="label" style={{ fontSize: 9 }}>
            WORKOUTS
          </Txt>
        </View>
      </View>
      <View style={{ marginTop: 12 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <Svg width={w} height={height}>
            {labels.map((l) => (
              <SvgText key={l.text + l.x} x={l.x} y={9} fontSize={8} fontFamily={fonts.mono} fill={c.textFaint}>
                {l.text}
              </SvgText>
            ))}
            {rects.map((r) => (
              <Rect key={r.key} x={r.x} y={r.y} width={cell} height={cell} rx={Math.min(2, cell / 3)} fill={r.on ? accent : c.surface2} />
            ))}
          </Svg>
        ) : (
          <View style={{ height: 100 }} />
        )}
      </View>
      <Txt variant="label" color={c.textDim} style={{ fontSize: 9, marginTop: 10 }}>
        {active} ACTIVE DAYS · {weekStreak(list)} WEEK STREAK
      </Txt>
    </Card>
  );
}
