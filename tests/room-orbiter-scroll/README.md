# Room orbiter · scroll

Test: the whole room controlled with **one hand**, including zoom.
Copy of `tests/room-orbiter` with the one-hand gestures from `agora`, plus zoom by hand size.

| Gesture | Does |
| --- | --- |
| Pinch + release | Select a surface / press a button |
| Pinch + drag | Orbit |
| Fist + move | Pan (the room follows the hand) |
| Hand nearer / further from the webcam | Zoom in / out |

Zoom is absolute: one hand size gives the start view. The hope is that people
find the right spot to stand on their own: too close and the room rushes in,
too far and it drifts away. With a hand in view the mouse wheel does nothing.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```sh
npm install
npm run dev
```

## Calibrate the zoom

All tunables are in `src/hands/config.js` (`HANDS.zoom`).

1. Stand where people should stand and raise a hand.
2. Read `size` in the camera preview (bottom right).
3. Put that number in `homeSize`.

`gain` sets how much leaning is needed, `deadZone` how big the steady spot is.
