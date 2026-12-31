import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { getExercise, useExName } from '@/lib/exercise';
import type { Plateau } from '@/lib/progress';
import { useTheme } from '@/theme';
import { ExerciseThumb } from './kit';
import { AMBER } from './PlateauCard';
import { Card, Press, Section, Txt } from './ui';

const FIRST = 3;

/** Exercises that have not moved for a while, each with something to try. */
export function StuckSection({ items }: { items: Plateau[] }) {
  const { c } = useTheme();
  const exName = useExName();
  const [all, setAll] = useState(false);
  return (
    <>
      <Section
        label="STANDING STILL"
        count={items.length}
        action={items.length > FIRST ? (all ? 'SHOW LESS' : 'SHOW ALL') : undefined}
        onAction={() => setAll((v) => !v)}
        style={{ marginBottom: 12 }}
      />
      <Card style={{ paddingVertical: 4 }}>
        {(all ? items : items.slice(0, FIRST)).map((p, i) => {
          const ex = getExercise(p.exerciseId);
          return (
            <Press key={p.exerciseId} scaleTo={0.985} onPress={() => router.push(`/exercise/${ex.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <ExerciseThumb ex={ex} size={38} />
              <View style={{ flex: 1 }}>
                <Txt variant="title" numberOfLines={1} style={{ fontSize: 15 }}>
                  {exName(ex)}
                </Txt>
                <Txt variant="label" color={AMBER} style={{ fontSize: 9.5, marginTop: 3 }}>
                  {p.level.toUpperCase()} · {p.workouts} WORKOUTS
                </Txt>
                <Txt variant="small" color={c.textDim} style={{ marginTop: 3 }}>
                  {p.tip}
                </Txt>
              </View>
              <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
            </Press>
          );
        })}
      </Card>
    </>
  );
}
