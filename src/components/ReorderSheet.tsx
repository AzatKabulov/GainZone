import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { exName, getExercise } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { alpha, useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { ExerciseThumb } from './kit';
import { Button, Txt } from './ui';

const ROW_H = 60;
const PITCH = ROW_H + 8;

export interface ReorderItem {
  id: string;
  exercise_id: string;
}

/**
 * Press and hold an exercise → this sheet: every exercise as a compact row, drag them into the
 * order you want. The new order is applied when you tap DONE (or drag the sheet away).
 */
export function ReorderSheet({ visible, items, onApply, onClose }: { visible: boolean; items: ReorderItem[]; onApply: (ids: string[]) => void; onClose: () => void }) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      {visible ? <Body items={items} onApply={onApply} onClose={onClose} /> : null}
    </SheetModal>
  );
}

function Body({ items, onApply, onClose }: { items: ReorderItem[]; onApply: (ids: string[]) => void; onClose: () => void }) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState(items.map((i) => i.id));
  const byId = new Map(items.map((i) => [i.id, i]));

  const finish = () => {
    onApply(order);
    onClose();
  };
  const drag = useSheetDrag(finish);

  const move = (id: string, to: number) =>
    setOrder((o) => {
      const from = o.indexOf(id);
      if (from < 0 || from === to) return o;
      const n = [...o];
      n.splice(from, 1);
      n.splice(to, 0, id);
      return n;
    });

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '88%', backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: c.border, paddingTop: 12, paddingBottom: insets.bottom + 16 }}
      >
        <SheetGrab drag={drag} style={{ marginTop: -12, paddingTop: 12 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          <View style={{ paddingHorizontal: 20, paddingBottom: 14 }}>
            <Txt variant="label" color={accent}>
              REORDER
            </Txt>
          </View>
        </SheetGrab>
        <View style={{ height: order.length * PITCH, marginHorizontal: 20 }}>
          {order.map((id, i) => (
            <Row key={id} item={byId.get(id)!} index={i} count={order.length} onMove={move} />
          ))}
        </View>
        <Button label="DONE" onPress={drag.close} style={{ marginHorizontal: 20, marginTop: 14 }} />
      </SheetPanel>
    </View>
  );
}

function Row({ item, index, count, onMove }: { item: ReorderItem; index: number; count: number; onMove: (id: string, to: number) => void }) {
  const { c, accent } = useTheme();
  const ex = getExercise(item.exercise_id);
  const y = useSharedValue(index * PITCH);
  const idx = useSharedValue(index);
  const startTop = useSharedValue(0);
  const lifted = useSharedValue(0);

  // other rows glide to their new slot; the row in your hand follows the finger instead
  useEffect(() => {
    idx.set(index);
    if (lifted.value === 0) y.set(withSpring(index * PITCH, { damping: 24, stiffness: 320 }));
  }, [index, idx, y, lifted]);

  const pan = usePanGesture({
    activeOffsetY: [-4, 4],
    failOffsetX: [-40, 40],
    onActivate: () => {
      'worklet';
      lifted.set(withTiming(1, { duration: 120 }));
      startTop.set(idx.value * PITCH);
      scheduleOnRN(haptic.tap);
    },
    onUpdate: (e) => {
      'worklet';
      const top = Math.max(0, Math.min((count - 1) * PITCH, startTop.value + e.translationY));
      y.set(top);
      const target = Math.round(top / PITCH);
      if (target !== idx.value) {
        idx.set(target);
        scheduleOnRN(onMove, item.id, target);
        scheduleOnRN(haptic.light);
      }
    },
    onFinalize: () => {
      'worklet';
      lifted.set(withTiming(0, { duration: 140 }));
      y.set(withSpring(idx.value * PITCH, { damping: 24, stiffness: 320 }));
    },
  });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { scale: 1 + lifted.value * 0.03 }],
    zIndex: lifted.value > 0 ? 10 : 0,
    shadowOpacity: lifted.value * 0.45,
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            height: ROW_H,
            borderRadius: 14,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 10,
            shadowColor: '#000',
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
          },
          style,
        ]}
      >
        <ExerciseThumb ex={ex} size={40} />
        <Txt variant="title" numberOfLines={1} style={{ flex: 1 }}>
          {exName(ex)}
        </Txt>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: alpha(accent, 0.1), alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="reorder-three" size={22} color={accent} />
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
