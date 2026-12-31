import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHeader, Stat } from '@/components/kit';
import { MiniRing } from '@/components/MiniRing';
import { MonthGrid, MonthHeader, shiftMonth } from '@/components/MonthCalendar';
import { Card, Chip, Press, Txt } from '@/components/ui';
import { YearHeatmap } from '@/components/YearHeatmap';
import { dayNum, monthShort, todayKey } from '@/lib/date';
import { dayStreak, weighDayKeys, workoutDayKeys } from '@/lib/dashboard';
import { goBack } from '@/lib/nav';
import { metricsSorted } from '@/lib/profile';
import { useStartedWorkouts } from '@/lib/started';
import { fmtKg, scoreByDay, weekStreak, workoutsByDay } from '@/lib/stats';
import { useData } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';

/**
 * Habit page: month calendar + a year at a glance. kind = 'weigh' | 'workouts'.
 * Weigh-ins fill the tracked days; workouts draw a ring per day, as full as the workout went.
 */
export default function HabitScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const weigh = kind === 'weigh';
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const metrics = useData((s) => s.metrics);
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));

  const history = useStartedWorkouts();
  const sorted = useMemo(() => metricsSorted(metrics), [metrics]);
  const keys = useMemo(() => (weigh ? weighDayKeys(sorted) : workoutDayKeys(history)), [weigh, sorted, history]);
  const set = useMemo(() => new Set(keys), [keys]);
  const todayWeight = sorted.filter((m) => m.weight && m.date === today).pop()?.weight;
  const monthCount = keys.filter((k) => k.startsWith(month)).length;

  const byDay = useMemo(() => workoutsByDay(history), [history]);
  const scores = useMemo(() => scoreByDay(history), [history]);
  const rated = Object.entries(scores).filter(([k]) => k.startsWith(month));
  const average = rated.length ? Math.round(rated.reduce((a, [, v]) => a + v, 0) / rated.length) : 0;
  const best = rated.reduce<[string, number] | null>((top, x) => (!top || x[1] > top[1] ? x : top), null);
  const { width } = useWindowDimensions();
  // seven cells and six gaps of 6 inside the screen and card padding (MonthGrid stops at 480)
  const cell = Math.floor((Math.min(480, width - 40 - 34) - 36) / 7);

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="HABIT" title={weigh ? 'WEIGH-IN' : 'WORKOUTS'} onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <View style={{ flexDirection: 'row', marginBottom: 18 }}>
          {weigh ? (
            <>
              <Stat label="TODAY" value={todayWeight ? fmtKg(todayWeight) : '—'} unit="KG" />
              <Stat label="STREAK" value={String(dayStreak(set, today))} unit="DAYS" />
            </>
          ) : (
            <>
              <Stat label="STREAK" value={String(weekStreak(history))} unit="WEEKS" />
              <Stat label="THIS MONTH" value={String(monthCount)} unit="WORKOUTS" />
            </>
          )}
        </View>

        <Card>
          <MonthHeader month={month} onShift={(n) => setMonth(shiftMonth(month, n))} canNext={month < today.slice(0, 7)} />
          <View style={{ height: 14 }} />
          <MonthGrid
            month={month}
            renderDay={(k) => {
              const on = set.has(k);
              const isToday = k === today;
              if (!weigh) {
                const score = scores[k] ?? null;
                const workout = byDay[k]?.find((w) => w.ended_at);
                return (
                  <Press
                    scaleTo={0.9}
                    disabled={!workout}
                    onPress={() => router.push(`/session/${workout?.id}`)}
                    accessibilityLabel={`${dayNum(k)} ${monthShort(k)}: ${on ? (score === null ? 'trained' : `workout ${score} percent`) : 'no workout'}`}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: k > today ? 0.35 : 1 }}
                  >
                    <MiniRing
                      value={score}
                      size={cell}
                      stroke={Math.max(3, Math.round(cell * 0.11))}
                      color={accent}
                      track={isToday ? c.borderStrong : c.surface3}
                      halo={alpha(accent, 0.1)}
                      delay={(dayNum(k) - 1) * 14}
                    >
                      {/* trained but not rated: a filled dot behind the number */}
                      {on && score === null ? <View style={{ position: 'absolute', width: cell * 0.7, height: cell * 0.7, borderRadius: cell, backgroundColor: accent }} /> : null}
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: on && score === null ? onAccent : isToday ? accent : on ? c.text : c.textDim }}>{dayNum(k)}</Text>
                    </MiniRing>
                  </Press>
                );
              }
              return (
                <View
                  style={{
                    flex: 1,
                    borderRadius: 999,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: on ? accent : 'transparent',
                    borderWidth: on ? 0 : isToday ? 2 : 1,
                    borderColor: isToday ? accent : c.border,
                    opacity: k > today ? 0.3 : 1,
                  }}
                >
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: on ? onAccent : c.text }}>{Number(k.slice(8))}</Text>
                </View>
              );
            }}
          />
          {!weigh && best ? (
            <View style={{ flexDirection: 'row', marginTop: 16 }}>
              <Stat label="AVERAGE" value={`${average}%`} />
              <Stat label="RATED" value={String(rated.length)} unit={rated.length === 1 ? 'DAY' : 'DAYS'} />
              <Stat label={`BEST · ${dayNum(best[0])} ${monthShort(best[0]).toUpperCase()}`} value={`${best[1]}%`} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16 }}>
            {weigh ? (
              <>
                <Legend filled label="TRACKED" />
                <Legend label="UNTRACKED" />
              </>
            ) : (
              <>
                <Legend filled label="TRAINED" />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MiniRing value={65} size={14} stroke={3} color={accent} track={c.surface3} duration={0} />
                  <Txt variant="label" style={{ fontSize: 9 }}>
                    HOW IT WENT
                  </Txt>
                </View>
              </>
            )}
            <View style={{ flex: 1 }} />
            <Chip label="TODAY" onPress={() => setMonth(today.slice(0, 7))} />
          </View>
        </Card>

        <View style={{ marginTop: 16 }}>
          <YearHeatmap keys={keys} title={today.slice(0, 4)} unit="DAYS" footer={weigh ? 'DAYS WEIGHED IN THE LAST 12 MONTHS' : 'DAYS TRAINED IN THE LAST 12 MONTHS'} />
        </View>
      </ScrollView>
    </View>
  );
}

function Legend({ filled, label }: { filled?: boolean; label: string }) {
  const { c, accent } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: filled ? accent : 'transparent', borderWidth: filled ? 0 : 1, borderColor: c.borderStrong }} />
      <Txt variant="label" style={{ fontSize: 9 }}>
        {label}
      </Txt>
    </View>
  );
}
