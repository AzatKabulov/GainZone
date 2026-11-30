import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { InputAccessoryView, Keyboard, Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, FadeInDown, LinearTransition, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Body3D } from '@/components/Body3D';
import { DurationSheet } from '@/components/DurationSheet';
import { ExerciseBlock, KB_ACCESSORY } from '@/components/ExerciseBlock';
import { mix, useBodyPalette } from '@/components/kit';
import { PlateSheet } from '@/components/PlateSheet';
import { RestSheet } from '@/components/RestSheet';
import { RestDock } from '@/components/RestTimer';
import { ReorderSheet } from '@/components/ReorderSheet';
import { MUSCLE_IDS, type MuscleId } from '@/data/muscles';
import { exName, getExercise } from '@/lib/exercise';
import { Button, Empty, Press, Txt } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { confirm, openMenu } from '@/lib/menu';
import { setPickHandler } from '@/lib/pick';
import { ensureNotificationPermission, startRest } from '@/lib/rest';
import { addExerciseToMuscles, emptyMuscleStats, fmtDur, fmtElapsed, fmtVolume, workoutTotals } from '@/lib/stats';
import { supersetInfo } from '@/lib/superset';
import { useNow } from '@/lib/useNow';
import { addExercises, reorderExercises, completeFilledSets, untickedWithValues, discardWorkout, filledUnticked, finishCheck, finishWorkout, renameWorkout, setExerciseRest, setLiveDuration } from '@/lib/workout';
import { useActive } from '@/store/active';
import { useFx } from '@/store/fx';
import { fonts, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

/** The live workout — its own full page. Back = minimise (the workout keeps running). */
export default function WorkoutScreen() {
  const { c, accent, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const w = useActive((s) => s.workout);
  const rest = useActive((s) => !!s.rest);
  // coarse clock for the 'still running?' banner; the visible timer ticks on its own (LiveElapsed)
  const now = useNow(30000);
  const [editingName, setEditingName] = useState(false);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [durSeconds, setDurSeconds] = useState(0);
  const [plateKg, setPlateKg] = useState<number | null>(null);
  const palette = useBodyPalette();
  // muscles worked so far (only changes when a set is ticked) → stable key for the mini figure
  const st = emptyMuscleStats();
  for (const we of w?.exercises ?? []) addExerciseToMuscles(st, we, '');
  const workedKey = MUSCLE_IDS.map((m) => (st[m].sets >= 1 ? 2 : st[m].sets > 0 ? 1 : 0)).join('');
  const worked = useMemo(() => {
    const out: Partial<Record<MuscleId, string>> = {};
    MUSCLE_IDS.forEach((m, i) => {
      if (workedKey[i] === '2') out[m] = accent;
      else if (workedKey[i] === '1') out[m] = mix(palette.idle, accent, 0.5);
    });
    return out;
  }, [workedKey, accent, palette.idle]);

  // superset look per exercise; keyed by the group ids so blocks keep their memo while the clock ticks
  const superKey = (w?.exercises ?? []).map((e) => e.superset ?? '').join('|');
  const supers = useMemo(() => supersetInfo(superKey.split('|').map((x) => ({ superset: x || null }))), [superKey]);

  useEffect(() => {
    void ensureNotificationPermission();
  }, []);

  const back = goBack;

  // full-screen page that slides up, follows your finger when you drag the top bar down, and
  // slides away (minimise: the workout keeps running)
  const { height } = useWindowDimensions();
  const y = useSharedValue(height);
  useEffect(() => {
    y.set(withSpring(0, { damping: 28, stiffness: 280, overshootClamping: true }));
  }, [y]);
  const minimise = () => {
    haptic.light();
    y.set(withTiming(height, { duration: 230, easing: Easing.out(Easing.cubic) }, () => scheduleOnRN(goBack)));
  };
  const swipeDown = usePanGesture({
    activeOffsetY: [-10000, 5],
    failOffsetX: [-30, 30],
    onUpdate: (e) => {
      'worklet';
      y.set(e.translationY < 0 ? e.translationY / 6 : e.translationY);
    },
    onDeactivate: (e) => {
      'worklet';
      if (y.value > 90 || e.velocityY > 600) {
        const ms = Math.max(150, Math.min(240, ((height - y.value) / Math.max(e.velocityY, 1)) * 1000));
        y.set(withTiming(height, { duration: ms, easing: Easing.out(Easing.quad) }, () => scheduleOnRN(goBack)));
      } else {
        y.set(withSpring(0, { velocity: e.velocityY, damping: 26, stiffness: 320 }));
      }
    },
  });
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    borderTopLeftRadius: interpolate(y.value, [0, 40], [0, 24], 'clamp'),
    borderTopRightRadius: interpolate(y.value, [0, 40], [0, 24], 'clamp'),
  }));

  if (!w) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}>
        <Empty icon="barbell-outline" title="NO LIVE WORKOUT" action="BACK" onAction={back} />
      </View>
    );
  }

  const totals = workoutTotals(w.exercises);
  const elapsed = (now - Date.parse(w.started_at)) / 1000;

  const openDuration = () => {
    setDurSeconds((Date.now() - Date.parse(w.started_at)) / 1000);
    setDurOpen(true);
  };

  const add = () => {
    setPickHandler((ids) => addExercises(ids), { multi: true, title: 'ADD EXERCISES' });
    router.push('/pick');
  };

  const finish = () => {
    const chk = finishCheck();
    const typed = filledUnticked();
    if (chk.doneSets === 0 && typed === 0) {
      confirm('Nothing logged yet', 'Tick at least one set to save the workout.', 'Discard workout', () => {
        discardWorkout();
        back();
      });
      return;
    }
    const go = () => {
      const id = finishWorkout();
      if (!id) return;
      haptic.celebrate();
      useFx.getState().celebrate({ kind: 'workout', kicker: 'WORKOUT LOGGED', title: 'DONE.' });
      router.replace(`/finish/${id}`);
    };
    // empty unticked rows mean nothing — only ask when an unticked set has numbers in it
    if (chk.unfinished === 0 || untickedWithValues() === 0) return go();
    const pl = (n: number) => `${n} set${n > 1 ? 's' : ''}`;
    openMenu(`${pl(chk.unfinished)} not ticked`, [
      ...(typed ? [{ label: `Tick ${pl(typed)} with numbers & finish`, onPress: () => (completeFilledSets(), go()) }] : []),
      ...(chk.doneSets ? [{ label: `Finish — drop unticked sets`, destructive: !typed, onPress: go }] : []),
    ]);
  };

  const discard = () =>
    confirm('Discard workout?', 'Everything in this session will be lost.', 'Discard', () => {
      discardWorkout();
      back();
    });

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: c.bg, overflow: 'hidden' }, slide]}>
      {/* top bar — drag it down to minimise */}
      <GestureDetector gesture={swipeDown}>
      <View style={{ paddingTop: insets.top + 6, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
          <Press tapHaptic scaleTo={0.9} onPress={minimise} hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-down" size={22} color={c.text} />
          </Press>
          {editingName ? (
            <TextInput
              autoFocus
              value={w.name}
              onChangeText={renameWorkout}
              onBlur={() => setEditingName(false)}
              onSubmitEditing={() => setEditingName(false)}
              selectionColor={accent}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              style={{ flex: 1, fontFamily: fonts.display, fontSize: 24, color: c.text, padding: 0 }}
            />
          ) : (
            <Press onPress={() => setEditingName(true)} scaleTo={0.98} style={{ flex: 1 }}>
              <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                {w.name.toUpperCase()}
              </Txt>
            </Press>
          )}
          <Press tapHaptic scaleTo={0.9} onPress={() => setTimerOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="alarm-outline" size={22} color={c.text} />
          </Press>
          <Button label="FINISH" small onPress={finish} style={{ paddingHorizontal: 18, height: 44 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
          <Metric label="DURATION" value={<LiveElapsed since={w.started_at} />} color={accent} onPress={openDuration} />
          <Metric label="VOLUME" value={`${fmtVolume(totals.volume)} kg`} />
          <Metric label="SETS" value={String(totals.sets)} />
          <View style={{ width: 84, height: 70 }}>
            <Body3D colors={worked} palette={palette} ring={accent} background={c.bg} dual interactive={false} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
      </GestureDetector>

      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + (rest ? 120 : 40) }}
      >
        {elapsed > 3 * 3600 ? (
          <View style={{ margin: 16, marginBottom: 0, padding: 14, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: '#F59E0B66', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="hourglass-outline" size={22} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Txt variant="title">Running for {fmtDur(elapsed)}</Txt>
              <Txt variant="small" color={c.textDim}>
                Forgot to finish? Set the real duration first.
              </Txt>
            </View>
            <Button label="FIX" small variant="outline" onPress={openDuration} />
          </View>
        ) : null}
        {w.exercises.length === 0 ? (
          <Empty icon="add-circle-outline" title="EMPTY WORKOUT" />
        ) : null}
        {w.exercises.map((we, i) => (
          <Animated.View key={we.id} entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(360)} layout={LinearTransition.springify().damping(18)}>
            <ExerciseBlock
              we={we}
              workoutId={w.id}
              templateId={w.template_id}
              index={i}
              count={w.exercises.length}
              onRest={setRestFor}
              onReorder={() => setReorderOpen(true)}
              superset={supers[i]}
              canLinkNext={i < w.exercises.length - 1 && !(we.superset && w.exercises[i + 1].superset === we.superset)}
              onPlates={setPlateKg}
            />
          </Animated.View>
        ))}

        <View style={{ paddingHorizontal: 16, marginTop: 22, gap: 10 }}>
          <Button label="ADD EXERCISE" icon="add" onPress={add} />
          <Press tapHaptic onPress={discard} style={{ alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20 }}>
            <Txt variant="label" color={c.danger}>
              DISCARD WORKOUT
            </Txt>
          </Press>
        </View>
      </ScrollView>

      <RestDock />
      <ReorderSheet visible={reorderOpen} items={w.exercises} onApply={reorderExercises} onClose={() => setReorderOpen(false)} />
      <PlateSheet kg={plateKg} onClose={() => setPlateKg(null)} />
      <RestSheet
        visible={!!restFor}
        title="REST TIMER"
        subtitle={restFor ? exName(getExercise(w.exercises.find((e) => e.id === restFor)?.exercise_id ?? '')) : undefined}
        value={w.exercises.find((e) => e.id === restFor)?.rest ?? 120}
        onDone={(v) => {
          if (restFor) setExerciseRest(restFor, v);
          setRestFor(null);
        }}
        onClose={() => setRestFor(null)}
      />
      <DurationSheet
        visible={durOpen}
        seconds={durSeconds}
        startedAt="live"
        onDone={(sec) => {
          setLiveDuration(sec);
          setDurOpen(false);
        }}
        onClose={() => setDurOpen(false)}
      />
      <RestSheet
        visible={timerOpen}
        title="TIMER"
        subtitle="Start a rest countdown"
        value={90}
        action="START"
        onDone={(v) => {
          if (v) startRest(v, '', 'Timer');
          setTimerOpen(false);
        }}
        onClose={() => setTimerOpen(false)}
      />

      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={KB_ACCESSORY} backgroundColor={isDark ? '#1A1A1D' : '#EAE6DD'}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border }}>
            <Press tapHaptic onPress={() => Keyboard.dismiss()} style={{ height: 34, paddingHorizontal: 16, borderRadius: 9, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 17, letterSpacing: 1.2, color: isDark ? '#0A0A0B' : '#FFFFFF', marginTop: 2 }}>DONE</Text>
            </Press>
          </View>
        </InputAccessoryView>
      ) : null}
    </Animated.View>
  );
}

/** The running clock — its own component so only this text re-renders every second. */
function LiveElapsed({ since }: { since: string }) {
  const now = useNow(1000);
  return <>{fmtElapsed((now - Date.parse(since)) / 1000)}</>;
}

function Metric({ label, value, color, onPress }: { label: string; value: React.ReactNode; color?: string; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Txt variant="label" style={{ fontSize: 10 }}>
          {label}
        </Txt>
        {onPress ? <Ionicons name="pencil" size={10} color={c.textFaint} /> : null}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.semibold, fontSize: 19, color: color ?? c.text, marginTop: 4 }}>
        {value}
      </Text>
    </>
  );
  return onPress ? (
    <Press tapHaptic scaleTo={0.96} onPress={onPress} style={{ flex: 1 }} hitSlop={8}>
      {body}
    </Press>
  ) : (
    <View style={{ flex: 1 }}>{body}</View>
  );
}
