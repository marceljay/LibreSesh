import { errorText } from '../lib/errorText';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { EventDto, PersonDto, Role } from '@shared/types';
import { api } from '../lib/api';
import { uid } from '../lib/format';
import { AboutModal } from './About';
import { DeviceLinkModal } from './DeviceLink';
import { DevicesIcon, SettingsIcon } from './icons';
import { DesignSwitch } from './DesignSwitch';
import { ThemeToggle } from './ThemeToggle';
import { RoleBadge, useToast } from './ui';

const itemClass =
  'block w-full px-3 py-2 text-start text-xs font-medium text-stone-700 ' +
  'hover:bg-stone-100 focus-visible:bg-stone-100 focus:outline-hidden disabled:opacity-40 ' +
  'dark:text-stone-200 dark:hover:bg-stone-800 dark:focus-visible:bg-stone-800';

export interface ProfileMenuProps {
  /** What you go by *in this event* — names are unique per event, so this is
   *  not necessarily `Me.displayName`. */
  displayName: string;
  slug: string;
  /** The event, for its design and whether a person may pick their own. */
  event: EventDto;
  role: Role;
  userLabel: string;
  /** The event's roster, used to find the caller's own profile. */
  people: PersonDto[];
  /**
   * Your UID — the code every role, star and authorship of yours hangs off.
   * Shown only to you, and never on a public profile: it is the same code at
   * every event on this instance, so putting it beside a name would link the
   * "Ada" at one event to the "A. Lovelace" at another, which is the precise
   * thing per-event names exist to prevent.
   */
  publicId: string;
  /** Opens the calendar modal on one of its two halves. */
  /** Opens the calendar dialog at one of its halves. The menu only ever asks
   *  for the top one now — the dialog holds both, and "Subscribe" as a second
   *  menu row said the same word twice for the same dialog. */
  onCalendar: (section: 'download' | 'subscribe') => void;
  onSignOut: () => void;
  /** Starts the coach-mark tour. It used to hang off its own "?" in the
   *  header; that slot belongs to the notification bell now, and a tour is
   *  asked for once, which is exactly what a menu is for. Only the schedule
   *  has one; the row is left out where there is nothing to start. */
  onTour?: () => void;
  /** Asked before the menu takes you to another page. Manage Event's
   *  Settings tab has unsaved edits to lose; nowhere else objects. */
  beforeNavigate?: () => Promise<boolean>;
  /** Whether *this event* is one of the demo fixtures — never the instance's
   *  `demoMode`, which is also on for the real events a demo instance hosts. */
  demoEvent: boolean;
}

/**
 * The "you" chip in the header, and the menu behind it (SPEC §7.5). Everything
 * here is personal to you: your profile, your calendar links, and the way out.
 * Your display name is edited on the profile page and your role follows the
 * event password an organiser issued — neither belongs on a dropdown, where a
 * stray click could change who you are.
 */
export function ProfileMenu({
  displayName,
  slug,
  event,
  role,
  userLabel,
  people,
  publicId,
  onCalendar,
  onSignOut,
  onTour,
  beforeNavigate,
  demoEvent,
}: ProfileMenuProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Dismiss on an outside press or Escape. Escape hands focus back to the chip
  // rather than dropping a keyboard user at the top of the document.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Focus the first item on open, so the menu is usable without a mouse.
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  const arrowKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const from = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? from + 1 : from - 1;
    all[(to + all.length) % all.length]?.focus();
  };

  /** Leave for `to`, unless the page has a reason to keep you. */
  const go = async (to: string) => {
    if (beforeNavigate && !(await beforeNavigate())) return;
    setOpen(false);
    navigate(to);
  };

  /** Jump to your own profile, creating an empty one first if you have none. */
  const openProfile = async () => {
    if (busy) return;
    const mine = people.find((p) => p.isMine);
    if (mine) {
      await go(`/e/${slug}/p/${mine.id}`);
      return;
    }
    setBusy(true);
    try {
      const created = await api.updateMyProfile(slug, {});
      await go(`/e/${slug}/p/${created.id}`);
    } catch (err) {
      toast.show(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative" ref={wrap}>
      <button
        ref={trigger}
        type="button"
        data-tour="identity"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium hover:border-stone-400 dark:border-stone-600 dark:bg-stone-900 dark:hover:border-stone-500"
      >
        <span className="max-w-24 truncate">{displayName}</span>
        <RoleBadge role={role} userLabel={userLabel} />
      </button>

      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label="Your account"
          onKeyDown={arrowKeys}
          className="absolute end-0 z-40 mt-1 w-48 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg dark:border-stone-700 dark:bg-stone-900"
        >
          <div className="border-b border-stone-100 px-3 pb-2 pt-1 dark:border-stone-800">
            <p className="truncate text-xs font-semibold">{displayName}</p>
            {publicId !== '' && (
              <p
                title="Your identity on this instance. Quote it to an organiser if two people here share a name."
                className="font-mono text-xs text-stone-400 dark:text-stone-500"
              >
                ({uid(publicId)})
              </p>
            )}
          </div>
          {/* The one row here that is not about you. It was a button on the
              schedule's toolbar, which only the schedule has; the menu is on
              every page of the event, so this is also the way back to Manage
              Event from a session, the agenda or a profile. `go` asks the page
              first, the same as every other row that leaves it. */}
          {role === 'admin' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => void go(`/e/${slug}/admin`)}
                className={itemClass}
              >
                <span className="inline-flex items-center gap-1.5">
                  <SettingsIcon className="h-3.5 w-3.5" />
                  Manage Event
                </span>
              </button>
              <div
                role="separator"
                className="my-1 border-t border-stone-200 dark:border-stone-700"
              />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => void openProfile()}
            disabled={busy}
            className={itemClass}
          >
            View / edit profile
          </button>
          {/* First, and above the exports: it is the thing this menu is
              opened for during an event, and the two calendar items below are
              ways of taking the same list somewhere else. */}
          <button
            type="button"
            role="menuitem"
            onClick={() => void go(`/e/${slug}/agenda`)}
            className={itemClass}
          >
            My agenda
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onCalendar('download');
            }}
            className={itemClass}
          >
            Calendar
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setLinking(true);
            }}
            className={itemClass}
          >
            {/* The same two-device glyph as the login page's "I'm already here on
                another device": this item mints the phrase that door takes,
                and a plain row of text between Calendar and Theme was the
                one thing in the menu nobody found. */}
            <span className="inline-flex items-center gap-1.5">
              <DevicesIcon className="h-3.5 w-3.5" />
              Link another device
            </span>
          </button>
          <div role="separator" className="my-1 border-t border-stone-200 dark:border-stone-700" />
          {/* Deliberately not a menuitem: picking a theme is a setting you
              adjust and look at, so the menu stays open while you do. */}
          <div className="px-3 py-2">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
              Theme
            </p>
            <ThemeToggle fullWidth />
            {/* Only while the organiser lets people choose. Yours alone, and
                kept in this browser: nobody else's view changes. */}
            {event.designOverridable && (
              <>
                <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                  Design
                </p>
                <DesignSwitch event={event} />
              </>
            )}
          </div>
          <div role="separator" className="my-1 border-t border-stone-200 dark:border-stone-700" />
          {/* The two halves of what used to be the header's "?": a tour you
              ask for, and what this thing is. Their own group, because unlike
              everything above they are about the app rather than about you. */}
          {onTour && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onTour();
              }}
              className={itemClass}
            >
              Take the tour
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setAbout(true);
            }}
            className={itemClass}
          >
            About LibreSesh
          </button>
          <div role="separator" className="my-1 border-t border-stone-200 dark:border-stone-700" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className={itemClass}
          >
            Sign out
          </button>
        </div>
      )}

      {linking && <DeviceLinkModal onClose={() => setLinking(false)} />}
      {about && <AboutModal demoEvent={demoEvent} onClose={() => setAbout(false)} />}
    </div>
  );
}
