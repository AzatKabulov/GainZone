import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { dateKey, diffDays, monthShort, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { openMenu } from '@/lib/menu';
import { fmtVolume, workoutTotals, workoutsByDay } from '@/lib/stats';
import type { Workout } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';
import { DayDetail } from './ActivityCalendar';
import { monthCells } from './MonthCalendar';
import { Stat } from './kit';
import { Card, Press, ProgressBar, Section, Txt } from './ui';

const MONTH_GAP = 18;
const SQ_GAP = 3;
const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * A whole year at a glance: one square per day, lit on the days you trained. Twelve small months,
 * the year (tap to switch) and the number of days trained. Tap a day to see exactly what you did.
 */
export function YearCalendar({ list, year: yearProp, onYear }: { list: Workout[]; year?: number; onYear?: (year: number) => void }) {
  const { c, accent } = useTheme();
  const today = todayKey();
  const thisYear = Number(today.slice(0, 4));
  const byDay = useMemo(() => workoutsByDay(list), [list]);

  const years = useMemo(() => {
    const first = list.reduce((a, w) => Math.min(a, new Date(w.started_at).getFullYear()), thisYear);
    return Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i);
  }, [list, thisYear]);

  const lastTrained = (y: number) => Object.keys(byDay).filter((k) => k.startsWith(`${y}-`)).sort().pop() ?? null;
  const [yearState, setYearState] = useState(thisYear);
  const year = yearProp ?? yearState;
  const setYear = (y: number) => {
    setYearState(y);
    onYear?.(y);
  };
  const [day, setDay] = useState<string | null>(() => lastTrained(thisYear));
  const [width, setWidth] = useState(0);

  const monthW = width ? Math.floor((width - MONTH_GAP * 2) / 3) : 0;
  const size = monthW ? Math.floor((monthW - SQ_GAP * 6) / 7) : 0;
  const pitch = size + SQ_GAP;

  const counts = Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${pad2(i + 1)}-`;
    return Object.keys(byDay).filter((k) => k.startsWith(prefix)).length;
  });
  const total = counts.reduce((a, b) => a + b, 0);

  const pickYear = () => {
    if (years.length < 2) return;
    openMenu(
      'Year',
      years.map((y) => ({
        label: String(y),
        onPress: () => {
          setYear(y);
          setDay(lastTrained(y));
        },
      })),
    );
  };

  const onGrid = (cells: (string | null)[]) => (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const col = Math.max(0, Math.min(6, Math.floor(locationX / pitch)));
    const row = Math.max(0, Math.floor(locationY / pitch));
    const k = cells[row * 7 + col];
    if (!k || k > today) return;
    haptic.tap();
    setDay(k);
  };

  return (
    <Card style={{ padding: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Press scaleTo={0.97} disabled={years.length < 2} onPress={pickYear} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 52, lineHeight: 56, color: c.text, letterSpacing: 0.5 }}>{year}</Text>
          {years.length > 1 ? <Ionicons name="chevron-forward" size={18} color={c.textDim} style={{ marginTop: 6 }} /> : null}
        </Press>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 52, lineHeight: 56, color: accent, letterSpacing: 0.5 }}>{total}</Text>
          <Text style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.4, color: c.textFaint, marginTop: -4 }}>DAYS TRAINED</Text>
        </View>
      </View>
      <Txt variant="small" color={c.textDim} style={{ marginTop: 6 }}>
        One square per day. Lit on the days you trained.
      </Txt>

      <View onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', columnGap: MONTH_GAP, rowGap: 22 }}>
        {width
          ? counts.map((n, i) => {
              const key = `${year}-${pad2(i + 1)}`;
              const cells = monthCells(key);
              const rows: (string | null)[][] = [];
              for (let r = 0; r < cells.length; r += 7) rows.push(cells.slice(r, r + 7));
              return (
                <View key={key} style={{ width: monthW }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 }}>
                    <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.2, color: c.text }}>{monthShort(`${key}-01`)}</Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: n ? c.textDim : c.textFaint }}>{n}</Text>
                  </View>
                  <Press scaleTo={1} onPress={onGrid(cells)} hitSlop={4}>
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
            })
          : null}
      </View>

      <View style={{ marginTop: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.border }}>
        {day ? <DayDetail day={day} workouts={byDay[day] ?? []} /> : <Txt variant="small" color={c.textDim}>Tap a day to see what you did.</Txt>}
      </View>
    </Card>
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
