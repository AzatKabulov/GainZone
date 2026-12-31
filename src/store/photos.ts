import { create } from 'zustand';

import { supabase } from '@/lib/supabase';
import { shrinkPhoto } from '@/lib/photo';
import { deletePhotoFile, downloadPhotoFile, listPhotoFiles, photoUri, readPhotoFile, savePhotoFile } from '@/lib/photoFiles';
import { currentUserId } from './auth';
import { useData, uuid, type Pose, type ProgressPhoto } from './data';

/**
 * Progress photos. The rows sync like everything else; the pictures are files that go to a private
 * bucket (<user id>/<photo id>.jpg) and come back on another phone. A picture is saved on the phone
 * first and its row is made after, so there is never a row without a picture because of a crash.
 */

const BUCKET = 'gain-photos';

/** Which pictures are on this phone. */
export const usePhotoFiles = create<{ here: Record<string, true>; loaded: boolean }>(() => ({ here: {}, loaded: false }));

const mark = (id: string, on: boolean) =>
  usePhotoFiles.setState((s) => {
    const { [id]: _, ...rest } = s.here;
    return { here: on ? { ...rest, [id]: true } : rest };
  });

let loading: Promise<void> | null = null;

/** Look once what is there. Safe to call from every screen that shows photos. */
export function loadPhotoFiles(): Promise<void> {
  loading ??= listPhotoFiles()
    .then((ids) => usePhotoFiles.setState({ here: Object.fromEntries(ids.map((id) => [id, true as const])), loaded: true }))
    .catch(() => {
      loading = null; // try again next time
    });
  return loading;
}

/** Address of the picture, or null while it is not on this phone (yet). */
export function usePhotoUri(id: string | undefined): string | null {
  const here = usePhotoFiles((s) => !!id && !!s.here[id]);
  return here && id ? photoUri(id) : null;
}

const at = (date: string, pose: Pose) => Object.values(useData.getState().photos).filter((p) => !p.deleted && p.date === date && p.pose === pose);

/** Keep a chosen picture for a day and pose. It takes the place of the one that was there. */
export async function addPhoto(uri: string, date: string, pose: Pose): Promise<ProgressPhoto> {
  await loadPhotoFiles();
  const small = await shrinkPhoto(uri);
  const id = uuid();
  await savePhotoFile(id, small.uri);
  mark(id, true);
  const old = at(date, pose);
  const row = useData.getState().create('photos', { date, pose, w: small.width, h: small.height }, id);
  for (const p of old) await removePhoto(p.id);
  return row;
}

/** For good: the picture leaves this phone now and the cloud with the next sync. */
export async function removePhoto(id: string) {
  useData.getState().remove('photos', id);
  mark(id, false);
  await deletePhotoFile(id).catch(() => {});
}

let running = false;

/** After the rows have synced: send new pictures, fetch missing ones, take deleted ones out of the cloud. */
export async function syncPhotos() {
  const uid = currentUserId();
  if (!uid || running) return;
  running = true;
  try {
    await loadPhotoFiles();
    if (!usePhotoFiles.getState().loaded) return;
    const bucket = supabase.storage.from(BUCKET);
    for (const { id } of Object.values(useData.getState().photos)) {
      // the account can change while a picture is on its way
      if (currentUserId() !== uid || useData.getState().ownerId !== uid) return;
      const p = useData.getState().photos[id];
      if (!p) continue;
      const here = !!usePhotoFiles.getState().here[id];
      const inCloud = !!p.path?.startsWith(`${uid}/`);
      if (p.deleted) {
        if (here) {
          // deleted on another phone
          mark(id, false);
          await deletePhotoFile(id);
        }
        if (inCloud && !(await bucket.remove([p.path!])).error) useData.getState().patch('photos', id, { path: null });
      } else if (here && !inCloud) {
        const path = `${uid}/${id}.jpg`;
        const { error } = await bucket.upload(path, await readPhotoFile(id), { contentType: 'image/jpeg', upsert: true });
        if (error) return; // no bucket yet or no connection: the picture stays here and is tried again
        useData.getState().patch('photos', id, { path });
      } else if (!here && inCloud) {
        const { data } = await bucket.createSignedUrl(p.path!, 600);
        if (!data) continue;
        await downloadPhotoFile(id, data.signedUrl);
        mark(id, true);
      }
    }
  } catch {
    // no connection: the next sync carries on
  } finally {
    running = false;
  }
}
