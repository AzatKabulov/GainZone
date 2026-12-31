import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LineChart } from '@/components/charts';
import { ExerciseDemo } from '@/components/ExerciseDemo';
import { FxHost } from '@/components/FxHost';
import { MenuHost } from '@/components/MenuHost';
import { PhotoField } from '@/components/PhotoField';
import { PlateauCard } from '@/components/PlateauCard';
import { SheetHeader, Stat, Tag } from '@/components/kit';
import { Button, Card, Chip, Press, ProgressBar, Section, Txt } from '@/components/ui';
import { muscleBreakdown } from '@/data/exercises';
import { EQUIP_NAME } from '@/data/exerciseTypes';
import { GROUP_NAME, MUSCLES } from '@/data/muscles';
import { useExercise, useExName } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { confirm } from '@/lib/menu';
import { notesOf } from '@/lib/notes';
import { plateauDays, plateauOf } from '@/lib/progress';
import { bestSet, counts, e1rm, exerciseRecords, exerciseSessions, finishedWorkouts, fmtKg, fmtSetValue, fmtVolume, isWorking, kmh, setReps, topReps } from '@/lib/stats';
import { useActive } from '@/store/active';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { addExercises, toggleSavedCounted } from '@/lib/workout';
import { alpha, fonts, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';
import type { LogType } from '@/data/exerciseTypes';
import type { SetEntry } from '@/store/data';

type Metric = 'e1rm' | 'weight' | 'volume' | 'reps' | 'help' | 'time' | 'dist' | 'speed';

const METRICS: Record<LogType, Metric[]> = {
  weight_reps: ['e1rm', 'weight', 'volume', 'reps'],
  bw_reps: ['e1rm', 'weight', 'volume', 'reps'],
  assisted: ['help', 'reps'],
  time: ['time'],
  cardio: ['dist', 'speed', 'time'],
};
const METRIC_NAME: Record<Metric, string> = { e1rm: '1RM', weight: 'WEIGHT', volume: 'VOLUME', reps: 'REPS', help: 'KG OF HELP', time: 'TIME', dist: 'KM', speed: 'KM/H' };

/** One session as one number for the chart (null = nothing to show). */
function pointOf(work: SetEntry[], metric: Metric): number | null {
  if (!work.length) return null;
  const most = (f: (s: SetEntry) => number) => Math.max(0, ...work.map(f)) || null;
  switch (metric) {
    case 'e1rm':
      return most((s) => e1rm(s.weight, topReps(s)));
    case 'weight':
      return most((s) => s.weight ?? 0);
    case 'reps':
      return most(topReps);
    case 'volume':
      return work.reduce((a, s) => a + (s.weight ?? 0) * setReps(s), 0) || null;
    case 'help': {
      // less is better, and 0 (no help at all) is a real value
      const kg = work.flatMap((s) => s.weight ?? []);
      return kg.length ? Math.min(...kg) : null;
    }
    case 'time':
      return most((s) => s.time ?? 0);
    case 'dist':
      return most((s) => s.dist ?? 0);
    case 'speed':
      return most((s) => kmh(s.dist, s.time));
  }
}

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const ex = useExercise(id);
  const exName = useExName();
  const live = useActive((st) => st.workout);
  const workouts = useData((s) => s.workouts);
  const sessions = useMemo(() => exerciseSessions(finishedWorkouts(workouts), id), [workouts, id]);
  // days marked "don't count" stay in the list below, but not in the numbers and the chart
  const counted = useMemo(() => sessions.filter(({ we }) => counts(we)), [sessions]);
  const rec = useMemo(() => exerciseRecords(counted, ex.type), [counted, ex.type]);
  const stuck = useMemo(() => plateauOf(ex, plateauDays(counted)), [ex, counted]);
  const breakdown = muscleBreakdown(ex);
  const weighted = ex.type === 'weight_reps' || ex.type === 'bw_reps';
  const [picked, setMetric] = useState<Metric | null>(null);
  // only what there is data for: a bodyweight move without added weight has no 1RM
  const metrics = useMemo(() => METRICS[ex.type].filter((m) => counted.some(({ we }) => (pointOf(we.sets.filter(isWorking), m) ?? null) !== null)), [ex.type, counted]);
  const metric = picked && metrics.includes(picked) ? picked : (metrics[0] ?? METRICS[ex.type][0]);

  const chart = useMemo(
    () =>
      [...counted].reverse().flatMap(({ workout, we }) => {
        const v = pointOf(we.sets.filter(isWorking), metric);
        if (v === null) return [];
        const d = new Date(workout.started_at);
        return [{ label: `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`, value: Math.round(v * 10) / 10 }];
      }),
    [counted, metric],
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={`${GROUP_NAME[ex.group].toUpperCase()} · ${EQUIP_NAME[ex.equip].toUpperCase()}`} title={exName(ex).toUpperCase()} onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }}>
        <ExerciseDemo id={ex.id} />
        {ex.custom ? <PhotoField large value={ex.photo ?? null} onChange={(photo) => useData.getState().patch('exercises', ex.id, { photo })} /> : null}
        <Section label="MUSCLES" count={breakdown.length} style={{ marginTop: 20, marginBottom: 12 }} />
        <Card style={{ gap: 12 }}>
          {breakdown.map((m, i) => (
            <Animated.View key={m.id} entering={FadeInDown.delay(i * 40).duration(320)}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 }}>
                <Txt variant="title" style={{ flex: 1, fontSize: 15 }}>
                  {MUSCLES[m.id].en}
                </Txt>
                <Txt variant="label" color={m.role === 'primary' ? accent : c.textFaint} style={{ marginRight: 10 }}>
                  {m.role === 'primary' ? 'PRIMARY' : m.role === 'secondary' ? 'SECONDARY' : 'ASSIST'}
                </Txt>
                <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.text, width: 44, textAlign: 'right' }}>{m.pct}%</Text>
              </View>
              <ProgressBar value={m.pct / 100} color={m.role === 'primary' ? accent : alpha(accent, 0.45)} />
            </Animated.View>
          ))}
        </Card>

        <Section label="HISTORY" count={sessions.length} style={{ marginTop: 24, marginBottom: 12 }} />
        {sessions.length === 0 ? (
          <Card>
            <Txt variant="small" color={c.textDim}>
              No sets yet.
            </Txt>
          </Card>
        ) : (
          <>
            <Card>
              <View style={{ flexDirection: 'row' }}>
                {weighted ? <Stat label="BEST 1RM" value={fmtKg(Math.round(rec.e1rm * 10) / 10)} unit="KG" /> : null}
                {weighted ? <Stat label="HEAVIEST" value={fmtKg(rec.weight)} unit="KG" /> : null}
                {ex.type === 'assisted' ? <Stat label="LEAST HELP" value={fmtKg(rec.assist)} unit="KG" /> : null}
                {ex.type === 'cardio' ? <Stat label="FARTHEST" value={rec.dist ? fmtKg(rec.dist) : '—'} unit="KM" /> : null}
                {ex.type === 'cardio' ? <Stat label="FASTEST" value={rec.speed ? rec.speed.toFixed(1) : '—'} unit="KM/H" /> : null}
                {ex.type === 'cardio' || ex.type === 'time' ? <Stat label="LONGEST" value={fmtKg(rec.time)} unit={ex.type === 'time' ? 'SEC' : 'MIN'} /> : <Stat label="MAX REPS" value={String(rec.reps)} />}
                {ex.type === 'assisted' || ex.type === 'time' ? <Stat label="SESSIONS" value={String(counted.length)} /> : null}
              </View>
              {ex.type === 'cardio' ? (
                <View style={{ flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border }}>
                  <Stat label="ALL KM" value={fmtKg(Math.round(rec.totalDist * 10) / 10)} unit="KM" />
                  <Stat label="ALL TIME" value={fmtKg(Math.round(rec.totalTime))} unit="MIN" />
                  <Stat label="SESSIONS" value={String(counted.length)} />
                </View>
              ) : null}
              {weighted ? (
                <View style={{ flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border }}>
                  <Stat label="BEST SET" value={fmtVolume(rec.setVolume)} unit="KG" />
                  <Stat label="BEST DAY" value={fmtVolume(rec.sessionVolume)} unit="KG" />
                  <Stat label="SESSIONS" value={String(counted.length)} />
                </View>
              ) : null}
            </Card>

            {stuck ? <PlateauCard p={stuck} style={{ marginTop: 12 }} /> : null}

            {chart.length > 1 ? (
              <Card style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {metrics.map((m) => (
                    <Chip key={m} label={METRIC_NAME[m]} active={metric === m} onPress={() => setMetric(m)} />
                  ))}
                </View>
                <LineChart data={chart} format={fmtKg} />
              </Card>
            ) : null}

            <Card style={{ marginTop: 12, paddingVertical: 6 }}>
              {sessions.slice(0, 8).map(({ workout, we }, i) => {
                const best = bestSet(we);
                const d = new Date(workout.started_at);
                return (
                  <View key={workout.id + we.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Txt variant="label" style={{ flex: 1 }}>
                        {d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).toUpperCase()}
                      </Txt>
                      {!counts(we) ? (
                        <Tag label="NOT COUNTED" />
                      ) : best ? (
                        <Txt variant="label" color={accent}>
                          BEST {fmtSetValue(best, ex.type).toUpperCase()}
                        </Txt>
                      ) : null}
                      <Press
                        hitSlop={10}
                        scaleTo={0.9}
                        onPress={() => toggleSavedCounted(workout.id, we.id)}
                        accessibilityRole="button"
                        accessibilityLabel={counts(we) ? "Don't count this day" : 'Count this day again'}
                      >
                        <Ionicons name={counts(we) ? 'eye-outline' : 'eye-off-outline'} size={17} color={counts(we) ? c.textFaint : c.text} />
                      </Press>
                    </View>
                    <Txt variant="mono" color={counts(we) ? undefined : c.textDim} style={{ marginTop: 4 }}>
                      {we.sets
                        .filter((s) => s.done)
                        .map((s) => fmtSetValue(s, ex.type).replace('kg', ''))
                        .join('  ·  ')}
                    </Txt>
                    {notesOf(we, workout.started_at).map((x) => (
                      <Txt key={x.id} variant="small" color={c.textDim} style={{ marginTop: 4 }}>
                        {x.text}
                      </Txt>
                    ))}
                  </View>
                );
              })}
            </Card>
            <Txt variant="small" color={c.textFaint} style={{ marginTop: 10, textAlign: 'center' }}>
              Trained in another gym? Tap the eye: that day stays here, but not in your records and hints.
            </Txt>
          </>
        )}

        {live && !live.exercises.some((e) => e.exercise_id === ex.id) ? (
          <Button
            label="ADD TO LIVE WORKOUT"
            icon="add"
            onPress={() => {
              addExercises([ex.id]);
              haptic.success();
              useFx.getState().info('ADDED', `${exName(ex)} → ${live.name}`);
            }}
            style={{ marginTop: 22 }}
          />
        ) : null}

        {ex.custom ? (
          <View style={{ alignItems: 'center', marginTop: 18 }}>
            <Txt
              variant="label"
              color={c.danger}
              style={{ paddingVertical: 10 }}
              onPress={() =>
                confirm('Delete exercise?', 'Past workouts keep their sets.', 'Delete', () => {
                  useData.getState().remove('exercises', ex.id);
                  haptic.warning();
                  useFx.getState().info('EXERCISE DELETED', exName(ex), { icon: 'undo', onPress: () => useData.getState().restore('exercises', ex.id) });
                  goBack();
                })
              }
            >
              DELETE EXERCISE
            </Txt>
          </View>
        ) : null}
      </ScrollView>
      <MenuHost />
      <FxHost inSheet />
    </View>
  );
}
