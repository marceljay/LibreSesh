- **A track takes one session at a time unless you allow more.** Attendees and
  speakers could book two sessions on the same track for the same hour, in
  different rooms. Now the second one is refused, and the session form names
  the session in the way. To allow it, turn on **Sessions may run at the same
  time** under Manage Event → Programme → Edit on the track. Organisers can
  always place an overlap, and the schedule badges it as a clash. Tracks that
  already have sessions side by side keep allowing it, and no session moves.
  API: `TrackDto.allowOverlap`, also in the export and import documents.
  Migration `038_track_allow_overlap.sql`.
