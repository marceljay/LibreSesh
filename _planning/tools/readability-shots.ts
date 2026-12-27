/**
 * Screenshots and measurements for the readability spec
 * (`_planning/specs/`, "Readability").
 *
 *   npm run build && npx tsx _planning/tools/readability-shots.ts <out-dir>
 *
 * Boots the built server on a free port with a throwaway database in demo
 * mode, signs in as an organiser, and visits every page at three widths in
 * both themes. For each visit it writes a full-page screenshot and records:
 *
 * - text under 4.5:1 contrast or under the size floor (14px, or 12px inside
 *   `[data-dense]`), by the same arithmetic as the handover's console script;
 * - whether the page scrolls sideways;
 * - the box of every `[data-dense]` element, so two runs can be compared
 *   number for number without trusting the eye;
 * - buttons and links shorter than 24px and shorter than 44px.
 *
 * Run it on two builds and diff the two `report.json` files with
 * `readability-compare.ts`.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';

const CHROMIUM = process.env.CHROMIUM ?? '/usr/bin/chromium';
const SLUG = 'democonf-2026';
const LONG = 'longconf-2026';
const out = resolve(process.argv[2] ?? 'readability-shots');
mkdirSync(out, { recursive: true });

if (!existsSync('web/dist/index.html') || !existsSync('server/dist/index.js')) {
  console.error('No build to drive. Run `npm run build` first.');
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'libresesh-readability-'));
const port = 4100 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server/dist/index.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    DATABASE_PATH: join(work, 'app.db'),
    COOKIE_SECRET: 'readability-shots',
    DEMO_MODE: '1',
    SERVE_STATIC: '1',
    TELEGRAM_BOT_TOKEN: '123456789:AA-readability-not-a-real-bot',
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
process.on('exit', () => server.kill());

for (let i = 0; i < 40; i += 1) {
  try {
    if ((await fetch(`${BASE}/api/events`)).ok) break;
  } catch {
    // not up yet
  }
  await new Promise((r) => setTimeout(r, 250));
}

/** Runs in the page. Kept as one function so it can be handed to evaluate. */
function measure() {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (c: string): number[] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
  };
  const lum = (c: number[]): number => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const backdrop = (el: Element | null): number[] => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 250) return c;
    }
    return [255, 255, 255, 255];
  };
  const text: { text: string; size: number; contrast: number; dense: boolean; why: string }[] = [];
  for (const e of document.querySelectorAll('body *')) {
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
    if (!own || !e.getClientRects().length) continue;
    // The dev bar is not part of the product and is not in a built bundle
    // anyway; `aria-hidden` decoration carries no words to read.
    if (e.closest('[aria-hidden="true"]')) continue;
    const s = getComputedStyle(e);
    if (s.visibility === 'hidden') continue;
    const bg = backdrop(e);
    let opacity = 1;
    for (let n: Element | null = e; n; n = n.parentElement) {
      opacity *= Number(getComputedStyle(n).opacity);
    }
    const fg = rgba(s.color).map((v, i) => v * opacity + bg[i] * (1 - opacity));
    const [hi, lo] = [lum(fg.slice(0, 3)), lum(bg.slice(0, 3))].sort((a, b) => b - a);
    const contrast = Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
    const size = parseFloat(s.fontSize);
    const dense = e.closest('[data-dense]') !== null;
    const min = dense ? 12 : 14;
    const why = [contrast < 4.5 ? 'contrast' : '', size < min ? 'size' : '']
      .filter(Boolean)
      .join('+');
    if (why) {
      text.push({ text: (e.textContent ?? '').trim().slice(0, 40), size, contrast, dense, why });
    }
  }
  const dense = [...document.querySelectorAll('[data-dense]')].map((e) => {
    const r = e.getBoundingClientRect();
    return {
      name: e.getAttribute('data-dense') ?? '',
      width: Math.round(r.width),
      height: Math.round(r.height),
      scrollWidth: e.scrollWidth,
      scrollHeight: e.scrollHeight,
    };
  });
  let under24 = 0;
  let under44 = 0;
  for (const e of document.querySelectorAll('a[href], button, [role="button"], [role="tab"]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // A link inside a sentence is exempt from the target-size rule.
    if (getComputedStyle(e).display === 'inline') continue;
    if (r.height < 24) under24 += 1;
    if (r.height < 44) under44 += 1;
  }
  const root = document.documentElement;
  return {
    text,
    dense,
    under24,
    under44,
    sideways: root.scrollWidth > root.clientWidth,
    pageHeight: root.scrollHeight,
    fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
    bodyFont: getComputedStyle(document.body).fontFamily.split(',')[0].trim(),
  };
}

type Measured = ReturnType<typeof measure>;
const report: Record<string, Measured & { width: number; theme: string; page: string }> = {};

const WIDTHS = [390, 768, 1280];
const THEMES = ['light', 'dark'] as const;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--no-sandbox'] });

for (const width of WIDTHS) {
  for (const theme of THEMES) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
      // The grid draws a line at the current minute. Pin the zone so two runs
      // an hour apart still land in the same part of the day.
      timezoneId: 'Europe/Berlin',
    });
    // tsx compiles with esbuild's keepNames, which wraps inner functions in a
    // `__name` helper that exists in Node and not in the page.
    await context.addInitScript('globalThis.__name = (f) => f');
    await context.addInitScript((t) => {
      localStorage.setItem('libresesh.theme', t);
      localStorage.setItem('libresesh.devbar.collapsed', '1');
    }, theme);
    // The now-line and the "now" badges follow the clock. Hold it at 11:00 so
    // a run in the morning and one at night draw the same day.
    const eleven = new Date();
    eleven.setUTCHours(10, 0, 0, 0);
    await context.clock.setFixedTime(eleven);
    const page: Page = await context.newPage();
    const settle = (): Promise<void> =>
      page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => undefined);
    const shoot = async (name: string, fullPage = true): Promise<void> => {
      await settle();
      await page.waitForTimeout(400);
      const key = `${name}-${width}-${theme}`;
      await page.screenshot({ path: join(out, `${key}.png`), fullPage });
      report[key] = { ...(await page.evaluate(measure)), width, theme, page: name };
    };
    const go = async (path: string): Promise<void> => {
      await page.goto(BASE + path);
      await settle();
    };

    await go('/');
    await shoot('landing');
    await go('/events');
    await shoot('events');
    await go('/new');
    await shoot('new-event');
    await go(`/e/${SLUG}`);
    await page.getByLabel('Username').waitFor();
    await shoot('entry');
    await page.getByLabel('Username').fill(`Shots ${width}${theme}`);
    await shoot('entry-named');
    await page.getByRole('button', { name: /Organiser/ }).click();
    await page.locator('[data-tour="add"]').waitFor({ timeout: 10_000 });

    await go(`/e/${SLUG}?view=cal`);
    await shoot('schedule-grid', false);
    await go(`/e/${SLUG}?view=list`);
    await shoot('schedule-list');
    await page.getByText('Anonymous identity, real names').first().click();
    await page.waitForURL(/\/s\/\d+/);
    await shoot('session-panel', false);
    await go(`${new URL(page.url()).pathname.replace(/\/$/, '')}/full`);
    await shoot('session-full');
    await go(`/e/${SLUG}/agenda`);
    await shoot('agenda');
    await go(`/e/${SLUG}/search?q=identity`);
    await shoot('search');
    await go(`/e/${SLUG}/proposals`);
    await shoot('proposals');
    for (const tab of ['programme', 'people', 'permissions', 'settings', 'publish', 'audit']) {
      await go(`/e/${SLUG}/admin?tab=${tab}`);
      await shoot(`admin-${tab}`);
    }
    // The fortnight fixture: tracks, the week rail and the most rooms.
    await go(`/e/${LONG}`);
    await page.getByLabel('Username').fill(`Long ${width}${theme}`);
    await page.getByRole('button', { name: /Organiser/ }).click();
    await page.locator('[data-tour="add"]').waitFor({ timeout: 10_000 });
    await go(`/e/${LONG}?view=cal`);
    await shoot('long-grid', false);
    await context.close();
  }
}

await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
const total = Object.values(report).reduce((n, r) => n + r.text.length, 0);
console.log(`${Object.keys(report).length} screenshots in ${out}; ${total} text items flagged`);
process.exit(0);
