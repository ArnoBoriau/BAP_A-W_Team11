# BAP Team 11 × ARCHITECT@WORK

This is the code for our bachelor project (BAP) at school, made for ARCHITECT@WORK. We built an
interactive installation for the event: two players in two halls build a house together, one
picking materials and the other placing them, while a particles screen next to each of them shows
what those materials actually do.

The installation itself is **[agora.](agora/README.md)**. That's the part that matters most, and the
folder to open first if you just want to see what we made.

## What's in here

Everything we made for the project lives in this one repo, but not every folder matters equally.
Each project has its own README with the details and how to run it. Never installed Node.js or
used a terminal before? Start with [the prerequisites](PREREQUISITES.md).

### [agora.](agora/README.md)

The installation: two screens, one house, played with one hand in the air (or a mouse if there's
no camera). This is the main thing we made. The checklist we use during test sessions is in
[agora/TESTME.md](agora/TESTME.md).

### [archive](archive/README.md)

The website for after the event, a bit like a Spotify Wrapped for the installation. Every house
people built at agora is saved, and the archive puts them all in one street: visitors can find
the house they made, see how it grew move by move, and walk through it. It's online through
Vercel: <!-- TODO: archive URL -->

### [BAP11_blog](BAP11_blog/README.md)

Our project blog, so our teachers can follow along. We keep everything in Notion (logbook, hours,
planning, team), and this site turns that into a blog through the Notion API, so we never write
anything twice. It's also online through Vercel: <!-- TODO: blog URL -->

### [installer](installer/README.md)

Turns agora into a single zip the client can run without ever opening a terminal. They
double-click `Agora`, and it sets up everything it needs, starts the game and gives them a link
for the second computer. It works on both Mac and Windows, and we've tested it on both. If agora
is ever set up at the event without us there, this is how.

### The rest

How we got there. You don't need any of it to run agora, but it shows the process.

- **demo/** holds the proofs of concept that came before agora:
  [v1](demo/proof-of-concept/README.md), [v2](demo/proof-of-concept-v2/README.md),
  [v3](demo/proof-of-concept-v3/README.md) and [v4](demo/proof-of-concept-v4/README.md).
- **walktrough/** has two 3D walkthroughs that show what the concept would look like at the event:
  [v1](walktrough/demo_walktrough/README.md) and [v2](walktrough/demo_walktrough-v2/README.md).
- **tests/** is a set of small experiments, each one answering a single question (see
  [the tests](#the-tests) below).

## How the repo is set up

It's a monorepo, but a simple one: there's no root `package.json` and no workspaces. Each project
has its own `package.json`, its own `node_modules` and its own `npm run dev`, and the projects
don't share any code. When a newer version built on an older one, we copied the code over, so an
old proof of concept or test still runs exactly the way it did back then.

```
BAP_code/
├── agora/            the installation (the one to run)
├── installer/        packs agora into a double-click app for Mac and Windows
├── archive/          the street of houses built at the event (Supabase)
├── BAP11_blog/       the project site for the teachers (Astro + Notion)
├── demo/             proofs of concept, oldest first
│   ├── proof-of-concept      v1: one room, take turns choosing a place and a material
│   ├── proof-of-concept-v2   giver/placer roles, a house of five rooms
│   ├── proof-of-concept-v3   the A@W look, the wireframe flow, particles screens
│   └── proof-of-concept-v4   v3, but played by hand (MediaPipe)
├── walktrough/       3D walkthroughs of the concept (no build step)
│   ├── demo_walktrough       entrance, corridor and the pavilions at both ends
│   └── demo_walktrough-v2    the halls with the installations, playing a scripted game
└── tests/            small experiments (see below)
```

Roughly how it grew:

```
tests ──► demo/proof-of-concept ──► v2 ──► v3 ──► v4 ──► agora
(room-changer, pulse-presence,          ▲             ▲
 window-test, websockets…)       dots-lines,    room-orbiter
                                 material-particles  (hands)
```

agora is basically v4, but on the designer's Blender house instead of a generated floor plan.

### The tests

| Folder | What we tried |
| --- | --- |
| [`room-changer`](tests/room-changer/README.md) | the React Three Fiber room: materials, procedural textures, camera |
| [`room-orbiter`](tests/room-orbiter/README.md) | orbiting and selecting in the room with hand gestures (MediaPipe) |
| [`room-orbiter-scroll`](tests/room-orbiter-scroll/README.md) | the same, but with one hand only, zoom included |
| [`pulse-presence`](tests/pulse-presence/README.md) | two windows in sync over a `BroadcastChannel`; one pulses when someone stands at the other |
| [`window-test`](tests/window-test/README.md) | a launcher that opens one window per screen, each with its own camera |
| [`websockets`](tests/websockets/README.md) | two clients talking through a local WebSocket server (the base of the two-computer mode) |
| [`body-test`](tests/body-test/README.md) | body tracking driving a three.js façade |
| [`multiplayer-choices`](tests/multiplayer-choices/README.md) | a group votes by where they stand (ml5 MoveNet, up to 6 people) |
| [`qr-test`](tests/qr-test/README.md) | voting with your phone through a QR code |
| [`dots-lines`](tests/dots-lines/README.md) | particle visuals that react to a choice |
| [`material-particles`](tests/material-particles/README.md) | the side-screen animation: what a material does on an element |
| [`creative-visual`](tests/creative-visual/README.md) | a GPU particle simulation in shaders |
| [`street-test`](tests/street-test/README.md) | every house built, in a row along a street (became the archive) |

### Running a project

Every project runs the same way. If these commands mean nothing to you yet, the
[prerequisites](PREREQUISITES.md) explain each step.

```bash
cd <project>      # e.g. tests/dots-lines
npm install
npm run dev       # tests/websockets uses npm start
```

The walkthroughs don't need an install, `npm run dev` just serves the folder. Anything that uses
the camera has to run on `localhost` or over https. Most folders have their own README.

## Branches

`main` is the stable one. Everything else is a branch per piece of work (`dev`, `poc`,
`poc-design`, `poc-gestures`, `agora`, `agora-feedback`, …) that gets merged into `main` with a
pull request.

## What's not in the repo

- `node_modules/`, so run `npm install` in whichever project you open.
- `dist/` and `.vercel/`, which `npm run build` makes again.
- The `.env` files with keys (Notion for the blog, Supabase for agora and the archive). Each
  project has a `.env.example` to copy, and its README explains what goes in it.
