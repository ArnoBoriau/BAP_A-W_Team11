# Proof of concept v4: Room, together, by hand

v3, but played with one hand in the air instead of a mouse. A webcam follows your hand (MediaPipe,
from `tests/room-orbiter`): a cursor follows your palm, a pinch is a click, and pinch and move
turns the house. The mouse keeps working next to it.

What's new compared to [v3](../proof-of-concept-v3/README.md):

- hand tracking, with all the tuning in `src/hands/config.js`
- zoom isn't a hand gesture yet (use scroll); that came in agora

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link it prints, choose **This Mac** and click **Open both windows**. Press **P** in a
window to pretend someone is standing in front of it. For two MacBooks, the checklist and what to
do when something goes wrong, see [TESTME.md](TESTME.md).

Next: [agora](../../agora/README.md), which is v4 on the designer's real house.
