import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireWritable } from '../auth.js';
import { audit, newBatch } from '../audit.js';
import { markDirty } from '../nostr/queue.js';
import type { Ctx } from '../context.js';
import { getVisibleSession, publishSession } from '../drafts.js';
import type { Role } from '../shared/types.js';
import type { SessionRow } from '../db.js';
import { badRequest, forbidden } from '../errors.js';
import { loadSessionDto } from '../mappers.js';
import { isAMove, notifyMentionsIn, notifySessionAudience } from '../notifications.js';
import { announceQuietly } from '../announcer.js';
import { can, getPermissions, requireCapability } from '../permissions.js';
import { limit } from '../ratelimit.js';
import {
  assertMayBlock,
  assertMayMutate,
  assertMayPlace,
  assertNoOverlap,
  assertNotBlocked,
  assertNotStale,
  assertFormatBelongs,
  assertTagsBelong,
  assertTrackBelongs,
  assertValidTimes,
  assertWithinEventWindow,
  assertWithinRoomHours,
  assertTrackFree,
  assertWithinTrackHours,
  getRoom,
  getSession,
} from '../sessionRules.js';
import { MAX_REPEAT_DAYS, repeatDays, repeatSchema } from '../repeat.js';
import { addDays, dateToUtcMs, DAY_MS } from '../shared/repeat.js';
import { localDate, localMinuteOfDay, zonedTimeToUtc } from '../shared/time.js';
import { resolveSpeakers, setSessionSpeakers, speaksFor, type Actor } from '../speakers.js';
import {
  canMutate,
  linkCandidates,
  linkSessions,
  seriesMembers,
  seriesTitleKey,
  unlinkSession,
} from '../series.js';

import {
  parse,
  sessionLinkSchema,
  sessionPatchSchema,
  sessionSchema,
  sessionUnlinkSchema,
} from '../validation.js';

/** The session form's fields, plus the run of days to put them on. */
const sessionRepeatSchema = sessionSchema.extend({
  repeat: repeatSchema,
  /** Keep the occurrences linked as a series so a later edit can offer to
   *  apply to the rest. Off by default: a repeat still expands to loose rows. */
  link: z.boolean().optional(),
});

function setTags(ctx: Ctx, sessionId: number, tagIds: number[]): void {
  ctx.db.prepare('DELETE FROM session_tags WHERE session_id = ?').run(sessionId);
  const insert = ctx.db.prepare(
    'INSERT OR IGNORE INTO session_tags (session_id, tag_id) VALUES (?, ?)',
  );
  for (const tagId of new Set(tagIds)) insert.run(sessionId, tagId);
}

export function sessionRoutes(ctx: Ctx): Router {
  const router = Router({ mergeParams: true });

  /** Who is crediting: organisers may name anyone; everyone else is held to
   *  who may be credited, and — without `session.credit_others` — to
   *  themselves plus whoever is already on the session being edited. */
  const actor = (
    req: { event: { id: number }; identity: { id: number }; role: Role },
    existing?: SessionRow,
  ): Actor => ({
    identityId: req.identity.id,
    role: req.role,
    creditOthers: can(getPermissions(ctx.db, req.event.id), req.role, 'session.credit_others'),
    alreadyCredited: existing
      ? ctx.db
          .prepare<[number], { person_id: number }>(
            'SELECT person_id FROM session_speakers WHERE session_id = ?',
          )
          .all(existing.id)
          .map((r) => r.person_id)
      : [],
  });
  const userWrite = [
    requireCapability(ctx.db, 'session.create_open'),
    requireWritable,
    limit(ctx.limiter, 'session'),
  ];
  /**
   * Editing and deleting are *not* gated on the capability to create, which is
   * a different permission and was the second half of the same bug: an event
   * that stops attendees putting sessions up — a curated conference, the
   * ordinary case — would otherwise stop a speaker fixing a typo in the talk
   * an organiser scheduled for them. Who may change what is decided per
   * session by `assertMayMutate`, which consults `session.edit_own` and the
   * credits.
   */
  const userEdit = [requireWritable, limit(ctx.limiter, 'session')];

  router.post('/sessions', ...userWrite, (req, res) => {
    const body = parse(sessionSchema, req.body);
    const room = getRoom(ctx.db, req.event.id, body.roomId);
    // Only admins choose the type; anyone else is placing an open session.
    const type = req.role === 'admin' ? (body.type ?? 'official') : 'open';
    assertMayPlace(getPermissions(ctx.db, req.event.id), req.role, room, type);
    const blocks = req.role === 'admin' && assertMayBlock(type, body.blocksOpenBooking);
    const draft = body.draft ?? false;

    const window = { startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt) };
    assertValidTimes(req.event, window);
    // A draft claims no slot, so it has nothing to collide with until it is
    // published — and publishing is checked then, as the placement it is.
    if (req.role !== 'admin') {
      assertWithinEventWindow(req.event, window);
      if (!draft) {
        assertNoOverlap(ctx.db, req.event.id, room.id, window);
        assertNotBlocked(ctx.db, req.event.id, req.role, window);
      }
    }
    const tagIds = body.tagIds ?? [];
    assertTagsBelong(ctx.db, req.event.id, tagIds);
    const trackId = body.trackId ?? null;
    assertTrackBelongs(ctx.db, req.event.id, trackId);
    if (!draft) {
      assertWithinTrackHours(ctx.db, req.event, req.role, trackId, window);
      assertTrackFree(ctx.db, req.event.id, req.role, trackId, window);
      assertWithinRoomHours(ctx.db, req.event, req.role, room, window);
    }
    const formatId = body.formatId ?? null;
    assertFormatBelongs(ctx.db, req.event.id, formatId);

    const now = new Date().toISOString();
    const id = ctx.db.transaction((): number => {
      const speakerIds = resolveSpeakers(ctx.db, req.event.id, body.speakers ?? [], actor(req));
      const info = ctx.db
        .prepare(
          `INSERT INTO sessions
            (event_id, room_id, track_id, format_id, type, blocks_open_booking, title,
             description, speaker, livestreams, starts_at, ends_at,
             created_by, created_at, updated_at, draft, nostr_optout)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          req.event.id,
          room.id,
          trackId,
          formatId,
          type,
          blocks ? 1 : 0,
          body.title,
          body.description ?? '',
          JSON.stringify(body.livestreams ?? []),
          window.startsAt.toISOString(),
          window.endsAt.toISOString(),
          req.identity.id,
          now,
          now,
          draft ? 1 : 0,
          body.nostrOptOut ? 1 : 0,
        );
      const newId = Number(info.lastInsertRowid);
      setTags(ctx, newId, tagIds);
      setSessionSpeakers(ctx.db, newId, speakerIds);
      return newId;
    })();

    const row = getSession(ctx.db, req.event.id, id);
    const dto = loadSessionDto(ctx.db, row);
    audit(ctx.db, {
      identityId: req.identity.id,
      eventId: req.event.id,
      action: 'create',
      entity: 'session',
      entityId: id,
    });
    markDirty(ctx.db, req.event.id, id);
    publishSession(ctx.db, ctx.broker, req.event, 'session.created', row, dto);
    // Beside the audit row, not on the broker: `Broker.publish` returns early
    // with no subscribers, so a bot hooked there would post only while somebody
    // had a tab open. A draft is never announced — publishing it is the event
    // the group hears about.
    if (!draft) announceQuietly(ctx.announcer.announceAdded(req.event, id));
    // A draft mentions nobody yet: the names in it are heard when it is
    // published, rather than pointing someone at a session they cannot open.
    if (!draft) {
      notifyMentionsIn(
        ctx.db,
        {
          eventId: req.event.id,
          subjectType: 'session',
          subjectId: id,
          actorId: req.identity.id,
          text: body.description ?? '',
          where: `in “${dto.title}”`,
        },
        (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
      );
    }
    res.status(201).json(dto);
  });

  /**
   * Create the same session on every day of a run — "every weekday until the
   * 20th" — in one request.
   *
   * What lands is **ordinary sessions**. By default there is no series id and
   * no link between them: each one can be dragged, retimed, retitled or
   * deleted on its own, which is what a programme whose sessions drift from
   * their planned times actually needs. The rule is spent here and forgotten.
   * `link: true` is the one exception — it stamps the run with a shared
   * `series_id` so a later edit can *offer* to apply to the rest; the rows stay
   * just as loose, since a linked edit is opt-in and never carries time.
   * `repeat.ts` holds it, so a run the JSON importer refuses is refused here
   * too.
   *
   * Anyone who may place a single open session may place a run of them — the
   * attendee offering morning yoga every day is the case the whole feature is
   * for. An organiser's run may be official and hold the floor; everyone else's
   * is open sessions, held to the same per-day rules a single open session is
   * (open room, inside the event window, no clash, not under a hold).
   */
  router.post('/sessions/repeat', ...userWrite, (req, res) => {
    const body = parse(sessionRepeatSchema, req.body);
    const room = getRoom(ctx.db, req.event.id, body.roomId);
    // Only admins choose the type or hold the floor; anyone else placing a
    // run is placing open sessions, the same as a single one.
    const type = req.role === 'admin' ? (body.type ?? 'official') : 'open';
    assertMayPlace(getPermissions(ctx.db, req.event.id), req.role, room, type);
    const blocks = req.role === 'admin' && assertMayBlock(type, body.blocksOpenBooking);
    // Every occurrence is a draft, or none is.
    const draft = body.draft ?? false;

    const first = { startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt) };
    assertValidTimes(req.event, first);
    const tagIds = body.tagIds ?? [];
    assertTagsBelong(ctx.db, req.event.id, tagIds);
    const trackId = body.trackId ?? null;
    assertTrackBelongs(ctx.db, req.event.id, trackId);
    // Every occurrence is the same kind of thing as the first one.
    const formatId = body.formatId ?? null;
    assertFormatBelongs(ctx.db, req.event.id, formatId);

    // The run is a claim about the printed clock, so it is the wall-clock
    // start and end that repeat, not the instants. Each day is resolved
    // through the event's timezone separately, which is what keeps 14:00 at
    // 14:00 when the clocks change partway through a long programme.
    const tz = req.event.timezone;
    const firstDate = localDate(first.startsAt, tz);
    const startMin = localMinuteOfDay(first.startsAt, tz);
    const endMin = localMinuteOfDay(first.endsAt, tz);
    // A session ending at or past local midnight belongs to the next date;
    // every occurrence keeps that same offset.
    const endOffset = (dateToUtcMs(localDate(first.endsAt, tz)) - dateToUtcMs(firstDate)) / DAY_MS;

    const { dates } = repeatDays(firstDate, body.repeat, {
      eventEndDate: req.event.end_date,
      max: MAX_REPEAT_DAYS,
    });

    const windows = dates.map((date) => {
      const window = {
        startsAt: zonedTimeToUtc(date, startMin, tz),
        endsAt: zonedTimeToUtc(addDays(date, endOffset), endMin, tz),
      };
      // Checked per day rather than once: a wall-clock span that is 90
      // minutes most days is 30 on the day the clocks go forward, and a
      // session that quietly changed length is worse than a refusal. The
      // day naming the failure rides along, so "Wed: outside the day" points
      // at the one occurrence that cannot land, not the whole run.
      try {
        assertValidTimes(req.event, window);
        // The same login page a single open session passes, once per occurrence:
        // an organiser's run is trusted to overlap and to sit off-viewport,
        // an attendee's is not.
        if (req.role !== 'admin') {
          assertWithinEventWindow(req.event, window);
          if (!draft) {
            assertNoOverlap(ctx.db, req.event.id, room.id, window);
            assertNotBlocked(ctx.db, req.event.id, req.role, window);
            assertWithinTrackHours(ctx.db, req.event, req.role, trackId, window);
            assertTrackFree(ctx.db, req.event.id, req.role, trackId, window);
            assertWithinRoomHours(ctx.db, req.event, req.role, room, window);
          }
        }
      } catch (err) {
        throw badRequest(`${date}: ${(err as Error).message}`);
      }
      return window;
    });

    // A series of one is just a session, so a link is only minted when the run
    // actually lands on more than one day.
    const seriesId = body.link && windows.length > 1 ? randomUUID() : null;
    const now = new Date().toISOString();
    const ids = ctx.db.transaction((): number[] => {
      const speakerIds = resolveSpeakers(ctx.db, req.event.id, body.speakers ?? [], actor(req));
      const insert = ctx.db.prepare(
        `INSERT INTO sessions
            (event_id, room_id, track_id, format_id, type, blocks_open_booking, title,
             description, speaker, livestreams, starts_at, ends_at,
             created_by, created_at, updated_at, series_id, draft)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      return windows.map((window) => {
        const newId = Number(
          insert.run(
            req.event.id,
            room.id,
            trackId,
            formatId,
            type,
            blocks ? 1 : 0,
            body.title,
            body.description ?? '',
            JSON.stringify(body.livestreams ?? []),
            window.startsAt.toISOString(),
            window.endsAt.toISOString(),
            req.identity.id,
            now,
            now,
            seriesId,
            draft ? 1 : 0,
          ).lastInsertRowid,
        );
        setTags(ctx, newId, tagIds);
        // Each repeat is its own session from the moment it exists, credits
        // included — the same people, written once per row.
        setSessionSpeakers(ctx.db, newId, speakerIds);
        return newId;
      });
    })();

    // One audit row and one broadcast each: they are separate sessions from
    // the moment they exist, and every later edit or deletion will name one.
    // The rows share a batch so the log reads as one line — five rows for one
    // press buried the rest of the morning, and a fortnight-long run could
    // push earlier actions past the retention cap on its own.
    const batch = ids.length > 1 ? newBatch() : undefined;
    const dtos = ids.map((id) => {
      const row = getSession(ctx.db, req.event.id, id);
      const dto = loadSessionDto(ctx.db, row);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'create',
        entity: 'session',
        entityId: id,
        batch,
      });
      markDirty(ctx.db, req.event.id, id);
      publishSession(ctx.db, ctx.broker, req.event, 'session.created', row, dto);
      return dto;
    });
    // Deliberately silent, per `2026-09-17-announcements.md`: a repeat is one act that
    // creates a fortnight of sessions, and announcing each would be a fortnight
    // of messages for one click.
    // A name in the description is one mention, not one per day of the run:
    // the first occurrence carries it, and the panel opens on that one. A
    // draft run mentions nobody until it is published, as a single draft does.
    const firstOfRun = dtos[0];
    if (firstOfRun && !draft) {
      notifyMentionsIn(
        ctx.db,
        {
          eventId: req.event.id,
          subjectType: 'session',
          subjectId: firstOfRun.id,
          actorId: req.identity.id,
          text: body.description ?? '',
          where: `in “${firstOfRun.title}”`,
        },
        (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
      );
    }
    res.status(201).json({ sessions: dtos });
  });

  router.patch('/sessions/:id', ...userEdit, (req, res) => {
    const existing = getVisibleSession(
      ctx.db,
      req.event.id,
      Number(req.params.id),
      req.identity.id,
      req.role,
    );
    const matrix = getPermissions(ctx.db, req.event.id);
    const speaksHere = speaksFor(ctx.db, req.identity.id, existing);
    assertMayMutate(matrix, req.role, req.identity.id, existing, speaksHere);

    const body = parse(sessionPatchSchema, req.body);
    assertNotStale(existing, body.expectedUpdatedAt);

    // Taking a session off the schedule, or putting it back, is for the people
    // who may delete it — the creator and the organisers — so no speaksHere:
    // being credited on a session is a claim on its words, not on whether it
    // runs. Publishing is placing, and is held to every rule a booking meets.
    const nextDraft = body.draft ?? existing.draft === 1;
    const draftChanged = nextDraft !== (existing.draft === 1);
    if (draftChanged) assertMayMutate(matrix, req.role, req.identity.id, existing);
    // Keeping a session off Nostr is the author's and the organiser's call,
    // held to the same rule as a draft: a claim on the session, not on its words.
    const nextOptOut = body.nostrOptOut ?? existing.nostr_optout === 1;
    if (nextOptOut !== (existing.nostr_optout === 1)) {
      assertMayMutate(matrix, req.role, req.identity.id, existing);
    }
    const publishing = draftChanged && !nextDraft;

    /**
     * Every placement rule below asks *what changed*, never *which keys
     * arrived*. The session form posts the whole session on every save — room,
     * type, start and end included and untouched — so presence checks refused
     * a speaker fixing a typo in their own description and told them only
     * organisers can move official sessions, about a save that moved nothing.
     *
     * Instants are compared normalised: `2026-06-01T08:00:00Z` and
     * `2026-06-01T08:00:00.000Z` are the same moment and only one of them is
     * the string the row holds.
     */
    const sameInstant = (sent: string | undefined, stored: string): boolean =>
      sent === undefined || new Date(sent).toISOString() === stored;
    const roomChanged = body.roomId !== undefined && body.roomId !== existing.room_id;
    const typeChanged = body.type !== undefined && body.type !== existing.type;
    const timeChanged =
      !sameInstant(body.startsAt, existing.starts_at) ||
      !sameInstant(body.endsAt, existing.ends_at);

    // A speaker may rewrite their talk's words, not its slot: placement of an
    // official session stays with organisers.
    if (
      req.role !== 'admin' &&
      existing.type === 'official' &&
      (roomChanged || typeChanged || timeChanged)
    ) {
      throw forbidden('Only organisers can move official sessions');
    }

    const room = getRoom(ctx.db, req.event.id, body.roomId ?? existing.room_id);
    const type = req.role === 'admin' ? (body.type ?? existing.type) : existing.type;
    if (roomChanged || typeChanged) {
      assertMayPlace(getPermissions(ctx.db, req.event.id), req.role, room, type);
    }
    // A patch that would leave the hold on an open session is refused, not
    // quietly fixed — same as the create path. Lifting the hold and opening
    // the session are two separate decisions, and an organiser who meant both
    // sends both; the form does exactly that when the type chip changes.
    const blocks =
      req.role === 'admin'
        ? assertMayBlock(type, body.blocksOpenBooking ?? existing.blocks_open_booking === 1)
        : existing.blocks_open_booking === 1;

    const window = {
      startsAt: new Date(body.startsAt ?? existing.starts_at),
      endsAt: new Date(body.endsAt ?? existing.ends_at),
    };
    assertValidTimes(req.event, window);
    if (req.role !== 'admin') {
      assertWithinEventWindow(req.event, window);
      // A session that stays a draft collides with nothing.
      if (!nextDraft) {
        assertNoOverlap(ctx.db, req.event.id, room.id, window, existing.id);
        // Only a session that actually moves is re-checked. A plenary announced
        // after someone had already booked that hour leaves their session where
        // it is — badged as competing — and refusing to let them fix a typo in
        // it afterwards would punish them for the organiser's later decision.
        // A draft being published is arriving in that hour, not already in it.
        const retimed =
          window.startsAt.toISOString() !== existing.starts_at ||
          window.endsAt.toISOString() !== existing.ends_at;
        if (retimed || publishing) {
          assertNotBlocked(ctx.db, req.event.id, req.role, window, existing.id);
        }
      }
    }
    if (body.tagIds) assertTagsBelong(ctx.db, req.event.id, body.tagIds);
    // `undefined` leaves the track alone; an explicit `null` clears it.
    const nextTrackId = body.trackId === undefined ? existing.track_id : body.trackId;
    assertTrackBelongs(ctx.db, req.event.id, nextTrackId);
    // Only a placement that actually changes is held to the track's hours.
    // Narrowing a window leaves the sessions already inside it alone, so the
    // one thing that must keep working is editing them: a title fixed on a
    // session that predates the window is not a booking being made.
    const replaced =
      nextTrackId !== existing.track_id ||
      window.startsAt.toISOString() !== existing.starts_at ||
      window.endsAt.toISOString() !== existing.ends_at;
    if (!nextDraft && (replaced || publishing)) {
      assertWithinTrackHours(ctx.db, req.event, req.role, nextTrackId, window);
      assertTrackFree(ctx.db, req.event.id, req.role, nextTrackId, window, existing.id);
    }
    // The room's hours, on the same terms: a booking that moves — to another
    // room, to another time, or out of draft — is one being made, and a title
    // fixed on a session the hours were narrowed around is not.
    const rebooked =
      roomChanged ||
      window.startsAt.toISOString() !== existing.starts_at ||
      window.endsAt.toISOString() !== existing.ends_at;
    if (!nextDraft && (rebooked || publishing)) {
      assertWithinRoomHours(ctx.db, req.event, req.role, room, window);
    }
    // `undefined` leaves the format alone; an explicit `null` clears it. It is
    // a description of the session rather than a claim on the grid, so anyone
    // who may edit the session may change it — no placement rule applies.
    const nextFormatId = body.formatId === undefined ? existing.format_id : body.formatId;
    assertFormatBelongs(ctx.db, req.event.id, nextFormatId);

    const now = new Date().toISOString();
    const nextTitle = body.title ?? existing.title;
    const nextDescription = body.description ?? existing.description;
    const nextLivestreams =
      body.livestreams === undefined ? existing.livestreams : JSON.stringify(body.livestreams);
    const scope = body.applyTo ?? 'one';

    /**
     * Apply the edit to a linked sibling — **content only, never its slot**.
     * Each occurrence keeps its own `starts_at`/`ends_at`; moving Tuesday does
     * not move the rest even when the actor asked to apply to all. A sibling the
     * actor may not edit, or one where the new room clashes at *its* time, is
     * skipped and reported rather than failing the whole save. Returns whether
     * it was written.
     */
    const applyToSibling = (t: SessionRow): boolean => {
      if (!canMutate(ctx.db, matrix, req.role, req.identity.id, t)) return false;
      const roomMoves = room.id !== t.room_id;
      const typeMoves = type !== t.type;
      const tWindow = { startsAt: new Date(t.starts_at), endsAt: new Date(t.ends_at) };
      try {
        // A non-organiser may rewrite an official session's words but not its
        // slot, and a propagated room or type is the slot — the same line the
        // anchor is held to.
        if (req.role !== 'admin' && t.type === 'official' && (roomMoves || typeMoves)) return false;
        if (roomMoves || typeMoves) assertMayPlace(matrix, req.role, room, type);
        // Each sibling keeps its own draft flag, and one that is a draft
        // collides with nothing, as the anchor would not.
        if (req.role !== 'admin' && t.draft === 0) {
          if (roomMoves) {
            assertNoOverlap(ctx.db, req.event.id, room.id, tWindow, t.id);
            assertWithinRoomHours(ctx.db, req.event, req.role, room, tWindow);
          }
          if (nextTrackId !== t.track_id) {
            assertWithinTrackHours(ctx.db, req.event, req.role, nextTrackId, tWindow);
            assertTrackFree(ctx.db, req.event.id, req.role, nextTrackId, tWindow, t.id);
          }
        }
      } catch {
        return false;
      }
      ctx.db
        .prepare(
          `UPDATE sessions SET room_id = ?, track_id = ?, format_id = ?, type = ?,
                  blocks_open_booking = ?, title = ?, description = ?,
                  livestreams = ?, updated_at = ?
            WHERE id = ?`,
        )
        .run(
          room.id,
          nextTrackId,
          nextFormatId,
          type,
          blocks ? 1 : 0,
          nextTitle,
          nextDescription,
          nextLivestreams,
          now,
          t.id,
        );
      if (body.tagIds) setTags(ctx, t.id, body.tagIds);
      return true;
    };

    // Snapshotted before the write, because "did this move?" cannot be asked
    // afterwards — and a retitle must not be announced as a move.
    const before = new Map<number, SessionRow>([[existing.id, existing]]);
    if (scope !== 'one' && existing.series_id) {
      for (const m of seriesMembers(ctx.db, existing.series_id)) before.set(m.id, m);
    }

    const outcome = ctx.db.transaction((): { touched: number[]; considered: number } => {
      // Resolve the credits once — it can mint people — and reuse it for every
      // session the edit touches, so a name typed once lands the same everywhere.
      const speakerIds =
        body.speakers !== undefined
          ? resolveSpeakers(ctx.db, req.event.id, body.speakers, actor(req, existing))
          : null;
      ctx.db
        .prepare(
          `UPDATE sessions SET room_id = ?, track_id = ?, format_id = ?, type = ?,
                  blocks_open_booking = ?, title = ?, description = ?,
                  livestreams = ?, starts_at = ?, ends_at = ?, updated_at = ?, draft = ?,
                  nostr_optout = ?
            WHERE id = ?`,
        )
        .run(
          room.id,
          nextTrackId,
          nextFormatId,
          type,
          blocks ? 1 : 0,
          nextTitle,
          nextDescription,
          nextLivestreams,
          window.startsAt.toISOString(),
          window.endsAt.toISOString(),
          now,
          nextDraft ? 1 : 0,
          nextOptOut ? 1 : 0,
          existing.id,
        );
      if (body.tagIds) setTags(ctx, existing.id, body.tagIds);
      // Absent means "leave the credits alone"; an empty array means "nobody",
      // which is a thing an organiser is allowed to say.
      if (speakerIds !== null) setSessionSpeakers(ctx.db, existing.id, speakerIds);

      const touched = [existing.id];
      let considered = 1;
      if (scope !== 'one' && existing.series_id) {
        const siblings = seriesMembers(ctx.db, existing.series_id).filter(
          (m) => m.id !== existing.id,
        );
        // "This and later" is from the anchor's own day onward; "all" is the
        // whole series. Instants sort lexically, so a string compare is enough.
        const targets =
          scope === 'all' ? siblings : siblings.filter((m) => m.starts_at >= existing.starts_at);
        considered += targets.length;
        for (const t of targets) {
          if (applyToSibling(t)) {
            if (speakerIds !== null) setSessionSpeakers(ctx.db, t.id, speakerIds);
            touched.push(t.id);
          }
        }
      }
      return { touched, considered };
    })();

    // One audit row and one broadcast per session the edit actually changed,
    // batched so an edit across a series reads as one line in the log.
    const editBatch = outcome.touched.length > 1 ? newBatch() : undefined;
    const dtos = outcome.touched.map((id) => {
      const now = getSession(ctx.db, req.event.id, id);
      const d = loadSessionDto(ctx.db, now);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action: 'update',
        entity: 'session',
        entityId: id,
        batch: editBatch,
      });
      markDirty(ctx.db, req.event.id, id);
      publishSession(ctx.db, ctx.broker, req.event, 'session.updated', now, d);

      const was = before.get(id);
      // Coming off the schedule is what the audience hears about — to a
      // starrer it is a cancellation, and the stream has just removed it from
      // their screen. A draft that moves, or is published, moves nobody's
      // plans: none of them could see it.
      // A draft becoming real is the moment the group hears about it, which is
      // why `added` hangs off publishing and not off creation alone.
      if (was && was.draft === 1 && now.draft === 0) {
        announceQuietly(ctx.announcer.announceAdded(req.event, id));
      }
      if (was && was.draft === 0 && now.draft === 1) {
        notifySessionAudience(
          ctx.db,
          {
            eventId: req.event.id,
            sessionId: id,
            actorId: req.identity.id,
            title: `${d.title} was taken off the schedule`,
          },
          (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
        );
      } else if (was && was.draft === 0 && now.draft === 0 && isAMove(was, now)) {
        // Buffered, not sent: dragging a morning about is a dozen writes and
        // should reach the group as one message on the next tick.
        ctx.announcer.noteMoved(req.event, id);
        notifySessionAudience(
          ctx.db,
          {
            eventId: req.event.id,
            sessionId: id,
            actorId: req.identity.id,
            // No body: the panel links to the session, which is where the new
            // time and room actually live. Freezing them into the line would
            // leave it wrong the moment the session moves again.
            title: `${d.title} moved`,
          },
          (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
        );
      }
      return d;
    });

    // Someone newly named in the description hears about it once, from the
    // session that was edited — a series edit that carried the words to its
    // siblings is still one act of naming them.
    // A draft mentions nobody; publishing one is when the names in it are
    // heard, all of them at once, since none were while it was a draft.
    const redescribed = body.description !== undefined && body.description !== existing.description;
    if (!nextDraft && (publishing || redescribed)) {
      notifyMentionsIn(
        ctx.db,
        {
          eventId: req.event.id,
          subjectType: 'session',
          subjectId: existing.id,
          actorId: req.identity.id,
          text: nextDescription,
          previous: publishing ? undefined : existing.description,
          where: `in “${nextTitle}”`,
        },
        (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
      );
    }

    const dto = dtos[0];
    // A series edit reports how far it reached, so the form can say "applied to
    // four of five — one wasn't yours to change" rather than claim all of them.
    if (scope !== 'one' && existing.series_id) {
      res.json({
        ...dto,
        seriesApply: { applied: outcome.touched.length, considered: outcome.considered },
      });
    } else {
      res.json(dto);
    }
  });

  router.delete('/sessions/:id', ...userEdit, (req, res) => {
    const existing: SessionRow = getVisibleSession(
      ctx.db,
      req.event.id,
      Number(req.params.id),
      req.identity.id,
      req.role,
    );
    assertMayMutate(getPermissions(ctx.db, req.event.id), req.role, req.identity.id, existing);
    ctx.db
      .prepare('UPDATE sessions SET deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), new Date().toISOString(), existing.id);
    audit(ctx.db, {
      identityId: req.identity.id,
      eventId: req.event.id,
      action: 'delete',
      entity: 'session',
      entityId: existing.id,
    });
    markDirty(ctx.db, req.event.id, existing.id);
    ctx.broker.publish(req.event.slug, 'session.deleted', { id: existing.id });
    // Its audience was told when it came off the schedule; deleting a draft
    // cancels nothing anyone could still see.
    if (existing.draft === 0) {
      notifySessionAudience(
        ctx.db,
        {
          eventId: req.event.id,
          sessionId: existing.id,
          actorId: req.identity.id,
          title: `${existing.title} was cancelled`,
        },
        (identityId) => ctx.broker.publishTo(req.event.slug, identityId, 'notification.ping', {}),
      );
    }
    res.status(204).end();
  });

  /** Broadcast and audit an edit to each of `ids`, and answer with their DTOs. */
  const announceUpdates = (
    req: { event: { id: number; slug: string }; identity: { id: number } },
    ids: number[],
    action: string,
  ): ReturnType<typeof loadSessionDto>[] => {
    // Linking six sessions is one action, however many rows it writes.
    const batch = ids.length > 1 ? newBatch() : undefined;
    return ids.map((id) => {
      const row = getSession(ctx.db, req.event.id, id);
      const dto = loadSessionDto(ctx.db, row);
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId: req.event.id,
        action,
        entity: 'session',
        entityId: id,
        batch,
      });
      markDirty(ctx.db, req.event.id, id);
      publishSession(ctx.db, ctx.broker, req.event, 'session.updated', row, dto);
      return dto;
    });
  };

  /**
   * The sessions the actor could link to this one: same title, theirs to edit,
   * excluding this one. Exactly the set `/sessions/link` will accept, so the
   * form's checklist never offers a link the server then refuses.
   */
  router.get('/sessions/:id/link-candidates', ...userEdit, (req, res) => {
    const anchor = getSession(ctx.db, req.event.id, Number(req.params.id));
    const matrix = getPermissions(ctx.db, req.event.id);
    assertMayMutate(
      matrix,
      req.role,
      req.identity.id,
      anchor,
      speaksFor(ctx.db, req.identity.id, anchor),
    );
    const rows = linkCandidates(ctx.db, req.event.id, req.identity.id, req.role, matrix, anchor);
    res.json({ candidates: rows.map((r) => loadSessionDto(ctx.db, r)) });
  });

  /**
   * Link a chosen set of sessions into one series. Every one must be the actor's
   * to edit — the security invariant is that linking grants no edit right they
   * did not already have — and they must share a title, the same rule the
   * candidate list is built on.
   */
  router.post('/sessions/link', ...userEdit, (req, res) => {
    const body = parse(sessionLinkSchema, req.body);
    const matrix = getPermissions(ctx.db, req.event.id);
    const sessions = [...new Set(body.sessionIds)].map((id) =>
      getSession(ctx.db, req.event.id, id),
    );
    for (const s of sessions) {
      assertMayMutate(matrix, req.role, req.identity.id, s, speaksFor(ctx.db, req.identity.id, s));
    }
    if (new Set(sessions.map((s) => seriesTitleKey(s.title))).size > 1) {
      throw badRequest('Linked sessions must share a title');
    }
    const now = new Date().toISOString();
    const seriesId = ctx.db.transaction(() => linkSessions(ctx.db, sessions, now))();
    // Announce every current member, not only the ones just added: merging into
    // an existing series leaves its other members' membership unchanged but the
    // form still wants their fresh DTOs.
    const dtos = announceUpdates(
      req,
      seriesMembers(ctx.db, seriesId).map((s) => s.id),
      'series_link',
    );
    res.json({ seriesId, sessions: dtos });
  });

  /** Drop one session out of its series (collapsing a leftover single). */
  router.post('/sessions/unlink', ...userEdit, (req, res) => {
    const body = parse(sessionUnlinkSchema, req.body);
    const existing = getSession(ctx.db, req.event.id, body.sessionId);
    assertMayMutate(
      getPermissions(ctx.db, req.event.id),
      req.role,
      req.identity.id,
      existing,
      speaksFor(ctx.db, req.identity.id, existing),
    );
    const now = new Date().toISOString();
    const affected = ctx.db.transaction(() => unlinkSession(ctx.db, existing, now))();
    const dtos = announceUpdates(req, affected, 'series_unlink');
    res.json({ sessions: dtos });
  });

  return router;
}
