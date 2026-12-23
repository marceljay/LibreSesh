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
handover checked against the code, with what it got wrong corrected and what
the first pull request built marked as built.

## The problem

Secondary text was 12px, its grey was too light to pass the accessibility
minimum, and the stylesheet asks for a font that no page loads.

- `text-xs` (12px) and `text-sm` (14px) appear about 440 times in 63 of the
  76 component and page files.
- Muted text was written as raw class pairs. `text-stone-500` is 4.39:1 on
  the page background and `text-stone-400` is 2.37:1; WCAG 2.2 AA asks 4.5:1.
- `--font-sans` names Inter and nothing loads it, so each device shows its
  own system font.

## What to aim for

- **Nothing breaks (firm).** No overlaps, no newly cut-off text, no new
  sideways scroll, and sessions still line up with their times.
- **Contrast (standard).** At least 4.5:1 for text and 3:1 for icons, in both
  themes.
- **Text size (aim).** 14px or more, and 16px for anything read in order to
  act. WCAG sets no minimum. Dense displays may stay smaller.
- **Tap area (aim).** 44px tall for buttons and standalone links where there
  is room. The WCAG AA minimum is 24px.
- **Yellow (aim).** Only for "now".

## Step 0: hold the dense displays — built

A dense display is one where text sits in a fixed or shared space. Its
outermost element carries `data-dense="<name>"`, and one rule in
`web/src/index.css` pins `--text-xs` and `--text-sm` inside it to 12px and
14px. Colour changes still apply inside.

Held today:

| Name | Where | Why it is dense |
| --- | --- | --- |
| `calendar` | `Calendar.tsx` | Blocks placed at 1.6px per minute, 18 and 22px minimum heights |
| `schedule-header` | `SchedulePage.tsx` | A row tuned to 34px, and a fold that depends on its height |
| `event-bar` | `EventBar.tsx` | The event name and username truncate on a phone |
| `board-preview` | `BoardPreview.tsx` | A drawing of the board at a fixed size |
| `people` | `AdminPeople.tsx` | Columns of fixed width |
| `permissions`, `relays` | `AdminPermissions.tsx`, `AdminNostr.tsx` | Tables |
| `rooms`, `breaks`, `tracks` | `AdminRooms.tsx`, `AdminBreaks.tsx`, `AdminProgramme.tsx` | A name, facts and an Edit button share one row |

The last five were added after screenshots of step 1 showed break names cut
to one letter and Edit buttons wrapping under room rows at 390px.

Dialogs are drawn in a portal and take the larger sizes. Menus opened from
the schedule header (filter, new session, view, day picker, search results)
are drawn inside it and are held with it.

## Step 1: raise the text size and darken the grey — built

- **1a.** `@theme` sets `--text-xs` to 14px and `--text-sm` to 16px.
  Twenty-six hard-coded sizes of 10 to 11px moved to `text-xs`. Left alone:
  the count badges in the filter and notification buttons, the keyboard hint
  in search, the grid's axis label, and the People table's headings and
  pills.
- **1b.** `--muted-foreground` is stone-600 in the light theme (7.0:1 on the
  page, 7.6:1 on a card). Dark keeps stone-400.
- **1c.** Every `text-stone-500 dark:text-stone-400` and
  `text-stone-400 dark:text-stone-500`, adjacent or split across one class
  list, reads `text-muted-foreground`: 279 uses, up from 4. The class and
  the `@theme inline` mapping already existed; the handover's step to add
  them was not needed.
- Session cards in the list view let the title run to two lines and the line
  under it wrap, because 16px on one line cut what 14px had room for.

## Step 2: ship a font — waits for D11

The candidates are Atkinson Hyperlegible Next and Inter, both as Fontsource
variable packages, both OFL-1.1. Atkinson keeps capital I, small l and 1
apart, covers Latin only, and has a slashed zero.

Built so far: both packages are dev dependencies, and the dev bar has a font
switch (as shipped, Atkinson, Inter, system) that loads the chosen one on the
real pages. A production build carries no font file.

To ship one: move its package to `dependencies`, import its `wght.css` in
`main.tsx`, put it first in `--font-sans`, and compare the held displays
again, because a font changes how wide text runs.

## Step 3: components the tokens do not reach

| Component | Was | Now |
| --- | --- | --- |
| Section headings on the event list | 12px spaced capitals, grey | 18px, page ink — built |
| "Event passwords" on Create an event | A paragraph, 12px capitals | An `h2` at 18px — built |
| Event names in the event list | One line, cut | Up to two lines at 18px — built |
| "All events", "I have a speaker code", "I'm already here on another device" | 16px tall | 44px tall — built |
| Import, New event, Archived | 30 to 34px tall | 44px tall — built |
| Empty star | 1.49:1 light, 2.29:1 dark | The muted grey — built |
| Theme switch | Three buttons of 27 × 24px | D11.2 |
| Role buttons on a demo entry page | Disabled at 2.1:1 until a name is typed | D11.3 |
| Filled star | Amber, 2.13:1 in light | D11.4 |

## Step 4: labels that mean one thing

- **Yellow.** Not applied. The "sample data" and "Demo event" pills are
  amber-100, not the highlight yellow, and a comment in `EventListPage.tsx`
  records amber as the one mark for "this is a demo". The handover read the
  two colours as one from the rendered page.
- **"Live events".** D11.5. In the code it means "not a demo, not archived",
  and archiving is the organiser's act.
- **Event name on the entry page.** D11.6. `Login.tsx` shows the address
  name only when it has no event name, so showing the real one means the
  server gives it out before sign-in.

## Step 5: release the dense displays one at a time — not started

For each display, remove `data-dense` locally and test with the longest
title, the shortest slot, the most rooms and overlapping sessions, at 390,
768 and 1280px and at 200% zoom.

| What you see | Next move |
| --- | --- |
| Everything fits and nothing new is hidden | Keep the larger text, remove the attribute |
| A few spots are tight | Adjust padding, row height or wrapping in the same commit |
| Titles cut, columns collide, sessions off their times | Put it back; redesign the layout first, raise the text in a later commit |

The calendar grid is expected to be the third case. Leaving a grid at 12px
is a fine outcome if its contrast passes.

## How it is checked

`_planning/tools/readability-shots.ts` drives the built app through headless
Chromium as an organiser on 19 pages, at 390, 768 and 1280px, in both themes
(114 screenshots), and records for each: text under 4.5:1 or under the size
floor (14px, or 12px inside `data-dense`), sideways scroll, the box of every
`data-dense` element, and tap-target heights.
`readability-compare.ts` prints two runs side by side.

Result of the first pull request, baseline being the commit that only adds
the markers:

- Flagged text: 3,863 items before, 523 after.
- Held displays: 156 boxes compared, all identical in size.
- Sideways scroll: none gained. The Permissions tab already scrolled
  sideways at 390px and still does.

What the 523 are:

- 330: the Permissions table, drawn at half opacity while locked.
- 48: primary buttons in their disabled state.
- 36: the role buttons on the entry page (D11.3).
- 56: hard-coded sizes left alone on purpose (see 1a).
- 24: the counts inside the People filter chips, at 2.78:1. A real miss.
- 29: room-card titles in the grid, which the script reads as 1:1 because it
  cannot parse the card's tinted background. In the screenshots they are
  near-black on a pastel.

## Not measured

- Any real device, and any browser but headless Chromium.
- 200% browser zoom.
- A screen reader, keyboard order and focus rings.
- Text over images, hover states and menus that have to be opened.
- How either candidate font changes the width of text in the held displays.
