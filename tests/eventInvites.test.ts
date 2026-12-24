import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentFor, makeHarness, type Agent, type Harness } from './helpers.js';

/**
 * D9. An event invite is the one right the instance password was being shared
 * for — create a single event — without the rest of what that password opens.
 */
describe('event invites', () => {
  let harness: Harness;
  let host: Agent;
  let guest: Agent;

  const KEY = 'instance-pw';
  const event = (slug: string) => ({
    slug,
    name: 'An event',
    timezone: 'Europe/Berlin',
    startDate: '2026-06-01',
    endDate: '2026-06-02',
  });
  const mint = async (body: Record<string, unknown> = {}) => {
    const res = await host.post('/api/event-invites').set('X-Instance-Key', KEY).send(body);
    expect(res.status).toBe(201);
    return res.body as { token: string; invite: { id: number; state: string } };
  };
  const list = async () =>
    (await host.get('/api/event-invites').set('X-Instance-Key', KEY)).body as {
      id: number;
      state: string;
      usedEvent: { slug: string } | null;
    }[];

  beforeEach(() => {
    harness = makeHarness();
    host = agentFor(harness);
    guest = agentFor(harness);
  });
  afterEach(() => harness.close());

  it('creates one event and makes its holder the admin', async () => {
    const { token } = await mint();
    const res = await guest.post('/api/events').set('X-Event-Invite', token).send(event('first'));
    expect(res.status).toBe(201);

    const me = await guest.get('/api/me');
    expect(JSON.stringify(me.body)).toContain('admin');

    const [invite] = await list();
    expect(invite.state).toBe('used');
    expect(invite.usedEvent?.slug).toBe('first');
  });

  it('refuses a second event on the same invite', async () => {
    const { token } = await mint();
    await guest.post('/api/events').set('X-Event-Invite', token).send(event('first'));
    const res = await guest.post('/api/events').set('X-Event-Invite', token).send(event('second'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('invite_used');
    expect(harness.db.prepare('SELECT COUNT(*) AS n FROM events').get()).toEqual({ n: 1 });
  });

  it('stays open when the creation fails', async () => {
    const { token } = await mint();
    await host.post('/api/events').set('X-Instance-Key', KEY).send(event('taken'));

    const clash = await guest.post('/api/events').set('X-Event-Invite', token).send(event('taken'));
    expect(clash.status).toBe(409);
    const invalid = await guest
      .post('/api/events')
      .set('X-Event-Invite', token)
      .send({ ...event('fine'), endDate: '2026-05-01' });
    expect(invalid.status).toBe(400);

    const ok = await guest.post('/api/events').set('X-Event-Invite', token).send(event('fine'));
    expect(ok.status).toBe(201);
  });

  it('stores a hash, never the token', async () => {
    const { token } = await mint();
    const dump = JSON.stringify(harness.db.prepare('SELECT * FROM event_invites').all());
    expect(dump).not.toContain(token);
  });

  it('opens nothing but event creation', async () => {
    const { token } = await mint();
    const backup = await guest
      .post('/api/backup')
      .set('X-Event-Invite', token)
      .send({ passphrase: 'a-long-enough-passphrase' });
    expect(backup.status).toBe(403);
    const another = await guest.post('/api/event-invites').set('X-Event-Invite', token).send({});
    expect(another.status).toBe(403);
    const listing = await guest.get('/api/event-invites').set('X-Event-Invite', token);
    expect(listing.status).toBe(403);
  });

  it('holds a slug-bound invite to its slug', async () => {
    const { token } = await mint({ slug: 'spring-camp' });
    const other = await guest.post('/api/events').set('X-Event-Invite', token).send(event('other'));
    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('invite_slug');
    const ok = await guest
      .post('/api/events')
      .set('X-Event-Invite', token)
      .send(event('spring-camp'));
    expect(ok.status).toBe(201);
  });

  it('refuses a revoked invite, and will not revoke a used one', async () => {
    const first = await mint();
    const revoked = await host
      .delete(`/api/event-invites/${first.invite.id}`)
      .set('X-Instance-Key', KEY);
    expect(revoked.body.state).toBe('revoked');
    const res = await guest
      .post('/api/events')
      .set('X-Event-Invite', first.token)
      .send(event('nope'));
    expect(res.body.error.code).toBe('invite_revoked');

    const missing = await host.delete('/api/event-invites/abc').set('X-Instance-Key', KEY);
    expect(missing.status).toBe(404);

    const second = await mint();
    await guest.post('/api/events').set('X-Event-Invite', second.token).send(event('made'));
    const late = await host
      .delete(`/api/event-invites/${second.invite.id}`)
      .set('X-Instance-Key', KEY);
    expect(late.status).toBe(409);
  });

  it('refuses an expired invite', async () => {
    const { token, invite } = await mint({ expiresInDays: 1 });
    harness.db
      .prepare('UPDATE event_invites SET expires_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', invite.id);
    const res = await guest.post('/api/events').set('X-Event-Invite', token).send(event('late'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('invite_expired');
  });

  it('answers the form before it is filled in', async () => {
    const { token } = await mint({ slug: 'spring-camp', note: 'for Dana' });
    const ok = await guest.get('/api/event-invites/current').set('X-Event-Invite', token);
    expect(ok.status).toBe(200);
    expect(ok.body.slug).toBe('spring-camp');
    expect(JSON.stringify(ok.body)).not.toContain('Dana');
  });

  it('counts wrong tokens against the auth budget and audits them', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await guest
        .post('/api/events')
        .set('X-Event-Invite', `wrong-${i}`)
        .send(event('guess'));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('invite_unknown');
    }
    const res = await guest
      .post('/api/events')
      .set('X-Event-Invite', 'wrong-again')
      .send(event('guess'));
    expect(res.status).toBe(429);
    const rows = harness.db
      .prepare("SELECT event_id FROM audit WHERE action = 'event_invite_failed'")
      .all() as { event_id: number | null }[];
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.event_id === null)).toBe(true);
  });

  it('is spent by an import, but not by a dry run', async () => {
    const { token } = await mint();
    const doc = { event: event('imported') };
    const dry = await guest
      .post('/api/events/import?dryRun=1')
      .set('X-Event-Invite', token)
      .send(doc);
    expect(dry.status).toBe(200);
    expect((await list())[0].state).toBe('open');

    const real = await guest.post('/api/events/import').set('X-Event-Invite', token).send(doc);
    expect(real.status).toBe(201);
    expect((await list())[0].state).toBe('used');

    const again = await guest
      .post('/api/events/import')
      .set('X-Event-Invite', token)
      .send({ event: event('imported-twice') });
    expect(again.status).toBe(403);
  });

  it('will not mint an invite for an address that is taken', async () => {
    await host.post('/api/events').set('X-Instance-Key', KEY).send(event('taken'));
    const res = await host
      .post('/api/event-invites')
      .set('X-Instance-Key', KEY)
      .send({ slug: 'taken' });
    expect(res.status).toBe(409);
  });
});
