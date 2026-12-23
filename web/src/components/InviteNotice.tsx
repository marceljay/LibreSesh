import type { EventInviteStatus } from '../lib/useEventInvite';

const day = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Shown where the instance password field would be, on a page opened with an
 * event invite (D9): what the link allows, or why it no longer does.
 */
export function InviteNotice({
  invite,
}: {
  invite: Exclude<EventInviteStatus, { state: 'none' }>;
}) {
  if (invite.state === 'refused') {
    return (
      <p
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
      >
        {invite.message}
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-600 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-300">
      {invite.state === 'checking' ? (
        'Checking your invite link…'
      ) : (
        <>
          <strong>You were invited to create one event here.</strong> The link works once, until{' '}
          {day(invite.expiresAt)}, and you will not need the instance password.
          {invite.slug && (
            <>
              {' '}
              It is for the address <span className="font-mono">/e/{invite.slug}</span>.
            </>
          )}
        </>
      )}
    </p>
  );
}
