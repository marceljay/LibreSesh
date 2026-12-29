import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../server/src/db.js';
import {
  DAY_ONE,
  DAY_TWO,
  actorWithRole,
  at,
  makeHarness,
  seedEvent,
  seedRoom,
  type Agent,
  type Harness,
} from './helpers.js';

/** Whether a track may run two sessions at once: off unless an organiser says. */
describe('sessions at the same time on a track', () => {
  let harness: Harness;
  let eventId: number;
  let rooms: number[];
  let admin: Agent;
  let attendee: Agent;
  let trackId: number;

  beforeEach(async () => {
    harness = makeHarness();
    eventId = seedEvent(harness.db);
    rooms = ['One', 'Two', 'Three'].map((name) =>
      seedRoom(harness.db, eventId, { name, openBooking: 1 }),
    );
    harness.db
      .prepare(
        "INSERT INTO event_permissions (event_id, capability, role, allowed) VALUES (?, 'session.create_open', 'user', 1)",
      )
      .run(eventId);
    admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    const made = await admin.post('/api/e/testconf/tracks').send({ name: 'Workshops' }).expect(201);
    expect(made.body.allowOverlap).toBe(false);
    trackId = made.body.id as number;
  });
  afterEach(() => harness.close());

  const slot = (startMin: number, endMin: number, day = DAY_ONE) => ({
    startsAt: at(day, startMin),
    endsAt: at(day, endMin),
  });
  const book = (agent: Agent, room: number, startMin: number, over: object = {}) =>
    agent.post('/api/e/testconf/sessions').send({
      roomId: rooms[room],
      title: `Talk ${room}`,
      trackId,
      ...slot(startMin, startMin + 60),
      ...over,
    });
  const patch = (id: number, body: object) =>
    attendee.patch(`/api/e/testconf/sessions/${id}`).send(body);
  const allow = (allowOverlap: boolean) =>
    admin.patch(`/api/e/testconf/tracks/${trackId}`).send({ allowOverlap }).expect(200);

  it('refuses the second session in another room, naming the first', async () => {
    await book(attendee, 0, 600).expect(201);
    const res = await book(attendee, 1, 630).expect(409);
    expect(res.body.error).toMatchObject({ code: 'overlap' });
    expect(res.body.error.message).toContain('“Talk 0”');
  });

  it('takes both once the organiser allows it', async () => {
    await allow(true);
    await book(attendee, 0, 600).expect(201);
    await book(attendee, 1, 600).expect(201);
  });

  it('takes back-to-back sessions, other tracks, no track and drafts', async () => {
    const other = await admin.post('/api/e/testconf/tracks').send({ name: 'Talks' }).expect(201);
    await book(attendee, 0, 600).expect(201);
    await book(attendee, 1, 660).expect(201);
    await book(attendee, 1, 600, { trackId: other.body.id }).expect(201);
    await book(attendee, 2, 600, { trackId: null }).expect(201);
    await book(attendee, 2, 660, { draft: true }).expect(201);
  });

  it('holds a speaker to it and lets an organiser through', async () => {
    const { body: me } = await attendee.get('/api/me').expect(200);
    harness.db
      .prepare("UPDATE roles SET role = 'speaker' WHERE identity_id = ? AND event_id = ?")
      .run(me.id, eventId);
    await book(admin, 0, 600).expect(201);
    await book(attendee, 1, 600).expect(409);
    await book(admin, 1, 600).expect(201);
  });

  it('refuses moving onto the track or into the hour, and publishing there', async () => {
    await book(attendee, 0, 600).expect(201);
    const loose = await book(attendee, 1, 600, { trackId: null }).expect(201);
    await patch(loose.body.id, { trackId }).expect(409);
    const later = await book(attendee, 2, 720).expect(201);
    await patch(later.body.id, slot(630, 690)).expect(409);
    const draft = await book(attendee, 2, 600, { draft: true }).expect(201);
    await patch(draft.body.id, { draft: false }).expect(409);
  });

  it('leaves a pair already there editable after the switch goes off', async () => {
    await allow(true);
    await book(attendee, 0, 600).expect(201);
    const second = await book(attendee, 1, 600).expect(201);
    await allow(false);
    await patch(second.body.id, { title: 'Corrected' }).expect(200);
    await patch(second.body.id, { roomId: rooms[2] }).expect(200);
    await patch(second.body.id, slot(615, 675)).expect(409);
  });

  it('checks every day of a repeat', async () => {
    await book(attendee, 0, 600, slot(600, 660, DAY_TWO)).expect(201);
    const res = await attendee
      .post('/api/e/testconf/sessions/repeat')
      .send({
        roomId: rooms[1],
        title: 'Yoga',
        trackId,
        ...slot(600, 660),
        repeat: { until: DAY_TWO },
      })
      .expect(400);
    expect(res.body.error.message).toContain(DAY_TWO);
  });

  it('is kept by a rename and reset when a deleted track is revived', async () => {
    await allow(true);
    const url = `/api/e/testconf/tracks/${trackId}`;
    const renamed = await admin.patch(url).send({ name: 'Labs' }).expect(200);
    expect(renamed.body.allowOverlap).toBe(true);
    await admin.delete(url).expect(204);
    const revived = await admin.post('/api/e/testconf/tracks').send({ name: 'Labs' }).expect(201);
    expect(revived.body).toMatchObject({ id: trackId, allowOverlap: false });
  });
});

describe('038 keeps tracks that already run sessions side by side', () => {
  const MIGRATIONS = join(import.meta.dirname, '..', 'server', 'migrations');

  it('allows overlap only where published sessions overlap', () => {
    const dir = mkdtempSync(join(tmpdir(), 'track-overlap-'));
    const before = join(dir, 'migrations');
    mkdirSync(before);
    for (const file of readdirSync(MIGRATIONS)) {
      if (file < '038') copyFileSync(join(MIGRATIONS, file), join(before, file));
    }
    const db = new Database(join(dir, 'old.db'));
    try {
      migrate(db, before);
      const eventId = seedEvent(db);
      const now = '2026-05-01T00:00:00.000Z';
      db.prepare(
        `INSERT INTO identities (id, public_id, token, display_name, created_at, last_seen_at)
         VALUES (1, 'aaaaa', 't1', 'ada', ?, ?)`,
      ).run(now, now);
      const room = seedRoom(db, eventId);
      const track = db.prepare(
        "INSERT INTO tracks (id, event_id, name, color, sort_order) VALUES (?, ?, ?, '#cccccc', ?)",
      );
      const session = db.prepare(
        `INSERT INTO sessions (event_id, room_id, track_id, type, title, starts_at, ends_at,
           created_by, created_at, updated_at, draft)
         VALUES (?, ?, ?, 'open', 'T', ?, ?, 1, ?, ?, ?)`,
      );
      const add = (trackId: number, start: number, draft = 0) =>
        session.run(
          eventId,
          room,
          trackId,
          at(DAY_ONE, start),
          at(DAY_ONE, start + 60),
          now,
          now,
          draft,
        );
      ['Parallel', 'Back to back', 'Beside a draft'].forEach((n, i) =>
        track.run(i + 1, eventId, n, i),
      );
      add(1, 600);
      add(1, 630);
      add(2, 600);
      add(2, 660);
      add(3, 600);
      add(3, 600, 1);

      migrate(db, MIGRATIONS);
      expect(db.prepare('SELECT allow_overlap FROM tracks ORDER BY id').pluck().all()).toEqual([
        1, 0, 0,
      ]);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
