import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { useActive } from '@/store/active';
import { useSettings } from '@/store/settings';
import { haptic } from './haptics';

/**
 * Rest timer between sets.
 * Stores an absolute `endsAt`, so it stays exact when the app is in the background or the
 * phone is locked. A local notification is scheduled for the end and rings with the phone's
 * default alert sound, whether the app is open or not — apps can't pick a system sound by
 * name, so which one that is (e.g. Milestone) is chosen in iOS Settings. If there is no
 * notification (not allowed), the app plays its own beep while open.
 */

const NOTIF_ID = 'rest-over';
/** The `endsAt` the pending notification will ring for. */
let ringsAt: number | null = null;
let queue: Promise<void> = Promise.resolve();
let handlerReady = false;
/** `done`: two rising notes, a rest or a hold is over. `go`: one short note, a hold begins. */
const SOUNDS = { done: require('../../assets/sounds/rest-done.wav'), go: require('../../assets/sounds/go.wav') };
type Sound = keyof typeof SOUNDS;
const players: Partial<Record<Sound, AudioPlayer>> = {};
let audioReady = false;

function setupHandler() {
  if (handlerReady || Platform.OS === 'web') return;
  handlerReady = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      // in the foreground the app shows its own alert: the notification only brings the sound
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  setupHandler();
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

/**
 * Make the pending notification match the running rest. The calls are queued, so a quick skip or
 * +15 can't leave an old one behind to ring at the wrong time.
 */
function syncNotif() {
  if (Platform.OS === 'web') return;
  queue = queue
    .then(async () => {
      ringsAt = null;
      await Notifications.cancelScheduledNotificationAsync(NOTIF_ID);
      const r = useActive.getState().rest;
      if (!r || !(await ensureNotificationPermission()) || r.endsAt <= Date.now() + 300) return;
      await Notifications.scheduleNotificationAsync({
        identifier: NOTIF_ID,
        content: {
          title: 'REST OVER',
          body: `Next set — ${r.label}`,
          // `false` for silence: with no value at all iOS still plays the sound
          sound: useSettings.getState().sound ? 'default' : false,
          interruptionLevel: 'timeSensitive',
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.endsAt) },
      });
      ringsAt = r.endsAt;
    })
    // notifications are a bonus: the in-app timer still works without them
    .catch(() => {});
}

export function startRest(seconds: number, weId: string, label: string) {
  if (!seconds || seconds <= 0) {
    skipRest();
    return;
  }
  const endsAt = Date.now() + seconds * 1000;
  useActive.setState({ rest: { id: Date.now(), endsAt, total: seconds, weId, label } });
  syncNotif();
}

export function adjustRest(delta: number) {
  const r = useActive.getState().rest;
  if (!r) return;
  const endsAt = Math.max(Date.now() + 1000, r.endsAt + delta * 1000);
  useActive.setState({ rest: { ...r, endsAt, total: Math.max(1, r.total + delta) } });
  syncNotif();
}

export function skipRest() {
  useActive.setState({ rest: null });
  syncNotif();
}

async function prepareAudio() {
  if (audioReady || Platform.OS === 'web') return;
  audioReady = true;
  try {
    // ring even with the iPhone on silent, and only dip (not stop) your music
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
    for (const name of Object.keys(SOUNDS) as Sound[]) {
      const player = createAudioPlayer(SOUNDS[name]);
      player.volume = 1;
      players[name] = player;
    }
  } catch {
    // no sound then: the phone still vibrates
  }
}

export function warmUpAudio() {
  void prepareAudio();
}

export async function playBeep(sound: Sound = 'done') {
  await prepareAudio();
  try {
    const player = players[sound];
    if (player) {
      await player.seekTo(0).catch(() => {});
      player.play();
    }
  } catch {
    // ignore
  }
}

/** Called by the engine when the countdown reaches zero while the app is open. */
export async function restFinishedInApp() {
  const r = useActive.getState().rest;
  // the pending notification is left alone: its sound is the alert
  useActive.setState({ rest: null });
  haptic.success();
  setTimeout(() => haptic.heavy(), 220);
  setTimeout(() => haptic.heavy(), 440);
  if (useSettings.getState().sound && r && ringsAt !== r.endsAt) await playBeep();
}

/** On start and on return to the app: a rest that ended meanwhile has already rung. */
export function clearExpiredRest() {
  const r = useActive.getState().rest;
  if (!r) return;
  if (r.endsAt <= Date.now()) useActive.setState({ rest: null });
  // restored after the app was closed: set its notification again, so we know one is waiting
  else if (ringsAt !== r.endsAt) syncNotif();
}
