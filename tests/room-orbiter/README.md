# Room orbiter

Test: the [room changer](../room-changer/README.md), but controlled with your hands through the
webcam. It uses MediaPipe's Hand Landmarker to follow your hands, and the mouse keeps working
next to it.

| Gesture | Does |
| --- | --- |
| Pinch + release | select the surface under the hand cursor, or press a button |
| Pinch + drag | orbit around the room |
| Both hands pinch | zoom (spread them apart to come closer) |

A small camera preview in the corner shows what the tracker sees.
[room-orbiter-scroll](../room-orbiter-scroll/README.md) is the follow-up that does all of this,
zoom included, with one hand.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```sh
npm install
npm run dev
```

Open it in Chrome and allow the camera. The hand model is downloaded from the internet when the
page loads, so you need a connection (see `src/hands/config.js` to run it offline).

## Tuning

Everything that "feels" off is in `src/hands/config.js`: how hard you have to pinch, how much
arm movement covers the screen, how smooth or jittery the cursor is, and how fast it orbits.
Each value has a comment explaining what it does.
