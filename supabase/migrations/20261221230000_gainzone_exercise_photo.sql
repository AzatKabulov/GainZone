-- Picture of a custom exercise: a small square (480 px) kept in the row itself as a data URI,
-- so it syncs, works offline and is part of the backup like everything else.
-- Until it is applied, exercises with a picture stay on the phone (everything else syncs) and go up by themselves after.
alter table public.gain_exercises add column if not exists photo text;
