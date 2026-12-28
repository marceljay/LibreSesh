import { pluralForm, type PluralForms } from '../lib/plural';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  ContributionDto,
  ContributionKind,
  PersonDto,
  RoomDto,
  SessionDto,
  FormatDto,
  TagDto,
  TrackDto,
} from '@shared/types';
import { fmtInstant, fmtMin, place, relativeTime } from '../lib/format';
import { renderMarkdown } from '../lib/markdown';
import { MentionText, PersonLink, personByUsername } from './MentionText';
import { MentionTextArea } from './MentionTextArea';
import { ArrowRightIcon, ClockIcon, EditIcon, HideIcon, RemoveIcon, UnhideIcon } from './icons';
import { ControlShell, FormatLabel, IconButton, SecondaryButton, TagChip, TextInput } from './ui';

const KIND_LABEL: Record<ContributionKind, string> = {
  question: 'Questions',
  note: 'Notes',
  link: 'Links',
};
/** The same three words counted, for "Show 4 earlier notes". A heading is not a
 *  plural form — English lets one string serve both, most languages do not. */
const KIND_PLURAL: Record<ContributionKind, PluralForms> = {
  question: { one: 'question', other: 'questions' },
  note: { one: 'note', other: 'notes' },
  link: { one: 'link', other: 'links' },
};
const KINDS: ContributionKind[] = ['question', 'note', 'link'];

/** How many contributions of one kind the side panel shows before it collapses
 *  the rest behind a button. A busy open session gathers notes faster than
 *  anyone reads them, and three kinds x dozens of rows turns the panel into a
 *  page you must scroll past to reach the composer. The full-page view passes
 *  `null` instead: seeing all of it is what that route is for. */
export const COLLAPSED_COUNT = 3;

/** `sheet` is the side panel over the grid; `page` the full-width route. They
 *  differ in type scale and in how the sections are arranged — one stacked
 *  column against two — not in what they can do. */
export type SessionDetailLayout = 'sheet' | 'page';

export interface SessionDetailProps {
  session: SessionDto;
  slug: string;
  rooms: RoomDto[];
  tags: TagDto[];
  /** Every track the event defines, to name the one this session is on. */
  tracks: TrackDto[];
  /** Every format the event defines, to name the one this session wears. */
  formats: FormatDto[];
  /** Everyone in the event, so a comment author and an `@username` mention can
   *  each link to a profile. */
  people: PersonDto[];
  contributions: ContributionDto[] | undefined;
  /** What you go by inside this event — `BundleDto.displayName`. Not
   *  `Me.displayName`, which is the seed a newcomer is offered and follows
   *  the last name you typed at any login page on this instance. */
  displayName: string;
  timezone: string;
  canEdit: boolean;
  /** Deleting is narrower than editing: a co-speaker may rewrite a session
   *  they are credited on, but not take it off the programme. */
  canDelete: boolean;
  /** All four decided by the event's permission matrix (`sessionPerms`), never
   *  by the role's name: a viewer an organiser has let in must see the
   *  composer, and an attendee shut out of it must not. */
  canContribute: boolean;
  /** Whether entering as an attendee would unlock the composer — decides what
   *  the closed composer says. */
  upgradeUnlocksContributions: boolean;
  canModerate: boolean;
  canRemoveContribution: (contribution: ContributionDto) => boolean;
  archived: boolean;
  /** Whether this session is on the current identity's personal agenda. */
  starred: boolean;
  /** The event's word for the middle role, used in the upgrade prompt. */
  userLabel: string;
  /** Whether the reader is an organiser. Decides where the history line
   *  goes: on the full page for everyone, in the sheet for organisers alone —
   *  the sheet is the quick look, and one more line of small print under the
   *  time and room is noise to an attendee, while an organiser opening a
   *  draft or an open booking wants to know whose it is at once. */
  isAdmin: boolean;
  layout: SessionDetailLayout;
  /** Contributions per kind shown before collapsing; `null` shows all. */
  collapseAt: number | null;
  /** Sits at the top right of the header — the sheet's close button, the
   *  page's link back to the grid. */
  headerActions?: ReactNode;
  /** Absent when this role may not star (`session.star`); the button goes with it. */
  onToggleStar?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAdd: (kind: ContributionKind, body: string, url?: string) => Promise<void>;
  onRemoveContribution: (id: number) => void;
  onToggleHidden: (contribution: ContributionDto) => void;
}

/** Everything a session shows, independent of the frame around it. The sheet
 *  and the full page render this same component so the two cannot drift: a new
 *  field, a new permission rule or a new contribution control lands in both. */
export function SessionDetail({
  session,
  slug,
  rooms,
  tags,
  tracks,
  formats,
  people,
  contributions,
  displayName,
  timezone,
  canEdit,
  canDelete,
  canContribute,
  upgradeUnlocksContributions,
  canModerate,
  canRemoveContribution,
  archived,
  starred,
  userLabel,
  isAdmin,
  layout,
  collapseAt,
  headerActions,
  onToggleStar,
  onEdit,
  onDelete,
  onAdd,
  onRemoveContribution,
  onToggleHidden,
}: SessionDetailProps) {
  const [kind, setKind] = useState<ContributionKind>('question');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [expandedKinds, setExpandedKinds] = useState<Partial<Record<ContributionKind, true>>>({});

  // Collapse again when pointed at a different session: one component instance
  // serves every session, so without this an expanded Notes list would stay
  // expanded for the next session opened.
  useEffect(() => setExpandedKinds({}), [session.id]);

  // A contribution just posted is appended at the end of its kind's list,
  // which on the full page can be several screens below the composer. Without
  // this the toast says it was added and the entry itself is nowhere in sight.
  // `awaited` holds what was sent and the ids that existed before it, so the
  // new row is recognised whether it arrives before or after `onAdd` resolves.
  const awaited = useRef<{ kind: ContributionKind; body: string; known: Set<number> } | null>(null);
  const [justPosted, setJustPosted] = useState<number | null>(null);
  useEffect(() => {
    const sent = awaited.current;
    if (!sent || !contributions) return;
    const added = contributions.find(
      (c) => !sent.known.has(c.id) && c.kind === sent.kind && c.body === sent.body,
    );
    if (!added) return;
    awaited.current = null;
    setJustPosted(added.id);
  }, [contributions]);
  useEffect(() => {
    if (justPosted === null) return;
    const timer = setTimeout(() => setJustPosted(null), 2000);
    return () => clearTimeout(timer);
  }, [justPosted]);
  // Stable, so React calls it once when the row gains it, not on every render.
  const showPosted = useCallback((el: HTMLLIElement | null) => {
    el?.scrollIntoView({ block: 'center' });
  }, []);

  const page = layout === 'page';
  const discussionId = useId();
  // One level under "Discussion", which is an h2 on the page and an h3 in
  // the sheet, where the session's title is the h2.
  const KindHeading = page ? 'h3' : 'h4';
  const room = rooms.find((r) => r.id === session.roomId);
  const { date, startMin, endMin } = place(session, timezone);
  // The grid says which day a session is on by which column it sits in, but the
  // panel is reached from search too, which jumps across days — so it names the
  // date itself rather than leaving you to remember how you got here. Noon keeps
  // the wall-clock date away from any midnight timezone edge.
  const dayText = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  // The same `@name` that links in a comment links here, through the same
  // tokenizer; the markdown is rendered first and the mentions found in its
  // prose, so one inside a code span or a link is left as written.
  const description = useMemo(
    () =>
      session.description
        ? renderMarkdown(session.description, {
            usernames: people.map((p) => p.username).filter((u): u is string => u !== null),
            hrefFor: (username) => {
              const person = personByUsername(people, username);
              return person ? `/e/${slug}/p/${person.id}` : null;
            },
          })
        : '',
    [session.description, people, slug],
  );
  const navigate = useNavigate();
  /** A mention link is app navigation, not a page load: the rendered HTML
   *  cannot hold a router `Link`, so the click is caught on its way up. */
  const followMention = (e: MouseEvent<HTMLDivElement>) => {
    const link = (e.target as HTMLElement).closest('a[data-mention]');
    if (!(link instanceof HTMLAnchorElement) || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    navigate(link.getAttribute('href') ?? '');
  };

  const submit = async () => {
    if (!body.trim() || posting) return;
    setPosting(true);
    awaited.current = {
      kind,
      body: body.trim(),
      known: new Set((contributions ?? []).map((c) => c.id)),
    };
    try {
      await onAdd(kind, body.trim(), kind === 'link' ? url.trim() : undefined);
      setBody('');
      setUrl('');
    } catch (err) {
      awaited.current = null;
      throw err;
    } finally {
      setPosting(false);
    }
  };

  /**
   * The primary way to star from the grid — the calendar blocks stay
   * display-only because their pointer handling is drag-sensitive.
   *
   * The label it used to carry ("Add to my agenda" / "On my agenda") is gone
   * from the surface and kept in `title` and `aria-label`. A filled star
   * against a hollow one already says which state it is in, and the words were
   * a full-width row of chrome at the top of a panel whose actual content —
   * the description, the notes — is what somebody opened it for. The hollow
   * outline is the affordance; the tooltip is there for anyone unsure.
   */
  const starButton =
    onToggleStar === undefined ? null : (
      <button
        type="button"
        onClick={onToggleStar}
        title={starred ? 'On my agenda — click to remove' : 'Add to my agenda'}
        aria-label={starred ? `Unstar ${session.title}` : `Star ${session.title}`}
        aria-pressed={starred}
        // The same 36px square as the sheet's own header buttons, so the three
        // read as one column rather than as a stack of different controls.
        className={`grid h-9 w-9 place-items-center rounded-full text-lg leading-none ${
          starred
            ? 'text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40'
            : 'text-stone-400 hover:bg-stone-100 hover:text-stone-600 dark:text-stone-500 dark:hover:bg-stone-800 dark:hover:text-stone-300'
        }`}
      >
        <span aria-hidden="true">{starred ? '★' : '☆'}</span>
      </button>
    );

  const chips = (
    <div className="flex flex-wrap items-center gap-1.5">
      {session.type === 'open' ? (
        <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          non-official
        </span>
      ) : (
        <span className="rounded-full bg-stone-100 dark:bg-stone-800 px-2 py-0.5 text-xs font-semibold text-stone-600 dark:text-stone-300">
          Official
        </span>
      )}
      {session.blocksOpenBooking && (
        <span
          title="While this runs, attendees cannot add a session anywhere"
          className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
        >
          Everyone should be here
        </span>
      )}
      {session.draft && (
        <span
          title="Off the schedule: only the organisers, whoever added it and the people credited on it can see it"
          className="rounded-full border border-dashed border-stone-400 dark:border-stone-500 px-2 py-0.5 text-xs font-semibold text-stone-600 dark:text-stone-300"
        >
          draft
        </span>
      )}
      {session.nostr && (
        <a
          href={`https://njump.me/${session.nostr.naddr}`}
          target="_blank"
          rel="noopener"
          title="Published to Nostr under the event’s key; opens the calendar entry"
          className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800 hover:underline dark:bg-violet-950/60 dark:text-violet-300"
        >
          on Nostr
        </a>
      )}
      {session.tagIds.map((id) => {
        const tag = tags.find((t) => t.id === id);
        if (!tag) return null;
        return (
          <TagChip key={id} color={tag.color}>
            {tag.name}
          </TagChip>
        );
      })}
    </div>
  );

  // The room and the track each open their own page. Quiet links, in the colour
  // of the text around them: they are facts about the session first.
  const placeLink = 'hover:underline focus-visible:underline';
  const roomLink = room ? (
    <Link to={`/e/${slug}/r/${room.id}`} className={placeLink}>
      {room.name}
    </Link>
  ) : (
    'unknown room'
  );
  // Named only when there is one: most events have no tracks, and "no track"
  // would be a line about nothing.
  const track = tracks.find((t) => t.id === session.trackId);
  const trackLink = track ? (
    <Link to={`/e/${slug}/t/${track.id}`} title={`Track: ${track.name}`} className={placeLink}>
      <span
        aria-hidden="true"
        className="me-1 inline-block h-2 w-2 rounded-full"
        style={{ background: track.color }}
      />
      {track.name}
    </Link>
  ) : null;

  const format = formats.find((f) => f.id === session.formatId);
  const formatLabel = format ? <FormatLabel color={format.color}>{format.name}</FormatLabel> : null;

  // One link each: a name on the bill is a person with a profile, and a
  // panel of four is four people to read about.
  const speakers =
    session.speakers.length === 0
      ? 'no speaker yet'
      : session.speakers.map((person, i) => (
          <span key={person.id}>
            {i > 0 && ', '}
            <Link
              to={`/e/${slug}/p/${person.id}`}
              className="text-blue-700 underline dark:text-blue-400"
            >
              {person.name}
            </Link>
          </span>
        ));

  const createdLine = (
    <p className="flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
      <ClockIcon className="h-3.5 w-3.5 shrink-0" />
      <span>
        Created by{' '}
        <PersonLink slug={slug} person={personByUsername(people, session.createdByName)}>
          @{session.createdByName}
        </PersonLink>{' '}
        {fmtInstant(session.createdAt, timezone)}
        {session.updatedAt !== session.createdAt && ` · edited ${relativeTime(session.updatedAt)}`}
      </span>
    </p>
  );

  const header = (
    <div className="mb-3 flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {chips}
        {/* The format sits after the title, not in the chip row above it: it
            says what the session *is*, which is a note on the title rather
            than another of the labels the session carries. */}
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-lg font-semibold leading-snug tracking-tight">{session.title}</h2>
          {formatLabel}
        </div>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
          {dayText} · {fmtMin(startMin)}–{fmtMin(endMin)} · {roomLink} ·{' '}
          {trackLink && <>{trackLink} · </>}
          {speakers}
        </p>
        {/* The speakers are who gives a session; who booked the slot is often
            somebody else — the organiser who typed in a panel, the attendee
            who pitched it — and until this line nothing on the session said
            who. It is public, like a note's byline: a session on the
            programme is a public act and its history is part of it. Where it
            shows is `isAdmin`'s business, above. */}
        {isAdmin && <div className="mt-1">{createdLine}</div>}
      </div>
      {/* The star sits under the sheet's close button rather than in a row of
          its own, which is where a control that acts on this session belongs —
          beside the other two, not stacked above the description pushing it
          down. The full page has a header of its own, below. */}
      <div className="flex shrink-0 flex-col items-end gap-1">
        {headerActions}
        {starButton}
      </div>
    </div>
  );

  const descriptionBlock = description ? (
    <div
      className={`prose-sm mb-4 leading-relaxed text-stone-700 dark:text-stone-300 [&_a]:text-blue-700 dark:[&_a]:text-blue-400 [&_a]:underline [&_code]:rounded-sm [&_code]:bg-stone-100 dark:[&_code]:bg-stone-800 [&_code]:px-1 [&_li]:ms-4 [&_li]:list-disc [&_p]:mb-2 ${
        page ? 'text-base' : 'text-sm'
      }`}
      onClick={followMention}
      // Markdown is escaped before parsing, so no author markup survives.
      dangerouslySetInnerHTML={{ __html: description }}
    />
  ) : null;

  // A surface of its own, in the sheet and on the page alike: the description
  // is the part written by a person rather than filled into fields, and a tint
  // is what sets it apart from the facts above it and the notes below.
  const descriptionBox = descriptionBlock ? (
    <div
      className={`rounded-xl bg-stone-100 dark:bg-stone-800 [&>div>:last-child]:mb-0 [&>div]:mb-0 [&_code]:bg-white dark:[&_code]:bg-stone-900 ${
        page ? 'p-4 sm:p-5' : 'px-3.5 py-3'
      }`}
    >
      {descriptionBlock}
    </div>
  ) : null;

  // The same heading on both layouts: it is what separates the session from
  // what people said about it.
  const discussionCount =
    contributions !== undefined && contributions.length > 0 ? (
      <span className="ms-2 text-sm font-normal tabular-nums text-stone-400 dark:text-stone-500">
        {contributions.length}
      </span>
    ) : null;

  // Rendered only when there are any — most sessions have no stream, and an
  // empty row would be noise on a phone in a hallway. A session can have
  // several: a main camera, a room's own feed, an interpreted channel. One
  // keeps the wording it always had; a list says which is which.
  const livestream =
    session.livestreams.length > 0 ? (
      <div className="mb-4 flex flex-col gap-1.5">
        {session.livestreams.map((stream, i) => (
          <a
            key={`${stream.url}-${i}`}
            href={stream.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-700 hover:border-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:border-stone-500"
          >
            <span aria-hidden>▶</span>
            {session.livestreams.length === 1 && stream.label.trim() === ''
              ? 'Watch the livestream'
              : stream.label.trim() || 'Watch'}
          </a>
        ))}
      </div>
    ) : null;

  const ownerActions =
    canEdit && !archived ? (
      // The sheet is narrow, so Edit takes the width Delete leaves. On the
      // page the pair sits at the end of the facts, at its own size.
      <div className={`flex gap-2 ${page ? '' : 'mb-4'}`}>
        <SecondaryButton
          className={`justify-center gap-1.5 py-1.5 ${page ? '' : 'flex-1'}`}
          onClick={onEdit}
        >
          <EditIcon className="h-3.5 w-3.5" />
          Edit session
        </SecondaryButton>
        {/* Not on the page: Delete is in the edit dialog, at the far end
            from Save, and beside Edit at reading size it was the loudest
            thing on a page somebody came to read. The sheet keeps it. */}
        {canDelete && !page && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <RemoveIcon className="h-3.5 w-3.5" />
            Delete
          </button>
        )}
      </div>
    ) : null;

  const contributionLists =
    contributions === undefined ? (
      <p className="mb-3 text-sm text-stone-400 dark:text-stone-500">Loading contributions…</p>
    ) : (
      <>
        {KINDS.map((k) => {
          const items = contributions.filter((c) => c.kind === k);
          if (items.length === 0) return null;
          // The server orders by `created_at`, so a collapsed list keeps the
          // *tail*: during a live session the newest notes are the ones being
          // read, and keeping the first three would hide exactly what the
          // panel is open for. The expander sits above the list, where the
          // rows it reveals will appear.
          const expanded = expandedKinds[k] === true;
          const hiddenCount =
            expanded || collapseAt === null ? 0 : Math.max(0, items.length - collapseAt);
          const shown = hiddenCount > 0 ? items.slice(hiddenCount) : items;
          return (
            <div key={k} className="mb-3">
              <KindHeading className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                {KIND_LABEL[k]}
                <span className="ms-1.5 font-normal tabular-nums">{items.length}</span>
              </KindHeading>
              {collapseAt !== null && items.length > collapseAt && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedKinds((prev) => ({
                      ...prev,
                      [k]: expanded ? undefined : true,
                    }))
                  }
                  className="mb-1.5 text-xs font-medium text-stone-500 underline hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
                >
                  {expanded
                    ? 'Show fewer'
                    : `Show ${hiddenCount} earlier ${pluralForm(hiddenCount, KIND_PLURAL[k])}`}
                </button>
              )}
              <ul className="space-y-1.5">
                {shown.map((c) => (
                  <li
                    key={c.id}
                    ref={c.id === justPosted ? showPosted : undefined}
                    className={`group rounded-lg px-3 py-2 text-sm transition-shadow ${
                      c.hidden ? 'bg-red-50 dark:bg-red-950/40' : 'bg-stone-50 dark:bg-stone-800'
                    } ${c.id === justPosted ? 'ring-2 ring-stone-900 dark:ring-stone-100' : ''}`}
                  >
                    {c.kind === 'link' && c.url ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-blue-700 dark:text-blue-400 underline"
                      >
                        {c.body} ↗
                      </a>
                    ) : (
                      <span className="whitespace-pre-wrap text-stone-800 dark:text-stone-200">
                        <MentionText slug={slug} people={people} text={c.body} />
                      </span>
                    )}
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-400 dark:text-stone-500">
                      <span className="truncate">
                        <PersonLink slug={slug} person={personByUsername(people, c.createdByName)}>
                          {c.createdByName}
                        </PersonLink>{' '}
                        · {relativeTime(c.createdAt)}
                        {c.hidden && ' · hidden'}
                      </span>
                      {/* Icon buttons rather than the underlined words these
                          were: two text links in a row this dense read as prose
                          and wrapped on a phone. `title` carries the wording
                          for a pointer, `aria-label` for everyone else. */}
                      <div className="ms-auto flex shrink-0 items-center gap-0.5">
                        {canModerate && (
                          <IconButton
                            onClick={() => onToggleHidden(c)}
                            aria-label={
                              c.hidden ? 'Unhide this contribution' : 'Hide this contribution'
                            }
                            title={c.hidden ? 'Unhide' : 'Hide'}
                          >
                            {c.hidden ? <UnhideIcon /> : <HideIcon />}
                          </IconButton>
                        )}
                        {canRemoveContribution(c) && (
                          <IconButton
                            onClick={() => onRemoveContribution(c.id)}
                            aria-label="Remove this contribution"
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
            </div>
          );
        })}
        {contributions.length === 0 && (
          <p className="mb-3 text-sm text-stone-400 dark:text-stone-500">
            No notes, links or questions yet.
          </p>
        )}
      </>
    );

  const composer = archived ? (
    <p className="rounded-lg bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs text-stone-500 dark:text-stone-400">
      This event is archived — it is read-only now.
    </p>
  ) : !canContribute ? (
    <p className="rounded-lg bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs text-stone-500 dark:text-stone-400">
      {upgradeUnlocksContributions
        ? `Enter the ${userLabel} password (tap your name, top right) to add notes, links and questions.`
        : 'Notes, links and questions are closed for your role in this event.'}
    </p>
  ) : (
    <div className="rounded-xl border border-stone-200 dark:border-stone-700 p-3">
      <div className="mb-2 flex gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
              kind === k
                ? 'bg-stone-900 dark:bg-stone-100 dark:text-stone-900 text-white'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            {k}
          </button>
        ))}
      </div>
      {/* Send sits inside the field, in its bottom corner, the way a message
          composer has it: the action belongs to the text it sends, and a row
          of its own under the field put it nearer the link input than the
          words. `pe-12` keeps the text from running under it. The name is
          what the button is called — `title` for a pointer, `aria-label` for
          everyone else — because which name you post under is worth being
          able to check (it is the event's, not the instance's). */}
      <div className="relative">
        <MentionTextArea
          people={people}
          value={body}
          onValueChange={setBody}
          rows={page ? 3 : 2}
          maxLength={2000}
          placeholder={kind === 'link' ? 'Link label' : `Add a ${kind}…`}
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
      {kind === 'link' && (
        <ControlShell className="mt-1.5">
          <TextInput
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            inputMode="url"
          />
        </ControlShell>
      )}
      {people.some((p) => p.username !== null) && (
        <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
          Type <span className="font-medium">@</span> to mention someone.
        </p>
      )}
    </div>
  );

  if (!page) {
    return (
      <>
        {header}
        {descriptionBox && <div className="mb-4">{descriptionBox}</div>}
        {livestream}
        {ownerActions}
        <section
          aria-labelledby={discussionId}
          className="border-t border-stone-200 pt-4 dark:border-stone-700"
        >
          <h3 id={discussionId} className="mb-3 text-sm font-semibold tracking-tight">
            Discussion
            {discussionCount}
          </h3>
          {contributionLists}
          {composer}
        </section>
      </>
    );
  }

  // One centred column, in two cards: the session, then what people said
  // about it. It was two columns from `lg` — discussion on the left, the
  // composer and Edit in a rail on the right — which put a third of the width
  // behind a box that is empty until you type in it and left the description
  // sharing a line with a button. A session is read top to bottom, so it is
  // laid out that way at every width, at a measure a paragraph reads well at.
  //
  // The composer comes before the lists: with no rail to hold it, under the
  // lists would be under a hundred notes.
  const fact = 'min-w-0 px-0 py-3 sm:px-4 sm:py-0 sm:first:ps-0 sm:last:pe-0';
  const factLabel =
    'text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500';
  const factValue = 'mt-0.5 text-sm font-medium text-stone-900 dark:text-stone-100';
  const card =
    'rounded-2xl border border-stone-200 bg-white p-5 sm:p-8 dark:border-stone-700 dark:bg-stone-900';
  return (
    <div className="space-y-4">
      <article className={card}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{chips}</div>
          <div className="-me-2 -mt-2 shrink-0">{starButton}</div>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
            {session.title}
          </h1>
          {formatLabel}
        </div>
        <dl
          className={`mt-5 grid divide-y divide-stone-200 border-y border-stone-200 sm:divide-x sm:divide-y-0 sm:py-4 dark:divide-stone-700 dark:border-stone-700 ${
            trackLink ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          <div className={fact}>
            <dt className={factLabel}>When</dt>
            <dd className={`${factValue} tabular-nums`}>
              {dayText} · {fmtMin(startMin)}–{fmtMin(endMin)}
            </dd>
          </div>
          <div className={fact}>
            <dt className={factLabel}>Where</dt>
            <dd className={factValue}>{roomLink}</dd>
          </div>
          {trackLink && (
            <div className={fact}>
              <dt className={factLabel}>Track</dt>
              <dd className={factValue}>{trackLink}</dd>
            </div>
          )}
          <div className={fact}>
            <dt className={factLabel}>
              {pluralForm(session.speakers.length, { one: 'Speaker', other: 'Speakers' })}
            </dt>
            <dd className={factValue}>{speakers}</dd>
          </div>
        </dl>
        {descriptionBox && <div className="mt-6">{descriptionBox}</div>}
        {livestream && <div className="mt-6 [&>div]:mb-0">{livestream}</div>}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {createdLine}
          {ownerActions}
        </div>
      </article>

      <section aria-labelledby={discussionId} className={card}>
        <h2 id={discussionId} className="mb-4 text-lg font-semibold tracking-tight">
          Discussion
          {discussionCount}
        </h2>
        <div className="mb-6">{composer}</div>
        <div className="[&>*:last-child]:mb-0">{contributionLists}</div>
      </section>
    </div>
  );
}
