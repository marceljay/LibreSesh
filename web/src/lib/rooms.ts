import { plural } from './plural';
import type { BookingRole, RoomDto } from '@shared/types';
import { BOOKING_ROLES, anyoneMayBook } from '@shared/roomBooking';
import { windowLabel, windowOn } from '@shared/trackHours';

/** Only what a room's header reads, so tests and callers need no full DTO. */
export type RoomFactsInput = Pick<RoomDto, 'capacity' | 'description' | 'booking'>;

/** "40 seats", "1 seat", or nothing at all. Capacity is optional by design —
 *  most unconference rooms never get one — so an unset capacity has nothing to
 *  say to a reader. "no capacity set" told them about an empty database column,
 *  not about the room. */
export const seatsLabel = (capacity: number | null): string | null =>
  capacity === null ? null : plural(capacity, { one: 'seat', other: 'seats' });

/**
 * The organiser's directions — which floor, which door, what to bring — or ''
 * when there are none.
 *
 * The first thing in the room's info panel, above the seats and the booking
 * permission. Those used to sit on the column card instead, on a second line
 * that truncated; the card is now the room's name alone, so everything a
 * reader might want about a room is in one place behind the ⓘ rather than
 * split across two.
 */
export const roomNote = (room: RoomFactsInput): string => room.description.trim();

/**
 * Whether the column header has anything to offer behind its ⓘ.
 *
 * The button's presence is the signal that there is more to read, so it has to
 * track every line the panel can draw — directions, seats, the booking
 * permission. A room with none of them is a name and nothing else, and gets no
 * button to disappoint anyone with.
 */
export const roomHasInfo = (room: RoomFactsInput): boolean =>
  roomNote(room) !== '' || room.capacity !== null || anyoneMayBook(room);

/** "attendees" / "speakers": the attendee role is whatever the event calls
 *  it, and speakers are always speakers. */
const roleNoun = (role: BookingRole, attendeeLabel: string): string =>
  role === 'speaker' ? 'speakers' : `${attendeeLabel}s`;

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Who may schedule their own sessions in a room on `day`, one sentence per
 * distinct answer: "Attendees and speakers may schedule their own sessions
 * here.", or a line each when their hours differ. Empty when only organisers
 * place sessions there.
 *
 * The hours are the ones that apply on the day in view, not the role's
 * default, for the reason a track's are: on a day with its own row the
 * default is not the rule.
 */
export function bookingLines(
  room: Pick<RoomDto, 'booking'>,
  day: string,
  attendeeLabel: string,
): string[] {
  const byHours = new Map<string, BookingRole[]>();
  for (const role of BOOKING_ROLES) {
    const booking = room.booking[role];
    if (!booking) continue;
    const hours = windowOn(booking, day);
    const when = hours ? `, ${windowLabel(hours)} on this day` : '';
    byHours.set(when, [...(byHours.get(when) ?? []), role]);
  }
  return [...byHours].map(
    ([when, roles]) =>
      `${capitalised(roles.map((r) => roleNoun(r, attendeeLabel)).join(' and '))} may schedule their own sessions here${when}.`,
  );
}

/**
 * The same permission for a page that is not about one day: the everyday hours
 * per role, then each date that keeps its own. "Attendees may schedule their
 * own sessions here, 14:00–18:00. Sat 2 May: 09:00–12:00."
 */
export function bookingRules(
  room: Pick<RoomDto, 'booking'>,
  attendeeLabel: string,
  dateLabel: (date: string) => string,
): string[] {
  const byHours = new Map<string, BookingRole[]>();
  for (const role of BOOKING_ROLES) {
    const booking = room.booking[role];
    if (!booking) continue;
    const { startMin, endMin, windows } = booking;
    const usual =
      startMin !== null && endMin !== null ? `, ${windowLabel({ startMin, endMin })}` : '';
    const days = windows.map((w) => ` ${dateLabel(w.date)}: ${windowLabel(w)}.`).join('');
    const when = `${usual}.${days}`;
    byHours.set(when, [...(byHours.get(when) ?? []), role]);
  }
  return [...byHours].map(
    ([when, roles]) =>
      `${capitalised(roles.map((r) => roleNoun(r, attendeeLabel)).join(' and '))} may schedule their own sessions here${when}`,
  );
}
