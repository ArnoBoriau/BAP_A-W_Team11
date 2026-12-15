# Proof of concept v3: Room, together

v2 in the A@W look, following the designer's wireframes.

What's new compared to [v2](../proof-of-concept-v2/README.md):

- the look from our styleboard: dark background, off-white text, agora. blue, Poppins and Manrope
- the screens and the text follow the user flow of the wireframes in Figma, with Hall A and Hall B
- **particles screens**: an extra screen per hall that shows what the chosen materials do (from
  `tests/material-particles`, engine in [src/particles](src/particles/README.md))
- the materials as data rows ([src/data](src/data/README.md))

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link it prints, choose **This Mac** and click **Open both windows**. Press **P** in a
window to pretend someone is standing in front of it. For two MacBooks, the checklist and what to
do when something goes wrong, see [TESTME.md](TESTME.md).

Next: [v4](../proof-of-concept-v4/README.md).
