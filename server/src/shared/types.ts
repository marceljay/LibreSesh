/** API payload types shared by the server and the web client. */

import type { PermissionMatrix } from './capabilities.js';
import type { Design } from './designs.js';
import type { SessionColor } from './sessionColor.js';
import type { DemoSettings } from './demoSettings.js';
import type { PitchVoting, VoteCredits } from './pitchVoting.js';

export type Role = 'viewer' | 'user' | 'speaker' | 'admin';
export type SessionType = 'official' | 'open';
export type ContributionKind = 'note' | 'link' | 'question';
/** Where a profile's speaker code stands: never minted (or revoked), minted
 *  and still unused, or redeemed at the login page. */
export type CodeState = 'none' | 'pending' | 'used';

/** What the login page needs before anyone is in: the username this device already
 *  holds here, if it has entered before. */
export interface LoginDto {
  heldName: string | null;
}

export interface Me {
  id: number;
  /** Your "UID": 5 hex chars, the same at every event on this instance.
   *  Shown only to you and to admins — never on a public profile. */
  uid: string;
  /** The name you are offered when entering a new event. Inside an event the
   *  name that counts is `BundleDto.displayName`. */
  displayName: string;
  /** Role held per event slug. Absent slug = no access. */
  roles: Record<string, Role>;
  /** Public-demo instance. Only labels the build as a demo — it does **not**
   *  mean this event's login page is open; see `demoEventSlugs`. */
  demoMode: boolean;
  /** The commit the server is running, short form, when its environment says
   *  — the About page falls back to this where the bundle's own stamp is
   *  missing. `null` where nothing said. */
  commit: string | null;
  /** The events whose login page offers roles as buttons instead of asking for a
   *  password. Everything else on a demo instance is a real event with real
   *  passwords. Empty unless the instance is in demo mode. */
  demoEventSlugs: string[];
}

/** A generated demo event, for the host's demo page. */
export interface DemoEventDto {
  slug: string;
  name: string;
  startDate: string;
  endDate: string;
  archived: boolean;
  settings: DemoSettings;
}

/** A demo just built. Passwords are here once and never again; none on a demo
 *  instance, where the login does not check them. */
export interface DemoEventCreated extends DemoEventDto {
  sessionCount: number;
  generatedPasswords: GeneratedPasswords;
}

/** A short-lived phrase that lets another device adopt this identity. */
export interface LinkCodeDto {
  phrase: string;
  expiresAt: string;
}

/**
 * Passwords the server invented for roles the creator left blank. Returned
 * once, on creation: they are stored hashed and cannot be read back later.
 */
export interface GeneratedPasswords {
  viewerPassword?: string;
  userPassword?: string;
  adminPassword?: string;
}

/** What one import document put on the grid, repeats already expanded. */
export interface ImportCounts {
  rooms: number;
  tracks: number;
  tags: number;
  formats: number;
  breaks: number;
  sessions: number;
  /** Profiles created for speaker names nobody in this event answered to. */
  people: number;
}

/**
 * The answer to an import, and to the dry run that rehearses it. Shared because
 * the screen that shows a rehearsal is the same screen that shows the real
 * thing — only `dryRun` and `eventId` tell them apart.
 */
export interface ImportResult {
  slug: string;
  /** Absent on a dry run: nothing was written, so there is no id to give. */
  eventId: number | null;
  dryRun: boolean;
  counts: ImportCounts;
  /** Things worth a second look that are not reasons to refuse the import. */
  warnings: string[];
  /** Only the passwords this instance invented, shown once. */
  generatedPasswords: GeneratedPasswords;
}

/** Where an event invite (D9) stands. Only `open` can still create an event. */
export type EventInviteState = 'open' | 'used' | 'revoked' | 'expired';

/** One event invite as the host sees it. The token is not part of it: it is
 *  shown once when the invite is made and only its hash is kept. */
export interface EventInviteDto {
  id: number;
  /** The host's own label for who the link was for. */
  note: string | null;
  /** Set when the invite can only create this one event address. */
  slug: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  /** The event it made, or null — unused, or the event has since been deleted. */
  usedEvent: { slug: string; name: string } | null;
  revokedAt: string | null;
  state: EventInviteState;
}

/** What an invited person's browser learns about the link it was opened with. */
export interface EventInviteCheck {
  slug: string | null;
  expiresAt: string;
}

export interface EventSummary {
  slug: string;
  name: string;
  startDate: string;
  endDate: string;
  archived: boolean;
}

/** The two ways a schedule can be read: the day as a grid of rooms, or as one
 *  column in time order. */
export type ViewMode = 'cal' | 'list';

export interface EventDto extends EventSummary {
  id: number;
  timezone: string;
  dayStartMin: number;
  /** Longest event that still shows one flat strip of day tabs; above it the
   *  days split into a rail of weeks. */
  weekRailFrom: number;
  dayEndMin: number;
  /** What this event calls its middle role, e.g. "attendee". */
  userRoleLabel: string;
  /** How many audit entries this event keeps; 0 keeps everything. */
  auditKeep: number;
  /** Whether the grid and the list badge an official session. Off by default —
   *  on an event where everything is official the badge says nothing, and on
   *  an unconference it is noise. The session's own panel always says. */
  showOfficialBadge: boolean;
  /** The view a reader who has not picked one gets. The switch still works;
   *  this is only where the schedule opens. */
  defaultView: ViewMode;
  /**
   * Whether this event runs a pitch board. On by default; an event with a fixed
   * programme turns it off and the link, the route and the pitch form all go.
   * Off is a hide, not a delete — whatever is already on the board stays, and
   * turning it back on brings it back untouched.
   */
  pitchesEnabled: boolean;
  /**
   * Whether each pitch carries a discussion. On by default. Off hides the
   * threads and refuses new comments; like the board itself it is a hide, and
   * the comments already written come back when it is turned on again.
   */
  pitchDiscussionsEnabled: boolean;
  /** How the board is voted on — see `shared/pitchVoting.ts`. */
  pitchVoting: PitchVoting;
  /** Credits each person has in the quadratic mode. Kept while the mode is
   *  `interest`, so switching back finds the number the organiser chose. */
  pitchVoteCredits: number;
  /** The design everyone sees this event in. Chosen by an organiser. */
  design: Design;
  /** Whether a person may pick another design for themselves, in their own
   *  browser. Off, everyone sees `design`. */
  designOverridable: boolean;
  /** Where the list view takes the colour of a session's time from. */
  sessionColor: SessionColor;
  /** The programme is published to Nostr: the forms say so and offer the opt-out. */
  nostrEnabled: boolean;
}

/** A person as they appear on somebody else's record: id and name, nothing
 *  more. The full profile is `PersonDto`. */
export interface PersonRef {
  id: number;
  name: string;
}

export interface RoomDto {
  id: number;
  name: string;
  description: string;
  capacity: number | null;
  /** Hex, from the ROOM_COLORS palette by default but free-form. */
  color: string;
  /** Who besides organisers may book this room, and when. */
  booking: RoomBookingDto;
  sortOrder: number;
}

/** The two roles a room's booking is set for. `user` is the attendee role; a
 *  viewer whose event lets viewers create sessions books on the attendee
 *  setting. Organisers book any room at any hour and have no entry. */
export type BookingRole = 'user' | 'speaker';

/**
 * The hours one role may book a room between: local minutes in the event's
 * timezone, the same shape a track's hours have. Both null means any hour;
 * `windows` are single days that replace the pair for that date.
 */
export interface RoomBookingHoursDto {
  startMin: number | null;
  endMin: number | null;
  windows: TrackWindowDto[];
}

/**
 * One entry per role: null when that role may not book the room, the hours it
 * may book it between when it may. Both null is a room only organisers place
 * sessions in.
 */
export type RoomBookingDto = Record<BookingRole, RoomBookingHoursDto | null>;

export interface TagDto {
  id: number;
  name: string;
  color: string;
}

/**
 * What kind of session this is: a talk, a workshop, a panel. Defined per event
 * in Manage Event, so the list is whatever this event runs — the app ships
 * suggestions (`shared/formats.ts`), not a fixed set.
 *
 * Deliberately not `SessionType`, which is `official | open` and says who
 * placed the session rather than what it is.
 */
export interface FormatDto {
  id: number;
  name: string;
  color: string;
}

/** A label and an http(s) link. Profiles have carried a few since §4;
 *  sessions carry their streams the same way rather than in a second shape. */
export interface LabelledLink {
  label: string;
  url: string;
}

export interface PersonDto {
  id: number;
  name: string;
  bio: string;
  links: LabelledLink[];
  /** True when this profile belongs to the requesting identity. */
  isMine: boolean;
  /** True when some attendee owns it, so only they and organisers may edit. */
  claimed: boolean;
  /** The holder's username in this event — what the room calls them — or
   *  null for a profile nobody has claimed. Public: it is on everything
   *  they post already. */
  username: string | null;
  /**
   * When an organiser tidied this profile out of the way, or null for a live
   * one. An archived profile is not a deleted one: it keeps its sessions, its
   * bio, its role and whoever holds it, and drops out of the People list and
   * the speaker picker only.
   *
   * Public, unlike the organiser-only facts below, because the one person who
   * most needs to know is the holder — they are the way back out, and they
   * cannot ask for it if their own profile does not say so. It discloses
   * nothing about who runs the event.
   */
  archivedAt: string | null;
  /**
   * Whether this person may be credited as a speaker by someone who is not
   * an organiser: true for an unclaimed profile and for a holder with the
   * attendee role or above, false for a viewer's — a livestream audience
   * did not come to give a talk. One boolean, not the role, so nothing
   * else about who runs the event is disclosed. Organisers may credit
   * anyone.
   */
  creditable: boolean;
  /**
   * Organisers only — absent for everyone else, who have no business knowing
   * who runs the event. The role held by the identity that claims this
   * profile, or null when nobody claims it.
   */
  role?: Role | null;
  /**
   * Organisers only. The UID of the identity holding this profile — stable
   * across every event on the instance, unlike the profile id, which is per
   * event. Absent for everyone else: printed beside a name in public it would
   * tie one person's names together between events.
   */
  holderUid?: string | null;
  /**
   * Organisers only. Whether a speaker code exists for this profile and, if
   * so, whether it has been used: `pending` is a phrase still sitting in an
   * unread email, `used` one that has been typed at the login page at least once,
   * `none` a profile that was never sent one (or whose code was revoked).
   *
   * Three states rather than a `codePending` boolean because an organiser
   * looking at a profile asks two different questions — "did I ever send
   * this person a phrase?" and "are they still waiting to use it?" — and a
   * boolean answers only the second. `claimed` answers neither: minting
   * attaches an identity at mint time, so it claims the profile immediately.
   */
  codeState?: CodeState;
  /** Organisers only. Last request from this person's device anywhere on the
   *  instance, minute-coarse; null for a profile nobody holds, and for one
   *  whose speaker code was minted but never redeemed — a mint is not a visit. */
  lastSeenAt?: string | null;
  /** Organisers only. When they first took a username here; null for a
   *  profile nobody holds. */
  joinedAt?: string | null;
  /** Organisers only. Live sessions this person is credited on. */
  sessionCount?: number;
  updatedAt: string;
}

/**
 * Somebody asking for the profile an organiser left for them, waiting on an
 * organiser to agree. Organisers see every open request; everyone else sees
 * only their own, including one that was turned down, so a request does not
 * simply vanish without an answer.
 */
export interface ProfileClaimDto {
  id: number;
  /** The profile being asked for. */
  personId: number;
  personName: string;
  /** Who is asking, as this event knows them. */
  username: string;
  /** Organisers only: the identity behind the request. */
  requesterUid?: string;
  /** Organisers only: the profile they hold now, which approving folds in. */
  requesterPersonId?: number | null;
  requestedAt: string;
  /** Set when an organiser turned it down. */
  declinedAt: string | null;
  isMine: boolean;
}

export interface PersonDetailDto {
  person: PersonDto;
  sessions: SessionDto[];
}

export interface SessionDto {
  id: number;
  roomId: number;
  /** null when the event has no tracks, or the session is not on one. */
  trackId: number | null;
  type: SessionType;
  /** What kind of session it is, or null when the event defines no formats or
   *  nobody picked one. Independent of `type`: an open session can be a
   *  workshop, and an official one can be a jam. */
  formatId: number | null;
  /** This session holds the floor: while it runs, attendees may not place an
   *  open session anywhere in the event. Official sessions only, and only an
   *  organiser can set it. Speakers and organisers are not stopped by it —
   *  what they place is badged as competing instead. */
  blocksOpenBooking: boolean;
  title: string;
  description: string;
  /**
   * Everyone giving this session, in credit order — the first name is the one
   * a cramped block truncates to. Empty when nobody is credited.
   */
  speakers: PersonRef[];
  /**
   * Watch-along links, http(s). Usually empty, sometimes one, occasionally
   * several: a main camera, a room's own feed, an interpreted channel. The
   * UI hides the row entirely rather than showing it blank.
   */
  livestreams: LabelledLink[];
  /** UTC ISO-8601. */
  startsAt: string;
  endsAt: string;
  tagIds: number[];
  createdBy: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  /** Opaque id shared by sessions linked into one series, or null when this
   *  one stands alone. The form shows the link controls only when it is set
   *  and there is more than one member — see the linked-sessions spec. */
  seriesId: string | null;
  /** Kept off the schedule. Only organisers, whoever added it and the people
   *  credited on it are ever sent one, and it claims no room or time: the
   *  clash and hold rules skip it until it is published. */
  draft: boolean;
  /** Kept off Nostr by its author or an organiser. */
  nostrOptOut: boolean;
  /** Where it is on Nostr once a relay has accepted it; null otherwise. */
  nostr: { naddr: string } | null;
}

export interface ContributionDto {
  id: number;
  sessionId: number;
  kind: ContributionKind;
  body: string;
  url: string | null;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  hidden: boolean;
}

export interface ProposalDto {
  id: number;
  title: string;
  description: string;
  speaker: string;
  speakerId: number | null;
  tagIds: number[];
  /** What kind of session it would be; carried onto the session when placed. */
  formatId: number | null;
  /** The pitcher's wishes for a slot — a length, a day (YYYY-MM-DD) and a start
   *  in minutes after local midnight. Each is null when not given, and none is
   *  a booking: they prefill the placing form and the organiser may change them. */
  durationMin: number | null;
  preferredDay: string | null;
  preferredStartMin: number | null;
  createdBy: number;
  createdByName: string;
  /** Set once an organiser has placed it on the grid. */
  placedSessionId: number | null;
  /** How many people said they would come. */
  interestCount: number;
  /** Whether the requesting identity is one of them. */
  interested: boolean;
  /** Quadratic votes cast on it by everyone. Read it where the event's
   *  `pitchVoting` is `quadratic`; in the other mode it is whatever was cast
   *  while the event was in this one. */
  voteCount: number;
  /** The requesting identity's own votes on it. Always 0 on a broadcast:
   *  a stream frame is built for nobody in particular. */
  myVotes: number;
  /** Comments in its discussion, not counting any an organiser has hidden.
   *  Always 0 while the event has discussions off. */
  commentCount: number;
  /** Kept off Nostr; the session it becomes inherits this. */
  nostrOptOut: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One comment in the discussion under a pitch. */
export interface ProposalCommentDto {
  id: number;
  proposalId: number;
  /** Plain text with `@mentions`; never markdown. */
  body: string;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  /** Hidden by an organiser. Only organisers are sent a hidden comment. */
  hidden: boolean;
}

/** A thematic strand across rooms and days. One per session at most, because
 *  the schedule can lay tracks out as its columns. */
/** A day that keeps different hours from the track's own. */
export interface TrackWindowDto {
  /** 'YYYY-MM-DD'. */
  date: string;
  startMin: number;
  endMin: number;
}

export interface TrackDto {
  id: number;
  name: string;
  /**
   * What the strand is for, in the organiser's words — the same job a room's
   * description does, for the other kind of column. '' when unset.
   */
  description: string;
  color: string;
  sortOrder: number;
  /**
   * The hours of the day this track accepts sessions in, as local minutes in
   * the event's timezone. Both null — the default — means any hour, and the
   * track behaves as it always has.
   */
  startMin: number | null;
  endMin: number | null;
  /** Days that replace the window above, earliest first. */
  windows: TrackWindowDto[];
  /** Whether two sessions on this track may run at the same time. False — the
   *  default — refuses the second one to everybody but an organiser. */
  allowOverlap: boolean;
}

/**
 * Lunch, dinner, the coffee break. Belongs to the event rather than to a room
 * or a session: it is drawn behind the whole grid, nobody is listed as running
 * it, and it cannot be opened — it is there so the schedule reads honestly and
 * nobody books over it by accident.
 */
export interface BreakDto {
  id: number;
  label: string;
  /** Local minutes since midnight in the event's timezone. */
  startMin: number;
  /** Exclusive. 1440 is midnight closing the day. */
  endMin: number;
  /** 'YYYY-MM-DD' for one day only; null means every day of the event. */
  date: string | null;
}

export interface BundleDto {
  event: EventDto;
  role: Role;
  /** What you go by inside this event. Names are unique per event, not
   *  globally, so this is not necessarily `Me.displayName`. */
  displayName: string;
  rooms: RoomDto[];
  tags: TagDto[];
  /** In the organiser's running order, not alphabetical. Empty until the
   *  organiser defines some, which is the state most events start in. */
  formats: FormatDto[];
  /** Empty unless the organiser has defined any. */
  tracks: TrackDto[];
  /** Lunch and friends, ordered by time. Drawn behind the grid on every day
   *  they apply to; `date` null means all of them. */
  breaks: BreakDto[];
  sessions: SessionDto[];
  people: PersonDto[];
  /** Pitches waiting for a slot, plus those already placed. */
  proposals: ProposalDto[];
  /** This identity's quadratic-voting budget: the event's credits and what
   *  their votes on pitches still waiting for a slot have cost. */
  voteCredits: VoteCredits;
  /** Sessions this identity has starred for their personal agenda. */
  starredSessionIds: number[];
  /** sessionId -> how many people starred it. An interest signal for
   *  organisers deciding which room a session deserves. */
  starCounts: Record<number, number>;
  /** sessionId -> count of visible contributions. */
  contributionCounts: Record<number, number>;
  /** capability -> roles allowed to use it. Admin is always present. */
  permissions: Record<string, Role[]>;
  /** Open requests to hold a profile: all of them for an organiser, your own
   *  for everyone else. */
  claims: ProfileClaimDto[];
}

/**
 * The per-event JSON export (`GET /api/e/:slug/export.json`). Its own shape
 * rather than a bag of DTOs: a DTO answers "what does this viewer see now"
 * and changes whenever the UI does, while this is an archive format that has
 * to keep opening in five years. `version` moves when the shape does.
 *
 * Carries no secrets by construction — see `exportEvent` for the list.
 *
 * Every part is **absent** when the export was asked to leave it out
 * (`?include=`, or the checkboxes in Manage Event → Backup) and `[]` when the
 * event simply has none — a reader must not confuse the two. Only `event`'s
 * identity lines are always present. A session's `trackId`, `formatId` and
 * `tagIds` are null or empty when that part was left out, and a pitch's
 * `placedSessionId` likewise without sessions: what is not in the file is
 * not pointed at from the file.
 */
export interface EventExport {
  format: 'libresesh.event';
  version: 1;
  exportedAt: string;
  /** Always present: the four lines that make the file importable at all.
   *  The rest of Settings is the `settings` part, absent when left out. */
  event: {
    slug: string;
    name: string;
    timezone: string;
    startDate: string;
    endDate: string;
    archived: boolean;
    createdAt: string;
    dayStartMin?: number;
    dayEndMin?: number;
    weekRailFrom?: number;
    userRoleLabel?: string;
    defaultView?: ViewMode;
    /** Audit entries kept; 0 keeps everything. A preference about how the
     *  organiser keeps records, so it travels with the rest of the setup. */
    auditKeep?: number;
    showOfficialBadge?: boolean;
    pitchesEnabled?: boolean;
    pitchDiscussionsEnabled?: boolean;
    pitchVoting?: PitchVoting;
    pitchVoteCredits?: number;
    design?: Design;
    designOverridable?: boolean;
    sessionColor?: SessionColor;
  };
  /**
   * Who may do what, as the effective matrix — every capability, with the
   * roles allowed it — rather than the stored overrides, so the file reads on
   * its own. Roles themselves (who *holds* admin) are not here: they are bound
   * to identities, like the password hashes.
   */
  permissions?: PermissionMatrix;
  rooms?: {
    id: number;
    name: string;
    description: string;
    capacity: number | null;
    color: string;
    booking: RoomBookingDto;
    sortOrder: number;
  }[];
  tracks?: {
    id: number;
    name: string;
    description: string;
    color: string;
    sortOrder: number;
    /** The hours the track keeps, as local minutes; null means any hour. */
    startMin: number | null;
    endMin: number | null;
    windows: TrackWindowDto[];
  }[];
  tags?: { id: number; name: string; color: string }[];
  /** What kinds of session this event runs, in the organiser's order. */
  formats?: { id: number; name: string; color: string }[];
  /** Local minutes of day; `date` null means every day of the event. */
  breaks?: { id: number; label: string; startMin: number; endMin: number; date: string | null }[];
  people?: {
    id: number;
    name: string;
    bio: string;
    links: LabelledLink[];
    /** Whether someone holds this profile — never *who*. */
    claimed: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  sessions?: {
    id: number;
    roomId: number;
    trackId: number | null;
    formatId: number | null;
    type: SessionType;
    blocksOpenBooking: boolean;
    title: string;
    description: string;
    /** Everyone giving it, in credit order. `speaker` is the first of them,
     *  kept because a document is read by people as often as by programs and
     *  most sessions have exactly one. */
    speakers: string[];
    speaker: string;
    livestreams: LabelledLink[];
    startsAt: string;
    endsAt: string;
    tagIds: number[];
    /** Shared by the sessions of one linked run; null for a session on its
     *  own. Opaque — it means nothing outside this file except "these go
     *  together", which is what an import needs to link them again. */
    seriesId: string | null;
    createdByName: string;
    createdAt: string;
    updatedAt: string;
    starCount: number;
    /** Only when set: a published session reads exactly as it always has. */
    draft?: true;
    /** Only when set: the author's choice to keep it off Nostr travels. */
    nostrOptOut?: true;
  }[];
  proposals?: {
    id: number;
    title: string;
    description: string;
    speakerId: number | null;
    speaker: string;
    tagIds: number[];
    /** Null when the `formats` part was left out, like a session's. */
    formatId: number | null;
    durationMin: number | null;
    preferredDay: string | null;
    preferredStartMin: number | null;
    placedSessionId: number | null;
    createdByName: string;
    createdAt: string;
    updatedAt: string;
    interestCount: number;
    /** Quadratic votes cast on it; 0 on an event that never used the mode. */
    voteCount: number;
    nostrOptOut?: true;
    /** The pitch's discussion, oldest first; absent when it has none. A
     *  record only: an import does not recreate pitches or their comments. */
    comments?: { body: string; createdByName: string; createdAt: string; hidden: boolean }[];
  }[];
  contributions?: {
    id: number;
    sessionId: number;
    kind: ContributionKind;
    body: string;
    url: string | null;
    createdByName: string;
    createdAt: string;
    hidden: boolean;
  }[];
}

/** A value the log can hold before or after a change: a setting, not a row. */
export type AuditValue = string | number | boolean | null;

/**
 * One field an action changed, with the value before and after.
 *
 * Both present for an edit; `to` alone for a creation, which lists what the
 * thing started as; neither for a secret — a password change says which
 * password and nothing more, because the log must never hold one and its hash
 * would tell the reader nothing. `field` is the API name of the setting
 * (`startDate`, `auditKeep`) or, for permissions, the capability id.
 */
export interface AuditChangeDto {
  field: string;
  from?: AuditValue;
  to?: AuditValue;
}

/**
 * One line of the append-only write log. `entityLabel` is what the thing was
 * called when the line was written, so a rename does not rewrite the lines
 * before it; the rename's own line carries the new name and, in `changes`,
 * the old. Where it links, and whether it is live or in the bin, are looked
 * up at read time — those are about where the thing is now.
 */
export interface AuditEntryDto {
  id: number;
  at: string;
  /** The actor's display name in this event. Empty if the row has no actor. */
  actorName: string;
  /**
   * The actor's UID — the same at every event on this instance, and the only
   * thing about them that never changes. Display names can be edited, and
   * this log is read precisely when someone wants to know who did something,
   * so the name alone is not enough. Admin-only, like the endpoint.
   */
  actorUid: string | null;
  /** The actor's profile in this event, so the line can open it. Null when
   *  they have none here (an instance-level actor, a merged-away identity). */
  actorPersonId: number | null;
  action: string;
  entity: string;
  entityId: number | null;
  /** Title or name as it was when this was written. For a row from before
   *  that was stored, the name now, when it could still be looked up;
   *  otherwise empty. */
  entityLabel: string;
  /** Whether the thing is still there or in the bin — the difference between
   *  a line that opens the session and one that opens Trash. Null when it
   *  could not be looked up, or the entity has no bin. */
  entityState: 'live' | 'trashed' | null;
  /** The session a contribution belongs to: a note has no page of its own,
   *  so its line opens the session it was left on. Null for everything else. */
  entityParentId: number | null;
  /** The fields this action changed, in the order the settings form shows
   *  them. Empty for an action that is not an edit, and for rows written
   *  before the log recorded this. */
  changes: AuditChangeDto[];
}

/**
 * One line in the log: usually one row, sometimes a whole bulk action.
 *
 * A repeat placed across five days, or an edit applied to a series, writes one
 * row per session — each is a session with its own id, and every later edit
 * will name exactly one of them — but reads as a single line that expands.
 */
export interface AuditItemDto extends AuditEntryDto {
  /**
   * Every row the action wrote, newest first, and only when there is more than
   * one. The first member is this entry itself. Absent for an ordinary line,
   * so "is this a batch" is `members !== undefined` and never a count of one.
   */
  members?: AuditEntryDto[];
}

export interface AuditPageDto {
  /** A page of *actions*, not of rows: a batch counts as one. */
  entries: AuditItemDto[];
  /** Pass back as `?before=` for the next page. Null at the end of the log. */
  nextCursor: number | null;
}

export interface SessionDetailDto {
  session: SessionDto;
  contributions: ContributionDto[];
}

/** SSE payloads (SPEC §6). */
export type ChangeType =
  | 'session.created'
  | 'session.updated'
  | 'session.deleted'
  | 'contribution.created'
  | 'contribution.deleted'
  | 'contribution.hidden'
  | 'room.created'
  | 'room.updated'
  | 'room.deleted'
  | 'tag.created'
  | 'tag.updated'
  | 'tag.deleted'
  | 'format.created'
  | 'format.updated'
  | 'format.deleted'
  | 'track.created'
  | 'track.updated'
  | 'track.deleted'
  | 'break.created'
  | 'break.updated'
  | 'break.deleted'
  | 'proposal.created'
  | 'proposal.updated'
  | 'proposal.deleted'
  /** A comment in a pitch's discussion. `hidden` carries the comment as an
   *  organiser sees it; `deleted` carries `{ id, proposalId }`. */
  | 'proposal_comment.created'
  | 'proposal_comment.hidden'
  | 'proposal_comment.deleted'
  | 'person.created'
  | 'person.updated'
  | 'person.deleted'
  | 'event.updated'
  | 'permissions.updated'
  /** Contentless, and sent to one person's streams only (`Broker.publishTo`):
   *  the client refetches its own inbox rather than being told what is in it. */
  | 'notification.ping'
  /** `{ role }`, sent to the one person whose role an organiser changed, so
   *  their open page re-derives its controls without a reload. Per person,
   *  never to the room: a role is a fact about one attendee. */
  | 'role.updated';

/** What put a notification in someone's inbox. `session_changed` covers a move
 *  and a cancellation together, because "what happened to my talk" is one
 *  switch to a speaker, not two. */
export type NotificationKind =
  | 'mention'
  | 'session_changed'
  | 'starred_changed'
  | 'pitch_scheduled'
  | 'pitch_posted'
  | 'pitch_comment';

export interface NotificationDto {
  id: number;
  kind: NotificationKind;
  /** What it is about, so the panel can link to it. */
  subjectType: 'session' | 'contribution' | 'proposal' | 'person';
  subjectId: number;
  /** Frozen when the row was written: a mention must still read correctly
   *  after the comment is edited or the session renamed. */
  title: string;
  body: string;
  /** Who caused it, in this event's naming, or null when nobody did. */
  actorName: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface InboxDto {
  items: NotificationDto[];
  unread: number;
  /** The kinds this person has switched off here. */
  muted: NotificationKind[];
}

export interface ChangeEvent {
  type: ChangeType;
  /** Full fresh entity, or `{ id }` for deletes. */
  entity: unknown;
}

/**
 * The one SSE event name that is not a `change`: the server could not replay
 * what a reconnecting stream missed, so the client has to refetch the bundle.
 * Named here because both sides have to agree on the string, and a typo on
 * either would show as a page that silently stops updating.
 */
export const RESYNC_EVENT = 'resync';

export interface ApiError {
  error: { code: string; message: string };
}

/** What the Telegram section of Manage Event reads and writes. */
export interface TelegramStatus {
  /**
   * Whether a bot is available to this event at all — its own, or the
   * instance's fallback. False only when neither exists, and even then the
   * organiser can fix it themselves by pasting a token.
   */
  available: boolean;
  /** This event has its own bot. The token itself is never sent to a client. */
  ownBot: boolean;
  /** The last few characters of that token, so an organiser can tell which bot
   *  is saved without the value being readable. Null when there is none. */
  ownBotHint: string | null;
  /** The instance has a fallback bot, so an event needs no token of its own. */
  instanceBot: boolean;
  /** Whether a group has said `/bind <code>` and been accepted. */
  connected: boolean;
  /** The preset the trigger set matches, or 'custom'. Derived, never stored. */
  mode: string;
  triggers: string[];
  leadMin: number;
  /** The line an organiser wrote for a session: `{placeholders}` and
   *  `[optional parts]`, everything else literal. */
  template: string;
  /** Local minute of day the morning digest goes out. */
  digestMin: number;
  /** A live bind code, if one has been minted and not yet used or expired. */
  bindCode: string | null;
  bindExpires: string | null;
}

/** The six things an announcer transport can post about (`announcer.ts`). */
export type NostrTrigger = 'up_next' | 'digest' | 'added' | 'changed' | 'pitched' | 'placed';

/** One relay's standing, derived from the publish queue. */
export interface NostrRelayStatus {
  url: string;
  /** Rows this relay has not accepted the latest version of. */
  pending: number;
  /** Its latest refusal, as the relay worded it; null when it has none. */
  lastError: string | null;
}

/** What `GET /e/:slug/nostr` answers. The private key is never in it. */
export interface NostrStatus {
  enabled: boolean;
  /** The event's identity on Nostr, `npub1…`; null until first enabled. */
  npub: string | null;
  relays: string[];
  triggers: NostrTrigger[];
  counts: { published: number; dirty: number; pending: number; deleted: number };
  relayStatus: NostrRelayStatus[];
}

/** What a relay said to *Send a test*. */
export interface NostrRelayAnswer {
  url: string;
  ok: boolean;
  message: string;
}

/** What `GET /e/:slug/login-health` answers (D3 §1c). */
export interface LoginHealthDto {
  /** Failed password attempts at this event in the last hour, from the log. */
  failuresLastHour: number;
  /** 0 unless the login is currently closed to people who are not already in. */
  closedSecondsRemaining: number;
  /** The most recent closure in the last hour, and what triggered it. */
  lastClosure: { at: string; afterFailures: number | null } | null;
}
