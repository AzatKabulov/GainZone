import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getExercise, useExName } from '@/lib/exercise';
import { startWorkout } from '@/lib/workout';
import { openWorkout } from '@/lib/workoutSheet';
import { useData } from '@/store/data';
import { useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { ExerciseThumb } from './kit';
import { Button, Press, Txt } from './ui';

/** Bottom sheet behind the tab bar's WORKOUT button: empty workout or one of the routines. */
export function StartSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      {visible ? <Body onClose={onClose} /> : null}
    </SheetModal>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const exName = useExName();
  const drag = useSheetDrag(onClose);
  const templates = useData((s) => s.templates);
  const list = useMemo(
    () =>
      Object.values(templates)
        .filter((t) => !t.deleted)
        // rotation order: the routine you haven't done for longest first (same as UP NEXT on TRAIN)
        .sort((a, b) => (a.last_used_at ?? '').localeCompare(b.last_used_at ?? '') || a.sort_order - b.sort_order),
    [templates],
  );

  const go = (templateId: string | null) => {
    startWorkout(templateId);
    onClose();
    openWorkout();
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{
          maxHeight: '78%',
          backgroundColor: c.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          borderWidth: 1,
          borderColor: c.border,
          paddingTop: 12,
          paddingBottom: insets.bottom + 12,
        }}
      >
        <SheetGrab drag={drag} style={{ marginTop: -12, paddingTop: 12 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          <View style={{ paddingHorizontal: 20 }}>
            <Txt variant="label" color={accent}>
              LET&apos;S GO
            </Txt>
            <Txt variant="h1" style={{ marginTop: 4 }}>
              START WORKOUT
            </Txt>
          </View>
        </SheetGrab>
        <View style={{ paddingHorizontal: 20 }}>
          <Button label="EMPTY WORKOUT" icon="flash" onPress={() => go(null)} style={{ marginTop: 16 }} />
          {list.length ? (
            <Txt variant="label" style={{ marginTop: 22, marginBottom: 10 }}>
              FROM A ROUTINE · {list.length}
            </Txt>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }} showsVerticalScrollIndicator={false}>
          {list.map((t, i) => (
            <Press
              key={t.id}
              scaleTo={0.98}
              onPress={() => go(t.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}
            >
              {t.exercises[0] ? <ExerciseThumb ex={getExercise(t.exercises[0].exercise_id)} size={42} /> : null}
              <View style={{ flex: 1 }}>
                {i === 0 && list.length > 1 ? (
                  <Txt variant="label" color={accent} style={{ fontSize: 9 }}>
                    UP NEXT
                  </Txt>
                ) : null}
                <Txt variant="title" numberOfLines={1}>
                  {t.name || 'Routine'}
                </Txt>
                <Txt variant="small" color={c.textDim} numberOfLines={1}>
                  {t.exercises.map((e) => exName(getExercise(e.exercise_id))).join(' · ') || 'No exercises yet'}
                </Txt>
              </View>
              <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="play" size={15} color={onAccent} />
              </View>
            </Press>
          ))}
          <Button
            label="NEW ROUTINE"
            icon="add"
            variant="outline"
            small
            onPress={() => {
              onClose();
              router.push('/routine/new');
            }}
            style={{ marginTop: 6 }}
          />
        </ScrollView>
      </SheetPanel>
    </View>
  );
}
