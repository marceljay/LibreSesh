import { Router } from 'express';
import type { EventRow } from '../db.js';
import {
  getEventBySlug,
  hashPassword,
  requireInstanceKey,
  roleForPassword,
  setRole,
} from '../auth.js';
import { audit, initialFields } from '../audit.js';
import { isDemoEvent } from '../config.js';
import { isAnonymous } from '../identity.js';
import type { Ctx } from '../context.js';
import { conflict, notFound } from '../errors.js';
import { CREATION_FIELDS, settingsReading, toEventSummary } from '../mappers.js';
import { clearEventLimits, limit } from '../ratelimit.js';
import { createEventSchema, parse } from '../validation.js';
import { assertInviteAllows, consumeInvite, requireEventCreation } from '../eventInvites.js';
import { newEventPassword, resolveEventPasswords } from '../eventPasswords.js';

export function eventRoutes(ctx: Ctx): Router {
  const router = Router();

  // Public: enough to render the landing page. No schedule data.
  router.get('/events', (_req, res) => {
    const rows = ctx.db
      .prepare<[], EventRow>('SELECT * FROM events ORDER BY start_date DESC, name ASC')
      .all();
    res.json(rows.map(toEventSummary));
  });

  // The instance password, or a single-use invite from whoever holds it (D9).
  router.post('/events', requireEventCreation(ctx), limit(ctx.limiter, 'write'), (req, res) => {
    const body = parse(createEventSchema, req.body);
    const invite = req.eventInvite;
    assertInviteAllows(invite, body.slug);
    if (getEventBySlug(ctx.db, body.slug))
      throw conflict('That slug is already taken', 'slug_taken');

    // Blank password fields are filled in, not rejected; `generated` is the
    // subset this instance invented, which the creator is shown once.
    const { passwords, generated } = resolveEventPasswords(
      body,
      isDemoEvent(ctx.config, body.slug),
    );

    const now = new Date().toISOString();
    const insert = ctx.db.prepare(
      `INSERT INTO events
          (slug, name, timezone, start_date, end_date, day_start_min, day_end_min,
           viewer_pw_hash, user_pw_hash, admin_pw_hash, archived, user_role_label,
           default_view, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    );

    // One transaction, so an invite is spent if and only if its event exists:
    // a failure after the insert takes the event back out, and losing a race
    // for the invite (`consumeInvite` throws) does the same.
    const row = ctx.db.transaction((): EventRow => {
      const info = insert.run(
        body.slug,
        body.name,
        body.timezone,
        body.startDate,
        body.endDate,
        body.dayStartMin ?? 480,
        body.dayEndMin ?? 1320,
        hashPassword(passwords.viewerPassword),
        hashPassword(passwords.userPassword),
        hashPassword(passwords.adminPassword),
        body.userRoleLabel ?? 'attendee',
        // `createEventSchema` has always taken this; the column list did not,
        // so the row took migration 008's default and the caller got a 201 for
        // a setting that never landed.
        body.defaultView ?? 'list',
        now,
      );

      const eventId = Number(info.lastInsertRowid);
      // The creator walks straight into their new event as its admin.
      setRole(ctx.db, req.identity.id, eventId, 'admin');
      const created = ctx.db
        .prepare<[number], EventRow>('SELECT * FROM events WHERE id = ?')
        .get(eventId) as EventRow;
      // The line names what the event started as. Its label is looked up at
      // read time, so after a rename this is the only place the first name is.
      audit(ctx.db, {
        identityId: req.identity.id,
        eventId,
        action: 'create',
        entity: 'event',
        entityId: eventId,
        changes: initialFields(CREATION_FIELDS, settingsReading(created)),
      });
      if (invite) consumeInvite(ctx.db, invite, eventId, req.identity.id);
      return created;
    })();
    // The only time these leave the server: they are hashed on the way in and
    // unrecoverable afterwards, so the creator has to see them now or never.
    res.status(201).json({ ...toEventSummary(row), generatedPasswords: generated });
  });

  /**
   * The host's way back in for an organiser who is locked out (D9).
   *
   * An event's organiser role is held by a cookie and earned by a password,
   * and the passwords are stored hashed. Somebody who created an event from
   * an invite, typed an organiser password, forgot it and then lost the
   * browser has no way in — and neither did the host, short of editing the
   * database by hand. This replaces the organiser password with a generated
   * one and returns it once.
   *
   * Generated rather than supplied, so the host is never choosing a password
   * for somebody else's event, and it cannot collide with the two other
   * roles' — a match would silently grant the higher role. It does not sign
   * anybody out and grants the caller nothing by itself; they pass the
   * password on, and the organiser changes it in Settings.
   *
   * It widens what the instance password is: with this route its holder can
   * become organiser of any event. That was already true of anyone able to
   * take the backup or reach the database file, which is the same person, and
   * SECURITY.md says so. The row it leaves is in the event's own log, where
   * its organisers will see that the host did this and when.
   */
  router.post(
    '/events/:slug/organiser-password',
    requireInstanceKey(ctx),
    limit(ctx.limiter, 'write'),
    (req, res) => {
      const event = getEventBySlug(ctx.db, String(req.params.slug));
      if (!event) throw notFound('No such event');

      let adminPassword = newEventPassword();
      while (roleForPassword(event, adminPassword) !== undefined) {
        adminPassword = newEventPassword();
      }
      ctx.db
        .prepare('UPDATE events SET admin_pw_hash = ? WHERE id = ?')
        .run(hashPassword(adminPassword), event.id);
      // The counts were protecting a password that no longer exists.
      clearEventLimits(ctx, event.id);
      audit(ctx.db, {
        identityId: isAnonymous(req.identity) ? null : req.identity.id,
        eventId: event.id,
        action: 'admin_password_reset',
        entity: 'event',
        entityId: event.id,
      });
      // Hashed on the way in, like every event password: now or never.
      res.json({ slug: event.slug, name: event.name, adminPassword });
    },
  );

  return router;
}
