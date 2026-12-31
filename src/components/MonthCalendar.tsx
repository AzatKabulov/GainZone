import { type ReactNode } from 'react';
import { View } from 'react-native';

import { dateKey, monthLong } from '@/lib/date';
import { IconBtn, Txt } from './ui';

const GAP = 6;

/** "2026-11" → the days of that month laid out Monday-first, padded with nulls to whole weeks. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => dateKey(new Date(y, m - 1, i + 1)))];
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** ‹ NOVEMBER 2026 › */
export function MonthHeader({ month, onShift, canNext = true }: { month: string; onShift: (n: number) => void; canNext?: boolean }) {
  const [y, m] = month.split('-').map(Number);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <IconBtn icon="chevron-back" size={36} onPress={() => onShift(-1)} />
      <Txt variant="h2" style={{ flex: 1, textAlign: 'center' }}>
        {monthLong(new Date(y, m - 1, 1)).toUpperCase()} {y}
      </Txt>
      <IconBtn icon="chevron-forward" size={36} onPress={() => onShift(1)} disabled={!canNext} />
    </View>
  );
}

/**
 * Weekday letters + the month's days, one row per week. The seven columns share the width, so a
 * day always sits under its own weekday whatever the padding around the calendar is.
 */
export function MonthGrid({ month, renderDay, aspect = 1 }: { month: string; renderDay: (day: string) => ReactNode; aspect?: number }) {
  const cells = monthCells(month);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: GAP }}>
      <View style={{ flexDirection: 'row', gap: GAP, marginBottom: 2 }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Txt key={i} variant="label" style={{ flex: 1, textAlign: 'center', fontSize: 9 }}>
            {d}
          </Txt>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={{ flexDirection: 'row', gap: GAP }}>
          {week.map((k, i) => (
            <View key={i} style={{ flex: 1, aspectRatio: aspect }}>
              {k ? renderDay(k) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
