import type { PRKind, Workout } from '@/store/data';
import { getExercise } from './exercise';
import { gainText, liftOf } from './progress';
import { counts, e1rm, fmtSetShort, fmtVolume, isWorking, setScore, topReps, weekStreak } from './stats';

export interface PRItem {
  exerciseId: string;
  /** '100×5' */
  text: string;
  kind: PRKind;
  at: string;
}

export const PR_LABEL: Record<PRKind, string> = { e1rm: '1RM', weight: 'WEIGHT', volume: 'VOLUME', reps: 'REPS', assist: 'LESS HELP', time: 'LONGEST', dist: 'DISTANCE', speed: 'SPEED' };

/** The latest personal records, one per exercise, newest first (`list` is newest first). */
export function recentPRs(list: Workout[], n = 5): PRItem[] {
  const seen = new Set<string>();
  const out: PRItem[] = [];
  for (const w of list) {
    for (const we of w.exercises) {
      if (seen.has(we.exercise_id) || !counts(we)) continue;
      const type = getExercise(we.exercise_id).type;
      let best: (typeof we.sets)[number] | null = null;
      let score = -1;
      for (const s of we.sets) {
        if (!s.done || !s.pr?.length) continue;
        const v = setScore(s, type);
        if (v > score) {
          best = s;
          score = v;
        }
      }
      if (!best?.pr) continue;
      seen.add(we.exercise_id);
      const kind = best.pr[0];
      const text = kind === 'dist' || kind === 'speed' || kind === 'time' ? gainText(liftOf(best), kind, type).toUpperCase() : fmtSetShort(best, type);
      out.push({ exerciseId: we.exercise_id, text, kind, at: w.started_at });
      if (out.length >= n) return out;
    }
  }
  return out;
}

export interface LiftTrend {
  exerciseId: string;
  e1rm: number;
  /** change of the best estimated 1RM over the last `days` days (null = no older data) */
  delta: number | null;
}

/** Strongest lifts by estimated 1RM, with how much each moved in the last 30 days. */
export function liftTrends(list: Workout[], n = 5, days = 30): LiftTrend[] {
  const cutoff = Date.now() - days * 86400000;
  const now = new Map<string, number>();
  const before = new Map<string, number>();
  for (const w of list) {
    const old = Date.parse(w.started_at) < cutoff;
    for (const we of w.exercises) {
      if (!counts(we) || getExercise(we.exercise_id).type !== 'weight_reps') continue;
      for (const s of we.sets) {
        if (!isWorking(s)) continue;
        const e = e1rm(s.weight, topReps(s));
        if (!e) continue;
        if (e > (now.get(we.exercise_id) ?? 0)) now.set(we.exercise_id, e);
        if (old && e > (before.get(we.exercise_id) ?? 0)) before.set(we.exercise_id, e);
      }
    }
  }
  return [...now.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([exerciseId, v]) => ({ exerciseId, e1rm: Math.round(v * 10) / 10, delta: before.has(exerciseId) ? Math.round((v - (before.get(exerciseId) ?? 0)) * 10) / 10 : null }));
}

export interface Milestone {
  label: string;
  value: number;
  target: number;
  valueText: string;
  targetText: string;
}

/** The first step above `v`; past the last one, the next multiple of it (52 weeks → 104 → 156 …). */
const nextStep = (v: number, steps: number[]) => {
  const last = steps[steps.length - 1];
  return steps.find((s) => s > v) ?? (Math.floor(v / last) + 1) * last;
};

/** Next goals to reach: workouts, total volume and the weekly streak. */
export function milestones(list: Workout[]): Milestone[] {
  const workouts = list.length;
  const volume = list.reduce((a, w) => a + w.volume, 0);
  const streak = weekStreak(list);
  const wt = nextStep(workouts, [10, 25, 50, 100, 250, 500, 1000]);
  const vt = nextStep(volume, [10000, 25000, 50000, 100000, 250000, 500000, 1000000, 5000000]);
  const st = nextStep(streak, [2, 4, 8, 12, 26, 52]);
  return [
    { label: 'WORKOUTS', value: workouts, target: wt, valueText: String(workouts), targetText: String(wt) },
    { label: 'TOTAL VOLUME', value: volume, target: vt, valueText: `${fmtVolume(volume)} KG`, targetText: `${fmtVolume(vt)} KG` },
    { label: 'WEEK STREAK', value: streak, target: st, valueText: String(streak), targetText: String(st) },
  ];
}
