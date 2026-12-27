import type { CSSProperties } from 'react';

import { readableInk } from '@shared/tagColors';

import { isHex } from './ui';

/** The rail's width, shared with rows that carry a time but no colour, so
 *  every time in the list stands in one column. */
export const TIME_RAIL_W = 'w-16';

/**
 * When a session runs, down the leading edge of its card, on the colour of the
 * room or track it belongs to.
 *
 * In light the colour is the fill, with whichever of black or white reads on
 * it: room colours are pale, but an organiser may type any colour in. In dark
 * a column of pale fills would outshine every title, so the colour is a wash
 * with a solid edge, dark enough for light text whatever the colour is.
 *
 * The fill is a layer of its own below the card's text (`-z-20`), so the now
 * line (`-z-10`) crosses it. The card has to be `relative isolate
 * overflow-hidden` and the rail its first flex child.
 */
export function TimeRail({ start, end, color }: { start: string; end: string; color?: string }) {
  const known = color !== undefined && isHex(color);
  const vars = known
    ? ({ '--rail': color.trim(), '--rail-ink': readableInk(color.trim()) } as CSSProperties)
    : undefined;
  return (
    <div
      style={vars}
      className={`${TIME_RAIL_W} shrink-0 py-3 text-center tabular-nums ${
        known ? 'text-(--rail-ink) dark:text-stone-100' : 'text-stone-700 dark:text-stone-200'
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 start-0 -z-20 ${TIME_RAIL_W} border-s-4 ${
          known
            ? 'border-(--rail) bg-(--rail) dark:bg-[color-mix(in_srgb,var(--rail)_22%,transparent)]'
            : 'border-stone-200 bg-stone-200 dark:border-stone-600 dark:bg-stone-800'
        }`}
      />
      <div className="text-sm font-bold leading-5">{start}</div>
      <span className="sr-only"> to </span>
      <div className="text-xs leading-4">{end}</div>
    </div>
  );
}
