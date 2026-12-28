# LibreSesh

A simple, open-source scheduling tool for conferences and unconferences.

What you can do depends on the role you come in with. Attendees add their
own sessions to the rooms that are open for it, and leave notes, links and
questions on any session. Viewers following along from elsewhere mostly just
read, and can ask questions if the organisers allow it. Organisers moderate,
build the programme, and place keynotes everyone should be at, which keep
other sessions from being booked in parallel. Every change shows up in every
open browser in under a second, and an event can announce what is coming up
in its own Telegram group.

Three design pillars:

1. **No accounts.** A display name and a browser cookie. Access is three
   shared per-event passwords (viewer, attendee, organiser) plus a personal
   speaker phrase. Details: [docs/identity.md](docs/identity.md).
2. **One process, one file.** Node, SQLite and Server-Sent Events. No
   database server, no broker.
3. **Mobile-first.** The schedule has to be readable on a phone in a hallway.

![LibreSesh showing LongConf 2026 to an attendee: a week rail above a row of
day tabs, the List and Grid switch, search, Filter and the Now button, and the
grid below with four room columns, session blocks carrying their tag colours,
an attendee-booked session outlined in the Unconf Room, and a now-line crossing
10:20 with the sessions it passes through marked
"now"](assets/app-screenshot.png)

## Contents

- [Features](#features)
- [Roles](#roles)
- [Setup](#setup)
- [Commands](#commands)
- [Tech stack](#tech-stack)
- [Layout](#layout)
- [Docs](#docs)
- [Deploy](#deploy)
- [License](#license)

## Features

**For everyone at the event**

- **A live schedule.** Grid and list views, a now-line, search across all
  days, and filters by room, track and tag. A filtered view is a link you can
  send to someone.
- **A personal agenda.** Star sessions, get warned when two of them clash,
  and take the result into your calendar app as a file or a subscription.
- **Sessions from attendees.** Draw a session straight onto the grid in a
  room your role may book, or pitch one without a room or time. Others
  register interest, and organisers place the popular pitches. Each pitch
  carries a discussion, which an organiser can turn off.
- **Notes, links and questions** on every session.
- **Mentions and notifications.** Write `@ada` in a comment, a session
  description or a bio and it links to Ada and tells her. The bell also
  rings when a session you speak at or starred moves, and when your pitch
  gets a slot. Each kind is a switch you own; nothing is sent by email.
- **Series.** Put a recurring session on several days in one go and keep the
  run linked. An edit then applies to this one, this and later, or all of
  them. Time is never carried over, so each day keeps its own slot.
- **Formats.** A session says what it is: a talk, a workshop, a panel, a
  jam. Each event defines its own list.

**For organisers**

- **Keynotes that hold the floor.** Mark a session as one everyone should be
  at, and nobody but an organiser can book against it anywhere in the event.
- **The programme.** Rooms, tracks, tags, formats and breaks are edited in
  Manage Event; sessions are dragged, resized and rearranged on the grid.
- **Rooms booked by role.** Each room says whether attendees may book it and
  whether speakers may, separately, and optionally between which hours. A
  room with both off is the organisers' alone.
- **People.** Speaker and host profiles, personal speaker codes, and merging
  duplicates.
- **Permissions.** Which role may do what is set per event; see
  [Roles](#roles).
- **Moderation and undo.** Hide any contribution, and restore deleted
  sessions and contributions from the trash.
- **An audit log.** Every write, by name, plus failed sign-in attempts. A
  settings change shows the value before and after. Nobody can edit the log,
  organisers included.
- **Backup and re-use.** Export an event as JSON, part by part, and import it
  to run the event again.
- **Announcements.** Post what is coming up into the event's Telegram group,
  or publish the programme to Nostr.

## Roles

The password typed at the gate is the role. Switching means signing out and
entering a different one. **Speaker** has no shared password: an organiser
mints a personal four-word phrase from that speaker's profile.

Most of what a role may do is per-event policy, set from Manage Event →
Permissions. The ticks below are the defaults: an organiser can move any of
them except the organiser column, which is locked on so an event nobody can
moderate cannot be created by accident.

| Capability | viewer | attendee | speaker | organiser |
| --- | :---: | :---: | :---: | :---: |
| Star sessions, build a personal agenda | ✓ | ✓ | ✓ | ✓ |
| Edit your own profile | ✓ | ✓ | ✓ | ✓ |
| Register interest in a pitch, or vote on it | ✓ | ✓ | ✓ | ✓ |
| Add notes, links and questions | | ✓ | ✓ | ✓ |
| Delete your own contributions | | ✓ | ✓ | ✓ |
| Create sessions in rooms their role may book | | ✓ | ✓ | ✓ |
| Edit and delete your own sessions | | ✓ | ✓ | ✓ |
| Pitch a session to the proposal board | | ✓ | ✓ | ✓ |
| Take part in the discussion under a pitch | | ✓ | ✓ | ✓ |
| Hide anyone's contribution | | | | ✓ |

The rest is structural and the same for every event:

| Capability | viewer | attendee | speaker | organiser |
| --- | :---: | :---: | :---: | :---: |
| Read the schedule; export or subscribe to it | ✓ | ✓ | ✓ | ✓ |
| Set your display name for this event | ✓ | ✓ | ✓ | ✓ |
| Rewrite the words of a session you are listed on as a speaker | | ✓ | ✓ | ✓ |
| Official sessions — create, edit, move anywhere | | | | ✓ |
| Book while a session everyone should be at is running | | | | ✓ |
| Rooms, tags, tracks, people, merging duplicates | | | | ✓ |
| Place a pitch on the grid | | | | ✓ |
| Restore deleted items from the trash | | | | ✓ |
| Passwords, settings, permissions, archive | | | | ✓ |

Schedules are never public — viewing needs the viewer password. Display
names are unique within an event.

Filtering, breaks and plenary ("holding the floor"):
[docs/using.md](docs/using.md). How identity, passwords and device-linking
work: [docs/identity.md](docs/identity.md). The organiser console:
[docs/managing.md](docs/managing.md).

## Setup

```sh
npm install
npm run seed       # "DemoConf 2026" — two days, the everyday fixture
npm run dev        # app on :3000, API behind it on :3001
```

To make other demo events, or rebuild one with fresh dates, open
**Admin → Demo events** on `/events`. This works on a deployed instance too.

`npm run seed:long` adds "LongConf 2026" — a fortnight from today, with
tracks — which exercises the week rail and the Rooms / Tracks switch.

Open <http://localhost:3000>. Demo passwords: `viewer2026`, `user2026`,
`admin2026`. The instance password defaults to `dev-instance-password`.

The instance password is for whoever hosts the instance. To let somebody else
create an event, open `/host` and send them an invite link rather than the
password: the link creates one event and then stops working, while the
password also opens the download of the whole database. The same page resets the
organiser password of an event whose organiser is locked out.

The Vite dev server owns port 3000 and proxies `/api` to the API on 3001,
so the port you open is the same in dev and in production.

`npm run dev` reads a `.env` beside this file if one is there (gitignored, and
optional — a fresh clone boots without it). The one variable worth putting in
it is `COOKIE_SECRET`. Without it the secret is generated once and kept in
`data/.cookie-secret`, which is per checkout — so a second checkout, such as a
git worktree with its own `data/`, signs with a different key. Browser cookies
ignore the port, so both dev servers share one `localhost` cookie jar: whichever
you opened last mints a new identity and overwrites the cookie, and the other
sends you back through the gate. Give every checkout the same `COOKIE_SECRET`
(and point them at one database) and the switch costs nothing. See
**§What a cookie is, exactly** in [ARCHITECTURE.md](ARCHITECTURE.md).

### Native module note

`better-sqlite3` is a native addon. This repo sets `ignore-scripts=true` in
`.npmrc`, so `npm install` will not build it. If `require('better-sqlite3')`
fails with "Could not locate the bindings file":

```sh
npm run rebuild:native
```

In Docker the build stage passes `--ignore-scripts=false`, so this is handled.

## Commands

| Command                  | What it does                                      |
| ------------------------ | ------------------------------------------------- |
| `npm run dev`            | API + Vite dev server together                    |
| `npm run dev:demo`       | The same, with a role picker on the seeded demos  |
| `npm run dev:fresh`      | Stop this checkout's dev servers first, then `dev`|
| `npm run dev:demo:fresh` | The same, then `dev:demo`                         |
| `npm run dev:kill`       | Just stop them                                    |
| `npm run build`          | Compiles the server and builds `web/dist`         |
| `npm start`              | Runs the built server (serves `web/dist` too)     |
| `npm run seed`           | Recreates the two-day demo event                  |
| `npm run seed:long`      | A fortnight-long demo event, with tracks          |
| `npm run create-event`   | Interactive CLI to create a real event            |
| `npm run decrypt-backup` | Opens an encrypted `.lsbk` backup                 |
| `npm test`               | Vitest suite                                      |
| `npm run test:watch`     | The suite in watch mode                           |
| `npm run browser-pass`   | Drive the built app through headless Chromium     |
| `npm run lint`           | ESLint + both TypeScript projects                 |
| `npm run typecheck`      | Just the TypeScript projects                      |
| `npm run rebuild:native` | Rebuilds `better-sqlite3` against the local Node  |

Every pull request, and every push to `dev` or `main`, runs lint, the tests, the
build and the browser pass on GitHub (`.github/workflows/checks.yml`).

## Tech stack

| Layer    | Choice                                                |
| -------- | ----------------------------------------------------- |
| Runtime  | Node.js ≥ 20, TypeScript throughout                   |
| Server   | Express, `better-sqlite3` (WAL, no ORM), plain SQL    |
| Realtime | Server-Sent Events, one stream per event              |
| Frontend | Vite + React 18 + Tailwind, React Router              |
| Auth     | Signed httpOnly cookie, bcrypt-hashed event passwords |
| Tests    | Vitest + supertest                                    |

## Layout

```
server/            Express app, DB layer, SSE, auth, rate limiting
  migrations/      numbered .sql files, applied at boot
  src/shared/      types + timezone helpers, imported by the web app too
web/               Vite React app
scripts/           seed.ts, create-event.ts, decrypt-backup.ts
assets/            brand source SVGs
tests/             Vitest suites
docs/              guides (identity, using, managing, deploy, hosting, import)
web/public/        copied verbatim into the build: the icons, and the four docs
                   the running instance serves for AI agents — llms.txt,
                   agents.md, SKILL.md, api.md
deploy/            Dockerfile, compose, Caddyfile, systemd unit, backup script
_planning/         specs, plans, reviews, the approved mockup — see its README
ARCHITECTURE.md    how it fits together
SECURITY.md        threat model, accepted risks, and every code and link you can hand out
CHANGELOG.md       what has shipped
STATUS.md          current work and the backlog
```

## Docs

| Doc | What it is |
| --- | --- |
| [docs/identity.md](docs/identity.md) | Cookies, display names, instance vs event passwords, speakers, second device |
| [docs/using.md](docs/using.md) | Role tables, filtering, breaks, holding the floor |
| [docs/managing.md](docs/managing.md) | Manage Event tabs, renaming, audit, JSON import |
| [docs/schedule-import.md](docs/schedule-import.md) | Import field reference (already in the repo) |
| [docs/schema.md](docs/schema.md) | Every table and what links to what, generated from the migrations; `npm run schema:pdf` prints it |
| [web/public/openapi.json](web/public/openapi.json) | The HTTP API as an OpenAPI 3.1 document, served at `/openapi.json` and generated from the zod schemas by `npm run openapi` |
| [docs/deploy.md](docs/deploy.md) | Config, Docker, Railway, systemd, backups, upgrades |
| [docs/hosting.md](docs/hosting.md) | Picking and sizing a VPS, hardening, day-2 operations, troubleshooting |
| [web/public/agents.md](web/public/agents.md) | **Served by the instance** at `/agents.md`: the operating manual for an AI agent acting on it. Alongside it [`llms.txt`](web/public/llms.txt) (what this site is), [`SKILL.md`](web/public/SKILL.md) (the packaged-skill format) and [`api.md`](web/public/api.md) (the full HTTP reference) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Internals |
| [SECURITY.md](SECURITY.md) | Threat model, accepted risks, codes and links |
| [STATUS.md](STATUS.md) / [CHANGELOG.md](CHANGELOG.md) | Backlog and shipped work |

## Deploy

Production is one Node process behind Caddy (or another reverse proxy),
writing one SQLite file. Never run two app replicas against the same
database.

```sh
cd deploy
cp libresesh.env.example .env    # COOKIE_SECRET, INSTANCE_ADMIN_PASSWORD, SITE_ADDRESS
docker compose up --build
```

`COOKIE_SECRET` and `INSTANCE_ADMIN_PASSWORD` are required in production.
The rest — Railway volumes, systemd, backups, rotating the cookie secret,
upgrades — is in [docs/deploy.md](docs/deploy.md). Choosing and hardening the
box it runs on: [docs/hosting.md](docs/hosting.md).

How the pieces fit: [ARCHITECTURE.md](ARCHITECTURE.md). Start with **§What a
cookie is, exactly** if you are touching identity or `COOKIE_SECRET`. The
threat model and what every code and link grants: [SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).