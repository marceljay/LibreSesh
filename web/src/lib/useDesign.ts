import { useCallback, useEffect, useLayoutEffect, useReducer } from 'react';
import { DEFAULT_DESIGN, type Design, DESIGNS, parseDesign } from '@shared/designs';
import type { EventDto } from '@shared/types';

/**
 * Which design the page is drawn in (the list is `@shared/designs`).
 *
 * The event names one, chosen by its organiser, and that is what everyone
 * sees. A person may pick another for themselves when the organiser allows it
 * (`designOverridable`, on by default): that choice lives in their browser,
 * per event, and changes nothing for anyone else. Outside an event (the
 * landing page, the events list) the page is in the standard design.
 *
 * The design is written on <html> as `data-design`, which the
 * `:root[data-design='<id>']` blocks in `index.css` key on. A design may
 * replace token values (fonts today; colours and radii are the obvious next
 * ones) but must not change the type scale (`--text-*`): those sizes are set
 * by the readability work, which holds them per display with `[data-dense]`.
 */

type DesignSource = Pick<EventDto, 'id' | 'slug' | 'design' | 'designOverridable'>;

/** Keyed by the event's id, not its slug: an event can be renamed. */
export const overrideKey = (eventId: number): string => `libresesh.design.${eventId}`;

/** Fired on `window` when this tab changes an override; the `storage` event
 *  covers the other tabs. */
const CHANGED = 'libresesh:design';

// Storage throws in private windows and with site data blocked; the app must
// still render, and a choice then does not outlast the page.
function readOverride(eventId: number): Design | null {
  try {
    const raw = localStorage.getItem(overrideKey(eventId));
    // Through `parseDesign` only when present, so a design since removed
    // falls back to the event's own rather than to the standard one.
    return raw !== null && DESIGNS.some((d) => d.id === raw) ? parseDesign(raw) : null;
  } catch {
    return null;
  }
}

function writeOverride(eventId: number, design: Design | null): void {
  try {
    if (design === null) localStorage.removeItem(overrideKey(eventId));
    else localStorage.setItem(overrideKey(eventId), design);
  } catch {
    // Nothing to persist.
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** The design a person sees: their own pick while the event allows one,
 *  otherwise the event's. A pick made before the organiser turned overriding
 *  off is ignored, not deleted, so turning it back on restores it. */
export function effectiveDesign(
  event: Pick<EventDto, 'design' | 'designOverridable'>,
  override: Design | null,
): Design {
  return event.designOverridable && override ? override : event.design;
}

/** The standard design removes the attribute rather than naming itself, so
 *  the unstyled state and the default are the same state. */
export function applyDesign(design: Design, root: HTMLElement = document.documentElement): void {
  if (design === DEFAULT_DESIGN) delete root.dataset.design;
  else root.dataset.design = design;
}

/** The person's override for an event, read from storage on every render so
 *  it is right on the first one: state filled in by an effect would draw one
 *  frame in the event's design before switching to theirs. */
function useOverride(eventId: number | undefined): Design | null {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    window.addEventListener(CHANGED, rerender);
    window.addEventListener('storage', rerender);
    return () => {
      window.removeEventListener(CHANGED, rerender);
      window.removeEventListener('storage', rerender);
    };
  }, []);
  return eventId === undefined ? null : readOverride(eventId);
}

/** The design each event was last drawn in, by the slug in the address. Every
 *  page inside an event loads the event again, and without this the page
 *  would drop to the standard design for the length of that request. */
const lastDrawn = new Map<string, Design>();

/**
 * Draws the page in the event's design for as long as the caller is mounted,
 * and returns it to the standard design when it unmounts. Called from
 * `useEventData`, which the pages inside an event use, and from the pitch
 * board, which loads the event itself.
 *
 * A layout effect, so that moving between two pages of one event (one
 * unmounts, the next mounts) settles on the same design before the browser
 * paints, with no frame in the standard one.
 */
export function useEventDesign(slug: string, event: DesignSource | undefined): void {
  const override = useOverride(event?.id);
  const design = event ? effectiveDesign(event, override) : lastDrawn.get(slug);
  useLayoutEffect(() => {
    if (design === undefined) return;
    lastDrawn.set(slug, design);
    applyDesign(design);
    return () => applyDesign(DEFAULT_DESIGN);
  }, [slug, design]);
}

export interface DesignChoice {
  /** The design this person currently sees the event in. */
  design: Design;
  /** Pick one. Picking the event's own design clears the override, so the
   *  person follows the organiser again if the event's design changes. */
  setDesign: (design: Design) => void;
}

/** A person's own choice of design for one event. Only meaningful while
 *  `event.designOverridable`; the caller hides the control otherwise. */
export function useDesignChoice(event: DesignSource): DesignChoice {
  const override = useOverride(event.id);
  const setDesign = useCallback(
    (next: Design) => writeOverride(event.id, next === event.design ? null : next),
    [event.id, event.design],
  );
  return { design: effectiveDesign(event, override), setDesign };
}
