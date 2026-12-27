import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { TimeRail } from '../web/src/components/TimeRail';
import { slotDuration } from '../web/src/lib/format';

const render = (color?: string) =>
  renderToStaticMarkup(createElement(TimeRail, { startMin: 930, endMin: 1020, color }));

describe('the time on the leading edge of a list card', () => {
  it('says when the session starts and ends, and how long it runs', () => {
    expect(render('#BFD7E8').replace(/<[^>]+>/g, '')).toBe('15:30 to 17:00, 90 min');
  });

  it('picks ink that reads on the colour', () => {
    expect(render('#BFD7E8')).toContain('--rail:#BFD7E8;--rail-ink:#000000');
    expect(render('#000000')).toContain('--rail-ink:#FFFFFF');
  });

  it('is neutral with no colour, or one that is not a hex literal', () => {
    expect(render()).not.toContain('--rail');
    expect(render('tomato')).not.toContain('--rail');
  });
});

describe('the length of a slot', () => {
  it.each([
    [5, '5 min'],
    [60, '60 min'],
    [90, '90 min'],
    [95, '1 h 35 min'],
    [120, '2 h'],
    [125, '2 h 5 min'],
    [480, '8 h'],
  ])('%i minutes reads %s', (minutes, text) => {
    expect(slotDuration(minutes)).toBe(text);
  });
});
