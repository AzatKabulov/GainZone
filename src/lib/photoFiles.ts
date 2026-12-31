import { Directory, File, Paths } from 'expo-file-system';

/**
 * The pictures of the progress photos: files next to the app's data, one per row of `photos`.
 * The full address is built each time, because the phone moves the app's folder on updates.
 * (In a browser: photoFiles.web.ts.)
 */
const folder = () => new Directory(Paths.document, 'progress');
const file = (id: string) => new File(Paths.document, 'progress', `${id}.jpg`);

function ready() {
  const d = folder();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
}

/** Ids of all pictures on this phone. */
export async function listPhotoFiles(): Promise<string[]> {
  const d = folder();
  if (!d.exists) return [];
  return d.list().flatMap((f) => (f instanceof File && f.name.endsWith('.jpg') ? [f.name.slice(0, -4)] : []));
}

export const photoUri = (id: string): string | null => file(id).uri;

export async function savePhotoFile(id: string, from: string) {
  ready();
  await new File(from).copy(file(id));
  if (!file(id).exists) throw new Error('The photo could not be saved on this phone.');
}

export const readPhotoFile = (id: string): Promise<ArrayBuffer> => file(id).arrayBuffer();

export async function downloadPhotoFile(id: string, url: string) {
  ready();
  // to the side first, so a download that breaks off never looks like a finished picture
  const part = new File(Paths.cache, `${id}.part`);
  await File.downloadFileAsync(url, part, { idempotent: true });
  if (!part.size) throw new Error('Empty download');
  await part.move(file(id));
}

export async function deletePhotoFile(id: string) {
  const f = file(id);
  if (f.exists) f.delete();
}
