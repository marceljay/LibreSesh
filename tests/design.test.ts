// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN, DESIGNS, parseDesign } from '../server/src/shared/designs';
import { applyDesign, effectiveDesign } from '../web/src/lib/useDesign';

/**
 * A design is named in two places that nothing ties together at build time:
 * the list in `shared/designs.ts` and a `:root[data-design='<id>']` block in
 * the stylesheet. A design missing its block would be a setting that does
 * nothing.
 */
const css = readFileSync(join(__dirname, '..', 'web', 'src', 'index.css'), 'utf8');

function block(id: string): string | null {
  const match = new RegExp(`:root\\[data-design='${id}'\\]\\s*\\{([^}]*)\\}`).exec(css);
  return match ? match[1] : null;
}

describe('a stored design', () => {
  it('reads as the default when missing or not one this version has', () => {
    expect(parseDesign(null)).toBe(DEFAULT_DESIGN);
    expect(parseDesign('a-design-since-removed')).toBe(DEFAULT_DESIGN);
    expect(parseDesign('alternative')).toBe('alternative');
  });

  it('is written on <html> as data-design, and the default as no attribute', () => {
    const root = document.createElement('html');
    applyDesign('alternative', root);
    expect(root.getAttribute('data-design')).toBe('alternative');
    applyDesign(DEFAULT_DESIGN, root);
    expect(root.hasAttribute('data-design')).toBe(false);
  });
});

describe('the design a person sees', () => {
  it('is the event’s when they have picked none', () => {
    expect(effectiveDesign({ design: 'alternative', designOverridable: true }, null)).toBe(
      'alternative',
    );
  });

  it('is their own pick while the organiser allows one', () => {
    expect(effectiveDesign({ design: 'alternative', designOverridable: true }, 'standard')).toBe(
      'standard',
    );
  });

  it('is the event’s once the organiser turns own choices off', () => {
    expect(effectiveDesign({ design: 'alternative', designOverridable: false }, 'standard')).toBe(
      'alternative',
    );
  });
});

describe('every design an organiser can pick', () => {
  it('has a token block in the stylesheet, except the default, which has none', () => {
    for (const { id } of DESIGNS) {
      if (id === DEFAULT_DESIGN) expect(block(id)).toBeNull();
      else expect(block(id)).toMatch(/--[a-z-]+:/);
    }
  });

  it('leaves the type scale to the readability work', () => {
    for (const { id } of DESIGNS) expect(block(id) ?? '').not.toContain('--text-');
  });
});
