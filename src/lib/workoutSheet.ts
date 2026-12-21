import { Dimensions, Keyboard } from 'react-native';
import { makeMutable, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

import { GLIDE } from './motion';

/**
 * The live workout is a page over the tabs that slides up from the bottom. Its position is one
 * shared value, so a finger can drag it open (from the LIVE strip) and closed (from its top bar)
 * with the page following 1:1, and it glides the rest of the way on release.
 */
export const WORKOUT_H = Dimensions.get('window').height;

/** How far the page is pushed down: WORKOUT_H = closed, 0 = open. */
export const workoutY = makeMutable(WORKOUT_H);

interface SheetState {
  /** The page's content only exists while it is (becoming) visible. */
  mounted: boolean;
  /** The workout is finished and its summary is about to cover the page: stay put until then. */
  finishing: boolean;
}

export const useWorkoutSheet = create<SheetState>(() => ({ mounted: false, finishing: false }));

export function mountWorkout() {
  useWorkoutSheet.setState({ mounted: true });
}

/** Unmount the content once the page is fully down. */
export function unmountIfClosed() {
  if (workoutY.get() >= WORKOUT_H - 1) useWorkoutSheet.setState({ mounted: false });
}

export function openWorkout() {
  mountWorkout();
  // one frame so the content is there before it starts to move
  requestAnimationFrame(() => workoutY.set(withSpring(0, GLIDE)));
}

export function closeWorkout() {
  Keyboard.dismiss();
  workoutY.set(withSpring(WORKOUT_H, GLIDE, () => scheduleOnRN(unmountIfClosed)));
}

/** Show the summary (`open` pushes it) over the page, and put the page away once it is covered. */
export function leaveWorkout(open: () => void) {
  useWorkoutSheet.setState({ finishing: true });
  open();
  setTimeout(() => {
    workoutY.set(WORKOUT_H);
    useWorkoutSheet.setState({ mounted: false, finishing: false });
  }, 700);
}
