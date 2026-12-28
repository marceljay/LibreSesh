/**
 * What the ⓘ beside a setting says, on the Settings tab of Manage Event.
 *
 * The rule for that tab: under a field there is at most one short line, and
 * anything longer is here, behind the ⓘ. An entry runs 30 to 70 words — long
 * enough to answer "what does this do and what happens if I change it", short
 * enough to read in the panel without scrolling. `tests/settingsInfo.test.ts`
 * holds every entry to that count.
 *
 * Plain strings in one file, so the wording can be read and counted without
 * the JSX around it.
 */

/** Said under each of the three passwords: what a change does and does not do. */
const PASSWORD_CHANGE =
  'Changing it stops new sign-ins with the old one; people who already hold the role keep it.';

export const SETTINGS_INFO = {
  slug: 'The slug is the last part of the event’s address, /e/your-slug. Changing it moves the event to the new address. Everyone stays signed in with the role they have, because roles are held against the event and not its address, and the old address keeps working for links already shared.',
  weekRail:
    'Up to this many days, the schedule shows one row of day tabs. An event that runs longer than this splits its days into a rail of weeks, so that the tabs stay readable on a long event.',
  defaultView:
    'What someone sees before they pick a view: the list is one column in time order, the calendar is a grid of rooms. Everybody can still switch between the two, and a chosen view travels in the link they share.',
  design:
    'How this event looks to everyone who opens it. The design applies inside the event only. The login page and the events list are outside the event, so they keep the standard design whichever one you choose here.',
  designOwnChoice:
    'On by default. People can pick a different design for themselves in their profile menu. A person’s choice is kept in their own browser and changes nothing for anyone else. Turn this off to have everyone see the design chosen above.',
  sessionColor:
    'In the list view each session’s time stands on a colour. It can be the colour of the session’s room, its track or its format, as you set them in Manage Event. A session without a track or format is grey. If the event has no tracks or no formats at all, room colours are used.',
  officialBadge:
    'Off by default. Turn it on where the schedule mixes an organiser’s programme with sessions attendees put up themselves, and the difference is worth seeing at a glance. Where everything is official the tag says nothing, and on an open floor it is noise. A session’s own panel always says which it is, either way.',
  pitches:
    'Anyone proposes a session with no room or time, people register interest, and you place the popular ones on the grid. Turning it off removes the button, the page and the pitch form. It hides the board and never deletes it: the pitches, their interest and anything already placed are kept, and come back if you turn it on again.',
  pitchDiscussions:
    'On by default. Each pitch carries a thread where people ask about it and the pitcher answers, until it is placed on the grid. Who may write in it is a line in Permissions. Turning it off hides the threads, it never deletes them: the comments come back if you turn it on again.',
  pitchVoting:
    'Interest is one click per pitch. Quadratic voting gives each person a budget of credits to spread over the pitches still waiting for a slot: one vote on a pitch costs 1 credit, two cost 4, three cost 9. Credits come back when a pitch is placed or withdrawn. Switching keeps both: interest and votes already given wait for the mode they belong to.',
  pitchVoteCredits:
    'What each person may spend across the board. Lowering it takes no votes away: anyone left over the new budget can only lower their votes until they are back under it.',
  auditKeep:
    'The log in the Audit tab is append-only and nothing else prunes it. Past this many entries, the oldest are dropped as new ones arrive. Set it to 0 to keep every entry forever.',
  viewerPassword: `Anyone who types this password can read the schedule and change nothing. It is usually read aloud or shown on screen, so short is a fair trade. ${PASSWORD_CHANGE}`,
  userPassword: `Shared with everyone taking part, so expect it to be passed on. It gives the role your participants hold, with whatever the Permissions tab allows that role. ${PASSWORD_CHANGE}`,
  adminPassword: `This one changes the event: it gives the organiser role and everything in Manage Event. It is worth more length than the other two. ${PASSWORD_CHANGE}`,
  invitePassword:
    'Type any one of the event’s three passwords. The role the code grants is whichever one the password turns out to be. This event stores only hashes of its passwords, so what you type has to be checked against them and cannot be looked up or filled in for you.',
  inviteAddress:
    'The address the QR code and the link open. Change it when the address you are browsing from is not the one attendees will use, for example a forwarded dev port or a laptop on the local network. The choice is remembered on this device only.',
} as const;
