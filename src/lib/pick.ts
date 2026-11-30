import type { SwapSuggestions } from './swaps';

/** Hand-off between a screen and the exercise picker sheet. */
type Handler = (ids: string[]) => void;

interface PickOptions {
  multi: boolean;
  title: string;
  /** remembered swaps to offer at the top (replace mode) */
  suggest?: SwapSuggestions;
}

let handler: Handler | null = null;
let opts: PickOptions = { multi: true, title: 'ADD EXERCISES' };

export function setPickHandler(fn: Handler, o?: Partial<PickOptions>) {
  handler = fn;
  opts = { multi: true, title: 'ADD EXERCISES', ...o };
}

export function pickOptions() {
  return opts;
}

export function deliverPick(ids: string[]) {
  const h = handler;
  handler = null;
  if (h && ids.length) h(ids);
}
