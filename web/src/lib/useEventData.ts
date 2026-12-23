import { errorText } from './errorText';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { RESYNC_EVENT } from '@shared/types';
import type {
  BreakDto,
  BundleDto,
  ChangeEvent,
  ContributionDto,
  EventDto,
  PersonDto,
  RoomDto,
  SessionDto,
  TagDto,
  FormatDto,
  TrackDto,
  Role,
} from '@shared/types';
import { ApiError, api } from './api';
import { useEventDesign } from './useDesign';

type Status = 'loading' | 'login page' | 'ready' | 'error';

interface State {
  status: Status;
  bundle: BundleDto | null;
  /** Contributions for sessions whose detail has been opened. */
  contributions: Record<number, ContributionDto[]>;
  error: string | null;
  connected: boolean;
  /** Bumped by every `notification.ping`. A counter rather than a payload:
   *  the frame carries nothing, so the bell refetches its own inbox over an
   *  authenticated request instead of being told what is in it. */
  notificationPing: number;
}

type Action =
  | { kind: 'loading' }
  | { kind: 'loaded'; bundle: BundleDto }
  | { kind: 'login page' }
  | { kind: 'error'; message: string }
  | { kind: 'connected'; connected: boolean }
  | { kind: 'contributions'; sessionId: number; items: ContributionDto[] }
  | { kind: 'setStarred'; sessionId: number; starred: boolean }
  | { kind: 'change'; change: ChangeEvent };

const initial: State = {
  status: 'loading',
  bundle: null,
  contributions: {},
  error: null,
  connected: false,
  notificationPing: 0,
};

const upsert = <T extends { id: number }>(list: T[], item: T): T[] => {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const next = list.slice();
  next[i] = item;
  return next;
};

/**
 * The bundle endpoint returns rooms by sort order and tags by name. Patching an
 * entity in place would quietly break that ordering — and room order *is* the
 * calendar's column order — so re-sort after every upsert.
 */
const byRoomOrder = (rooms: RoomDto[]): RoomDto[] =>
  rooms.slice().sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

const byTrackOrder = (tracks: TrackDto[]): TrackDto[] =>
  [...tracks].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

/** Same order the bundle uses: by clock, every-day rows before pinned ones. */
const byBreakTime = (breaks: BreakDto[]): BreakDto[] =>
  breaks
    .slice()
    .sort(
      (a, b) =>
        a.startMin - b.startMin || Number(a.date !== null) - Number(b.date !== null) || a.id - b.id,
    );

const byTagName = (tags: TagDto[]): TagDto[] =>
  tags.slice().sort((a, b) => a.name.localeCompare(b.name));

/**
 * A change frame describes the row, not whoever is reading it.
 *
 * The server computes `isMine` and the organiser-only facts (role, UID, last
 * seen, counts) for the request that caused the broadcast, and the broadcast
 * goes to every subscriber — so believing them wholesale would tell everyone
 * watching that somebody else's profile is theirs, and would blank an
 * organiser's People list every time anyone edited a bio. What this reader
 * already worked out about a row it already has is kept.
 *
 * For a row that is new here there is nothing to keep, and one rule still
 * holds: you have at most one profile per event, so a frame claiming a second
 * one is yours is claiming it for its author, not for you.
 */
/**
 * Star or unstar a session, in both halves at once.
 *
 * `starredSessionIds` is whether it is *yours*; `starCounts` is how many
 * people in total. They are drawn as one object — a star with a number beside
 * it — so moving one without the other is visibly wrong: the star went amber
 * under a number that did not budge, which reads as the click not having
 * worked. Stars carry no server change event, so nothing corrected it either;
 * it stayed wrong until the next reload.
 *
 * Returns the bundle unchanged when it already says what is being asked for,
 * so the reducer can keep the same object and skip the render.
 */
export function applyStar(bundle: BundleDto, sessionId: number, starred: boolean): BundleDto {
  if (bundle.starredSessionIds.includes(sessionId) === starred) return bundle;
  const was = bundle.starCounts[sessionId] ?? 0;
  return {
    ...bundle,
    starredSessionIds: starred
      ? [...bundle.starredSessionIds, sessionId]
      : bundle.starredSessionIds.filter((id) => id !== sessionId),
    starCounts: {
      ...bundle.starCounts,
      // Clamped: a count that arrived stale would otherwise go negative and be
      // rendered as one.
      [sessionId]: Math.max(0, was + (starred ? 1 : -1)),
    },
  };
}

export function applyPersonChange(people: PersonDto[], incoming: PersonDto): PersonDto[] {
  const prev = people.find((p) => p.id === incoming.id);
  if (prev === undefined) {
    return byPersonName(
      upsert(people, { ...incoming, isMine: incoming.isMine && !people.some((p) => p.isMine) }),
    );
  }
  // Spread is exactly the rule wanted for the organiser-only facts: the
  // server *omits* those keys from anything it broadcasts and includes them
  // in the reply to an organiser, so a key that is present is one this
  // reader is entitled to and is newer than what they hold, and a key that
  // is absent leaves what they already had untouched. Pinning them to `prev`
  // instead — which this did at first — threw away the role the organiser
  // had just set, and the select snapped back a moment after they used it.
  //
  // `isMine` cannot work that way, because it is always present and is
  // always about the requester. A row's owner does not change under someone
  // who is watching it; the one thing that would change it, claiming a
  // profile at the login page, arrives as a fresh page rather than as a frame.
  return byPersonName(upsert(people, { ...prev, ...incoming, isMine: prev.isMine }));
}

const byPersonName = (people: PersonDto[]): PersonDto[] =>
  people.slice().sort((a, b) => a.name.localeCompare(b.name));

const bumpCount = (counts: Record<number, number>, sessionId: number, by: number) => ({
  ...counts,
  [sessionId]: Math.max(0, (counts[sessionId] ?? 0) + by),
});

/** Apply one SSE change to the in-memory bundle. Every case is keyed by id, so
 *  replaying the same event twice is harmless. */
function applyChange(state: State, change: ChangeEvent): State {
  // Before the bundle guard: a ping says nothing about the schedule, so it
  // has nothing to merge and no reason to wait for a bundle.
  if (change.type === 'notification.ping') {
    return { ...state, notificationPing: state.notificationPing + 1 };
  }
  const bundle = state.bundle;
  if (!bundle) return state;
  const isAdmin = bundle.role === 'admin';

  switch (change.type) {
    case 'session.created':
    case 'session.updated': {
      const session = change.entity as SessionDto;
      return { ...state, bundle: { ...bundle, sessions: upsert(bundle.sessions, session) } };
    }
    case 'session.deleted': {
      const { id } = change.entity as { id: number };
      const { [id]: _dropped, ...contributions } = state.contributions;
      return {
        ...state,
        contributions,
        bundle: { ...bundle, sessions: bundle.sessions.filter((s) => s.id !== id) },
      };
    }
    case 'contribution.created': {
      const item = change.entity as ContributionDto;
      const loaded = state.contributions[item.sessionId];
      return {
        ...state,
        contributions: loaded
          ? { ...state.contributions, [item.sessionId]: upsert(loaded, item) }
          : state.contributions,
        bundle: {
          ...bundle,
          contributionCounts: bumpCount(bundle.contributionCounts, item.sessionId, 1),
        },
      };
    }
    case 'contribution.deleted': {
      const { id, sessionId } = change.entity as { id: number; sessionId: number };
      const loaded = state.contributions[sessionId];
      return {
        ...state,
        contributions: loaded
          ? { ...state.contributions, [sessionId]: loaded.filter((c) => c.id !== id) }
          : state.contributions,
        bundle: {
          ...bundle,
          contributionCounts: bumpCount(bundle.contributionCounts, sessionId, -1),
        },
      };
    }
    case 'contribution.hidden': {
      const item = change.entity as ContributionDto;
      const loaded = state.contributions[item.sessionId];
      if (!loaded) return state;
      // Non-admins lose sight of a hidden contribution entirely.
      const next =
        item.hidden && !isAdmin ? loaded.filter((c) => c.id !== item.id) : upsert(loaded, item);
      return {
        ...state,
        contributions: { ...state.contributions, [item.sessionId]: next },
        bundle: {
          ...bundle,
          contributionCounts: isAdmin
            ? bundle.contributionCounts
            : bumpCount(bundle.contributionCounts, item.sessionId, item.hidden ? -1 : 1),
        },
      };
    }
    case 'room.created':
    case 'room.updated':
      return {
        ...state,
        bundle: {
          ...bundle,
          rooms: byRoomOrder(upsert(bundle.rooms, change.entity as RoomDto)),
        },
      };
    case 'room.deleted': {
      const { id } = change.entity as { id: number };
      return { ...state, bundle: { ...bundle, rooms: bundle.rooms.filter((r) => r.id !== id) } };
    }
    case 'tag.created':
    case 'tag.updated':
      return {
        ...state,
        bundle: { ...bundle, tags: byTagName(upsert(bundle.tags, change.entity as TagDto)) },
      };
    case 'tag.deleted': {
      const { id } = change.entity as { id: number };
      return {
        ...state,
        bundle: {
          ...bundle,
          tags: bundle.tags.filter((t) => t.id !== id),
          sessions: bundle.sessions.map((s) =>
            s.tagIds.includes(id) ? { ...s, tagIds: s.tagIds.filter((t) => t !== id) } : s,
          ),
        },
      };
    }
    case 'format.created':
    case 'format.updated':
      // Appended in the order the organiser made them, not sorted: the running
      // order is the point, and the server hands them back in it.
      return {
        ...state,
        bundle: { ...bundle, formats: upsert(bundle.formats, change.entity as FormatDto) },
      };
    case 'format.deleted': {
      const { id } = change.entity as { id: number };
      return {
        ...state,
        bundle: {
          ...bundle,
          formats: bundle.formats.filter((f) => f.id !== id),
          // The server clears the column; the open tabs have to agree, or a
          // session keeps showing a badge for a format that is gone.
          sessions: bundle.sessions.map((s) => (s.formatId === id ? { ...s, formatId: null } : s)),
        },
      };
    }
    case 'track.created':
    case 'track.updated':
      return {
        ...state,
        bundle: {
          ...bundle,
          tracks: byTrackOrder(upsert(bundle.tracks, change.entity as TrackDto)),
        },
      };
    case 'track.deleted': {
      const { id } = change.entity as { id: number };
      // The server clears the track from its sessions in the same write, so
      // the bundle has to do the same or a column lingers with nothing in it.
      return {
        ...state,
        bundle: {
          ...bundle,
          tracks: bundle.tracks.filter((t) => t.id !== id),
          sessions: bundle.sessions.map((s) => (s.trackId === id ? { ...s, trackId: null } : s)),
        },
      };
    }
    case 'break.created':
    case 'break.updated':
      return {
        ...state,
        bundle: {
          ...bundle,
          breaks: byBreakTime(upsert(bundle.breaks, change.entity as BreakDto)),
        },
      };
    case 'break.deleted': {
      const { id } = change.entity as { id: number };
      return { ...state, bundle: { ...bundle, breaks: bundle.breaks.filter((b) => b.id !== id) } };
    }
    case 'person.created':
    case 'person.updated':
      return {
        ...state,
        bundle: { ...bundle, people: applyPersonChange(bundle.people, change.entity as PersonDto) },
      };
    case 'person.deleted': {
      const { id } = change.entity as { id: number };
      return {
        ...state,
        bundle: {
          ...bundle,
          people: bundle.people.filter((p) => p.id !== id),
          // The server takes the person off every bill; mirror that so a stale
          // name never lingers on the grid. The rest of the credits stay —
          // one speaker leaving a panel does not un-bill the others.
          sessions: bundle.sessions.map((s) =>
            s.speakers.some((p) => p.id === id)
              ? { ...s, speakers: s.speakers.filter((p) => p.id !== id) }
              : s,
          ),
        },
      };
    }
    case 'event.updated':
      return { ...state, bundle: { ...bundle, event: change.entity as EventDto } };
    case 'permissions.updated':
      return {
        ...state,
        bundle: { ...bundle, permissions: change.entity as BundleDto['permissions'] },
      };
    case 'role.updated':
      // Sent only to the person concerned (`Broker.publishTo`). Everything the
      // page login pages re-derives from `bundle.role`, so this is the whole change.
      return { ...state, bundle: { ...bundle, role: (change.entity as { role: Role }).role } };
    default:
      return state;
  }
}

function reducer(state: State, action: Action): State {
  switch (action.kind) {
    case 'loading':
      return { ...state, status: state.bundle ? state.status : 'loading', error: null };
    case 'loaded':
      return { ...state, status: 'ready', bundle: action.bundle, error: null };
    case 'login page':
      return { ...state, status: 'login page', bundle: null, error: null };
    case 'error':
      return { ...state, status: state.bundle ? 'ready' : 'error', error: action.message };
    case 'connected':
      return { ...state, connected: action.connected };
    case 'contributions':
      return {
        ...state,
        contributions: { ...state.contributions, [action.sessionId]: action.items },
      };
    // Stars are private, so there is no server change event — local state is the
    // source of truth and callers flip it optimistically.
    case 'setStarred': {
      if (!state.bundle) return state;
      const bundle = applyStar(state.bundle, action.sessionId, action.starred);
      return bundle === state.bundle ? state : { ...state, bundle };
    }
    case 'change':
      return applyChange(state, action.change);
    default:
      return state;
  }
}

export interface EventData extends State {
  reload: () => Promise<void>;
  loadContributions: (sessionId: number) => Promise<void>;
  apply: (change: ChangeEvent) => void;
  /** Optimistically set a session's starred state in local bundle state. */
  setStarred: (sessionId: number, starred: boolean) => void;
}

/**
 * Loads an event's bundle and keeps it fresh from the SSE stream (SPEC §6).
 *
 * A reconnect used to refetch the whole bundle. It was the simple call and the
 * wrong one at this scale: the stream retries three seconds after a drop, so a
 * room on venue wifi turned one bad access point into a bundle build per device
 * per reconnect. The server keeps a short ring of recent frames per event and
 * the browser sends back the last id it saw, so a reconnect is now answered
 * with the two or three frames that were missed. The refetch is what happens
 * when that is not possible — the `resync` frame below.
 */
export function useEventData(slug: string): EventData {
  const [state, dispatch] = useReducer(reducer, initial);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  /**
   * Put the event's current slug in the address bar.
   *
   * An event can be renamed, and every slug it ever had goes on answering — so
   * arriving on an old link works, and this is what quietly moves the URL on
   * afterwards. It covers the other direction too: an organiser renaming the
   * event from Manage Event is standing on a page whose URL just became an old
   * one, and the `event.updated` broadcast lands here the same way, so their
   * tab and everyone else's follow without a reload.
   *
   * `replace`, not push: the old address is not a place anyone should be able
   * to press Back into.
   *
   * The hash is deliberately dropped rather than carried across. It is where an
   * invite link keeps its password, and `takeInvite` strips it with a raw
   * `history.replaceState` the router never sees — so carrying `location.hash`
   * here would put a password the login page had already scrubbed back into the URL.
   * Nothing else uses the fragment.
   */
  // The pages inside an event call this hook, so this is where the page
  // takes the event's design, and gives it back on the way out.
  useEventDesign(slug, state.bundle?.event);

  const canonicalSlug = state.bundle?.event.slug;
  useEffect(() => {
    if (!canonicalSlug || canonicalSlug === slug) return;
    const from = `/e/${encodeURIComponent(slug)}`;
    if (!pathname.startsWith(from)) return;
    const to = `/e/${encodeURIComponent(canonicalSlug)}${pathname.slice(from.length)}`;
    navigate(`${to}${search}`, { replace: true });
  }, [canonicalSlug, slug, pathname, search, navigate]);

  /** The profile this viewer holds, watched so a deletion of it can be
   *  noticed without making the reducer impure. */
  const mine = useRef<number | null>(null);
  mine.current = state.bundle?.people.find((p) => p.isMine)?.id ?? null;

  const reload = useCallback(async () => {
    dispatch({ kind: 'loading' });
    try {
      dispatch({ kind: 'loaded', bundle: await api.bundle(slug) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) dispatch({ kind: 'login page' });
      else dispatch({ kind: 'error', message: errorText(err) });
    }
  }, [slug]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (state.status !== 'ready') return;
    const source = new EventSource(`/api/e/${encodeURIComponent(slug)}/stream`);

    source.addEventListener('open', () => {
      dispatch({ kind: 'connected', connected: true });
    });
    // The server could not replay the gap — the tab was away too long, or the
    // server restarted under it — so the bundle is the only way back to the
    // truth. This is the refetch that used to happen on every reconnect.
    source.addEventListener(RESYNC_EVENT, () => {
      void reload();
    });
    source.addEventListener('change', (ev) => {
      const change = JSON.parse((ev as MessageEvent<string>).data) as ChangeEvent;
      dispatch({ kind: 'change', change });
      // Your own profile disappearing is the one frame that means more than
      // it says: an organiser approved your request to hold another one, or
      // merged you into it, and where you went is not in the frame. Nothing
      // on the wire can carry that — it is a fact about you, and the wire is
      // read by everyone — so fetch the answer instead of guessing.
      if (change.type === 'person.deleted') {
        const gone = (change.entity as { id: number }).id;
        if (mine.current === gone) void reload();
      }
    });
    source.addEventListener('error', () => {
      dispatch({ kind: 'connected', connected: false });
    });

    return () => source.close();
    // Re-subscribing on every bundle change would thrash the stream; the status
    // transition into `ready` is the only trigger that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, state.status === 'ready', reload]);

  const loadContributions = useCallback(
    async (sessionId: number) => {
      try {
        const detail = await api.session(slug, sessionId);
        dispatch({ kind: 'contributions', sessionId, items: detail.contributions });
        dispatch({ kind: 'change', change: { type: 'session.updated', entity: detail.session } });
      } catch (err) {
        dispatch({ kind: 'error', message: errorText(err) });
      }
    },
    [slug],
  );

  const apply = useCallback((change: ChangeEvent) => dispatch({ kind: 'change', change }), []);

  const setStarred = useCallback(
    (sessionId: number, starred: boolean) => dispatch({ kind: 'setStarred', sessionId, starred }),
    [],
  );

  return useMemo(
    () => ({ ...state, reload, loadContributions, apply, setStarred }),
    [state, reload, loadContributions, apply, setStarred],
  );
}
