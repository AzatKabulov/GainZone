import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { fonts } from '@/theme';

/*
 * Bebas Neue for big headlines and numbers.
 *
 * The font sets its capitals and digits on a tall line box: 0.9 em above the baseline, 0.3 em below it,
 * and the letters themselves are only 0.7 em high. Giving it a line height below 1.2 em (e.g. a "tight"
 * 1.0) makes iOS push the glyphs against the top edge of the text view and clip them, and any line
 * height leaves a lot of invisible air above and below the letters, which is why stacked headlines
 * drifted apart and sat crooked.
 *
 * `Display` therefore uses the font's real line box (so nothing is ever clipped) and trims the air with
 * negative margins. The box that layout sees is exactly the height of the letters, so `gap`s and
 * `alignItems: 'flex-end'` work on what you actually see: baselines line up and spacing is exact.
 */

const ASCENT = 0.9;
const DESCENT = 0.3;
const CAP = 0.7;

/** Advance widths in 1/1000 em (Bebas Neue), used to fit a headline to a width without measuring. */
const ADVANCE: Record<string, number> = {
  A: 401, B: 404, C: 383, D: 406, E: 363, F: 344, G: 391, H: 420, I: 192, J: 265, K: 414, L: 344, M: 538,
  N: 427, O: 400, P: 386, Q: 400, R: 403, S: 372, T: 364, U: 402, V: 382, W: 557, X: 406, Y: 394, Z: 362,
  '0': 400, '1': 400, '2': 400, '3': 400, '4': 400, '5': 400, '6': 400, '7': 400, '8': 400, '9': 400,
  ' ': 160, '.': 188, ',': 188, '%': 589, '-': 270, '–': 300, '·': 188, '+': 400, '/': 389, ':': 188,
  '!': 210, '?': 363, "'": 188, '&': 417,
};

/** Width of `text` set in Bebas Neue at `size`, in px. */
export function displayWidth(text: string, size: number, tracking = 0): number {
  let em = 0;
  for (const ch of text.toUpperCase()) em += (ADVANCE[ch] ?? 420) / 1000;
  return em * size + tracking * text.length;
}

/** Largest size (up to `size`) at which `text` still fits in `width` px. */
export function fitSize(text: string, size: number, width: number, tracking = 0): number {
  const w = displayWidth(text, size, tracking);
  return w > width ? Math.floor((size * width) / w) : size;
}

/** Style for a trimmed Bebas Neue line at `size`. The layout box is as tall as the capitals. */
export function displayStyle(size: number, tracking = 0.5): TextStyle {
  return {
    fontFamily: fonts.display,
    fontSize: size,
    lineHeight: size * (ASCENT + DESCENT),
    letterSpacing: tracking,
    marginTop: -size * (ASCENT - CAP),
    marginBottom: -size * DESCENT,
    includeFontPadding: false,
  };
}

/**
 * One line of Bebas Neue. Pass `fit` (px) to shrink the size until the text fits that width.
 * Text only, no nesting: the width table knows letters, digits and basic punctuation.
 */
export function Display({
  size,
  fit,
  color = '#FFFFFF',
  tracking = 0.5,
  style,
  children,
  ...rest
}: Omit<TextProps, 'children' | 'style'> & {
  size: number;
  fit?: number;
  color?: string;
  tracking?: number;
  style?: StyleProp<TextStyle>;
  children: string | number;
}) {
  const text = String(children);
  const final = fit ? fitSize(text, size, fit, tracking) : size;
  return (
    <Text {...rest} allowFontScaling={false} numberOfLines={1} style={[displayStyle(final, tracking), { color }, style]}>
      {text}
    </Text>
  );
}
