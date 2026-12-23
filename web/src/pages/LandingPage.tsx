import { Link } from 'react-router-dom';
import { GitHubMark } from '../components/icons';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { linkClass } from '../components/ui';
import { BoardPreview } from './BoardPreview';

/** Where the code lives. Same answer the About dialog gives, asked here by
 *  someone who has not gone through a login page yet. */
const REPO_URL = 'https://github.com/marceljay/LibreSesh';

/**
 * The landing page's own buttons.
 *
 * Deliberately *not* `primaryButtonClass` / `secondaryButtonClass`. Those are
 * the app's inline controls: 38px tall, `text-xs`, `rounded-lg`, sized to line
 * up beside a field in a toolbar. That restraint is right inside an event —
 * it is a working tool and the schedule is the thing you look at — and it is
 * wrong here, where the buttons *are* the content and the page has one job,
 * which is to be walked into by someone who has never seen it.
 *
 * So: bigger box, softer corner, a real shadow, and a hover that lifts. The
 * lift is off under `prefers-reduced-motion` — it is decoration, and this is
 * the one page a first-time visitor meets, which is exactly the audience whose
 * setting should be honoured. Focus is the global `:focus-visible` ring from
 * `index.css`; nothing here re-adds one.
 */
const ctaShape =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold no-underline ' +
  'transition duration-150 hover:-translate-y-0.5 active:translate-y-0 ' +
  'motion-reduce:transform-none motion-reduce:transition-none';

const ctaPrimaryClass =
  `${ctaShape} px-5 py-3 text-sm shadow-sm bg-stone-900 text-white hover:bg-stone-800 hover:shadow-lg ` +
  'dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white';

const ctaSecondaryClass =
  `${ctaShape} px-5 py-3 text-sm shadow-xs border border-stone-300 bg-white text-stone-800 hover:border-stone-400 hover:shadow-md ` +
  'dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:border-stone-500';

type Feature = { title: string; text: string; icon: React.ReactNode };

/**
 * One glyph per feature, drawn to the convention in `components/icons.tsx`:
 * a 16×16 box, a 1.6 stroke, `currentColor`. They live here and not there
 * because nothing else uses them — that file is the app's controls, and
 * these are illustrations for one page. Decorative: the card's title is the
 * name, so the tile is hidden from assistive tech.
 */
function FeatureIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 items-center justify-center rounded-lg bg-highlight/40 text-stone-900 dark:bg-highlight/15 dark:text-highlight"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </span>
  );
}

/**
 * The feature lists below the hero. The same ground as README §Features, cut
 * to one line each: the README is read by someone deciding whether to deploy,
 * this by someone deciding whether to keep scrolling. A feature added there
 * does not have to be added here.
 */
const FOR_EVERYONE: Feature[] = [
  {
    title: 'A live schedule',
    // A grid with a header row — the schedule.
    icon: (
      <FeatureIcon>
        <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
        <path d="M2.5 6.5h11M6.5 6.5v7" />
      </FeatureIcon>
    ),
    text: 'Grid and list views, a line showing what is on now, search, and filters by room, track and tag.',
  },
  {
    title: 'Your own agenda',
    // A star — the same mark a starred session carries.
    icon: (
      <FeatureIcon>
        <path d="m8 2.2 1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6z" />
      </FeatureIcon>
    ),
    text: 'Star sessions, get warned when two of them clash, and take the result into your calendar app.',
  },
  {
    title: 'Sessions from attendees',
    // A plus in a dashed box — an open slot being claimed.
    icon: (
      <FeatureIcon>
        <rect x="2.5" y="2.5" width="11" height="11" rx="2" strokeDasharray="2 2.4" />
        <path d="M8 5.5v5M5.5 8h5" />
      </FeatureIcon>
    ),
    text: 'Draw a session straight onto the grid, or pitch an idea and let others register interest.',
  },
  {
    title: 'Notes, links and questions',
    // A speech bubble.
    icon: (
      <FeatureIcon>
        <path d="M2.5 4A1.5 1.5 0 0 1 4 2.5h8A1.5 1.5 0 0 1 13.5 4v5.5A1.5 1.5 0 0 1 12 11H7l-3 2.5V11a1.5 1.5 0 0 1-1.5-1.5z" />
      </FeatureIcon>
    ),
    text: 'Every session has a place for them, so the conversation stays with the session.',
  },
  {
    title: 'Mentions and notifications',
    // A bell.
    icon: (
      <FeatureIcon>
        <path d="M4 11V7.5a4 4 0 0 1 8 0V11l1 1.5H3zM6.75 14.25h2.5" />
      </FeatureIcon>
    ),
    text: 'Hear when someone mentions you or a session you starred moves. Nothing is sent by email.',
  },
  {
    title: 'Series and formats',
    // Two arrows in a loop — a session that repeats.
    icon: (
      <FeatureIcon>
        <path d="M3 7V6a2 2 0 0 1 2-2h7.5M10.5 2l2 2-2 2" />
        <path d="M13 9v1a2 2 0 0 1-2 2H3.5M5.5 14l-2-2 2-2" />
      </FeatureIcon>
    ),
    text: 'Repeat a session across several days, and say what it is: a talk, a workshop, a panel, a jam.',
  },
];

const FOR_ORGANISERS: Feature[] = [
  {
    title: 'Your programme, your structure',
    // Three columns of different lengths — rooms on the grid.
    icon: (
      <FeatureIcon>
        <path d="M2.5 3.5h3v9h-3zM6.5 3.5h3v5.5h-3zM10.5 3.5h3v7.5h-3z" />
      </FeatureIcon>
    ),
    text: 'Define rooms, tracks, tags, formats and breaks, then drag and resize sessions on the grid.',
  },
  {
    title: 'Keynotes that hold the floor',
    // A flag.
    icon: (
      <FeatureIcon>
        <path d="M4 14V2.5M4 3h8.5l-2 2.75 2 2.75H4" />
      </FeatureIcon>
    ),
    text: 'Mark a session as one everyone should be at, and attendees cannot book against it.',
  },
  {
    title: 'Roles and permissions',
    // A key.
    icon: (
      <FeatureIcon>
        <circle cx="5.5" cy="10.5" r="3" />
        <path d="M7.7 8.3 13 3M11 5l1.5 1.5" />
      </FeatureIcon>
    ),
    text: 'Viewers, attendees, speakers, organisers. Which role may do what is set per event.',
  },
  {
    title: 'Moderation and undo',
    // An arrow turning back — undo.
    icon: (
      <FeatureIcon>
        <path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4 3 6.5 5.5 9" />
      </FeatureIcon>
    ),
    text: 'Hide any contribution, restore deleted sessions from the trash, and see every change by name in the audit log.',
  },
  {
    title: 'Backup and re-use',
    // An arrow down onto a line — export.
    icon: (
      <FeatureIcon>
        <path d="M8 2.5V10M5 7.5l3 3 3-3M3 13.5h10" />
      </FeatureIcon>
    ),
    text: 'Export an event as JSON and import it again to run the next edition.',
  },
  {
    title: 'Announcements',
    // A megaphone.
    icon: (
      <FeatureIcon>
        <path d="M2.5 6.5v3h2l5 3v-9l-5 3zM12 6.5a2.5 2.5 0 0 1 0 3" />
      </FeatureIcon>
    ),
    text: 'Post what is coming up into the event\u2019s Telegram group, or publish the programme to Nostr.',
  },
];

function FeatureGroup({ heading, features }: { heading: string; features: Feature[] }) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
        {heading}
      </h3>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature) => (
          <li
            key={feature.title}
            className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900"
          >
            {feature.icon}
            <p className="mt-3 font-semibold">{feature.title}</p>
            <p className="mt-1 text-sm leading-6 text-stone-600 dark:text-stone-300">
              {feature.text}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The front door.
 *
 * `/` used to be the list of every event on the instance, which said nothing
 * about what LibreSesh is — the explanation lived in the About dialog, behind
 * a "?" you only reach once you are already inside an event. It also meant a
 * public instance published its whole event list to anyone who loaded the
 * root. This page answers "what is this" first and links to the list, which
 * now lives at `/events`; the list is still one click away for the people who
 * actually want it (an organiser on their own box, mostly).
 *
 * Copy and layout come from the design draft in `_planning`. What that draft
 * shows as a flat screenshot is `BoardPreview` here instead — see the note
 * there for why.
 *
 * **New event and Import are not on this page at all.** They were two
 * link-coloured words in the footer, then a block explaining that both want
 * the *instance* password (SPEC §3.3) — the server owner's, which almost
 * nobody loading this page has. The explanation was the tell: a front door
 * that has to define a password nobody attending an event will ever meet is
 * answering a question its audience did not ask, and spends the attention of
 * every visitor to reassure one. `/events` already carries both buttons, and
 * whoever deployed this box is going there anyway — so the caveat lives next
 * to them there, and this page keeps its one job.
 */
export function LandingPage() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-5xl flex-col gap-8 px-4 py-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* The logo artwork carries the wordmark and the tagline, so the page's
            real heading is the one below it, not this. */}
        <Logo animate className="h-11 w-auto sm:h-14" />
        <div className="ms-auto">
          <ThemeToggle />
        </div>
      </header>

      {/* `grid-cols-1` is not a no-op. A grid with no template gets one `auto`
          column, and an auto track is at least as wide as the widest thing in
          it that cannot break. The preview's address bar cannot: `truncate`
          is `white-space: nowrap`, and its `min-w-0` only lets the *flex row*
          squeeze it — the row's own minimum size still counts the whole URL.
          On a phone that made the column some 400px wide, the page with it,
          and the right edge sat past the screen: you zoomed out to see it.
          `html { overflow-x: clip }` should have hidden the excess and did
          not on the phone this was seen on. `grid-cols-1` is
          `minmax(0, 1fr)`, the same as `lg:grid-cols-2` per column — the
          track is the width that is there, and the rows inside already know
          how to take the squeeze (the address truncates, the cards truncate,
          the buttons wrap). */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-x-14">
        <div className="flex flex-col gap-6">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {/* The brand colour, on the two words that are the claim. `--color-highlight` is the same yellow the board
                marks the current session with. */}
            <span className="underline decoration-highlight decoration-4 underline-offset-4">
              Live schedule
            </span>{' '}
            for (un)conferences and other community-focused events
          </h1>

          <p className="max-w-[42ch] text-base leading-7 text-stone-600 dark:text-stone-300">
            One shared schedule. Attendees add sessions and pitch ideas, you set the rooms and
            tracks. No sign-up. No ads. Free, open source and privacy-friendly.
          </p>

          <div className="flex flex-wrap gap-3">
            {/* `inline-flex items-center` lives in `ctaShape` rather than on
                each of these: an `<a>` and a router `<Link>` are inline, so a
                button's vertical padding would not size their box. */}
            <Link to="/events" className={ctaPrimaryClass}>
              Browse events on this instance
            </Link>
            {/* `noreferrer` with `noopener`: a link out should not hand the
                destination the address it came from. */}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={ctaSecondaryClass}
            >
              <GitHubMark className="h-4 w-4" />
              Self-host it
            </a>
          </div>

          {/* A plain in-page anchor, not a router link: the features are
              further down this same document. */}
          <a href="#features" className={`${linkClass} text-sm font-medium`}>
            See what it can do &darr;
          </a>

          {/* Most people who load this page were handed a link to one event and
              nothing else. Tell them they are already done rather than making
              them hunt for their event in a list they have no business in. */}
          <p className="max-w-[46ch] text-sm leading-6 text-stone-500 dark:text-stone-400">
            Holding a link to an event? Open it — that link is the whole way in. You will be asked
            for the event&rsquo;s password once, and nothing else.
          </p>
        </div>

        <BoardPreview />
      </div>

      <section
        id="features"
        aria-labelledby="features-heading"
        className="flex scroll-mt-8 flex-col gap-8 border-t border-stone-200 pt-10 dark:border-stone-700"
      >
        <div className="flex flex-col gap-2">
          <h2 id="features-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Everything an event day needs
          </h2>
          <p className="max-w-[60ch] text-base leading-7 text-stone-600 dark:text-stone-300">
            Built for events where the programme changes while it is happening.
          </p>
        </div>

        <FeatureGroup heading="For everyone at the event" features={FOR_EVERYONE} />
        <FeatureGroup heading="For organisers" features={FOR_ORGANISERS} />

        {/* The cards are a selection. The whole list has a page, so that it
            has an address someone can be sent. */}
        <Link to="/features" className={`${linkClass} self-start text-sm font-semibold`}>
          See the full feature list &rarr;
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-700 dark:bg-stone-900">
          <div>
            <p className="font-semibold">Free. No ads. Open source.</p>
            <p className="mt-1 text-sm leading-6 text-stone-600 dark:text-stone-300">
              Run it on your own server and your event&rsquo;s data stays with you.
            </p>
          </div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={ctaSecondaryClass}
          >
            <GitHubMark className="h-4 w-4" />
            Get it on GitHub
          </a>
        </div>
      </section>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-stone-200 pt-5 text-xs text-stone-500 dark:border-stone-700 dark:text-stone-400">
        <span>Two links, two roles: viewers read the board, attendees add sessions.</span>
        {/* The licence and the source, together, at the bottom — where a
            project's provenance is looked for. The mark rather than the word
            because a logo is recognised before it is read, and this is the
            claim in the paragraph above ("open source") being made good. */}
        <span className="flex items-center gap-4">
          <span>MIT licensed</span>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkClass} inline-flex items-center gap-1.5 font-medium no-underline hover:underline`}
          >
            <GitHubMark className="h-4 w-4" />
            Source on GitHub
          </a>
        </span>
      </footer>
    </div>
  );
}
