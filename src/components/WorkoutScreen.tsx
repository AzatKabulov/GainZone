import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, InputAccessoryView, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, FadeIn, FadeOut, interpolate, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { DurationSheet } from '@/components/DurationSheet';
import { ExerciseBlock, KB_ACCESSORY } from '@/components/ExerciseBlock';
import { NoteSheet } from '@/components/Notes';
import { PlateSheet } from '@/components/PlateSheet';
import { ReorderSheet } from '@/components/ReorderSheet';
import { RestSheet } from '@/components/RestSheet';
import { RestDock } from '@/components/RestTimer';
import { getExercise, useExName } from '@/lib/exercise';
import { Button, Empty, Press, Txt } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { confirm, openMenu } from '@/lib/menu';
import { GLIDE, MOVE } from '@/lib/motion';
import { earlierNotes, notesOf } from '@/lib/notes';
import { setPickHandler } from '@/lib/pick';
import { ensureNotificationPermission, startRest } from '@/lib/rest';
import { exerciseSessions, finishedWorkouts, fmtDur, fmtElapsed, fmtVolume, workoutTotals } from '@/lib/stats';
import { supersetInfo } from '@/lib/superset';
import { useNow } from '@/lib/useNow';
import { closeWorkout, leaveWorkout, unmountIfClosed, useWorkoutSheet, WORKOUT_H, workoutY } from '@/lib/workoutSheet';
import { addExercises, completeFilledSets, untickedWithValues, discardWorkout, filledUnticked, finishCheck, finishWorkout, renameWorkout, reorderExercises, setExerciseNotes, setExerciseRest, setLiveDuration } from '@/lib/workout';
import { useActive } from '@/store/active';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { fonts, useTheme } from '@/theme';

// Gestures run on the UI thread, and worklets can't copy `Keyboard` (a class instance) over there: it
// arrives as undefined and `Keyboard.dismiss` takes the whole app down. So they get a plain function.
const hideKeyboard = () => Keyboard.dismiss();

/**
 * Holds the workout page over the tabs (see lib/workoutSheet). It sits inside the tabs' screen, so
 * everything opened from the workout (picker, exercise, finish) lands on top of it on every platform.
 */
export function WorkoutOverlay() {
  const { c } = useTheme();
  const has = useActive((s) => !!s.workout);
  const mounted = useWorkoutSheet((s) => s.mounted);
  const finishing = useWorkoutSheet((s) => s.finishing);

  // discarded while open: the (now empty) page slides away
  useEffect(() => {
    if (!has && mounted && !finishing) closeWorkout();
  }, [has, mounted, finishing]);

  // Android's back button minimises the workout first
  useFocusEffect(
    useCallback(() => {
      if (!mounted) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        closeWorkout();
        return true;
      });
      return () => sub.remove();
    }, [mounted]),
  );

  const slide = useAnimatedStyle(() => {
    const radius = interpolate(workoutY.value, [0, 40], [0, 28], Extrapolation.CLAMP);
    return { transform: [{ translateY: workoutY.value }], borderTopLeftRadius: radius, borderTopRightRadius: radius };
  });
  if (!mounted) return null;
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, overflow: 'hidden' }, slide]}>
      {has ? <WorkoutScreen /> : null}
    </Animated.View>
  );
}

/** The live workout — its own full page. Back = minimise (the workout keeps running). */
function WorkoutScreen() {
  const { c, accent, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const exName = useExName();
  const w = useActive((s) => s.workout);
  const rest = useActive((s) => !!s.rest);
  // coarse clock for the 'still running?' banner; the visible timer ticks on its own (LiveElapsed)
  const now = useNow(30000);
  const [editingName, setEditingName] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [durSeconds, setDurSeconds] = useState(0);
  const [plateKg, setPlateKg] = useState<number | null>(null);

  // a stable function, so exercise blocks keep their memo
  const openReorder = useCallback(() => setReorderOpen(true), []);

  // superset look per exercise; keyed by the group ids so blocks keep their memo while the clock ticks
  const superKey = (w?.exercises ?? []).map((e) => e.superset ?? '').join('|');
  const supers = useMemo(() => supersetInfo(superKey.split('|').map((x) => ({ superset: x || null }))), [superKey]);

  // the exercise whose notes are open, and what was written for it in earlier sessions
  const noteEx = w?.exercises.find((e) => e.id === noteFor);
  const noteEarlier = noteEx
    ? earlierNotes(
        exerciseSessions(finishedWorkouts(useData.getState().workouts), noteEx.exercise_id, w?.id),
        noteEx.exercise_id,
        w?.template_id ? useData.getState().templates[w.template_id] : undefined,
      )
    : [];

  useEffect(() => {
    void ensureNotificationPermission();
  }, []);

  // drag the top bar down to minimise: the whole page follows the finger (the workout keeps running)
  const swipeDown = usePanGesture({
    activeOffsetY: [-10000, 5],
    failOffsetX: [-30, 30],
    onActivate: () => {
      'worklet';
      scheduleOnRN(hideKeyboard);
    },
    onUpdate: (e) => {
      'worklet';
      workoutY.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (workoutY.value > 90 || e.velocityY > 600) {
        workoutY.set(withSpring(WORKOUT_H, { ...GLIDE, velocity: e.velocityY }, () => scheduleOnRN(unmountIfClosed)));
      } else {
        workoutY.set(withSpring(0, GLIDE));
      }
    },
  });

  if (!w) return null;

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
      confirm('Nothing logged yet', 'Tick at least one set to save the workout.', 'Discard workout', discardWorkout);
      return;
    }
    const go = () => {
      const id = finishWorkout();
      if (!id) return;
      haptic.celebrate();
      useFx.getState().celebrate({ kind: 'workout', kicker: 'WORKOUT LOGGED', title: 'DONE.' });
      leaveWorkout(() => router.push(`/finish/${id}`));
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
    confirm('Discard workout?', 'Everything in this session will be lost.', 'Discard', discardWorkout);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* top bar */}
      <GestureDetector gesture={swipeDown}>
        <View style={{ paddingTop: insets.top + 6, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
            <Press tapHaptic scaleTo={0.9} onPress={closeWorkout} accessibilityLabel="Minimise workout" hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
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
          <Empty icon="add-circle-outline" title="EMPTY WORKOUT" text="Add exercises — tick each set as you finish it and the rest timer starts on its own." />
        ) : null}
        {w.exercises.map((we, i) => (
          <Animated.View key={we.id} entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={MOVE}>
            <ExerciseBlock
              we={we}
              workoutId={w.id}
              startedAt={w.started_at}
              templateId={w.template_id}
              index={i}
              count={w.exercises.length}
              onNote={setNoteFor}
              onRest={setRestFor}
              onReorder={openReorder}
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
      <NoteSheet
        visible={!!noteEx}
        title={noteEx ? exName(getExercise(noteEx.exercise_id)) : ''}
        notes={noteEx ? notesOf(noteEx, w.started_at) : []}
        earlier={noteEarlier}
        onChange={(notes) => noteEx && setExerciseNotes(noteEx.id, notes)}
        onClose={() => setNoteFor(null)}
      />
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
    </View>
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
