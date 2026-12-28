import { useCallback, useId, useState } from 'react';
import type { PersonDto, ProposalCommentDto, ProposalDto } from '@shared/types';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { relativeTime } from '../lib/format';
import { plural } from '../lib/plural';
import { MentionText, PersonLink, personByUsername } from './MentionText';
import { MentionTextArea } from './MentionTextArea';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  HideIcon,
  RemoveIcon,
  UnhideIcon,
} from './icons';
import { IconButton, useConfirm, useToast } from './ui';

interface ProposalDiscussionProps {
  slug: string;
  proposal: ProposalDto;
  people: PersonDto[];
  /** The name the reader posts under in this event, for the send button. */
  displayName: string;
  /** `proposal.comment`, on an event that is not archived, for a pitch still
   *  waiting for a slot. */
  canWrite: boolean;
  /** `contribution.moderate`: hiding is one switch wherever people write. */
  canModerate: boolean;
  canRemove: (comment: ProposalCommentDto) => boolean;
  /** The thread changed length; the card's count follows it. */
  onCountChange: (count: number) => void;
}

/**
 * The discussion under one pitch: a flat thread, oldest first, and a composer.
 *
 * Closed until asked for, and fetched when opened. The board lists every
 * pitch on one page, so a thread per card loaded up front would be a request
 * per pitch to show text most readers never expand; the count on the closed
 * row comes with the pitch itself.
 */
export function ProposalDiscussion({
  slug,
  proposal,
  people,
  displayName,
  canWrite,
  canModerate,
  canRemove,
  onCountChange,
}: ProposalDiscussionProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<ProposalCommentDto[] | undefined>(undefined);
  const [failed, setFailed] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  /** Replace the thread and report the count the card shows: hidden comments
   *  are not counted, for an organiser who can see them either. */
  const apply = useCallback(
    (next: ProposalCommentDto[]) => {
      setComments(next);
      onCountChange(next.filter((c) => !c.hidden).length);
    },
    [onCountChange],
  );

  const toggle = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    // Refetched on every open: the board has no live stream, so a thread left
    // closed for ten minutes would otherwise reopen ten minutes stale.
    setFailed(null);
    api
      .proposalComments(slug, proposal.id)
      .then(apply)
      .catch((err: unknown) => setFailed(errorText(err)));
  }, [apply, open, proposal.id, slug]);

  const submit = useCallback(async () => {
    const text = body.trim();
    if (!text || posting) return;
    setPosting(true);
    try {
      const created = await api.addProposalComment(slug, proposal.id, text);
      apply([...(comments ?? []), created]);
      setBody('');
    } catch (err) {
      toast.show(errorText(err));
    } finally {
      setPosting(false);
    }
  }, [apply, body, comments, posting, proposal.id, slug, toast]);

  const remove = useCallback(
    async (comment: ProposalCommentDto) => {
      const ok = await confirm({
        title: 'Remove this comment?',
        body: 'The board holds no bin, so a removed comment cannot be put back.',
        confirmLabel: 'Remove',
      });
      if (!ok) return;
      try {
        await api.deleteProposalComment(slug, comment.id);
        apply((comments ?? []).filter((c) => c.id !== comment.id));
      } catch (err) {
        toast.show(errorText(err));
      }
    },
    [apply, comments, confirm, slug, toast],
  );

  const toggleHidden = useCallback(
    async (comment: ProposalCommentDto) => {
      try {
        const updated = await api.setProposalCommentHidden(slug, comment.id, !comment.hidden);
        apply((comments ?? []).map((c) => (c.id === updated.id ? updated : c)));
      } catch (err) {
        toast.show(errorText(err));
      }
    },
    [apply, comments, slug, toast],
  );

  // Nothing said and nothing the reader could say: a row reading
  // "Discussion · 0" that opens onto nothing is a control to ignore.
  if (proposal.commentCount === 0 && !canWrite && !open) return null;

  return (
    <div className="mt-3 border-t border-stone-100 pt-2 dark:border-stone-800">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
      >
        {open ? (
          <ChevronUpIcon className="h-3.5 w-3.5" />
        ) : (
          <ChevronDownIcon className="h-3.5 w-3.5" />
        )}
        {proposal.commentCount === 0
          ? 'Discuss this pitch'
          : plural(proposal.commentCount, { one: 'comment', other: 'comments' })}
      </button>

      {open && (
        <div id={panelId} className="mt-2">
          {failed !== null ? (
            <p className="text-sm text-red-600 dark:text-red-400">{failed}</p>
          ) : comments === undefined ? (
            <p className="text-sm text-stone-400 dark:text-stone-500">Loading the discussion…</p>
          ) : (
            <>
              {comments.length === 0 && (
                <p className="mb-2 text-sm text-stone-400 dark:text-stone-500">
                  Nobody has said anything yet.
                </p>
              )}
              <ul className="space-y-1.5">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      c.hidden ? 'bg-red-50 dark:bg-red-950/40' : 'bg-stone-50 dark:bg-stone-800'
                    }`}
                  >
                    <span className="whitespace-pre-wrap text-stone-800 dark:text-stone-200">
                      <MentionText slug={slug} people={people} text={c.body} />
                    </span>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-400 dark:text-stone-500">
                      <span className="truncate">
                        <PersonLink slug={slug} person={personByUsername(people, c.createdByName)}>
                          {c.createdByName}
                        </PersonLink>{' '}
                        · {relativeTime(c.createdAt)}
                        {c.hidden && ' · hidden'}
                      </span>
                      <div className="ms-auto flex shrink-0 items-center gap-0.5">
                        {canModerate && (
                          <IconButton
                            onClick={() => void toggleHidden(c)}
                            aria-label={c.hidden ? 'Unhide this comment' : 'Hide this comment'}
                            title={c.hidden ? 'Unhide' : 'Hide'}
                          >
                            {c.hidden ? <UnhideIcon /> : <HideIcon />}
                          </IconButton>
                        )}
                        {canRemove(c) && (
                          <IconButton
                            onClick={() => void remove(c)}
                            aria-label="Remove this comment"
                            title="Remove"
                            className="hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-red-900 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <RemoveIcon />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {canWrite ? (
                <div className="relative mt-2">
                  <MentionTextArea
                    people={people}
                    value={body}
                    onValueChange={setBody}
                    rows={2}
                    maxLength={2000}
                    placeholder="Add to the discussion…"
                    aria-label={`Comment on ${proposal.title}`}
                    className="block resize-none pe-12"
                  />
                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={!body.trim() || posting}
                    aria-label={`Post as ${displayName || 'you'}`}
                    title={`Post as ${displayName || 'you'}`}
                    className="absolute bottom-2 end-2 grid h-8 w-8 place-items-center rounded-full bg-stone-900 text-white hover:bg-stone-700 disabled:opacity-40 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
                  >
                    <ArrowRightIcon className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                proposal.placedSessionId !== null && (
                  <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
                    This pitch is on the grid; the discussion continues on the session.
                  </p>
                )
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
