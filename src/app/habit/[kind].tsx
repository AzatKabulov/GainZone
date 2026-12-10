import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHeader, Stat } from '@/components/kit';
import { MonthGrid, MonthHeader, shiftMonth, useCellSize } from '@/components/MonthCalendar';
import { Card, Chip, Txt } from '@/components/ui';
import { YearHeatmap } from '@/components/YearHeatmap';
import { todayKey } from '@/lib/date';
import { dayStreak, weighDayKeys, workoutDayKeys } from '@/lib/dashboard';
import { goBack } from '@/lib/nav';
import { metricsSorted } from '@/lib/profile';
import { finishedWorkouts, fmtKg, weekStreak } from '@/lib/stats';
import { useData } from '@/store/data';
import { fonts, useTheme } from '@/theme';

/** Habit page: month calendar (tracked days filled) + a year at a glance. kind = 'weigh' | 'workouts'. */
export default function HabitScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const weigh = kind === 'weigh';
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const workouts = useData((s) => s.workouts);
  const metrics = useData((s) => s.metrics);
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const size = useCellSize(40);

  const history = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const sorted = useMemo(() => metricsSorted(metrics), [metrics]);
  const keys = useMemo(() => (weigh ? weighDayKeys(sorted) : workoutDayKeys(history)), [weigh, sorted, history]);
  const set = useMemo(() => new Set(keys), [keys]);
  const todayWeight = sorted.filter((m) => m.weight && m.date === today).pop()?.weight;
  const monthCount = keys.filter((k) => k.startsWith(month)).length;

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
            size={size}
            renderDay={(k) => {
              const on = set.has(k);
              const isToday = k === today;
              return (
                <View
                  style={{
                    width: size,
                    height: size,
                    borderRadius: size / 2,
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
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 16 }}>
            <Legend filled label="TRACKED" />
            <Legend label="UNTRACKED" />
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
