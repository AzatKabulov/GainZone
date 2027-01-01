import { MUSCLES, setCredit, type MuscleId } from '@/data/muscles';
import { STRETCH_BY_ID, STRETCH_ROUTINES, STRETCHES, type Stretch } from '@/data/stretches';
import { getExercise } from '@/lib/exercise';
import { isWorking } from '@/lib/stats';
import type { StretchSession, Workout } from '@/store/data';

export const HOLDS = [20, 30, 45, 60];
/** Seconds to get into position: for a new stretch, and for the other side of the same one. */
export const READY = 6;
export const SWITCH = 4;

export interface Step {
  stretch: Stretch;
  side: 'left' | 'right' | null;
}

/** A stretch with sides is two steps, one after the other. */
export function stepsOf(moves: string[]): Step[] {
  return moves.flatMap((id): Step[] => {
    const stretch = STRETCH_BY_ID[id];
    if (!stretch) return [];
    return stretch.sides
      ? [
          { stretch, side: 'left' },
          { stretch, side: 'right' },
        ]
      : [{ stretch, side: null }];
  });
}

export const secondsOf = (moves: string[], hold: number) => stepsOf(moves).reduce((sum, s) => sum + hold + (s.side === 'right' ? SWITCH : READY), 0);
export const minutesOf = (moves: string[], hold: number) => Math.max(1, Math.round(secondsOf(moves, hold) / 60));

const DAY = 24 * 60 * 60 * 1000;

/** Up to six stretches for what the last workout trained, when it was less than a day ago. */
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
  const moves: string[] = [];
  while (moves.length < 6) {
    let top: { id: string; score: number } | null = null;
    for (const s of STRETCHES) {
      if (moves.includes(s.id)) continue;
      const score = s.muscles.reduce((sum, m, i) => sum + (need.get(m) ?? 0) * (i ? 0.5 : 1), 0);
      if (score > (top?.score ?? 0.9)) top = { id: s.id, score };
    }
    if (!top) break;
    moves.push(top.id);
    // what this one covers counts for less, so the next one goes to another muscle
    for (const m of STRETCH_BY_ID[top.id].muscles) need.set(m, (need.get(m) ?? 0) * 0.3);
  }
  // standing ones first, then down to the floor once
  const order = (id: string) => (ON_FLOOR.has(id) ? 1 : 0);
  return moves.length ? { workout, moves: moves.sort((a, b) => order(a) - order(b)) } : null;
}
const ON_FLOOR = new Set(['childs_pose', 'cat_cow', 'thread_needle', 'cobra', 'supine_twist', 'knee_chest', 'figure_four', 'hip_flexor', 'seated_hamstring', 'pigeon', 'butterfly', 'down_dog']);

export const routineById = (id: string) => STRETCH_ROUTINES.find((r) => r.id === id);

export const stretchName = (s: Stretch, lang: 'en' | 'ru') => (lang === 'ru' ? s.name : s.en);
export const stretchCue = (s: Stretch, lang: 'en' | 'ru') => (lang === 'ru' ? s.cueRu : s.cue);
export const stretchMuscles = (s: Stretch, lang: 'en' | 'ru') => s.muscles.map((m) => (lang === 'ru' ? MUSCLES[m].name : MUSCLES[m].en)).join(' · ');

/** Finished sessions, newest first. */
export const stretchHistory = (all: Record<string, StretchSession>) =>
  Object.values(all)
    .filter((s) => !s.deleted)
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
