import type { RoomDto } from '@shared/types';
import { can } from '@shared/capabilities';
import { MIN_DURATION_MINUTES } from '@shared/sessionLimits';
import { bookingFor } from '@shared/roomBooking';
import { windowOn } from '@shared/trackHours';
import type { Viewer } from './sessionPerms';

/**
 * Adding a session by pointing at the grid: whether a given room and minute
 * can take one from this viewer, and for how long.
 *
 * The answer mirrors the server's checks on `POST /sessions` — `assertMayPlace`,
 * `assertWithinRoomHours`, `assertNoOverlap` and `assertNotBlocked` in
 * server/src/sessionRules.ts — so
 * the grid offers a slot only where saving would succeed. The server still
 * decides: this is what stops the grid from inviting a click it would refuse.
 */

/** A session that is on the grid for the day in view. Drafts are left out by
 *  the caller: a draft claims nothing, on the server or here. */
export interface SlotClaim {
  roomId: number;
  startMin: number;
  endMin: number;
  /** An official session that holds the floor (`blocksOpenBooking`). */
  holdsFloor: boolean;
}

/**
 * How many minutes a new session may run from `startMin` in `room`, or 0 when
 * the viewer may not place one there at all.
 *
 * - No `session.create_open`, or an archived event: nowhere.
 * - An organiser: anywhere, to the end of the day. They may double-book, and
 *   the grid badges the clash.
 * - Anyone else: only a room their role may book, only inside the hours the
 *   room gives that role on `day`, only until the next session in that room
 *   and never inside one — and not while a session holds the floor, in any
 *   room. Speakers are held out by a hold as attendees are.
 */
export function bookableRun({
  viewer,
  room,
  day,
  startMin,
  dayEndMin,
  claims,
  archived,
}: {
  viewer: Viewer;
  room: Pick<RoomDto, 'id' | 'booking'> | undefined;
  /** The date in view, 'YYYY-MM-DD': a room's hours can differ by day. */
  day: string;
  startMin: number;
  dayEndMin: number;
  claims: readonly SlotClaim[];
  archived: boolean;
}): number {
  if (archived || !room) return 0;
  if (!can(viewer.permissions, viewer.role, 'session.create_open')) return 0;

  let endMin = dayEndMin;
  if (viewer.role !== 'admin') {
    const booking = bookingFor(room, viewer.role);
    if (!booking) return 0;
    const hours = windowOn(booking, day);
    if (hours) {
      if (startMin < hours.startMin || startMin >= hours.endMin) return 0;
      endMin = Math.min(endMin, hours.endMin);
    }
    for (const claim of claims) {
      if (claim.roomId !== room.id && !claim.holdsFloor) continue;
      if (claim.endMin <= startMin) continue;
      if (claim.startMin <= startMin) return 0;
      endMin = Math.min(endMin, claim.startMin);
    }
  }

  const run = endMin - startMin;
  return run >= MIN_DURATION_MINUTES ? run : 0;
}
