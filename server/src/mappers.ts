import { toRoomBooking, type RoomWindows } from './roomBooking.js';
import type {
  BreakDto,
  CodeState,
  ContributionDto,
  Role,
  EventDto,
  EventSummary,
  PersonDto,
  LabelledLink,
  PersonRef,
  ProposalCommentDto,
  ProposalDto,
  RoomDto,
  SessionDto,
  TagDto,
  FormatDto,
  TrackDto,
  TrackWindowDto,
  AuditValue,
} from './shared/types.js';
import type {
  BreakRow,
  ContributionRow,
  Db,
  EventRow,
  PersonRow,
  ProposalCommentRow,
  ProposalRow,
  RoomRow,
  SessionRow,
  TagRow,
  FormatRow,
  TrackRow,
} from './db.js';

import { NameResolver } from './eventIdentity.js';
import { parseDesign } from './shared/designs.js';
import { parseSessionColor } from './shared/sessionColor.js';
import { parsePitchVoting } from './shared/pitchVoting.js';
import { voteCounts, votesBy } from './pitchVotes.js';
import { naddrBySession } from './nostr/badge.js';

export const toEventSummary = (e: EventRow): EventSummary => ({
  slug: e.slug,
  name: e.name,
  startDate: e.start_date,
  endDate: e.end_date,
  archived: e.archived === 1,
});

export const toEventDto = (e: EventRow): EventDto => ({
  ...toEventSummary(e),
  id: e.id,
  timezone: e.timezone,
  dayStartMin: e.day_start_min,
  weekRailFrom: e.week_rail_from,
  dayEndMin: e.day_end_min,
  userRoleLabel: e.user_role_label,
  auditKeep: e.audit_keep,
  showOfficialBadge: e.show_official_badge === 1,
  defaultView: e.default_view === 'cal' ? 'cal' : 'list',
  pitchesEnabled: e.pitches_enabled === 1,
  pitchDiscussionsEnabled: e.pitch_discussions_enabled === 1,
  pitchVoting: parsePitchVoting(e.pitch_voting),
  pitchVoteCredits: e.pitch_vote_credits,
  design: parseDesign(e.design),
  designOverridable: e.design_overridable === 1,
  sessionColor: parseSessionColor(e.session_color),
  nostrEnabled: e.nostr_enabled === 1,
});

/**
 * The settings the audit log itemises, in the order the Settings form shows
 * them, so an edit's line reads the way the organiser remembers making it.
 * Passwords are not here: the row records *that* one changed, never a value.
 * Timezone is fixed at creation and listed so the creation line carries it.
 */
export const SETTINGS_FIELDS = [
  'name',
  'slug',
  'timezone',
  'startDate',
  'endDate',
  'dayStartMin',
  'dayEndMin',
  'weekRailFrom',
  'defaultView',
  'userRoleLabel',
  'auditKeep',
  'showOfficialBadge',
  'pitchesEnabled',
  'pitchDiscussionsEnabled',
  'pitchVoting',
  'pitchVoteCredits',
  'design',
  'designOverridable',
  'sessionColor',
  'archived',
] as const;

export type SettingsField = (typeof SETTINGS_FIELDS)[number];

/** What a creation line lists: enough to say what the event was, and no more.
 *  Every other setting's starting value is the `from` of its first edit. */
export const CREATION_FIELDS = [
  'name',
  'slug',
  'timezone',
  'startDate',
  'endDate',
] as const satisfies readonly SettingsField[];

/** One reading of an event's settings, in the API's names and types, for
 *  `diffFields` to compare against another. */
export const settingsReading = (e: EventRow): Record<SettingsField, AuditValue> => ({
  name: e.name,
  slug: e.slug,
  timezone: e.timezone,
  startDate: e.start_date,
  endDate: e.end_date,
  dayStartMin: e.day_start_min,
  dayEndMin: e.day_end_min,
  weekRailFrom: e.week_rail_from,
  defaultView: e.default_view,
  userRoleLabel: e.user_role_label,
  auditKeep: e.audit_keep,
  showOfficialBadge: e.show_official_badge === 1,
  pitchesEnabled: e.pitches_enabled === 1,
  pitchDiscussionsEnabled: e.pitch_discussions_enabled === 1,
  pitchVoting: parsePitchVoting(e.pitch_voting),
  pitchVoteCredits: e.pitch_vote_credits,
  design: parseDesign(e.design),
  designOverridable: e.design_overridable === 1,
  sessionColor: parseSessionColor(e.session_color),
  archived: e.archived === 1,
});

export const toRoomDto = (r: RoomRow, windows?: RoomWindows): RoomDto => ({
  id: r.id,
  name: r.name,
  description: r.description,
  capacity: r.capacity,
  color: r.color,
  booking: toRoomBooking(r, windows),
  sortOrder: r.sort_order,
});

export const toTrackDto = (t: TrackRow, windows: TrackWindowDto[] = []): TrackDto => ({
  id: t.id,
  name: t.name,
  description: t.description,
  color: t.color,
  startMin: t.start_min,
  endMin: t.end_min,
  windows,
  allowOverlap: t.allow_overlap === 1,
  sortOrder: t.sort_order,
});

export const toBreakDto = (b: BreakRow): BreakDto => ({
  id: b.id,
  label: b.label,
  startMin: b.start_min,
  endMin: b.end_min,
  date: b.date,
});

export const toTagDto = (t: TagRow): TagDto => ({ id: t.id, name: t.name, color: t.color });

export const toFormatDto = (f: FormatRow): FormatDto => ({
  id: f.id,
  name: f.name,
  color: f.color,
});

/** Links are stored as a JSON string; a malformed row must not break the page. */
export function parseLinks(raw: string): LabelledLink[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is LabelledLink =>
        typeof l === 'object' &&
        l !== null &&
        typeof (l as LabelledLink).label === 'string' &&
        typeof (l as LabelledLink).url === 'string',
    );
  } catch {
    return [];
  }
}

/**
 * What the `people` row does not carry itself. The first two are public and
 * on every DTO; the rest only organisers are shown (`disclose`), see
 * `PersonDto`.
 */
export interface PersonFacts {
  username: string | null;
  creditable: boolean;
  role: Role | null;
  holderUid: string | null;
  codeState: CodeState;
  lastSeenAt: string | null;
  joinedAt: string | null;
  sessionCount: number;
}

export const NOBODY: PersonFacts = {
  username: null,
  creditable: true,
  role: null,
  holderUid: null,
  codeState: 'none',
  lastSeenAt: null,
  joinedAt: null,
  sessionCount: 0,
};

export const toPersonDto = (
  row: PersonRow,
  viewerIdentityId: number,
  facts: PersonFacts,
  disclose = false,
): PersonDto => ({
  id: row.id,
  name: row.name,
  bio: row.bio,
  links: parseLinks(row.links),
  isMine: row.identity_id !== null && row.identity_id === viewerIdentityId,
  claimed: row.identity_id !== null,
  archivedAt: row.archived_at,
  username: facts.username,
  creditable: facts.creditable,
  ...(disclose
    ? {
        role: facts.role,
        holderUid: facts.holderUid,
        codeState: facts.codeState,
        lastSeenAt: facts.lastSeenAt,
        joinedAt: facts.joinedAt,
        sessionCount: facts.sessionCount,
      }
    : {}),
  updatedAt: row.updated_at,
});

/**
 * Who holds each profile, what they have done here, and whether the phrase
 * they were sent has ever been used. One query for the whole People list,
 * which is why the counts are subqueries rather than a second round trip.
 *
 * `codeState` reads the code itself — whether this person has a `link_codes`
 * row at all, and whether it carries a `used_at`. The tempting signal for the
 * used half, `identities.last_seen_at`, does not work: the identity middleware
 * throttles that write to once a minute, so a speaker who redeems their code
 * and starts reading straight away still looks as though they never arrived.
 *
 * Re-minting a code for someone who already has a device drops back to
 * `pending`, and that is right — the new phrase is outstanding until it is
 * used. Revoking deletes the row, so the state is `none` again: an organiser
 * is told there is nothing outstanding, not that a dead phrase is in the
 * wild.
 */
export function personFacts(db: Db, eventId: number, onlyId?: number): Map<number, PersonFacts> {
  const rows = db
    .prepare<
      [number, number, number, number, number],
      {
        id: number;
        username: string | null;
        role: Role | null;
        holder_uid: string | null;
        code_state: CodeState;
        last_seen_at: string | null;
        joined_at: string | null;
        session_count: number;
      }
    >(
      // `link_codes.person_id` is unique where set, so this joins at most one
      // code per person.
      `SELECT p.id AS id,
              ei.display_name AS username,
              r.role AS role,
              i.public_id AS holder_uid,
              CASE WHEN lc.id IS NULL THEN 'none'
                   WHEN lc.used_at IS NULL THEN 'pending'
                   ELSE 'used' END AS code_state,
              i.last_seen_at AS last_seen_at,
              ei.claimed_at AS joined_at,
              (SELECT COUNT(*) FROM session_speakers ss
                 JOIN sessions s ON s.id = ss.session_id
                WHERE ss.person_id = p.id AND s.deleted_at IS NULL) AS session_count
         FROM people p
    LEFT JOIN identities i ON i.id = p.identity_id
    LEFT JOIN event_identities ei ON ei.identity_id = p.identity_id AND ei.event_id = ?
    LEFT JOIN roles r ON r.identity_id = p.identity_id AND r.event_id = ?
    LEFT JOIN link_codes lc ON lc.person_id = p.id
        WHERE p.event_id = ? AND p.deleted_at IS NULL AND (? = 0 OR p.id = ?)`,
    )
    .all(eventId, eventId, eventId, onlyId ?? 0, onlyId ?? 0);
  return new Map(
    rows.map((r) => [
      r.id,
      {
        username: r.username,
        creditable: r.role !== 'viewer',
        role: r.role,
        holderUid: r.holder_uid,
        codeState: r.code_state,
        lastSeenAt: r.last_seen_at,
        joinedAt: r.joined_at,
        sessionCount: r.session_count,
      },
    ]),
  );
}

/** One person's facts, for a route that answers about one row. */
export const factsFor = (db: Db, eventId: number, personId: number): PersonFacts =>
  personFacts(db, eventId, personId).get(personId) ?? NOBODY;

export function tagIdsBySession(db: Db, sessionIds: number[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  if (sessionIds.length === 0) return out;
  const placeholders = sessionIds.map(() => '?').join(',');
  const rows = db
    .prepare<number[], { session_id: number; tag_id: number }>(
      `SELECT session_id, tag_id FROM session_tags WHERE session_id IN (${placeholders})`,
    )
    .all(...sessionIds);
  for (const row of rows) {
    const list = out.get(row.session_id);
    if (list) list.push(row.tag_id);
    else out.set(row.session_id, [row.tag_id]);
  }
  return out;
}

export function toSessionDto(
  row: SessionRow,
  tagIds: number[],
  authorName: string,
  speakers: PersonRef[],
  /** The session's address on Nostr, once a relay has it; see `naddrBySession`. */
  nostr: { naddr: string } | null = null,
): SessionDto {
  return {
    id: row.id,
    roomId: row.room_id,
    trackId: row.track_id,
    type: row.type,
    formatId: row.format_id,
    blocksOpenBooking: row.blocks_open_booking === 1,
    title: row.title,
    description: row.description,
    speakers,
    livestreams: parseLinks(row.livestreams),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    tagIds,
    createdBy: row.created_by,
    createdByName: authorName,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    seriesId: row.series_id,
    draft: row.draft === 1,
    nostrOptOut: row.nostr_optout === 1,
    nostr,
  };
}

/**
 * Everyone speaking at each of `sessionIds`, in credit order, in one query.
 * Sessions with nobody credited are simply absent from the map.
 */
export function speakersBySession(db: Db, sessionIds: number[]): Map<number, PersonRef[]> {
  const out = new Map<number, PersonRef[]>();
  if (sessionIds.length === 0) return out;
  const rows = db
    .prepare<number[], { session_id: number; id: number; name: string }>(
      `SELECT ss.session_id, p.id, p.name
         FROM session_speakers ss
         JOIN people p ON p.id = ss.person_id
        WHERE ss.session_id IN (${sessionIds.map(() => '?').join(',')})
          AND p.deleted_at IS NULL
        ORDER BY ss.session_id, ss.sort_order, p.id`,
    )
    .all(...sessionIds);
  for (const row of rows) {
    const list = out.get(row.session_id);
    if (list) list.push({ id: row.id, name: row.name });
    else out.set(row.session_id, [{ id: row.id, name: row.name }]);
  }
  return out;
}

/** Speaker names for a set of proposals, resolved in one query. */
export function speakerNames(db: Db, eventId: number): Map<number, string> {
  const rows = db
    .prepare<[number], { id: number; name: string }>(
      'SELECT id, name FROM people WHERE event_id = ? AND deleted_at IS NULL',
    )
    .all(eventId);
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** Load one session as a DTO (tags, author and speakers resolved). */
export function loadSessionDto(db: Db, row: SessionRow): SessionDto {
  const tagIds = tagIdsBySession(db, [row.id]).get(row.id) ?? [];
  const names = new NameResolver(db, row.event_id);
  const speakers = speakersBySession(db, [row.id]).get(row.id) ?? [];
  const event = db
    .prepare<[number], EventRow>('SELECT * FROM events WHERE id = ?')
    .get(row.event_id)!;
  const nostr = naddrBySession(db, event, [row.id]).get(row.id) ?? null;
  return toSessionDto(row, tagIds, names.get(row.created_by), speakers, nostr);
}

/** Proposal DTOs need per-viewer interest, so they are built with the viewer. */
export function loadProposalDtos(db: Db, eventId: number, viewerIdentityId: number): ProposalDto[] {
  const rows = db
    .prepare<[number], ProposalRow>(
      'SELECT * FROM proposals WHERE event_id = ? AND deleted_at IS NULL ORDER BY created_at',
    )
    .all(eventId);
  if (rows.length === 0) return [];

  const names = new NameResolver(db, eventId);
  const speakers = speakerNames(db, eventId);

  const tags = new Map<number, number[]>();
  for (const row of db
    .prepare<[number], { proposal_id: number; tag_id: number }>(
      `SELECT pt.proposal_id, pt.tag_id FROM proposal_tags pt
         JOIN proposals p ON p.id = pt.proposal_id WHERE p.event_id = ?`,
    )
    .all(eventId)) {
    const list = tags.get(row.proposal_id);
    if (list) list.push(row.tag_id);
    else tags.set(row.proposal_id, [row.tag_id]);
  }

  const counts = new Map(
    db
      .prepare<[number], { proposal_id: number; n: number }>(
        `SELECT pi.proposal_id, COUNT(*) AS n FROM proposal_interest pi
           JOIN proposals p ON p.id = pi.proposal_id WHERE p.event_id = ?
          GROUP BY pi.proposal_id`,
      )
      .all(eventId)
      .map((r) => [r.proposal_id, r.n]),
  );
  const mine = new Set(
    db
      .prepare<[number, number], { proposal_id: number }>(
        `SELECT pi.proposal_id FROM proposal_interest pi
           JOIN proposals p ON p.id = pi.proposal_id
          WHERE p.event_id = ? AND pi.identity_id = ?`,
      )
      .all(eventId, viewerIdentityId)
      .map((r) => r.proposal_id),
  );

  const comments = proposalCommentCounts(db, eventId);
  const votes = voteCounts(db, eventId);
  const myVotes = votesBy(db, eventId, viewerIdentityId);

  return rows.map((row) =>
    toProposalDto(row, {
      tagIds: tags.get(row.id) ?? [],
      authorName: names.get(row.created_by),
      speakerName: row.speaker_id === null ? '' : (speakers.get(row.speaker_id) ?? ''),
      interestCount: counts.get(row.id) ?? 0,
      interested: mine.has(row.id),
      commentCount: comments.get(row.id) ?? 0,
      voteCount: votes.get(row.id) ?? 0,
      myVotes: myVotes.get(row.id) ?? 0,
    }),
  );
}

/**
 * proposalId -> comments in its discussion, for one pitch or the whole board.
 *
 * Hidden comments are left out for everyone, organisers included: the count
 * rides on `proposal.updated`, which is broadcast to the room, so it cannot be
 * a number that depends on who is reading. Empty while the event has
 * discussions off — the threads are hidden, and a count would point at them.
 */
export function proposalCommentCounts(
  db: Db,
  eventId: number,
  proposalId?: number,
): Map<number, number> {
  const enabled = db
    .prepare<[number], { on: number }>(
      'SELECT pitch_discussions_enabled AS "on" FROM events WHERE id = ?',
    )
    .get(eventId);
  if (enabled?.on !== 1) return new Map();
  return new Map(
    db
      .prepare<[number, number | null, number | null], { proposal_id: number; n: number }>(
        `SELECT pc.proposal_id, COUNT(*) AS n FROM proposal_comments pc
           JOIN proposals p ON p.id = pc.proposal_id
          WHERE p.event_id = ? AND pc.deleted_at IS NULL AND pc.hidden = 0
            AND (? IS NULL OR pc.proposal_id = ?)
          GROUP BY pc.proposal_id`,
      )
      .all(eventId, proposalId ?? null, proposalId ?? null)
      .map((r) => [r.proposal_id, r.n]),
  );
}

export function toProposalDto(
  row: ProposalRow,
  extra: {
    tagIds: number[];
    authorName: string;
    speakerName: string;
    interestCount: number;
    interested: boolean;
    commentCount: number;
    voteCount: number;
    myVotes: number;
  },
): ProposalDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    speaker: extra.speakerName,
    speakerId: row.speaker_id,
    tagIds: extra.tagIds,
    formatId: row.format_id,
    durationMin: row.duration_min,
    preferredDay: row.preferred_day,
    preferredStartMin: row.preferred_start_min,
    createdBy: row.created_by,
    createdByName: extra.authorName,
    placedSessionId: row.placed_session_id,
    interestCount: extra.interestCount,
    interested: extra.interested,
    voteCount: extra.voteCount,
    myVotes: extra.myVotes,
    commentCount: extra.commentCount,
    nostrOptOut: row.nostr_optout === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toProposalCommentDto(
  row: ProposalCommentRow,
  authorName: string,
): ProposalCommentDto {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    body: row.body,
    createdBy: row.created_by,
    createdByName: authorName,
    createdAt: row.created_at,
    hidden: row.hidden === 1,
  };
}

export function toContributionDto(row: ContributionRow, authorName: string): ContributionDto {
  return {
    id: row.id,
    sessionId: row.session_id,
    kind: row.kind,
    body: row.body,
    url: row.url,
    createdBy: row.created_by,
    createdByName: authorName,
    createdAt: row.created_at,
    hidden: row.hidden === 1,
  };
}
