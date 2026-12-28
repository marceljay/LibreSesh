import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../server/src/db.js';
import { seedDemoEvent } from '../server/src/seed.js';
import {
  DEFAULT_DEMO_SETTINGS,
  DEMO_DAY_CHOICES,
  DEMO_DENSITIES,
} from '../server/src/shared/demoSettings.js';
import { DEFAULT_VOTE_CREDITS } from '../server/src/shared/pitchVoting.js';
import { localDate } from '../server/src/shared/time.js';
import { agentFor, makeHarness, seedEvent, type Harness } from './helpers.js';

const KEY = { 'X-Instance-Key': 'instance-pw' };
const count = (db: Db, sql: string, ...args: unknown[]): number =>
  (db.prepare(sql).get(...args) as { n: number }).n;
const settings = DEFAULT_DEMO_SETTINGS;

describe('the demo generator', () => {
  let db: Db;
  beforeEach(() => {
    db = openDb(':memory:');
  });
  afterEach(() => db.close());

  it('makes the number of rooms asked for, one of them open to attendees', () => {
    for (const rooms of [1, 2, 3, 4, 5]) {
      seedDemoEvent(db, { rooms, density: 'normal', replace: true });
      expect(count(db, 'SELECT COUNT(*) AS n FROM rooms')).toBe(rooms);
      expect(count(db, 'SELECT COUNT(*) AS n FROM rooms WHERE book_user = 1')).toBe(1);
    }
  });

  it('fills the days more the denser it is asked to be', () => {
    const [light, normal, dense] = DEMO_DENSITIES.map(
      (density) => seedDemoEvent(db, { days: 5, density, replace: true })!.sessionCount,
    ) as [number, number, number];
    expect(light).toBeLessThan(normal);
    expect(normal).toBeLessThan(dense);
  });

  it('never books a room twice at once, at any length, density or size', () => {
    for (const days of DEMO_DAY_CHOICES)
      for (const density of DEMO_DENSITIES)
        for (const rooms of [1, 2, 5]) {
          seedDemoEvent(db, { days, density, rooms, replace: true });
          expect(
            count(
              db,
              `SELECT COUNT(*) AS n FROM sessions a JOIN sessions b
                 ON a.room_id = b.room_id AND a.id < b.id
                AND a.starts_at < b.ends_at AND b.starts_at < a.ends_at`,
            ),
            `${days} days, ${density}, ${rooms} rooms`,
          ).toBe(0);
        }
  });

  it('casts credit votes within everybody’s budget, and only when asked', () => {
    seedDemoEvent(db, { quadraticVoting: true });
    expect(count(db, `SELECT COUNT(*) AS n FROM events WHERE pitch_voting = 'quadratic'`)).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM proposal_interest')).toBe(0);
    const spent = db
      .prepare<[], { s: number }>(
        'SELECT SUM(votes * votes) AS s FROM proposal_votes GROUP BY identity_id',
      )
      .all();
    expect(spent.length).toBeGreaterThan(0);
    for (const { s } of spent) expect(s).toBeLessThanOrEqual(DEFAULT_VOTE_CREDITS);

    seedDemoEvent(db, { replace: true });
    expect(count(db, 'SELECT COUNT(*) AS n FROM proposal_votes')).toBe(0);
    expect(count(db, 'SELECT COUNT(*) AS n FROM proposal_interest')).toBeGreaterThan(0);
  });

  it('can start in the middle or in a week', () => {
    const today = localDate(new Date(), 'Europe/Berlin');
    const underway = seedDemoEvent(db, { days: 5, starts: 'underway' })!;
    expect(underway.startDate < today && today < underway.endDate).toBe(true);
    const later = seedDemoEvent(db, { starts: 'next-week', replace: true })!;
    expect(later.startDate > today).toBe(true);
  });

  it('builds the same programme each time for the same settings', () => {
    const programme = () =>
      db.prepare('SELECT title, starts_at, ends_at FROM sessions ORDER BY id').all();
    seedDemoEvent(db);
    const first = programme();
    seedDemoEvent(db, { replace: true });
    expect(programme()).toEqual(first);
  });
});

describe('the demo routes', () => {
  let h: Harness;
  afterEach(() => h.close());

  it('ask for the instance password', async () => {
    h = makeHarness();
    const body = { name: 'X', slug: 'xdemo', settings };
    await agentFor(h).get('/api/demo-events').expect(403);
    await agentFor(h).post('/api/demo-events').send(body).expect(403);
  });

  it('refuse to replace a real event, and leave it as it was', async () => {
    h = makeHarness();
    // The slug of a fixture on purpose: the slug must not be what decides.
    const id = seedEvent(h.db, { slug: 'democonf-2026', name: 'Real Conf' });
    const agent = agentFor(h);
    const body = { name: 'X', slug: 'democonf-2026', settings };
    const replaced = await agent
      .post('/api/demo-events')
      .set(KEY)
      .send({ ...body, replace: true });
    expect(replaced.status).toBe(409);
    expect(replaced.body.error.code).toBe('not_a_demo');
    expect((await agent.post('/api/demo-events').set(KEY).send(body)).status).toBe(409);
    expect(h.db.prepare('SELECT id, name FROM events').all()).toEqual([{ id, name: 'Real Conf' }]);
    expect((await agent.get('/api/demo-events').set(KEY)).body).toEqual([]);
  });

  it('generate, list and regenerate a demo, with working one-time passwords', async () => {
    h = makeHarness();
    const agent = agentFor(h);
    await agent.get('/api/me').expect(200);
    const first = await agent
      .post('/api/demo-events')
      .set(KEY)
      .send({ name: 'Spring Demo', slug: 'spring', settings })
      .expect(201);
    const { viewerPassword, adminPassword } = first.body.generatedPasswords;
    expect(adminPassword).toBeTruthy();
    expect(adminPassword).not.toBe('admin2026');
    expect((await agent.get('/api/me')).body.roles.spring).toBe('admin');
    await agentFor(h)
      .post('/api/e/spring/auth')
      .send({ password: viewerPassword, displayName: 'guest' })
      .expect(200);

    // Twice by accident is refused; only `replace` rebuilds it.
    await agent
      .post('/api/demo-events')
      .set(KEY)
      .send({ name: 'Spring Demo', slug: 'spring', settings })
      .expect(409);
    const next = { ...settings, days: 5, rooms: 2, quadraticVoting: true };
    await agent
      .post('/api/demo-events')
      .set(KEY)
      .send({ name: 'Spring Demo', slug: 'spring', settings: next, replace: true })
      .expect(201);
    const listed = (await agent.get('/api/demo-events').set(KEY)).body;
    expect(listed).toHaveLength(1);
    expect(listed[0].settings).toEqual(next);
    expect(count(h.db, 'SELECT COUNT(*) AS n FROM rooms')).toBe(2);
  });

  it('archive a demo and bring it back, but never a real event', async () => {
    h = makeHarness();
    seedEvent(h.db, { slug: 'realconf' });
    seedDemoEvent(h.db, { slug: 'spring' });
    const patch = (slug: string, archived: boolean, key = KEY) =>
      agentFor(h).patch(`/api/demo-events/${slug}`).set(key).send({ archived });
    const archivedOf = (slug: string) =>
      count(h.db, 'SELECT archived AS n FROM events WHERE slug = ?', slug);

    expect((await patch('spring', true, { 'X-Instance-Key': 'wrong' })).status).toBe(403);
    expect((await patch('realconf', true)).body.error.code).toBe('not_a_demo');
    expect((await patch('nowhere', true)).status).toBe(404);
    expect([archivedOf('spring'), archivedOf('realconf')]).toEqual([0, 0]);

    expect((await patch('spring', true)).body.archived).toBe(true);
    expect((await patch('spring', true)).status).toBe(200);
    expect(archivedOf('spring')).toBe(1);
    expect((await patch('spring', false)).body.archived).toBe(false);
    expect(archivedOf('spring')).toBe(0);
    // The repeat changed nothing, so it left no line in the log.
    expect(
      h.db.prepare(`SELECT action FROM audit WHERE action LIKE '%archive' ORDER BY id`).all(),
    ).toEqual([{ action: 'archive' }, { action: 'unarchive' }]);
  });

  it('sign people out of the rebuilt demo and of nothing else', async () => {
    h = makeHarness({ demoMode: true });
    seedEvent(h.db, { slug: 'testconf' });
    seedDemoEvent(h.db, { slug: 'spring' });
    const guest = agentFor(h);
    for (const slug of ['spring', 'testconf'])
      await guest
        .post(`/api/e/${slug}/auth`)
        .send({ role: 'user', displayName: 'guest' })
        .expect(200);
    const before = (await guest.get('/api/me')).body;

    await agentFor(h)
      .post('/api/demo-events')
      .set(KEY)
      .send({ name: 'Spring', slug: 'spring', settings, replace: true })
      .expect(201);

    const after = (await guest.get('/api/me')).body;
    expect(after.uid).toBe(before.uid);
    expect(after.roles).toEqual({ testconf: 'user' });
    // The name they had is free again, so they can walk back in with it.
    await guest.post('/api/e/spring/auth').send({ role: 'user', displayName: 'guest' }).expect(200);
  });

  it('open a generated demo to anybody on a demo instance, and nothing else', async () => {
    h = makeHarness({ demoMode: true, demoEventSlugs: [] });
    seedEvent(h.db, { slug: 'realconf' });
    const agent = agentFor(h);
    const made = await agent
      .post('/api/demo-events')
      .set(KEY)
      .send({ name: 'Spring Demo', slug: 'spring', settings })
      .expect(201);
    expect(made.body.generatedPasswords).toEqual({});
    expect((await agent.get('/api/me')).body.demoEventSlugs).toEqual(['spring']);
    const guest = agentFor(h);
    await guest.post('/api/e/spring/auth').send({ role: 'user', displayName: 'guest' }).expect(200);
    const real = await guest
      .post('/api/e/realconf/auth')
      .send({ role: 'user', displayName: 'guest' });
    expect(real.status).toBeGreaterThanOrEqual(400);
  });
});

describe('migration 037', () => {
  it('marks a seeded fixture as a demo, but not a real event at the same slug', () => {
    const db = openDb(':memory:');
    seedDemoEvent(db);
    seedEvent(db, { slug: 'longconf-2026' });
    db.exec('ALTER TABLE events DROP COLUMN demo_settings');
    db.exec(
      readFileSync(new URL('../server/migrations/037_demo_events.sql', import.meta.url), 'utf8'),
    );
    expect(db.prepare('SELECT slug FROM events WHERE demo_settings IS NOT NULL').all()).toEqual([
      { slug: 'democonf-2026' },
    ]);
    db.close();
  });
});
