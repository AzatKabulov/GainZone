import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { TABLES, type useData } from '@/store/data';

type BackupTables = Parameters<ReturnType<typeof useData.getState>['importAll']>[0];

const NOT_A_BACKUP = 'This file is not a GainZone backup.';

/** The rows of a file made by “Export backup”. Throws when it is some other file. */
export function parseBackup(text: string): BackupTables {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (data?.app !== 'GainZone') throw new Error(NOT_A_BACKUP);
  const out: Record<string, unknown> = {};
  for (const table of TABLES) {
    const rows = Object.entries((data[table] ?? {}) as Record<string, { id?: unknown; updated_at?: unknown } | null>);
    out[table] = Object.fromEntries(rows.filter(([id, row]) => row?.id === id && typeof row.updated_at === 'string'));
  }
  return out as BackupTables;
}

/** Let the user choose a backup file. Returns its text, or null if nothing was chosen. */
export async function pickBackup(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json';
      input.onchange = () => resolve(input.files?.[0]?.text() ?? null);
      input.oncancel = () => resolve(null);
      input.click();
    });
  }
  const picked = await File.pickFileAsync({ mimeTypes: 'application/json' });
  return picked.canceled ? null : picked.result.text();
}
