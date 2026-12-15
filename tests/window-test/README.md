# Window test

**The question:** can two screens back to back act like a window between two spaces?

A launcher opens two windows, one for the inside screen and one for the outside screen. Each shows
the camera from the other side, so you look "through" the wall. You pick which camera belongs to
which screen, mirror the image, and set where the window opening is. The two windows share those
settings without a server.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link and use the launcher to open both windows. Keys: `s` settings · `f` fullscreen.

**Ended up in:** the launcher that opens one window per screen, in every version of the game.
