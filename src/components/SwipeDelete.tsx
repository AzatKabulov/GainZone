import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type SharedValue, Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { fonts, useTheme } from '@/theme';

const ACTION_W = 88;

/**
 * Swipe a row left: a rounded red Delete button slides in next to it. `inset` = the row's own
 * vertical padding, so the button lines up with the visible part of the row.
 */
export function SwipeDelete({ children, onDelete, enabled = true, inset = 0, radius = 12 }: { children: ReactNode; onDelete: () => void; enabled?: boolean; inset?: number; radius?: number }) {
  const ref = useRef<SwipeableMethods>(null);
  const del = () => {
    haptic.warning();
    // close first: rows keyed by index get reused for the next item
    ref.current?.reset();
    onDelete();
  };
  return (
    <Swipeable
      ref={ref}
      enabled={enabled}
      friction={1}
      rightThreshold={40}
      overshootRight={false}
      dragOffsetFromRight={-8}
      renderRightActions={(progress) => <Action progress={progress} onPress={del} inset={inset} radius={radius} />}
      onSwipeableWillOpen={() => haptic.tap()}
    >
      {children}
    </Swipeable>
  );
}

function Action({ progress, onPress, inset, radius }: { progress: SharedValue<number>; onPress: () => void; inset: number; radius: number }) {
  const { c } = useTheme();
  const body = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35, 1], [0, 0.7, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.8, 1], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={{ width: ACTION_W, paddingLeft: 8, paddingVertical: inset }}>
      <Pressable onPress={onPress} style={{ flex: 1, backgroundColor: c.danger, borderRadius: radius, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ alignItems: 'center', gap: 2 }, body]}>
          <Ionicons name="trash" size={18} color="#fff" />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: '#fff' }}>Delete</Text>
        </Animated.View>
      </Pressable>
    </View>
  );
}
