import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS_INFO } from '../web/src/lib/settingsInfo.js';

/**
 * The Settings tab keeps at most one short line under a field and puts the
 * rest behind an ⓘ. These hold both halves: what is behind the ⓘ stays a
 * paragraph and not a page, and a long hint does not grow back under a field.
 */
const page = (name: string): string =>
  readFileSync(join(__dirname, '..', 'web', 'src', 'pages', name), 'utf8');

describe('the text behind a setting’s ⓘ', () => {
  it.each(Object.entries(SETTINGS_INFO))('%s runs 30 to 70 words', (_id, text) => {
    const words = text.trim().split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(30);
    expect(words).toBeLessThanOrEqual(70);
  });

  it('is all used, in the Settings form or the invite card', () => {
    const source = page('AdminPage.tsx') + page('AdminInvite.tsx');
    for (const id of Object.keys(SETTINGS_INFO)) {
      expect(source, id).toContain(`info={SETTINGS_INFO.${id}}`);
    }
  });
});

describe('a hint under a setting', () => {
  // Twelve words is about what one line of the form holds at its narrowest
  // desktop width. A template hint is counted as written, placeholders and all.
  const MAX_WORDS = 12;

  it.each(['AdminPage.tsx', 'AdminInvite.tsx'])('in %s is one short line', (name) => {
    const source = page(name);
    const settings =
      name === 'AdminPage.tsx'
        ? source.slice(source.indexOf("tab === 'settings'"), source.indexOf("tab === 'publish'"))
        : source;
    const hints = [...settings.matchAll(/hint="([^"]*)"/g), ...settings.matchAll(/`([^`]*)`/g)].map(
      (m) => m[1],
    );
    expect(hints.length).toBeGreaterThan(0);
    for (const hint of hints) {
      expect(hint.trim().split(/\s+/).length, hint).toBeLessThanOrEqual(MAX_WORDS);
    }
  });
});
