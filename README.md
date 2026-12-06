# BAP Team 11 × ARCHITECT@WORK: code

All the code of our bachelor project in one repository: the installation (**agora.**), the proofs
of concept that led to it, the small tests behind them, the concept walkthroughs and the project
blog.

## Start here

The current version is **[`agora/`](agora/)**: two halls, two screens, one house. One player picks a
material, the other puts it somewhere in the designer's house, the roles swap, and a particles
screen in each hall shows what the materials do. It's played with one hand in the air (or a mouse).

```bash
cd agora
npm install
npm run dev
```

Open the printed URL → **This Mac** → **Open both windows**. Press **P** in a window to pretend
someone is standing in front of it. The full guide is in [agora/README.md](agora/README.md), the
test-session checklist in [agora/TESTME.md](agora/TESTME.md).

## How the repository is built (mono-repo)

One git repository, many projects. Every project is **standalone**: its own `package.json`, its own
`node_modules`, its own `npm run dev`. There's no root `package.json` and no npm workspaces, so the
projects don't share code at runtime. When a later version builds on an earlier one, the code was
copied forward on purpose. A test or an old proof of concept stays exactly as it was, so you can
always go back and see what worked.

```
BAP_code/
├── agora/            the installation: current version, the one to run
├── archive/          the website for afterwards: the houses built at the event (Supabase)
├── demo/             the proofs of concept that led to agora, oldest first
│   ├── proof-of-concept      v1: one room, take turns choosing a place and a material
│   ├── proof-of-concept-v2   giver/placer roles, a house of five rooms, room per room
│   ├── proof-of-concept-v3   the A@W look, the wireframe flow, particles screens
│   └── proof-of-concept-v4   v3 played by hand (MediaPipe hand tracking)
├── tests/            small experiments, one question each (see the table below)
├── walktrough/       3D walkthroughs of the concept at the event (no build step)
│   ├── demo_walktrough       entrance, corridor and the pavilions at both ends
│   └── demo_walktrough-v2    the halls with the installations, playing a scripted game
└── BAP11_blog/       the project site for the teachers (Astro + Notion): research,
                      process, feedback, team, time tracking, planning
```

How it grew:

```
tests ──► demo/proof-of-concept ──► v2 ──► v3 ──► v4 ──► agora
(room-changer, pulse-presence,          ▲             ▲
 window-test, websockets…)       dots-lines,    room-orbiter
                                 material-particles  (hands)
```

agora is v4 on the designer's Blender house instead of a generated floor plan.

### The tests

| Folder | What it tries out |
| --- | --- |
| `room-changer` | the React Three Fiber room: materials, procedural textures, camera |
| `room-orbiter` | orbit and select in the room with hand gestures (MediaPipe Hand Landmarker) |
| `pulse-presence` | two windows kept in sync with a `BroadcastChannel`; a screen pulses when someone stands at the other one |
| `window-test` | a launcher that opens one window per screen, each with its own camera |
| `websockets` | two clients talking through a local WebSocket server (the base of the two-MacBook mode) |
| `body-test` | body tracking (pose) driving a three.js façade |
| `multiplayer-choices` | a group votes by where they stand (ml5 MoveNet, up to 6 people) |
| `qr-test` | vote with your phone through a QR code |
| `dots-lines` | particle visuals that answer a choice: dots, and lines between close dots |
| `material-particles` | the side-screen animation of a move: what a material does on an element |
| `creative-visual` | a GPU particle simulation in shaders |
| `street-test` | after the event: every home built, in a row along a street |

### Branches

`main` is stable. Each piece of work gets its own branch (`dev`, `poc`, `poc-design`,
`poc-gestures`, `agora`, `agora-feedback`…) and is merged into `main` through a pull request.

## Running any project

Each project runs on its own. You need [Node.js](https://nodejs.org) (20 or newer).

```bash
cd <project>      # e.g. tests/dots-lines
npm install       # once: node_modules isn't in the repository or the zip
npm run dev       # most projects; tests/websockets uses npm start
```

The walkthroughs need no install: `npm run dev` there serves the folder as it is.

Most projects have their own README with more. Projects that use the camera need `localhost` or
https.

## Not included

- `node_modules/`: run `npm install` in the project.
- `dist/` and `.vercel/`: build output, made again by `npm run build`.
- `BAP11_blog/.env`: the Notion keys. Copy `.env.example` to `.env` and fill it in (see
  [BAP11_blog/README.md](BAP11_blog/README.md)).
