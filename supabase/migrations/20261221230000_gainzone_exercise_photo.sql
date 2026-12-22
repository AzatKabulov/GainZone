-- Picture of a custom exercise: a small square (480 px) kept in the row itself as a data URI,
-- so it syncs, works offline and is part of the backup like everything else.
-- Run it BEFORE publishing build 27: that build uploads the column with every custom exercise.
alter table public.gain_exercises add column if not exists photo text;
