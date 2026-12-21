import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { useFx } from '@/store/fx';

/** Side of a saved picture, px. Small enough to live in the exercise's own row, so it syncs and is in every backup. */
const SIDE = 480;

export type PhotoSource = 'library' | 'camera';

/** Let the user choose or take a picture. Returns a small square as a data URI, or null if nothing was chosen. */
export async function pickPhoto(from: PhotoSource): Promise<string | null> {
  try {
    if (from === 'camera') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        useFx.getState().info('NO CAMERA ACCESS', 'Turn the camera on for this app in your phone’s Settings.');
        return null;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets.length) return null;
    return await toSmallSquare(res.assets[0].uri);
  } catch (e) {
    useFx.getState().info('PICTURE NOT ADDED', e instanceof Error ? e.message : String(e));
    return null;
  }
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
