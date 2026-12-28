import type { CSSProperties } from 'react';

import { readableInk } from '@shared/tagColors';

import { fmtMin, slotDuration } from '../lib/format';
import { isHex } from './ui';

/** The rail's width, shared with rows that carry a time but no colour, so
 *  every time in the list stands in one column. */
export const TIME_RAIL_W = 'w-16';

/**
 * When a session runs and for how long, down the leading edge of its card, on the colour of its
 * room, track or format (the event's **Session colours** setting).
 *
 * The colour is the whole fill, the same in both themes, with whichever of
 * black or white reads on it: an organiser may type any colour in.
 *
 * The fill is a layer of its own below the card's text (`-z-20`), so the now
 * line (`-z-10`) crosses it. The card has to be `relative isolate
 * overflow-hidden` and the rail its first flex child.
 */
export function TimeRail({
  startMin,
  endMin,
  color,
}: {
  startMin: number;
  endMin: number;
  color?: string;
}) {
  const known = color !== undefined && isHex(color);
  const vars = known
    ? ({ '--rail': color.trim(), '--rail-ink': readableInk(color.trim()) } as CSSProperties)
    : undefined;
  return (
    <div
      style={vars}
      className={`${TIME_RAIL_W} shrink-0 py-3 text-center tabular-nums ${
        known ? 'text-(--rail-ink)' : 'text-stone-700 dark:text-stone-200'
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 start-0 -z-20 ${TIME_RAIL_W} ${
          known ? 'bg-(--rail)' : 'bg-stone-200 dark:bg-stone-800'
        }`}
      />
      <div className="text-sm font-bold leading-5">{fmtMin(startMin)}</div>
      <span className="sr-only"> to </span>
      <div className="text-xs leading-4">{fmtMin(endMin)}</div>
      <span className="sr-only">, </span>
      <div className="mt-1 whitespace-nowrap text-[11px] leading-4 tracking-tight">
        {slotDuration(endMin - startMin)}
      </div>
    </div>
  );
}
