import { type ReactNode, useEffect } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { GLIDE } from '@/lib/motion';
import { useTheme } from '@/theme';

/**
 * Bottom sheets: they slide up, and you can drag them back down to close.
 *
 *   <SheetModal visible={…} onClose={onClose}>
 *     const drag = useSheetDrag(onClose);
 *     <Backdrop onPress={drag.close} drag={drag} />
 *     <SheetPanel drag={drag} style={…}>
 *       <SheetGrab drag={drag}>…title…</SheetGrab>
 *       …content (scrolling lists and wheels stay out of the grab zone)…
 *     </SheetPanel>
 *   </SheetModal>
 */
export interface SheetDrag {
  /** how far the sheet is pushed down from its resting place (px) */
  y: SharedValue<number>;
  gesture: ReturnType<typeof usePanGesture>;
  /** slide the sheet away, then close it */
  close: () => void;
}

export function useSheetDrag(onClose: () => void): SheetDrag {
  const { height } = useWindowDimensions();
  const gone = height + 60;
  const y = useSharedValue(height);

  // slide in
  useEffect(() => {
    y.set(withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }));
  }, [y]);

  const gesture = usePanGesture({
    // grabs after 4 px, down only; sideways drags are let through
    activeOffsetY: [-10000, 4],
    failOffsetX: [-30, 30],
    onUpdate: (e) => {
      'worklet';
      y.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (y.value > 70 || e.velocityY > 550) {
        // carry on with the speed of the finger
        const ms = Math.max(200, Math.min(300, ((gone - y.value) / Math.max(e.velocityY, 1)) * 1000));
        y.set(withTiming(gone, { duration: ms, easing: Easing.out(Easing.quad) }, () => scheduleOnRN(onClose)));
      } else {
        y.set(withSpring(0, GLIDE));
      }
    },
  });

  const close = () => {
    y.set(withTiming(gone, { duration: 280, easing: Easing.out(Easing.cubic) }, () => scheduleOnRN(onClose)));
  };

  return { y, gesture, close };
}

/** Modal host for a bottom sheet (gestures need their own root view inside a Modal). */
export function SheetModal({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>{children}</GestureHandlerRootView>
    </Modal>
  );
}

/** The sheet itself: follows the finger while it is dragged. */
export function SheetPanel({ drag, style, children }: { drag: SheetDrag; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const y = drag.y;
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** The part of a sheet you can grab to drag it down (grab bar + title). */
export function SheetGrab({ drag, style, children }: { drag: SheetDrag; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <GestureDetector gesture={drag.gesture}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}

/** Dimmed backdrop behind a bottom sheet: fades in and out together with the sheet. */
export function Backdrop({ onPress, drag }: { onPress: () => void; drag: SheetDrag }) {
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  const y = drag.y;
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, height * 0.55], [1, 0], Extrapolation.CLAMP) }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, fade]}>
      <Pressable style={{ flex: 1, backgroundColor: c.scrim }} onPress={onPress} />
    </Animated.View>
  );
}
