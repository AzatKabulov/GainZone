import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import type { ExerciseDef } from '@/data/exerciseTypes';
import { LOG_COLS, exName, useExercise } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { openMenu } from '@/lib/menu';
import { setPickHandler } from '@/lib/pick';
import { exerciseSessions, finishedWorkouts, fmtKg, fmtReps, previousForSets, progressionHint, recentNotes } from '@/lib/stats';
import type { SupersetInfo } from '@/lib/superset';
import { swapSuggestions } from '@/lib/swaps';
import { addSet, addWarmups, pinnedNote, removeExercise, removeSet, replaceExercise, setExerciseNote, setSplit, setSuperset, toggleSet, updateSet } from '@/lib/workout';
import { useData, type SetEntry, type WorkoutExercise } from '@/store/data';
import { useFx } from '@/store/fx';
import { alpha, fonts, useTheme } from '@/theme';
import { fmtRestLong } from './RestSheet';
import { SwipeDelete } from './SwipeDelete';
import { ExerciseThumb, mix } from './kit';
import { Press, Txt } from './ui';

export const KB_ACCESSORY = 'gain-kb';
export const REST_PRESETS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
export const fmtRest = (s: number) => (s === 0 ? 'OFF' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

const SET_LABEL: Record<SetEntry['type'], string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' };
const W = { set: 40, kg: 70, reps: 62, kgSplit: 62, side: 50, check: 40, gap: 8 };

/** One exercise in the live workout — laid out like Hevy, styled like the *ZONE apps. */
export const ExerciseBlock = memo(function ExerciseBlock({
  we,
  workoutId,
  templateId,
  index,
  count,
  onRest,
  onReorder,
  superset = null,
  canLinkNext = false,
  onPlates,
}: {
  we: WorkoutExercise;
  workoutId: string;
  templateId: string | null;
  index: number;
  count: number;
  onRest: (weId: string) => void;
  /** press and hold the header (or the menu item): reorder the exercises */
  onReorder: () => void;
  /** superset look (colour bar + label), null when not in one */
  superset?: SupersetInfo | null;
  /** the exercise below can be joined into a superset with this one */
  canLinkNext?: boolean;
  /** open the plate calculator for this weight */
  onPlates?: (kg: number) => void;
}) {
  const { c, accent, isDark } = useTheme();
  const ex = useExercise(we.exercise_id);
  const workouts = useData((s) => s.workouts);
  const sessions = useMemo(() => exerciseSessions(finishedWorkouts(workouts), we.exercise_id, workoutId), [workouts, we.exercise_id, workoutId]);
  const prevs = useMemo(() => previousForSets(sessions[0] ?? null, we.sets), [sessions, we.sets]);
  // no history for this exercise yet → no PREVIOUS column, the fields use the width instead
  const showPrev = prevs.some(Boolean);
  // the notes of the last two times, shown dimmed above where you type today's
  const prevNotes = useMemo(() => recentNotes(sessions, 2), [sessions]);
  const pinned = pinnedNote(templateId, we.exercise_id);
  // the note is typed right in the workout: tap Note, start typing on the line below
  const [editingNote, setEditingNote] = useState(false);
  // every press of Note starts a new line under what you already wrote today
  const [noteSel, setNoteSel] = useState<{ start: number; end: number } | undefined>();
  const startNote = () => {
    let t = we.note.replace(/[ \t]+$/, '');
    if (t && !t.endsWith('\n')) t = `${t}\n`;
    if (t !== we.note) setExerciseNote(we.id, t);
    // the cursor goes to the end, on the fresh line
    setNoteSel({ start: t.length, end: t.length });
    setEditingNote(true);
  };
  const tpl = useData((s) => (templateId ? s.templates[templateId] : undefined));
  const tplEx = tpl?.exercises.find((e) => e.exercise_id === we.exercise_id);
  const isPinned = !!tplEx?.note && tplEx.note === we.note.trim();
  const togglePin = () => {
    if (!tpl || !tplEx) return;
    haptic.tap();
    useData.getState().patch('templates', tpl.id, { exercises: tpl.exercises.map((e) => (e.id === tplEx.id ? { ...e, note: isPinned ? '' : we.note.trim() } : e)) });
  };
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
          setPickHandler((ids) => replaceExercise(we.id, ids[0]), { multi: false, title: 'REPLACE', suggest: swapSuggestions(we.exercise_id, templateId) });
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
      ...(count > 1 ? [{ label: 'Reorder exercises', onPress: onReorder }] : []),
      { label: 'Remove exercise', destructive: true, onPress: () => removeExercise(we.id) },
    ]);

  const longPress = () => {
    if (count < 2) return;
    haptic.medium();
    onReorder();
  };

  // progression hint: target = the routine's planned reps (first working set), else 10
  const planned = templateId ? useData.getState().templates[templateId]?.exercises.find((e) => e.exercise_id === we.exercise_id)?.sets.find((x) => x.type !== 'warmup')?.reps : null;
  const hint = progressionHint(sessions[0] ?? null, ex, planned || 10);
  const open = we.sets.filter((x) => !x.done && x.type !== 'warmup');
  const showHint = !!hint && !we.sets.some((x) => x.done) && open.some((x) => (x.weight ?? 0) < hint.weight);
  const applyHint = () => {
    if (!hint) return;
    haptic.tap();
    for (const x of open) updateSet(we.id, x.id, { weight: hint.weight });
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
        <Press style={{ flex: 1 }} scaleTo={0.98} onPress={() => router.push(`/exercise/${ex.id}`)} onLongPress={longPress} delayLongPress={350}>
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
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 12 }}>
        <Chip icon="timer-outline" label={`Rest: ${we.rest ? fmtRestLong(we.rest) : 'OFF'}`} active={we.rest > 0} onPress={() => onRest(we.id)} />
        <Chip icon={we.note ? 'document-text' : 'document-text-outline'} label="Note" active={!!we.note || editingNote} onPress={startNote} />
        {split ? <Chip icon="git-compare-outline" label="L / R" active onPress={() => setSplit(we.id, false)} /> : null}
      </View>

      {editingNote || we.note || prevNotes.length || (pinned && pinned !== we.note) ? (
        <View style={{ paddingHorizontal: 16, marginTop: 10, gap: 6 }}>
          {editingNote || we.note ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <Ionicons name="document-text" size={14} color={accent} style={{ marginTop: 3 }} />
              {editingNote ? (
                <TextInput
                  autoFocus
                  multiline
                  value={we.note}
                  selection={noteSel}
                  onSelectionChange={() => noteSel && setNoteSel(undefined)}
                  onChangeText={(t) => setExerciseNote(we.id, t)}
                  onBlur={() => {
                    setEditingNote(false);
                    const t = we.note.replace(/\s+$/, '');
                    if (t !== we.note) setExerciseNote(we.id, t);
                  }}
                  inputAccessoryViewID={Platform.OS === 'ios' ? KB_ACCESSORY : undefined}
                  placeholder="Note"
                  placeholderTextColor={c.textFaint}
                  selectionColor={accent}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  style={{ flex: 1, padding: 0, margin: 0, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: c.text }}
                />
              ) : (
                <Press onPress={() => (setNoteSel({ start: we.note.length, end: we.note.length }), setEditingNote(true))} scaleTo={0.99} style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: c.text }}>{we.note}</Text>
                </Press>
              )}
              {editingNote && tplEx && we.note.trim() ? (
                <Press tapHaptic hitSlop={10} onPress={togglePin}>
                  <Ionicons name={isPinned ? 'pin' : 'pin-outline'} size={16} color={isPinned ? accent : c.textFaint} />
                </Press>
              ) : null}
            </View>
          ) : null}
          {pinned && pinned !== we.note ? <DimNote label="PINNED" text={pinned} /> : null}
          {prevNotes.map((n) => (
            <DimNote key={n.date} label={new Date(n.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase()} text={n.text} />
          ))}
        </View>
      ) : null}

      {showHint && hint ? (
        <Press
          onPress={applyHint}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: alpha(accent, 0.1), borderWidth: 1, borderColor: alpha(accent, 0.4) }}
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
          <Animated.View key={s.id} entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} layout={LinearTransition.springify().damping(18)}>
            <SwipeDelete inset={5} onDelete={() => removeSet(we.id, s.id)}>
              <SetRow weId={we.id} s={s} label={label} prev={prevs[i]} ex={ex} split={split} showPrev={showPrev} />
            </SwipeDelete>
          </Animated.View>
        );
      })}

      <Press
        tapHaptic
        scaleTo={0.98}
        onPress={() => addSet(we.id)}
        style={{ marginHorizontal: 16, marginTop: 10, height: 46, borderRadius: 12, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <Ionicons name="add" size={20} color={c.text} />
        <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: c.text }}>Add Set</Text>
      </Press>
    </View>
  );
});

/** A note from an earlier session (or pinned to the routine), shown dimmed. */
function DimNote({ label, text }: { label: string; text: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Text style={{ width: 46, fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 0.8, color: c.textFaint, marginTop: 4 }}>{label}</Text>
      <Text numberOfLines={3} style={{ flex: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: c.textFaint }}>
        {text}
      </Text>
    </View>
  );
}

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
    <Press tapHaptic onPress={onPress} style={{ height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 5, gap: W.gap, backgroundColor: s.done ? mix(c.bg, accent, 0.12) : c.bg }}>
      <Press
        onPress={setMenu}
        scaleTo={0.9}
        style={{ width: W.set, height: 40, borderRadius: 10, backgroundColor: isPR ? alpha('#F5C542', 0.18) : s.done ? alpha(accent, 0.18) : c.surface2, alignItems: 'center', justifyContent: 'center' }}
      >
        {isPR ? <Ionicons name="trophy" size={17} color="#F5C542" /> : <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: typeColor }}>{label}</Text>}
      </Press>
      {showPrev ? (
        <Press style={{ flex: 1, height: 40, justifyContent: 'center' }} onPress={usePrev} scaleTo={0.97}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: fonts.body, fontSize: 14, color: c.textFaint }}>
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
      <SetCheck done={s.done} onPress={() => toggleSet(weId, s.id)} />
    </View>
  );
});

/** Square check like Hevy: grey until done, then the accent with a pop. */
function SetCheck({ done, onPress }: { done: boolean; onPress: () => void }) {
  const { c, accent, onAccent } = useTheme();
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.value = done ? withSequence(withTiming(0.78, { duration: 80 }), withSpring(1, { damping: 7, stiffness: 380 })) : withSequence(withTiming(0.9, { duration: 70 }), withSpring(1));
  }, [done, scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Press onPress={onPress} scaleTo={1} hitSlop={6}>
      <Animated.View style={[{ width: W.check, height: 40, borderRadius: 10, backgroundColor: done ? accent : c.surface2, alignItems: 'center', justifyContent: 'center' }, st]}>
        <Ionicons name="checkmark-sharp" size={22} color={done ? onAccent : c.textFaint} />
      </Animated.View>
    </Press>
  );
}

function NumField({ value, onChange, auto, done, decimal, width }: { value: number | null; onChange: (v: number | null) => void; auto: boolean; done: boolean; decimal?: boolean; width?: number }) {
  const { c, accent, isDark } = useTheme();
  const [text, setText] = useState(value === null || value === undefined ? '' : fmtKg(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value === null || value === undefined ? '' : fmtKg(value));
  }, [value]);
  return (
    <TextInput
      value={text}
      onChangeText={(t) => {
        const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
        setText(clean);
        const n = clean === '' ? null : Number(clean);
        if (clean === '' || Number.isFinite(n)) onChange(n);
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setText(value === null || value === undefined ? '' : fmtKg(value));
      }}
      selectTextOnFocus
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      keyboardAppearance={isDark ? 'dark' : 'light'}
      inputAccessoryViewID={Platform.OS === 'ios' ? KB_ACCESSORY : undefined}
      selectionColor={accent}
      placeholder="—"
      placeholderTextColor={c.textFaint}
      style={{
        width,
        flex: width === undefined ? 1 : undefined,
        minWidth: 0,
        height: 40,
        borderRadius: 10,
        borderWidth: done ? 0 : 1,
        borderColor: c.borderStrong,
        backgroundColor: 'transparent',
        textAlign: 'center',
        fontFamily: done ? fonts.semibold : fonts.medium,
        fontSize: 17,
        color: auto && !done ? c.textDim : c.text,
        paddingVertical: 0,
      }}
    />
  );
}
