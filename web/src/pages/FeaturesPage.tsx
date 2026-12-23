import { Link } from 'react-router-dom';
import { GitHubMark } from '../components/icons';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { linkClass } from '../components/ui';

const REPO_URL = 'https://github.com/marceljay/LibreSesh';

type Group = { heading: string; items: string[] };

/**
 * The long list. The landing page shows twelve cards chosen to be read in a
 * glance; this is what stands behind them, one line per thing a person could
 * tell apart from the next. It follows README §Features and §Roles, and is
 * written from them: a line here names something the app does today, not
 * something planned.
 */
const GROUPS: Group[] = [
  {
    heading: 'The schedule',
    items: [
      'Grid view with one column per room, and a list view',
      'A line across the grid at the current time, with running sessions marked "now"',
      'Changes appear for everyone at once, without reloading',
      'Search across every day of the event',
      'Filters by room, track and tag',
      'A filtered view is a link you can send to someone',
      'A page per track and a full page per session',
      'Light and dark theme, on a phone or a laptop',
    ],
  },
  {
    heading: 'Your agenda',
    items: [
      'Star the sessions you want to attend',
      'A warning when two starred sessions clash',
      'Export your agenda as a calendar file',
      'Subscribe to it from your calendar app, so it stays up to date',
    ],
  },
  {
    heading: 'Sessions and pitches',
    items: [
      'Attendees draw a session straight onto the grid, in any room open for booking',
      'Pitch a session without a room or a time',
      'A pitch can state its format, its length and when it would like to run',
      'Others register interest in a pitch',
      'Organisers place the popular pitches on the grid',
      'Formats such as talk, workshop, panel or jam; each event defines its own list',
      'Series: one session on several days, edited one at a time, from one day on, or all together',
      'Notes, links and questions on every session',
    ],
  },
  {
    heading: 'People and notifications',
    items: [
      'Speaker and host profiles with a bio',
      'A display name per event, unique within it',
      'Write @name in a comment, a description or a bio to link to a person and tell them',
      'A notification when a session you starred or speak at moves',
      'A notification when your pitch gets a slot',
      'Every kind of notification is a switch you own',
      'Nothing is sent by email',
    ],
  },
  {
    heading: 'Getting in',
    items: [
      'No accounts and no app to install: a link and the event password are enough',
      'The password you type decides your role: viewer, attendee or organiser',
      'Speakers get a personal four-word code, as a link or a QR code',
      'A schedule is never public; reading it needs at least the viewer password',
    ],
  },
  {
    heading: 'Running the event',
    items: [
      'Define your own rooms, tracks, tags, formats and breaks',
      'Drag, resize and rearrange sessions on the grid',
      'Keynotes that hold the floor: attendees cannot book against them',
      'Permissions per event: decide what each role may do',
      'Merge duplicate people',
      'Hide any contribution',
      'Restore deleted sessions and contributions from the trash',
      'An audit log of every change, by name, with failed sign-ins; nobody can edit it',
    ],
  },
  {
    heading: 'Beyond the day',
    items: [
      'Export an event as JSON, part by part',
      'Import an export to run the event again',
      'Post what is coming up into the event\u2019s Telegram group',
      'Publish the programme to Nostr',
      'Invite someone to create an event on your instance with a link that works once',
    ],
  },
  {
    heading: 'Open and yours',
    items: [
      'Free to use, with no ads',
      'Open source under the MIT licence',
      'Self-hosted: run it on your own server and the data stays there',
    ],
  },
];

/** A tick in the brand yellow's tile, the same treatment as the landing
 *  page's feature icons. Decorative: the list item's text is the content. */
function Tick() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-highlight/40 text-stone-900 dark:bg-highlight/15 dark:text-highlight"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m3.5 8.5 3 3 6-7" />
      </svg>
    </span>
  );
}

/**
 * `/features`: every feature, grouped, as plain lists.
 *
 * A page of its own and not a dialog on the landing page, so that it has an
 * address: "does it do calendar export?" is answered by sending a link. It
 * fetches nothing, for the same reason the landing page does not.
 */
export function FeaturesPage() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-5xl flex-col gap-8 px-4 py-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link to="/" className="flex shrink-0 items-center" aria-label="LibreSesh home">
          <Logo className="h-11 w-auto sm:h-14" />
        </Link>
        <div className="ms-auto">
          <ThemeToggle />
        </div>
      </header>

      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          All{' '}
          <span className="underline decoration-highlight decoration-4 underline-offset-4">
            features
          </span>
        </h1>
        <p className="max-w-[60ch] text-base leading-7 text-stone-600 dark:text-stone-300">
          Everything LibreSesh does today, for the people at an event and the people running it.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {GROUPS.map((group) => (
          <section
            key={group.heading}
            className="rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-700 dark:bg-stone-900"
          >
            <h2 className="text-lg font-bold tracking-tight">{group.heading}</h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {group.items.map((item) => (
                <li
                  key={item}
                  className="flex gap-2.5 text-sm leading-6 text-stone-700 dark:text-stone-300"
                >
                  <Tick />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-stone-200 pt-5 text-xs text-stone-500 dark:border-stone-700 dark:text-stone-400">
        <Link to="/" className={`${linkClass} font-medium no-underline hover:underline`}>
          &larr; Back to the start page
        </Link>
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
