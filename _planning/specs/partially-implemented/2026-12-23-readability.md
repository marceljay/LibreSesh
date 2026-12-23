---
title: Readability
kind: spec
status: active
implemented: partial
implemented_set_by: agent
implemented_set: 2026-12-23
written: 2026-12-23
updated: 2026-12-23
decisions:
  - id: D11
    state: open
    where: STATUS.md, Decisions I need from you (LIB-250)
linear:
  - id: LIB-249
    state: In Progress
  - id: LIB-250
    state: Backlog
  - id: LIB-251
    state: Backlog
linear_checked: 2026-12-23
---

# Readability

**Written 2026-12-23** from a handover document that measured five public
pages of libresesh.space without reading the source. This spec is that
handover checked against the code. The grey is built. The text sizes were
built once, rejected, and are to be redone as described below.

## The problem

Secondary text is 12px, its grey was too light to pass the accessibility
minimum, and the stylesheet asks for a font that no page loads.

- `text-xs` (12px) and `text-sm` (14px) appear about 440 times in 63 of the
  76 component and page files.
- Muted text was written as raw class pairs. `text-stone-500` is 4.39:1 on
  the page background and `text-stone-400` is 2.37:1; WCAG 2.2 AA asks 4.5:1.
- In the standard design `--font-sans` names Inter and nothing loads it, so
  each device shows its own system font. The "friendly" design loads Lexend
  and Grandstander and is not part of this.

## What to aim for

- **Nothing breaks (firm).** No overlaps, no newly cut-off text, no new
  sideways scroll, and sessions still line up with their times.
- **One scale (firm).** Neighbouring areas of a page use the same text
  sizes. Added after the first attempt; see below.
- **Contrast (standard).** At least 4.5:1 for text and 3:1 for icons, in both
  themes.
- **Text size (aim).** 14px or more, and 16px for anything read in order to
  act. WCAG sets no minimum.
- **Tap area (aim).** 44px tall for buttons and standalone links where there
  is room. The WCAG AA minimum is 24px.
- **Yellow (aim).** Only for "now".

## Grey — built

- `--muted-foreground` is stone-600 in the light theme (7.0:1 on the page,
  7.6:1 on a card). Dark keeps stone-400.
- Every `text-stone-500 dark:text-stone-400` and
  `text-stone-400 dark:text-stone-500`, adjacent or split across one class
  list, reads `text-muted-foreground`. The class and the `@theme inline`
  mapping already existed; the handover's step to add them was not needed.
- The empty star on the sample board uses the same grey.

No size, spacing or layout changed with it.

## Text sizes — first attempt rejected

Pull request #158 (closed, branch `feat/readability`) raised `--text-xs` to
14px and `--text-sm` to 16px, and held ten "dense displays" at the old sizes
with a `data-dense` attribute: the calendar grid, the schedule header, the
event bar, the sample board, the People table, the Permissions and relay
tables, and the room, break and track rows.

Why it was rejected:

- **Two scales side by side.** A held area at 12px sat next to ordinary
  content at 14 and 16px, and the page read as uneven.
- **The hold ignored the screen.** It was tied to the component, so an area
  stayed small on a wide screen with room to spare.
- **Half the holds were patches.** Five of the ten were added because the
  larger text broke a layout (break names cut to one letter, Edit buttons
  wrapping under room rows at 390px), and the layout was not fixed.
- **The check did not look for it.** The measurement counted text under a
  size floor and never compared neighbouring areas.

## Text sizes — how to redo them

- One scale everywhere. No per-component hold.
- Each layout the larger text breaks is fixed in the same change: the
  People table's fixed columns, the room, break and track rows, the event
  bar, the schedule header (a row tuned to 34px, and a fold that depends on
  its height).
- An exception is made by available width, not by component. The only
  expected one is the calendar grid on a phone, where blocks are placed at
  1.6px per minute with 18 and 22px minimum heights. Whether 14px fits the
  grid at any width is not verified.
- Session cards in the list view need the title on up to two lines and the
  line under it wrapping; 16px on one line cut what 14px had room for.
- Twenty-six hard-coded sizes of 10 to 11px should move to the scale.
- Known side effects from the first attempt, to design for: the two buttons
  under the landing-page headline stacked at 1280px, field labels and hints
  on Create an event came out close in size, and the Manage tab bar wrapped
  to three lines at 390px.

## Font — waits for D11

This is the standard design's font. The candidates are Atkinson Hyperlegible Next and Inter, both as Fontsource
variable packages, both OFL-1.1. Atkinson keeps capital I, small l and 1
apart, covers Latin only, and has a slashed zero.

To ship one: add its package to `dependencies`, import its `wght.css` in
`main.tsx`, put it first in `--font-sans`, and compare the layouts again,
because a font changes how wide text runs. The closed branch
`feat/readability` has a dev bar switch that loads either one on the real
pages.

## Components the tokens do not reach — not built

| Component | Today | Proposed |
| --- | --- | --- |
| Section headings on the event list | 12px spaced capitals, grey | 18px, page ink |
| "Event passwords" on Create an event | A paragraph, 12px capitals | An `h2` at 18px |
| Event names in the event list | One line, cut | Up to two lines at 18px |
| "All events", "I have a speaker code", "I'm already here on another device" | 16px tall | 44px tall |
| Import, New event, Archived | 30 to 34px tall | 44px tall |
| Empty star in the grid | 1.49:1 light, 2.29:1 dark | The muted grey |
| Theme switch | Three buttons of 27 × 24px | D11.2 |
| Role buttons on a demo entry page | Disabled at 2.1:1 until a name is typed | D11.3 |
| Filled star | Amber, 2.13:1 in light | D11.4 |

The first six were built on the closed branch (commit `71613ba`) and can be
taken from there.

## Labels that mean one thing

- **Yellow.** Not applied. The "sample data" and "Demo event" pills are
  amber-100, not the highlight yellow, and a comment in `EventListPage.tsx`
  records amber as the one mark for "this is a demo". The handover read the
  two colours as one from the rendered page.
- **"Live events".** D11.5. In the code it means "not a demo, not archived",
  and archiving is the organiser's act.
- **Event name on the entry page.** D11.6. `Login.tsx` shows the address
  name only when it has no event name, so showing the real one means the
  server gives it out before sign-in.

## How it is checked

`_planning/tools/readability-shots.ts` drives the built app through headless
Chromium as an organiser on 19 pages, at 390, 768 and 1280px, in both themes
(114 screenshots), and records for each: text under 4.5:1 or under 14px,
sideways scroll and tap-target heights. `readability-compare.ts` prints two
runs side by side.

Limits of the tool:

- It cannot read a tinted background, so it reports room-card titles in the
  grid as 1:1 when they are near-black on a pastel.
- It does not compare the text sizes of neighbouring areas. A redo of the
  sizes needs that check added.
- It still knows the `data-dense` attribute (a 12px floor inside, and the
  box of each marked element). Nothing in the app carries it now.

Result for the grey, `dev` against `fix/muted-text-contrast`, 114
screenshots each:

- Text under 4.5:1: 1,423 items before, 467 after.
- Text under 14px: unchanged, as intended.
- No page changed height. The Permissions tab scrolled sideways at 390px
  before and still does; nothing else does.

What the 467 are, by page: 336 in the Permissions table, which is drawn at
half opacity while locked; 36 role buttons on the entry page, disabled until
a name is typed (D11.3); 29 room-card titles in the grid, the false reading
described above; 18 counts in the People filter chips at 2.78:1, a real
miss; and 48 on the Programme, Settings and Publish tabs, not broken down
in this run.

## Not measured

- Any real device, and any browser but headless Chromium.
- 200% browser zoom.
- A screen reader, keyboard order and focus rings.
- Text over images, hover states and menus that have to be opened.
- How either candidate font changes the width of text.
