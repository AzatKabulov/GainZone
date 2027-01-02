/**
 * The moving models of the stretches, made by scripts/stretch. Each is a sheet of frames from the starting position to the
 * stretch, in two layers: the grey picture, and its highlight as a white layer that takes the accent colour.
 * Sizes are in cells of 16 pixels.
 */
export interface StretchArt {
  /** one frame */
  w: number;
  h: number;
  /** how many frames there are, and how many stand in a row */
  n: number;
  cols: number;
  /** the part of a frame the highlight's sheet covers: x, y, width, height */
  box: [number, number, number, number];
  boxCols: number;
  /** the part of the last frame that is not empty */
  seen: [number, number, number, number];
  base: number;
  tint: number;
  /** the last frame by itself, sharper */
  still: number;
  stillTint: number;
}

export const STRETCH_ART: Record<string, StretchArt> = {
  cat_cow: { w: 46, h: 25, n: 32, cols: 4, box: [8, 0, 17, 8], boxCols: 4, seen: [0, 1, 46, 24], base: require('../../assets/stretch/cat_cow.webp'), tint: require('../../assets/stretch/cat_cow-tint.webp'), still: require('../../assets/stretch/cat_cow-still.webp'), stillTint: require('../../assets/stretch/cat_cow-still-tint.webp') },
  worlds_greatest: { w: 37, h: 32, n: 44, cols: 6, box: [7, 14, 16, 10], boxCols: 4, seen: [2, 0, 35, 32], base: require('../../assets/stretch/worlds_greatest.webp'), tint: require('../../assets/stretch/worlds_greatest-tint.webp'), still: require('../../assets/stretch/worlds_greatest-still.webp'), stillTint: require('../../assets/stretch/worlds_greatest-still-tint.webp') },
  curl_up: { w: 50, h: 23, n: 24, cols: 3, box: [27, 4, 6, 4], boxCols: 4, seen: [0, 0, 50, 23], base: require('../../assets/stretch/curl_up.webp'), tint: require('../../assets/stretch/curl_up-tint.webp'), still: require('../../assets/stretch/curl_up-still.webp'), stillTint: require('../../assets/stretch/curl_up-still-tint.webp') },
  side_plank: { w: 47, h: 25, n: 26, cols: 3, box: [23, 4, 8, 13], boxCols: 13, seen: [0, 0, 47, 25], base: require('../../assets/stretch/side_plank.webp'), tint: require('../../assets/stretch/side_plank-tint.webp'), still: require('../../assets/stretch/side_plank-still.webp'), stillTint: require('../../assets/stretch/side_plank-still-tint.webp') },
  bird_dog: { w: 54, h: 22, n: 36, cols: 4, box: [16, 0, 21, 9], boxCols: 4, seen: [0, 0, 54, 22], base: require('../../assets/stretch/bird_dog.webp'), tint: require('../../assets/stretch/bird_dog-tint.webp'), still: require('../../assets/stretch/bird_dog-still.webp'), stillTint: require('../../assets/stretch/bird_dog-still-tint.webp') },
  knee_wall: { w: 28, h: 42, n: 28, cols: 7, box: [6, 27, 7, 7], boxCols: 4, seen: [0, 2, 28, 40], base: require('../../assets/stretch/knee_wall.webp'), tint: require('../../assets/stretch/knee_wall-tint.webp'), still: require('../../assets/stretch/knee_wall-still.webp'), stillTint: require('../../assets/stretch/knee_wall-still-tint.webp') },
  deep_squat: { w: 31, h: 39, n: 32, cols: 8, box: [9, 16, 13, 13], boxCols: 4, seen: [0, 10, 31, 29], base: require('../../assets/stretch/deep_squat.webp'), tint: require('../../assets/stretch/deep_squat-tint.webp'), still: require('../../assets/stretch/deep_squat-still.webp'), stillTint: require('../../assets/stretch/deep_squat-still-tint.webp') },
  hamstring_towel: { w: 42, h: 28, n: 32, cols: 4, box: [18, 11, 6, 8], boxCols: 8, seen: [0, 0, 42, 28], base: require('../../assets/stretch/hamstring_towel.webp'), tint: require('../../assets/stretch/hamstring_towel-tint.webp'), still: require('../../assets/stretch/hamstring_towel-still.webp'), stillTint: require('../../assets/stretch/hamstring_towel-still-tint.webp') },
  hip_flexor: { w: 35, h: 34, n: 22, cols: 4, box: [14, 16, 6, 12], boxCols: 11, seen: [0, 1, 35, 33], base: require('../../assets/stretch/hip_flexor.webp'), tint: require('../../assets/stretch/hip_flexor-tint.webp'), still: require('../../assets/stretch/hip_flexor-still.webp'), stillTint: require('../../assets/stretch/hip_flexor-still-tint.webp') },
  frog: { w: 44, h: 26, n: 24, cols: 4, box: [12, 10, 20, 10], boxCols: 3, seen: [0, 3, 44, 23], base: require('../../assets/stretch/frog.webp'), tint: require('../../assets/stretch/frog-tint.webp'), still: require('../../assets/stretch/frog-still.webp'), stillTint: require('../../assets/stretch/frog-still-tint.webp') },
};
