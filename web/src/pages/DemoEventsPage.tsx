import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DEFAULT_DEMO_SETTINGS,
  DEMO_DAY_CHOICES,
  DEMO_DENSITIES,
  DEMO_STARTS,
  MAX_DEMO_ROOMS,
  type DemoDensity,
  type DemoSettings,
  type DemoStart,
} from '@shared/demoSettings';
import type { DemoEventCreated, DemoEventDto } from '@shared/types';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import {
  BackLink,
  ControlShell,
  Field,
  FormGrid,
  FormStack,
  PrimaryButton,
  SecondaryButton,
  TextInput,
  Toggle,
  linkClass,
  useConfirm,
  useToast,
} from '../components/ui';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

const DENSITY_LABEL: Record<DemoDensity, string> = {
  light: 'Light — long gaps',
  normal: 'Normal',
  dense: 'Dense — back to back',
};
const START_LABEL: Record<DemoStart, string> = {
  today: 'Today',
  underway: 'Already under way',
  'next-week': 'In a week',
};
const lengthLabel = (days: number): string =>
  days >= 14 && days % 7 === 0 ? `${days / 7} weeks` : days === 1 ? '1 day' : `${days} days`;
const roomsLabel = (rooms: number): string => (rooms === 1 ? '1 room' : `${rooms} rooms`);
const ROOM_CHOICES = Array.from({ length: MAX_DEMO_ROOMS }, (_, i) => i + 1);

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

const card =
  'rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900';

function Choice<T extends string | number>({
  label,
  hint,
  value,
  options,
  text,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly T[];
  text: (value: T) => string;
  onChange: (next: T) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <Select value={value} onValueChange={(v) => v != null && onChange(v)}>
        <SelectTrigger aria-label={label}>
          <SelectValue>{(v: T) => text(v)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {text(o)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/**
 * Sample events on demand, for whoever hosts the instance.
 *
 * Like `/host`, it keeps the instance password in this component's state and
 * nowhere else. Regenerating deletes the demo and builds it again; the server
 * refuses that for any event it did not generate itself.
 */
export function DemoEventsPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const [instanceKey, setInstanceKey] = useState('');
  const [demos, setDemos] = useState<DemoEventDto[] | null>(null);
  /** The demo being regenerated; null while the form makes a new one. */
  const [replacing, setReplacing] = useState<DemoEventDto | null>(null);
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<DemoSettings>(DEFAULT_DEMO_SETTINGS);
  const [made, setMade] = useState<DemoEventCreated | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLDivElement>(null);

  const set = <K extends keyof DemoSettings>(key: K, value: DemoSettings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }));

  const guarded = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const unlock = () => guarded(async () => setDemos(await api.listDemoEvents(instanceKey)));

  const startOver = () => {
    setReplacing(null);
    setName('');
    setSettings(DEFAULT_DEMO_SETTINGS);
    setError(null);
  };

  const pick = (demo: DemoEventDto) => {
    setReplacing(demo);
    setName(demo.name);
    setSettings(demo.settings);
    setMade(null);
    setError(null);
    form.current?.scrollIntoView?.({ block: 'start' });
  };

  const slug = replacing?.slug ?? slugify(name);

  const generate = async () => {
    if (replacing) {
      const yes = await confirm({
        title: `Regenerate ${replacing.name}?`,
        body: `Everything in /e/${replacing.slug} is deleted, including sessions, pitches and settings people added, and a new programme takes its place. Existing users get logged out of this event.${replacing.archived ? ' It also comes out of the archive.' : ''}`,
        confirmLabel: 'Regenerate',
        danger: true,
      });
      if (!yes) return;
    }
    await guarded(async () => {
      const result = await api.generateDemoEvent(instanceKey, {
        name: name.trim(),
        slug,
        settings,
        ...(replacing ? { replace: true } : {}),
      });
      setMade(result);
      setDemos((list) => [...(list ?? []).filter((d) => d.slug !== result.slug), result]);
      startOver();
    });
  };

  const setArchived = async (demo: DemoEventDto, archived: boolean) => {
    if (archived) {
      const yes = await confirm({
        title: `Archive ${demo.name}?`,
        body: 'It moves to the archived events and becomes read-only for everyone. Nothing is deleted, and you can bring it back here.',
        confirmLabel: 'Archive',
      });
      if (!yes) return;
    }
    await guarded(async () => {
      const updated = await api.archiveDemoEvent(instanceKey, demo.slug, archived);
      setDemos((list) => (list ?? []).map((d) => (d.slug === updated.slug ? updated : d)));
      toast.show(archived ? 'Event archived' : 'Event un-archived');
    });
  };

  const passwords: [string, string | undefined][] = [
    ['Viewer', made?.generatedPasswords.viewerPassword],
    ['Attendee', made?.generatedPasswords.userPassword],
    ['Admin', made?.generatedPasswords.adminPassword],
  ];
  // A length set through the API or the seed script is still offered here.
  const dayChoices = [...new Set<number>([...DEMO_DAY_CHOICES, settings.days])].sort(
    (a, b) => a - b,
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <BackLink to="/events">Back to all events</BackLink>
      <h1 className="mb-1 mt-3 text-lg font-semibold tracking-tight">Demo events</h1>
      <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
        Sample conferences with rooms, sessions, speakers and pitches, for showing people around or
        trying things out. You can rebuild one at any time with fresh dates.
      </p>

      {demos === null ? (
        <div className={card}>
          <FormStack>
            <Field
              label="Instance password"
              hint="Kept on this page only while it is open. It is not stored in your browser."
            >
              <ControlShell>
                <TextInput
                  type="password"
                  value={instanceKey}
                  onChange={(e) => setInstanceKey(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && instanceKey) void unlock();
                  }}
                />
              </ControlShell>
            </Field>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <PrimaryButton onClick={() => void unlock()} disabled={busy || instanceKey === ''}>
              {busy ? 'Checking…' : 'Continue'}
            </PrimaryButton>
          </FormStack>
        </div>
      ) : (
        <>
          {made && (
            <div className={`${card} mb-5`} role="status">
              <p className="text-sm font-semibold">{made.name} is ready</p>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                {made.sessionCount} sessions. You are its admin.{' '}
                <Link to={`/e/${made.slug}`} className={linkClass}>
                  Open the event
                </Link>
              </p>
              {passwords.some(([, value]) => value) && (
                <>
                  <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
                    Passwords for everyone else. They are stored hashed, so{' '}
                    <strong>this is the only time they are shown</strong>.
                  </p>
                  <dl className="mt-2 space-y-1 text-xs">
                    {passwords.map(([label, value]) => (
                      <div key={label} className="flex flex-wrap gap-x-3">
                        <dt className="w-16 font-medium">{label}</dt>
                        <dd className="select-all break-all font-mono">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </div>
          )}

          <div className={card} ref={form}>
            <h2 className="mb-4 text-sm font-semibold">
              {replacing ? `Regenerate ${replacing.name}` : 'New demo event'}
            </h2>
            <FormStack>
              <Field label="Name" hint={`Address: /e/${slug || 'your-demo'}`}>
                <ControlShell>
                  <TextInput
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    placeholder="Spring Demo"
                  />
                </ControlShell>
              </Field>
              <FormGrid>
                <Choice
                  label="Length"
                  value={settings.days}
                  options={dayChoices}
                  text={lengthLabel}
                  onChange={(v) => set('days', v)}
                />
                <Choice
                  label="Starts"
                  value={settings.starts}
                  options={DEMO_STARTS}
                  text={(v) => START_LABEL[v]}
                  onChange={(v) => set('starts', v)}
                />
              </FormGrid>
              <FormGrid>
                <Choice
                  label="Rooms"
                  value={settings.rooms}
                  options={ROOM_CHOICES}
                  text={roomsLabel}
                  onChange={(v) => set('rooms', v)}
                />
                <Choice
                  label="Programme"
                  value={settings.density}
                  options={DEMO_DENSITIES}
                  text={(v) => DENSITY_LABEL[v]}
                  onChange={(v) => set('density', v)}
                />
              </FormGrid>
              <Toggle
                checked={settings.quadraticVoting}
                onChange={(v) => set('quadraticVoting', v)}
                label="Quadratic voting on pitches"
              />
              <Toggle
                checked={settings.tracks}
                onChange={(v) => set('tracks', v)}
                label="Group sessions into tracks"
              />
              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  onClick={() => void generate()}
                  disabled={busy || name.trim() === '' || slug === ''}
                >
                  {busy ? 'Generating…' : replacing ? 'Regenerate' : 'Generate'}
                </PrimaryButton>
                {replacing && (
                  <SecondaryButton onClick={startOver} disabled={busy}>
                    Cancel
                  </SecondaryButton>
                )}
              </div>
            </FormStack>
          </div>

          {demos.length > 0 && (
            <div className="mt-8">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                Existing demo events
              </h2>
              <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white dark:divide-stone-700 dark:border-stone-700 dark:bg-stone-900">
                {demos.map((demo) => (
                  <li key={demo.slug} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link to={`/e/${demo.slug}`} className="truncate text-sm font-medium">
                        {demo.name}
                      </Link>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {demo.startDate} to {demo.endDate} · {roomsLabel(demo.settings.rooms)}
                        {demo.settings.quadraticVoting && ' · quadratic voting'}
                        {demo.archived && ' · archived'}
                      </p>
                    </div>
                    <SecondaryButton
                      onClick={() => pick(demo)}
                      disabled={busy}
                      aria-label={`Regenerate ${demo.name}`}
                    >
                      Regenerate…
                    </SecondaryButton>
                    <SecondaryButton
                      onClick={() => void setArchived(demo, !demo.archived)}
                      disabled={busy}
                      aria-label={`${demo.archived ? 'Un-archive' : 'Archive'} ${demo.name}`}
                    >
                      {demo.archived ? 'Un-archive' : 'Archive'}
                    </SecondaryButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
