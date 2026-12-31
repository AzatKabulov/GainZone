import { router } from 'expo-router';

import { patchWorkout, useActive, type ActiveWorkout } from '@/store/active';
import {
  useData,
  uuid,
  type ExNote,
  type PRKind,
  type SetEntry,
  type SetType,
  type Template,
  type TemplateExercise,
  type WorkoutExercise,
} from '@/store/data';
import { useFx } from '@/store/fx';
import { useSettings } from '@/store/settings';
import { nowIso } from './date';
import { exName, getExercise } from './exercise';
import { haptic } from './haptics';
import { openMenu } from './menu';
import { notesOf, withNotes } from './notes';
import { liftOf, liftsOf, recordsInOrder, recordText, type Gain, type Lift } from './progress';
import { linkWithNext, normalizeSupersets, unlink } from './superset';
import { skipRest, startRest, warmUpAudio } from './rest';
import { openWorkout } from './workoutSheet';
import {
  countedSessions,
  counts,
  finishedWorkouts,
  isWorking,
  lastSession,
  previousForSets,
  workoutTotals,
} from './stats';

const history = () => finishedWorkouts(useData.getState().workouts);

const blankSet = (type: SetType = 'normal'): SetEntry => ({
  id: uuid(),
  type,
  weight: null,
  reps: null,
  time: null,
  dist: null,
  done: false,
});

/** A fresh exercise block, prefilled with what you did last time (or the routine's targets). */
export function buildExercise(exerciseId: string, tpl?: TemplateExercise): WorkoutExercise {
  const ex = getExercise(exerciseId);
  const prefill = useSettings.getState().prefill;
  const prev = lastSession(history(), exerciseId);
  const shape: { type: SetType; t?: TemplateExercise['sets'][number] }[] = tpl?.sets.length
    ? tpl.sets.map((t) => ({ type: t.type, t }))
    : prev
      ? prev.we.sets.filter((s) => s.done).map((s) => ({ type: s.type }))
      : [{ type: 'normal' }, { type: 'normal' }, { type: 'normal' }];
  const prevs = previousForSets(prev, shape);
  const split = tpl?.split ?? prev?.we.split ?? !!ex.uni;
  const sets = shape.map(({ type, t }, i) => {
    const p = prevs[i];
    const s = blankSet(type);
    if (prefill && p) {
      s.weight = p.weight;
      s.reps = p.reps;
      s.reps_r = split ? (p.reps_r ?? p.reps) : null;
      s.time = p.time ?? null;
      s.dist = p.dist ?? null;
      s.auto = true;
    } else if (t) {
      s.weight = t.weight;
      s.reps = t.reps;
      s.reps_r = split ? (t.reps_r ?? t.reps) : null;
      s.time = t.time ?? null;
      s.dist = t.dist ?? null;
      s.auto = t.weight !== null || t.reps !== null;
    }
    return s;
  });
  return {
    id: uuid(),
    exercise_id: exerciseId,
    rest: tpl?.rest ?? (ex.rest || useSettings.getState().defaultRest),
    note: '',
    split,
    superset: tpl?.superset ?? null,
    sets,
  };
}

/** Start a new session with the same exercises as a past one ("repeat workout"). */
export function startWorkoutFrom(name: string, exercises: TemplateExercise[]): boolean {
  if (useActive.getState().workout) return false;
  useActive.setState({
    workout: {
      id: uuid(),
      template_id: null,
      name,
      started_at: nowIso(),
      exercises: exercises.map((te) => buildExercise(te.exercise_id, te)),
      note: '',
    },
    rest: null,
  });
  warmUpAudio();
  haptic.medium();
  return true;
}

export function startWorkout(templateId: string | null = null): boolean {
  if (useActive.getState().workout) return false;
  const tpl: Template | undefined = templateId ? useData.getState().templates[templateId] : undefined;
  const w: ActiveWorkout = {
    id: uuid(),
    template_id: tpl?.id ?? null,
    name: tpl?.name ?? defaultName(),
    started_at: nowIso(),
    exercises: tpl ? tpl.exercises.map((te) => buildExercise(te.exercise_id, te)) : [],
    note: '',
  };
  useActive.setState({ workout: w, rest: null });
  if (tpl) useData.getState().patch('templates', tpl.id, { last_used_at: w.started_at });
  warmUpAudio();
  haptic.medium();
  return true;
}

function defaultName(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Morning Workout';
  if (h < 17) return 'Afternoon Workout';
  return 'Evening Workout';
}

/* ─────────────────────────── edits ─────────────────────────── */

const mapEx = (weId: string, fn: (we: WorkoutExercise) => WorkoutExercise) =>
  patchWorkout((w) => ({ ...w, exercises: w.exercises.map((we) => (we.id === weId ? fn(we) : we)) }));

export const renameWorkout = (name: string) => patchWorkout((w) => ({ ...w, name }));

/** Set how long the live workout has been going (moves its start time). */
export function setLiveDuration(seconds: number) {
  patchWorkout((w) => ({ ...w, started_at: new Date(Date.now() - Math.max(0, seconds) * 1000).toISOString() }));
  haptic.light();
}

/** Fix the length of a saved workout (keeps its start, moves its end). */
export function setSavedDuration(workoutId: string, seconds: number) {
  const w = useData.getState().workouts[workoutId];
  if (!w) return;
  const sec = Math.max(60, seconds);
  useData.getState().patch('workouts', workoutId, {
    duration_sec: sec,
    ended_at: new Date(Date.parse(w.started_at) + sec * 1000).toISOString(),
  });
  haptic.light();
}
export const setWorkoutNote = (note: string) => patchWorkout((w) => ({ ...w, note }));

export function addExercises(ids: string[]) {
  patchWorkout((w) => ({ ...w, exercises: [...w.exercises, ...ids.map((id) => buildExercise(id))] }));
}

export function replaceExercise(weId: string, exerciseId: string) {
  mapEx(weId, (we) => {
    if (we.exercise_id === exerciseId) return we;
    const fresh = buildExercise(exerciseId);
    // remember what the routine originally had (A → B → C stays "from A"; going back to A clears it)
    const original = we.replaced_from ?? we.exercise_id;
    return {
      ...fresh,
      id: we.id,
      note: we.note,
      notes: we.notes,
      superset: we.superset ?? null,
      replaced_from: original === exerciseId ? null : original,
      sets: fresh.sets.length ? fresh.sets : we.sets,
    };
  });
  refreshRecords(exerciseId);
}

export function removeExercise(weId: string) {
  patchWorkout((w) => ({ ...w, exercises: normalizeSupersets(w.exercises.filter((we) => we.id !== weId)) }));
}

/** Put the exercises in the given order. */
export function reorderExercises(ids: string[]) {
  patchWorkout((w) => ({ ...w, exercises: normalizeSupersets(inOrder(w.exercises, ids)) }));
}

/** The rows sorted like `ids`; rows that aren't listed stay at the end. */
export function inOrder<T extends { id: string }>(rows: T[], ids: string[]): T[] {
  const at = (r: T) => (ids.includes(r.id) ? ids.indexOf(r.id) : ids.length);
  return [...rows].sort((a, b) => at(a) - at(b));
}

/** Superset this exercise with the one below it (or leave its superset). */
export function setSuperset(weId: string, join: boolean) {
  patchWorkout((w) => {
    const i = w.exercises.findIndex((we) => we.id === weId);
    return { ...w, exercises: join ? linkWithNext(w.exercises, i) : unlink(w.exercises, i) };
  });
  haptic.tap();
}

export const setExerciseNotes = (weId: string, notes: ExNote[]) => mapEx(weId, (we) => withNotes(we, notes));

/** Switch an exercise between one reps field and separate left / right reps. */
export function setSplit(weId: string, split: boolean) {
  mapEx(weId, (we) => ({
    ...we,
    split,
    sets: we.sets.map((s) => ({ ...s, reps_r: split ? (s.reps_r ?? s.reps) : null })),
  }));
}
export const setExerciseRest = (weId: string, rest: number) => mapEx(weId, (we) => ({ ...we, rest }));

export function addSet(weId: string) {
  mapEx(weId, (we) => {
    const last = we.sets[we.sets.length - 1];
    const s = blankSet(last?.type === 'warmup' ? 'normal' : (last?.type ?? 'normal'));
    if (last) {
      s.weight = last.weight;
      s.reps = last.reps;
      s.reps_r = we.split ? (last.reps_r ?? last.reps) : null;
      s.time = last.time ?? null;
      s.dist = last.dist ?? null;
      s.auto = true;
    }
    return { ...we, sets: [...we.sets, s] };
  });
  haptic.light();
}

/** Round to what the equipment can load: 2.5 kg steps (barbell/machines), 2 kg for dumbbells. */
export function roundLoad(kg: number, equip: string): number {
  const step = equip === 'dumbbell' ? 2 : 2.5;
  return Math.max(0, Math.round(kg / step) * step);
}

/**
 * Put a short warm-up ramp in front of the working sets: ~50% × 8 and ~75% × 4
 * (plus an empty-bar set for barbell lifts). Replaces any warm-ups already there.
 */
export function addWarmups(weId: string): boolean {
  const w = useActive.getState().workout;
  const we = w?.exercises.find((x) => x.id === weId);
  if (!we) return false;
  const ex = getExercise(we.exercise_id);
  const top = Math.max(0, ...we.sets.filter((s) => s.type !== 'warmup').map((s) => s.weight ?? 0));
  if (ex.type !== 'weight_reps' || top < 10) return false;
  const ramp: { kg: number; reps: number }[] = [];
  if (ex.equip === 'barbell' && top >= 40) ramp.push({ kg: 20, reps: 10 });
  for (const [pct, reps] of [[0.5, 8], [0.75, 4]] as const) {
    const kg = roundLoad(top * pct, ex.equip);
    if (kg > 0 && kg < top && !ramp.some((r) => r.kg === kg)) ramp.push({ kg, reps });
  }
  const warm = ramp.map((r) => ({ ...blankSet('warmup'), weight: r.kg, reps: r.reps, reps_r: we.split ? r.reps : null }));
  mapEx(weId, (x) => ({ ...x, sets: [...warm, ...x.sets.filter((s) => s.type !== 'warmup' || s.done)] }));
  haptic.success();
  return true;
}

export function removeSet(weId: string, setId: string) {
  const we = useActive.getState().workout?.exercises.find((x) => x.id === weId);
  const at = we?.sets.findIndex((s) => s.id === setId) ?? -1;
  if (!we || at < 0) return;
  const removed = we.sets[at];
  mapEx(weId, (x) => ({ ...x, sets: x.sets.filter((s) => s.id !== setId) }));
  refreshRecords(we.exercise_id);
  haptic.light();
  useFx.getState().info('SET DELETED', 'Tap to undo', {
    icon: 'undo',
    onPress: () => {
      mapEx(weId, (x) => (x.sets.some((s) => s.id === setId) ? x : { ...x, sets: [...x.sets.slice(0, at), removed, ...x.sets.slice(at)] }));
      refreshRecords(we.exercise_id);
    },
  });
}

export function updateSet(weId: string, setId: string, patch: Partial<SetEntry>) {
  mapEx(weId, (we) => ({
    ...we,
    sets: we.sets.map((s) => (s.id === setId ? { ...s, ...patch, auto: false } : s)),
  }));
  // numbers fixed on a ticked set change what it beat
  const we = useActive.getState().workout?.exercises.find((x) => x.id === weId);
  if (we?.sets.some((s) => s.id === setId && s.done)) refreshRecords(we.exercise_id);
}

const TYPE_CYCLE: SetType[] = ['normal', 'warmup', 'drop', 'failure'];
export function cycleSetType(weId: string, setId: string) {
  mapEx(weId, (we) => ({
    ...we,
    sets: we.sets.map((s) =>
      s.id === setId ? { ...s, type: TYPE_CYCLE[(TYPE_CYCLE.indexOf(s.type) + 1) % TYPE_CYCLE.length] } : s,
    ),
  }));
}

/** Tick one set (filling sensible defaults into empty fields) and work out its records. No haptics / rest. */
function markDone(weId: string, setId: string): { done: SetEntry; gains: Gain[] } | null {
  const w = useActive.getState().workout;
  const we = w?.exercises.find((x) => x.id === weId);
  const set = we?.sets.find((s) => s.id === setId);
  if (!w || !we || !set) return null;
  const ex = getExercise(we.exercise_id);
  // Empty fields: fall back to sensible values so a tap is always enough.
  const filled: Partial<SetEntry> = {};
  if (ex.type === 'time' || ex.type === 'cardio') {
    if (!set.time) filled.time = ex.type === 'time' ? 60 : 10;
  } else {
    if (!set.reps) filled.reps = set.reps_r || 10;
    if (we.split && !set.reps_r) filled.reps_r = filled.reps ?? set.reps ?? 10;
  }
  const done = { ...set, ...filled, done: true, done_at: nowIso() };
  mapEx(weId, (x) => ({ ...x, sets: x.sets.map((s) => (s.id === setId ? { ...done, auto: false } : s)) }));
  return { done, gains: refreshRecords(we.exercise_id).get(setId) ?? [] };
}

const hasValue = (s: SetEntry) => !!(s.weight || s.reps || s.reps_r || s.time || s.dist);

/** Unticked sets the user typed numbers into (prefilled suggestions don't count). */
export function filledUnticked(): number {
  const w = useActive.getState().workout;
  return (w?.exercises ?? []).reduce((a, we) => a + we.sets.filter((s) => !s.done && !s.auto && hasValue(s)).length, 0);
}

/** Unticked sets that hold any numbers at all (typed or prefilled) — the ones worth asking about. */
export function untickedWithValues(): number {
  const w = useActive.getState().workout;
  return (w?.exercises ?? []).reduce((a, we) => a + we.sets.filter((s) => !s.done && hasValue(s)).length, 0);
}

/** Tick every set that has numbers typed in (used when finishing). */
export function completeFilledSets() {
  const w = useActive.getState().workout;
  for (const we of w?.exercises ?? []) for (const s of we.sets) if (!s.done && !s.auto && hasValue(s)) markDone(we.id, s.id);
}

/** Tick a set: records PRs, starts the rest timer, and rewards you. */
export function toggleSet(weId: string, setId: string) {
  const w = useActive.getState().workout;
  const we = w?.exercises.find((x) => x.id === weId);
  const set = we?.sets.find((s) => s.id === setId);
  if (!w || !we || !set) return;
  const ex = getExercise(we.exercise_id);

  if (set.done) {
    mapEx(weId, (x) => ({ ...x, sets: x.sets.map((s) => (s.id === setId ? { ...s, done: false, pr: [], done_at: null } : s)) }));
    refreshRecords(we.exercise_id);
    haptic.light();
    return;
  }

  const { done, gains } = markDone(weId, setId)!;

  if (gains.length) {
    haptic.celebrate();
    useFx.getState().info('NEW RECORD', `${exName(ex)}: ${recordText(gains[0], ex.type)}`, { icon: 'trophy', ms: 4500 });
  } else {
    haptic.success();
  }

  // rest timer — skip for the very last set of the last exercise, and between exercises of a superset
  const isLastSet = we.sets.every((s) => s.id === setId || s.done);
  const isLastEx = w.exercises[w.exercises.length - 1]?.id === weId;
  const idx = w.exercises.findIndex((x) => x.id === weId);
  const midSuperset = !!we.superset && w.exercises[idx + 1]?.superset === we.superset;
  if (midSuperset && done.type !== 'warmup') {
    // straight on to the next exercise of the superset
  } else if (!(isLastSet && isLastEx) && done.type !== 'warmup' && we.rest > 0) {
    startRest(we.rest, weId, exName(ex));
  } else if (done.type === 'warmup' && we.rest > 0) {
    startRest(Math.min(60, we.rest), weId, exName(ex));
  }
}

/**
 * Give every ticked set of this exercise its record flags again, so ticking, unticking, deleting or
 * fixing a number always leaves the trophies on the right sets. Returns what each set beat.
 */
function refreshRecords(exerciseId: string): Map<string, Gain[]> {
  const w = useActive.getState().workout;
  if (!w) return new Map();
  const blocks = w.exercises.filter((we) => we.exercise_id === exerciseId);
  const sets = blocks.flatMap((we) => we.sets);
  const before = liftsOf(countedSessions(history(), exerciseId, w.id));
  const found = recordsInOrder(blocks.filter(counts).flatMap((we) => we.sets), before, getExercise(exerciseId).type);
  const flags = (s: SetEntry): PRKind[] => found.get(s.id)?.map((g) => g.kind) ?? [];
  const stale = (s: SetEntry) => (s.pr ?? []).join() !== flags(s).join();
  if (sets.some(stale)) {
    patchWorkout((cur) => ({
      ...cur,
      exercises: cur.exercises.map((we) =>
        we.exercise_id === exerciseId ? { ...we, sets: we.sets.map((s) => (stale(s) ? { ...s, pr: flags(s) } : s)) } : we,
      ),
    }));
  }
  return found;
}

/* ─────────────────────────── days that don't count ─────────────────────────── */

const countedToast = (on: boolean) =>
  on
    ? useFx.getState().info('COUNTED AGAIN', 'This day is back in your records and hints.')
    : useFx.getState().info('NOT COUNTED', 'The sets stay in your log, but not in records, maximums or hints.', { ms: 4000 });

/** Live workout: this exercise counts today, or it doesn't (another gym, a machine that feels different). */
export function toggleCounted(weId: string) {
  const we = useActive.getState().workout?.exercises.find((x) => x.id === weId);
  if (!we) return;
  mapEx(weId, (x) => ({ ...x, uncounted: !we.uncounted }));
  refreshRecords(we.exercise_id);
  haptic.light();
  countedToast(!!we.uncounted);
}

/** The same for a workout that is already saved. The trophies from that day on are worked out again. */
export function toggleSavedCounted(workoutId: string, weId: string) {
  const w = useData.getState().workouts[workoutId];
  const we = w?.exercises.find((x) => x.id === weId);
  if (!w || !we) return;
  useData.getState().patch('workouts', workoutId, { exercises: w.exercises.map((x) => (x.id === weId ? { ...x, uncounted: !we.uncounted } : x)) });
  recheckRecords(we.exercise_id, w.started_at);
  refreshRecords(we.exercise_id);
  haptic.light();
  countedToast(!!we.uncounted);
}

/** Work out the records of one exercise again in every saved workout since `since` (only the flags change, never a set). */
function recheckRecords(exerciseId: string, since: string) {
  const type = getExercise(exerciseId).type;
  const before: Lift[] = [];
  for (const w of history().reverse()) {
    const blocks = w.exercises.filter((we) => we.exercise_id === exerciseId);
    if (!blocks.length) continue;
    const sets = blocks.filter(counts).flatMap((we) => we.sets);
    if (w.started_at >= since) {
      const found = recordsInOrder(sets, before, type);
      const flags = (s: SetEntry): PRKind[] => found.get(s.id)?.map((g) => g.kind) ?? [];
      if (blocks.some((we) => we.sets.some((s) => (s.pr ?? []).join() !== flags(s).join()))) {
        const exercises = w.exercises.map((we) => (we.exercise_id === exerciseId ? { ...we, sets: we.sets.map((s) => ({ ...s, pr: flags(s) })) } : we));
        useData.getState().patch('workouts', w.id, { exercises, prs_count: workoutTotals(exercises).prs });
      }
    }
    before.push(...sets.filter(isWorking).map(liftOf));
  }
}

/* ─────────────────────────── finish ─────────────────────────── */

export interface FinishCheck {
  unfinished: number;
  doneSets: number;
}

export function finishCheck(): FinishCheck {
  const w = useActive.getState().workout;
  if (!w) return { unfinished: 0, doneSets: 0 };
  let unfinished = 0;
  let doneSets = 0;
  for (const we of w.exercises)
    for (const s of we.sets) {
      if (s.done) doneSets++;
      else unfinished++;
    }
  return { unfinished, doneSets };
}

/** Save the session to history (unticked sets are dropped). Returns the saved workout id. */
export function finishWorkout(): string | null {
  const w = useActive.getState().workout;
  if (!w) return null;
  const exercises = w.exercises
    .map((we) => ({ ...we, sets: we.sets.filter((s) => s.done).map(({ auto: _auto, ...s }) => s) }))
    .filter((we) => we.sets.length);
  const totals = workoutTotals(exercises);
  const ended = nowIso();
  const lastMetric = Object.values(useData.getState().metrics)
    .filter((m) => !m.deleted && m.weight)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  useData.getState().create(
    'workouts',
    {
      template_id: w.template_id,
      name: w.name.trim() || 'Workout',
      started_at: w.started_at,
      ended_at: ended,
      duration_sec: Math.round((Date.parse(ended) - Date.parse(w.started_at)) / 1000),
      exercises,
      note: w.note,
      volume: totals.volume,
      sets_count: totals.sets,
      prs_count: totals.prs,
      bodyweight: lastMetric?.weight ?? null,
    },
    w.id,
  );
  skipRest();
  useActive.setState({ workout: null, rest: null });
  return w.id;
}

/**
 * Start a workout and open it. If another one is still running, ask first: resume it, or discard it and
 * start the new one (never silently replace or silently resume). Screens on top of the tabs are closed,
 * because the workout page lives over the tabs.
 */
export function startOrAsk(start: () => void) {
  const live = useActive.getState().workout;
  const open = () => {
    if (router.canDismiss()) router.dismissAll();
    openWorkout();
  };
  const go = () => {
    start();
    open();
  };
  if (!live) return go();
  openMenu(`"${live.name}" is still running`, [
    { label: 'Resume it', onPress: open },
    {
      label: 'Discard it & start new',
      destructive: true,
      onPress: () => {
        discardWorkout();
        go();
      },
    },
  ]);
}

export function discardWorkout() {
  skipRest();
  useActive.setState({ workout: null, rest: null });
  haptic.warning();
}

/** A finished, still empty workout on a past day (18:00, 1 h) — filled in on the session page. */
export function createPastWorkout(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(y, m - 1, d, 18, 0, 0);
  const w = useData.getState().create('workouts', {
    template_id: null,
    name: 'Workout',
    started_at: start.toISOString(),
    ended_at: new Date(start.getTime() + 3600_000).toISOString(),
    duration_sec: 3600,
    exercises: [],
    note: '',
    feeling: null,
    energy: null,
    bodyweight: null,
    volume: 0,
    sets_count: 0,
    prs_count: 0,
  });
  return w.id;
}

/** An exercise with three empty (but already "done") sets, for logging after the fact. */
export function blankLoggedExercise(exerciseId: string): WorkoutExercise {
  const ex = getExercise(exerciseId);
  return {
    id: uuid(),
    exercise_id: exerciseId,
    rest: ex.rest || useSettings.getState().defaultRest,
    note: '',
    split: !!ex.uni,
    superset: null,
    sets: [0, 1, 2].map(() => ({ ...blankSet('normal'), done: true })),
  };
}

/* ─────────────────────────── routines ─────────────────────────── */

export function templateFromExercises(list: WorkoutExercise[]): TemplateExercise[] {
  return list.map((we) => ({
    id: uuid(),
    exercise_id: we.exercise_id,
    rest: we.rest,
    note: '',
    split: we.split,
    superset: we.superset ?? null,
    sets: we.sets.map((s) => ({ type: s.type, weight: s.weight, reps: s.reps, reps_r: s.reps_r ?? null, time: s.time ?? null, dist: s.dist ?? null })),
  }));
}

/** Overwrite a routine's exercises/sets with what was just done (keeps the notes written in the routine). */
export function updateTemplateFromWorkout(templateId: string, workoutId: string) {
  const t = useData.getState().templates[templateId];
  const w = useData.getState().workouts[workoutId];
  if (!t || !w) return;
  const notes = new Map(t.exercises.map((e) => [e.exercise_id, notesOf(e, t.created_at)]));
  // a day that doesn't count must not change the routine's targets
  const planned = new Map(t.exercises.map((e) => [e.exercise_id, e]));
  const skip = new Set(w.exercises.filter((we) => !counts(we)).map((we) => we.exercise_id));
  const exercises = templateFromExercises(w.exercises).map((e) => {
    const was = skip.has(e.exercise_id) ? planned.get(e.exercise_id) : undefined;
    return withNotes(was ? { ...e, sets: was.sets, split: was.split } : e, notes.get(e.exercise_id) ?? []);
  });
  useData.getState().patch('templates', templateId, { exercises });
}

export function routineChanged(templateId: string | null, workoutId: string): boolean {
  if (!templateId) return false;
  const t = useData.getState().templates[templateId];
  const w = useData.getState().workouts[workoutId];
  if (!t || !w) return false;
  const a = t.exercises.map((e) => `${e.exercise_id}:${e.sets.length}`).join('|');
  const b = w.exercises.map((e) => `${e.exercise_id}:${e.sets.length}`).join('|');
  return a !== b;
}

export function duplicateTemplate(id: string) {
  const t = useData.getState().templates[id];
  if (!t) return;
  useData.getState().create('templates', {
    name: `${t.name} (copy)`,
    note: t.note,
    exercises: t.exercises.map((e) => ({ ...e, id: uuid() })),
    sort_order: Date.now(),
  });
}
