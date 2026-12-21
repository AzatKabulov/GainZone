import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fmtRest, REST_PRESETS } from '@/components/ExerciseBlock';
import { FxHost } from '@/components/FxHost';
import { MenuHost } from '@/components/MenuHost';
import { NOTE_ICON, NoteLines, NoteSheet } from '@/components/Notes';
import { ReorderSheet } from '@/components/ReorderSheet';
import { SwipeDelete } from '@/components/SwipeDelete';
import { ExerciseThumb, FieldLabel, SheetHeader } from '@/components/kit';
import { Button, EdgeFade, Empty, Input, Press, Txt } from '@/components/ui';
import type { ExerciseDef } from '@/data/exerciseTypes';
import { nowIso } from '@/lib/date';
import { exName, getExercise } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { confirm, openMenu } from '@/lib/menu';
import { MOVE } from '@/lib/motion';
import { notesOf, withNotes } from '@/lib/notes';
import { setPickHandler } from '@/lib/pick';
import { fmtKg } from '@/lib/stats';
import { linkWithNext, normalizeSupersets, supersetInfo, unlink, type SupersetInfo } from '@/lib/superset';
import { inOrder, startOrAsk, startWorkout } from '@/lib/workout';
import { useData, uuid, type TemplateExercise, type TemplateSet } from '@/store/data';
import { useFx } from '@/store/fx';
import { alpha, fonts, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

const blankSet = (): TemplateSet => ({ id: uuid(), type: 'normal', weight: null, reps: null, reps_r: null });

/** Every set row needs its own key: rows keyed by position would show a deleted row's numbers. */
const withSetIds = (list: TemplateExercise[]) => list.map((e) => ({ ...e, sets: e.sets.map((x) => (x.id ? x : { ...x, id: uuid() })) }));

export default function RoutineEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const existing = useData((s) => (id && id !== 'new' ? s.templates[id] : undefined));
  const [name, setName] = useState(existing?.name ?? '');
  const [items, setItems] = useState<TemplateExercise[]>(() => withSetIds(existing?.exercises ?? []));
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const noteItem = items.find((t) => t.id === notesFor);
  // when notes from older builds (which had no date) were written, as far as we know
  const [since] = useState(() => existing?.created_at ?? nowIso());
  const supers = supersetInfo(items);
  const isNew = !existing;

  const patchItem = (iid: string, fn: (t: TemplateExercise) => TemplateExercise) => setItems((l) => l.map((t) => (t.id === iid ? fn(t) : t)));

  const addExercises = () => {
    setPickHandler(
      (ids) =>
        setItems((l) => [
          ...l,
          ...ids.map((eid) => {
            const ex = getExercise(eid);
            return {
              id: uuid(),
              exercise_id: eid,
              rest: ex.rest,
              note: '',
              split: !!ex.uni,
              sets: [blankSet(), blankSet(), blankSet()],
            };
          }),
        ]),
      { multi: true, title: 'ADD EXERCISES' },
    );
    router.push('/pick');
  };

  const save = (thenStart = false) => {
    const clean = name.trim() || 'New Routine';
    let tid = existing?.id;
    if (existing) useData.getState().patch('templates', existing.id, { name: clean, exercises: items });
    else tid = useData.getState().create('templates', { name: clean, exercises: items, sort_order: Date.now() }).id;
    haptic.success();
    useFx.getState().info(isNew ? 'ROUTINE CREATED' : 'ROUTINE SAVED', clean);
    if (thenStart && tid) {
      const id = tid;
      startOrAsk(() => startWorkout(id));
    } else goBack();
  };

  const del = () =>
    existing &&
    confirm('Delete routine?', 'Your workout history stays.', 'Delete', () => {
      useData.getState().remove('templates', existing.id);
      haptic.warning();
      useFx.getState().info('ROUTINE DELETED', existing.name, { icon: 'undo', onPress: () => useData.getState().restore('templates', existing.id) });
      goBack();
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={isNew ? 'NEW' : 'EDIT'} title="ROUTINE" onClose={() => goBack()} />
      <View style={{ flex: 1 }}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 30 }}>
          <FieldLabel>NAME</FieldLabel>
          <Input value={name} onChangeText={setName} placeholder="Chest + Back" autoFocus={isNew} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, marginBottom: 4 }}>
            <Txt variant="label" color={c.text}>
              EXERCISES
            </Txt>
            <Txt variant="label" color={c.textFaint}>
              {String(items.length).padStart(2, '0')}
            </Txt>
            <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
          </View>

          {items.length === 0 ? <Empty icon="list-outline" title="NO EXERCISES" /> : null}

          {items.map((t, i) => (
            <Animated.View key={t.id} entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={MOVE}>
              <RoutineExercise
                t={t}
                since={since}
                superset={supers[i]}
                canLinkNext={i < items.length - 1 && !(t.superset && items[i + 1].superset === t.superset)}
                onSuperset={(join) => setItems((l) => (join ? linkWithNext(l, i) : unlink(l, i)))}
                onChange={(fn) => patchItem(t.id, fn)}
                onNotes={() => setNotesFor(t.id)}
                onReorder={items.length > 1 ? () => setReorderOpen(true) : undefined}
                onRemove={() => setItems((l) => normalizeSupersets(l.filter((x) => x.id !== t.id)))}
              />
            </Animated.View>
          ))}

          <Animated.View layout={MOVE}>
            <Button label="ADD EXERCISES" icon="add" variant="outline" onPress={addExercises} style={{ marginTop: 14 }} />
            <Button label={isNew ? 'CREATE ROUTINE' : 'SAVE'} icon="checkmark" onPress={() => save(false)} style={{ marginTop: 24 }} />
            {items.length ? <Button label="SAVE & START" icon="play" variant="outline" onPress={() => save(true)} style={{ marginTop: 10 }} /> : null}
          </Animated.View>
          {!isNew ? (
            <Press tapHaptic onPress={del} style={{ alignSelf: 'center', paddingVertical: 14, marginTop: 8 }}>
              <Txt variant="label" color={c.danger}>
                DELETE ROUTINE
              </Txt>
            </Press>
          ) : null}
        </ScrollView>
        <EdgeFade edge="top" color={c.bgElevated} />
      </View>
      <NoteSheet
        visible={!!noteItem}
        title={noteItem ? exName(getExercise(noteItem.exercise_id)) : ''}
        notes={noteItem ? notesOf(noteItem, since) : []}
        onChange={(notes) => noteItem && patchItem(noteItem.id, (x) => withNotes(x, notes))}
        onClose={() => setNotesFor(null)}
      />
      <ReorderSheet visible={reorderOpen} items={items} onApply={(ids) => setItems((l) => normalizeSupersets(inOrder(l, ids)))} onClose={() => setReorderOpen(false)} />
      <MenuHost />
      <FxHost inSheet />
    </View>
  );
}

/** Kind of a set's two numbers: which field they fill and the unit written next to them. */
type FieldSpec = { key: 'weight' | 'reps' | 'reps_r' | 'time' | 'dist'; unit: string };

function fieldsOf(type: ExerciseDef['type'], split: boolean): FieldSpec[] {
  if (type === 'time') return [{ key: 'time', unit: 'sec' }];
  if (type === 'cardio')
    return [
      { key: 'time', unit: 'min' },
      { key: 'dist', unit: 'km' },
    ];
  const load: FieldSpec = { key: 'weight', unit: type === 'bw_reps' ? '+kg' : type === 'assisted' ? '−kg' : 'kg' };
  return split ? [load, { key: 'reps', unit: 'L' }, { key: 'reps_r', unit: 'R' }] : [load, { key: 'reps', unit: 'reps' }];
}

const CARD_PAD = 16;

function RoutineExercise({
  t,
  since,
  superset,
  canLinkNext,
  onSuperset,
  onChange,
  onNotes,
  onReorder,
  onRemove,
}: {
  t: TemplateExercise;
  since: string;
  superset: SupersetInfo | null;
  canLinkNext: boolean;
  onSuperset: (join: boolean) => void;
  onChange: (fn: (t: TemplateExercise) => TemplateExercise) => void;
  onNotes: () => void;
  /** missing when there is nothing to reorder */
  onReorder?: () => void;
  onRemove: () => void;
}) {
  const { c, accent } = useTheme();
  const ex = getExercise(t.exercise_id);
  const canSplit = ex.type === 'weight_reps' || ex.type === 'bw_reps' || ex.type === 'assisted';
  const split = (t.split ?? !!ex.uni) && canSplit;
  const fields = fieldsOf(ex.type, split);
  const notes = notesOf(t, since);
  const patchSet = (id: string | undefined, patch: Partial<TemplateSet>) => onChange((x) => ({ ...x, sets: x.sets.map((y) => (y.id === id ? { ...y, ...patch } : y)) }));
  const removeSet = (id: string | undefined) => {
    haptic.light();
    onChange((x) => ({ ...x, sets: x.sets.filter((y) => y.id !== id) }));
  };
  const addSet = () => {
    haptic.light();
    onChange((x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? blankSet()), id: uuid(), type: 'normal' }] }));
  };

  const menu = () =>
    openMenu(exName(ex), [
      ...(canSplit ? [{ label: split ? 'One reps field' : 'Left / right reps', onPress: () => onChange((x) => ({ ...x, split: !split })) }] : []),
      ...(canLinkNext ? [{ label: 'Superset with next exercise', onPress: () => onSuperset(true) }] : []),
      ...(superset ? [{ label: 'Remove from superset', onPress: () => onSuperset(false) }] : []),
      ...(onReorder ? [{ label: 'Reorder exercises', onPress: onReorder }] : []),
      {
        label: 'Replace exercise',
        onPress: () => {
          setPickHandler((ids) => onChange((x) => ({ ...x, exercise_id: ids[0] })), { multi: false, title: 'REPLACE' });
          router.push('/pick');
        },
      },
      { label: 'Remove', destructive: true, onPress: onRemove },
    ]);

  let n = 0;
  return (
    <Animated.View
      layout={MOVE}
      style={{
        marginTop: superset && !superset.first ? 6 : 14,
        paddingVertical: CARD_PAD,
        borderRadius: 26,
        overflow: 'hidden',
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: superset ? superset.color + '88' : c.border,
        borderLeftWidth: superset ? 4 : 1,
      }}
    >
      <View style={{ paddingHorizontal: CARD_PAD }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Press
            scaleTo={0.98}
            delayLongPress={350}
            onLongPress={() => {
              haptic.medium();
              onReorder?.();
            }}
            accessibilityHint="Press and hold to reorder"
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <ExerciseThumb ex={ex} size={46} />
            <View style={{ flex: 1 }}>
              <Txt variant="title" numberOfLines={2} style={{ fontSize: 17, lineHeight: 22 }}>
                {exName(ex)}
              </Txt>
              {superset ? (
                <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, color: superset.color, marginTop: 2 }}>SUPERSET {superset.letter}</Text>
              ) : null}
            </View>
          </Press>
          <Press hitSlop={8} scaleTo={0.9} onPress={menu} accessibilityLabel="Exercise options" style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="ellipsis-horizontal" size={20} color={c.textDim} />
          </Press>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
          <Pill
            icon="timer-outline"
            label={t.rest ? `Rest ${fmtRest(t.rest)}` : 'Rest off'}
            active={t.rest > 0}
            onPress={() => openMenu('Rest timer', REST_PRESETS.map((s) => ({ label: (s === 0 ? 'Off' : fmtRest(s)) + (s === t.rest ? '  ✓' : ''), onPress: () => onChange((x) => ({ ...x, rest: s })) })))}
          />
          <Pill icon={NOTE_ICON} label="Add note" onPress={onNotes} />
          {split ? <Pill icon="git-compare-outline" label="L / R" active onPress={() => onChange((x) => ({ ...x, split: false }))} /> : null}
        </View>
        <NoteLines notes={notes} onPress={onNotes} />
      </View>

      <View style={{ marginTop: 12 }}>
        {t.sets.map((s) => {
          const warm = s.type === 'warmup';
          if (!warm) n++;
          return (
            <Animated.View key={s.id} entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} layout={MOVE}>
              <SwipeDelete padX={CARD_PAD} padY={3} onDelete={() => removeSet(s.id)}>
                <View style={{ paddingHorizontal: CARD_PAD, paddingVertical: 3 }}>
                  <View style={{ height: 48, borderRadius: 16, paddingHorizontal: 6, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center' }}>
                    <Press
                      tapHaptic
                      scaleTo={0.9}
                      onPress={() => patchSet(s.id, { type: warm ? 'normal' : 'warmup' })}
                      accessibilityLabel={warm ? 'Warm-up set, tap for a normal set' : `Set ${n}, tap for a warm-up set`}
                      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: warm ? alpha(WARM, 0.16) : c.surface3, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: warm ? WARM : c.textDim }}>{warm ? 'W' : n}</Text>
                    </Press>
                    {fields.map((f) => (
                      <Field key={f.key} value={s[f.key] ?? null} unit={f.unit} onChange={(v) => patchSet(s.id, { [f.key]: v })} />
                    ))}
                  </View>
                </View>
              </SwipeDelete>
            </Animated.View>
          );
        })}
      </View>

      <Animated.View layout={MOVE} style={{ paddingHorizontal: CARD_PAD, marginTop: 4, marginBottom: -6 }}>
        <Press onPress={addSet} scaleTo={0.97} style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name="add" size={19} color={accent} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>Add set</Text>
        </Press>
      </Animated.View>
    </Animated.View>
  );
}

const WARM = '#F59E0B';

function Pill({ icon, label, onPress, active }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; active?: boolean }) {
  const { c, accent } = useTheme();
  return (
    <Press tapHaptic onPress={onPress} style={{ height: 34, paddingHorizontal: 13, borderRadius: 17, backgroundColor: active ? alpha(accent, 0.12) : c.surface2, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={15} color={active ? accent : c.textDim} />
      <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: active ? c.text : c.textDim }}>{label}</Text>
    </Press>
  );
}

/** A number with its unit, e.g. "90 kg". The whole area is tappable and lights up while you type. */
function Field({ value, unit, onChange }: { value: number | null; unit: string; onChange: (v: number | null) => void }) {
  const { c, accent, isDark } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState(value === null ? '' : fmtKg(value));
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={() => input.current?.focus()}
      style={{ flex: 1, height: 38, marginLeft: 6, borderRadius: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: focused ? alpha(accent, 0.12) : 'transparent' }}
    >
      <TextInput
        ref={input}
        value={text}
        onChangeText={(t) => {
          const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
          setText(clean);
          onChange(clean === '' ? null : Number(clean));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectTextOnFocus
        keyboardType="decimal-pad"
        keyboardAppearance={isDark ? 'dark' : 'light'}
        selectionColor={accent}
        placeholder="0"
        placeholderTextColor={c.textFaint}
        accessibilityLabel={unit}
        style={{ flex: 1.15, width: 0, minWidth: 0, height: 38, textAlign: 'right', fontFamily: fonts.semibold, fontSize: 18, color: c.text, paddingVertical: 0, paddingHorizontal: 0 }}
      />
      <Text style={{ flex: 1, paddingLeft: 5, paddingTop: 2, fontFamily: fonts.body, fontSize: 13, color: c.textDim }}>{unit}</Text>
    </Pressable>
  );
}
