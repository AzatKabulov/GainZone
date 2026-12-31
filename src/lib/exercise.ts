import { useCallback, useMemo } from 'react';

import { BUILTIN_BY_ID, BUILTIN_EXERCISES, type ExerciseDef } from '@/data/exercises';
import { EXERCISE_THUMBS } from '@/data/exerciseThumbs';
import { useData, type CustomExercise } from '@/store/data';
import { useSettings } from '@/store/settings';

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
    photo: c.photo,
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

/** Name in the language chosen in Settings. Both names are always searchable. */
export function exName(e: ExerciseDef, lang = useSettings.getState().exLang): string {
  return lang === 'ru' ? e.name : e.en;
}

/** exName for components: they redraw when the language is switched. */
export function useExName(): (e: ExerciseDef) => string {
  const lang = useSettings((s) => s.exLang);
  return useCallback((e: ExerciseDef) => exName(e, lang), [lang]);
}

/** Small picture for lists: your own picture or a still of the animation (null for exercises without either). */
export function exImage(ex: ExerciseDef): number | { uri: string } | null {
  return ex.photo ? { uri: ex.photo } : (EXERCISE_THUMBS[ex.id] ?? null);
}

export const LOG_COLS: Record<ExerciseDef['type'], [string, string]> = {
  weight_reps: ['KG', 'REPS'],
  bw_reps: ['+KG', 'REPS'],
  assisted: ['−KG', 'REPS'],
  time: ['', 'SEC'],
  cardio: ['MIN', 'KM'],
};
