import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHeader, Stat } from '@/components/kit';
import { PhotoCaption, PhotoView } from '@/components/PhotoView';
import { Card, Chip, Empty, Press, Txt } from '@/components/ui';
import { diffDays } from '@/lib/date';
import { shortDate, signed } from '@/lib/measure';
import { goBack } from '@/lib/nav';
import { photosSorted, poseLabel, POSES, spanLabel, weightAround } from '@/lib/progressPhotos';
import { fmtKg } from '@/lib/stats';
import { useData, type Pose, type ProgressPhoto } from '@/store/data';
import { loadPhotoFiles } from '@/store/photos';
import { fonts, useTheme } from '@/theme';

type Side = 'from' | 'to';

/** Two photos of the same pose: one over the other with a slider, or next to each other. */
export default function CompareScreen() {
  const params = useLocalSearchParams<{ pose?: Pose; from?: string; to?: string }>();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const photos = useData((s) => s.photos);
  const metrics = useData((s) => s.metrics);
  const [pose, setPose] = useState<Pose>(params.pose ?? 'front');
  const [chosen, setChosen] = useState<Partial<Record<Side, string>>>({ from: params.from, to: params.to });
  const [side, setSide] = useState<Side>('from');
  const [split, setSplit] = useState(false);
  useEffect(() => void loadPhotoFiles(), []);

  const list = useMemo(() => photosSorted(photos, pose), [photos, pose]);
  let from = list.find((p) => p.id === chosen.from) ?? list[0];
  let to = list.find((p) => p.id === chosen.to) ?? list[list.length - 1];
  // the older one is always "before", whatever was tapped first
  if (from && to && from.date > to.date) [from, to] = [to, from];
  const days = from && to ? diffDays(from.date, to.date) : 0;
  const wa = from ? weightAround(metrics, from.date) : null;
  const wb = to ? weightAround(metrics, to.date) : null;

  // as large as fits above the strip, in the shape of a phone photo
  const w = Math.min(winW - 40, 520, (winH * 0.56 * 3) / 4);
  const h = (w * 4) / 3;

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={days ? spanLabel(days) : 'PROGRESS PHOTOS'} title="BEFORE / AFTER" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {POSES.map((p) => (
            <Chip key={p.id} label={p.label} active={p.id === pose} onPress={() => setPose(p.id)} />
          ))}
          <View style={{ flex: 1 }} />
          <Chip label={split ? 'SLIDER' : 'SPLIT'} icon={split ? 'swap-horizontal' : 'albums-outline'} onPress={() => setSplit((v) => !v)} />
        </View>
        {from && to && from.id !== to.id ? (
          <>
            {split ? (
              <View style={{ flexDirection: 'row', gap: 3, borderRadius: 22, overflow: 'hidden' }}>
                <PhotoView photo={from} style={{ flex: 1, aspectRatio: 0.62 }}>
                  <PhotoCaption title="BEFORE" sub={dateOf(from)} />
                </PhotoView>
                <PhotoView photo={to} style={{ flex: 1, aspectRatio: 0.62 }}>
                  <PhotoCaption title="AFTER" sub={dateOf(to)} />
                </PhotoView>
              </View>
            ) : (
              <Slider key={`${w}`} from={from} to={to} w={w} h={h} />
            )}

            <Card style={{ marginTop: 14, flexDirection: 'row' }}>
              <Stat label="TIME" value={String(spanLabel(days).split(' ')[0])} unit={spanLabel(days).split(' ')[1]} />
              <Stat label="WEIGHT" value={wa && wb ? `${fmtKg(wa)} → ${fmtKg(wb)}` : '—'} />
              <Stat label="CHANGE" value={wa && wb ? signed(Math.round((wb - wa) * 10) / 10) : '—'} unit={wa && wb ? 'KG' : undefined} />
            </Card>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              {(['from', 'to'] as Side[]).map((s) => {
                const p = s === 'from' ? from : to;
                const on = side === s;
                return (
                  <Press key={s} tapHaptic scaleTo={0.97} onPress={() => setSide(s)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? accent : c.border, backgroundColor: c.surface }}>
                    <Txt variant="label" color={on ? accent : c.textDim}>
                      {s === 'from' ? 'BEFORE' : 'AFTER'}
                    </Txt>
                    <Text style={{ fontFamily: fonts.display, fontSize: 20, letterSpacing: 0.6, color: c.text, marginTop: 2 }}>{dateOf(p)}</Text>
                  </Press>
                );
              })}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {list.map((p) => {
                const on = p.id === (side === 'from' ? from.id : to.id);
                return (
                  <Press
                    key={p.id}
                    tapHaptic
                    scaleTo={0.95}
                    // the other side stays what it is now
                    onPress={() => setChosen(side === 'from' ? { from: p.id, to: to.id } : { from: from.id, to: p.id })}
                    accessibilityLabel={dateOf(p)}
                  >
                    <PhotoView photo={p} style={{ width: 66, height: 88, borderRadius: 12, borderWidth: on ? 2.5 : 0, borderColor: accent }} />
                    <Txt variant="label" style={{ fontSize: 8.5, letterSpacing: 0.8, textAlign: 'center', marginTop: 4 }} color={on ? c.text : c.textDim}>
                      {shortDate(p.date)}
                    </Txt>
                  </Press>
                );
              })}
            </ScrollView>
          </>
        ) : (
          <Empty icon="git-compare-outline" title="TWO PHOTOS NEEDED" text={`Add two photos of the pose “${poseLabel(pose).toLowerCase()}” on different days to compare them.`} />
        )}
      </ScrollView>
    </View>
  );
}

const dateOf = (p: ProgressPhoto) => `${shortDate(p.date)} ${p.date.slice(0, 4)}`;

function Slider({ from, to, w, h }: { from: ProgressPhoto; to: ProgressPhoto; w: number; h: number }) {
  const { accent, onAccent } = useTheme();
  const x = useSharedValue(w / 2);
  const start = useSharedValue(w / 2);
  const pan = usePanGesture({
    // sideways moves the line, up and down still scrolls the page
    activeOffsetX: [-4, 4],
    failOffsetY: [-14, 14],
    onBegin: () => {
      'worklet';
      start.set(x.get());
    },
    onUpdate: (e) => {
      'worklet';
      x.set(Math.max(0, Math.min(w, start.get() + e.translationX)));
    },
  });
  const clip = useAnimatedStyle(() => ({ width: x.value }));
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <GestureDetector gesture={pan}>
      <View
        accessibilityLabel="Before and after, slide to compare"
        style={{ width: w, height: h, borderRadius: 24, overflow: 'hidden', alignSelf: 'center' }}
      >
        <PhotoView photo={to} style={StyleSheet.absoluteFill} />
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' }, clip]}>
          <PhotoView photo={from} style={{ width: w, height: h }} />
        </Animated.View>
        <Corner label="BEFORE" style={{ left: 10 }} />
        <Corner label="AFTER" style={{ right: 10 }} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -22, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' }, line]}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, width: 2.5, backgroundColor: accent }} />
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="code-outline" size={20} color={onAccent} />
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Corner({ label, style }: { label: string; style: { left?: number; right?: number } }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 10, paddingHorizontal: 9, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', ...style }}>
      <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1.2, color: '#FFFFFF' }}>{label}</Text>
    </View>
  );
}
