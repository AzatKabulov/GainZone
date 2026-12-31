import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DurationSheet } from '@/components/DurationSheet';
import { FxHost } from '@/components/FxHost';
import { MenuHost } from '@/components/MenuHost';
import { FieldLabel, SheetHeader, Stat, Tag } from '@/components/kit';
import { NOTE_ICON } from '@/components/Notes';
import { NumberField } from '@/components/NumberField';
import { ScoreCard } from '@/components/RateWorkout';
import { Button, Card, Empty, Input, Press, Section, Txt } from '@/components/ui';
import { dateKey, relativeLabel } from '@/lib/date';
import { getExercise, useExName } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { confirm, openMenu } from '@/lib/menu';
import { notesOf } from '@/lib/notes';
import { counts, FEELINGS, fmtDur, fmtSetValue, fmtVolume, workoutTotals } from '@/lib/stats';
import { blankLoggedExercise, setSavedDuration, startOrAsk, startWorkoutFrom, templateFromExercises, toggleSavedCounted } from '@/lib/workout';
import { setPickHandler } from '@/lib/pick';
import { shareWorkout } from '@/lib/share';
import { useData, uuid, type SetEntry, type WorkoutExercise } from '@/store/data';
import { useFx } from '@/store/fx';
import { alpha, fonts, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

export default function SessionScreen() {
  const { id, log } = useLocalSearchParams<{ id: string; log?: string }>();
  const { c, accent } = useTheme();
  const [durOpen, setDurOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const w = useData((s) => s.workouts[id]);
  const exName = useExName();
  const logging = log === '1';
  const [editing, setEditing] = useState(logging);
  const [draft, setDraft] = useState<WorkoutExercise[] | null>(logging ? [] : null);
  const [name, setName] = useState(w?.name ?? '');
  const [note, setNote] = useState(w?.note ?? '');

  if (!w || w.deleted) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
        <SheetHeader kicker="WORKOUT" title="NOT FOUND" onClose={() => goBack()} />
        <Empty icon="alert-circle-outline" title="GONE" text="This workout was deleted." />
      </View>
    );
  }

  const d = new Date(w.started_at);
  const feel = FEELINGS.find((f) => f.v === w.feeling);

  // a past workout that never got any exercises is thrown away on close
  const close = () => {
    const cur = useData.getState().workouts[w.id];
    if (cur && !cur.exercises.length) useData.getState().remove('workouts', w.id);
    goBack();
  };

  const addLogged = () => {
    setPickHandler((ids) => setDraft((d) => [...(d ?? []), ...ids.map(blankLoggedExercise)]), { multi: true, title: 'ADD EXERCISES' });
    router.push('/pick');
  };

  const startEdit = () => {
    setDraft(w.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x })) })));
    setEditing(true);
  };

  const saveEdit = () => {
    const patch: Partial<typeof w> = { name: name.trim() || w.name, note };
    if (draft) {
      const exercises = draft
        .map((e) => ({ ...e, sets: e.sets.filter((x) => x.weight || x.reps || x.reps_r || x.time || x.dist) }))
        .filter((e) => e.sets.length);
      const t = workoutTotals(exercises);
      Object.assign(patch, { exercises, volume: t.volume, sets_count: t.sets, prs_count: t.prs });
    }
    useData.getState().patch('workouts', w.id, patch);
    setEditing(false);
    setDraft(null);
    haptic.success();
  };

  const repeat = () => startOrAsk(() => startWorkoutFrom(w.name, templateFromExercises(w.exercises)));

  const saveAsRoutine = () => {
    const t = useData.getState().create('templates', { name: w.name, exercises: templateFromExercises(w.exercises), sort_order: Date.now() });
    haptic.success();
    useFx.getState().info('ROUTINE CREATED', t.name);
  };

  const del = () =>
    confirm('Delete workout?', 'It disappears from your log and stats. You can undo right after.', 'Delete', () => {
      useData.getState().remove('workouts', w.id);
      haptic.warning();
      useFx.getState().info('WORKOUT DELETED', w.name, { icon: 'undo', onPress: () => useData.getState().restore('workouts', w.id) });
      goBack();
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader
        kicker={`${relativeLabel(dateKey(d))} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`}
        title={w.name.toUpperCase()}
        onClose={close}
        right={
          <Press tapHaptic onPress={() => (editing ? saveEdit() : startEdit())} style={{ paddingHorizontal: 10, height: 36, justifyContent: 'center' }}>
            <Txt variant="label" color={accent}>
              {editing ? 'SAVE' : 'EDIT'}
            </Txt>
          </Press>
        }
      />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        {editing ? (
          <View style={{ marginBottom: 16 }}>
            <FieldLabel>NAME</FieldLabel>
            <Input value={name} onChangeText={setName} />
            <FieldLabel style={{ marginTop: 14 }}>NOTE</FieldLabel>
            <Input value={note} onChangeText={setNote} multiline placeholder="How it went" />
            <FieldLabel style={{ marginTop: 14 }}>FEELING</FieldLabel>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {FEELINGS.map((f) => (
                <Press
                  key={f.v}
                  tapHaptic
                  onPress={() => useData.getState().patch('workouts', w.id, { feeling: w.feeling === f.v ? null : f.v })}
                  style={{ flex: 1, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: w.feeling === f.v ? alpha(accent, 0.14) : c.surface, borderWidth: 1, borderColor: w.feeling === f.v ? accent : c.border }}
                >
                  <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
                </Press>
              ))}
            </View>
          </View>
        ) : null}

        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="TIME" value={fmtDur(w.duration_sec)} onPress={() => setDurOpen(true)} />
            <Stat label="VOLUME" value={fmtVolume(w.volume)} unit="KG" />
            <Stat label="SETS" value={String(w.sets_count)} />
          </View>
          {feel || w.energy || w.bodyweight ? (
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border, alignItems: 'center' }}>
              {feel ? (
                <Txt variant="mono">
                  {feel.emoji} {feel.label}
                </Txt>
              ) : null}
              {w.energy ? <Txt variant="mono">⚡ {w.energy}/5</Txt> : null}
              {w.bodyweight ? <Txt variant="mono">{w.bodyweight} KG BW</Txt> : null}
            </View>
          ) : null}
          {w.note && !editing ? (
            <Txt variant="body" color={c.textDim} style={{ marginTop: 12 }}>
              {w.note}
            </Txt>
          ) : null}
        </Card>

        <View style={{ marginTop: 10 }}>
          <ScoreCard w={w} onPress={() => router.push(`/rate/${w.id}`)} />
        </View>

        <Section label="EXERCISES" count={w.exercises.length} style={{ marginTop: 22, marginBottom: 10 }} />
        {editing && draft ? (
          <View style={{ gap: 10 }}>
            {draft.map((we, i) => (
              <EditExercise
                key={we.id}
                we={we}
                onChange={(fn) => setDraft((d) => (d ? d.map((x, k) => (k === i ? fn(x) : x)) : d))}
                onRemove={() => setDraft((d) => (d ? d.filter((_, k) => k !== i) : d))}
              />
            ))}
            <Button label="ADD EXERCISE" icon="add" variant="outline" onPress={addLogged} style={{ marginTop: 6 }} />
            <Button label="SAVE CHANGES" icon="checkmark" onPress={saveEdit} />
          </View>
        ) : null}
        <View style={{ gap: 10, display: editing ? 'none' : 'flex' }}>
          {w.exercises.map((we) => {
            const ex = getExercise(we.exercise_id);
            let n = 0;
            return (
              <Card key={we.id} style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Press onPress={() => router.push(`/exercise/${ex.id}`)} scaleTo={0.98} style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: accent }} numberOfLines={1}>
                      {exName(ex)}
                    </Text>
                  </Press>
                  {counts(we) ? null : <Tag label="NOT COUNTED" />}
                  <Press
                    hitSlop={10}
                    scaleTo={0.9}
                    accessibilityRole="button"
                    accessibilityLabel={`${exName(ex)}, more`}
                    onPress={() =>
                      openMenu(exName(ex), [
                        { label: counts(we) ? "Don't count this day (other gym)" : 'Count this day again', onPress: () => toggleSavedCounted(w.id, we.id) },
                        { label: 'Exercise details', onPress: () => router.push(`/exercise/${ex.id}`) },
                      ])
                    }
                  >
                    <Ionicons name="ellipsis-horizontal" size={18} color={c.textDim} />
                  </Press>
                </View>
                <View style={{ marginTop: 8, gap: 2 }}>
                  {we.sets.map((s) => {
                    const lbl = s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : s.type === 'failure' ? 'F' : String(++n);
                    return (
                      <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                        <Text style={{ width: 22, fontFamily: fonts.display, fontSize: 16, color: s.type === 'normal' ? c.textDim : '#F59E0B' }}>{lbl}</Text>
                        <Txt variant="mono" style={{ flex: 1 }}>
                          {fmtSetValue(s, ex.type)}
                        </Txt>
                        {s.pr?.length ? <Ionicons name="trophy" size={14} color="#F5C542" /> : null}
                      </View>
                    );
                  })}
                </View>
                {notesOf(we, w.started_at).map((x, k) => (
                  <View key={x.id} style={{ flexDirection: 'row', gap: 8, marginTop: k ? 4 : 8, paddingTop: k ? 0 : 8, borderTopWidth: k ? 0 : 1, borderTopColor: c.border }}>
                    <Ionicons name={NOTE_ICON} size={14} color={c.textDim} style={{ marginTop: 2 }} />
                    <Txt variant="small" color={c.textDim} style={{ flex: 1 }}>
                      {x.text}
                    </Txt>
                  </View>
                ))}
              </Card>
            );
          })}
        </View>

        <Button label="REPEAT WORKOUT" icon="repeat" onPress={repeat} style={{ marginTop: 22 }} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Button label="SAVE AS ROUTINE" icon="bookmark-outline" variant="outline" onPress={saveAsRoutine} style={{ flex: 1 }} />
          <Button label="SHARE" icon="share-outline" variant="outline" onPress={() => void shareWorkout(w)} style={{ flex: 0.6 }} />
        </View>
        <Button label="DELETE WORKOUT" icon="trash-outline" variant="danger" small onPress={del} style={{ marginTop: 18 }} />
      </ScrollView>
      <DurationSheet
        visible={durOpen}
        seconds={w.duration_sec}
        onDone={(sec) => {
          setSavedDuration(w.id, sec);
          setDurOpen(false);
        }}
        onClose={() => setDurOpen(false)}
      />
      <MenuHost />
      <FxHost inSheet />
    </View>
  );
}

/** Edit a logged exercise after the fact: fix numbers, add or delete sets. */
function EditExercise({ we, onChange, onRemove }: { we: WorkoutExercise; onChange: (fn: (we: WorkoutExercise) => WorkoutExercise) => void; onRemove: () => void }) {
  const { c, accent } = useTheme();
  const exName = useExName();
  const ex = getExercise(we.exercise_id);
  const fields: (keyof SetEntry)[] =
    ex.type === 'time' ? ['time'] : ex.type === 'cardio' ? ['time', 'dist'] : we.split ? ['weight', 'reps', 'reps_r'] : ['weight', 'reps'];
  const head: Record<string, string> = { weight: ex.type === 'assisted' ? '−KG' : ex.type === 'bw_reps' ? '+KG' : 'KG', reps: we.split ? 'L' : 'REPS', reps_r: 'R', time: ex.type === 'cardio' ? 'MIN' : 'SEC', dist: 'KM' };
  const setField = (id: string, f: keyof SetEntry, v: number | null) => onChange((x) => ({ ...x, sets: x.sets.map((st) => (st.id === id ? { ...st, [f]: v } : st)) }));
  let n = 0;
  return (
    <Card style={{ padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: accent }} numberOfLines={1}>
          {exName(ex)}
        </Text>
        <Press tapHaptic hitSlop={8} onPress={onRemove}>
          <Ionicons name="trash-outline" size={18} color={c.danger} />
        </Press>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 4 }}>
        <Txt variant="label" style={{ width: 26 }}>
          SET
        </Txt>
        {fields.map((f) => (
          <Txt key={f} variant="label" style={{ flex: 1, textAlign: 'center' }}>
            {head[f]}
          </Txt>
        ))}
        <View style={{ width: 26 }} />
      </View>
      {we.sets.map((st) => {
        const lbl = st.type === 'warmup' ? 'W' : st.type === 'drop' ? 'D' : st.type === 'failure' ? 'F' : String(++n);
        return (
          <View key={st.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 }}>
            <Text style={{ width: 26, fontFamily: fonts.display, fontSize: 17, color: st.type === 'normal' ? c.textDim : '#F59E0B' }}>{lbl}</Text>
            {fields.map((f) => (
              <EditNum key={f} value={(st[f] as number | null | undefined) ?? null} onChange={(v) => setField(st.id, f, v)} />
            ))}
            <Press tapHaptic hitSlop={8} onPress={() => onChange((x) => ({ ...x, sets: x.sets.filter((q) => q.id !== st.id) }))} style={{ width: 26, alignItems: 'center' }}>
              <Ionicons name="close" size={18} color={c.textFaint} />
            </Press>
          </View>
        );
      })}
      <Press
        tapHaptic
        onPress={() =>
          onChange((x) => {
            const last = x.sets[x.sets.length - 1];
            const add: SetEntry = { id: uuid(), type: 'normal', weight: last?.weight ?? null, reps: last?.reps ?? null, reps_r: last?.reps_r ?? null, time: last?.time ?? null, dist: last?.dist ?? null, done: true, done_at: last?.done_at ?? null, pr: [] };
            return { ...x, sets: [...x.sets, add] };
          })
        }
        style={{ marginTop: 8, height: 36, borderRadius: 10, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
      >
        <Ionicons name="add" size={16} color={c.textDim} />
        <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: c.textDim }}>ADD SET</Text>
      </Press>
    </Card>
  );
}

function EditNum({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { c } = useTheme();
  return <NumberField value={value} onChange={onChange} placeholder="—" box={{ flex: 1, minWidth: 0, height: 38, borderRadius: 11, borderWidth: 1, borderColor: c.borderStrong }} text={{ fontFamily: fonts.medium, fontSize: 16 }} />;
}
