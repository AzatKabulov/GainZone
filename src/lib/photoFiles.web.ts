/** Progress photos in a browser: kept in IndexedDB instead of files (see photoFiles.ts). */
const urls = new Map<string, string>();

function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('gain-photos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = work(open.result.transaction('files', mode).objectStore('files'));
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        resolve(req.result);
        open.result.close();
      };
    };
  });
}

const show = (id: string, blob: Blob) => urls.set(id, URL.createObjectURL(blob));

export async function listPhotoFiles(): Promise<string[]> {
  const ids = (await run('readonly', (s) => s.getAllKeys())) as string[];
  for (const id of ids) if (!urls.has(id)) show(id, (await run('readonly', (s) => s.get(id))) as Blob);
  return ids;
}

export const photoUri = (id: string): string | null => urls.get(id) ?? null;

export async function savePhotoFile(id: string, from: string) {
  const blob = await (await fetch(from)).blob();
  await run('readwrite', (s) => s.put(blob, id));
  show(id, blob);
}

export const readPhotoFile = async (id: string): Promise<ArrayBuffer> => ((await run('readonly', (s) => s.get(id))) as Blob).arrayBuffer();

export async function downloadPhotoFile(id: string, url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  await run('readwrite', (s) => s.put(blob, id));
  show(id, blob);
}

export async function deletePhotoFile(id: string) {
  await run('readwrite', (s) => s.delete(id));
  const url = urls.get(id);
  if (url) URL.revokeObjectURL(url);
  urls.delete(id);
}
