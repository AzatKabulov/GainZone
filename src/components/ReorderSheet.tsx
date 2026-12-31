import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getExercise, useExName } from '@/lib/exercise';
import { useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { DragList } from './DragList';
import { ExerciseThumb } from './kit';
import { Button, Txt } from './ui';

export interface ReorderItem {
  id: string;
  exercise_id: string;
}

/**
 * Press and hold an exercise → this sheet: every exercise as a compact row, drag them into the
 * order you want. The new order is applied when the sheet closes, whichever way you close it.
 */
export function ReorderSheet({ visible, items, onApply, onClose }: { visible: boolean; items: ReorderItem[]; onApply: (ids: string[]) => void; onClose: () => void }) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      {visible ? <Body items={items} onApply={onApply} onClose={onClose} /> : null}
    </SheetModal>
  );
}

function Body({ items, onApply, onClose }: { items: ReorderItem[]; onApply: (ids: string[]) => void; onClose: () => void }) {
  const { c } = useTheme();
  const exName = useExName();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState(() => items.map((i) => i.id));
  const drag = useSheetDrag(() => {
    onApply(order);
    onClose();
  });

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '88%', backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border, paddingBottom: insets.bottom + 12 }}
      >
        <SheetGrab drag={drag} style={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: 14 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          <Txt variant="h2">REORDER EXERCISES</Txt>
        </SheetGrab>
        <View style={{ flexShrink: 1 }}>
          <DragList
            ids={order}
            gap={8}
            onOrder={setOrder}
            contentStyle={{ paddingHorizontal: 16, paddingBottom: 14 }}
            renderRow={(id, grip, held) => {
              const ex = getExercise(items.find((i) => i.id === id)?.exercise_id ?? '');
              return (
                <View style={{ height: 60, paddingLeft: 10, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <ExerciseThumb ex={ex} size={40} />
                  <Txt variant="title" numberOfLines={1} style={{ flex: 1 }}>
                    {exName(ex)}
                  </Txt>
                  {grip(
                    <View accessibilityLabel={`Drag to move ${exName(ex)}`} style={{ width: 56, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="reorder-two" size={24} color={held ? c.text : c.textDim} />
                    </View>,
                  )}
                </View>
              );
            }}
          />
        </View>
        <Button label="DONE" icon="checkmark" onPress={drag.close} style={{ marginHorizontal: 20, marginTop: 4 }} />
      </SheetPanel>
    </View>
  );
}
