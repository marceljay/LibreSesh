import type { Db, EventRow } from './db.js';
import type {
  BreakRow,
  ContributionRow,
  PersonRow,
  ProposalCommentRow,
  ProposalRow,
  RoomRow,
  SessionRow,
  FormatRow,
  TagRow,
  TrackRow,
} from './db.js';
import { NameResolver } from './eventIdentity.js';
import { parseLinks, speakerNames, speakersBySession, tagIdsBySession } from './mappers.js';
import { getPermissions } from './permissions.js';
import { parseDesign } from './shared/designs.js';
import { parseSessionColor } from './shared/sessionColor.js';
import { parsePitchVoting } from './shared/pitchVoting.js';
import { voteCounts } from './pitchVotes.js';
import { trackWindowsFor } from './trackHours.js';
import { roomWindowsFor, toRoomBooking } from './roomBooking.js';
import { EXPORT_PARTS, type ExportPart } from './shared/exportParts.js';
import type { EventExport } from './shared/types.js';

/**
 * One event as a self-contained JSON document.
 *
 * What it deliberately leaves behind is the point: no password hashes, no
 * identity tokens, no calendar tokens, no link- or speaker-code hashes, no
 * audit trail, and no record of *who* starred or backed what. That is what
 * makes this safe to hand to an organiser, rather than something only the
 * person holding the instance password may ever touch — authorship survives
 * as the display name the event already shows on the session.
 *
 * Soft-deleted rows are left out too: this is the event as it stands, not its
 * undo history, which lives in Manage Event → Trash.
 *
 * `parts` is what the organiser ticked: each part in `EXPORT_PARTS` is
 * written only if asked for, and only the event's identity — name, address,
 * timezone, dates — is always there, because without it the file cannot be
 * imported as anything. A part left out is *absent* from the file rather than
 * empty, so a reader can tell "none" from "not exported"; the queries for it
 * are not run at all, and nothing that is written points at it.
 */
export function exportEvent(
  db: Db,
  event: EventRow,
  parts: ReadonlySet<ExportPart> = new Set(EXPORT_PARTS),
): EventExport {
  const eventId = event.id;

  const dump: EventExport = {
    format: 'libresesh.event',
    version: 1,
    exportedAt: new Date().toISOString(),
    event: {
      slug: event.slug,
      name: event.name,
      timezone: event.timezone,
      startDate: event.start_date,
      endDate: event.end_date,
      archived: event.archived === 1,
      createdAt: event.created_at,
      // An allow-list, which is what keeps the Telegram binding out: an
      // imported copy must never post into the original event's group.
      ...(parts.has('settings')
        ? {
            dayStartMin: event.day_start_min,
            dayEndMin: event.day_end_min,
            weekRailFrom: event.week_rail_from,
            userRoleLabel: event.user_role_label,
            defaultView: event.default_view === 'cal' ? ('cal' as const) : ('list' as const),
            auditKeep: event.audit_keep,
            showOfficialBadge: event.show_official_badge === 1,
            pitchesEnabled: event.pitches_enabled === 1,
            pitchDiscussionsEnabled: event.pitch_discussions_enabled === 1,
            pitchVoting: parsePitchVoting(event.pitch_voting),
            pitchVoteCredits: event.pitch_vote_credits,
            design: parseDesign(event.design),
            designOverridable: event.design_overridable === 1,
            sessionColor: parseSessionColor(event.session_color),
          }
        : {}),
    },
  };

  if (parts.has('permissions')) {
    // The effective matrix, not the stored overrides: a reader should not
    // need this version's defaults to know what the event allowed.
    dump.permissions = getPermissions(db, eventId);
  }

  if (parts.has('rooms')) {
    const rooms = db
      .prepare<[number], RoomRow>(
        'SELECT * FROM rooms WHERE event_id = ? AND deleted_at IS NULL ORDER BY sort_order, id',
      )
      .all(eventId);
    const roomWindows = roomWindowsFor(
      db,
      rooms.map((r) => r.id),
    );
    dump.rooms = rooms.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      capacity: r.capacity,
      color: r.color,
      booking: toRoomBooking(r, roomWindows.get(r.id)),
      sortOrder: r.sort_order,
    }));
  }

  if (parts.has('tracks')) {
    const tracks = db
      .prepare<[number], TrackRow>(
        'SELECT * FROM tracks WHERE event_id = ? AND deleted_at IS NULL ORDER BY sort_order, id',
      )
      .all(eventId);
    const trackWindows = trackWindowsFor(
      db,
      tracks.map((t) => t.id),
    );
    dump.tracks = tracks.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      color: t.color,
      sortOrder: t.sort_order,
      startMin: t.start_min,
      endMin: t.end_min,
      windows: trackWindows.get(t.id) ?? [],
      allowOverlap: t.allow_overlap === 1,
    }));
  }

  if (parts.has('tags')) {
    const tags = db
      .prepare<[number], TagRow>(
        'SELECT * FROM tags WHERE event_id = ? AND deleted_at IS NULL ORDER BY name',
      )
      .all(eventId);
    dump.tags = tags.map((t) => ({ id: t.id, name: t.name, color: t.color }));
  }

  if (parts.has('formats')) {
    const formats = db
      .prepare<[number], FormatRow>(
        'SELECT * FROM session_formats WHERE event_id = ? AND deleted_at IS NULL ORDER BY sort_order, id',
      )
      .all(eventId);
    dump.formats = formats.map((f) => ({ id: f.id, name: f.name, color: f.color }));
  }

  if (parts.has('breaks')) {
    const breaks = db
      .prepare<[number], BreakRow>(
        'SELECT * FROM breaks WHERE event_id = ? ORDER BY start_min, date IS NOT NULL, id',
      )
      .all(eventId);
    dump.breaks = breaks.map((b) => ({
      id: b.id,
      label: b.label,
      startMin: b.start_min,
      endMin: b.end_min,
      date: b.date,
    }));
  }

  // Authorship survives as a display name, so the resolver is only needed by
  // the parts that carry one.
  const names = new NameResolver(db, eventId);

  if (parts.has('people')) {
    const people = db
      .prepare<[number], PersonRow>(
        'SELECT * FROM people WHERE event_id = ? AND deleted_at IS NULL ORDER BY name',
      )
      .all(eventId);
    dump.people = people.map((p) => ({
      id: p.id,
      name: p.name,
      bio: p.bio,
      links: parseLinks(p.links),
      claimed: p.identity_id !== null,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));
  }

  if (parts.has('sessions')) {
    const sessions = db
      .prepare<[number], SessionRow>(
        'SELECT * FROM sessions WHERE event_id = ? AND deleted_at IS NULL ORDER BY starts_at, id',
      )
      .all(eventId);
    const sessionSpeakers = speakersBySession(
      db,
      sessions.map((s) => s.id),
    );
    const sessionTags = tagIdsBySession(
      db,
      sessions.map((s) => s.id),
    );
    // Aggregates only. How many people starred a session is part of the record
    // an organiser wants; which of them did is not theirs to export.
    const starCounts = new Map(
      db
        .prepare<[number], { session_id: number; n: number }>(
          `SELECT st.session_id AS session_id, COUNT(*) AS n
             FROM stars st JOIN sessions s ON s.id = st.session_id
            WHERE s.event_id = ? AND s.deleted_at IS NULL
            GROUP BY st.session_id`,
        )
        .all(eventId)
        .map((r) => [r.session_id, r.n] as const),
    );
    dump.sessions = sessions.map((s) => ({
      id: s.id,
      roomId: s.room_id,
      // A reference to a part left out of the file would point at nothing,
      // and the importer refuses a file that points at nothing.
      trackId: parts.has('tracks') ? s.track_id : null,
      formatId: parts.has('formats') ? s.format_id : null,
      type: s.type,
      blocksOpenBooking: s.blocks_open_booking === 1,
      title: s.title,
      description: s.description,
      speakers: (sessionSpeakers.get(s.id) ?? []).map((p) => p.name),
      speaker: (sessionSpeakers.get(s.id) ?? [])[0]?.name ?? '',
      livestreams: parseLinks(s.livestreams),
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      tagIds: parts.has('tags') ? (sessionTags.get(s.id) ?? []) : [],
      seriesId: s.series_id,
      createdByName: names.get(s.created_by),
      createdAt: s.created_at,
      updatedAt: s.updated_at,
      starCount: starCounts.get(s.id) ?? 0,
      // Only when set, so a published session reads exactly as it always has.
      // Left out, a draft would come back from its own export as published.
      ...(s.draft === 1 ? { draft: true } : {}),
      ...(s.nostr_optout === 1 ? { nostrOptOut: true } : {}),
    }));
  }

  if (parts.has('proposals')) {
    const proposals = db
      .prepare<[number], ProposalRow>(
        'SELECT * FROM proposals WHERE event_id = ? AND deleted_at IS NULL ORDER BY created_at, id',
      )
      .all(eventId);
    const proposalTags = new Map<number, number[]>();
    for (const row of db
      .prepare<[number], { proposal_id: number; tag_id: number }>(
        `SELECT pt.proposal_id, pt.tag_id FROM proposal_tags pt
           JOIN proposals p ON p.id = pt.proposal_id
          WHERE p.event_id = ?`,
      )
      .all(eventId)) {
      const list = proposalTags.get(row.proposal_id);
      if (list) list.push(row.tag_id);
      else proposalTags.set(row.proposal_id, [row.tag_id]);
    }
    const interestCounts = new Map(
      db
        .prepare<[number], { proposal_id: number; n: number }>(
          `SELECT pi.proposal_id AS proposal_id, COUNT(*) AS n
             FROM proposal_interest pi JOIN proposals p ON p.id = pi.proposal_id
            WHERE p.event_id = ? AND p.deleted_at IS NULL
            GROUP BY pi.proposal_id`,
        )
        .all(eventId)
        .map((r) => [r.proposal_id, r.n] as const),
    );
    const votes = voteCounts(db, eventId);
    // Hidden comments travel, marked: an export is the organiser's record,
    // and what they hid is part of what happened.
    const comments = new Map<number, ProposalCommentRow[]>();
    for (const row of db
      .prepare<[number], ProposalCommentRow>(
        `SELECT pc.* FROM proposal_comments pc JOIN proposals p ON p.id = pc.proposal_id
          WHERE p.event_id = ? AND p.deleted_at IS NULL AND pc.deleted_at IS NULL
          ORDER BY pc.created_at, pc.id`,
      )
      .all(eventId)) {
      const list = comments.get(row.proposal_id);
      if (list) list.push(row);
      else comments.set(row.proposal_id, [row]);
    }
    const speakers = speakerNames(db, eventId);
    const speakerName = (id: number | null): string =>
      id === null ? '' : (speakers.get(id) ?? '');
    dump.proposals = proposals.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      speakerId: p.speaker_id,
      speaker: speakerName(p.speaker_id),
      tagIds: parts.has('tags') ? (proposalTags.get(p.id) ?? []) : [],
      formatId: parts.has('formats') ? p.format_id : null,
      durationMin: p.duration_min,
      preferredDay: p.preferred_day,
      preferredStartMin: p.preferred_start_min,
      placedSessionId: parts.has('sessions') ? p.placed_session_id : null,
      createdByName: names.get(p.created_by),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      interestCount: interestCounts.get(p.id) ?? 0,
      voteCount: votes.get(p.id) ?? 0,
      ...(p.nostr_optout === 1 ? { nostrOptOut: true } : {}),
      ...(comments.has(p.id)
        ? {
            comments: (comments.get(p.id) ?? []).map((c) => ({
              body: c.body,
              createdByName: names.get(c.created_by),
              createdAt: c.created_at,
              hidden: c.hidden === 1,
            })),
          }
        : {}),
    }));
  }

  if (parts.has('contributions')) {
    const contributions = db
      .prepare<[number], ContributionRow>(
        `SELECT c.* FROM contributions c JOIN sessions s ON s.id = c.session_id
          WHERE s.event_id = ? AND c.deleted_at IS NULL AND s.deleted_at IS NULL
          ORDER BY c.session_id, c.created_at, c.id`,
      )
      .all(eventId);
    dump.contributions = contributions.map((c) => ({
      id: c.id,
      sessionId: c.session_id,
      kind: c.kind,
      body: c.body,
      url: c.url,
      createdByName: names.get(c.created_by),
      createdAt: c.created_at,
      hidden: c.hidden === 1,
    }));
  }

  return dump;
}
