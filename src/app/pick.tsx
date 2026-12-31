import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseList } from '@/components/ExerciseList';
import { ExerciseThumb, SheetHeader } from '@/components/kit';
import { Button, IconBtn, Press, Txt } from '@/components/ui';
import { getExercise, useExName } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { deliverPick, pickOptions } from '@/lib/pick';
import type { Suggestion } from '@/lib/swaps';
import { alpha, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

export default function PickScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const opts = pickOptions();
  const [sel, setSel] = useState<string[]>([]);

  const done = (ids: string[]) => {
    deliverPick(ids);
    haptic.success();
    goBack();
  };

  const swaps = opts.suggest;
  const header =
    !opts.multi && swaps && (swaps.usual.length || swaps.recent.length) ? (
      <View style={{ paddingTop: 4, paddingBottom: 6 }}>
        {swaps.usual.length ? <Suggested label="YOUR USUAL SWAPS" items={swaps.usual} onPick={(id) => done([id])} /> : null}
        {swaps.recent.length ? <Suggested label="SWAPPED IN RECENTLY" items={swaps.recent} onPick={(id) => done([id])} /> : null}
      </View>
    ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader
        kicker="LIBRARY"
        title={opts.title}
        onClose={() => goBack()}
        right={<IconBtn icon="add" size={36} onPress={() => router.push('/exercise-new')} />}
      />
      <ExerciseList
        selected={sel}
        header={header}
        bottomPad={insets.bottom + 100}
        onPress={(ex) => {
          if (!opts.multi) return done([ex.id]);
          haptic.tap();
          setSel((s) => (s.includes(ex.id) ? s.filter((x) => x !== ex.id) : [...s, ex.id]));
        }}
      />
      {opts.multi && sel.length ? (
        <Animated.View entering={FadeInUp.duration(220)} exiting={FadeOutDown.duration(180)} style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 16 }}>
          <Button label={`ADD ${sel.length} EXERCISE${sel.length > 1 ? 'S' : ''}`} icon="add" onPress={() => done(sel)} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Remembered swaps: one tap puts the exercise in. */
function Suggested({ label, items, onPick }: { label: string; items: Suggestion[]; onPick: (id: string) => void }) {
  const { c, accent } = useTheme();
  const exName = useExName();
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
        <Ionicons name="repeat" size={14} color={accent} />
        <Txt variant="label" color={accent}>
          {label}
        </Txt>
      </View>
      {items.map((s) => {
        const ex = getExercise(s.id);
        return (
          <Press
            key={s.id}
            scaleTo={0.985}
            tapHaptic
            onPress={() => onPick(s.id)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, padding: 10, borderRadius: 14, backgroundColor: alpha(accent, 0.08), borderWidth: 1, borderColor: alpha(accent, 0.4) }}
          >
            <ExerciseThumb ex={ex} size={46} />
            <View style={{ flex: 1 }}>
              <Txt variant="title" numberOfLines={1}>
                {exName(ex)}
              </Txt>
              <Txt variant="label" color={c.textDim} numberOfLines={2} style={{ fontSize: 9, marginTop: 4 }}>
                {s.sub}
              </Txt>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
          </Press>
        );
      })}
    </View>
  );
}
