import { Ionicons } from '@expo/vector-icons';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Plateau } from '@/lib/progress';
import { alpha, fonts, useTheme } from '@/theme';
import { Press } from './ui';

/** Amber: worth a look, nothing is wrong. */
export const AMBER = '#F59E0B';

/** "80 kg: no progress for 4 workouts" with something to try. With onApply the suggested weight can be used at once. */
export function PlateauCard({ p, onApply, style }: { p: Plateau; onApply?: () => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <Press
      disabled={!onApply}
      onPress={onApply}
      scaleTo={0.98}
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, backgroundColor: alpha(AMBER, 0.1), borderWidth: 1, borderColor: alpha(AMBER, 0.45) },
        style,
      ]}
    >
      <Ionicons name="pause-circle-outline" size={20} color={AMBER} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14.5, color: c.text }}>
          {p.level}: no progress for {p.workouts} workouts
        </Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: c.textDim, marginTop: 1 }}>{p.tip}</Text>
      </View>
      {onApply ? <Text style={{ fontFamily: fonts.display, fontSize: 16, letterSpacing: 1.2, color: AMBER, marginTop: 2 }}>APPLY</Text> : null}
    </Press>
  );
}
