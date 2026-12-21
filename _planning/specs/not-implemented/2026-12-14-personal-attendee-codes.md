---
title: Personal attendee codes, and an event where the attendee role is by code only
kind: spec
status: draft
implemented: no
implemented_set_by: agent
implemented_set: 2026-12-18
written: 2026-12-14
updated: 2026-12-14
decisions: []
linear:
  - id: LIB-242
    state: Backlog
linear_checked: 2026-12-18
---
# Personal attendee codes, and an event where the attendee role is by code only

**Written 2026-12-14** from a conversation about ticketed events: a buyer
should get one link, QR code or phrase from a ticket portal, use it on every
device they own, and be the same person on each, without an email address.
Status: draft. Nothing here is built. The requirements Marcel stated are
marked **Required**; everything else is a proposal to accept or change.

## The problem

The event password grants a role and no identity. Every device that enters
with it becomes a new person, so one attendee with a phone and a laptop is
two profiles. That is the source of most merge requests, and the merge itself
has known gaps (`2026-09-09-account-recovery-merge-and-link.md`). The password is also
one secret for the whole event: it cannot be issued per ticket, and it cannot
be taken back from one person.

## What exists today

The speaker code already does what is wanted, for one role.

- `link_codes` holds it: `person_id` set, `code_hash`, `expires_at` (always
  `NULL` for a speaker code), `used_at` as a last-used stamp.
- `mintSpeakerCode` (`server/src/deviceLink.ts`) does the identity work at
  mint time: it attaches an identity to the person if there is none, raises
  that identity to `speaker` in the event, and claims the name.
- `redeemLinkCode` swaps the redeeming device's cookie to that identity. It
  already refuses a row whose `expires_at` has passed, so expiry needs no new
  check on redemption.
- The link is `/e/:slug#c=<phrase>` and has a QR. Only the hash is stored, so
  a phrase is shown once, at mint, and can never be shown again.
- Minting is one profile at a time, by an organiser, in a browser.

## The feature

### 1. A personal code carries a role

The speaker code becomes a **personal code**: the same row, link and QR, with
the role it grants chosen at mint. `attendee` is the default; `speaker` is
what exists today. An organiser code is not offered: the organiser role stays
behind the organiser password.

Minting an attendee code does what minting a speaker code does, with `user`
in place of `speaker`: the identity is attached and the role granted when the
code is made, never downgraded, so redemption stays the plain adoption it is
now.

**How one code is the same person on every device.** The code encodes
nothing. It is a random phrase, and the server keeps its hash beside the id
of an identity that was created when the code was minted, before anyone
used it. That identity exists without a username until its holder picks one.

- First device: the link is opened, the phrase is sent, the server finds the
  row by its hash and sets that device's cookie to the identity. The person
  is asked for a username if the identity has none.
- Second device, a week later, from the same email: the same phrase finds
  the same row and sets the same identity. The username, stars and sessions
  are already there, and nothing is asked.

So the email holds a pointer to an identity, not the identity itself, and
the organiser can revoke or expire the pointer without touching the person.

### 2. An event can make the attendee role code-only

A per-event setting, off by default: **Attendees enter with a personal code
only.** While it is on:

- the attendee password and the attendee invite QR stop granting the role.
  `POST /auth` with the attendee password answers with a refusal that names
  the reason, so the login page can say "this event admits attendees by
  personal code" and offer the code box;
- the viewer password and the viewer invite QR keep working, so the event
  can be public to read and ticketed to take part;
- the organiser password keeps working.

### 3. Codes can expire, and an organiser can restore one

**Required:** code expiry can be set when the event is created, and an
organiser can restore an expired code.

**The setting.** One rule per event, chosen on the New event form, carried in
the import document, and editable afterwards in Manage Event → Settings:

| Rule | A code stops admitting new devices |
| --- | --- |
| Never (default) | only when revoked |
| A number of days after it is made | that many days after minting |
| On a date | at that date, whenever it was made |

The two timed rules serve different events. *Days after it is made* is the
answer to a link left in a mailbox. *On a date* is the answer for tickets: a
ticket bought in October for a December event must not die in November, and
the day after the event ends is the natural date to offer.

The rule is applied at mint: it fills `expires_at` on the new row. Changing
the rule later changes codes minted from then on and leaves existing rows
alone; a note beside the field says so.

**What expiry does and does not do.** An expired code is refused on
redemption with its own message, "this code expired on <date>; ask an
organiser to restore it", distinct from the message for a wrong or revoked
code. It does not sign out devices that already redeemed it. That is the
same limit revoking has today, and per-device sign-in (D4) is what lifts it.

**Restore.** An expired code is kept, not deleted. On the person's profile an
organiser sees the code's state (active until a date, expired on a date,
never used) and, for an expired one, **Restore**. Restoring keeps the same
code: the link, QR or phrase the person already holds works again, and
nothing has to be sent a second time. That matters because the phrase cannot
be shown again; a restore that issued a new code would mean re-sending every
ticket. Restore sets a new `expires_at`, offered as the event's rule applied
from today, a date the organiser picks, or never. It is audited as its own
action.

Regenerate stays what it is: a new code, the old one dead for good. Revoke
stays a delete. Restore applies to an expired code only.

**A lost code.** An organiser cannot show a person the code they were sent,
because only its hash is kept. What the organiser can do, from that person's
profile, is **Regenerate**: a new code, link and QR shown once on the
organiser's screen, to hand over directly. The old code stops working; the
devices the person is already signed in on are not affected. A person who
has redeemed is found by username; one who has not is found by the ticket
number the portal holds (§4). The ticket portal usually still shows the
original link on the buyer's order page, which is the first place to send
them.

### 4. Codes are minted in batches

Decided 2026-12-14. A batch is minted unnamed, since a ticket portal does not
know names in advance: each code gets its identity and role at mint and a
person row that stays off the roster until the code is first redeemed. The
first redemption asks for a username; later ones land on that person.

An organiser mints a batch of any size, and can mint another at any time: a
hundred now, a hundred more when the first run of tickets sells out. Batches
are independent. A new batch does not touch the codes of an earlier one.

- **The export is the response to the mint, and it is given once**, as CSV
  or JSON. No QR images are exported: the portal draws the QR from the
  link, as it does for its own tickets. One row per
  code: batch label, a running ticket number, the phrase, the full link.
  Only hashes are stored, so the file cannot be downloaded again. A lost file
  is answered by revoking that batch's unused codes and minting a new batch.
  The download says that the file holds live credentials.
- **A batch has a label and a date**, so the People tab can say "Batch 2,
  minted 3 November: 100 codes, 61 used". The ticket number runs on across
  batches (1 to 100, then 101 to 200), so a number names one code for the
  whole event. The portal keeps the buyer; the number is how an organiser
  finds that buyer's code here.
- **Revoke unused**, per batch: deletes the codes nobody has redeemed and
  leaves redeemed ones alone. This is the clean-up for unsold tickets.
- A batch takes its expiry from the event's rule at the time it is minted.

## Data model

One migration. Nothing goes on `identities` (the rule from LIB-138).

- `link_codes.role TEXT`: the role the code was minted to grant. Existing
  speaker codes are back-filled with `speaker`.
- `events.attendee_by_code_only INTEGER NOT NULL DEFAULT 0`.
- `events.code_expiry_rule TEXT NOT NULL DEFAULT 'never'`, with
  `events.code_expiry_days INTEGER` and `events.code_expiry_at TEXT` for the
  two timed rules.

- `link_codes.batch TEXT` and `link_codes.ticket_no INTEGER`, both `NULL` for
  a code minted for one named person.

`expires_at` and `used_at` on `link_codes` are used as they are.

## Routes

- `POST /people/:id/speaker-code` becomes `POST /people/:id/code` with a
  `role` in the body; the old path stays as an alias that sends `speaker`, so
  nothing written against `/api.md` breaks.
- `POST /people/:id/code/restore`, organisers, body `{ expiresAt | never }`.
- `DELETE /people/:id/code` revokes, as now.
- `POST /events` and `PATCH /events/:slug` accept the two settings.
- `/openapi.json`, `/api.md` and `/agents.md` are regenerated and updated in
  the same change.

## Security

`SECURITY.md` §Codes and links changes in the same commit as the code, as
`CLAUDE.md` requires: the speaker code row becomes the personal code row,
with its role, its lifetime and the restore action, and the event password
row says when the attendee password grants nothing.

Two things the threat model should state:

- A restored code is the same secret that expired. If it expired because it
  leaked, the organiser should regenerate, not restore. The Restore dialog
  says this in one line.
- A code-only event moves the attendee secret from one shared password to
  many personal codes at about 37 bits each. The `auth` rate limit and the
  per-event closure from D3 already meter redemption attempts.

## Decided 2026-12-14

1. **Batches are unnamed.** See §4.
2. **Export is CSV or JSON, links only.** No QR image export. Minting on
   purchase needs an API credential (LIB-203) and is its own item.
3. **Expiry covers speaker codes too.** One mechanism. Speaker codes that
   exist today keep `expires_at NULL`.
4. **A lost code is answered by Regenerate.** Codes stay hashed; the
   original is never shown again.
5. **A code is multi-use, with a device limit later.** The limit is two or
   three devices per code by default. It is not built here: counting the
   devices a code let in needs the `devices` table of D4 (LIB-103), and a
   bare redemption counter would use up a slot each time a browser clears
   its cookies. The limit is added to D4's scope. This also answers D5
   (LIB-102) as multi-use, pending confirmation there.

## Deferred past the first version

- **The count of attendees without a code.** Switching the setting on for a
  running event is allowed, and people who already entered by the attendee
  password keep the role, which costs nothing to build. The Settings page
  does not yet say how many they are.
- **Restore for many codes at once.** Restore works one person at a time.
  If an event is postponed after its codes have expired, an organiser
  would restore each one by hand; a single action for the whole event can
  follow if that proves to happen.

## Not in this spec

- Signing out the devices a code let in. That is D4 (LIB-103).
- An API credential for a ticket portal (LIB-203).
- Email of any kind. The code is handed over outside the app, as now.
- An open event with no viewer password at all (LIB-200). It fits beside
  this setting and is decided separately.

## Build order

Each step is one commit with its tests.

1. Migration, and the role on a code: mint an attendee code from the
   profile page; the speaker path unchanged.
2. The expiry rule: the event setting, `expires_at` filled at mint, the
   expired message on the login page.
3. Restore: the route, the profile page state and action, the audit row.
4. The code-only setting: the `POST /auth` refusal and the login page.
5. Batch mint and the CSV or JSON export.
