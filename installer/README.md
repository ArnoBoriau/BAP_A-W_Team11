# agora. The installer

The client shouldn't need a terminal, Node.js or this README to run [agora](../agora/README.md)
at the event. So we pack it into one zip with the **Agora app** inside. They double-click it, and it does
everything by itself: it gets what it needs, builds the game, starts it and opens it in Chrome.

The same zip works on a Mac and on Windows.

## Making the zip

Making the zip has to happen **on a Mac** (it uses the Mac's own tools to sign the app), from a
clone of this repo with git. It doesn't need Node.js. New to the terminal? Read
[the prerequisites](../PREREQUISITES.md) first; you only need the terminal part.

```bash
installer/make-app.sh
```

That gives you `installer/out/Agora.zip` (about 2 MB). That's the file you send.

A few things to know:

- **Only what's committed in `agora/` goes in.** The script warns you when there are changes
  that aren't committed yet. So: commit first, then make the zip.
- `--uncommitted` packs `agora/` as it is right now, to test something before committing. Don't
  send that one.
- **The Supabase secret key is in the zip** (so the houses get saved for the
  [archive](../archive/README.md)). Only send it to the client, and never put it somewhere
  public. `--no-keys` leaves the keys out: then the game uses its built-in materials and doesn't
  save houses.
- The version is the date and the commit (`2026.12.10-d1eaba9`). The page shows it, and when the
  client opens a newer app, it knows to unpack the new game.

## What's in the zip

A folder `Agora` with:

| File | For |
| --- | --- |
| `Agora.app` | the Mac app. Everything is in here: the game, the starter, and the Windows launcher |
| `Agora (Windows).cmd` | what Windows users double-click. On Windows, `Agora.app` is just a folder, and this starts what's inside it, so both systems share one copy of the game |
| `Read me first (Mac).txt` | the steps for a Mac ([client/](client/Read%20me%20first%20%28Mac%29.txt)) |
| `Read me first (Windows).txt` | the steps for Windows ([client/](client/Read%20me%20first%20%28Windows%29.txt)) |

The two "Read me first" files are written for people who don't know anything about computers
or code: which file to double-click, and to always say **Allow** when the computer asks
something. If you change how the app works, check that they still match.

## What happens when the client opens it

1. **The launcher** checks if Node.js 24 is there. If not, it downloads the official version from
   nodejs.org, checks it, and keeps it in Agora's own folder. No admin password, nothing installed
   on the rest of the computer.
   - Mac: `app/Agora`, a shell script (Apple silicon or Intel).
   - Windows: `windows/Agora (Windows).cmd` runs `windows/launch.ps1` (x64 or ARM). Keep
     `launch.ps1` plain ASCII, since Windows PowerShell reads it in the computer's own code page.
2. **The starter** (`starter/starter.mjs`) opens a page in Chrome (`http://localhost:4170`) and
   goes through every step on that page:

   | Step | What it checks or does |
   | --- | --- |
   | This Mac / This PC | the system version, the chip, free disk space (warns under 3 GB) |
   | Google Chrome | is it installed (the camera is tested in Chrome) |
   | Node.js | the version it runs on |
   | Internet | only needed when something has to be downloaded |
   | Agora files | unpacks the game from the app, again when the app is newer |
   | Database | the keys are there and Supabase answers (the game still runs if not) |
   | Modules | `npm ci` when they're missing or changed |
   | Build | `npm run build` when the game changed |
   | Ports | 4173 and 4174 are free; an Agora left running after a crash is stopped |
   | Start | `scripts/serve.mjs` from agora: `http://localhost:4173` and `https://<ip>:4174` |
   | Second computer | the link for player B |

3. When it's ready, the page says **Agora is running**, with **Open Agora**, the link for the
   second computer, **Stop Agora**, **Repair** (installs and builds again from scratch) and
   **Show the log**.

The first start takes a few minutes and needs internet. After that it starts in a few seconds,
also offline. Opening the app while it's already running just shows the page again.

Everything Agora keeps is in one folder: `~/Library/Application Support/Agora` on a Mac,
`%LOCALAPPDATA%\Agora` on Windows. In it: Node.js, the game with its modules and build, the
houses that couldn't be sent yet (kept across updates), and the logs (`agora.log` and
`launcher.log`: ask the client for these when something goes wrong). To start completely fresh,
delete that folder.

## Two computers

One computer runs the app. Its own player opens on `http://localhost:4173`, and the second
computer opens the https link from the page (`/?player=B`). The second computer doesn't install
anything: it only opens a link in Chrome. Any mix of Mac and Windows works.

Things that can get in the way, and that the "Read me first" files also tell the client:

- **The firewall** asks once whether `node` may accept connections. It has to be **Allow**, or the
  second computer can't connect. On Windows, tick both **Private** and **Public**: venue Wi-Fi is
  often marked Public.
- **Chrome on the second computer** warns once about the certificate (Advanced → Proceed).
- **Guest and event Wi-Fi** often don't let devices see each other. Use your own router or a
  phone's hotspot for both computers, then **Try again** on the page (the link changes with the
  network).
- If the second computer types the wrong port (`<ip>:4173`, or `<ip>:5173` from `npm run dev`),
  it still ends up on the right link.

## Getting it to the client

It's not an App Store app and we don't need a developer account (Apple or Microsoft). Send the
zip however you like (WeTransfer, Drive, mail), or put it on a USB stick.

- **Mac, downloaded or sent**: macOS blocks the very first open, once. System Settings → Privacy &
  Security → **Open Anyway**. The Mac "Read me first" explains it.
- **Mac, from a USB stick**: the app isn't marked as downloaded, so it opens on the first
  double-click. The easiest way at the event.
- **Windows**: the client has to unzip it first (Extract All). The first double-click may show
  **Windows protected your PC** (More info → Run anyway) or **Do you want to run this file?**
  (Run). Only once.

The app is signed ad hoc (`codesign -s -`, free, no account), which Apple silicon Macs need to run
it at all.

## Tested

- **Mac, from scratch** (no Node.js, no npm cache): ready in about 25 s on a fast connection.
  Second start: 1 s. A newer app unpacks, keeps the modules and rebuilds. Killed hard and started
  again: the leftover server is stopped. Repair works.
- **Two computers** (12 Dec 2026, `2026.12.12-9bccc31`): the app on a Mac Studio, a MacBook Air
  joining over Wi-Fi as player B. Works.
- **Windows, on a real PC** (12 Dec 2026, `2026.12.12-9bccc31`): works.
- **Not tested yet**: the Gatekeeper prompt on a Mac that downloaded the zip.

If the second computer's Chrome says `ERR_ADDRESS_UNREACHABLE` while Safari opens the same link,
macOS is blocking Chrome from the local network, even when System Settings says it's allowed.
Reinstalling Chrome fixes it.
