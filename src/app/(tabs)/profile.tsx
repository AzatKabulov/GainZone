import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { ExerciseThumb, Stat } from '@/components/kit';
import { BUILD } from '@/lib/build';
import { Button, Card, displayFont, IconBtn, Press, ProgressBar, Screen, ScreenTitle, Section, TAB_BAR_SPACE, Txt, type IconName } from '@/components/ui';
import { dateKey, diffDays, startOfWeek, todayKey } from '@/lib/date';
import { getExercise, useExName } from '@/lib/exercise';
import { MEASURES, seriesOf, type Measure, type Point } from '@/lib/measure';
import { bmi, metricsSorted, useProfile } from '@/lib/profile';
import { liftTrends, milestones, PR_LABEL, recentPRs } from '@/lib/records';
import { finishedWorkouts, fmtKg, fmtVolume, weekStreak } from '@/lib/stats';
import { useActive } from '@/store/active';
import { useAuth } from '@/store/auth';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { useSync } from '@/store/sync';
import { alpha, fonts, useTheme } from '@/theme';

function BodyLink({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  const { c, accent } = useTheme();
  return (
    <Press tapHaptic scaleTo={0.97} onPress={onPress} accessibilityRole="button" style={{ flex: 1, padding: 14, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name={icon} size={20} color={accent} style={{ flex: 1 }} />
        <Ionicons name="chevron-forward" size={15} color={c.textFaint} />
      </View>
      <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 10, fontSize: 21 }}>
        {title}
      </Txt>
      <Txt variant="small" color={c.textDim} numberOfLines={1} style={{ marginTop: 2 }}>
        {sub}
      </Txt>
    </Press>
  );
}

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
  const ms = useMemo(() => metricsSorted(metrics).filter((m) => m.weight), [metrics]);
  /** the newest tape measurement */
  const tape = useMemo(
    () =>
      MEASURES.filter((m) => m.unit === 'CM')
        .flatMap((m) => {
          const p = seriesOf(metrics, m.key).pop();
          return p ? [{ m, p }] : [];
        })
        .reduce<{ m: Measure; p: Point } | null>((top, x) => (!top || x.p.date > top.p.date ? x : top), null),
    [metrics],
  );
  const stretched = useData((s) => Object.values(s.stretches).filter((x) => !x.deleted && dateKey(new Date(x.started_at)) >= startOfWeek(todayKey())).length);
  const latest = ms[ms.length - 1];
  const first = ms[0];
  const totals = useMemo(() => {
    let volume = 0;
    let sets = 0;
    let prs = 0;
    let sec = 0;
    for (const w of list) {
      volume += w.volume;
      sets += w.sets_count;
      prs += w.prs_count;
      sec += w.duration_sec;
    }
    return { volume, sets, prs, hours: sec / 3600 };
  }, [list]);
  const prs = useMemo(() => recentPRs(list, 5), [list]);
  const lifts = useMemo(() => liftTrends(list, 5), [list]);
  const goals = useMemo(() => milestones(list), [list]);

  const displayName = profile?.name || name || session?.user.email?.split('@')[0] || 'Athlete';
  const initials = displayName.trim().charAt(0).toUpperCase();
  const b = bmi(latest?.weight, profile?.height_cm);
  const syncLabel = !session
    ? 'OFFLINE MODE · DATA ON THIS PHONE'
    : sync.status === 'syncing'
      ? 'SYNCING…'
      : sync.status === 'setup'
        ? `CLOUD NOT SET UP YET · ${dirty} SAVED ON PHONE`
        : sync.status === 'offline'
          ? `OFFLINE · ${dirty} WAITING`
          : sync.status === 'error'
            ? `SYNC ERROR · ${dirty} WAITING`
            : dirty
              ? `${dirty} WAITING TO SYNC`
              : 'BACKED UP TO CLOUD';
  const syncOk = !!session && sync.status === 'idle' && !dirty;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE + (live ? 70 : 0) }} showsVerticalScrollIndicator={false}>
        <ScreenTitle kicker={session?.user.email?.toUpperCase() ?? 'GUEST'} title="YOU" right={<IconBtn icon="settings-outline" onPress={() => router.push('/settings')} />} />

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 32, color: onAccent, marginTop: 4, ...displayFont(initials, 32) }}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="h2">{displayName.toUpperCase()}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Ionicons name={syncOk ? 'cloud-done-outline' : 'cloud-offline-outline'} size={13} color={syncOk ? '#45D483' : c.textDim} />
              <Txt variant="label" style={{ fontSize: 9 }} color={syncOk ? c.textDim : c.textDim}>
                {syncLabel}
              </Txt>
            </View>
          </View>
        </Card>

        <Section label="BODY" action="+ LOG WEIGHT" onAction={() => router.push('/metric')} style={{ marginTop: 24, marginBottom: 12 }} />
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
          {!profile?.height_cm || !latest ? (
            <Press onPress={() => router.push(latest ? '/settings' : '/metric')} style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: alpha(accent, 0.5) }}>
              <Txt variant="small">{!latest ? 'Log your weight to track it over time →' : 'Add your height in settings to see BMI →'}</Txt>
            </Press>
          ) : null}
        </Card>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <BodyLink icon="resize-outline" title="MEASUREMENTS" sub={tape ? `${tape.m.label} ${fmtKg(tape.p.value)} ${tape.m.unit.toLowerCase()}` : 'Chest, arms, thighs…'} onPress={() => router.push('/body')} />
          <BodyLink icon="leaf-outline" title="STRETCHING" sub={stretched ? `${stretched} this week` : 'Ten exercises with a timer'} onPress={() => router.push('/stretch')} />
        </View>

        {/* records */}
        {prs.length ? (
          <>
            <Section label="RECENT RECORDS" count={prs.length} style={{ marginTop: 24, marginBottom: 12 }} />
            <Card style={{ paddingVertical: 4 }}>
              {prs.map((p, i) => {
                const ago = diffDays(dateKey(new Date(p.at)), todayKey());
                return (
                  <Press key={p.exerciseId} scaleTo={0.985} onPress={() => router.push(`/exercise/${p.exerciseId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                    <ExerciseThumb ex={getExercise(p.exerciseId)} size={36} />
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
            <Section label="STRONGEST LIFTS · EST. 1RM" style={{ marginTop: 24, marginBottom: 12 }} />
            <Card style={{ paddingVertical: 4 }}>
              {lifts.map((l, i) => (
                <Press key={l.exerciseId} scaleTo={0.985} onPress={() => router.push(`/exercise/${l.exerciseId}`)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, gap: 10 }}>
                  <ExerciseThumb ex={getExercise(l.exerciseId)} size={34} />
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
            <Section label="NEXT GOALS" style={{ marginTop: 24, marginBottom: 12 }} />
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

        <Section label="LIFETIME" action="STATS →" onAction={() => router.push('/stats')} style={{ marginTop: 24, marginBottom: 12 }} />
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="WORKOUTS" value={String(list.length)} />
            <Stat label="HOURS" value={String(Math.round(totals.hours))} />
            <Stat label="STREAK" value={String(weekStreak(list))} unit="WK" />
          </View>
          <View style={{ height: 1, backgroundColor: c.border, marginVertical: 14 }} />
          <View style={{ flexDirection: 'row' }}>
            <Stat label="VOLUME" value={fmtVolume(totals.volume)} unit="KG" />
            <Stat label="SETS" value={String(totals.sets)} />
            <Stat label="PRS" value={String(totals.prs)} color={totals.prs ? '#F5C542' : undefined} />
          </View>
        </Card>

        <Button label="FULL STATISTICS" icon="stats-chart" variant="outline" onPress={() => router.push('/stats')} style={{ marginTop: 22 }} />
        <Txt variant="label" color={c.textFaint} style={{ textAlign: 'center', marginTop: 18, fontSize: 9 }}>
          GAINZONE · BUILD {BUILD}
        </Txt>
      </ScrollView>
    </Screen>
  );
}
