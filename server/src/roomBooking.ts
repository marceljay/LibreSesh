import type { Db, RoomRow, RoomWindowRow } from './db.js';
import type {
  BookingRole,
  RoomBookingDto,
  RoomBookingHoursDto,
  TrackWindowDto,
} from './shared/types.js';
import { BOOKING_ROLES } from './shared/roomBooking.js';

export type RoomWindows = Record<BookingRole, TrackWindowDto[]>;

const noWindows = (): RoomWindows => ({ user: [], speaker: [] });

/**
 * Every per-day override for many rooms in one query, keyed by room id. The
 * bundle and the export list every room, and the table is empty for most
 * events, so a query apiece would be a round trip per column for nothing.
 */
export function roomWindowsFor(db: Db, roomIds: number[]): Map<number, RoomWindows> {
  const byRoom = new Map<number, RoomWindows>();
  if (roomIds.length === 0) return byRoom;
  const placeholders = roomIds.map(() => '?').join(',');
  const rows = db
    .prepare<number[], RoomWindowRow>(
      `SELECT * FROM room_windows WHERE room_id IN (${placeholders}) ORDER BY date`,
    )
    .all(...roomIds);
  for (const row of rows) {
    let entry = byRoom.get(row.room_id);
    if (!entry) byRoom.set(row.room_id, (entry = noWindows()));
    entry[row.role].push({ date: row.date, startMin: row.start_min, endMin: row.end_min });
  }
  return byRoom;
}

export const roomWindows = (db: Db, roomId: number): RoomWindows =>
  roomWindowsFor(db, [roomId]).get(roomId) ?? noWindows();

/** A room row and its overrides as the per-role setting the API speaks. */
export function toRoomBooking(row: RoomRow, windows: RoomWindows = noWindows()): RoomBookingDto {
  return {
    user:
      row.book_user === 1
        ? { startMin: row.user_start_min, endMin: row.user_end_min, windows: windows.user }
        : null,
    speaker:
      row.book_speaker === 1
        ? {
            startMin: row.speaker_start_min,
            endMin: row.speaker_end_min,
            windows: windows.speaker,
          }
        : null,
  };
}

/** The setting of one room, read with its overrides. */
export const roomBooking = (db: Db, row: RoomRow): RoomBookingDto =>
  toRoomBooking(row, roomWindows(db, row.id));

/**
 * Store a room's whole booking setting. A role that is off keeps no hours and
 * no overrides: they would mean nothing while it is off, and would come back
 * unannounced the day the switch went on again.
 */
export function writeRoomBooking(db: Db, roomId: number, booking: RoomBookingDto): void {
  const hours = (role: BookingRole): RoomBookingHoursDto | null => booking[role];
  db.transaction(() => {
    db.prepare(
      `UPDATE rooms SET book_user = ?, user_start_min = ?, user_end_min = ?,
                        book_speaker = ?, speaker_start_min = ?, speaker_end_min = ?
        WHERE id = ?`,
    ).run(
      hours('user') ? 1 : 0,
      hours('user')?.startMin ?? null,
      hours('user')?.endMin ?? null,
      hours('speaker') ? 1 : 0,
      hours('speaker')?.startMin ?? null,
      hours('speaker')?.endMin ?? null,
      roomId,
    );
    db.prepare('DELETE FROM room_windows WHERE room_id = ?').run(roomId);
    const insert = db.prepare(
      'INSERT INTO room_windows (room_id, role, date, start_min, end_min, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const now = new Date().toISOString();
    for (const role of BOOKING_ROLES) {
      for (const w of hours(role)?.windows ?? []) {
        insert.run(roomId, role, w.date, w.startMin, w.endMin, now);
      }
    }
  })();
}
