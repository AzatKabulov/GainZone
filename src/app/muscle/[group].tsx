import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarChart } from '@/components/charts';
import { SheetHeader, Stat } from '@/components/kit';
import { Button, Card, Section, Txt } from '@/components/ui';
import { MUSCLES } from '@/data/muscles';
import { groupDaily, groupInfo, sumDays } from '@/lib/dashboard';
import { addDays, diffDays, startOfWeek, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { finishedWorkouts, muscleStats } from '@/lib/stats';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme';

/** One muscle group: sets per week, totals, and the muscles inside it. */
export default function MuscleGroupScreen() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const info = groupInfo(group);
  const workouts = useData((s) => s.workouts);
  const pinned = useSettings((s) => s.dashMuscles.includes(group));
  const set = useSettings((s) => s.set);
  const list = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const daily = useMemo(() => groupDaily(list, group as never), [list, group]);
  const m30 = useMemo(() => muscleStats(list, 30), [list]);
  const today = todayKey();

  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(startOfWeek(today), -7 * (11 - i));
    let v = 0;
    for (let d = 0; d < 7; d++) v += daily[addDays(start, d)] ?? 0;
    return { label: start.slice(5).split('-').reverse().join('.'), value: v };
  });
  const last = Object.keys(daily).filter((k) => daily[k] > 0).sort().pop();

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="MUSCLE GROUP" title={(info?.name ?? group).toUpperCase()} onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <View style={{ flexDirection: 'row', marginBottom: 18 }}>
          <Stat label="7 DAYS" value={String(sumDays(daily, 7, today))} unit="SETS" />
          <Stat label="30 DAYS" value={String(sumDays(daily, 30, today))} unit="SETS" />
          <Stat label="LAST" value={last ? (last === today ? 'TODAY' : `${diffDays(last, today)}D`) : '—'} />
        </View>
        <Section label="SETS PER WEEK" style={{ marginBottom: 12 }} />
        <Card>
          <BarChart data={weeks} />
        </Card>
        {info?.muscles.length ? (
          <>
            <Section label="MUSCLES · 30 DAYS" style={{ marginTop: 24, marginBottom: 12 }} />
            <Card style={{ paddingVertical: 4 }}>
              {info.muscles.map((m, i) => (
                <View key={m} style={{ flexDirection: 'row', paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                  <Txt variant="title" style={{ flex: 1, fontSize: 14.5 }}>
                    {MUSCLES[m].en}
                  </Txt>
                  <Txt variant="mono" color={c.textDim}>
                    {Math.round(m30[m].sets * 10) / 10} SETS
                  </Txt>
                </View>
              ))}
            </Card>
          </>
        ) : null}
        <Button
          label={pinned ? 'UNPIN FROM DASHBOARD' : 'PIN TO DASHBOARD'}
          icon={pinned ? 'pin-outline' : 'pin'}
          variant="outline"
          onPress={() => {
            haptic.tap();
            set({ dashMuscles: pinned ? useSettings.getState().dashMuscles.filter((x) => x !== group) : [...useSettings.getState().dashMuscles, group] });
          }}
          style={{ marginTop: 24 }}
        />
      </ScrollView>
    </View>
  );
}
