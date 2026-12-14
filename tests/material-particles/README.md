# Material particles

**The question:** how do we turn a move in the game into particles that show what a material
*does*?

The side screen's animation, built step by step after our FigJam board (BAP - Jam, "Step by step").
A move (which material, on which part of the house) decides where the particles go and how they
look and move. The same material looks different on a window than on a floor. The numbers and the
material data are first guesses.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Pick a room, part, material and version at the bottom left and press **Send**, or press `n` for
a random move. The top left explains why it looks the way it does. Open a second tab: a move sent
in one shows the same in both. Keys: `n` random move · `space` pause · `h` hide everything ·
`f` fullscreen.

**Ended up in:** the particles screens in [v3](../../demo/proof-of-concept-v3/README.md) and
agora (`src/particles/`).
