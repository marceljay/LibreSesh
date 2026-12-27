import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { effectiveSessionColor, parseSessionColor } from '../server/src/shared/sessionColor.js';
import { actorWithRole, makeHarness, seedEvent, type Harness } from './helpers.js';

describe('where a session’s colour comes from', () => {
  it('is the setting, or rooms when the event has none of the chosen kind', () => {
    expect(effectiveSessionColor('track', { tracks: 2, formats: 0 })).toBe('track');
    expect(effectiveSessionColor('format', { tracks: 2, formats: 0 })).toBe('room');
    expect(effectiveSessionColor('track', { tracks: 0, formats: 3 })).toBe('room');
    expect(effectiveSessionColor('format', { tracks: 0, formats: 3 })).toBe('format');
  });

  it('reads an unknown value as room', () => {
    expect(parseSessionColor('speaker')).toBe('room');
  });
});

describe('the Session colours setting', () => {
  let harness: Harness;
  beforeEach(() => {
    harness = makeHarness();
    seedEvent(harness.db, { slug: 'testconf' });
  });
  afterEach(() => harness.close());

  it('is room until an organiser changes it, for everyone, on the record', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    const before = await admin.get('/api/e/testconf/bundle').expect(200);
    expect(before.body.event.sessionColor).toBe('room');

    await admin.patch('/api/e/testconf/settings').send({ sessionColor: 'format' }).expect(200);

    const attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    const after = await attendee.get('/api/e/testconf/bundle').expect(200);
    expect(after.body.event.sessionColor).toBe('format');
    const log = await admin.get('/api/e/testconf/audit').expect(200);
    expect(log.body.entries[0].changes).toEqual([
      { field: 'sessionColor', from: 'room', to: 'format' },
    ]);
    const doc = await admin.get('/api/e/testconf/export.json').expect(200);
    expect(doc.body.event.sessionColor).toBe('format');
  });

  it('refuses a source that does not exist, and an attendee', async () => {
    const admin = await actorWithRole(harness, 'testconf', 'admin-pw');
    await admin.patch('/api/e/testconf/settings').send({ sessionColor: 'speaker' }).expect(400);
    const attendee = await actorWithRole(harness, 'testconf', 'user-pw');
    await attendee.patch('/api/e/testconf/settings').send({ sessionColor: 'track' }).expect(403);
  });
});
