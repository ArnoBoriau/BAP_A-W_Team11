# The Agora app

One app to send to the client. They double-click it; it checks everything, downloads what it
needs, builds the game and starts it. No terminal, no `npm`.

## Making the zip

```bash
installer/make-app.sh
```

→ `installer/out/Agora.zip` (about 2 MB): a folder with `Agora.app` and `Read me first.txt`
(the steps for the client, [client/Read me first.txt](client/Read%20me%20first.txt)). Send that.

- Only what's **committed** in `agora/` goes in. The script warns when there's more.
- `--uncommitted` packs `agora/` as it is now, to test before committing. Don't send that one.
- `--no-keys` leaves the Supabase keys out. Then the game uses its built-in materials and doesn't
  save houses. With keys (the default) the **secret key** is in the app: only send it to the
  client, never put the zip somewhere public.
- The version is the date and commit (`2026.12.10-d1eaba9`): the page shows it, and the app
  knows to unpack itself again when a newer one is opened.

## What the app does

1. **`app/Agora`** (a shell script, the app's executable): if there's no Node.js 24 yet, it
   downloads the official one from nodejs.org for that Mac (Apple silicon or Intel), checks it
   against nodejs.org's checksum, and keeps it in `~/Library/Application Support/Agora/node`. No
   admin password, nothing installed system-wide. Then it hands over to the starter.
2. **`starter/starter.mjs`** opens **`starter/page.html`** in Chrome (`http://localhost:4170`) and
   goes through the steps, each one on the page:

   | Step | Checks / does |
   | --- | --- |
   | This Mac | macOS version, chip, free disk space (warns under 3 GB) |
   | Google Chrome | installed (warns if not: the camera is tested in Chrome) |
   | Node.js | the version it runs on |
   | Internet | reachable (only required when something must be downloaded) |
   | Agora files | unpacks the game from the app; again when the app is newer |
   | Database | the keys are there and Supabase answers (warns if not: the game still runs) |
   | Modules | `npm ci` when they're missing or `package-lock.json` changed |
   | Build | `npm run build` when the game changed |
   | Ports | 4173 and 4174 free; an Agora still running after a crash is stopped |
   | Start | `scripts/serve.mjs` (agora): `http://localhost:4173` and `https://<ip>:4174` |
   | Second computer | the link for player B |

   When it's ready it opens the launcher. The page stays: **Open Agora**, the link for the second
   computer, **Stop Agora**, **Repair** (modules and build again from scratch) and **Show the log**.
3. Opening the app while it runs just shows the page again. Every start after the first takes a
   few seconds and works offline.

Everything lives in `~/Library/Application Support/Agora`: `node/`, `app/` (the game, its
modules, its build), `houses/` (saved houses not sent yet: kept across updates), `logs/`
(`agora.log` and `launcher.log`: ask the client for these when something's wrong),
`state.json`. To start completely fresh: delete that folder.

## Two computers

One computer runs the app. Its own player opens on `http://localhost:4173`: `localhost` may use
the camera without https, so no warning. The second computer opens the https link from the page
(`/?player=B`); Chrome warns once about the self-signed certificate (Advanced → Proceed).
`serve.mjs` passes the localhost door through to the https server, sockets too, so both players
meet in the same relay.

If the Mac's firewall is on, macOS asks once whether `node` may accept incoming connections:
**Allow**, or the second computer can't connect.

## Getting it to the client

It's not an App Store app and needs no Apple developer account: send the zip however you like
(WeTransfer, Drive, mail) or put it on a USB stick.

- **Downloaded or sent** (browser, Mail, Messages, AirDrop): macOS marks the app as "from the
  internet" and blocks the very first open, once. System Settings → Privacy & Security →
  **Open Anyway**; after that it opens normally. The read-me explains it.
- **On a USB stick**: copied from a stick, the app isn't marked, so it opens on the first
  double-click. The easiest way at the event.

It's signed ad hoc (`codesign -s -`, free, no account), which Apple silicon needs to run it at all.

## Tested

On this Mac, with an empty home folder (no Node.js, no npm cache): first start, ready in about
25 s on a fast connection (Node.js download, `npm ci`, build). Second start: 1 s. A newer app:
unpacks, keeps the modules, rebuilds. Killed hard and started again: the leftover server is
stopped. Repair: modules and build again. A player on `ws://localhost:4173` and one on
`wss://<ip>:4174` exchange messages through the relay. Not tested: the Gatekeeper prompt on a
Mac that downloaded the zip, and a second physical Mac.
