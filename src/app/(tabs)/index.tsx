import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { DashboardSheet } from '@/components/DashboardSheet';
import { MetricTile, MiniBars, MiniHeat, MiniLine } from '@/components/MetricTile';
import { WeeklyCard, type RingPage } from '@/components/WeeklyCard';
import { GroupTile } from '@/components/GroupTile';
import { Empty, IconBtn, Screen, ScreenTitle, Section, TAB_BAR_SPACE } from '@/components/ui';
import { dateKey, relativeLabel, startOfWeek, todayKey } from '@/lib/date';
import {
  lastDays,
  lastWorkoutSets,
  orderedSections,
  visibleTiles,
  weekAverages,
  weekCount,
  weekDone,
  weekPlan,
  weekRangeLabel,
  weightTrend,
  weightWindow,
  weighDayKeys,
  workoutDayKeys,
} from '@/lib/dashboard';
import { metricsSorted, useProfile } from '@/lib/profile';
import { finishedWorkouts, fmtVolume } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { useActive } from '@/store/active';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';

const fmtMin = (n: number) => (n >= 100 ? `${(n / 60).toFixed(1)}H` : `${n}M`);

export default function DashboardScreen() {
  const workouts = useData((s) => s.workouts);
  const templates = useData((s) => s.templates);
  const metrics = useData((s) => s.metrics);
  const profile = useProfile();
  const live = useActive((s) => !!s.workout);
  const name = useSettings((s) => s.name);
  const order = useSettings((s) => s.dashOrder);
  const hidden = useSettings((s) => s.dashHidden);
  const now = useNow(60000);
  const [customize, setCustomize] = useState(false);

  const today = dateKey(new Date(now));
  const goal = profile?.weekly_goal ?? 4;
  const history = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const plan = useMemo(() => weekPlan(Object.values(templates), goal), [templates, goal]);
  const done = useMemo(() => weekDone(history, startOfWeek(today)), [history, today]);
  const avg = useMemo(() => weekAverages(history, today), [history, today]);
  const setsSeries = useMemo(() => lastWorkoutSets(history), [history]);
  const trend = useMemo(() => weightTrend(metricsSorted(metrics)), [metrics]);
  const trendWindow = useMemo(() => weightWindow(trend, 7, today), [trend, today]);

  const workoutKeys = useMemo(() => new Set(workoutDayKeys(history)), [history]);
  const weighKeys = useMemo(() => new Set(weighDayKeys(metrics ? Object.values(metrics) : [])), [metrics]);
  const pinned = useSettings((st) => st.dashMuscles);

  const avgSets = setsSeries.length ? Math.round(setsSeries.reduce((a, b) => a + b, 0) / setsSeries.length) : null;
  const latestTrend = trend.length ? trend[trend.length - 1].trend : null;

  const pages: RingPage[] = [
    {
      title: 'Weekly Workouts',
      rings: [
        { label: 'Muscles', done: done.muscles, target: plan?.muscles ?? null },
        { label: 'Sets', done: done.sets, target: plan?.sets ?? null },
        { label: 'Exercises', done: done.exercises, target: plan?.exercises ?? null },
      ],
      note: plan
        ? { text: `TARGETS · ${plan.workouts} WORKOUTS FROM YOUR ROUTINES` }
        : { text: 'ADD ROUTINES TO SET WEEKLY TARGETS', onPress: () => router.push('/routine/new') },
    },
    {
      title: 'Weekly Pace',
      rings: [
        { label: 'Workouts', done: done.workouts, target: goal },
        { label: 'Volume', done: done.volume, target: avg?.volume || null, format: fmtVolume },
        { label: 'Time', done: done.minutes, target: avg?.minutes || null, format: fmtMin },
      ],
      note: { text: 'VOLUME & TIME VS YOUR LAST 4 WEEKS' },
    },
  ];

  const sections = orderedSections(order)
    .filter((s) => !hidden.includes(s.id))
    .filter((s) => !s.tiles || visibleTiles(s, hidden).length > 0);

  const tile = (sec: string, id: string) => {
    if (sec === 'insights' && id === 'workouts')
      return (
        <MetricTile key={id} title="Workouts" subtitle="Last 7 workouts" value={avgSets !== null ? String(avgSets) : null} unit="AVG SETS" onPress={() => router.push('/stats')}>
          <MiniBars values={setsSeries} />
        </MetricTile>
      );
    if (sec === 'insights' && id === 'weight')
      return (
        <MetricTile key={id} title="Weight Trend" subtitle="Last 7 days" value={latestTrend !== null ? latestTrend.toFixed(1) : null} unit="KG" onPress={() => router.push('/metric')}>
          <MiniLine points={trendWindow} />
        </MetricTile>
      );
    if (sec === 'habits' && id === 'weighin')
      return (
        <MetricTile key={id} title="Weigh-In" subtitle="Last 30 days" value={`${weekCount(weighKeys, today)}/7`} unit="THIS WEEK" onPress={() => router.push('/habit/weigh')}>
          <MiniHeat days={lastDays(weighKeys, 30, today)} />
        </MetricTile>
      );
    if (sec === 'habits' && id === 'workouts')
      return (
        <MetricTile key={id} title="Workouts" subtitle="Last 30 days" value={String(weekCount(workoutKeys, today))} unit="THIS WEEK" onPress={() => router.push('/habit/workouts')}>
          <MiniHeat days={lastDays(workoutKeys, 30, today)} />
        </MetricTile>
      );
    return null;
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE + (live ? 70 : 0) }} showsVerticalScrollIndicator={false}>
        <ScreenTitle
          kicker={`${relativeLabel(todayKey())}${name ? ` · ${name.toUpperCase()}` : ''}`}
          title="DASHBOARD"
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconBtn icon="calendar-outline" onPress={() => router.push('/habit/workouts')} />
              <IconBtn icon="options-outline" onPress={() => setCustomize(true)} />
            </View>
          }
        />

        {sections.length === 0 ? (
          <Empty icon="grid-outline" title="NOTHING TO SHOW" text="Every section is switched off." action="CUSTOMIZE" onAction={() => setCustomize(true)} />
        ) : (
          <View style={{ gap: 26 }}>
            {sections.map((s, i) => (
              <Animated.View key={s.id} entering={FadeInDown.delay(i * 60).duration(380)}>
                {s.id === 'weekly' ? <WeeklyCard kicker={`THIS WEEK · ${weekRangeLabel(today)}`} pages={pages} /> : null}
                {s.id === 'insights' ? (
                  <>
                    <Section label="INSIGHTS & ANALYTICS" style={{ marginBottom: 12 }} />
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {visibleTiles(s, hidden).map((t) => tile(s.id, t.id))}
                      {visibleTiles(s, hidden).length === 1 ? <View style={{ flex: 1 }} /> : null}
                    </View>
                  </>
                ) : null}
                {s.id === 'habits' ? (
                  <>
                    <Section label="HABITS" style={{ marginBottom: 12 }} />
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {visibleTiles(s, hidden).map((t) => tile(s.id, t.id))}
                      {visibleTiles(s, hidden).length === 1 ? <View style={{ flex: 1 }} /> : null}
                    </View>
                  </>
                ) : null}
                {s.id === 'muscles' ? (
                  <>
                    <Section label="MUSCLE GROUPS" action="SEE ALL" onAction={() => router.push('/muscles')} style={{ marginBottom: 12 }} />
                    {pinned.length === 0 ? (
                      <Empty icon="body-outline" title="NO MUSCLES PINNED" text="Pin the groups you want to watch." action="SEE ALL" onAction={() => router.push('/muscles')} />
                    ) : (
                      <View style={{ gap: 10 }}>
                        {Array.from({ length: Math.ceil(pinned.length / 2) }, (_, r) => pinned.slice(r * 2, r * 2 + 2)).map((row) => (
                          <View key={row[0]} style={{ flexDirection: 'row', gap: 10 }}>
                            {row.map((g) => (
                              <GroupTile key={g} id={g} />
                            ))}
                            {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
                          </View>
                        ))}
                      </View>
                    )}
                  </>
                ) : null}
              </Animated.View>
            ))}
          </View>
        )}
      </ScrollView>
      <DashboardSheet visible={customize} onClose={() => setCustomize(false)} />
    </Screen>
  );
}
