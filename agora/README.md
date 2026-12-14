# agora.

agora is the installation we made for ARCHITECT@WORK. Two people, each in a different hall,
build one house together without ever meeting. One of them picks a material and sends it over;
the other one gets it and decides where in the house it goes. Then the roles swap. Next to each
player, a particles screen shows what the materials do.

You play it with one hand in the air: a webcam follows your hand, and a pinch is a click. The
mouse works too, which is handy when you're testing.

The house is the designer's own Blender model. Every house that gets built is saved, and the
[archive](../archive/README.md) shows them all afterwards.

> **Setting agora up at the event? You don't need this README.** Use the Agora app from the
> [installer](../installer/README.md): you double-click it and it does everything by itself, no
> terminal, no Node.js. It comes with its own "Read me first" with the steps. This README is for
> us (and whoever picks up the code after us): how the game works, how to run it while working on
> it, and how to change the house and the materials.

**Contents**

- [How a game goes](#how-a-game-goes)
- [Run it from the code](#run-it-from-the-code)
- [At the event](#at-the-event)
- [Changing the house and the materials](#changing-the-house-and-the-materials)
- [How it works](#how-it-works)
- [Where it came from](#where-it-came-from)

---

## How a game goes

Each player stands in a **hall** (Hall A and Hall B) in front of a screen. One of them is the
**giver** (chooses materials), the other the **placer** (designs the house). The screens follow
the user flow from the designer's wireframes in Figma (*BAP - Design → Wireframes*).

| Step | Giver | Placer |
| --- | --- | --- |
| 1 | Waiting for the other person | same |
| 2 | "Hall B has joined!" and how a round works (5 s) | same |
| 3 | "It's your turn to choose a material": picks one by category, "Send to Hall B" | "It's your turn to design": the house, waiting for a material |
| 4 | "Your material is on its way" | "A material has arrived": picks a part of the house, "Apply my selection" |
| 5 | sees what the other hall did with it (6 s, can look around), then "Next up: your turn to design" | "It's your turn to choose a material" |
| 6 | the roles have swapped | the roles have swapped |

The placer can put the material on any part of the house, on any floor or outside. The house is
finished once every part is filled in. **Restart game** on the launcher starts the next house.

### Your hand

When someone steps up to the screen, a drawn hand first shows them what they can do, one gesture
at a time. If they then don't do anything for a while, a small reminder in the corner plays it
again.

| Gesture | Does |
| --- | --- |
| Hold up a hand | a cursor follows your palm |
| Pinch (thumb + index) and let go | press the button under the cursor, or pick the part of the house under it |
| Pinch or make a fist and hold still | the same press, without opening your hand |
| Pinch and move | turn the house around (only when the pinch starts on the house) |
| Move your hand closer to the camera, or further away | zoom in and out |
| Make a fist and move | move the house along with your hand |

Only one hand is tracked. Next to the house, the **floor buttons** (▲ / ▼) step through the
ground floor, the upper floor and the whole house from outside, and **Outside** jumps straight
there. With the mouse: drag to turn, right-drag to move, scroll to zoom.

---

## Run it from the code

This is for working on agora. At the event, the [Agora app](../installer/README.md) does all of
this for you: it installs what's needed, builds the game, starts it, and shows the link for the
second computer on its own page.

New to Node.js, npm or the terminal? Read [the prerequisites](../PREREQUISITES.md) first.

For a real test session there's a step-by-step checklist with troubleshooting in
[TESTME.md](TESTME.md).

Once, in this folder:

```bash
npm install
```

Then start it:

```bash
npm run dev
```

Open the `http://localhost:5173` link it prints. That's the **launcher**: the start page where
you choose how the two players are connected.

### On one computer

Choose **One computer** and click **Open both windows** (or open `?player=A` and `?player=B`
yourself). Allow pop-ups if only one window opens. Put the windows side by side or drag each one
to its own screen, and press `F` for fullscreen. The two windows talk to each other directly in
the browser, no server needed.

Both windows share the webcam, so only the window you clicked last follows your hand. Press **P**
in a window to pretend someone is standing in front of it, so you can test on your own.

### On two computers

This is how it runs at the event: one computer per hall (the Agora app works the same way, see
[installer: Two computers](../installer/README.md#two-computers)). Only the first computer runs the code;
the second one just opens a link in Chrome, nothing to install there. Mac and Windows can be
mixed.

1. Put both computers on the same Wi-Fi. School and guest networks sometimes block devices from
   seeing each other; a phone hotspot always works.
2. On the first computer, run `npm run dev` and open `http://localhost:5173`. Choose
   **Two computers** and click **Open player A**.
3. On the second computer, open the link the launcher shows
   (`https://<ip-of-the-first-computer>:5173/?player=B`).

The second computer's browser warns that the connection isn't private. That's because we use a
self-signed certificate for testing: choose *Advanced → Proceed* (Chrome) or *Show details →
visit this website* (Safari). It has to be https, because browsers only allow the camera on
https or on `localhost`.

`npm run dev` opens itself to the Wi-Fi on its own (`relay.js`): next to the localhost link it
prints `[relay] open to the Wi-Fi: https://<ip>:5173`. `https://<ip>:5273` works too, as a spare.
`npm run dev:lan` still works as well and runs the whole dev server on https.

The left panel says "Over the network" at the bottom, or "Can't reach the server, retrying…" when
the connection drops. It reconnects on its own.

### The built version (what the app runs)

The Agora app doesn't run the dev server but a build of the game. To try that build yourself:

```bash
npm run build
npm run serve
```

`scripts/serve.mjs` serves the build with everything the dev server has (the relay, saving
houses, the materials, the database console). It listens on two addresses: `http://localhost:4173`
for this computer (no certificate warning, since `localhost` may use the camera without https)
and `https://<ip>:4174` for the other computer. Both end up in the same game.

If the other computer types the wrong port (`<ip>:4173`, or `<ip>:5173` from the dev server), it
still ends up on the right one. When the dev server runs at the same time, whichever starts first
gets `<ip>:5173`.

The client never types any of this: the [installer](../installer/README.md) packs the committed
code of this folder into the app, and the app runs these same two steps (and `npm ci`) by itself.
So a change here only reaches the client once it's committed and you've made a new zip.

### Testing tools

- **Dev mode** (button at the bottom of the launcher, or `?screen=dev`): the house on its own, to
  test the surfaces fast. No other hall, no waiting: you always place, and a new material is there
  as soon as you've placed one. `1`–`9` / `0` jump between the rooms and the outside, `←` `→` go
  to the previous / next room, `space` gives another material, `R` starts the house again.
- **Database console**: type `dev` on the launcher. A simpler table editor for the materials and
  the houses in Supabase (only on the computer that runs the server).
- `?calibrate` on a player's URL shows the live hand size, to set up zooming by hand (see
  `zoom.homeSize` in `src/hands/config.js`).
- `?perf` on a player's URL shows frames per second, for the page and for the hand tracker.

---

## At the event

This is how the game behaves once it's running, from the code or from the Agora app: it's the
same game.

### Waiting for each other (the pulse)

The game only plays while **someone is standing at each screen** (or the computer fills in, see
below). Until then a waiting screen covers the house. Nothing is lost; the turn just pauses.

| Your screen shows | When |
| --- | --- |
| Step in front of the screen | nobody is here |
| **Come closer**, with a pulse in the other hall's colour | the other hall is here, waiting for you |
| Waiting for the other person | you're here, the other hall is empty |
| **Jump in! Hall X is playing alone**, with a pulse | the other hall is playing with the computer |
| Hall X has joined! / The computer has joined! and how a round works | both are playing; it fades out after 5 s |

"Here" means close to the screen, facing it, and standing still for 1.5 s, so someone walking past
doesn't start a game. Looking away for less than 3 s doesn't pause it. The ring on the waiting
screen fills up while it makes sure you're really there. If the camera is blocked, a player always
counts as here.

### The computer fills in an empty hall

There is no switch for this; the computer comes and goes on its own.

- **Nobody in the other hall** for 6 s while you're here: "The computer has joined!", and it plays
  the other hall, taking a second or two per move.
- **The other player walks away mid-game**: "Hall B left · The computer takes over", straight away.
- **Someone steps up in the other hall**: their screen said "Jump in! Hall A is playing alone".
  Once they're standing there, the computer steps aside ("A real person joined · Hall B takes over
  from the computer") and they carry on with the same house.

### Seeing the other player

In the top right corner, like a video call, you see the other player. Not their video, but an
abstract figure: a round head, a soft body and arms, blurred into a glow. You can see them wave,
nod or lean in, but not who they are. A small inset shows you as they see you.

Each window tracks its own player with the webcam (ml5 MoveNet). **The video never leaves the
computer.** Only 17 points (the joints) are sent to the other hall, about 20 times a second.
There's no face, skin, clothing or background to send.

For a real test, use one camera per screen: two windows on one laptop share the same webcam.

### Particles screens

Each hall can have one or more extra screens with only particles on them: **side A** follows player
A, **side B** player B. Add as many as there are screens to fill:

- on one computer: **+ Particles hall A** / **+ Particles hall B** on the launcher (each click
  opens a new window), or open `?screen=particles&side=A` (or `B`)
- on two computers: the launcher's last step has the same buttons, plus the links to open on any
  other computer on the Wi-Fi (`https://<ip>:5173/?screen=particles&side=B`)

The particles react to every click, not only to the finished moves:

| What happens | Giver's side | Placer's side |
| --- | --- | --- |
| The giver clicks a material (not sent yet) | that material, no shape yet | the last move |
| The giver sends it | keeps the last one clicked | receives it: the same field |
| The placer picks a part (not applied yet) | the material | takes on the shape of that part |
| The placer applies it | the move as placed | stays (it was already showing it) |

After a choice the particles gather into its shape. When nothing happens, for example while
waiting for the other hall, they loosen up and drift around that shape, carried by a current that
depends on the material. Dots that drift close together get joined by lines that come and go.

Particles screens only listen. They never count as a player and can be opened or closed at any
time; one that opens late shows where its hall is right away. Keys: `f` for fullscreen, `h` to hide
the caption. The engine is in `src/particles/` ([its README](src/particles/README.md)).

### Offline

The fonts are bundled, so they work without internet. The hand tracking model is not: it loads
from jsDelivr and Google. For an offline event, copy it into `public/` (see
`src/hands/config.js`) and make a new zip with the installer. Houses that can't be saved because
there's no internet are kept and sent later, also after a restart (in `houses/` here, or in the
app's own folder when it runs from the Agora app).

---

## Changing the house and the materials

### The house

The house is the designer's Blender model, exported as `public/models/house.glb`. To update it,
export a new `house.glb` over it (glTF Binary, default settings). `npm run dev` and
`npm run build` first run `npm run house` (`scripts/house-manifest.mjs`), which reads the model and
writes `src/config/house.manifest.json`: every mesh's name and position. The game is built from
that.

`house.glb` is the export of `3D-house-facades.blend`: `3D-house-code.blend` with each façade split
into its flat stretches of wall (one object per plane, with the window reveals in the plane they're
in).

Export from Blender with **Apply Modifiers** on: the stairs and the front door's slats are arrays,
and without it only their first step / slat comes along.

The model is made for the game: every surface a player can fill in is its own mesh, named after
what it is. One mesh is one surface, so the code never has to cut or split anything
(`src/config/room.js`):

| In the model | In the game |
| --- | --- |
| `Floor_<Room>` (`Floor_Living`, `Floor_KidsRoom`…) | a room's floor; these are the rooms of the house |
| `Wall_<Room>_<Side>`, numbered when a room has more than one on a side (`Wall_KidsRoom_South_2`) | a room's wall: only its inside face, with its openings in it |
| `Facade_<Side>_<Storey>_<n>` (`Facade_West_Ground_2`) | the outside of a wall: each flat stretch is its own surface, numbered north to south / west to east |
| `Window_<Room>_<Side>[_n]` | a window frame: drawn with its room's wall (takes the wall's material, folds with it) |
| `Glass_<Room>_<Side>[_n]` | the window itself, one surface each: takes any material (plastic windows are fine) |
| `WallCore_Ground`, `WallCore_Upper` | the tops of a storey's walls: scenery, folds down with the walls of the storey in focus |
| `Floor_Ground_Slab`, `Floor_Upper_Slab` | the outside: foundation and canopy (the slabs under the room floors) |
| `Roof`, `Parapet_Roof_*`, `Porch_*` + `Steps_Front_*`, `Terrace_Patio` | the outside: roof, parapets, porch, terrace |
| furniture: everything else not listed below (`Dining_Chair_O1`, `Kids_Bed`, `Outdoor_Table`…) | a surface in the room it stands in (outside when it's in none) that takes any material. Pieces whose names only differ in their number (`Dining_Chair_O1` … `_W3`, `Kitchen_Stool_1` … `_3`) are one set and get one material together |
| `Door_*`, `Curtain_*`, `Blind_*`, `Stairs*`, `Stairwell_*`, `Balcony_*`, `Support_Post_*` | scenery: always white plaster; doors and curtains go with the nearest room wall and fold with it |
| `Ground_Terrain`, `Unused_Hidden_Block` | left out (the house stands on the plinth) |

Room names in `Floor_`, `Wall_`, `Window_` and `Glass_` must match (`KidsRoom` everywhere). A new
room in the model is a new floor plus its walls. The name players see comes from `ROOM_LABELS` in
`room.js`, or from the model if it's not in there.

The faces are one-sided, so only their front shows. While a room is in focus, the storeys above
it are hidden, and on its storey the walls between the camera and the room fold down: the room's
own walls when the camera is behind them, the façades (and other rooms' outer walls) when the
camera is outside them, and the other rooms' inside walls always. That way the overview reads like
a floor plan.

### The materials

The materials are in Supabase (Table Editor → `materials`, or the database console). Change a name
or colour, hide one or add one there, no code needed. How it works:
[src/data/README.md](src/data/README.md). Without Supabase, the game uses the copy that's in the
code.

```
Supabase ──► material-store.js (dev server) ──► src/data/catalogue.js ──► src/config/materials.js ──► the game
                                                         ▲
                                  src/data/fallback/ ────┘ when Supabase can't be reached
```

`PICKS` in `src/state/game.js` is how many materials the giver sends each turn: **1** now. Set it to
3 for the wireframes' "choose three, the other hall uses one of them": the placer then picks one of
the three. All the text on screen follows `PICKS`.

### Saving houses for the archive

Every placement is saved to Supabase, so the [archive](../archive/README.md) website (which has
the Supabase setup) can show the house. Copy `.env.example` to `.env.local` and fill it in. Without
it, the game plays just the same and saves nothing. The installer puts these keys in the app
unless you make it with `--no-keys`, so the client doesn't have to set anything up.

- `src/state/saveHouse.js`: after each placement, the player window sends the house to `/api/house`.
- `house-store.js`: the dev server writes it to Supabase with the secret key, so the key never
  reaches a browser. A copy goes into `houses/` first, so with no internet at the event it's sent
  later.

One game is one house. **Restart game** on the launcher starts the next one. **Restart and clear
archive** also deletes every saved house (it asks twice, and only works on the computer that runs
the server); the next house is number 1 again.

---

## How it works

### The game

- `src/state/game.js`: the game as plain data plus a reducer (giver/placer, turns, what's on each
  surface). `applyPlacement` holds the rules.
- `src/state/GameState.jsx`: runs the reducer in each window and sends the full state after every
  change. The newest `version` wins. A window that opens, reloads or reconnects says hello, and the
  other window sends it the current state. This is also where the computer joins and leaves.
- `src/state/computer.js`: the computer's moves (random materials that fit; one of the materials it
  got, on a place where it fits and changes something).
- `src/App.jsx`: picks the screen per turn: the giver gets `GiveScreen`, the placer gets the house
  and `PlacePanel`. The house stays loaded (paused, hidden) while giving, so swapping roles doesn't
  rebuild it.

### The screens

- `src/ui/Launcher.jsx`: the start page.
- `src/ui/GiveScreen.jsx`: the giver's full-screen picker (category tabs), then "on its way".
- `src/ui/PlacePanel.jsx`: the placer's panel: the material they got and where it goes.
- `src/ui/Interlude.jsx` + `useInterlude.js`: between turns, the reveal and "your turn to …". This
  is local timing: the game has already moved on, so a quick other hall's material is simply there
  when it ends.
- `src/ui/MaterialLaser.jsx`: the scanner animation when a material is sent or arrives.
- `src/ui/Notices.jsx`: "Materials have arrived", "Hall B left", "A real person joined".
- `src/ui/WaitingScreen.jsx`, `Pulse.jsx`, `ParticleBackdrop.jsx`: the waiting screen.
- `src/ui/HandIntro.jsx`, `HandReminder.jsx`, `Controls.jsx`: explaining the gestures.
- `src/ui/FloorButtons.jsx`: ▲ / ▼ and Outside (the views are `VIEWS` in `src/config/room.js`).
- `src/ui/PresenceTile.jsx`: the video-call tile with the other player.
- `src/ui/ParticlesScreen.jsx`: a particles screen.
- `src/ui/LoadingScreen.jsx`, `DevScreen.jsx`, `DbConsole.jsx`, `PerfMeter.jsx`: the rest.

### The house and the materials

- `src/config/room.js`: what the game makes of the model: surfaces, rooms, views.
- `src/scene/`: the 3D house. Only the placer can click surfaces, and only when the material fits.
  Mirrors get a reflection of their own (`MirrorProbe.jsx`).
- `src/data/`: the materials as rows, from Supabase or the fallback. `src/config/categories.js`
  holds the categories, `src/config/materials.js` turns rows into materials, and
  `src/textures/families.js` draws them: one painter per family (planks, osb, terrazzo…), coloured
  and set up per row. The particles show a stand-in from the material's category
  (`particleMaterial` in `src/particles/adapters.js`).
- **Glass** is the one exception to "one surface, one material". It isn't a finish on one side of a
  wall but goes *through* it (`through: true` in `materials.js`): it opens that wall through both
  sides and fills it with one pane. The finishes underneath are kept (`game.glazing` is separate
  from `game.config`), so covering either side again closes the glass and the other side gets its
  own material back.

### Hands

- `src/hands/handTracker.js`: camera → hand landmarks (MediaPipe Hand Landmarker) → cursor, pinch,
  fist, tap, drag and zoom.
- `src/hands/config.js`: all the tuning: which part of the camera image covers the screen, how
  hard you have to pinch, smoothing, speeds, zoom. If something "feels" wrong, it's probably fixed
  here.
- `src/hands/HandInput.jsx`: the cursor and pressing buttons. The camera image is never shown.
- `src/scene/HandControls.jsx`: turning, moving, zooming, hovering and picking in the house.

The hand tracker and the body tracker (presence and the figure) each run their own model on the
same camera.

### Presence and the other player

- `src/presence/presence.js`: decides whether the player is really standing at the screen. The
  result (`here`) goes along with every game message.
- `src/presence/tracking.js`: camera + pose model → 17 points per frame.
- `src/presence/poseLink.js`: sends and receives those points between the halls.
- `src/presence/figure.js`: smooths the points and draws the abstract figure.

### Network

- `src/net/transport.js`: one small interface over two ways of talking: a `BroadcastChannel` (one
  computer) and a WebSocket (two computers). The mode comes from `?net=network` in the URL; a page
  opened from another computer always uses the network.
- `relay.js`: the WebSocket relay from `tests/websockets`, built into the dev server
  (`wss://<host>/relay/<channel>`). It passes every message on to the other windows on the same
  channel. The game and the figures each have their own channel.
- `scripts/serve.mjs`: the same, for the built version.

---

## Where it came from

agora is the fifth version. Each one is still in [`demo/`](../demo/) and still runs:

- [v1](../demo/proof-of-concept/README.md): one room, take turns choosing a place and a material.
- [v2](../demo/proof-of-concept-v2/README.md): the giver and placer roles, a house of five rooms.
- [v3](../demo/proof-of-concept-v3/README.md): the A@W look, the flow from the wireframes, and the
  particles screens (from `tests/material-particles`).
- [v4](../demo/proof-of-concept-v4/README.md): v3 played by hand (the hand tracking from
  `tests/room-orbiter`).
- **agora**: v4 on the designer's Blender house instead of a generated floor plan, with zoom by
  hand, the gesture intro and saving to the archive. The [installer](../installer/README.md)
  makes it into an app the client can run without us.

The look comes from our styleboard: the black box (near-black background, off-white text, thin
lines, square shapes), agora. blue for the one action and the active turn, uppercase Poppins for
titles and labels, and Manrope for running text. The house is white plaster, like an architect's
white model, on a dark stage; only the part you point at or picked gets an outline. The colours
and fonts match the [blog](../BAP11_blog/README.md) (`src/styles/global.css`).
