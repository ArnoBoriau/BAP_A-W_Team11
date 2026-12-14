# Concept walkthrough v2

A 3D walkthrough of the event with the installations in place: the entrance, a 50 m corridor with
two kiosk screens, and an installation in the hall at each end (two walls facing each other, the
game on one screen and the particles on the other).

You can't play it. The screens show what [proof of concept v3](../../demo/proof-of-concept-v3/README.md)
looks like, played by a script: one hall sends a material, the other puts it on the house, the
roles swap. When the house is finished, it moves to the kiosks in the corridor.

## Open it

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

In this folder, run `npm run dev`. It opens `http://localhost:5173` by itself. No `npm install`
needed.

Or in VS Code: install the *Live Server* extension, right-click `index.html` → *Open with Live
Server*.

## What's in it

- `index.html`, `style.css`: the page and its panels
- `main.js`: the 3D scene, the installations, the controls
- `catalogue.js`, `catalogue.data.js`, `textures/`: materials copied from v3, so they look the same
- `house3d.js`: the 3D house shown on the screens
- `particles.js`, `anim.js`: placeholders for the particles and the screen animations
