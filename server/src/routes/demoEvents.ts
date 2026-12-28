import { Router } from 'express';
import { audit } from '../audit.js';
import { requireInstanceKey, setRole } from '../auth.js';
import type { Ctx } from '../context.js';
import type { EventRow } from '../db.js';
import { conflict, notFound } from '../errors.js';
import { resolveEventPasswords } from '../eventPasswords.js';
import { isAnonymous } from '../identity.js';
import { clearEventLimits, limit } from '../ratelimit.js';
import { seedDemoEvent } from '../seed.js';
import { DEFAULT_DEMO_SETTINGS, type DemoSettings } from '../shared/demoSettings.js';
import type { DemoEventCreated, DemoEventDto } from '../shared/types.js';
import { slugTaken } from '../slugs.js';
import { demoEventSchema, demoSettingsSchema, parse } from '../validation.js';

/** Stored settings, or the defaults where a later version cannot read them. */
function readDemoSettings(raw: string | null): DemoSettings {
  try {
    const parsed = demoSettingsSchema.safeParse(JSON.parse(raw ?? 'null'));
    return parsed.success ? parsed.data : DEFAULT_DEMO_SETTINGS;
  } catch {
    return DEFAULT_DEMO_SETTINGS;
  }
}

const toDto = (row: EventRow): DemoEventDto => ({
  slug: row.slug,
  name: row.name,
  startDate: row.start_date,
  endDate: row.end_date,
  archived: row.archived === 1,
  settings: readDemoSettings(row.demo_settings),
});

/**
 * Demo events on demand, for whoever holds the instance password.
 *
 * Replacing one deletes everything in it, so it is refused for any event the
 * generator did not make: `demo_settings` is the test, never the slug.
 */
export function demoEventRoutes(ctx: Ctx): Router {
  const router = Router();
  const bySlug = (slug: string): EventRow | undefined =>
    ctx.db.prepare<[string], EventRow>('SELECT * FROM events WHERE slug = ?').get(slug);

  router.get('/demo-events', requireInstanceKey(ctx), (_req, res) => {
    const rows = ctx.db
      .prepare<[], EventRow>(
        'SELECT * FROM events WHERE demo_settings IS NOT NULL ORDER BY name, id',
      )
      .all();
    res.json(rows.map(toDto));
  });

  router.post('/demo-events', requireInstanceKey(ctx), limit(ctx.limiter, 'write'), (req, res) => {
    const body = parse(demoEventSchema, req.body);
    const prior = bySlug(body.slug);
    if (body.replace) {
      if (!prior) throw notFound('No such demo event');
      if (prior.demo_settings === null) {
        throw conflict('That event is not a demo and cannot be regenerated', 'not_a_demo');
      }
    } else if (slugTaken(ctx.db, body.slug)) {
      throw conflict('That slug is already taken', 'slug_taken');
    }

    // Published passwords only where the login ignores them; anywhere else
    // they would let any reader of the README in as organiser.
    const { passwords, generated } = resolveEventPasswords({}, ctx.config.demoMode);
    const { row, sessionCount } = ctx.db.transaction(() => {
      const built = seedDemoEvent(ctx.db, {
        ...body.settings,
        slug: body.slug,
        name: body.name,
        passwords: {
          viewer: passwords.viewerPassword,
          user: passwords.userPassword,
          admin: passwords.adminPassword,
        },
        replace: body.replace === true,
      });
      const made = bySlug(body.slug) as EventRow;
      const identityId = isAnonymous(req.identity) ? null : req.identity.id;
      if (identityId !== null) setRole(ctx.db, identityId, made.id, 'admin');
      audit(ctx.db, {
        identityId,
        eventId: made.id,
        action: 'demo_generate',
        entity: 'event',
        entityId: made.id,
      });
      return { row: made, sessionCount: built?.sessionCount ?? 0 };
    })();

    // Failed sign-ins were counted against passwords that no longer exist,
    // and pages open on the old event hold ids that no longer exist.
    if (prior) clearEventLimits(ctx, prior.id);
    ctx.broker.resync(row.slug);

    const dto: DemoEventCreated = {
      ...toDto(row),
      sessionCount,
      generatedPasswords: ctx.config.demoMode ? {} : generated,
    };
    res.status(201).json(dto);
  });

  return router;
}
