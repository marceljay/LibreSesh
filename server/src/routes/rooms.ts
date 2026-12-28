import { Router } from 'express';
import { requireRole, requireWritable } from '../auth.js';
import { audit } from '../audit.js';
import { markDirty } from '../nostr/queue.js';
import type { Ctx } from '../context.js';
import type { RoomRow } from '../db.js';
import { conflict, notFound } from '../errors.js';
import { toRoomDto } from '../mappers.js';
import { limit } from '../ratelimit.js';
import { nextRoomColor } from '../shared/roomColors.js';
import { parse, roomPatchSchema, roomSchema } from '../validation.js';
import { roomBooking, roomWindows, writeRoomBooking } from '../roomBooking.js';
import { ANY_HOUR, BOOKING_ROLES, bookingFromOpenFlag } from '../shared/roomBooking.js';
import type { RoomBookingDto } from '../shared/types.js';

type BookingPatch = Partial<
  Record<
    'user' | 'speaker',
    {
      startMin?: number | null;
      endMin?: number | null;
      windows?: { date: string; startMin: number; endMin: number }[];
    } | null
  >
>;

const mergeRole = (base: RoomBookingDto, patch: BookingPatch): RoomBookingDto => {
  const next: RoomBookingDto = { ...base };
  for (const role of BOOKING_ROLES) {
    const asked = patch[role];
    if (asked === undefined) continue;
    next[role] =
      asked === null
        ? null
        : {
            startMin: asked.startMin ?? ANY_HOUR.startMin,
            endMin: asked.endMin ?? ANY_HOUR.endMin,
            windows: asked.windows ?? [],
          };
  }
  return next;
};

export function roomRoutes(ctx: Ctx): Router {
  const router = Router({ mergeParams: true });
  const adminWrite = [requireRole(ctx.db, 'admin'), requireWritable, limit(ctx.limiter, 'write')];

  const load = (eventId: number, id: number): RoomRow => {
    const row = ctx.db
      .prepare<[number, number], RoomRow>(
        'SELECT * FROM rooms WHERE id = ? AND event_id = ? AND deleted_at IS NULL',
      )
      .get(id, eventId);
    if (!row) throw notFound('No such room');
    return row;
  };
  const dtoOf = (room: RoomRow) => toRoomDto(room, roomWindows(ctx.db, room.id));

  /**
   * The setting a write asks for, on top of what the room has. `booking`
   * names roles one at a time, so a role left out stays as it is; the older
   * `openBooking` switch speaks for both at once and yields to `booking`.
   * Hours left out of a role that is on mean any hour, as on a track.
   */
  const nextBooking = (
    current: RoomBookingDto,
    body: { booking?: Parameters<typeof mergeRole>[1]; openBooking?: boolean },
  ): RoomBookingDto => {
    const base = body.openBooking === undefined ? current : bookingFromOpenFlag(body.openBooking);
    return body.booking ? mergeRole(base, body.booking) : base;
  };

  router.post('/rooms', ...adminWrite, (req, res) => {
    const body = parse(roomSchema, req.body);
    // Default to a colour none of this event's rooms is using, so a new room
    // is distinguishable without anyone picking one.
    const taken = ctx.db
      .prepare<[number], { color: string }>(
        'SELECT color FROM rooms WHERE event_id = ? AND deleted_at IS NULL',
      )
      .all(req.event.id)
      .map((r) => r.color);
    const info = ctx.db
      .prepare(
        `INSERT INTO rooms (event_id, name, description, capacity, color, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        req.event.id,
        body.name,
        body.description ?? '',
        body.capacity ?? null,
        body.color ?? nextRoomColor(taken),
        body.sortOrder ?? 0,
      );
    const roomId = Number(info.lastInsertRowid);
    writeRoomBooking(ctx.db, roomId, nextBooking(bookingFromOpenFlag(false), body));
    const room = load(req.event.id, roomId);
    audit(ctx.db, {
      identityId: req.identity.id,
      eventId: req.event.id,
      action: 'create',
      entity: 'room',
      entityId: room.id,
    });
    const dto = dtoOf(room);
    ctx.broker.publish(req.event.slug, 'room.created', dto);
    res.status(201).json(dto);
  });

  router.patch('/rooms/:id', ...adminWrite, (req, res) => {
    const existing = load(req.event.id, Number(req.params.id));
    const body = parse(roomPatchSchema, req.body);
    ctx.db
      .prepare(
        `UPDATE rooms SET name = ?, description = ?, capacity = ?, color = ?, sort_order = ?
          WHERE id = ?`,
      )
      .run(
        body.name ?? existing.name,
        body.description ?? existing.description,
        body.capacity === undefined ? existing.capacity : body.capacity,
        body.color ?? existing.color,
        body.sortOrder ?? existing.sort_order,
        existing.id,
      );
    if (body.booking !== undefined || body.openBooking !== undefined) {
      writeRoomBooking(ctx.db, existing.id, nextBooking(roomBooking(ctx.db, existing), body));
    }
    const room = load(req.event.id, existing.id);
    audit(ctx.db, {
      identityId: req.identity.id,
      eventId: req.event.id,
      action: 'update',
      entity: 'room',
      entityId: room.id,
    });
    markDirty(ctx.db, req.event.id);
    const dto = dtoOf(room);
    ctx.broker.publish(req.event.slug, 'room.updated', dto);
    res.json(dto);
  });

  router.delete('/rooms/:id', ...adminWrite, (req, res) => {
    const room = load(req.event.id, Number(req.params.id));
    const inUse = ctx.db
      .prepare<[number], { n: number }>(
        'SELECT COUNT(*) AS n FROM sessions WHERE room_id = ? AND deleted_at IS NULL',
      )
      .get(room.id);
    if ((inUse?.n ?? 0) > 0) {
      throw conflict('Move or remove this room’s sessions first', 'room_in_use');
    }
    ctx.db.transaction(() => {
      ctx.db
        .prepare('UPDATE rooms SET deleted_at = ? WHERE id = ?')
        .run(new Date().toISOString(), room.id);
      // As a deleted track's are: nothing restores a room, so its overrides
      // would only be rows nothing reads.
      ctx.db.prepare('DELETE FROM room_windows WHERE room_id = ?').run(room.id);
    })();
    audit(ctx.db, {
      identityId: req.identity.id,
      eventId: req.event.id,
      action: 'delete',
      entity: 'room',
      entityId: room.id,
    });
    markDirty(ctx.db, req.event.id);
    ctx.broker.publish(req.event.slug, 'room.deleted', { id: room.id });
    res.status(204).end();
  });

  return router;
}
