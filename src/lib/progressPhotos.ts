import { diffDays } from '@/lib/date';
import type { Metric, Pose, ProgressPhoto } from '@/store/data';

export const POSES: { id: Pose; label: string }[] = [
  { id: 'front', label: 'FRONT' },
  { id: 'side', label: 'SIDE' },
  { id: 'back', label: 'BACK' },
];
export const poseLabel = (p: Pose) => POSES.find((x) => x.id === p)!.label;

/** Oldest first; on the same day front, side, back. */
export function photosSorted(all: Record<string, ProgressPhoto>, pose?: Pose | null): ProgressPhoto[] {
  const order = (p: ProgressPhoto) => POSES.findIndex((x) => x.id === p.pose);
  return Object.values(all)
    .filter((p) => !p.deleted && (!pose || p.pose === pose))
    .sort((a, b) => a.date.localeCompare(b.date) || order(a) - order(b) || a.created_at.localeCompare(b.created_at));
}

export function photosByDay(list: ProgressPhoto[]): Record<string, ProgressPhoto[]> {
  const out: Record<string, ProgressPhoto[]> = {};
  for (const p of list) (out[p.date] ??= []).push(p);
  return out;
}

/** The pose to show as before / after: the wanted one, or the first with two different days. */
export function comparable(all: Record<string, ProgressPhoto>, wanted?: Pose | null): { pose: Pose; list: ProgressPhoto[] } | null {
  for (const pose of wanted ? [wanted] : POSES.map((p) => p.id)) {
    const list = photosSorted(all, pose);
    if (list.length > 1 && list[0].date !== list[list.length - 1].date) return { pose, list };
  }
  return null;
}

/** Bodyweight on the day of a photo, or the closest one within a week of it. */
export function weightAround(metrics: Record<string, Metric>, date: string): number | null {
  let best: { gap: number; weight: number } | null = null;
  for (const m of Object.values(metrics)) {
    if (m.deleted || !m.weight) continue;
    const gap = Math.abs(diffDays(m.date, date));
    if (gap <= 7 && (!best || gap < best.gap)) best = { gap, weight: m.weight };
  }
  return best?.weight ?? null;
}

/** 75 days → "11 WEEKS" */
export function spanLabel(days: number): string {
  if (days < 14) return `${days} ${days === 1 ? 'DAY' : 'DAYS'}`;
  if (days < 100) return `${Math.round(days / 7)} WEEKS`;
  if (days < 700) return `${Math.round(days / 30.4)} MONTHS`;
  return `${Math.round((days / 365.25) * 10) / 10} YEARS`;
}
