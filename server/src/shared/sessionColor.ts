/**
 * Where the colour behind a session's time in the list view comes from. An
 * organiser picks it in Settings and it is the same for everyone.
 */
export const SESSION_COLORS = [
  { id: 'room', label: 'Room' },
  { id: 'track', label: 'Track' },
  { id: 'format', label: 'Format' },
] as const;

export type SessionColor = (typeof SESSION_COLORS)[number]['id'];

/** Room: the only one of the three every session has. */
export const DEFAULT_SESSION_COLOR: SessionColor = 'room';

export const SESSION_COLOR_IDS = SESSION_COLORS.map((c) => c.id) as [
  SessionColor,
  ...SessionColor[],
];

/** A stored or received value. Anything unknown is the default, so an event
 *  imported from a newer version still opens. */
export function parseSessionColor(raw: unknown): SessionColor {
  return SESSION_COLORS.find((c) => c.id === raw)?.id ?? DEFAULT_SESSION_COLOR;
}

export const sessionColorLabel = (id: SessionColor): string =>
  SESSION_COLORS.find((c) => c.id === id)?.label ?? id;

/**
 * The source actually drawn. An event set to tracks or formats that has none
 * would be one grey column, so it falls back to rooms until some exist.
 */
export function effectiveSessionColor(
  setting: SessionColor,
  has: { tracks: number; formats: number },
): SessionColor {
  if (setting === 'track' && has.tracks === 0) return 'room';
  if (setting === 'format' && has.formats === 0) return 'room';
  return setting;
}
