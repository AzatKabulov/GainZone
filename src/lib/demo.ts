import { addDays, parseKey, todayKey } from '@/lib/date';
import { workoutTotals } from '@/lib/stats';
import { useData, uuid, type SetEntry, type WorkoutExercise } from '@/store/data';

/** Sample data is tagged with this note so it can be removed again without touching real entries. */
export const DEMO_TAG = '[demo]';

type Row = [exerciseId: string, sets: number, weight: number, reps: number];

const DAYS: Record<number, { name: string; rows: Row[] }> = {
  1: { name: 'Upper A', rows: [['incline_db_press', 3, 24, 9], ['lat_pulldown_wide', 3, 66, 9], ['seated_row_v', 3, 62, 9], ['lateral_raise', 3, 10, 14], ['rope_pushdown', 3, 28, 12]] },
  2: { name: 'Lower A', rows: [['squat', 4, 90, 7], ['rdl', 3, 80, 10], ['bulgarian_split_squat', 3, 18, 10], ['standing_calf_raise', 4, 60, 12]] },
  4: { name: 'Upper B', rows: [['decline_machine_press', 3, 90, 8], ['chest_supported_db_row', 3, 20, 10], ['face_pull', 3, 25, 15], ['incline_db_curl', 3, 12, 10], ['overhead_rope_ext', 3, 25, 12]] },
  5: { name: 'Lower B', rows: [['rdl', 3, 75, 10], ['db_lunges', 3, 18, 12], ['cable_crunch', 3, 40, 15]] },
};

/** Tiny seeded random generator, so every call makes the same month. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** One month (today and the 29 days before) of workouts on a 4-day upper/lower split, plus bodyweight. */
export function addDemoData(): number {
  const rand = rng(7);
  const d = useData.getState();
  const today = todayKey();
  let made = 0;
  for (let back = 29; back >= 0; back--) {
    const key = addDays(today, -back);
    const dow = parseKey(key).getDay();
    const day = DAYS[dow];
    if (day && (back < 3 || rand() > 0.15)) {
      const start = parseKey(key);
      start.setHours(17 + Math.floor(rand() * 3), Math.floor(rand() * 50), 0, 0);
      const progress = 1 + (29 - back) * 0.0025;
      const exercises: WorkoutExercise[] = day.rows.map(([ex, n, w, r]) => ({
        id: uuid(),
        exercise_id: ex,
        rest: 120,
        note: '',
        sets: Array.from({ length: n }, (): SetEntry => ({
          id: uuid(),
          type: 'normal',
          weight: Math.round((w * progress) / 2.5) * 2.5,
          reps: Math.max(5, r + Math.round(rand() * 2) - 1),
          done: true,
          done_at: start.toISOString(),
        })),
      }));
      const t = workoutTotals(exercises);
      const dur = (52 + Math.floor(rand() * 25)) * 60;
      d.create('workouts', {
        name: day.name,
        started_at: start.toISOString(),
        ended_at: new Date(start.getTime() + dur * 1000).toISOString(),
        duration_sec: dur,
        exercises,
        note: DEMO_TAG,
        feeling: 3 + Math.floor(rand() * 3),
        energy: 3 + Math.floor(rand() * 3),
        volume: t.volume,
        sets_count: t.sets,
        prs_count: 0,
      });
      made++;
    }
    if (back % 2 === 0) {
      d.create('metrics', { date: key, weight: Math.round((72 - (29 - back) * 0.03 + (rand() - 0.5) * 0.8) * 10) / 10, note: DEMO_TAG });
    }
  }
  return made;
}

export function hasDemoData(): boolean {
  const s = useData.getState();
  return Object.values(s.workouts).some((w) => !w.deleted && w.note === DEMO_TAG) || Object.values(s.metrics).some((m) => !m.deleted && m.note === DEMO_TAG);
}

/** Deletes (soft, like everything else) only the rows made by addDemoData. */
export function removeDemoData() {
  const s = useData.getState();
  for (const w of Object.values(s.workouts)) if (!w.deleted && w.note === DEMO_TAG) s.remove('workouts', w.id);
  for (const m of Object.values(s.metrics)) if (!m.deleted && m.note === DEMO_TAG) s.remove('metrics', m.id);
}
