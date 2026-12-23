/**
 * The designs an event can be shown in. An organiser picks one in Settings
 * and everyone who opens the event sees it: a technology conference and a
 * yoga retreat should not have to look alike.
 *
 * A design is a named set of overrides for the web app's design tokens. The
 * standard design is the stylesheet as written and sets nothing. Every other
 * design is a `:root[data-design='<id>']` block in `web/src/index.css`, so
 * adding one is a row here and a block there: no migration (the column is
 * free text, read through `parseDesign`) and no component changes.
 */
export const DESIGNS = [
  { id: 'standard', label: 'Standard' },
  // Rounded and a little comic: chunky display headings, a soft green-grey
  // page, rounder corners. Meant for a community event more than a trade one.
  { id: 'friendly', label: 'Friendly' },
] as const;

export type Design = (typeof DESIGNS)[number]['id'];

export const DEFAULT_DESIGN: Design = 'standard';

export const DESIGN_IDS = DESIGNS.map((d) => d.id) as [Design, ...Design[]];

/** A stored or received value as a design. Anything unknown is the default:
 *  an event keeps working when the design it named is removed from a later
 *  version, or when it was imported from a newer one. */
export function parseDesign(raw: unknown): Design {
  return DESIGNS.find((d) => d.id === raw)?.id ?? DEFAULT_DESIGN;
}

export const designLabel = (id: Design): string => DESIGNS.find((d) => d.id === id)?.label ?? id;
