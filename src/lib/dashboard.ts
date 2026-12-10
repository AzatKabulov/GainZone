import type { IconName } from '@/components/ui';
import { GROUPS, setCredit, type GroupId, type MuscleId } from '@/data/muscles';
import { addDays, dateKey, diffDays, startOfWeek, todayKey } from '@/lib/date';
import { getExercise } from '@/lib/exercise';
import { addExerciseToMuscles, emptyMuscleStats, isWorking, weeklySeries } from '@/lib/stats';
import type { Metric, Template, Workout } from '@/store/data';

/* ─────────────────────── sections (what the dashboard is made of) ─────────────────────── */

export interface DashTile {
  id: string;
  title: string;
}

export interface DashSection {
  id: string;
  title: string;
  icon: IconName;
  /** Tiles that can be switched on and off one by one inside the section. */
  tiles?: DashTile[];
}

/** Default order. A new section only has to be added here (and rendered in the dashboard screen). */
export const DASH_SECTIONS: DashSection[] = [
  { id: 'weekly', title: 'Weekly Workouts', icon: 'barbell-outline' },
  {
    id: 'insights',
    title: 'Insights & Analytics',
    icon: 'analytics-outline',
    tiles: [
      { id: 'workouts', title: 'Workouts' },
      { id: 'weight', title: 'Weight Trend' },
    ],
  },
  {
    id: 'habits',
    title: 'Habits',
    icon: 'checkmark-done-outline',
    tiles: [
      { id: 'weighin', title: 'Weigh-In' },
      { id: 'workouts', title: 'Workouts' },
    ],
  },
  { id: 'muscles', title: 'Muscle Groups', icon: 'body-outline' },
];

export const tileKey = (section: string, tile: string) => `${section}.${tile}`;

/** Saved order first (unknown ids dropped), then any section the user has not placed yet. */
export function orderedSections(order: string[]): DashSection[] {
  const byId = new Map(DASH_SECTIONS.map((s) => [s.id, s]));
  const out: DashSection[] = [];
  for (const id of order) {
    const s = byId.get(id);
    if (s && !out.includes(s)) out.push(s);
  }
  DASH_SECTIONS.forEach((s, i) => {
    if (!out.includes(s)) out.splice(Math.min(i, out.length), 0, s);
  });
  return out;
}

/** Tiles of a section that are switched on. */
export function visibleTiles(section: DashSection, hidden: string[]): DashTile[] {
  return (section.tiles ?? []).filter((t) => !hidden.includes(tileKey(section.id, t.id)));
}

/* ─────────────────────── weekly rings ─────────────────────── */

export interface WeekPlan {
  workouts: number;
  muscles: number;
  sets: number;
  exercises: number;
}

/**
 * What a normal week looks like, from the routines: the first `goal` routines in their list order
 * (cycling when there are fewer routines than workouts per week). Warm-up sets do not count.
 * A muscle counts when it gets a full or half credit from at least one exercise.
 */
export function weekPlan(templates: Template[], goal: number): WeekPlan | null {
  const list = templates.filter((t) => !t.deleted && t.exercises.length).sort((a, b) => a.sort_order - b.sort_order);
  if (!list.length) return null;
  const days = Math.max(1, goal);
  const muscles = new Set<MuscleId>();
  let sets = 0;
  let exercises = 0;
  for (let i = 0; i < days; i++) {
    for (const te of list[i % list.length].exercises) {
      const n = te.sets.filter((s) => s.type !== 'warmup').length;
      if (!n) continue;
      sets += n;
      exercises++;
      for (const [m, pct] of Object.entries(getExercise(te.exercise_id).m) as [MuscleId, number][]) if (setCredit(pct) > 0) muscles.add(m);
    }
  }
  return { workouts: days, muscles: muscles.size, sets, exercises };
}

export interface WeekDone {
  workouts: number;
  muscles: number;
  sets: number;
  exercises: number;
  volume: number;
  minutes: number;
}

/** Everything logged since Monday of the current week (`list` = finished workouts). */
export function weekDone(list: Workout[], weekStart = startOfWeek(todayKey())): WeekDone {
  const out: WeekDone = { workouts: 0, muscles: 0, sets: 0, exercises: 0, volume: 0, minutes: 0 };
  const stats = emptyMuscleStats();
  for (const w of list) {
    if (dateKey(new Date(w.started_at)) < weekStart) continue;
    out.workouts++;
    out.sets += w.sets_count;
    out.volume += w.volume;
    out.minutes += Math.round(w.duration_sec / 60);
    for (const we of w.exercises) {
      if (we.sets.some(isWorking)) out.exercises++;
      addExerciseToMuscles(stats, we, w.started_at);
    }
  }
  out.muscles = Object.values(stats).filter((s) => s.sets > 0).length;
  return out;
}

/** Average volume and minutes of the 4 weeks before this one; null when there is no history to compare to. */
export function weekAverages(list: Workout[], today = todayKey(), weeks = 4): { volume: number; minutes: number } | null {
  const prev = weeklySeries(list, weeks + 1, today).slice(0, weeks);
  if (!prev.some((p) => p.workouts > 0)) return null;
  const avg = (f: (p: (typeof prev)[number]) => number) => Math.round(prev.reduce((a, p) => a + f(p), 0) / weeks);
  return { volume: avg((p) => p.volume), minutes: avg((p) => p.minutes) };
}

/** "7–13 DEC" for the Monday-based week containing `today`. */
export function weekRangeLabel(today = todayKey()): string {
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const a = startOfWeek(today);
  const b = addDays(a, 6);
  const [, am, ad] = a.split('-').map(Number);
  const [, bm, bd] = b.split('-').map(Number);
  return am === bm ? `${ad}–${bd} ${MONTHS[bm - 1]}` : `${ad} ${MONTHS[am - 1]} – ${bd} ${MONTHS[bm - 1]}`;
}

/* ─────────────────────── tile data ─────────────────────── */

/** Working sets of the last `n` finished workouts, oldest first (`list` is newest first). */
export function lastWorkoutSets(list: Workout[], n = 7): number[] {
  return list
    .slice(0, n)
    .map((w) => w.sets_count)
    .reverse();
}

export interface WeightPoint {
  date: string;
  weight: number;
  /** Smoothed weight: filters out water and food noise from the scale. */
  trend: number;
}

/**
 * Scale weights with an exponentially smoothed trend (10 % of the gap per day, so a longer pause
 * between weigh-ins moves the trend further). `metrics` must be sorted by date.
 */
export function weightTrend(metrics: Metric[]): WeightPoint[] {
  const byDate = new Map<string, number>();
  for (const m of metrics) if (m.weight) byDate.set(m.date, m.weight);
  const out: WeightPoint[] = [];
  let trend = 0;
  let prev: string | null = null;
  for (const [date, weight] of [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    trend = prev === null ? weight : trend + (1 - Math.pow(0.9, Math.max(1, diffDays(prev, date)))) * (weight - trend);
    prev = date;
    out.push({ date, weight, trend: Math.round(trend * 100) / 100 });
  }
  return out;
}

/** Trend points of the last `days` days as slot numbers (0 = oldest day, days−1 = today). */
export function weightWindow(points: WeightPoint[], days = 7, today = todayKey()): { i: number; v: number }[] {
  const out: { i: number; v: number }[] = [];
  for (const p of points) {
    const i = days - 1 - diffDays(p.date, today);
    if (i >= 0 && i < days) out.push({ i, v: p.trend });
  }
  return out;
}

/* ─────────────────────── habits ─────────────────────── */

/** Day keys (YYYY-MM-DD) with a finished workout. */
export const workoutDayKeys = (list: Workout[]): string[] => [...new Set(list.map((w) => dateKey(new Date(w.started_at))))];

/** Day keys with a weight entry. */
export const weighDayKeys = (metrics: Metric[]): string[] => [...new Set(metrics.filter((m) => m.weight).map((m) => m.date))];

/** The last `n` days (oldest first) as tracked / not. */
export function lastDays(keys: Set<string>, n = 30, today = todayKey()): boolean[] {
  return Array.from({ length: n }, (_, i) => keys.has(addDays(today, -(n - 1 - i))));
}

/** Days of the Monday-based current week that are tracked. */
export function weekCount(keys: Set<string>, today = todayKey()): number {
  const start = startOfWeek(today);
  let n = 0;
  for (let i = 0; i < 7; i++) if (keys.has(addDays(start, i))) n++;
  return n;
}

/** Consecutive tracked days up to today (today may still be open, then it counts from yesterday). */
export function dayStreak(keys: Set<string>, today = todayKey()): number {
  let k = keys.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (keys.has(k)) {
    n++;
    k = addDays(k, -1);
  }
  return n;
}

/* ─────────────────────── muscle groups ─────────────────────── */

export const UPPER_GROUPS: GroupId[] = ['chest', 'back', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'abs'];
export const LOWER_GROUPS: GroupId[] = ['legs'];
export const DEFAULT_PINNED: GroupId[] = ['chest', 'back', 'biceps', 'triceps', 'shoulders', 'legs'];

export const groupInfo = (id: string) => GROUPS.find((g) => g.id === id);

/**
 * Working sets per day for one muscle group. An exercise counts once per set for every group it
 * mainly trains (a muscle with at least a 25 % share).
 */
export function groupDaily(list: Workout[], group: GroupId): Record<string, number> {
  const muscles = new Set(groupInfo(group)?.muscles ?? []);
  const out: Record<string, number> = {};
  for (const w of list) {
    const day = dateKey(new Date(w.started_at));
    for (const we of w.exercises) {
      const n = we.sets.filter(isWorking).length;
      if (!n) continue;
      const m = getExercise(we.exercise_id).m;
      if (Object.entries(m).some(([id, pct]) => muscles.has(id as MuscleId) && (pct ?? 0) >= 25)) out[day] = (out[day] ?? 0) + n;
    }
  }
  return out;
}

export function sumDays(daily: Record<string, number>, days: number, today = todayKey()): number {
  let n = 0;
  for (let i = 0; i < days; i++) n += daily[addDays(today, -i)] ?? 0;
  return n;
}
