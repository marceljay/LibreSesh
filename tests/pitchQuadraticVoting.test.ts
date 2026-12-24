import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { maxVotes, parsePitchVoting, voteCost } from '../server/src/shared/pitchVoting.js';
import { actorWithRole, makeHarness, seedEvent, type Agent, type Harness } from './helpers.js';

describe('the arithmetic of a quadratic vote', () => {
  it('charges the square of the votes', () => {
    expect([0, 1, 2, 3, 5].map(voteCost)).toEqual([0, 1, 4, 9, 25]);
  });
  it('knows the most votes a budget buys', () => {
    expect([0, 1, 3, 4, 24, 25, 1000].map(maxVotes)).toEqual([0, 1, 1, 2, 4, 5, 31]);
  });
  it('reads anything unknown as interest', () => {
    expect(parsePitchVoting('quadratic')).toBe('quadratic');
    expect(parsePitchVoting('ranked')).toBe('interest');
    expect(parsePitchVoting(undefined)).toBe('interest');
  });
});

/**
 * Quadratic voting is a mode of the pitch board an organiser chooses. Each
 * person has a budget of credits; n votes on one pitch cost n * n. Only
 * pitches still waiting for a slot hold credits.
 */
describe('quadratic voting on pitches', () => {
  let harness: Harness;
  let admin: Agent;
  let attendee: Agent;
  let a: number;
  let b: number;

  const settings = (body: object) => admin.patch('/api/e/testconf/settings').send(body);
  const vote = (agent: Agent, id: number, votes: number) =>
    agent.put(`/api/e/testconf/proposals/${id}/votes`).send({ votes });
  const bundle = async (agent: Agent) =>
    (await agent.get('/api/e/testconf/bundle').expect(200)).body;
  const pitch = async (agent: Agent, id: number) =>
    (await bundle(agent)).proposals.find((p: { id: number }) => p.id === id);

  beforeEach(async () => {
    harness = makeHarness();
    seedEvent(harness.db);
    admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    const post = async (title: string) =>
      (await attendee.post('/api/e/testconf/proposals').send({ title }).expect(201)).body.id;
    a = await post('Lightning talks');
    b = await post('Walking tour');
  });
  afterEach(() => harness.close());

  it('is off by default, with a budget of 25 waiting', async () => {
    const { event, voteCredits } = await bundle(admin);
    expect(event.pitchVoting).toBe('interest');
    expect(event.pitchVoteCredits).toBe(25);
    expect(voteCredits).toEqual({ total: 25, spent: 0 });
    await vote(attendee, a, 1).expect(409);
  });

  it('is an organiser setting, and refuses a budget out of range', async () => {
    await attendee.patch('/api/e/testconf/settings').send({ pitchVoting: 'quadratic' }).expect(403);
    await settings({ pitchVoting: 'ranked' }).expect(400);
    await settings({ pitchVoteCredits: 0 }).expect(400);
    await settings({ pitchVoteCredits: 1001 }).expect(400);
    await settings({ pitchVoting: 'quadratic', pitchVoteCredits: 9 }).expect(200);
    const { event } = await bundle(admin);
    expect(event).toMatchObject({ pitchVoting: 'quadratic', pitchVoteCredits: 9 });
  });

  describe('with the mode on', () => {
    beforeEach(async () => {
      await settings({ pitchVoting: 'quadratic', pitchVoteCredits: 10 }).expect(200);
    });

    it('charges the square, and reports the budget back', async () => {
      const res = await vote(attendee, a, 3).expect(200);
      expect(res.body.proposal).toMatchObject({ id: a, voteCount: 3, myVotes: 3 });
      expect(res.body.voteCredits).toEqual({ total: 10, spent: 9 });
      expect((await bundle(attendee)).voteCredits).toEqual({ total: 10, spent: 9 });
    });

    it('refuses a vote the budget cannot pay for, and changes nothing', async () => {
      await vote(attendee, a, 3).expect(200);
      const refused = await vote(attendee, b, 2).expect(409);
      expect(refused.body.error.code).toBe('credits');
      expect((await pitch(attendee, b)).myVotes).toBe(0);
      await vote(attendee, b, 1).expect(200);
      expect((await bundle(attendee)).voteCredits.spent).toBe(10);
      await vote(attendee, a, 4).expect(409);
    });

    it('sets the number rather than adding to it, so a repeat costs nothing more', async () => {
      await vote(attendee, a, 2).expect(200);
      await vote(attendee, a, 2).expect(200);
      expect((await bundle(attendee)).voteCredits.spent).toBe(4);
      expect((await pitch(attendee, a)).voteCount).toBe(2);
    });

    it('gives credits back when votes are lowered or withdrawn', async () => {
      await vote(attendee, a, 3).expect(200);
      await vote(attendee, a, 1).expect(200);
      expect((await bundle(attendee)).voteCredits.spent).toBe(1);
      await vote(attendee, a, 0).expect(200);
      expect((await bundle(attendee)).voteCredits.spent).toBe(0);
      expect((await pitch(attendee, a)).voteCount).toBe(0);
    });

    it('sums everyone on the pitch and shows each person only their own', async () => {
      await vote(attendee, a, 2).expect(200);
      await vote(admin, a, 3).expect(200);
      expect(await pitch(attendee, a)).toMatchObject({ voteCount: 5, myVotes: 2 });
      expect(await pitch(admin, a)).toMatchObject({ voteCount: 5, myVotes: 3 });
    });

    it('refuses fractions, negatives and a vote on nothing', async () => {
      await vote(attendee, a, 1.5).expect(400);
      await vote(attendee, a, -1).expect(400);
      await vote(attendee, 9999, 1).expect(404);
    });

    it('follows the proposal.vote permission', async () => {
      const viewer = await actorWithRole(harness, 'testconf', 'viewer-pw');
      await vote(viewer, a, 1).expect(200);
      await admin
        .patch('/api/e/testconf/permissions')
        .send({ 'proposal.vote': ['user', 'speaker', 'admin'] })
        .expect(200);
      await vote(viewer, a, 2).expect(403);
    });

    it('closes one-click interest while it is on, but lets it be taken back', async () => {
      await attendee.put(`/api/e/testconf/proposals/${a}/interest`).expect(409);
      await attendee.delete(`/api/e/testconf/proposals/${a}/interest`).expect(204);
    });

    it('gives the credits back when a pitch is withdrawn', async () => {
      await vote(admin, a, 3).expect(200);
      await attendee.delete(`/api/e/testconf/proposals/${a}`).expect(204);
      expect((await bundle(admin)).voteCredits.spent).toBe(0);
    });

    it('gives the credits back when a pitch is placed, and stars the session for voters', async () => {
      await vote(attendee, a, 3).expect(200);
      const room = (await admin.post('/api/e/testconf/rooms').send({ name: 'Hall' }).expect(201))
        .body;
      const { event } = await bundle(admin);
      const placed = await admin
        .post(`/api/e/testconf/proposals/${a}/place`)
        .send({
          roomId: room.id,
          startsAt: `${event.startDate}T10:00:00.000Z`,
          endsAt: `${event.startDate}T11:00:00.000Z`,
        })
        .expect(201);
      const after = await bundle(attendee);
      expect(after.voteCredits.spent).toBe(0);
      expect(after.starredSessionIds).toContain(placed.body.session.id);
      // No new votes on it: they would cost nothing. Taking them back is fine.
      await vote(attendee, a, 4).expect(409);
      await vote(attendee, a, 0).expect(200);
    });

    it('lets a person over a lowered budget only lower their votes', async () => {
      await vote(attendee, a, 3).expect(200);
      await settings({ pitchVoteCredits: 4 }).expect(200);
      expect((await bundle(attendee)).voteCredits).toEqual({ total: 4, spent: 9 });
      await vote(attendee, b, 1).expect(409);
      await vote(attendee, a, 2).expect(200);
      expect((await bundle(attendee)).voteCredits).toEqual({ total: 4, spent: 4 });
    });

    it('keeps the votes through a switch to interest and back', async () => {
      await vote(attendee, a, 2).expect(200);
      await settings({ pitchVoting: 'interest' }).expect(200);
      await vote(attendee, a, 3).expect(409);
      await attendee.put(`/api/e/testconf/proposals/${a}/interest`).expect(204);
      await settings({ pitchVoting: 'quadratic' }).expect(200);
      expect(await pitch(attendee, a)).toMatchObject({
        voteCount: 2,
        myVotes: 2,
        interested: true,
      });
    });

    it('exports the totals and the settings', async () => {
      await vote(attendee, a, 2).expect(200);
      const dump = (await admin.get('/api/e/testconf/export.json').expect(200)).body;
      expect(dump.event).toMatchObject({ pitchVoting: 'quadratic', pitchVoteCredits: 10 });
      expect(dump.proposals.find((p: { id: number }) => p.id === a).voteCount).toBe(2);
    });
  });
});
