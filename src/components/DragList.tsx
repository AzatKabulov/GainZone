import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/lib/haptics';
import { CALM } from '@/lib/motion';

/** Wraps the part of a row you drag it by. */
export type Grip = (handle: ReactElement) => ReactNode;

/**
 * A scrolling list you put in order by dragging. Rows may have different heights: each one is
 * measured and placed under the ones before it. `onOrder` is called every time a row passes another.
 */
export function DragList({
  ids,
  gap = 10,
  onOrder,
  renderRow,
  contentStyle,
}: {
  ids: string[];
  gap?: number;
  onOrder: (ids: string[]) => void;
  renderRow: (id: string, grip: Grip, held: boolean) => ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [held, setHeld] = useState<string | null>(null);
  // Rows keep the render order they opened with and only their `top` changes: if React moved the
  // held row in the view tree, the system would cancel the touch after the first place it passes.
  const [first] = useState(ids);
  const rows = [...first.filter((id) => ids.includes(id)), ...ids.filter((id) => !first.includes(id))];
  const measured = ids.every((id) => heights[id]);
  const heightOf = (id: string) => heights[id] ?? 72;
  const tops: Record<string, number> = {};
  let total = 0;
  for (const id of ids) {
    tops[id] = total;
    total += heightOf(id) + gap;
  }

  /** The dragged row's top edge is at `top`: put it after every other row whose middle it has passed. */
  const place = (id: string, top: number) => {
    const others = ids.filter((x) => x !== id);
    let at = 0;
    let y = 0;
    while (at < others.length && top > y + heightOf(others[at]) / 2) {
      y += heightOf(others[at]) + gap;
      at++;
    }
    const next = [...others.slice(0, at), id, ...others.slice(at)];
    if (next.join() === ids.join()) return;
    haptic.tap();
    onOrder(next);
  };

  return (
    <ScrollView scrollEnabled={!held} contentContainerStyle={contentStyle} showsVerticalScrollIndicator={false}>
      <View style={{ height: Math.max(0, total - gap) }}>
        {rows.map((id) => (
          <Movable
            key={id}
            top={tops[id]}
            measured={measured}
            held={held === id}
            onHeight={(h) => setHeights((x) => (x[id] === h ? x : { ...x, [id]: h }))}
            onHold={() => {
              haptic.light();
              setHeld(id);
            }}
            onMove={(top) => place(id, top)}
            onDrop={() => setHeld(null)}
          >
            {(grip) => renderRow(id, grip, held === id)}
          </Movable>
        ))}
      </View>
    </ScrollView>
  );
}

/** A row at `top` that glides there when the order changes, and follows the finger while it is dragged by its grip. */
function Movable({
  top,
  measured,
  held,
  onHeight,
  onHold,
  onMove,
  onDrop,
  children,
}: {
  top: number;
  measured: boolean;
  held: boolean;
  onHeight: (h: number) => void;
  onHold: () => void;
  onMove: (top: number) => void;
  onDrop: () => void;
  children: (grip: Grip) => ReactNode;
}) {
  const y = useSharedValue(top);
  const start = useSharedValue(0);
  const inHand = useSharedValue(false);
  const lift = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (inHand.get()) return;
    // the first placement (once every row is measured) happens at once, later ones glide
    y.set(placed.current ? withTiming(top, CALM) : top);
    if (measured) placed.current = true;
  }, [top, measured, y, inHand]);

  const settle = () => {
    y.set(withTiming(top, CALM));
    onDrop();
  };

  const pan = usePanGesture({
    activeOffsetY: [-3, 3],
    onActivate: () => {
      'worklet';
      inHand.set(true);
      start.set(y.value);
      lift.set(withTiming(1, CALM));
      scheduleOnRN(onHold);
    },
    onUpdate: (e) => {
      'worklet';
      const to = start.value + e.translationY;
      y.set(to);
      scheduleOnRN(onMove, to);
    },
    onDeactivate: () => {
      'worklet';
      inHand.set(false);
      lift.set(withTiming(0, CALM));
      scheduleOnRN(settle);
    },
  });

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scale: 1 + lift.value * 0.02 }], shadowOpacity: lift.value * 0.5 }));

  return (
    <Animated.View
      onLayout={(e) => onHeight(Math.round(e.nativeEvent.layout.height))}
      style={[{ position: 'absolute', left: 0, right: 0, zIndex: held ? 10 : 0, shadowColor: '#000', shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }, style]}
    >
      {children((handle) => (
        <GestureDetector gesture={pan}>{handle}</GestureDetector>
      ))}
    </Animated.View>
  );
}
