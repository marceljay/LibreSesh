import { plural } from '../lib/plural';
import { errorText } from '../lib/errorText';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DEFAULT_DESIGN, type Design, DESIGNS, designLabel, parseDesign } from '@shared/designs';
import {
  DEFAULT_SESSION_COLOR,
  effectiveSessionColor,
  parseSessionColor,
  SESSION_COLORS,
  type SessionColor,
  sessionColorLabel,
} from '@shared/sessionColor';
import {
  DEFAULT_VOTE_CREDITS,
  PITCH_VOTING_MODES,
  maxVotes,
  parsePitchVoting,
  type PitchVoting,
} from '@shared/pitchVoting';
import type { EventDto, ViewMode } from '@shared/types';

import { api } from '../lib/api';
import { fmtMin } from '../lib/format';
import { useEventData } from '../lib/useEventData';
import { useMe } from '../lib/useMe';
import { EventBar } from '../components/EventBar';
import { TimeField } from '../components/TimeField';

import { PasswordNote } from '../components/PasswordNote';
import { SETTINGS_INFO } from '../lib/settingsInfo';
import {
  auditKeepField,
  voteCreditsField,
  numberFieldMessage,
  parseNumberField,
  weekRailFromField,
  type NumberFieldError,
} from '../lib/numberField';

/** "<field>: <problem>" as one template with two named parts, rather than the
 *  message lowercased and glued onto a label — casing is language-specific
 *  (German capitalises nouns), so it is not ours to change. */
const fieldProblem = (field: string, error: NumberFieldError): string =>
  `${field}: ${numberFieldMessage(error)}`;
import { AdminTelegram } from './AdminTelegram';
import { AdminNostr } from './AdminNostr';
import { AdminPermissions } from './AdminPermissions';
import { AdminSearch } from './AdminSearch';
import { ADMIN_TABS, type AdminSetting, type AdminTabId } from '../lib/adminSearch';
import { settingsChanged } from '../lib/settingsDraft';
import { AdminBackup } from './AdminBackup';
import { AdminAudit } from './AdminAudit';
import { AdminInvite } from './AdminInvite';
import { AdminPeople, usePeopleView } from './AdminPeople';
import { AdminProgramme } from './AdminProgramme';
import { AdminTrash } from './AdminTrash';
import { DAYS } from './adminNouns';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  BackLink,
  ControlShell,
  EmptyState,
  Field,
  FormError,
  FormGrid,
  FormStack,
  NumberField,
  PrimaryButton,
  SecondaryButton,
  FieldGroup,
  Section,
  Spinner,
  TextInput,
  Toggle,
  linkClass,
  useConfirm,
  useToast,
} from '../components/ui';

/** The tabs and everything findable inside them live together in one index, so
 *  the search box and the tab bar cannot disagree about what this page holds. */
const TABS = ADMIN_TABS;

type TabId = AdminTabId;

/** How long a jumped-to setting keeps its ring. Long enough to catch the eye
 *  after the scroll settles, short enough not to look like an error state. */
const FLASH_MS = 1800;

/** The line between one group of settings and the next. */
const GROUP_RULE = 'border-t border-stone-200 pt-5 dark:border-stone-700';

/** The two ways a board is voted on, as the Settings list names them. */
const VOTING_LABELS: Record<PitchVoting, string> = {
  interest: 'Interest — one click per pitch',
  quadratic: 'Quadratic — a budget of credits',
};

const VOTES = { one: 'vote', other: 'votes' };

/**
 * Marks a setting so the search box can scroll to it and ring it.
 *
 * Declared here rather than inside `AdminPage` on purpose: a component defined
 * during render is a new type on every render, so React would unmount and
 * remount everything inside it — which in a form means losing focus and the
 * caret mid-word. `scroll-mt-24` keeps the scrolled-to field clear of the
 * sticky heading above it.
 */
function SettingAnchor({
  id,
  flashed,
  children,
}: {
  id: string;
  flashed: string | null;
  children: React.ReactNode;
}) {
  return (
    <div
      id={`setting-${id}`}
      className={`scroll-mt-24 rounded-xl transition-shadow duration-300 ${
        flashed === id ? 'ring-2 ring-highlight' : ''
      }`}
    >
      {children}
    </div>
  );
}

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

/** Rooms, tags, passwords and event settings — admin only (SPEC §7.1). */
export function AdminPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const data = useEventData(slug);
  const { me } = useMe();

  const peopleView = usePeopleView();

  const bundle = data.bundle;
  const event = bundle?.event;

  const [name, setName] = useState('');
  const [slugField, setSlugField] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dayStart, setDayStart] = useState('');
  const [dayEnd, setDayEnd] = useState('');
  const [weekRailFrom, setWeekRailFrom] = useState('8');
  const [auditKeep, setAuditKeep] = useState('1000');
  const [defaultView, setDefaultView] = useState<ViewMode>('list');
  const [showOfficialBadge, setShowOfficialBadge] = useState(false);
  const [pitchesEnabled, setPitchesEnabled] = useState(true);
  const [pitchDiscussionsEnabled, setPitchDiscussionsEnabled] = useState(true);
  const [pitchVoting, setPitchVoting] = useState<PitchVoting>('interest');
  const [pitchVoteCredits, setPitchVoteCredits] = useState(String(DEFAULT_VOTE_CREDITS));
  const [design, setDesign] = useState<Design>(DEFAULT_DESIGN);
  const [designOverridable, setDesignOverridable] = useState(true);
  const [sessionColor, setSessionColor] = useState<SessionColor>(DEFAULT_SESSION_COLOR);
  const [userRoleLabel, setUserRoleLabel] = useState('');
  const [viewerPassword, setViewerPassword] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  // Holds the slug the settings form was filled from. Navigating from one
  // event's admin page to another's re-renders this same component instance,
  // so a plain boolean latch would leave the previous event's values in the
  // form.
  const [loadedForSlug, setLoadedForSlug] = useState<string | null>(null);

  const tabParam = searchParams.get('tab');
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'programme';
  const setTab = useCallback(
    (next: TabId) => {
      // replace, not push: flicking through tabs shouldn't fill the back button.
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === 'programme') params.delete('tab');
          else params.set('tab', next);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  /** The Settings form as the saved event has it — on first load, and again
   *  when an organiser leaves the tab choosing to drop their edits. */
  const loadSettingsFrom = useCallback((saved: NonNullable<typeof event>) => {
    setName(saved.name);
    setSlugField(saved.slug);
    setStartDate(saved.startDate);
    setEndDate(saved.endDate);
    setDayStart(fmtMin(saved.dayStartMin));
    setDayEnd(fmtMin(saved.dayEndMin));
    setWeekRailFrom(String(saved.weekRailFrom));
    setAuditKeep(String(saved.auditKeep));
    setDefaultView(saved.defaultView);
    setShowOfficialBadge(saved.showOfficialBadge);
    setPitchesEnabled(saved.pitchesEnabled);
    setPitchDiscussionsEnabled(saved.pitchDiscussionsEnabled);
    setPitchVoting(saved.pitchVoting);
    setPitchVoteCredits(String(saved.pitchVoteCredits));
    setDesign(saved.design);
    setDesignOverridable(saved.designOverridable);
    setSessionColor(saved.sessionColor);
    setUserRoleLabel(saved.userRoleLabel);
    setViewerPassword('');
    setUserPassword('');
    setAdminPassword('');
  }, []);

  /** Tracks or formats chosen for the colour, and none defined. */
  const colorFallsBack =
    effectiveSessionColor(sessionColor, {
      tracks: bundle?.tracks.length ?? 0,
      formats: bundle?.formats.length ?? 0,
    }) !== sessionColor;

  /**
   * Edits on the Settings tab that no Save has sent. Everything else on this
   * page saves as you go — a room, a break, a permission switch — and this is
   * the one form with a Save button, so it is the one place leaving can lose
   * something. Meaningful only once the form has been loaded for this event.
   */
  const settingsDirty =
    event !== undefined &&
    loadedForSlug === event.slug &&
    settingsChanged(
      {
        name,
        slug: slugField,
        startDate,
        endDate,
        dayStart,
        dayEnd,
        weekRailFrom,
        auditKeep,
        defaultView,
        showOfficialBadge,
        pitchesEnabled,
        pitchDiscussionsEnabled,
        pitchVoting,
        pitchVoteCredits,
        design,
        designOverridable,
        sessionColor,
        userRoleLabel,
        viewerPassword,
        userPassword,
        adminPassword,
      },
      event,
    );

  // A reload or a closed tab: the browser's own "leave site?" is the only
  // thing that can still stop it, and it shows only while asked to.
  useEffect(() => {
    if (!settingsDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [settingsDirty]);

  /**
   * Open a setting the search box found: switch to its tab, scroll to it, and
   * ring it for a moment.
   *
   * The ring is the point. Landing on the right tab still leaves an organiser
   * scanning a screenful of fields for the one they asked for, which is the
   * problem the search was meant to solve rather than move.
   */
  const [flashed, setFlashed] = useState<string | null>(null);
  useEffect(() => {
    if (flashed === null) return;
    const timer = setTimeout(() => setFlashed(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashed]);

  if (event && loadedForSlug !== event.slug) {
    setLoadedForSlug(event.slug);
    loadSettingsFrom(event);
  }

  const fail = (err: unknown) => toast.show(errorText(err));

  if (data.status === 'loading') return <Spinner label="Loading…" />;
  if (!bundle || !event) {
    return (
      <EmptyState>
        You need the admin password for this event.{' '}
        <Link to={`/e/${slug}`} className={linkClass}>
          Go to the schedule
        </Link>
      </EmptyState>
    );
  }
  if (bundle.role !== 'admin') {
    return (
      <EmptyState>
        Only organisers can manage this event.
        <div className="mt-3">
          <BackLink to={`/e/${slug}`}>Back to the schedule</BackLink>
        </div>
      </EmptyState>
    );
  }

  /** Pitches nobody has placed yet — what turning the board off would hide. */
  const openPitches = bundle.proposals.filter((p) => p.placedSessionId === null).length;
  const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };

  // Inclusive, matching dateRange on the schedule.
  const eventDays =
    startDate && endDate
      ? Math.max(
          1,
          Math.round(
            (Date.parse(`${endDate}T12:00:00Z`) - Date.parse(`${startDate}T12:00:00Z`)) / 86400000,
          ) + 1,
        )
      : 1;

  /** Proves the organiser password before the permission matrix will move. */
  const confirmAdmin = async (password: string): Promise<boolean> => {
    try {
      await api.confirmAdmin(slug, password);
      return true;
    } catch (err) {
      toast.show(errorText(err, 'Could not check that password'));
      return false;
    }
  };

  const parsedWeekRail = parseNumberField(weekRailFrom, weekRailFromField);
  const parsedAuditKeep = parseNumberField(auditKeep, auditKeepField);
  const parsedVoteCredits = parseNumberField(pitchVoteCredits, voteCreditsField);

  /**
   * The first thing wrong with the settings form, or `null` when nothing is.
   *
   * These four rules were the server's alone, which meant the way to discover
   * you had mistyped a slug or a password was to press Save and read a toast.
   * They are cheap to check here and the server still checks them all — this
   * is the form telling you before you ask, not the validation itself moving.
   */
  const settingsProblem = !name.trim()
    ? 'The event needs a name'
    : slugField !== event?.slug && !/^[a-z0-9-]{3,40}$/.test(slugField)
      ? 'Slug must be 3–40 characters of a–z, 0–9 or -'
      : parsedWeekRail.error
        ? fieldProblem('Group days into weeks past', parsedWeekRail.error)
        : parsedAuditKeep.error
          ? fieldProblem('Audit entries to keep', parsedAuditKeep.error)
          : parsedVoteCredits.error
            ? fieldProblem('Credits per person', parsedVoteCredits.error)
            : [viewerPassword, userPassword, adminPassword].some((pw) => pw && pw.length < 6)
              ? 'Passwords must be at least 6 characters'
              : null;

  /** The event as saved, or `null` when nothing was: the form does not
   *  validate, or the server refused and a toast has said why. */
  const saveSettings = async (): Promise<EventDto | null> => {
    // The second and third clauses are the narrowing the first already
    // implies: `settingsProblem` is null only once both numbers parsed.
    if (
      settingsProblem ||
      parsedWeekRail.value === null ||
      parsedAuditKeep.value === null ||
      parsedVoteCredits.value === null
    )
      return null;
    try {
      const updated = await api.updateSettings(slug, {
        name: name.trim(),
        // Only when it actually changed: sending the current slug back is a
        // no-op the server would still log as a rename.
        ...(slugField && slugField !== event?.slug ? { slug: slugField } : {}),
        startDate,
        endDate,
        dayStartMin: toMinutes(dayStart),
        dayEndMin: toMinutes(dayEnd),
        // Guarded above rather than coerced here: `Number('')` is 0, which
        // is how clearing the audit box used to save "keep everything for
        // ever", and `Number(x) || 8` is how a typo used to save 8.
        weekRailFrom: parsedWeekRail.value,
        auditKeep: parsedAuditKeep.value,
        defaultView,
        showOfficialBadge,
        pitchesEnabled,
        pitchDiscussionsEnabled,
        pitchVoting,
        pitchVoteCredits: parsedVoteCredits.value,
        design,
        designOverridable,
        sessionColor,
        ...(userRoleLabel.trim() ? { userRoleLabel: userRoleLabel.trim() } : {}),
        ...(viewerPassword ? { viewerPassword } : {}),
        ...(userPassword ? { userPassword } : {}),
        ...(adminPassword ? { adminPassword } : {}),
      });
      data.apply({ type: 'event.updated', entity: updated });
      setViewerPassword('');
      setUserPassword('');
      setAdminPassword('');
      toast.show('Settings saved');
      return updated;
    } catch (err) {
      fail(err);
      return null;
    }
  };

  /**
   * Every way off the Settings tab goes through here: another tab, a search
   * result on another tab, the way back to the schedule. With unsaved edits it
   * asks whether to save them, drop them or stay. A save that fails stays, with
   * the edits still in the form. Leaving either way puts the form to what is
   * then saved, so the question is not asked again over a form nobody is
   * editing. The browser's own Back button is not covered: this app's router
   * cannot intercept it.
   */
  const confirmLeaveSettings = async (): Promise<boolean> => {
    if (tab !== 'settings' || !settingsDirty) return true;
    let saved: EventDto = event;
    const ok = await confirm({
      title: 'Leave without saving?',
      body: settingsProblem
        ? `The settings you changed have not been saved, and cannot be yet. ${settingsProblem}. Leave, and they go back to what is saved.`
        : 'The settings you changed have not been saved. Save them before you leave, or they go back to what is saved.',
      confirmLabel: 'Leave without saving',
      // Not offered while the form has a problem: Save would refuse it too.
      ...(settingsProblem
        ? {}
        : {
            alternative: {
              label: 'Save and leave',
              run: async () => {
                const updated = await saveSettings();
                if (updated) saved = updated;
                return updated !== null;
              },
            },
          }),
    });
    if (ok) loadSettingsFrom(saved);
    return ok;
  };

  const switchTab = (next: TabId) => {
    if (next === tab) return;
    void confirmLeaveSettings().then((ok) => {
      if (ok) setTab(next);
    });
  };

  /** A search result: see `flashed` above for the ring it leaves. */
  const openSetting = (setting: AdminSetting) => {
    void confirmLeaveSettings().then((ok) => {
      if (!ok) return;
      setTab(setting.tab);
      const anchor = setting.anchor;
      if (anchor === undefined) return;
      // After paint: the tab it lives on has to be rendered before it can be
      // scrolled to.
      requestAnimationFrame(() => {
        document
          .getElementById(`setting-${anchor}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setFlashed(anchor);
      });
    });
  };

  const savePermissions = async (next: Record<string, string[]>) => {
    try {
      const updated = await api.updatePermissions(slug, next as never);
      data.apply({ type: 'permissions.updated', entity: updated });
      toast.show('Permissions saved');
    } catch (err) {
      fail(err);
      // Rethrown, not swallowed: the matrix flips its switch the moment it is
      // clicked and needs to know to put it back.
      throw err;
    }
  };

  const setArchived = async (archived: boolean) => {
    if (
      archived &&
      !(await confirm({
        title: 'Archive this event?',
        body: 'It becomes read-only for everyone: nobody can add, edit or delete anything until it is un-archived here. Nothing is deleted, and it can be turned off again.',
        confirmLabel: 'Archive',
        danger: false,
      }))
    ) {
      return;
    }
    try {
      const updated = await api.updateSettings(slug, { archived });
      data.apply({ type: 'event.updated', entity: updated });
      toast.show(archived ? 'Event archived' : 'Event un-archived');
    } catch (err) {
      fail(err);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-stone-50/95 backdrop-blur dark:border-stone-700 dark:bg-stone-900/95">
        {/* Every way off this page through the bar — the logo, the way back,
            the menu — asks the Settings tab's question first, the same one
            its own tabs ask. */}
        <EventBar
          slug={slug}
          bundle={bundle}
          me={me}
          ping={data.notificationPing}
          width="max-w-3xl"
          beforeLeave={confirmLeaveSettings}
          onSignOut={() => void api.logout(slug).then(() => navigate(`/e/${slug}`))}
        />
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight">Manage {event.name}</h1>
          {/* Above the tabs, because it is the way past them: eight tabs is eight
            places a setting could be, and knowing what you want to change says
            nothing about which. */}
          <AdminSearch onPick={openSetting} />
        </div>

        {/* Manage is eight unrelated jobs on one page. Tabs keep each of them a
          screenful, and the choice lives in the URL so a reload — or a link
          sent to a co-organiser — lands on the same one. */}
        <div
          role="tablist"
          aria-label="Manage sections"
          className="mb-6 flex flex-wrap gap-0.5 rounded-lg border border-stone-300 bg-white p-0.5 dark:border-stone-600 dark:bg-stone-900"
        >
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`admin-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`admin-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => switchTab(t.id)}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (step === 0) return;
                e.preventDefault();
                const next = TABS[(i + step + TABS.length) % TABS.length]!;
                switchTab(next.id);
                document.getElementById(`admin-tab-${next.id}`)?.focus();
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                tab === t.id
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                  : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'programme' && (
          <div role="tabpanel" id="admin-panel-programme" aria-labelledby="admin-tab-programme">
            <AdminProgramme slug={slug} bundle={bundle} data={data} />
          </div>
        )}

        {tab === 'people' && (
          <div role="tabpanel" id="admin-panel-people" aria-labelledby="admin-tab-people">
            <AdminPeople slug={slug} bundle={bundle} data={data} view={peopleView} />
          </div>
        )}

        {tab === 'permissions' && (
          <div role="tabpanel" id="admin-panel-permissions" aria-labelledby="admin-tab-permissions">
            <AdminPermissions
              permissions={bundle.permissions as never}
              userRoleLabel={event.userRoleLabel}
              onChange={savePermissions}
              onUnlock={confirmAdmin}
            />
          </div>
        )}

        {tab === 'settings' && (
          <div role="tabpanel" id="admin-panel-settings" aria-labelledby="admin-tab-settings">
            <Section title="Event settings" className="mb-6">
              {/* Six groups, in the order an organiser meets the questions:
                what the event is, when it runs, how its schedule looks, who
                takes part, who gets in, and what is kept. One form and one
                Save, because the unsaved-edits check covers the whole tab. */}
              <FormStack className="gap-5">
                <FieldGroup title="Event">
                  <SettingAnchor id="name" flashed={flashed}>
                    <Field label="Name">
                      <ControlShell>
                        <TextInput value={name} onChange={(e) => setName(e.target.value)} />
                      </ControlShell>
                    </Field>
                  </SettingAnchor>
                  {/* Renaming an event is renaming its address, which sounds more
                dangerous than it is: roles are held against the event itself,
                not its slug, so nobody is signed out or demoted — and the old
                address goes on working rather than 404ing. The hint says both,
                because an organiser who does not know that will not touch
                this field. */}
                  <SettingAnchor id="slug" flashed={flashed}>
                    <Field
                      label="Slug"
                      info={SETTINGS_INFO.slug}
                      hint={
                        slugField && slugField !== event?.slug
                          ? `The event moves to /e/${slugField}. /e/${event?.slug} keeps working.`
                          : `Used in the URL: /e/${slugField || event?.slug}`
                      }
                    >
                      <ControlShell>
                        <TextInput
                          value={slugField}
                          onChange={(e) => setSlugField(slugify(e.target.value))}
                        />
                      </ControlShell>
                    </Field>
                  </SettingAnchor>
                </FieldGroup>
                <FieldGroup title="Dates and hours" className={GROUP_RULE}>
                  <SettingAnchor id="when" flashed={flashed}>
                    <FormGrid>
                      <Field label="Start date">
                        <ControlShell>
                          <TextInput
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                          />
                        </ControlShell>
                      </Field>
                      <Field label="End date">
                        <ControlShell>
                          <TextInput
                            type="date"
                            value={endDate}
                            min={startDate}
                            onChange={(e) => setEndDate(e.target.value)}
                          />
                        </ControlShell>
                      </Field>
                      <Field label="Day starts">
                        <TimeField
                          aria-label="Day starts"
                          className="w-full"
                          value={dayStart}
                          onChange={setDayStart}
                        />
                      </Field>
                      <Field label="Day ends">
                        <TimeField
                          aria-label="Day ends"
                          className="w-full"
                          value={dayEnd}
                          onChange={setDayEnd}
                        />
                      </Field>
                    </FormGrid>
                  </SettingAnchor>
                  <SettingAnchor id="week-rail" flashed={flashed}>
                    <NumberField
                      label="Group days into weeks past"
                      hint={`This event runs ${plural(eventDays, DAYS)}.`}
                      info={SETTINGS_INFO.weekRail}
                      spec={weekRailFromField}
                      value={weekRailFrom}
                      onChange={setWeekRailFrom}
                      suffix={
                        parsedWeekRail.value === null
                          ? 'days'
                          : eventDays > parsedWeekRail.value
                            ? 'days · the rail is on for this event'
                            : 'days · one row of tabs for this event'
                      }
                    />
                  </SettingAnchor>
                </FieldGroup>
                <FieldGroup title="Schedule display" className={GROUP_RULE}>
                  <SettingAnchor id="default-view" flashed={flashed}>
                    <Field label="Default view" info={SETTINGS_INFO.defaultView}>
                      <Select
                        value={defaultView}
                        onValueChange={(v) => setDefaultView(v === 'cal' ? 'cal' : 'list')}
                      >
                        {/* Wide enough for the longest option in full: at w-48 both
                      ran under the chevron. */}
                        <SelectTrigger aria-label="Default view" className="w-72">
                          <SelectValue>
                            {(v: string | null) =>
                              v === 'cal'
                                ? 'Calendar — a grid of rooms'
                                : 'List — one column, in time order'
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="list">List — one column, in time order</SelectItem>
                          <SelectItem value="cal">Calendar — a grid of rooms</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="design" flashed={flashed}>
                    <Field label="Design" info={SETTINGS_INFO.design}>
                      <Select value={design} onValueChange={(v) => setDesign(parseDesign(v))}>
                        <SelectTrigger aria-label="Design" className="w-72">
                          <SelectValue>
                            {(v: string | null) => designLabel(parseDesign(v))}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {DESIGNS.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="design-own-choice" flashed={flashed}>
                    <Field label="Own choice of design" info={SETTINGS_INFO.designOwnChoice}>
                      <Toggle
                        checked={designOverridable}
                        onChange={setDesignOverridable}
                        label="Let people pick a different design for themselves, in their profile menu"
                      />
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="session-color" flashed={flashed}>
                    <Field
                      label="Session colours"
                      hint={
                        colorFallsBack
                          ? `No ${sessionColor}s yet, so rooms are used until you add some.`
                          : 'The colour behind the time in the list view.'
                      }
                      info={SETTINGS_INFO.sessionColor}
                    >
                      <Select
                        value={sessionColor}
                        onValueChange={(v) => setSessionColor(parseSessionColor(v))}
                      >
                        <SelectTrigger aria-label="Session colours" className="w-72">
                          <SelectValue>
                            {(v: string | null) => sessionColorLabel(parseSessionColor(v))}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {SESSION_COLORS.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="official-badge" flashed={flashed}>
                    <Field label="Mark the official programme" info={SETTINGS_INFO.officialBadge}>
                      <Toggle
                        checked={showOfficialBadge}
                        onChange={setShowOfficialBadge}
                        label="Show an “Official” tag on grid blocks and list cards"
                      />
                    </Field>
                  </SettingAnchor>
                </FieldGroup>
                <FieldGroup title="Participation" className={GROUP_RULE}>
                  <SettingAnchor id="pitches" flashed={flashed}>
                    <Field label="Pitch board" info={SETTINGS_INFO.pitches}>
                      <Toggle
                        checked={pitchesEnabled}
                        onChange={setPitchesEnabled}
                        label="Let people pitch sessions"
                      />
                      {!pitchesEnabled && openPitches > 0 && (
                        <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                          {plural(openPitches, { one: 'pitch is', other: 'pitches are' })} on the
                          board and will be hidden, not deleted.
                        </p>
                      )}
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="pitch-discussions" flashed={flashed}>
                    <Field label="Discussions on pitches" info={SETTINGS_INFO.pitchDiscussions}>
                      <Toggle
                        checked={pitchDiscussionsEnabled}
                        onChange={setPitchDiscussionsEnabled}
                        disabled={!pitchesEnabled}
                        title={pitchesEnabled ? undefined : 'The pitch board is off'}
                        label="Let people discuss a pitch"
                      />
                    </Field>
                  </SettingAnchor>
                  <SettingAnchor id="pitch-voting" flashed={flashed}>
                    <Field label="Voting on pitches" info={SETTINGS_INFO.pitchVoting}>
                      <Select
                        value={pitchVoting}
                        onValueChange={(v) => setPitchVoting(parsePitchVoting(v))}
                        disabled={!pitchesEnabled}
                      >
                        <SelectTrigger aria-label="Voting on pitches" className="w-72">
                          <SelectValue>
                            {(v: string | null) => VOTING_LABELS[parsePitchVoting(v)]}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {PITCH_VOTING_MODES.map((mode) => (
                            <SelectItem key={mode} value={mode}>
                              {VOTING_LABELS[mode]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    {pitchVoting === 'quadratic' && (
                      <div className="mt-4">
                        <NumberField
                          label="Credits per person"
                          info={SETTINGS_INFO.pitchVoteCredits}
                          spec={voteCreditsField}
                          value={pitchVoteCredits}
                          onChange={setPitchVoteCredits}
                          className="w-32"
                          suffix={
                            parsedVoteCredits.value === null
                              ? 'credits'
                              : `credits · up to ${plural(maxVotes(parsedVoteCredits.value), VOTES)} on one pitch`
                          }
                        />
                      </div>
                    )}
                  </SettingAnchor>
                  <SettingAnchor id="role-label" flashed={flashed}>
                    <Field
                      label="What you call your participants"
                      hint="Shown on role badges and in prompts. “attendee”, “participant”, “member”…"
                    >
                      <ControlShell>
                        <TextInput
                          value={userRoleLabel}
                          onChange={(e) => setUserRoleLabel(e.target.value)}
                          maxLength={24}
                        />
                      </ControlShell>
                    </Field>
                  </SettingAnchor>
                </FieldGroup>
                <FieldGroup
                  title="Passwords"
                  description="Leave blank to keep the current one."
                  className={GROUP_RULE}
                >
                  <SettingAnchor id="passwords" flashed={flashed}>
                    <FormGrid cols={3}>
                      <Field label="Viewer" info={SETTINGS_INFO.viewerPassword}>
                        <ControlShell>
                          <TextInput
                            value={viewerPassword}
                            onChange={(e) => setViewerPassword(e.target.value)}
                          />
                        </ControlShell>
                        <PasswordNote password={viewerPassword} name={name} slug={slug} />
                      </Field>
                      <Field
                        label={userRoleLabel.trim() || 'User'}
                        info={SETTINGS_INFO.userPassword}
                      >
                        <ControlShell>
                          <TextInput
                            value={userPassword}
                            onChange={(e) => setUserPassword(e.target.value)}
                          />
                        </ControlShell>
                        <PasswordNote password={userPassword} name={name} slug={slug} />
                      </Field>
                      <Field label="Admin" info={SETTINGS_INFO.adminPassword}>
                        <ControlShell>
                          <TextInput
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                          />
                        </ControlShell>
                        <PasswordNote password={adminPassword} name={name} slug={slug} />
                      </Field>
                    </FormGrid>
                  </SettingAnchor>
                </FieldGroup>
                <FieldGroup title="Audit log" className={GROUP_RULE}>
                  <SettingAnchor id="audit-keep" flashed={flashed}>
                    <NumberField
                      label="Audit entries to keep"
                      info={SETTINGS_INFO.auditKeep}
                      spec={auditKeepField}
                      value={auditKeep}
                      onChange={setAuditKeep}
                      className="w-32"
                      suffix={
                        parsedAuditKeep.value === 0
                          ? 'entries · keeping everything'
                          : 'entries · older ones are dropped'
                      }
                    />
                  </SettingAnchor>
                </FieldGroup>
                <div>
                  {settingsProblem && <FormError className="mb-2">{settingsProblem}</FormError>}
                  <PrimaryButton
                    onClick={() => void saveSettings()}
                    disabled={settingsProblem !== null}
                  >
                    Save settings
                  </PrimaryButton>
                </div>
              </FormStack>
            </Section>

            <SettingAnchor id="invite" flashed={flashed}>
              <AdminInvite slug={slug} userRoleLabel={userRoleLabel.trim() || undefined} />
            </SettingAnchor>

            <SettingAnchor id="archive" flashed={flashed}>
              <Section
                title="Archive"
                description="An archived event stays readable with the viewer password, but nobody can change anything."
              >
                {event.archived ? (
                  <SecondaryButton onClick={() => void setArchived(false)}>
                    Un-archive event
                  </SecondaryButton>
                ) : (
                  <SecondaryButton onClick={() => void setArchived(true)}>
                    Archive event
                  </SecondaryButton>
                )}
              </Section>
            </SettingAnchor>
          </div>
        )}

        {/* Everywhere the schedule goes that is not this app. One connection
          today; the next one lands beside it rather than growing Settings. */}
        {tab === 'publish' && (
          <div role="tabpanel" id="admin-panel-publish" aria-labelledby="admin-tab-publish">
            <SettingAnchor id="telegram" flashed={flashed}>
              <AdminTelegram
                slug={slug}
                event={event}
                sessions={bundle.sessions}
                rooms={bundle.rooms}
                tracks={bundle.tracks}
                formats={bundle.formats}
                tags={bundle.tags}
              />
            </SettingAnchor>
            <SettingAnchor id="nostr" flashed={flashed}>
              <AdminNostr slug={slug} />
            </SettingAnchor>
          </div>
        )}

        {tab === 'backup' && (
          <div role="tabpanel" id="admin-panel-backup" aria-labelledby="admin-tab-backup">
            <AdminBackup slug={slug} eventName={event.name} />
          </div>
        )}

        {tab === 'trash' && (
          <div role="tabpanel" id="admin-panel-trash" aria-labelledby="admin-tab-trash">
            <AdminTrash slug={slug} data={data} />
          </div>
        )}

        {tab === 'audit' && (
          <div role="tabpanel" id="admin-panel-audit" aria-labelledby="admin-tab-audit">
            <AdminAudit slug={slug} auditKeep={event.auditKeep} />
          </div>
        )}
      </div>
    </>
  );
}
