import { Ionicons } from '@expo/vector-icons';
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type SharedValue, Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme';

const PILL_W = 68;

/**
 * Swipe a row left: it follows the finger and a rounded red button appears next to it. The row should
 * reach the edges of its card (so it slides out under them instead of being cut off); `padX` / `padY`
 * are the row's own paddings, which the button uses to line up with the visible part of the row.
 * `grow` is how far a highlight behind the row reaches past its fields: the button gets as tall as that.
 */
export function SwipeDelete({
  children,
  onDelete,
  padX = 16,
  padY = 0,
  radius = 16,
  grow = 0,
}: {
  children: ReactNode;
  onDelete: () => void;
  padX?: number;
  padY?: number;
  radius?: number;
  grow?: number;
}) {
  return (
    <Swipeable
      friction={1}
      rightThreshold={36}
      overshootRight={false}
      dragOffsetFromRight={-8}
      renderRightActions={(progress) => <Action progress={progress} onPress={onDelete} padX={padX} padY={padY} radius={radius} grow={grow} />}
      onSwipeableWillOpen={() => haptic.tap()}
    >
      {children}
    </Swipeable>
  );
}

function Action({ progress, onPress, padX, padY, radius, grow }: { progress: SharedValue<number>; onPress: () => void; padX: number; padY: number; radius: number; grow: number }) {
  const { c } = useTheme();
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5, 1], [0, 0.8, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.6, 1], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={{ width: PILL_W + padX, paddingRight: padX - grow, paddingVertical: padY - grow }}>
      <Animated.View style={[{ flex: 1 }, st]}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel="Delete set"
          style={({ pressed }) => ({ flex: 1, borderRadius: radius + grow, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="trash-outline" size={20} color="#fff" />
        </Pressable>
      </Animated.View>
    </View>
  );
}
