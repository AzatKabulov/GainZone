import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { RateWorkout } from '@/components/RateWorkout';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme';

/** Rate (or re-rate) a saved workout on the ring. */
export default function RateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <RateWorkout id={id} onClose={() => goBack()} />
    </View>
  );
}
