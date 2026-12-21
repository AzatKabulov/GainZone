import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { pickPhoto, type PhotoSource } from '@/lib/photo';
import { fonts, useTheme } from '@/theme';
import { Press, Txt, type IconName } from './ui';

/** Add, change or remove the picture of your own exercise. `large` shows a chosen picture across the whole width. */
export function PhotoField({ value, onChange, large = false }: { value: string | null; onChange: (photo: string | null) => void; large?: boolean }) {
  const { c, accent } = useTheme();
  const [busy, setBusy] = useState(false);

  const pick = async (from: PhotoSource) => {
    if (busy) return;
    setBusy(true);
    const photo = await pickPhoto(from);
    setBusy(false);
    if (!photo) return;
    haptic.success();
    onChange(photo);
  };

  const row = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
      {large && value ? null : (
        <Press
          tapHaptic
          onPress={() => void pick('library')}
          accessibilityRole="button"
          accessibilityLabel={value ? 'Change picture' : 'Choose a picture'}
          style={{ width: 84, height: 84, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: value ? '#FFFFFF' : c.surface2, borderWidth: value ? 0 : 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }}
        >
          {value ? <Image source={{ uri: value }} style={{ width: 84, height: 84 }} contentFit="cover" transition={150} /> : null}
          {busy ? <ActivityIndicator color={accent} style={{ position: 'absolute' }} /> : value ? null : <Ionicons name="image-outline" size={26} color={c.textDim} />}
        </Press>
      )}
      <View style={{ flex: 1, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Txt variant="title" size={14.5} style={{ flex: 1 }}>
            {!value ? 'Add a picture' : large ? 'Change picture' : 'Picture added'}
          </Txt>
          {value ? (
            <Press tapHaptic hitSlop={12} onPress={() => onChange(null)} accessibilityRole="button">
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.danger }}>Remove</Text>
            </Press>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Source icon="images-outline" label="Photos" onPress={() => void pick('library')} />
          <Source icon="camera-outline" label="Camera" onPress={() => void pick('camera')} />
        </View>
      </View>
    </View>
  );
  if (!large || !value) return row;
  return (
    <View style={{ gap: 12 }}>
      <Image source={{ uri: value }} style={{ aspectRatio: 1, width: '100%', maxHeight: 380, alignSelf: 'center', borderRadius: 22, backgroundColor: '#FFFFFF', opacity: busy ? 0.5 : 1 }} contentFit="cover" transition={150} />
      {row}
    </View>
  );
}

function Source({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press
      tapHaptic
      onPress={onPress}
      accessibilityRole="button"
      style={{ flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}
    >
      <Ionicons name={icon} size={16} color={c.text} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text }}>{label}</Text>
    </Press>
  );
}
