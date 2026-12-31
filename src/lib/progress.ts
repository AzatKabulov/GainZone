/**
 * What counts as "more than ever before". One set of rules for the live workout (trophy, message)
 * and the dashboard, so the two always agree.
 *
 * Lifts: heavier, more reps at a weight, a stronger set. Assisted machine: less help, more reps at the
 * same help. Holds: longer. Cardio: farther, faster over the same distance, longer.
 */
import type { ExerciseDef, LogType } from '@/data/exerciseTypes';
import type { SetEntry, Workout } from '@/store/data';
import { dateKey } from './date';
import { getExercise } from './exercise';
import { counts, e1rm, fmtKg, fmtSpeed, isWorking, kmh, topReps, type Session } from './stats';

export interface Lift {
  /** kg (on the assisted machine: kg of help) */
  weight: number;
  reps: number;
  /** seconds (holds) or minutes (cardio) */
  time?: number;
  /** km */
  dist?: number;
  /** the weight field was left empty */
  noWeight?: boolean;
}

export interface Gain {
  /**
   * heavier than ever / more reps than ever at this weight / a stronger set by estimated 1RM /
   * least help ever / longest / farthest / fastest at this distance
   */
  kind: 'weight' | 'reps' | 'e1rm' | 'assist' | 'time' | 'dist' | 'speed';
  from: Lift;
  to: Lift;
}

export const liftOf = (s: SetEntry): Lift => ({
  weight: s.weight ?? 0,
  reps: topReps(s),
  ...(s.time ? { time: s.time } : null),
  ...(s.dist ? { dist: s.dist } : null),
  ...(s.weight === null || s.weight === undefined ? { noWeight: true } : null),
});

/** Every working set of these sessions. */
export const liftsOf = (sessions: Session[]): Lift[] => sessions.flatMap(({ we }) => we.sets.filter(isWorking).map(liftOf));

/** The first lift with the highest score. */
const best = (list: Lift[], score: (l: Lift) => number) => list.reduce((a, b) => (score(b) > score(a) ? b : a));
const strength = (l: Lift) => e1rm(l.weight, l.reps);
const time = (l: Lift) => l.time ?? 0;
const dist = (l: Lift) => l.dist ?? 0;
const speed = (l: Lift) => kmh(l.dist, l.time);

/** What one set beat, compared with every working set done before it. Empty = nothing. */
export function gainsOf(lift: Lift, before: Lift[], type: LogType): Gain[] {
  if (type === 'time') return beats('time', time, lift, before);
  if (type === 'cardio') return cardioGains(lift, before);
  if (type === 'assisted') return assistedGains(lift, before);

  const done = before.filter((l) => l.reps > 0);
  if (lift.reps <= 0 || !done.length) return [];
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

/** One number against the best of it so far. Nothing to compare with = no record. */
function beats(kind: Gain['kind'], of: (l: Lift) => number, lift: Lift, before: Lift[]): Gain[] {
  const done = before.filter((l) => of(l) > 0);
  if (!done.length || of(lift) <= 0) return [];
  const top = best(done, of);
  return of(lift) > of(top) ? [{ kind, from: top, to: lift }] : [];
}

function cardioGains(lift: Lift, before: Lift[]): Gain[] {
  const out = beats('dist', dist, lift, before);
  // short runs are always faster: speed only counts against runs at least about as long, and only at a distance you know
  const about = before.filter((l) => speed(l) > 0 && dist(l) >= dist(lift) * 0.9);
  if (speed(lift) > 0 && about.some((l) => dist(l) <= dist(lift) * 1.1)) {
    const fastest = best(about, speed);
    if (speed(lift) > speed(fastest) + 0.05) out.push({ kind: 'speed', from: fastest, to: lift });
  }
  return [...out, ...beats('time', time, lift, before)];
}

/** The assisted machine: the weight is help, so less of it is better. */
function assistedGains(lift: Lift, before: Lift[]): Gain[] {
  const done = before.filter((l) => l.reps > 0 && !l.noWeight);
  if (lift.noWeight || lift.reps <= 0 || !done.length) return [];
  const out: Gain[] = [];
  const least = Math.min(...done.map((l) => l.weight));
  if (lift.weight < least) out.push({ kind: 'assist', from: best(done.filter((l) => l.weight === least), (l) => l.reps), to: lift });
  if (done.some((l) => l.weight === lift.weight)) {
    const reps = Math.max(...done.filter((l) => l.weight <= lift.weight).map((l) => l.reps));
    if (lift.reps > reps) out.push({ kind: 'reps', from: { weight: lift.weight, reps }, to: lift });
  }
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
  for (const kind of ['weight', 'assist'] as const) {
    const load = of(kind);
    if (!load.length) continue;
    let to = load[load.length - 1].to;
    // more reps done later at the new top weight belong to the same line
    for (const g of of('reps')) if (g.to.weight === to.weight && g.to.reps > to.reps) to = g.to;
    return { kind, from: load[0].from, to };
  }
  const reps = of('reps');
  if (reps.length) {
    const top = Math.max(...reps.map((g) => g.to.weight));
    const at = reps.filter((g) => g.to.weight === top);
    return { kind: 'reps', from: at[0].from, to: at[at.length - 1].to };
  }
  for (const kind of ['dist', 'speed', 'time', 'e1rm'] as const) {
    const list = of(kind);
    if (list.length) return { kind, from: list[0].from, to: list[list.length - 1].to };
  }
  return null;
}

const loadText = (kg: number, type: LogType) => `${type === 'bw_reps' ? '+' : type === 'assisted' ? '−' : ''}${fmtKg(kg)} kg`;

/** '32.5 kg × 7' · '+5 kg × 8' on a bodyweight move · '−20 kg × 8' assisted · '12 reps' · '75 s' · '5 km in 25 min'. */
export function liftText(l: Lift, type: LogType): string {
  if (type === 'time') return `${l.time ?? 0} s`;
  if (type === 'cardio') return [l.dist ? `${fmtKg(l.dist)} km` : '', l.time ? `${fmtKg(l.time)} min` : ''].filter(Boolean).join(' in ');
  if (type === 'assisted' && !l.weight && !l.noWeight) return `no help × ${l.reps}`;
  if (!l.weight) return `${l.reps} reps`;
  return `${loadText(l.weight, type)} × ${l.reps}`;
}

/** The part of a set that made the record, short: the lift, or just the km, km/h or minutes. */
export function gainText(l: Lift, kind: Gain['kind'], type: LogType): string {
  if (kind === 'speed') return fmtSpeed(speed(l));
  if (kind === 'dist') return `${fmtKg(l.dist)} km`;
  if (kind === 'time') return `${fmtKg(l.time)} ${type === 'cardio' ? 'min' : 's'}`;
  return liftText(l, type);
}

/** A record in one sentence, for the message and the workout page. */
export function recordText(g: Gain, type: LogType): string {
  const now = gainText(g.to, g.kind, type);
  const was = gainText(g.from, g.kind, type);
  switch (g.kind) {
    case 'reps':
      return `${g.to.reps} reps${g.to.weight ? ` at ${loadText(g.to.weight, type)}` : ''}, your best was ${g.from.reps}`;
    case 'weight':
      return `${now}, heaviest ever (was ${was})`;
    case 'assist':
      return `${now}, least help ever (was ${was})`;
    case 'time':
      return `${now}, longest ever (was ${was})`;
    case 'dist':
      return `${now}, farthest ever (was ${was})`;
    case 'speed':
      return `${now} over ${fmtKg(g.to.dist)} km, fastest ever at this distance (was ${was})`;
    default:
      return `${now}, your strongest set ever (was ${was})`;
  }
}

/** By how much, for the small badge: '+2.5 KG', '−5 KG HELP', '+2 REPS', '+15 SEC', '+0.4 KM/H'. */
export function gainBadge(g: Gain, type: LogType): string {
  const by = (a: number, b: number) => fmtKg(Math.round(Math.abs(a - b) * 100) / 100);
  switch (g.kind) {
    case 'weight':
      return `+${by(g.to.weight, g.from.weight)} KG`;
    case 'assist':
      return `−${by(g.to.weight, g.from.weight)} KG HELP`;
    case 'reps':
      return `+${g.to.reps - g.from.reps} REP${g.to.reps - g.from.reps === 1 ? '' : 'S'}`;
    case 'time':
      return `+${by(time(g.to), time(g.from))} ${type === 'cardio' ? 'MIN' : 'SEC'}`;
    case 'dist':
      return `+${by(dist(g.to), dist(g.from))} KM`;
    case 'speed':
      return `+${(speed(g.to) - speed(g.from)).toFixed(1)} KM/H`;
    default:
      return 'STRONGER';
  }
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
    for (const [id, sets] of workingSets(w)) {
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

/** Working sets of a workout by exercise (one can be in it twice), without the exercises that don't count. */
function workingSets(w: Workout): Map<string, SetEntry[]> {
  const out = new Map<string, SetEntry[]>();
  for (const we of w.exercises) {
    if (!counts(we)) continue;
    const sets = we.sets.filter(isWorking);
    if (sets.length) out.set(we.exercise_id, [...(out.get(we.exercise_id) ?? []), ...sets]);
  }
  return out;
}

/* ─────────────────────────── standing still ─────────────────────────── */

/** Workouts at the same level before it is called a plateau. */
export const PLATEAU_AFTER = 4;
const DAY = 86400000;
/** After a break this long you build up again: older workouts are not compared with. */
const BREAK_DAYS = 21;

export interface Plateau {
  exerciseId: string;
  /** workouts in a row without going up, counting the one that reached this level */
  workouts: number;
  /** the best set of this stretch */
  best: Lift;
  /** when this level was reached (ISO) */
  since: string;
  /** what has not moved: '80 kg' · '12 reps' · '60 s' */
  level: string;
  /** what to do about it, one sentence */
  tip: string;
  /** weight to put into today's sets, when the tip has one */
  weight: number | null;
}

/** All the work of one session as one number, so an extra rep in a later set still counts as going up. */
function workOf(lifts: Lift[], type: LogType): number {
  return lifts.reduce((a, l) => a + (type === 'time' ? time(l) : type === 'assisted' ? l.reps * Math.max(1, 200 - l.weight) : l.reps * (l.weight || 1)), 0);
}

/**
 * An exercise that has not moved for a while: no more weight, reps or total work in the last
 * PLATEAU_AFTER workouts. `days` = its counted workouts, oldest first. Cardio is left out: an easy run is
 * not a plateau.
 */
export function plateauOf(ex: Pick<ExerciseDef, 'id' | 'type' | 'equip'>, days: { at: string; sets: SetEntry[] }[], now = Date.now()): Plateau | null {
  if (ex.type === 'cardio') return null;
  const last = days[days.length - 1];
  if (!last || now - Date.parse(last.at) > BREAK_DAYS * DAY) return null;
  let start = days.length - 1;
  while (start > 0 && Date.parse(days[start].at) - Date.parse(days[start - 1].at) <= BREAK_DAYS * DAY) start--;
  const run = days.slice(start);
  if (run.length < PLATEAU_AFTER) return null;

  const seen: Lift[] = [];
  let most = 0;
  let level = 0;
  run.forEach(({ sets }, i) => {
    const lifts = sets.map(liftOf);
    const work = workOf(lifts, ex.type);
    if (recordsInOrder(sets, seen, ex.type).size || work > most * 1.001) level = i;
    most = Math.max(most, work);
    seen.push(...lifts);
  });
  const workouts = run.length - level;
  if (workouts < PLATEAU_AFTER) return null;

  const score = (l: Lift) => (ex.type === 'time' ? time(l) : ex.type === 'assisted' ? 1000 - l.weight + l.reps / 1000 : strength(l) || l.reps);
  const stretch = run.slice(level).flatMap((d) => d.sets.map(liftOf)).filter((l) => ex.type !== 'assisted' || !l.noWeight);
  if (!stretch.length) return null;
  const top = best(stretch, score);
  if (score(top) <= 0) return null;
  const heaviest = Math.max(...last.sets.map((s) => s.weight ?? 0));
  return { exerciseId: ex.id, workouts, best: top, since: run[level].at, ...advice(ex, top, heaviest) };
}

/** What stands still and what to try, in plain words. `lastWeight` = the heaviest set of the latest session. */
function advice(ex: Pick<ExerciseDef, 'type' | 'equip'>, top: Lift, lastWeight: number): Pick<Plateau, 'level' | 'tip' | 'weight'> {
  if (ex.type === 'time') return { level: `${top.time} s`, tip: 'Add one more set, or hold each one 5 s longer.', weight: null };
  if (ex.type === 'assisted') {
    if (!top.weight) return { level: `${top.reps} reps`, tip: 'No help needed any more: add a set, or switch to the bodyweight version.', weight: null };
    const less = Math.max(0, top.weight - 5);
    return { level: loadText(top.weight, ex.type), tip: `Take ${fmtKg(less)} kg of help and do fewer reps.`, weight: less };
  }
  if (!top.weight) return { level: `${top.reps} reps`, tip: ex.type === 'bw_reps' ? 'Add a set, go down slower or hang on a little weight.' : 'Add a set or go down slower.', weight: null };
  if (lastWeight < top.weight * 0.95) {
    return { level: loadText(top.weight, ex.type), tip: `You went lighter last time. Now try ${loadText(top.weight, ex.type)} × ${top.reps + 1}.`, weight: top.weight };
  }
  const step = ex.equip === 'dumbbell' ? 2 : 2.5;
  const light = Math.min(top.weight - step, Math.round((top.weight * 0.9) / step) * step);
  if (light <= 0) return { level: loadText(top.weight, ex.type), tip: 'Rest a minute longer between sets, or add a set.', weight: null };
  return { level: loadText(top.weight, ex.type), tip: `Go lighter once: ${loadText(light, ex.type)} for 2–3 more reps, then come back.`, weight: light };
}

/** Counted sessions of one exercise (newest first) as days for plateauOf. */
export function plateauDays(sessions: Session[]): { at: string; sets: SetEntry[] }[] {
  const byWorkout = new Map<string, { at: string; sets: SetEntry[] }>();
  for (const { workout, we } of sessions) {
    const sets = we.sets.filter(isWorking);
    if (!sets.length || !counts(we)) continue;
    const day = byWorkout.get(workout.id) ?? { at: workout.started_at, sets: [] };
    day.sets.push(...sets);
    byWorkout.set(workout.id, day);
  }
  return [...byWorkout.values()].reverse();
}

/** Every exercise that stands still right now, longest first. `list` = finished workouts, newest first. */
export function plateaus(list: Workout[], now = Date.now()): Plateau[] {
  const days = new Map<string, { at: string; sets: SetEntry[] }[]>();
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i];
    if (!w.ended_at) continue;
    for (const [id, sets] of workingSets(w)) {
      const all = days.get(id) ?? [];
      all.push({ at: w.started_at, sets });
      days.set(id, all);
    }
  }
  return [...days.entries()].flatMap(([id, d]) => plateauOf(getExercise(id), d, now) ?? []).sort((a, b) => b.workouts - a.workouts);
}
