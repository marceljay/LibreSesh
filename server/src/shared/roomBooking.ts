import type { BookingRole, Role, RoomBookingDto, RoomBookingHoursDto } from './types.js';
import { windowOn, type DayWindow } from './trackHours.js';

export const BOOKING_ROLES: readonly BookingRole[] = ['user', 'speaker'];

/** Only what the rule reads, so it can be asked of a literal in a test and of
 *  a room on the client alike. */
export type RoomBookingInput = { booking: RoomBookingDto };

/** A room nobody but organisers may book. */
export const CLOSED_BOOKING: RoomBookingDto = { user: null, speaker: null };

/** A role that may book at any hour. */
export const ANY_HOUR: RoomBookingHoursDto = { startMin: null, endMin: null, windows: [] };

/** The pre-D10 switch, as the per-role setting it became: on is both roles at
 *  any hour, off is neither. What an old export or an old client means. */
export const bookingFromOpenFlag = (open: boolean): RoomBookingDto =>
  open ? { user: ANY_HOUR, speaker: ANY_HOUR } : CLOSED_BOOKING;

/**
 * Which of a room's two settings a role books on, or null for an organiser,
 * who is held to neither.
 *
 * The switches are independent, not a ladder: a speaker books on the speaker
 * setting only, so a room can be the attendees' and not the speakers' as
 * easily as the other way round. A viewer has no setting of their own; where
 * an event lets viewers create sessions they book as attendees do.
 */
export const bookingRoleOf = (role: Role): BookingRole | null =>
  role === 'admin' ? null : role === 'speaker' ? 'speaker' : 'user';

/** The hours `role` may book this room between, or null when it may not book
 *  it at all. An organiser gets {@link ANY_HOUR}. */
export function bookingFor(room: RoomBookingInput, role: Role): RoomBookingHoursDto | null {
  const bookingRole = bookingRoleOf(role);
  return bookingRole === null ? ANY_HOUR : room.booking[bookingRole];
}

/** Whether `role` may book this room at some hour. Says nothing about whether
 *  the role may create sessions at all; that is the event's permission. */
export const mayBook = (room: RoomBookingInput, role: Role): boolean =>
  bookingFor(room, role) !== null;

/** The window `role` may book this room in on `date`, or null for any hour.
 *  Ask {@link mayBook} first: a role that may not book has no window either. */
export function bookingWindowOn(
  room: RoomBookingInput,
  role: Role,
  date: string,
): DayWindow | null {
  const hours = bookingFor(room, role);
  return hours ? windowOn(hours, date) : null;
}

/** True when anyone but an organiser may book the room at some hour. */
export const anyoneMayBook = (room: RoomBookingInput): boolean =>
  BOOKING_ROLES.some((r) => room.booking[r] !== null);
