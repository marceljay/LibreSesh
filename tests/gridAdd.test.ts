import { bookingFromOpenFlag } from '../server/src/shared/roomBooking.js';
import { describe, expect, it } from 'vitest';
import type { Role } from '../server/src/shared/types.js';
import type { PermissionMatrix } from '../server/src/shared/capabilities.js';
import { bookableRun, type SlotClaim } from '../web/src/lib/gridAdd.js';
import type { Viewer } from '../web/src/lib/sessionPerms.js';

/**
 * Which empty slots of the grid offer to take a new session. Each case is one
 * of the server's refusals on `POST /sessions` (`assertMayPlace`,
 * `assertWithinRoomHours`, `assertNoOverlap`, `assertNotBlocked`), answered the same way before the
 * click instead of after the save.
 */
describe('bookableRun', () => {
  const everyone: Partial<PermissionMatrix> = {
    'session.create_open': ['user', 'speaker', 'admin'],
  };
  const viewer = (role: Role, permissions = everyone): Viewer => ({
    role,
    identityId: 1,
    myPersonIds: new Set(),
    permissions,
  });
  const open = { id: 1, booking: bookingFromOpenFlag(true) };
  const closed = { id: 2, booking: bookingFromOpenFlag(false) };
  const DAY = '2026-05-02';
  const DAY_END = 18 * 60;
  const at = (h: number, m = 0) => h * 60 + m;

  const run = (
    role: Role,
    room: typeof open | undefined,
    startMin: number,
    claims: SlotClaim[] = [],
    over: { archived?: boolean; permissions?: Partial<PermissionMatrix> } = {},
  ) =>
    bookableRun({
      viewer: viewer(role, over.permissions),
      room,
      day: DAY,
      startMin,
      dayEndMin: DAY_END,
      claims,
      archived: over.archived ?? false,
    });

  it('gives an attendee an open room until the end of the day', () => {
    expect(run('user', open, at(14))).toBe(4 * 60);
  });

  it('refuses a role without session.create_open', () => {
    expect(run('viewer', open, at(14))).toBe(0);
    expect(run('user', open, at(14), [], { permissions: {} })).toBe(0);
  });

  it('follows the matrix, not the role name', () => {
    const viewersToo = { 'session.create_open': ['viewer', 'user', 'speaker', 'admin'] as Role[] };
    expect(run('viewer', open, at(14), [], { permissions: viewersToo })).toBe(4 * 60);
  });

  it('refuses everyone on an archived event', () => {
    expect(run('admin', open, at(14), [], { archived: true })).toBe(0);
  });

  it('refuses a room closed to booking, except to an organiser', () => {
    expect(run('user', closed, at(14))).toBe(0);
    expect(run('speaker', closed, at(14))).toBe(0);
    expect(run('admin', closed, at(14))).toBe(4 * 60);
  });

  it('refuses a column that is not a room', () => {
    expect(run('admin', undefined, at(14))).toBe(0);
  });

  it('stops at the next session in the same room', () => {
    const claims = [{ roomId: 1, startMin: at(15), endMin: at(16), holdsFloor: false }];
    expect(run('user', open, at(14), claims)).toBe(60);
    // Half-open: a session may start the minute another ends.
    expect(run('user', open, at(16), claims)).toBe(2 * 60);
  });

  it('refuses a minute inside a session in that room', () => {
    const claims = [{ roomId: 1, startMin: at(15), endMin: at(16), holdsFloor: false }];
    expect(run('user', open, at(15), claims)).toBe(0);
    expect(run('user', open, at(15, 30), claims)).toBe(0);
  });

  it('ignores a session in another room', () => {
    const claims = [{ roomId: 2, startMin: at(14), endMin: at(16), holdsFloor: false }];
    expect(run('user', open, at(14), claims)).toBe(4 * 60);
  });

  it('lets an organiser double-book', () => {
    const claims = [{ roomId: 1, startMin: at(14), endMin: at(16), holdsFloor: true }];
    expect(run('admin', open, at(15), claims)).toBe(3 * 60);
  });

  it('keeps an attendee out of every room while a session holds the floor', () => {
    const claims = [{ roomId: 2, startMin: at(15), endMin: at(16), holdsFloor: true }];
    expect(run('user', open, at(15, 30), claims)).toBe(0);
    expect(run('user', open, at(14), claims)).toBe(60);
  });

  it('keeps a speaker out while a session holds the floor, as an attendee is', () => {
    const claims = [{ roomId: 2, startMin: at(15), endMin: at(16), holdsFloor: true }];
    expect(run('speaker', open, at(15, 30), claims)).toBe(0);
    expect(run('speaker', open, at(14), claims)).toBe(60);
  });

  it("asks the room about the viewer's own role, not about anyone", () => {
    const any = { startMin: null, endMin: null, windows: [] };
    const speakersOnly = { id: 3, booking: { user: null, speaker: any } };
    const attendeesOnly = { id: 4, booking: { user: any, speaker: null } };
    expect(run('user', speakersOnly, at(14))).toBe(0);
    expect(run('speaker', speakersOnly, at(14))).toBe(4 * 60);
    expect(run('user', attendeesOnly, at(14))).toBe(4 * 60);
    expect(run('speaker', attendeesOnly, at(14))).toBe(0);
  });

  it('offers only the hours the room gives the role', () => {
    const afternoons = {
      id: 5,
      booking: {
        user: { startMin: at(14), endMin: at(16), windows: [] },
        speaker: { startMin: null, endMin: null, windows: [] },
      },
    };
    expect(run('user', afternoons, at(13))).toBe(0);
    expect(run('user', afternoons, at(14))).toBe(2 * 60);
    expect(run('user', afternoons, at(15, 30))).toBe(30);
    expect(run('user', afternoons, at(16))).toBe(0);
    // The speaker's switch has no hours, and an organiser is held to none.
    expect(run('speaker', afternoons, at(13))).toBe(5 * 60);
    expect(run('admin', afternoons, at(13))).toBe(5 * 60);
  });

  it("lets one day replace the role's hours", () => {
    const room = {
      id: 6,
      booking: {
        user: {
          startMin: at(14),
          endMin: at(16),
          windows: [{ date: DAY, startMin: at(9), endMin: at(12) }],
        },
        speaker: null,
      },
    };
    expect(run('user', room, at(9))).toBe(3 * 60);
    expect(run('user', room, at(14))).toBe(0);
  });

  it('refuses a gap shorter than the shortest session', () => {
    const claims = [{ roomId: 1, startMin: at(14, 3), endMin: at(15), holdsFloor: false }];
    expect(run('user', open, at(14), claims)).toBe(0);
  });
});
