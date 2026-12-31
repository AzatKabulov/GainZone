/**
 * What counts as "more than ever before". One set of rules for the live workout (trophy, message)
 * and the dashboard, so the two always agree.
 */
import type { LogType } from '@/data/exerciseTypes';
import type { SetEntry, Workout } from '@/store/data';
import { dateKey } from './date';
import { getExercise } from './exercise';
import { e1rm, fmtKg, isWorking, topReps, type Session } from './stats';

export interface Lift {
  weight: number;
  reps: number;
}

export interface Gain {
  /** heavier than ever / more reps than ever at this weight / a stronger set by estimated 1RM */
  kind: 'weight' | 'reps' | 'e1rm';
  from: Lift;
  to: Lift;
}

const countsForRecords = (type: LogType) => type === 'weight_reps' || type === 'bw_reps';

export const liftOf = (s: SetEntry): Lift => ({ weight: s.weight ?? 0, reps: topReps(s) });

/** Every working set of these sessions. */
export const liftsOf = (sessions: Session[]): Lift[] => sessions.flatMap(({ we }) => we.sets.filter(isWorking).map(liftOf));

/** The first lift with the highest score. */
const best = (list: Lift[], score: (l: Lift) => number) => list.reduce((a, b) => (score(b) > score(a) ? b : a));
const strength = (l: Lift) => e1rm(l.weight, l.reps);

/** What one set beat, compared with every working set done before it. Empty = nothing. */
export function gainsOf(lift: Lift, before: Lift[], type: LogType): Gain[] {
  const done = before.filter((l) => l.reps > 0);
  if (!countsForRecords(type) || lift.reps <= 0 || !done.length) return [];
  const out: Gain[] = [];
  const top = Math.max(...done.map((l) => l.weight));
  // a weighted exercise logged without weights has nothing to compare with; added weight on a pull-up does
  if (lift.weight > top && (top > 0 || type === 'bw_reps')) {
    out.push({ kind: 'weight', from: best(done.filter((l) => l.weight === top), (l) => l.reps), to: lift });
  }
  // only at a weight you have used before, so trying a new light weight is not a record
  if (done.some((l) => l.weight === lift.weight)) {
    const reps = Math.max(...done.filter((l) => l.weight >= lift.weight).map((l) => l.reps));
    if (lift.reps > reps) out.push({ kind: 'reps', from: { weight: lift.weight, reps }, to: lift });
  }
  const strongest = best(done, strength);
  if (strength(strongest) > 0 && strength(lift) > strength(strongest) + 0.01) out.push({ kind: 'e1rm', from: strongest, to: lift });
  return out;
}

/** The records of the ticked sets, each against the history and the sets ticked before it. By set id. */
export function recordsInOrder(sets: SetEntry[], before: Lift[], type: LogType): Map<string, Gain[]> {
  const out = new Map<string, Gain[]>();
  // the first time you do an exercise there is nothing to beat
  if (!before.length) return out;
  const seen = [...before];
  const ticked = sets.filter(isWorking).sort((a, b) => (a.done_at ?? '').localeCompare(b.done_at ?? ''));
  for (const s of ticked) {
    const gains = gainsOf(liftOf(s), seen, type);
    if (gains.length) out.set(s.id, gains);
    seen.push(liftOf(s));
  }
  return out;
}

/** Several records of one exercise as one line: where it started and where it got to (`gains` oldest first). */
export function mergeGains(gains: Gain[]): Gain | null {
  const of = (kind: Gain['kind']) => gains.filter((g) => g.kind === kind);
  const weight = of('weight');
  if (weight.length) {
    let to = weight[weight.length - 1].to;
    // more reps done later at the new top weight belong to the same line
    for (const g of of('reps')) if (g.to.weight === to.weight && g.to.reps > to.reps) to = g.to;
    return { kind: 'weight', from: weight[0].from, to };
  }
  const reps = of('reps');
  if (reps.length) {
    const top = Math.max(...reps.map((g) => g.to.weight));
    const at = reps.filter((g) => g.to.weight === top);
    return { kind: 'reps', from: at[0].from, to: at[at.length - 1].to };
  }
  const stronger = of('e1rm');
  return stronger.length ? { kind: 'e1rm', from: stronger[0].from, to: stronger[stronger.length - 1].to } : null;
}

/** '32.5 kg × 7' · '+5 kg × 8' on a bodyweight move · '12 reps' without weight. */
export function liftText(l: Lift, type: LogType): string {
  if (!l.weight) return `${l.reps} reps`;
  return `${type === 'bw_reps' ? '+' : ''}${fmtKg(l.weight)} kg × ${l.reps}`;
}

/** A record in one sentence, for the message and the workout page. */
export function recordText(g: Gain, type: LogType): string {
  if (g.kind === 'reps') {
    const at = g.to.weight ? ` at ${type === 'bw_reps' ? '+' : ''}${fmtKg(g.to.weight)} kg` : '';
    return `${g.to.reps} reps${at}, your best was ${g.from.reps}`;
  }
  if (g.kind === 'weight') return `${liftText(g.to, type)}, heaviest ever (was ${liftText(g.from, type)})`;
  return `${liftText(g.to, type)}, your strongest set ever (was ${liftText(g.from, type)})`;
}

export interface ExerciseProgress {
  exerciseId: string;
  record: Gain | null;
  /** working sets: the latest session against the last one before the period */
  sets: { from: number; to: number } | null;
  /** the workout where it happened */
  workout: Workout;
}

/** What went up since the day `since`, per exercise: records first, newest first. `list` = workouts newest first. */
export function progressSince(list: Workout[], since: string): ExerciseProgress[] {
  interface State {
    lifts: Lift[];
    /** sets in the latest session so far */
    sets: number;
    /** sets to compare the period with; null until the exercise is done inside it */
    base: number | null;
    gains: Gain[];
    recordIn: Workout | null;
    setsIn: Workout | null;
  }
  const state = new Map<string, State>();
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i];
    const recent = dateKey(new Date(w.started_at)) >= since;
    // the same exercise can be in a workout twice: count it once
    const byExercise = new Map<string, SetEntry[]>();
    for (const we of w.exercises) byExercise.set(we.exercise_id, [...(byExercise.get(we.exercise_id) ?? []), ...we.sets.filter(isWorking)]);
    for (const [id, sets] of byExercise) {
      if (!sets.length) continue;
      const st: State = state.get(id) ?? { lifts: [], sets: 0, base: null, gains: [], recordIn: null, setsIn: null };
      if (recent) {
        st.base ??= st.sets || sets.length;
        const found = [...recordsInOrder(sets, st.lifts, getExercise(id).type).values()].flat();
        if (found.length) {
          st.gains.push(...found);
          st.recordIn = w;
        }
      }
      // the running workout can only add sets: its first ticks must not take the period's increase away
      if (w.ended_at || sets.length > st.sets) {
        st.sets = sets.length;
        st.setsIn = w;
      }
      st.lifts.push(...sets.map(liftOf));
      state.set(id, st);
    }
  }

  const out: ExerciseProgress[] = [];
  for (const [exerciseId, st] of state) {
    if (st.base === null) continue;
    const record = mergeGains(st.gains);
    const sets = st.sets > st.base ? { from: st.base, to: st.sets } : null;
    if (record || sets) out.push({ exerciseId, record, sets, workout: (record && st.recordIn) || st.setsIn! });
  }
  return out.sort((a, b) => Number(!!b.record) - Number(!!a.record) || b.workout.started_at.localeCompare(a.workout.started_at));
}
