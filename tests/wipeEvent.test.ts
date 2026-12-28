import { expect, it } from 'vitest';
import { openDb } from '../server/src/db.js';
import { seedDemoEvent } from '../server/src/seed.js';
import { wipeEvent } from '../server/src/wipeEvent.js';

/** The rows the old hand-kept list missed, for every event in the database. */
const MISSED = [
  `INSERT INTO proposals (event_id, title, description, created_by, created_at, updated_at)
   SELECT event_id, 'pitch', '', MIN(identity_id), claimed_at, claimed_at
     FROM event_identities GROUP BY event_id`,
  `INSERT OR IGNORE INTO proposal_tags (proposal_id, tag_id)
   SELECT p.id, MIN(t.id) FROM proposals p JOIN tags t ON t.event_id = p.event_id GROUP BY p.id`,
  `INSERT INTO notification_mutes (event_id, identity_id, kind, muted_at)
   SELECT event_id, identity_id, 'mention', claimed_at FROM event_identities`,
  `INSERT INTO profile_claims (event_id, person_id, identity_id, requested_at)
   SELECT event_id, id, identity_id, created_at FROM people WHERE identity_id IS NOT NULL`,
];

it('takes everything that hangs off an event and leaves another event alone', () => {
  const db = openDb(':memory:');
  const rows = (slug: string) => {
    const { id } = db.prepare('SELECT id FROM events WHERE slug = ?').get(slug) as { id: number };
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string;
    }[];
    const owned = tables.filter(({ name }) =>
      (db.pragma(`table_info(${name})`) as { name: string }[]).some((c) => c.name === 'event_id'),
    );
    return owned.map(({ name }) => [
      name,
      (db.prepare(`SELECT COUNT(*) AS n FROM ${name} WHERE event_id = ?`).get(id) as { n: number })
        .n,
    ]);
  };
  seedDemoEvent(db, { slug: 'doomed' });
  seedDemoEvent(db, { slug: 'kept' });
  for (const sql of MISSED) db.exec(sql);
  const before = rows('kept');
  const identities = db.prepare('SELECT COUNT(*) AS n FROM identities').get();
  const doomed = db.prepare("SELECT id FROM events WHERE slug = 'doomed'").get() as { id: number };

  db.transaction(() => wipeEvent(db, doomed.id))();

  expect(db.pragma('foreign_key_check')).toEqual([]);
  expect(db.prepare('SELECT slug FROM events').all()).toEqual([{ slug: 'kept' }]);
  expect(rows('kept')).toEqual(before);
  expect(db.prepare('SELECT COUNT(*) AS n FROM identities').get()).toEqual(identities);
  db.close();
});
