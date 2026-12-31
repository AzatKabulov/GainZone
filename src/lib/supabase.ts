import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * The *ZONE family backend (shared with GrindZone: one account works in both apps).
 * GainZone keeps its data in its own `gain_*` tables.
 * The publishable key is designed to ship inside client apps: every table is protected
 * by Row Level Security, so a user can only ever read and write their own rows.
 * Override with EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY if you move projects.
 */
const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://qcsaphbfgmcnfpdcvsht.supabase.co';
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_BGpSEJtAc5F_QMWbE4ppCg_9-Z6jNt7';

const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: isServer ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: !isServer,
    detectSessionInUrl: false,
  },
});

/** A throwaway client that keeps nothing on the device: resetting a password must not touch the current login. */
export const temporaryClient = () =>
  createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: 'gain-password-reset', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

// Only refresh the session while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
