/**
 * Maths for the rating dial: a ring that runs clockwise from 12 o'clock, 0 → 100.
 * Everything here is a worklet, so it runs on the UI thread while a finger is dragging.
 */

export const TAU = Math.PI * 2;

/** Point on a circle (centre cx,cy, radius r) at `value` 0–100. */
export function pointAt(cx: number, cy: number, r: number, value: number) {
  'worklet';
  const a = (value / 100) * TAU - Math.PI / 2;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

/** 0–100 for a touch at x,y: the angle from 12 o'clock, clockwise. */
export function valueAtPoint(cx: number, cy: number, x: number, y: number): number {
  'worklet';
  let a = Math.atan2(x - cx, -(y - cy)); // 0 at the top, grows clockwise, range (-π, π]
  if (a < 0) a += TAU;
  return (a / TAU) * 100;
}

/**
 * How a finger turns the dial.
 *
 * The finger is followed as a continuous, *unwrapped* angle: crossing 12 o'clock just keeps counting
 * (99 → 101 → 103…) instead of snapping from 100 back to 0. The knob shows that angle limited to 0–100,
 * so the top is a hard stop, never a seam the value can fall through. Only the *change* in angle between
 * two samples is used, so the centre of the dial, a stray second finger or a sample that arrives from
 * nowhere can't throw the value somewhere the hand isn't.
 */
export type Turn = {
  /** Where the finger is, as a dial value that may run a little past 0 and 100 (see SLACK). */
  u: number;
  /** The finger's angle at the last sample, 0–100 round the ring; -1 = not anchored yet. */
  a: number;
};

/** Touching this close to the knob (6 ≈ 22°) counts as grabbing the knob, even across the 12 o'clock seam. */
const GRAB = 6;
/**
 * How far the finger may carry on past 0 or 100 (25 ≈ 90°) and still be followed. The knob waits at the
 * stop and takes the finger up again exactly where it comes back, so overshooting at speed never leaves
 * the knob out of step with the hand. Carry on past that and the stop slips along with the finger
 * instead of winding up, so turning back always answers within a quarter turn.
 */
const SLACK = 25;
/** A real finger can't turn the ring this far (25 ≈ 90°) between two samples; if it seems to, it's a glitch. */
const MAX_STEP = 25;
/** Nor can it cover more than this many points between two samples (a hard flick is ~50): that's a second finger, not a turn. */
const MAX_MOVE = 90;

/** Keep a value inside the dial's range. */
export function clampValue(v: number): number {
  'worklet';
  return Math.max(0, Math.min(100, v));
}

/** The short way round the ring from angle `from` to angle `to` (both 0–100): −50…50, + is clockwise. */
export function angleDelta(from: number, to: number): number {
  'worklet';
  let d = to - from;
  if (d > 50) d -= 100;
  else if (d <= -50) d += 100;
  return d;
}

/**
 * A finger lands at angle `a` while the knob sits at `p`.
 * Close to the knob it grabs the knob, on whichever side of 12 o'clock it touched: knob at 0 and a touch
 * a hair to the left of it stays 0 (not 100). Anywhere else on the ring the knob goes to the finger.
 */
export function turnStart(p: number, a: number): Turn {
  'worklet';
  const d = angleDelta(p, a);
  const u = Math.abs(d) <= GRAB ? p + d : a;
  return { u: Math.max(-SLACK, Math.min(100 + SLACK, u)), a };
}

/**
 * The finger moved to angle `a`, `dist` from the dial's centre. Inside `dead` of the centre the angle is
 * noise (a pixel moves it by tens of degrees), so the turn pauses there and picks up again where the
 * finger comes out, with no jump.
 */
export function turnTo(t: Turn, a: number, dist: number, dead: number): Turn {
  'worklet';
  if (dist < dead) return { u: t.u, a: -1 };
  if (t.a < 0) return { u: t.u, a };
  const d = angleDelta(t.a, a);
  // The same angle is a longer way for the finger the further out it is, so the limit shrinks with `dist`.
  const limit = Math.min(MAX_STEP, (MAX_MOVE / dist) * (100 / TAU));
  if (Math.abs(d) > limit) return { u: t.u, a }; // a jump, not a turn: re-anchor, don't follow
  return { u: Math.max(-SLACK, Math.min(100 + SLACK, t.u + d)), a };
}

/** The value the knob shows for a turn. */
export function turnValue(t: Turn): number {
  'worklet';
  return clampValue(t.u);
}

/** One short word for how the workout went. */
export function verdict(value: number): string {
  if (value < 15) return 'WRITE-OFF';
  if (value < 35) return 'ROUGH';
  if (value < 55) return 'AVERAGE';
  if (value < 75) return 'SOLID';
  if (value < 90) return 'STRONG';
  return 'BEAST MODE';
}

/** Blend two #RRGGBB colours (t = 0 gives a, t = 1 gives b). */
export function mixHex(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return (
    '#' +
    [0, 1, 2]
      .map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0'))
      .join('')
  );
}
