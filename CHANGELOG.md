# Changelog

All notable changes to this project are documented here.

## [Unreleased]

## [0.12.0] - 2026-12-28

One migration runs on first start: `037_demo_events` adds a column that marks
the generated demo events. There is nothing to do by hand. On an instance with
`DEMO_MODE=1`, every event generated as a demo now lets anyone in without a
password, whatever `DEMO_EVENT_SLUGS` lists. In the API, a wrong instance password now
has the error code `wrong_instance_password` instead of `forbidden`.

### Added

- **Demo events can be made and rebuilt from the app.** Admin → Demo events
  (`/host/demo`, instance password) generates a sample conference: one day to
  three weeks, one to five rooms, a light, normal or dense programme, starting
  today, already under way or in a week, with or without tracks and quadratic
  voting. An existing demo can be archived and brought back, or rebuilt with
  fresh dates. Rebuilding deletes everything in it, and both are only possible
  for events that were generated as demos. Demo events now come with pitches
  to vote on.
- **A script generates new deployment secrets.** `scripts/new-secrets.sh`
  prints new values for the ones you name: the instance password, the cookie
  secret and the key that encrypts Nostr signing keys. It says what each does
  and what changing it costs, and how to keep the Nostr keys readable. It
  only prints; nothing is saved or sent. See `docs/deploy.md`.

### Changed

- **The event list has one Admin menu.** It holds New event, Import, Invite
  links and Demo events. The first two were separate buttons, and the invite
  page was only linked from the New event form.
- **Leaving Settings with unsaved edits offers to save them.** The dialog has
  a third button, **Save and leave**, beside leaving without saving and
  cancelling. If the save is refused you stay on Settings with your edits. If
  a field needs fixing first, the dialog says which instead of offering it.

### Fixed

- **Rebuilding a demo event works once people have used it.** Reseeding failed
  with `FOREIGN KEY constraint failed` as soon as the event held a tagged
  pitch, a profile claim or a notification. Nothing was lost, but the demo
  could not be refreshed.
- **A wrong instance password is called that.** New event, Import, Invite
  links, Demo events and the backup download answered "Your role does not
  allow that", which has nothing to do with it.

## [0.11.0] - 2026-12-28

Two migrations run on first start: `034_pitch_discussions` and
`036_pitch_quadratic_voting`. They add tables and columns only, and there is
nothing to do by hand. 0.10.0 was tagged but not deployed on its own, so an
installation coming from 0.9.0 runs that version's two migrations as well;
its section says what they change.

### Added

- **Each pitch has a discussion.** A pitch on the board opens a thread where
  people ask about it and the pitcher answers, with `@mentions`. The pitcher
  is notified of each comment, as a kind they can switch off. The thread
  closes to new comments once the pitch is placed on the grid, and stays
  readable. Who may write is a new line in Permissions, **Take part in the
  discussion under a pitch**, given to attendees, speakers and organisers by
  default; an organiser hides a comment with the same permission that hides a
  contribution. **Discussions on pitches** in Settings turns the feature off
  for an event: the threads are hidden, not deleted, and return when it is
  turned on again. An export carries each pitch's comments.
- **Quadratic voting on the pitch board.** **Voting on pitches** in Settings
  chooses how a board is voted on: **Interest**, the one click per pitch every
  event has had, or **Quadratic**. In the quadratic mode each person has a
  budget of credits, 25 unless the organiser sets another, and casting n
  votes on one pitch costs n × n: one vote is 1 credit, two are 4, three
  are 9. The board shows the credits a person has left, each pitch has a
  stepper for their votes, and pitches are ranked by total votes. Credits
  come back when a pitch is placed on the grid or withdrawn, and placing a
  pitch stars the session for everyone who voted for it. Switching mode
  deletes nothing: interest and votes are stored apart and each waits for
  its mode. Who may vote is the existing permission, now named **Register
  interest in a pitch, or vote on it**.

## [0.10.0] - 2026-12-27

Two migrations run on first start. `033_room_booking_per_role` replaces a
room's one booking switch with one for attendees and one for speakers; both
start where the old switch was, so nobody's rights change. `035_session_color`
adds a column. There is nothing to do by hand, and the app copies the
database before it migrates. To go back to 0.9.0, restore that copy: 0.9.0
refuses to start on a migrated database.

One API change: a room answers with `booking` in place of `openBooking`.
`openBooking` is still accepted on writes and in an import document.

### Added

- **A room has a page.** Pressing a room's name on the schedule opens it, as a
  track's name already did: where the room is, how many it seats, who may book
  it and when, and every session in it, day by day.
- **An organiser chooses where session colours come from.** Settings gains
  **Session colours** under Schedule display: the colour behind the time in
  the list view can be that of the session's room (the default), its track or
  its format. With track or format, the card names it first. The setting is
  in the audit log and travels in an export. Migration 035 adds the column.
- **The demo events have formats.** Keynote, Talk, Workshop, Lightning talks
  and Discussion are defined, and most demo sessions have one.

### Changed

- **The info button is redrawn.** The ⓘ on the schedule's room and track cards
  and beside a setting is now a solid disc, slightly larger, instead of a thin
  outline that blurred at its size.
- **The info panel on a room or track card is easier to read.** The
  description, the seats and who may book the room are separate sections with a
  line between them, and the seats and the booking rules have an icon each. A
  track's panel is laid out the same way.
- **The slot you draw on the grid stays outlined while the form is open.**
  Pulling out a new session opened the form and removed the outline, so the
  grid behind the form no longer showed which room and time were being
  filled in. A faint dashed outline now marks that slot until the form is
  saved or closed.
- **The list view puts the time on the left of each session, in colour.**
  Start, end and length stand in one column down the side of the list, on the
  colour of the session's room, so you can scan the day by time and see at a glance
  what is where. Breaks line up in the same column.
- **A room says who may book it per role, and when.** A room had one switch,
  "attendees may book this room", which also let speakers in and could not be
  limited to part of the day. Manage Event → Programme now has one switch for
  attendees and one for speakers on each room, independent of each other;
  with both off only organisers place sessions there, as in a room that was
  not open for booking. Under a switch that is on, **Only at certain hours**
  sets the hours that role may book between, and a single day can keep
  different ones. Bookings outside the hours are refused, the grid offers
  only the slots inside them, the room's ⓘ says who may book it that day, and
  the session form shows your hours beside each room. Existing rooms keep
  their behaviour: an open room is open to both roles at any hour. API:
  `RoomDto.booking` replaces `openBooking` in responses and in the export;
  `openBooking` is still accepted on `POST`/`PATCH /rooms` and in an import
  document, as both roles at any hour. Migration
  `033_room_booking_per_role.sql`.
- **Speakers can no longer book against a session everyone should be at.**
  Marking a keynote *everyone should be at this* stopped attendees from adding
  sessions while it ran but let anyone with the speaker role through. Only
  organisers can place a session against it now. Sessions already on the grid
  stay where they are.
- **Event settings are sorted into six titled groups.** The Settings tab
  was one unbroken list of thirteen fields in the order they had been
  added, with the audit log between the pitch board and the participant
  label. They now sit under Event, Dates and hours, Schedule display,
  Participation, Passwords and Audit log, still saved by the one button.
  A result in the Manage search box names the group as well as the tab,
  for example "Settings · Dates and hours".
- **Long explanations in event settings moved behind an ⓘ.** Most fields
  on the Settings tab carried two to four lines of text under them, which
  made the form about twice as tall as its controls. A field now shows at
  most one short line, and the rest opens from an ⓘ beside its label, by
  hover, focus or tap. Each of those texts runs 30 to 70 words. The three
  passwords and the two fields of Invite by QR follow the same rule.

### Fixed

- **The list view stops scrolling at the end of the day.** Since the time
  column was added to the list, a day with breaks could be scrolled a long way
  past its last entry, into an empty page.
- **The schedule header stays open when the page opens at the current time.**
  A schedule opened while its event is running starts at the current time,
  and the header read that as scrolling into the day: the weeks, the day
  strip and the action row folded away as soon as the page appeared, most
  visibly straight after signing in. They now stay until you scroll further
  down yourself.
- **A new session drawn to an unlisted length opens on its title.** Drawing
  a session of, say, 40 minutes opened the form scrolled down to the
  minutes field with the caret in it. The form now opens at the top with
  the caret in Title, and the minutes field takes the caret only when
  "Other…" is picked.
- **A session says which track it is on, and its room and track are links.**
  The session panel and its full page named the room, the speakers and the
  tags but never the track, so it could only be read from the grid's track
  columns or the edit form. Both now show it with its colour, and pressing the
  room or the track opens that room's or track's page.

## [0.9.0] - 2026-12-24

Three migrations run on first start (031 to 033): pitch details, event
invites and the per-event design. They add tables and columns and need
nothing from an operator. Part of this section was already running in
production under 0.8.1, since `main` took it on 21 December (PR #149)
without a version of its own: drawing a session on the grid, the grid's
rooms sharing the width of the screen, Manage Event in the menu, the
one-column session page, the arrow in the comment box, the capitalised
chips, the uniform back links, the session panel's description surface,
and the time field and tour fixes. Everything else is new to production
with this release.

### Added

- **An event has a design, and the organiser picks it.** Settings gains
  **Design**, which sets how the event looks to everyone who opens it, so two
  events on one instance no longer have to look alike. There are two:
  **Standard**, which is the app as it was, and **Friendly**, which is rounded
  and a little comic: chunky headings, a soft green-grey page, rounder
  corners, in light and in dark. A second setting, **Own choice of design**,
  is on by default: each person can then pick a different design for that
  event in their profile menu, kept in their own browser and seen by nobody
  else. Turn it off and everyone sees the event's design. Both settings are
  in the audit log and travel in an export. The design applies inside the
  event; the login page, the landing page and the events list stay in the
  standard design.
- **Invite someone to create an event without the instance password.** The
  host opens `/host`, enters the instance password and makes an invite link.
  Whoever opens the link gets the Create an event form, or the import page,
  with no instance password to type; the event they create makes them its
  organiser and the link stops working. A link is valid for 7 days unless the
  host sets another length (1 to 90), can be limited to one event address,
  and can be withdrawn while unused. `/host` lists every link and the event it
  created. Sharing the instance password for this was the only option before,
  and that password also opens the download of the whole database. API:
  `POST`, `GET` and `DELETE /api/event-invites`, and `X-Event-Invite` in
  place of `X-Instance-Key` on `POST /api/events` and `/api/events/import`.
  Migration `032_event_invites.sql`.
- **The host can reset a locked-out event's organiser password.** An
  organiser who forgot the organiser password and is no longer signed in
  anywhere had no way back in. On `/host`, under Locked-out organisers, the
  host picks the event and gets a newly generated organiser password to pass
  on; the old one stops working at once. Organisers already signed in stay
  signed in, the viewer and attendee passwords do not change, and the event's
  log shows that the host did it. API: `POST
  /api/events/:slug/organiser-password` with `X-Instance-Key`.
- **A pitch can say its format, its length and when it would like to run.**
  The pitch form gains the format picker from the session form, and three
  optional fields: a length, a preferred day and a preferred start. They are
  wishes, not a booking — a pitch still has no room and no slot, and nothing
  is checked against the grid. The board shows them on the pitch, and the
  organiser's **Place on the grid** form opens with them filled in and can
  change them. The format is carried onto the session, so a placed pitch is
  no longer the one session created without one.
- **Draw a session on the grid.** On the calendar grid, pressing on an empty
  slot and pulling down opens the session form with that room, start time and
  length filled in. On a touch screen it is a tap on the slot and a second tap
  on the outline. A slot offers itself only where the session could be saved:
  for an attendee, a room open for booking, a time free in that room, and no
  session holding the floor. Rooms view only; the **+ Session** button is
  unchanged.

### Changed

- **The Create an event form says its passwords are per role.** The three
  fields read "Viewer role", "Attendee role" and "Admin role". The middle one
  used to repeat the word typed under "What you call your participants", in
  whatever case it was typed; all three are now fixed names. A line under
  them says there is a fourth role, Speaker, with no password: an admin
  invites each speaker from their profile with a four-word code or its link
  or QR code.
- **The grid's rooms share the width of the screen.** Every column was 176
  pixels wide whatever the window, so four rooms on a laptop used two thirds
  of the grid and left the rest as an empty panel. The columns now divide the
  width between them, up to 320 pixels each; with only a room or two the grid
  ends at the last room instead. On a phone, and with more rooms than fit,
  nothing changes: columns stay at 176 pixels and the grid scrolls sideways.
- **The landing page lists what LibreSesh does.** Below the first screen
  there is now a features section, in two groups: what everyone at the event
  gets and what organisers get, one line each, closing with a note that it is
  free, has no ads and is open source. A "See what it can do" link under the
  buttons jumps to it. Each feature has its own icon. A new page,
  `/features`, holds the full list in eight groups and is linked from the
  section. The intro paragraph is shorter and says the same in about half
  the words.
- **A new logo.** The mark is a calendar between two braces in which five
  booked cells form an L and the space they leave is a plus: room for one
  more session. The wordmark is set in Sora with both words in one colour.
  It replaces the old logo in the header, on the sign-in page, on the landing
  page and the event list, and as the favicon and home-screen icon. On the
  landing page and the event list the mark draws itself in when the page
  opens, in about a second and a half, and again every minute; with reduced
  motion on it just appears.
- **Manage Event is in the menu behind your name.** It was a button on the
  schedule's toolbar, so it existed on the schedule and nowhere else; from a
  session, the agenda or a profile an organiser went back to the schedule
  first. The menu is on every page of the event, and the row is its first
  item, for organisers only. The toolbar keeps Arrange. The tour's
  "Organiser tools" step is gone with the button, and its first step, on
  the menu, says where Manage Event is.
- **A session's full page is one column, centred.** It was two: the
  discussion on the left and, on the right, a rail holding Edit and the
  comment box, which left a third of the width behind a box that is empty
  until you type in it. The session is now a card with its title, then
  When, Where and Speaker set out as three labelled facts, then the
  description on a tinted surface of its own; the discussion is a second
  card under it, comment box first. The + Session button is gone from the
  page, and so is Delete, which is in the edit dialog. The scrollbar sits
  at the window's edge instead of the column's.
- **Posting a note is a small arrow inside the comment box.** The
  full-width "Post as <name>" button under the comment box, in the session
  panel and on the full page, is a round arrow in the box's bottom corner.
  The name you post under is the button's tooltip and its label for a
  screen reader.
- **"Official" and "Everyone should be here" start with a capital.** The
  two chips at the top of a session were lower case, while the same words
  on the schedule's badge and in the session form were capitalised.
- **Every link back looks the same.** "Back to the schedule", "Back to
  all events" and the link back from a profile were written four ways: an
  arrow typed into the text, an underlined sentence, an underlined
  sentence inside another sentence. They are one link now: an arrow in a
  round disc beside the words, no underline, and the disc fills when the
  pointer is over it. "← All events" on the new-event and import pages
  reads "Back to all events" like the rest.
- **The session panel sets the description apart too.** In the panel that
  opens over the schedule, the description sits on the same tinted surface
  as on the full page, and a rule and a "Discussion" heading with its count
  separate the session from what people wrote under it.

### Fixed

- **A question, note or link you post on a session's full page is scrolled
  into view.** The field sits above the lists and a new entry lands at the
  end of its list, so on a long discussion the message said it was added
  while the entry itself was screens below. The new entry is now brought to
  the middle of the view and outlined for two seconds. The sheet does the
  same.
- **A time field stands as tall as the fields beside it.** The button that
  opens the list of times was 28px inside a box built for a 24px line, so
  every From and To field stood 42px beside 38px name fields, selects and
  buttons — the Breaks row in Manage Event showed it most. All of them are
  38px now.
- **The tour points at what it is talking about.** Three things were wrong
  with the highlight. It was a square hole, so a rounded button showed bare
  corners inside it; it was built from four tinted panels whose edges showed
  as thin lines where they met; and once you had scrolled into the day, the
  header had folded its day picker, view switch and + Session button away,
  and the tour cut its hole around the empty place they had been. The hole
  now takes the shape of the control, the dimming is one piece, the header
  stays open while the tour runs, and the highlight follows a control that
  moves. "Skip tour" is an X in the corner of the card.

## [0.8.1] - 2026-12-14

A number given late. Everything listed here was already running in production
before this version existed: the two fixes since 2 October (hotfix #134), the
session form change since 11 November, when it reached `main` beside 0.8.0
without a version of its own. This release names what is deployed and changes
nothing a visitor sees. The one thing new in it is internal: `AdminPage.tsx`
and `SchedulePage.tsx` were split into smaller files, with no change in
behaviour. No migrations.

### Changed

- **The session form shows which times a room has left.** A taken slot used to
  be found out by pressing Save and reading the refusal. The Start list now
  greys the times that would run into another session in the chosen room, for
  the day and length picked, and the Duration list greys the lengths that
  would not fit from the chosen start; both follow the room, the day and a
  repeat onto several days. A time typed past the list is named under the
  fields — *"Rust for people who like Python" (10:00–10:45) is already in this
  room* — and is not sent. Attendees are also kept off the hours a session
  holds the floor. Placing a pitch does the same. An organiser may still
  double-book through the session form, as before: the rows are greyed and
  the overlap named, but they stay pickable. Saving as a draft is never held
  back, since a draft claims no slot.

### Fixed

- **The identity sweep no longer takes the server down.** Every night, and at
  each boot, identities that never became anybody are deleted after thirty
  idle days. The audit log keeps a visitor's identity id when they type a
  wrong password, and the schema has no cascades, so the first such row to
  reach thirty days made the delete fail on its foreign key and the process
  exit with it — production, 2 October, in a restart loop until the row was
  older than the code. The sweep now nulls the pointer in the audit log and
  on a notification's actor before it deletes, leaves alone an identity that
  owns anything at all, and a sweep that fails is logged and skipped rather
  than fatal.
- **The Telegram poller no longer fails every quiet poll.** `getUpdates` is a
  long poll that Telegram holds open for twenty-five seconds when nothing has
  happened, and the call ran under the ten-second timeout meant for sending a
  message. Every quiet poll was cut off and counted as a failure — seventeen
  thousand in one production log, one line every twenty — and a real reply
  could wait up to a minute for the backoff to clear. The poll now gets a
  timeout longer than the time Telegram may hold it.

## [0.8.0] - 2026-11-10

### Added

- **The audit log says what a settings change changed.** A line used to say
  "edited event" and leave the organiser to guess which of the fourteen
  settings moved. Worse, the name on every line is looked up when the page is
  read, so after a rename every earlier line — the creation included —
  carried the new name and the old one was nowhere in the log. Each line
  about the event's settings or its permissions now lists what moved, by the
  label the form gives it, with the value before struck through and the value
  after beside it: *Name: "Old" → "New"*, *Day starts: 08:00 → 09:00*,
  *Star sessions: viewers, attendees → attendees*. The line that created the
  event (or imported it) lists what it started as. A password change names
  the password and nothing more. The filter box searches these too, so the
  old name still finds the rename (migration 029).

  **And every line keeps the name the thing had at the time.** Renaming an
  event, a session or a room used to rewrite its whole history, because the
  name beside each line was looked up when the page was read. The writer now
  stores it, so the lines before a rename go on saying the old name and the
  rename's own line says the new one. Lines from before this are frozen at
  the names they showed when the upgrade ran (migration 030).

- **An event can publish its programme to Nostr.** Organisers switch it on
  from Manage → **Publish** → Nostr, behind a list of exactly what leaves the
  instance: every session that is not a draft becomes a NIP-52 calendar entry
  under the event's own key, kept equal to the database by a publish queue
  that debounces a drag storm into one update and retries a refusing relay
  with backoff; the event itself is a calendar and a profile, so a follower
  sees its name rather than a bare `npub`. Deleting, drafting or opting out a
  session sends a deletion request; **Retract everything** sends one for all
  of it and switches off. Kind-1 notes ride the shared announcer beside
  Telegram, one per trigger, each naming its sessions by address so a capable
  client opens them. The signing key is generated once, encrypted at rest
  under a key derived from the instance secret, exportable and importable
  from the tab, and never appears in a response or an export. Authors and
  organisers can keep a session or a pitch off Nostr with a box on the form,
  ticked by default while the event publishes; an opted-out item is named in
  no note either. The session sheet shows an *on Nostr* badge once a relay
  has it. Nothing changes for an event that never switches it on.
  `SECURITY.md` gains the key as a credential, a *What a Nostr relay sees*
  section and the relay list as an accepted outbound risk.
- **An event can announce itself into a Telegram group.** Organisers connect
  one from Manage → **Publish** → Telegram: add the bot, generate a code, type
  `/bind <code>` in the group. Publish is a new tab, because where the schedule
  goes outside this app is its own job and the next such connection belongs
  beside this one rather than further down Settings.

  **How loud it is, in four settings, each naming something it really does.**
  *Light* is a message before each start time. *Medium* adds the whole day each
  morning, at an hour the event picks on the venue's clock — one line a session,
  read over breakfast to decide where to be. *Heavy* adds a session the moment
  it is placed, and a note when one moves. A session added inside the *how
  early* window is announced as that slot rather than twice over, and moves are
  held for up to a minute so dragging a morning about is one message and not a
  dozen. Only sessions the group has already been told about are mentioned when
  they move — announcing the move of a session nobody knew existed would
  disclose it.

  Every option carries an **Example** button showing the messages that setting
  would actually send, drawn from this event's own schedule and from the
  choices on screen rather than the ones last saved. These are the only
  settings whose effect is invisible from the screen that changes them — it
  lands in somebody else's Telegram, tomorrow. The group is then told what is coming up, once
  per start time, fifteen minutes ahead by default — every room starting at
  10:00 in one message rather than five. `/next` answers in the group, and
  `/unbind` stops it from there.

  **The bot belongs to the event.** The organiser pastes a token from BotFather
  into that same section, so Telegram works on an instance whose operator has
  set nothing up, and the group sees a bot named after the conference.
  `TELEGRAM_BOT_TOKEN` stays as a fallback for a single-tenant instance. Set
  `PUBLIC_URL` for the messages to carry links.

  A saved token is never readable again — the settings screen shows its last
  four characters — and never travels in an export. It is the first plaintext
  credential in the database, and what that costs is in SECURITY.md.

  **You write the line.** Each session renders through a line of your own:
  `{title}`, `{room}`, `{track}`, `{speakers}`, `{format}`, `{tags}`,
  `{streams}` and `{time}` are filled in per session, anything in
  `[square brackets]` disappears when what is inside it is empty, and the rest
  is literal — *Annnoooounciiiiiing: {title}!* is a perfectly good line. The
  brackets are what stop “Repair café, by ” on a session nobody is credited
  for. A line that names something there is no value for, or leaves a bracket
  open, is refused when you save it rather than at 09:45 on the day.
  `{streams}` is the one that publishes something the password gate would
  otherwise hold — a session link in a message still asks for the event
  password, a stream address does not — so it is not in the line you start
  with.

  Drafts, deleted sessions and archived events are never announced, and the
  connection never travels in an export. What a connected group can see is in
  SECURITY.md.

- **`/openapi.json`: the API as a machine-readable document.** `/api.md` has
  been the reference programs write against since 2026-09-10, and it said
  outright that there was no OpenAPI document. There is now, at
  `/openapi.json` — OpenAPI 3.1, 80 operations, generated by `npm run openapi`
  from the code that already defines the API rather than written beside it.
  Request bodies come from the same zod schemas that validate the requests, so
  a body in the document cannot disagree with what the server accepts; paths
  and methods are read out of the routers, which is the only place they exist;
  and `tests/openapi.test.ts` regenerates the document and fails when the
  committed copy is behind, the way `docs/schema.md` already works. A new route
  fails the suite until someone writes it a summary.

  Two things it deliberately does not carry. Response bodies are typed as
  objects, because the DTOs are TypeScript interfaces rather than schemas and a
  second hand-maintained source of truth for them would be worse than a pointer
  to `/api.md`. What a role may do is not in it either: capabilities are
  middleware an organiser can change while the event is running, so the honest
  answer is the bundle's `permissions` map at runtime, and the document says so
  rather than freezing a copy. `/api.md`, `/agents.md`, `/llms.txt` and
  `/robots.txt` all point at it, and `/agents.md` no longer lists "OpenAPI
  document: none yet" among this instance's capabilities.


### Changed

- **A dropped stream is caught up, not answered with the whole event again.**
  Reconnecting refetched the entire bundle — 102 KB, 6.1 KB gzipped, 4.4 ms of
  server CPU — every time. The stream tells browsers to retry three seconds
  after a drop, so one wobbling access point meant a bundle build per device
  per wobble, and 200 people in a room reconnecting once a minute meant 200 of
  them a minute from a single venue. Every frame now carries an `id`, each
  event keeps a ring of its recent frames (the last 200, up to five minutes
  back), and a browser sends the last id it saw back as `Last-Event-ID` by
  itself — so a stream that dropped for a moment is handed the two or three
  frames it missed. A quiet event costs nothing at all: a first connection is
  given a position straight away, so a tab that has seen no frames still has an
  id to come back with. The refetch survives as the fallback, asked for with a
  `resync` frame, for a gap too old to replay or an id from before a restart.
  A draft is still replayed only to someone who may see it: the ring records
  the question each frame was addressed with, not the frame, and asks it again
  of whoever is reconnecting. Nothing to do at deploy time; `/api.md`,
  `/agents.md` and the agent skill document the header.

- **The served agent docs describe the shapes an agent actually has to guess.**
  A fresh agent was pointed at a running instance with nothing but
  `/llms.txt`, `/agents.md` and `/api.md`, and asked to read a programme, star
  two sessions and post a note. It completed all three without a single `4xx`,
  but guessed four times, and each guess is now written down. `/api.md` gains
  the `{session, contributions}` shape of `GET /sessions/:id`, the request body
  and `201` of `POST /sessions/:id/contributions`, the empty `204` of
  `PUT`/`DELETE /sessions/:id/star`, the `GET /api/me` response, and a table
  separating the bundle's `starredSessionIds` (yours) from `starCounts`
  (everyone's) and `contributionCounts`. `/agents.md` folds `GET /api/me` into
  step 1 of the flow, so a client that kept its cookie jar stops sending a
  password it does not need, and warns that a tool's own timezone conversion
  should be checked against `event.timezone` before it is trusted. `/SKILL.md`
  carries the same two bundle fields and answers "what is on my agenda"
  locally. `/llms.txt` moves its pointer to `/agents.md` above the description,
  because the agent read most of the file before finding it. No API changed;
  nothing the three tasks needed was missing.

### Fixed

- **A session going live no longer shoves its own title and time down the
  block.** A grid block's badges — `draft`, `clash`, `competing`, `now` — sat
  in the same row as the tag dashes. That row is the height of the dashes,
  4px; a badge is a 16px chip, so any badge grew the row and carried the title,
  the time and the lines under them 12px further down the block. The other
  three badges are fixed properties of a session, so a block wearing one merely
  looked different from its neighbours, but `now` arrives on the clock: at the
  minute a session started, its text jumped down a line and fell out of step
  with every block beside it, and on a short block the push sent the time under
  the bottom edge, which is clipped. The badges are now drawn over the block's
  top corner instead of inside its flow — the corner they already appeared to
  occupy — so they cost the block no height and every block's title sits on the
  same line whether or not it is running. The strip takes the block's own
  background, so a title long enough to reach a chip truncates under it rather
  than running through it.

- **`/robots.txt` is a file, not the app.** Every path the server does not
  recognise is handed `index.html` so a deep link survives a refresh, and
  `robots.txt` was one of those paths: a crawler asking for it got a page of
  markup with a `200` and nothing in the status to tell it apart from a real
  answer. There is now a `web/public/robots.txt`, which Vite copies into the
  build the same way it places `/agents.md` and `/api.md`. It disallows `/e/`,
  where every event lives behind a password, and leaves the landing page — the
  only page written for a stranger — indexable. The comments above the
  directives point at `/llms.txt`, `/agents.md`, `/api.md` and `/SKILL.md`: a
  crawler ignores them, but the agent in the 2026-09-15 walk-through read
  `/robots.txt` second, ahead of `/llms.txt`, so it is a discovery surface
  whether or not it was meant as one.

- **Navigating away from a page that failed leaves the failure behind.** A
  caught error stuck for the life of the tab: the boundary kept drawing its
  apology however far the visitor moved, so Back from a route that threw
  landed on the same screen and the app read as dead rather than as one bad
  page. The boundary is handed the current path and clears the error when it
  changes. Only a boundary already showing an error resets, so an ordinary
  navigation never remounts the tree below it.
- **A provider that throws no longer blanks the whole app.** The error boundary
  sat inside the router and the three context providers, so it caught a route
  that threw but nothing thrown by `MeProvider`, the theme effect or the
  router's own setup — and those are the failures that take every page at once
  rather than one route. It is now mounted at the root as well, around the
  whole app, so nothing below `createRoot` renders unguarded. The boundary is
  also rendered in the suite for the first time: a component that throws is
  mounted inside it and the fallback a visitor is left looking at is asserted,
  where before only its source text was read.
## [0.7.4] — 2026-09-15

A patch number that understates one thing: read rate limiting is gone. The
`read` token bucket no longer exists, so no `GET` is metered and no operator
knob turns it back on. Writes, password attempts and identity minting are
limited as before. No migration, and nothing to do at deploy time.

### Changed

- **Reads are no longer rate limited.** Every `GET` — the bundle, a session,
  the calendar feed, the audit list, the per-event export, the landing page's
  event list, `/me` and the login prefill — is now served without being
  metered, and the `read` token bucket is gone. It allowed 300 a minute per
  person and, since the address bucket became 100× the personal one, 30,000 a
  minute per address. Neither number defends anything: the limiter runs inside
  the process it would protect and is not a denial-of-service defence, so the
  only thing a read ceiling could do was refuse a real room — a hundred people
  on one conference wifi opening pages, with their agents reading alongside
  them. Writes, password attempts and identity minting are limited as before.
  `SECURITY.md`, `/api.md`, `/agents.md` and the agent skill say so.
- **The event list separates the demo fixtures and puts the archive behind a
  button.** It was one flat list in start-date order, which stood three
  unlike things side by side: the conference you are running, the seeded
  samples that exist to be clicked around in, and every event that has
  already finished. On a demo instance the samples outnumbered the real
  events; on a long-lived one the archive buried them. Live events come
  first, the demo ones follow under their own heading with a line saying
  their login asks for no password and their data is reset, and the archived
  ones sit behind an **Archived (2)** button that starts closed. An instance
  with no demo events is labelled as little as before: one plain list, no
  headings. An event only counts as a demo where its login really does hand
  out roles on a click, so the same fixture on an ordinary instance — where
  it asks for a password like any other event — is listed like any other
  event.

### Fixed

- **The full-page session view lines up with its own header.** Opening a
  session as a full page left the event bar at the schedule grid's width while
  the content under it took the narrower page measure, so on a desktop the
  logo and the profile chip sat 64px outside the title, the back link and the
  composer — the header and the body read as two pages stacked. The bar now
  takes the page's measure, as it already did on the agenda, search, a track
  and Manage Event, and below `sm` the page tightens its padding with the bar
  so the two share a left edge on a phone as well.
- **An open session no longer refetches itself in a loop.** Selecting a session
  loaded its contributions, and loading them dispatched the session it had just
  read back into the bundle — which replaced the selected object, which the
  effect watched, which loaded them again. The panel fetched
  `/sessions/:id` about eighty times a second for as long as it was open, until
  the read rate limit refused it and the page showed "Too many requests". The
  effect now watches the selected session's id, which does not change when its
  contents do. Removing the read limit is what made this visible: with nothing
  left to refuse it, the loop no longer stopped on its own.

## [0.7.3] — 2026-09-14

A patch number that understates two things: `POST /api/events/:slug/clone`
is gone, so any script that called it must move to export-then-import, and
the bundle is now built for Chrome 111, Firefox 114 and Safari 16.4. No
migration, and nothing an operator has to do at deploy time.

### Added

- **The dev server names the checkout it serves.** Under `npm run dev` a
  strip along the bottom of every page says which working tree and branch
  this is, the commit the tree sits on (with a note when it has uncommitted
  changes) and when the server came up, read from git as you go rather than
  stamped at start. With several worktrees each running a server, the tab
  alone did not say which checkout was on screen. The × folds it to a corner
  tab that brings it back. Only the dev server has it; a production build
  carries neither the bar nor its request.
- **A session says who created it, and when.** Under the time and room, a
  history line behind a small clock: *Created by @name* with the moment on
  the event's clock, and *edited …* once it has been changed since. The
  speakers are who gives a session; the person who booked the slot is often
  somebody else, and until now nothing on the session said who. The full
  page carries the line for everyone; the panel over the grid shows it to
  organisers alone, so an attendee's quick look stays as short as it was.
  Each row of the Drafts list names its creator the same way.
- **The export carries the whole frame.** Alongside the settings it always
  wrote, an event's JSON export now has its audit retention, whether it badges
  official sessions, whether it runs a pitch board, and the **permission
  matrix** — every capability with the roles allowed it, as the effective
  matrix rather than the stored overrides, so the file reads on its own. Roles
  themselves stay out: who holds admin is bound to identities, like the
  password hashes. Sessions carry their `seriesId`, so a linked run is one run
  in the file too.
- **The importer reads all of it back.** The four settings and the matrix are
  optional keys on the document; a capability this version no longer knows is
  skipped with a warning rather than refused, so an old export keeps opening.
  A `series` label on session rows links them on landing, under a fresh id,
  and an export's `seriesId` becomes that label at the door.
- **Every part of the export is a checkbox.** Settings, permissions, rooms,
  tracks, tags, formats and breaks join sessions, people, pitches and
  contributions as things an export can leave out; only the event's name,
  address, timezone and dates are always written. Untick everything and the
  file is those four lines. What is left out is pointed at by nothing that
  stays: a session exported without tags names none, a pitch exported without
  sessions has no placed session. Sessions need rooms and contributions need
  sessions, and the boxes say so. On the route, `?include=` takes any of the
  eleven names.
- **The import rehearsal has a box per part.** After *Check it*, the parts
  the document carries — settings, permissions, rooms, tracks, tags, formats,
  breaks, sessions — are checkboxes; unticking one leaves it out and runs the
  check again, so the counts on screen are always the counts of what Import
  sends. What goes takes its references with it: a session loses its track,
  tags or format when that part is left out, and the sessions go with the
  rooms. Profiles, pitches and contributions are not offered because the
  importer never reads them; the first warning still says so.
- **The import page takes a new name and dates,** next to the address it
  already took. Blank means "as written". With new dates, breaks and track
  hours pinned to a day of the old ones are left out rather than refused, and
  the check names each one — a lunch that runs every day comes along, last
  year's Friday party does not.

### Removed

- **Duplicate Event.** The form on the Settings tab and `POST
  /api/events/:slug/clone` are gone. Running an event again is the round trip:
  Backup → untick all four parts → download, then Import with a new address,
  name and dates. The clone was a second, hand-written copy of event creation
  that had already fallen behind — it forgot tracks, breaks and the matrix and
  demanded all three passwords when creating by hand no longer did — and the
  round trip carries everything it did plus what it forgot. It also asks for
  the instance password, as every other way of making an event does; the
  clone was the one path that did not. Searching Manage Event for "duplicate"
  or "clone" now leads to Backup. Old audit rows still read "duplicated".

### Changed

- **The build and test tools took their last two majors.** Vitest 3 → 5
  carried the two moderate advisories `npm audit` still listed, a path
  traversal in its module mocker that only a running test process could
  reach; the audit reads **0** again. Vite 6 → 8 swaps esbuild and Rollup
  for Oxc and Rolldown underneath, and raises the browsers the bundle is
  built for to Chrome 111, Firefox 114 and Safari 16.4 — anything older
  gets the same app it did before only if it can run that syntax. Nothing
  in the served output changes on purpose: the built app was driven through
  headless Chromium with console and network clean, and the dev server's
  API proxy behaves as before. Neither package runs in the deployed image.

## [0.7.0] — 2026-09-14


### Added

- **A track has its own page.** Pressing a track's name on the grid's column
  card opens every session on it, all days at once, as a list grouped by day
  in running order — the grid shows a strand one day at a time, and "what is
  this track" is a question about the whole event. The page leads with what
  the strand is for in the organiser's words, the hours it keeps and the days
  that keep their own, and a session opens on the schedule on its day. The
  *Unassigned* column's name opens the search page on the sessions still
  waiting for a track. On the card itself the session count and the hours
  have moved behind the ⓘ, next to the organiser's note: the card is the
  track's name, as a room's is.

### Changed

- **The + Session button carries no count.** The number of open pitches
  used to ride on it, and every digit made the button wider on a phone where
  it already shares a row with the view switch. The count is still on the
  *Pitch a session* row inside the menu, as the drafts count is on its row.
- **The phone drops the bare `↕`.** Below the tablet width the header's
  Arrange button had no words, and since 0.6.0 the + Session menu carries the
  same toggle as *Arrange sessions* with a sentence. On a phone the button is
  gone wherever that menu offers it; on a desktop it stays. The tour no
  longer stops on a control the viewport has hidden.
- **A track's "day that differs" is a button until you want it.** The
  editor used to keep a day picker, two time boxes and *Add day* open under
  every track's hours, as if every track kept a different window somewhere.
  Most never do. The row is now a single **+ A day that differs** button; it
  opens into the fields when pressed, and folds back once the day is added or
  cancelled. Days already added are listed as before.

### Fixed

- **The About page names the deployed commit without a variable being set.**
  The 0.6.0 fix only took where a `BUILD_COMMIT` reference variable had been
  added to the service by hand: Railway forwards the variables set on a
  service to the image build, not its own commit variable, so a service
  without that one still read "unknown". The commit is in the server's
  environment once it runs, so the server reads it there and the page takes
  it from the server wherever its own stamp is missing. Nothing to configure
  on any service.
- **The schedule comes back in the view you left it in.** Every way back to
  it — a track's page, a profile, Manage Event, the link in the event bar —
  opened the bare schedule, and the bare schedule meant the organiser's
  default view again: read the grid, open something, come back, and you were
  in the list. The view and the rooms-or-tracks axis you last chose are now
  remembered on the device, per event, and used whenever the link says
  nothing. A shared link that names a view still wins.

## [0.6.1] — 2026-09-11


### Fixed

- **Only a demo event says its data may be reset.** On an instance running in
  demo mode, the About box on every event read "demo instance — the data here
  is reset", including the real events that instance hosts, whose data is
  never touched. The line now appears only on the demo events themselves, and
  says "may": nothing reseeds even those on a schedule, only an operator
  running `npm run seed`.

## [0.6.0] — 2026-09-11

Upgrading runs one migration at boot: `022_session_drafts.sql` adds a
`draft` column to sessions, off for every session that already exists. No
operator action, nobody is signed out.

### Added

- **An instance now explains itself to AI agents.** Four documents, served by
  the running instance rather than kept in the repository, because the programs
  that need them arrive over HTTP with no checkout. They are four because the
  conventions that grew up around agent access answer different questions, and
  an agent tends to arrive knowing only one of the names: `/llms.txt` says what
  this site is, `/agents.md` is the operating manual, `/SKILL.md` is the same
  in the packaged-skill format, and `/api.md` is the full HTTP reference —
  every endpoint, every error code, the limits. Each links to the other three.
  Nothing new is exposed: this is the interface the web app has always used,
  written down.

  They lead with the three things that keep a program out of trouble — fetch a
  schedule in one request rather than crawling it, subscribe to changes rather
  than polling for them, keep your cookie — and they end with what a program
  should not do on a person's behalf. Reading a schedule for someone is what
  this is for; a pitch or a question appears under their name to a room of
  people who will answer it; and stars and interest are private signals the
  event uses to decide what gets a bigger room, so an agent manufacturing them
  corrupts the thing they are for. A test walks the server's routes and fails
  when one is missing from the reference.
- **A session can be a draft.** The session form has a **Draft** switch, on a
  new session and on an edit: *Keep this off the schedule for now*. A draft is
  seen by the organisers, whoever added it and the people credited on it, and
  by nobody else — not on the schedule, not in anyone's calendar feed, not on
  a speaker's profile. It keeps its room and time, drawn greyed and dashed
  for the people who can see it, but holds neither: someone else may book the
  slot, and publishing it is checked the way booking it would be. It is also
  the way to take a session off the programme without deleting it — the
  people who starred it are told it was taken off, once, and it keeps its
  words, speakers and slot for when it goes back on. Only whoever added it
  and the organisers may draft or publish a session; a co-speaker can still
  edit its words.
- **View drafts, from the + Session menu.** While you have drafts, the menu
  gains a row that lists them all — title, day, time and room, earliest
  first — and opens the one you pick. With none, the menu is unchanged.

### Changed

- **Arrange sessions is in the + Session menu too.** An organiser on the
  grid finds it under a rule at the bottom, after any drafts, worded the same
  as the button a row further down and toggling the same mode: *Arrange
  sessions* with a sentence on what dragging does, *Done arranging* while it
  is on. That button is a bare `↕` on a phone; the menu row is where it gets
  its words. The full-page session view keeps the menu without the row, as
  there is no grid under it to drag on, and nobody but an admin in the grid
  view sees it anywhere.
- **The login page warns before it makes you wait, and shows the wait as a
  clock.** Five wrong passwords cost nothing and the sixth costs two minutes,
  but nothing said so until it happened: the fifth miss answered "that password
  doesn't match", and the wait was discovered by pressing again. The last two
  free attempts now say what is coming — *"Two more tries before a two-minute
  wait"* — and the miss that starts a wait carries the wait with it, so the
  page begins counting down on the same answer rather than on the next press.
  Every wait the server imposes is shown the same way, the visitor's and the
  address's and the whole event's, as a reason and a running clock on the
  button and beside the box.
- **The view switch reads List then Grid, and Grid asks rooms or tracks
  itself.** On an event with tracks the choice used to be a second pair of
  buttons that appeared beside the switch in the grid and vanished in the
  list, and on a phone the row wrapped under it every time it came. The Grid
  button now carries a small arrow and opens a two-row menu — *Rooms*,
  *Tracks*, a sentence each, the one showing ticked — so the row is one width
  in both views. Without tracks nothing changes but the order: Grid is the
  plain button it was, with no arrow. The tour's separate stop on the old
  pair is folded into its stop on the switch, worded for tracks only when
  the event has them.
- **The schedule header on a phone.** A long event used to spend two rows on
  choosing a day — a rail of week chips, and that week's days scrolling
  sideways under it — and both sat between the event bar and the first session.
  Past the week threshold (default 8 days) they become one control,
  `‹ Wed 18 Sep ›`, holding every day of the event grouped under its week with
  the session counts and dimming the strip carried. The chevrons keep the
  neighbouring day one tap away, which is the only thing the old strip was
  better at. Under the threshold nothing changes: the day strip stays, and it
  now has the arrows the week rail has always had, so a day past its edge is no
  longer a day you never find. A desktop keeps both rows. [LIB-189, LIB-192]
- **One button for adding a session and pitching one.** *Add a session* and
  *Pitch a session* were the same question asked twice — do you have a room and
  a time, or only an idea? They are one `+ Session` menu now, with a sentence
  each, which is the only place that difference could actually be explained.
  Where only one of the two is open to you it is a plain button that does that
  one thing. It also appears on a session's own page, which until now had no
  way out but backwards. [LIB-193]
- **"Propose a session" is gone.** It was a synonym for *pitch* three taps from
  the pitch board, and it was untrue besides: with the capability and a room
  open for booking, a session goes straight onto the grid with nobody reviewing
  it. The form says **Add session** to everyone now, because it is the same act
  whoever does it. [LIB-191]
- **The grid and the list say which day they are showing.** The day picker
  folds away as soon as you scroll into the day, and nothing else on screen
  named the day — a tab left open overnight, or a screenshot of a grid, said
  nothing at all. It sits in the space above the first session, and on the
  list's first time row, so it costs no height in either.
- **The header's controls are one height.** They were 30, 32 and 34 pixels in a
  row of siblings that should read as one line: the padding matched everywhere
  and the box model did not. The search field also stops demanding space it has
  to take from its neighbours, so an attendee's Now button no longer wraps to a
  second row on a 360px phone.
- **An attendee's `+` no longer gets a row to itself.** Manage and Arrange are
  organiser-only, so everyone else fell through to a full-width line holding
  one right-aligned `+` and nothing else. [LIB-190]

### Fixed

- **The About page names the deployed commit on Railway.** It read "unknown"
  there: the image is built without the git history, and nothing on the
  platform handed the build the commit it was building. The Dockerfile now
  asks Railway for its own commit variable and stamps the build with it, and
  prints what it received into the build log so a missing stamp can be traced
  rather than guessed at. Nothing to configure.
- **People on one wifi no longer use up each other's allowance.** Every limit
  on how fast you can do something was counted twice: once against you, and
  once against the network address you came from. At a conference that second
  count is the whole room behind one access point, sharing a budget the size of
  one person's — so thirty changes a minute was the entire room registering
  interest in the pitches together, and ten comments a minute was the entire
  room asking questions during a talk. Whoever got there first spent it, and
  everyone else was told to slow down at the busiest moment of the day. The
  address is still counted, at a hundred times the size: enough that no room
  will reach it, and still there if a single machine tries to flood the server.
  What one person may do on their own is unchanged. Password attempts are
  deliberately left as they were — those are counted per address on purpose,
  because that is how guessing is caught.
- **Starring a session moves the number beside it.** The star turned amber
  under a tally that did not budge, which reads as the click not having worked
  — and because stars carry no server change event, nothing corrected it until
  the next reload.

## [0.5.0] — 2026-09-10

### Security

- **An event stops accepting new sign-ins when it is being guessed at.**
  Five wrong passwords cost nothing: mistyping a four-word phrase is the
  usual reason anyone gets it wrong. The sixth attempt waits two minutes, the
  next five are free again, and the eleventh waits a quarter of an hour, as
  does every attempt after it. Entering the correct password clears the
  count, so the next mistake starts from five again. Attempts are counted per
  person rather than per network address, so several hundred people sharing
  one address do not share one allowance and nobody is delayed by someone
  else's mistake. That alone does nothing against an attacker using a hundred
  addresses, so failures are also counted per event: past sixty in an hour,
  and only when they come from at least ten different addresses, the event
  stops accepting new sign-ins for fifteen minutes. A single address cannot
  trigger that, which matters, because otherwise one person could block
  sign-ins for an entire event at will. Anyone who already has access is
  unaffected, reading and writing carry on, and no password is compared while
  sign-ins are stopped. The organiser sees a line above the audit log saying
  how many attempts have failed and whether sign-ins were stopped.
- **The password fields say what they are worth.** All three lead with the
  offer to generate one for you, four random words, which is stronger than
  anything worth typing. Type your own and the field says what that password
  opens: the viewer password is usually read aloud to an audience, the admin
  password changes the event. Choose one of the handful anybody would guess
  first, or the event's own name, and the field says so. It never refuses,
  and nothing asks an event already running to change a password it is
  using.
- **The instance password is no longer guessable at write speed.** It opens
  event creation, import and the whole-database backup, and every instance
  shares one. It sat behind the ordinary rate limit for changes, which allows tens of
  thousands of guesses a day from a single address. It now sits behind the
  same rate limit as an event password: five attempts per address and per visitor
  every quarter hour, with a refund when the password is right, so a working
  client is never slowed by its own use. Every miss is recorded in the audit
  log. In production the server refuses to start on a password under sixteen
  characters and says so on the console under twenty-four.
- **A visitor who sends no cookie can no longer fill the database.** Every
  such request used to create a row before any limit ran, which is why the
  limits keyed on that row never bit. Creating one is now rate-limited per
  network address, three hundred every quarter hour, a figure set by the case
  where everyone on one network shares a single address. Past that the request
  simply carries no identity: reading a public page still works, and anything
  that needs a role says so plainly and names the wait. Rows that never became
  anybody — no role, no name, no profile, no calendar subscription — are
  deleted after thirty days.

### Added

- **A schema page generated from the migrations.** `docs/schema.md` draws
  every table as an entity diagram — columns, keys, and a labelled line for
  each foreign key — and lists, per table, what it references and what
  references it, with the unique indexes. It is read from SQLite's own
  pragmas on a freshly migrated database, so it describes what this build
  makes, on the demo and in production alike. `npm run schema` rewrites it
  and a test fails when a migration has moved on without it. `npm run
  schema:pdf` prints the same page to `docs/schema.pdf`, A3 landscape, using
  the Chromium the browser pass already drives and a bundled copy of Mermaid,
  so it works without network.
- **The event bar is on every page of an event.** The logo, the event's
  name, the notification bell and the menu behind your name were the
  schedule's alone. The agenda and search had the logo and the name with no
  menu; a profile, the pitch board and Manage Event had a *← Schedule* link
  and nothing else — your agenda, your calendar, another device and the way
  out all meant finding the schedule first. One bar now, the same on every
  page, sized to the page under it; under the name it says how to get back
  to the schedule, or where you came from when the page knows. On Manage
  Event, everything on the bar asks the Settings tab's *Leave without
  saving?* first, the way its own tabs do. *Take the tour* stays a schedule
  row: the menu leaves it out where there is no tour to start.

### Changed

- **The event login's endpoint is `/login`, not `/gate`.** The rename that ran
  through the code and the documentation reached the route as well:
  `GET /api/e/:slug/gate` no longer answers. Nothing an operator has to do,
  but a browser left open on the old page calls the dead path until it is
  reloaded, so a deployment is best followed by a reload rather than by
  wondering why one tab stopped signing anybody in.

- **The schedule keeps the event bar through the fold.** Scrolling into the
  day used to put the whole header away — logo, name, bell and menu along
  with the weeks, the day strip and the action row. Only those rows fold
  now; the bar stays, on the schedule as on every other page. The day gets
  about fifty pixels less back on a phone, which is the price of never
  losing the way home or the menu behind your name.

## [0.4.0] — 2026-09-09

### Added

- **The audit log links to what it names.** A line said *ada deleted session
  “Opening keynote”* and left you to find both. Now the name opens Ada's
  profile, and the title opens the session — or **Trash**, when that is
  where it went, which is the reason an organiser is reading the log in the
  first place. A note opens the session it was left on; a pitch opens the
  board; a room, tag, track or format opens the Programme tab; an archived
  person opens the People tab. A thing the server can no longer find stays
  plain text rather than becoming a link to nothing.

- **A speaker code has its own door, and its own link.** The gate now says
  *I have a speaker code* next to *I'm already here on another device* — the
  box that took the code was there, but only behind a sentence about device
  linking that a speaker on their one phone would never click. When the code
  does not match, the gate says to ask the organiser rather than hinting at a
  ten-minute clock a speaker code does not have. And on the profile page,
  beside the phrase, the organiser now gets the same code as a link and a QR:
  opening `/e/:slug#c=<phrase>` signs that device in as the speaker with
  nothing to type. The code rides in the part of the address a browser never
  sends, as the invite QR's password does, and is taken out of the address
  bar before the page draws. One code, and one link, work on as many devices
  as the speaker opens them on, until the organiser revokes it. A device that
  is already somebody in the event — an organiser checking their own link —
  is asked before it is switched, so the link cannot silently sign them out.

### Changed

- **The review queue is walked by machine now.** The flows that used to wait
  on somebody clicking through them are clicked through by the suite instead,
  against the real server: taking the day's filters to the search page, the
  export checkboxes, the leave-without-saving guard, starring from a grid
  block, the role menu, the People table's columns, a claimed profile, an `@`
  in a description, the audit log's links, and the page re-theming when it
  comes back on screen. What still needs eyes is what no simulated browser
  has: layout, paint, drag, both themes, and a phone.
- **The profile-edit switch is named for everyone.** The Permissions tab
  called it *Edit their own speaker profile*; since every attendee has a
  profile, it now reads *Edit their own profile*, and the table in
  `docs/using.md` says the same.
- **Link another device wears the devices glyph.** The menu row that mints
  the phrase was plain text between Calendar and Theme, and the one thing in
  the menu nobody found. It now carries the same laptop-and-phone icon as the
  gate's *I'm already here on another device*, so the two ends of the flow
  are marked alike.
- **The test suite renders the app now.** Every route mounts under a
  simulated browser, talks to the real server, and is held to a clean
  console — where React reports a bad ref, a missing key or an update it did
  not expect. Until now nothing in the suite rendered a component, so a React
  or router upgrade could pass every test and still break the page. For what
  a simulated browser cannot show — layout, the time box, the theme following
  the system — `npm run browser-pass` drives the built app through a real
  headless Chromium and fails on the same signals. Every organiser-only
  route is now called by a viewer, an attendee, a speaker and a browser with
  no role, and must refuse each; a count check fails when a new such route
  appears without a row in that table. And every control the Permissions
  tab governs is rendered for each role with the switch on and off, and
  looked for by name — the star, the composer, Hide, Remove, Add session,
  Edit session, Pitch a session, the interest button, Edit full name — so a
  control wired to the wrong switch, or to none, fails the suite.
- **React moved to 19.** Taken after the suite could render, not before:
  every route mounted clean under it on the first run, and the only edits
  were two type annotations. Nothing you can see changes; it is the runtime
  every library the app sits on has been testing against for a year.

### Fixed

- **The login page asks for the password first, and the username after it.**
  The two boxes used to stand on one card with the name below the button and
  behind a rule, so somebody who filled the password and pressed got nothing at
  all: the button was disabled until the name had something in it, which
  swallowed the Enter key too, and the sentence naming the missing field was
  never reached. Now the page asks for the password alone and a card titled
  *Pick a username* follows it — so a wrong password is wrong before you have
  chosen a name, and an empty box is told which one is missing. A device that
  already holds a name in the event is entered under it on the first press, and
  the invite QR's card is unchanged.

- **A speaker can edit their own talk in an organiser's room.** Opening their
  session showed an empty Room box, a notice saying no room here is open for
  booking, and a Save button that could not be pressed — so the description,
  the one thing a credited speaker may change, could not be saved. The room a
  session is already in is no longer treated as a room being booked.

- **Minting a speaker code no longer counts as a visit.** The People tab
  showed *seen just now* beside a speaker the moment an organiser generated
  their code, before the speaker had opened anything. The record that the
  code hands out was being created with a last-seen time. It now starts
  without one, and gets it on the first request the speaker's device makes.
  Existing rows are repaired on upgrade: a profile whose code is still
  unredeemed, and which was never seen after the minute it was created,
  goes back to a dash.

- **The comment box posts as who you are here.** Its button said *Post as*
  and then the name the instance offers a newcomer, which follows the last
  name typed at any gate on this instance: enter another event as *admin*
  and this one said *Post as admin*, whatever you are called here, and
  re-entering with the password did not put it right because the name you
  hold here was already yours. The button now names what you go by inside
  this event, as the header and the profile page always have.

- **The time box knows its hour from its minutes.** 0.3.6 typed the colon
  after two digits and left the rest to the browser; the fix that followed
  only filtered what went in — digits, four at most. Neither knew where the
  caret was, so a `0` typed into `12:30` became `10:23` and the next three
  keys fell off the end: the report was `0725` "turning into 07:23". The box
  is now the segmented widget it replaced, without the look. A click selects
  the hour or the minutes under it, and what you type replaces that segment;
  a finished hour hands the caret to the minutes; digits typed at the end of
  a full time start its minutes over, so `11:10` and then `0000` is `11:00`,
  not `11:10` with a `0` left over. Typing into an empty box reads left to
  right as before — `0`, `07:`, `07:2`, `07:25`, and `9` is `09:` at once.
  Backspace over the colon takes the hour digit with it. Up and Down step the
  hour or the minutes, whichever the caret is in. And Enter, which the last
  two versions swallowed on every press, settles the time and then saves the
  form, as it does from every other field.

- **The page now obeys the Permissions tab.** A viewer an organiser had
  allowed to add notes, links and questions never got the composer, and an
  attendee the organiser had shut out kept the button and got an error on
  sending. The server was right both times; the page decided from the role's
  *name* instead of the matrix. Every such control now reads the matrix —
  the composer, removing and hiding contributions, starring, **Add session**
  (which also needs a room open for booking), pitching, registering interest,
  and editing your own profile — and a test walks every capability, every
  role and both settings of the switch, asking the page and the server the
  same question and failing when their answers differ. That sweep found one
  gap on the server too: editing your own profile by its id ignored the
  *Edit their own profile* switch, which only the other route honoured.
- **A role change reaches the person's open page.** When an organiser
  changed someone's role, that person's page kept its old controls until
  they reloaded: a demoted attendee kept buttons that now failed, a promoted
  one saw nothing new. The change is now sent to the person concerned over
  their own live connection, and only to them, and the page re-derives its
  controls at once. Permission changes already worked this way.
- **The gate has a way off it.** The page that asks for an event's password
  was a card alone on a blank page: no logo, no link, nothing to say what
  site this was or where the other events were. Someone holding the wrong
  link, or the wrong password, had nowhere to go but the address bar. It now
  wears the same small header as every other page — the mark goes home, and
  **All events** is one link away.

## [0.3.6] — 2026-09-07

### Added

- **A mention in a session's description links, and lands.** `@ada` in a
  comment linked to Ada and rang her bell; the same words in a session's
  description were plain text, and the description box had no menu to pick
  her from. The description box is now the same composer as the comment box —
  type `@` and the event's people are offered — and on the session panel the
  name links to her profile, as it does in a comment. She is told once, when
  the session is made or when an edit first names her; an edit that keeps her
  name where it was says nothing, a run of repeats counts as one mention, and
  naming yourself never rings. A `@name` inside a code span or an existing
  link stays as written. A profile's **bio** works the same way: the bio box
  offers the menu, the name links on the profile, and the person hears once
  — *ada mentioned you in their bio* — with the entry opening that profile.
  Pitches are not yet covered.

- **Leaving Settings with unsaved edits asks first.** Manage Event → Settings
  is the one form on the page with a Save button, and switching tab, picking a
  search result on another tab or going back to the schedule dropped whatever
  was typed there without a word. Each of those now asks *Leave without
  saving?* — leaving puts the form back to what is saved, staying leaves it
  as typed for you to press Save. A reload or a closed tab gets the browser's
  own warning. The browser's Back button is the one door not covered.

### Changed

- **The time box types the colon for you.** After two digits of hour the box
  reads `08:` and the next digits are the minutes — which is what "jump to the
  minutes" means in a box with no segments, and what a phone's numeric
  keyboard, which has no colon key, needs to type a whole time. Two digits
  that cannot be an hour, `93`, were the start of `9:30` and are split as
  such. A backspace that removes the colon is respected; nothing is put back.

- **The server's own dependencies moved a generation.** Express 4 → 5, zod 3 →
  4, marked 14 → 18, bcryptjs 2 → 3 and better-sqlite3 11 → 13, each taken on
  its own and each checked against the thing it could break rather than against
  a version number. Two of them would have shipped a fault the test suite could
  not see: one made the server refuse to start whenever it was serving the built
  app — which is to say, only in the image people actually run — and the other
  is the link-title flaw under Fixed below. Passwords hashed by earlier releases
  were verified to still work before the change, not after, and the database was
  opened both ways it can be opened: freshly created, and already full.

### Fixed

- **A link title in a description could run code.** Markdown lets a link carry
  a title — `[text](https://example.org 'the title')` — and the title went into
  the page without its quote characters escaped. A title containing one could
  close the attribute early and add an event handler of its own, so anyone who
  could write a session description, a pitch or a profile bio could run script
  in the browser of everyone who read it. Reachable only after the markdown
  parser was updated — the previous version happened to escape titles itself —
  and now escaped where it is written, rather than left to the parser.

- **The list has the now line too.** In List view the only trace of the
  current time was a "next / now" pill on one row's clock — no line and no
  time — so switching from the grid on the day of the event lost the one mark
  that said where you were. The list now draws the grid's yellow line across
  **every card that is running**, as far down each as that session has run,
  the way the grid's line crosses every block that is on — a first cut put
  it under the running row, which read as "now is after this", and a second
  gave it to one row only, which read as "only this one is on". On each card
  it is where the minute is — a third cut snapped it to a seam between the
  card's text, which put a session with seven minutes left a border below its
  card — held inside the card's edges, drawn behind the card's text and
  paler than the grid's, so it marks the minute without striking anything
  through. When nothing is running it sits between two rows. The list's line
  carries no time: the Now button in the
  header says it, and a chip beside the cards cost the row a gutter for
  nothing. In the grid the time has moved into the time gutter: it used to
  lie over the first column's block and scroll away with it. The Now button
  and opening the schedule mid-event both land on the first running card's
  line.

- **The page catches up with the system theme when you come back to it.**
  The 0.3.5 fix listened for the OS switch from the app itself, but a browser
  delivers that switch only to a page that is on screen: a phone that went
  dark at sunset with the app in the background, or a page brought back from
  the back-forward cache, came back light and stayed light until the profile
  menu's toggle mounted and applied the theme. The follower now also re-reads
  the theme whenever the page becomes visible again.

- **The front door fits a phone.** On a phone the landing page came up wider
  than the screen: its right edge was cut off and you zoomed out to see the
  whole of it. The board preview's address bar was the cause — a line that
  never wraps, sitting in a column that grew to hold it. The column is now
  held to the width the screen has, and the address bar shortens itself with
  an ellipsis the way it always could.

## [0.3.5] — 2026-09-07

### Added

- **A mention lands somewhere now.** Writing `@ada` in a comment linked to Ada
  and told her nothing; the way she found out was the hallway. There is a bell
  in the header — where the **?** used to be — with the things addressed to
  you: mentions, a session you speak at moving or being cancelled, one you
  starred moving, your pitch getting a slot, and a new pitch for organisers.
  Each of the five is a switch you own, under **Settings** in the panel; they
  are yours and per event. Opening the panel is the read, so there is no
  second button for it. Nothing is sent by email.

  What it stays quiet about is the point: your own actions, a name repeated in
  one comment, and an edit that only changed the title — a session has to
  actually move. Notifications keep for 30 days once read and 90 unread.

- **An eye beside the event password.** The gate's password box showed dots
  and nothing else, so a password read off a slide or heard across a room
  was typed blind and, when refused, retyped blind. The box now has an eye
  at its end: press it and the characters show, press again and they hide.
  It never submits the form, the caret stays where it was, and the browser
  still recognises the field as the login it was — saving and filling the
  password works as before.

### Changed

- **Tags are calmer, and a format no longer looks like one.** A session with
  four tags was four saturated blocks shouting over the title they belonged
  to. Every tag now wears its colour as a pale wash with the hue on its edge,
  instead of filling the chip with it — which changes every tag ever created,
  in every event, with nothing to migrate and no colour to re-pick. The eight
  palette colours are unchanged and still tell each other apart. The format
  moves out of that row and sits beside the title with no fill at all, just a
  rule in its own colour: a format is what a session *is*, a tag is what it is
  about, and two coloured pills side by side read as one list of
  interchangeable labels. The colour swatches in Manage Event stay fully
  coloured — that is where you judge a colour, so it has to be the real one.

- **The time fields are the app's own: type it, or pick a quarter hour.** A
  session's start, a break's from and to, a track's hours and the day's own
  start and end were the browser's clock widget: segmented digits with the
  operating system's blue highlight, a clock glyph that could only be dimmed
  or inverted, and a popup that could not be themed at all — the one control
  left on the page that looked like the browser rather than the app. Each is
  now a box in the app's own field, with a chevron beside it that opens the
  same list control as Room and Day. The box takes what you would actually
  type — `9`, `930`, `9:30`, `2pm` — and settles it onto the five-minute
  grid when you leave it; ↑/↓ nudge by five minutes. The list is the day in
  quarter hours, for when a glance beats typing. Both are capped to the
  event's day: the list offers only those hours, and a time typed outside
  them lands on the nearer edge — the two fields that set the day's hours
  are the only ones left open. Something that is not a time is marked while
  it sits in the box and put back when you leave. A time saved off the grid
  still shows and re-saves as it was.

- **Help lives in the profile menu now.** The header's **?** held two items —
  the tour and About — and cost a permanent control for a question asked
  twice a visit. Both sit at the foot of the profile menu, in a group of
  their own below Theme, because they are about the app rather than about
  you. The slot they leave is where the bell goes.

- **React Router 7, and the last advisory is gone.** Router 6 carried an open
  redirect: a path beginning with a backslash in `<Link>` or `useNavigate`
  could send a visitor off-site. Nothing in this app builds a path from
  anything a visitor types — every one of them is an absolute `/e/…` composed
  in code — so it was never reachable here, which is why it waited for a
  version bump rather than a patch. `npm audit` now reports **0
  vulnerabilities**, down from 10.

- **The server image runs Node 22.** `deploy/Dockerfile` built and ran on
  `node:20-slim`, a runtime that reached end of life in April 2026 and has
  taken no security patches since — while the development container had been
  on Node 22 the whole time, with a comment on the line saying not to stay on
  20. Both build and runtime stages are now `node:22-bookworm-slim`, with the
  Debian release pinned rather than floating, so an image rebuild cannot
  quietly change what the build stage can install. `engines` says `>=22.13`
  and the Node type definitions match the runtime again.

  **If you deploy this, rebuild the image** — the base changed, and a host
  distro picked to match the old `node:20-slim` should be checked against
  Debian 12 / Ubuntu 24.04. `better-sqlite3` compiles and runs on Node 22;
  nothing in the database or its file format changes.

- **The linter moved to ESLint 10 and flat config.** `.eslintrc.cjs` was on
  ESLint 8, a version that stopped getting fixes; the config file format it
  used is gone in 9. `eslint.config.js` replaces it, with every house rule
  carried across intact — the ban on physical `left/right` Tailwind utilities
  that keeps RTL one `dir` attribute away, the raw `<input>`/`<textarea>`/
  `<select>` bans, and the narrower exemption that lets `ui.tsx` and
  `ui/` use the elements the primitives are built from. Verified by probe
  rather than by hope: the same 256 source files are linted, still clean.

  `eslint-plugin-react-hooks` came forward 4 → 7, which brings the React
  Compiler's own rules. Eleven of the fourteen new ones pass and are on from
  now on. Three find real things in existing components — reading a ref during
  render, and setting state synchronously inside an effect — and are off by
  name in the config with the work written down, rather than off by silence.

### Fixed

- **A blank page after navigating now fixes itself.** Every route loads as its
  own chunk, and nothing caught a chunk that failed to arrive: React tore the
  whole app down and left an empty page that only a manual refresh brought
  back. The usual cause is not a fault at all — publishing a new version
  changes the file names, so a tab someone left open all morning asks for one
  that no longer exists the next time they tap through. The app now recognises
  that and reloads itself once, silently. If the reload does not help, it says
  so with a Reload button instead of reloading again, because a page that keeps
  reloading is worse than one that stops and explains.

- **A pitch notification opens the pitch board.** Tapping one in the bell sent
  you to the front door instead: it navigated to `/e/<event>/pitches` while the
  board has always lived at `/e/<event>/proposals`, so the catch-all route
  bounced you to the landing page with no error to explain it. The bell now
  points at the route that exists, and a test walks every `/e/<event>/…` link
  the app builds against the route table, so the next dead link fails the suite
  rather than the visitor.

- **A dragged session no longer flashes back to its old slot.** In Arrange,
  dropping a block was meant to hold it where it landed until the server
  answered; instead it snapped back for the whole round trip — about half a
  second — and then jumped forward when the save came back. The hold was
  built correctly on 2026-08-30 but never actually received the save to wait
  for: the page handed the grid a handler that discarded it, so the hold let
  go on the very next tick. It waits now, and the type of the handler makes
  the mistake uncompilable. Nothing about syncing changed; the server and the
  live stream were never the cause.

- **The page follows the system theme without being asked.** With the theme
  set to *System*, the operating system switching to dark at sunset left the
  page light until you opened the profile menu — the thing listening for the
  switch lived inside that menu's toggle, and so only existed while the menu
  was open. It listens from the app itself now, on every page, and a theme
  chosen in another tab of the same site applies here too. An explicit
  *Dark* or *Light* still wins over the system.

- **The event name gets three more characters on a phone.** The name is the
  only thing in the header that truncates, so every pixel the row spent on
  padding and gaps came off the title. Below the `sm` breakpoint the header
  gives back 18px — the page padding, the gaps beside the name, and the gap
  between the bell and the profile chip — about three characters at that
  size. All three header rows move together so the logo stays in step with
  the filter row under it; nothing changes on a wider screen.

- **A demo visitor is asked for a name before being offered a role.** The
  demo gate's three role buttons are disabled until a name is typed, and the
  name box was drawn *below* them — so the gate opened on three dead controls
  with nothing saying why. Through an invite link it was worse: the box was
  not drawn at all, which disabled the buttons for good and left no way in.
  The box now comes first, on every path in. The buttons stay disabled until
  there is a name, deliberately: entering without one is what fills a roster
  with generated names.

## [0.3.0] — 2026-09-05

### Added

- **Import from a file, and give the event a new address.** The import page
  took a paste, with a file link in small print. Now there is a **Choose a JSON
  file** button, the box takes a dropped file, and the name and size of what
  was loaded are shown. Under the box an **Address** field overrides the
  document's `slug` — the edit every restored export needs, since its own
  address is taken on the instance it came from — without opening the file.
  Changing the address withdraws a rehearsal the same way editing the document
  does, so what you approve is always what you send.

- **Choose what an export carries.** The event export was all or nothing — a
  speaker list for a website, a programme to move elsewhere and a co-organiser's
  copy all came with every profile, pitch and comment. Manage Event → Backup now
  has four checkboxes: **Sessions**, **People**, **Pitches**, **Contributions**.
  The event's settings, rooms, tracks, tags, formats and breaks are always in
  the file; a part left out is absent from it rather than empty, so a reader can
  tell "none" from "not exported". From the command line it is
  `?include=sessions,people` on `export.json`; a plain GET is still everything.

- **A repeat is one line in the audit log, not fourteen.** Placing a session
  across a fortnight wrote fourteen entries, and an edit applied to a series
  wrote one per occurrence — enough to bury the rest of the morning's history,
  and enough for a single long run to push earlier actions past the retention
  cap on its own. A bulk action now reads as one line — *created 7 sessions
  "Morning yoga"* — that opens to show every session, each with its own id and
  time. Nothing is hidden: the rows are all still there, and the filter box
  finds a folded one by its id. Applies to placing a repeat, editing a series,
  and linking or unlinking a run.

- **The pitch board is now optional, and its button says what it does.** On an
  event with a fixed programme the board was a link in the header to a page that
  stayed empty all week. Manage Event → Settings has a **Pitch board** switch;
  turn it off and the button, the page and the pitch form all go. It is a hide,
  never a delete — the pitches, their interest and anything already placed from
  them stay exactly where they are, and come back untouched if you turn it back
  on. On by default, and a duplicate of an event keeps whichever way it was set.

  The button itself is **Pitch a session** rather than "Pitches": it says what
  you can do there, which is what somebody who has never been to an unconference
  needs to read. On a phone, where that row is already full, a lightbulb carries
  it.

- **Find a setting without knowing which tab it is on.** Manage Event is seven
  tabs of unrelated jobs, so knowing what you want to change told you nothing
  about where it was. There is a **Find a setting** box above the tabs now:
  type what you are after — including the words you would actually use, so
  "retention" finds the audit cap and "qr" finds the invite links — and picking a
  result switches to the right tab, scrolls to the field and rings it.

- **Search everywhere — the filters stop being about one day.** A tag, a room, a
  track, ★ my agenda and the filter box all narrowed *the day on screen*, so
  "show me everything tagged design" meant setting the tag and then walking the
  day strip, re-reading the same panel on each day. The filter panel now ends in
  **Search everywhere**, which takes the filters you have already chosen to the
  results page and applies them to the whole event, grouped by day. The page
  carries the same panel, so you can keep narrowing once you are there, and the
  whole question — query and chips — is in the URL, so it is a link you can send
  someone.

  One filter means something better off the day scope: **Now / next** on the
  grid can only mean a minute of the day being drawn, and on the results page it
  means *has not ended yet*, across dates. And the results page no longer drops
  your filters when you re-run the query.

- **An `@` menu in the comment box — pick a person instead of spelling them.**
  Typing `@` did nothing until the whole name was right, which asked people to
  know a username by heart and punished a typo with plain text. Now `@` opens a
  list of the event's people, filtered as you type; ↑/↓ moves, Enter or Tab
  picks, Escape dismisses that one menu, and a tap works on a phone. What it
  inserts is the directory's own spelling plus the space the parser needs, so a
  mention picked from the menu cannot fail to link. A surname finds the person
  ("@lovelace" → Ada Lovelace), a two-word name stays reachable after the space,
  and an email address still opens nothing.

- **Mentioning a person, first cut — names you can click, and `@username` that
  links.** A name in a comment used to be plain text, so the way to point at a
  co-host was to describe them. Now a comment's author links to their profile,
  and writing `@ada` in a comment links to Ada — the same profile a speaker's
  name on the session already opens. Matching is against the usernames the event
  actually holds (unique per event), case-insensitive and longest-match, so a
  multi-word username resolves and `a@b.com` stays an email. The parse is a
  shared tokenizer so a mention means the same thing everywhere it is written.
  **No notifications yet** — a mention links, it does not yet land anywhere that
  survives a closed tab. Spec and the delivery half:
  `_planning/specs/mentions-and-notifications.md`.

- **Linked sessions — keep a recurring session in step without locking it
  down.** A talk that runs every morning was placed one row per day, and those
  rows knew nothing about each other: renaming or re-rooming the run meant
  editing each day by hand. Attendees felt it most — someone offering morning
  yoga had no way to keep their copies together at all.

  You can now **link** same-named sessions into a series. The **Repeat** control
  places a session on several days at once and is no longer organisers-only —
  the attendee running morning yoga can lay down the whole week and keep it
  linked in one go (an attendee's run is held to the same per-day rules a single
  open session is). Or link after the fact: on a saved session, *Link matching
  sessions…* lists the other times you run it under that title (with select-all)
  and links the ones you tick.
  Editing a linked session then offers a reach — *this only*, *this and later*,
  or *all in the series* — and applies your change to the rest. The default
  stays this-session-only, and **time is never propagated**: each occurrence
  keeps its own slot, so moving one never moves the others. *Unlink this one*
  drops a session back out.

  Linking never grants edit rights you did not already have: the list only ever
  offers sessions that are yours, and a series edit skips — and tells you about
  — any occurrence that isn't ("applied to four of five"). Migration 017.

- **A session can say what kind of thing it is.** The app had one word for a
  session — `type`, meaning `official` or `open` — and that says who put it
  up, not what it is. So nothing anywhere distinguished a five-minute
  lightning slot from a three-hour hands-on workshop, and a reader had to
  infer it from the description and the height of the block.

  Sessions now carry a **format**: a talk, a workshop, a panel, a jam. It is
  the first control in the session form, above the title, because it is the
  first thing anyone asks about a session. It carries no length — what a
  session *is* and how long it runs are two different facts, and a workshop
  is a workshop at ninety minutes or at a whole afternoon. It shows as a
  coloured badge at the head of the session sheet, and it is named first
  there too: what the session is comes before who placed it.

  Formats are defined per event in Manage Event → Programme, beside rooms,
  tracks and tags, because an unconference invents them. Nothing is created
  by default; the section offers a dozen common ones — keynote, lightning
  talks, poster session, excursion — as one-click suggestions, and an event
  that runs none of them can type its own and never see the list again. An
  organiser who has defined none is told so in the session form rather than
  shown nothing, which was indistinguishable from the feature not existing.
  Deleting a format leaves its sessions where they are, without a kind.

  Its own table rather than a reserved tag: a session wears many tags and
  exactly one format, and a uniqueness rule the tag UI cannot express is a
  rule that gets broken. Clones carry formats over with the rooms and tags,
  the export carries them, and an import document declares them by name the
  way it already declares rooms and tracks. Migrations 014 and 015.

  The official/open control moved and was renamed in the same pass. It is
  **Placement** now — a second field called Type would have been
  indistinguishable from the format — and it sits at the top of the form
  beside it rather than at the bottom under Extras. Official is the default
  and the one choice that locks a session against whoever put it up; an
  organiser who never scrolled that far made everything official without
  ever being asked.

### Fixed

- **A phone's keyboard says what Enter will do.** At the gate the key reads
  *Go*, in the two search boxes *Search*, and when editing a name on a
  profile *Done* — rather than a return arrow that could mean anything. Only
  a label: the key did the right thing already, it just did not say so.

- **Adding a track, tag, format or expected person is announced.** The
  add-row stays open and clears itself after a save so the next one can be
  typed, which to a screen reader is indistinguishable from a save that was
  thrown away; the new row appears further up the page, where nothing is
  reading. A polite announcement now says *Lightning talks added*. A failed
  save is not announced twice: the message that reports it already is.

- **The "?" beside a session's placement and its hold-the-floor switch is
  big enough to tap.** It was 20 px across, under the 24 px that WCAG 2.2 sets
  as the floor for a touch target, and it sits in a row of chips with no
  room around it to make up the difference. Now 24 px; the glyph is the same
  size, so it still reads as a note rather than a button.

- **A screen reader hears which row the arrow keys are on.** The speaker
  field, the schedule search and the *Find a setting* box each showed a list
  under the box and let the arrows move a highlight through it, but only
  sighted people could tell where the highlight was: the box never named the
  row it was on. It does now, the way the ARIA combobox pattern asks, and
  the three lists share one keyboard handler instead of three that had
  quietly drifted apart at the ends of the list.

- **A password manager can save and fill the event password.** The gate's
  password box was a lone field with no form around it and no hint about
  what it was, so browsers and password managers never offered to remember
  it — every visit meant finding the password again. The password and the
  username are one real login form now, marked as such, so the manager
  offers to save on first entry and fills on the next. Enter works from
  either box, and arriving with the name empty says *Pick a username to
  enter* instead of doing nothing. The device-link phrase stays out of the
  manager: it is a one-time code, not a password to keep.

- **Enter submits an add-row from any field in it.** The new-room, new-break,
  invite-check and unlock rows were inputs and a button with no form around
  them, so Enter did whatever each field's own key handler said: it added the
  room from its name but not from its capacity, and made the QR from the
  password box but nowhere else. Every one of those rows is a real form now,
  with a real submit button — so Enter works from every field, a phone's
  keyboard labels the key, and a screen reader calls the button what it is.
  The browser's own validation bubbles are switched off on every form,
  including dialogs, so the app's sentence is the only one you see.
- **An event's own export imports back.** The importer's first field said it
  recognised `libresesh.event` and then refused every export carrying it — 103
  errors on a 96-session programme, starting with `breaks.0.start: Required`.
  The export and the import document were two formats under one name: ids and
  minutes on one side, room names and `HH:MM` on the other. An export is now
  translated at the door — ids to the names they stood for, minutes to `HH:MM`,
  `null` to an absent key — and imported as the programme it describes, so every
  export ever downloaded works, not only new ones. Give it a new address. The
  programme comes across whole (sessions now carry their `livestreams` through
  an import too); profiles, pitches, contributions and star counts do not, and
  the dry run's first warning says so. The round trip — export, import, export,
  compare — is a test now, which is what was missing.

- **The “everyone should be here” band sits straight.** The amber band a
  floor-holding session draws across the grid had its label pinned to the
  top-right corner, where it read as a caption for whichever block it landed on,
  and it was drawn 3px taller than the block inside it — so it showed a sliver of
  itself below the block and nothing above. The label is centred in the band now,
  and the band ends where its own session does.

- **The grid offers the next day, like the list does.** Reaching the bottom of
  a day in the calendar left you scrolling back up to the day strip to move on
  — which costs you your place in the day you were reading. The **Next day**
  button now sits under the last hour in the grid as well, and stays on the
  left of the screen on a grid too wide to see at once.

- **Changing the day lands on that day's first session.** The grid runs from
  the event's earliest hour to its latest — the edges of the whole event, not
  of any one day — so a day whose programme starts after lunch opened on a
  screenful of empty rows and read as an empty day until you scrolled. The day
  strip, the week rail and the Next day button at the end of a list now all
  open the day on its first session. An empty day, and the list, go to the top
  as before.

- **A short session on the grid no longer clips its own time.** Grid blocks
  carried enough vertical padding, plus a top margin on the tag dots, that a
  15–20 minute block spent its whole height on chrome and cut off the time row
  under it. The padding is tighter now and the tags sit near the top edge, so
  even the shortest block shows its time.

- **Starring a session moved its title, and a list card showed two stars.** On
  the grid, the star and the interest count sat in the row above the title, so
  starring a session pushed its title down a line — two identical blocks side
  by side read differently because of something that is not about either
  session. On a list card there were two stars for one fact: a ☆/★ toggle
  beside the title and a separate "★ 12" at the bottom, which reads as two
  different things about starring and leaves you working out which one is
  yours.

  Both surfaces now draw **one star and one number**, in the bottom-right
  corner. On the grid it is out of the flow entirely, so nothing above it moves
  when it appears, and it is a button that swallows the press that would
  otherwise drag the block — so a session goes on your agenda from the grid
  itself, which used to mean opening the sheet. On a list card the tally *is*
  the control, so the star you press and the count you read are one object.

- **The grid did not say which block the open sheet belonged to.** Opening a
  session left every block looking the same, so on a full day you lost track of
  which row the panel beside it was about. The open session now carries a ring,
  and the highlight overrides the filter-dim, so opening a session a filter had
  greyed out brings it back to full contrast instead of pointing at a ghost.

- **A break was labelled once, top-left, on a grid wide enough to hide it.** A
  band for lunch or dinner spans every column but named itself only at the
  left edge, so past two or three rooms the far side of the break had no marker
  and a session there looked to run through an unnamed gap. The label is
  repeated bottom-right when the grid is more than two columns wide and the
  band is tall enough (about half an hour) that the two cannot meet.

- **The session form's Placement row clipped on a phone.** Its two chips and
  the help "?" sat on a line that could not wrap, while the Attendance row
  right below it already did, so the tail of "Non-official: allow parallel
  sessions" ran off the edge and was cut — with an empty line beneath it. The
  row wraps now, like its sibling.

- **A speaker could not edit their own session.** An organiser schedules a talk
  and types the speaker's name onto it; that person arrives at the gate as an
  ordinary attendee — the role almost every speaker holds, since the speaker
  role is only handed out by a code somebody has to remember to send — and the
  session was read-only to them. Three separate rules had to agree before it
  worked, and none of them did:

  - the right to edit demanded the credits **and** the speaker role. Being
    credited is the qualification now, whatever role the person holds, for one
    of five co-hosts as much as for the only name, and on an official session
    as much as an open one — the official one is precisely the session an
    organiser typed their name onto;
  - editing was gated on the capability to *create* sessions, so an event that
    stops attendees adding their own — a curated conference, the ordinary case
    — also stopped its speakers fixing a typo in the talk it had scheduled for
    them;
  - and every placement check asked which fields the request carried rather
    than which had changed. The form posts the whole session on every save, so
    a speaker correcting a description was told only organisers can move
    official sessions, about a save that moved nothing.

  What has not changed: a speaker still cannot move an official session or
  delete it. The form now says so above the fields and disables them, rather
  than refusing after Save. The Delete button is no longer offered to someone
  who is credited on a session but did not create it.

### Changed

- **The whole-database backup says what it really holds.** The warning named
  the sign-in tokens and the code hashes. It now also names the calendar-feed
  tokens, which work against the live server as they are; the speaker-code
  hashes, which crack offline in minutes; and every name, bio, comment and
  who-starred-what on the instance — and it says to restore only onto a box at
  the same address with the same cookie secret, or everyone comes back a
  stranger.

- **The landing page stops looking like a toolbar and stops making offers it
  cannot keep.** Four things were wrong with the front door, and all four were
  the same mistake — the page borrowed the app's clothes. *New event* and
  *Import* were two link-coloured words in the footer: the least visible thing
  on the page, and an unqualified offer, since both routes want the
  **instance** password (the server owner's, not an event's), which almost
  nobody loading the page has. They are gone from the front door altogether.
  Explaining that password there was the tell — it defines, for every visitor,
  a thing almost none of them will ever meet, which is a question they did not
  ask. Both buttons already sit on `/events`, which is where whoever deployed
  the box is going anyway, and the one sentence that distinguishes the two
  passwords now sits under the list beside them.

  *Browse events* and *Self-host it* were the app's inline controls: 38px,
  `text-xs`, sized to line up beside a field in a toolbar. That restraint is
  right inside an event, where the schedule is the thing you look at, and wrong
  on the one page whose buttons *are* the content. The landing page owns its
  button sizing now — bigger box, softer corner, a real shadow, a hover that
  lifts (and does not, under `prefers-reduced-motion`).

  The page is also a screen shorter, and fits one without scrolling on a
  laptop: the block is gone, the vertical rhythm is tighter, and the preview
  shows three cards rather than four — a normal slot, an open one and the live
  one already say everything the picture is there to say.

  The board preview was being read as the running app and clicked at, because
  it is built from `ListView`'s own classes and so its cards, its star and its
  "anyone can claim this" pill *are* the real ones. It sits in a browser frame
  now — chrome around a thing is read as "here is that thing, pictured" before
  any caption is — with a deliberately fake host in the address bar, and with
  pointer events and text selection off inside it, which are the two ways a
  picture made of markup betrays itself.

  Finally, the source link wears GitHub's mark rather than spelling the word: a
  logo is recognised before it is read, and it is the paragraph's "open source"
  being made good. Reproduced as issued, taking `currentColor` so it inherits
  the link's hover and dark-mode colours.

- **Every form field now reads and focuses the same, and meets contrast.**
  The form layer was rebuilt on a small set of primitives so a text field, its
  label, its hint and its error, its border, height and focus ring all come
  from one place instead of a class string copied across ~90 call sites. What
  you can see: field borders are dark enough to meet the 3:1 contrast floor in
  both themes (they were below it), hint and label text meets 4.5:1, and
  focusing a field shows a single clean ring rather than a doubled "inner
  border". On a phone a field no longer zooms the page when you tap it. Buttons
  gained a keyboard focus ring. Native dropdowns (day, duration) match the text
  fields. No field changed what it does — this is a legibility and consistency
  pass.

- **Every dropdown is now the app's own, and the app loads in a quarter of the
  bytes.** The last controls that still looked like the browser rather than the
  app were the dropdowns: a native `<select>` cannot have its open menu styled
  at all, so "Room", "Track" and "Duration" dropped a grey system list over a
  carefully themed form. All of them — the session modal, the pitch board, the
  breaks editor, the admin pages — are now the same control, wearing the same
  border, height and focus ring as the field beside them. Dialogs went the same
  way: opening one now traps focus and hides the page behind it from screen
  readers, which the hand-rolled version never did.

  The library that makes this possible costs about 44 kB, and the app was
  already a single 224 kB download before anything appeared on screen. So the
  build was split: the first paint is now **61 kB**, and the heavier parts —
  the session editor, the dialogs, the admin pages — arrive when you open them.
  On a slow connection the schedule shows up markedly sooner than it did, and
  the parts of the app you never touch are never sent.

  Underneath: text stays selectable and laid out correctly if the interface is
  ever translated into a right-to-left language such as Arabic or Hebrew; a
  failed request now says what actually went wrong rather than echoing the
  server's own words; and counted things ("1 session", "3 sessions") are said
  by picking the right form instead of appending an "s".

- **The People table no longer badges an outstanding speaker code.** A small
  amber `code` sat beside the name of anyone whose speaker phrase had been
  minted and never used. It is a fact about one person, read down a column of
  everybody, and it says nothing about who they are or what they may do —
  which is what every other cell on that row is for. Their profile page still
  says it, where the code is minted and revoked, and says which of the three
  states it is in rather than flagging only one.

- **Archiving replaced deleting in the People list.** The row menu offered
  both, and Delete was the wrong tool in every case it was reached for: it
  refused outright for anybody holding their own profile — which is most of a
  live event — and where it did go through it stripped the name off every
  session that person was credited on, with no way back. Archiving does the
  same tidying up and keeps all of that: the profile leaves the People list
  and the speaker picker, including the **All** segment, and it keeps its
  sessions, its role and its way in. Either an organiser or the person
  themselves can take it back out.

  **And entering the event takes it out by itself.** An organiser tidying up
  at the end of a day cannot tell a profile that is finished with from one
  whose person is back tomorrow — only that person can, and the way they say
  it is by turning up. So the gate un-archives whoever comes through it, the
  change is announced like any other, and neither side has to remember that a
  filing decision was ever made. Only the gate does this: archiving signs
  nobody out, so somebody still reading from before stays filed until they
  next come in.

  Delete is gone from the menu, and there is no longer any call in the app
  that deletes a profile. Duplicates are still folded together with **Merge**,
  which is what Delete was usually being used as a blunt version of.

- **The People table gives its width back to the names in it.** Manage Event →
  People drew six fixed columns on every row: name, username, UID, role, last
  seen, and an actions column wide enough for an `Open` button and a `⋯` button
  side by side. Two of those columns — the UID and the last seen time — answer
  questions an organiser asks a handful of times an event, and they were
  `hidden sm:block`, which is that admission made silently: on a phone the
  table simply had different columns and there was no way to disagree with it
  in either direction. What was squeezed for all this was the name, the one
  thing every row is looked up by.

  A **Columns** button beside the search box now says which columns the table
  shows. A desktop starts with all five, as it always did; a phone starts with
  **Name, Username, Role and the actions menu**, which is the same call the
  breakpoint was making silently — the difference is that it is a default
  rather than a law, and disagreeing with it sticks at both sizes. The choice
  is remembered per browser, because it is a preference about reading a table
  rather than a fact about the event. Ordering by a column that is switched
  off comes home to the name, so the rows are never left in an arrangement
  with nothing on screen to explain or undo it.

  **Name and username now share what is left, equally.** They are the two
  things a person is looked up by, and the username was in a fixed narrow
  column while the name took every pixel that was going — `@margarethami…` is
  not a lookup. And where the columns no longer fit, **the table scrolls
  sideways rather than squeeze**, which is the bargain the grid already makes
  on a phone: a table that fits 375 pixels by giving every column sixty of
  them is not one anybody can read. The header scrolls with the rows, so a
  column is never read under the wrong heading, and the width it scrolls to is
  computed from the columns actually on — so a desktop, where they all fit,
  never scrolls at all.

  **Open left the row and became "Edit profile" in the menu**, which is the
  name it deserved — it is what an organiser goes there to do. The row loses
  nothing by it: the name and the username are now links to the same profile,
  which is where a finger was aiming anyway. What is left in the actions column
  is one icon-sized button under a heading that says **Edit**, drawn rather
  than set as the text `⋯` so it keeps one optical size across font stacks
  like the rest of the icon set. The columns between Role and the menu closed
  up with it.

- **The schedule no longer labels sessions "open", and marks nothing by
  default.** A block outside the published programme was badged `open session`
  on the grid and `open` in the list, which read as *open to join* — something
  every session on a schedule is. The word meant to mark the exception
  described the rule.

  The grid and the list now say nothing about placement unless an organiser
  asks. **Manage Event → Settings** has a switch that puts a small
  **Official** on blocks and cards, for the event that really does mix a
  published programme with a floor attendees book themselves. Marking the
  programme instead of the exception is the way round that works at both ends:
  where everything is official the badge is redundant, and on an open floor it
  was noise. The dashed border still tells them apart, and a session's own
  panel always says which it is.

  In the session form the control is **Placement**, offering **Official** and
  **Non-official: allow parallel sessions**, and its help text is rewritten in
  plain words — what each one means for who can edit and move the session, and
  why the second says what it says. Stored values are unchanged.

- **A session can run longer than three hours, and for any number of minutes.**
  The duration picker offered seven fixed choices ending at 180, and the server
  refused anything over 480 — so a full-day excursion, an all-afternoon poster
  hall and a hackathon were unplaceable, and the workaround was to chop one
  thing into three blocks that lied about what was happening. The list now runs
  to eight hours and ends in **Other…**, which takes any multiple of five up to
  a day; a day is the real limit, because a session already has to start and
  end on one. Editing a session whose length is not on the list opens straight
  into that field — before, the select silently showed the first option
  instead, so saving anything else would have quietly shortened the session to
  15 minutes. Both dialogs that place a session share one list now, so they
  cannot disagree about how long one may run.

- **Deleting asks in the app's own voice, and says where things go.** Every
  confirmation was a `window.confirm`: an alert drawn by the browser rather
  than the app, one line, unstyled, and it freezes the page while it is up,
  which on a phone in a hallway is indistinguishable from a hang. Worse, it
  could not answer the question a person deleting something actually has.
  "Delete X?" never said that a session goes to the bin and an organiser can
  put it back, while a room, a tag, a track, a profile or a pitch simply
  goes. Each dialog now says which of those two it is, and the archive
  prompt no longer wears a red button for something that deletes nothing.

- **A link no longer has to be on the web.** The rule was an allow-list of
  two schemes, http and https, which refused a session streamed over IPFS
  or Swarm, a magnet link, an RTMP feed from a room's own camera, and
  everything anyone might invent next. It is a deny-list now: anything that
  parses as a URI is a link, except the handful of schemes that run
  something on the reader's machine rather than fetching something —
  `javascript:`, `data:`, `vbscript:`, `blob:`, `file:` and friends.

  One rule, in `shared/links.ts`, used by the stream links, profile links,
  contribution links and the markdown in descriptions and bios, so a link
  written in a bio and a link typed into a field cannot disagree about what
  is allowed. It leans on the URL parser rather than matching text, which
  is what keeps `JavaScript:` and a leading space from getting through.

### Added

- **A session can carry more than one stream link.** One column held one
  link, so the main camera fitted and the room's own feed, the interpreted
  channel or a mirror somebody set up went into the description or nowhere.
  A session now holds up to six labelled links, in the shape profiles have
  used for theirs, and the session sheet lists them by name. A single
  unlabelled one still reads "Watch the livestream", as it always did.

  Migration 012 moves the existing link into the list and drops the old
  column. `SessionDto.livestreamUrl` is gone, replaced by `livestreams`.

- **The end of a day's list offers the next one.** Reaching the bottom is
  the moment a reader asks what happens tomorrow, and the answer was a day
  picker back at the top of the page. There is a button there now, naming
  the day it goes to. Only under a day that had something in it: on an
  empty day the page already says so, and a lone button under nothing
  reads as the day's entire content.

- **A role is the badge everyone already knows, with a pencil in it.** In
  the People list the role was the one thing on the row rendered as a bare
  `<select>`, so the column an organiser scans to answer "who runs this
  event" was four identical grey boxes whose text had to be read one at a
  time — while the header chip, the merge dialog and the invite page all
  showed the same fact as a coloured badge. It is that badge now, in the
  same colours, with a small pencil inside the pill and a menu that spells
  out what each role may do rather than listing four bare words. The colour
  map lives in one place, so the badge and the control cannot drift apart.

- **A role can be changed from the profile page.** An organiser who opened
  a profile usually came for the reason the profile was worth opening —
  the role is wrong — and the only place to change it was the row they had
  just left. The role now sits under the name, organisers only, as the same
  editable badge; a profile nobody holds shows why it has none instead.

- **A profile can be archived instead of deleted.** The profiles that pile
  up at a real event are the ones made while testing the room, a shell typed
  twice, a walk-in who never came back — and deleting was the only tidy-up
  there was. It cannot be undone, it strips the name off every session the
  profile was credited on, and it refuses outright for anyone who holds their
  own profile, which is exactly the case an organiser most wants tidied.

  An archived profile keeps its sessions, its bio, its role, its speaker code
  and whoever holds it. All it loses is its place in the lists: every segment
  of Manage → People except the new **Archived** one drops it, and the speaker
  picker stops offering it. Crediting by name still finds it rather than
  making a twin.

  **Whoever holds it can take it back out.** They still have their cookie and
  their role, so an archived profile tells its holder what happened and offers
  them the way back — no organiser needed. That is the difference from
  deleting, and it is why an organiser can file a profile away without having
  to be sure the person is gone for good.

  The row's three action buttons became a menu behind ⋯ to make room for the
  fourth, keeping Open in the row; the actions column got narrower doing it
  and the name column took the space.

- **Every column of the People table sorts, both ways.** One button offered
  two of the five orders — by name, or by last seen — so "who has no
  username yet", "who is still only a viewer" and "whose device is this
  UID" could only be answered by reading the whole list. Each heading is
  now the control that orders by it, with an arrow on the one in force.

  A column opens the way that column is usually asked rather than always
  ascending: last seen starts at the most recent, role starts at the
  organisers, names start at A. The second click reverses it. Rows with
  nothing in the column — no username, no UID, never seen — stay at the
  bottom either way, and full name breaks every tie, so a role change
  somewhere else in the event cannot shuffle rows that did not change.

- **The profile page says whether a speaker code was ever generated.**
  Speaker access knew only about a phrase minted in that page's own
  lifetime, so an organiser returning the next day was offered "Generate
  phrase" whether they had already sent one or not — and the only way to
  find out was to mint a second, which silently invalidates the first. The
  section now reads the code's state off the person: **code unused** for a
  phrase still sitting in an unread message, **code used** once it has been
  typed at the gate, and nothing when none exists, with Revoke switched off
  rather than hidden. `PersonDto.codePending` became `codeState`, three
  states, because the boolean could answer "are they still waiting?" but
  never "did I ever send them one?".

## [0.2.3] — 2026-09-02

### Added

- **Everyone who enters an event is a person there.** A `people` row used
  to appear only when someone edited their profile, was typed onto a
  session, or was added by an organiser — so a newcomer who had passed the
  gate was in neither the speaker picker nor the merge dialog, and typing
  their own name on a session bred an unclaimed twin. The gate now makes
  the row the moment a username is claimed (migration 010 backfills every
  existing entrant), and a person has two names with two jobs: a
  **username**, typed at the gate, unique in the event, on posts and in
  the header; and a **full name**, credited on sessions, free to repeat.
  Two "Alex Chen"s can both be here; the merge tool is for two rows that
  are one human, not for namesakes.

  The username is now required the first time in — nothing like
  `attendee_x7f2k` is generated any more — and a device re-entering an
  event gets its own name back from the new `GET /e/:slug/gate`. Arriving
  under the name of a profile an organiser typed onto a talk before you
  came no longer adopts it silently: the gate asks *"There is a speaker
  profile here called Ada Lovelace, on 2 sessions. Is that you?"* and
  takes it only on a yes. Spec:
  `_planning/specs/self-as-speaker-and-merge-ux.md`.

- **The speaker field offers you.** Your own row is pinned to the top of
  the picker as "· you", claimed rows show `@username` so two namesakes can
  be told apart, and a new session or pitch by anyone but an organiser
  starts credited to its author, one click to remove. A viewer's person is
  visible like anyone's — they star and post — but is not on offer as a
  speaker (`PersonDto.creditable`), and the server refuses a non-organiser
  crediting one. Organisers may still credit anyone.

- **You can ask for the profile an organiser left for you.** An organiser
  adds *Marcel Jackisch* as a speaker before he arrives; Marcel enters as
  `marcel`, gets a profile of his own, and the shell sits there with his
  talks on it. Joining the two took a minted speaker phrase, an organiser
  merging by hand, or the gate happening to offer the shell because the
  username typed matched its full name — every route needing somebody else
  to act first, or a coincidence.

  Now the person asks. An unclaimed profile carries a "This is me" button,
  and the request waits in a queue above the People list until an organiser
  agrees. **It stops at asking on purpose**: a shell is usually credited on
  sessions, and holding the profile a session credits is the right to
  rewrite that talk, so left unguarded this would have been the cheapest
  way into somebody else's keynote. Approving runs exactly the merge an
  organiser would have run by hand, with the shell surviving so it keeps
  its name and its sessions, and everyone else waiting on that profile is
  told they were not chosen. Declining says so rather than letting the
  request vanish. Both are audited.

- **A profile page goes back where you opened it from.** Every profile sent
  you to the schedule, so an organiser working through Manage → People had
  to navigate back in for each person they looked at. The link now names
  where you came from, and an organiser who arrived by deep link gets
  "Manage → People" outright. The heading is the full name a session is
  credited to, with the `@username` the room calls them beneath it; the
  `ID: 00054` under the name has gone, since the profile's row id is in the
  address bar and needed nowhere else.

- **A merge dialog that shows who is who.** Merging is the only thing an
  organiser cannot undo, and it asked for the decision through a bare
  `<select>` of names — two people called Ada Lovelace look identical in a
  dropdown, and one of them may be a real person with three talks and a
  device in the room. The dialog now leads with the rows that look like the
  same human and says why ("same name", "initials match", "same surname"),
  then a search over name, username and UID, then everyone else; every row
  carries the same facts the People list shows.

  Picking somebody does not merge them. It shows the two side by side and
  the sentence for *this* merge: sessions move and nothing else; or the
  other profile's holder takes this one over; or — the case that costs the
  most, and the one that was never spelled out — everything that person
  did in the event moves across and their device is signed out of it.
  Merge is also reachable from each row of the People list now, not only
  from a profile page.

- **Manage → People is one list, and hands out roles.** It was two stacked
  lists — speaker profiles above, an attendance list of everyone who had
  entered below — which asked an organiser to hold "profile" and "person
  who is here" apart as separate ideas, and put the second a scroll away.
  Now that entering an event creates a profile they are the same list: one
  dense row per person carrying full name, `@username`, UID, one badge,
  session count and last seen, with segments (All, Arrived, Unclaimed,
  Organisers, Speakers) that carry counts, a search box over name,
  username and UID, and an order toggle between name and last seen.

  Each row has a **role control**: `PUT /people/:id/role` hands somebody
  viewer, attendee, speaker or organiser, audited as `role_set`. Before
  this the only way to change a role was to tell someone a different
  password and ask them to enter again, which is not something you can do
  to a person already in the room. It refuses to demote the last organiser
  — an event nobody can administer has no way back — which is the same
  reasoning the permission matrix uses to force admin on everywhere.

  `GET /attendees` and its `AttendeeDto` are gone, replaced by three
  organiser-only fields on the person: `lastSeenAt`, `joinedAt` and
  `sessionCount`. The `ID: 00054` beside a name goes too — it was the
  per-event row id, which is already in the profile URL; the UID is the
  identifier that means anything across the audit log. Delete is offered
  only for a profile nobody holds.

### Fixed

- **A change to one person no longer rewrites what everyone else sees.**
  `person.created` / `person.updated` frames go to every subscriber, but
  `isMine` and the organiser-only facts are computed for whoever caused
  the change — so an organiser editing a bio told the owner the profile
  was not theirs, and any edit blanked the role badges on another
  organiser's People list until they reloaded. The wire frame now never
  carries the private facts (the reply to the caller does, when they are
  an organiser), and the client keeps what it had worked out for itself
  about a row it already holds.

### Added

- **A capability for crediting other people.** `session.credit_others`
  joins the permission matrix, open by default for attendees and speakers:
  the app leans towards rooms where people trust each other and invite
  co-hosts. Switched off, the speaker field is a toggle between you and
  nobody, no free text, and the server holds you to it on sessions and
  pitches alike — except that editing your own talk keeps the co-host an
  organiser added. Organisers are never held to it.

- **A session can be given by more than one person.** `sessions.speaker_id`
  held exactly one, which is wrong for most of what an unconference actually
  runs: a panel, a pair, a workshop with two facilitators, a talk and its
  translator. It also decided more than the label — being the speaker is what
  grants the right to edit the session you are giving, and a second name on the
  poster had none of it.

  The session form's speaker field is now a chip field that takes as many
  people as are giving it, matching names against the roster and creating the
  ones it does not find, exactly as one speaker always did. Order is the
  credits: the first name is the one a cramped grid block truncates to. A pitch
  still names one person, through the same control. Everything downstream
  follows the whole list — the profile page, the merge tool, the ICS feed,
  search ranking, the export document, and the importer, which takes
  `speakers` beside the older `speaker`.

- **A new tag takes a colour nobody else is wearing.** Every tag started life
  the same grey, so an event's tags were told apart by reading them — which is
  most of what a colour on a chip is for. A new tag now takes the first free
  colour from a palette of eight, the way a room and a track already did, and
  the add-tag row shows the colour it is about to get instead of springing it
  on you.

  The palette is Okabe-Ito, chosen because "told apart at a glance" has to hold
  for the roughly one in twelve men who would read a red/green pair as the same
  chip. It is bright rather than dark, so a chip no longer assumes white text:
  the ink is picked black or white by luminance wherever a tag is drawn — the
  list, the detail panel, the pitch board — and for a custom colour typed in by
  hand, which no palette could have answered for.

- **A profile is edited a field at a time.** Opening your own profile used to
  show a name and, if you had written one, a bio — with everything else simply
  absent, and one **Edit profile** button that put every field in a dialog.
  The first profile anyone sees is their own empty one (the menu creates it on
  the way there), and it was the least legible thing on the site: nothing said
  a bio or a set of links existed to be filled in.

  Each field now reads in place and edits in place. An empty one keeps its
  spot and says what it is — "Nothing about you yet. **Add a bio**" — and the
  pencil beside a filled one opens just that field, with Save and Cancel under
  it. Every save is its own request carrying only that field, so a slow-typed
  bio no longer holds a name hostage, and two people editing different halves
  of a profile no longer overwrite each other. A failed save keeps the editor
  open with the message under the control and your text still in it, instead
  of a toast across the page.

  Empty *and* not yours to fill is the one case that draws nothing: a stranger
  reading a sparse profile sees a name and what there is, not a column of
  blanks. Your display name stays a field of its own — it is your identity in
  the event rather than a column of this profile, it saves through the rename
  route, and an organiser editing your profile still cannot touch it.

- **About LibreSesh links to the source.** Under the "?", beside the licence.

- **The organiser says which view a schedule opens in.** Manage Event →
  Settings has an **Opens in** choice: the list, one column in time order, or
  the calendar, a grid of rooms. New events open in the list.

  It used to be the browser's call — under 640px wide you got the list, above
  it the grid — which answers a question about the device when the question is
  about the event. A dense multi-room programme is unreadable as a list on a
  laptop; a single-track unconference is a column of empty grid on a desktop.
  Only the *default* moves: the view switch above the grid still works for
  everybody, and a view somebody picks travels in the link they share. The
  choice carries into a clone, exports with the event, and is honoured on
  import.

- **A help menu behind the "?", with the version in it.** The button beside
  your name now opens two things: **Take the tour**, and **About LibreSesh** —
  what this is, and the exact build you are looking at, selectable, which is
  the first thing anyone is asked for when they report something odd.

- **A running event opens at the current time.** The day already defaulted to
  today, but the grid still opened at the day's first hour: arriving at half
  past three meant scrolling past the whole morning, or finding **Now**, before
  seeing what was actually on. A schedule opened while the event is running now
  lands on the current time.

  Once per visit, and never over a position you asked for. A link to one
  session, or a URL carrying `?day=`, already says where to be and is left
  alone; and outside the day's hours there is no now line to jump to, so the
  day opens at its start as it always did. It lands rather than travels —
  no animated scroll to sit through on the way in.

- **The week rail says when the line goes on.** A long event's weeks scroll
  sideways on one line, with the scrollbar hidden — which left nothing at all
  to say there was more. Past the third or fourth chip the rail simply looked
  like a shorter conference: on a touch screen you found out by flicking, and
  on a desktop, with no horizontal wheel, you did not find out.

  There is now an arrow at each end of the rail, up only while there is more
  that way, and a press moves the line by most of a screenful — an overlap, so
  the week you were reading is still there afterwards. They are pointer
  affordances rather than tab stops: every chip they scroll to is a button of
  its own, and tabbing to one already brings it into view.

- **An event can be renamed, and its old address keeps working.** Manage Event
  → Settings has a **Slug** field. Changing it moves the event to the new URL —
  `/e/unconf-2026` becomes the real address, not a redirect to the old one —
  and every slug the event has ever had goes on resolving to it.

  Nobody loses anything in the move. A role is stored against the event, never
  against its name, and identity is a cross-event cookie, so an organiser stays
  an organiser and an attendee's starred agenda is still there: no one is
  signed out and nothing is re-entered. The links already handed out keep
  working too, and not merely in the browser — the invite URL on a badge, a
  QR code taped to a door, a subscribed calendar feed and any API caller
  written against the old slug all still answer, because the old name resolves
  server-side rather than 302-ing. Open tabs move themselves to the new address
  when the rename is broadcast; nothing needs reloading.

  A slug that still redirects cannot be claimed by a new event, a clone or a
  JSON import, so an old link can never be quietly re-pointed at somebody
  else's event. Renames are logged in the audit trail under their own word,
  *renamed*, rather than as a generic edit.

- **Filter the schedule by track — including the sessions on no track.** The
  Filter panel gained a **Tracks** section beside Rooms and Tags, with a chip
  per track and an **Unassigned** chip for sessions nobody has put on a strand
  yet. It is the same shape as the other chips: several tracks can be on at
  once, an empty selection narrows nothing, and each one comes off from the
  active-filter row beside the button.

  The **Unassigned** chip is the point of the change. Untracked sessions are
  real programme — they already get their own column on the track axis — but
  until now they were the one thing the filters could not ask for, and "what
  still needs a strand?" is the question an organiser asks most while a
  programme is being built. It appears only when some session actually has no
  track, so an event that tracks everything never sees it.

  Like every other filter, it lives in the URL (`?track=3,-1`, where `-1` is
  the unassigned bucket), so a filtered view is a link somebody else can open.

- **A track can say what it is for.** Tracks now carry a description, the way
  rooms always have. Manage Event → Tracks → **Edit** takes up to 500
  characters — "hands-on, bring a laptop", who the strand is aimed at, what to
  expect — and the schedule shows it behind the info button on the track's
  column header.

  That is deliberately the same place a room's directions appear, because a
  track column and a room column are the same furniture: the card carries what
  fits on a card (the session count, the hours the track keeps) and the button
  carries the one thing that does not. A track with nothing to say and no hours
  still has no info button, so nothing changes for an event that does not use
  the field.

  It travels with the event too — it is written by the JSON import (`tracks[].
  description`) and comes back in the export, so a transcribed schedule keeps
  the context it was transcribed with.

- **Enter an event by scanning a QR code.** Manage Event → Settings → **Invite
  by QR** turns one of the three event passwords into a code for a badge, a
  poster or a sheet of paper at the door. Scanning it opens the gate with the
  password already applied — no password box, a badge reading *Invited as
  Attendee*, one name field and one **Enter** button. The name is still asked
  for, because names are unique inside an event and everyone arriving under an
  auto-generated one is a roster nobody can read.

  The password rides in the URL **fragment** (`…/e/democonf#k=…`), which
  browsers never send to a server: it appears in no access log and no `Referer`
  header, and the gate strips it with `history.replaceState` the moment it
  reads it. So the URL an attendee is left holding — the one they paste into a
  group chat — is a plain `/e/democonf` that asks the next person for the
  password rather than handing it to them. The code itself still carries it,
  exactly as if the password were printed on the poster; that is what it is
  for.

  Beside the code is a warning about where it may travel, pitched at what the
  password actually grants: an attendee code is permission to write, an
  organiser code is the whole event including the other passwords, and a viewer
  code is a schedule that is nonetheless not public. Each says what to do if
  one gets out.

  The organiser types the password to encode it, because the event stores
  bcrypt hashes and the server has no plaintext to give. It confirms the typing
  instead — a new admin-only `POST /e/:slug/password-role` names the role a
  password grants without granting it, so a code is never drawn for a typo, and
  minting one is audited. The address the code points at is shown and editable
  beside it: behind a real hostname the current origin is right, and on a
  forwarded dev port or a laptop on the local network it is not.

- **A track can keep hours.** "Workshops run in the mornings" was a rule that
  lived in the organiser's head and was enforced by watching the grid; a track
  now says it once — a window of the local clock — and the schedule holds
  attendees and speakers to it. A session that starts before the track opens or
  runs past its close is refused, naming the window. Days that differ are said
  as days: a date with its own hours *replaces* the usual ones rather than
  trimming them, so "except the Saturday, when they have the afternoon" is one
  row and not a special case. Organisers are exempt, because the grid is their
  instrument and someone has to be able to place the exception. Setting or
  narrowing a window moves nothing that is already scheduled and badges nothing
  — it is a rule about what may be booked next — and a session that predates
  the window stays editable by whoever owns it. The hours show under the track's
  column on the schedule and in the session form's track picker for the day
  being placed, with an ⓘ beside the track's name for what the times cannot say
  themselves — that they are a rule, who it binds, and which other days differ;
  they travel
  through export and import (`"start": "09:00", "end": "13:00"`, plus
  `windows`). Every existing track keeps no hours and behaves exactly as before.

- **Importing a schedule no longer needs a terminal.** `POST /api/events/import`
  has been able to build a whole event from one JSON document for a while, but
  only through curl, which serves the person running the server and not the
  person holding the programme. `/import` puts a screen on it: paste the
  document or pick the file, press **Check it**, read what would land, then
  import. The check is not optional — the dry run is the real transaction rolled
  back, so the counts and warnings shown are the ones the import would produce,
  and **Import** stays locked until a rehearsal of that exact text has
  succeeded. Editing the document locks it again, because a result that no
  longer describes what is in the box is worse than no result. Bad JSON is
  caught before the request is made and reported by line and column rather than
  by byte offset.

- **Search that finds a session on any day.** The header has a search box that
  spans the whole programme, not just the day on screen: it drops down the best
  five hits with the day, time, room and the matched words in bold, the arrow
  keys open one directly, and Enter takes the query to `/e/:slug/search`, where
  every hit is grouped by day and the query lives in the URL so a search can be
  sent to someone. The matcher itself changed with it — the old one was a single
  `includes` over title, speaker and description joined together, so "lovelace
  ada" found nothing and every hit ranked the same. Words are matched in any
  order, accents fold away, and a title hit outranks a speaker hit outranks a
  description hit, with a bonus when the whole query sits in one title. Typing
  more always narrows, because every word has to appear somewhere.

- **Filters live behind one button.** Room and tag chips used to share a row
  with the search box and scroll off the right edge, which on an event with a
  dozen rooms hid most of them. They are a Filter panel now, with a count on the
  button and the active ones listed beside it as chips you can take off one at a
  time. The panel keeps its own mini search, which is the old behaviour — it
  writes `q` into the URL and narrows the day being drawn. Finding a session and
  narrowing the grid are two different questions, and they have two controls.

- **Lunch, dinner and coffee belong to the event, not to a room.** Breaks are
  their own thing now: an organiser types “Lunch, 12:00–14:00, every day” once
  in Manage Event → Programme → Breaks, and it is drawn as a quiet band behind
  every day of the schedule. There is nothing to click — it is background
  information, not a session anyone attends — and it stops nothing: running a
  session through lunch is still allowed. A break can be pinned to one day
  instead, which is how the conference dinner on the Wednesday is said.

  This replaces the first attempt, which made a break a flag on an official
  session. That shape was wrong in a way that showed: it needed a room it did
  not use, carried a speaker, tags, a description and contributions it would
  never have, and had to be repeated onto every day like a real session. The
  flag and its column are gone, and the importer takes a top-level `breaks`
  list instead. Any session that carried the flag stays exactly where it is as
  an ordinary session, which the organiser can delete and re-add as a break.

- **A session can hold the floor.** An organiser can mark an official session
  *everyone should be at this* — a keynote, the closing plenary — and while it
  runs an attendee cannot add a session anywhere in the event, not even in a
  room that allows booking. The schedule shades the hour with the session's
  name across it, so the rule is visible before anyone runs into it. It is a
  mark on the session rather than a switch on the event, because at a real
  unconference most of what is "official" is registration, coffee and a track
  that runs all afternoon: a rule keyed on the type would have closed the grid
  for the whole event instead of protecting the keynote. Partial overlaps count
  — a session starting ten minutes early and running through it is exactly the
  case the rule is for — while back-to-back is not competing. Organisers and
  speakers are not stopped, since a speaker with a talk to give is part of the
  programme rather than someone it is being protected from; what they place is
  badged **competing** on the grid. Sessions booked before the mark went on
  stay where they are and stay editable: refusing a title fix afterwards would
  punish an attendee for the organiser's later decision. Repeats carry the mark
  onto every day of a run, and the JSON importer takes it as
  `blocksOpenBooking`.

- **The session form can put one session on many days.** Adding a session as an
  organiser now offers **Repeat**: an *Until* day, a row of weekday chips, and a
  live count — *Creates 15 separate sessions* — with the button following suit
  (**Create 15 sessions**). The day picked above is always the first
  occurrence, so its weekday chip stays on and cannot be switched off. One
  request (`POST /sessions/repeat`) creates them all in a transaction, and the
  form says plainly what lands: fifteen independent sessions, not a series, so
  moving or deleting one leaves the rest where they are. That is the right
  trade for a programme whose sessions drift from their planned start on the
  day — the thing this was built for. Organisers only; the calendar rule is
  shared with the JSON importer (`server/src/shared/repeat.ts`), so the form
  counts the run exactly as the server will create it, and a run one refuses
  the other refuses too.

- **An imported session can repeat.** A three-week programme is mostly the same
  thing every day — the officials that open and close it, the track that always
  runs 14:00–16:00 — and the importer made you type each one out per day.
  A session row now takes `repeat: { until, days, except }`: `until` is the
  inclusive last day, `days` names weekdays (omit it for every day), `except`
  lists the days the run skips. Twenty days of three daily officials is three
  rows. What lands is *ordinary sessions* — no series, no series id, nothing
  that remembers they were one line — because this schedule is last-write-wins
  rows anyone can drag, retitle or delete, and a series entity would have to
  answer "does moving Tuesday move all of them?" on the first edit. The cost is
  stated rather than hidden: changing a repeated session afterwards means
  changing each day. `repeat` refuses `startsAt`/`endsAt` and resolves each day
  through the event timezone separately, so a run across a clock change stays
  at the printed time instead of sliding an hour halfway through. A repeat that
  contradicts its own row is refused (an `until` before the session's date, a
  `days` list without the weekday it starts on, an `until` past the end of the
  event, a `days`/`except` pair that lands on no day at all); an `except` the
  run never reaches warns. Warnings about a repeating row are reported once and
  name the rule rather than a date, since they are true of every occurrence.
  `docs/schedule-import.md` and the shipped template cover it, and
  ARCHITECTURE.md §Importing a schedule records why there is no series.

- **A session can be opened as a full page.** The panel is right for glancing
  at a session while the grid stays behind it, and wrong for a session that has
  collected forty notes. `/e/:slug/s/:id/full` — reached by ⤢ in the panel's
  header — renders the same session full-width: two columns from `lg`, with the
  discussion given the width and the things you act with (star, edit, composer)
  in a sticky rail beside it, and nothing collapsed, since reading all of it is
  what the page is for. The event bar stays for context; the weeks, filters and
  day rail belong to the grid and are dropped. **Back to the schedule** returns
  to the panel with your filters intact. Both presentations are one component
  (`SessionDetail`), so a new field or permission rule cannot land in one and
  miss the other.

- **The session panel grows on a desktop, and long discussions collapse.** The
  detail panel was a fixed `sm:w-96` at every width above `sm`, so on a wide
  screen the description, the three contribution lists and the composer all
  wrapped early while the grid behind them had room to spare; it now steps up
  through `lg` and `xl`. The session editor was the same shape of problem — its
  two- and three-column field grids collapsed to one column at the default
  modal width — and is now `wide`. Separately, each contribution kind shows
  only its most recent three, with **Show N earlier notes** above the list and
  a count beside the heading: a busy open session gathers notes faster than
  anyone reads them, and all of them at once pushed the composer off the
  bottom of the panel. The collapsed window keeps the *tail* rather than the
  head, because the newest note is the one the panel is open for.

- **The schedule header keeps the brand mark on a phone.** The header put the
  full wordmark beside the event name at every width, and below `sm` the two
  competed for a line that isn't wide enough for both — the event name, the one
  piece of information that changes per page, was the half that truncated. Under
  `sm` the wordmark is now replaced by the mark alone (the brackets and the
  calendar, near-square), so the name gets the width back; from `sm` up nothing
  changes. Both marks ship as a light/dark pair like the other brand artwork,
  and at 1.3 kB each Vite inlines them, so the phone case costs no extra
  request. `Logo` grew a `mark` variant for it.

- **Merging two people now merges their work.** `POST /people/:id/merge`
  repointed sessions and pitches but left everything keyed on the loser's
  *identity* — stars, contributions, proposal interest, authorship — where it
  was, so one human's history stayed visibly split across two names and the
  losing device kept ownership of words that now described someone else's
  profile. Decided and shipped: a both-claimed merge re-keys all of it onto
  the surviving identity, deduping anything both sides did (a shared star
  collapses to one), and the losing device is signed out of the event — role
  revoked, exactly like /logout — rather than left signed in owning nothing.
  Deleting the identity itself would not be safe (it may be a real person at
  other events, and the audit log points at it); its name row stays so the
  attendance list and old audit entries keep their label. Scoped to the event
  being merged — the same identity at another event keeps its work and its
  role — and the device can re-enter through the gate as a fresh participant.
  Merge stays admin-only, irreversible and audited. ARCHITECTURE §Merging two
  people rewritten, diagram included.

- **UIDs are now random hex codes, not row numbers.** The identity id shown to
  admins (and to you, in the menu behind your name) was the database row id —
  sequential, so `UID: 00012` told anyone that eleven identities came before it
  and where to guess for the rest. Every identity now carries a `public_id` of
  5 random hex characters, unique across the instance and shown as
  `UID: A3F9C`; a UID reveals nothing about how many identities exist and can't
  be enumerated. It is only a name, never a credential — quoting one proves
  nothing — and row ids no longer leave the server. Five hex chars is ~1M
  values, far more than any instance will hold. Went straight into the baseline
  schema (nothing is deployed yet), so a dev database from before needs
  deleting once. Per-event row ids beside sessions and profiles are unchanged
  (`ID: 00012`).

- **Manage Event → People lists everyone who has joined.** The roster only ever
  showed speaker/host *profiles*, so an organiser — including the one asking
  "why am I not in the People tab?" — could not see who was actually in their
  event or match a UID from the audit log to a person. A second table now lists
  every identity that has ever passed the gate: name, UID, role, a link to
  their profile if they hold one, and when they were last seen anywhere on the
  instance. Admin-only (`GET /attendees`). Since reading the schedule requires
  entering, and entering records a name and a role, this is the complete set
  of people who have ever seen the event; signing out keeps the entry, minus
  the role.

- **A whole schedule can be imported as JSON.** `POST /api/events/import`
  builds an event with its rooms, tracks, tags and sessions from one document,
  guarded by the instance password like creating an event by hand. It is
  deliberately *not* `export.json` read backwards: an export is a record of
  ids and instants, while the thing an import usually describes is a printed
  programme or a photo of one, so the document names rooms, tracks and tags
  instead of numbering them and takes the wall-clock times the schedule prints,
  which the event's timezone turns into instants. Everything lands in one
  transaction, so a document that fails on its last row leaves nothing behind,
  and `?dryRun=1` runs every check and rolls back — worth doing first, because
  a wrong transcription and a right one look identical until something reads
  them. Contradictions are refused with the row that caused them
  (`sessions[3] "Opening keynote": …`); a session outside the hours the
  schedule shows, or double-booked against another, is imported and named in
  `warnings` instead, since both are things an organiser is allowed to do and
  neither is a reason to throw the file away. Speaker names create unclaimed
  profiles the way the session form does, and passwords left blank are
  generated and shown once.

- **The audit log and the roster show ids, not just names.** An entry read
  `Marcel edited person "attendee_4skp9"` — the label resolved, so the id it
  already had was hidden, and neither the actor nor the thing acted on could be
  pinned down. Names are editable and profile names are not unique, so both are
  now shown with their id: the actor's **identity id**, which is the same
  number at every event on this instance and the only thing about them that
  never changes, and the entity's own id beside its current name. The People
  roster shows the holder's identity id too, and the audit filter searches ids
  as well as names. Both are written zero-padded and labelled — `(UID: 00007)`
  for an identity, `(ID: 00012)` for the row acted on — so a column of them
  lines up and the two id spaces are never mistaken for one another. Organisers only, as before — a public profile still shows
  only the per-event profile id, because printing an identity id beside a name
  would tie one person's names together across events.

- **Profiles carry an id, because names do not identify anyone.** A profile
  page and each row of the People roster now show `#12` — the id already in the
  address bar, unique within the event. Deliberately the *profile* id and not
  the identity id: an identity is the same number at every event on the
  instance, so printing it beside a name would tie the "Ada" at one event to
  the "A. Lovelace" at another, which is the precise thing per-event names
  exist to prevent. Your own identity id is shown to you alone, in the menu
  behind your name, where you can quote it to an organiser.

- **The People roster says who holds each profile.** Manage Event → People
  showed a name and, at most, the word "claimed". Each row now carries the role
  its holder has at this event, an **unclaimed** marker when nobody holds it,
  and **code unused** when a speaker code was minted for it and never redeemed
  — which "claimed" cannot express, because minting attaches an identity the
  moment the phrase is printed, so a profile can read as claimed by someone who
  has never opened the link. Organisers only: the fields are absent from the
  bundle for everyone else rather than null, so an attendee is not handed a
  list of who runs the event.

- **The audit log prunes itself, at a size you choose.** New events and every
  existing one start at **1000 entries** (migration 016), settable per event in
  Manage Event → Settings; 0 keeps everything. Past the cap the oldest go as
  new ones arrive — checked once every hundred writes rather than on each one,
  so no action in the app pays for a `DELETE` it does not need, and applied
  immediately when an organiser lowers the cap. Instance-level rows (a
  whole-database backup, an event created from the landing page) carry no event
  id and are never pruned by this. Said plainly in the UI, because it is a real
  trade: a cap means an organiser who sets it low and then makes a thousand
  edits can push an earlier action off the end.

- **The audit log is readable, in Manage Event → Audit.** The `audit` table has
  been filled since the first migration by thirteen route files and had no
  reader at all — so the recovery story for vandalism was "restore it from
  Trash and guess who did it". Admin-only, newest first, keyset-paged (the log
  only grows at the head, so an offset would skip rows as it does). Each line
  names the actor by their display name in this event and the thing they
  touched by its title, looked up at read time — soft deletes are what make
  that possible, so a deleted session is still named in the line recording its
  deletion. Deletions and failed password or device-phrase attempts are
  coloured, being what anyone opening this is looking for. The filter box
  searches what has been loaded and says so.

- **Two backups, in Manage Event → Backup.** Neither existed; the only backup
  was a cron job on the host, which is no use to an organiser who has never
  seen a shell.
  - **Export this event** (`GET /api/e/:slug/export.json`, event admin) — the
    programme as one JSON document: rooms, tracks, tags, people, sessions,
    pitches and contributions, with star and interest counts but never who
    starred what. It is its own archive shape rather than a bag of DTOs, and
    it has nowhere to put a password hash, an identity token or a code hash —
    so a future secret column cannot leak into it by being added. Safe to hand
    to a co-organiser, which is the point of it existing separately.
  - **Back up the whole instance** (`POST /api/backup`, instance password) —
    `VACUUM INTO` a snapshot, seal it with AES-256-GCM under a scrypt key
    (N=2^15) from a passphrase typed at download time, stream it, delete the
    snapshot. The header carries its own KDF parameters, so a file written
    today still opens after we raise the cost. `npm run decrypt-backup --
    backup.lsbk restored.db` opens one, and the test suite runs that script
    against a real download rather than a re-implementation of it — a backup
    nobody has ever restored is a guess. The UI says plainly that the file is a
    credential: it carries every identity token in clear and the hashes of
    every device and speaker code.

- **Event passwords can be left blank.** Inventing three passwords at the
  moment of creating an event is a chore that invites bad ones, so a blank
  field is filled in rather than rejected. A real instance generates a
  four-word phrase per role and shows it once on creation — it is stored
  hashed and unreadable afterwards. A demo instance (`DEMO_MODE=1`) uses the
  published DemoConf values instead, where the gate ignores passwords anyway
  and predictable ones keep the docs and screenshots honest; it falls back to
  generating one if a published value would collide with something the
  creator typed.

- **The demo event ships in production.** The DemoConf fixture moved from
  `scripts/seed.ts` into `server/src/seed.ts`, so it is compiled into the
  build and exists in the runtime image, where `scripts/` and `tsx` are pruned
  away. The server creates it at boot when it is missing — only when missing,
  so a redeploy never wipes what people added to it, and deleting it stays
  deleted. `SEED_DEMO_EVENT=0` turns it off. `npm run seed` is now a thin
  wrapper over the same fixture and still replaces the event, as before.

- **A one-file Railway deploy.** `railway.json` points Railway at
  `deploy/Dockerfile` instead of letting its Node autodetection guess. The guess
  was fatal: a plain `npm ci` honours the repo's `.npmrc` (`ignore-scripts=true`),
  which skips `better-sqlite3`'s install step, so the native addon is never
  fetched or built and the app dies at boot with `Could not locate the bindings
  file`. The Dockerfile already ran `npm ci --ignore-scripts=false` for exactly
  this reason. Hosting notes gained a PaaS section covering the `/data` volume
  the SQLite file needs to survive a redeploy.

- **A speaker role.** Fourth role, between attendee and organiser. Speakers
  inherit every attendee default in the permission matrix and may rewrite the
  description of sessions they hold — the words, not the slot: moving or
  deleting an official session stays with organisers. Granted by speaker
  codes, never by a shared password.

- **Speaker codes.** From a profile page, organisers mint a four-word phrase
  bound to that person. Typing it at any event gate signs the device in *as*
  that person, speaker role included — the "session created on their behalf,
  speaker arrives later" flow without an email/password account. Works from
  any number of devices, shown once, stored hashed, revocable.

- **Hardened migrations for running instances.** The server now refuses to
  boot a database migrated by a newer build, takes a `VACUUM INTO` backup
  before applying pending migrations to an established database, and can run
  table-rebuild migrations (how SQLite widens a CHECK) safely, verifying
  foreign keys before each commit.

- **Link another device.** The menu behind your name mints a three-word phrase
  (`pine-otter-lantern`); typing it at the gate on another device makes that
  device *you* — same name, role, stars and sessions — closing the "my phone
  is a stranger" hole. Phrases are single-use, expire after ten minutes, are
  stored hashed, and guesses share the password rate-limit budget.

- **Speaker search instead of a dropdown.** The speaker field on sessions and
  pitches is now a combobox that searches the roster case- and
  whitespace-insensitively; creating a person is an explicit "Add … as someone
  new" action, never the silent result of a typo. The server matches the same
  way (and prefers a claimed profile over an unclaimed twin), so "ada lovelace"
  no longer spawns a duplicate of "Ada Lovelace".

- **Merge duplicate people.** Organisers can fold one profile into another from
  the profile page: sessions and pitches are repointed, blanks fill from the
  duplicate, a claim on the duplicate moves to the survivor, and the duplicate
  is soft-deleted. Audited; not undoable via /trash, hence admin-only.

- **A landing page at `/`.** The root said nothing about what LibreSesh is —
  that copy lived in the About dialog, behind the "?" you cannot reach until
  you are inside an event and past its password, so the one page a stranger is
  guaranteed to see was the one page that explained nothing. `/` now answers
  what this is, the licence, and what to do if you are holding an event link.
  The list of every event moved to `/events`, which also stops a public
  instance enumerating every event on the box to anyone who loads the root.

  Its hero is markup rather than the design draft's screenshot: the app has a
  light theme and a dark one, so a single PNG is wrong half the time, and a
  pair goes stale the first time a card changes because nothing renders it.
  `BoardPreview` is built from the classes `ListView` uses, and is
  `aria-hidden` behind a real caption — the sessions in it are not real.

### Changed

- **The star is an icon in the corner, not a row of text.** Opening a session
  put "Add to my agenda" across the top of the panel, above the description and
  the notes that are what somebody opened it for — a full-width button spelling
  out what a hollow star already says. It is now a 36px star under the sheet's
  close button, in the same column and the same shape as the expand and close
  controls, with the words kept in the tooltip and the accessible label. The
  full-page view drops it from the sticky rail and puts it in the same
  top-right corner, so it is in one place wherever you meet a session.

- **One colour control, and it is a circle.** Tags, tracks and rooms each drew
  the browser's own `<input type="color">` — a rectangle every browser paints
  to its own taste, which beside a row of round swatches read as a different
  kind of thing entirely. They now share one picker: the palette as swatches,
  with the system picker still underneath the last one, because nothing
  hand-rolled beats it on a phone. A tag in Manage Event is also drawn as the
  chip it actually is, and pressing it opens the editor — the old neutral pill
  with a dot beside it showed the colour at a size nobody could judge it at.

- **One Calendar item in the menu, not two.** Calendar export and Subscribe
  opened the same dialog at its two halves, so the menu spent two rows saying
  what the dialog says in one — and "Subscribe" on its own reads like a mailing
  list rather than an ICS feed. The item is just **Calendar**; the dialog still
  holds both halves and still opens at the one that was asked for.

- **The week rail is one line that scrolls, not two that wrap.** On a phone a
  four-week conference wrapped its week chips onto a second line and a six-week
  one onto a third, each of them header height the grid wanted. The rail now
  scrolls sideways within a single line, the same way the day strip beside it
  already did.

- **A room's column header is its name, and nothing else.** The header used to
  carry a second line — the seats, and "attendees may book this room" — in the
  176 pixels of a column card, where it truncated, while the organiser's
  directions sat behind the ⓘ. That asked a reader to look in two places for
  one room, and spent the busiest space on the schedule on a standing claim
  that never changes.

  The card is now just the room. The seats, the booking permission and the
  directions are together behind the info button, which appears whenever there
  is any of the three and stays away when there is none — so its presence still
  means there is something to read.

  Track columns keep their second line: what it says there — how many sessions
  are on the track, the hours it is keeping today — changes with the day on
  screen, and that is worth seeing without a hover.

- **A room card says what the room is, not what the database lacks.** Every
  room without a capacity announced "no capacity set" under its name on the
  schedule — a note about an empty column, told to attendees, on most rooms of
  most events, since capacity is optional by design. The card now shows what
  the room actually has: the seat count when there is one, and the booking
  permission when it has one. The organiser's directions — which floor, which
  door, what to bring, editable in the room editor and visible nowhere else on
  the schedule until now — sit behind a small ⓘ beside the room's name, which
  appears **only** when there are directions to read. The panel holds what the
  card cannot, and nothing the card already says: a hover that repeats the line
  above it is noise twice. A room with nothing set shows its name alone and
  offers no button.

- **The last hand-rolled modals moved onto the primitive.** Six callers still
  built their own intro paragraph and button row rather than passing
  `description` and `footer`; they now match every other modal, and the ones
  holding a form submit on Enter. The session panel's expand and close controls
  became shared icons on one 36px target apiece.

- **Arrange is admin-only.** It used to appear for attendees too, whenever the
  event had any open-booking room. Arrange is a whole-grid drag mode, though,
  and the grid is the organiser's instrument: an attendee has at most one open
  session of their own on it, and dragging is a clumsy way to move the one
  thing you may touch past everything you may not. They still change that
  session's time, room and length through **Edit session** — the same edit,
  named rather than aimed at. The server never knew about Arrange; it gates the
  underlying edit, and that rule is unchanged. This also settles a disagreement
  with the README, which has always said organisers arrange by drag and drop.

- **The schema is one file again.** Seventeen migrations squashed into
  `001_baseline.sql`, done now because no instance yet holds data and this is
  the only moment it is free. Four of the old files existed solely to backfill
  rows or rebuild a table to widen a `CHECK`, and the final shape of `roles`,
  `link_codes` and `people` was not visible in any single file — you had to
  replay the sequence to know what the schema was. Verified rather than
  trusted: a database built by replaying all seventeen and one built from the
  baseline were compared on every column, default, foreign key, index and
  `CHECK` that SQLite reports, and matched exactly. That check caught four
  indexes the hand-written baseline had renamed or dropped. The old files
  remain in git history.

  **Any existing database must be deleted and reseeded** — the runner tracks
  migrations by filename, so one that recorded the old names now refuses to
  start against this build. That is the newer-build guard working, and the
  reason this could not have waited until after a real deploy.

- **Manage Event is tabbed instead of one long page.** Rooms, tracks and tags
  sit under **Programme**; people, permissions, event settings and the bin each
  get their own tab, and Backup and Audit joined them later in this release —
  seven in all. Nine stacked panels meant scrolling past four unrelated jobs to
  reach the fifth. The open tab lives in the URL (`?tab=`),
  so a reload or a link to a co-organiser lands on the same one, and the bin is
  only fetched when its tab is opened. The header's **Proposal pool** link is
  gone — the pitch board is a click away on the schedule, where people actually
  are.

- **A pitch is upvoted with an arrow, not a star.** The interest button on the
  pitch board wore the same ★ as "on my agenda" on the schedule, so the one
  glyph stood for two different acts — backing a pitch that may never be
  scheduled, and marking a session you mean to attend. Interest is a ▲ now, and
  blue rather than the agenda's amber; the count and the behaviour are
  unchanged.

- **The schedule header makes room on a phone.** Five controls were competing
  for whatever width the event name left over. The theme switcher moved into
  the profile menu behind your name — it is a preference you set once, not a
  control you reach for — and **Manage Event** moved down beside Arrange and
  Add session, so an organiser's three actions sit together at every width
  instead of being split between the header and the toolbar. Add session,
  Arrange and Manage Event each keep their glyph and drop their label below
  `sm`, which is what actually buys the space; every one carries a real label
  for assistive tech and a tooltip. The events list keeps its own theme
  switcher, having no profile menu to hide it in.

- **The event-creation form explains the instance password.** It is the
  server's password, not an event's, and the page never said so — a new
  organiser had no way to tell which of the four password fields in front of
  them was which. The form now names the two kinds and says where to get the
  instance one; the README gained a section on the same distinction.

### Fixed

- **Arrange is gone from the list view.** `arrange` is read by the calendar
  grid and by nothing else, so in the list the button toggled a mode with no
  effect — it lit up, said "Done arranging", and changed nothing under it.
  Switching away from the grid now also turns the mode off, rather than leaving
  it open behind a button that is no longer on screen. Editing from the list is
  unaffected: it never went through Arrange.

- **Number fields no longer accept nonsense.** Every typed number in the app
  was a `type="number"` input, which enforces `min` and `max` on the spinner
  and on form submit — and a React form reading `e.target.value` never
  submits. So the bounds were decoration. Worse, the characters the browser
  half-accepts (`e`, `+`, `-`, `.`) come back out of `e.target.value` as `''`,
  meaning a field silently emptied itself while you were typing into it.

  What the empty then meant was decided by whatever coercion sat at the save:
  `Number('')` is `0`, so clearing the audit-retention box to retype it saved
  "keep every entry for ever"; `Number(x) || 8` meant a mistyped week rail
  saved 8. Neither said anything. An out-of-range number, meanwhile, went all
  the way to the server before anyone objected.

  There is now one `NumberField` primitive over one pure module
  (`web/src/lib/numberField.ts`). Digits are the only thing that can enter it,
  typed or pasted, capped at the width of the field's own maximum; the range
  is checked where the number is typed and shown under it; and a field that
  did not parse blocks the save rather than becoming a value nobody entered.
  Room capacity, the week rail and audit retention are all on it. The specs
  mirror the server's zod schemas, and a test holds the two to the same answer
  either side of every boundary — the server still decides, so the client may
  be stricter (capacity stops at four digits, because no venue this is for
  seats ten thousand) and may not be looser.

- **The settings form checks what it can before asking the server.** A slug
  that was too short, a password under six characters, or a number out of
  range were all discovered by pressing Save and reading a toast. They are now
  named under the form, which disables Save while one stands. The server
  checks all of them still; this is the form answering sooner, not the
  validation moving.

- **Dialogs opened from the schedule header appeared off screen.** About
  LibreSesh, and device linking before it, were laid out inside the header
  rather than over the page: the dark backdrop covered a strip at the top and
  the panel itself — which sits at the bottom of its container on a phone —
  was pushed off the bottom of the screen.

  `position: fixed` is only fixed to the viewport while no ancestor has a
  transform, a filter or a `backdrop-filter`. Any of those quietly become the
  containing block for every fixed descendant, and the schedule header has
  `backdrop-blur`. Dialogs now render into the page body through a portal, so
  where a dialog is written no longer decides where it lands — which fixes
  every dialog opened from anywhere blurred, not just the two that showed it.

- **The header folds in the grid too, and by the button as well as by
  scrolling.** The fold listened to one named box: first the grid's own
  scroller, later the grid's in one view and `<main>` in the other. Which box
  actually has the overflow depends on the day's length, the header's height
  and whether a banner is up, so a name fixed in advance kept leaving the fold
  listening to something that never moved — the grid, most recently. It now
  listens to both and reads whichever one has somewhere to scroll.

- **No permanent scrollbars across the day.** On the platforms that draw them,
  a horizontal bar sat along the bottom of the grid for the whole time you
  were reading it, saying what the room cards and the time gutter already say.
  The grid hides its bars, like the day strip and the week rail above it.

- **The header folds in the list view too.** Folding was pinned to the grid's
  own scroller, so in the list — which has none of its own — there was nothing
  for it to listen to and the header simply never folded. With the list now
  where an event opens by default, that was most people.

- **A filter row that fits a phone.** Three things were spending width nobody
  had: the collapse button carried the day as text, so it was a different size
  in each state and a different size again on a Tuesday than on a Wednesday —
  a control that moves under the thumb reaching for it. It is a calendar and
  an arrow now, the same width in both states. The **Filter** button drops its
  label below `sm`, like Manage and Add above it, and has lost the ▾ at every
  width — a panel opening under the button already says that. And the search
  field is sized for what it holds rather than for its own placeholder.

- **The version pill is gone from the corner of every page.** It sat over the
  bottom-right of the grid on a phone, permanently, for a question asked twice
  a year. It is in **About LibreSesh** under the "?" now.

- **The week rail's arrows are drawn rather than typed.** ‹ and › are set on
  the text baseline at the font's own optical size, so they came out small and
  sitting low against the chips they belong to. They are icons now, centred by
  the same flexbox that centres the rest of the row — as is the cog on
  **Manage Event**, which was a ⚙ glyph and rendered at a different size and
  weight in every browser.

- **The tour no longer shows up uninvited.** A first visit to an event opened
  the schedule under a stack of coach-marks, before anyone had seen the thing
  they came for. The tour is unchanged and is still one press away on the **?**
  button beside your name — it just waits to be asked for now, every time,
  rather than remembering whether it has been taken.

- **Signing in on a phone no longer leaves the app zoomed in.** Safari on iOS
  zooms the page whenever you focus a field whose text is under 16px, and it
  does not zoom back out when you leave it. The event password gate is a text
  field on an otherwise empty page, so the first thing an iPhone did with a
  new event was magnify it and strand you there, with the right-hand side of
  every screen off the edge and a pinch the only way back.

  Text entry is floored at 16px on a touch screen, where that zoom exists;
  fields stay their designed size on a desktop, where it does not. Pinch zoom
  is untouched — the cheap cure for this is a viewport that forbids zooming
  altogether, which takes it away from the people who need it to read.

- **The folded header no longer runs off the right of the screen.** With the
  header fold in, the profile menu at the end of the event bar sat half off the
  edge on a phone, and a long event's week rail stopped scrolling and ran off
  the same edge — everything past the third week was unreachable rather than
  merely out of sight.

  One cause for both. The fold wraps each row in a grid so it can animate its
  own height, and a grid's default column grows to fit its content instead of
  constraining it: a row wider than the phone made the row wider than the
  header rather than being made to fit, and `overflow-x: clip` — the net that
  stops a stray element widening the page — hid what was left. The column is
  now pinned to the width that is actually there, which hands the squeeze back
  to the rows, each of which already knows how to take it: the event bar
  truncates, the rail scrolls.

- **Scrolling down the grid no longer takes the room names with it.** Past the
  first screenful of a day the column labels were gone, while the event bar,
  the week rail and the day strip — the chrome you were done with — stayed
  exactly where they were. What was left was an unlabelled field of blocks: you
  could see a 14:00 session but not which room it was in, and getting the
  answer meant scrolling back up.

  The cause was two scrollers, one of them accidental. The room cards are
  `sticky top-0` inside the grid's own scroll box, so they hold their place
  only while the grid is the thing being scrolled. That box was sized
  `calc(100vh - 200px)` — a guess at the header's height — and the header is
  routinely taller than 200px, with a week rail on a multi-week event and a
  filter row that wraps on a phone. The surplus made the *document* scrollable
  too, so once the grid hit its bottom the page took over, the sticky header
  slid up under the page header, and the labels went with it.

  The schedule is now an app shell: the viewport holds the header and the grid,
  the page itself cannot scroll, and the grid takes the height that is left
  rather than guessing at it. The room cards stay on screen for the whole day,
  at every header height, on every screen.

- **The schedule header folds itself away once you are into the day.** Reading
  the afternoon of a conference on a laptop, the top ~150px went on choosing a
  day you had already chosen. Past 24px of scroll the event bar, the week rail
  and the day strip fold away, leaving one row: which day you are on, search,
  filters, and **Now** — moved down beside **Filter**, because jumping to the
  current time is the thing you reach for mid-scroll and the row it used to
  live in is one of the rows that folds.

  Scrolling back to the top of the day brings everything back. So does the
  ⌄/⌃ button at the head of the row that stays: it is the way back that does
  not cost you your place in the day, and it folds the header by hand from the
  other side. A header you opened stays open until you deliberately scroll
  another 120px down — the momentum still arriving from the flick that folded
  it is not an instruction to fold it again — and one you folded by hand stays
  folded until you come back to the top of the day.

  The fold and the button used to fight, which made the button look broken: you
  pressed it, the header came back, and the next flick of the wheel put it
  away. Three rules keep them apart. The header unfolds at the very top and
  folds at 24px rather than swapping on one threshold in both directions.
  Nothing folds while a fold is still moving, because every height the
  animation passes through fires scroll events of its own. And it will not fold
  when folding would move the day under you: the rows hand the grid the height
  they were using, and on a day not much longer than the screen that is more
  scroll than is left, so the browser clamps the position back — a lurch, and
  at the top an instant unfold, leaving the header flickering a notch either
  side of the threshold. Days that short do not fold at all. The rule measures
  the rows rather than assuming a height, so a wrapped filter row on a phone
  and a week rail on a long conference are both accounted for.

  The fold takes 700ms and is a movement rather than a cut: the rows shrink to
  nothing while the grid grows into the space, so it reads as one gesture with
  the wheel that started it instead of the header being chopped off. The height
  animates `grid-template-rows` from `0fr` to `1fr`, which means nothing has to
  name a max-height larger than the content — a number that would ease through
  empty space and be wrong the day a row wraps onto another line. Anyone who
  has asked their system for less motion gets the old instant swap.

  Past 160px into the day, a **↑** button appears in the bottom-right corner:
  one press back to the top, however far down you are. It scrolls rather than
  jumps, so the header unfolds on the way up. It has its own threshold rather
  than riding on the fold's, so it still appears on a day too short to fold.

- **The filter panel no longer shoves the page sideways on a phone.** Opening
  **Filter** on mobile zoomed the whole schedule out and left you pinching back
  in to read it. The panel was positioned `absolute left-0` inside a wrapper
  that sits partway along the filter bar, and sized `min(22rem, 100vw - 2rem)` —
  a width that is only ever right for an element starting at the left edge of
  the screen. Its right edge therefore landed at *the button's* left edge plus a
  full viewport, hanging a couple of hundred pixels off the page. Nothing
  clipped it, so the document itself became wider than the screen, and a mobile
  browser answers that by shrinking everything to fit. The search box's results
  had the same bug and 28rem of it.

  Both panels are now placed by Floating UI: positioned against the *viewport*
  rather than the document, slid back inside it when they would overhang,
  flipped above the anchor when there is no room below, and capped to the width
  and height actually left beside them — which also retires a `max-h-[70vh]`
  that counted the strip behind the address bar. The same move deletes four
  hand-rolled copies of "close on outside click or Escape", and closing the
  filter panel now returns focus to the button that opened it. Tapping
  **Filter** deliberately does *not* focus the search field inside, so a phone
  keyboard no longer covers the panel you just opened.

  Behind them, `html` is `overflow-x: clip` as a backstop, so no future element
  can widen the page this way — `clip` rather than `hidden`, which would make
  `html` a scroll container and stop the schedule header sticking.

- **The session sheet fits the phone it opens on.** The sheet is bottom-anchored
  inside a `fixed inset-0` parent, but capped its height with `max-h-[85vh]` —
  and `vh` measures the viewport with the mobile address bar *hidden*. With the
  bar showing, the sheet was taller than the box holding it, so its top was
  clipped away: the session's own title sat above the screen with no scrolling
  that could reach it. It is `dvh` now, the unit that tracks what you can
  actually see, matching what `Modal` already does.

- **A dropped block no longer leaps past where you put it.** The server writes
  the SSE `change` frame *before* it answers the PATCH, and the broker echoes to
  every subscriber including the one that made the write — so your own move
  normally comes back down the stream first. The calendar held a dropped block
  as an offset from the session's own row, and once the echo had already moved
  that row the offset was added on top of the value it was meant to produce:
  the block jumped twice as far as the drag, then snapped into place when the
  response cleared the hold. The hold is now absolute grid coordinates
  (`DragTarget`), drawn through `drawnAt`, where the drag target wins outright
  and is never combined with the row — so the echo moves nothing and releasing
  the hold onto an already-updated row moves nothing either. A live drag also
  no longer gets yanked sideways when another organiser moves the same block.
  **Partial:** a residual flicker on drop is still reported and is now a
  backlog item — the horizontal lane re-layout is the leading suspect.

- **A permission switch moves when you click it.** The matrix drew each
  checkbox straight from the saved bundle with nothing held locally, so the
  click painted the new state, React's next render put it straight back, and it
  flicked forward again a round trip later — three states for one click, the
  middle one a lie. Each switch now carries an optimistic value until the saved
  matrix catches up, compared by value rather than by when the request resolved,
  since the response and the server's SSE echo of it race and either may land
  first. The comparison ignores role order on purpose: the server returns a
  capability in `ROLE_ORDER` once an override row exists but in the capability's
  own declared order while it sits at its defaults, so a switch flipped back to
  default comes home as the same set in a different order. A rejected save now
  puts the switch back — `savePermissions` was swallowing the error, which would
  have left the optimistic value standing over a change that never happened.

- **Deleting someone's profile no longer bars them from having one.** The
  uniqueness rule behind "one profile per person per event" covered deleted
  rows too, so a soft-deleted profile went on holding its owner's slot. The
  next time that attendee edited their profile the insert hit `UNIQUE
  constraint failed: people.event_id, people.identity_id` and they got an
  opaque 500 — permanently, with nothing they could do about it. Migration 017
  narrows the index to live rows. The tombstone keeps its `identity_id`, so the
  record of who owned it survives for the audit trail.

  Deleting a profile was, and remains, only that: the person stays signed in
  with their role and their name in the event, including when an organiser
  deletes their own profile from the People list.

- **A restart no longer signs the room out — and a name you had is no longer a
  dead end.** Without `COOKIE_SECRET` the signing key was invented at every
  boot, so each restart invalidated every identity cookie: visitors came back
  as strangers and could not even re-enter under their own names, because the
  name is held (uniquely, per event) by the identity they had just lost. Two
  changes. An unconfigured secret is now generated **once** and kept beside the
  database as `.cookie-secret` (0600), so it survives a restart the way the
  data does; production still demands an explicit one, and a boot that can
  neither read nor write the file says loudly that the next restart will sign
  everyone out. And the gate now recovers from the collision: "already called
  that" comes with a one-click **Enter as “Ada 2”**, which walks up the
  variants until one is free — on the password gate and the demo role picker
  alike.

- **A speaker code no longer outlives the profile it stands for.** Merging a
  duplicate person into another, or deleting a person outright, left the code
  minted for it sitting in `link_codes` — and the phrase still worked. Whoever
  typed it adopted an identity that keeps its **speaker** role and no longer
  appears on the roster, and no organiser could take it back: revoking loads
  the person first, and a soft-deleted one is a 404, so the only way to kill it
  was SQL. Deleting a person now revokes its code in the same transaction, and
  a merge settles the loser's: the code follows the survivor when the survivor
  inherited that identity — so a phrase already handed to a speaker keeps
  working — and is destroyed when the survivor kept its own, because then it
  points at an identity the merge abandoned. Redemption also refuses any code
  whose person has been soft-deleted, as a backstop for rows written before
  this. Device phrases, which belong to no person, are untouched.

- **A demo instance no longer opens every event on it.** `DEMO_MODE=1` made
  the gate a role picker for *all* events, so a real conference running beside
  the demo — or one created through the UI to try the thing out — was open to
  anyone at any role, organiser included, and blank passwords on it were filled
  in with the values printed in this README. The free-for-all now applies only
  to the seeded fixtures (`DEMO_EVENT_SLUGS` if you seed your own); every other
  event checks its passwords exactly as it would on a normal instance. `/me`
  reports the open slugs rather than a single instance-wide flag, and the boot
  warning names them instead of claiming the whole instance is open.

- **Buttons line up with the inputs beside them.** A `text-sm` input with
  `py-2` stands 38px tall; a `text-xs` button with `py-2` stands 32. `FormRow`
  bottom-aligns its children, so the mismatch showed as a step along the top
  edge — "New track" against "Add track", and every other add-row in Manage
  Event. The three button primitives are `py-2.5` with a border (transparent on
  the primary) now, which is the same 38px, and the colour swatches take a
  shared `controlHeightClass` rather than their own `h-9`.

- **Organisers no longer get the tour uninvited.** The first visit to an event
  auto-started the coach-marks for everyone, including the person who had just
  created it — so the walkthrough of how to read a schedule stood between an
  organiser and the first thing they came to do. Admins are skipped now; the
  "?" button still opens it for anyone who wants it.

- **A tall modal is no longer cut off at the top.** The panel was centred with
  `items-center` and capped at `90vh`. An overflowing flex child centred that
  way has its top edge *above* the container's, where no scrolling can reach
  it — and `vh` counts the area behind a mobile address bar, so `90vh` could
  exceed what is actually on screen. The overlay itself now scrolls, wrapping a
  `min-h-full` row, and the cap is in `dvh`.

- **A demo instance seeds the long fixture again.** Boot seeding only created
  DemoConf, so LongConf — the fortnight with tracks, a week rail and empty
  weekends — was missing from deployed demos, and with it every screen only
  that event reaches. `DEMO_MODE=1` now seeds both.

- **A production instance checks its whole deployment at boot, once.**
  `loadConfig` threw on the first missing variable it met, so a fresh deploy
  with three things wrong took three rounds of edit-redeploy-read-the-log,
  each revealing exactly one more problem. A preflight now collects them all —
  missing `COOKIE_SECRET`, missing `INSTANCE_ADMIN_PASSWORD`, a data directory
  that is not a mounted volume, a data directory that exists but cannot be
  written to, an existing database file that cannot be written even though its
  directory can (what a single run as root leaves behind — a root-owned
  `app.db` that surfaces only as `SQLITE_CANTOPEN`), and a missing
  `TRUST_PROXY` behind a platform proxy (a warning, not a failure) — and
  prints each with the fix
  beside it, tailored to whether it is running on a PaaS. Volumes and
  variables cannot be declared in `railway.json`, so the instructions live in
  the program instead: `deploy/railway.env.example` documents the variables,
  and the boot output tells you the rest.

- **A production instance refuses to start on storage that will not survive a
  redeploy.** `openDb` creates the directory it is pointed at, so a container
  with no volume attached got a working `/data` inside its own filesystem —
  SQLite wrote to it, migrations ran, the demo event was seeded, every log line
  looked healthy, and the whole database was discarded on the next build. The
  first symptom was an event disappearing. The server now checks at boot that
  the database's directory is a mount point (its `st_dev` differs from its
  parent's) and exits with instructions if it is not. `ALLOW_EPHEMERAL_DB=1`
  opts a deliberately disposable instance out; development is unaffected.

- **An event's three passwords must now be different from each other.** They
  are the only thing telling the roles apart, and `roleForPassword` checks
  admin first — so an organiser who set one password for all three was not
  giving everyone the same access, they were making every attendee an
  organiser, silently. Creating an event, cloning one, and changing passwords
  in settings all reject a collision now; the settings check compares against
  the stored hashes too, so a new password cannot quietly land on a role that
  is staying put. Swapping two passwords in a single request still works.

### Fixed

- **The ⓘ on a column card can be opened by a finger.** Tapping it flashed the
  panel open and shut in the same gesture, so on a phone it could not be
  pinned at all. A touch browser synthesises the mouse sequence on a tap —
  `mouseenter`, `focus`, `click`, as separate events — and the card opened on
  the enter and toggled shut on the click.

  That is most of what the column card now says. The redesign cut a room card
  down to its name and moved the seats, whether attendees may book it, and the
  organiser's directions behind the ⓘ; the track work put the strand's
  description and its hours there too. None of it was reachable on a phone,
  which is where somebody standing in a corridor actually reads a schedule.

  The card is on the same `usePopover` as search, Filter and the "?" menu now,
  which tells a real mouse from a synthesised one (`mouseOnly` hover,
  focus-visible only) and hands the tap to the button's own click. Two things
  come with the move: the panel dismisses on an outside press like every other
  popdown, and it positions itself rather than being placed — on the last
  column it slides back inside the viewport instead of needing a
  right-align prop to stop it hanging off the end of the grid.

### Changed

- **The organiser's three buttons moved down beside the filters.** Manage
  Event, Arrange Sessions and Add session had a row of the schedule header to
  themselves, held there by the day strip and the Grid/List and Rooms/Tracks
  toggles beside them — which on a desktop left a wide empty gap to the right
  of those toggles and a whole row of header height paying for three buttons.
  They now end the row that carries search, Filter and Now, which had the same
  gap on its right, and the header is one row shorter.

  Below `sm` they still take a line of their own: on a phone they do not fit
  beside the search box, and cramming them there is what the icon-only
  treatment was already avoiding. The move also puts them outside the part of
  the header that folds away as you scroll into a day — Arrange in particular
  is a thing you reach for mid-scroll, and it used to fold out from under you.

- **The logo means home, and home is `/`.** The logo in the schedule, agenda,
  search and event-list headers used to be labelled "All events" and open the
  list; it goes to the landing page now, as does the catch-all for a URL that
  no longer resolves — most often a stale or mistyped event link, which the
  page explaining what to do with an event link answers better than a list of
  events that are not yours. The "back to all events" links in the error
  states and the back links on Import and New event are about the list, not
  about home, and still point at `/events`.

## [0.2.0] — 2026-08-30

### Added

- **A "?" beside the session type.** Official versus open is an authority
  distinction, not a scheduling one, and nothing on screen said so. The note
  explains that official is the published programme, open is attendee-placed
  and stays editable by whoever put it up — so promoting a session to official
  locks it against its creator — and that neither type affects timing.

- **Tracks.** Thematic strands running across rooms and days, defined per event
  from the admin page and ordered like rooms, because that order is the order
  of the columns. A session sits on at most one — unlike a tag, because the
  grid can lay tracks out as its columns and a session occupies exactly one
  column. Once an event has any, the grid gains a Rooms / Tracks switch; read
  by track, each block gains its room on the card, and sessions with no track
  gather in a trailing "Unassigned" column rather than vanishing. Deleting a
  track keeps its sessions — they lose the track, not their room. The choice
  rides in the URL like every other filter. An event with no tracks is
  untouched and never mentions them.

- **Week grouping for long events.** Past a threshold the schedule's day tabs
  stop being one horizontal scroller and split in two: a rail of weeks, each
  labelled with its dates and its session count, and below it only that week's
  days. Days with nothing scheduled are dimmed, and the week holding today is
  marked. The threshold is an event setting — "Group days into weeks past",
  default 8 days — so a one- to three-day unconference looks exactly as it did.
  The selected week is derived from the selected day rather than held in state,
  so a shared `?day=` link still opens on the right week.

- **A fortnight-long demo event.** `npm run seed:long` builds "LongConf 2026"
  — fourteen days from today, weekends clear, alongside the two-day DemoConf
  rather than replacing it. The seed takes `SEED_SLUG`, `SEED_NAME` and
  `SEED_DAYS`, so any length is one command away; `npm run seed` is unchanged.

- **Tag editing.** A tag's name was fixed at creation — the API had accepted a
  rename since the beginning, the admin page just never offered one, and the
  only editable thing was a colour swatch that saved on blur with no way back.
  Clicking a tag now opens an editor with name, colour, and a delete that first
  says how many sessions and pitches carry it.

- **Display names are unique per event.** `PATCH /me` wrote the name with no
  check at all, so anyone could take an organiser's. The name now belongs to
  `(event, identity)` and is unique inside the event — not across the instance,
  which would have let the first person to type "Ada" hold it everywhere
  forever. You claim it at the gate, where a clash comes back in place before
  any role is granted, and change it on your profile. The same name in two
  different events is two different people, and each session or note is
  credited to the name its author uses there.

- **Brand assets.** The LibreSesh logo replaces the placeholder initial-letter
  square: the stacked mark with its "open source scheduling" tagline heads the
  event list, and the one-line wordmark sits in the schedule header, linking
  home. Each variant ships light and reversed artwork rather than one tinted
  with `currentColor`, because the mark is three colours — dark mode *darkens*
  the calendar cells while it lightens the wordmark. An SVG favicon and a
  180px apple-touch-icon are linked from `index.html`.
- **Per-event permission matrix.** Nine capabilities — commenting, moderating,
  pitching, voting, starring, creating and editing open sessions, editing your
  own profile — each assignable to any of the three roles, edited from the
  admin page and enforced server-side by `requireCapability`. Defaults
  reproduce the previous fixed matrix exactly, and only differences from them
  are stored. The organiser column is locked on: an event nobody can moderate
  would have no way back. Structural rules stay fixed — official sessions
  remain organiser-only and open sessions still need an open-track room.
- **Room colours.** Every room carries a colour, shown on its schedule column
  and its header card, and editable in the admin room editor from a palette of
  washed-out watercolour tints or a free-form picker. A new room defaults to
  the first colour none of its neighbours is using. Existing rooms are spread
  across the palette by column order on migration.
- **Room editing.** Capacity and description are editable after creation. The
  API had always accepted them; the admin page exposed neither.
- **Session livestream link.** Optional http(s) link on a session, hidden
  entirely when unset rather than shown as an empty row.
- **Demo mode** (`DEMO_MODE=1`, `npm run dev:demo`). The event gate becomes a
  role picker instead of a password prompt, for public demo deployments. An
  env var rather than a per-event column, so it cannot survive an event clone
  or be flipped on a real event by mistake. Off by default, warns at boot.
- **Build stamp.** The nearest git tag, short commit and build time are stamped
  at build time and shown bottom-right — outright on demo instances, on hover
  elsewhere. Dockerfile takes `BUILD_TAG`/`BUILD_COMMIT` build args, since that
  stage has no `.git`.

### Changed

- **`rooms.open_track` is `rooms.open_booking`.** The column never held a
  track — it is a boolean meaning "attendees may schedule here". The word left
  the UI on 2026-08-30; with real tracks now in the schema the name had gone
  from vague to wrong, so the column, `RoomDto.openTrack`, the API field and
  the "not an open track" error all follow. `openBooking` is a breaking change
  to the room API.

- **The permission matrix opens locked.** Every switch in it saves the instant
  you click it and there is no undo, so it now greys out until the organiser
  password is typed. A new `POST /e/:slug/confirm-admin` checks the password
  and grants nothing — deliberately not the auth endpoint, which upserts a
  role, so an organiser who typed the *viewer* password into a confirmation box
  would have quietly demoted themselves out of the page they were standing on.

- **Room cards lead with what you can do in the room.** "Attendees may book
  this room" moves above the capacity rather than trailing it. Capacity is a
  three-digit number in a narrow field now, not a half-width one, and a typed
  minus sign is dropped. The colour a new room will get is a note beside the
  button rather than a form field pretending to be editable, and the palette
  shows the hex it has landed on.

- **Duplicating an event is behind a button.** Seven fields for a thing that
  happens once in an event's life, if ever, sat permanently open above Trash.
  The section now expands on request, and says "Duplicate Event/Conf".
- **Form fields in a grid line up.** `FormGrid` bottom-aligned its children, so
  a field without a hint had its input lifted by the height of its neighbour's
  — which is what knocked the room editor's Name and Capacity out of line. It
  aligns tops now; every child is a `Field` whose label is one line, so the
  inputs align and hints hang below. The room card also stacks with `FormStack`
  rather than a run of hand-placed margins.

- **The room panel's create form matches its editor.** Name, capacity and
  colour sit on a grid; the booking permission gets its own line below; the
  button gets its own row. Everything used to share one line, which needed a
  hand-tuned margin on the colour swatch to fake a baseline. The permission
  now reads "Attendees may book this room" in all three places it appears, and
  in the editor it is part of the form — it used to save the instant you
  clicked it, so Cancel could not undo it.

- **The schedule header is sorted by what each control is for.** Pitches moves
  down beside the grid/list switcher and the Now button — it is another way of
  looking at the programme. Calendar export and Subscribe move into the name
  menu and lose their toolbar button; both are personal to you, and the
  subscription link literally is.

- **The identity chip opens a menu, not a modal.** Tapping your name in the
  schedule header used to open a panel that could rename you *and* change your
  role by typing another event password — two consequential changes one stray
  click apart. It is now a two-item dropdown: view/edit your profile, or sign
  out. Your display name moved onto the profile form, beside the profile name
  it was always a separate record from, and roles follow the passwords an
  organiser issues, so changing yours means signing out and entering another.

- **Form layout primitives.** `Field` no longer carries its own bottom margin,
  which had forced every adjacent button to hardcode a matching `mb-3` to sit
  on the same baseline — and broke whenever a field grew a hint. Spacing now
  belongs to `FormStack`/`FormRow`/`FormGrid`. Adds `Section`, `DangerButton`,
  `IconButton`, `TextLink` and `Toggle`; the admin page moves onto them, losing
  its underlined-at-rest links and its text-link "delete" actions.
- **Identity is held in context.** `useMe` fetched `/me` wherever it was
  called, so a second caller meant a second round trip for the same answer.
- The demo event's open-track room is called "Unconf Room".
- **Nothing user-facing calls a booking permission a "track" any more.** No
  track is implemented anywhere — `rooms.open_track` is a boolean meaning
  "attendees may schedule here" — so the schedule badge now reads "anyone may
  book", and the session modal and tour say what they mean.
- **The schedule's room band is detached from the grid.** Each room is a
  card with a "Room" axis label beside it, rather than a row of table cells
  flush on the time grid, which read as weekday headers.

### Fixed

- **A dragged session flashed back to its old slot before landing.** On drop
  the drag state was cleared before the PATCH was even sent, and the block's
  position comes entirely from that state — so it repainted where it started
  for a whole round trip, then jumped forward when the response arrived. The
  block now waits where you dropped it until the server answers, and a
  rejected move snaps back at the moment we learn it failed. A block whose
  save is still in flight can no longer be picked up again, which would have
  raced its own `expectedUpdatedAt`.

- **The build stamp took the whole app down in dev.** Vite's `define` is only
  substituted in a production build, so the identifiers survived verbatim and
  threw `ReferenceError` on render — with no error boundary, that blanked the
  page. Now read from `import.meta.env`, with defaults rather than assertions.

## [0.1.0] — 2026-08-29

First release. Everything below is new.

### Added

- **Schema and migrations.** Numbered `.sql` migrations applied at boot, SQLite
  in WAL mode with foreign keys on. Soft deletes throughout and an append-only
  audit log of every write.
- **Anonymous identity.** A signed httpOnly cookie minted on first contact, with
  a renamable display name. No accounts, no email.
- **Per-event roles.** Three shared passwords per event — viewer, user, admin —
  checked highest first. Entering a higher password upgrades your role; a lower
  one downgrades it. Viewing requires the viewer password, so schedules are
  never public.
- **Rooms, tags, sessions and contributions API.** The permission matrix is
  enforced server-side: users may only place open sessions in open-track rooms,
  inside the event dates and day viewport, and never overlapping; admins may
  double-book. Edits carry `expectedUpdatedAt` and return 409 when stale.
- **Live updates over SSE.** One in-process channel per event with a 25-second
  heartbeat. Every write publishes the fresh entity, so clients patch a single
  bundle by id instead of refetching.
- **Schedule UI.** Calendar and list views on a five-minute grid, day tabs, a
  live now-line with a "Now" jump button, and deep-linked session sheets.
  Mobile-first, down to 360px.
- **Editing UI.** Create/edit modals for admins and open-track users, drag to
  move and resize (250ms hold on touch), conflict toasts with snap-back, plus an
  admin page for rooms, tags, passwords and archiving.
- **Contributions.** Notes, links and questions per session, grouped by kind,
  with author names and relative times. Authors delete their own; admins delete
  or hide anything. Descriptions render as markdown with raw HTML escaped
  before parsing.
- **Duplicate an event.** Organisers can clone an event from its admin page;
  rooms and tags carry over, sessions and contributions do not.
- **Reorderable room columns.** Arrow controls in the admin page, renumbering
  the list so rooms created before this existed sort themselves out.
- **Overlap badge.** Admins may double-book a room, so clashing blocks are
  badged on the calendar rather than prevented.
- **Proposal board.** Pitch a session with no room or time, register interest in
  other people's pitches, and let organisers place the popular ones on the grid.
  Placing carries the pitch's tags, speaker and interested people across.
- **Undo for deletions.** Organisers can list and restore soft-deleted sessions
  and contributions. Restoring a session whose room has since been deleted is
  refused rather than resurrecting a dangling reference.
- **Star counts.** How many people have a session on their agenda, flagged when
  it exceeds the room's capacity.
- **Agenda clash warnings.** Two starred sessions that overlap are called out,
  in the banner and on the row.
- **Cross-day search.** Text search reaches every day of the event, not only the
  one on screen.
- **Personal agenda.** Star sessions to build your own agenda, filter the
  schedule down to it, and share that filter as a link. Stars are private to
  you and never broadcast.
- **Calendar export.** Download the whole schedule or just your starred agenda
  as an `.ics` file, or take a personal subscription link your calendar app
  refreshes on its own. The link authenticates by capability token, since a
  calendar app cannot present a session cookie, and only ever grants what your
  role already allows.
- **Dark mode.** Light, dark, or follow the system setting.
- **Speaker and host profiles.** Speakers are per-event records rather than free
  text, each with a bio, links and a page listing their sessions. Organisers
  curate the roster; anyone with a role owns at most one profile and may edit
  it, viewers included.
- **Guided tour.** Seven to ten coach marks on first visit, anchored to the real
  controls and tailored to your role. Replayable from the header.
- **Named participant role.** Each event chooses what it calls its middle role,
  defaulting to "attendee"; anonymous identities are `attendee_xxxxx`.
- **Filters in the URL.** Room and tag multi-select, free-text search and a
  "now / next" quick filter, all held in the query string so a filtered view is
  shareable.
- **Rate limiting.** In-memory token buckets keyed by identity *and* IP. Auth is
  capped at 5 attempts per 15 minutes, refunding the token on success.
- **Deployment.** Docker Compose and systemd run modes behind Caddy, a nightly
  `VACUUM INTO` backup script with retention, and a VPS runbook in the README.
- **Tests.** 171 Vitest cases covering the role matrix, session and proposal
  write rules, overlap and stale-edit handling, contribution moderation, undo,
  the rate limiter, timezone maths, iCal generation and the SSE stream.
- **Documentation.** `ARCHITECTURE.md` describes the design and the threat
  model — including what is deliberately *not* defended against.
