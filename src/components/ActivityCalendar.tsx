import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { GROUP_NAME, type GroupId, type MuscleId, MUSCLES } from '@/data/muscles';
import { addDays, dateKey, dayNum, diffDays, monthLong, relativeLabel, startOfWeek, todayKey } from '@/lib/date';
import { getExercise, useExName } from '@/lib/exercise';
import { createPastWorkout } from '@/lib/workout';
import { haptic } from '@/lib/haptics';
import { CALM, MOVE } from '@/lib/motion';
import { exerciseTotals, fmtDur, fmtVolume, isWorking, scoreByDay, setsLine, weekStreak, workoutLabel, workoutsByDay } from '@/lib/stats';
import type { Workout } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';
import { MiniRing } from './MiniRing';
import { monthCells, shiftMonth } from './MonthCalendar';
import { Card, Press, Txt } from './ui';

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Height of a day: room for a rating ring with the workout's name under it. */
const CELL = 46;

/** Main muscle groups a workout hit (primary movers only), most sets first. */
export function workoutGroups(w: Workout): GroupId[] {
  const sets: Partial<Record<GroupId, number>> = {};
  for (const we of w.exercises) {
    const n = we.sets.filter(isWorking).length;
    if (!n) continue;
    const ex = getExercise(we.exercise_id);
    const seen = new Set<GroupId>();
    for (const [m, pct] of Object.entries(ex.m) as [MuscleId, number][]) {
      if (pct < 25) continue;
      const g = MUSCLES[m].group;
      if (seen.has(g)) continue;
      seen.add(g);
      sets[g] = (sets[g] ?? 0) + n;
    }
  }
  return (Object.keys(sets) as GroupId[]).sort((a, b) => (sets[b] ?? 0) - (sets[a] ?? 0));
}

/**
 * Training calendar: the whole month (what you trained is written in each day, swipe sideways for
 * other months), and the selected day's workouts right underneath with every exercise and set.
 */
export function ActivityCalendar({ list, goal }: { list: Workout[]; goal: number }) {
  const { c, accent, onAccent } = useTheme();
  const today = todayKey();
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [day, setDay] = useState<string | null>(today);

  const byDay = useMemo(() => workoutsByDay(list), [list]);
  const scores = useMemo(() => scoreByDay(list), [list]);
  const streak = useMemo(() => weekStreak(list), [list]);

  const weekStart = startOfWeek(today);
  const weekCount = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).reduce((a, k) => a + (byDay[k]?.length ?? 0), 0);

  const cells = monthCells(month);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  const monthDays = Object.keys(byDay).filter((k) => k.startsWith(month));
  const monthCount = monthDays.reduce((a, k) => a + byDay[k].length, 0);
  const [y, m] = month.split('-').map(Number);

  const go = (n: number) => {
    const next = shiftMonth(month, n);
    if (next > thisMonth) return;
    haptic.tap();
    setMonth(next);
    // jump to the latest training day of that month so the details below are never empty by accident
    const trained = Object.keys(byDay).filter((k) => k.startsWith(next)).sort();
    setDay(next === thisMonth ? today : (trained[trained.length - 1] ?? null));
  };

  // swipe the grid sideways: previous month / next month (never into the future)
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const canNext = month < thisMonth;
  const swipe = usePanGesture({
    activeOffsetX: [-14, 14],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      'worklet';
      x.set(e.translationX > 0 || canNext ? e.translationX : e.translationX / 5);
    },
    onDeactivate: (e) => {
      'worklet';
      const dir = e.translationX < -50 || e.velocityX < -500 ? 1 : e.translationX > 50 || e.velocityX > 500 ? -1 : 0;
      if (dir === 0 || (dir === 1 && !canNext)) {
        x.set(withTiming(0, CALM));
        return;
      }
      x.set(
        withTiming(-dir * width * 0.5, { duration: 110, easing: Easing.in(Easing.quad) }, () => {
          scheduleOnRN(go, dir);
          x.set(dir * width * 0.5);
          x.set(withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) }));
        }),
      );
    },
  });
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
    opacity: interpolate(Math.abs(x.value), [0, width * 0.5], [1, 0.15]),
  }));

  return (
    <Animated.View layout={MOVE}>
      <Card style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Press tapHaptic hitSlop={8} onPress={() => go(-1)} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={18} color={c.text} />
          </Press>
          <View style={{ flex: 1 }}>
            <Txt variant="h2">
              {monthLong(new Date(y, m - 1, 1)).toUpperCase()}
              {y !== Number(today.slice(0, 4)) ? ` ${y}` : ''}
            </Txt>
          </View>
          <Press tapHaptic hitSlop={8} disabled={month >= thisMonth} onPress={() => go(1)} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center', opacity: month >= thisMonth ? 0.3 : 1 }}>
            <Ionicons name="chevron-forward" size={18} color={c.text} />
          </Press>
        </View>

        <GestureDetector gesture={swipe}>
          <Animated.View style={slide}>
            <View style={{ flexDirection: 'row', gap: 4, marginTop: 10, marginBottom: 4 }}>
              {DOW.map((d, i) => (
                <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.2, color: c.textFaint }}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={{ gap: 4 }}>
              {rows.map((row, ri) => (
                <View key={ri} style={{ flexDirection: 'row', gap: 4 }}>
                  {row.map((k, i) => {
                    if (!k) return <View key={`p${i}`} style={{ flex: 1, height: CELL }} />;
                    const ws = byDay[k] ?? [];
                    const sel = k === day;
                    const isToday = k === today;
                    const future = k > today;
                    // a rated day shows its ring instead of the solid fill
                    const score = scores[k] ?? null;
                    const filled = ws.length > 0 && score === null;
                    const fg = filled ? onAccent : ws.length ? c.text : isToday ? accent : c.textDim;
                    return (
                      <Press
                        key={k}
                        scaleTo={0.92}
                        disabled={future}
                        accessibilityLabel={`${dayNum(k)} ${monthLong(new Date(y, m - 1, 1))}${ws.length ? `, ${ws.map((w) => w.name).join(', ')}` : ''}${score === null ? '' : `, ${score} percent`}`}
                        onPress={() => {
                          haptic.tap();
                          setDay(k);
                        }}
                        style={{
                          flex: 1,
                          height: CELL,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: filled ? accent : c.surface2,
                          borderWidth: sel ? 2 : 1,
                          borderColor: sel ? c.text : isToday ? accent : ws.length ? 'transparent' : c.border,
                          opacity: future ? 0.3 : 1,
                        }}
                      >
                        {score === null ? (
                          <Text style={{ fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16, color: fg }}>{dayNum(k)}</Text>
                        ) : (
                          <MiniRing value={score} size={30} stroke={3.5} color={accent} track={c.surface3} duration={500}>
                            <Text style={{ fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 15, color: fg }}>{dayNum(k)}</Text>
                          </MiniRing>
                        )}
                        {ws.length ? (
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.6}
                            style={{ fontFamily: fonts.mono, fontSize: 7, letterSpacing: 0.2, color: filled ? onAccent : accent, maxWidth: '92%' }}
                          >
                            {workoutLabel(ws[0].name)}
                            {ws.length > 1 ? `+${ws.length - 1}` : ''}
                          </Text>
                        ) : null}
                      </Press>
                    );
                  })}
                </View>
              ))}
            </View>
          </Animated.View>
        </GestureDetector>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <Txt variant="label" color={c.textFaint} style={{ flex: 1 }}>
            {monthCount} WORKOUT{monthCount === 1 ? '' : 'S'}
            {monthDays.length !== monthCount ? ` · ${monthDays.length} DAYS` : ''}
          </Txt>
          <Pill label={`${weekCount}/${goal} WEEK`} color={weekCount >= goal ? accent : c.textDim} />
          {streak ? <Pill icon="flame" label={`${streak} WK`} color="#F59E0B" /> : null}
        </View>

        {day && ((byDay[day]?.length ?? 0) > 0 || day < today) ? (
          <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border }}>
            <DayDetail day={day} workouts={byDay[day] ?? []} />
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}

/**
 * Everything done on one day: each workout with its totals, then every exercise with all of its
 * sets (weight × reps). Tap a workout for the full session. Empty days offer `+ LOG`.
 */
export function DayDetail({ day, workouts }: { day: string; workouts: Workout[] }) {
  const { c, accent } = useTheme();
  const exName = useExName();
  const today = todayKey();

  if (!workouts.length) {
    return (
      <Animated.View key={day} entering={FadeIn.duration(180)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt variant="label" color={c.textDim} style={{ flex: 1 }}>
          {relativeLabel(day)}
        </Txt>
        {day < today ? (
          <Press tapHaptic hitSlop={8} onPress={() => router.push(`/session/${createPastWorkout(day)}?log=1`)}>
            <Txt variant="label" color={accent}>
              + LOG
            </Txt>
          </Press>
        ) : null}
      </Animated.View>
    );
  }

  return (
    <View style={{ gap: 16 }}>
      {workouts.map((w) => {
        const groups = workoutGroups(w).slice(0, 4);
        return (
          <Animated.View key={w.id} entering={FadeIn.duration(180)}>
            <Press scaleTo={0.985} onPress={() => router.push(`/session/${w.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: accent }} />
              <View style={{ flex: 1 }}>
                <Txt variant="label" color={accent} style={{ marginBottom: 2 }}>
                  {relativeLabel(day)}
                </Txt>
                <Txt variant="title" numberOfLines={1}>
                  {w.name}
                </Txt>
                <Txt variant="label" color={c.textDim} style={{ marginTop: 3 }} numberOfLines={1}>
                  {fmtDur(w.duration_sec)} · {fmtVolume(w.volume)} KG · {w.sets_count} SETS
                  {w.prs_count ? ` · ${w.prs_count} PR` : ''}
                </Txt>
                {groups.length ? (
                  <Txt variant="small" color={c.textFaint} style={{ marginTop: 2 }} numberOfLines={1}>
                    {groups.map((g) => GROUP_NAME[g]).join(' · ')}
                  </Txt>
                ) : null}
              </View>
              {w.score != null ? (
                <Txt variant="mono" color={accent}>
                  {w.score}%
                </Txt>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
            </Press>
            <View style={{ marginTop: 10, gap: 9 }}>
              {w.exercises.map((we) => {
                const line = setsLine(we);
                if (!line) return null;
                const t = exerciseTotals(we);
                return (
                  <Press key={we.id} scaleTo={0.99} onPress={() => router.push(`/exercise/${we.exercise_id}`)}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                      <Txt variant="title" numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
                        {exName(getExercise(we.exercise_id))}
                      </Txt>
                      <Txt variant="label" color={c.textFaint} style={{ fontSize: 9 }}>
                        {t.sets} SETS · {t.reps} REPS
                      </Txt>
                    </View>
                    <Txt variant="mono" color={c.textDim} style={{ marginTop: 2, fontSize: 12, lineHeight: 17 }}>
                      {line}
                    </Txt>
                  </Press>
                );
              })}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

function Pill({ label, color, icon }: { label: string; color: string; icon?: 'flame' }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: alpha(color, 0.12), borderWidth: 1, borderColor: alpha(color, 0.35) }}>
      {icon ? <Ionicons name={icon} size={11} color={color} /> : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.1, color }}>{label}</Text>
    </View>
  );
}

/* ─────────────────────────── recovery ─────────────────────────── */

const RECOVERY: { id: string; label: string; groups: GroupId[] }[] = [
  { id: 'chest', label: 'CHEST', groups: ['chest'] },
  { id: 'back', label: 'BACK', groups: ['back', 'traps'] },
  { id: 'shoulders', label: 'SHOULDERS', groups: ['shoulders'] },
  { id: 'arms', label: 'ARMS', groups: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'LEGS', groups: ['legs'] },
  { id: 'core', label: 'CORE', groups: ['abs'] },
];

/**
 * Days since each body area was last trained as a primary mover. Freshly hit areas are still
 * recovering; the ones left longest float to the front as "due".
 */
export function RecoveryStrip({ list }: { list: Workout[] }) {
  const { c, accent } = useTheme();
  const today = todayKey();
  const items = useMemo(() => {
    const last: Record<string, string> = {};
    for (const w of list) {
      const k = dateKey(new Date(w.started_at));
      const gs = new Set(workoutGroups(w));
      for (const r of RECOVERY) if (r.groups.some((g) => gs.has(g)) && (!last[r.id] || k > last[r.id])) last[r.id] = k;
    }
    return RECOVERY.map((r) => ({ ...r, days: last[r.id] ? diffDays(last[r.id], today) : null })).sort(
      (a, b) => (b.days ?? 999) - (a.days ?? 999),
    );
  }, [list, today]);

  if (!list.length) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        <Txt variant="label" style={{ flex: 1 }}>
          RECOVERY
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {items.map((r) => {
          const fresh = r.days !== null && r.days <= 1;
          const due = r.days === null || r.days >= 5;
          const col = fresh ? '#EF4444' : due ? c.textDim : accent;
          return (
            <View key={r.id} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: fresh ? alpha(col, 0.4) : due ? c.border : alpha(col, 0.45), alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 22, color: col }}>{r.days === null ? '—' : r.days > 30 ? '30+' : `${r.days}D`}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 8, letterSpacing: 0.8, color: c.textDim, marginTop: 2 }}>
                {r.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
