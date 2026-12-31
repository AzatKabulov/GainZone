import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { FieldLabel, SheetHeader } from '@/components/kit';
import { Button, Card, Chip, Input, Press, Section, Txt } from '@/components/ui';
import { addDays, relativeLabel, todayKey } from '@/lib/date';
import { DEMO_TAG } from '@/lib/demo';
import { haptic } from '@/lib/haptics';
import { MEASURES, measureOf, metricFields, valueOf, type MeasureKey } from '@/lib/measure';
import { metricsSorted } from '@/lib/profile';
import { fmtKg } from '@/lib/stats';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

/** The ones that fold away when you only want to log your weight. */
const isTape = (k: MeasureKey) => k !== 'weight' && k !== 'body_fat' && k !== 'waist';

export default function MetricScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const metrics = useData((s) => s.metrics);
  const params = useLocalSearchParams<{ focus?: string; date?: string }>();
  const focus: MeasureKey = measureOf(params.focus ?? 'weight').key;
  const list = useMemo(() => metricsSorted(metrics).reverse(), [metrics]);
  const today = todayKey();
  const [date, setDate] = useState(params.date ?? today);
  const existing = list.find((m) => m.date === date);
  // only what was typed; everything else shows (and keeps) what the day already has
  const [typed, setTyped] = useState<Partial<Record<MeasureKey, string>>>({});
  const [typedNote, setNote] = useState<string | null>(null);
  const [more, setMore] = useState(isTape(focus));

  const text = (k: MeasureKey) => typed[k] ?? (valueOf(existing, k) ? String(valueOf(existing, k)) : '');
  const note = typedNote ?? existing?.note?.replace(DEMO_TAG, '') ?? '';
  const last = (k: MeasureKey) => {
    const v = valueOf(
      list.find((m) => m.date < date && valueOf(m, k)),
      k,
    );
    return v ? fmtKg(v) : '—';
  };

  const num = (v: string) => {
    const n = Number(v.replace(',', '.'));
    return n > 0 ? n : null;
  };

  const save = () => {
    const values = Object.fromEntries(MEASURES.map((m) => [m.key, num(text(m.key))])) as Record<MeasureKey, number | null>;
    const count = Object.values(values).filter(Boolean).length;
    if (!count) {
      if (!existing || !Object.keys(typed).length) return haptic.warning();
      // every number of this day was cleared
      useData.getState().remove('metrics', existing.id);
      haptic.warning();
      useFx.getState().info('ENTRY DELETED', relativeLabel(date), { icon: 'undo', onPress: () => useData.getState().restore('metrics', existing.id) });
      return goBack();
    }
    // sample data you wrote into is yours: it stays when the sample data is removed
    const patch = { date, ...metricFields(values), note: note.replace(DEMO_TAG, '').trim() };
    if (existing) useData.getState().patch('metrics', existing.id, patch);
    else useData.getState().create('metrics', patch);
    haptic.success();
    useFx.getState().info('LOGGED', `${typed.weight && values.weight ? `${fmtKg(values.weight)} kg` : 'Measurements'} · ${relativeLabel(date).toLowerCase()}`);
    goBack();
  };

  const field = (k: MeasureKey, label: string) => (
    <View key={k} style={{ flex: 1 }}>
      <FieldLabel>{label}</FieldLabel>
      <Input value={text(k)} onChangeText={(v) => setTyped((t) => ({ ...t, [k]: v }))} placeholder={last(k)} keyboardType="decimal-pad" autoFocus={focus === k} accessibilityLabel={label} />
    </View>
  );
  const tape = MEASURES.filter((m) => isTape(m.key));

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="BODY" title={focus === 'weight' ? 'LOG WEIGHT' : 'LOG MEASUREMENTS'} onClose={() => goBack()} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <FieldLabel>DAY</FieldLabel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Press tapHaptic onPress={() => setDate(addDays(date, -1))} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={18} color={c.text} />
          </Press>
          <Txt variant="h2" style={{ flex: 1, textAlign: 'center' }}>
            {relativeLabel(date)}
          </Txt>
          <Press
            tapHaptic
            disabled={date >= today}
            onPress={() => setDate(addDays(date, 1))}
            style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', opacity: date >= today ? 0.35 : 1 }}
          >
            <Ionicons name="chevron-forward" size={18} color={c.text} />
          </Press>
        </View>

        <FieldLabel style={{ marginTop: 18 }}>BODYWEIGHT, KG</FieldLabel>
        <Input value={text('weight')} onChangeText={(v) => setTyped((t) => ({ ...t, weight: v }))} placeholder={last('weight')} keyboardType="decimal-pad" autoFocus={focus === 'weight'} accessibilityLabel="Bodyweight" style={{ fontSize: 22 }} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {field('body_fat', 'BODY FAT, %')}
          {field('waist', 'WAIST, CM')}
        </View>
        {more ? (
          <View style={{ gap: 14, marginTop: 14 }}>
            {Array.from({ length: Math.ceil(tape.length / 2) }, (_, r) => tape.slice(r * 2, r * 2 + 2)).map((row) => (
              <View key={row[0].key} style={{ flexDirection: 'row', gap: 10 }}>
                {row.map((m) => field(m.key, `${m.label.toUpperCase()}, CM`))}
              </View>
            ))}
            <Txt variant="small" color={c.textFaint}>
              In grey: last time. Leave empty what you did not measure.
            </Txt>
          </View>
        ) : (
          <Chip label="CHEST, ARMS, THIGHS…" icon="add" onPress={() => setMore(true)} style={{ alignSelf: 'flex-start', marginTop: 14 }} />
        )}
        <FieldLabel style={{ marginTop: 14 }}>NOTE</FieldLabel>
        <Input value={note} onChangeText={setNote} placeholder="Morning, fasted…" />
        <Button label="SAVE" icon="checkmark" onPress={save} style={{ marginTop: 20 }} />

        {list.length ? (
          <>
            <Section label="HISTORY" count={list.length} style={{ marginTop: 26, marginBottom: 10 }} />
            <Card style={{ paddingVertical: 4 }}>
              {list.slice(0, 40).map((m, i) => (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, gap: 10 }}>
                  <Txt variant="label" style={{ width: 110 }}>
                    {relativeLabel(m.date)}
                  </Txt>
                  <Txt variant="mono" style={{ flex: 1 }}>
                    {MEASURES.flatMap((x) => {
                      const v = valueOf(m, x.key);
                      return v ? (x.key === 'weight' ? `${fmtKg(v)} KG` : x.key === 'body_fat' ? `${fmtKg(v)}%` : `${x.label.toUpperCase()} ${fmtKg(v)}`) : [];
                    }).join(' · ')}
                  </Txt>
                  <Press
                    hitSlop={8}
                    onPress={() => {
                      useData.getState().remove('metrics', m.id);
                      haptic.warning();
                      useFx.getState().info('ENTRY DELETED', relativeLabel(m.date), { icon: 'undo', onPress: () => useData.getState().restore('metrics', m.id) });
                    }}
                  >
                    <Ionicons name="close" size={16} color={c.textFaint} />
                  </Press>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
      <FxHost inSheet />
    </View>
  );
}
