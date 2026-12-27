import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import type { RoomDto } from '@shared/types';
import { EventBar } from '../components/EventBar';
import { Login } from '../components/Login';
import { SESSIONS, SessionDays, sessionsByDay } from '../components/SessionDays';
import { BackLink, EmptyState, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { dayLabel, todayInZone } from '../lib/format';
import { plural } from '../lib/plural';
import { bookingRules, roomNote, seatsLabel } from '../lib/rooms';
import { useEventData } from '../lib/useEventData';
import { useMe } from '../lib/useMe';

/**
 * One room: where it is, what it holds, and everything on in it.
 *
 * The twin of `TrackPage`, reached the same way — the column card on the grid
 * is the link. It says in full what the card keeps behind its ⓘ and lists the
 * room's sessions day by day.
 *
 * Drafts are left out, unlike on a track's page: a draft keeps its room but
 * does not occupy it, so listing one here would say the room is taken.
 */
export function RoomPage() {
  const { slug = '', roomId = '' } = useParams();
  const { me } = useMe();
  const data = useEventData(slug);

  const bundle = data.bundle;
  const event = bundle?.event;
  const timezone = event?.timezone ?? 'UTC';
  const today = useMemo(() => (event ? todayInZone(timezone) : ''), [event, timezone]);

  const id = Number(roomId);
  const room: RoomDto | undefined = bundle?.rooms.find((r) => r.id === id);

  const byDay = useMemo(
    () =>
      bundle
        ? sessionsByDay(
            bundle.sessions.filter((s) => s.roomId === id && !s.draft),
            timezone,
          )
        : [],
    [bundle, id, timezone],
  );
  const total = byDay.reduce((n, [, sessions]) => n + sessions.length, 0);

  if (data.status === 'loading') return <Spinner label="Loading schedule…" />;
  if (data.status === 'login page') {
    return <Login slug={slug} me={me} onEntered={() => void data.reload()} />;
  }
  if (data.status === 'error' || !bundle || !event) {
    return (
      <EmptyState>
        {data.error ?? 'Could not load this event.'}
        <div className="mt-3">
          <BackLink to="/events">Back to all events</BackLink>
        </div>
      </EmptyState>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-stone-100 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
        <EmptyState>
          No such room. It may have been removed since this link was shared.
          <div className="mt-3">
            <BackLink to={`/e/${slug}`}>Back to the schedule</BackLink>
          </div>
        </EmptyState>
      </div>
    );
  }

  const note = roomNote(room);
  const seats = seatsLabel(room.capacity);
  const rules = bookingRules(room, event.userRoleLabel, (date) => {
    const label = dayLabel(date, today);
    return `${label.top} ${label.sub}`;
  });

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-stone-50/95 backdrop-blur dark:border-stone-700 dark:bg-stone-900/95">
        <EventBar
          slug={slug}
          bundle={bundle}
          me={me}
          ping={data.notificationPing}
          width="max-w-4xl"
          onSignOut={() => void api.logout(slug).then(() => void data.reload())}
        />
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {/* The column card at reading size, as on a track's page. */}
        <section
          className="rounded-xl border px-4 py-3"
          style={{ background: `${room.color}cc`, borderColor: room.color }}
        >
          <h1 className="text-lg font-semibold text-stone-900">{room.name}</h1>
          <p className="mt-0.5 text-xs text-stone-700">
            {plural(total, SESSIONS)}
            {seats && ` · ${seats}`}
          </p>
          {note && <p className="mt-2 whitespace-pre-line text-sm text-stone-800">{note}</p>}
          {rules.length > 0 && (
            <div className="mt-2 space-y-0.5 text-xs text-stone-700">
              {rules.map((rule) => (
                <p key={rule}>{rule}</p>
              ))}
            </div>
          )}
        </section>

        {byDay.length === 0 ? (
          <EmptyState>Nothing is on in this room yet.</EmptyState>
        ) : (
          // No room names on the rows: every one of them is this room.
          <SessionDays slug={slug} byDay={byDay} rooms={[]} timezone={timezone} today={today} />
        )}
      </main>
    </div>
  );
}
