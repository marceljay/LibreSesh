import { z } from 'zod';
import { LINK_RULE, safeLink } from './shared/links.js';
import { badRequest } from './errors.js';
import { isValidTimezone } from './shared/time.js';
import { DESIGN_IDS } from './shared/designs.js';
import {
  DEMO_DENSITIES,
  DEMO_STARTS,
  MAX_DEMO_DAYS,
  MAX_DEMO_ROOMS,
} from './shared/demoSettings.js';
import { SESSION_COLOR_IDS } from './shared/sessionColor.js';
import {
  MAX_VOTE_CREDITS,
  MIN_VOTE_CREDITS,
  PITCH_VOTING_MODES,
  maxVotes,
} from './shared/pitchVoting.js';
import {
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  SNAP_MINUTES,
} from './shared/sessionLimits.js';
import { MAX_TEMPLATE } from './shared/telegramTemplate.js';

/** Trimmed string that must still have content after trimming. */
export const trimmed = (max: number) =>
  z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1).max(max));

export const optionalTrimmed = (max: number) =>
  z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().max(max));

export const displayNameSchema = trimmed(40);
/** Day count at which the schedule switches to a week rail. One would mean
 *  every event gets one; beyond a quarter the rail is unusable either way. */
export const weekRailFromSchema = z.coerce.number().int().min(1).max(90);

/** Credits each person has in the quadratic voting mode. */
export const voteCreditsSchema = z.coerce
  .number()
  .int()
  .min(MIN_VOTE_CREDITS)
  .max(MAX_VOTE_CREDITS);

/** Votes one person puts on one pitch; 0 withdraws them. The ceiling is the
 *  most the largest budget could buy, the real limit being the budget. */
export const proposalVotesSchema = z.object({
  votes: z.number().int().min(0).max(maxVotes(MAX_VOTE_CREDITS)),
});

/** Where a schedule opens for a reader who has not picked a view. */
export const defaultViewSchema = z.enum(['cal', 'list']);
/** The design an event is shown in: one of the ids in `shared/designs.ts`. */
export const designSchema = z.enum(DESIGN_IDS);
/**
 * Audit entries kept per event. 0 means keep everything; anything else has a
 * floor, because a cap of five would make the log a rolling toy rather than a
 * record — and the point of the setting is storage, not forgetting on demand.
 */
export const auditKeepSchema = z.coerce
  .number()
  .int()
  .refine((n) => n === 0 || (n >= 100 && n <= 1_000_000), {
    message: 'Keep 0 (everything) or between 100 and 1,000,000 entries',
  });

/** What an event calls its middle role. Shown as a chip, so keep it short. */
export const roleLabelSchema = trimmed(24);
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9-]{3,40}$/, 'Slug must be 3–40 characters of a–z, 0–9 or -');
export const passwordSchema = z.string().min(6, 'Passwords must be at least 6 characters');

/**
 * The three event passwords are the only thing telling the roles apart, and
 * `roleForPassword` checks admin, then user, then viewer — so two roles sharing
 * a password silently grants the *higher* one. An organiser who sets the same
 * word for viewer and admin has not made one password for everybody; they have
 * made everybody an admin. Reject it at the door rather than explain it later.
 */
type PasswordTrio = {
  viewerPassword?: string | undefined;
  userPassword?: string | undefined;
  adminPassword?: string | undefined;
};

const ROLE_OF_FIELD = {
  viewerPassword: 'viewer',
  userPassword: 'attendee',
  adminPassword: 'organiser',
} as const;

/** Names the first colliding pair, or undefined when they are all distinct. */
export function collidingPasswords(
  v: PasswordTrio,
): [keyof typeof ROLE_OF_FIELD, keyof typeof ROLE_OF_FIELD] | undefined {
  const fields = ['viewerPassword', 'userPassword', 'adminPassword'] as const;
  for (let i = 0; i < fields.length; i++) {
    for (let j = i + 1; j < fields.length; j++) {
      const a = v[fields[i]];
      const b = v[fields[j]];
      if (a !== undefined && b !== undefined && a === b) return [fields[i], fields[j]];
    }
  }
  return undefined;
}

export function distinctPasswordsRefinement(v: PasswordTrio, ctx: z.RefinementCtx): void {
  const clash = collidingPasswords(v);
  if (!clash) return;
  const [first, second] = clash;
  ctx.addIssue({
    code: 'custom',
    path: [second],
    message: `The ${ROLE_OF_FIELD[second]} and ${ROLE_OF_FIELD[first]} passwords must be different — a shared password grants whichever role is higher`,
  });
}
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export const timezoneSchema = z
  .string()
  .refine(isValidTimezone, 'Unknown timezone — use an IANA name like Europe/Berlin');
export const colorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Expected a hex colour like #6B7280');
/** Minute-of-day, on the 5-minute grid the calendar snaps to. */
export const minuteOfDaySchema = z.number().int().min(0).max(1440);

export const isoInstantSchema = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Expected an ISO-8601 timestamp');

export const renameSchema = z.object({ displayName: displayNameSchema });

export const linkPhraseSchema = z.object({ phrase: z.string().min(1).max(120) });

/** Give the holder of a profile a different role at this event. */
export const personRoleSchema = z.object({
  role: z.enum(['viewer', 'user', 'speaker', 'admin']),
});

/** Merge duplicate people: `from` is folded into the profile in the URL. */
export const mergePersonSchema = z.object({ from: z.number().int().positive() });

/** Link two or more sessions into one series. Bounded like a repeat run. */
export const sessionLinkSchema = z.object({
  sessionIds: z.array(z.number().int().positive()).min(2).max(200),
});

/** Drop one session out of its series. */
export const sessionUnlinkSchema = z.object({
  sessionId: z.number().int().positive(),
});

/** The host generating a demo event, or replacing one it generated. */
export const demoSettingsSchema = z.object({
  days: z.number().int().min(1).max(MAX_DEMO_DAYS),
  density: z.enum(DEMO_DENSITIES),
  rooms: z.number().int().min(1).max(MAX_DEMO_ROOMS),
  tracks: z.boolean(),
  quadraticVoting: z.boolean(),
  starts: z.enum(DEMO_STARTS),
});
export const demoEventSchema = z.object({
  name: trimmed(120),
  slug: slugSchema,
  settings: demoSettingsSchema,
  // Said out loud, so a slug typed twice cannot wipe a demo by accident.
  replace: z.boolean().optional(),
});

export const demoArchiveSchema = z.object({ archived: z.boolean() });

/** A host minting an event invite (D9). Everything is optional. */
export const createEventInviteSchema = z.object({
  // The host's own label for who the link is for; never shown to its holder.
  note: trimmed(120).optional(),
  // Set, the invite creates this event and no other.
  slug: slugSchema.optional(),
  expiresInDays: z.number().int().min(1).max(90).optional(),
});

export const createEventSchema = z
  .object({
    name: trimmed(120),
    slug: slugSchema,
    timezone: timezoneSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    dayStartMin: minuteOfDaySchema.optional(),
    dayEndMin: minuteOfDaySchema.optional(),
    // Optional: a blank field is filled in by resolveEventPasswords rather
    // than rejected, so nobody has to invent three passwords on the spot.
    viewerPassword: passwordSchema.optional(),
    userPassword: passwordSchema.optional(),
    adminPassword: passwordSchema.optional(),
    userRoleLabel: roleLabelSchema.optional(),
    defaultView: defaultViewSchema.optional(),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: 'End date must not be before the start date',
    path: ['endDate'],
  })
  .refine((v) => (v.dayEndMin ?? 1320) > (v.dayStartMin ?? 480), {
    message: 'Day end must be after day start',
    path: ['dayEndMin'],
  })
  .superRefine(distinctPasswordsRefinement);

/** Demo instances hand out a role on a click; there is no password to check. */
/** Answering the login page's "is that you?": adopt the unclaimed profile that
 *  carries your name instead of starting a fresh one. */
const claimProfileSchema = z.boolean().optional();

export const demoAuthSchema = z.object({
  role: z.enum(['viewer', 'user', 'admin']),
  displayName: displayNameSchema.optional(),
  claimProfile: claimProfileSchema,
});

export const authSchema = z.object({
  password: z.string().min(1).max(200),
  /** The username to go by inside this event. Optional only for a device
   *  that already holds one here (re-entering after a logout); a first entry
   *  without one is refused with `name_required`. */
  displayName: displayNameSchema.optional(),
  claimProfile: claimProfileSchema,
});

/** One day keeping different hours from its track's. */
const trackWindowSchema = z.object({
  date: dateSchema,
  startMin: minuteOfDaySchema,
  endMin: minuteOfDaySchema,
});

/**
 * The hours half of a track, shared by POST and PATCH. `startMin`/`endMin` go
 * together or not at all — a half-set window has no meaning, and storing one
 * would leave the rule reading a null it cannot act on. Sending null for both
 * is how an organiser takes the limit off again.
 */
const trackHoursShape = {
  startMin: minuteOfDaySchema.nullable().optional(),
  endMin: minuteOfDaySchema.nullable().optional(),
  /** The whole list, every time: what is sent replaces what is stored. */
  windows: z.array(trackWindowSchema).max(60).optional(),
};

const checkTrackHours = (
  v: {
    startMin?: number | null;
    endMin?: number | null;
    windows?: z.infer<typeof trackWindowSchema>[];
  },
  ctx: z.RefinementCtx,
): void => {
  const half =
    (v.startMin === null || v.startMin === undefined) !==
    (v.endMin === null || v.endMin === undefined);
  if (half) {
    ctx.addIssue({
      code: 'custom',
      path: ['endMin'],
      message: 'Give both ends of the window, or neither',
    });
  }
  const spans: [string, number, number][] = [];
  if (typeof v.startMin === 'number' && typeof v.endMin === 'number') {
    spans.push(['endMin', v.startMin, v.endMin]);
  }
  for (const [i, w] of (v.windows ?? []).entries()) {
    spans.push([`windows.${i}.endMin`, w.startMin, w.endMin]);
  }
  for (const [path, startMin, endMin] of spans) {
    if (startMin % 5 !== 0 || endMin % 5 !== 0) {
      ctx.addIssue({ code: 'custom', path: [path], message: 'Times land on a 5-minute step' });
    }
    if (endMin <= startMin) {
      ctx.addIssue({ code: 'custom', path: [path], message: 'A window must end after it starts' });
    }
  }
  const dates = (v.windows ?? []).map((w) => w.date);
  if (new Set(dates).size !== dates.length) {
    ctx.addIssue({ code: 'custom', path: ['windows'], message: 'One window per day' });
  }
};

export const trackSchema = z
  .object({
    name: trimmed(60),
    description: optionalTrimmed(500).optional(),
    color: colorSchema.optional(),
    allowOverlap: z.boolean().optional(),
    ...trackHoursShape,
  })
  .superRefine(checkTrackHours);
export const trackPatchSchema = z
  .object({
    name: trimmed(60).optional(),
    description: optionalTrimmed(500).optional(),
    color: colorSchema.optional(),
    allowOverlap: z.boolean().optional(),
    ...trackHoursShape,
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })
  .superRefine(checkTrackHours);
export const trackOrderSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(60),
});

/**
 * The hours one role may book a room between, or null when it may not book it.
 * The same shape and the same checks as a track's hours: both ends or neither,
 * five-minute steps, one override per day.
 */
const roomBookingHoursSchema = z
  .object({
    startMin: minuteOfDaySchema.nullable().optional(),
    endMin: minuteOfDaySchema.nullable().optional(),
    windows: z.array(trackWindowSchema).max(60).optional(),
  })
  .superRefine(checkTrackHours)
  .nullable();

/** A role left out is a role left as it is, so a PATCH can move one switch. */
export const roomBookingSchema = z.object({
  user: roomBookingHoursSchema.optional(),
  speaker: roomBookingHoursSchema.optional(),
});

const roomShape = {
  name: trimmed(80),
  description: optionalTrimmed(500).optional(),
  capacity: z.number().int().min(0).max(100000).nullable().optional(),
  color: colorSchema.optional(),
  booking: roomBookingSchema.optional(),
  /**
   * The switch rooms had before booking was set per role: true is both roles
   * at any hour, false is neither. Still read so an older client or script
   * keeps working; `booking` wins when both are sent.
   */
  openBooking: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
};
export const roomSchema = z.object(roomShape);
export const roomPatchSchema = roomSchema.partial();

export const tagSchema = z.object({
  name: trimmed(40),
  color: colorSchema.optional(),
});
export const tagPatchSchema = tagSchema.partial();

/**
 * A format — what kind of session it is. Exactly a tag's shape: a name and a
 * colour. Deliberately no length; see migration 015.
 */
export const formatSchema = z.object({
  name: trimmed(40),
  color: colorSchema.optional(),
});
export const formatPatchSchema = formatSchema.partial();

/** A labelled link. Profiles carry a handful; so does a session, one per
 *  stream. Same rules as a contribution's link — see `safeLink`. */
export const linkSchema = z.object({
  label: trimmed(60),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((raw) => safeLink(raw) !== null, LINK_RULE),
});

/**
 * A break — lunch, dinner, coffee. Local minutes of day rather than instants,
 * because "every day at noon" is the thing being said; and on the same
 * 5-minute grid the calendar snaps sessions to, so the band lines up with the
 * blocks around it.
 */
export const breakSchema = z
  .object({
    label: trimmed(60),
    startMin: minuteOfDaySchema,
    endMin: minuteOfDaySchema,
    /** Omit or send null for "every day of the event". */
    date: dateSchema.nullish(),
  })
  .superRefine((v, ctx) => {
    for (const field of ['startMin', 'endMin'] as const) {
      if (v[field] % 5 !== 0) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'Times land on a 5-minute step' });
      }
    }
    if (v.endMin <= v.startMin) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMin'],
        message: 'A break must end after it starts',
      });
    }
  });

/** PATCH sends the whole break — there are only four fields, and a partial
 *  update would still have to re-check end-after-start against the stored row. */
export const breakPatchSchema = breakSchema;

export const sessionSchema = z.object({
  roomId: z.number().int().positive(),
  type: z.enum(['official', 'open']).optional(),
  /** Organisers only; refused on an open session. */
  blocksOpenBooking: z.boolean().optional(),
  title: trimmed(120),
  description: optionalTrimmed(5000).optional(),
  /**
   * Everyone giving the session, in credit order. A number is somebody
   * already on the roster; a string is a name typed for somebody who is not,
   * which is matched or created the way one speaker always was. Absent leaves
   * the credits alone on a PATCH; `[]` clears it.
   */
  speakers: z
    .array(z.union([z.number().int().positive(), trimmed(120)]))
    .max(12)
    .optional(),
  /** A session may be streamed more than once — a main camera, a room feed,
   *  an interpreted channel. `[]` clears them. */
  livestreams: z.array(linkSchema).max(6).optional(),
  startsAt: isoInstantSchema,
  endsAt: isoInstantSchema,
  tagIds: z.array(z.number().int().positive()).max(20).optional(),
  trackId: z.number().int().positive().nullable().optional(),
  /** What kind of session it is. `null` clears it; absent leaves it alone on
   *  a PATCH, the way the track does. */
  formatId: z.number().int().positive().nullable().optional(),
  /** Keep it off the schedule. Absent leaves it as it is on a PATCH; on a
   *  create it means published, which is what every session was before. */
  draft: z.boolean().optional(),
  /** Keep this one off Nostr while the event publishes there. The author's
   *  and the organiser's choice; absent leaves it as it is on a PATCH. */
  nostrOptOut: z.boolean().optional(),
});
export const sessionPatchSchema = sessionSchema.partial().extend({
  expectedUpdatedAt: isoInstantSchema.optional(),
  /**
   * How far a linked edit reaches: just this session (the default), this one
   * and the later members of its series, or every member. Ignored on a session
   * that is not linked. Never carries time — each occurrence keeps its own slot.
   */
  applyTo: z.enum(['one', 'later', 'all']).optional(),
});

export const contributionSchema = z
  .object({
    kind: z.enum(['note', 'link', 'question']),
    body: trimmed(2000),
    url: z.string().max(2000).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'link') {
      if (!v.url) {
        ctx.addIssue({ code: 'custom', path: ['url'], message: 'Links need a URL' });
        return;
      }
      if (safeLink(v.url) === null) {
        ctx.addIssue({ code: 'custom', path: ['url'], message: LINK_RULE });
      }
    } else if (v.url) {
      ctx.addIssue({ code: 'custom', path: ['url'], message: 'Only links may carry a URL' });
    }
  });

export const hiddenSchema = z.object({ hidden: z.boolean() });

/** One comment in a pitch's discussion: the length of a contribution's body. */
export const proposalCommentSchema = z.object({ body: trimmed(2000) });

/** One notification switch. The kinds are listed here rather than imported
 *  from `notifications.ts` so validation stays a leaf module. */
export const muteSchema = z.object({
  kind: z.enum([
    'mention',
    'session_changed',
    'starred_changed',
    'pitch_scheduled',
    'pitch_posted',
    'pitch_comment',
  ]),
  muted: z.boolean(),
});

/** A partial permission matrix: capability -> the roles allowed to use it. */
export const permissionsSchema = z.record(
  z.string().max(64),
  z.array(z.enum(['viewer', 'user', 'speaker', 'admin'])).max(4),
);

/** A pitch: what a session has, except that its room is absent and its time
 *  is a wish — a preferred length, day and start the organiser may overrule. */
export const proposalSchema = z.object({
  title: trimmed(120),
  description: optionalTrimmed(5000).optional(),
  speakerId: z.number().int().positive().nullable().optional(),
  speakerName: optionalTrimmed(120).optional(),
  tagIds: z.array(z.number().int().positive()).max(20).optional(),
  formatId: z.number().int().positive().nullable().optional(),
  durationMin: z
    .number()
    .int()
    .min(MIN_DURATION_MINUTES)
    .max(MAX_DURATION_MINUTES)
    .multipleOf(SNAP_MINUTES)
    .nullable()
    .optional(),
  preferredDay: dateSchema.nullable().optional(),
  preferredStartMin: z
    .number()
    .int()
    .min(0)
    .max(1440 - SNAP_MINUTES)
    .multipleOf(SNAP_MINUTES)
    .nullable()
    .optional(),
  /** Keep this pitch off Nostr; handed on to the session it becomes. */
  nostrOptOut: z.boolean().optional(),
});
export const proposalPatchSchema = proposalSchema.partial();

/** Nostr publishing (`routes/nostr.ts`). */
export const NOSTR_TRIGGERS = [
  'up_next',
  'digest',
  'added',
  'changed',
  'pitched',
  'placed',
] as const;
export type NostrTrigger = (typeof NOSTR_TRIGGERS)[number];
/** Off the record only with an explicit acknowledgement of what leaves. */
export const nostrEnableSchema = z.object({ acknowledged: z.literal(true) });
/** A bech32 `nsec1…`: 5 chars of prefix, 58 of payload and checksum. */
export const nostrImportSchema = z.object({
  nsec: z.string().regex(/^nsec1[02-9ac-hj-np-z]{58}$/, 'Not an nsec'),
});
/** `wss://` on a public instance; the route refuses `ws://` in production. */
const relayUrl = z
  .string()
  .trim()
  .max(200)
  .refine((u) => /^wss?:\/\/[^\s/]+/.test(u), { message: 'Relay URLs start with wss://' });
export const nostrExampleSchema = z.object({ trigger: z.enum(NOSTR_TRIGGERS) });
export const nostrPatchSchema = z.object({
  relays: z.array(relayUrl).max(10).optional(),
  triggers: z.array(z.enum(NOSTR_TRIGGERS)).max(NOSTR_TRIGGERS.length).optional(),
});

/** Placing a pitch onto the grid. */
export const placeSchema = z.object({
  roomId: z.number().int().positive(),
  startsAt: isoInstantSchema,
  endsAt: isoInstantSchema,
  type: z.enum(['official', 'open']).optional(),
});

export const personSchema = z.object({
  name: trimmed(120),
  bio: optionalTrimmed(2000).optional(),
  links: z.array(linkSchema).max(10).optional(),
});
export const personPatchSchema = personSchema.partial();

/** Editing your own profile cannot reassign who owns it. */
export const myProfileSchema = z.object({
  name: trimmed(120).optional(),
  bio: optionalTrimmed(2000).optional(),
  links: z.array(linkSchema).max(10).optional(),
});

/**
 * `123456789:AA...` — what BotFather hands out. Loose on purpose: this catches
 * a half-copied paste while the organiser can still see what they pasted, and
 * does not try to out-guess Telegram about its own format.
 */
const telegramTokenSchema = z
  .string()
  .trim()
  .regex(/^\d{5,}:[\w-]{20,}$/, 'That does not look like a bot token');

/** `null` clears the event's own bot and falls back to the instance's. */
export const telegramSettingsSchema = z
  .object({
    /** `MODES` in `telegram.ts` is the source — a name here that it does not
     *  know would 500 on `MODES[body.mode]`. */
    mode: z.enum(['off', 'light', 'medium', 'heavy']).optional(),
    leadMin: z.number().int().min(1).max(180).optional(),
    botToken: telegramTokenSchema.nullable().optional(),
    /** The line a session renders as. Its own grammar is checked in the route
     *  by `checkTemplate`, which knows the placeholder names; this only holds
     *  the shape and the ceiling. */
    template: z.string().max(MAX_TEMPLATE).optional(),
    /** Local minute of day for the digest, so 0–1439. */
    digestMin: z.number().int().min(0).max(1439).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const settingsSchema = z
  .object({
    name: trimmed(120).optional(),
    // The event's address. Changing it moves the event; the slug it moves off
    // keeps resolving, so this is not the one-way door it looks like.
    slug: slugSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    dayStartMin: minuteOfDaySchema.optional(),
    dayEndMin: minuteOfDaySchema.optional(),
    weekRailFrom: weekRailFromSchema.optional(),
    defaultView: defaultViewSchema.optional(),
    viewerPassword: passwordSchema.optional(),
    userPassword: passwordSchema.optional(),
    adminPassword: passwordSchema.optional(),
    userRoleLabel: roleLabelSchema.optional(),
    auditKeep: auditKeepSchema.optional(),
    showOfficialBadge: z.boolean().optional(),
    pitchesEnabled: z.boolean().optional(),
    pitchDiscussionsEnabled: z.boolean().optional(),
    pitchVoting: z.enum(PITCH_VOTING_MODES).optional(),
    pitchVoteCredits: voteCreditsSchema.optional(),
    design: designSchema.optional(),
    designOverridable: z.boolean().optional(),
    sessionColor: z.enum(SESSION_COLOR_IDS).optional(),
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })
  // Only the passwords actually being changed are visible here; a new password
  // colliding with one that is staying put is caught in the settings route,
  // which can compare against the stored hashes.
  .superRefine(distinctPasswordsRefinement);

/** Parse with a schema, converting a zod failure into a 400 with a readable message. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.join('.');
    throw badRequest(path ? `${path}: ${issue?.message}` : (issue?.message ?? 'Invalid input'));
  }
  return result.data;
}
