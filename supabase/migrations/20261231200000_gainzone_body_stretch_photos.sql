-- Body measurements, stretching sessions and progress photos. Only adds things: no existing row is changed.
-- Until it is applied, the app works as before: measurements with the new fields, stretching sessions and
-- photos wait on the phone, everything else syncs, and they go up by themselves after.

-- 1. Measurements in cm besides the waist: {"chest": 104, "arm": 38.5, …}
alter table public.gain_metrics add column if not exists size jsonb;

-- 2. Finished stretching sessions
create table if not exists public.gain_stretches (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  routine text not null default '',
  name text not null default '',
  started_at timestamptz not null default now(),
  duration_sec integer not null default 0,
  moves jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  server_updated_at timestamptz not null default now()
);

-- 3. Progress photos: this table says what each picture shows, the pictures are files in the bucket below
create table if not exists public.gain_photos (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  date date not null,
  pose text not null default 'front',
  path text,
  w integer not null default 0,
  h integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  server_updated_at timestamptz not null default now()
);

-- The same rules as every other table: own rows only, nothing can be deleted by the app, old versions are kept.
do $$
declare
  t text;
begin
  foreach t in array array['gain_stretches', 'gain_photos'] loop
    execute format('create index if not exists %I on public.%I (user_id, server_updated_at)', t || '_user_sync_idx', t);
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.gain_touch()', t || '_touch', t);
    execute format('drop trigger if exists %I on public.%I', t || '_archive', t);
    execute format('create trigger %I after update on public.%I for each row execute function public.gain_archive()', t || '_archive', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows: select" on public.%I', t);
    execute format('drop policy if exists "own rows: insert" on public.%I', t);
    execute format('drop policy if exists "own rows: update" on public.%I', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- 4. A private bucket. Files are named <user id>/<photo id>.jpg and only that user can reach them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gain-photos', 'gain-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "gain photos: select own" on storage.objects;
drop policy if exists "gain photos: insert own" on storage.objects;
drop policy if exists "gain photos: update own" on storage.objects;
drop policy if exists "gain photos: delete own" on storage.objects;
create policy "gain photos: select own" on storage.objects for select to authenticated
  using (bucket_id = 'gain-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "gain photos: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'gain-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "gain photos: update own" on storage.objects for update to authenticated
  using (bucket_id = 'gain-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'gain-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- a deleted photo really goes: the picture is removed from the bucket, only its (empty) row stays
create policy "gain photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'gain-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
