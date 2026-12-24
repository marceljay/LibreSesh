import type { Db, EventRow } from './db.js';
import { voteCost, type VoteCredits } from './shared/pitchVoting.js';

/**
 * Reads over `proposal_votes`, the quadratic-voting ledger (migration 035).
 *
 * One rule runs through all of them: **only a pitch still waiting for a slot
 * holds credits.** A pitch that was placed has had its answer, and one that
 * was withdrawn has no question left; charging for either would leave a
 * person's budget tied up in something they can no longer take back. So the
 * spend is computed, never stored — there is no balance column to drift.
 */

/** proposalId -> votes cast on it by everyone, for one pitch or the board. */
export function voteCounts(db: Db, eventId: number, proposalId?: number): Map<number, number> {
  return new Map(
    db
      .prepare<[number, number | null, number | null], { proposal_id: number; n: number }>(
        `SELECT pv.proposal_id, SUM(pv.votes) AS n FROM proposal_votes pv
           JOIN proposals p ON p.id = pv.proposal_id
          WHERE p.event_id = ? AND (? IS NULL OR pv.proposal_id = ?)
          GROUP BY pv.proposal_id`,
      )
      .all(eventId, proposalId ?? null, proposalId ?? null)
      .map((r) => [r.proposal_id, r.n]),
  );
}

/** proposalId -> this identity's own votes on it. */
export function votesBy(db: Db, eventId: number, identityId: number): Map<number, number> {
  return new Map(
    db
      .prepare<[number, number], { proposal_id: number; votes: number }>(
        `SELECT pv.proposal_id, pv.votes FROM proposal_votes pv
           JOIN proposals p ON p.id = pv.proposal_id
          WHERE p.event_id = ? AND pv.identity_id = ?`,
      )
      .all(eventId, identityId)
      .map((r) => [r.proposal_id, r.votes]),
  );
}

/**
 * Credits this identity's votes cost right now, optionally leaving one pitch
 * out — the one whose votes are about to be replaced.
 */
export function creditsSpent(
  db: Db,
  eventId: number,
  identityId: number,
  exceptProposalId?: number,
): number {
  const rows = db
    .prepare<[number, number], { proposal_id: number; votes: number }>(
      `SELECT pv.proposal_id, pv.votes FROM proposal_votes pv
         JOIN proposals p ON p.id = pv.proposal_id
        WHERE p.event_id = ? AND pv.identity_id = ?
          AND p.deleted_at IS NULL AND p.placed_session_id IS NULL`,
    )
    .all(eventId, identityId);
  let spent = 0;
  for (const row of rows) {
    if (row.proposal_id !== exceptProposalId) spent += voteCost(row.votes);
  }
  return spent;
}

export const voteCreditsFor = (
  db: Db,
  event: Pick<EventRow, 'id' | 'pitch_vote_credits'>,
  identityId: number,
): VoteCredits => ({
  total: event.pitch_vote_credits,
  spent: creditsSpent(db, event.id, identityId),
});
