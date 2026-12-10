import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseList } from '@/components/ExerciseList';
import { SheetHeader } from '@/components/kit';
import { IconBtn } from '@/components/ui';
import { useAllExercises } from '@/lib/exercise';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme';

/** The exercise library (it used to be a tab; the dashboard took its place in the tab bar). */
export default function LibraryScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const all = useAllExercises();
  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader
        kicker={`${all.length} EXERCISES`}
        title="LIBRARY"
        onClose={() => goBack()}
        right={<IconBtn icon="add" size={36} accentFill onPress={() => router.push('/exercise-new')} />}
      />
      <ExerciseList bottomPad={insets.bottom + 20} onPress={(ex) => router.push(`/exercise/${ex.id}`)} />
    </View>
  );
}
