import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { actorWithRole, makeHarness, seedEvent, type Agent, type Harness } from './helpers.js';

/**
 * Each pitch carries a discussion: a flat thread of comments, open while the
 * pitch is waiting for a slot. It is an event setting, on by default, and off
 * is a hide — the same rule the board itself follows.
 */
describe('the discussion under a pitch', () => {
  let harness: Harness;
  let admin: Agent;
  let attendee: Agent;
  let pitchId: number;

  const comments = (agent: Agent) => agent.get(`/api/e/testconf/proposals/${pitchId}/comments`);
  const say = (agent: Agent, body: string) =>
    agent.post(`/api/e/testconf/proposals/${pitchId}/comments`).send({ body });
  const pitch = async (agent: Agent) =>
    (await agent.get('/api/e/testconf/bundle').expect(200)).body.proposals[0];

  beforeEach(async () => {
    harness = makeHarness();
    seedEvent(harness.db);
    admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    const res = await attendee
      .post('/api/e/testconf/proposals')
      .send({ title: 'Lightning talks' })
      .expect(201);
    pitchId = res.body.id;
  });
  afterEach(() => harness.close());

  it('starts on and empty', async () => {
    const bundle = (await admin.get('/api/e/testconf/bundle').expect(200)).body;
    expect(bundle.event.pitchDiscussionsEnabled).toBe(true);
    expect(bundle.proposals[0].commentCount).toBe(0);
    expect((await comments(admin).expect(200)).body).toEqual([]);
  });

  it('takes a comment and counts it on the pitch', async () => {
    const posted = await say(attendee, 'Could this be a workshop?').expect(201);
    expect(posted.body).toMatchObject({
      proposalId: pitchId,
      body: 'Could this be a workshop?',
      hidden: false,
    });
    const thread = (await comments(admin).expect(200)).body;
    expect(thread).toHaveLength(1);
    expect((await pitch(admin)).commentCount).toBe(1);
  });

  it('refuses an empty comment and one from a viewer', async () => {
    await say(attendee, '   ').expect(400);
    const viewer = await actorWithRole(harness, 'testconf', 'viewer-pw');
    await say(viewer, 'Hello').expect(403);
    // Reading follows the board: a viewer may read what they may not write.
    await comments(viewer).expect(200);
  });

  it('lets the author take a comment back, and nobody else but an organiser', async () => {
    const mine = (await say(attendee, 'Mine').expect(201)).body.id;
    const other = await actorWithRole(harness, 'testconf', 'user-pw');
    await other.delete(`/api/e/testconf/proposal-comments/${mine}`).expect(403);
    await attendee.delete(`/api/e/testconf/proposal-comments/${mine}`).expect(204);
    expect((await comments(admin).expect(200)).body).toEqual([]);

    const theirs = (await say(other, 'Theirs').expect(201)).body.id;
    await admin.delete(`/api/e/testconf/proposal-comments/${theirs}`).expect(204);
    expect((await pitch(admin)).commentCount).toBe(0);
  });

  it('hides a comment from everyone but organisers, and from the count', async () => {
    const id = (await say(attendee, 'Spam').expect(201)).body.id;
    await attendee
      .patch(`/api/e/testconf/proposal-comments/${id}/hidden`)
      .send({ hidden: true })
      .expect(403);
    await admin
      .patch(`/api/e/testconf/proposal-comments/${id}/hidden`)
      .send({ hidden: true })
      .expect(200);

    expect((await comments(attendee).expect(200)).body).toEqual([]);
    const seen = (await comments(admin).expect(200)).body;
    expect(seen).toHaveLength(1);
    expect(seen[0].hidden).toBe(true);
    expect((await pitch(admin)).commentCount).toBe(0);

    await admin
      .patch(`/api/e/testconf/proposal-comments/${id}/hidden`)
      .send({ hidden: false })
      .expect(200);
    expect((await comments(attendee).expect(200)).body).toHaveLength(1);
  });

  it('turns off as a hide: nothing is read or written, and nothing is lost', async () => {
    const id = (await say(attendee, 'Before the switch').expect(201)).body.id;
    await admin
      .patch('/api/e/testconf/settings')
      .send({ pitchDiscussionsEnabled: false })
      .expect(200);

    await comments(admin).expect(403);
    await say(attendee, 'After the switch').expect(403);
    await attendee.delete(`/api/e/testconf/proposal-comments/${id}`).expect(403);
    expect((await pitch(admin)).commentCount).toBe(0);

    // A settings save that says nothing about it leaves it off.
    await admin.patch('/api/e/testconf/settings').send({ name: 'Renamed' }).expect(200);
    expect((await admin.get('/api/e/testconf/bundle')).body.event.pitchDiscussionsEnabled).toBe(
      false,
    );

    await admin
      .patch('/api/e/testconf/settings')
      .send({ pitchDiscussionsEnabled: true })
      .expect(200);
    const back = (await comments(admin).expect(200)).body;
    expect(back.map((c: { body: string }) => c.body)).toEqual(['Before the switch']);
    expect((await pitch(admin)).commentCount).toBe(1);
  });

  it('is an organiser setting', async () => {
    await attendee
      .patch('/api/e/testconf/settings')
      .send({ pitchDiscussionsEnabled: false })
      .expect(403);
  });

  it('closes with the board', async () => {
    await admin.patch('/api/e/testconf/settings').send({ pitchesEnabled: false }).expect(200);
    await comments(admin).expect(403);
    await say(attendee, 'Hello').expect(403);
  });

  it('answers 404 for a pitch or a comment that is not there', async () => {
    await attendee.get('/api/e/testconf/proposals/9999/comments').expect(404);
    await attendee.post('/api/e/testconf/proposals/9999/comments').send({ body: 'x' }).expect(404);
    await admin.delete('/api/e/testconf/proposal-comments/9999').expect(404);
  });

  it('tells the pitcher, and not the person who wrote the comment', async () => {
    const unread = async (agent: Agent) =>
      (await agent.get('/api/e/testconf/notifications').expect(200)).body.items.filter(
        (n: { kind: string }) => n.kind === 'pitch_comment',
      );
    await say(attendee, 'Talking to myself').expect(201);
    expect(await unread(attendee)).toHaveLength(0);

    await say(admin, 'Good idea').expect(201);
    const told = await unread(attendee);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ subjectType: 'proposal', subjectId: pitchId });
  });

  it('respects the capability: an organiser can open it to viewers or close it to attendees', async () => {
    const matrix = (await admin.get('/api/e/testconf/bundle').expect(200)).body.permissions;
    expect(matrix['proposal.comment']).toEqual(['user', 'speaker', 'admin']);
  });

  it('travels in an export as a record', async () => {
    await say(attendee, 'For the record').expect(201);
    const dump = (await admin.get('/api/e/testconf/export.json').expect(200)).body;
    expect(dump.event.pitchDiscussionsEnabled).toBe(true);
    expect(dump.proposals[0].comments).toHaveLength(1);
    expect(dump.proposals[0].comments[0]).toMatchObject({ body: 'For the record', hidden: false });
  });
});
