import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ProgressPhoto } from '@/store/data';
import { usePhotoUri } from '@/store/photos';
import { fonts, useTheme } from '@/theme';

/** A progress photo filling its box, or a cloud while the picture is not on this phone yet. */
export function PhotoView({ photo, style, children }: { photo: ProgressPhoto | undefined; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { c } = useTheme();
  const uri = usePhotoUri(photo?.id);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }, style]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} recyclingKey={photo?.id} /> : photo ? <Ionicons name="cloud-outline" size={22} color={c.textFaint} /> : null}
      {children}
    </View>
  );
}

/** White text on the picture's lower edge, readable on any photo. */
export function PhotoCaption({ title, sub }: { title: string; sub?: string }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 74 }} />
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 20, letterSpacing: 0.8, color: '#FFFFFF' }}>
          {title}
        </Text>
        {sub ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1.1, color: 'rgba(255,255,255,0.8)' }}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
