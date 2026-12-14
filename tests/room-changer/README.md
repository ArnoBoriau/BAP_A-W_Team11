# Room changer

Test: one room in 3D where you pick a surface and give it a finish. This is the React Three Fiber
room that all the later versions (and agora) grew out of.

The room is 6 × 5 m with a floor and four walls. Click an element in the panel (or in the room),
then pick a finish: white plaster, concrete, oak planks, ceramic tiles, terrazzo or glass. The
textures aren't images: they're drawn in code (`src/textures/patterns.js`), so they tile at the
right real-world size. The camera glides to face whatever you select.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```sh
npm install
npm run dev
```

## Files

| File | What's in it |
| --- | --- |
| `src/config/room.js` | the room's size and its surfaces (pure data) |
| `src/config/materials.js` | the finishes and which surfaces they're allowed on |
| `src/textures/patterns.js` | the procedural textures (plank gaps, grout, terrazzo chips…) |
| `src/scene/` | the 3D room, each surface, and the camera |
| `src/state/RoomState.jsx` | which surface is selected and what's on it |
| `src/ui/ControlPanel.jsx` | the panel on the side |

To add a finish: add an entry to `materials.js`, and a pattern to `patterns.js` if it needs one.
