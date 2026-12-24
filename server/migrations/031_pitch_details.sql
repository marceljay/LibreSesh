-- What a pitch can say about the session it wants to become.
--
-- A pitch carried a title, a description, one speaker and tags. The session
-- form asks for more than that, and three of its fields are things the pitcher
-- knows and the organiser placing it does not: what kind of session it is, how
-- long it needs, and when the pitcher would like it. Without them the organiser
-- guessed a length, and every placed pitch became a session with no format —
-- the one path that creates a session outside the form.
--
-- All four are wishes, not a booking. A pitch still has no room and no slot;
-- nothing here is checked against the grid, and the organiser placing it may
-- choose differently. `preferred_start_min` is minutes after local midnight,
-- the unit the event's own `day_start_min` uses, and may be set without a day
-- ("mornings") or a day without a time ("Saturday").
ALTER TABLE proposals ADD COLUMN format_id INTEGER REFERENCES session_formats(id);
ALTER TABLE proposals ADD COLUMN duration_min INTEGER;
ALTER TABLE proposals ADD COLUMN preferred_day TEXT;
ALTER TABLE proposals ADD COLUMN preferred_start_min INTEGER;
