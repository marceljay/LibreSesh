import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { EventInviteDto, EventInviteState, EventSummary } from '@shared/types';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { inviteHash } from '../lib/useEventInvite';
import {
  BackLink,
  ControlShell,
  DangerButton,
  Field,
  FormGrid,
  FormStack,
  PrimaryButton,
  SecondaryButton,
  TextInput,
  useConfirm,
  useToast,
} from '../components/ui';

const STATE_LABEL: Record<EventInviteState, string> = {
  open: 'Not used yet',
  used: 'Used',
  revoked: 'Withdrawn',
  expired: 'Expired',
};

const day = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40);

/**
 * The host's page: invite links that let somebody else create one event (D9).
 *
 * For whoever runs the instance. It asks for the instance password and keeps
 * it in this component's state only — not in storage, not in the address — so
 * closing the tab forgets it. The point of the page is that this password is
 * the last thing a host should have to hand out: it also opens the
 * whole-database backup, and an invite opens nothing but one creation.
 */
export function HostPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [instanceKey, setInstanceKey] = useState('');
  const [invites, setInvites] = useState<EventInviteDto[] | null>(null);
  const [note, setNote] = useState('');
  const [slug, setSlug] = useState('');
  const [days, setDays] = useState('7');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The link just made. Shown until the next one replaces it or the page is
   *  left; it cannot be shown again, because only a hash of it is stored. */
  const [fresh, setFresh] = useState<{ id: number; url: string } | null>(null);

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

  /** Every event on the instance, for the password reset below. */
  const [events, setEvents] = useState<EventSummary[]>([]);
  /** A password just generated for a locked-out event. Shown once, like the
   *  link: it is hashed on the way in and cannot be read back. */
  const [newPassword, setNewPassword] = useState<{ name: string; password: string } | null>(null);

  const unlock = () =>
    guarded(async () => {
      // Invites first: it is the call that proves the password.
      setInvites(await api.listEventInvites(instanceKey));
      setEvents(await api.listEvents());
    });

  const resetPassword = async (event: EventSummary) => {
    const yes = await confirm({
      title: `Reset the organiser password of ${event.name}?`,
      body: 'The current organiser password stops working straight away and a new one is generated for you to pass on. Organisers who are already signed in stay signed in, the other two passwords do not change, and the event’s log records that the host did this.',
      confirmLabel: 'Reset password',
      danger: true,
    });
    if (!yes) return;
    await guarded(async () => {
      const made = await api.resetOrganiserPassword(instanceKey, event.slug);
      setNewPassword({ name: made.name, password: made.adminPassword });
    });
  };

  const create = () =>
    guarded(async () => {
      const expiresInDays = Number(days);
      const made = await api.createEventInvite(instanceKey, {
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(slug ? { slug } : {}),
        ...(Number.isInteger(expiresInDays) && expiresInDays > 0 ? { expiresInDays } : {}),
      });
      setFresh({
        id: made.invite.id,
        url: `${window.location.origin}/new${inviteHash(made.token)}`,
      });
      setInvites((list) => [made.invite, ...(list ?? [])]);
      setNote('');
      setSlug('');
    });

  const revoke = async (invite: EventInviteDto) => {
    const yes = await confirm({
      title: 'Withdraw this invite?',
      body: 'The link stops working straight away. An event already created with it is not affected.',
      confirmLabel: 'Withdraw',
      danger: true,
    });
    if (!yes) return;
    await guarded(async () => {
      const updated = await api.revokeEventInvite(instanceKey, invite.id);
      setInvites((list) => (list ?? []).map((i) => (i.id === updated.id ? updated : i)));
      if (fresh?.id === updated.id) setFresh(null);
    });
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show('Copied');
    } catch {
      toast.show('Could not copy — select the text and copy it by hand');
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <BackLink to="/events">Back to all events</BackLink>
      <h1 className="mb-1 mt-3 text-lg font-semibold tracking-tight">Host tools</h1>
      <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
        For whoever hosts this instance. An invite link lets one person create <strong>one</strong>{' '}
        event — by hand or by import — and then stops working. Send a link instead of the instance
        password: the password also opens the download of the whole database, and a link does not.
      </p>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900">
        {invites === null ? (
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
            <PrimaryButton onClick={() => void unlock()} disabled={busy || instanceKey === ''}>
              {busy ? 'Checking…' : 'Continue'}
            </PrimaryButton>
          </FormStack>
        ) : (
          <FormStack>
            <Field
              label="Who is it for?"
              hint="Optional, and only you see it — it is how you will recognise the link in the list below."
            >
              <ControlShell>
                <TextInput
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={120}
                  placeholder="Dana, spring camp"
                />
              </ControlShell>
            </Field>
            <FormGrid>
              <Field
                label="Event address"
                hint="Optional. Filled in, the link can only create /e/that-address. Blank, the invited person chooses."
              >
                <ControlShell>
                  <TextInput
                    value={slug}
                    onChange={(e) => setSlug(slugify(e.target.value))}
                    placeholder="any"
                    autoCapitalize="none"
                    autoCorrect="off"
                  />
                </ControlShell>
              </Field>
              <Field label="Valid for (days)" hint="1 to 90. The link stops working after that.">
                <ControlShell>
                  <TextInput
                    type="number"
                    min={1}
                    max={90}
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                  />
                </ControlShell>
              </Field>
            </FormGrid>
            <PrimaryButton onClick={() => void create()} disabled={busy}>
              {busy ? 'Working…' : 'Create invite link'}
            </PrimaryButton>
          </FormStack>
        )}
        {error && (
          <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>

      {fresh && (
        <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900">
          <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
            Copy this link now — it is shown once
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Only a fingerprint of it is stored, so it cannot be shown again. If it is lost, withdraw
            it below and make another. Anyone who has the link can use it, so send it privately.
          </p>
          <p className="mt-3 select-all break-all rounded-lg bg-stone-50 p-3 font-mono text-xs dark:bg-stone-950">
            {fresh.url}
          </p>
          <SecondaryButton className="mt-3" onClick={() => void copy(fresh.url)}>
            Copy link
          </SecondaryButton>
        </div>
      )}

      {invites !== null && (
        <div className="mt-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Invite links
          </h2>
          {invites.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400">None yet.</p>
          ) : (
            <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white dark:divide-stone-700 dark:border-stone-700 dark:bg-stone-900">
              {invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {invite.note ?? <span className="text-stone-400">No note</span>}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {STATE_LABEL[invite.state]}
                      {invite.state === 'open' && ` · valid until ${day(invite.expiresAt)}`}
                      {invite.state === 'used' && invite.usedAt && ` on ${day(invite.usedAt)}`}
                      {invite.usedEvent && (
                        <>
                          {' · created '}
                          <Link to={`/e/${invite.usedEvent.slug}`} className="underline">
                            {invite.usedEvent.name}
                          </Link>
                        </>
                      )}
                      {invite.slug && invite.state !== 'used' && ` · only /e/${invite.slug}`}
                      {` · made ${day(invite.createdAt)}`}
                    </p>
                  </div>
                  {invite.state === 'open' && (
                    <DangerButton onClick={() => void revoke(invite)} disabled={busy}>
                      Withdraw
                    </DangerButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {invites !== null && events.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Locked-out organisers
          </h2>
          <p className="mb-3 text-xs text-stone-500 dark:text-stone-400">
            For an organiser who has forgotten the organiser password and is no longer signed in
            anywhere. Resetting generates a new organiser password for you to send them; they sign
            in with it and choose their own in Manage Event → Settings.
          </p>
          {newPassword && (
            <div className="mb-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900">
              <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                New organiser password for {newPassword.name} — shown once
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                It is stored hashed and cannot be shown again. Send it privately: whoever has it can
                run the event.
              </p>
              <p className="mt-3 select-all break-all rounded-lg bg-stone-50 p-3 font-mono text-sm dark:bg-stone-950">
                {newPassword.password}
              </p>
              <SecondaryButton className="mt-3" onClick={() => void copy(newPassword.password)}>
                Copy password
              </SecondaryButton>
            </div>
          )}
          <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white dark:divide-stone-700 dark:border-stone-700 dark:bg-stone-900">
            {events.map((event) => (
              <li key={event.slug} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{event.name}</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    /e/{event.slug}
                    {event.archived && ' · archived'}
                  </p>
                </div>
                <DangerButton onClick={() => void resetPassword(event)} disabled={busy}>
                  Reset organiser password
                </DangerButton>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
