import { Image } from 'expo-image';
import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { EXERCISE_GIFS, PHOTO_DEMOS } from '@/data/exerciseGifs';
import { useTheme } from '@/theme';

/** Animated demo of the movement (GIF). Renders nothing when an exercise has none. */
export function ExerciseDemo({ id }: { id: string }) {
  const { c } = useTheme();
  const gif = EXERCISE_GIFS[id];
  if (!gif) return null;
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ aspectRatio: 1, maxHeight: 380, width: '100%', alignSelf: 'center', borderRadius: 22, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.border }}>
        <Image source={gif} style={{ flex: 1 }} contentFit="contain" autoplay />
      </View>
      <Txt variant="label" style={{ fontSize: 8.5, textAlign: 'center', marginTop: 8, color: c.textFaint }}>
        {PHOTO_DEMOS.has(id) ? 'FREE EXERCISE DB · PUBLIC DOMAIN' : '© GYM VISUAL · GYMVISUAL.COM'}
      </Txt>
    </View>
  );
}
