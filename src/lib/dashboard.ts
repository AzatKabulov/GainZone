import { GROUPS, type GroupId, type MuscleId } from '@/data/muscles';
import { addDays, dateKey, diffDays, startOfWeek, todayKey } from '@/lib/date';
import { getExercise } from '@/lib/exercise';
import { addExerciseToMuscles, emptyMuscleStats, isWorking, weeklySeries } from '@/lib/stats';
import type { Metric, Workout } from '@/store/data';

/* ─────────────────────── sections (what the dashboard is made of) ─────────────────────── */

export interface DashTile {
  id: string;
  title: string;
}

export interface DashSection {
  id: string;
  title: string;
  /** What the section shows, in one plain line. */
  about: string;
  /** Tiles that can be switched on and off one by one inside the section. */
  tiles?: DashTile[];
}

/** Default order. A new section only has to be added here (and rendered in the dashboard screen). */
export const DASH_SECTIONS: DashSection[] = [
  { id: 'weekly', title: 'Weekly Workouts', about: 'What you did this week' },
  {
    id: 'insights',
    title: 'Insights & Analytics',
    about: 'Charts of your progress',
    tiles: [
      { id: 'workouts', title: 'Workout Sets' },
      { id: 'weight', title: 'Weight Trend' },
    ],
  },
  {
    id: 'habits',
    title: 'Habits',
    about: 'Your last 30 days',
    tiles: [
      { id: 'weighin', title: 'Weigh-Ins' },
      { id: 'workouts', title: 'Workout Days' },
    ],
  },
  { id: 'muscles', title: 'Muscle Groups', about: 'Sets in the last 7 days' },
  { id: 'progress', title: 'Progress', about: 'What went up in the last 7 days' },
  { id: 'stuck', title: 'Standing Still', about: 'No progress for 4 workouts, when there is any' },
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

/* ─────────────────────── customizing ─────────────────────── */

export interface DashPrefs {
  dashOrder: string[];
  dashHidden: string[];
  dashMuscles: string[];
}

/** What can be picked inside a section: its tiles, or the muscle groups for the muscles section. */
export function sectionItems(s: DashSection, p: DashPrefs): { id: string; title: string; on: boolean }[] {
  if (s.id === 'muscles') return [...UPPER_GROUPS, ...LOWER_GROUPS].map((id) => ({ id, title: groupInfo(id)?.name ?? id, on: p.dashMuscles.includes(id) }));
  return (s.tiles ?? []).map((t) => ({ id: t.id, title: t.title, on: !p.dashHidden.includes(tileKey(s.id, t.id)) }));
}

/** A section is on the dashboard when it is switched on and has something to show. */
export function sectionOn(s: DashSection, p: DashPrefs): boolean {
  if (p.dashHidden.includes(s.id)) return false;
  const items = sectionItems(s, p);
  return !items.length || items.some((i) => i.on);
}

/** Switch a section on or off. Switching on a section with nothing picked brings its default content back. */
export function toggleSection(s: DashSection, p: DashPrefs): Partial<DashPrefs> {
  if (sectionOn(s, p)) return { dashHidden: [...p.dashHidden, s.id] };
  const out: Partial<DashPrefs> = { dashHidden: p.dashHidden.filter((k) => k !== s.id) };
  if (sectionItems(s, p).every((i) => !i.on)) {
    if (s.id === 'muscles') out.dashMuscles = DEFAULT_MUSCLES;
    else out.dashHidden = out.dashHidden!.filter((k) => !k.startsWith(tileKey(s.id, '')));
  }
  return out;
}

/** Show or hide one item inside a section. */
export function toggleItem(s: DashSection, id: string, p: DashPrefs): Partial<DashPrefs> {
  const flip = (list: string[], k: string) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  return s.id === 'muscles' ? { dashMuscles: flip(p.dashMuscles, id) } : { dashHidden: flip(p.dashHidden, tileKey(s.id, id)) };
}

/* ─────────────────────── this week ─────────────────────── */

export interface WeekDone {
  workouts: number;
  muscles: number;
  sets: number;
  exercises: number;
  volume: number;
  minutes: number;
}

/** Everything done since Monday of the current week (`list` = workouts you started, never routines). */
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

export interface WeekDay {
  key: string;
  letter: string;
  trained: boolean;
  today: boolean;
}

/** Monday to Sunday of the current week, with the days you trained marked. */
export function weekDays(keys: Set<string>, today = todayKey()): WeekDay[] {
  const start = startOfWeek(today);
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => {
    const key = addDays(start, i);
    return { key, letter, trained: keys.has(key), today: key === today };
  });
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
export const DEFAULT_MUSCLES: GroupId[] = ['chest', 'back', 'biceps', 'triceps', 'shoulders', 'legs'];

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
