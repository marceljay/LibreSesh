-- Room booking per role, with hours (D10).
--
-- A room had one switch, `open_booking`: on, and anyone whose role may create
-- sessions could book it at any hour; off, and only organisers could. That
-- could not say "speakers may book the workshop rooms, attendees only the
-- unconference room", nor "attendees may book this room after lunch".
--
-- The switch becomes one per role. `book_user` is the old column under the
-- name of the role it now speaks for (`user` is the attendee role, as in
-- `roles.role`); `book_speaker` is new and starts as a copy of it, so a room
-- that was open stays open to both and a closed room stays closed to both.
-- No event's behaviour changes until an organiser moves a switch.
--
-- With both off only organisers can book the room, which is what a room not
-- open for booking has always been.
ALTER TABLE rooms RENAME COLUMN open_booking TO book_user;
ALTER TABLE rooms ADD COLUMN book_speaker INTEGER NOT NULL DEFAULT 0;
UPDATE rooms SET book_speaker = book_user;

-- The hours a role may book the room between: local minutes since midnight in
-- the event's timezone, the same shape and for the same reason as a track's
-- (migration 005). Both NULL means any hour; the pair is written together and
-- never half-set. They mean nothing while the role's switch is off, and are
-- cleared when it goes off.
ALTER TABLE rooms ADD COLUMN user_start_min INTEGER;      -- NULL = no limit
ALTER TABLE rooms ADD COLUMN user_end_min INTEGER;        -- exclusive; 1440 = midnight
ALTER TABLE rooms ADD COLUMN speaker_start_min INTEGER;
ALTER TABLE rooms ADD COLUMN speaker_end_min INTEGER;

-- One day saying something different for one role: "attendees may book this
-- room 14:00–18:00, except on the Saturday, when they have the whole day". As
-- with `track_windows`, a row replaces the role's own hours for that date
-- rather than narrowing them, and there is no soft delete.
CREATE TABLE room_windows (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  role TEXT NOT NULL CHECK (role IN ('user', 'speaker')),
  date TEXT NOT NULL,                             -- 'YYYY-MM-DD', one day only
  start_min INTEGER NOT NULL,                     -- local minutes since midnight
  end_min INTEGER NOT NULL,                       -- exclusive
  created_at TEXT NOT NULL
);

-- A date says one thing per room and role, so resolution needs no tiebreak.
CREATE UNIQUE INDEX room_windows_room_role_date ON room_windows (room_id, role, date);
