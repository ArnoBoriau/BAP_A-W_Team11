# WebSockets

**The question:** how do two windows (or two computers) talk to each other through a small server?

Two pages, A and B, send the numbers 1 to 5 to each other through a local WebSocket server. The
server passes every message on to the other side.

```
[ A ] ──ws://localhost:8080──► [ server.js ] ◄──ws://localhost:8080── [ B ]
```

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm start
```

Open `http://localhost:8080/a` and `http://localhost:8080/b` in two windows. Click 1–5 (or
press the keys) in one and the other shows the number.

**Ended up in:** the relay that connects the two computers in the game (`relay.js`).
