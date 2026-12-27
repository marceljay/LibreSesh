import { useNavigate } from 'react-router-dom';
import type { RoomDto, SessionDto } from '@shared/types';
import { dayLabel, place } from '../lib/format';
import { plural } from '../lib/plural';
import { SessionResultRow } from './SearchBox';

export const SESSIONS = { one: 'session', other: 'sessions' };

/** Sessions in running order, grouped by the day they sit on. */
export function sessionsByDay(
  sessions: readonly SessionDto[],
  timezone: string,
): [string, SessionDto[]][] {
  const groups = new Map<string, SessionDto[]>();
  for (const session of [...sessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const { date } = place(session, timezone);
    const list = groups.get(date);
    if (list) list.push(session);
    else groups.set(date, [session]);
  }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/**
 * One column of the grid as a list, every day of it: what a track's page and a
 * room's page both show under their heading.
 *
 * Opening a session hands off to the schedule with `day` set, so the grid
 * lands on the right day with the session's sheet open, exactly as search
 * does.
 */
export function SessionDays({
  slug,
  byDay,
  rooms,
  timezone,
  today,
}: {
  slug: string;
  byDay: [string, SessionDto[]][];
  /** To name each session's room. Empty on a page that is about one room. */
  rooms: RoomDto[];
  timezone: string;
  today: string;
}) {
  const navigate = useNavigate();
  return (
    <div className="mt-6 space-y-6">
      {byDay.map(([date, sessions]) => {
        const label = dayLabel(date, today);
        return (
          <section key={date}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
              {label.top} {label.sub}
              <span className="ms-1.5 font-normal normal-case tracking-normal">
                · {plural(sessions.length, SESSIONS)}
              </span>
            </h2>
            <ul className="space-y-1.5">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="rounded-xl border border-stone-200 bg-white shadow-xs hover:shadow-sm dark:border-stone-700 dark:bg-stone-900"
                >
                  <SessionResultRow
                    session={session}
                    rooms={rooms}
                    timezone={timezone}
                    today={today}
                    terms={[]}
                    onSelect={() => navigate(`/e/${slug}/s/${session.id}?day=${date}`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
