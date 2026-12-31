import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { dateKey, parseKey, todayKey } from '@/lib/date';
import { useFx } from '@/store/fx';

/** Side of a saved picture, px. Small enough to live in the exercise's own row, so it syncs and is in every backup. */
const SIDE = 480;

export type PhotoSource = 'library' | 'camera';

async function cameraAllowed(from: PhotoSource): Promise<boolean> {
  if (from === 'library') return true;
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) useFx.getState().info('NO CAMERA ACCESS', 'Turn the camera on for this app in your phone’s Settings.');
  return granted;
}

/** Let the user choose or take a picture. Returns a small square as a data URI, or null if nothing was chosen. */
export async function pickPhoto(from: PhotoSource): Promise<string | null> {
  try {
    if (!(await cameraAllowed(from))) return null;
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets.length) return null;
    return await toSmallSquare(res.assets[0].uri);
  } catch (e) {
    useFx.getState().info('PICTURE NOT ADDED', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** A progress photo as it was chosen: the whole frame, and the day it was taken when the picture knows it. */
export async function pickProgressPhoto(from: PhotoSource): Promise<{ uri: string; takenOn: string | null } | null> {
  try {
    if (!(await cameraAllowed(from))) return null;
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: from === 'library' };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets.length) return null;
    const { uri, exif } = res.assets[0];
    return { uri, takenOn: exifDay(exif?.DateTimeOriginal ?? exif?.['{Exif}']?.DateTimeOriginal) };
  } catch (e) {
    useFx.getState().info('PHOTO NOT ADDED', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** "2026:11:24 08:12:03" → "2026-11-24" (null when it is missing or not a real past day) */
export function exifDay(v: unknown): string | null {
  const m = typeof v === 'string' ? v.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/) : null;
  if (!m) return null;
  const key = `${m[1]}-${m[2]}-${m[3]}`;
  return dateKey(parseKey(key)) === key && key >= '2000-01-01' && key <= todayKey() ? key : null;
}

/** Longest side of a progress photo, px: sharp on the whole screen, about 300 KB. */
const LONG = 1600;

/** The picture as it is kept: upright, smaller, and without the place and camera details of the original. */
export async function shrinkPhoto(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const ctx = ImageManipulator.manipulate(full);
  if (Math.max(full.width, full.height) > LONG) ctx.resize(full.height >= full.width ? { height: LONG } : { width: LONG });
  const small = await ctx.renderAsync();
  return small.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
}

async function toSmallSquare(uri: string): Promise<string> {
  // the rendered image has the real size, with the photo's rotation applied
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(full.width, full.height);
  const ctx = ImageManipulator.manipulate(full);
  if (full.width !== full.height) ctx.crop({ originX: Math.floor((full.width - side) / 2), originY: Math.floor((full.height - side) / 2), width: side, height: side });
  if (side > SIDE) ctx.resize({ width: SIDE, height: SIDE });
  const small = await ctx.renderAsync();
  const { base64 } = await small.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.WEBP });
  if (!base64) throw new Error('The picture could not be read.');
  return `data:image/webp;base64,${base64}`;
}
