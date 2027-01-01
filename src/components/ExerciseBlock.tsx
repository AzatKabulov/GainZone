import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { memo, useEffect, useMemo, useRef } from 'react';
import { Keyboard, Platform, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import type { ExerciseDef } from '@/data/exerciseTypes';
import { LOG_COLS, useExercise, useExName } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { openMenu } from '@/lib/menu';
import { CALM, MOVE } from '@/lib/motion';
import { earlierNotes, notesOf } from '@/lib/notes';
import { setPickHandler } from '@/lib/pick';
import { liftsOf, mergeGains, plateauDays, plateauOf, recordsInOrder, recordText } from '@/lib/progress';
import { counts, exerciseSessions, finishedWorkouts, fmtKg, fmtReps, previousForSets, progressionHint } from '@/lib/stats';
import type { SupersetInfo } from '@/lib/superset';
import { swapSuggestions } from '@/lib/swaps';
import { addSet, addWarmups, removeExercise, removeSet, replaceExercise, setSplit, setSuperset, toggleCounted, toggleSet, updateSet } from '@/lib/workout';
import { useData, type SetEntry, type WorkoutExercise } from '@/store/data';
import { useFx } from '@/store/fx';
import { alpha, fonts, useTheme } from '@/theme';
import { fmtRestLong } from './RestSheet';
import { NOTE_ICON, NoteLines } from './Notes';
import { NumberField } from './NumberField';
import { PlateauCard } from './PlateauCard';
import { SwipeDelete } from './SwipeDelete';
import { ExerciseThumb, mix } from './kit';
import { Press, Txt } from './ui';

export const KB_ACCESSORY = 'gain-kb';
const GOLD = '#F5C542';
export const REST_PRESETS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
export const fmtRest = (s: number) => (s === 0 ? 'OFF' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

const SET_LABEL: Record<SetEntry['type'], string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' };
const W = { set: 40, kg: 70, reps: 62, kgSplit: 62, side: 50, check: 40, gap: 8 };
/** Paddings of a set row, the corners of its boxes, and how far the highlight of a done set reaches past them. */
const ROW = { padX: 16, padY: 5, radius: 14, grow: 3 };

/** One exercise in the live workout — laid out like Hevy, styled like the *ZONE apps. */
export const ExerciseBlock = memo(function ExerciseBlock({
  we,
  workoutId,
  startedAt,
  templateId,
  index,
  count,
  onNote,
  onRest,
  onReorder,
  superset = null,
  canLinkNext = false,
  onPlates,
}: {
  we: WorkoutExercise;
  workoutId: string;
  startedAt: string;
  templateId: string | null;
  index: number;
  count: number;
  onNote: (weId: string) => void;
  onRest: (weId: string) => void;
  /** press and hold the header (or the menu item) */
  onReorder: () => void;
  /** superset look (colour bar + label), null when not in one */
  superset?: SupersetInfo | null;
  /** the exercise below can be joined into a superset with this one */
  canLinkNext?: boolean;
  /** open the plate calculator for this weight */
  onPlates?: (kg: number) => void;
}) {
  const { c, accent } = useTheme();
  const ex = useExercise(we.exercise_id);
  const workouts = useData((s) => s.workouts);
  const sessions = useMemo(() => exerciseSessions(finishedWorkouts(workouts), we.exercise_id, workoutId), [workouts, we.exercise_id, workoutId]);
  const exName = useExName();
  // days marked "don't count" keep their notes, but nothing is compared with them
  const past = useMemo(() => sessions.filter(({ we: x }) => counts(x)), [sessions]);
  const off = !counts(we);
  const prevs = useMemo(() => previousForSets(past[0] ?? null, we.sets), [past, we.sets]);
  // what the ticked sets beat, ever
  const record = useMemo(() => (off ? null : mergeGains([...recordsInOrder(we.sets, liftsOf(past), ex.type).values()].flat())), [off, past, we.sets, ex.type]);
  // no history for this exercise yet: no PREVIOUS column, the fields use the width instead
  const showPrev = prevs.some(Boolean);
  const routine = useData((s) => (templateId ? s.templates[templateId] : undefined));
  const earlier = useMemo(() => earlierNotes(sessions, we.exercise_id, routine), [sessions, we.exercise_id, routine]);
  const notes = notesOf(we, startedAt);
  const cols = LOG_COLS[ex.type];
  const single = ex.type === 'time';
  const canSplit = ex.type === 'weight_reps' || ex.type === 'bw_reps' || ex.type === 'assisted';
  const split = !!we.split && canSplit;
  let workIdx = 0;

  const menu = () =>
    openMenu(exName(ex), [
      { label: 'Exercise details', onPress: () => router.push(`/exercise/${ex.id}`) },
      ...(canSplit ? [{ label: split ? 'One reps field' : 'Left / right reps', onPress: () => setSplit(we.id, !split) }] : []),
      {
        label: 'Replace exercise',
        onPress: () => {
          setPickHandler((ids) => replaceExercise(we.id, ids[0]), { multi: false, title: 'REPLACE', suggest: swapSuggestions(we.replaced_from ?? we.exercise_id, templateId, we.exercise_id) });
          router.push('/pick');
        },
      },
      ...(ex.type === 'weight_reps'
        ? [
            {
              label: 'Add warm-up sets',
              onPress: () => {
                if (!addWarmups(we.id)) useFx.getState().info('ENTER A WEIGHT FIRST', 'Warm-ups are worked out from your working weight.');
              },
            },
          ]
        : []),
      ...((ex.equip === 'barbell' || ex.equip === 'smith') && onPlates
        ? [{ label: 'Plate calculator', onPress: () => onPlates(we.sets.find((x) => !x.done && x.type !== 'warmup')?.weight ?? we.sets[0]?.weight ?? 60) }]
        : []),
      ...(canLinkNext ? [{ label: 'Superset with next exercise', onPress: () => setSuperset(we.id, true) }] : []),
      ...(superset ? [{ label: 'Remove from superset', onPress: () => setSuperset(we.id, false) }] : []),
      { label: off ? 'Count this day again' : "Don't count today (other gym)", onPress: () => toggleCounted(we.id) },
      ...(count > 1 ? [{ label: 'Reorder exercises', onPress: onReorder }] : []),
      { label: 'Remove exercise', destructive: true, onPress: () => removeExercise(we.id) },
    ]);

  const longPress = () => {
    if (count < 2) return;
    haptic.medium();
    onReorder();
  };

  // progression hint: target = the routine's planned reps (first working set), else 10
  const planned = routine?.exercises.find((e) => e.exercise_id === we.exercise_id)?.sets.find((x) => x.type !== 'warmup')?.reps;
  const hint = off ? null : progressionHint(past[0] ?? null, ex, planned || 10);
  const open = we.sets.filter((x) => !x.done && x.type !== 'warmup');
  const showHint = !!hint && !we.sets.some((x) => x.done) && open.some((x) => (x.weight ?? 0) < hint.weight);
  // no progress for a while: say so, with something to try ("go up" comes first)
  const stuck = useMemo(() => (off ? null : plateauOf(ex, plateauDays(past), Date.parse(startedAt))), [off, ex, past, startedAt]);
  const showStuck = !!stuck && !showHint && !we.sets.some((x) => x.done);
  const canUseStuck = !!stuck && stuck.weight !== null && open.some((x) => x.weight !== stuck.weight);
  const applyWeight = (weight: number) => {
    haptic.tap();
    for (const x of open) updateSet(we.id, x.id, { weight });
  };

  return (
    <View style={{ paddingTop: superset && !superset.first ? 12 : 22, paddingBottom: 6 }}>
      {superset ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 4, width: 3, borderRadius: 2, top: superset.first ? 22 : 0, bottom: superset.last ? 6 : 0, backgroundColor: superset.color }}
        />
      ) : null}
      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <Press scaleTo={0.94} onPress={() => router.push(`/exercise/${ex.id}`)} onLongPress={longPress} delayLongPress={350}>
          <ExerciseThumb ex={ex} size={46} />
        </Press>
        <Press style={{ flex: 1 }} scaleTo={0.98} onPress={() => router.push(`/exercise/${ex.id}`)} onLongPress={longPress} delayLongPress={350} accessibilityHint="Press and hold to reorder">
          <Text numberOfLines={2} style={{ fontFamily: fonts.semibold, fontSize: 18, lineHeight: 23, color: accent }}>
            {exName(ex)}
          </Text>
          {superset ? (
            <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, color: superset.color, marginTop: 2 }}>
              SUPERSET {superset.letter}
              {superset.last ? ' · REST AFTER THIS' : ' · NO REST, GO NEXT'}
            </Text>
          ) : null}
        </Press>
        <Press hitSlop={8} onPress={menu} scaleTo={0.9} style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ellipsis-vertical" size={20} color={c.text} />
        </Press>
      </View>

      {/* Rest / Note buttons */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, marginTop: 12 }}>
        <Chip icon="timer-outline" label={`Rest: ${we.rest ? fmtRestLong(we.rest) : 'OFF'}`} active={we.rest > 0} onPress={() => onRest(we.id)} />
        <Chip icon={NOTE_ICON} label="Add note" active={notes.length > 0} onPress={() => onNote(we.id)} />
        {split ? <Chip icon="git-compare-outline" label="L / R" active onPress={() => setSplit(we.id, false)} /> : null}
        {off ? <Chip icon="eye-off-outline" label="Not counted" active onPress={() => toggleCounted(we.id)} /> : null}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <NoteLines earlier={earlier} notes={notes} onPress={() => onNote(we.id)} />
      </View>

      {showHint && hint ? (
        <Press
          onPress={() => applyWeight(hint.weight)}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, backgroundColor: alpha(accent, 0.1), borderWidth: 1, borderColor: alpha(accent, 0.4) }}
        >
          <Ionicons name="trending-up" size={18} color={accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14.5, color: c.text }}>Go up to {fmtKg(hint.weight)} kg</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: c.textDim, marginTop: 1 }}>
              Last time {hint.sets}×{hint.reps}+ at {fmtKg(hint.from)} kg
            </Text>
          </View>
          <Text style={{ fontFamily: fonts.display, fontSize: 16, letterSpacing: 1.2, color: accent, marginTop: 2 }}>APPLY</Text>
        </Press>
      ) : null}

      {showStuck && stuck ? (
        <PlateauCard p={stuck} onApply={canUseStuck && stuck.weight !== null ? () => applyWeight(stuck.weight!) : undefined} style={{ marginHorizontal: 16, marginTop: 12 }} />
      ) : null}

      {/* table header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 16, marginBottom: 4, gap: W.gap }}>
        <Head w={W.set} center>
          SET
        </Head>
        {showPrev ? <Head flex>PREVIOUS</Head> : null}
        {!single ? (
          <Head w={showPrev ? (split ? W.kgSplit : W.kg) : undefined} flex={!showPrev} center>
            {cols[0]}
          </Head>
        ) : null}
        {split ? (
          <>
            <Head w={showPrev ? W.side : undefined} flex={!showPrev} center>
              L
            </Head>
            <Head w={showPrev ? W.side : undefined} flex={!showPrev} center>
              R
            </Head>
          </>
        ) : (
          <Head w={showPrev ? W.reps : undefined} flex={!showPrev} center>
            {cols[1]}
          </Head>
        )}
        <View style={{ width: W.check, alignItems: 'center' }}>
          <Ionicons name="checkmark" size={16} color={c.textDim} />
        </View>
      </View>

      {we.sets.map((s, i) => {
        const label = s.type === 'normal' ? String(++workIdx) : SET_LABEL[s.type];
        return (
          <Animated.View key={s.id} entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} layout={MOVE}>
            <SwipeDelete padX={ROW.padX} padY={ROW.padY} radius={ROW.radius} grow={s.done ? ROW.grow : 0} onDelete={() => removeSet(we.id, s.id)}>
              <SetRow weId={we.id} s={s} label={label} prev={prevs[i]} ex={ex} split={split} showPrev={showPrev} />
            </SwipeDelete>
          </Animated.View>
        );
      })}

      {record ? (
        <Animated.View
          entering={FadeIn.duration(220)}
          layout={MOVE}
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, backgroundColor: alpha(GOLD, 0.12), borderWidth: 1, borderColor: alpha(GOLD, 0.5) }}
        >
          <Ionicons name="trophy" size={20} color={GOLD} />
          <View style={{ flex: 1 }}>
            <Txt variant="label" color={c.text} style={{ fontSize: 10 }}>
              NEW RECORD
            </Txt>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14.5, lineHeight: 19, color: c.text, marginTop: 2 }}>{recordText(record, ex.type)}</Text>
          </View>
        </Animated.View>
      ) : null}

      <Animated.View layout={MOVE}>
        <Press
          scaleTo={0.98}
          onPress={() => addSet(we.id)}
          style={{ marginHorizontal: 16, marginTop: 10, height: 46, borderRadius: 16, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Ionicons name="add" size={20} color={accent} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15.5, color: c.text }}>Add set</Text>
        </Press>
      </Animated.View>
    </View>
  );
});

function Head({ children, w, flex, center }: { children: string; w?: number; flex?: boolean; center?: boolean }) {
  return (
    <Txt variant="label" style={{ width: w, flex: flex ? 1 : undefined, textAlign: center ? 'center' : 'left', fontSize: 10, letterSpacing: 1.2 }}>
      {children}
    </Txt>
  );
}

function Chip({ icon, label, onPress, active }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; active?: boolean }) {
  const { c, accent } = useTheme();
  return (
    <Press tapHaptic onPress={onPress} style={{ height: 38, paddingHorizontal: 15, borderRadius: 19, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <Ionicons name={icon} size={17} color={active ? accent : c.textDim} />
      <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: active ? c.text : c.textDim }}>{label}</Text>
    </Press>
  );
}

function prevText(p: SetEntry | null, ex: ExerciseDef): string {
  if (!p) return '—';
  if (ex.type === 'time') return `${p.time ?? 0}s`;
  if (ex.type === 'cardio') return `${p.time ?? 0}min · ${fmtKg(p.dist ?? 0)}km`;
  if (ex.type === 'bw_reps') return p.weight ? `+${fmtKg(p.weight)} × ${fmtReps(p)}` : `${fmtReps(p)} reps`;
  if (ex.type === 'assisted') return `−${fmtKg(p.weight)} × ${fmtReps(p)}`;
  if (p.weight === null || p.weight === undefined) return `${fmtReps(p)} reps`;
  return `${fmtKg(p.weight)} × ${fmtReps(p)}`;
}

const SetRow = memo(function SetRow({ weId, s, label, prev, ex, split, showPrev }: { weId: string; s: SetEntry; label: string; prev: SetEntry | null; ex: ExerciseDef; split: boolean; showPrev: boolean }) {
  const { c, accent } = useTheme();
  const single = ex.type === 'time';
  const isPR = !!s.pr?.length && s.done;
  const field1: keyof SetEntry = ex.type === 'cardio' ? 'time' : 'weight';
  const field2: keyof SetEntry = ex.type === 'cardio' ? 'dist' : ex.type === 'time' ? 'time' : 'reps';
  const typeColor = s.type === 'warmup' ? '#F59E0B' : s.type === 'drop' ? '#60A5FA' : s.type === 'failure' ? c.danger : c.text;

  const setMenu = () =>
    openMenu(`Set ${label}`, [
      { label: 'Normal', onPress: () => updateSet(weId, s.id, { type: 'normal' }) },
      { label: 'Warm-up', onPress: () => updateSet(weId, s.id, { type: 'warmup' }) },
      { label: 'Drop set', onPress: () => updateSet(weId, s.id, { type: 'drop' }) },
      { label: 'To failure', onPress: () => updateSet(weId, s.id, { type: 'failure' }) },
      { label: 'Delete set', destructive: true, onPress: () => removeSet(weId, s.id) },
    ]);

  const usePrev = () => {
    if (!prev || s.done) return;
    haptic.tap();
    updateSet(weId, s.id, { weight: prev.weight, reps: prev.reps, reps_r: split ? (prev.reps_r ?? prev.reps) : null, time: prev.time ?? null, dist: prev.dist ?? null });
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: ROW.padX, paddingVertical: ROW.padY, gap: W.gap, backgroundColor: c.bg }}>
      {s.done ? (
        <View
          style={{ position: 'absolute', left: ROW.padX - ROW.grow, right: ROW.padX - ROW.grow, top: ROW.padY - ROW.grow, bottom: ROW.padY - ROW.grow, borderRadius: ROW.radius + ROW.grow, backgroundColor: mix(c.bg, accent, 0.12), pointerEvents: 'none' }}
        />
      ) : null}
      <Press
        onPress={setMenu}
        scaleTo={0.9}
        style={{ width: W.set, height: 40, borderRadius: 14, backgroundColor: isPR ? alpha(GOLD, 0.18) : s.done ? alpha(accent, 0.18) : c.surface2, alignItems: 'center', justifyContent: 'center' }}
      >
        {isPR ? <Ionicons name="trophy" size={17} color={GOLD} /> : <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: typeColor }}>{label}</Text>}
      </Press>
      {showPrev ? (
        <Press style={{ flex: 1, height: 40, justifyContent: 'center' }} onPress={usePrev} scaleTo={0.97}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: fonts.body, fontSize: 15.5, color: c.textFaint }}>
            {prevText(prev, ex)}
          </Text>
        </Press>
      ) : null}
      {!single ? <NumField value={s[field1] as number | null} auto={!!s.auto} done={s.done} decimal width={showPrev ? (split ? W.kgSplit : W.kg) : undefined} onChange={(v) => updateSet(weId, s.id, { [field1]: v })} /> : null}
      {split ? (
        <>
          <NumField value={s.reps} auto={!!s.auto} done={s.done} width={showPrev ? W.side : undefined} onChange={(v) => updateSet(weId, s.id, { reps: v })} />
          <NumField value={s.reps_r ?? null} auto={!!s.auto} done={s.done} width={showPrev ? W.side : undefined} onChange={(v) => updateSet(weId, s.id, { reps_r: v })} />
        </>
      ) : (
        <NumField value={s[field2] as number | null} auto={!!s.auto} done={s.done} decimal={ex.type === 'cardio'} width={showPrev ? W.reps : undefined} onChange={(v) => updateSet(weId, s.id, { [field2]: v })} />
      )}
      <SetCheck
        done={s.done}
        onPress={() => {
          // the set is typed in: put the keyboard away (the workout's list keeps it open on a button tap)
          Keyboard.dismiss();
          toggleSet(weId, s.id);
        }}
      />
    </View>
  );
});

/** Check button like Hevy: grey until done, then the accent, with one short press-in. */
function SetCheck({ done, onPress }: { done: boolean; onPress: () => void }) {
  const { c, accent, onAccent } = useTheme();
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.value = withSequence(withTiming(0.88, { duration: 80 }), withTiming(1, CALM));
  }, [done, scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Press onPress={onPress} scaleTo={1} hitSlop={6}>
      <Animated.View style={[{ width: W.check, height: 40, borderRadius: 14, backgroundColor: done ? accent : c.surface2, alignItems: 'center', justifyContent: 'center' }, st]}>
        <Ionicons name="checkmark-sharp" size={22} color={done ? onAccent : c.textFaint} />
      </Animated.View>
    </Press>
  );
}

function NumField({ value, onChange, auto, done, decimal, width }: { value: number | null; onChange: (v: number | null) => void; auto: boolean; done: boolean; decimal?: boolean; /** none = share the free space */ width?: number }) {
  const { c } = useTheme();
  return (
    <NumberField
      value={value}
      onChange={onChange}
      decimal={!!decimal}
      placeholder="—"
      accessoryID={Platform.OS === 'ios' ? KB_ACCESSORY : undefined}
      box={{ width, flex: width === undefined ? 1 : undefined, minWidth: 0, height: 40, borderRadius: 14, borderWidth: done ? 0 : 1, borderColor: c.borderStrong }}
      text={{ fontFamily: done ? fonts.semibold : fonts.medium, fontSize: 17, color: auto && !done ? c.textDim : c.text }}
    />
  );
}
