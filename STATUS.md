# Project Status

The shared queue: what is in flight, what is blocked, and what is planned.
Shipped work moves to [CHANGELOG.md](CHANGELOG.md) and is not repeated here.

Last updated: 2026-12-28

Every item below carries its Linear issue in brackets, `[LIB-123]`, and the
issue holds the same text. Linear is the shared view; this file stays the
working queue, so an item that moves here moves there in the same edit, and a
new item is filed in both. Issues live in the LibreSesh team, one project per
group below. Unbracketed items have no issue on purpose: they are prose about
the state of a branch, not work to pick up.

## In Progress

_Nothing is in flight._ The latest release is **0.12.0** (2026-12-28).

## Awaiting your review

Everything here is code-complete and cannot move without you — it needs your
eyes or your call. This is the queue that used to read "awaiting a browser
pass"; the point is that each item now names the one thing to check, so a
basic sanity look *is* the review.

**To run it:** `npm run dev` (or type `! npm run dev`), then open the URL the
editor forwards — the port is not fixed. A stale dev stack is the usual reason
something "looks wrong": if in doubt, `ss -tlnp | grep 3000`, note its start
time, and restart (a Vite up for a day serves fresh source over HMR but stale
config/env/deps — that was the old "why does it look old" mystery). Where an
item says *phone* or *both themes*, narrow the window or toggle the theme —
that is where these break.

**To report back:** one line per item — the id and a verdict. `R3 ok` /
`R2 bad: chips overrun the title` / `D2 yes`. Skip any you didn't reach. Each
*ok* I record as seen and clear; each *bad* becomes a fix.

### Look at these (browser)

**R47 · Event settings in six groups.** Merged (PR #167, 0.10.0); no Linear
issue. Manage Event → Settings: the form reads Event, Dates and hours,
Schedule display, Participation, Passwords, Audit log, with one Save button. A
field has at most one short line under it; the longer text opens from the ⓘ
beside its label and runs 30 to 70 words. Type "day" in Find a setting: the
results read "Settings · Dates and hours". Before and after screenshots are in
the PR. What needs your call is the grouping (the six names, which field sits
where, the order) and the wording behind each ⓘ. Not checked in a browser: an
ⓘ panel on a phone width.

**R46 · Info panel on a track card.** Merged (PR #173, 0.10.0); no Linear
issue. On the grid laid out by track, open the ⓘ on a track: description,
session count and hours are separate sections with an icon each. The room's
panel was checked in Chromium in both themes; the track's was not.

**R44 · Quadratic voting on the pitch board (D12).** [LIB-147] Merged
(PR #169, 0.11.0). Manage Event → Settings →
**Voting on pitches**: pick *Quadratic*, and **Credits per person** appears
(25 by default); save. On the board a strip says "25 of 25 credits left", and
each pitch has a − n + stepper in place of the interest button. Press + three
times on one pitch: the strip goes 24, 21, 16, and the line under the stepper
reads "3 votes · yours cost 9". The + greys out when the next vote costs more
than is left. Place the pitch and the credits come back. Switch the setting
back to *Interest* and the old button and counts return untouched. Walked by
`tests/pitchQuadraticVoting.test.ts` and, under jsdom, by
`tests/pitchBoardVoting.test.tsx`, and once in Chromium against the dev
server on 2026-12-24: settings, voting, the thread, dark and phone width,
with no console or request errors. Screenshots are
`_planning/design/pitch-*.png`. What still needs eyes: the board as an
attendee and as a viewer, a placed pitch with a thread, and the greyed-out +
at the end of a budget. The unchecked items are listed in LIB-254.

**R43 · A discussion under each pitch.** [LIB-254] Merged in the same PR. On the board, a pitch has **Discuss this pitch** under it; open it,
write a comment, send. The row then reads "1 comment". As the pitcher, the
bell rings for someone else's comment. As organiser, the eye icon hides a
comment and the row's count drops. Place the pitch: the thread stays readable
and the box is replaced by a line pointing at the session. Settings →
**Discussions on pitches** off: the row is gone from every pitch; on again,
the comments are back. Permissions has a new line, *Take part in the
discussion under a pitch*. Walked by `tests/pitchDiscussions.test.ts` and
`tests/pitchBoardVoting.test.tsx`, and in the same Chromium pass as R44. Not
seen in a browser: hiding a comment, the mention menu in the composer, and
the board with discussions switched off.

**R42 · Room booking per role, with hours (D10).** [LIB-247] Merged (PR #160,
0.10.0). Manage Event → Programme → Edit on
a room: one switch each for attendees and speakers, and under a switch that
is on, **Only at certain hours** opens the hours and *A day that differs*.
Set attendees to an afternoon, switch speakers off, save; the room's line
reads "Attendees may book this room". As an attendee on the grid, the
crosshair appears in that room only inside the hours, the room's ⓘ names the
hours for the day in view, and the room list in the session form shows them
beside the room. As a speaker the room is not offered. With a session marked
*everyone should be at this*, neither an attendee nor a speaker can add one
while it runs. Walked by `tests/roomBooking.test.ts` and `tests/gridAdd.test.ts`,
and the room form once in Chromium against the built app; what needs eyes is
the form's layout and wording, in both themes and on a phone. Not checked in
a browser: the attendee's side of it. Not verified at all: whether an
attendee can be linked to an organiser-created speaker profile without a
speaker code, and whether a viewer listed as a speaker may edit the session
(LIB-136) — the permission table now ticks attendee, speaker and organiser
for that row and leaves viewer unticked.

**R41 · Event invite links (D9).** Merged (PR #153, 0.9.0); no Linear
issue filed yet.
Open `/host`, enter the instance password, make a link, and open it in a
private window: the Create an event form shows the invite notice in place of
the instance password field, and the address bar reads `/new`. Create the
event; open the same link again and the form says it has been used and the
button is off. Back on `/host` the row reads *Used* and names the event;
**Withdraw** on an unused row makes its link refuse. Walked by
`tests/eventInvites.test.ts` and once in Chromium against the built app; what
needs eyes is the wording on `/host` and the notice, in both themes and on a
phone. Also on `/host`, under *Locked-out organisers*: **Reset organiser
password** on an event shows a new four-word password once, the old one
stops working, and the event's log gains a "reset, as the instance host"
line (`tests/organiserPasswordReset.test.ts`). Open question for you: `/host` is linked only from the foot of
`/new` — say if it should be somewhere more visible, or nowhere.

**R40 · Draw a session on the grid.** [LIB-244] Merged (PR #147, 0.9.0).
Calendar grid, rooms as columns.
As Attendee: the crosshair shows only in a room open for booking and only over
free time; press and pull down, and the form opens on that room, start and
length; the pull stops at the next session. As Organiser: every room. As
Viewer: nothing. A plain click on empty space does nothing. *Phone:* tap an
empty slot, then tap the outline. Walked by `tests/gridAddGestures.test.tsx`
and `tests/gridAdd.test.ts`; what needs eyes is how the pull feels and the
outline in both themes.

Freshest first. Everything here shipped in 0.8.0 or earlier and has been
waiting since September; each takes a minute. Verdicts live in the review
sheet's own store, so ticking there is enough. R6, R12, R15 and R32 left this
list on 2026-12-14: Linear records the first, second and fourth as seen, and
R15's four checks are walked by `tests/speakerEdit.test.tsx`.

**Machine-checked since 2026-09-09 (`test/review-queue-jsdom`).** The part of
this queue that did not actually need eyes is walked by the suite now, in a
real DOM against the real server — `tests/reviewFlows.test.tsx`. Covered in
full: **R33** [LIB-177] (the leave guard both ways, and no dialog after Save),
**R13** [LIB-170] (claim and queue), **R34** [LIB-178]
(the `@` menu in a session description, and the saved name linking), **R37**
[LIB-181] (the audit log's session and actor links). Covered in the part that
is not layout: **R21** [LIB-160] (the chips reach the search page and the URL;
both days answer), **R26** [LIB-158] (the checkbox interlock and the
`?include=` link — *not* the import walk-through or the phone paragraph),
**R5** [LIB-164] (the picker's list and select-all; this-only the default;
*all* carries the words and not the times), **R7** [LIB-98] (starring a block
without opening it), **R10** [LIB-167] (the sorted column's arrow, and Columns
adding UID), **R11** [LIB-168] (the badge's menu, with the held role ticked),
**R22** [LIB-161] (the label, the hint and the long option).

**Still yours, and only yours:** R25, R2, R8, R9, R1, R14, R18, R28's
screen-reader and phone-keyboard checks and the Arrange drag, R35 on a phone,
R36, and R26's import walk-through. There is **no browser in this container** —
Debian's chromium is not installed and Playwright's download host is
unreachable from here — so `npm run browser-pass` cannot stand in for any of
them.

1. **R26 · Export what you choose, and import it back.** [LIB-158] Manage Event → Backup:
   four checkboxes above the download button. *Pass:* unticking **Sessions**
   greys out **Contributions** with a note saying why; the download link
   carries `?include=…` for what is ticked (hover it); the file has no key for
   a part left out. Then open **Import a schedule**: **Choose a JSON file** (or
   drop it on the box) shows the name and size; the summary says *An export
   made <date>*; **Check it** lists the counts and, if people/pitches were in
   the file, a first warning naming what is not carried; leave **Address**
   blank and Import is refused naming that field; fill it in and the rehearsal
   is withdrawn until you check again; **Import** lands the programme. Compare
   the two events' grids side by side — speakers, tags, streams, breaks, track
   hours. While there: the Backup tab's amber warning now runs to feeds, codes
   and names — check it still reads as one paragraph on a phone.
2. **R25 again · The landing page on a phone.** [LIB-159] Open `/` on the phone that
   needed the zoom-out. *Pass:* the page is the width of the screen — no
   zooming out, no right edge cut off; the preview's address bar ends in an
   ellipsis instead of pushing the frame wider; the two buttons sit on their
   own lines if they must. This one was reasoned, not measured — there is
   still no browser in the container — so if it still overflows, say by how
   much and which phone.
3. **R21 · Search everywhere.** [LIB-160] Set a tag (or a room, or ★) in Filter, then press
   **Search everywhere** at the foot of the panel. *Pass:* the results page opens
   with the same chips still on, showing every matching session grouped by day;
   the chips can be taken off there; the URL carries the whole question. Then
   re-run the query from the box on that page and check the chips survive it.
   *Also:* **Now / next** on that page means "has not ended yet" across dates,
   where on the grid it means a minute of the day on screen.
4. **R22 · Default view field** [LIB-161] (Manage Event → Settings). *Pass:* the label
   reads **Default view**, the hint is two sentences, and the select is wide
   enough to show "List — one column, in time order" without it running under
   the chevron.
5. **R1 · Forms overhaul — fields, focus, buttons** [LIB-162] (Phases 2–3). Open a form
   (Add session, Manage Event → Settings). *Pass:* field borders read a touch
   darker and even; **clicking into a field shows one clean focus ring, not a
   doubled/inner border** — check the **speaker/host** field especially, in
   **both themes**; a text field does **not** zoom the page on a phone; tabbing
   to a button shows a focus ring; hint text under a field is legible; native
   selects (day, duration) match the text fields.
6. **R2 · Grid block padding.** [LIB-163] On the calendar grid, a session block's tags sit
   near the top edge and a short (15–20 min) block still shows its time row.
   *Pass:* nothing is clipped at the bottom of a short block; tags aren't
   floating with a gap above them.
7. **R5 · Link after the fact, and the edit reach.** [LIB-164] On a saved session,
   *Link matching sessions…* lists your other same-titled runs (with select-all)
   and links the ones you tick. Editing a linked session then offers *this only*
   / *this and later* / *all in the series*. *Pass:* the default is this-only;
   changing a description with *all* updates the rest but **never the time**; an
   occurrence that isn't yours is skipped and reported ("applied to four of
   five"); *Unlink this one* drops a session back out.
8. **R7 · Star & ring on the grid.** [LIB-98] Tap a session block's corner star: it
   should toggle without opening the sheet or dragging the block. Open a
   session: its block gains a ring. *Pass:* both work; the ring shows in both
   themes.
9. **R8 · Break label on a wide grid.** With 3+ rooms, a lunch/dinner band
   shows its name+time bottom-right as well as top-left. *Pass:* both corners
   labelled, and a short break doesn't stack them on top of each other.
10. **R9 · Placement row (phone).** [LIB-166] Add session, narrow window. *Pass:* the
   "Non-official: allow parallel sessions" chip + "?" wrap to a second line
   instead of clipping off the edge.
11. **R10 · People table.** [LIB-167] *Pass:* headings line up with the rows; the active
    sort column shows an arrow; the Columns button toggles UID / Last seen; on a
    phone the table scrolls sideways rather than crushing the name; name and
    username share the width.
12. **R11 · Role tag & archiving.** [LIB-168] Role is a coloured badge with a pencil,
    opening a menu; the ⋯ menu holds Merge / Archive. *Pass:* the badge fits the
    role column at the longest role word an event can set; both menus open over
    the row (and the ⋯ menu flips *up* on the last row of a long list, not
    off-screen); an archived profile shows its amber notice; re-entering the
    event un-archives.
13. **R13 · Claim & queue.** [LIB-170] The "This is me" button on an unclaimed profile, and
    the approval queue above the People list. *Pass:* asking to be a profile
    shows in the queue; approving hands it over. Also: the next-day button at the
    end of a day's list, and several stream links on one session.
14. **R14 · Top of the session form.** [LIB-171] Format chips, then Placement, then the
    title. *Pass:* a dozen formats wrap to ≤3 tidy lines above the title;
    picking a format visibly moves the Duration select below it.
15. **R17 · Official badge & Formats.** [LIB-173] With the badge off (default) the grid
    and list say nothing about placement; turn it on in Manage Event → Settings
    and check a grid block + a list card in both themes. In Manage Event →
    Programme, the Formats suggestion chips (dashed row) and the "no formats
    yet" empty state render.
16. **R18 · Number fields** [LIB-184] (capacity, audit-keep, week-rail) after the Phase 1
    primitives. *Pass:* they still validate inline, and on a phone focusing one
    does **not** zoom the page (the 16px fix).
17. **R28 · Forms close-out** [LIB-174] (2026-09-05, on `docs/forms-overhaul-close-out`,
    the eight leftovers from `_planning/reviews/2026-09-05-forms-overhaul-review.md`). At the
    login page: your browser or password manager **offers to save** the event
    password on entry and fills it next visit; Enter enters from the name box
    as well as the password box, and Enter with no name says *Pick a username
    to enter*; the link phrase is **not** offered for saving; the **eye**
    beside the password shows the characters and hides them again, without
    submitting, and the caret stays where it was. In Manage Event:
    Enter adds a room from the **capacity** box, a break from any of its
    boxes, and the unlock box and the QR check both submit on Enter; adding a
    track with a screen reader on announces *… added*. The **?** beside
    Placement is a touch bigger. On the speaker field with VoiceOver or NVDA,
    arrowing through the list reads the row you land on. On a phone, the
    Enter key reads *Go* at the login page and *Search* in the search box. **Every
    time field** (session Start, break From/To, track hours, Day starts/ends)
    is now a box plus a chevron: type `930` or `2pm` and tab away — it reads
    09:30 / 14:00; type `noon` — the box goes red and reverts on blur; ↑/↓
    move five minutes; the chevron opens quarter hours dropped *below* the
    field, in both themes, and **only the event's hours** — type `7` on a
    nine o'clock day and it lands on 09:00 (Day starts/ends stay open). Enter in the box settles the time and does **not**
    save the dialog; a second Enter does. Two
    from your 2026-09-05 notes: in **Arrange**, a dropped block stays put and
    never flashes back to its old slot before landing; and with the theme on
    *System*, flipping the OS to dark re-themes the page at once, menu closed.
    **Progress 2026-09-07:** 2 of the 17 checks ticked on the review sheet
    (the password-manager save, and the eye) — the time fields and the two
    2026-09-05 notes are still unseen.
18. **R31 · The now line in List view.** [LIB-175] On the day of the event, switch to
    List. *Pass:* the same yellow line as the grid, with the time on it, sits
    between the rows — after a session that is running (its cards say *now*)
    and before the next one to start; after the last row once everything has
    started; nowhere on any other day. **Now** in the header scrolls to it;
    opening the schedule mid-event lands on it.
19. **R33 · Leave without saving.** [LIB-177] Manage Event → Settings, change the name,
    then click another tab. *Pass:* a dialog asks *Leave without saving?*;
    **Cancel** keeps you and your edit; **Leave without saving** switches tab
    and, back on Settings, the name is the saved one; **Save and leave**
    switches tab with the new name saved. The same for a
    **Find a setting** result on another tab, and for **← Schedule**. Press
    **Save settings** and switch tab: no dialog. A reload with an edit
    pending gets the browser's own warning. The browser's Back button does
    not ask — known, not covered.
20. **R34 · A mention in a description.** [LIB-178] Add or edit a session, type `@` in
    **Description**. *Pass:* the same menu as the comment box; pick a name;
    save. On the session panel the name is a link that opens the profile
    without a page reload; a `@name` inside backticks stays plain. The named
    person's bell rings once, the entry says *X mentioned you in “Title”*
    and opens the session; edit the description keeping the name and it
    does **not** ring again; add a second name and only that person hears.
    Placing a repeat with a mention rings once, not once per day. Then your
    **profile → Bio**: the same menu; on the profile the name links; the
    named person's entry reads *ada mentioned you in their bio* and opens
    that profile.
21. **R35 · The time box knows its hour from its minutes.** [LIB-179] Any time field.
    *Empty:* type `0` `7` `2` `5` — the box reads `0`, `07:`, `07:2`,
    `07:25` and nothing else. *Already filled:* click on the hour — it
    highlights; type `0` `9` — the box reads `09:` with the old minutes still
    there, now highlighted; type `2` `5` — `09:25`. Click on the minutes and
    type `4` `5` — only the minutes change. Click at the very end of a full
    time and type `0` `0` `0` `0` — the minutes read `00`, nothing left over.
    Backspace over the colon takes the hour digit with it. Up/Down with the
    caret in the hour steps the hour; in the minutes, five minutes. **Enter**
    settles the time and saves the dialog, as from any other field. On a
    **phone**: tap the hour or the minutes and the numeric keyboard types
    over it. (Branch `fix/time-box-caret`, after your 2026-09-07 report:
    `0725` "sometimes turning into 07:23", four zeros after `11:10` leaving a
    stray `0`, Enter doing nothing. The first was the old mask seeing five
    digits go into four places whenever you typed into a time that was
    already there. The fix is a box that knows which segment the caret is in
    — `lib/timeBox.ts`, typed into key by key in `tests/timeBox.test.ts`, in
    a real DOM in `tests/timeField.test.tsx`, and driven through the
    container's headless Chromium before it was committed.)
22. **R36 · The login page has a way out.** [LIB-180] Open an event link logged out, so the
    password card shows. *Pass:* above the card, the LibreSesh mark on the
    left and **All events** on the right; the mark opens `/`, the link opens
    `/events`; in **both themes** and on a **phone** the header fits the
    card's width.
23. **R37 · The audit log links.** [LIB-181] Manage Event → Audit, on an event with
    some history. *Pass:* an actor's name opens their profile; a session's
    title opens the session, and a deleted session's title opens **Trash**
    (hover: *Open in Trash*); a deleted note also opens Trash, a live one
    the session it sits on; a pitch opens the board; a room or tag opens the
    Programme tab. Links are quiet at rest (a faint underline) and plain
    under the pointer. Open a folded batch (*Show all N*): each member's
    title links too. A line about something the server can no longer find
    stays plain text.

### Never run against the real service

Nothing in the dev container can reach either network, so every test fakes
the far end. Each is yours to do on staging.

- **Telegram, with a live bot.** The whole path from `/bind` to a posted
  message is unproven, and so are the `digest`, `added`, `changed` and
  `placed` triggers. First thing to do with a real token.
- **Nostr, on a public relay.** [LIB-220] Verify the calendar entries and the
  notes with Flockstr or Coracle and an ordinary client. Includes the at-rest
  secret rotation with `_PREVIOUS` set for one boot. Until D6 is decided a
  newly enabled event starts with no relays and publishes nothing.

### Older browser checks, never walked

- **Shipped without a browser look.** [LIB-183] Automated coverage is
  server-side, so everything below shipped on a read-through alone (no browser
  in this dev container, no component tests). Each wants a real look, ideally
  on a phone. From 2026-09-01:
  - the **session star**, now a 36px icon under the sheet's close button rather
    than a labelled row. Two things to see: that the sheet's right-hand column
    reading expand / close / star does not crowd the title on a narrow phone,
    and that the star still reads as a control at all without its label — the
    hollow-vs-filled distinction carries the whole state now;
  - **Event passwords** in Manage Event → Settings: that "Show passwords"
    reveals three rows, that a typed one reads "set by you — not stored"
    rather than looking broken, and that Replace's confirm dialog is legible
    on a phone;
  - the login page's **"Nobody can get in as organiser"** panel: it is the only
    place a wrong instance password is typed, and the error has never been
    seen rendered.

  From 2026-08-31:
  - the **Repeat** control in the session form — the only part of it with no
    automated coverage, since the server route is tested and the modal is not.
    Worth watching: the weekday chips wrapping under `sm` inside a `FormGrid`
    that is already two columns; that the start day's chip reads as _fixed_
    rather than broken when clicking it does nothing; and that the live count
    and the **Create N sessions** button track the _Until_ select as it moves.
    Then create a real run of ten and confirm the grid fills without a reload —
    the client applies each created session itself and the server also
    broadcasts them, so a double-apply would show up here first;
  - **Manage Event is seven tabs now** (Programme / People / Permissions /
    Settings / Trash / Backup / Audit) with the choice in `?tab=`. Check the
    tab strip wraps sanely on a narrow screen, and that arrow-key navigation
    moves focus as a `tablist` should;
  - the **Audit** list: long names and long titles on one line, the filter box,
    "Load older entries" at the page boundary;
  - the **Backup** tab: the passphrase mismatch warning, and that the encrypted
    download actually saves with its `.lsbk` name from a real browser rather
    than supertest;
  - the login page's **"Enter as Ada 2"** link, which is only reachable by taking a
    name that is already held;
  - buttons are 38px tall now, matching the inputs beside them — worth one
    sweep for anything that looked balanced at 32px.

  From 2026-08-31 (`ad00f1e`, `fb5c759`), none of it seen in a browser yet:
  - the **search popdown**: arrow keys through the five hits and Enter to open
    one, Enter on an empty selection going to `/e/:slug/search`, `/` focusing
    the box from anywhere, Escape closing then clearing, and that a tap on a
    result lands before the blur does;
  - the **results page** on a multi-day event: day grouping, the highlight
    marks in both themes, and back/forward moving the box with the URL;
  - the **Filter panel**: that it wraps on a narrow header, the count badge,
    and taking one active chip off at a time;
  - the modals that changed footers — **Link another device**, **Edit
    profile**, **Merge a duplicate**, the two proposal modals — submitting on
    Enter and not double-submitting.

  From 2026-09-01, none of it seen in a browser:
  - the **info button on a column card**: that the ⓘ appears only on rooms with
    a description and tracks with hours, and that hover, focus and tap all open
    the panel. The touch half is the point — it is the 2026-09-01 change that
    moved the card onto `usePopover`, and a real finger is the only thing
    that proves it, since the tap is a synthesised mouse sequence no test here
    can produce. Watch too that the panel still opens flush under _its own_
    card in a row of different-height cards (the `c7ae002` bug, now `shift`'s
    job rather than an `alignEnd` prop's) and that on the last column it slides
    back inside the viewport instead of hanging off the end;
  - the **track editor**: the hours toggle, the per-day rows and their day
    picker offering only dates without a window, and that the list row reads
    `09:00–13:00 +1 day`;
  - the **session form's track picker**, which labels each option with the
    hours for the day being placed, and the refusal that arrives from the
    server when an attendee books outside them;
  - the **invite QR**, which has had no camera anywhere near it. The encoder is
    verified — the symbol renders with correct finder patterns and the URL
    round-trips through the fragment, both under test — but _scanning_ is the
    part no test in this repo can reach. Wanted: a real phone camera on the
    rendered code; that the login page then shows **Invited as …** with no password
    box; that the address bar reads a bare `/e/:slug` immediately after, and
    that Back does not restore the fragment; that copying the URL at that point
    yields a link which asks a second device for the password. Also worth a
    look on paper — print it and scan the print, which is the only test of the
    module size at the default 176px. The sharing warning beside it is
    role-dependent — amber for the attendee and organiser codes, a plain line
    for the viewer one — so all three want a look.

  From 2026-08-30:
  - the `Modal` rewrite — overlay scrolls, `dvh` cap — against the tallest
    modal there is, and the one it was reported on ("Link another device");
  - the schedule header on a narrow screen: theme now lives in the profile
    menu, Manage/Arrange/Add sit together and go icon-only below `sm`. As of
    2026-09-01 they end the search/Filter/Now row rather than the day-strip row
    above it, and take a line of their own only below `sm` (`basis-full`) —
    so what wants watching is where that row breaks between `sm` and a laptop,
    and how it looks with several active-filter chips beside it;
  - the tour no longer auto-starting for an organiser, while "?" still opens
    it;
  - the drag, now-line and 360px checks that were already outstanding.

### Decisions I need from you

_`D<n>` ids only ever increment: a settled decision keeps its number for good,
none is ever reused or renumbered, and a new one takes the next free number
(highest used: D10 — settled 2026-12-23: rooms are booked per role,
with hours, LIB-247). Documents are named after the decision they carry, so a
reused number would repoint a filename and every link to it. Rule recorded in
`.claude/CUSTOM.md`._

- **D2 · The pitch board's server guard.** [LIB-100] You said deactivation is "a simple
  hide from UI and route". I went one step further: `POST /proposals` returns
  403 while the board is off, because hiding a form does not stop a tab that was
  open before the switch. Everything else on the board — reading, interest,
  placing what is already there — is untouched. Keep the guard, or drop it?

- **D12 · How quadratic voting behaves.** [LIB-147] You asked for it without
  saying how, so these are my choices, each cheap to change before it ships:
  (a) it is a **mode per event**, off by default, and replaces the interest
  button while on — the two are never shown together; (b) the budget is **25
  credits**, settable 1–1000; (c) votes are **positive only**, in keeping with
  the 2026-08-31 decision that interest stays one-way; (d) credits are held
  only by pitches still waiting for a slot, so they **come back** when a pitch
  is placed or withdrawn; (e) switching mode **deletes nothing** — interest
  and votes are stored apart; (f) lowering the budget takes no votes away,
  and a person over it can only lower theirs; (g) viewers may vote, as they
  may register interest, and a second identity gets a second budget
  (SECURITY.md, accepted). Say which, if any, should be otherwise.

- **D5 · Should a speaker code keep working after its first use?** [LIB-102] Today it
  does: the code, and the link that carries it, redeem any number of times
  until an organiser revokes or replaces it (measured 2026-09-08 — one link
  opened from three fresh browser contexts made all three the same speaker).
  That was chosen so one code covers a speaker's phone and laptop, but it
  makes the link a standing credential: forwarded, photographed or left in a
  mailbox, it signs in whoever has it, indefinitely, and revoking does not
  evict devices already in. You said (2026-09-08) multi-use is not
  necessarily the right future. The alternatives, cheapest first:
  - (a) **single-use** — one condition in the redemption query; the code
    burns on first redemption like a device phrase does. A second device is
    then added by the speaker from their menu (**Link another device**, a
    three-word phrase that lives ten minutes), which already works and needs
    no organiser. Cost: an organiser who opens the link to check it consumes
    it, so the "switch or stay" prompt must become "this will use it up".
  - (b) **single-use plus expiry** — the same, and the code dies unused
    after a window (say seven days), so a forgotten email is not a live
    key. Cost: a re-mint for late arrivals.
  - (c) **multi-use with a device ceiling** — needs the per-device tokens
    of D4 to count anything; not available before D4 lands.
  - (d) **keep multi-use**, and document it as the accepted risk it already
    is in SECURITY.md.
  I recommend **(b)**, with (a) as the fallback if a window feels like
  friction. Either way, two things found while measuring should go in the
  same change: the login page shows *"revoked or replaced"* for a rate-limited
  attempt too (four wrong codes from one address, then the correct link is
  refused for fifteen minutes with the wrong reason), and the server's own
  message still says codes "work once and expire after 10 minutes", which
  was never true of a speaker code.

- **R39 · The event login's failure limits, and what they say.** [LIB-101] D3
  phase 2, merged into `dev` on 2026-09-10; you walked it on 2026-09-10 and
  asked for two things, both now in. Get an event password wrong three times:
  the answer should read *"Two more tries before a two-minute wait."*, and once
  more *"One more try…"*. The fifth wrong password should start a clock on that
  same answer — *"You can try again in 2:00."*, ticking, with the button
  reading *Try again in 1:59* — rather than making you press again to find out.
  Five more wrong ones after the wait should warn the same way about a
  fifteen-minute one. Still unchecked in a browser by you: the organiser's
  notice with its reset on Manage Event → Audit, and the password fields on New
  event and Settings, which lead with the generated phrase and carry the advice
  that replaced the withdrawn policy.

- **D6 · Which relays does an instance default to?** [LIB-221] Filed
  2026-09-16 with the Nostr publishing design. `NOSTR_DEFAULT_RELAYS` seeds
  every event's relay list when an organiser enables Nostr; you said you would
  name them. My fallback if you do not: `wss://relay.damus.io`, `wss://nos.lol`,
  `wss://relay.nostr.band`. The list also rides in every njump link as relay
  hints, so a relay that drops NIP-52 kinds makes the session badge land on
  nothing.

- **D7 · Do livestream links go to Nostr without a switch?** [LIB-240] Filed
  2026-10-02 from the review of #131. A session's livestream links go into its
  calendar entry whenever it carries them, for as long as it is on the relays;
  Telegram has a dedicated setting for the same links because a stream
  address is often the key to the room. Options: keep as is (SECURITY.md
  already says so), a per-event switch off by default beside the triggers, or
  no stream links in calendar entries at all. My pick if you do not: the
  switch, off by default, since the enable warning is the only thing standing
  between an organiser and a public stream address today.

## Blockers

_None. What is outstanding is your review and decisions above._

---

# Backlog

_The only queue of future work, priority-ordered. Top High-Priority item = next up.
Reordered on 2026-12-14; the reasoning for each move is in that commit's message._

## High Priority

- **A production event export is sitting untracked in a directory git will
  happily commit.** [LIB-111] Noticed 2026-09-02 when a `git add -A` swept
  `_planning/valley-2026-09-02.json` (72 KB, 2447 lines), its `.import.json`
  twin and `_planning/tools/export-to-import.py` into a commit; they were taken back out
  before it was pushed, but nothing stops it happening again. `.gitignore`
  covers only `_planning/transcripts-backup/` and
  `docs/hosting.md`, so every other working file there is
  fair game — and this one is a real event's export, carrying real
  attendees' names, in a repo whose upstream is public
  (`Valley-of-the-Commons/LibreSesh`).

  **Nothing leaked** — verified 2026-09-02 across every ref, both worktrees,
  stashes and the object store. The hole is still
  open, though, and that is what this item is: the next `git add -A` in that
  directory does the same thing again.

  The fix is a line or two: ignore `_planning/*.json`, or invert it and
  ignore `_planning/` while un-ignoring `specs/`, `plans/` and anything else
  meant to be shared. Decide which way round, because the inverted form is
  the one that stays safe as new working files appear.

- **Fixes from your review** (2026-09-07, from the review sheet — each is a
  bug you saw in a real browser, so they go before anything reasoned). One
  commit each; when one lands, its line leaves here and the CHANGELOG gets
  it.
  - **R24 · Find a setting only rings some settings, and knows too few.** [LIB-95]
    Your words: *"The picking and finding with yellow ring only works for
    some items. Also, not enough settings are indexed."* Two faults in
    `lib/adminSearch.ts` and the scroll-and-ring hand-off: the index is
    missing settings, and for some of the ones it has, picking the result
    does not reach the field. Likely the fields whose `id` the index names
    are not the ones rendered, or sit inside a tab section that mounts
    lazily — check each index entry against a real element.
  - **R27 · The `@` menu does not narrow as you type, and drops the phone
    keyboard.** [LIB-96] Your words: *"It's not as narrow as you type. Also keyboard
    doesn't stay up on phone!"* In `MentionTextArea.tsx`: the filter is not
    applied (or is applied to the wrong query — `findMentionQuery` vs. what
    is rendered), and a tap on a row blurs the textarea before the insert —
    the row needs `onPointerDown` + `preventDefault`, or focus restored
    after the insert.
  - **R30a · The format beside the title wraps too early.** [LIB-97] Your words:
    *"Format is shown but line breaks too early, there is space left."* The
    format chip beside the title breaks onto its own line while the title
    row still has room — a `flex-wrap`/`min-width` interaction on the title
    row (2026-09-05, tags change).

- **Cap concurrent SSE connections per identity.** [LIB-196] `/stream` is the
  one route that never calls `limit()`, so a single cookie can hold unbounded
  open sockets from one address — twenty opened back to back all answered 200
  on 2026-09-10. A token bucket is the wrong tool for a long-lived connection:
  the cost is concurrency, not rate. Cap what the broker will hold for one
  identity (four is a phone, a laptop and a spare tab) and close the oldest
  past it, so reloading never locks a person out of their own event. Nothing
  mitigates this today, which is why it sits above the two below.

- **`X-Forwarded-For` is unguarded, and the login limits now depend on it.**
  [LIB-129] With `TRUST_PROXY=1` the app reads the address from the header, so
  an instance also reachable off-proxy lets a caller write their own address.
  That was a limit-evasion problem before D3 phase 2 and is a denial-of-service
  one after it: a forged address escapes the per-address wait, and forging ten
  distinct ones trips the per-event closure that stops an event admitting
  anybody. `SECURITY.md:148` and the `deploy.md` env table say to set
  `TRUST_PROXY=1` behind a proxy; neither says the app must then be
  unreachable except through it. Documentation first, since that is the actual
  control; a hop count or a trusted-proxy list is the code answer if a
  deployment ever needs one.

- **Hash identity and calendar tokens at rest.** [LIB-112] From your security question
  (2026-09-05): a copy of the database — a backup, a volume snapshot, a
  screenshot of a `SELECT` — should not be a sign-in credential. The tokens
  are random (~131 bits), so a plain `SHA-256` at rest is enough: cookie and
  feed URL keep carrying the plaintext, the server hashes on lookup. Migration
  018 hashes `identities.token` and `ics_token` in place, which keeps every
  existing cookie working and every old backup restorable. `identity.ts` and
  `agenda.ts:78` change; the backup warning and the threat-model row get
  weaker in the good sense. It does **not** protect anyone from the running
  server — see SECURITY.md, *The running server can act as any
  user* — and the file still needs encrypting for the names in it and the
  crackable speaker-code hashes. Its own branch: it is a migration on identity.

- **Per-device sign-in (D4, decided).** [LIB-103] Builds after the token
  hashing above, since both are migrations on identity. Settled
  2026-09-09. Approach **B**: one random token per device, issued at
  redemption, stored hashed in a `devices` table (identity, hashed token,
  origin `login page|phrase|code|link`, first seen, last seen), the cookie carrying
  the device token, revocation per device. This is what lets "revoke the
  speaker code" evict the devices it let in, and an organiser sign out one
  device without the others. Rejected: A (rotate the token, evicting every
  other device at once) as too blunt; C (a device id plus a block list) as B's
  plumbing without B's list. **No IP address or geolocation, ever** — comparing
  login locations is unreliable (a venue is one NAT, a VPN is anywhere) and
  turns a scheduling tool into a tracker; the model-free signal that a takeover
  happened is the redemption itself. Who sees it: everyone their own devices,
  organisers a device *count* and sign-out on a profile — no browser strings on
  show. Its own branch, a migration on identity, so it follows the token
  hashing in D3. Device *counting* needs no fingerprinting: a redemption is an
  audited event, so "how many devices joined this account" is already exact;
  telling them *apart* is what B adds.

- **Account notices, and account history on the profile.** [LIB-104] Endorsed
  2026-09-09; buildable now, needs none of D4's model change. Two parts.
  (1) **Notify the person** whenever someone becomes them or their profile
  moves under them, intended or not: a device signed in via speaker code,
  speaker link or device phrase; a profile merged into theirs or theirs into
  another; a claim approved or declined; a role changed (the live frame
  already moves the state — this keeps the record). New notification kinds on
  the existing per-identity inbox (`notifications.ts`, migration 020); the
  redemption notice is the smallest, highest-value first commit, since it is
  the earliest possible takeover warning and costs nothing in privacy. Each
  new kind gets a mute toggle and a bell test, per the silence rules the
  suite already pins. (2) **Account history on the profile, organisers only:**
  the audit already records code mint/revoke, phrase mint, redemption,
  redemption-failed, role set, claim request/approve/decline and merge — so
  this is a query over existing rows plus one missing detail (the redemption
  row carries no event and does not name which code adopted the device). The
  device *count* shown here is exact today; the per-device list and sign-out
  are D4.

- **Personal attendee codes, and an event where the attendee role is by code
  only.** [LIB-242] Asked for on 2026-12-14. Draft spec, not yet agreed:
  `_planning/specs/not-implemented/2026-12-14-personal-attendee-codes.md`. The
  event password grants a role and no identity, so each device that enters
  with it is a new person. That is where most merge requests come from, and
  it is why the password cannot be handed out per ticket or revoked per
  person. The speaker code already works the other way: one profile, any
  number of devices, the same identity on each. Two parts:
  - **A personal code for an attendee**: the speaker code, link and QR
    carrying a chosen role, attendee by default.
  - **An event setting that makes the attendee role code-only**, while the
    viewer password and viewer QR keep working. An event can then be public
    to read and ticketed to take part.

  Settled 2026-12-14: batches are unnamed and exported as CSV or JSON
  links; a lost code is regenerated; expiry covers speaker codes; codes
  are multi-use. Deferred past the first version: the count of attendees
  without a code, and restoring many codes at once. A limit of two or
  three devices per code is wanted and comes with per-device sign-in (D4)
  [LIB-103], as does evicting a revoked ticket's devices. D5 [LIB-102] is
  answered as multi-use by this, pending your confirmation.

- **Telegram announcements, what is left.** The build shipped in 0.8.0
  (spec `_planning/specs/partially-implemented/2026-09-17-telegram-announcements.md`). Still open:
  - **Encrypt the bot token at rest.** [LIB-213] `events.telegram_bot_token`
    is the one plaintext credential in the database. The Nostr signing key is
    already encrypted under a key derived from the instance secret, so this
    is the same helper applied to a second column, plus a migration.
  - **Any group member can `/unbind`, and SECURITY.md does not say so.**
    [LIB-223] Decide whether that is accepted, and write it down either way.
  - **A restart empties the announced set**, so moves go quiet until each
    session is announced again. [LIB-225]
  - **Saving a bot or minting a code discards an unsaved line.** [LIB-226]
  - **Room scope**: announcing only some rooms into a group. No issue yet.
  - **The deploy-doc issue** whose creation timed out on 2026-09-15 was never
    filed: `docs/deploy.md` and `docs/hosting.md` do not mention Telegram,
    `TELEGRAM_BOT_TOKEN` or `PUBLIC_URL`.

- **Deploy paths, and what is actually proven.** [LIB-127] Railway builds from
  `deploy/Dockerfile` (`railway.json` pins the builder — Railway's Node
  autodetection runs a plain `npm ci`, which honours our `ignore-scripts=true`
  and so never builds better-sqlite3). Two failures found the hard way on
  2026-08-30, both now startup errors instead of silent damage:
  no volume attached, so a rebuild destroyed the event on it; then a
  root-owned volume the unprivileged app could not write, surfacing only as
  `SQLITE_CANTOPEN`. `server/src/preflight.ts` reports every misconfiguration
  at once, and `deploy/entrypoint.sh` chowns the volume before dropping to
  `node`.
  **Still unproven:** there is no `docker` in this dev container, so the
  entrypoint's _root_ branch and the `gosu` install have never executed — the
  next deploy is their first real run. `deploy/docker-compose.yml`, the Caddy
  front end and `deploy/backup.sh` have never been run at all; treat the first
  VPS deploy as their test. Railway notes: `docs/hosting.md` §10.

- **Profile and identity data-model items** [LIB-122, LIB-123, LIB-185] live in
  `_planning/backlog/profile-and-identity.md` (split out 2026-09-09 at your
  request): the login page not suggesting device linking to a merged-out device,
  and the new one — a lost account cannot be merged back under its old
  username, because the username is held by the signed-out identity and the
  rename is refused. Design agreed 2026-09-09 in
  `_planning/specs/partially-implemented/2026-09-09-account-recovery-merge-and-link.md`: the merge absorbs
  the losing identity and redirects its device, rotating the survivor's
  token by default.

- **Search cannot find a person.** [LIB-106] Phases 2–4 of
  `_planning/specs/partially-implemented/2026-09-05-search.md`, which is written and settled — phase 1
  (event-wide filters and the "Search everywhere" hand-off) shipped
  2026-09-04. `@ada` resolves in a comment and a speaker's name opens a
  profile, so the app knows who people are, but typing a name into the
  search box searches the *credits* on sessions: it finds their sessions
  and not them. What is left, in order:

  - **`scorePerson` and the merge rule.** Username 60 exact / 45
    word-start, name 40, bio 6 — and two ranked lists rather than one
    score across both types, because a single scale would have to promise
    that 45 points of username mean the same as 45 of session title. The
    merge: an exact hit first whatever it is (an attendee whose username
    is `design` must not outrank the session called "Design"), then people
    who were named, then sessions, then bio-only people. Person rows in
    both the popdown (max 3) and the page (a People section).
  - **`@handle`** — a query starting with `@` is a people query: strip it,
    match usernames only. Same grammar as a mention, which is where people
    learn it.
  - **Bio-only matches**, page only. Never in the popdown: a row there
    that cannot say why it is present reads as a bug.

  Decided and not to be relitigated: tags are **not** offered as rows in
  the search box (a tag is a lens, not a destination — it has no page to
  open), and there is no separate "Advanced search" mode, because the
  search page is it.

- **No write path under flaky connectivity.** [LIB-124] Reads recover well — `EventSource`
  auto-reconnects and `useEventData` refetches the whole bundle on reopen, and
  the header shows "reconnecting…". Writes do not: every mutation is a bare
  `fetch` with no queue or retry, so a star/note/edit attempted while offline
  fails with a toast and is lost. There is also no service worker, so a cold
  load with no connectivity renders nothing. Full offline editing is an explicit
  v1 non-goal (SPEC §Non-goals — no CRDT), but a small outbox that retries
  queued writes on reconnect would cover the hallway-wifi case without one.

- **Finer permissions** [LIB-105] (your words, 2026-09-08: "there should maybe be a
  few more granular permissions"). First, what is already true, because it
  was not what you thought: a speaker credited on an official session — a
  keynote an organiser typed their name onto — **can edit its words** today,
  whatever role they entered with, as long as their profile is linked to
  them (claimed, or entered through a speaker code or link). What they
  cannot do is move it or delete it. `tests/sessionSpeakers.test.ts` pins
  all three. If a speaker you watched could not edit, the profile was not
  theirs yet — that is the claim flow, not the matrix. Candidates for new
  switches, each one line in `capabilities.ts` plus a server check and a
  client predicate, with the parity test walking them for free:
  - **session.edit_credited** — make the "credited = may edit" rule a
    switch rather than a constant, for events that want official copy
    frozen.
  - **session.move_credited** — let a credited speaker reslot their own
    official talk (room, time), today organiser-only.
  - **contribution.edit_own** — edit a note after posting; today the only
    edit is delete-and-repost.
  - **proposal.moderate** — withdraw anyone's pitch, today organiser-only
    and not switchable.
  - **person.edit_credited** — let a speaker fix the bio of a co-host they
    share a session with.
  Not proposed: switches on rooms, tags, settings, trash, roles — those are
  what administering an event *is*, and the matrix's own comment says so.
  Phase 4 of `_planning/plans/2026-09-08-permission-integrity.md`; phases
  1–3 are in CHANGELOG, so each new switch is one line in
  `capabilities.ts`, a server check, a client predicate, and a row in each
  of the two sweeps.

- **The permissions matrix still flicks on a switch.** [LIB-113] Reported 2026-08-31
  together with the grid's drop flicker. The grid half is **found and fixed**
  (2026-09-05, `91a497e`, CHANGELOG `[Unreleased]` → Fixed, R28): the hold
  was never handed the save to wait for, so it let go on the next tick — the
  lane re-layout this entry used to suspect was not it. The matrix half is
  untouched and still needs eyes on a real browser: neither the container nor
  the suite has a DOM, so the paint itself is untested.

  For the permissions matrix there is no remaining suspect on file. The
  optimistic overlay does move the switch on click, so if it still flicks, the
  next thing to establish is _which_ of the three states is wrong and when —
  note that `busy !== null` disables every switch in the table during a save,
  and a disabled `Toggle` restyles, which is a visible change that is not a
  revert and could easily read as one.

- **Instance-level audit rows have no screen — and no pruning.** [LIB-116] A
  whole-database backup, an event created from the landing page, or any
  device-link mint/redeem/failure carries no `event_id`, so those rows are
  invisible in Manage Event → Audit, which is per-event by design. They are the
  instance owner's business and there is no instance admin page to put them on.
  Noticed 2026-08-31: `pruneAudit` deletes by `event_id`, so these rows also
  grow without limit — slowly (they are all rare actions), but forever.

## Medium Priority

- **A map on a room's page, with file upload.** [LIB-256] Follow-up to PR #171.
  An organiser uploads a floor plan or map for a room in Manage Event →
  Programme, and the room's page shows it. Needs file storage, which the app
  does not have, and a migration; it would also move image uploads out of
  §Out of scope. The local branch `feat/room-map-link` (`ee4e8ec`) holds a
  version that stores a link instead, whose form field and export and import
  handling can be reused.

- **The format exists; two places still do not use it.** [LIB-107, LIB-108] Landed 2026-09-02
  (migrations 014 and 015, `session_formats`): defined per event in Manage
  Event, picked at the top of the session form, shown on the session sheet,
  carried by clones, the export and the importer. It carries no length —
  migration 014 gave it one and 015 took it away, because a format that
  retimes the session it describes makes one field answer two questions. What
  was left out on purpose, because none of it is needed for a format to be
  worth having, and each is a separate decision:

  - **Filtering by format.** It is the obvious second filter after tags, and
    `useFilters.ts` already carries `rooms`, `tags` and `tracks` in the URL —
    a fourth is the same shape. Wants a decision about the filter panel on a
    narrow header before it goes in, since that row already wraps.
  - **The format on a block.** The grid card has room for about one more word.
    It now spends it on the **Official** badge when an event turns that on
    (migration 016), so this is no longer a free line — decide whether a
    format shows as a colour dot rather than a name, and what happens on a
    block that would carry both. Worth looking at a real grid first.

  Two smaller notes from building it. The import document now has `format` at
  the top meaning "this is a LibreSesh document" **and** `format` on a session
  meaning what kind of session it is; they are different scopes and both read
  correctly, but it is a collision worth remembering before either is renamed.
  And `SUGGESTED_FORMATS` in `shared/formats.ts` is the seed list — suggestions
  an organiser clicks, never rows created for them — so adding to it is free.

- **Pitch board.** [LIB-114, LIB-115] What is left is defaulting the creator as
  host (a new pitch starts with an empty speaker field,
  `ProposalModal.tsx:42`) and splitting the board into hot/new. The plan that
  carried these was retired on 2026-09-04; its
  up/down-vote assumption is **withdrawn** (decided 2026-08-31): interest stays
  one-way, so no `proposal_votes` table, no migration, and `interestCount`
  keeps its name and its meaning in `EventExport`. The button already wears an
  up-arrow rather than a star, which was only ever about the glyph colliding
  with "on my agenda".

- **Mentions in pitches.** [LIB-110] Mentions resolve in descriptions, bios and
  notifications; a pitch is the one place they do not. What is left is the
  same three steps for a pitch (`ProposalBoard`,
  `ProposalModal`, `routes/proposals.ts`): the `people` list where it
  renders, the composer, and a notify call on its write route with a
  `proposal` subject — which the bell already knows how to open. And
  resolution is still by username only, so a mention of an unclaimed profile
  — a name typed onto a session before that person arrives — has no inbox to
  wait in; deliver on adoption (`adoptProfile` in `people.ts`) when this is
  picked up.

- **The importer still only creates an event.** [LIB-117, LIB-118]
  What is left of that job:
  - **Importing into an _existing_ event.** The route only creates, so a whole
    transcribed programme still cannot be dropped into the event you are
    already running; the session form is the only way in, one session (or one
    run) at a time. Wants `POST /events/:slug/import`, gated on event admin
    rather than the instance key, matching rooms/tracks/tags to the existing
    ones by name instead of creating duplicates — same transaction and same
    `dryRun` as now.
  - **Duplicate a day.** The repeat control repeats _one_ session; copying a
    whole day's programme onto other days is still hand work. Same expansion,
    a different front door — an action on the day rail rather than in the
    session form.

- **Lockdown, deferred out of D3 on 2026-09-09.** [LIB-188] Designed in full
  as §4 of the D3 spec and phases 3 and 5 of its plan; not being built now.
  The principle: any admin may freeze an event, and only the instance
  password lifts it, which closes today's hole where anyone holding the admin
  password can undo an archive. Wants migration `018_lockdown.sql` (three
  columns), `requireWritable` refusing `409 locked`, a freeze and lift route
  pair, the red band and a Security section in Settings; the second cut adds
  a `LOCKDOWN=1` env switch, a `.lockdown` file beside the database and
  **Evict everyone**. Nothing in the three approved phases depends on it.

- **Compact button overrides do nothing.** [LIB-121] `SecondaryButton className="py-1"`
  and the `py-1.5` variants in DetailSheet, ProfilePage, ProposalBoard and
  AdminPermissions are dead: Tailwind emits `.py-1` and `.py-1.5` _before_ the
  primitives' `.py-2.5`, so the base always wins and those buttons are full
  height. Verified in the built CSS on 2026-08-31. Predates the button-height
  fix — that change kept the situation identical rather than creating it. Wants
  either a real `size` prop on the button primitives or `tailwind-merge`; a
  call site cannot win this with a class name.
  Checked 2026-12-14: `tailwind-merge` 3.6.0 is a dependency now and
  `lib/utils.ts` wraps it, but the button primitives in `ui.tsx` do not call
  it, so the overrides are still dead. Routing the primitives' `className`
  through that helper is the fix, with no new dependency.

- **27 React Compiler findings, surfaced by eslint-plugin-react-hooks 7.** [LIB-130]
  The flat-config migration brought fourteen new rules with it. Eleven pass and
  are on. Three are switched off in `eslint.config.js`, named, because they flag
  existing code: `react-hooks/refs` (13 sites — reading a ref during render),
  `react-hooks/set-state-in-effect` (13 — `setState` called synchronously in an
  effect, which costs a second render pass), and
  `react-hooks/preserve-manual-memoization` (1, `ProfilePage.tsx:111`). The
  clusters are worth reading together rather than file by file: the `refs` ones
  are mostly popover/listbox measurement, the `set-state-in-effect` ones mostly
  "derive state from props" that wants to be computed during render instead.
  Each rule turned back on is its own commit.

- **The two files that keep growing, what is left.** [LIB-155] The first pass
  shipped in 0.8.1 (PR #142): `AdminPage.tsx` went from
  2,710 lines to **822** and `SchedulePage.tsx` from 1,878 to **1,402**, by
  moving whole tabs, editors and hooks into files of their own. Two pieces
  were left on purpose:
  - AdminPage's **Settings tab** (~250 lines of form plus its state). The
    unsaved-changes guard on the tab bar reads that state, so moving the tab
    means deciding where the draft lives first.
  - SchedulePage's **render** (~700 lines of markup: header rows, grid, list,
    modals). About 35 tests read that markup as text from `SchedulePage.tsx`,
    so each section moved needs its tests pointed at the new file.

- **Whole-app UI sweep.** [LIB-153] The primitives landed, the admin page is done, and
  as of 2026-08-31 every modal is on the `Modal` primitive (`fb5c759`).
  **Recounted against the tree on 2026-09-05: 51 bare `underline` usages**, up
  from 49 on 2026-09-04 and 38 on 2026-09-03 — the bell, the landing page and
  the split-out admin tabs each brought one or two, which is exactly why this
  is recounted rather than carried forward. (Before that it claimed 21 three
  times running, because it was counted against a fixed list of files instead
  of the tree, so it could not move.) **The method, so the next count is comparable:**
  `grep -roE '(^|[^-])underline' --include='*.tsx' web/src` — which counts
  `hover:underline` and skips `no-underline` — then drop `components/ui.tsx`
  (8, the primitives themselves) and the 3 `[&_a]:underline` in prose wrappers
  (links inside rendered markdown keep their underline deliberately). Today's
  spread (54 before the 3 prose wrappers come off): ProfilePage 7,
  ProposalBoard 6, SessionDetail 5, AdminPage 5, SessionModal 4,
  SchedulePage 4, LandingPage 3, AgendaPage 3, SearchPage 2, NewEventPage 2,
  ImportPage 2, MentionText 2, FilterMenu 2, EventListPage 2, AdminBackup 1,
  AdminAudit 1, NotificationBell 1, Tour 1, Login page 1.
  Count the tree, not the files this entry happens to name.
  **Recounted 2026-12-14: 73** by the same grep, before `ui.tsx` and the
  prose wrappers come off, against 54 at the same step on 2026-09-05.

- **ARCHITECTURE.md concurrency paragraph.** [LIB-154] §Realtime documents broadcast and
  heartbeats but never states the model: last-write-wins, `assertNotStale`
  409 on an `updated_at` mismatch, no CRDT by design.

- **Write down what pitch and proposal each mean.** [LIB-191] Pitch is the act,
  the proposal board is the place it goes, and neither word replaces the other —
  "pitch a session to the proposal board" is correct as written. Nothing states
  that, so the internal `proposal` naming keeps reading as pending cleanup: it
  was proposed as a rename and built once (PR #112, closed unmerged 2026-09-15)
  before Marcel settled it the other way. One box: a short note in
  ARCHITECTURE.md under §Why proposals are a separate table, and reword
  `tests/pitchVocabulary.test.ts`, whose header still calls the identifiers "a
  separate decision" that "stay for now" when the decision is now made.

- **What a "week" means in a long event.** [LIB-189] Two edge cases left
  behind when the day picker shipped: a Sunday-start event splits every
  weekend, because the boundaries fall every seven days from day one; and a
  tail chunk can be a single day (15 days → 7 / 7 / 1), so "Week 3" labels one
  date. Both change what a week *means*, which is worth deciding rather than
  slipping in beside a layout change. A configurable week start is explicitly
  *not* wanted — chunking from the start date already gives the fewest chips
  possible, and calendar alignment is what would turn a Wednesday fortnight
  into three of them.

- **Key the role-gated rate limits on the person, not the address.** [LIB-195]
  The ×100 address multiplier from 2026-09-10 is a stopgap standing in for a
  rule: key on the address while there is no identity yet (`auth`,
  `mint` — both meter a secret), key on the person once there is (`write`,
  `session`, `contribution` — all of them behind `requireRole` already). It
  leaves one bucket instead of two, and nothing left to mis-size.
  The cost is that a role-holder on one address is bounded by their personal
  bucket alone: roughly 150 writes a minute rather than 30, since `auth` still
  caps them at about five fresh identities a quarter hour. SECURITY.md already
  names the audit log and soft deletes as the answer to that person.
  Scope is the write-shaped limits only — `write`, `session`, `contribution`,
  `auth` and `mint`. There is no read bucket to key.

- **Inline create inside `SpeakerCombobox`.** [LIB-131] The other half of the affordance
  from 2026-09-04 (`InlineCreate` in `ui.tsx`, used by the tag, track,
  format and expected-person rows): typing a name the event does not know into
  the speaker field should offer to create that person there, rather than
  sending the organiser to the People tab and back. Same control, harder host —
  the combobox already has a listbox, a create-a-person row and the
  `onlySelf`/`isAdmin`/archived rules to respect.

- **A calendar token is minted once and can never be revoked.** [LIB-187]
  Noticed 2026-09-09. `POST /calendar-token` writes 24 random bytes into
  `identities.ics_token` the first time somebody subscribes a calendar app and
  returns the same value forever; the feed route looks the identity up by it
  and serves the schedule as long as that identity still holds a role. No
  route nulls the column and nothing offers to, so a URL pasted into a shared
  team calendar keeps working indefinitely — and because the token sits on the
  identity rather than the event, one leaked link reads every event that
  person can see. Wants a *Reset my calendar link* action first (one route,
  one button); scoping the token per event is the larger fix. Hashing it at
  rest (D3 §5) protects a stolen backup and does nothing about a leaked URL.

- **Publishing a session: a link that works without the login page.** [LIB-133] A published
  session would be the app's first genuinely unauthenticated read — sharing one
  talk without sharing the event or handing over a role. No commit yet. Design
  is done and lives in `_planning/specs/not-implemented/2026-09-04-publishing-a-session.md`: the **snapshot**
  approach (decided 2026-09-02 — copy the session into a table nothing else joins
  to, and read only that, so nothing private can leak by omission), what must not
  travel (contributions, stars, agendas, authorship, and a speaker's full
  profile), and the open questions (who may publish, real revocation vs. hidden
  link, guessable URL vs. capability token, archived-event bounds). Moved down
  from High on 2026-09-04: worth doing, but nothing is blocked on it and it wants
  its questions answered before code.

- **Linked sessions: auto-detect matches instead of an always-on link.** [LIB-134] Today
  the session editor shows "Link matching sessions…" on every saved session,
  even when the actor has no other same-titled session — a click that dead-ends
  on "no matches". Detect matches up front (the `link-candidates` query already
  finds them) and only surface the affordance when there is something to link,
  ideally as a nudge ("You run 'Morning Yoga' on 3 other days — link them?").
  Deferred out of the first cut on 2026-09-03; the controls now live in the
  When-and-where group's **Series** field. Follow-ups from the same review:
  tz-aware time-of-day propagation, and `series_id` on export/import.

- **Filed in Linear, never written up here.** The issue holds the text for
  each; none has a spec.
  - **An API credential that is not a browser cookie.** [LIB-203]
  - **Open event: anyone with the bare `/e/:slug` link enters as a viewer, no
    password.** [LIB-200]
  - **Export and import pick their parts: every section of the document, both
    ways.** [LIB-201]

### Forms

_A group, so form work is not scattered through the priorities._

- **The same pass over every other form on the site.** [LIB-135] This is the first of
  them, not the only one — sessions, rooms, tracks, tags, formats, breaks and
  the event settings all have forms that have grown by addition. Worth doing
  as one considered sweep once the pattern above has been used in anger:
  what is a button and what is a field standing open, where the hint goes,
  what a form looks like at rest. Not yet specified — this is the placeholder
  that stops it being rediscovered from scratch.

- **Two judgement calls from 2026-09-02 that nobody has pushed back on yet.** [LIB-136, LIB-137]
  Both were made deliberately and flagged; neither is a bug, and either could
  reasonably be reversed once the screens have been used.

  - **A credited `viewer` may edit the session they are credited on.**
    `assertMayMutate` lost its role floor entirely, so being on the bill is the
    whole test. That is the literal reading of "a speaker owns their own
    session, whatever role they hold", and a viewer only gets there because an
    organiser explicitly credited them. If it should floor at attendee instead,
    it is one condition in `sessionRules.ts` — but note the reason the floor
    was removed: the speaker role is minted by a code somebody has to remember
    to send, so a floor of any kind is a floor most real speakers fall below.
  - **The session sheet still names the placement whatever the badge setting
    says.** `show_official_badge` governs the grid and the list only; the panel
    always shows `Official` or `non-official`. Deliberate — a detail view is
    where a reader goes to find out — but an organiser who switched the badge
    off may expect it off everywhere.

- **Goal: one database per event, and identity that lives inside the event.** [LIB-138]
  Stated 2026-09-02. Cross-event identity — one cookie is one person across
  the instance, `GET /me` lists roles in every event, a UID that is "the same
  at every event" — is judged a feature nobody needs, and it is the source of
  the three-table identity model (`identities` / `event_identities` /
  `roles` / `people`) that keeps confusing everyone. The target shape: a
  registry (`events`, `event_slugs`, passwords) and one SQLite file per
  event, where a **person is a row with an optional device token** —
  unclaimed means no token — and username, full name, role, stars and
  authorship all hang off that one row. Merge becomes trivial (everything
  keys on the person), device linking and speaker codes still work (adopt a
  person's token), export/import gets closer to "the file", backup is a
  copy, and a missed `event_id` in a query can no longer leak across events
  because there is no other event in the file.

  Not feasible while an event is live: it touches every server route
  (`ctx.db` becomes a per-request handle, 19 files; `req.identity` is used
  109 times), the migration runner, backup, clone, the cookie (one per
  event, `cid_<eventId>`, since the token must not follow a person between
  files), and the test helpers. A split script is straightforward — copy
  each event's rows into its file, drop the column — but it is the biggest
  change since the identity work and wants a quiet week and a tagged
  release before it. ARCHITECTURE §One database, many events records the
  opposite decision and must be rewritten when this is taken up.

  **Rule for everything built until then:** put nothing new on
  `identities` and nothing new that spans events. New facts about a human
  go on `people`, per event. The "everyone is a person" spec above is the
  first half of this goal — once `people` is the primary human record, the
  only instance-wide thing left is the token, and moving it is the split.

- **Put the last two popdowns on `usePopover`.** [LIB-139] `ProfileMenu` and
  `SpeakerCombobox` still position themselves and still carry their own
  outside-click/Escape effects. Neither can overhang today — one is `right-0
w-48`, the other `w-full` — so they are exempted by name in
  `tests/popoverOverflow.test.ts`, which also asserts the reason still holds.
  Moving them over would delete the last two copies of the dismiss effect and
  let that allowlist go away.

- **A track window cannot close a day.** [LIB-141] Noted 2026-09-01 when track hours
  landed. An override row is a window and a window must end after it starts, so
  "the workshops track does not run on the last day" cannot be said — the
  nearest thing is a one-minute window nobody can book, which is a trick rather
  than a statement. The fix is a `closed` flag on `track_windows` that the
  resolver reads before the times, plus a checkbox on the per-day row. Wait for
  someone to actually want it: a track that skips a day is often better said by
  not scheduling anything on it.

- **Strip the `Claude-Session:` links out of the git history.** [LIB-142] Every commit
  Claude Code made carries a `Claude-Session: https://claude.ai/code/session_…`
  trailer, added by the harness unless told otherwise. Audited 2026-08-31:
  **158 commits across all refs** — 140 of 169 on `main`, 141 of 170 on `dev` —
  spanning 2026-08-28 (`7692079`) to today, naming four distinct sessions. The
  string is in commit messages only: it appears in no tracked file and `git log
-S` finds it in no historical blob, so there is nothing to clean in the tree.

  Not urgent, and not a leak: fetching one of the URLs anonymously returns
  **403**, so the transcripts are not readable by anyone who is not signed in
  with access. What the links do expose is that the work was AI-assisted, the
  session ids and their timing — permanently, in a public repo. That is the
  reason to do it eventually, and the reason it gets more expensive with every
  clone and fork.

  Doing it means `git filter-branch --msg-filter` (no `git-filter-repo` here and
  no `pip3` to install it) over ~170 commits, then a force-push of `main`, `dev`
  **and both tags** (`v0.1.0`, `v0.2.0`). Before starting, decide two things:
  whether the `Co-Authored-By: Claude …` trailers go too (158 of those, 115 Opus
  5 / 44 Fable 5 — worth keeping, they are honest attribution), and how to
  coordinate with the `upstream` remote (`Valley-of-the-Commons/LibreSesh`) and
  anyone holding a clone, since every merged PR's SHAs become orphans. Work on
  a backup ref and show a before/after diff of a few commits before any push.

  New commits are already clean: `.claude/CLAUDE.md` §Git Conventions now
  forbids the trailer.

- **A track that closes at midnight reads as `18:00–00:00`.** [LIB-143] Found 2026-09-01
  by the cloud review, verified in the source. `fmtMinute`
  (`server/src/shared/trackHours.ts:35`) and its twin `fmtMin`
  (`web/src/lib/format.ts:20`) both take the hour as
  `Math.floor(minute / 60) % 24`, so 1440 folds back to `00:00` and
  `windowLabel` prints a window that appears to end before it starts.

  1440 is a real input, not a defensive edge case: the importer explicitly
  admits `"24:00"` as an end and says so in a comment (`importEvent.ts:56-61`),
  `minuteOfDaySchema` is `.max(1440)` (`validation.ts:94`), and the docs promote
  the spelling. Nothing between the request and the row clamps it. The wrong
  label then shows up in the calendar column detail, the `SessionModal` track
  picker (`SessionModal.tsx:302`), the AdminPage track rows, and — worst — the
  server's refusal to an attendee, which tells them the track "only takes
  sessions between 18:00–00:00" as the reason their session was rejected.

  Display only: `assertWithinTrackHours` compares raw minutes and rejects
  correctly. Fix is one guard in each helper — return `'24:00'` when the minute
  is 1440, before the `% 24` folds it — and the two helpers should keep matching
  each other, which is the reason to do them in the same commit rather than
  fixing whichever one is noticed first.

- **The People list cannot put somebody out of the event.** [LIB-144] Left undone
  deliberately in the identity work (2026-09-02, spec
  `2026-09-05-self-as-speaker-and-merge-ux.md` §What was built). The role control
  moves a person between viewer, attendee, speaker and organiser, and a row
  whose holder has no role reads `signed out` — but only a merge or the
  person's own logout can produce that state. So an organiser can hand a
  role back but cannot take one away entirely, and somebody admitted by
  mistake stays admitted until the event password changes.

  It is a `DELETE /people/:id/role` calling the `clearRole` that
  `/logout` already uses, plus a "Sign out of this event" item on the role
  select. What needs deciding first is what it means: the person keeps
  their username, their profile and everything they wrote, and can walk
  back in through the login page with the password they still know — so it is a
  nudge, not a ban, and the UI should not imply otherwise. Wait until an
  organiser actually asks.

## Low Priority / Ideas

- **The mark's plus on an open slot.** [LIB-252] Left out of the logo v3
  change on purpose. The round 3 logo sheet has the plus reach for the edges
  of an open slot on hover and focus (75% to full size, 160 ms), and on a
  claim run its crossbar out before the slot fills in sage over 320 ms. The
  plus is ink on light or off-white on ink, never red, never white on green,
  and always has a label beside it. New UI in `Calendar.tsx`, which has no
  plus today; where it applies is not decided. The X avatar and header, the
  poster and the GitHub social preview still carry the old mark and are
  outside the repository.

- **Decision · Measure the header row instead of guessing at it.** [LIB-194]
  Deferred on 2026-09-10, with the reasoning worth keeping. CSS cannot ask
  whether hiding something would prevent a wrap — no such query exists, and
  `@container` reports the container's size, not whether the content fits. We
  hit it shrinking the Now button to a bare dot while the search field had
  focus: the rule was unconditional, so on the narrowest screens the row
  wrapped anyway and the label had been given up for nothing. Fixed by making
  the field elastic instead, with `flex-wrap` left on as the safety valve, so
  nothing is blocked — file it for the row elasticity will not save. The
  options all measure and react rather than predict: a local hook (wrapped
  children have a different `offsetTop`, and `Rail.tsx` already observes a box
  and its children for the neighbouring problem), Blueprint's `OverflowList`,
  `rc-overflow`, or Every Layout's CSS-only `Switcher`. The bundle decides it —
  a third UI dependency for one row, against [LIB-140] already asking what
  Floating UI costs the first paint — so the local hook is almost certainly the
  answer, and this exists to make that a decision rather than a default. Worth
  deciding too: whether reacting to a wrap is right at all, since every control
  that hides itself to save space is one somebody then cannot find.

- **Show an organiser the old addresses an event still answers to.** [LIB-145] Renaming
  an event has existed since 2026-09-01, and every former slug goes on resolving, but
  nothing in the UI lists them — the only trail is the _renamed_ rows in the
  audit log. `formerSlugs` was written for this and then removed rather than
  left as dead code (`git show` the rename commit for the four lines). Worth it
  only if an organiser ever asks "which names are burned?"; the guarantee they
  actually care about — the old link still works — is already in the Slug
  field's hint.

- **A real series, and a root event other events inherit from.** [LIB-146] Deferred
  2026-08-31, deliberately and not for want of time. `repeat` expands to
  ordinary rows precisely because the event it was built for is one whose
  sessions _drift_ — the planned 14:00 becomes 14:20 on the day, and a series
  that asked "does moving Tuesday move all of them?" would be answering the
  wrong question every single time. So the shipped design is right for this
  event, and the two ideas below are right for a different one, where a
  programme is planned centrally and holds:
  - **A series.** A repeat that persists, so editing the rule re-times every
    day at once. Wants a `session_series` table, a decision about what an edit
    to one occurrence means (detach? fork the rule?), and the grid to say which
    sessions are governed rather than free — none of which is worth carrying
    for an event that overrides its own plan daily.
  - **Events inheriting from a root.** A recurring meetup or a multi-city
    conference where the rooms, tracks, tags and the shape of a day are
    declared once and each instance overrides what differs. Today the closest
    thing is `POST /events/:slug/clone`, which is a copy and forgets its
    parent. Inheritance is a different data model, not a bigger clone.

  Both wait for a version that has an event asking for them. Filing them here
  rather than building them keeps the current answer honest: repetition is an
  authoring convenience and it stops at the door.

- **A pitch on the stream carries the actor's own `interested`.** [LIB-254] `proposal.updated` after an interest click, an edit or a
  placement is built with `dtoFor(row, req.identity.id)`
  (`routes/proposals.ts`), so every listener is sent `interested: true` or
  `false` as the person who acted has it. No identity is named and the web
  client does not read these frames, so nothing is attributed; but a stream
  consumer would take the field for its own. Found by reading the code on
  2026-12-24, not measured on a stream. `myVotes` is already zeroed on these
  frames (`forRoom`); `interested` wants the same.

- **A one-line reset for the local database.** [LIB-148] Wiping a dev instance is
  currently three commands: stop the api, `rm -f data/app.db data/app.db-wal
data/app.db-shm`, restart and let boot reseed. Easy to get wrong in the
  direction that hurts — `rm data/app.db*` also takes the `app.db.backup-*`
  copies sitting in the same directory. Wants an `npm run db:reset` that names
  the three files explicitly and leaves `data/.cookie-secret` alone (deleting
  it signs every browser out, which is a different intent and should be its
  own flag). Noted 2026-08-31, prompted by fixture identities —
  `programme_team` and the five seeded attendees — showing up unexplained in
  the admin attendance list. Note the naming collision with the item below: if
  "seed" becomes "mock", this is `db:reset` either way, but its reseed step
  changes name.

- **Rename "seed" to "mock".** [LIB-149] Floated 2026-08-31. Worth knowing before
  starting that the word means three unrelated things in this tree, and only
  the first is a mock: the demo fixture generator (`scripts/seed.ts`,
  `server/src/seed.ts`, `npm run seed` / `seed:long`, the `SEED_*` env vars,
  `config.seedDemoEvent`, `demoSeed.test.ts`); the test helpers
  `seedEvent`/`seedRoom`/`seedTag`, which insert real rows through the real
  schema and are not mocks in any sense — `makeRoom` or `insertRoom` would be
  the honest rename there; and `identities.display_name`, described as "the
  seed a newcomer is offered", where the word means a starting value and
  should not be touched at all. So it is three decisions, not one
  find-and-replace: 222 identifier hits across the TypeScript alone, plus
  README, ARCHITECTURE, CHANGELOG and the SPEC.

- **The About panel's tag falls back with `??`, which only catches
  `undefined`.** [LIB-150] An empty `VITE_BUILD_TAG` prints blank rather than
  `unknown` (`About.tsx:28`); `||` fixes it. The commit line beside it was
  fixed when `HelpMenu` became `About`. Two characters.

- **Event dates and dated breaks still use the native date input.** [LIB-205]
  What is left of the date/time picker decision: the session form has its own
  time field and calendar, these two forms do not.

- **Print / PDF grid.** [LIB-151] Unconferences put the grid on a wall. A print
  stylesheet would cover most of it.

- **Self-hosting a single event without being a sysadmin.** [LIB-186] Floated
  2026-09-09 out of the "what if the host is not trusted" question. A shared
  instance cannot offer that guarantee, because the host serves the
  JavaScript and could serve a build that takes the key; encrypting content
  client-side protects a stolen backup, not the operator, and costs the
  server-side search, filters, mentions, calendar feed and the permission
  matrix as a real boundary. The honest answer is that the event runs its own
  instance, which makes this packaging rather than cryptography: one command
  to stand up, a generated and persisted `COOKIE_SECRET`, backup and restore
  a non-expert can perform, an upgrade that is not a terminal session, and
  docs for someone who has never used Docker. `deploy/` has all the pieces
  and none has been run end to end — that is the deploy-coverage item above,
  and it comes first.

- **Restore for rooms and tags.** [LIB-152] `/trash` covers sessions and contributions,
  which are the vandalism targets; rooms and tags soft-delete too but have no
  restore path.

---

# Out of scope

Deliberately not built, so nobody re-litigates them by accident. Checked
against the code on 2026-08-30:

- **Per-user accounts** and **WebSockets**. These two matter most: SSE and
  shared per-event passwords are load-bearing design choices, not placeholders.
  The identity model has grown a lot since — profiles, device linking, speaker
  codes — but every bit of it is deliberately account-free: a speaker code
  binds a phrase to a person, and never asks for an email or a password.
- **Email of any kind**, **image uploads**, and **multi-language**. Still true
  to the letter — there is no mail, upload or i18n anywhere in the tree.
- **Per-room QR codes** — a code on a door that opens that room's schedule.
  Still out. Note that the tree now _has_ a QR encoder, added 2026-09-01 for
  invite codes (CHANGELOG `[0.3.0]`, ARCHITECTURE §Invite QR codes), so
  what keeps this out is the decision and no longer the absence of the means.

## Voting: pitches yes, programme no

**Pitches are votable, and have been since the board shipped.** The
`proposal.vote` capability (`server/src/shared/capabilities.ts`) is granted to
every role by default, viewers included; `proposal_interest` stores it and the
board sorts by the count. Up/down votes were queued to replace that one-way
interest and were **dropped on 2026-08-31** — interest stays as it is.
Quadratic voting was asked for on 2026-12-23 and is built as a second mode an
event can choose (`events.pitch_voting`, `proposal_votes`), awaiting review
as R44 with its open choices under D12. The hot/new split is still queued,
under High Priority.

What stays out is voting on the **programme**: nobody votes a scheduled session
up or down. The board/programme line is the whole of the distinction, and it is
the only thing "no session voting" ever meant.

## Pulled in deliberately

Dark mode, iCal export and personal "my agenda" starring were on this list
originally (SPEC §12) and were pulled in on 2026-08-28. Pitch-board voting was
clarified as in-scope on 2026-08-29.
