# Material particles (in the game)

Started as a copy of `tests/material-particles/src` (the data, the engine and the canvas renderer),
without its test page. `ui/ParticlesScreen.jsx` shows it full screen at
`?screen=particles&side=A|B`. How a move becomes particles is in `tests/material-particles/README.md`.

What's new here, not in the test (yet):

- `catalogue.js`: every material in the game gets its own reading (the five characteristics),
  read from how it looks: its texture family gives a base, the row's settings shift it (pores,
  joints, transparency, gloss, grain, how dark it is). The hand-tuned materials in
  `data/materials.js` keep theirs; a row can borrow one or set its tags (`particles`).
- `sides.js`: what each hall's screen shows as the turn goes (a picked material, a sent one, a
  place being tried, the placed move).
- A move without an element: a material that has no place yet. Its behaviour is `material`
  (`data/behaviours.js`), a pattern that fills the screen (`engine/patterns.js`), and
  `resolve`/`explain` accept it. `adapters.js` has `fromPocMaterial` for it.
- `render/swarm.js` moves the particles (after `tests/dots-lines`): a spring to their home plus a
  flow field, tight right after a choice and loose while nothing happens, and lines between particles
  that drift close. The constants at the top (`GATHER`, `LOOSEN`, `SPRING`, `DAMPING`, `FLOW`,
  `REACH`, `ROWS`) are the ones to tune.
- `render/canvas.js` draws them as square pixels on a grid. Sending or receiving a material plays the
  material laser over the whole screen (`swoosh`), the same moment as on the player's screen
  (`ui/MaterialLaser.jsx`): one diagonal front from the top-right corner (`landsAt` in
  `src/config/laser.js`, which also has the shared timing), the material's own colours as a pixel
  mosaic right behind it (`textures/pixels.js`), and a dashed scanner window with the same tag
  (`scanTag`). Tune `BREAK`, `MOSAIC`, `DRAG`, `WINDOW`. Any other choice is a morph (`show`).
  `dispose()` lets React unmount it.
- `render/tracker.js` puts recognition boxes on the particles, as if a computer is looking at them. How
  many, how big and how long: `KINDS`. `drawBox` draws one; the material laser on the player screens
  draws its boxes with it too.

When you tune the test, port the changes by hand rather than copying the folders over, or these get
lost.
