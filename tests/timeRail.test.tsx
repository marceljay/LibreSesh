import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { TimeRail } from '../web/src/components/TimeRail';

const render = (color?: string) =>
  renderToStaticMarkup(createElement(TimeRail, { start: '15:30', end: '17:00', color }));

describe('the time on the leading edge of a list card', () => {
  it('says when the session starts and ends', () => {
    expect(render('#BFD7E8').replace(/<[^>]+>/g, '')).toBe('15:30 to 17:00');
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
