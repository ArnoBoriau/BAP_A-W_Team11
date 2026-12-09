-- The materials of the game. Run once: Supabase → SQL Editor → paste → Run.
-- Then, in agora: npm run materials:push (fills the table).
--
-- After that, everything is edited in the Table Editor: see src/data/README.md.

-- The dropdowns. A new category also goes in src/config/categories.js, a new
-- family needs a painter in src/textures/families.js.
create type public.material_category as enum (
  'stone', 'plastics', 'bioplastics', 'wood', 'concrete', 'glass', 'ceramics', 'metals', 'natural'
);
create type public.material_family as enum (
  'planks', 'sheet', 'lamella', 'bamboo', 'cork', 'osb', 'chipboard',
  'mdf', 'plaster', 'concrete', 'motif', 'terrazzo', 'tiles', 'brick',
  'veined', 'granular', 'sediment', 'cleft', 'flagstone', 'pebbles', 'plastic',
  'felt', 'woven', 'leather', 'metal', 'rust', 'glass', 'glazing'
);

-- The columns in the order you'd edit them.
create table public.materials (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (name <> ''),
  hidden boolean not null default false,
  category public.material_category not null,
  second_category public.material_category,
  family public.material_family not null,
  color text not null check (color ~* '^#[0-9a-f]{6}$'),
  tile numeric not null default 1 check (tile > 0),
  roughness numeric not null default 0.6 check (roughness between 0 and 1),
  metalness numeric not null default 0 check (metalness between 0 and 1),
  clearcoat numeric not null default 0 check (clearcoat between 0 and 1),
  bump numeric not null default 0.5 check (bump >= 0),
  through boolean not null default false,
  params jsonb not null default '{}' check (jsonb_typeof(params) = 'object'),
  check (second_category <> category)
);

-- The explanations you see in the Table Editor.
comment on table public.materials is 'The materials in the game. Changes show up when a screen is reloaded.';
comment on column public.materials.id is 'Lowercase with dashes (douglas-fir). Never change it: saved houses use it.';
comment on column public.materials.name is 'The name on screen.';
comment on column public.materials.hidden is 'Tick to take it out of the game. Better than deleting: old houses keep showing it.';
comment on column public.materials.category is 'Its main category.';
comment on column public.materials.second_category is 'Optional: a second category it also belongs to.';
comment on column public.materials.family is 'Which texture is drawn (planks, brick, veined…).';
comment on column public.materials.color is 'Base colour, like #b8946c.';
comment on column public.materials.tile is 'How many metres one repeat of the texture covers. Bigger = larger pattern.';
comment on column public.materials.roughness is '0 = mirror, 1 = matte.';
comment on column public.materials.metalness is '1 for bare metal, 0 for everything else.';
comment on column public.materials.clearcoat is 'A glossy layer on top (glaze, lacquer), 0 to 1.';
comment on column public.materials.bump is 'Relief. 0 = flat, 2 = deep.';
comment on column public.materials.through is 'Tick for glass: you look through it.';
comment on column public.materials.params is 'Extra texture settings (JSON). Easiest: copy them from a material that looks like it.';

-- Everyone may look (the archive shows hidden ones in old houses); only the
-- dashboard and the game's server may change them.
alter table public.materials enable row level security;

create policy "Everyone can see the materials"
  on public.materials for select to anon, authenticated
  using (true);

revoke all on public.materials from anon, authenticated;
grant select on public.materials to anon, authenticated;
grant select, insert, update, delete on public.materials to service_role;
