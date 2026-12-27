// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContributionDto, SessionDto } from '../server/src/shared/types';
import { SessionDetail, type SessionDetailProps } from '../web/src/components/SessionDetail';
import { installBrowserShims } from './dom';

/**
 * A posted contribution is appended at the end of its kind's list, and on the
 * full page the composer sits above the lists. On a long list the new row is
 * screens away, so the row is scrolled into view when it arrives; otherwise
 * a toast says it was added while the entry itself stays out of sight.
 */

const session = {
  id: 1,
  roomId: 1,
  type: 'open',
  title: 'Analytical engines',
  description: '',
  speakers: [],
  livestreams: [],
  startsAt: '2026-06-01T08:00:00.000Z',
  endsAt: '2026-06-01T09:00:00.000Z',
  tagIds: [],
  createdBy: 3,
  createdByName: 'ada',
  createdAt: '2026-05-20T08:00:00.000Z',
  updatedAt: '2026-05-20T08:00:00.000Z',
  seriesId: null,
  draft: false,
} as unknown as SessionDto;

const question = (id: number, body: string): ContributionDto => ({
  id,
  sessionId: 1,
  kind: 'question',
  body,
  url: null,
  createdBy: 3,
  createdByName: 'grace',
  createdAt: '2026-06-01T08:00:00.000Z',
  hidden: false,
});

const tree = (contributions: ContributionDto[], onAdd: SessionDetailProps['onAdd']) => (
  <MemoryRouter>
    <SessionDetail
      session={session}
      slug="testconf"
      rooms={[{ id: 1, name: 'Open Room' } as SessionDetailProps['rooms'][number]]}
      tags={[]}
      tracks={[]}
      formats={[]}
      people={[]}
      contributions={contributions}
      displayName="grace"
      timezone="Europe/Berlin"
      canEdit={false}
      canDelete={false}
      canContribute
      upgradeUnlocksContributions={false}
      canModerate={false}
      canRemoveContribution={() => false}
      archived={false}
      starred={false}
      userLabel="attendee"
      isAdmin={false}
      layout="page"
      collapseAt={null}
      onEdit={() => {}}
      onDelete={() => {}}
      onAdd={onAdd}
      onRemoveContribution={() => {}}
      onToggleHidden={() => {}}
    />
  </MemoryRouter>
);

let scrolled: Element[];

beforeEach(() => {
  installBrowserShims();
  scrolled = [];
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
    scrolled.push(this);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const post = (text: string) => {
  fireEvent.change(screen.getByPlaceholderText('Add a question…'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Post as grace' }));
};

describe('a contribution just posted', () => {
  it('is scrolled into view when it arrives in the list', async () => {
    const existing = [question(1, 'First?')];
    const onAdd = vi.fn(async () => {});
    const view = render(tree(existing, onAdd));

    post('Mine?');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith('question', 'Mine?', undefined));
    expect(scrolled).toEqual([]);

    view.rerender(tree([...existing, question(2, 'Mine?')], onAdd));
    await waitFor(() => expect(scrolled).toHaveLength(1));
    expect(scrolled[0]?.textContent).toContain('Mine?');
  });

  it("does not scroll to somebody else's contribution", async () => {
    const existing = [question(1, 'First?')];
    const view = render(tree(existing, async () => {}));
    view.rerender(tree([...existing, question(2, 'Theirs?')], async () => {}));
    await Promise.resolve();
    expect(scrolled).toEqual([]);
  });
});
