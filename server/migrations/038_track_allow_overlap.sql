-- Whether a track may run two sessions at once.
--
-- A room refuses a second session in a taken slot, but a track said nothing:
-- two sessions on one strand could be booked for the same hour in different
-- rooms, and nobody had chosen that. It is now the organiser's to say, per
-- track, and a new track says no until told otherwise.
--
-- A track that already runs sessions side by side is evidently one where that
-- is meant, so it keeps being allowed to. Everywhere else the rule only
-- applies to what is placed next; no session is moved.
ALTER TABLE tracks ADD COLUMN allow_overlap INTEGER NOT NULL DEFAULT 0;

UPDATE tracks SET allow_overlap = 1
 WHERE EXISTS (
   SELECT 1 FROM sessions a
     JOIN sessions b ON b.track_id = a.track_id AND b.id > a.id
      AND b.starts_at < a.ends_at AND b.ends_at > a.starts_at
    WHERE a.track_id = tracks.id
      AND a.deleted_at IS NULL AND a.draft = 0
      AND b.deleted_at IS NULL AND b.draft = 0
 );
