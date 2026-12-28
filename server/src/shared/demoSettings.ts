/**
 * What a generated demo event can be asked to look like. Shared so the form
 * offers exactly what the server accepts.
 */
export const DEMO_DENSITIES = ['light', 'normal', 'dense'] as const;
export type DemoDensity = (typeof DEMO_DENSITIES)[number];

/** Where today falls: the first day, the middle, or a week before it opens. */
export const DEMO_STARTS = ['today', 'underway', 'next-week'] as const;
export type DemoStart = (typeof DEMO_STARTS)[number];

/** The lengths the form offers. The API takes any whole number up to the cap. */
export const DEMO_DAY_CHOICES = [1, 2, 5, 14, 21] as const;
export const MAX_DEMO_DAYS = 90;
export const MAX_DEMO_ROOMS = 5;

export interface DemoSettings {
  days: number;
  density: DemoDensity;
  rooms: number;
  tracks: boolean;
  /** The pitch board votes with credits rather than one click per pitch. */
  quadraticVoting: boolean;
  starts: DemoStart;
}

export const DEFAULT_DEMO_SETTINGS: DemoSettings = {
  days: 2,
  density: 'normal',
  rooms: 4,
  tracks: false,
  quadraticVoting: false,
  starts: 'today',
};
