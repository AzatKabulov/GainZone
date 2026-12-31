import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';
import { currentUserId, useAuth } from './auth';
import { allTables, REMOTE, TABLES, useData, type TableName } from './data';
import { syncPhotos } from './photos';
import { useSettings } from './settings';

/**
 * Sync engine: push dirty local rows (upsert), then pull rows changed on the server
 * since the last cursor. Conflicts resolve by last-write-wins on `updated_at`,
 * enforced both here and by a trigger in the database.
 * If the network or the cloud tables are unavailable, nothing is lost: rows stay
 * "dirty" on the phone and go up on the next successful sync.
 */

type Status = 'idle' | 'syncing' | 'error' | 'offline' | 'setup';

export const useSync = create<{ status: Status; lastSyncedAt: string | null; error: string | null }>(
  () => ({ status: 'idle', lastSyncedAt: null, error: null }),
);

const PAGE = 1000;
let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function scheduleSync(delay = 1200) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  const userId = currentUserId();
  if (!userId || useData.getState().ownerId !== userId) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  useSync.setState({ status: 'syncing', error: null });
  try {
    const refused = await push(userId);
    await pull();
    void syncPhotos();
    if (refused) throw refused;
    useSync.setState({ status: 'idle', lastSyncedAt: new Date().toISOString() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const offline = /network|fetch|timed? ?out|offline/i.test(msg);
    const setup = /could not find the table|relation .* does not exist|PGRST205|42P01/i.test(msg);
    useSync.setState({ status: setup ? 'setup' : offline ? 'offline' : 'error', error: msg });
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync(300);
    }
  }
}

/** A bad value (22…), a broken constraint (23…) or a row that isn't ours (42501): one row is enough to fail a request. */
const isRowError = (e: { code?: string }) => /^(22|23|42501)/.test(e.code ?? '');
/** The table itself isn't in the database yet (its migration was not applied). */
const isNoTable = (e: { code?: string }) => e.code === 'PGRST205' || e.code === '42P01';
const asError = (e: { code?: string; message: string }) => new Error(`${e.code ?? ''} ${e.message}`);

/** Columns added after the first release: a database without the migration refuses them. */
const LATER: Partial<Record<TableName, string>> = { exercises: 'photo', metrics: 'size' };

/** Upload rows and mark what arrived as clean. */
async function send<T extends { id: string; updated_at: string }>(table: TableName, rows: T[]) {
  let sent = rows;
  let { error } = await supabase.from(REMOTE[table]).upsert(sent, { onConflict: 'id' });
  const later = LATER[table];
  if (error?.code === 'PGRST204' && later) {
    // The database has no such column yet: rows that use it wait on the phone, still dirty,
    // and everything else goes up instead of the whole sync failing.
    sent = sent.filter((r) => !(r as Record<string, unknown>)[later]);
    if (!sent.length) return null;
    const plain = sent.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== later)));
    ({ error } = await supabase.from(REMOTE[table]).upsert(plain, { onConflict: 'id' }));
  }
  if (!error) {
    useData.getState().markClean(
      table,
      sent.map((r) => ({ id: r.id, updated_at: r.updated_at })),
    );
  }
  return error;
}

/** Upload dirty rows. Returns the reason if the database refused some of them (those stay dirty). */
async function push(userId: string): Promise<Error | null> {
  const byTable: Partial<Record<TableName, string[]>> = {};
  for (const key of Object.keys(useData.getState().dirty)) {
    const [table, id] = key.split(':') as [TableName, string];
    (byTable[table] ??= []).push(id);
  }
  let refused: Error | null = null;
  for (const table of TABLES) {
    const ids = byTable[table];
    if (!ids?.length) continue;
    const s = useData.getState();
    const rows = ids
      .map((id) => s[table][id])
      .filter(Boolean)
      .map((r) => ({ ...r, user_id: userId }));
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const error = await send(table, chunk);
      if (!error) continue;
      if (isNoTable(error)) {
        // its rows wait on the phone, the other tables go on
        refused ??= asError(error);
        break;
      }
      if (!isRowError(error)) throw asError(error);
      // one at a time, so that the row at fault holds back only itself
      for (const row of chunk) {
        const e = await send(table, [row]);
        if (!e) continue;
        if (!isRowError(e)) throw asError(e);
        refused ??= asError(e);
      }
    }
  }
  return refused;
}

async function pull() {
  for (const table of TABLES) {
    for (let page = 0; page < 200; page++) {
      const cursor = useData.getState().cursors[table];
      let q = supabase
        .from(REMOTE[table])
        .select('*')
        .order('server_updated_at', { ascending: true })
        .limit(PAGE);
      if (cursor) q = q.gt('server_updated_at', cursor);
      const { data, error } = await q;
      if (error && isNoTable(error)) break;
      if (error) throw asError(error);
      if (!data?.length) break;
      useData.getState().mergeRemote(table, data);
      useData.getState().setCursor(table, String(data[data.length - 1].server_updated_at));
      if (data.length < PAGE) break;
    }
  }
}

/** Attach local data to the signed-in account (adopt guest data or reset for a different user). */
async function bindOwner() {
  const userId = currentUserId();
  const d = useData.getState();
  if (!userId || !d.hydrated) return;
  if (d.ownerId !== userId) {
    if (d.ownerId === null) d.adopt(userId);
    else {
      if (Object.keys(d.dirty).length) {
        // Another account's rows that never reached the cloud: park them, never drop them.
        try {
          await AsyncStorage.setItem(`gain-parked-${d.ownerId}`, JSON.stringify(allTables(d)));
        } catch {
          return; // couldn't park them: leave everything where it is
        }
      }
      useData.getState().resetFor(userId);
    }
    // Parked rows of this account (from an earlier sign-out with unsynced data) come back.
    const parked = await AsyncStorage.getItem(`gain-parked-${userId}`).catch(() => null);
    if (parked) {
      try {
        useData.getState().importAll(JSON.parse(parked));
        await AsyncStorage.removeItem(`gain-parked-${userId}`);
      } catch {
        // keep it for next time
      }
    }
  }
  scheduleSync(0);
}

let started = false;

/** Call once, after the data store has hydrated and auth is ready. */
export function startSync() {
  if (started) return;
  started = true;
  useAuth.subscribe((s, prev) => {
    if (s.session?.user.id !== prev.session?.user.id) void bindOwner();
  });
  useData.subscribe((s, prev) => {
    if (s.dirty !== prev.dirty && Object.keys(s.dirty).length) scheduleSync();
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active') scheduleSync(150);
  });
  setInterval(() => {
    if (AppState.currentState === 'active') scheduleSync(0);
  }, 3 * 60 * 1000);
  void bindOwner();
}

export async function signOut() {
  await syncNow().catch(() => {});
  const pending = Object.keys(useData.getState().dirty).length;
  await supabase.auth.signOut().catch(() => {});
  // Keep unsynced data on the phone; it will upload after signing back in.
  if (!pending) useData.getState().resetFor(null);
  useSettings.getState().set({ guest: false });
}
