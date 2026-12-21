import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { DaySheet, YearGrid, daysTrained, useYears } from '@/components/YearCalendar';
import { Stat } from '@/components/kit';
import { Press } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { CALM } from '@/lib/motion';
import { goBack } from '@/lib/nav';
import { finishedWorkouts, fmtVolume, workoutTotals, workoutsByDay } from '@/lib/stats';
import { useData } from '@/store/data';
import { fonts, useTheme } from '@/theme';

const STRIP = 72;

/**
 * The whole year on one screen — twelve months, one square per day. Swipe sideways (or use the
 * arrows) to change the year, tap a day to see what you did.
 */
export default function YearScreen() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const workouts = useData((s) => s.workouts);
  const list = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const byDay = useMemo(() => workoutsByDay(list), [list]);
  const years = useYears(list);
  const [year, setYear] = useState(years[0]);
  const [day, setDay] = useState<string | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  const totals = useMemo(() => {
    let count = 0;
    let sets = 0;
    let volume = 0;
    for (const w of list) {
      if (new Date(w.started_at).getFullYear() !== year) continue;
      const t = workoutTotals(w.exercises);
      count++;
      sets += t.sets;
      volume += t.volume;
    }
    return { count, sets, volume };
  }, [list, year]);

  const newest = years[0];
  const oldest = years[years.length - 1];
  const x = useSharedValue(0);
  const go = (n: number) => {
    const next = year + n;
    if (next > newest || next < oldest) return;
    haptic.tap();
    setYear(next);
  };
  const canNext = year < newest;
  const canPrev = year > oldest;
  const swipe = usePanGesture({
    activeOffsetX: [-14, 14],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      'worklet';
      const ok = e.translationX > 0 ? canPrev : canNext;
      x.set(ok ? e.translationX : e.translationX / 5);
    },
    onDeactivate: (e) => {
      'worklet';
      const dir = e.translationX < -50 || e.velocityX < -500 ? 1 : e.translationX > 50 || e.velocityX > 500 ? -1 : 0;
      if (dir === 0 || (dir === 1 && !canNext) || (dir === -1 && !canPrev)) {
        x.set(withTiming(0, CALM));
        return;
      }
      x.set(
        withTiming(-dir * width * 0.5, { duration: 110, easing: Easing.in(Easing.quad) }, () => {
          scheduleOnRN(go, dir);
          x.set(dir * width * 0.5);
          x.set(withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) }));
        }),
      );
    },
  });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], opacity: interpolate(Math.abs(x.value), [0, width * 0.5], [1, 0.15]) }));

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, gap: 8 }}>
        <Press hitSlop={8} accessibilityLabel="Previous year" disabled={!canPrev} onPress={() => go(-1)} style={{ opacity: canPrev ? 1 : 0.25 }}>
          <Ionicons name="chevron-back" size={20} color={c.text} />
        </Press>
        <Text style={{ fontFamily: fonts.display, fontSize: 48, lineHeight: 52, color: c.text, letterSpacing: 0.5 }}>{year}</Text>
        <Press hitSlop={8} accessibilityLabel="Next year" disabled={!canNext} onPress={() => go(1)} style={{ opacity: canNext ? 1 : 0.25 }}>
          <Ionicons name="chevron-forward" size={20} color={c.text} />
        </Press>
        <View style={{ flex: 1 }} />
        <Text style={{ fontFamily: fonts.display, fontSize: 48, lineHeight: 52, color: accent, letterSpacing: 0.5 }}>{daysTrained(byDay, year)}</Text>
        <Press tapHaptic scaleTo={0.9} accessibilityLabel="Close" onPress={() => goBack()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, marginLeft: 8, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={20} color={c.text} />
        </Press>
      </View>
      <GestureDetector gesture={swipe}>
        <Animated.View
          onLayout={(e) => setBox({ w: Math.floor(e.nativeEvent.layout.width), h: Math.floor(e.nativeEvent.layout.height) })}
          style={[{ flex: 1, paddingHorizontal: 20, paddingBottom: insets.bottom + 18 }, slide]}
        >
          <YearGrid byDay={byDay} year={year} day={day} onDay={setDay} width={box.w - 40} height={box.h - insets.bottom - 18 - STRIP - 18} />
          <View style={{ height: STRIP, marginTop: 18, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.border }}>
            <Stat label="WORKOUTS" value={String(totals.count)} />
            <Stat label="SETS" value={totals.sets.toLocaleString('en-US')} />
            <Stat label="VOLUME" value={fmtVolume(totals.volume)} unit="KG" />
          </View>
        </Animated.View>
      </GestureDetector>
      <DaySheet day={day} byDay={byDay} onClose={() => setDay(null)} />
    </View>
  );
}
