- **A room says who may book it per role, and when.** A room had one switch,
  "attendees may book this room", which also let speakers in and could not be
  limited to part of the day. Manage Event → Programme now has one switch for
  attendees and one for speakers on each room, independent of each other;
  with both off only organisers place sessions there, as in a room that was
  not open for booking. Under a switch that is on, **Only at certain hours**
  sets the hours that role may book between, and a single day can keep
  different ones. Bookings outside the hours are refused, the grid offers
  only the slots inside them, the room's ⓘ says who may book it that day, and
  the session form shows your hours beside each room. Existing rooms keep
  their behaviour: an open room is open to both roles at any hour. API:
  `RoomDto.booking` replaces `openBooking` in responses and in the export;
  `openBooking` is still accepted on `POST`/`PATCH /rooms` and in an import
  document, as both roles at any hour. Migration
  `033_room_booking_per_role.sql`.
- **Speakers can no longer book against a session everyone should be at.**
  Marking a keynote *everyone should be at this* stopped attendees from adding
  sessions while it ran but let anyone with the speaker role through. Only
  organisers can place a session against it now. Sessions already on the grid
  stay where they are.
