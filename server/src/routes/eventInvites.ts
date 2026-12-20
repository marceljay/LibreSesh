import { type Request, Router } from 'express';
import { requireInstanceKey } from '../auth.js';
import type { Ctx } from '../context.js';
import { conflict, notFound } from '../errors.js';
import {
  getInvite,
  listInvites,
  mintInvite,
  revokeInvite,
  toInviteDto,
  tryInvite,
} from '../eventInvites.js';
import { isAnonymous } from '../identity.js';
import { limit } from '../ratelimit.js';
import { slugTaken } from '../slugs.js';
import { createEventInviteSchema, parse } from '../validation.js';

/**
 * Event invites (D9): the host's side, and the one question an invited person
 * may ask.
 *
 * Minting, listing and revoking are the host's and ask for the instance
 * password — an invite cannot make another invite, or it would not be single
 * use. `GET /event-invites/current` is the exception: it takes the invite
 * itself, so the form can say "this link has expired" before somebody fills
 * it in rather than after.
 */
export function eventInviteRoutes(ctx: Ctx): Router {
  const router = Router();
  const actor = (req: Request): number | null =>
    isAnonymous(req.identity) ? null : req.identity.id;

  // Registered before `/:id` routes could ever shadow it. Counted against the
  // `auth` budget inside `tryInvite`, like any attempt at a credential.
  router.get('/event-invites/current', (req, res) => {
    const invite = tryInvite(ctx, req, res);
    // Not the note: that is the host's own label for who the link was for.
    res.json({ slug: invite.slug, expiresAt: invite.expires_at });
  });

  router.get('/event-invites', requireInstanceKey(ctx), (_req, res) => {
    res.json(listInvites(ctx.db).map((row) => toInviteDto(ctx.db, row)));
  });

  router.post(
    '/event-invites',
    requireInstanceKey(ctx),
    limit(ctx.limiter, 'write'),
    (req, res) => {
      const body = parse(createEventInviteSchema, req.body ?? {});
      // An invite for an address that already exists could never be used.
      if (body.slug !== undefined && slugTaken(ctx.db, body.slug)) {
        throw conflict('That slug is already taken', 'slug_taken');
      }
      const { row, token } = mintInvite(ctx.db, { ...body, identityId: actor(req) });
      // The only time the token leaves the server; only its hash is kept.
      res.status(201).json({ invite: toInviteDto(ctx.db, row), token });
    },
  );

  router.delete(
    '/event-invites/:id',
    requireInstanceKey(ctx),
    limit(ctx.limiter, 'write'),
    (req, res) => {
      const row = getInvite(ctx.db, Number(req.params.id));
      if (!row) throw notFound('No such invite');
      if (!revokeInvite(ctx.db, row, actor(req))) {
        throw conflict('That invite has already been used', 'invite_used');
      }
      res.json(toInviteDto(ctx.db, getInvite(ctx.db, row.id)!));
    },
  );

  return router;
}
