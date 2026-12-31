import { addDays, monthShort, dayNum } from '@/lib/date';
import type { Metric, SizeKey } from '@/store/data';
import { metricsSorted } from './profile';

export type MeasureKey = 'weight' | 'body_fat' | 'waist' | SizeKey;

export interface Measure {
  key: MeasureKey;
  label: string;
  unit: 'KG' | '%' | 'CM';
  /** where and how, so that every time is the same */
  how: string;
}

/** In the order they are shown, two in a row. */
export const MEASURES: Measure[] = [
  { key: 'weight', label: 'Weight', unit: 'KG', how: 'In the morning, before eating and drinking.' },
  { key: 'body_fat', label: 'Body fat', unit: '%', how: 'Always the same scale or caliper, at the same time of day.' },
  { key: 'chest', label: 'Chest', unit: 'CM', how: 'Around the widest part, tape level, arms down, after breathing out.' },
  { key: 'shoulders', label: 'Shoulders', unit: 'CM', how: 'Around both shoulders at the widest point, arms relaxed.' },
  { key: 'arm', label: 'Arm', unit: 'CM', how: 'Flexed, around the top of the biceps. Always the same arm.' },
  { key: 'forearm', label: 'Forearm', unit: 'CM', how: 'Around the thickest part, just below the elbow, fist closed.' },
  { key: 'waist', label: 'Waist', unit: 'CM', how: 'At the belly button, relaxed, without pulling the stomach in.' },
  { key: 'hips', label: 'Hips', unit: 'CM', how: 'Around the widest part of the glutes, feet together.' },
  { key: 'thigh', label: 'Thigh', unit: 'CM', how: 'Around the thickest part, just below the glutes, weight on both legs.' },
  { key: 'calf', label: 'Calf', unit: 'CM', how: 'Around the thickest part, standing. Always the same leg.' },
  { key: 'neck', label: 'Neck', unit: 'CM', how: 'Just below the Adam’s apple, tape sloping slightly down to the front.' },
];
export const measureOf = (key: string): Measure => MEASURES.find((m) => m.key === key) ?? MEASURES[0];

const OWN = ['weight', 'body_fat', 'waist'] as const;
const isOwn = (k: MeasureKey): k is (typeof OWN)[number] => (OWN as readonly string[]).includes(k);

export const valueOf = (m: Metric | undefined, key: MeasureKey): number | null => (m ? ((isOwn(key) ? m[key] : m.size?.[key]) ?? null) : null);

/** What is measured on a day as fields of its row. `size` is null when it would be empty, so the row stays a plain one. */
export function metricFields(values: Partial<Record<MeasureKey, number | null>>): Pick<Metric, 'weight' | 'body_fat' | 'waist' | 'size'> {
  const size = Object.fromEntries(Object.entries(values).filter(([k, v]) => !isOwn(k as MeasureKey) && v)) as Metric['size'];
  return { weight: values.weight || null, body_fat: values.body_fat || null, waist: values.waist || null, size: size && Object.keys(size).length ? size : null };
}

export interface Point {
  date: string;
  value: number;
}

/** Every day this was measured, oldest first. */
export function seriesOf(metrics: Record<string, Metric>, key: MeasureKey): Point[] {
  const byDay = new Map<string, number>();
  for (const m of metricsSorted(metrics)) {
    const v = valueOf(m, key);
    if (v) byDay.set(m.date, v);
  }
  return [...byDay].map(([date, value]) => ({ date, value }));
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Newest value against the one `days` ago (or the first in that time); null days = since the first one ever. */
export function changeOver(points: Point[], days: number | null, today: string): { from: Point; diff: number } | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const start = days === null ? '' : addDays(today, -days);
  const before = points.filter((p) => p.date <= start).pop();
  const from = before ?? points[0];
  if (from.date === last.date || last.date < start) return null;
  return { from, diff: round(last.value - from.value) };
}

export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`;
export const shortDate = (key: string) => `${dayNum(key)} ${monthShort(key)}`;
