import { Router } from 'express';
import { atLeast, requireRole, requireWritable } from '../auth.js';
import { audit } from '../audit.js';
import { announceQuietly } from '../announcer.js';
import { markDirty } from '../nostr/queue.js';
import type { Ctx } from '../context.js';
import type { ProposalDto, Role } from '../shared/types.js';
import type { ProposalRow } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { dateRange } from '../shared/time.js';
import { NameResolver } from '../eventIdentity.js';
import { notify, organiserIdentities } from '../notifications.js';
import { loadSessionDto, proposalCommentCounts, speakerNames, toProposalDto } from '../mappers.js';
import { can, getPermissions, requireCapability } from '../permissions.js';
import { limit } from '../ratelimit.js';
import { resolveSpeaker, setSessionSpeakers, type Actor } from '../speakers.js';
import {
  assertFormatBelongs,
  assertMayPlace,
  assertNoOverlap,
  assertTagsBelong,
  assertValidTimes,
  getRoom,
  getSession,
} from '../sessionRules.js';
import {
  parse,
  placeSchema,
  proposalPatchSchema,
  proposalSchema,
  proposalVotesSchema,
} from '../validation.js';
import { creditsSpent, voteCounts, voteCreditsFor, votesBy } from '../pitchVotes.js';
import { parsePitchVoting, voteCost } from '../shared/pitchVoting.js';

/**
 * The unconference flow: anyone may pitch a session with no room or time, the
 * room shows interest, and an organiser places the popular ones on the grid.
 */
export function proposalRoutes(ctx: Ctx): Router {
  const router = Router({ mergeParams: true });

  /** Who is naming the speaker — see `Actor` in speakers.ts. */
  const actor = (
    req: { event: { id: number }; identity: { id: number }; role: Role },
    existing?: { speaker_id: number | null },
  ): Actor => ({
    identityId: req.identity.id,
    role: req.role,
    creditOthers: can(getPermissions(ctx.db, req.event.id), req.role, 'session.credit_others'),
    alreadyCredited:
      existing?.speaker_id === null || existing === undefined ? [] : [existing.speaker_id],
  });

  const load = (eventId: number, id: number): ProposalRow => {
    const row = ctx.db
      .prepare<[number, number], ProposalRow>(
        'SELECT * FROM proposals WHERE id = ? AND event_id = ? AND deleted_at IS NULL',
      )
      .get(id, eventId);
    if (!row) throw notFound('No such proposal');
    return row;
  };

  /** Rebuild one proposal's DTO for the given viewer. */
  const dtoFor = (row: ProposalRow, viewerId: number) => {
    const tagIds = ctx.db
      .prepare<[number], { tag_id: number }>(
        'SELECT tag_id FROM proposal_tags WHERE proposal_id = ?',
      )
      .all(row.id)
      .map((r) => r.tag_id);
    const count = ctx.db
      .prepare<[number], { n: number }>(
        'SELECT COUNT(*) AS n FROM proposal_interest WHERE proposal_id = ?',
      )
      .get(row.id);
    const mine = ctx.db
      .prepare<[number, number], { proposal_id: number }>(
        'SELECT proposal_id FROM proposal_interest WHERE proposal_id = ? AND identity_id = ?',
      )
      .get(row.id, viewerId);
    return toProposalDto(row, {
      tagIds,
      authorName: new NameResolver(ctx.db, row.event_id).get(row.created_by),
      speakerName:
        row.speaker_id === null
          ? ''
          : (speakerNames(ctx.db, row.event_id).get(row.speaker_id) ?? ''),
      interestCount: count?.n ?? 0,
      interested: mine !== undefined,
      commentCount: proposalCommentCounts(ctx.db, row.event_id, row.id).get(row.id) ?? 0,
      voteCount: voteCounts(ctx.db, row.event_id, row.id).get(row.id) ?? 0,
      myVotes: votesBy(ctx.db, row.event_id, viewerId).get(row.id) ?? 0,
    });
  };

  /** A pitch as the whole room is sent it. `myVotes` is the one field that
   *  says how much one person cares, so a broadcast never carries the
   *  actor's: a stream frame is built for nobody in particular. */
  const forRoom = (dto: ProposalDto): ProposalDto => ({ ...dto, myVotes: 0 });

  /** A preferred day is a wish, but a wish for a day the event does not run on
   *  is a typo nobody would see until an organiser tried to place it. */
  const assertEventDay = (
    event: { start_date: string; end_date: string },
    day: string | null,
  ): void => {
    if (day !== null && !dateRange(event.start_date, event.end_date).includes(day)) {
      throw badRequest('The preferred day is not one of this event’s days');
    }
  };

  const setTags = (proposalId: number, tagIds: number[]) => {
    ctx.db.prepare('DELETE FROM proposal_tags WHERE proposal_id = ?').run(proposalId);
    const insert = ctx.db.prepare(
      'INSERT OR IGNORE INTO proposal_tags (proposal_id, tag_id) VALUES (?, ?)',
    );
    for (const tagId of new Set(tagIds)) insert.run(proposalId, tagId);
  };

  router.post(
    '/proposals',
    requireCapability(ctx.db, 'proposal.create'),
    requireWritable,
    limit(ctx.limiter, 'session'),
    (req, res) => {
      // An event that has turned the board off keeps everything already on it
      // — the hide is not a delete — but stops taking new pitches. Without this
      // a tab left open before the switch could still post to a board nobody
      // can reach.
      if (req.event.pitches_enabled !== 1) {
        throw forbidden('This event is not taking pitches');
      }
      const body = parse(proposalSchema, req.body);
      const tagIds = body.tagIds ?? [];
      assertTagsBelong(ctx.db, req.event.id, tagIds);
      const formatId = body.formatId ?? null;
      assertFormatBelongs(ctx.db, req.event.id, formatId);
      const preferredDay = body.preferredDay ?? null;
      assertEventDay(req.event, preferredDay);

      const now = new Date().toISOString();
      const id = ctx.db.transaction((): number => {
        const speakerId = resolveSpeaker(ctx.db, req.event.id, body, null, actor(req));
        const newId = Number(
          ctx.db
            .prepare(
              `INSERT INTO proposals
                (event_id, title, description, speaker_id, created_by, created_at, updated_at,
                 nostr_optout, format_id, duration_min, preferred_day, preferred_start_min)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              req.event.id,
              body.title,
              body.description ?? '',
              speakerId,
              req.identity.id,
              now,
              now,
              body.nostrOptOut ? 1 : 0,
              formatId,
              body.durationMin ?? null,
              preferredDay,
              body.preferredStartMin ?? null,
            ).lastInsertRowid,
        );
        setTags(newId, tagIds);
        return newId;
      })();

      const dto = dtoFor(load(req.event.id, id), req.identity.id);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'create',
        entity: 'proposal',
        entityId: id,
      });
      ctx.broker.publish(req.event.slug, 'proposal.created', dto);
      // Beside the audit row, never on the broker: a pitch is one act, said
      // once, to whichever transports the event has `pitched` on.
      announceQuietly(ctx.announcer.announcePitched(req.event, id));

      // The one kind addressed to a role rather than a person: organisers are
      // who acts on a pitch, and a board nobody looks at is the reason pitches
      // go unplaced. `notify` drops the one addressed to the pitcher when the
      // pitcher is an organiser.
      for (const identityId of organiserIdentities(ctx.db, req.event.id)) {
        const nid = notify(ctx.db, {
          eventId: req.event.id,
          identityId,
          kind: 'pitch_posted',
          subjectType: 'proposal',
          subjectId: id,
          title: `New pitch: ${dto.title}`,
          actorId: req.identity.id,
        });
        if (nid !== null) ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {});
      }

      res.status(201).json(dto);
    },
  );

  router.patch(
    '/proposals/:id',
    requireCapability(ctx.db, 'proposal.create'),
    requireWritable,
    limit(ctx.limiter, 'session'),
    (req, res) => {
      const row = load(req.event.id, Number(req.params.id));
      if (!atLeast(req.role, 'admin') && row.created_by !== req.identity.id) {
        throw forbidden('That is not your proposal');
      }
      if (row.placed_session_id !== null) {
        throw conflict('That pitch is already on the grid — edit the session instead', 'placed');
      }

      const body = parse(proposalPatchSchema, req.body);
      if (body.tagIds) assertTagsBelong(ctx.db, req.event.id, body.tagIds);
      // Absent keeps what is there; an explicit null clears it.
      const formatId = body.formatId === undefined ? row.format_id : body.formatId;
      if (body.formatId !== undefined) assertFormatBelongs(ctx.db, req.event.id, formatId);
      const preferredDay = body.preferredDay === undefined ? row.preferred_day : body.preferredDay;
      if (body.preferredDay !== undefined) assertEventDay(req.event, preferredDay);
      const durationMin = body.durationMin === undefined ? row.duration_min : body.durationMin;
      const preferredStartMin =
        body.preferredStartMin === undefined ? row.preferred_start_min : body.preferredStartMin;

      ctx.db.transaction(() => {
        const speakerId = resolveSpeaker(
          ctx.db,
          req.event.id,
          body,
          row.speaker_id,
          actor(req, row),
        );
        ctx.db
          .prepare(
            `UPDATE proposals SET title = ?, description = ?, speaker_id = ?, updated_at = ?,
                    nostr_optout = ?, format_id = ?, duration_min = ?, preferred_day = ?,
                    preferred_start_min = ?
              WHERE id = ?`,
          )
          .run(
            body.title ?? row.title,
            body.description ?? row.description,
            speakerId,
            new Date().toISOString(),
            (body.nostrOptOut ?? row.nostr_optout === 1) ? 1 : 0,
            formatId,
            durationMin,
            preferredDay,
            preferredStartMin,
            row.id,
          );
        if (body.tagIds) setTags(row.id, body.tagIds);
      })();

      const dto = dtoFor(load(req.event.id, row.id), req.identity.id);
      ctx.broker.publish(req.event.slug, 'proposal.updated', forRoom(dto));
      res.json(dto);
    },
  );

  router.delete(
    '/proposals/:id',
    requireCapability(ctx.db, 'proposal.create'),
    requireWritable,
    limit(ctx.limiter, 'write'),
    (req, res) => {
      const row = load(req.event.id, Number(req.params.id));
      if (!atLeast(req.role, 'admin') && row.created_by !== req.identity.id) {
        throw forbidden('That is not your proposal');
      }
      ctx.db
        .prepare('UPDATE proposals SET deleted_at = ? WHERE id = ?')
        .run(new Date().toISOString(), row.id);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'delete',
        entity: 'proposal',
        entityId: row.id,
      });
      ctx.broker.publish(req.event.slug, 'proposal.deleted', { id: row.id });
      res.status(204).end();
    },
  );

  /** "I would come to this." Viewers included — interest is not a write to the
   *  programme, and it is the whole point of a pitch board. */
  const interest = [requireCapability(ctx.db, 'proposal.vote'), limit(ctx.limiter, 'write')];

  router.put('/proposals/:id/interest', ...interest, (req, res) => {
    const row = load(req.event.id, Number(req.params.id));
    // One way of voting at a time. Taking interest back stays possible in
    // either mode; adding it does not, or a board sorted by votes would carry
    // a second, uncounted signal.
    if (parsePitchVoting(req.event.pitch_voting) !== 'interest') {
      throw conflict('This event votes on pitches with credits', 'voting_mode');
    }
    ctx.db
      .prepare(
        `INSERT INTO proposal_interest (identity_id, proposal_id, created_at) VALUES (?, ?, ?)
         ON CONFLICT(identity_id, proposal_id) DO NOTHING`,
      )
      .run(req.identity.id, row.id, new Date().toISOString());
    ctx.broker.publish(req.event.slug, 'proposal.updated', forRoom(dtoFor(row, req.identity.id)));
    res.status(204).end();
  });

  router.delete('/proposals/:id/interest', ...interest, (req, res) => {
    const row = load(req.event.id, Number(req.params.id));
    ctx.db
      .prepare('DELETE FROM proposal_interest WHERE identity_id = ? AND proposal_id = ?')
      .run(req.identity.id, row.id);
    ctx.broker.publish(req.event.slug, 'proposal.updated', forRoom(dtoFor(row, req.identity.id)));
    res.status(204).end();
  });

  /**
   * Quadratic voting: set how many votes this person puts on one pitch.
   *
   * A PUT of the whole number, not a +1: the cost of n votes is n * n, so the
   * request that says "three" is the one whose price the person was shown, and
   * a retried request cannot charge twice. 0 withdraws.
   *
   * Lowering is always allowed, even over budget — an organiser may have cut
   * the budget, or merged two people, after these votes were cast, and the way
   * back under it has to stay open.
   */
  router.put('/proposals/:id/votes', ...interest, (req, res) => {
    const row = load(req.event.id, Number(req.params.id));
    if (parsePitchVoting(req.event.pitch_voting) !== 'quadratic') {
      throw conflict('This event does not vote on pitches with credits', 'voting_mode');
    }
    const { votes } = parse(proposalVotesSchema, req.body);

    ctx.db.transaction(() => {
      const current = votesBy(ctx.db, req.event.id, req.identity.id).get(row.id) ?? 0;
      if (votes > current) {
        // A placed pitch holds no credits, so votes on it would be free.
        if (row.placed_session_id !== null) {
          throw conflict('That pitch is already on the grid', 'placed');
        }
        const others = creditsSpent(ctx.db, req.event.id, req.identity.id, row.id);
        const left = req.event.pitch_vote_credits - others;
        if (voteCost(votes) > left) {
          throw conflict(
            `${votes} ${votes === 1 ? 'vote costs' : 'votes cost'} ${voteCost(votes)} credits and you have ${Math.max(0, left)} for this pitch`,
            'credits',
          );
        }
      }
      if (votes === 0) {
        ctx.db
          .prepare('DELETE FROM proposal_votes WHERE identity_id = ? AND proposal_id = ?')
          .run(req.identity.id, row.id);
      } else {
        ctx.db
          .prepare(
            `INSERT INTO proposal_votes (identity_id, proposal_id, votes, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(identity_id, proposal_id)
             DO UPDATE SET votes = excluded.votes, updated_at = excluded.updated_at`,
          )
          .run(req.identity.id, row.id, votes, new Date().toISOString());
      }
    })();

    ctx.broker.publish(req.event.slug, 'proposal.updated', forRoom(dtoFor(row, req.identity.id)));
    res.json({
      proposal: dtoFor(row, req.identity.id),
      voteCredits: voteCreditsFor(ctx.db, req.event, req.identity.id),
    });
  });

  /** Place a pitch on the grid: creates the session and links the two. */
  router.post(
    '/proposals/:id/place',
    requireRole(ctx.db, 'admin'),
    requireWritable,
    limit(ctx.limiter, 'session'),
    (req, res) => {
      const row = load(req.event.id, Number(req.params.id));
      if (row.placed_session_id !== null) {
        throw conflict('That pitch is already on the grid', 'placed');
      }

      const body = parse(placeSchema, req.body);
      const room = getRoom(ctx.db, req.event.id, body.roomId);
      const type =
        body.type ?? (room.book_user === 1 || room.book_speaker === 1 ? 'open' : 'official');
      assertMayPlace(getPermissions(ctx.db, req.event.id), req.role, room, type);

      const window = { startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt) };
      assertValidTimes(req.event, window);
      assertNoOverlap(ctx.db, req.event.id, room.id, window);

      const now = new Date().toISOString();
      const sessionId = ctx.db.transaction((): number => {
        const id = Number(
          ctx.db
            .prepare(
              `INSERT INTO sessions
                (event_id, room_id, type, title, description, speaker,
                 starts_at, ends_at, created_by, created_at, updated_at, nostr_optout,
                 format_id)
               VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              req.event.id,
              room.id,
              type,
              row.title,
              row.description,
              window.startsAt.toISOString(),
              window.endsAt.toISOString(),
              // The pitcher keeps ownership, so they can still edit an open session.
              row.created_by,
              now,
              now,
              // Their choice about the pitch is their choice about the session.
              row.nostr_optout,
              // What kind of session the pitcher said it was. The slot is the
              // organiser's own; the pitch's preferred time only prefilled it.
              row.format_id,
            ).lastInsertRowid,
        );
        // And its speaker. A pitch names one person; the session it becomes
        // can be given more later, which is the point of the join table.
        if (row.speaker_id !== null) {
          setSessionSpeakers(ctx.db, id, [row.speaker_id]);
        }

        // Carry the pitch's tags onto the session.
        const tagIds = ctx.db
          .prepare<[number], { tag_id: number }>(
            'SELECT tag_id FROM proposal_tags WHERE proposal_id = ?',
          )
          .all(row.id)
          .map((r) => r.tag_id);
        const insert = ctx.db.prepare(
          'INSERT OR IGNORE INTO session_tags (session_id, tag_id) VALUES (?, ?)',
        );
        for (const tagId of tagIds) insert.run(id, tagId);

        // Everyone who said they would come now has it on their agenda —
        // otherwise the signal is lost exactly when it becomes actionable.
        ctx.db
          .prepare(
            `INSERT OR IGNORE INTO stars (identity_id, session_id, created_at)
             SELECT identity_id, ?, ? FROM proposal_interest WHERE proposal_id = ?`,
          )
          .run(id, now, row.id);
        // And everyone who voted for it, whichever mode the event is in now:
        // a vote says "I would come" at least as loudly as a click did.
        ctx.db
          .prepare(
            `INSERT OR IGNORE INTO stars (identity_id, session_id, created_at)
             SELECT identity_id, ?, ? FROM proposal_votes WHERE proposal_id = ?`,
          )
          .run(id, now, row.id);

        ctx.db
          .prepare('UPDATE proposals SET placed_session_id = ?, updated_at = ? WHERE id = ?')
          .run(id, now, row.id);
        return id;
      })();

      const session = loadSessionDto(ctx.db, getSession(ctx.db, req.event.id, sessionId));
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'place',
        entity: 'proposal',
        entityId: row.id,
      });
      // Beside the audit row, like the session routes, and never on the
      // broker beneath it: `Broker.publish` returns early with no subscribers.
      // This path builds its own session rather than going through
      // `POST /sessions`, so it marks the queue and announces on its own —
      // as `placed`, its own trigger, with the pitch it came from.
      markDirty(ctx.db, req.event.id, sessionId);
      announceQuietly(ctx.announcer.announcePlaced(req.event, row.id, sessionId));
      ctx.broker.publish(req.event.slug, 'session.created', session);
      ctx.broker.publish(
        req.event.slug,
        'proposal.updated',
        forRoom(dtoFor(load(req.event.id, row.id), req.identity.id)),
      );
      // To the pitcher, not the room: everyone else finds out by the session
      // appearing on the grid, which the broadcast above already did.
      const placed = notify(ctx.db, {
        eventId: req.event.id,
        identityId: row.created_by,
        kind: 'pitch_scheduled',
        subjectType: 'session',
        subjectId: sessionId,
        title: `Your pitch “${row.title}” was scheduled`,
        actorId: req.identity.id,
      });
      if (placed !== null) {
        ctx.broker.publishTo(req.event.slug, row.created_by, 'notification.ping', {});
      }

      res.status(201).json({ session, proposalId: row.id });
    },
  );

  return router;
}
