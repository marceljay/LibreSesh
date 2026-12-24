import { Router } from 'express';
import type { Ctx } from '../context.js';
import { assertInviteAllows, consumeInvite, requireEventCreation } from '../eventInvites.js';
import { importEvent } from '../importEvent.js';
import { readImportDocument } from '../importDocument.js';
import { limit } from '../ratelimit.js';

/**
 * Build a new event from a JSON schedule.
 *
 * Instance-password protected, like creating an event by hand: this makes an
 * event rather than editing one, so there is no event admin to ask yet. An
 * event invite (`X-Event-Invite`, D9) stands in for the password here as it
 * does there, and is spent by the import that succeeds.
 *
 *   curl -X POST https://host/api/events/import \
 *     -H 'X-Instance-Key: …' -H 'Content-Type: application/json' \
 *     --data @schedule.json
 *
 * `?dryRun=1` validates and reports without writing. Do that first — the
 * document is usually transcribed rather than exported, and the difference
 * between a right one and a wrong one is invisible until something reads it.
 *
 * An event's own `export.json` is accepted too: it is translated into the
 * authoring document at the door (`importDocument.ts`), and what the
 * translation leaves behind comes back as the first warning.
 */
export function importRoutes(ctx: Ctx): Router {
  const router = Router();

  router.post(
    '/events/import',
    requireEventCreation(ctx),
    limit(ctx.limiter, 'write'),
    (req, res) => {
      const { doc, warnings } = readImportDocument(req.body);
      const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';
      const invite = req.eventInvite;
      assertInviteAllows(invite, doc.event.slug);
      // The import is a transaction of its own; nested here it becomes a
      // savepoint, so the invite is spent only if the whole event landed. A
      // dry run writes nothing and spends nothing.
      const result = ctx.db.transaction(() => {
        const imported = importEvent(ctx.db, ctx.config, doc, {
          actorIdentityId: req.identity.id,
          dryRun,
          warnings,
        });
        if (invite && imported.eventId !== null) {
          consumeInvite(ctx.db, invite, imported.eventId, req.identity.id);
        }
        return imported;
      })();
      res.status(dryRun ? 200 : 201).json(result);
    },
  );

  return router;
}
