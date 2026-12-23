import { useEffect, useState } from 'react';

/**
 * The dev bar's controls for the readability work (the "Readability" spec in
 * `_planning/specs/`): try a text font, and see what the pass changed.
 *
 * Dev server only, like the bar it sits in: this module is reached through
 * `DevBar`, which a production bundle does not carry, so neither the font
 * packages nor the "before" stylesheet below ship to anyone.
 *
 * Which font the app ships is an open decision (D11). Until it is made the
 * stylesheet still names Inter and loads nothing, and this picker is how the
 * candidates are compared on the real pages.
 */

const FALLBACK =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

interface FontChoice {
  id: string;
  /** On the button. */
  short: string;
  /** In its tooltip. */
  label: string;
  /** The `--font-sans` value, or null to leave the stylesheet's own. */
  stack: string | null;
  load?: () => Promise<unknown>;
}

const FONTS: FontChoice[] = [
  { id: 'shipped', short: 'shipped', label: 'as shipped (Inter named, not loaded)', stack: null },
  {
    id: 'atkinson',
    short: 'Atkinson',
    label: 'Atkinson Hyperlegible Next',
    stack: `'Atkinson Hyperlegible Next Variable', ${FALLBACK}`,
    load: () => import('@fontsource-variable/atkinson-hyperlegible-next/wght.css'),
  },
  {
    id: 'inter',
    short: 'Inter',
    label: 'Inter (loaded)',
    stack: `'Inter Variable', ${FALLBACK}`,
    load: () => import('@fontsource-variable/inter/wght.css'),
  },
  { id: 'system', short: 'system', label: 'system font', stack: FALLBACK },
];

type Mode = 'after' | 'outline' | 'before';
const MODES: { id: Mode; short: string; label: string }[] = [
  { id: 'after', short: 'after', label: 'after (this branch)' },
  { id: 'outline', short: 'outline changes', label: 'after, changes outlined' },
  { id: 'before', short: 'before', label: 'before (old sizes and grey)' },
];

const FONT_KEY = 'libresesh.devbar.font';
const MODE_KEY = 'libresesh.devbar.readability';
const BEFORE_ID = 'dev-readability-before';
const OUTLINE_ID = 'dev-readability-outline';
const MARK = 'data-readability-changed';

/**
 * The values the pass replaced. Unlayered and written after the app's own
 * sheet, so it wins over both `@theme` (a cascade layer) and `:root`.
 *
 * It restores the two type steps and the light theme's muted grey. It cannot
 * restore what was a class edit rather than a token: text that was
 * `text-stone-400 dark:text-stone-500` now reads the muted token, so "before"
 * shows it one step darker than it really was (light) or lighter (dark).
 */
const BEFORE_CSS = `
html:root, html:root [data-dense] {
  --text-xs: 0.75rem;
  --text-xs--line-height: calc(1 / 0.75);
  --text-sm: 0.875rem;
  --text-sm--line-height: calc(1.25 / 0.875);
}
html:root:not(.dark) { --muted-foreground: var(--color-stone-500); }
`;

/** Magenta: the text got larger. Cyan: its colour changed. Green: one of the
 *  per-component edits (a heading restyled, a tap area raised, a title allowed
 *  a second line), which no token switch can find and are matched by class. */
const OUTLINE_CSS = `
[${MARK}~="size"] { outline: 2px solid #d6249f !important; outline-offset: 1px; }
[${MARK}="colour"] { outline: 2px dashed #0891b2 !important; outline-offset: 1px; }
.min-h-11, .line-clamp-2.text-lg, h2.text-lg.text-foreground {
  outline: 2px solid #16a34a !important; outline-offset: 2px;
}
`;

function read(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the next load, which is fine.
  }
}

function setSheet(id: string, css: string | null): void {
  const existing = document.getElementById(id);
  if (css === null) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.append(style);
}

interface Counts {
  size: number;
  colour: number;
}

/**
 * Find the text this pass changed by measuring it twice: once as it is, once
 * with the old token values switched back in. Whatever computes to a different
 * size or colour is marked. Measuring rather than listing classes means a new
 * use of `text-xs` next month is found without anyone updating a list.
 */
function markChanges(): Counts {
  for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK);
  const items: { el: Element; size: string; colour: string }[] = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[data-dev-bar]')) continue;
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
    if (!ownText || el.getClientRects().length === 0) continue;
    const s = getComputedStyle(el);
    items.push({ el, size: s.fontSize, colour: s.color });
  }
  setSheet(BEFORE_ID, BEFORE_CSS);
  const counts: Counts = { size: 0, colour: 0 };
  for (const item of items) {
    const s = getComputedStyle(item.el);
    const size = s.fontSize !== item.size;
    const colour = s.color !== item.colour;
    if (size) counts.size += 1;
    if (colour) counts.colour += 1;
    if (size || colour) {
      item.el.setAttribute(MARK, size && colour ? 'size colour' : size ? 'size' : 'colour');
    }
  }
  setSheet(BEFORE_ID, null);
  return counts;
}

export function DevReadability() {
  const [font, setFont] = useState(() => read(FONT_KEY, 'shipped'));
  const [mode, setMode] = useState<Mode>(() => read(MODE_KEY, 'after') as Mode);
  const [counts, setCounts] = useState<Counts | null>(null);

  useEffect(() => {
    const choice = FONTS.find((f) => f.id === font) ?? FONTS[0];
    const root = document.documentElement;
    let cancelled = false;
    const apply = (): void => {
      if (cancelled) return;
      if (choice.stack === null) root.style.removeProperty('--font-sans');
      else root.style.setProperty('--font-sans', choice.stack);
    };
    if (choice.load) void choice.load().then(apply);
    else apply();
    return () => {
      cancelled = true;
    };
  }, [font]);

  useEffect(() => {
    setSheet(BEFORE_ID, mode === 'before' ? BEFORE_CSS : null);
    setSheet(OUTLINE_ID, mode === 'outline' ? OUTLINE_CSS : null);
    if (mode !== 'outline') {
      for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK);
      setCounts(null);
      return;
    }
    // Pages change under the bar: a route, a menu opening, a list loading.
    // Measure again shortly after the DOM settles. Only child-list changes are
    // watched, so the marks this writes (attributes) do not retrigger it.
    let timer = 0;
    const scan = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setCounts(markChanges()), 300);
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [mode]);

  // Buttons, not a dropdown: every choice is visible in the bar, and one click
  // flips between two states, which is what comparing them needs.
  const pill = (on: boolean): string =>
    `rounded-sm border px-1 ${
      on
        ? 'border-amber-950 bg-amber-950 text-amber-50 dark:border-amber-100 dark:bg-amber-100 dark:text-amber-950'
        : 'border-amber-300 hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900'
    }`;

  return (
    <>
      <span className="flex items-center gap-1" role="group" aria-label="Text font">
        font
        {FONTS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={font === f.id}
            title={f.label}
            onClick={() => {
              setFont(f.id);
              write(FONT_KEY, f.id);
            }}
            className={pill(font === f.id)}
          >
            {f.short}
          </button>
        ))}
      </span>
      <span
        className="flex items-center gap-1"
        role="group"
        aria-label="Readability changes"
        title="Outlines: magenta = text got larger, cyan dashed = colour changed, green = heading, tap area or title edited by hand"
      >
        readability
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            title={m.label}
            onClick={() => {
              setMode(m.id);
              write(MODE_KEY, m.id);
            }}
            className={pill(mode === m.id)}
          >
            {m.short}
          </button>
        ))}
        {counts && (
          <span>
            <b className="font-semibold text-[#d6249f]">{counts.size} larger</b>,{' '}
            <b className="font-semibold text-[#0891b2]">{counts.colour} recoloured</b>
          </span>
        )}
      </span>
    </>
  );
}
