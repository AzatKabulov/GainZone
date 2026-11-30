import { Dimensions } from 'react-native';
import { makeMutable, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

/**
 * The live workout is a page that sits on top of the app and slides up from the bottom. Its
 * position is one shared value, so a finger can drag it open (from the LIVE strip) and closed
 * (from its top bar) with the page following 1:1, and it springs the rest of the way on release.
 */
export const WORKOUT_H = Dimensions.get('window').height;

/** How far the page is pushed down: WORKOUT_H = closed, 0 = open. */
export const workoutY = makeMutable(WORKOUT_H);

/** The page's content only exists while it is (becoming) visible. */
export const useWorkoutSheet = create<{ mounted: boolean }>(() => ({ mounted: false }));

/** Calm, no bounce. */
export const WORKOUT_SPRING = { damping: 28, stiffness: 190, mass: 1, overshootClamping: true } as const;

export function mountWorkout() {
  useWorkoutSheet.setState({ mounted: true });
}

/** Unmount the content once the page is fully down. */
export function unmountIfClosed() {
  if (workoutY.value >= WORKOUT_H - 1) useWorkoutSheet.setState({ mounted: false });
}

export function openWorkout(velocity = 0) {
  mountWorkout();
  // one frame so the content is there before it starts to move
  requestAnimationFrame(() => workoutY.set(withSpring(0, { ...WORKOUT_SPRING, velocity })));
}

export function closeWorkout(velocity = 0) {
  workoutY.set(withSpring(WORKOUT_H, { ...WORKOUT_SPRING, velocity }, () => scheduleOnRN(unmountIfClosed)));
}

/** No animation (the workout was finished or discarded). */
export function closeWorkoutNow() {
  workoutY.set(WORKOUT_H);
  useWorkoutSheet.setState({ mounted: false });
}
