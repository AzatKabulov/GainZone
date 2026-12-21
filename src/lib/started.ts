import { useMemo } from 'react';

import { useActive, type ActiveWorkout } from '@/store/active';
import { useData, type Workout } from '@/store/data';
import { finishedWorkouts, workoutTotals } from './stats';

let cache: { key: string; row: Workout } | null = null;

/**
 * The running workout as a history row holding only its ticked sets; null until the first set is
 * ticked. Returns the same object while the ticked sets stay the same, so screens that show it
 * don't re-render on every keystroke in the workout.
 */
export function liveAsWorkout(w: ActiveWorkout | null): Workout | null {
  if (!w) return null;
  const exercises = w.exercises.map((we) => ({ ...we, sets: we.sets.filter((s) => s.done) })).filter((we) => we.sets.length);
  if (!exercises.length) return null;
  const key = JSON.stringify([w.id, w.started_at, w.name, exercises.map((we) => [we.exercise_id, we.sets])]);
  if (cache?.key === key) return cache.row;
  const totals = workoutTotals(exercises);
  const lastTick = Math.max(...exercises.flatMap((we) => we.sets.map((s) => Date.parse(s.done_at ?? w.started_at))));
  const row: Workout = {
    id: w.id,
    created_at: w.started_at,
    updated_at: w.started_at,
    deleted: false,
    template_id: w.template_id,
    name: w.name,
    started_at: w.started_at,
    ended_at: null,
    duration_sec: Math.max(0, Math.round((lastTick - Date.parse(w.started_at)) / 1000)),
    exercises,
    note: '',
    feeling: null,
    energy: null,
    bodyweight: null,
    volume: totals.volume,
    sets_count: totals.sets,
    prs_count: totals.prs,
  };
  cache = { key, row };
  return row;
}

/** Workouts that really happened, newest first: the running one (ticked sets only) and all finished ones. */
export function useStartedWorkouts(): Workout[] {
  const workouts = useData((s) => s.workouts);
  const live = useActive((s) => liveAsWorkout(s.workout));
  return useMemo(() => {
    const done = finishedWorkouts(workouts);
    return live ? [live, ...done] : done;
  }, [workouts, live]);
}
