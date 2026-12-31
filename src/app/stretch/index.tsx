import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { SheetHeader, Stat } from '@/components/kit';
import { StretchFigure } from '@/components/StretchFigure';
import { Button, Card, Chip, Press, Section, Txt } from '@/components/ui';
import { STRETCH_BY_ID, STRETCH_ROUTINES, STRETCHES } from '@/data/stretches';
import { dateKey, relativeLabel, startOfWeek, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { useStartedWorkouts } from '@/lib/started';
import { afterWorkout, HOLDS, minutesOf, stretchHistory, stretchMuscles, stretchName } from '@/lib/stretching';
import { useNow } from '@/lib/useNow';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';

/** Stretching: something for the workout you just did, ready routines, or one stretch by itself. */
export default function StretchScreen() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const hold = useSettings((s) => s.stretchHold);
  const lang = useSettings((s) => s.exLang);
  const set = useSettings((s) => s.set);
  const history = useStartedWorkouts();
  const now = useNow(60000);
  const after = useMemo(() => afterWorkout(history, now), [history, now]);
  const sessions = useData((s) => s.stretches);
  const done = useMemo(() => stretchHistory(sessions), [sessions]);
  const [open, setOpen] = useState<string | null>(null);

  const today = todayKey();
  const dayOf = (iso: string) => dateKey(new Date(iso));
  const week = done.filter((s) => dayOf(s.started_at) >= startOfWeek(today));
  const start = (id: string, moves: string[], name: string) => router.push(`/stretch/play?id=${id}&moves=${moves.join(',')}&name=${encodeURIComponent(name)}`);

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="RECOVERY" title="STRETCH" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        {after ? (
          <Card style={{ backgroundColor: alpha(accent, 0.09), borderColor: alpha(accent, 0.4), marginBottom: 20 }}>
            <Txt variant="label" color={accent}>
              FOR WHAT YOU TRAINED · {minutesOf(after.moves, hold)} MIN
            </Txt>
            <Txt variant="h1" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ marginTop: 4 }}>
              AFTER {after.workout.name.toUpperCase()}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, marginBottom: 14 }}>
              {after.moves.map((id) => (
                <Figure key={id} id={id} />
              ))}
              {after.moves.length < 4 ? <View style={{ flex: 4 - after.moves.length }} /> : null}
            </View>
            <Button label="START" icon="play" onPress={() => start('after', after.moves, `After ${after.workout.name}`)} />
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Txt variant="label" style={{ flex: 1 }}>
            HOLD EACH FOR
          </Txt>
          {HOLDS.map((s) => (
            <Chip key={s} label={`${s} S`} active={hold === s} onPress={() => set({ stretchHold: s })} style={{ paddingHorizontal: 10 }} />
          ))}
        </View>

        <View style={{ gap: 10 }}>
          {STRETCH_ROUTINES.map((r) => {
            const on = open === r.id;
            return (
              <Card key={r.id} style={{ padding: 0, overflow: 'hidden' }}>
                <Press tapHaptic scaleTo={0.985} onPress={() => setOpen(on ? null : r.id)} accessibilityRole="button" accessibilityState={{ expanded: on }} style={{ padding: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Txt variant="h2">{r.title.toUpperCase()}</Txt>
                      <Txt variant="small" color={c.textDim}>
                        {r.about}
                      </Txt>
                    </View>
                    <Txt variant="label" color={c.text}>
                      {minutesOf(r.moves, hold)} MIN
                    </Txt>
                    <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={17} color={c.textFaint} />
                  </View>
                  {on ? null : (
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                      {r.moves.slice(0, 5).map((id) => (
                        <Figure key={id} id={id} />
                      ))}
                    </View>
                  )}
                </Press>
                {on ? (
                  <Animated.View entering={FadeIn.duration(220)} style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
                    {r.moves.map((id) => {
                      const s = STRETCH_BY_ID[id];
                      return (
                        <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, borderTopWidth: 1, borderTopColor: c.border }}>
                          <StretchFigure fig={s.fig} size={52} />
                          <View style={{ flex: 1 }}>
                            <Txt variant="title" size={14.5}>
                              {stretchName(s, lang)}
                            </Txt>
                            <Txt variant="small" color={c.textDim} numberOfLines={1}>
                              {stretchMuscles(s, lang)}
                            </Txt>
                          </View>
                          <Txt variant="label">{s.sides ? `2 × ${hold} S` : `${hold} S`}</Txt>
                        </View>
                      );
                    })}
                    <Button label="START" icon="play" onPress={() => start(r.id, r.moves, r.title)} style={{ marginTop: 10 }} />
                  </Animated.View>
                ) : null}
              </Card>
            );
          })}
        </View>

        <Section label="ONE STRETCH" count={STRETCHES.length} style={{ marginTop: 26, marginBottom: 12 }} />
        <View style={{ gap: 8 }}>
          {Array.from({ length: Math.ceil(STRETCHES.length / 3) }, (_, r) => STRETCHES.slice(r * 3, r * 3 + 3)).map((row) => (
            <View key={row[0].id} style={{ flexDirection: 'row', gap: 8 }}>
              {row.map((s) => (
                <Press key={s.id} tapHaptic scaleTo={0.96} onPress={() => start('single', [s.id], s.en)} accessibilityRole="button" accessibilityLabel={stretchName(s, lang)} style={{ flex: 1, alignItems: 'center', padding: 8, paddingBottom: 10, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
                  <StretchFigure fig={s.fig} size={76} />
                  <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 15, height: 30, textAlign: 'center', color: c.text, marginTop: 4 }}>
                    {stretchName(s, lang)}
                  </Text>
                </Press>
              ))}
            </View>
          ))}
        </View>

        {done.length ? (
          <>
            <Section label="DONE" count={done.length} style={{ marginTop: 26, marginBottom: 12 }} />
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

function Figure({ id }: { id: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, maxWidth: 68, aspectRatio: 1, borderRadius: 14, backgroundColor: c.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
      <StretchFigure fig={STRETCH_BY_ID[id].fig} size={46} />
    </View>
  );
}
