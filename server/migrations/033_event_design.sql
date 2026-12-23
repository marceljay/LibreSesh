-- Which design an event is shown in.
--
-- An organiser picks it in Settings and everyone who opens the event sees it,
-- so two events on one instance can look different. The value is the id of a
-- design in `server/src/shared/designs.ts`.
--
-- TEXT with no CHECK on purpose: the list of designs will grow and shrink in
-- code, and a constraint here would need a table rebuild each time. The API
-- validates what is written, and a value no current design answers to is
-- read as 'standard', which is also what every existing event gets.
ALTER TABLE events ADD COLUMN design TEXT NOT NULL DEFAULT 'standard';

-- Whether a person may pick a different design for themselves. Their choice
-- is kept in their own browser and changes nothing for anyone else. On by
-- default; an organiser who wants one look for everybody turns it off, and
-- the choices already made are then ignored, not deleted.
ALTER TABLE events ADD COLUMN design_overridable INTEGER NOT NULL DEFAULT 1;
