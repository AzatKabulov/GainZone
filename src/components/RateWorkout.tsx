import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dateKey, relativeLabel } from '@/lib/date';
import { verdict } from '@/lib/dial';
import { haptic } from '@/lib/haptics';
import { useData, type Workout } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';
import { Dial } from './Dial';
import { Display } from './Display';
import { MiniRing } from './MiniRing';
import { Button, Card, IconBtn, Press, Txt } from './ui';

/**
 * "How was the workout?" full screen: turn the ring to say how well it went, 0–100.
 * The rating is saved the moment you let go; the button only closes.
 */
export function RateWorkout({ id, onClose }: { id: string; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const w = useData((s) => s.workouts[id]);
  // The dial takes whatever room is left between the title and the buttons.
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);
  const dial = room ? Math.max(200, Math.min(room.w - 40, room.h - 24, 340)) : 0;

  if (!w) return null;
  const value = w.score ?? null;
  const rate = (v: number) => useData.getState().patch('workouts', id, { score: v });
  const nudge = (n: number) => {
    haptic.tap();
    rate(Math.max(0, Math.min(100, (value ?? (n > 0 ? 0 : 1)) + n)));
  };

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(180)}
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Txt variant="label" numberOfLines={1}>
          {relativeLabel(dateKey(new Date(w.started_at)))} · {w.name.toUpperCase()}
        </Txt>
        <Txt variant="display" style={{ marginTop: 8 }}>
          HOW WAS THE WORKOUT?
        </Txt>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => setRoom({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {dial ? <Dial size={dial} value={value} onCommit={rate} /> : null}
      </View>

      {/* fine tuning */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
        <IconBtn icon="remove" size={46} accessibilityLabel="One percent less" onPress={() => nudge(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          {value !== null ? (
            <Button
              label="CLEAR"
              variant="ghost"
              small
              icon="close"
              onPress={() => {
                useData.getState().patch('workouts', id, { score: null });
                haptic.warning();
              }}
            />
          ) : (
            <Txt variant="small" color={c.textDim} style={{ textAlign: 'center' }}>
              Turn the ring to rate it
            </Txt>
          )}
        </View>
        <IconBtn icon="add" size={46} accessibilityLabel="One percent more" onPress={() => nudge(1)} />
      </View>

      <Button label={value === null ? 'SKIP' : 'DONE'} variant={value === null ? 'outline' : 'primary'} onPress={onClose} style={{ marginHorizontal: 20, marginTop: 18 }} />
    </Animated.View>
  );
}

/** A workout's rating as a small ring with the number; tap to set or change it. */
export function ScoreCard({ w, onPress }: { w: Workout; onPress: () => void }) {
  const { c, accent } = useTheme();
  const value = w.score ?? null;
  return (
    <Press
      tapHaptic
      scaleTo={0.985}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value === null ? 'Rate this workout' : `Workout rated ${value} percent. Change`}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <MiniRing value={value} size={62} stroke={7} color={accent} track={value === null ? c.borderStrong : c.surface3} dashedTrack={value === null} halo={alpha(accent, 0.1)}>
          {value === null ? (
            <Ionicons name="add" size={24} color={accent} />
          ) : (
            <Display size={21} color={c.text} tracking={0}>{`${value}%`}</Display>
          )}
        </MiniRing>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt variant="label">HOW WAS THE WORKOUT?</Txt>
          <Text style={{ fontFamily: fonts.mono, fontSize: 13, letterSpacing: 1.6, color: value === null ? c.textDim : accent }}>
            {value === null ? 'TAP TO RATE' : verdict(value)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
      </Card>
    </Press>
  );
}
