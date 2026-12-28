import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEMO_SLUG, LONG_DEMO } from './seed.js';

export interface Config {
  port: number;
  databasePath: string;
  cookieSecret: string;
  /**
   * Where the cookie secret came from. `ephemeral` is the one that matters:
   * it means this process invented a key it cannot write down, so a restart
   * will sign everyone out.
   */
  cookieSecretOrigin: 'env' | 'file' | 'ephemeral';
  instanceAdminPassword: string;
  trustProxy: boolean;
  /** Serve web/dist and fall back to index.html (production single-process mode). */
  serveStatic: boolean;
  /**
   * Public-demo instance: the login page hands out roles on a click instead of
   * checking a password. Deliberately an env var and not a per-event column —
   * a column is data, so it would survive a clone and could be toggled on a
   * real event by mistake. This can only be set by whoever deploys.
   */
  demoMode: boolean;
  /**
   * Which events the open login page actually applies to. Demo mode used to be
   * instance-wide, which meant a real event created on a demo instance — to
   * try the product, or because someone had a conference to run — was silently
   * open to anyone at any role, including organiser. The free-for-all belongs
   * to the seeded fixtures and nothing else, so it is a list, and everything
   * not on it checks passwords as usual. Empty unless `DEMO_MODE` is on.
   */
  demoEventSlugs: string[];
  /**
   * Seed the DemoConf fixture at boot if it is missing. On by default so a
   * fresh instance has something to look at; set SEED_DEMO_EVENT=0 on a real
   * conference instance, where a fake event on the landing page is noise.
   */
  seedDemoEvent: boolean;
  /**
   * Permission to run with a database that will not survive a redeploy. Off by
   * default in production, where an unmounted data directory is nearly always
   * a forgotten volume rather than a decision.
   */
  allowEphemeralDb: boolean;
  /**
   * The commit this process is running, if the environment can say. The web
   * bundle stamps itself at build time, but an image built without `.git` and
   * without build args — a PaaS builds it that way — has nothing to stamp,
   * and the About page reads "unknown". The same platform does put the commit
   * in the runtime environment, so the server reads it there and hands it to
   * the page. Short form, seven characters, as `git rev-parse --short` gives.
   */
  buildCommit: string | null;
  /**
   * The bot this instance announces through, or null for an instance that does
   * not. Deliberately an env var and not a column: it is a credential, and
   * anyone holding it can post as the bot into every group the bot is in. A
   * column would be data, and data is exported, cloned and backed up.
   *
   * One bot per instance. Only one process may hold a token on `getUpdates` —
   * a second gets 409 — so a staging instance sharing production's token means
   * two pollers stealing each other's commands.
   */
  telegramBotToken: string | null;
  /**
   * Where this instance answers from, for links in announcements. The tick has
   * no request to read a host off, unlike the iCal route. Without it the
   * announcements simply carry no links.
   */
  publicUrl: string | null;
  /**
   * Encrypts secrets the server must read back in clear (a Nostr signing
   * key, a bot token). Defaults to the cookie secret so there is one secret
   * to manage; `SECRETS_AT_REST_KEY` keeps the two lives apart so the cookie
   * secret can rotate without touching any stored key.
   */
  atRestSecret: string;
  /** The old at-rest secret, for one boot after a rotation: blobs made under it are re-encrypted. */
  atRestSecretPrevious?: string;
  /** Relay list a newly enabled event starts with (D6). */
  nostrDefaultRelays: string[];
}

/**
 * `BUILD_COMMIT` first, so any platform can be told; then Railway's own
 * variable, so that one needs no telling. Whitespace and empty strings count
 * as unset — a reference variable that resolved to nothing is not a commit.
 */
function buildCommit(): string | null {
  const raw = (process.env.BUILD_COMMIT || process.env.RAILWAY_GIT_COMMIT_SHA || '').trim();
  return raw ? raw.slice(0, 7) : null;
}

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required env var ${name}`);
  }
  return v;
}

/** Overridable for an instance that seeds its own fixture under other slugs. */
function demoEventSlugs(): string[] {
  const configured = (process.env.DEMO_EVENT_SLUGS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : [DEMO_SLUG, LONG_DEMO.slug];
}

/** Whether *this* event's login page is a role picker. Never true off a demo
 *  instance, and never true for an event someone created themselves. */
export function isDemoEvent(config: Config, slug: string): boolean {
  return config.demoMode && config.demoEventSlugs.includes(slug);
}

/** The same question about an event that exists: on a demo instance, one the
 *  host generated is open too, whatever its slug. */
export function hasOpenLogin(
  config: Config,
  event: { slug: string; demo_settings: string | null },
): boolean {
  return isDemoEvent(config, event.slug) || (config.demoMode && event.demo_settings !== null);
}

/**
 * The signed identity cookie's key. Production demands an explicit one — it is
 * a secret, and a managed platform is where secrets belong.
 *
 * Everywhere else it used to be generated per boot, which quietly meant every
 * restart signed the whole room out: the browser's cookie no longer verifies,
 * a fresh identity is minted, and the person cannot even re-enter under their
 * own name, because the name they had is still held (uniquely, per event) by
 * the identity they just lost. So an unconfigured secret is now generated once
 * and kept beside the database, where it survives a restart the same way the
 * data does.
 */
function resolveCookieSecret(
  isProd: boolean,
  databasePath: string,
): {
  secret: string;
  origin: 'env' | 'file' | 'ephemeral';
} {
  if (isProd) return { secret: required('COOKIE_SECRET'), origin: 'env' };
  const configured = process.env.COOKIE_SECRET;
  if (configured) return { secret: configured, origin: 'env' };
  if (databasePath === ':memory:')
    return { secret: randomBytes(32).toString('hex'), origin: 'ephemeral' };

  const path = join(dirname(databasePath), '.cookie-secret');
  try {
    return { secret: readFileSync(path, 'utf8').trim(), origin: 'file' };
  } catch {
    // Not there yet, or unreadable — try to write one.
  }
  try {
    mkdirSync(dirname(path), { recursive: true });
    const secret = randomBytes(32).toString('hex');
    writeFileSync(path, secret, { mode: 0o600 });
    chmodSync(path, 0o600);
    return { secret, origin: 'file' };
  } catch {
    // A read-only checkout, say. Falling back is better than refusing to boot
    // in dev, but the caller warns about it.
    return { secret: randomBytes(32).toString('hex'), origin: 'ephemeral' };
  }
}

export function loadConfig(): Config {
  const isProd = process.env.NODE_ENV === 'production';
  const isDemo = process.env.DEMO_MODE === '1';
  const databasePath = process.env.DATABASE_PATH ?? 'data/app.db';

  const cookie = resolveCookieSecret(isProd, databasePath);

  return {
    port: Number(process.env.PORT ?? 3000),
    databasePath,
    cookieSecret: cookie.secret,
    cookieSecretOrigin: cookie.origin,
    instanceAdminPassword: isProd
      ? required('INSTANCE_ADMIN_PASSWORD')
      : (process.env.INSTANCE_ADMIN_PASSWORD ?? 'dev-instance-password'),
    trustProxy: process.env.TRUST_PROXY === '1',
    serveStatic: process.env.SERVE_STATIC === '1' || isProd,
    demoMode: isDemo,
    demoEventSlugs: isDemo ? demoEventSlugs() : [],
    seedDemoEvent: process.env.SEED_DEMO_EVENT !== '0',
    allowEphemeralDb: !isProd || process.env.ALLOW_EPHEMERAL_DB === '1',
    buildCommit: buildCommit(),
    telegramBotToken: (process.env.TELEGRAM_BOT_TOKEN ?? '').trim() || null,
    publicUrl: ((process.env.PUBLIC_URL ?? '').trim() || null)?.replace(/\/+$/, '') ?? null,
    atRestSecret: process.env.SECRETS_AT_REST_KEY || cookie.secret,
    atRestSecretPrevious: process.env.SECRETS_AT_REST_KEY_PREVIOUS || undefined,
    nostrDefaultRelays: list(process.env.NOSTR_DEFAULT_RELAYS),
  };
}

/** A comma-separated env var as a trimmed list; unset or blank is empty. */
const list = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
