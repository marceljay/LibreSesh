import Database from 'better-sqlite3';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Db = Database.Database;

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** Raw row shapes, mirroring the SQL schema 1:1. */
export interface EventRow {
  id: number;
  slug: string;
  name: string;
  timezone: string;
  start_date: string;
  end_date: string;
  day_start_min: number;
  week_rail_from: number;
  day_end_min: number;
  viewer_pw_hash: string;
  user_pw_hash: string;
  admin_pw_hash: string;
  archived: number;
  user_role_label: string;
  /** Audit entries kept for this event; 0 keeps everything. */
  audit_keep: number;
  /** 1 = the grid and the list mark official sessions with a badge. Off by
   *  default: see migration 016. */
  show_official_badge: number;
  /** Which view the schedule opens in when the reader has not picked one. */
  default_view: string;
  /** JSON of the settings a generated demo was built with; null for a real
   *  event. Only the generator writes it — see migration 037. */
  demo_settings: string | null;
  /** 1 = this event runs a pitch board. On by default; turning it off hides the
   *  board rather than deleting it — see migration 018. */
  pitches_enabled: number;
  /** 1 = each pitch carries a discussion. On by default; off hides the
   *  threads and refuses new comments — see migration 034. */
  pitch_discussions_enabled: number;
  /** 'interest' or 'quadratic'; read through `parsePitchVoting`. Migration 035. */
  pitch_voting: string;
  /** Credits each person has in the quadratic mode. */
  pitch_vote_credits: number;
  /** Id of the design the event is shown in; read through `parseDesign`,
   *  never trusted as stored. See migration 033. */
  design: string;
  /** 1 = a person may pick another design for themselves. */
  design_overridable: number;
  /** Where the list view takes a session's colour from; read through
   *  `parseSessionColor`. See migration 035. */
  session_color: string;
  created_at: string;
  /** The Telegram group this event announces into, or null. TEXT because a
   *  supergroup id is a large negative number — see migration 023. */
  telegram_chat_id: string | null;
  /** The supergroup topic to post in, captured at bind time; null for a group
   *  without topics. */
  telegram_topic_id: number | null;
  /** JSON array of trigger names. The mode (light/medium/heavy) is derived
   *  from this, never stored beside it. */
  telegram_triggers: string;
  /** How long before a session starts its slot is announced. */
  telegram_lead_min: number;
  /** Single-use code an organiser says in the group as `/bind <code>`. */
  telegram_bind_code: string | null;
  telegram_bind_expires: string | null;
  /** This event's own bot, supplied by its organiser; null falls back to the
   *  instance's. A plaintext credential — see migration 023 and SECURITY.md.
   *  Never leaves the server: not in a DTO, not in an export. */
  telegram_bot_token: string | null;
  /** The line an organiser wrote for a session, with `{placeholders}` and
   *  `[optional parts]`. Migration 028, which replaced 027's field set — a
   *  chosen order over a fixed set of parts is still our sentence. */
  telegram_template: string;
  /** Local minute of day the morning digest goes out. Default 480 — 08:00 at
   *  the venue, never UTC. See migration 025. */
  telegram_digest_min: number;
  /** 1 = the programme is published to Nostr under the event's own key — see
   *  migration 026. */
  nostr_enabled: number;
  /** The event's Nostr identity, lowercase hex; null until first enabled. */
  nostr_pubkey: string | null;
  /** The private key, encrypted at rest (`secretsAtRest.ts`). Never leaves
   *  the server. */
  nostr_seckey: string | null;
  /** JSON array of relay URLs; null until first enabled. */
  nostr_relays: string | null;
  /** JSON array of announcer triggers that post a kind-1 note. */
  nostr_triggers: string;
}

/** One row of the Nostr publish queue — see migration 026. */
export interface NostrPublishedRow {
  event_id: number;
  entity: 'session' | 'calendar' | 'profile';
  /** The session id, or the event id for the calendar and the profile. */
  entity_id: number;
  d_tag: string;
  /** Hex id of the latest version built and signed. */
  last_event_id: string | null;
  /** When a relay first accepted that version; null until one has. */
  published_at: string | null;
  /** The first unpublished mark; null when clean. */
  dirty_since: string | null;
  /** The latest mark; null when clean. */
  touched_at: string | null;
  /** JSON array of relays that have not accepted the latest version. */
  pending: string;
  /** 1 = the latest version sent was a kind-5 deletion. */
  deleted: number;
  tries: number;
  /** Backoff; null when due now. */
  next_try: string | null;
  /** `<relay>: <reason>` of the latest failure. */
  last_error: string | null;
}

export interface IdentityRow {
  id: number;
  /** The "UID" shown to admins: 5 random hex chars, unique across the instance. */
  public_id: string;
  token: string;
  display_name: string;
  created_at: string;
  /** Minute-coarse time of the last request carrying this identity's cookie;
   *  null until there has been one — an identity minted for a speaker code
   *  starts that way. */
  last_seen_at: string | null;
  /** Capability token for calendar subscription URLs; null until first asked for. */
  ics_token: string | null;
}

export interface RoleRow {
  identity_id: number;
  event_id: number;
  role: 'viewer' | 'user' | 'admin';
  granted_at: string;
}

export interface RoomRow {
  id: number;
  event_id: number;
  name: string;
  description: string;
  capacity: number | null;
  color: string;
  /** Attendees may book this room (the attendee role is `user`). */
  book_user: number;
  /** Speakers may book this room. Independent of `book_user`. */
  book_speaker: number;
  /** The hours each role may book between, local minutes-of-day. Both null =
   *  any hour; written as a pair, and cleared when the role's switch is off. */
  user_start_min: number | null;
  user_end_min: number | null;
  speaker_start_min: number | null;
  speaker_end_min: number | null;
  sort_order: number;
  deleted_at: string | null;
}

/** One day on which a role books a room between different hours. */
export interface RoomWindowRow {
  id: number;
  room_id: number;
  role: 'user' | 'speaker';
  date: string;
  start_min: number;
  end_min: number;
  created_at: string;
}

export interface TagRow {
  id: number;
  event_id: number;
  name: string;
  color: string;
  deleted_at: string | null;
}

/**
 * What kind of thing a session is — a talk, a workshop, a panel. Per event and
 * organiser-defined; see migration 014 for why this is not `sessions.type`,
 * which says who placed the session rather than what it is.
 */
export interface FormatRow {
  id: number;
  event_id: number;
  name: string;
  color: string;
  sort_order: number;
  deleted_at: string | null;
}

/**
 * Lunch, dinner, the coffee break. Event furniture, drawn behind the grid and
 * attached to no room. `date` null means every day of the event.
 */
export interface BreakRow {
  id: number;
  event_id: number;
  label: string;
  /** Local minutes since midnight in the event's timezone. */
  start_min: number;
  end_min: number;
  date: string | null;
  created_at: string;
}

export interface SessionRow {
  id: number;
  event_id: number;
  room_id: number;
  track_id: number | null;
  type: 'official' | 'open';
  /** The kind of session this is, or null when the event has no formats or
   *  nobody picked one. Not `type` — see migration 014. */
  format_id: number | null;
  /** 1 = while this runs, attendees may place nothing anywhere in the event. */
  blocks_open_booking: number;
  title: string;
  description: string;
  /** Free text from before profiles existed. A historical record: nothing
   *  reads it for display — the speakers are `session_speakers`. */
  speaker: string;
  /** JSON array of { label, url }; see migration 012. */
  livestreams: string;
  starts_at: string;
  ends_at: string;
  created_by: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** Opaque id shared by linked sessions, or null when this one stands alone.
   *  Not a foreign key: there is no series table — see migration 017. */
  series_id: string | null;
  /** 1 = kept off the schedule: seen only by who has a hand in it, and
   *  claiming no room or time until published — see migration 022. */
  draft: number;
  /** 1 = the author or an organiser kept this one off Nostr — see migration 026. */
  nostr_optout: number;
}

/** Who is giving a session. Ordered, because the order is the credit order. */
export interface SessionSpeakerRow {
  session_id: number;
  person_id: number;
  sort_order: number;
}

export interface PersonRow {
  id: number;
  event_id: number;
  identity_id: number | null;
  name: string;
  bio: string;
  /** JSON array of { label, url }. */
  links: string;
  created_at: string;
  updated_at: string;
  /** Tidied out of the organiser's lists, but still a live profile: it keeps
   *  its sessions, its role and its holder. See migration 013. */
  archived_at: string | null;
  deleted_at: string | null;
}

export interface ProposalRow {
  id: number;
  event_id: number;
  title: string;
  description: string;
  speaker_id: number | null;
  created_by: number;
  placed_session_id: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** 1 = kept off Nostr; handed on to the session it becomes when placed. */
  nostr_optout: number;
  /** The pitcher's wishes (migration 031); every one optional, none a booking. */
  format_id: number | null;
  duration_min: number | null;
  preferred_day: string | null;
  /** Minutes after local midnight. */
  preferred_start_min: number | null;
}

export interface TrackRow {
  id: number;
  event_id: number;
  name: string;
  /** The organiser's context for the strand; '' when they gave none. */
  description: string;
  color: string;
  sort_order: number;
  /** Local minutes-of-day the track accepts sessions between. Both null = any
   *  hour; the pair is written together and never half-set. */
  start_min: number | null;
  end_min: number | null;
  /** 1 when the track may run two sessions at once. */
  allow_overlap: number;
  deleted_at: string | null;
}

/** One day of the event where a track keeps different hours from its own. */
export interface TrackWindowRow {
  id: number;
  track_id: number;
  date: string;
  start_min: number;
  end_min: number;
  created_at: string;
}

/** One comment in a pitch's discussion — see migration 034. */
export interface ProposalCommentRow {
  id: number;
  proposal_id: number;
  body: string;
  created_by: number;
  created_at: string;
  hidden: number;
  deleted_at: string | null;
}

export interface ContributionRow {
  id: number;
  session_id: number;
  kind: 'note' | 'link' | 'question';
  body: string;
  url: string | null;
  created_by: number;
  created_at: string;
  hidden: number;
  deleted_at: string | null;
}

/**
 * Open the SQLite file (creating parent dirs) and bring it up to date.
 * Exactly one process may own a given DB file — see SPEC §10.1.
 */
export function openDb(databasePath: string): Db {
  if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), { recursive: true });
  }
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

/**
 * Apply numbered .sql files in order, once each, tracked in `migrations`.
 *
 * Hardened for instances that are already running somewhere (SPEC follow-up):
 *
 * - **Downgrade guard.** If the `migrations` table names a file this build
 *   does not ship, the database is from a *newer* version and an older binary
 *   would corrupt semantics silently, one unknown column at a time. Refuse to
 *   start instead.
 * - **Backup first.** When there is pending work on a database that has lived
 *   before, `VACUUM INTO` a timestamped sibling file. Each file still runs in
 *   its own transaction, so a failure is clean to the file boundary — the
 *   backup is for the migration that succeeds and turns out to be wrong.
 * - **Rebuilds allowed.** Migrations run with `foreign_keys` off (SQLite's
 *   documented recipe for the drop-and-recreate dance a CHECK or NOT NULL
 *   change requires — the pragma cannot change inside a transaction, so it
 *   must happen out here). Each file must leave `PRAGMA foreign_key_check`
 *   clean or its transaction is rolled back.
 */
export function migrate(db: Db, migrationsDir = MIGRATIONS_DIR): void {
  db.exec(`CREATE TABLE IF NOT EXISTS migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);

  const applied = new Set(
    db
      .prepare<[], { name: string }>('SELECT name FROM migrations')
      .all()
      .map((r) => r.name),
  );
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const unknown = [...applied].filter((name) => !files.includes(name)).sort();
  if (unknown.length > 0) {
    throw new Error(
      `This database was migrated by a newer build (unknown migration${
        unknown.length > 1 ? 's' : ''
      }: ${unknown.join(', ')}). Refusing to start — upgrade the app, or restore the backup taken before those migrations ran.`,
    );
  }

  const pending = files.filter((f) => !applied.has(f));
  if (pending.length === 0) return;

  // A fresh database has nothing worth copying; an established one does.
  if (applied.size > 0 && !db.memory && db.name !== '') {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, 'Z');
    db.prepare('VACUUM INTO ?').run(`${db.name}.backup-${stamp}`);
  }

  const record = db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)');
  db.pragma('foreign_keys = OFF');
  try {
    for (const file of pending) {
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      db.transaction(() => {
        db.exec(sql);
        const broken = db.pragma('foreign_key_check') as unknown[];
        if (broken.length > 0) {
          throw new Error(
            `Migration ${file} left ${broken.length} broken foreign key reference(s)`,
          );
        }
        record.run(file, new Date().toISOString());
      })();
    }
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
