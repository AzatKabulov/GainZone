import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHeader } from '@/components/kit';
import { YearCalendar, YearSummary } from '@/components/YearCalendar';
import { Empty } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { finishedWorkouts } from '@/lib/stats';
import { todayKey } from '@/lib/date';
import { useData } from '@/store/data';
import { useTheme } from '@/theme';

/** The whole year: every day you trained, what you did on each one, and the year's totals. */
export default function YearScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const workouts = useData((s) => s.workouts);
  const list = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const [year, setYear] = useState(Number(todayKey().slice(0, 4)));

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={`${list.length} WORKOUTS LOGGED`} title="CALENDAR" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        {list.length === 0 ? <Empty icon="calendar-outline" title="NOTHING YET" text="Finish a workout and its day lights up here." /> : null}
        <YearCalendar list={list} year={year} onYear={setYear} />
        <YearSummary list={list} year={year} />
      </ScrollView>
    </View>
  );
}
