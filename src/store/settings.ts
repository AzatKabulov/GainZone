import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AccentKey, ThemeMode } from '@/theme/tokens';
import { loadFailed } from './loadError';

interface SettingsState {
  mode: ThemeMode;
  accent: AccentKey;
  haptics: boolean;
  /** Display name. */
  name: string;
  /** User chose to use the app without an account (local only). */
  guest: boolean;
  /** Beep when the rest timer ends. */
  sound: boolean;
  /** Keep the screen on during a workout. */
  keepAwake: boolean;
  /** Fill set inputs with what you did last time. */
  prefill: boolean;
  /** Language of the exercise names (the rest of the app is English). */
  exLang: 'en' | 'ru';
  /** How long each stretch is held, seconds. */
  stretchHold: number;
  /** Default rest between sets, seconds. */
  defaultRest: number;
  /** Dashboard: section order (empty = default). New sections are appended automatically. */
  dashOrder: string[];
  /** Dashboard: hidden sections ("weekly") and tiles ("insights.weight"). */
  dashHidden: string[];
  /** Muscle groups shown on the dashboard. */
  dashMuscles: string[];
  hydrated: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'hydrated'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      mode: 'dark',
      accent: 'volt',
      haptics: true,
      name: '',
      guest: false,
      sound: true,
      keepAwake: true,
      prefill: true,
      exLang: 'en',
      stretchHold: 30,
      defaultRest: 120,
      dashOrder: [],
      dashHidden: [],
      dashMuscles: ['chest', 'back', 'biceps', 'triceps', 'shoulders', 'legs'],
      hydrated: false,
      set: (patch) => set(patch),
    }),
    {
      name: 'gain-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated, set, ...rest }) => rest,
      onRehydrateStorage: () => (_state, error) => {
        // never setState after a failed read: it would save the empty store over the real data
        if (error) loadFailed(error);
        else useSettings.setState({ hydrated: true });
      },
    },
  ),
);
