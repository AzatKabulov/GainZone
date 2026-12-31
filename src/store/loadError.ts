import { create } from 'zustand';

/**
 * Set when a store couldn't be read from the phone. Saving a store writes it over what is on disk, so the
 * app stops on an error screen instead of starting empty. Not persisted.
 */
export const useLoadError = create<{ error: string | null }>(() => ({ error: null }));

export const loadFailed = (e: unknown) => useLoadError.setState({ error: e instanceof Error ? e.message : String(e) });
