# The materials

Every material is one row in Supabase: **Table Editor → `materials`**. No code needed.

| I want to… | Do this |
| --- | --- |
| rename one, or change its colour | edit `name` or `color` |
| take one out of the game | tick `hidden` (don't delete it: houses that have it keep showing it) |
| add one | duplicate a row that looks like it (right-click), give it a new `id` and `name`, change the rest |

A change shows up when a screen is reloaded. Do it between games, and reload every screen.

## Columns

| Column | Meaning |
| --- | --- |
| `id` | Lowercase with dashes (`douglas-fir`). Saved houses use it: **never change it.** |
| `name` | Shown on screen (`Douglas fir`). |
| `hidden` | Ticked: not in the game any more. |
| `category` | Its main category. |
| `second_category` | Optional: another one it also belongs to. Cork is `wood` and `natural`. |
| `family` | Which texture is drawn: `planks`, `brick`, `veined`… Many materials share one; the colour and settings make them look different. |
| `color` | Base colour, like `#b8946c`. The other tones are derived from it. |
| `tile` | Metres one repeat of the texture covers. Bigger: a larger pattern. |
| `roughness` | 0 mirror … 1 matte. |
| `metalness` | 1 for bare metals, otherwise 0. |
| `clearcoat` | A glossy layer on top (glaze, lacquer, polish), 0…1. |
| `bump` | Relief. 0 is flat, 2 is deep. |
| `through` | Ticked: fills the whole wall instead of one side (glass). |
| `params` | Extra texture settings, as JSON. Easiest: copy them from a similar material. |

In `params`, for any family: `mirror` (reflects the house: chrome, silver), `rotate` (a quarter turn),
`joints` (`[columns, rows]` of slabs), `sparkle`. Each family also has its own, listed above its painter in
`src/textures/families.js`. Glass: `transmission`, `thickness`, `ior`, `iridescence`.

Supabase refuses most mistakes. One that gets through is skipped, or drawn as a plain colour, with a
warning in the browser's console: the game keeps running.

## The fallback

Can't reach Supabase? The game uses the copy in `fallback/`, one JSON file per category. Keep it up to
date, before an event for example (in `agora/`):

```bash
npm run materials:pull    # Supabase → the fallback
cd ../archive && npm run sync    # and the archive's copy
```

`npm run materials:push` goes the other way, to fill an empty table: it adds the materials Supabase
doesn't have yet and never changes one that's already there.

## For developers

- `catalogue.js` picks Supabase or the fallback and checks the rows; `fallback.js` reads `fallback/`.
- `../../material-store.js` reads Supabase on the dev server; `../net/materials.js` asks it.
- The table is made by `archive/supabase/materials.sql`.
- A new look needs a painter in `src/textures/families.js`, a new category a line in
  `src/config/categories.js`. Add either to Supabase's dropdown too:
  `alter type material_family add value 'name';` (or `material_category`).
- A new category also needs a JSON file in `fallback/`, listed in `fallback.js`.
