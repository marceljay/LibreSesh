-- Which events are generated demos, and the settings each was generated with.
--
-- Regenerating a demo deletes the event and everything in it. Until now only
-- the slug said "this is a demo", and anybody can give a real event any slug.
-- The column is written by the generator and by nothing else, so an event
-- somebody created, imported or renamed can never be regenerated away.
--
-- NULL is a real event. Otherwise JSON, read through `readDemoSettings`, and
-- offered back as the starting point when the demo is regenerated.
ALTER TABLE events ADD COLUMN demo_settings TEXT;

-- The two fixtures seeded before the column existed. The slug alone would not
-- do, for the reason above, so they must also hold the seeded organiser.
UPDATE events
   SET demo_settings = '{"days":2,"density":"normal","rooms":4,"tracks":false,"quadraticVoting":false,"starts":"today"}'
 WHERE slug = 'democonf-2026'
   AND EXISTS (SELECT 1 FROM event_identities i
                WHERE i.event_id = events.id AND i.display_name = 'programme_team');
UPDATE events
   SET demo_settings = '{"days":14,"density":"normal","rooms":4,"tracks":true,"quadraticVoting":false,"starts":"today"}'
 WHERE slug = 'longconf-2026'
   AND EXISTS (SELECT 1 FROM event_identities i
                WHERE i.event_id = events.id AND i.display_name = 'programme_team');
