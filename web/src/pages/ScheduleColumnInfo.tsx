import type { ComponentType, ReactNode } from 'react';
import type { RoomDto, TrackDto } from '@shared/types';
import { windowLabel, type DayWindow } from '@shared/trackHours';
import { CalendarIcon, ClockIcon, SeatIcon } from '../components/icons';
import { bookingLines, roomNote, seatsLabel } from '../lib/rooms';

/** The panel's sections, one under the other with a rule between them. */
function InfoSections({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-stone-200 dark:divide-stone-700 [&>*]:py-2.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {children}
    </div>
  );
}

/** A section that is a fact, with the icon that says which kind. */
function InfoFact({
  icon: Icon,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-2">
      {/* As tall as a line of the text beside it, so the two are centred. */}
      <span className="flex h-[1.625em] shrink-0 items-center text-stone-500 dark:text-stone-400">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

/**
 * Everything about a room, in one place: the organiser's directions first,
 * then the facts.
 *
 * The card used to carry the seats and the booking permission on a second
 * line, and this panel deliberately held only what the card had no room for.
 * That split asked a reader to look in two places for one room, and put a
 * standing claim — "attendees may book this room" — in the busiest 176px on
 * the schedule. The card is a name now, and everything about the room is
 * behind the ⓘ.
 */
export function RoomInfo({
  room,
  day,
  attendeeLabel,
}: {
  room: RoomDto;
  /** The date in view: a room's booking hours can differ by day. */
  day: string;
  /** What this event calls the attendee role. */
  attendeeLabel: string;
}) {
  const note = roomNote(room);
  const seats = seatsLabel(room.capacity);
  const booking = bookingLines(room, day, attendeeLabel);
  return (
    <InfoSections>
      {note && <p className="whitespace-pre-line">{note}</p>}
      {seats && (
        <InfoFact icon={SeatIcon}>
          <p>{seats}</p>
        </InfoFact>
      )}
      {booking.length > 0 && (
        <InfoFact icon={CalendarIcon}>
          {booking.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </InfoFact>
      )}
    </InfoSections>
  );
}

/**
 * What a track is for, how much is on it, and the hours it keeps today.
 *
 * The count and the hours used to sit on the card under the name, and the
 * panel only explained them. They are all behind the ⓘ now — the card is a
 * name, as a room's is, and the name opens the track's own page — so the
 * panel says the hours as well as what they mean: that they are a rule rather
 * than a description, who it binds, and whether this day keeps its own window.
 */
export function TrackInfo({
  track,
  day,
  note,
  count,
  hours,
}: {
  track: TrackDto;
  day: string;
  /** The organiser's context for the strand, or '' if they gave none. */
  note: string;
  /** Sessions on the track across the whole event. */
  count: number;
  /** The window the track keeps on `day`, or null when it takes any hour. */
  hours: DayWindow | null;
}) {
  const ownDay = track.windows.some((w) => w.date === day);
  return (
    <InfoSections>
      {/* The organiser's words first: a reader who tapped the button wants to
          know what the strand is, and the facts are a footnote to that. */}
      {note && <p className="whitespace-pre-line">{note}</p>}
      <InfoFact icon={CalendarIcon}>
        <p>{count} in the programme, every day counted.</p>
      </InfoFact>
      {hours && (
        <InfoFact icon={ClockIcon}>
          <p>
            Today takes sessions <span className="tabular-nums">{windowLabel(hours)}</span>. That is
            a rule: a session outside it is refused, unless an organiser places it.
          </p>
          {ownDay && <p>Today keeps its own window — other days differ.</p>}
          {!ownDay && track.windows.length > 0 && (
            <p>
              Other days differ:{' '}
              {track.windows.map((w) => `${w.date} ${windowLabel(w)}`).join(', ')}.
            </p>
          )}
        </InfoFact>
      )}
    </InfoSections>
  );
}
