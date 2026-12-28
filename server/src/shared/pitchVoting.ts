/**
 * How an event's pitch board is voted on, and the arithmetic of the
 * quadratic mode — shared so the board prices a vote exactly as the server
 * will charge for it.
 *
 * - `interest`: one click per pitch, "I would come". The default.
 * - `quadratic`: each person has a budget of credits; n votes on one pitch
 *   cost n * n. Only pitches still waiting for a slot hold credits — a pitch
 *   that is placed or withdrawn gives them back.
 */
export const PITCH_VOTING_MODES = ['interest', 'quadratic'] as const;
export type PitchVoting = (typeof PITCH_VOTING_MODES)[number];

/** Read a stored or imported value, never trusting it. */
export const parsePitchVoting = (value: unknown): PitchVoting =>
  value === 'quadratic' ? 'quadratic' : 'interest';

export const DEFAULT_VOTE_CREDITS = 25;
export const MIN_VOTE_CREDITS = 1;
/** Past this the budget stops constraining anyone: 1,000 credits is 31 votes
 *  on one pitch. */
export const MAX_VOTE_CREDITS = 1000;

/** What `votes` votes on one pitch cost, in credits. */
export const voteCost = (votes: number): number => votes * votes;

/** The most votes one pitch can be given out of `credits`. */
export const maxVotes = (credits: number): number => Math.floor(Math.sqrt(Math.max(0, credits)));

/** What a person's budget stands at. `spent` can exceed `total`: an organiser
 *  may lower the budget, or merge two people, after the votes were cast. */
export interface VoteCredits {
  total: number;
  spent: number;
}
