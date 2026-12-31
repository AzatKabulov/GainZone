import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LineChart } from '@/components/charts';
import { FxHost } from '@/components/FxHost';
import { SheetHeader, Stat } from '@/components/kit';
import { Button, Card, Empty, Press, Section, Txt } from '@/components/ui';
import { relativeLabel, todayKey } from '@/lib/date';
import { changeOver, measureOf, seriesOf, shortDate, signed } from '@/lib/measure';
import { goBack } from '@/lib/nav';
import { fmtKg } from '@/lib/stats';
import { useData } from '@/store/data';
import { fonts, useTheme } from '@/theme';

/** One measurement: its chart, how to take it, and every time it was taken. */
export default function MeasureScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const m = measureOf(key);
  const metrics = useData((s) => s.metrics);
  const points = useMemo(() => seriesOf(metrics, m.key), [metrics, m.key]);
  const last = points.at(-1);
  const change = changeOver(points, null, todayKey());
  const values = points.map((p) => p.value);

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="MEASUREMENTS" title={m.label.toUpperCase()} onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        {last ? (
          <Card>
            <View style={{ flexDirection: 'row' }}>
              <Stat label="NOW" value={fmtKg(last.value)} unit={m.unit} />
              <Stat label="CHANGE" value={change ? signed(change.diff) : '—'} unit={change ? m.unit : undefined} />
              <Stat label="LOW – HIGH" value={values.length > 1 ? `${fmtKg(Math.min(...values))}–${fmtKg(Math.max(...values))}` : '—'} />
            </View>
            {change ? (
              <Txt variant="label" style={{ marginTop: 10 }}>
                SINCE {shortDate(change.from.date)} {change.from.date.slice(0, 4)}
              </Txt>
            ) : null}
          </Card>
        ) : (
          <Empty icon="resize-outline" title="NOTHING YET" text="Your chart starts with the first entry." />
        )}
        {points.length > 1 ? (
          <Card style={{ marginTop: 12 }}>
            <LineChart data={points.slice(-30).map((p) => ({ label: p.date.slice(5).split('-').reverse().join('.'), value: p.value }))} format={fmtKg} />
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, paddingHorizontal: 4 }}>
          <Ionicons name="information-circle-outline" size={18} color={accent} />
          <Txt variant="small" color={c.textDim} style={{ flex: 1 }}>
            {m.how}
          </Txt>
        </View>
        <Button label="LOG IT" icon="add" onPress={() => router.push(`/metric?focus=${m.key}`)} style={{ marginTop: 16 }} />

        {points.length ? (
          <>
            <Section label="HISTORY" count={points.length} style={{ marginTop: 26, marginBottom: 10 }} />
            <Card style={{ paddingVertical: 4 }}>
              {[...points].reverse().map((p, i, list) => {
                const prev = list[i + 1];
                const diff = prev ? Math.round((p.value - prev.value) * 10) / 10 : null;
                return (
                  <Press
                    key={p.date}
                    scaleTo={0.985}
                    onPress={() => router.push(`/metric?date=${p.date}&focus=${m.key}`)}
                    accessibilityLabel={`${relativeLabel(p.date)}: ${fmtKg(p.value)} ${m.unit}, edit`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}
                  >
                    <Txt variant="label" style={{ flex: 1 }}>
                      {relativeLabel(p.date)}
                      {p.date.slice(0, 4) === todayKey().slice(0, 4) ? '' : ` ${p.date.slice(0, 4)}`}
                    </Txt>
                    {diff !== null ? (
                      <Txt variant="mono" color={c.textDim}>
                        {signed(diff)}
                      </Txt>
                    ) : null}
                    <Text style={{ fontFamily: fonts.display, fontSize: 21, color: c.text, minWidth: 54, textAlign: 'right' }}>{fmtKg(p.value)}</Text>
                    <Ionicons name="pencil" size={12} color={c.textFaint} />
                  </Press>
                );
              })}
            </Card>
          </>
        ) : null}
      </ScrollView>
      <FxHost inSheet />
    </View>
  );
}
