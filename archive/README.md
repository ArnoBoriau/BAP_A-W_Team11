# agora. The archive

The website for after ARCHITECT@WORK: a street of all the houses people built together. Walk past them
(scroll, drag or ← →) and click one to visit it: turn it
around, go through its floors, click a part to see who chose it, walk through it, or go down its history.

```
agora (the game) ──► its dev server ──► Supabase ──► archive (this site)
   every placement      secret key       houses      publishable key, can only read
```

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Without Supabase keys, `npm run dev` shows five made-up houses to work with. (A build without keys
shows an error instead: made-up houses never reach the real site.)

## Set up Supabase (once)

1. Make a project on [supabase.com](https://supabase.com).
2. **SQL Editor**: paste [`supabase/schema.sql`](supabase/schema.sql) and run it, then the same with
   [`supabase/materials.sql`](supabase/materials.sql).
3. **Project Settings → API Keys**: copy the project URL and the two keys.
   - `archive/.env.example` → `archive/.env.local`, with the **publishable** key.
   - `agora/.env.example` → `agora/.env.local`, with the **secret** key. Never put this one in the
     archive: everything in a website can be read by its visitors.
4. In `agora`: `npm run materials:push` fills the materials table.
5. Restart both dev servers.

Every game played on a computer with `agora/.env.local` is saved, tests too. To leave one out, tick
`hidden` on its row (Supabase → Table Editor → `houses`).

## A house

One game is one house, saved after every placement, so a house nobody finished is kept as well. A
house is its list of moves (`moves`): the archive replays them, that's how it can show any moment.
No names, camera images or other personal data are saved. Each house has its own link: `#/7`.

## The street

Every house in a row, oldest first, with an empty plot at the end for the next one. While it's open
it looks for new houses every 15 seconds: a new one rises out of the ground, and one that's still
being built changes along. Only the houses in sight are drawn, so it can get as long as it likes.

Left alone for 20 seconds, the street shows itself, like a video of a house for sale: house after
house, the camera comes up the path, walks in through the front door, through every room downstairs,
up the stairs, through every room upstairs and out through the storage room onto the balcony, with
the name of each room as it goes (about 70 seconds a house). Only that house is there, no street and no neighbours (the street is for finding
your way). From one house to the next (and after the last one back to the first) the pixels of the
game's particles screens do it, with the material laser: it runs back over the house, which turns
into pixels behind it (its last material, then the particles of its last move); then it comes in with
the next house's last material, and behind it the pixels drop away one by one to show the next
house (`src/street/Between.jsx`). The particles are a copy from agora too (`src/house/particles/`, see below). Any touch, scroll or key stops it
(T doesn't, for the QR code). The route is in `src/street/walkthrough.js`, the timings at the top of
`src/street/Street.jsx`.
To start it right away (a big screen, or to try it out), add `?tour` to the address:
`http://localhost:5173/?tour#/`. Then it begins after a second, and comes back a second after
someone stops touching it.

On a house's own page, **Walk through the house** takes that same walk through only that house. Its
**History** lists every material placed, first to last: pick one and the camera goes and stands in
front of that wall, floor or piece of furniture, with the house as it was right then (where to stand
for each part is in `src/scene/spots.js`). Escape, the house button or **The whole house** go back.

## The QR code

Press **T** to show or hide a QR code to the site, for when it's on a big screen. The site moved?
Replace `src/assets/archive-qr.png`.

## The house model and materials

The materials come from Supabase, the same table the game uses
([how to change them](../agora/src/data/README.md)).

`src/house/` and `public/models/` are copies from agora. Changed the model or the fallback materials there?
`npm run sync` copies them again. It also makes the model ten times smaller (0.8 MB), for phones. Saved houses refer to parts and materials by their id: **renaming
or removing one in agora drops it from the houses already saved.**

## Put it online

A static site: on Vercel or Netlify, set the root directory to `archive` and add the two `VITE_…`
variables from `.env.example`.
