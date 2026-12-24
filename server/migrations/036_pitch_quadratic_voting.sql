-- Quadratic voting on the pitch board, as a mode an event can choose.
--
-- Interest is one click per pitch: it says "I would come" and nothing about
-- how much. On a board with more pitches than slots that is the missing half —
-- twenty people mildly curious outrank eight who would rearrange their day.
-- Quadratic voting gives each person a budget of credits, and casting n votes
-- on one pitch costs n * n of them, so a strong preference can be shown but
-- costs more for every extra vote.
--
-- A table of its own rather than a `votes` column on `proposal_interest`: a
-- row there means "one click", is counted with COUNT(*), and is copied to
-- `stars` when the pitch is placed. A vote is a spend from a budget and is
-- summed. Keeping the two apart also means switching an event's mode loses
-- nothing — each mode's rows wait untouched for the event to switch back.
--
-- `votes` is at least 1: withdrawing the last vote deletes the row, so "has a
-- row" and "voted" stay the same fact.
CREATE TABLE proposal_votes (
  identity_id INTEGER NOT NULL REFERENCES identities(id),
  proposal_id INTEGER NOT NULL REFERENCES proposals(id),
  votes INTEGER NOT NULL CHECK (votes >= 1),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (identity_id, proposal_id)
);
CREATE INDEX idx_proposal_votes_proposal ON proposal_votes(proposal_id);

-- 'interest' is what every event has today and stays the default.
ALTER TABLE events ADD COLUMN pitch_voting TEXT NOT NULL DEFAULT 'interest';
-- Credits each person may spend across the pitches still waiting for a slot.
-- 25 is five votes on one pitch, or one vote on each of twenty-five.
ALTER TABLE events ADD COLUMN pitch_vote_credits INTEGER NOT NULL DEFAULT 25;
