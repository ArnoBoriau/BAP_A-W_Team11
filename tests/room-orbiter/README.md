# Room orbiter

**The question:** can you control the 3D room with your hands instead of a mouse?

The [room changer](../room-changer/README.md), but with the webcam following your hands
(MediaPipe). Pinch to pick a surface or press a button, pinch and drag to turn around the room,
pinch with both hands to zoom. The mouse still works too.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open it in Chrome and allow the camera. It needs internet (the hand model is downloaded when the
page loads). If it feels off, the tuning is in `src/hands/config.js`.

**Ended up in:** [v4](../../demo/proof-of-concept-v4/README.md) and agora. The follow-up is
[room-orbiter-scroll](../room-orbiter-scroll/README.md).
