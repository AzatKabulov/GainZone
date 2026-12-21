import { useActive } from '@/store/active';
import { useData, type Workout } from '@/store/data';
import { exName, getExercise } from './exercise';
import { finishedWorkouts } from './stats';

/**
 * Remembered exercise swaps. Every replaced exercise keeps `replaced_from` (what the routine had),
 * so the history of swaps is simply read back from the workouts — nothing extra to store or sync.
 */
export interface Suggestion {
  id: string;
  sub: string;
}
export interface SwapSuggestions {
  /** what you usually use instead of this exercise */
  usual: Suggestion[];
  /** what you swapped in most recently (for anything), newest first */
  recent: Suggestion[];
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();

/** `originalId`: what the routine had; `currentId`: what stands there now (never suggested). */
export function swapSuggestions(originalId: string, templateId: string | null, currentId = originalId): SwapSuggestions {
  const active = useActive.getState().workout;
  // newest first: the workout in progress counts straight away
  const all: Pick<Workout, 'exercises' | 'template_id' | 'started_at'>[] = [...(active ? [active] : []), ...finishedWorkouts(useData.getState().workouts)];

  const pairs = new Map<string, { to: string; n: number; last: string; inTpl: number }>();
  const recent: { to: string; from: string; at: string }[] = [];
  const seen = new Set<string>();

  for (const w of all) {
    for (const we of w.exercises) {
      const from = we.replaced_from;
      if (!from || from === we.exercise_id) continue;
      if (!seen.has(we.exercise_id)) {
        seen.add(we.exercise_id);
        recent.push({ to: we.exercise_id, from, at: w.started_at });
      }
      if (from !== originalId) continue;
      const cur = pairs.get(we.exercise_id) ?? { to: we.exercise_id, n: 0, last: w.started_at, inTpl: 0 };
      cur.n++;
      if (templateId && w.template_id === templateId) cur.inTpl++;
      pairs.set(we.exercise_id, cur);
    }
  }

  const usual = [...pairs.values()]
    .filter((p) => p.to !== originalId && p.to !== currentId)
    .sort((a, b) => b.inTpl - a.inTpl || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0) || b.n - a.n)
    .slice(0, 5)
    .map((p) => ({ id: p.to, sub: `${p.n}× · LAST ${day(p.last)}${p.inTpl ? ' · THIS ROUTINE' : ''}` }));
  const taken = new Set([originalId, currentId, ...usual.map((u) => u.id)]);

  return {
    usual,
    recent: recent
      .filter((r) => !taken.has(r.to))
      .slice(0, 5)
      .map((r) => ({ id: r.to, sub: `INSTEAD OF ${exName(getExercise(r.from)).toUpperCase()} · ${day(r.at)}` })),
  };
}
