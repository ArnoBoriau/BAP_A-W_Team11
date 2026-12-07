# agora. The archive

The website for after ARCHITECT@WORK: look back at the houses people built together. Turn a house
around, go through its floors, click a part to see who chose it, and watch it being built again.

```
agora (the game) ──► its dev server ──► Supabase ──► archive (this site)
   every placement      secret key       houses      publishable key, can only read
```

## Run

```bash
npm install
npm run dev
```

Without Supabase keys, `npm run dev` shows five made-up houses to work with. (A build without keys
shows an error instead: made-up houses never reach the real site.)

## Set up Supabase (once)

1. Make a project on [supabase.com](https://supabase.com).
2. **SQL Editor**: paste [`supabase/schema.sql`](supabase/schema.sql) and run it.
3. **Project Settings → API Keys**: copy the project URL and the two keys.
   - `archive/.env.example` → `archive/.env.local`, with the **publishable** key.
   - `agora/.env.example` → `agora/.env.local`, with the **secret** key. Never put this one in the
     archive: everything in a website can be read by its visitors.
4. Restart both dev servers.

Every game played on a computer with `agora/.env.local` is saved, tests too. To leave one out, tick
`hidden` on its row (Supabase → Table Editor → `houses`).

## A house

One game is one house, saved after every placement, so a house nobody finished is kept as well. A
house is its list of moves (`moves`): the archive replays them, that's how it can show any moment.
No names, camera images or other personal data are saved. Each house has its own link: `#/7`.

## The house model and materials

`src/house/` and `public/models/` are copies from agora. Changed the model or the materials there?
`npm run sync` copies them again. Saved houses refer to parts and materials by their id: **renaming
or removing one in agora drops it from the houses already saved.**

## Put it online

A static site: on Vercel or Netlify, set the root directory to `archive` and add the two `VITE_…`
variables from `.env.example`.
