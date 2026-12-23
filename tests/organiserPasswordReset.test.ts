import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentFor, makeHarness, type Agent, type Harness } from './helpers.js';

/**
 * D9. An organiser who forgot the organiser password and lost the browser
 * that held the role had no way back in, and neither did the host. The host
 * can now replace that one password, with the instance password.
 */
describe('the host resets a locked-out event’s organiser password', () => {
  let harness: Harness;
  let host: Agent;

  const KEY = 'instance-pw';
  const reset = (slug: string, key: string | null = KEY) => {
    const req = host.post(`/api/events/${slug}/organiser-password`);
    return key === null ? req : req.set('X-Instance-Key', key);
  };
  const login = async (password: string) => {
    const agent = agentFor(harness);
    await agent.get('/api/me');
    return agent.post('/api/e/locked/auth').send({ password, displayName: `p-${password}` });
  };

  beforeEach(async () => {
    harness = makeHarness();
    host = agentFor(harness);
    await agentFor(harness)
      .post('/api/events')
      .set('X-Instance-Key', KEY)
      .send({
        slug: 'locked',
        name: 'Locked out',
        timezone: 'Europe/Berlin',
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        viewerPassword: 'viewer-pw',
        userPassword: 'attendee-pw',
        adminPassword: 'forgotten-pw',
      })
      .expect(201);
  });
  afterEach(() => harness.close());

  it('returns a new password that grants organiser, and retires the old one', async () => {
    const res = await reset('locked');
    expect(res.status).toBe(200);
    const fresh = res.body.adminPassword as string;
    expect(fresh).toMatch(/^[a-z]+(-[a-z]+){3}$/);

    const withNew = await login(fresh);
    expect(withNew.status).toBe(200);
    expect(JSON.stringify(withNew.body)).toContain('admin');
    expect((await login('forgotten-pw')).status).not.toBe(200);
  });

  it('leaves the other two passwords alone', async () => {
    await reset('locked');
    expect((await login('viewer-pw')).status).toBe(200);
    expect((await login('attendee-pw')).status).toBe(200);
  });

  it('gives the host no role by itself', async () => {
    await reset('locked');
    const me = await host.get('/api/me');
    expect(JSON.stringify(me.body)).not.toContain('admin');
  });

  it('needs the instance password, and an event that exists', async () => {
    expect((await reset('locked', 'wrong')).status).toBe(403);
    expect((await reset('locked', null)).status).toBe(403);
    expect((await reset('no-such-event')).status).toBe(404);
  });

  it('is refused to an event invite', async () => {
    const minted = await host.post('/api/event-invites').set('X-Instance-Key', KEY).send({});
    const res = await host
      .post('/api/events/locked/organiser-password')
      .set('X-Event-Invite', minted.body.token as string);
    expect(res.status).toBe(403);
  });

  it('writes a row in the event’s own log', async () => {
    await reset('locked');
    const rows = harness.db
      .prepare(
        "SELECT event_id FROM audit WHERE action = 'admin_password_reset' AND event_id IS NOT NULL",
      )
      .all();
    expect(rows).toHaveLength(1);
  });
});
