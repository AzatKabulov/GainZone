import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { MuscleArt } from '@/data/muscleIcons';
import { ACCENTS, useTheme } from '@/theme';

/** A muscle picture with its highlight in the accent colour. */
export function MusclePicture({ art, style }: { art: MuscleArt; style?: StyleProp<ViewStyle> }) {
  const { accentKey } = useTheme();
  // The picture is near-black in both themes, so the highlight takes the dark theme's shade.
  const color = (ACCENTS[accentKey] ?? ACCENTS.ember).dark;
  return (
    <View style={style}>
      <Image source={art.base} style={StyleSheet.absoluteFill} contentFit="cover" />
      {art.tint ? <Image source={art.tint} tintColor={color} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
    </View>
  );
}
