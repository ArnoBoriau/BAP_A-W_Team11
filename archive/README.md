# agora. The archive

The website for after ARCHITECT@WORK. Think of it as a small Spotify Wrapped for the
installation: every house people built together at [agora](../agora/README.md) ends up here, and
visitors can go back to the one they made, see how it grew move by move, and see what everyone
else built.

It uses the same pieces as the installation, just on the web: the same house, the same materials,
the same particles and the same "material laser" from the game. So the archive doesn't feel like a
report about agora, it feels like the rest of it.

It's online through Vercel: <!-- TODO: archive URL -->

## What you can do on it

**Walk down the street.** The front page is every house in a row along a street at night, oldest
first, with an empty plot at the end for the next one. Walk along it with scroll, drag, swipe or
← →. While the event is on, it checks for new houses every 15 seconds: a new one rises out of the
ground, and one that's still being built changes as you watch.

**Visit a house.** Click one to open it. You can turn it around, go through it floor by floor, or
press **Walk through the house** to take a tour through every room. Next to it you see when it was
built, how many materials it got, whether it was finished, and its **History**: every material
placed, first to last. Pick one and the camera goes and stands in front of that wall, floor or
piece of furniture, with the house exactly as it was at that moment, and you see who chose it and
who placed it ("Hall A chose, Hall B placed", or the computer when it filled in). Each house has its own link (`#/7`) to keep or share.

**Leave it on a big screen.** Left alone for 20 seconds, the street starts showing itself, like a
video of a house for sale: the camera comes up the path, in through the front door, through every
room and out onto the balcony, naming each room as it goes (about 70 seconds per house). Between
houses, the particles from the game's side screens take one house away and bring in the next.
Any touch, scroll or key stops it. Add `?tour` to the address
(`http://localhost:5173/?tour#/`) to start it after a second instead of 20.

**Show the QR code.** Press **T** to show or hide a QR code to the site, so people in front of the
big screen can open it on their phone. If the site moves, replace `src/assets/archive-qr.png`.

It works on phones too, with lighter graphics.

## How it gets its houses

```
agora (the game) ──► its server ──► Supabase ──► archive (this site)
   every placement    secret key     houses      publishable key, can only read
```

One game is one house, saved after every placement, so a house nobody finished is kept too. A
house is stored as its list of moves: the archive replays them, which is how it can show the house
at any moment in its history. **No names, camera images or other personal data are saved.**

Every game played on a computer with agora's keys is saved, tests too. To leave one out, tick
`hidden` on its row (Supabase → Table Editor → `houses`).

## Run it

New to Node.js, npm or the terminal? Read [the prerequisites](../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Without Supabase keys, `npm run dev` shows five made-up houses to work with. A build without keys
shows an error instead, so made-up houses never end up on the real site.

## Set up Supabase (once)

1. Make a project on [supabase.com](https://supabase.com).
2. In the **SQL Editor**, paste [`supabase/schema.sql`](supabase/schema.sql) and run it, then do
   the same with [`supabase/materials.sql`](supabase/materials.sql).
3. In **Project Settings → API Keys**, copy the project URL and the two keys.
   - `archive/.env.example` → `archive/.env.local`, with the **publishable** key.
   - `agora/.env.example` → `agora/.env.local`, with the **secret** key. Never put that one in the
     archive: everything in a website can be read by its visitors.
4. In `agora`, run `npm run materials:push` to fill the materials table.
5. Restart both dev servers.

## Keeping it in step with agora

The materials come straight from Supabase, the same table the game uses
([how to change them](../agora/src/data/README.md)).

The house model and the code that draws it (`src/house/` and `public/models/`) are copies from
agora. Changed the model or the fallback materials there? Run `npm run sync` here to copy them
again. It also makes the model ten times smaller (0.8 MB), for phones.

Saved houses refer to parts and materials by their id. **Renaming or removing one in agora drops it
from the houses that are already saved.**

## Where things are

| Path | What's in it |
| --- | --- |
| `src/street/Street.jsx` | the street, and the timings of the tour at the top |
| `src/street/walkthrough.js` | the route the camera takes through a house |
| `src/street/Between.jsx` | the particle change from one house to the next |
| `src/ui/Visit.jsx` | a house's own page, with its history |
| `src/scene/spots.js` | where the camera stands for each part of the house |
| `src/data/` | loading the houses and materials from Supabase (or the made-up ones) |
| `src/house/` | the copy from agora (see [its particles](src/house/particles/README.md) and [data](src/house/data/README.md)) |

## Put it online

It's a static site. On Vercel (or Netlify), set the root directory to `archive` and add the two
`VITE_…` variables from `.env.example`.
