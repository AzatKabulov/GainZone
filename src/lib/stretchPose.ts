/** Where the model of an exercise is at a moment: 0 is the starting position, 1 the stretch or the hold. */

/** Seconds it takes to move into a hold and out of it. */
const MOVE = 1.6;

const ease = (x: number) => {
  'worklet';
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
};

/** One repetition after another: there, a moment, back, a moment. `stay` is the share of the time spent there. */
export function repPose(t: number, tempo: number, stay = 0.08): number {
  'worklet';
  const p = (t / tempo) % 1;
  const go = (0.92 - stay) / 2;
  if (p < go) return ease(p / go);
  if (p < go + stay) return 1;
  return 1 - ease((p - go - stay) / go);
}

/** A part of the routine as the model has to play it. */
export interface Part {
  kind: 'ready' | 'switch' | 'rest' | 'work';
  /** how long it lasts, seconds */
  total: number;
  /** seconds for one repetition, 0 when it is a hold */
  tempo: number;
}

/**
 * `t` seconds into a part. While you get ready it shows the position, then how to get there, and goes
 * into a hold at the same moment as you.
 */
export function poseAt(part: Part, t: number): number {
  'worklet';
  const { kind, total, tempo } = part;
  if (kind === 'work') return tempo ? repPose(t, tempo) : 1;
  const end = total - (tempo ? 0 : MOVE);
  if (t > end) return ease((t - end) / MOVE);
  const show = kind === 'rest' ? 0.2 : 1.2;
  const back = show + MOVE;
  if (t < back) return 1 - ease((t - show) / MOVE);
  // once more from the start, when there is time for it
  const once = tempo || 4;
  const from = back + 0.5;
  return kind !== 'rest' && t > from && t < from + once && from + once < end ? repPose(t - from, once) : 0;
}
