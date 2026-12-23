/**
 * Compare two runs of `readability-shots.ts` and print the result as Markdown.
 *
 *   npx tsx _planning/tools/readability-compare.ts <before-dir> <after-dir>
 *
 * Three questions, each answered from the numbers rather than by eye:
 * how much flagged text each page lost, whether any dense display changed
 * size, and whether any page gained a sideways scroll.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Shot {
  page: string;
  width: number;
  theme: string;
  text: { text: string; size: number; contrast: number; dense: boolean; why: string }[];
  dense: { name: string; width: number; height: number; scrollWidth: number; scrollHeight: number }[];
  under24: number;
  under44: number;
  sideways: boolean;
  pageHeight: number;
}
type Report = Record<string, Shot>;

const [beforeDir, afterDir] = process.argv.slice(2);
const load = (dir: string): Report =>
  JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
const before = load(beforeDir);
const after = load(afterDir);

const pages = [...new Set(Object.values(before).map((s) => s.page))];
const sum = (r: Report, page: string, pick: (s: Shot) => number): number =>
  Object.values(r)
    .filter((s) => s.page === page)
    .reduce((n, s) => n + pick(s), 0);
const count = (why: string) => (s: Shot) => s.text.filter((t) => t.why.includes(why)).length;

console.log('### Flagged text per page (all three widths, both themes)\n');
console.log(
  '| Page | Flagged before | Flagged after | Low contrast before → after | Too small before → after |',
);
console.log('| --- | ---: | ---: | ---: | ---: |');
let tb = 0;
let ta = 0;
for (const page of pages) {
  const b = sum(before, page, (s) => s.text.length);
  const a = sum(after, page, (s) => s.text.length);
  tb += b;
  ta += a;
  console.log(
    `| ${page} | ${b} | ${a} | ${sum(before, page, count('contrast'))} → ${sum(after, page, count('contrast'))} | ${sum(before, page, count('size'))} → ${sum(after, page, count('size'))} |`,
  );
}
console.log(`| **Total** | **${tb}** | **${ta}** | | |`);

console.log('\n### What is still flagged\n');
const left = new Map<string, number>();
for (const s of Object.values(after)) {
  for (const t of s.text) {
    const key = `${t.dense ? 'dense' : 'open'} · ${t.why} · ${t.size}px · ${t.contrast}:1 · "${t.text}"`;
    left.set(key, (left.get(key) ?? 0) + 1);
  }
}
const groups = new Map<string, number>();
for (const s of Object.values(after)) {
  for (const t of s.text) {
    const key = `${t.dense ? 'inside a dense display' : 'outside dense displays'}, ${t.why === 'size' ? 'size only' : t.why === 'contrast' ? 'contrast only' : 'both'}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
}
for (const [k, n] of [...groups].sort((x, y) => y[1] - x[1])) console.log(`- ${n} × ${k}`);
console.log('\nMost frequent:\n');
for (const [k, n] of [...left].sort((x, y) => y[1] - x[1]).slice(0, 40)) {
  console.log(`- ${n} × ${k}`);
}

console.log('\n### Dense displays: size before and after\n');
console.log('| Shot | Display | Before (w × h, scroll w × h) | After | Same |');
console.log('| --- | --- | --- | --- | --- |');
let moved = 0;
let held = 0;
for (const [key, b] of Object.entries(before)) {
  const a = after[key];
  if (!a) continue;
  b.dense.forEach((d, i) => {
    const e = a.dense[i];
    const fmt = (x?: typeof d): string =>
      x ? `${x.width} × ${x.height}, ${x.scrollWidth} × ${x.scrollHeight}` : 'missing';
    const same = e !== undefined && fmt(d) === fmt(e);
    if (same) held += 1;
    else {
      moved += 1;
      console.log(`| ${key} | ${d.name} | ${fmt(d)} | ${fmt(e)} | no |`);
    }
  });
}
console.log(`\n${held} dense boxes identical, ${moved} changed.`);

console.log('\n### Sideways scroll and page height\n');
console.log('| Shot | Sideways before | Sideways after | Height before | Height after |');
console.log('| --- | --- | --- | ---: | ---: |');
for (const [key, b] of Object.entries(before)) {
  const a = after[key];
  if (!a) continue;
  if (b.sideways !== a.sideways || Math.abs(a.pageHeight - b.pageHeight) > b.pageHeight * 0.15) {
    console.log(`| ${key} | ${b.sideways} | ${a.sideways} | ${b.pageHeight} | ${a.pageHeight} |`);
  }
}
const sidewaysAfter = Object.entries(after).filter(([, s]) => s.sideways).map(([k]) => k);
const sidewaysBefore = Object.entries(before).filter(([, s]) => s.sideways).map(([k]) => k);
console.log(`\nSideways before: ${sidewaysBefore.join(', ') || 'none'}`);
console.log(`Sideways after: ${sidewaysAfter.join(', ') || 'none'}`);

console.log('\n### Tap targets (buttons, tabs and block links)\n');
console.log('| Page | Under 24px before → after | Under 44px before → after |');
console.log('| --- | ---: | ---: |');
for (const page of pages) {
  console.log(
    `| ${page} | ${sum(before, page, (s) => s.under24)} → ${sum(after, page, (s) => s.under24)} | ${sum(before, page, (s) => s.under44)} → ${sum(after, page, (s) => s.under44)} |`,
  );
}
