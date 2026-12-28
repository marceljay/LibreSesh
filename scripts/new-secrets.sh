#!/usr/bin/env bash
# Generate new values for LibreSesh's deployment secrets, one or several at a
# time, with a note on what each does and what changing it costs.
#
# It only prints: nothing is written to disk and nothing is sent to a server.
# Paste the values into the host's variables (Railway: the Variables tab).
set -euo pipefail

usage() {
  cat <<'TXT'
Usage: scripts/new-secrets.sh [instance] [cookie] [at-rest] [telegram] [all]

  instance   INSTANCE_ADMIN_PASSWORD   openssl rand -base64 24
  cookie     COOKIE_SECRET             openssl rand -hex 32
  at-rest    SECRETS_AT_REST_KEY       openssl rand -hex 32
  telegram   TELEGRAM_BOT_TOKEN        instructions only; BotFather issues it
  all        all of the above

With no arguments it shows a menu. Values are printed to the terminal, so do
not run it while sharing your screen or in a CI log.
TXT
}

instance() {
  local value
  value=$(openssl rand -base64 24)
  cat <<TXT

== INSTANCE_ADMIN_PASSWORD ==
What it does: opens event creation, import, organiser password resets and the
              download of the whole database.
If it leaks:  the most serious one. Change it first.
Changing it:  attendees notice nothing. Tell whoever creates events.

INSTANCE_ADMIN_PASSWORD=$value
TXT
}

cookie() {
  local value
  value=$(openssl rand -hex 32)
  cat <<TXT

== COOKIE_SECRET ==
What it does: signs the cookie that identifies each visitor. Unless
              SECRETS_AT_REST_KEY is set, it also encrypts the events' Nostr
              signing keys.
If it leaks:  little on its own; with a copy of the database, anyone can be
              impersonated.
Changing it:  signs everyone out, and their display names stay taken. Do it
              when no event is running.

COOKIE_SECRET=$value

If SECRETS_AT_REST_KEY is not set on the server today, add this in the SAME
deploy, or every Nostr signing key is lost:
SECRETS_AT_REST_KEY_PREVIOUS=<the OLD COOKIE_SECRET>
TXT
}

at_rest() {
  local value
  value=$(openssl rand -hex 32)
  cat <<TXT

== SECRETS_AT_REST_KEY ==
What it does: encrypts the events' Nostr signing keys in the database. It is
              optional; COOKIE_SECRET does the job when it is not set.
If it leaks:  with a copy of the database, the Nostr keys can be read.
Changing it:  nobody notices, provided the old value is supplied for one boot.

SECRETS_AT_REST_KEY=$value

Add this in the SAME deploy, or every Nostr signing key is lost:
SECRETS_AT_REST_KEY_PREVIOUS=<the OLD SECRETS_AT_REST_KEY, or the OLD
                              COOKIE_SECRET if that key was not set before>
TXT
}

telegram() {
  cat <<'TXT'

== TELEGRAM_BOT_TOKEN ==
What it does: full control of the instance's fallback Telegram bot. Skip it if
              the variable is not set on the server.
Changing it:  openssl cannot make this one. In Telegram, send /revoke to
              @BotFather, choose the bot, and copy the new token. The bot is
              down until you redeploy.

TELEGRAM_BOT_TOKEN=<the token from BotFather>
TXT
}

previous_note() {
  cat <<'TXT'

-- After the deploy --
SECRETS_AT_REST_KEY_PREVIOUS is needed for one boot only. Wait for this line in
the log, check that no "secretsAtRest:" error appears, then remove it:
  secrets at rest: re-encrypted N under the current secret
Keep the old value in a password manager until then.
TXT
}

if [ $# -eq 0 ]; then
  if [ ! -t 0 ]; then
    usage >&2
    exit 2
  fi
  usage
  printf '\nWhich ones? (names separated by spaces, empty to quit) '
  read -r answer || answer=
  read -r -a picks <<<"$answer"
  [ ${#picks[@]} -gt 0 ] || exit 0
  set -- "${picks[@]}"
fi

# Check every name before printing anything, so a typo cannot leave half a set.
do_instance= do_cookie= do_at_rest= do_telegram=
for name in "$@"; do
  case "$name" in
    instance) do_instance=1 ;;
    cookie) do_cookie=1 ;;
    at-rest) do_at_rest=1 ;;
    telegram) do_telegram=1 ;;
    all) do_instance=1 do_cookie=1 do_at_rest=1 do_telegram=1 ;;
    -h | --help) usage; exit 0 ;;
    *) printf 'Unknown secret: %s\n\n' "$name" >&2; usage >&2; exit 2 ;;
  esac
done

if [ -n "$do_instance$do_cookie$do_at_rest" ] && ! command -v openssl >/dev/null; then
  echo 'openssl is not installed.' >&2
  exit 1
fi

if [ -n "$do_instance" ]; then instance; fi
if [ -n "$do_cookie" ]; then cookie; fi
if [ -n "$do_at_rest" ]; then at_rest; fi
if [ -n "$do_telegram" ]; then telegram; fi
if [ -n "$do_cookie$do_at_rest" ]; then previous_note; fi
