/**
 * A muscle picture (256×256 WebP on near-black) in two layers: the grey body, and its highlight as
 * a white layer that takes the accent colour. Made by scripts/muscles/split-accent.py.
 */
export interface MuscleArt {
  base: number;
  tint?: number;
}

export const MUSCLE_ICONS: Record<string, MuscleArt> = {
  chest: { base: require('../../assets/muscles/base/chest.webp'), tint: require('../../assets/muscles/tint/chest.webp') },
  shoulders: { base: require('../../assets/muscles/base/shoulders.webp'), tint: require('../../assets/muscles/tint/shoulders.webp') },
  biceps: { base: require('../../assets/muscles/base/biceps.webp'), tint: require('../../assets/muscles/tint/biceps.webp') },
  triceps: { base: require('../../assets/muscles/base/triceps.webp'), tint: require('../../assets/muscles/tint/triceps.webp') },
  forearms: { base: require('../../assets/muscles/base/forearms.webp'), tint: require('../../assets/muscles/tint/forearms.webp') },
  traps: { base: require('../../assets/muscles/base/traps.webp'), tint: require('../../assets/muscles/tint/traps.webp') },
  upper_back: { base: require('../../assets/muscles/base/upper_back.webp'), tint: require('../../assets/muscles/tint/upper_back.webp') },
  lats: { base: require('../../assets/muscles/base/lats.webp'), tint: require('../../assets/muscles/tint/lats.webp') },
  abs: { base: require('../../assets/muscles/base/abs.webp'), tint: require('../../assets/muscles/tint/abs.webp') },
  obliques: { base: require('../../assets/muscles/base/obliques.webp'), tint: require('../../assets/muscles/tint/obliques.webp') },
  lower_back: { base: require('../../assets/muscles/base/lower_back.webp'), tint: require('../../assets/muscles/tint/lower_back.webp') },
  glutes: { base: require('../../assets/muscles/base/glutes.webp'), tint: require('../../assets/muscles/tint/glutes.webp') },
  quads: { base: require('../../assets/muscles/base/quads.webp'), tint: require('../../assets/muscles/tint/quads.webp') },
  hamstrings: { base: require('../../assets/muscles/base/hamstrings.webp'), tint: require('../../assets/muscles/tint/hamstrings.webp') },
  adductors: { base: require('../../assets/muscles/base/adductors.webp'), tint: require('../../assets/muscles/tint/adductors.webp') },
  calves: { base: require('../../assets/muscles/base/calves.webp'), tint: require('../../assets/muscles/tint/calves.webp') },
  full: { base: require('../../assets/muscles/base/full.webp') },
};
