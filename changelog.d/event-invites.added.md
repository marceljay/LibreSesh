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
