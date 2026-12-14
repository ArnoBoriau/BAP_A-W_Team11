# Proof of concept v1: Room, together

The very first version of the game. Two players, two screens, one shared 3D room, and they take
turns: one picks a place (the floor or a wall), the other picks a material for it. Then the roles
swap.

What's already in here, and stayed all the way to agora:

- the two screens kept in sync, on one computer or over the Wi-Fi
- the pulse: the game only plays when someone is standing at each screen
- the other player shown as an abstract figure, never as video
- playing against the computer when you're on your own

Built on `tests/room-changer`, `tests/pulse-presence`, `tests/window-test` and
`tests/websockets`.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link it prints, choose **This Mac** and click **Open both windows**. Press **P** in a
window to pretend someone is standing in front of it. For two MacBooks, the checklist and what to
do when something goes wrong, see [TESTME.md](TESTME.md).

Next: [v2](../proof-of-concept-v2/README.md).
