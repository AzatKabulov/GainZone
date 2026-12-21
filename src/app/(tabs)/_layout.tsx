import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/TabBar';
import { WorkoutOverlay } from '@/components/WorkoutScreen';
import { useTheme } from '@/theme';

export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <>
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="train" />
        <Tabs.Screen name="library" />
        <Tabs.Screen name="profile" />
      </Tabs>
      <WorkoutOverlay />
    </>
  );
}
