---
title: Codebase analysis — size, complexity, dead code and load speed
kind: review
status: final
written: 2026-12-24
updated: 2026-12-24
decisions: []
linear:
  - id: LIB-255
    state: Backlog
linear_checked: 2026-12-24
---

# Codebase analysis: size, complexity, dead code and load speed

Written 2026-12-24 against `feat/room-booking-per-role` (`8bc6fc5`), version
0.9.0. Nothing in the repository was changed by the analysis. Suspected bugs
and items that were not measured are in LIB-255.

**Summary.** The codebase is in reasonable shape structurally. The biggest
speed problem is that the Node server sends everything uncompressed: on a
low-end phone on slow 3G, a first load of the schedule takes about 20 s
uncompressed against about 8 s with gzip.

## How it was measured

- **Size:** non-blank, non-comment lines of tracked `.ts`, `.tsx`, `.js`,
  `.css`, `.sql` and `.html` files.
- **Complexity:** cyclomatic complexity per function from the TypeScript AST
  (branches, loops, `case`, `catch`, `?:`, `&&`, `||`, `??`). Nested functions
  are scored on their own.
- **Dead code:** `knip`, then a reference count for every flagged export in
  its own file, the rest of the source, and the tests.
- **Page load:** headless Chromium against the production build
  (`npm run build`, `SERVE_STATIC=1`) with the seeded 185-session demo event
  `longconf-2026`, signed in as a viewer on a 390 × 844 viewport. Median of 3
  runs (2 on slow 3G). "gzip" is a compressing proxy in front of the server,
  standing in for Caddy's `encode`.
  - Mid phone: CPU throttled 4×, 1.6 Mbit/s down, 150 ms round trip.
  - Low-end phone: CPU throttled 6×, 400 kbit/s down, 400 ms round trip.
- **Server:** a Node client with keep-alive against the same server on the
  same machine (10 cores), 300 requests one at a time and 2,000 requests at 50
  concurrent.
- **Code reading:** two read-only passes, one over `server/src` and one over
  `web/src`. Findings from reading alone are marked "read in code".

## Size

About 62,300 lines of code in 442 files, plus 13,500 comment lines.

| Area                       | Files | Code lines |
| -------------------------- | ----: | ---------: |
| Server (`server/src`)      |    94 |     14,271 |
| Web (`web/src` and config) |   125 |     23,871 |
| Tests                      |   180 |     23,091 |
| Migrations                 |    35 |        422 |
| Scripts                    |     8 |        613 |

Largest files: `web/src/pages/SchedulePage.tsx` (1,133),
`web/src/components/Calendar.tsx` (989),
`web/src/components/SessionModal.tsx` (926),
`web/src/pages/ProfilePage.tsx` (873), `web/src/components/ui.tsx` (780),
`web/src/pages/AdminPage.tsx` (751), `server/src/deviceLink.ts` (730),
`server/src/importEvent.ts` (706).

## Complexity

Of 2,567 functions, the median cyclomatic complexity is 1, the 90th percentile
is 5 and the 99th is 18. 72 functions are above 10 and 19 are above 20; 17 of
those 19 are in the web client.

| Complexity | Lines | Function                                                       |
| ---------: | ----: | -------------------------------------------------------------- |
|        102 | 1,375 | `SchedulePage` (`web/src/pages/SchedulePage.tsx:72`)           |
|         95 |   928 | `SessionModal` (`web/src/components/SessionModal.tsx:131`)     |
|         56 |   347 | `PATCH /sessions/:id` handler (`server/src/routes/sessions.ts:385`) |
|         49 |   674 | `Login` (`web/src/components/Login.tsx:114`)                   |
|         49 |   640 | `ProfilePage` (`web/src/pages/ProfilePage.tsx:45`)             |
|         46 |   638 | `SessionDetail` (`web/src/components/SessionDetail.tsx:113`)   |
|         41 |   189 | block renderer in `Calendar` (`web/src/components/Calendar.tsx:1083`) |
|         39 |   389 | `ImportPage` (`web/src/pages/ImportPage.tsx:75`)               |
|         38 |   748 | `AdminPage` (`web/src/pages/AdminPage.tsx:118`)                |
|         37 |   198 | `applyChange` (`web/src/lib/useEventData.ts:163`)              |

The first three are the ones worth splitting. The `PATCH` handler is the
riskiest because it mixes validation, permissions and writes in one 347-line
function.

## Dead code

- **Exports with no reference anywhere:** `INVITE_MAX_DAYS`
  (`server/src/eventInvites.ts`; `validation.ts` hardcodes 90 instead),
  `resetNotificationPruneCounter` (`server/src/notifications.ts`),
  `configuredEvents` (`server/src/telegram.ts`), `DEFAULT_ROOM_COLOR`
  (`server/src/shared/roomColors.ts`), `LEGACY_TAG_COLOR`
  (`server/src/shared/tagColors.ts`), `SelectGroup`
  (`web/src/components/ui/select.tsx`).
- **Unneeded `export` keyword:** knip flagged 43 exports as unused. Most of
  the rest are used only inside their own file. Three are used only by tests:
  `renderTemplate`, `FieldError`, `ControlAdornment`.
- **Unused dependencies:** `class-variance-authority`, `tailwindcss-animate`,
  `autoprefixer`, `postcss`, `@types/bcryptjs`. `tw-animate-css` is imported
  in `web/src/index.css`, but no class from it appears to be used.
- **Duplicated logic (read in code):**
  - The session INSERT is written twice in `server/src/routes/sessions.ts`.
  - The role upsert is in both `server/src/routes/eventAuth.ts` and
    `server/src/auth.ts`.
  - The 30-second clock is in both `SchedulePage` and `AgendaPage`.
  - The sign-out handler is written inline in seven pages.

## Speed: page load

| Page, device, server                           | Transfer | First paint | Content shown | Main thread blocked |
| ---------------------------------------------- | -------: | ----------: | ------------: | ------------------: |
| Schedule, low-end phone, slow 3G, uncompressed |   799 kB |       9.0 s |        19.9 s |               1.5 s |
| Schedule, low-end phone, slow 3G, gzip         |   225 kB |       3.5 s |         7.7 s |               0.8 s |
| Schedule, low-end phone, repeat visit          |     1 kB |       0.7 s |         1.6 s |               0.1 s |
| Schedule, mid phone, slow 4G, uncompressed     |   799 kB |       2.3 s |         5.3 s |               0.3 s |
| Schedule, mid phone, slow 4G, gzip             |   225 kB |       1.0 s |         2.4 s |               0.2 s |
| Schedule, mid phone, repeat visit              |     1 kB |       0.3 s |         1.0 s |               0.1 s |
| Schedule, desktop, no throttle                 |   799 kB |       0.1 s |         0.5 s |                 0 s |
| Landing, low-end phone, slow 3G, uncompressed  |   407 kB |       8.6 s |        10.0 s |               0.3 s |
| Landing, low-end phone, slow 3G, gzip          |   119 kB |       3.2 s |         4.0 s |               0.1 s |
| Landing, mid phone, slow 4G, uncompressed      |   407 kB |       2.3 s |         2.7 s |                 0 s |
| Landing, mid phone, slow 4G, gzip              |   119 kB |       1.0 s |         1.4 s |                 0 s |

"Content shown" is the largest contentful paint. "Main thread blocked" is the
sum of long-task time beyond 50 ms each.

- **Compression.** `deploy/Caddyfile` compresses; the Railway and bare Node
  paths do not, because `server/src/app.ts` has no compression middleware.
  The schedule JSON alone is 111 kB raw and 6.5 kB gzipped. Whether Railway's
  edge compresses was not checked.
- **First-load weight.** The schedule needs 29 requests and 21 JavaScript
  chunks. The entry chunk is 269 kB (85 kB gzipped). A 61 kB dialog chunk
  loads before any dialog is opened, because `SchedulePage` and `EventBar`
  import five dialogs statically. Built JavaScript totals 970 kB (319 kB
  gzipped) across 40 chunks; every page is already lazy-loaded.
- **Navigation inside an event (read in code).** Search, agenda, track and
  profile each refetch the whole event and reopen the stream, because
  `useEventData` keeps its data in per-page state.
- **Offline (read in code).** There is no service worker and no stored copy
  of the event, so a reload without a connection shows an error. Requests in
  `web/src/lib/api.ts` have no timeout.
- **Rendering (read in code).** Only the selected day is rendered, so the DOM
  stays small (392 elements for the 185-session event). No component is
  wrapped in `memo`, so the 30-second clock and every live update re-render
  the whole day. The effect on a throttled CPU was not timed.

## Speed: server

| Endpoint                                   | One at a time | 50 concurrent              |
| ------------------------------------------ | ------------: | -------------------------- |
| `GET /bundle` (113 kB)                     |        3.3 ms | 161 ms median, 300 req/s   |
| `GET /calendar.ics` (79 kB)                |       21.6 ms | 1.1 s median, 45 req/s     |
| `GET /api/me`, `/api/events`, static files |    about 1 ms | 10–20 ms, 1,800–4,300 req/s |

- **Live updates.** One edit reached 100 open streams in 10 ms and 500 in
  29 ms. Bundle latency was unchanged with 500 streams open. Fan-out is not a
  bottleneck at this scale.
- **Login.** bcrypt runs synchronously in pure JavaScript
  (`server/src/auth.ts:19,30`) at 72 ms per compare, and a viewer login runs
  up to three. The server answers nothing else during that time, so a room
  signing in at once will queue. Concurrent logins were not load-tested.
- **Calendar export.** It is the slowest endpoint by a wide margin. The cause
  was not profiled; `foldLine` in `server/src/ical.ts` is the suspect.
- **Health checks.** Every cookieless request inserts an identity row
  (confirmed: 5 requests, 5 rows). The Docker and Railway health checks call
  `/api/events` every 30 seconds, about 2,900 rows a day.
- **Restart (read in code).** The stream's epoch changes on restart, so every
  client refetches the full bundle within about 3 seconds of a deploy, with
  no jitter.
- **Statements (read in code).** `db.prepare` runs on every call; the bundle
  prepares about 25 statements per request. This is small beside the items
  above.
- **Per-subscriber work (read in code).** Each stream frame is serialised
  once per subscriber (`server/src/sse.ts`), and a draft edit runs role and
  visibility queries once per subscribed identity (`server/src/drafts.ts`).

## Suggested order

1. Add compression to the Node server (skipping the event stream), or
   precompress assets at build.
2. Add a `/healthz` route outside the identity middleware.
3. Make bcrypt asynchronous (native `bcrypt` or a worker thread).
4. Share event data across pages in one provider, and lazy-load the dialogs
   on the schedule path.
5. Delete the six dead exports and five unused dependencies.
6. Split `SchedulePage`, `SessionModal` and the `PATCH /sessions/:id`
   handler.

## Suspected bugs found in passing

Read in code, not reproduced. Tracked in LIB-255.

- Repeated sessions drop `nostrOptOut`: the INSERT for repeats in
  `server/src/routes/sessions.ts` omits the `nostr_optout` column.
- A stream closed by a non-200 reply is never reopened
  (`web/src/lib/useEventData.ts`).
- Changes made between the bundle response and the first stream connection
  are not replayed (`server/src/sse.ts`).
- Proposal events are broadcast on every vote, but no client handles them.
- Files in `web/public` without a content hash (`openapi.json`,
  `favicon.svg`, `llms.txt` and others) are served as immutable for a year.
- A large `export.json` may exceed the 256 kB request body limit on import.
- `Tally` in `server/src/ratelimit.ts` is never swept.

## Not measured

- Real devices; all timings are from throttled Chromium on a 10-core
  development machine.
- The grid view, the admin pages and dark mode.
- Interaction latency (opening a session, typing a comment, the filter text
  box) on a throttled CPU.
- Whether Railway's edge compresses responses.
- Identity sweep time with many rows.
