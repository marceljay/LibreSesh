-- Where the colour of a session's time in the list view comes from: its
-- room, its track or its format.
--
-- An organiser picks it in Settings. TEXT with no CHECK, like `design`: the
-- API validates what is written, and an unknown value is read as 'room',
-- which is also what every existing event gets. Room is the default because
-- it is the only one of the three every session has.
--
-- Numbered 035: 034 belongs to room booking per role.
ALTER TABLE events ADD COLUMN session_color TEXT NOT NULL DEFAULT 'room';
