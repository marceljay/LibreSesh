-- A discussion under each pitch, and the switch that turns discussions off.
--
-- A pitch could be read and it could be given interest, and that was all the
-- board allowed. The questions a pitch raises before it has a slot — "would
-- this work as a workshop?", "can we merge this with mine?" — had nowhere to
-- go: contributions hang off a session, and a pitch is not one until an
-- organiser places it.
--
-- A table of its own rather than `contributions` with a second parent column:
-- a contribution has a kind (note, link, question) and a URL, belongs to a
-- session and goes to the bin with it. A comment on a pitch is one line of
-- talk with none of those. Two nullable parents on one table would make every
-- query that reads either ask which one it has.
--
-- `hidden` is an organiser's moderation, as on contributions. `deleted_at` is
-- the author taking their words back; the board holds no bin, so nothing
-- restores it.
CREATE TABLE proposal_comments (
  id INTEGER PRIMARY KEY,
  proposal_id INTEGER NOT NULL REFERENCES proposals(id),
  body TEXT NOT NULL,                           -- 1..2000 chars
  created_by INTEGER NOT NULL REFERENCES identities(id),
  created_at TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT
);
CREATE INDEX idx_proposal_comments_proposal ON proposal_comments(proposal_id);

-- On by default: an event that runs a pitch board gets the discussion with
-- it. Off is a hide, like `pitches_enabled` — the comments stay stored, and
-- turning it back on brings them back.
ALTER TABLE events ADD COLUMN pitch_discussions_enabled INTEGER NOT NULL DEFAULT 1;
