# The Agora app

One zip to send to the client, for a Mac and for Windows. They double-click Agora; it checks
everything, downloads what it needs, builds the game and starts it. No terminal, no `npm`.

## Making the zip

```bash
installer/make-app.sh
```

→ `installer/out/Agora.zip` (about 2 MB). Send that. It holds a folder `Agora` with:

- `Agora.app`: the Mac app. Everything is in it: the game, the starter, and the Windows launcher.
- `Agora (Windows).cmd`: Windows' way in. On Windows, `Agora.app` is just a folder, and this
  starts what's inside it, so both systems share one copy of the game.
- `Read me first.txt`: the steps for the client, Mac and Windows
  ([client/Read me first.txt](client/Read%20me%20first.txt)).

A double-click can't choose a system by itself, so each system has its own thing to open, and
the other one's file is simply ignored: a Mac can't open the `.cmd`, and Windows shows the app as
a folder.

- Only what's **committed** in `agora/` goes in. The script warns when there's more.
- `--uncommitted` packs `agora/` as it is now, to test before committing. Don't send that one.
- `--no-keys` leaves the Supabase keys out. Then the game uses its built-in materials and doesn't
  save houses. With keys (the default) the **secret key** is in the app: only send it to the
  client, never put the zip somewhere public.
- The version is the date and commit (`2026.12.10-d1eaba9`): the page shows it, and the app
  knows to unpack itself again when a newer one is opened.

## What the app does

1. **The launcher** makes sure Node.js 24 is there: if not, it downloads the official one from
   nodejs.org for that computer, checks it against nodejs.org's checksum and keeps it in Agora's
   own folder. No admin password, nothing installed system-wide. Then it hands over to the
   starter.
   - Mac: **`app/Agora`**, a shell script (the app's executable). Apple silicon or Intel.
   - Windows: **`windows/Agora (Windows).cmd`** runs **`windows/launch.ps1`** (PowerShell, in
     every Windows 10 and 11). x64 or ARM. Keep `launch.ps1` plain ASCII: Windows PowerShell
     reads it in the computer's code page. `make-app.sh` gives both Windows line endings.
2. **`starter/starter.mjs`** opens **`starter/page.html`** in Chrome (`http://localhost:4170`) and
   goes through the steps, each one on the page:

   | Step | Checks / does |
   | --- | --- |
   | This Mac / This PC | macOS or Windows version, chip, free disk space (warns under 3 GB) |
   | Google Chrome | installed (warns if not: the camera is tested in Chrome) |
   | Node.js | the version it runs on |
   | Internet | reachable (only required when something must be downloaded) |
   | Agora files | unpacks the game from the app; again when the app is newer |
   | Database | the keys are there and Supabase answers (warns if not: the game still runs) |
   | Modules | `npm ci` when they're missing or `package-lock.json` changed |
   | Build | `npm run build` when the game changed |
   | Ports | 4173 and 4174 free; an Agora still running after a crash is stopped |
   | Firewall | Windows only: Agora's own firewall rule for the second computer (see below) |
   | Start | `scripts/serve.mjs` (agora): `http://localhost:4173` and `https://<ip>:4174` |
   | Second computer | the link for player B |

   When it's ready it opens the launcher. The page stays: **Open Agora**, the link for the second
   computer, **Stop Agora**, **Repair** (modules and build again from scratch) and **Show the log**.
3. Opening the app while it runs just shows the page again. Every start after the first takes a
   few seconds and works offline.

The starter is the same on both systems; where they differ (`WIN` in the code) it's the tools
it asks: `lsof`/`ps` or `netstat`/PowerShell for the ports, Finder or Explorer for the log.

Everything lives in one folder: `~/Library/Application Support/Agora` on a Mac,
`%LOCALAPPDATA%\Agora` on Windows. In it: `node/`, `app/` (the game, its
modules, its build), `houses/` (saved houses not sent yet: kept across updates), `logs/`
(`agora.log` and `launcher.log`: ask the client for these when something's wrong),
`state.json`. To start completely fresh: delete that folder.

## Two computers

One computer runs the app. Its own player opens on `http://localhost:4173`: `localhost` may use
the camera without https, so no warning. The second computer opens the https link from the page
(`/?player=B`); Chrome warns once about the self-signed certificate (Advanced → Proceed).
`serve.mjs` passes the localhost door through to the https server, sockets too, so both players
meet in the same relay. A wrong port typed on the second computer (`<ip>:4173`, or `<ip>:5173` from
`npm run dev`) lands on the right link too, instead of "refused to connect".

The two can be any mix of Mac and Windows: the second one only opens a link in Chrome.

On a Mac, the firewall asks once whether `node` may accept incoming connections: **Allow**, or
the second computer can't connect.

On Windows, the app sets the firewall up itself, because Windows' own prompt goes wrong too easily:
it opens behind Chrome, ticks only Private networks (a venue's Wi-Fi is often Public), and
cancelling it adds a rule that *blocks* `node.exe`. So on the first start the **Firewall** step asks
for one admin prompt (UAC, "Windows PowerShell": **Yes**) and then removes the block rules for
Agora's own `node.exe` and adds an allow rule `Agora-node` for it on TCP 4174, on every network.
With that rule there, Windows' prompt doesn't come back, and later starts only check that the rule
exists (no admin needed). Choosing No leaves a warning on the page; **Try again** asks again. To
remove it: `Remove-NetFirewallRule -Name Agora-node` in an admin PowerShell.

Guest and event Wi-Fi often blocks devices from reaching each other (client isolation): both
computers are online, but the link doesn't load on the second one. Then use your own router, or
a phone's hotspot that both join, and **Try again** on the page (the link changes with the
network). The read-me tells the client the same.

## Getting it to the client

It's not an App Store app and needs no developer account (Apple or Microsoft): send the zip however
you like (WeTransfer, Drive, mail) or put it on a USB stick.

- **Downloaded or sent** (browser, Mail, Messages, AirDrop): macOS marks the app as "from the
  internet" and blocks the very first open, once. System Settings → Privacy & Security →
  **Open Anyway**; after that it opens normally. The read-me explains it.
- **On a USB stick**: copied from a stick, the app isn't marked, so it opens on the first
  double-click. The easiest way at the event.

It's signed ad hoc (`codesign -s -`, free, no account), which Apple silicon needs to run it at all.

On Windows, a downloaded zip is marked as well. The client unzips it first (Extract All: opened
from inside the zip, the `.cmd` can't find the rest, and says so). The first double-click may
show **Windows protected your PC** (More info → Run anyway) or **Do you want to run this file?**
(Run). Once.

## Tested

On this Mac, with an empty home folder (no Node.js, no npm cache): first start, ready in about
25 s on a fast connection (Node.js download, `npm ci`, build). Second start: 1 s. A newer app:
unpacks, keeps the modules, rebuilds. Killed hard and started again: the leftover server is
stopped. Repair: modules and build again. A player on `ws://localhost:4173` and one on
`wss://<ip>:4174` exchange messages through the relay. Not tested: the Gatekeeper prompt on a
Mac that downloaded the zip.

Two computers (12 Dec 2026, version `2026.12.12-9bccc31`): the app on a Mac Studio, a MacBook Air
joining over the Wi-Fi as player B. Works. If the second computer's Chrome says
`ERR_ADDRESS_UNREACHABLE` while Safari opens the link, macOS is blocking that Chrome from the
local network even when System Settings says it's allowed: reinstalling Chrome fixes it.

**Windows: tested on a real PC** (12 Dec 2026, version `2026.12.12-9bccc31`): works.
