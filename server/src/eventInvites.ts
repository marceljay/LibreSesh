import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

import { audit } from './audit.js';
import { tryInstanceKey } from './auth.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { HttpError, tooManyRequests } from './errors.js';
import { isAnonymous } from './identity.js';
import { keysFor, LIMITS, type RateLimiter } from './ratelimit.js';
import type { EventInviteDto, EventInviteState } from './shared/types.js';

/**
 * Event invites (D9): a link that lets its holder create exactly one event.
 *
 * The instance password opens two things of very different weight — creating
 * an event, and downloading the whole database under a passphrase the caller
 * chooses. A host who wanted to delegate the first had to hand over the
 * second with it. An invite is the first alone: `POST /events` and
 * `POST /events/import` accept it in place of the password, `POST /backup`
 * and the invite routes themselves do not.
 *
 * What it is, exactly:
 *
 * - **A bearer token**, 256 random bits, shown once when minted. Only its
 *   SHA-256 is stored, so the table can sit in a backup without the unused
 *   invites in it being usable by whoever reads the file.
 * - **Single use.** It is marked used in the same transaction that inserts
 *   the event. A submission that fails — slug taken, validation — rolls back
 *   and leaves the invite open.
 * - **Short-lived and revocable.** It expires (seven days unless the host
 *   says otherwise) and an unused one can be revoked.
 * - **Optionally bound to a slug**, in which case it creates that event and
 *   no other.
 *
 * It grants no role anywhere and reads nothing. The person who uses it
 * becomes admin of the event they create, exactly as with the password.
 */

export const INVITE_HEADER = 'X-Event-Invite';
export const INVITE_DEFAULT_DAYS = 7;
export const INVITE_MAX_DAYS = 90;

export interface EventInviteRow {
  id: number;
  token_hash: string;
  note: string | null;
  slug: string | null;
  created_at: string;
  created_by: number | null;
  expires_at: string;
  used_at: string | null;
  used_event_id: number | null;
  revoked_at: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set when this request was let in by an invite rather than by the
       *  instance password; the handler must consume it with the event. */
      eventInvite?: EventInviteRow;
    }
  }
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export function inviteState(row: EventInviteRow, now = new Date()): EventInviteState {
  if (row.used_at !== null) return 'used';
  if (row.revoked_at !== null) return 'revoked';
  if (row.expires_at <= now.toISOString()) return 'expired';
  return 'open';
}

const REFUSALS: Record<Exclude<EventInviteState, 'open'> | 'unknown', string> = {
  unknown: 'This invite link is not valid',
  used: 'This invite link has already been used to create an event',
  revoked: 'This invite link has been withdrawn',
  expired: 'This invite link has expired',
};

/** `invite_unknown`, `invite_used`, `invite_revoked`, `invite_expired`. */
const refusal = (state: keyof typeof REFUSALS): HttpError =>
  new HttpError(403, `invite_${state}`, `${REFUSALS[state]} — ask the host for a new one`);

export function toInviteDto(db: Db, row: EventInviteRow): EventInviteDto {
  const event =
    row.used_event_id === null
      ? undefined
      : db
          .prepare<[number], { slug: string; name: string }>(
            'SELECT slug, name FROM events WHERE id = ?',
          )
          .get(row.used_event_id);
  return {
    id: row.id,
    note: row.note,
    slug: row.slug,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    usedEvent: event ?? null,
    revokedAt: row.revoked_at,
    state: inviteState(row),
  };
}

export const getInvite = (db: Db, id: number): EventInviteRow | undefined =>
  db.prepare<[number], EventInviteRow>('SELECT * FROM event_invites WHERE id = ?').get(id);

export const listInvites = (db: Db): EventInviteRow[] =>
  db.prepare<[], EventInviteRow>('SELECT * FROM event_invites ORDER BY id DESC').all();

/** Mint one. The returned `token` is the only copy there will ever be. */
export function mintInvite(
  db: Db,
  opts: { note?: string; slug?: string; expiresInDays?: number; identityId: number | null },
): { row: EventInviteRow; token: string } {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const days = opts.expiresInDays ?? INVITE_DEFAULT_DAYS;
  const info = db
    .prepare(
      `INSERT INTO event_invites (token_hash, note, slug, created_at, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      hashToken(token),
      opts.note ?? null,
      opts.slug ?? null,
      now.toISOString(),
      opts.identityId,
      new Date(now.getTime() + days * 86_400_000).toISOString(),
    );
  const id = Number(info.lastInsertRowid);
  audit(db, {
    identityId: opts.identityId,
    eventId: null,
    action: 'event_invite_create',
    entity: 'event_invite',
    entityId: id,
  });
  return { row: getInvite(db, id) as EventInviteRow, token };
}

/** Withdraw an invite nobody has used. False when it was used already. */
export function revokeInvite(db: Db, row: EventInviteRow, identityId: number | null): boolean {
  if (row.used_at !== null) return false;
  if (row.revoked_at !== null) return true;
  db.prepare('UPDATE event_invites SET revoked_at = ? WHERE id = ? AND used_at IS NULL').run(
    new Date().toISOString(),
    row.id,
  );
  audit(db, {
    identityId,
    eventId: null,
    action: 'event_invite_revoke',
    entity: 'event_invite',
    entityId: row.id,
  });
  return true;
}

/**
 * One attempt at an invite token, on the same budget as the instance password.
 *
 * A wrong token is a guess at a credential and is counted and audited like
 * one: five per identity and per address a quarter hour, an
 * `event_invite_failed` row with no event id. A token that names a real but
 * spent invite is refused the same way, but told why — whoever holds the
 * token already holds the link, so "used" and "expired" tell a guesser
 * nothing and save the invited person a confused email.
 *
 * Returns the open invite, or throws the refusal.
 */
export function tryInvite(
  ctx: { db: Db; limiter: RateLimiter },
  req: Request,
  res: Response,
): EventInviteRow {
  const keys = keysFor('auth', req);
  let retryAfter = 0;
  for (const key of keys) retryAfter = Math.max(retryAfter, ctx.limiter.consume(key, LIMITS.auth));
  if (retryAfter > 0) {
    res.setHeader('Retry-After', String(retryAfter));
    throw tooManyRequests('Too many attempts with an invite link — wait a moment');
  }

  const token = req.get(INVITE_HEADER);
  const row =
    typeof token === 'string' && token !== ''
      ? ctx.db
          .prepare<[string], EventInviteRow>('SELECT * FROM event_invites WHERE token_hash = ?')
          .get(hashToken(token))
      : undefined;
  const state = row ? inviteState(row) : 'unknown';
  if (!row || state !== 'open') {
    audit(ctx.db, {
      identityId: isAnonymous(req.identity) ? null : req.identity.id,
      eventId: null,
      action: 'event_invite_failed',
      entity: 'event_invite',
      entityId: row?.id ?? null,
    });
    throw refusal(state as keyof typeof REFUSALS);
  }
  for (const key of keys) ctx.limiter.refund(key, LIMITS.auth);
  return row;
}

/**
 * The check on a route that makes an event: the instance password, or an
 * invite.
 *
 * The password wins when both are sent, so a host testing a link while their
 * client still sends the password does not spend the link. With an invite the
 * handler finds it on `req.eventInvite` and owes two calls:
 * {@link assertInviteAllows} before it writes, {@link consumeInvite} in the
 * transaction that inserts the event.
 */
export function requireEventCreation(ctx: { db: Db; config: Config; limiter: RateLimiter }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (req.get('X-Instance-Key') === undefined && req.get(INVITE_HEADER) !== undefined) {
        req.eventInvite = tryInvite(ctx, req, res);
      } else if (!tryInstanceKey(ctx, req, res)) {
        next(new HttpError(403, 'forbidden', 'Wrong instance password'));
        return;
      }
    } catch (err) {
      next(err);
      return;
    }
    next();
  };
}

/** Refuse a slug other than the one the invite was made for. */
export function assertInviteAllows(invite: EventInviteRow | undefined, slug: string): void {
  if (invite?.slug == null || invite.slug === slug) return;
  throw new HttpError(
    403,
    'invite_slug',
    `This invite link is for the event address “${invite.slug}” and cannot create another`,
    { slug: invite.slug },
  );
}

/**
 * Spend the invite on the event it just made. Call inside the transaction
 * that inserted the event: the `WHERE` re-checks that it is still open, and a
 * lost race throws, which rolls the event back with it.
 */
export function consumeInvite(
  db: Db,
  invite: EventInviteRow,
  eventId: number,
  identityId: number,
): void {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `UPDATE event_invites SET used_at = ?, used_event_id = ?
       WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
    )
    .run(now, eventId, invite.id, now);
  if (info.changes !== 1) throw refusal('used');
  audit(db, {
    identityId,
    eventId: null,
    action: 'event_invite_use',
    entity: 'event_invite',
    entityId: invite.id,
  });
}
