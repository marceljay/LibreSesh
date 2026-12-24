import { errorText } from '../lib/errorText';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { can } from '@shared/capabilities';
import {
  canDiscussPitch,
  canManageProposal,
  canModerateContributions,
  canPitch,
  canRemovePitchComment,
  canVote,
  type Viewer,
} from '../lib/sessionPerms';
import type { BundleDto, ProposalCommentDto, ProposalDto } from '@shared/types';
import { voteCost } from '@shared/pitchVoting';
import { durationLabel } from '@shared/sessionLimits';
import { dateRange } from '@shared/time';
import { ApiError, api, type PlaceWrite, type ProposalWrite } from '../lib/api';
import { dayLabel, fmtMin, todayInZone } from '../lib/format';
import { renderMarkdown } from '../lib/markdown';
import { plural } from '../lib/plural';
import { useMe } from '../lib/useMe';
import { useEventDesign } from '../lib/useDesign';
import { EventBar } from './EventBar';
import { PlaceProposalModal } from './PlaceProposalModal';
import { ProposalDiscussion } from './ProposalDiscussion';
import { ProposalModal } from './ProposalModal';
import {
  BackLink,
  EmptyState,
  FormatLabel,
  PrimaryButton,
  SecondaryButton,
  Spinner,
  TagChip,
  useConfirm,
  useToast,
} from './ui';

const CREDITS = { one: 'credit', other: 'credits' };

type Status = 'loading' | 'login page' | 'error' | 'ready';

/** The unconference pitch board (SPEC §8). A self-contained page: it fetches
 *  the bundle itself and is reached at `/e/:slug/proposals`. */
export function ProposalBoard() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { me } = useMe();

  const [bundle, setBundle] = useState<BundleDto | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ proposal?: ProposalDto } | null>(null);
  const [placing, setPlacing] = useState<ProposalDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyInterest, setBusyInterest] = useState<number | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setBundle(await api.bundle(slug));
      setStatus('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStatus('login page');
      } else {
        setError(errorText(err));
        setStatus('error');
      }
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const event = bundle?.event;
  // This page loads the event itself rather than through `useEventData`,
  // so it takes the event's design itself too.
  useEventDesign(slug, event);
  const timezone = event?.timezone ?? 'UTC';

  const days = useMemo(() => (event ? dateRange(event.startDate, event.endDate) : []), [event]);
  const today = useMemo(() => (event ? todayInZone(timezone) : ''), [event, timezone]);
  const dayLabels = useMemo(
    () =>
      Object.fromEntries(
        days.map((d) => {
          const label = dayLabel(d, today);
          return [d, `${label.top} ${label.sub}`];
        }),
      ),
    [days, today],
  );

  // Popular pitches need a room first, so they sort to the top; placed ones no
  // longer compete for a slot and drop to the bottom.
  const sorted = useMemo(() => {
    if (!bundle) return [];
    return bundle.proposals.slice().sort((a, b) => {
      const aPlaced = a.placedSessionId !== null ? 1 : 0;
      const bPlaced = b.placedSessionId !== null ? 1 : 0;
      // Ranked by whichever signal the event is collecting.
      const weight = (p: ProposalDto): number =>
        bundle.event.pitchVoting === 'quadratic' ? p.voteCount : p.interestCount;
      return aPlaced - bPlaced || weight(b) - weight(a) || a.id - b.id;
    });
  }, [bundle]);

  const patchProposal = useCallback(
    (next: ProposalDto) =>
      setBundle((prev) =>
        prev
          ? { ...prev, proposals: prev.proposals.map((p) => (p.id === next.id ? next : p)) }
          : prev,
      ),
    [],
  );

  /** A thread changed length. By id, against the pitch as it is now: the card
   *  that reports it may be holding a copy from before an edit. */
  const setCommentCount = useCallback(
    (id: number, commentCount: number) =>
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              proposals: prev.proposals.map((p) => (p.id === id ? { ...p, commentCount } : p)),
            }
          : prev,
      ),
    [],
  );

  const toggleInterest = useCallback(
    async (proposal: ProposalDto) => {
      if (busyInterest !== null) return;
      setBusyInterest(proposal.id);
      const want = !proposal.interested;
      // Optimistic — the count is a soft signal, not programme content.
      patchProposal({
        ...proposal,
        interested: want,
        interestCount: proposal.interestCount + (want ? 1 : -1),
      });
      try {
        if (want) await api.addProposalInterest(slug, proposal.id);
        else await api.removeProposalInterest(slug, proposal.id);
      } catch (err) {
        patchProposal(proposal);
        toast.show(errorText(err));
      } finally {
        setBusyInterest(null);
      }
    },
    [busyInterest, patchProposal, slug, toast],
  );

  /** Quadratic voting: set this person's votes on one pitch. Not optimistic,
   *  unlike interest — the server decides whether the budget covers it, and a
   *  count that jumps and then jumps back reads as a vote that was lost. */
  const setVotes = useCallback(
    async (proposal: ProposalDto, votes: number) => {
      if (busyInterest !== null) return;
      setBusyInterest(proposal.id);
      try {
        const res = await api.setProposalVotes(slug, proposal.id, votes);
        setBundle((prev) =>
          prev
            ? {
                ...prev,
                voteCredits: res.voteCredits,
                proposals: prev.proposals.map((p) => (p.id === res.proposal.id ? res.proposal : p)),
              }
            : prev,
        );
      } catch (err) {
        toast.show(errorText(err));
      } finally {
        setBusyInterest(null);
      }
    },
    [busyInterest, slug, toast],
  );

  const saveProposal = useCallback(
    async (body: ProposalWrite) => {
      setSaving(true);
      try {
        if (editing?.proposal) {
          patchProposal(await api.updateProposal(slug, editing.proposal.id, body));
          toast.show('Pitch updated');
        } else {
          const created = await api.createProposal(slug, body);
          setBundle((prev) => (prev ? { ...prev, proposals: [...prev.proposals, created] } : prev));
          toast.show('Pitch posted');
        }
        setEditing(null);
      } catch (err) {
        toast.show(errorText(err));
      } finally {
        setSaving(false);
      }
    },
    [editing, patchProposal, slug, toast],
  );

  const withdrawProposal = useCallback(
    async (proposal: ProposalDto) => {
      const ok = await confirm({
        title: `Withdraw “${proposal.title}”?`,
        body: 'The pitch goes together with the interest and votes people gave it and its discussion, and the bin does not hold pitches. This cannot be undone.',
        confirmLabel: 'Withdraw',
      });
      if (!ok) return;
      try {
        await api.deleteProposal(slug, proposal.id);
        setBundle((prev) =>
          prev ? { ...prev, proposals: prev.proposals.filter((p) => p.id !== proposal.id) } : prev,
        );
        setEditing(null);
        toast.show('Pitch withdrawn');
      } catch (err) {
        toast.show(errorText(err));
      }
    },
    [confirm, slug, toast],
  );

  const placeProposal = useCallback(
    async (body: PlaceWrite) => {
      if (!placing) return;
      setSaving(true);
      try {
        const { session } = await api.placeProposal(slug, placing.id, body);
        toast.show('Placed on the grid');
        navigate(`/e/${slug}/s/${session.id}`);
      } catch (err) {
        toast.show(
          err instanceof ApiError && err.code === 'overlap'
            ? 'That slot is already taken'
            : errorText(err),
        );
      } finally {
        setSaving(false);
      }
    },
    [navigate, placing, slug, toast],
  );

  if (status === 'loading') return <Spinner label="Loading pitches…" />;
  if (status === 'login page') {
    return (
      <EmptyState>
        You need this event&rsquo;s password.{' '}
        <Link to={`/e/${slug}`} className="underline">
          Go to the schedule
        </Link>
      </EmptyState>
    );
  }
  if (status === 'error' || !bundle || !event) {
    return (
      <EmptyState>
        {error ?? 'Could not load this event.'}
        <div className="mt-3">
          <BackLink to={`/e/${slug}`}>Back to the schedule</BackLink>
        </div>
      </EmptyState>
    );
  }

  /* The board is off for this event. Said rather than redirected: somebody
     following an old link deserves to know the board is shut and not that they
     mistyped, and whatever is on it is still there — organisers turn it back on
     and find it untouched. */
  if (!event.pitchesEnabled) {
    return (
      <EmptyState>
        This event is not running a pitch board.
        <div className="mt-3">
          <BackLink to={`/e/${slug}`}>Back to the schedule</BackLink>
        </div>
      </EmptyState>
    );
  }

  const role = bundle.role;
  // Decided by the matrix, never by the role's name — see sessionPerms.ts.
  const viewer: Viewer = {
    role,
    identityId: me?.id ?? null,
    myPersonIds: new Set(),
    permissions: bundle.permissions,
  };
  const mayPitch = canPitch(viewer, event.archived);
  const mayVote = canVote(viewer);
  const mayManage = (proposal: ProposalDto): boolean =>
    canManageProposal(proposal, viewer, event.archived);
  const quadratic = event.pitchVoting === 'quadratic';
  // Can be negative: a budget lowered, or two people merged, after voting.
  const creditsLeft = Math.max(0, bundle.voteCredits.total - bundle.voteCredits.spent);
  const overBudget = bundle.voteCredits.spent > bundle.voteCredits.total;

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 text-stone-900 dark:text-stone-100">
      <header className="border-b border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900">
        <EventBar
          slug={slug}
          bundle={bundle}
          me={me}
          width="max-w-3xl"
          onSignOut={() => void api.logout(slug).then(() => navigate(`/e/${slug}`))}
        />
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-4 pb-4">
          <h1 className="text-lg font-semibold tracking-tight">Proposal pool</h1>
          {mayPitch && (
            <PrimaryButton className="ms-auto" onClick={() => setEditing({})}>
              Pitch a session
            </PrimaryButton>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
          Sessions people want to run. Say you&rsquo;d come along, and organisers place the popular
          ones on the grid.
        </p>

        {quadratic && (
          <div
            className="mb-4 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm dark:border-stone-700 dark:bg-stone-900"
            aria-live="polite"
          >
            <p className="font-semibold">
              {mayVote
                ? `${creditsLeft} of ${bundle.voteCredits.total} credits left`
                : 'This board is voted on with credits'}
            </p>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Each person has {bundle.voteCredits.total} credits to spread over the pitches. One
              vote on a pitch costs 1 credit, two cost 4, three cost 9. Credits come back when a
              pitch is placed or withdrawn.
              {overBudget &&
                ' The budget is now smaller than what you have spent: lower some votes to add any.'}
            </p>
          </div>
        )}

        {sorted.length === 0 ? (
          <EmptyState>No pitches yet.{mayPitch ? ' Be the first to pitch one.' : ''}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {sorted.map((proposal) => (
              <ProposalCard
                key={proposal.id}
                proposal={proposal}
                slug={slug}
                tags={bundle.tags}
                formats={bundle.formats}
                dayLabels={dayLabels}
                interestBusy={busyInterest === proposal.id}
                canVote={mayVote}
                canPlace={role === 'admin' && !event.archived}
                canManage={mayManage(proposal)}
                onToggleInterest={() => void toggleInterest(proposal)}
                quadratic={quadratic}
                creditsLeft={creditsLeft}
                onSetVotes={(votes) => void setVotes(proposal, votes)}
                onEdit={() => setEditing({ proposal })}
                onWithdraw={() => void withdrawProposal(proposal)}
                onPlace={() => setPlacing(proposal)}
                discussion={
                  event.pitchDiscussionsEnabled ? (
                    <ProposalDiscussion
                      slug={slug}
                      proposal={proposal}
                      people={bundle.people}
                      displayName={bundle.displayName}
                      canWrite={canDiscussPitch(proposal, viewer, event.archived)}
                      canModerate={canModerateContributions(viewer, event.archived)}
                      canRemove={(c: ProposalCommentDto) =>
                        canRemovePitchComment(c, viewer, event.archived)
                      }
                      onCountChange={(n) => setCommentCount(proposal.id, n)}
                    />
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </main>

      {editing && (
        <ProposalModal
          proposal={editing.proposal}
          people={bundle.people}
          role={bundle.role}
          canCreditOthers={can(bundle.permissions, bundle.role, 'session.credit_others')}
          tags={bundle.tags}
          formats={bundle.formats}
          days={days}
          dayLabels={dayLabels}
          dayStartMin={event.dayStartMin}
          dayEndMin={event.dayEndMin}
          saving={saving}
          nostrEnabled={bundle.event.nostrEnabled}
          onCancel={() => setEditing(null)}
          onSave={(body) => void saveProposal(body)}
          onDelete={
            editing.proposal
              ? () => void withdrawProposal(editing.proposal as ProposalDto)
              : undefined
          }
        />
      )}

      {placing && (
        <PlaceProposalModal
          proposal={placing}
          rooms={bundle.rooms}
          sessions={bundle.sessions}
          timezone={timezone}
          days={days}
          dayLabels={dayLabels}
          defaultDay={days.includes(today) ? today : (days[0] ?? '')}
          dayStartMin={event.dayStartMin}
          dayEndMin={event.dayEndMin}
          saving={saving}
          onCancel={() => setPlacing(null)}
          onPlace={(body) => void placeProposal(body)}
        />
      )}
    </div>
  );
}

interface ProposalCardProps {
  proposal: ProposalDto;
  slug: string;
  tags: BundleDto['tags'];
  formats: BundleDto['formats'];
  dayLabels: Record<string, string>;
  interestBusy: boolean;
  /** `proposal.vote` for this role; without it the count is shown, not the button. */
  canVote: boolean;
  canPlace: boolean;
  canManage: boolean;
  onToggleInterest: () => void;
  /** The event votes with credits: the card shows a stepper, not a toggle. */
  quadratic: boolean;
  /** Credits this person still has, across the whole board. */
  creditsLeft: number;
  onSetVotes: (votes: number) => void;
  onEdit: () => void;
  onWithdraw: () => void;
  onPlace: () => void;
  /** The pitch's thread, or null while the event has discussions off. */
  discussion: ReactNode;
}

function ProposalCard({
  proposal,
  slug,
  tags,
  formats,
  dayLabels,
  interestBusy,
  canVote,
  canPlace,
  canManage,
  onToggleInterest,
  quadratic,
  creditsLeft,
  onSetVotes,
  onEdit,
  onWithdraw,
  onPlace,
  discussion,
}: ProposalCardProps) {
  // What one more vote here would cost on top of what this pitch already
  // holds: (n + 1)² − n².
  const nextCost = voteCost(proposal.myVotes + 1) - voteCost(proposal.myVotes);
  const count = quadratic ? proposal.voteCount : proposal.interestCount;
  const placed = proposal.placedSessionId !== null;
  const format = formats.find((f) => f.id === proposal.formatId);
  // What the pitcher asked for, in the order a slot is read: how long, which
  // day, what time. Gone once it is placed — the session then has a real slot,
  // and a wish beside it that the organiser did not grant would only mislead.
  const wishes = placed
    ? []
    : [
        proposal.durationMin !== null ? durationLabel(proposal.durationMin) : null,
        proposal.preferredDay !== null
          ? (dayLabels[proposal.preferredDay] ?? proposal.preferredDay)
          : null,
        proposal.preferredStartMin !== null ? `from ${fmtMin(proposal.preferredStartMin)}` : null,
      ].filter((w): w is string => w !== null);
  const description = useMemo(
    () => (proposal.description ? renderMarkdown(proposal.description) : ''),
    [proposal.description],
  );

  return (
    <li
      className={`rounded-xl border bg-white dark:bg-stone-900 p-4 shadow-xs ${
        placed
          ? 'border-stone-200 dark:border-stone-800 opacity-60'
          : 'border-stone-200 dark:border-stone-700'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold leading-snug tracking-tight">{proposal.title}</h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            {proposal.speaker ? `${proposal.speaker} · ` : ''}pitched by {proposal.createdByName}
          </p>
          {(format || wishes.length > 0) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600 dark:text-stone-300">
              {format && <FormatLabel color={format.color}>{format.name}</FormatLabel>}
              {wishes.length > 0 && <span>Asks for {wishes.join(' · ')}</span>}
            </p>
          )}
        </div>
        {!placed && !canVote && (
          <span
            className="flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-stone-500 dark:text-stone-400"
            title={
              quadratic
                ? 'Voting is closed for your role in this event'
                : 'Registering interest is closed for your role in this event'
            }
          >
            <span aria-hidden="true">△</span>
            {count}
          </span>
        )}
        {!placed && canVote && quadratic && (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <div
              role="group"
              aria-label={`Your votes on ${proposal.title}`}
              className={`flex items-center rounded-lg border text-xs font-semibold ${
                proposal.myVotes > 0
                  ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-stone-300 bg-white text-stone-600 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-300'
              }`}
            >
              <button
                type="button"
                onClick={() => onSetVotes(proposal.myVotes - 1)}
                disabled={interestBusy || proposal.myVotes === 0}
                aria-label="Take one vote back"
                title="Take one vote back"
                className="grid h-8 w-8 place-items-center rounded-s-lg hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
              >
                −
              </button>
              <span className="min-w-6 px-1 text-center tabular-nums" aria-live="polite">
                {proposal.myVotes}
              </span>
              <button
                type="button"
                onClick={() => onSetVotes(proposal.myVotes + 1)}
                disabled={interestBusy || nextCost > creditsLeft}
                aria-label={`Add a vote, for ${plural(nextCost, CREDITS)}`}
                title={
                  nextCost > creditsLeft
                    ? `One more vote here costs ${plural(nextCost, CREDITS)}; you have ${creditsLeft}`
                    : `Add a vote, for ${plural(nextCost, CREDITS)}`
                }
                className="grid h-8 w-8 place-items-center rounded-e-lg hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
              >
                +
              </button>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {plural(proposal.voteCount, { one: 'vote', other: 'votes' })}
              {proposal.myVotes > 0 && ` · yours cost ${voteCost(proposal.myVotes)}`}
            </span>
          </div>
        )}
        {!placed && canVote && !quadratic && (
          <button
            type="button"
            onClick={onToggleInterest}
            disabled={interestBusy}
            aria-pressed={proposal.interested}
            aria-label={proposal.interested ? "I'm no longer interested" : "I'd come to this"}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${
              proposal.interested
                ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            {/* An up-arrow, not a star: a star means "on my agenda" on the
                schedule, and the same glyph here would read as the same act. */}
            <span aria-hidden="true">{proposal.interested ? '▲' : '△'}</span>
            {proposal.interestCount}
          </button>
        )}
      </div>

      {description && (
        <div
          className="prose-sm mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300 [&_a]:text-blue-700 dark:[&_a]:text-blue-400 [&_a]:underline [&_code]:rounded-sm [&_code]:bg-stone-100 dark:[&_code]:bg-stone-800 [&_code]:px-1 [&_li]:ms-4 [&_li]:list-disc [&_p]:mb-2"
          // Markdown is escaped before parsing, so no author markup survives.
          dangerouslySetInnerHTML={{ __html: description }}
        />
      )}

      {proposal.tagIds.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {proposal.tagIds.map((id) => {
            const tag = tags.find((t) => t.id === id);
            if (!tag) return null;
            return (
              <TagChip key={id} color={tag.color}>
                {tag.name}
              </TagChip>
            );
          })}
        </div>
      )}

      {placed ? (
        <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
          On the grid ·{' '}
          <Link
            to={`/e/${slug}/s/${proposal.placedSessionId}`}
            className="text-blue-700 dark:text-blue-400 underline"
          >
            view the session
          </Link>
        </p>
      ) : (
        (canPlace || canManage) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {canPlace && (
              <PrimaryButton className="py-1.5" onClick={onPlace}>
                Place on the grid
              </PrimaryButton>
            )}
            {canManage && (
              <>
                <SecondaryButton className="py-1.5" onClick={onEdit}>
                  Edit
                </SecondaryButton>
                <button
                  type="button"
                  onClick={onWithdraw}
                  className="rounded-lg border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  Withdraw
                </button>
              </>
            )}
          </div>
        )
      )}

      {discussion}
    </li>
  );
}
