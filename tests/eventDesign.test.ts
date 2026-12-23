import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { actorWithRole, makeHarness, seedEvent, type Harness } from './helpers.js';

/**
 * An event's design is the organiser's: one setting, seen by everyone who
 * opens the event, with a second that says whether a person may pick another
 * for themselves. The server stores both and hands them out; which design a
 * browser ends up drawing is decided there (`tests/design.test.ts`).
 */
describe('an event says which design it is shown in', () => {
  let harness: Harness;

  beforeEach(() => {
    harness = makeHarness();
    seedEvent(harness.db, { slug: 'testconf' });
  });
  afterEach(() => harness.close());

  it('is standard, with own choices allowed, until an organiser says otherwise', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    const res = await admin.get('/api/e/testconf/bundle').expect(200);
    expect(res.body.event.design).toBe('standard');
    expect(res.body.event.designOverridable).toBe(true);
  });

  it("takes the organiser's choice, and shows it to an attendee", async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    const saved = await admin
      .patch('/api/e/testconf/settings')
      .send({ design: 'alternative', designOverridable: false })
      .expect(200);
    expect(saved.body.design).toBe('alternative');
    expect(saved.body.designOverridable).toBe(false);

    const attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    const res = await attendee.get('/api/e/testconf/bundle').expect(200);
    expect(res.body.event.design).toBe('alternative');
    expect(res.body.event.designOverridable).toBe(false);
  });

  it('refuses a design this version does not have', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    await admin.patch('/api/e/testconf/settings').send({ design: 'brutalist' }).expect(400);
  });

  it('is not an attendee’s to set', async () => {
    const attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    await attendee.patch('/api/e/testconf/settings').send({ design: 'alternative' }).expect(403);
  });

  it('reads a stored design that no longer exists as standard', async () => {
    harness.db.prepare("UPDATE events SET design = 'retired' WHERE slug = 'testconf'").run();
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    const res = await admin.get('/api/e/testconf/bundle').expect(200);
    expect(res.body.event.design).toBe('standard');
  });

  it('writes both to the audit log', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    await admin
      .patch('/api/e/testconf/settings')
      .send({ design: 'alternative', designOverridable: false })
      .expect(200);
    const log = await admin.get('/api/e/testconf/audit').expect(200);
    expect(log.body.entries[0].changes).toEqual(
      expect.arrayContaining([
        { field: 'design', from: 'standard', to: 'alternative' },
        { field: 'designOverridable', from: true, to: false },
      ]),
    );
  });

  it('travels in an export', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    await admin.patch('/api/e/testconf/settings').send({ design: 'alternative' }).expect(200);
    const res = await admin.get('/api/e/testconf/export.json').expect(200);
    expect(res.body.event.design).toBe('alternative');
    expect(res.body.event.designOverridable).toBe(true);
  });
});
