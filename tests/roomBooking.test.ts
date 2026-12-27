import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANY_HOUR,
  bookingFor,
  bookingFromOpenFlag,
  bookingWindowOn,
  mayBook,
} from '../server/src/shared/roomBooking.js';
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

/** Who may book a room, and when — the rule the server refuses by and the
 *  grid offers by, asked of a literal. */
describe('room booking, the shared rule', () => {
  const afternoons = { startMin: 840, endMin: 1080, windows: [] };
  const room = {
    booking: {
      user: { ...afternoons, windows: [{ date: DAY_TWO, startMin: 540, endMin: 720 }] },
      speaker: null,
    },
  };

  it('asks each role its own switch', () => {
    expect(mayBook(room, 'user')).toBe(true);
    expect(mayBook(room, 'speaker')).toBe(false);
  });

  it('books a viewer on the attendee switch', () => {
    expect(bookingFor(room, 'viewer')).toEqual(room.booking.user);
  });

  it('holds an organiser to no switch and no hours', () => {
    expect(bookingFor({ booking: bookingFromOpenFlag(false) }, 'admin')).toEqual(ANY_HOUR);
    expect(bookingWindowOn(room, 'admin', DAY_ONE)).toBeNull();
  });

  it("gives the role's hours, and lets one day replace them", () => {
    expect(bookingWindowOn(room, 'user', DAY_ONE)).toEqual({ startMin: 840, endMin: 1080 });
    expect(bookingWindowOn(room, 'user', DAY_TWO)).toEqual({ startMin: 540, endMin: 720 });
  });

  it('reads the old switch as both roles at any hour, or neither', () => {
    expect(bookingFromOpenFlag(true)).toEqual({ user: ANY_HOUR, speaker: ANY_HOUR });
    expect(bookingFromOpenFlag(false)).toEqual({ user: null, speaker: null });
  });
});

describe('room booking per role', () => {
  let harness: Harness;
  let eventId: number;
  let roomId: number;
  let admin: Agent;
  let attendee: Agent;
  let speaker: Agent;

  const ROOM = '/api/e/testconf/rooms';

  beforeEach(async () => {
    harness = makeHarness();
    eventId = seedEvent(harness.db);
    // Closed to both, as a new room is.
    roomId = seedRoom(harness.db, eventId);
    for (const role of ['user', 'speaker']) {
      harness.db
        .prepare(
          'INSERT INTO event_permissions (event_id, capability, role, allowed) VALUES (?, ?, ?, 1)',
        )
        .run(eventId, 'session.create_open', role);
    }
    admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    speaker = await actorWithRole(harness, 'testconf', 'user-pw');
    const { body: me } = await speaker.get('/api/me').expect(200);
    harness.db
      .prepare('UPDATE roles SET role = ? WHERE identity_id = ? AND event_id = ?')
      .run('speaker', me.id, eventId);
  });
  afterEach(() => harness.close());

  const setBooking = (booking: Record<string, unknown>) =>
    admin.patch(`${ROOM}/${roomId}`).send({ booking });

  const book = (agent: Agent, startMin: number, endMin: number, date = DAY_ONE) =>
    agent.post('/api/e/testconf/sessions').send({
      roomId,
      title: 'Talk',
      startsAt: at(date, startMin),
      endsAt: at(date, endMin),
    });

  it('leaves a room with both switches off to the organisers', async () => {
    await book(attendee, 600, 660).expect(403);
    await book(speaker, 600, 660).expect(403);
    await book(admin, 600, 660).expect(201);
  });

  it('opens the room to speakers without opening it to attendees', async () => {
    const { body } = await setBooking({ speaker: {} }).expect(200);
    expect(body.booking).toEqual({ user: null, speaker: ANY_HOUR });
    await book(speaker, 600, 660).expect(201);
    await book(attendee, 720, 780).expect(403);
  });

  it('opens the room to attendees without opening it to speakers', async () => {
    await setBooking({ user: {} }).expect(200);
    await book(attendee, 600, 660).expect(201);
    await book(speaker, 720, 780).expect(403);
  });

  it('moves one switch and leaves the other as it was', async () => {
    await setBooking({ user: {}, speaker: { startMin: 540, endMin: 720 } }).expect(200);
    const { body } = await setBooking({ user: null }).expect(200);
    expect(body.booking).toEqual({
      user: null,
      speaker: { startMin: 540, endMin: 720, windows: [] },
    });
  });

  it('still takes the old switch, as both roles at any hour', async () => {
    const opened = await admin.patch(`${ROOM}/${roomId}`).send({ openBooking: true }).expect(200);
    expect(opened.body.booking).toEqual(bookingFromOpenFlag(true));
    const made = await admin.post(ROOM).send({ name: 'Annex', openBooking: true }).expect(201);
    expect(made.body.booking).toEqual(bookingFromOpenFlag(true));
  });

  it("holds a role to its own hours and not the other role's", async () => {
    // Attendees 14:00–18:00; speakers at any hour.
    await setBooking({ user: { startMin: 840, endMin: 1080 }, speaker: {} }).expect(200);
    const refused = await book(attendee, 600, 660).expect(400);
    expect(refused.body.error.message).toContain('14:00–18:00');
    await book(attendee, 840, 900).expect(201);
    await book(speaker, 600, 660).expect(201);
  });

  it('refuses a booking that runs past the close, even having started inside', async () => {
    await setBooking({ user: { startMin: 840, endMin: 1080 } }).expect(200);
    await book(attendee, 1050, 1110).expect(400);
  });

  it('lets an organiser place the exception', async () => {
    await setBooking({ user: { startMin: 840, endMin: 1080 } }).expect(200);
    await book(admin, 600, 660).expect(201);
  });

  it('lets one day replace the hours rather than narrow them', async () => {
    await setBooking({
      user: {
        startMin: 840,
        endMin: 1080,
        windows: [{ date: DAY_TWO, startMin: 540, endMin: 720 }],
      },
    }).expect(200);
    await book(attendee, 600, 660, DAY_TWO).expect(201);
    await book(attendee, 900, 960, DAY_TWO).expect(400);
    await book(attendee, 900, 960, DAY_ONE).expect(201);
  });

  it('refuses half a window and a window that ends before it starts', async () => {
    await setBooking({ user: { startMin: 840 } }).expect(400);
    await setBooking({ user: { startMin: 900, endMin: 840 } }).expect(400);
  });

  it('drops the hours with the switch that showed them', async () => {
    await setBooking({
      user: {
        startMin: 840,
        endMin: 1080,
        windows: [{ date: DAY_TWO, startMin: 540, endMin: 720 }],
      },
    }).expect(200);
    await setBooking({ user: null }).expect(200);
    const { body } = await setBooking({ user: {} }).expect(200);
    expect(body.booking.user).toEqual(ANY_HOUR);
  });

  it('checks a move against the hours, and leaves a title fix alone', async () => {
    await setBooking({ user: {} }).expect(200);
    const mine = await book(attendee, 600, 660).expect(201);
    // The organiser narrows the room around a session already in it.
    await setBooking({ user: { startMin: 840, endMin: 1080 } }).expect(200);
    const session = `/api/e/testconf/sessions/${mine.body.id}`;
    await attendee.patch(session).send({ title: 'Talk, retitled' }).expect(200);
    await attendee
      .patch(session)
      .send({ startsAt: at(DAY_ONE, 660), endsAt: at(DAY_ONE, 720) })
      .expect(400);
    await attendee
      .patch(session)
      .send({ startsAt: at(DAY_ONE, 900), endsAt: at(DAY_ONE, 960) })
      .expect(200);
  });

  it('carries the setting in the bundle every role reads', async () => {
    await setBooking({ user: { startMin: 840, endMin: 1080 } }).expect(200);
    const { body } = await attendee.get('/api/e/testconf/bundle').expect(200);
    expect(body.rooms[0].booking).toEqual({
      user: { startMin: 840, endMin: 1080, windows: [] },
      speaker: null,
    });
  });
});
