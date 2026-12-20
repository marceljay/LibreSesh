-- Links that let one person create one event (D9).
--
-- Until now the only way to let somebody else create an event was to give
-- them the instance password, and that password also opens the whole-database
-- backup: the holder picks the passphrase, so sharing it was sharing a
-- readable copy of every event on the instance. An invite carries the one
-- right that was meant to be delegated — create a single event — and nothing
-- else.
--
-- `token_hash` is the SHA-256 of a 256-bit random token. The token itself is
-- shown once, when the invite is made, and is never stored: this table is in
-- every backup, and an unused invite read out of a leaked one must not be
-- usable. A plain hash is enough because the token is random, not chosen.
--
-- `slug` is optional. Set, the invite creates that event and no other, so a
-- host who has agreed an address with somebody cannot be surprised by a
-- different one.
--
-- An invite is open while `used_at` and `revoked_at` are both NULL and
-- `expires_at` is in the future. `used_event_id` is not a foreign key with a
-- cascade on purpose: the row is the record of who was let in, and it should
-- outlive the event it made.
CREATE TABLE event_invites (
  id            INTEGER PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,
  note          TEXT,
  slug          TEXT,
  created_at    TEXT NOT NULL,
  created_by    INTEGER,
  expires_at    TEXT NOT NULL,
  used_at       TEXT,
  used_event_id INTEGER,
  revoked_at    TEXT
);
