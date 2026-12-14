# Room orbiter · scroll

**The question:** can you do everything with one hand, zoom included?

A copy of [room-orbiter](../room-orbiter/README.md) with agora's one-hand gestures, plus zooming
by moving your hand closer to or further from the camera.

| Gesture | Does |
| --- | --- |
| Pinch and let go | pick a surface or press a button |
| Pinch and drag | turn around the room |
| Fist and move | move the room along with your hand |
| Hand closer / further | zoom in / out |

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

To set up the zoom for where people stand: raise a hand there, read `size` in the camera preview
(bottom right) and put that number in `homeSize` in `src/hands/config.js`.

**Ended up in:** agora's zoom by hand.
