# Using an event

Role capabilities, the filter bar, breaks, and sessions that hold the
floor. Identity and passwords: [identity.md](identity.md).

## Roles

The password typed at the login page is the role. **Speaker** is a personal
phrase, not a shared password.

**Most of what a role may do is per-event policy**, set from Manage Event →
Permissions. These ticks are the defaults, not the rules — an organiser can
move any of them, except the organiser column, which is locked on so that
an event nobody can moderate cannot be created by accident.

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

The rest is structural and not configurable, because it is how an event is
administered at all:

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

A person listed as a speaker on a session may rewrite it whatever role they
signed in with; the speaker role is not what grants it. Moving the session, or
deleting it, stays with whoever may do that anyway.

Viewing an event requires the viewer password — schedules are never
public. Display names are unique within an event, so nobody can take an
organiser's.

## Adding a session from the grid

On the calendar grid, with rooms as the columns, a session can be drawn where
it should go: press on an empty slot and pull down to the length you want. The
form opens with that room, start time and length filled in, and all three can
still be changed. On a touch screen, tap the slot and then tap the outline
that appears.

The cursor turns into a crosshair only over a slot you may book. For an
attendee or a speaker that is a room their role may book, inside the hours the
room gives that role, at a time nothing else is in that room, and not while a
session everyone should be at is running; the pull stops at the next session
in the room and at the end of the room's hours. An organiser may draw
anywhere. The
**+ Session** button in the header adds a session without the grid, and is the
way to do it from the keyboard or in the track view.

## Filtering

The **Filter** button beside the search box narrows the grid: free text,
"now / next", your starred agenda, and a chip per room, track and tag.

Tracks include an **Unassigned** chip — the sessions nobody has put on a
strand yet, which is the pile an organiser goes looking for while a
programme is still being built, and which appears only while some session
has no track.

Chips of the same kind are an *or*: two rooms means either room. Every
filter lives in the query string, so a narrowed view is a link that opens
the same way for whoever you send it to.

## Breaks

An official session can be marked a *break* — lunch, dinner, coffee. It
leaves the room columns and is drawn greyed out across the whole schedule,
so nobody puts a session over it by accident. It blocks nothing: running a
session through lunch is allowed, and a break never counts as
double-booking the room it names. The room still records where it is. A
conference dinner can be both a break and something everyone should be at.

## Holding the floor

An organiser can mark an official session *everyone should be at this* — a
keynote, a closing plenary. While it runs, attendees and speakers cannot add
a session anywhere in the event, not even in a room they may book, and the
schedule shades the hour.

It is per session rather than a switch on the event, because most of what
an official session is at a real unconference is registration, coffee and a
track that runs all afternoon: a rule keyed on "an official session is
happening" would close the grid for the whole event.

Organisers can still place sessions against it, and the grid badges those as
**competing**. Sessions booked before the mark went on stay exactly where they
are, badged the same way.

## Sessions at the same time on a track

A track takes one session at a time unless an organiser allows more: Manage
Event → Programme → Edit on the track, **Sessions may run at the same time**.
While it is off, attendees and speakers cannot add a session that overlaps
another on the same track, even in a different room, and the session form names
the one in the way. Organisers still can, and the grid badges the pair as a
**clash**. Drafts do not count, and neither do sessions without a track.

Turning it off moves nothing: sessions that already overlap stay where they
are.

## A room's page

On the calendar grid, pressing a room's name opens the room's own page: where
it is, how many it seats, who may book it, and every session in it, day by
day. A track's name opens the same kind of page.

## Who may book a room

Each room has two switches, set by an organiser in Manage Event → Programme:
one for attendees and one for speakers. They are independent, so a room can
be the speakers' and not the attendees', or the other way round. With both off
only organisers place sessions there.

A switch that is on can be narrowed to certain hours: *attendees, 14:00–18:00*.
One day can keep different hours from the rest, and that day's hours replace
the usual ones rather than narrowing them. The two roles keep separate hours.
A booking has to fit inside them from start to end; organisers are held to
none. The ⓘ on a room's column says who may book it on the day in view, and
the room list in the session form shows your hours beside each room.

This is on top of the *Create sessions* permission above: a role that may not
create sessions at this event books no room, whatever the room says.

Narrowing a room's hours leaves the sessions already in it where they are, and
their owners can still edit them. Moving one is a new booking and is held to
the hours.