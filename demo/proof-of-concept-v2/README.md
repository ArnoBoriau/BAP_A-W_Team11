# Proof of concept v2: Room, together

Two players, two screens, and the screens are **not** the same. The house has five rooms (living
room, bathroom, bedroom, kitchen, hallway; see `src/config/room.js`) in an L-shaped plan, and an
outside (its six façades). The house
starts as a line drawing in 3D: nothing is filled in, every surface is see-through white with
crisp dark outlines and dark wall tops (`src/scene/blueprintMaterial.js`). The
game goes room per room: it stays in the living room until every surface there is filled in, then
moves to the bathroom, the bedroom, the kitchen, the hallway and finally the outside. When the outside is done, the house is
finished.
Each turn:

1. The **giver** gets a full-screen picker: *pick a material for the bathroom*. The giver knows the
   room, but never sees the house, only (afterwards) where their material ended up.
2. The **placer** sees the house. They get the material and choose where it goes in that room (its
   floor or a wall; glass only fits walls), or on which façade for the outside. On the outside turn
   the house is shown closed, so the façades are visible. Clicking a surface previews it there (the new material
   fades in); **Place it** confirms.
3. The roles swap and the next turn starts. To keep the roles fixed (A always gives, B always
   places), set `SWAP_ROLES = false` in `src/state/game.js`.

What changed from v1: in v1 both screens showed the same room and one player picked the location
first, the other the material. v2 turns that around and splits the screens by role.

v2 uses its own channels (`poc2-…`), so a v1 window that's still open doesn't interfere.

Built on these tests:

- `tests/room-changer`: the React Three Fiber room, materials, procedural textures and camera.
- `tests/pulse-presence`: two windows kept in sync with a `BroadcastChannel` (no server).
- `tests/window-test`: a launcher that opens one window per screen.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

Step-by-step for a test session (checklist and troubleshooting): see [TESTME.md](TESTME.md).

```bash
npm install
```

The launcher has a toggle: **This Mac** or **Two MacBooks**.

### This Mac (split screen)

```bash
npm run dev
```

Open the printed URL, keep **This Mac** selected and click **Open both windows**, or open
`?player=A` and `?player=B` yourself. The windows talk through a `BroadcastChannel`, no server.
Put them side by side or drag each to its own screen, and press `F` for fullscreen.

### Two MacBooks

On MacBook 1 (the one running the code):

```bash
npm run dev:lan
```

1. Put both MacBooks on the same Wi-Fi. School or guest networks sometimes block devices from
   seeing each other; a phone hotspot always works.
2. On MacBook 1, open the printed `https://localhost:5173`, pick **Two MacBooks** and click
   **Open player A**.
3. On MacBook 2, open the link the launcher shows (`https://<ip-of-macbook-1>:5173/?player=B`).
   Nothing to install there; it's just a browser.

Both browsers warn that the connection isn't private. That's the self-signed certificate for
testing: choose *Advanced → Proceed* (Chrome) or *Show details → visit this website* (Safari).
https is needed because browsers only allow the camera on https or `localhost`.

The left panel shows "Over the network" at the bottom, and "Can't reach the server, retrying…" if
the connection drops. It reconnects on its own.

## Waiting for each other (the pulse)

The game only plays while **both players are standing at their screens**. Until then, and whenever one
of them walks away, a waiting screen covers the room (nothing is lost, the turn just pauses):

| Your screen shows | When |
| --- | --- |
| Waiting for player X's screen | the other window isn't open (or can't be reached) |
| Step in front of the screen | nobody here, nobody there |
| **Come closer**, with a pulse in the other player's colour | the other player is here, waiting for you |
| Waiting for player X… | you're here, they aren't (their screen is pulsing) |
| Both here, then it fades out | the game plays |

"Here" uses the rules from `tests/pulse-presence`: close to the screen, facing it, and standing still for
1.5 s, so someone walking past doesn't start the game. Looking away for less than 3 s doesn't pause
it. The ring on the waiting screen fills while it's making sure you're there. Without a camera
(blocked), a player always counts as here.

Press **P** in a window to pretend someone is standing there (for testing without a second person).

## Playing against the computer

Each window has a toggle under its header, **Player B: Person / Computer** (on B's screen:
Player A). On the computer setting, that window plays both sides: you make your moves, the computer
makes the other player's after a second or two, and only you need to stand in front of the screen. The
waiting screen also offers it ("Play against the computer instead") when the other player isn't there.
Each window remembers its choice.

If the real other window is open meanwhile, it shows "Player X is playing against the computer" and
waits (it can't play); when the computer is switched off, both windows continue the same game.

## How it works

- `src/state/game.js`: the game as pure data plus a reducer (giver/placer, turns, room config).
- `src/state/GameState.jsx`: runs the reducer in each window and broadcasts the full state
  after every change. The newest `version` wins. A window that opens or reloads says hello, and
  the other window sends it the current state. Same on a reconnect.
- `src/App.jsx`: picks the screen per turn: giver → `GiveScreen`, placer → the room + `PlacePanel`.
  The room stays mounted (paused, hidden) while giving, so swapping roles doesn't rebuild it.
- `src/ui/GiveScreen.jsx`: the giver's full-screen material picker, then "sent, they're placing it".
- `src/ui/PlacePanel.jsx`: the placer's panel: the material they got and where to put it.
- `src/ui/PlayerBits.jsx`: header, person/computer toggle, footer and "last turn", on both screens.
- `src/config/room.js`: the floor plan (rooms on wall centre lines, door openings). Every floor and
  wall face is generated from it. Every wall is two surfaces, one per side: between two rooms one per
  room, on an exterior wall one for the room (inside) and one for the façade (outside).
  Glass is the exception: it isn't a finish of one side but goes *through* the wall (`through: true`
  in `materials.js`). Placed on a side, it opens that span through both halves and fills it with one
  pane; the finishes stay underneath (`game.glazing` is kept apart from `game.config`), so covering
  either side closes the glass and the other side gets its own material back. The rules live in
  `applyPlacement` (`src/state/game.js`). Windows can later reuse this as a smaller glazed opening.
- `src/scene/`: the house. Only the placer can click surfaces, and only those in this turn's room
  that the material fits. Walls facing the camera fold down, and so do interior walls of rooms that
  aren't in focus, so the overview reads like a plan.
- `src/presence/presence.js`: decides whether the player is really standing at the screen (the pulse
  mechanism). Its result (`here`) goes along with every game message.
- `src/ui/WaitingScreen.jsx`: the waiting / paused screen with the pulse, over the room.
- `src/state/computer.js`: the computer's moves (a random material to give; a place where the
  material fits and changes something).
- `src/ui/PresenceTile.jsx`: a video-call style tile (top right) that shows the other player
  as an abstract, faceless figure, plus a small inset of yourself as they see you.

## The other player, abstracted

Each window tracks its own player with the webcam (ml5 MoveNet, as in `tests/pulse-presence`).
The video never leaves the window. Only 17 joint positions (`[x, y, confidence]`, 0…1) are sent
to the other window, about 20 times a second, on a channel of their own. The receiver
draws a round head, a soft torso and rounded limbs from those points and blurs them into a glow.
You can read posture and gestures (waving, nodding, leaning in), but not who it is: there is no
face, skin, clothing or background to send.

- `src/presence/tracking.js`: camera + pose model → 17 points per frame.
- `src/presence/poseLink.js`: sends and receives those points between windows.
- `src/presence/figure.js`: smooths the points and draws the abstract figure.

**Hide me** stops sending your points (the other side sees "Player X is hidden"). Both windows on
one laptop share the same webcam, so for a real test use one camera per screen.

- `src/net/transport.js`: one small interface over both transports, the `BroadcastChannel`
  (this Mac) and a WebSocket (two MacBooks). The mode comes from `?net=network` on the URL; a page
  opened from another machine always uses the network.
- `relay.js`: the WebSocket relay from `tests/websockets`, as a Vite plugin, so it runs inside the
  dev server (`wss://<host>/relay/<channel>`). It forwards every message to the other clients on
  the same channel. The game state and the poses each have their own channel.
