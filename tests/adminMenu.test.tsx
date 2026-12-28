// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

it('gathers the host pages of /events in one menu', async () => {
  open('/events');
  const button = await screen.findByRole('button', { name: /Admin/ });
  expect(screen.queryByRole('menu')).toBeNull();
  fireEvent.click(button);
  const items = screen.getAllByRole('menuitem');
  expect(items.map((i) => i.getAttribute('href'))).toEqual([
    '/new',
    '/import',
    '/host',
    '/host/demo',
  ]);
  await waitFor(() => expect(document.activeElement).toBe(items[0]));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(button));
});
