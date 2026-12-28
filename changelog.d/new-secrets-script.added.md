- **A script generates new deployment secrets.** `scripts/new-secrets.sh`
  prints new values for the ones you name: the instance password, the cookie
  secret and the key that encrypts Nostr signing keys. It says what each does
  and what changing it costs, and how to keep the Nostr keys readable. It
  only prints; nothing is saved or sent. See `docs/deploy.md`.
