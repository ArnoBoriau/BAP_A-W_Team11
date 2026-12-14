# BAP Team 11: the project blog

We keep track of our project in Notion: a logbook, our hours, the planning and who does what.
That works well for us, but it wasn't enough for our teachers to follow along. So this site
takes everything from our Notion and turns it into a blog they can read: one place with the
research, the process, the feedback, the team, the time tracking and the planning.

It's online through Vercel: <!-- TODO: blog URL -->

We don't write anything twice. Whatever we change in Notion shows up on the site by itself,
usually within a few seconds, without rebuilding or deploying anything.

## What the teachers find where

| They're looking for | On the site |
| --- | --- |
| Research (text and visual) | Logbook, *Research* tag |
| How we got to the result | Logbook, *Process* tag |
| Feedback reports | Logbook, *Feedback & experts* |
| Who does what | Team |
| Time tracking | Time tracking |
| The detailed planning | Planning |
| How we used AI | Logbook, *AI* tag |

## How it gets the content from Notion

The site reads four Notion databases (in *BAP → Behind the scenes → Databases*) through the
Notion API:

| Database | What it becomes |
| --- | --- |
| Logbook | the blog posts, one Notion page per post |
| Time log | the time tracking page and its charts |
| Planning | the planning page: tasks, deadlines and meetings |
| Team | the team page |

It reads Notion **when someone opens a page**, not when the site is built. With the webhook set up
(see below), a change in Notion shows up within a few seconds. Without it, within about a minute.
If Notion is down, the site keeps showing the last version it got.

The week overview and the client contacts don't come from Notion; they're in the repo.

## Run it

New to Node.js, npm or the terminal? Read [the prerequisites](../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

It runs on `http://localhost:4321`. Without Notion keys it shows the local files from the repo
instead (see [Without Notion](#without-notion)), so you can always run it.

## Connecting Notion (once)

1. **Make an integration.** This has to be Amber, as the owner of the Notion workspace (guests
   can't): *notion.so/profile/integrations → New integration*, internal, *Read content* only.
   Copy the *Internal Integration Secret*.
2. **Give it access.** On the BAP page in Notion: `•••` → *Connections* → add the integration. It
   can then read every database under that page.
3. **Fill in `.env`.** Copy `.env.example` to `.env`, paste the secret, and paste the link of each
   database (the link from the browser is fine). `.env` is never committed.
4. **Check it.** `npm run notion:inspect` lists every property of every database, shows which ones
   the site uses, and flags values it doesn't recognise. Fix anything yellow in
   `src/notion/config.ts`.
5. **Run it.** `npm run dev` now shows the Notion content. Change something in Notion and reload.

Each database switches to Notion as soon as it's filled in. Leave one empty and that part keeps
using the local files.

## Putting it online (Vercel)

1. On [vercel.com](https://vercel.com): *Add New → Project*, and import `ArnoBoriau/BAP_A-W_Team11`.
2. Set **Root Directory** to `BAP11_blog`. Vercel recognises Astro; keep the other defaults.
3. Under *Environment Variables*, add `NOTION_TOKEN` and the four `NOTION_*_DB` values from your
   `.env`.
4. Deploy. Every push to `main` deploys again. Changes in Notion don't need a deploy.
5. Set `site` in `astro.config.mjs` to the Vercel URL.

### Instant updates (the webhook)

Without this, the site picks up Notion changes within about a minute. With it, within seconds.

1. In the integration's settings, open *Webhooks* and subscribe
   `https://<the-site>/api/notion-webhook` to page and database events (created, content updated,
   properties updated, deleted).
2. Notion sends a verification token once. You'll find it in Vercel under *Logs* ("Notion webhook
   verification token: …"). Paste it back in Notion to verify.
3. Add the same token as `NOTION_WEBHOOK_SECRET` in Vercel and redeploy. From then on, every change
   in Notion clears the cached pages straight away. Calls without a valid signature are refused.

## How Notion maps onto the site

For when something doesn't show up the way you expect.

| Setting | Notion database | Properties the site reads |
| --- | --- | --- |
| `NOTION_LOGBOOK_DB` | Logbook, one page per post | *Title*, *Author*, *Cover*, *Date* (start of a range), *Pillar*, *Summary*, *Tags*, and the page content |
| `NOTION_TIME_DB` | Time log, one row per session | *What did you do*, *Hours*, *Date* (or else *Logged on*), *Person*, *Pillar* |
| `NOTION_PLANNING_DB` | Planning | *Task*, *Due*, *Group*, *Owner*, *Phase*, *Notes*, *Pillar* |
| `NOTION_TEAM_DB` | Team | *Name*, *Role*, *Main pillar*, *Responsibilities* (comma separated), *Kind of person* |

- **Planning is split by Group.** Rows in *Deadlines* become deadlines and rows in *Meetings*
  become events (a time on *Due* shows as the hour). A row with the 🏆 icon or "jury" in its name
  is the jury. Every other row is a task: *Not started* is not started, *In progress* and *To
  review* are in progress, *Done* is done. Tasks are sorted by *Due*, the first one due on top. A
  task without *Due* uses the Friday of its *Phase* week, and *Ongoing* tasks go last.
- **People** are matched to team members by full or first name (Arno Boriau → `arno`).
- **Pillars, tags and groups** are matched by name through the lists in `src/notion/config.ts`.
  Values it doesn't know are left out and logged.
- **Post links** end with a piece of the Notion page id, so a post keeps working after it's
  renamed; the old link redirects to the new one.
- **Images and files** uploaded to Notion go through `/notion/file/…`, which gets a fresh link from
  Notion each time (Notion's own links stop working after an hour).
- **Inline databases** in a logbook page (like *AI uses* on the AI log) show as a table in the post.
  Linked views of a database can't be read through the API, so they show a short note instead.
- **Team order:** without an *Order* number in Notion, team members are sorted by name, which also
  decides their colour in the charts.
- **What a post can contain:** text with formatting and links, headings, bulleted, numbered and
  to-do lists, quotes, callouts, toggles, code, tables, inline databases, images, files,
  bookmarks, dividers and columns.

**Who can change the site?** Anyone who can edit those databases in Notion. That's the whole point:
the team just keeps working in Notion.

## Without Notion

Before we connected Notion, the content lived in the repo, and it's still there as a fallback: for
any database that isn't set in `.env`, the site uses these files instead.

| Content | File(s) |
| --- | --- |
| Logbook posts | `src/content/logbook/*.md` |
| Team members | `src/content/team/*.md` |
| Time sessions | `src/data/time.json` |
| Planning (weeks, dates and tasks) | `src/data/planning.json` |
| Images | `src/assets/logbook/`, `src/assets/team/` |

You can edit them directly, or through the editor at `/admin`
([Sveltia CMS](https://github.com/sveltia/sveltia-cms), set up in `public/admin/config.yml`): sign in
with GitHub, or with a
[fine-grained token](https://github.com/settings/personal-access-tokens/new) for
`ArnoBoriau/BAP_A-W_Team11` with *Contents: read and write*. Every save is a commit on `main`, so
only people with write access to the repo can edit. For a part that comes from Notion, the editor
and these files are ignored.

A logbook post as a file looks like this:

```md
---
title: Client feedback on the concept
description: One or two sentences for the overview.
date: 2026-11-04
pillar: ux                # ux | design | dev | general
tags: [feedback-client]   # process | research | planning | feedback-client | expert-talk | ai
authors: [arno]           # file names in src/content/team: arno, amber, emelie
cover: ../../assets/logbook/my-image.jpg   # optional
draft: false              # true hides it on the live site
---

Markdown content…
```

The pillars, tags and other lists are in `src/consts.ts`. Keep `public/admin/config.yml` in step
when you change them.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | install the packages (once) |
| `npm run dev` | the site on `http://localhost:4321` |
| `npm run build` | build the site (Vercel does this on every push) |
| `npm run notion:inspect` | show the Notion databases and how they map onto the site |
