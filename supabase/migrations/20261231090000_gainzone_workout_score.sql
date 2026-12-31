-- How a workout went, 0–100, picked on the ring when it ends (null = not rated).
-- Apply it before running a build that writes it: until the column exists the database refuses
-- those rows and the sync stops there (nothing is lost, it waits on the phone).
alter table public.gain_workouts add column if not exists score smallint check (score between 0 and 100);
