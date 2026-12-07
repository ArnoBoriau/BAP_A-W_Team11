-- The houses built at the event. Run once: Supabase → SQL Editor → paste → Run.
--
-- A house is its moves, in order: which material went where, when and by whom.
-- [{ round, giver, placer, materialId, surfaceId, at, computer }]  (agora/src/state/game.js)
-- The archive replays them, so it can also show the house halfway.

create table public.houses (
  id uuid primary key,                                  -- made by the game
  number int generated always as identity unique,       -- house 1, 2, 3…: its link in the archive
  version int not null,                                 -- the game's: only a newer one is saved
  moves jsonb not null,
  finished boolean not null default false,              -- every part filled in
  hidden boolean not null default false,                -- tick it to leave a house out (a test, say)
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Everyone may look at the houses that aren't hidden; only the game's server
-- (with the secret key, which skips these rules) may add or change them.
alter table public.houses enable row level security;

create policy "Everyone can see the houses"
  on public.houses for select to anon, authenticated
  using (not hidden);

revoke all on public.houses from anon, authenticated;
grant select on public.houses to anon, authenticated;
grant select, insert, update, delete on public.houses to service_role;

-- Delete every house and start again at number 1: the launcher's "Restart and
-- clear archive" button. Only the game's server may.
create or replace function public.clear_houses() returns void
  language sql security definer set search_path = ''
  as $$ truncate table public.houses restart identity $$;

revoke execute on function public.clear_houses() from public, anon, authenticated;
grant execute on function public.clear_houses() to service_role;
