import { useMemo } from 'react';

import { BUILTIN_BY_ID, BUILTIN_EXERCISES, type ExerciseDef } from '@/data/exercises';
import { EXERCISE_GIFS } from '@/data/exerciseGifs';
import { EXERCISE_ILLUSTRATIONS } from '@/data/exerciseIllustrations';
import { EXERCISE_IMAGES } from '@/data/exerciseImages';
import { useData, type CustomExercise } from '@/store/data';

export function customToDef(c: CustomExercise): ExerciseDef {
  return {
    id: c.id,
    name: c.name_ru || c.name,
    en: c.name || c.name_ru,
    group: c.grp,
    equip: c.equip,
    type: c.log_type,
    mech: Object.values(c.muscles).filter((v) => (v ?? 0) >= 25).length > 1 ? 'compound' : 'isolation',
    m: c.muscles,
    rest: c.rest,
    custom: true,
  };
}

const UNKNOWN = (id: string): ExerciseDef => ({
  id,
  name: 'Exercise',
  en: 'Exercise',
  group: 'chest',
  equip: 'other',
  type: 'weight_reps',
  mech: 'compound',
  m: {},
  rest: 120,
});

export function getExercise(id: string): ExerciseDef {
  const b = BUILTIN_BY_ID[id];
  if (b) return b;
  const c = useData.getState().exercises[id];
  return c ? customToDef(c) : UNKNOWN(id);
}

export function useExercise(id: string): ExerciseDef {
  const custom = useData((s) => s.exercises[id]);
  return useMemo(() => BUILTIN_BY_ID[id] ?? (custom ? customToDef(custom) : UNKNOWN(id)), [id, custom]);
}

export function useAllExercises(): ExerciseDef[] {
  const custom = useData((s) => s.exercises);
  return useMemo(
    () => [
      ...Object.values(custom)
        .filter((c) => !c.deleted)
        .map(customToDef),
      ...BUILTIN_EXERCISES,
    ],
    [custom],
  );
}

/** Display name (the app is English-only; Russian names are kept for search). */
export function exName(e: ExerciseDef): string {
  return e.en;
}

export function useExName() {
  return exName;
}

/** How a list thumbnail looks: our drawn illustration, a photo-style demo still, or a 3D muscle render. */
export type ThumbKind = 'drawn' | 'demo' | 'render';

/**
 * Small picture for lists (null for custom exercises): the drawn illustration when there is one,
 * else the still frame of the demo animation, else the 3D muscle render.
 */
export function exImage(id: string): { source: number; kind: ThumbKind } | null {
  const drawn = EXERCISE_ILLUSTRATIONS[id]?.thumb;
  if (drawn) return { source: drawn, kind: 'drawn' };
  const demo = EXERCISE_GIFS[id]?.thumb;
  if (demo) return { source: demo, kind: 'demo' };
  const render = EXERCISE_IMAGES[id];
  return render ? { source: render, kind: 'render' } : null;
}

/** Large drawn illustration of the movement (null until one exists for this exercise). */
export function exIllustration(id: string): number | null {
  return EXERCISE_ILLUSTRATIONS[id]?.full ?? null;
}

/** Animated demo (GIF, © Gym visual) of the movement, null when none matches this exercise. */
export function exGif(id: string): number | null {
  return EXERCISE_GIFS[id]?.gif ?? null;
}

/** Attribution that must accompany every Gym visual animation / thumbnail shown in the app. */
export const MEDIA_CREDIT = '© Gym visual — gymvisual.com';

export const LOG_COLS: Record<ExerciseDef['type'], [string, string]> = {
  weight_reps: ['KG', 'REPS'],
  bw_reps: ['+KG', 'REPS'],
  assisted: ['−KG', 'REPS'],
  time: ['', 'SEC'],
  cardio: ['MIN', 'KM'],
};
