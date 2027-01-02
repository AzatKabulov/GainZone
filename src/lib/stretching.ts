import { setCredit, type MuscleId } from '@/data/muscles';
import { FULL_ROUTINE, STRETCH_BY_ID, STRETCH_ROUTINES, STRETCHES, type Line, type Stretch } from '@/data/stretches';
import { getExercise } from '@/lib/exercise';
import { isWorking } from '@/lib/stats';
import type { StretchSession, Workout } from '@/store/data';

/** Seconds to get into position for a new exercise, and to change sides. */
const READY = 10;
const SWAP = 6;

/** One hold, or one run of repetitions, and the time before it. */
export interface Step {
  stretch: Stretch;
  side: 'left' | 'right' | null;
  /** counts the exercises, and the two sides of one as two */
  block: number;
  set: number;
  sets: number;
  /** what the time before it is for, and how long that and the work itself take, seconds */
  before: 'ready' | 'switch' | 'rest';
  lead: number;
  work: number;
}

/** Everything in the order it is done: all sets of one side, then of the other. */
export function stepsOf(moves: string[]): Step[] {
  const steps: Step[] = [];
  let block = 0;
  for (const id of moves) {
    const stretch = STRETCH_BY_ID[id];
    if (!stretch) continue;
    const d = stretch.dose;
    const [sets, work, rest] = 'reps' in d ? [1, d.reps * d.tempo, 0] : [d.sets, d.hold, d.rest];
    for (const side of stretch.sides ? (['left', 'right'] as const) : [null]) {
      for (let set = 0; set < sets; set++) {
        if (set) steps.push({ stretch, side, block, set, sets, before: 'rest', lead: rest, work });
        else if (side === 'right') steps.push({ stretch, side, block, set, sets, before: 'switch', lead: stretch.swap ?? SWAP, work });
        else steps.push({ stretch, side, block, set, sets, before: 'ready', lead: stretch.ready ?? READY, work });
      }
      block++;
    }
  }
  return steps;
}

export const secondsOf = (moves: string[]) => stepsOf(moves).reduce((sum, s) => sum + s.lead + s.work, 0);
export const minutesOf = (moves: string[]) => Math.max(1, Math.round(secondsOf(moves) / 60));

/** "8 REPS", "5 × 10 S" */
export function doseOf(s: Stretch): string {
  const d = s.dose;
  return 'reps' in d ? `${d.reps} REPS` : `${d.sets} × ${d.hold} S`;
}
/** "EACH SIDE", "EACH LEG", or nothing */
export const eachOf = (s: Stretch) => (s.sides ? `EACH ${s.sides.each.toUpperCase()}` : null);
/** "LEFT KNEE DOWN", or nothing when there are no sides */
export const sideOf = (s: Step) => (s.side && s.stretch.sides ? `${s.side} ${s.stretch.sides.now}`.toUpperCase() : null);

const DAY = 24 * 60 * 60 * 1000;

/** Two to four stretches for what the last workout trained, when it was less than a day ago. */
export function afterWorkout(history: Workout[], now = Date.now()): { workout: Workout; moves: string[] } | null {
  const workout = history[0];
  if (!workout || now - Date.parse(workout.ended_at ?? workout.started_at) > DAY) return null;
  // what the muscles felt, helpers included: this picks stretches, it is not a set count
  const need = new Map<MuscleId, number>();
  for (const we of workout.exercises) {
    const n = we.sets.filter(isWorking).length;
    if (!n) continue;
    for (const [m, share] of Object.entries(getExercise(we.exercise_id).m) as [MuscleId, number][]) {
      const credit = setCredit(share);
      if (credit) need.set(m, (need.get(m) ?? 0) + n * credit);
    }
  }
  const picked = new Set<string>();
  while (picked.size < 4) {
    let top: { s: Stretch; score: number } | null = null;
    for (const s of STRETCHES) {
      if (picked.has(s.id)) continue;
      const score = s.muscles.reduce((sum, m, i) => sum + (need.get(m) ?? 0) * (i ? 0.5 : 1), 0);
      if (score > (top?.score ?? 0.9)) top = { s, score };
    }
    if (!top) break;
    picked.add(top.s.id);
    // what this one covers counts for less, so the next one goes to another muscle
    for (const m of top.s.muscles) need.set(m, (need.get(m) ?? 0) * 0.3);
  }
  // one by itself is not worth a routine; the list's order goes from moving to long holds
  return picked.size > 1 ? { workout, moves: STRETCHES.filter((s) => picked.has(s.id)).map((s) => s.id) } : null;
}

export const routineById = (id: string) => [FULL_ROUTINE, ...STRETCH_ROUTINES].find((r) => r.id === id);

/** A line in the language of the exercise names. */
export const say = (line: Line, lang: 'en' | 'ru') => line[lang === 'ru' ? 1 : 0];
export const stretchName = (s: Stretch, lang: 'en' | 'ru') => (lang === 'ru' ? s.name : s.en);

/** Finished sessions, newest first. */
export const stretchHistory = (all: Record<string, StretchSession>) =>
  Object.values(all)
    .filter((s) => !s.deleted)
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
