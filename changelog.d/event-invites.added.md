- **Invite someone to create an event without the instance password.** The
  host opens `/host`, enters the instance password and makes an invite link.
  Whoever opens the link gets the Create an event form, or the import page,
  with no instance password to type; the event they create makes them its
  organiser and the link stops working. A link is valid for 7 days unless the
  host sets another length (1 to 90), can be limited to one event address,
  and can be withdrawn while unused. `/host` lists every link and the event it
  created. Sharing the instance password for this was the only option before,
  and that password also opens the download of the whole database. API:
  `POST`, `GET` and `DELETE /api/event-invites`, and `X-Event-Invite` in
  place of `X-Instance-Key` on `POST /api/events` and `/api/events/import`.
  Migration `032_event_invites.sql`.
- **The host can reset a locked-out event's organiser password.** An
  organiser who forgot the organiser password and is no longer signed in
  anywhere had no way back in. On `/host`, under Locked-out organisers, the
  host picks the event and gets a newly generated organiser password to pass
  on; the old one stops working at once. Organisers already signed in stay
  signed in, the viewer and attendee passwords do not change, and the event's
  log shows that the host did it. API: `POST
  /api/events/:slug/organiser-password` with `X-Instance-Key`.
