import { useEffect, useState } from 'react';
import { api } from './api';
import { errorText } from './errorText';

/**
 * The event invite (D9) this page was opened with, if any.
 *
 * It travels in the fragment — `/new#invite=…` — rather than the query string.
 * A fragment is never sent to the server, so the token stays out of access
 * logs, reverse-proxy logs and `Referer` headers; it reaches the API only in
 * the `X-Event-Invite` header of the requests that need it.
 *
 * And it is taken out of the address bar the moment it is read, as every
 * other secret in a link is (SECURITY.md §Codes and links): whoever copies
 * "the page" afterwards shares a form that asks for the instance password,
 * not the invite. From then on it is held in this module — in memory, so it
 * follows from `/new` to `/import` and is gone with the tab. A reload loses
 * it; the link in the message it came in still works.
 */
export type EventInviteStatus =
  /** No invite in the address: the page asks for the instance password. */
  | { state: 'none' }
  | { state: 'checking'; token: string }
  /** Good to use. `slug` is set when the invite is for one address only. */
  | { state: 'open'; token: string; slug: string | null; expiresAt: string }
  /** Used, withdrawn, expired or never real; `message` says which. */
  | { state: 'refused'; token: string; message: string };

export const inviteFromHash = (hash: string): string | null =>
  new URLSearchParams(hash.replace(/^#/, '')).get('invite') || null;

/** The fragment that makes `/new` an invite link. */
export const inviteHash = (token: string): string => `#invite=${encodeURIComponent(token)}`;

let held: string | null = null;

/**
 * The invite in hand: one just arrived in the address bar, or the one taken
 * from it earlier. Idempotent — the second call finds a bare URL and answers
 * from memory.
 */
export function takeEventInvite(): string | null {
  const arrived = inviteFromHash(window.location.hash);
  if (arrived) {
    held = arrived;
    // `replaceState`, so Back does not return to a URL carrying the token.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return held;
}

/** Drop it once it is spent, so the next visit to the form asks normally. */
export function forgetEventInvite(): void {
  held = null;
}

export function useEventInvite(): EventInviteStatus {
  const token = takeEventInvite();
  const [status, setStatus] = useState<EventInviteStatus>(
    token ? { state: 'checking', token } : { state: 'none' },
  );

  useEffect(() => {
    if (!token) {
      setStatus({ state: 'none' });
      return;
    }
    let stale = false;
    setStatus({ state: 'checking', token });
    api
      .checkEventInvite(token)
      .then((check) => {
        if (!stale) setStatus({ state: 'open', token, ...check });
      })
      .catch((err: unknown) => {
        if (!stale) setStatus({ state: 'refused', token, message: errorText(err) });
      });
    return () => {
      stale = true;
    };
  }, [token]);

  return status;
}
