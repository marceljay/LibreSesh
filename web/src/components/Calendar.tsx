import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import type { BreakDto, SessionDto, TagDto } from '@shared/types';
import { dayFullLabel, fmtMin, place, speakerLine } from '../lib/format';
import { laneLayout } from '../lib/laneLayout';
import { InfoIcon } from './icons';
import { StarTally } from './StarTally';
import { popoverPanelClass, usePopover } from './Popover';

export const PX_PER_MIN = 1.6;
/** The narrowest a column gets. Below this a title is three words and a time,
 *  so an event with more rooms than fit scrolls sideways instead. */
export const COL_W = 176;
/** The widest a column gets. Past this a one-room day is a single block the
 *  width of the screen; the grid's box stops growing instead. */
const MAX_COL_W = 320;
const GUTTER_W = 48;
const SNAP = 5;
/** Hold this long before a touch drag starts, so the page can still scroll. */
const TOUCH_HOLD_MS = 250;
const RESIZE_HANDLE_PX = 12;
/** A block stops this far short of its own end time, so two back-to-back
 *  sessions read as two blocks rather than one tall one. Anything drawn *over*
 *  the same hours has to stop short by the same amount or it shows below the
 *  block as a sliver of itself — which is what the hold band was doing. */
const BLOCK_GAP_PX = 3;

/** The step an empty slot is offered on. Coarser than `SNAP`: a pointer aims
 *  at a quarter hour, and the form still takes any 5-minute start. */
const ADD_SNAP = 15;
/** The length a slot opens at, before the pull or on a tap, room permitting. */
const ADD_DEFAULT_MIN = 30;
const snap = (m: number): number => Math.round(m / SNAP) * SNAP;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * Ids of sessions that share a room and a time span with another session.
 * The server permits admins to double-book, so the calendar flags the clash
 * rather than preventing it. Back-to-back sessions do not count.
 */
export function overlappingIds(
  items: { session: SessionDto; startMin: number; endMin: number }[],
): Set<number> {
  const byRoom = new Map<number, typeof items>();
  for (const item of items) {
    const list = byRoom.get(item.session.roomId);
    if (list) list.push(item);
    else byRoom.set(item.session.roomId, [item]);
  }
  const out = new Set<number>();
  for (const list of byRoom.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        if (a.startMin < b.endMin && b.startMin < a.endMin) {
          out.add(a.session.id);
          out.add(b.session.id);
        }
      }
    }
  }
  return out;
}

/**
 * Ids of sessions that share a time span with another on a track that takes
 * one session at a time. Only an organiser can place such a pair, or have left
 * it there by turning the switch off, so the grid says so, as it does for a
 * room.
 */
export function trackClashIds(
  items: { session: SessionDto; startMin: number; endMin: number }[],
  singleTracks: ReadonlySet<number>,
): Set<number> {
  const out = new Set<number>();
  items.forEach((a, i) => {
    const { trackId } = a.session;
    if (trackId === null || !singleTracks.has(trackId)) return;
    for (const b of items.slice(i + 1)) {
      if (b.session.trackId !== trackId) continue;
      if (a.startMin < b.endMin && b.startMin < a.endMin) {
        out.add(a.session.id);
        out.add(b.session.id);
      }
    }
  });
  return out;
}

/**
 * Sessions running against one that holds the floor.
 *
 * The server refuses these to attendees outright, so what reaches here was
 * placed by an organiser or a speaker, who are allowed to — or was booked
 * before the hold was put on. Either way it is worth saying out loud on the
 * grid: someone reading the schedule needs to know the plenary is not the only
 * thing in that hour, and the organiser needs to see what they created.
 *
 * A holding session never competes with itself, or with another hold.
 */
export function competingIds(
  items: { session: SessionDto; startMin: number; endMin: number }[],
): Set<number> {
  const holds = items.filter((i) => i.session.blocksOpenBooking);
  const out = new Set<number>();
  if (holds.length === 0) return out;
  for (const item of items) {
    if (item.session.blocksOpenBooking) continue;
    for (const hold of holds) {
      if (item.startMin < hold.endMin && hold.startMin < item.endMin) {
        out.add(item.session.id);
        break;
      }
    }
  }
  return out;
}

/**
 * Pairs of sessions that overlap in time, room ignored — the signal that a
 * person cannot attend both. Strict overlap, so back-to-back is fine. Separate
 * from `overlappingIds`, which is a per-room double-booking check.
 */
export function timeClashPairs(
  items: { session: SessionDto; startMin: number; endMin: number; date: string }[],
): [SessionDto, SessionDto][] {
  const sorted = items
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.startMin - b.startMin));
  const out: [SessionDto, SessionDto][] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      if (a.date !== b.date || b.startMin >= a.endMin) break;
      if (a.startMin < b.endMin && b.startMin < a.endMin) out.push([a.session, b.session]);
    }
  }
  return out;
}

/**
 * Where a dragged block is drawn, in absolute grid coordinates rather than as
 * an offset from the session's own row.
 *
 * Absolute is what makes the drop stable. The server echoes our own PATCH back
 * down the SSE stream and writes that frame *before* the response, so the
 * session row normally reaches us first, already carrying its new time and
 * room. An offset would then be added on top of the value it was meant to
 * produce — the block would leap twice as far as the drag, and only snap into
 * place once the response cleared the hold. Absolute coordinates make the echo
 * a no-op: the block is already drawn exactly where the echo says it is.
 */
export interface DragTarget {
  id: number;
  mode: 'move' | 'resize';
  startMin: number;
  durMin: number;
  columnIndex: number;
  /** Dropped, and the PATCH has not come back yet. The block stays where it
   *  was dropped until it does. */
  pending?: boolean;
}

/**
 * Where to draw a block: its own row, or — while it is dragged or held after a
 * drop — the drag target, which wins outright and is never combined with the
 * row. `columnIndex` is clamped here because a row can name a column the grid
 * is not showing.
 */
export function drawnAt(
  row: { startMin: number; durMin: number; columnIndex: number },
  target: DragTarget | null,
  columnCount: number,
): { startMin: number; durMin: number; columnIndex: number } {
  const at = target ?? row;
  return {
    startMin: at.startMin,
    durMin: at.durMin,
    columnIndex: clamp(at.columnIndex, 0, Math.max(0, columnCount - 1)),
  };
}

/**
 * What the grid lays out along its horizontal axis. Rooms by default; tracks
 * when the event has them and the organiser or reader switches. Everything
 * below is column-agnostic — only `axis` and the card's subtitle name it.
 */
export interface CalendarColumn {
  id: number;
  name: string;
  color: string;
  /** Where the name goes when pressed — the room's or the track's own page,
   *  every day of it as a list. The card itself is not the link, because the ⓘ lives inside it. */
  href?: string;
  /** Everything the card does not say. Present only when there is something to
   *  say; the info button appears with it and is absent without it. The card
   *  is a name and nothing else, for rooms and tracks alike: a track's session
   *  count and hours used to sit under the name as a second line, and the
   *  card was the busiest 176px on the schedule for it. */
  info?: ReactNode;
}

/**
 * A column's header card, and the panel behind its info button.
 *
 * The card is 176px wide, so anything on it has to survive truncation at that
 * width. That is a hard enough budget that a room spends all of it on the
 * name: its seats, its booking permission and its directions are all behind
 * the ⓘ, together, rather than split between a clipped second line and a
 * panel. A track keeps a `detail` line because what it says there changes with
 * the day on screen — how many sessions are on it, the hours it is keeping —
 * and a reader comparing days needs that visible without a hover.
 *
 * Whatever is on the card is not repeated in the panel: a panel that says
 * again what is already on screen is noise twice. The button appears only when
 * a column has something more to give, so its presence is itself the signal
 * that there is more.
 *
 * Three input models, one panel. A real mouse opens it on hover, the keyboard
 * opens it on focus, and a finger opens it on tap — and the three are told
 * apart by `usePopover({ hover: true })` rather than by hand. They used to be
 * hand-rolled here, and the tap did not work: a touch browser synthesises
 * `mouseenter` before the `click`, so the enter opened the panel and the
 * click's toggle shut it again in the same gesture. Everything the redesign
 * moved behind this button — a room's seats, whether attendees may book it,
 * the organiser's directions, a track's description and hours — was therefore
 * unreachable on a phone, which is where somebody standing in a corridor
 * actually reads the schedule.
 */
function ColumnCard({ column, width }: { column: CalendarColumn; width: number }) {
  const [open, setOpen] = useState(false);
  const hasInfo = column.info != null;
  const { refs, floatingStyles, getReferenceProps, getFloatingProps } = usePopover({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    // Describes the card it hangs off; `useRole` wires the `aria-describedby`
    // that the hand-rolled panel spelled out.
    role: 'tooltip',
    hover: true,
  });

  return (
    <div className="shrink-0 px-1" style={{ width }}>
      <div
        // The panel is positioned against the *card*, not the ⓘ inside it, so
        // it stays flush with the card's edge rather than starting at the icon
        // — and against this box rather than the flex item around it, which
        // stretches to the tallest card in the row and once dropped the panel
        // a card's height below the one it belongs to. The interactions stay
        // on the button; only the geometry comes from here.
        ref={refs.setPositionReference}
        // With an `href` the whole card is the link, not just the name: the
        // anchor is the name's text, and its `after` pseudo-element is
        // stretched over the card, so a press anywhere on it goes where the
        // name goes and the card lifts under the pointer. The ⓘ sits above
        // that layer so it still opens its own panel. Nesting a button inside
        // the anchor would be the obvious markup and is not allowed.
        className={`relative rounded-lg border border-stone-200/80 px-3 py-2 dark:border-stone-700 ${
          column.href
            ? 'transition-[box-shadow,filter] hover:shadow-md hover:brightness-95 has-[a:focus-visible]:outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-1 has-[a:focus-visible]:outline-stone-500'
            : ''
        }`}
        // The palette is already washed out; 'cc'/'22' keep it that way
        // in light and dark without maintaining two palettes.
        style={{ background: `${column.color}cc`, borderColor: column.color }}
      >
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1 truncate text-xs font-semibold text-stone-900">
            {column.href ? (
              <Link
                to={column.href}
                title={`Open ${column.name}`}
                className="outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
              >
                {column.name}
              </Link>
            ) : (
              column.name
            )}
          </div>
          {hasInfo && (
            <button
              ref={refs.setReference}
              type="button"
              aria-label={`About ${column.name}`}
              aria-expanded={open}
              className="relative z-10 -m-1 shrink-0 rounded-full p-1 text-stone-900/65 transition-colors hover:text-stone-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-stone-500"
              // The tap, and only the tap: hover, focus and every way of
              // dismissing this belong to `usePopover`.
              {...getReferenceProps({ onClick: () => setOpen((v) => !v) })}
            >
              <InfoIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      {hasInfo && open && (
        // Positioned rather than placed. It used to be `absolute` inside the
        // card and right-aligned by hand on the last column, because a
        // left-aligned panel there hung off the end of the grid and was
        // clipped by the scroller; `usePopover` is `position: fixed` with
        // `shift`, so it slides itself back inside the viewport instead and
        // the card no longer has to know which column it is.
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          {...getFloatingProps()}
          className={`${popoverPanelClass} w-60 p-3 text-xs leading-relaxed text-stone-600 dark:text-stone-300`}
        >
          {column.info}
        </div>
      )}
    </div>
  );
}

export interface CalendarProps {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  columns: CalendarColumn[];
  /** Which column a session belongs in. */
  columnOf: (session: SessionDto) => number;
  /** Label above the gutter — "Room" or "Track". */
  axis: string;
  /**
   * Whether dragging sideways changes a session's column. True for rooms,
   * where the column *is* the room and `onMove` can carry it. False for
   * tracks: reassigning a strand is not a scheduling move, and `onMove`
   * speaks in room ids.
   */
  moveBetweenColumns: boolean;
  /** Small line under the title — the room, when rooms are not the columns. */
  subtitleOf?: (session: SessionDto) => string;
  tags: TagDto[];
  /** Mark the official programme on the block. Off unless the organiser has
   *  turned it on: on an event where everything is official the badge says
   *  nothing, and on an unconference it is noise. */
  showOfficialBadge: boolean;
  sessions: SessionDto[];
  /** Lunch and friends. Drawn behind the grid, and only ever drawn: a break
   *  belongs to the event, not to a column, and nothing opens it. */
  breaks: BreakDto[];
  /** Sessions filtered out are dimmed rather than removed (SPEC §7.3). */
  matchedIds: Set<number>;
  /** Sessions on the current identity's personal agenda. */
  starredIds: Set<number>;
  /** sessionId -> how many people starred it, across everyone. */
  starCounts: Record<number, number>;
  /** Star or unstar from the block itself. Given, the corner tally is a
   *  button rather than a read-out — so the grid no longer sends you into the
   *  sheet for the one thing an attendee does most. */
  onToggleStar?: (session: SessionDto) => void;
  /** The session whose sheet is open, drawn with a ring so the grid says
   *  which block the panel beside it belongs to. */
  activeId?: number;
  timezone: string;
  day: string;
  /** The day after this one, for the button under the grid. Absent on the last
   *  day, which has nothing after it. */
  nextDay?: { date: string; label: string };
  /** Go to another day. Given together with `nextDay`, the grid offers the way
   *  out of this one at the bottom, as the list does at the end of its rows. */
  onGoToDay?: (date: string) => void;
  dayStartMin: number;
  dayEndMin: number;
  nowMin: number | null;
  arrange: boolean;
  canEdit: (session: SessionDto) => boolean;
  onOpen: (id: number) => void;
  /** Tracks that take one session at a time, so the grid can flag a pair. */
  singleTracks: ReadonlySet<number>;
  /** Resolves when the move has been saved (or rejected) — the block is held
   *  at the drop position until then. `Promise<void>`, not `void | Promise`:
   *  a caller that wrapped its handler in `void …` satisfied the looser type
   *  and released the hold on the next microtask, so every drop flashed back
   *  to its old slot for a whole round trip. The type is what stops that
   *  coming back. */
  onMove: (session: SessionDto, startMin: number, durMin: number, roomId: number) => Promise<void>;
  /**
   * Adding a session by drawing it on the grid: press on an empty slot and
   * pull down to its length. A touch screen taps the slot, then taps it again
   * — there a press that moves is a scroll. Absent wherever that is not
   * on offer: a viewer who may not add, an archived event, or columns that are
   * not rooms — a slot is a room and a time, and a track column names neither.
   */
  add?: {
    /** Minutes a new session may run from `startMin` in this column, or 0
     *  when this viewer may not place one there. Asked per slot, so a room
     *  closed to booking or a taken time never offers itself. */
    runAt: (columnId: number, startMin: number) => number;
    /** Open the session form on this slot. */
    onAdd: (columnId: number, startMin: number, durMin: number) => void;
    /** The slot the open session form was begun on. Outlined for as long as
     *  the form is open, so the grid behind it still shows what was drawn. */
    pending?: { columnId: number; startMin: number; durMin: number };
  };
}

/** The outlined slot a new session would take. */
interface AddSlot {
  /** The day it was offered on, so it cannot outlive a change of day. */
  day: string;
  columnIndex: number;
  startMin: number;
  durMin: number;
  /** Placed by a tap and waiting for the second one. */
  pinned?: boolean;
  /** Being pulled to a length with the mouse held down. */
  drawn?: boolean;
}

export function Calendar({
  scrollRef,
  columns,
  columnOf,
  axis,
  moveBetweenColumns,
  subtitleOf,
  tags,
  showOfficialBadge,
  sessions,
  breaks,
  matchedIds,
  starredIds,
  starCounts,
  onToggleStar,
  activeId,
  timezone,
  day,
  nextDay,
  onGoToDay,
  dayStartMin,
  dayEndMin,
  nowMin,
  arrange,
  canEdit,
  onOpen,
  onMove,
  singleTracks,
  add,
}: CalendarProps) {
  const [drag, setDrag] = useState<DragTarget | null>(null);
  const [addSlotState, setAddSlot] = useState<AddSlot | null>(null);
  const addSlot = addSlotState?.day === day ? addSlotState : null;
  const pendingAdd = add?.pending;
  const pendingColumnIndex = pendingAdd
    ? columns.findIndex((c) => c.id === pendingAdd.columnId)
    : -1;
  // What the last press was made with. A click does not say, and only a tap
  // adds by clicking: with a mouse, a click that drew nothing asks for nothing.
  const lastPointer = useRef('mouse');
  const drawing = useRef(false);
  // A drawn slot ends in a click on the same element; that click is not a
  // second request to add.
  const skipClick = useRef(false);
  /* The columns share the box's width between them, within the two limits
     above. Measured rather than left to CSS: every block, break and drop
     target is positioned by arithmetic on this one number, and a drag turns
     pixels back into columns with it. */
  const [colW, setColW] = useState(COL_W);
  const columnCount = columns.length;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || columnCount === 0) return;
    const measure = () => {
      const share = Math.floor((box.clientWidth - GUTTER_W) / columnCount);
      setColW(Math.min(MAX_COL_W, Math.max(COL_W, share)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [scrollRef, columnCount]);
  // A block whose PATCH is still in flight must not be picked up again: the
  // second request would race the first and lose on `expectedUpdatedAt`.
  const pending = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);

  const onThisDay = useMemo(
    () =>
      sessions
        .map((session) => ({ session, ...place(session, timezone) }))
        .filter((p) => p.date === day),
    [sessions, timezone, day],
  );
  const placed = onThisDay;
  // A hold draws an amber band across every column *as well as* its own block.
  const holdBands = useMemo(
    () => onThisDay.filter((p) => p.session.blocksOpenBooking && !p.session.draft),
    [onThisDay],
  );
  // A draft is drawn where it would go, but it claims the slot no more than
  // the server lets it: it neither clashes, nor competes, nor holds the floor.
  const claiming = useMemo(() => placed.filter((p) => !p.session.draft), [placed]);
  // Lunch. `date === null` is the every-day case, which is most of them.
  // Clipped to the viewport rather than dropped: a break that starts before
  // the grid does still says where the morning ends.
  const breakBands = useMemo(
    () =>
      breaks
        .filter((b) => b.date === null || b.date === day)
        .map((b) => ({
          ...b,
          startMin: Math.max(b.startMin, dayStartMin),
          endMin: Math.min(b.endMin, dayEndMin),
        }))
        .filter((b) => b.endMin > b.startMin),
    [breaks, day, dayStartMin, dayEndMin],
  );
  const lanes = useMemo(() => laneLayout(placed, columnOf), [placed, columnOf]);

  const overlaps = useMemo(() => overlappingIds(claiming), [claiming]);
  const trackClashes = useMemo(
    () => trackClashIds(claiming, singleTracks),
    [claiming, singleTracks],
  );
  const competing = useMemo(() => competingIds(claiming), [claiming]);
  const tagColor = useMemo(() => new Map(tags.map((t) => [t.id, t.color])), [tags]);

  const height = (dayEndMin - dayStartMin) * PX_PER_MIN;

  /**
   * Where the day's name goes: the line directly above the first session,
   * clear of it rather than across it.
   *
   * It sat centred on an hour line, which put half of it behind whatever block
   * started there. Anchored by its `bottom` instead, it clears the block by two
   * pixels and CSS works out its own height — a constant for the line box is
   * the kind of number that goes stale the first time the type scale moves.
   *
   * The first session, not the opening hour: Next day scrolls the grid to the
   * first session, so the top of the day window is usually off screen by the
   * time anybody looks. An empty day has nothing to sit above, so it goes to
   * the top and says the day there.
   */
  const dayLabelStyle = useMemo(() => {
    const first = placed.reduce<number | null>(
      (min, p) => (min === null || p.startMin < min ? p.startMin : min),
      null,
    );
    if (first === null) return { top: 0 };
    return { bottom: height - Math.max(0, (first - dayStartMin) * PX_PER_MIN) + 2 };
  }, [placed, dayStartMin, height]);
  const showNow = nowMin !== null && nowMin >= dayStartMin && nowMin <= dayEndMin;

  const startDrag = useCallback(
    (
      event: ReactPointerEvent<HTMLDivElement>,
      session: SessionDto,
      startMin: number,
      durMin: number,
      mode: 'move' | 'resize',
    ) => {
      if (!arrange || !canEdit(session)) return;
      // Its last move is still saving; a second PATCH would race the first.
      if (pending.current === session.id) return;
      event.preventDefault();
      event.stopPropagation();

      const startX = event.clientX;
      const startY = event.clientY;
      // Read once, at pointer-down: the block's own column can change under a
      // live drag when someone else moves it, and the drag should follow the
      // pointer from where it was picked up, not jump.
      const fromIndex = columns.findIndex((c) => c.id === columnOf(session));
      const isTouch = event.pointerType !== 'mouse';
      let armed = !isTouch;
      let moved = false;
      let deltaMin = 0;
      let deltaRoom = 0;
      let nextDur = durMin;

      const arm = () => {
        armed = true;
        setDrag({ id: session.id, mode, startMin, durMin, columnIndex: fromIndex });
      };
      if (isTouch) holdTimer.current = window.setTimeout(arm, TOUCH_HOLD_MS);
      else arm();

      const onMoveEvent = (ev: PointerEvent) => {
        if (!armed) {
          // Moving before the hold completes means the user meant to scroll.
          if (Math.abs(ev.clientY - startY) > 8 || Math.abs(ev.clientX - startX) > 8) {
            if (holdTimer.current) window.clearTimeout(holdTimer.current);
            cleanup();
          }
          return;
        }
        if (Math.abs(ev.clientY - startY) > 4 || Math.abs(ev.clientX - startX) > 4) moved = true;
        if (mode === 'resize') {
          nextDur = clamp(
            snap(durMin + (ev.clientY - startY) / PX_PER_MIN),
            SNAP,
            dayEndMin - startMin,
          );
          setDrag({ id: session.id, mode, startMin, durMin: nextDur, columnIndex: fromIndex });
        } else {
          deltaMin = snap((ev.clientY - startY) / PX_PER_MIN);
          deltaRoom = moveBetweenColumns ? Math.round((ev.clientX - startX) / colW) : 0;
          setDrag({
            id: session.id,
            mode,
            startMin: startMin + deltaMin,
            durMin,
            columnIndex: fromIndex + deltaRoom,
          });
        }
      };

      const detach = () => {
        window.removeEventListener('pointermove', onMoveEvent);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', cleanup);
      };

      const cleanup = () => {
        detach();
        setDrag(null);
      };

      /**
       * Hold the block where it was dropped until the server answers. Dropping
       * the drag state here instead would repaint the block at its old
       * position for a whole round trip and then jump it forward when the
       * PATCH lands. Because the hold is absolute (see `DragTarget`), the
       * server's own echo arriving mid-hold moves nothing, and releasing the
       * hold onto an already-updated row moves nothing either. A rejected move
       * still snaps back — just at the moment we learn it failed, which is the
       * only moment that means anything.
       */
      const settle = (held: DragTarget, result: Promise<void>) => {
        setDrag(held);
        pending.current = session.id;
        void result.finally(() => {
          pending.current = null;
          setDrag((d) => (d?.id === session.id ? null : d));
        });
      };

      const onUp = () => {
        if (holdTimer.current) window.clearTimeout(holdTimer.current);
        const wasArmed = armed;
        detach();
        if (!wasArmed || !moved) {
          setDrag(null);
          onOpen(session.id);
          return;
        }
        if (mode === 'resize') {
          if (nextDur === durMin) {
            setDrag(null);
            return;
          }
          settle(
            {
              id: session.id,
              mode,
              startMin,
              durMin: nextDur,
              columnIndex: fromIndex,
              pending: true,
            },
            onMove(session, startMin, nextDur, session.roomId),
          );
          return;
        }
        // Clamp before holding, so the block waits exactly where it will land
        // rather than where the pointer happened to be.
        const newStart = clamp(startMin + deltaMin, dayStartMin, dayEndMin - durMin);
        const toIndex = clamp(fromIndex + deltaRoom, 0, columns.length - 1);
        // Safe because deltaRoom is pinned to 0 unless the columns are rooms,
        // and then a column id *is* a room id.
        const roomId = moveBetweenColumns
          ? (columns[toIndex]?.id ?? session.roomId)
          : session.roomId;
        if (newStart === startMin && roomId === session.roomId) {
          setDrag(null);
          return;
        }
        settle(
          { id: session.id, mode, startMin: newStart, durMin, columnIndex: toIndex, pending: true },
          onMove(session, newStart, durMin, roomId),
        );
      };

      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', cleanup);
    },
    [
      arrange,
      canEdit,
      columnOf,
      columns,
      colW,
      dayEndMin,
      dayStartMin,
      moveBetweenColumns,
      onMove,
      onOpen,
    ],
  );

  /**
   * The slot under a point of the grid body, if this viewer may add there.
   * Tried on the quarter hour first, then on the 5-minute step the pointer is
   * actually over: a gap that opens at 14:10 has no free quarter hour under
   * its first five minutes, and is still bookable.
   */
  const slotAt = (
    body: HTMLElement,
    clientX: number,
    clientY: number,
  ): { columnIndex: number; columnId: number; startMin: number; run: number } | null => {
    if (!add) return null;
    const rect = body.getBoundingClientRect();
    const columnIndex = Math.floor((clientX - rect.left - GUTTER_W) / colW);
    const column = columns[columnIndex];
    if (!column) return null;
    const minute = dayStartMin + (clientY - rect.top) / PX_PER_MIN;
    if (minute < dayStartMin || minute >= dayEndMin) return null;
    for (const step of [ADD_SNAP, SNAP]) {
      const startMin = Math.max(dayStartMin, Math.floor(minute / step) * step);
      const run = add.runAt(column.id, startMin);
      if (run > 0) return { columnIndex, columnId: column.id, startMin, run };
    }
    return null;
  };

  // Everything drawn behind the blocks ignores the pointer, so an event whose
  // target is the grid body itself is an event on empty space.
  const onBodyPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!add || drawing.current || event.pointerType !== 'mouse') return;
    const slot =
      event.target === event.currentTarget
        ? slotAt(event.currentTarget, event.clientX, event.clientY)
        : null;
    const durMin = slot ? Math.min(ADD_DEFAULT_MIN, slot.run) : 0;
    setAddSlot((prev) => {
      if (!slot) return null;
      if (
        prev &&
        prev.day === day &&
        prev.columnIndex === slot.columnIndex &&
        prev.startMin === slot.startMin &&
        prev.durMin === durMin
      ) {
        return prev;
      }
      return { day, columnIndex: slot.columnIndex, startMin: slot.startMin, durMin };
    });
  };

  const onBodyPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drawing.current || event.pointerType !== 'mouse') return;
    setAddSlot(null);
  };

  const onBodyPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    lastPointer.current = event.pointerType;
    if (!add) return;
    // Mouse only. On a touch screen a press that moves is a scroll, and the
    // tap-then-tap below is the way in.
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if (event.target !== event.currentTarget) return;
    const body = event.currentTarget;
    const slot = slotAt(body, event.clientX, event.clientY);
    if (!slot) return;
    // Otherwise the drag selects the hour labels as text.
    event.preventDefault();

    const startY = event.clientY;
    let durMin = Math.min(ADD_DEFAULT_MIN, slot.run);
    let moved = false;
    drawing.current = true;

    const onMoveEvent = (ev: PointerEvent) => {
      if (Math.abs(ev.clientY - startY) > 4) moved = true;
      if (!moved) return;
      // Measured again on every move: the grid can scroll under a held press.
      const endMin = dayStartMin + (ev.clientY - body.getBoundingClientRect().top) / PX_PER_MIN;
      durMin = clamp(snap(endMin - slot.startMin), SNAP, slot.run);
      setAddSlot({
        day,
        columnIndex: slot.columnIndex,
        startMin: slot.startMin,
        durMin,
        drawn: true,
      });
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMoveEvent);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', finish);
      drawing.current = false;
    };
    const onUp = () => {
      finish();
      // Not moved: a click, which with a mouse asks for nothing.
      if (!moved) return;
      skipClick.current = true;
      window.setTimeout(() => {
        skipClick.current = false;
      }, 0);
      setAddSlot(null);
      add.onAdd(slot.columnId, slot.startMin, durMin);
    };
    window.addEventListener('pointermove', onMoveEvent);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', finish);
  };

  const onBodyClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!add || skipClick.current) return;
    if (event.target !== event.currentTarget) return;
    const slot = slotAt(event.currentTarget, event.clientX, event.clientY);
    if (!slot) {
      setAddSlot(null);
      return;
    }
    // A session is drawn with a mouse; a click with no pull adds nothing.
    if (lastPointer.current === 'mouse') return;
    // A finger has no hover, and a stray tap while scrolling must not open a
    // form. The first tap shows the slot; a tap on that slot adds it.
    if (
      addSlot?.pinned &&
      addSlot.columnIndex === slot.columnIndex &&
      slot.startMin >= addSlot.startMin &&
      slot.startMin < addSlot.startMin + addSlot.durMin
    ) {
      setAddSlot(null);
      add.onAdd(slot.columnId, addSlot.startMin, addSlot.durMin);
      return;
    }
    setAddSlot({
      day,
      columnIndex: slot.columnIndex,
      startMin: slot.startMin,
      durMin: Math.min(ADD_DEFAULT_MIN, slot.run),
      pinned: true,
    });
  };

  const hourCount = Math.floor((dayEndMin - dayStartMin) / 60) + 1;
  const halfHourCount = Math.ceil((dayEndMin - dayStartMin) / 30);

  return (
    /* The height comes from the shell around it, not from a guess at what the
       header costs: the page does not scroll, this box does, and that is what
       keeps the sticky room cards below on screen all day. */
    <div
      ref={scrollRef}
      /* `no-scrollbar`: the grid scrolls both ways, and on the platforms that
         draw a permanent bar the horizontal one sat across the bottom of the
         day for the whole time you were reading it. The room cards and the
         time gutter say which way the grid goes; the bars only said it again,
         in the space the day was using. Both go — CSS hides scrollbars per
         box, not per axis. */
      className="no-scrollbar h-full overflow-auto border-t border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 sm:rounded-xl sm:border"
      /* Past the widest the columns go, the box stops with them rather than
         carrying on as an empty panel to the right of the last room. The 2 is
         its own side borders. */
      style={{ maxWidth: GUTTER_W + columns.length * MAX_COL_W + 2 }}
    >
      <div className="relative" style={{ width: GUTTER_W + columns.length * colW }}>
        {/*
          Each room is a detached card, not a table header cell: a row of
          bordered cells sitting flush on a time grid reads as one table, and
          then as weekdays. The cards keep the column width so they still line
          up with the grid, but the gaps between them and the painted gap below
          say "these are labels for the columns", not "this is row zero".
        */}
        <div className="sticky top-0 z-20 flex bg-white/95 pb-3 pt-1 backdrop-blur dark:bg-stone-900/95">
          <div className="shrink-0 px-1" style={{ width: GUTTER_W }}>
            {/* Same padding and border box as a card, so the label sits on the
                same line as the room names rather than floating. */}
            <div className="border border-transparent py-2 text-end text-xs leading-4">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                {axis}
              </span>
            </div>
          </div>
          {columns.map((column) => (
            <ColumnCard key={column.id} column={column} width={colW} />
          ))}
        </div>

        <div
          className={`relative flex ${addSlot ? 'cursor-crosshair' : ''}`}
          style={{ height }}
          data-grid-body=""
          onPointerMove={add ? onBodyPointerMove : undefined}
          onPointerLeave={add ? onBodyPointerLeave : undefined}
          onPointerDown={add ? onBodyPointerDown : undefined}
          onClick={add ? onBodyClick : undefined}
        >
          <div
            className="sticky start-0 z-10 shrink-0 bg-white dark:bg-stone-900"
            style={{ width: GUTTER_W }}
          >
            {Array.from({ length: hourCount }, (_, i) => (
              <div
                key={i}
                className="absolute -translate-y-1/2 pe-1 text-end text-xs text-stone-400 dark:text-stone-500"
                style={{ top: i * 60 * PX_PER_MIN, width: GUTTER_W - 4 }}
              >
                {fmtMin(dayStartMin + i * 60)}
              </div>
            ))}
            {/* The time on the now line, in the gutter with the hours rather
                than on the line's first inch, where it lay over the start of
                whichever block was on in the first column (reviewed
                2026-09-08). In here it sticks with the gutter when the grid
                scrolls sideways, and the line meets it at the gutter's edge. */}
            {showNow && (
              <span
                className="absolute end-0 -translate-y-1/2 rounded-sm bg-stone-900 px-1 py-0.5 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-900"
                style={{ top: (nowMin - dayStartMin) * PX_PER_MIN + 1 }}
              >
                {fmtMin(nowMin)}
              </span>
            )}
          </div>

          {/* The day, in the empty band above the first session rather than in
              a row of its own — it costs no height at all, which is the point.
              That band is where the grid has already been scrolled to: Next day
              lands on the first session, not on the top of the opening hour.

              Clear of the block, not across it. Centred on an hour line it had
              half of itself behind whatever started there; `dayLabelStyle`
              anchors it by its `bottom` instead, two pixels above the first
              block, and lets CSS work out its own height.

              It is here because the day picker folds away the moment you scroll
              into the day, and then nothing on screen says which day the grid
              is. A screenshot of it said nothing either.

              A sibling of the gutter rather than a child of it, and this is the
              whole reason: the gutter is `z-10` so it can slide over the grid,
              and inside it the day inherited that and painted *over* the first
              column's blocks. Out here it is an ordinary earlier sibling, so
              every block drawn after it covers it — which is the right way
              round, because the programme wins over a label. It scrolls
              sideways with the columns for the same reason; sticking it would
              drag it back across them.

              Semibold, and a stop darker than the hours: as a whisper beside
              labels of their own colour it read as a stray note rather than as
              the name of the day. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute whitespace-nowrap ps-2 text-xs font-semibold text-stone-500 dark:text-stone-400"
            style={{ ...dayLabelStyle, insetInlineStart: GUTTER_W }}
          >
            {dayFullLabel(day)}
          </div>

          {Array.from({ length: halfHourCount }, (_, i) => (
            <div
              key={i}
              className={`pointer-events-none absolute end-0 border-t ${
                i % 2
                  ? 'border-stone-100 dark:border-stone-800'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
              style={{ top: i * 30 * PX_PER_MIN, left: GUTTER_W }}
            />
          ))}

          {columns.map((column, i) => (
            <div
              key={column.id}
              className="pointer-events-none absolute bottom-0 top-0 border-l border-stone-100 dark:border-stone-800"
              // Very low alpha: this sits under every session block, so it has
              // to identify the column without competing with it.
              style={{
                left: GUTTER_W + i * colW,
                width: colW,
                background: `${column.color}22`,
              }}
            />
          ))}

          {breakBands.map((item) => (
            <div
              key={`break-${item.id}`}
              // Decoration, not content: it is behind everything, it takes no
              // clicks, and a screen reader gets it from the day's heading
              // rather than as a thing in the grid it could act on.
              aria-hidden
              className="pointer-events-none absolute end-0 border-y border-stone-200/80 bg-stone-100/70 dark:border-stone-700/70 dark:bg-stone-800/50"
              style={{
                top: (item.startMin - dayStartMin) * PX_PER_MIN,
                height: (item.endMin - item.startMin) * PX_PER_MIN,
                left: GUTTER_W,
              }}
            >
              <span className="absolute start-2 top-0.5 text-xs font-semibold text-stone-500 dark:text-stone-400">
                {item.label}
                <span className="ms-1.5 font-normal">
                  {fmtMin(item.startMin)}–{fmtMin(item.endMin)}
                </span>
              </span>
              {/* The same again, bottom-right. On a grid more than two columns
                  wide the top-left label is off the edge of where you are
                  reading — the far side of lunch has no marker at all — so it
                  is repeated in the opposite corner. Only when the band is
                  tall enough that the two labels do not meet. */}
              {columns.length > 2 && (item.endMin - item.startMin) * PX_PER_MIN >= 44 && (
                <span className="absolute bottom-0.5 end-2 text-xs font-semibold text-stone-500 dark:text-stone-400">
                  {item.label}
                  <span className="ms-1.5 font-normal">
                    {fmtMin(item.startMin)}–{fmtMin(item.endMin)}
                  </span>
                </span>
              )}
            </div>
          ))}

          {holdBands.map(({ session, startMin, durMin }) => (
            // The hold has a block of its own in a column, so its band must not
            // take clicks: it spans every column and would swallow the ones
            // meant for the grid underneath.
            <div
              key={`band-${session.id}`}
              aria-hidden
              className="pointer-events-none absolute end-0 border-y border-amber-300/70 bg-amber-100/50 dark:border-amber-500/40 dark:bg-amber-500/10"
              style={{
                top: (startMin - dayStartMin) * PX_PER_MIN,
                // The hold's own block sits inside this band and stops
                // `BLOCK_GAP_PX` short of its end; a band drawn to the full
                // duration therefore showed 3px of amber under the block and
                // none above it, which reads as padding on one side only.
                height: Math.max(durMin * PX_PER_MIN - BLOCK_GAP_PX, 0),
                left: GUTTER_W,
              }}
            >
              {/* Centred in the band, both ways. Pinned to the top-right
                  corner the label read as a caption for whatever block it
                  happened to land on, and left every pixel of the band's
                  height below it — the band looked bottom-padded and unowned.
                  A band that spans the whole grid says "all of this", so the
                  label sits in the middle of what it is claiming. */}
              <div className="absolute inset-0 flex items-center justify-center px-2">
                <span className="max-w-full truncate text-center text-xs font-semibold text-amber-800/80 dark:text-amber-300/80">
                  {session.title} — everyone should be here
                </span>
              </div>
            </div>
          ))}

          {showNow && (
            <div
              className="pointer-events-none absolute end-0 z-10 h-0.5 bg-highlight mix-blend-multiply dark:mix-blend-screen"
              style={{ top: (nowMin - dayStartMin) * PX_PER_MIN, left: GUTTER_W }}
            />
          )}

          {/* The slot a new session would take. Drawn, never pressed: the
              press belongs to the grid body under it, which is what knows the
              slot is empty. Hidden under a hovering mouse — there the
              crosshair alone says a slot is free — and shown once it is being
              pulled, or once a tap has placed it. */}
          {addSlot && (addSlot.drawn || addSlot.pinned) && (
            <div
              aria-hidden
              data-grid-add-slot=""
              className="pointer-events-none absolute z-[5] flex items-start gap-1 overflow-hidden rounded-md border border-dashed border-stone-400 bg-white/80 px-1.5 py-0.5 text-xs font-semibold leading-4 text-stone-600 dark:border-stone-500 dark:bg-stone-900/80 dark:text-stone-300"
              style={{
                top: (addSlot.startMin - dayStartMin) * PX_PER_MIN,
                left: GUTTER_W + addSlot.columnIndex * colW + 4,
                width: colW - 10,
                height: Math.max(addSlot.durMin * PX_PER_MIN - BLOCK_GAP_PX, 18),
              }}
            >
              <span>+</span>
              <span className="truncate font-normal">
                {addSlot.pinned
                  ? `Tap again to add at ${fmtMin(addSlot.startMin)}`
                  : `${fmtMin(addSlot.startMin)}–${fmtMin(addSlot.startMin + addSlot.durMin)}`}
              </span>
            </div>
          )}

          {/* The same slot once the form has opened on it. Fainter than the
              one being pulled: it sits behind the form's backdrop and only
              has to say where the new session would go. */}
          {pendingAdd && pendingColumnIndex >= 0 && (
            <div
              aria-hidden
              data-grid-pending-slot=""
              className="pointer-events-none absolute z-[5] rounded-md border border-dashed border-stone-300 bg-white/50 dark:border-stone-600 dark:bg-stone-900/50"
              style={{
                top: (pendingAdd.startMin - dayStartMin) * PX_PER_MIN,
                left: GUTTER_W + pendingColumnIndex * colW + 4,
                width: colW - 10,
                height: Math.max(pendingAdd.durMin * PX_PER_MIN - BLOCK_GAP_PX, 18),
              }}
            />
          )}

          {placed.map(({ session, startMin, durMin, endMin }, blockIndex) => {
            const active = drag?.id === session.id ? drag : null;
            const {
              startMin: effectiveStart,
              durMin: effectiveDur,
              columnIndex: roomIndex,
            } = drawnAt(
              {
                startMin,
                durMin,
                columnIndex: columns.findIndex((c) => c.id === columnOf(session)),
              },
              active,
              columns.length,
            );
            const lane = lanes.get(session.id) ?? { lane: 0, lanes: 1 };
            const width = (colW - 8) / lane.lanes;
            const editable = arrange && canEdit(session);
            const live = nowMin !== null && nowMin >= startMin && nowMin < endMin;
            const roomClash = overlaps.has(session.id);
            const clash = roomClash || trackClashes.has(session.id);
            const competes = competing.has(session.id);
            const dimmed = !matchedIds.has(session.id);
            const highlighted = activeId === session.id;
            const starred = starredIds.has(session.id);
            const starCount = starCounts[session.id] ?? 0;

            return (
              <div
                key={session.id}
                // Anchor for the guided tour on the first block only.
                data-tour={blockIndex === 0 ? 'session-block' : undefined}
                role="button"
                tabIndex={0}
                aria-label={`${session.title}${session.draft ? ', draft' : ''}, ${fmtMin(startMin)} to ${fmtMin(endMin)}${
                  clash ? ', overlaps another session' : ''
                }${session.blocksOpenBooking ? ', everyone should be here' : ''}${
                  competes ? ', competing with an official session' : ''
                }${starred ? ', on your agenda' : ''}${
                  starCount > 0 ? `, starred by ${starCount}` : ''
                }`}
                onPointerDown={(e) => startDrag(e, session, startMin, durMin, 'move')}
                // Draggable blocks open from the drag's mouse-up (so a drag is
                // not mistaken for a tap); everything else opens on plain click.
                onClick={() => {
                  if (!editable) onOpen(session.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(session.id);
                  }
                }}
                className={`absolute overflow-hidden rounded-lg border px-2 py-1 text-start shadow-xs transition-shadow
                  ${
                    // A draft is greyed and dashed whatever its placement: the
                    // one thing to read off it is that it is not on yet.
                    session.draft
                      ? 'border-dashed border-stone-400 bg-stone-100 text-stone-600 dark:border-stone-500 dark:bg-stone-800 dark:text-stone-300'
                      : `bg-white dark:bg-stone-900 ${session.type === 'open' ? 'border-dashed border-emerald-400 dark:border-emerald-500' : 'border-stone-200 dark:border-stone-700'}`
                  }
                  ${
                    highlighted
                      ? 'z-20 shadow-lg ring-2 ring-stone-900 dark:ring-stone-100'
                      : editable
                        ? 'cursor-grab ring-1 ring-stone-300 dark:ring-stone-600'
                        : 'cursor-pointer hover:shadow-sm'
                  }
                  ${active ? 'z-30 opacity-90 shadow-lg' : ''}
                  ${active?.pending ? 'cursor-progress' : ''}
                  ${dimmed && !highlighted ? 'opacity-30' : ''}`}
                style={{
                  top: (effectiveStart - dayStartMin) * PX_PER_MIN,
                  left: GUTTER_W + roomIndex * colW + 4 + lane.lane * width,
                  width: width - 2,
                  height: Math.max(effectiveDur * PX_PER_MIN - BLOCK_GAP_PX, 22),
                  touchAction: editable ? 'none' : 'auto',
                }}
              >
                <div className="flex items-center gap-1">
                  {session.tagIds.map((id) => (
                    <span
                      key={id}
                      className="h-1 w-4 rounded-full"
                      style={{ background: tagColor.get(id) ?? '#6B7280' }}
                    />
                  ))}
                </div>
                {/* Out of the flow, for the reason the star below is: a badge
                    is a 16px chip and the tag strip it used to sit in is 4px,
                    so any badge grew that row and pushed the title and time
                    12px down the block. The clock made that visible — a
                    session going live moved its own text and fell out of line
                    with the blocks beside it, and on a short block the push
                    sent the time past the bottom edge. Overlaid, the chip
                    keeps the corner it always had and costs the block no
                    height. `bg-inherit` takes whichever background the block
                    itself is wearing — white, dark, or a draft's grey — so a
                    title long enough to reach the chip truncates under it
                    instead of running through it. */}
                {(session.draft || clash || competes || live) && (
                  <div className="absolute end-2 top-1 flex items-center gap-1 bg-inherit ps-1.5">
                    {session.draft && (
                      <span
                        title="Off the schedule: only the organisers and the people behind it can see it"
                        className="rounded-sm bg-stone-200 dark:bg-stone-700 px-1 text-xs font-bold text-stone-700 dark:text-stone-200"
                      >
                        draft
                      </span>
                    )}
                    {clash && (
                      <span
                        title={
                          roomClash
                            ? 'Overlaps another session in this room'
                            : 'Overlaps another session on this track, which takes one at a time'
                        }
                        className="rounded-sm bg-amber-100 dark:bg-amber-950/60 px-1 text-xs font-bold text-amber-800 dark:text-amber-300"
                      >
                        clash
                      </span>
                    )}
                    {competes && (
                      <span
                        title="Runs against a session everyone should be at"
                        className="rounded-sm bg-amber-100 dark:bg-amber-950/60 px-1 text-xs font-bold text-amber-800 dark:text-amber-300"
                      >
                        competing
                      </span>
                    )}
                    {live && (
                      <span className="rounded-sm bg-highlight px-1 text-xs font-bold text-stone-900">
                        now
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-0.5 truncate text-xs font-semibold leading-tight">
                  {session.title}
                </div>
                <div className="truncate text-xs text-stone-500 dark:text-stone-400">
                  {fmtMin(effectiveStart)}–{fmtMin(effectiveStart + effectiveDur)}
                  {session.speakers.length > 0 && ` · ${speakerLine(session.speakers)}`}
                </div>
                {/* Where the session is, once the columns stopped saying so. */}
                {subtitleOf && (
                  <div className="truncate text-xs text-stone-500 dark:text-stone-400">
                    {subtitleOf(session)}
                  </div>
                )}
                {/* Positive and optional. The block used to label the *other*
                    kind — "open session", which read as open to join, which
                    every session here is. Marking the programme instead says
                    something on an event that has both, and an event that does
                    not leaves this off and keeps the block quiet. */}
                {showOfficialBadge && session.type === 'official' && (
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Official
                  </span>
                )}
                {/* Out of the flow, so a star cannot push the title down a
                    line and leave two identical blocks reading differently.
                    When it can be toggled it is a button that swallows the
                    press (`StarTally` stops pointer-down), so starring a block
                    neither drags it nor opens it — the grid stops sending an
                    attendee into the sheet for the thing they do most. Without
                    a handler it is a read-out, hidden from a screen reader
                    because the block's own `aria-label` already says both
                    facts. It is drawn whenever it can be pressed, so a session
                    nobody has starred still offers the star to press. */}
                {(onToggleStar !== undefined || starred || starCount > 0) && (
                  <StarTally
                    starred={starred}
                    count={starCount}
                    onToggle={onToggleStar ? () => onToggleStar(session) : undefined}
                    sessionTitle={session.title}
                    className={`absolute bottom-0.5 end-1 rounded-sm bg-white/90 ps-1 text-xs leading-none dark:bg-stone-900/90 ${
                      onToggleStar ? '' : 'pointer-events-none'
                    }`}
                  />
                )}
                {editable && (
                  <div
                    role="presentation"
                    onPointerDown={(e) => startDrag(e, session, startMin, durMin, 'resize')}
                    className="absolute inset-x-0 bottom-0 cursor-ns-resize"
                    style={{ height: RESIZE_HANDLE_PX, touchAction: 'none' }}
                  >
                    <div className="mx-auto mb-1 h-0.5 w-6 rounded-full bg-stone-300 dark:bg-stone-600" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* The end of the day, and the way out of it — the same offer the list
            makes at the foot of its rows. In a grid "the end" is the bottom of
            the last hour, so it sits under the day and inside the grid's own
            scroller.

            Centred under the day rather than pinned to its near edge. Centred
            *on the grid*, which is the same thing as centred on screen for a
            grid that fits — and on a wider one it is under the middle of what
            you are scrolling through, which is where the eye already is.
            Pinning it with `sticky start-0` would keep it in view at every
            scroll position, but it read as a stray control tacked to the left
            margin, and this button is not worth a resize observer to centre it
            on the viewport instead. */}
        {nextDay && onGoToDay && (
          <div className="mx-auto w-[min(24rem,100%)] px-1 pb-3 pt-2">
            <button
              type="button"
              onClick={() => onGoToDay(nextDay.date)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 px-3 py-3 text-sm font-semibold text-stone-600 hover:border-stone-500 hover:text-stone-900 dark:border-stone-600 dark:text-stone-300 dark:hover:border-stone-400 dark:hover:text-stone-100"
            >
              Next day · {nextDay.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
