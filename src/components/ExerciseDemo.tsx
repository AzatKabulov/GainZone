import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Press, Txt } from '@/components/ui';
import { EXERCISE_DEMOS } from '@/data/exerciseDemos';
import { EXERCISE_GIFS } from '@/data/exerciseGifs';
import { exIllustration } from '@/lib/exercise';
import { haptic } from '@/lib/haptics';
import { alpha, useTheme } from '@/theme';

const HOLD = 700;
const MOVE = 900;

type View_ = 'gif' | 'photo' | 'drawn';
const VIEW_LABEL: Record<View_, string> = { gif: 'ANIMATION', photo: 'PHOTO', drawn: 'DRAWN' };

/** Animated demo (GIF) when there is one, the start → end photos and the drawn illustration as other views. */
export function ExerciseDemo({ id }: { id: string }) {
  const { c, accent } = useTheme();
  const frames = EXERCISE_DEMOS[id];
  const drawn = exIllustration(id);
  const gif = EXERCISE_GIFS[id];
  const views = ([gif ? 'gif' : null, frames ? 'photo' : null, drawn ? 'drawn' : null].filter(Boolean)) as View_[];
  const [view, setView] = useState<View_>(views[0] ?? 'drawn');
  const [playing, setPlaying] = useState(true);
  const t = useSharedValue(0);

  useEffect(() => {
    if (!frames || view !== 'photo' || !playing) {
      cancelAnimation(t);
      return;
    }
    const ease = Easing.inOut(Easing.cubic);
    t.value = withRepeat(
      withSequence(
        withTiming(0, { duration: HOLD }),
        withTiming(1, { duration: MOVE, easing: ease }),
        withTiming(1, { duration: HOLD }),
        withTiming(0, { duration: MOVE, easing: ease }),
      ),
      -1,
    );
    return () => cancelAnimation(t);
  }, [frames, view, playing, t]);

  const endStyle = useAnimatedStyle(() => ({ opacity: t.value }));
  const barStyle = useAnimatedStyle(() => ({ width: `${t.value * 100}%` }));

  if (!views.length) return null;

  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ aspectRatio: 1, maxHeight: 380, width: '100%', alignSelf: 'center', borderRadius: 22, overflow: 'hidden', backgroundColor: view === 'drawn' ? '#F2EEE6' : view === 'gif' ? '#FFFFFF' : '#0B0B0C', borderWidth: 1, borderColor: c.border }}>
        {view === 'gif' && gif ? (
          <Image source={gif} style={{ flex: 1 }} contentFit="contain" autoplay />
        ) : view === 'photo' && frames ? (
          <Press onPress={() => { haptic.tap(); setPlaying((p) => !p); }} scaleTo={0.995} style={{ flex: 1 }}>
            <Image source={frames[0]} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
            <Animated.View style={[{ position: 'absolute', width: '100%', height: '100%' }, endStyle]}>
              <Image source={frames[1]} style={{ flex: 1 }} contentFit="cover" />
            </Animated.View>
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 70, backgroundColor: alpha('#000000', 0.45) }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: 14, right: 14, bottom: 14, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name={playing ? 'pause' : 'play'} size={14} color="#FFFFFF" />
                <View style={{ flex: 1 }} />
                <Txt variant="label" style={{ color: '#FFFFFF', fontSize: 9 }}>START → END</Txt>
              </View>
              <View style={{ height: 3, borderRadius: 2, backgroundColor: alpha('#FFFFFF', 0.25), overflow: 'hidden' }}>
                <Animated.View style={[{ height: 3, backgroundColor: accent }, barStyle]} />
              </View>
            </View>
          </Press>
        ) : drawn ? (
          <Image source={drawn} style={{ flex: 1 }} contentFit="contain" transition={150} />
        ) : null}
      </View>
      {views.length > 1 ? (
        <View style={{ flexDirection: 'row', alignSelf: 'center', marginTop: 10, padding: 3, borderRadius: 999, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}>
          {views.map((k) => (
            <Press key={k} onPress={() => { haptic.tap(); setView(k); }} scaleTo={0.95} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: view === k ? accent : 'transparent' }}>
              <Txt variant="label" style={{ fontSize: 10, color: view === k ? '#0A0A0B' : c.textDim }}>{VIEW_LABEL[k]}</Txt>
            </Press>
          ))}
        </View>
      ) : null}
      {view === 'gif' ? (
        <Txt variant="label" style={{ fontSize: 8.5, textAlign: 'center', marginTop: 8, color: c.textFaint }}>© GYM VISUAL · GYMVISUAL.COM</Txt>
      ) : null}
    </View>
  );
}
