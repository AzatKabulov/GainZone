import { Easing, LinearTransition } from 'react-native-reanimated';

/**
 * One calm way of moving for the whole app: things glide to their place and stop, nothing bounces.
 * Don't use springs with only `damping` / `stiffness` set: since Reanimated 4 the default spring mass
 * is 4 (it was 1), so values that used to settle quickly now wobble back and forth.
 */
export const CALM = { duration: 200, easing: Easing.out(Easing.cubic) };

/** Layout animation for lists: rows slide to their new place after a move, delete or insert. */
export const MOVE = LinearTransition.duration(CALM.duration).easing(CALM.easing);
