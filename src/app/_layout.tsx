import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';
import { Oswald_600SemiBold } from '@expo-google-fonts/oswald/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CrashScreen } from '@/components/CrashScreen';
import { FxHost } from '@/components/FxHost';
import { MenuHost } from '@/components/MenuHost';
import { WorkoutEngine } from '@/components/WorkoutEngine';
import { useActive } from '@/store/active';
import { startAuth, useAuth } from '@/store/auth';
import { useData } from '@/store/data';
import { useLoadError } from '@/store/loadError';
import { useSettings } from '@/store/settings';
import { startSync } from '@/store/sync';
import { useApplyAppearance, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';
startAuth();

/** Read again whatever could not be read from the phone. */
async function reload() {
  useLoadError.setState({ error: null });
  for (const store of [useData, useActive, useSettings]) if (!store.getState().hydrated) await store.persist.rehydrate();
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BebasNeue_400Regular,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
    Oswald_600SemiBold,
  });
  const dataReady = useData((s) => s.hydrated);
  const activeReady = useActive((s) => s.hydrated);
  const settingsReady = useSettings((s) => s.hydrated);
  const authReady = useAuth((s) => s.ready);
  const session = useAuth((s) => s.session);
  const guest = useSettings((s) => s.guest);
  const loadError = useLoadError((s) => s.error);
  const theme = useTheme();
  useApplyAppearance();

  const ready = (fontsLoaded || !!fontError) && dataReady && activeReady && settingsReady && authReady;

  useEffect(() => {
    if (dataReady && authReady) startSync();
  }, [dataReady, authReady]);

  useEffect(() => {
    if (ready || loadError) SplashScreen.hideAsync().catch(() => {});
  }, [ready, loadError]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.c.bg).catch(() => {});
  }, [theme.c.bg]);

  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.accent,
        background: theme.c.bg,
        card: theme.c.bg,
        text: theme.c.text,
        border: theme.c.border,
        notification: theme.accent,
      },
    };
  }, [theme]);

  if (loadError) {
    return <CrashScreen error={new Error(`Couldn't read the data saved on this phone, so nothing was changed. ${loadError}`)} retry={reload} />;
  }
  if (!ready) return null;

  const signedIn = !!session || guest;
  const sheet = { presentation: 'modal' as const, contentStyle: { backgroundColor: theme.c.bgElevated } };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.c.bg }}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.c.bg } }}>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="routine/[id]" options={sheet} />
            <Stack.Screen name="pick" options={sheet} />
            <Stack.Screen name="exercise/[id]" options={sheet} />
            <Stack.Screen name="exercise-new" options={sheet} />
            <Stack.Screen name="session/[id]" options={sheet} />
            <Stack.Screen name="stats" options={sheet} />
            <Stack.Screen name="history" options={sheet} />
            <Stack.Screen name="year" options={sheet} />
            <Stack.Screen name="metric" options={sheet} />
            <Stack.Screen name="body/index" options={sheet} />
            <Stack.Screen name="body/[key]" options={sheet} />
            <Stack.Screen name="photos/index" options={sheet} />
            <Stack.Screen name="photos/[day]" options={sheet} />
            {/* no swipe to close: the slider is dragged sideways and down as well */}
            <Stack.Screen name="photos/compare" options={{ ...sheet, gestureEnabled: false }} />
            <Stack.Screen name="stretch/index" options={sheet} />
            <Stack.Screen name="stretch/[id]" options={sheet} />
            <Stack.Screen name="stretch/play" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="habit/[kind]" options={sheet} />
            <Stack.Screen name="muscles" options={sheet} />
            <Stack.Screen name="muscle-activity" options={sheet} />
            <Stack.Screen name="muscle/[group]" options={sheet} />
            <Stack.Screen name="settings" options={sheet} />
            <Stack.Screen name="finish/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            {/* no swipe to close: turning the ring downwards would drag the screen away */}
            <Stack.Screen name="rate/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
          </Stack.Protected>
        </Stack>
        <WorkoutEngine />
        <MenuHost />
        <FxHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
