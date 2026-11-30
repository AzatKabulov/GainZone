import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { Stat } from '@/components/kit';
import { YearCard } from '@/components/YearCalendar';
import { BUILD } from '@/lib/build';
import { Button, Card, IconBtn, Press, ProgressBar, Screen, ScreenTitle, Section, TAB_BAR_SPACE, Txt } from '@/components/ui';
import { addDays, dateKey, diffDays, monthShort, startOfWeek, todayKey } from '@/lib/date';
import { getExercise, useExName } from '@/lib/exercise';
import { bmi, metricsSorted, useProfile } from '@/lib/profile';
import { liftTrends, milestones, PR_LABEL, recentPRs } from '@/lib/records';
import { finishedWorkouts, fmtKg, fmtVolume, weekStreak, workoutsByDay } from '@/lib/stats';
import { useActive } from '@/store/active';
import { useAuth } from '@/store/auth';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { useSync } from '@/store/sync';
import { alpha, fonts, useTheme } from '@/theme';

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function ProfileScreen() {
  const { c, accent, onAccent } = useTheme();
  const session = useAuth((s) => s.session);
  const name = useSettings((s) => s.name);
  const profile = useProfile();
  const workouts = useData((s) => s.workouts);
  const metrics = useData((s) => s.metrics);
  const dirty = useData((s) => Object.keys(s.dirty).length);
  const sync = useSync();
  const live = useActive((s) => !!s.workout);
  const exName = useExName();

  const list = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const byDay = useMemo(() => workoutsByDay(list), [list]);
  const ms = useMemo(() => metricsSorted(metrics).filter((m) => m.weight), [metrics]);
  const latest = ms[ms.length - 1];
  const first = ms[0];
  const prs = useMemo(() => recentPRs(list, 5), [list]);
  const lifts = useMemo(() => liftTrends(list, 5), [list]);
  const goals = useMemo(() => milestones(list), [list]);
  const totals = useMemo(() => {
    let sec = 0;
    let sets = 0;
    for (const w of list) {
      sec += w.duration_sec;
      sets += w.sets_count;
    }
    return { hours: Math.round(sec / 3600), sets, volume: list.reduce((a, w) => a + w.volume, 0) };
  }, [list]);

  const displayName = profile?.name || name || session?.user.email?.split('@')[0] || 'Athlete';
  const initials = displayName.trim().charAt(0).toUpperCase();
  const b = bmi(latest?.weight, profile?.height_cm);
  const firstAt = list.length ? new Date(list[list.length - 1].started_at) : null;
  const since = firstAt ? `${monthShort(dateKey(firstAt))} ${firstAt.getFullYear()}` : null;

  // only worth a word when something needs attention
  const syncNote = !session ? 'LOCAL ONLY' : sync.status === 'error' ? 'SYNC ERROR' : sync.status === 'setup' || sync.status === 'offline' || dirty ? `${dirty} NOT SYNCED` : null;

  const goal = profile?.weekly_goal ?? 4;
  const today = todayKey();
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(today), i));
  const weekCount = weekDays.reduce((a, k) => a + (byDay[k]?.length ?? 0), 0);
  const streak = weekStreak(list);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE + (live ? 70 : 0) }} showsVerticalScrollIndicator={false}>
        <ScreenTitle title="YOU" right={<IconBtn icon="settings-outline" onPress={() => router.push('/settings')} />} />

        {/* who */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 34, color: onAccent, marginTop: 4 }}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="h1" numberOfLines={1}>
              {displayName.toUpperCase()}
            </Txt>
            {list.length ? (
              <Txt variant="label" color={c.textDim} style={{ marginTop: 2 }}>
                {list.length} WORKOUTS · {since}
              </Txt>
            ) : null}
          </View>
          {syncNote ? (
            <Press tapHaptic hitSlop={8} onPress={() => router.push('/settings')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 9, borderRadius: 9, backgroundColor: c.surface2 }}>
              <Ionicons name="cloud-offline-outline" size={13} color={c.textDim} />
              <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1, color: c.textDim }}>{syncNote}</Text>
            </Press>
          ) : null}
        </View>

        {/* this week */}
        <Card style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Txt variant="label">THIS WEEK</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: weekCount >= goal ? accent : c.text }}>{weekCount}</Text>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.textFaint }}>/ {goal}</Text>
              </View>
            </View>
            {streak ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 9, backgroundColor: alpha('#F59E0B', 0.12), borderWidth: 1, borderColor: alpha('#F59E0B', 0.35) }}>
                <Ionicons name="flame" size={13} color="#F59E0B" />
                <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.1, color: '#F59E0B' }}>{streak} WK</Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
            {weekDays.map((k, i) => {
              const done = (byDay[k]?.length ?? 0) > 0;
              const isToday = k === today;
              return (
                <View key={k} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: '100%', height: 34, borderRadius: 10, backgroundColor: done ? accent : c.surface2, borderWidth: isToday && !done ? 1.5 : 0, borderColor: accent, alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <Ionicons name="checkmark-sharp" size={17} color={onAccent} /> : null}
                  </View>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1, color: isToday ? accent : c.textFaint }}>{DOW[i]}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        <View style={{ height: 12 }} />
        <YearCard list={list} />

        {/* records */}
        {prs.length ? (
          <>
            <Section label="RECENT RECORDS" count={prs.length} style={{ marginTop: 26, marginBottom: 12 }} />
            <Card style={{ paddingVertical: 4 }}>
              {prs.map((p, i) => {
                const ago = diffDays(dateKey(new Date(p.at)), today);
                return (
                  <Press key={p.exerciseId} scaleTo={0.985} onPress={() => router.push(`/exercise/${p.exerciseId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                    <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: alpha('#F5C542', 0.14), alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="trophy" size={16} color="#F5C542" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt variant="title" numberOfLines={1} style={{ fontSize: 15 }}>
                        {exName(getExercise(p.exerciseId))}
                      </Txt>
                      <Txt variant="label" color={c.textFaint} style={{ fontSize: 9, marginTop: 2 }}>
                        {PR_LABEL[p.kind]} · {ago <= 0 ? 'TODAY' : `${ago}D AGO`}
                      </Txt>
                    </View>
                    <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.text }}>{p.text}</Text>
                  </Press>
                );
              })}
            </Card>
          </>
        ) : null}

        {/* strongest lifts */}
        {lifts.length ? (
          <>
            <Section label="STRONGEST LIFTS · EST. 1RM" style={{ marginTop: 26, marginBottom: 12 }} />
            <Card style={{ paddingVertical: 4 }}>
              {lifts.map((l, i) => (
                <Press key={l.exerciseId} scaleTo={0.985} onPress={() => router.push(`/exercise/${l.exerciseId}`)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, gap: 10 }}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 18, color: accent, width: 20 }}>{i + 1}</Text>
                  <Txt variant="title" style={{ flex: 1, fontSize: 15 }} numberOfLines={1}>
                    {exName(getExercise(l.exerciseId))}
                  </Txt>
                  {l.delta ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Ionicons name={l.delta > 0 ? 'caret-up' : 'caret-down'} size={11} color={l.delta > 0 ? c.success : c.danger} />
                      <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: l.delta > 0 ? c.success : c.danger }}>{fmtKg(Math.abs(l.delta))}</Text>
                    </View>
                  ) : null}
                  <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.text, minWidth: 54, textAlign: 'right' }}>{fmtKg(l.e1rm)}</Text>
                  <Txt variant="label">KG</Txt>
                </Press>
              ))}
            </Card>
          </>
        ) : null}

        {/* next goals */}
        {list.length ? (
          <>
            <Section label="NEXT GOALS" style={{ marginTop: 26, marginBottom: 12 }} />
            <Card style={{ gap: 16 }}>
              {goals.map((g) => (
                <View key={g.label}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 }}>
                    <Txt variant="label" style={{ flex: 1 }}>
                      {g.label}
                    </Txt>
                    <Text style={{ fontFamily: fonts.display, fontSize: 18, color: c.text }}>{g.valueText}</Text>
                    <Text style={{ fontFamily: fonts.display, fontSize: 18, color: c.textFaint }}> / {g.targetText}</Text>
                  </View>
                  <ProgressBar value={g.value / g.target} />
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {/* body */}
        <Section label="BODY" action="+ LOG WEIGHT" onAction={() => router.push('/metric')} style={{ marginTop: 26, marginBottom: 12 }} />
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="WEIGHT" value={latest?.weight ? fmtKg(latest.weight) : '—'} unit="KG" />
            <Stat label="HEIGHT" value={profile?.height_cm ? String(profile.height_cm) : '—'} unit="CM" />
            <Stat label="BMI" value={b ? String(b) : '—'} />
          </View>
          {latest && first && latest.id !== first.id && latest.weight && first.weight ? (
            <Txt variant="mono" color={c.textDim} style={{ marginTop: 10 }}>
              {latest.weight - first.weight >= 0 ? '+' : '−'}
              {fmtKg(Math.abs(Math.round((latest.weight - first.weight) * 10) / 10))} KG SINCE {new Date(first.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase()}
            </Txt>
          ) : null}
          {ms.length > 1 ? (
            <View style={{ marginTop: 12 }}>
              <LineChart data={ms.slice(-30).map((m) => ({ label: m.date.slice(5).split('-').reverse().join('.'), value: m.weight ?? 0 }))} height={130} format={(v) => `${fmtKg(v)}`} />
            </View>
          ) : null}
        </Card>

        {/* all time */}
        {list.length ? (
          <>
            <Section label="ALL TIME" style={{ marginTop: 26, marginBottom: 12 }} />
            <Card>
              <View style={{ flexDirection: 'row' }}>
                <Stat label="HOURS" value={String(totals.hours)} />
                <Stat label="SETS" value={totals.sets.toLocaleString('en-US')} />
                <Stat label="VOLUME" value={fmtVolume(totals.volume)} unit="KG" />
              </View>
            </Card>
          </>
        ) : null}

        <Button label="FULL STATISTICS" icon="stats-chart" variant="outline" onPress={() => router.push('/stats')} style={{ marginTop: 22 }} />
        <Txt variant="label" color={c.textFaint} style={{ textAlign: 'center', marginTop: 18, fontSize: 9 }}>
          GAINZONE · BUILD {BUILD}
        </Txt>
      </ScrollView>
    </Screen>
  );
}
