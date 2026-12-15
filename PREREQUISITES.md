# Before you start: Node.js, npm and the terminal

Every project in this repo runs the same way: you type a few commands into a **terminal**, and
those commands need **Node.js** and **npm** to be installed on your computer. If you've never
done that before, this page walks you through it step by step. If you already have Node.js 22 or
newer, you can skip straight to [step 4](#4-install-the-projects-packages-npm-install).

> **Only want to run agora at the event?** You don't need any of this. The
> [installer](installer/README.md) makes a zip with an app you can just double-click, and it
> sets everything up by itself.

It takes about 10 minutes the first time. After that, starting a project is two commands.

## Contents

1. [Install Node.js (and npm with it)](#1-install-nodejs-and-npm-with-it)
2. [Open a terminal](#2-open-a-terminal)
3. [Get the code and go to the project's folder](#3-get-the-code-and-go-to-the-projects-folder)
4. [Install the project's packages (`npm install`)](#4-install-the-projects-packages-npm-install)
5. [Start the project (`npm run dev`)](#5-start-the-project-npm-run-dev)
6. [Stop it again](#6-stop-it-again)
7. [When something goes wrong](#when-something-goes-wrong)
8. [Words you'll see a lot](#words-youll-see-a-lot)

---

## 1. Install Node.js (and npm with it)

**What is it?** Node.js is a program that runs JavaScript on your computer instead of in a
browser. All our projects use it to start a small local web server that you then open in Chrome.
**npm** ("Node Package Manager") comes with Node.js automatically. It downloads the code
libraries a project needs (three.js, React and so on). You don't install npm separately.

**Which version?** Use **Node.js 24** (the "LTS" version, which means "Long Term Support": the
stable one). Anything from 22 up works, but 24 is what we use and test with.

### On a Mac

1. Go to [nodejs.org/en/download](https://nodejs.org/en/download).
2. Pick **macOS** and the **Installer (.pkg)**, and make sure the version starts with `v24`.
3. Open the downloaded `.pkg` file and click through it (Continue → Agree → Install). It asks
   for your Mac's password: that's normal.

### On Windows

1. Go to [nodejs.org/en/download](https://nodejs.org/en/download).
2. Pick **Windows** and the **Installer (.msi)**, and make sure the version starts with `v24`.
3. Open the downloaded `.msi` file and click **Next** through every screen. The defaults are
   fine. If it offers to install "Tools for Native Modules" (a checkbox), you can leave that
   **off**.

### Also install Google Chrome

If you don't have it yet: [google.com/chrome](https://www.google.com/chrome/). The projects that
use the camera (hand tracking) are made and tested in Chrome. Other browsers may work, but if
something looks wrong, try Chrome first.

## 2. Open a terminal

A terminal is a window where you type commands instead of clicking. It looks scary but you'll
only need a handful of commands, and they're all on this page.

**Mac:** press `⌘ Cmd` + `Space`, type `Terminal` and press `Enter`.

**Windows:** press the `Windows` key, type `PowerShell` and press `Enter`. (On Windows 11 it
might be called **Terminal**; that's the same thing.)

**Using VS Code?** It has a terminal built in: menu **Terminal → New Terminal**. Nice bonus: it
already opens in the folder you have open in VS Code.

### Check that Node.js is installed

Type this in the terminal and press `Enter`:

```bash
node -v
```

You should see something like `v24.11.1`. Then check npm the same way:

```bash
npm -v
```

You should see a number like `11.6.2`. Both show a number? Great, you're set up.

Do you get `command not found` or `is not recognized`? **Close the terminal completely and open
a new one.** A terminal that was already open before you installed Node.js doesn't know it exists
yet. Still not working? See [When something goes wrong](#when-something-goes-wrong).

> **Tip:** when this page (or any README) shows a grey block with commands, type them one line at
> a time and press `Enter` after each one. You can also copy and paste them. Anything after a `#`
> is a comment for you to read, you don't have to type it.

## 3. Get the code and go to the project's folder

### Get the code

If you got the code as a **zip**, unzip it first (Mac: double-click it; Windows: right-click →
**Extract All**). Don't work from inside the zip.

From GitHub, you can either:

- click the green **Code** button → **Download ZIP**, and unzip it, or
- if you have [git](https://git-scm.com/downloads) installed, clone it:

  ```bash
  git clone https://github.com/ArnoBoriau/BAP_A-W_Team11.git
  ```

### Go to the project's folder

This repo holds **many separate projects** (agora, archive, the blog, the tests…). You always run
the commands **inside the folder of the project you want**, not in the main folder. For example
`agora`, or `tests/dots-lines`.

To move the terminal into a folder you use `cd` ("change directory"):

```bash
cd path/to/the/folder
```

The easiest way to get that path right:

- **Mac:** type `cd ` (with a space after it), then **drag the folder from Finder into the
  terminal window**. The path appears by itself. Press `Enter`.
- **Windows:** open the folder in File Explorer, click in the address bar at the top, copy the
  path (`Ctrl` + `C`), then type `cd ` in PowerShell, paste with right-click or `Ctrl` + `V`,
  and press `Enter`. If the path has spaces in it, put it between quotes:
  `cd "C:\Users\you\Downloads\BAP_A-W_Team11\agora"`.
- **VS Code:** right-click the project folder in the sidebar → **Open in Integrated Terminal**.

**Am I in the right folder?** Type `ls` (Mac, or PowerShell on Windows) and press `Enter`. It
lists what's in the current folder. You should see a file called `package.json`. If you don't,
you're in the wrong folder.

A few more that help:

| Command | What it does |
| --- | --- |
| `cd foldername` | go into a folder |
| `cd ..` | go one folder back up |
| `ls` | show what's in this folder (`dir` also works on Windows) |
| `pwd` | show which folder you're in right now |
| `Tab` key | finishes a folder name for you: type the first letters and press `Tab` |

## 4. Install the project's packages (`npm install`)

Inside the project's folder, run:

```bash
npm install
```

This reads the project's `package.json` and downloads everything it needs into a new folder
called `node_modules`. Some things to know:

- **It takes a while** the first time: from a few seconds to a couple of minutes. You need
  internet for this.
- **You only do this once per project**, not every time you start it. (Do it again if someone
  tells you the packages changed, or after pulling new code that changed `package.json`.)
- **It prints a lot.** Yellow `WARN` lines and messages like `found 3 vulnerabilities` are
  normal and you can ignore them. Only red `ERR!` lines mean it actually failed.
- **Each project needs its own `npm install`.** Installing in `agora` doesn't install anything
  for `archive`.
- `node_modules` can get big. It's never put in git or in the zip, which is why you have to make
  it yourself.

Some projects say something slightly different in their README (for example `npm install
--ignore-scripts`). If they do, use what the project's README says.

## 5. Start the project (`npm run dev`)

Still in the same folder:

```bash
npm run dev
```

After a few seconds it prints something like:

```
  VITE ready in 412 ms

  ➜  Local:   http://localhost:5173/
```

**Open that address in Chrome.** On most terminals you can `⌘ Cmd`-click (Mac) or `Ctrl`-click
(Windows) the link to open it. Some projects open the browser by themselves.

Important: **leave the terminal open** while you use the project. The terminal *is* the server;
if you close it, the page stops working.

A few projects use another command (for example `npm start` in `tests/websockets`). Their README
says so.

## 6. Stop it again

Click in the terminal and press `Ctrl` + `C` (also on a Mac: `Ctrl`, not `⌘ Cmd`). If it asks
`Terminate batch job (Y/N)?` on Windows, type `Y` and press `Enter`. Closing the terminal window
works too.

Next time you want to run the project you only need step 2, the `cd` from step 3, and step 5.
No `npm install` needed again.

---

## When something goes wrong

**`command not found: node` / `npm` (Mac), or `'node' is not recognized` (Windows)**
Node.js isn't installed, or the terminal was opened before you installed it. Close every terminal
window, open a new one and try `node -v` again. Still nothing? Run the Node.js installer again,
and on Windows restart the computer once.

**Windows: `npm.ps1 cannot be loaded because running scripts is disabled on this system`**
PowerShell blocks scripts by default on some computers. Run this once in PowerShell, answer `Y`,
and try again:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Or use **Command Prompt** instead of PowerShell (Windows key → type `cmd`): npm works there
without that setting.

**`npm ERR! enoent Could not read package.json` or `no such file or directory, open
'…/package.json'`**
You're in the wrong folder. `cd` into the project's own folder (the one with `package.json` in
it) and try again. See [step 3](#go-to-the-projects-folder).

**`Unsupported engine` or something about the Node.js version being too old**
Your Node.js is older than what the project needs. Install Node.js 24 from
[nodejs.org](https://nodejs.org/en/download) (it replaces the old one) and open a new terminal.

**`Port 5173 is in use` / `EADDRINUSE`**
The project (or another one) is already running in some other terminal. Stop that one with
`Ctrl` + `C`, or just use the new address it prints, often with a different number at the end.

**Mac: `EACCES` / `permission denied` during `npm install`**
Don't use `sudo`. This usually means Node.js was installed in an unusual way. The simplest fix is
to install it again with the `.pkg` from [nodejs.org](https://nodejs.org/en/download).

**The page opens, but the camera doesn't work**
Chrome asks for permission to use the camera the first time: click **Allow**. If you clicked
Block by accident, click the camera icon in the address bar to change it. The camera only works
on addresses that start with `http://localhost` or `https://`.

**Something is broken and nothing helps**
Delete the project's `node_modules` folder (and only that folder) and run `npm install` again.
That fixes more than you'd expect.

## Words you'll see a lot

| Word | What it means |
| --- | --- |
| **terminal** | the window where you type commands (Terminal on Mac, PowerShell on Windows) |
| **command** | a line you type in the terminal and run by pressing `Enter` |
| **folder / directory** | the same thing; the terminal is always "in" one folder |
| **Node.js** | the program that runs our projects on your computer |
| **npm** | comes with Node.js; installs packages and starts projects |
| **package** | a piece of code someone else made that a project uses (like three.js) |
| **`package.json`** | the file in each project that lists its packages and its commands |
| **`node_modules`** | the folder `npm install` makes, with all the packages in it |
| **dev server** | what `npm run dev` starts: a small website that only runs on your computer |
| **localhost** | "this computer": `http://localhost:5173` is a site served by your own terminal |
| **port** | the number after `localhost:`; different projects use different numbers |
| **README** | the instructions file in each folder, like this one |

Back to the [main README](README.md).
