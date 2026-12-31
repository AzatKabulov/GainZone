import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { SheetHeader } from '@/components/kit';
import { MetricTile, MiniLine } from '@/components/MetricTile';
import { Button, Chip, Txt } from '@/components/ui';
import { diffDays, todayKey } from '@/lib/date';
import { changeOver, MEASURES, seriesOf, shortDate, signed } from '@/lib/measure';
import { goBack } from '@/lib/nav';
import { fmtKg } from '@/lib/stats';
import { useData } from '@/store/data';
import { useTheme } from '@/theme';

const PERIODS: { label: string; days: number | null }[] = [
  { label: '30 DAYS', days: 30 },
  { label: '90 DAYS', days: 90 },
  { label: 'ALL TIME', days: null },
];
const SLOTS = 8;

/** Every body measurement as a tile: the newest value, how it changed and its line. */
export default function BodyScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const metrics = useData((s) => s.metrics);
  const [period, setPeriod] = useState(0);
  const today = todayKey();
  const all = useMemo(() => MEASURES.map((m) => ({ m, points: seriesOf(metrics, m.key) })), [metrics]);
  const lastTape = all.filter(({ m }) => m.unit === 'CM').flatMap(({ points }) => points.at(-1)?.date ?? []).sort().pop();
  const ago = lastTape ? diffDays(lastTape, today) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="BODY" title="MEASUREMENTS" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <Txt variant="small" color={c.textDim}>
          {ago === null
            ? 'Once every two or four weeks is enough. Fill in only what you measure.'
            : ago === 0
              ? 'Measured today.'
              : `Last measured ${ago === 1 ? 'yesterday' : `${ago} days ago`}.${ago >= 28 ? ' Time for the tape.' : ''}`}
        </Txt>
        <Button label="LOG MEASUREMENTS" icon="add" onPress={() => router.push('/metric?focus=chest')} style={{ marginTop: 14 }} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 18, marginBottom: 12 }}>
          {PERIODS.map((p, i) => (
            <Chip key={p.label} label={p.label} active={i === period} onPress={() => setPeriod(i)} style={{ flex: 1, justifyContent: 'center' }} />
          ))}
        </View>
        <View style={{ gap: 10 }}>
          {Array.from({ length: Math.ceil(all.length / 2) }, (_, r) => all.slice(r * 2, r * 2 + 2)).map((row) => (
            <View key={row[0].m.key} style={{ flexDirection: 'row', gap: 10 }}>
              {row.map(({ m, points }) => {
                const last = points.at(-1);
                const change = changeOver(points, PERIODS[period].days, today);
                const line = points.slice(-SLOTS);
                return (
                  <MetricTile
                    key={m.key}
                    title={m.label}
                    subtitle={change ? `${signed(change.diff)} since ${shortDate(change.from.date)}` : last ? shortDate(last.date) : 'Not measured yet'}
                    value={last ? fmtKg(last.value) : null}
                    unit={last ? m.unit : undefined}
                    onPress={() => router.push(last ? `/body/${m.key}` : `/metric?focus=${m.key}`)}
                  >
                    <MiniLine slots={SLOTS} points={line.map((p, i) => ({ i: SLOTS - line.length + i, v: p.value }))} />
                  </MetricTile>
                );
              })}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
        <Button label="PROGRESS PHOTOS" icon="images-outline" variant="outline" onPress={() => router.push('/photos')} style={{ marginTop: 18 }} />
      </ScrollView>
      <FxHost inSheet />
    </View>
  );
}
