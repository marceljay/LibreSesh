import { Router } from 'express';
import { atLeast, requireWritable } from '../auth.js';
import { audit } from '../audit.js';
import type { Ctx } from '../context.js';
import type { EventRow, ProposalCommentRow, ProposalRow } from '../db.js';
import { conflict, forbidden, notFound } from '../errors.js';
import { NameResolver } from '../eventIdentity.js';
import { toProposalCommentDto } from '../mappers.js';
import { mentionedIdentities, notify } from '../notifications.js';
import { requireCapability } from '../permissions.js';
import { limit } from '../ratelimit.js';
import { hiddenSchema, parse, proposalCommentSchema } from '../validation.js';

/**
 * The discussion under a pitch: one flat thread of plain-text comments.
 *
 * Reading follows the board — whoever can open the event can read a thread.
 * Writing is `proposal.comment`. An organiser hides a comment with
 * `contribution.moderate`, the same switch that hides a contribution, because
 * "who may moderate what people write" is one decision and not one per place
 * they can write it.
 *
 * Two event switches close it. With the board off (`pitches_enabled`) or
 * discussions off (`pitch_discussions_enabled`) every route here answers 403:
 * both are a hide, so the rows stay and come back with the switch.
 */
export function proposalCommentRoutes(ctx: Ctx): Router {
  const router = Router({ mergeParams: true });

  const assertOpen = (event: EventRow): void => {
    if (event.pitches_enabled !== 1) throw forbidden('This event is not running a pitch board');
    if (event.pitch_discussions_enabled !== 1) {
      throw forbidden('Discussions on pitches are turned off for this event');
    }
  };

  const loadProposal = (eventId: number, id: number): ProposalRow => {
    const row = ctx.db
      .prepare<[number, number], ProposalRow>(
        'SELECT * FROM proposals WHERE id = ? AND event_id = ? AND deleted_at IS NULL',
      )
      .get(id, eventId);
    if (!row) throw notFound('No such proposal');
    return row;
  };

  /** Comments are addressed by id at event scope, so the row's pitch is
   *  checked against this event before anything touches it. */
  const load = (eventId: number, id: number): ProposalCommentRow => {
    const row = ctx.db
      .prepare<[number, number], ProposalCommentRow>(
        `SELECT pc.* FROM proposal_comments pc
           JOIN proposals p ON p.id = pc.proposal_id
          WHERE pc.id = ? AND p.event_id = ? AND pc.deleted_at IS NULL AND p.deleted_at IS NULL`,
      )
      .get(id, eventId);
    if (!row) throw notFound('No such comment');
    return row;
  };

  const dtoFor = (row: ProposalCommentRow, eventId: number) =>
    toProposalCommentDto(row, new NameResolver(ctx.db, eventId).get(row.created_by));

  router.get('/proposals/:id/comments', (req, res) => {
    assertOpen(req.event);
    const proposal = loadProposal(req.event.id, Number(req.params.id));
    const names = new NameResolver(ctx.db, req.event.id);
    const rows = ctx.db
      .prepare<[number, number], ProposalCommentRow>(
        `SELECT * FROM proposal_comments
          WHERE proposal_id = ? AND deleted_at IS NULL AND (? = 1 OR hidden = 0)
          ORDER BY created_at, id`,
      )
      .all(proposal.id, atLeast(req.role, 'admin') ? 1 : 0);
    res.json(rows.map((row) => toProposalCommentDto(row, names.get(row.created_by))));
  });

  router.post(
    '/proposals/:id/comments',
    requireCapability(ctx.db, 'proposal.comment'),
    requireWritable,
    limit(ctx.limiter, 'contribution'),
    (req, res) => {
      assertOpen(req.event);
      const proposal = loadProposal(req.event.id, Number(req.params.id));
      // Once it has a slot the talk moves to the session, which has notes and
      // questions of its own. The thread stays readable; it stops growing.
      if (proposal.placed_session_id !== null) {
        throw conflict('That pitch is on the grid — add to the session instead', 'placed');
      }
      const body = parse(proposalCommentSchema, req.body);
      const info = ctx.db
        .prepare(
          `INSERT INTO proposal_comments (proposal_id, body, created_by, created_at, hidden)
           VALUES (?, ?, ?, ?, 0)`,
        )
        .run(proposal.id, body.body, req.identity.id, new Date().toISOString());
      const dto = dtoFor(load(req.event.id, Number(info.lastInsertRowid)), req.event.id);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'create',
        entity: 'proposal_comment',
        entityId: dto.id,
      });
      ctx.broker.publish(req.event.slug, 'proposal_comment.created', dto);

      // The pitcher hears about every comment; anyone else only when named.
      // One line each: a pitcher mentioned in a comment on their own pitch is
      // told once, as a mention, which says more.
      const ping = (identityId: number, id: number | null): void => {
        if (id !== null) ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {});
      };
      const mentioned = mentionedIdentities(ctx.db, req.event.id, body.body);
      for (const identityId of mentioned) {
        ping(
          identityId,
          notify(ctx.db, {
            eventId: req.event.id,
            identityId,
            kind: 'mention',
            subjectType: 'proposal',
            subjectId: proposal.id,
            title: `${dto.createdByName} mentioned you under the pitch “${proposal.title}”`,
            body: body.body,
            actorId: req.identity.id,
          }),
        );
      }
      if (!mentioned.includes(proposal.created_by)) {
        ping(
          proposal.created_by,
          notify(ctx.db, {
            eventId: req.event.id,
            identityId: proposal.created_by,
            kind: 'pitch_comment',
            subjectType: 'proposal',
            subjectId: proposal.id,
            title: `${dto.createdByName} commented on your pitch “${proposal.title}”`,
            body: body.body,
            actorId: req.identity.id,
          }),
        );
      }

      res.status(201).json(dto);
    },
  );

  router.delete(
    '/proposal-comments/:id',
    requireCapability(ctx.db, 'proposal.comment'),
    requireWritable,
    limit(ctx.limiter, 'write'),
    (req, res) => {
      assertOpen(req.event);
      const row = load(req.event.id, Number(req.params.id));
      if (!atLeast(req.role, 'admin') && row.created_by !== req.identity.id) {
        throw forbidden('That is not yours to delete');
      }
      ctx.db
        .prepare('UPDATE proposal_comments SET deleted_at = ? WHERE id = ?')
        .run(new Date().toISOString(), row.id);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'delete',
        entity: 'proposal_comment',
        entityId: row.id,
      });
      ctx.broker.publish(req.event.slug, 'proposal_comment.deleted', {
        id: row.id,
        proposalId: row.proposal_id,
      });
      res.status(204).end();
    },
  );

  router.patch(
    '/proposal-comments/:id/hidden',
    requireCapability(ctx.db, 'contribution.moderate'),
    requireWritable,
    limit(ctx.limiter, 'write'),
    (req, res) => {
      assertOpen(req.event);
      const row = load(req.event.id, Number(req.params.id));
      const { hidden } = parse(hiddenSchema, req.body);
      ctx.db
        .prepare('UPDATE proposal_comments SET hidden = ? WHERE id = ?')
        .run(hidden ? 1 : 0, row.id);
      const dto = dtoFor(load(req.event.id, row.id), req.event.id);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: hidden ? 'hide' : 'unhide',
        entity: 'proposal_comment',
        entityId: row.id,
      });
      ctx.broker.publish(req.event.slug, 'proposal_comment.hidden', dto);
      res.json(dto);
    },
  );

  return router;
}
