import { errorText } from '../lib/errorText';
import { InviteNotice } from '../components/InviteNotice';
import { PasswordNote } from '../components/PasswordNote';
import { BLANK_GENERATES, TIER_NOTE } from '../../../server/src/shared/passwordAdvice';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { forgetEventInvite, useEventInvite } from '../lib/useEventInvite';
import type { GeneratedPasswords } from '../../../server/src/shared/types';
import {
  BackLink,
  ControlShell,
  Field,
  FormGrid,
  FormStack,
  PrimaryButton,
  TextInput,
} from '../components/ui';
import { useToast } from '../components/ui';

const browserTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const todayIso = (): string => new Date().toISOString().slice(0, 10);

/**
 * Creating an event needs the instance password (SPEC §3.3) — the server's own
 * password, not an event's. See the copy below for what that means to a user.
 *
 * Or an invite from whoever holds that password (D9): opened as
 * `/new#invite=…`, the page asks for no instance password and the link is
 * spent by the event it creates.
 */
export function NewEventPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const invite = useEventInvite();
  // An invite made for one address fills the slug in and holds it there.
  const boundSlug = invite.state === 'open' ? invite.slug : null;
  const [instanceKey, setInstanceKey] = useState('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [timezone, setTimezone] = useState(browserTimezone());
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [userRoleLabel, setUserRoleLabel] = useState('attendee');
  const [viewerPassword, setViewerPassword] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{
    slug: string;
    generated: GeneratedPasswords;
  } | null>(null);

  useEffect(() => {
    if (boundSlug) setSlug(boundSlug);
  }, [boundSlug]);

  const slugify = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await api.createEvent(
        invite.state === 'none' ? { instanceKey } : { invite: invite.token },
        {
          name: name.trim(),
          slug: slug || slugify(name),
          timezone,
          startDate,
          endDate,
          // Blank means "generate one" — sending '' would fail the 6-character
          // minimum instead.
          ...(viewerPassword ? { viewerPassword } : {}),
          ...(userPassword ? { userPassword } : {}),
          ...(adminPassword ? { adminPassword } : {}),
          userRoleLabel: userRoleLabel.trim() || 'attendee',
        },
      );
      // Spent by the event it just made; the next visit here starts clean.
      forgetEventInvite();
      const generated = created.generatedPasswords ?? {};
      if (Object.keys(generated).length > 0) {
        // Hashed on the way in, so this screen is the only chance to read
        // them. Don't navigate away from it on the creator's behalf.
        setCreated({ slug: created.slug, generated });
        setBusy(false);
        return;
      }
      toast.show('Event created — you are its admin');
      navigate(`/e/${created.slug}`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (created) {
    const rows: [string, string | undefined][] = [
      ['Viewer', created.generated.viewerPassword],
      ['Attendee', created.generated.userPassword],
      ['Admin', created.generated.adminPassword],
    ];
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <h1 className="mb-1 text-lg font-semibold tracking-tight">Event created</h1>
        <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
          You are its admin already. These passwords were generated for the roles you left blank —{' '}
          <strong>write them down now</strong>. They are stored hashed, so this screen is the only
          place they can be read.
        </p>
        <dl className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 shadow-xs">
          {rows.map(([label, value]) =>
            value ? (
              <div key={label} className="mb-3 last:mb-0">
                <dt className="text-xs font-medium text-stone-600 dark:text-stone-300">{label}</dt>
                <dd className="mt-1 select-all break-all font-mono text-sm">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <PrimaryButton
          className="mt-4 w-full py-2 text-sm"
          onClick={() => navigate(`/e/${created.slug}`)}
        >
          I have written them down — open the event
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <BackLink to="/events">Back to all events</BackLink>
      <h1 className="mb-1 mt-3 text-lg font-semibold tracking-tight">Create an event</h1>
      {invite.state === 'none' ? (
        <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
          Two different kinds of password are involved. The <strong>instance password</strong>{' '}
          belongs to this server and lets you create an event at all. The three{' '}
          <strong>event passwords</strong> are the ones you hand out afterwards, and they decide
          what each person can do inside your event.
        </p>
      ) : (
        <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
          The three <strong>event passwords</strong> below are the ones you hand out afterwards, and
          they decide what each person can do inside your event.
        </p>
      )}

      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 shadow-xs">
        <FormStack>
          {invite.state === 'none' ? (
            <Field
              label="Instance password"
              hint="Set by whoever runs this server, shared by everyone allowed to create events here. It is not one of your event’s passwords and grants nothing inside an event — if you don’t have it, ask the person hosting this instance."
            >
              <ControlShell>
                <TextInput
                  type="password"
                  value={instanceKey}
                  onChange={(e) => setInstanceKey(e.target.value)}
                />
              </ControlShell>
            </Field>
          ) : (
            <InviteNotice invite={invite} />
          )}

          <Field label="Event name">
            <ControlShell>
              <TextInput
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slug) setSlug('');
                }}
                maxLength={120}
              />
            </ControlShell>
          </Field>
          <Field label="Slug" hint={`Used in the URL: /e/${slug || slugify(name) || 'your-event'}`}>
            <ControlShell>
              <TextInput
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                placeholder={slugify(name) || 'your-event'}
                readOnly={boundSlug !== null}
              />
            </ControlShell>
          </Field>
          <Field label="Timezone" hint="IANA name, e.g. Europe/Berlin.">
            <ControlShell>
              <TextInput value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </ControlShell>
          </Field>

          <FormGrid>
            <Field label="Start date">
              <ControlShell>
                <TextInput
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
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
          </FormGrid>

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

          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Event passwords
          </p>
          <p className="-mt-2 text-xs text-stone-500 dark:text-stone-400">
            One password per role: whoever types it gets that role. {BLANK_GENERATES} All three must
            differ — they are what tell the roles apart.
          </p>
          <Field label="Viewer role — read the schedule" hint={TIER_NOTE.viewer}>
            <ControlShell>
              <TextInput
                value={viewerPassword}
                onChange={(e) => setViewerPassword(e.target.value)}
              />
            </ControlShell>
            <PasswordNote password={viewerPassword} name={name} slug={slug} />
          </Field>
          <Field label="Attendee role — add contributions and sessions" hint={TIER_NOTE.user}>
            <ControlShell>
              <TextInput value={userPassword} onChange={(e) => setUserPassword(e.target.value)} />
            </ControlShell>
            <PasswordNote password={userPassword} name={name} slug={slug} />
          </Field>
          <Field label="Admin role — full control" hint={TIER_NOTE.admin}>
            <ControlShell>
              <TextInput value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
            </ControlShell>
            <PasswordNote password={adminPassword} name={name} slug={slug} />
          </Field>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            There is a fourth role, <strong>Speaker</strong>, and it has no password here. An admin
            invites each speaker personally from their profile in the event, with a four-word code
            or the link or QR code that carries it.
          </p>
        </FormStack>

        {error && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>}
        <PrimaryButton
          className="mt-4 w-full py-2 text-sm"
          onClick={() => void submit()}
          disabled={busy || invite.state === 'checking' || invite.state === 'refused'}
        >
          {busy ? 'Creating…' : 'Create event'}
        </PrimaryButton>
      </div>

      <p className="mt-4 text-xs text-stone-500 dark:text-stone-400">
        Already have the programme written down?{' '}
        <Link to="/import" className="underline">
          Import a schedule
        </Link>{' '}
        instead — it builds the rooms, tracks and sessions in one go.
      </p>
      {invite.state === 'none' && (
        <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
          Hosting this instance and want someone else to create an event?{' '}
          <Link to="/host" className="underline">
            Send them an invite link
          </Link>{' '}
          instead of the instance password.
        </p>
      )}
    </div>
  );
}
