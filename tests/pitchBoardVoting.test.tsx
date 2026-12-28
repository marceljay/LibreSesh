// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../web/src/App';
import { installBrowserShims, routeFetchTo, settled } from './dom';
import { actorWithRole, makeHarness, seedEvent, type Agent, type Harness } from './helpers';

/**
 * The pitch board as a person meets it, mounted for real against the real
 * server: the vote stepper and its budget in the quadratic mode, and the
 * discussion under a pitch. jsdom has no layout, so this pins what the board
 * says and does, not how it looks.
 */
configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 30_000 });

const SLUG = 'testconf';
let harness: Harness;
let admin: Agent;
let attendee: Agent;
let errors: unknown[][];

const open = () => {
  window.history.pushState({}, '', `/e/${SLUG}/proposals`);
  return render(<App />);
};

beforeEach(async () => {
  installBrowserShims();
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });
  harness = makeHarness();
  seedEvent(harness.db);
  admin = await actorWithRole(harness, SLUG, 'admin-pw');
  attendee = await actorWithRole(harness, SLUG, 'user-pw');
  await attendee.post(`/api/e/${SLUG}/proposals`).send({ title: 'Lightning talks' }).expect(201);
});

afterEach(async () => {
  cleanup();
  await settled();
  harness.close();
  vi.restoreAllMocks();
  expect(errors, 'console.error was called').toEqual([]);
});

describe('the board in the quadratic mode', () => {
  beforeEach(async () => {
    await admin
      .patch(`/api/e/${SLUG}/settings`)
      .send({ pitchVoting: 'quadratic', pitchVoteCredits: 10 })
      .expect(200);
    routeFetchTo(attendee);
  });

  it('prices each vote, spends the budget, and stops at what it can pay for', async () => {
    open();
    expect(await screen.findByText('10 of 10 credits left')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add a vote, for 1 credit' }));
    expect(await screen.findByText('9 of 10 credits left')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a vote, for 3 credits' }));
    expect(await screen.findByText('6 of 10 credits left')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a vote, for 5 credits' }));
    expect(await screen.findByText('1 of 10 credits left')).toBeTruthy();
    expect(screen.getByText('3 votes · yours cost 9')).toBeTruthy();

    // A fourth vote costs 7 and there is 1 left.
    const more = screen.getByRole('button', { name: 'Add a vote, for 7 credits' });
    expect((more as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Take one vote back' }));
    expect(await screen.findByText('6 of 10 credits left')).toBeTruthy();
  });

  it('shows the interest toggle and no budget in the interest mode', async () => {
    await admin.patch(`/api/e/${SLUG}/settings`).send({ pitchVoting: 'interest' }).expect(200);
    open();
    expect(await screen.findByRole('button', { name: "I'd come to this" })).toBeTruthy();
    expect(screen.queryByText(/credits left/)).toBeNull();
  });
});

describe('the discussion on the board', () => {
  it('opens, takes a comment and counts it', async () => {
    routeFetchTo(attendee);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Discuss this pitch' }));
    expect(await screen.findByText('Nobody has said anything yet.')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Add to the discussion…'), {
      target: { value: 'Could this run as a workshop?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Post as/ }));
    expect(await screen.findByText('Could this run as a workshop?')).toBeTruthy();
    expect(await screen.findByRole('button', { name: '1 comment' })).toBeTruthy();
  });

  it('is gone, composer and count, when the event turns discussions off', async () => {
    await attendee
      .post(`/api/e/${SLUG}/proposals/1/comments`)
      .send({ body: 'Before the switch' })
      .expect(201);
    await admin
      .patch(`/api/e/${SLUG}/settings`)
      .send({ pitchDiscussionsEnabled: false })
      .expect(200);
    routeFetchTo(attendee);
    open();
    expect(await screen.findByText('Lightning talks')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /comment|Discuss this pitch/ })).toBeNull();
    });
  });

  it('offers a viewer the thread to read and nothing to write', async () => {
    await attendee
      .post(`/api/e/${SLUG}/proposals/1/comments`)
      .send({ body: 'Readable by all' })
      .expect(201);
    routeFetchTo(await actorWithRole(harness, SLUG, 'viewer-pw'));
    open();
    fireEvent.click(await screen.findByRole('button', { name: '1 comment' }));
    expect(await screen.findByText('Readable by all')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Add to the discussion…')).toBeNull();
  });
});
