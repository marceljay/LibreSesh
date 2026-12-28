// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { seedDemoEvent } from '../server/src/seed.js';
import { App } from '../web/src/App';
import { installBrowserShims, routeFetchTo, settled } from './dom';
import { agentFor, makeHarness, type Harness } from './helpers';

configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 20_000 });

let harness: Harness;
beforeEach(() => {
  installBrowserShims();
  harness = makeHarness();
  routeFetchTo(agentFor(harness));
});
afterEach(async () => {
  cleanup();
  await settled();
  harness.close();
  vi.restoreAllMocks();
});

const open = (path: string) => {
  window.history.pushState({}, '', path);
  render(<App />);
};

it('generates a demo event, then asks before regenerating it', async () => {
  open('/host/demo');
  fireEvent.change(await screen.findByLabelText('Instance password'), {
    target: { value: 'instance-pw' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Spring Demo' } });
  fireEvent.click(screen.getByLabelText('Quadratic voting on pitches'));
  fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
  await screen.findByText('Spring Demo is ready');
  expect(screen.getByText(/only time they are shown/)).toBeTruthy();
  const event = () =>
    harness.db
      .prepare<[], { slug: string; pitch_voting: string; name: string }>(
        'SELECT slug, pitch_voting, name FROM events',
      )
      .all();
  expect(event()).toEqual([
    { slug: 'spring-demo', pitch_voting: 'quadratic', name: 'Spring Demo' },
  ]);

  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Spring Demo' }));
  // The settings it was made with are the starting point.
  expect((screen.getByLabelText('Quadratic voting on pitches') as HTMLInputElement).checked).toBe(
    true,
  );
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Summer Demo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));
  const dialog = await screen.findByRole('dialog');
  expect(event()[0]!.name).toBe('Spring Demo');
  fireEvent.click(
    [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Regenerate')!,
  );
  await waitFor(() => expect(event()[0]!.name).toBe('Summer Demo'));
  await screen.findByText('Summer Demo is ready');
  expect(event()).toHaveLength(1);
});

it('archives a demo from the list after asking, and brings it back', async () => {
  seedDemoEvent(harness.db, { slug: 'spring', name: 'Spring Demo' });
  open('/host/demo');
  fireEvent.change(await screen.findByLabelText('Instance password'), {
    target: { value: 'instance-pw' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  const archived = () =>
    harness.db.prepare<[], { archived: number }>('SELECT archived FROM events').get()!.archived;

  fireEvent.click(await screen.findByRole('button', { name: 'Archive Spring Demo' }));
  const dialog = await screen.findByRole('dialog');
  expect(archived()).toBe(0);
  fireEvent.click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Archive')!);
  fireEvent.click(await screen.findByRole('button', { name: 'Un-archive Spring Demo' }));
  await screen.findByRole('button', { name: 'Archive Spring Demo' });
  expect(archived()).toBe(0);
});

it('says that a wrong instance password is wrong, and not that a role is missing', async () => {
  open('/host/demo');
  fireEvent.change(await screen.findByLabelText('Instance password'), {
    target: { value: 'nope' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByText(/not this instance’s password/);
  expect(screen.queryByText(/Your role/)).toBeNull();
});
