# Pulse presence

**The question:** how does a screen know someone is really standing in front of it, and not just
walking past? And can it call the person at the other screen over?

Two windows, each with its own camera. A person counts as "here" when they're close, facing the
screen and standing still for a moment. When someone is here, the *other* screen pulses, as an
invitation: someone is waiting on the other side. The two windows talk directly in the browser,
no server.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link and use the launcher to open both windows. Allow the camera. Keys: `p` pretend
someone is here · `d` show the details · `f` fullscreen.

**Ended up in:** the waiting screen and the pulse in every version of the game.
