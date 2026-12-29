// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionDto } from '../server/src/shared/types';
import { Calendar, COL_W, PX_PER_MIN, type CalendarProps } from '../web/src/components/Calendar';
import { installBrowserShims } from './dom';

/**
 * Adding a session by drawing it on the grid. jsdom lays
 * nothing out, so every rectangle sits at 0,0 and a client coordinate is a
 * grid coordinate: x past the 48px gutter picks the column, y the minute.
 * The grid's box measures 0 wide for the same reason, which leaves every
 * column at its minimum, `COL_W`.
 */
const GUTTER = 48;
const DAY_START = 9 * 60;
const DAY_END = 18 * 60;
const ROOMS = [
  { id: 11, name: 'Hall', color: '#888888' },
  { id: 12, name: 'Loft', color: '#888888' },
];

const point = (columnIndex: number, minute: number) => ({
  clientX: GUTTER + columnIndex * COL_W + 20,
  clientY: (minute - DAY_START) * PX_PER_MIN + 1,
});

const onAdd = vi.fn();
const onOpen = vi.fn();

function mount(
  runAt: (columnId: number, startMin: number) => number = (_c, startMin) => DAY_END - startMin,
  sessions: SessionDto[] = [],
) {
  const props: CalendarProps = {
    scrollRef: createRef<HTMLDivElement>(),
    columns: ROOMS,
    columnOf: (s) => s.roomId,
    axis: 'Room',
    moveBetweenColumns: true,
    tags: [],
    showOfficialBadge: false,
    sessions,
    breaks: [],
    matchedIds: new Set(sessions.map((s) => s.id)),
    starredIds: new Set(),
    starCounts: {},
    timezone: 'UTC',
    day: '2026-06-01',
    dayStartMin: DAY_START,
    dayEndMin: DAY_END,
    nowMin: null,
    arrange: false,
    canEdit: () => false,
    onOpen,
    singleTracks: new Set<number>(),
    onMove: () => Promise.resolve(),
    add: { runAt, onAdd },
  };
  const { container } = render(
    <MemoryRouter>
      <Calendar {...props} />
    </MemoryRouter>,
  );
  return container.querySelector('[data-grid-body]') as HTMLElement;
}

// The grid measures its box with a ResizeObserver, which jsdom lacks.
beforeEach(() => installBrowserShims());
afterEach(() => {
  cleanup();
  onAdd.mockReset();
  onOpen.mockReset();
});

describe('adding a session from the grid', () => {
  const press = (body: HTMLElement, columnIndex: number, minute: number) =>
    fireEvent.pointerDown(body, { ...point(columnIndex, minute), pointerType: 'mouse', button: 0 });

  it('a pull opens the form on the room, the quarter hour and the length drawn', () => {
    const body = mount();
    press(body, 1, 10 * 60 + 7);
    fireEvent.pointerMove(window, point(1, 11 * 60 + 14));
    expect(screen.getByText('10:00–11:15')).toBeTruthy();
    fireEvent.pointerUp(window);
    expect(onAdd).toHaveBeenCalledWith(12, 10 * 60, 75);
    // The click that ends the pull is not a second request.
    fireEvent.click(body, point(1, 11 * 60 + 14));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('a click with no pull adds nothing', () => {
    const body = mount();
    press(body, 0, 10 * 60);
    fireEvent.pointerUp(window);
    fireEvent.click(body, point(0, 10 * 60));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('marks a free slot with the cursor and no outline', () => {
    const body = mount();
    fireEvent.pointerMove(body, { ...point(0, 10 * 60), pointerType: 'mouse' });
    expect(body.className).toContain('cursor-crosshair');
    expect(body.querySelector('[data-grid-add-slot]')).toBeNull();
    fireEvent.pointerLeave(body, { pointerType: 'mouse' });
    expect(body.className).not.toContain('cursor-crosshair');
  });

  it('offers nothing where the viewer may not place a session', () => {
    // Loft is closed to this viewer; Hall is taken from 14:00.
    const body = mount((columnId, startMin) =>
      columnId === 12 || startMin >= 14 * 60 ? 0 : 14 * 60 - startMin,
    );
    fireEvent.pointerMove(body, { ...point(1, 10 * 60), pointerType: 'mouse' });
    expect(body.className).not.toContain('cursor-crosshair');
    for (const [column, minute] of [
      [1, 10 * 60],
      [0, 15 * 60],
    ] as const) {
      press(body, column, minute);
      fireEvent.pointerMove(window, point(column, minute + 60));
      fireEvent.pointerUp(window);
    }
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('a pull stops where the room stops being free', () => {
    const body = mount((_c, startMin) => Math.max(0, 11 * 60 - startMin));
    press(body, 0, 10 * 60);
    fireEvent.pointerMove(window, point(0, 13 * 60));
    fireEvent.pointerUp(window);
    expect(onAdd).toHaveBeenCalledWith(11, 10 * 60, 60);
  });

  it('starts in a gap that opens off the quarter hour', () => {
    // Free from 14:10 only: 14:00 is refused, the 5-minute step is not.
    const body = mount((_c, startMin) => (startMin >= 14 * 60 + 10 ? 60 : 0));
    press(body, 0, 14 * 60 + 12);
    fireEvent.pointerMove(window, point(0, 14 * 60 + 40));
    fireEvent.pointerUp(window);
    expect(onAdd).toHaveBeenCalledWith(11, 14 * 60 + 10, 30);
  });

  it('a tap shows the slot and a second tap on it adds', () => {
    const body = mount();
    fireEvent.pointerDown(body, { ...point(0, 10 * 60), pointerType: 'touch' });
    fireEvent.click(body, point(0, 10 * 60));
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByText('Tap again to add at 10:00')).toBeTruthy();
    fireEvent.pointerDown(body, { ...point(0, 10 * 60 + 20), pointerType: 'touch' });
    fireEvent.click(body, point(0, 10 * 60 + 20));
    expect(onAdd).toHaveBeenCalledWith(11, 10 * 60, 30);
  });

  it('a tap is as long as the room left before the next session', () => {
    const body = mount((_c, startMin) => Math.max(0, 14 * 60 - startMin));
    for (let tap = 0; tap < 2; tap++) {
      fireEvent.pointerDown(body, { ...point(0, 13 * 60 + 45), pointerType: 'touch' });
      fireEvent.click(body, point(0, 13 * 60 + 45));
    }
    expect(onAdd).toHaveBeenCalledWith(11, 13 * 60 + 45, 15);
  });

  it('a click on a session opens it and adds nothing', () => {
    const session = {
      id: 1,
      title: 'Opening',
      roomId: 11,
      startsAt: '2026-06-01T10:00:00.000Z',
      endsAt: '2026-06-01T11:00:00.000Z',
      type: 'open',
      draft: false,
      blocksOpenBooking: false,
      speakers: [],
      tagIds: [],
    } as unknown as SessionDto;
    mount(undefined, [session]);
    fireEvent.click(screen.getByRole('button', { name: /^Opening/ }));
    expect(onOpen).toHaveBeenCalledWith(1);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
