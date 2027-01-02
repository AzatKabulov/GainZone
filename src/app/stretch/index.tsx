import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { SheetHeader, Stat } from '@/components/kit';
import { StretchStill } from '@/components/StretchModel';
import { Button, Card, Press, Section, Txt } from '@/components/ui';
import { FULL_ROUTINE, STRETCH_BY_ID, STRETCH_ROUTINES } from '@/data/stretches';
import { dateKey, relativeLabel, startOfWeek, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { useStartedWorkouts } from '@/lib/started';
import { afterWorkout, doseOf, eachOf, minutesOf, say, stretchHistory, stretchName } from '@/lib/stretching';
import { useNow } from '@/lib/useNow';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { useSettings } from '@/store/settings';
import { alpha, useTheme } from '@/theme';

const start = (id: string, moves: string[], name: string) => router.push(`/stretch/play?id=${id}&moves=${moves.join(',')}&name=${encodeURIComponent(name)}`);

/** Stretching: the whole routine, one of its blocks, or something for the workout you just did. */
export default function StretchScreen() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const lang = useSettings((s) => s.exLang);
  const history = useStartedWorkouts();
  const now = useNow(60000);
  const after = useMemo(() => afterWorkout(history, now), [history, now]);
  const sessions = useData((s) => s.stretches);
  const done = useMemo(() => stretchHistory(sessions), [sessions]);

  const today = todayKey();
  const dayOf = (iso: string) => dateKey(new Date(iso));
  const week = done.filter((s) => dayOf(s.started_at) >= startOfWeek(today));

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="RECOVERY" title="STRETCH" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        {after ? (
          <Card style={{ backgroundColor: alpha(accent, 0.09), borderColor: alpha(accent, 0.4), marginBottom: 12 }}>
            <Txt variant="label" color={accent}>
              FOR WHAT YOU TRAINED · {minutesOf(after.moves)} MIN
            </Txt>
            <Txt variant="h1" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ marginTop: 4 }}>
              AFTER {after.workout.name.toUpperCase()}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, marginBottom: 14 }}>
              {after.moves.map((id) => (
                <StretchStill key={id} id={id} width={72} height={56} />
              ))}
            </View>
            <Button label="START" icon="play" onPress={() => start('after', after.moves, `After ${after.workout.name}`)} />
          </Card>
        ) : null}

        <Card>
          <Txt variant="label">
            ALL {FULL_ROUTINE.moves.length} EXERCISES · {minutesOf(FULL_ROUTINE.moves)} MIN
          </Txt>
          <Txt variant="h1" style={{ marginTop: 4, marginBottom: 14 }}>
            {FULL_ROUTINE.title.toUpperCase()}
          </Txt>
          <Button label="START" icon="play" variant={after ? 'outline' : 'primary'} onPress={() => start(FULL_ROUTINE.id, FULL_ROUTINE.moves, FULL_ROUTINE.title)} />
        </Card>

        {STRETCH_ROUTINES.map((r) => (
          <View key={r.id} style={{ marginTop: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt variant="h2">{r.title.toUpperCase()}</Txt>
                <Txt variant="small" color={c.textDim}>
                  {r.about}
                </Txt>
              </View>
              <Button small label={`${minutesOf(r.moves)} MIN`} icon="play" onPress={() => start(r.id, r.moves, r.title)} />
            </View>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {r.moves.map((id, i) => {
                const s = STRETCH_BY_ID[id];
                const each = eachOf(s);
                return (
                  <Press key={id} tapHaptic scaleTo={0.985} onPress={() => router.push(`/stretch/${id}`)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                    <StretchStill id={id} width={112} height={84} />
                    <View style={{ flex: 1 }}>
                      <Txt variant="title" size={15} numberOfLines={2}>
                        {stretchName(s, lang)}
                      </Txt>
                      <Txt variant="label" color={accent} style={{ marginTop: 3, marginBottom: 4 }}>
                        {doseOf(s)}
                        {each ? ` · ${each}` : ''}
                      </Txt>
                      <Txt variant="small" color={c.textDim}>
                        {say(s.why, lang)}
                      </Txt>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={c.textFaint} />
                  </Press>
                );
              })}
            </Card>
          </View>
        ))}

        {done.length ? (
          <>
            <Section label="DONE" count={done.length} style={{ marginTop: 28, marginBottom: 12 }} />
            <Card>
              <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                <Stat label="THIS WEEK" value={String(week.length)} unit={week.length === 1 ? 'SESSION' : 'SESSIONS'} />
                <Stat label="TIME THIS WEEK" value={String(Math.round(week.reduce((a, s) => a + s.duration_sec, 0) / 60))} unit="MIN" />
              </View>
              {done.slice(0, 8).map((s) => (
                <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.border }}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="title" size={14.5} numberOfLines={1}>
                      {s.moves.length === 1 && STRETCH_BY_ID[s.moves[0]] ? stretchName(STRETCH_BY_ID[s.moves[0]], lang) : s.name}
                    </Txt>
                    <Txt variant="label" style={{ fontSize: 9, marginTop: 2 }}>
                      {relativeLabel(dayOf(s.started_at))}
                    </Txt>
                  </View>
                  <Txt variant="mono" color={c.textDim}>
                    {Math.max(1, Math.round(s.duration_sec / 60))} MIN
                  </Txt>
                  <Press
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Delete session"
                    onPress={() => {
                      useData.getState().remove('stretches', s.id);
                      haptic.warning();
                      useFx.getState().info('SESSION DELETED', s.name, { icon: 'undo', onPress: () => useData.getState().restore('stretches', s.id) });
                    }}
                  >
                    <Ionicons name="close" size={16} color={c.textFaint} />
                  </Press>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
      <FxHost inSheet />
    </View>
  );
}
