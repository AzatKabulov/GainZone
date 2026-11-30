import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, ScrollView, Text, View, type GestureResponderEvent } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { dateKey, diffDays, monthShort, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { fmtVolume, workoutTotals, workoutsByDay } from '@/lib/stats';
import type { Workout } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';
import { DayDetail } from './ActivityCalendar';
import { Backdrop, SheetGrab, SheetPanel, useSheetDrag } from './Backdrop';
import { monthCells } from './MonthCalendar';
import { Stat } from './kit';
import { Card, Press, ProgressBar, Section, Txt } from './ui';

const MONTH_GAP = 14;
const SQ_GAP = 3;
const ROW_GAP = 14;
const HEAD = 22;
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Years that have workouts, newest first (always includes this year). */
export function useYears(list: Workout[]): number[] {
  const thisYear = Number(todayKey().slice(0, 4));
  return useMemo(() => {
    const first = list.reduce((a, w) => Math.min(a, new Date(w.started_at).getFullYear()), thisYear);
    return Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i);
  }, [list, thisYear]);
}

export function daysTrained(byDay: Record<string, Workout[]>, year: number): number {
  const prefix = `${year}-`;
  return Object.keys(byDay).filter((k) => k.startsWith(prefix)).length;
}

/**
 * Twelve small months, one square per day, lit on the days you trained. With `height` the squares
 * are sized so the whole year fills exactly that box; without it they are sized by the width.
 * Tap a month's squares to pick a day.
 */
export function YearGrid({
  byDay,
  year,
  day,
  onDay,
  width,
  height,
}: {
  byDay: Record<string, Workout[]>;
  year: number;
  day?: string | null;
  onDay?: (day: string) => void;
  width: number;
  height?: number;
}) {
  const { c, accent } = useTheme();
  const today = todayKey();
  if (!width) return null;

  const monthW = (width - MONTH_GAP * 2) / 3;
  let size = (monthW - SQ_GAP * 6) / 7;
  if (height) {
    const monthH = (height - ROW_GAP * 3) / 4;
    size = Math.min(size, (monthH - HEAD - SQ_GAP * 5) / 6);
  }
  size = Math.floor(Math.max(6, Math.min(size, 20)));
  const pitch = size + SQ_GAP;
  const gridW = size * 7 + SQ_GAP * 6;

  const pick = (cells: (string | null)[]) => (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const col = Math.max(0, Math.min(6, Math.floor(locationX / pitch)));
    const row = Math.max(0, Math.floor(locationY / pitch));
    const k = cells[row * 7 + col];
    if (!k || k > today || !onDay) return;
    haptic.tap();
    onDay(k);
  };

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: height ? 'space-between' : 'flex-start', rowGap: ROW_GAP, height }}>
      {Array.from({ length: 12 }, (_, i) => {
        const key = `${year}-${pad2(i + 1)}`;
        const cells = monthCells(key);
        const rows: (string | null)[][] = [];
        for (let r = 0; r < cells.length; r += 7) rows.push(cells.slice(r, r + 7));
        const n = Object.keys(byDay).filter((k) => k.startsWith(`${key}-`)).length;
        return (
          <View key={key} style={{ width: gridW }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', height: HEAD }}>
              <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.2, color: c.text }}>{monthShort(`${key}-01`)}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: n ? c.textDim : c.textFaint }}>{n}</Text>
            </View>
            <Press scaleTo={1} onPress={pick(cells)} hitSlop={3}>
              <View pointerEvents="none" style={{ gap: SQ_GAP }}>
                {rows.map((row, ri) => (
                  <View key={ri} style={{ flexDirection: 'row', gap: SQ_GAP }}>
                    {row.map((k, ci) => {
                      if (!k) return <View key={`p${ci}`} style={{ width: size, height: size }} />;
                      const trained = !!byDay[k]?.length;
                      const future = k > today;
                      return (
                        <View
                          key={k}
                          style={{
                            width: size,
                            height: size,
                            borderRadius: Math.max(2, size * 0.3),
                            backgroundColor: trained ? accent : alpha(c.surface3, future ? 0.45 : 1),
                            borderWidth: k === day || k === today ? 1.5 : 0,
                            borderColor: k === day ? c.text : accent,
                          }}
                        />
                      );
                    })}
                  </View>
                ))}
              </View>
            </Press>
          </View>
        );
      })}
    </View>
  );
}

/** Compact year card (profile): the year at a glance; tap it to open the full calendar. */
export function YearCard({ list }: { list: Workout[] }) {
  const { c, accent } = useTheme();
  const year = Number(todayKey().slice(0, 4));
  const byDay = useMemo(() => workoutsByDay(list), [list]);
  const [w, setW] = useState(0);
  return (
    <Press scaleTo={0.985} onPress={() => router.push('/year')} style={{ padding: 16, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: c.text, letterSpacing: 0.5 }}>{year}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: accent, letterSpacing: 0.5 }}>{daysTrained(byDay, year)}</Text>
      </View>
      <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} pointerEvents="none">
        <YearGrid byDay={byDay} year={year} width={w} />
      </View>
    </Press>
  );
}

/** What you did on one day, in a small sheet (drag it down to close). */
export function DaySheet({ day, byDay, onClose }: { day: string | null; byDay: Record<string, Workout[]>; onClose: () => void }) {
  return (
    <Modal visible={!!day} transparent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>{day ? <DaySheetBody day={day} workouts={byDay[day] ?? []} onClose={onClose} /> : null}</GestureHandlerRootView>
    </Modal>
  );
}

function DaySheetBody({ day, workouts, onClose }: { day: string; workouts: Workout[]; onClose: () => void }) {
  const { c } = useTheme();
  const drag = useSheetDrag(onClose);
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '75%', backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: c.border, paddingTop: 12, paddingBottom: 28 }}
      >
        <SheetGrab drag={drag} style={{ marginTop: -12, paddingTop: 12, paddingBottom: 14 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong }} />
        </SheetGrab>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
          <DayDetail day={day} workouts={workouts} />
        </ScrollView>
      </SheetPanel>
    </View>
  );
}

/** Totals for one year: volume, sets, reps, time, PRs, busiest month and what you trained most. */
export function YearSummary({ list, year }: { list: Workout[]; year: number }) {
  const { c } = useTheme();
  const today = todayKey();

  const d = useMemo(() => {
    const ws = list.filter((w) => dateKey(new Date(w.started_at)).startsWith(`${year}-`));
    let sets = 0;
    let reps = 0;
    let volume = 0;
    let prs = 0;
    let sec = 0;
    const days = new Set<string>();
    const perMonth = new Array<number>(12).fill(0);
    const types = new Map<string, { name: string; n: number }>();
    let first = '';
    for (const w of ws) {
      const t = workoutTotals(w.exercises);
      sets += t.sets;
      reps += t.reps;
      volume += t.volume;
      prs += t.prs;
      sec += w.duration_sec;
      const k = dateKey(new Date(w.started_at));
      days.add(k);
      if (!first || k < first) first = k;
    }
    for (const k of days) perMonth[Number(k.slice(5, 7)) - 1]++;
    for (const w of ws) {
      const key = w.name.trim().toLowerCase();
      const cur = types.get(key) ?? { name: w.name.trim() || 'Workout', n: 0 };
      cur.n++;
      types.set(key, cur);
    }
    const end = year === Number(today.slice(0, 4)) ? today : `${year}-12-31`;
    const weeks = first ? Math.max(1, diffDays(first, end) / 7) : 1;
    const best = perMonth.indexOf(Math.max(...perMonth));
    return {
      count: ws.length,
      days: days.size,
      sets,
      reps,
      volume,
      prs,
      hours: sec / 3600,
      perWeek: Math.round((days.size / weeks) * 10) / 10,
      bestMonth: days.size ? `${monthShort(`${year}-${pad2(best + 1)}-01`)} · ${perMonth[best]}` : '—',
      types: [...types.values()].sort((a, b) => b.n - a.n).slice(0, 8),
    };
  }, [list, year, today]);

  if (!d.count) return null;
  const maxType = Math.max(1, ...d.types.map((t) => t.n));

  return (
    <>
      <Section label={`${year} IN NUMBERS`} style={{ marginTop: 24, marginBottom: 12 }} />
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row' }}>
          <Stat label="WORKOUTS" value={String(d.count)} />
          <Stat label="DAYS" value={String(d.days)} />
          <Stat label="TIME" value={String(Math.round(d.hours))} unit="H" />
        </View>
        <View style={{ height: 1, backgroundColor: c.border }} />
        <View style={{ flexDirection: 'row' }}>
          <Stat label="SETS" value={d.sets.toLocaleString('en-US')} />
          <Stat label="REPS" value={d.reps.toLocaleString('en-US')} />
          <Stat label="VOLUME" value={fmtVolume(d.volume)} unit="KG" />
        </View>
        <View style={{ height: 1, backgroundColor: c.border }} />
        <View style={{ flexDirection: 'row' }}>
          <Stat label="PRS" value={String(d.prs)} color={d.prs ? '#F5C542' : undefined} />
          <Stat label="DAYS / WEEK" value={String(d.perWeek)} />
          <Stat label="BEST MONTH" value={d.bestMonth} />
        </View>
      </Card>

      <Section label="WHAT YOU TRAINED" count={d.types.length} style={{ marginTop: 24, marginBottom: 12 }} />
      <Card style={{ gap: 14 }}>
        {d.types.map((t) => (
          <View key={t.name}>
            <View style={{ flexDirection: 'row', marginBottom: 6 }}>
              <Txt variant="title" numberOfLines={1} style={{ flex: 1, fontSize: 14.5 }}>
                {t.name}
              </Txt>
              <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: c.text }}>{t.n}×</Text>
            </View>
            <ProgressBar value={t.n / maxType} />
          </View>
        ))}
      </Card>
    </>
  );
}
