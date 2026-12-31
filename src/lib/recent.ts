import { useMemo } from 'react';

import { useActive } from '@/store/active';
import { useData } from '@/store/data';
import { finishedWorkouts } from './stats';

/**
 * Exercises you have picked, the most recent first: the running workout, then finished ones, then
 * routines. Read back from what is already saved, so there is nothing extra to store or sync.
 */
export function useRecentExercises(): string[] {
  // one string, so typing sets in the running workout doesn't re-render the list
  const running = useActive((s) => s.workout?.exercises.map((e) => e.exercise_id).join('\n') ?? '');
  const workouts = useData((s) => s.workouts);
  const templates = useData((s) => s.templates);
  return useMemo(() => {
    const ids = new Set(running ? running.split('\n') : []);
    for (const w of finishedWorkouts(workouts)) for (const we of w.exercises) ids.add(we.exercise_id);
    const routines = Object.values(templates)
      .filter((t) => !t.deleted)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
    for (const t of routines) for (const te of t.exercises) ids.add(te.exercise_id);
    return [...ids];
  }, [running, workouts, templates]);
}
