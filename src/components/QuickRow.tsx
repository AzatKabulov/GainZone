import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { fonts, useTheme } from '@/theme';
import { Press, type IconName } from './ui';

const LINKS: { label: string; hint: string; icon: IconName; href: Href }[] = [
  { label: 'MUSCLES', hint: '3D body with trained muscles', icon: 'body-outline', href: '/muscle-activity' },
  { label: 'STRETCH', hint: 'Stretching routines', icon: 'leaf-outline', href: '/stretch' },
  { label: 'BODY', hint: 'Weight and measurements', icon: 'resize-outline', href: '/body' },
  { label: 'PHOTOS', hint: 'Progress photos', icon: 'images-outline', href: '/photos' },
];

/** The four pages that are not about today's workout, one tap from the top of the dashboard. */
export function QuickRow() {
  const { c, accent } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
      {LINKS.map((l) => (
        <Press
          key={l.label}
          tapHaptic
          onPress={() => router.push(l.href)}
          accessibilityRole="button"
          accessibilityLabel={l.hint}
          style={{ flex: 1, height: 66, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', gap: 6 }}
        >
          <Ionicons name={l.icon} size={21} color={accent} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1.1, color: c.text }}>
            {l.label}
          </Text>
        </Press>
      ))}
    </View>
  );
}
