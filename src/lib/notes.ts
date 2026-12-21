import { uuid, type ExNote, type Template } from '@/store/data';
import { dateKey, dayNum, monthShort, nowIso, todayKey } from './date';
import type { Session } from './stats';

/** How many earlier notes an exercise shows in the next session. */
export const SHOWN_NOTES = 2;

type HasNotes = { note?: string; notes?: ExNote[] };

/** Notes of an exercise, oldest first. Older builds kept one text field: each of its lines counts as a note. */
export function notesOf(x: HasNotes, writtenAt: string): ExNote[] {
  if (x.notes) return x.notes;
  return (x.note ?? '')
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `old-${i}`, text, at: writtenAt }));
}

/** The same exercise with these notes (the old single text field is folded into the list). */
export const withNotes = <T extends HasNotes>(x: T, notes: ExNote[]): T => ({ ...x, note: '', notes });

export const makeNote = (text: string): ExNote => ({ id: uuid(), text: text.trim(), at: nowIso() });

/** Add a note, or change the text of one that is already there (an empty text removes it). */
export function putNote(list: ExNote[], text: string, id?: string | null): ExNote[] {
  const clean = text.trim();
  if (!id) return clean ? [...list, makeNote(clean)] : list;
  return clean ? list.map((n) => (n.id === id ? { ...n, text: clean } : n)) : list.filter((n) => n.id !== id);
}

/**
 * The latest notes written for an exercise before this workout, oldest of them first: from its past
 * sessions (newest first in `sessions`) and from the routine the workout was started from.
 */
export function earlierNotes(sessions: Session[], exerciseId: string, routine?: Template, n = SHOWN_NOTES): ExNote[] {
  const all = sessions.flatMap(({ workout, we }) => [...notesOf(we, workout.started_at)].reverse());
  for (const e of routine?.exercises ?? []) if (e.exercise_id === exerciseId) all.push(...[...notesOf(e, routine!.created_at)].reverse());
  return all
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, n)
    .reverse();
}

/** 'TODAY' or '14 DEC'. */
export function noteDate(at: string): string {
  const key = dateKey(new Date(at));
  return key === todayKey() ? 'TODAY' : `${dayNum(key)} ${monthShort(key)}`;
}
