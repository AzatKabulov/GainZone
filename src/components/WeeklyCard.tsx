import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { WeekDay, WeekDone } from '@/lib/dashboard';
import { fmtVolume } from '@/lib/stats';
import { fonts, useTheme } from '@/theme';
import { ProgressRing } from './ProgressRing';
import { Card, Press, Txt } from './ui';

export interface RingSpec {
  label: string;
  done: number;
  /** What the ring is measured against; null = nothing to compare to yet (the ring stays empty). */
  target: number | null;
  /** Where the target comes from: "GOAL", "AVG". */
  source: string;
  /** How to print numbers (default: as they are). */
  format?: (n: number) => string;
}

/** Column widths (ring + label) of the left, middle and right ring at full size: 96 + 126 + 96 = 318. */
const COL = [96, 126, 96];
const RING = [88, 126, 88];
const STROKE = [8, 10, 8];

/**
 * Weekly card with two pages (swipe sideways). First: what you did this week, counted only from
 * workouts you started. Second: how the week compares to your goal and your usual week.
 */
export function WeeklyCard({ kicker, done, days, pace, onStart }: { kicker: string; done: WeekDone; days: WeekDay[]; pace: [RingSpec, RingSpec, RingSpec]; onStart: () => void }) {
  const { c, accent } = useTheme();
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const k = w > 0 ? Math.min(1, w / 318) : 1;

  return (
    <Card style={{ borderRadius: 24, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16} onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}>
            <View style={{ width: w }}>
              <Title kicker={kicker} title="WEEKLY WORKOUTS" />
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 14 }}>
                <DayRing days={days} count={done.workouts} />
                <View style={{ flex: 1, gap: 12 }}>
                  <Line value={done.sets} one="SET" many="SETS" />
                  <Line value={done.exercises} one="EXERCISE" many="EXERCISES" />
                  <Line value={done.muscles} one="MUSCLE" many="MUSCLES" />
                </View>
              </View>
              {done.workouts ? (
                <Note text={[`${fmtVolume(done.volume)} KG LIFTED`, done.minutes ? `${done.minutes} MIN` : null].filter(Boolean).join(' · ')} />
              ) : (
                <Note text="NOTHING YET · START A WORKOUT" onPress={onStart} />
              )}
            </View>

            <View style={{ width: w }}>
              <Title kicker={kicker} title="WEEKLY PACE" />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: RING[1] * k, marginTop: 16 }}>
                {pace.map((r, i) => (
                  <View key={r.label} style={{ width: COL[i] * k, alignItems: 'center' }}>
                    <Ring spec={r} size={RING[i] * k} stroke={STROKE[i]} />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                {pace.map((r, i) => (
                  <View key={r.label} style={{ width: COL[i] * k, alignItems: 'center' }}>
                    <Txt variant="h2" size={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                      {r.label.toUpperCase()}
                    </Txt>
                    <Txt variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 9.5, marginTop: 3 }}>
                      {r.target ? `${r.source} ${(r.format ?? String)(r.target)}` : `NO ${r.source} YET`}
                    </Txt>
                  </View>
                ))}
              </View>
              <Note text="AVG = YOUR LAST 4 WEEKS" />
            </View>
          </ScrollView>
        ) : (
          <View style={{ height: 270 }} />
        )}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 }}>
        {[0, 1].map((i) => (
          <View key={i} style={{ width: i === page ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? accent : c.surface3 }} />
        ))}
      </View>
    </Card>
  );
}

function Title({ kicker, title }: { kicker: string; title: string }) {
  return (
    <>
      <Txt variant="label">{kicker}</Txt>
      <Txt variant="h1" style={{ marginTop: 4 }}>
        {title}
      </Txt>
    </>
  );
}

/** Small line at the bottom of a page; with onPress it becomes a link. */
function Note({ text, onPress }: { text: string; onPress?: () => void }) {
  const { c, accent } = useTheme();
  return (
    <Press disabled={!onPress} onPress={onPress} scaleTo={0.98} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 16 }}>
      <Txt variant="label" color={onPress ? accent : c.textDim} style={{ fontSize: 9.5, letterSpacing: 1.3 }}>
        {text}
      </Txt>
      {onPress ? <Ionicons name="chevron-forward" size={11} color={accent} /> : null}
    </Press>
  );
}

function Line({ value, one, many }: { value: number; one: string; many: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ minWidth: 34, fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 0.6, color: value ? c.text : c.textFaint }}>{value}</Text>
      <Txt variant="label">{value === 1 ? one : many}</Txt>
    </View>
  );
}

/** Size of the ring with its letters, and where the arcs and letters sit. */
const DAY = { size: 156, r: 57, stroke: 10, letter: 72 };

/** One arc per day of the week, Monday at the top and on clockwise; the days you trained are lit. */
function DayRing({ days, count }: { days: WeekDay[]; count: number }) {
  const { c, accent } = useTheme();
  const mid = DAY.size / 2;
  const circ = 2 * Math.PI * DAY.r;
  const step = 360 / days.length;
  // round caps stick out by half the stroke on both ends, the rest of the gap is air
  const arc = circ / days.length - DAY.stroke - 5;
  return (
    <View accessibilityLabel={`${count} ${count === 1 ? 'workout' : 'workouts'} this week`} style={{ width: DAY.size, height: DAY.size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={DAY.size} height={DAY.size} style={{ position: 'absolute' }}>
        {days.map((d, i) => (
          <Circle
            key={d.key}
            cx={mid}
            cy={mid}
            r={DAY.r}
            fill="none"
            stroke={d.trained ? accent : c.surface3}
            strokeWidth={DAY.stroke}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${circ - arc}`}
            transform={`rotate(${-90 + i * step - (arc / circ) * 180} ${mid} ${mid})`}
          />
        ))}
      </Svg>
      {days.map((d, i) => {
        const a = ((-90 + i * step) * Math.PI) / 180;
        return (
          <Text
            key={d.key}
            style={{
              position: 'absolute',
              left: mid + Math.cos(a) * DAY.letter - 10,
              top: mid + Math.sin(a) * DAY.letter - 7,
              width: 20,
              textAlign: 'center',
              fontFamily: d.today || d.trained ? fonts.monoBold : fonts.mono,
              fontSize: 10,
              lineHeight: 14,
              color: d.trained ? accent : d.today ? c.text : c.textFaint,
            }}
          >
            {d.letter}
          </Text>
        );
      })}
      <Text style={{ fontFamily: fonts.display, fontSize: 50, lineHeight: 52, letterSpacing: 0.6, color: c.text }}>{count}</Text>
      <Txt variant="label" style={{ fontSize: 9, letterSpacing: 1.2, marginTop: -2 }}>
        {count === 1 ? 'WORKOUT' : 'WORKOUTS'}
      </Txt>
    </View>
  );
}

function Ring({ spec, size, stroke }: { spec: RingSpec; size: number; stroke: number }) {
  const { c, accent } = useTheme();
  const f = spec.format ?? String;
  const share = spec.target ? spec.done / spec.target : null;
  const color = share !== null && share >= 1 ? c.success : accent;
  return (
    <ProgressRing value={share ?? 0} size={size} stroke={stroke} color={color}>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.36, lineHeight: size * 0.38, letterSpacing: 0.6, color: c.text }}>{f(spec.done)}</Text>
      <Txt variant="label" numberOfLines={1} color={share !== null && share >= 1 ? c.success : c.textDim} style={{ fontSize: 9.5, letterSpacing: 1.2, marginTop: 1 }}>
        {share !== null ? `${Math.round(share * 100)}%` : 'THIS WEEK'}
      </Txt>
    </ProgressRing>
  );
}
