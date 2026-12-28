import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `/` used to be the list of every event on the instance. That said nothing
 * about what LibreSesh is — the explanation was in the About dialog, behind a
 * "?" you only reach once you are inside an event — and it published the whole
 * event list to anyone who loaded the root of a public box.
 *
 * There is no DOM in this suite, so what is pinned here is the shape of the
 * arrangement: which component answers `/`, that the list kept an address of
 * its own, that nothing still points at `/` meaning "the list", and that the
 * landing page answers the four questions it exists to answer. The regression
 * this guards is a quiet one — a route table is easy to revert by hand, and
 * the page would still render.
 */
const WEB_SRC = join(__dirname, '..', 'web', 'src');
const app = readFileSync(join(WEB_SRC, 'App.tsx'), 'utf8');
const landing = readFileSync(join(WEB_SRC, 'pages', 'LandingPage.tsx'), 'utf8');
const preview = readFileSync(join(WEB_SRC, 'pages', 'BoardPreview.tsx'), 'utf8');
const ui = readFileSync(join(WEB_SRC, 'components', 'ui.tsx'), 'utf8');
const eventList = readFileSync(join(WEB_SRC, 'pages', 'EventListPage.tsx'), 'utf8');

describe('the root is a landing page, not the event list', () => {
  it('answers `/` with the landing page', () => {
    expect(app).toMatch(/<Route path="\/" element=\{<LandingPage \/>\} \/>/);
  });

  it('gives the event list its own address', () => {
    expect(app).toMatch(/<Route path="\/events" element=\{<EventListPage \/>\} \/>/);
  });

  it('sends the catch-all home to `/`', () => {
    // Home is one place, and it is where the logo goes. A URL that no longer
    // resolves is most often a stale or mistyped event link, which the page
    // explaining what to do with an event link answers better than a list of
    // events that are not yours.
    expect(app).toMatch(/<Route path="\*" element=\{<Navigate to="\/" replace \/>\} \/>/);
  });
});

describe('the logo goes home, and the list keeps its own way back', () => {
  it('sends every logo to `/`, under one label', () => {
    // Four of them: the event bar (one row, every page of an event), the
    // list itself, the login page (2026-09-07, the one page that had none)
    // and the features page.
    // They used to mean "all events"; they mean "home" now, and the label has
    // to move with the target or it describes the old destination.
    const logos = tsxFiles(WEB_SRC).flatMap((file) => {
      const source = readFileSync(file, 'utf8');
      return [...source.matchAll(/<Link[\s\S]{0,200}?aria-label="LibreSesh home"/g)].map(
        (match) => ({ file, to: /to="([^"]+)"/.exec(match[0])?.[1] }),
      );
    });
    expect(logos).toHaveLength(4);
    expect(logos.every((logo) => logo.to === '/')).toBe(true);
  });

  it('leaves no link still labelled for the list it no longer opens', () => {
    const stale = tsxFiles(WEB_SRC).filter((file) =>
      /aria-label="All events"/.test(readFileSync(file, 'utf8')),
    );
    expect(stale).toEqual([]);
  });

  it('keeps the "back to the list" links pointing at the list', () => {
    // These are not the logo: they are the way back to where you came from,
    // and they were correct before the logo moved. Eleven of them, counting
    // the landing page's own call to action, the login page's "All events",
    // the track and room pages' error states and the host's two pages.
    const backLinks = tsxFiles(WEB_SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/to="\/events"/g)].map(() => file),
    );
    expect(backLinks).toHaveLength(11);
  });

  it('keeps the list one click from `/`', () => {
    // After the logo moved, this is the only way into `/events` from inside
    // the app. Lose it and the list is reachable only by typing the URL.
    expect(landing).toContain('to="/events"');
  });
});

describe('the landing page says what this is', () => {
  it('names what the thing is for', () => {
    expect(landing).toContain('(un)conferences');
  });

  it('carries the licence, which is most of the point of it being open source', () => {
    expect(landing).toContain('MIT licensed');
    expect(landing).toContain('github.com/marceljay/LibreSesh');
  });

  it('tells someone holding an event link that the link is the whole way in', () => {
    // The commonest visitor by far. Without this they hunt for their event in
    // a list they have no business in — or, on an instance that hides it,
    // conclude the link was wrong.
    expect(landing).toMatch(/Holding a link to an event/);
  });

  it('does not fetch the event list', () => {
    // The second reason `/` stopped being the list: loading the root of a
    // public instance should not enumerate every event on the box.
    expect(landing).not.toContain('listEvents');
    expect(landing).not.toContain('api.');
  });
});

describe('the features sit further down the same page', () => {
  it('lists them for both audiences, under an anchor the hero links to', () => {
    // One page, not a subpage: the hero stays the first screen and the
    // feature list is reached by scrolling or by the in-page link.
    expect(landing).toContain('id="features"');
    expect(landing).toContain('href="#features"');
    expect(landing).toContain('heading="For everyone at the event"');
    expect(landing).toContain('heading="For organisers"');
  });

  it('gives the full list a page of its own, one click away', () => {
    // The cards are a selection; `/features` is everything, at an address
    // that can be sent to someone asking "does it do X?".
    expect(app).toMatch(/<Route path="\/features" element=\{<FeaturesPage \/>\} \/>/);
    expect(landing).toContain('to="/features"');
  });
});

describe('the board preview is markup, not a screenshot', () => {
  it('carries both themes', () => {
    // The reason it is not the design draft's PNG: a screenshot has one theme
    // and the app has two, so a single image is wrong half the time.
    expect(preview).toContain('dark:bg-stone-900');
    expect(preview).toContain('dark:border-stone-700');
  });

  it('is hidden from assistive tech, and captioned instead', () => {
    // These are not real sessions. Announcing them as if they were — times,
    // rooms, speakers, a star that does nothing — is worse than the picture.
    expect(preview).toContain('aria-hidden="true"');
    expect(preview).toContain('<figcaption');
  });

  it('shows an unclaimed slot, which is the thing being claimed about', () => {
    expect(preview).toContain('anyone can claim this');
  });

  it('draws its tags with the same chip the schedule uses', () => {
    // Not hand-picked hex, and not a chip of its own: the preview has to keep
    // looking like the app, so it renders `TagChip` — which carries the
    // stored colour as a wash and an edge rather than a fill. `readableInk`
    // went with the fill: neutral ink on the page's own background needs no
    // per-colour decision.
    expect(preview).toContain('TagChip');
    expect(preview).toContain('color={tag.color}');
    expect(preview).not.toContain('readableInk');
  });
});

describe('the shared button class keeps the shape a <button> needs', () => {
  it('leaves `inline-flex` off the primary class', () => {
    // A <button> centres its label by the UA's `text-align: center`; make it a
    // flex container and the label becomes a flex item at `flex-start`, which
    // silently left-aligns all eight full-width PrimaryButtons — the login page's
    // "Enter schedule" among them. This used to be pinned through the landing
    // page, which was the only <a> borrowing the class; the landing page has
    // its own, larger buttons now, so the rule is pinned where it lives.
    const primary = /export const primaryButtonClass =([\s\S]*?);\n/.exec(ui)?.[1] ?? '';
    expect(primary).not.toBe('');
    expect(primary).not.toContain('inline-flex');
  });

  it('keeps it on the secondary class, which only ever dresses an <a> or a <button>', () => {
    const secondary = /export const secondaryButtonClass =([\s\S]*?);\n/.exec(ui)?.[1] ?? '';
    expect(secondary).toContain('inline-flex');
  });
});

describe("the landing page does not borrow the app's inline controls", () => {
  it('draws its own buttons instead', () => {
    // The app's buttons are 38px, `text-xs`, sized to sit beside a field in a
    // toolbar. On the one page whose buttons *are* the content that reads as
    // an afterthought, which is what "new event and import are almost
    // invisible" was really about. The landing page owns its sizing.
    // What it imports from `ui`, not what it mentions — the comment above the
    // page's own classes names the two it deliberately does not use.
    const uiImport = /import \{([\s\S]*?)\} from '\.\.\/components\/ui'/.exec(landing)?.[1] ?? '';
    expect(uiImport).not.toBe('');
    expect(uiImport).not.toContain('primaryButtonClass');
    expect(uiImport).not.toContain('secondaryButtonClass');
    expect(landing).toContain('const ctaPrimaryClass');
    expect(landing).toContain('const ctaSecondaryClass');
  });

  it('turns the hover lift off for anyone who asked for less motion', () => {
    expect(landing).toContain('motion-reduce:transform-none');
  });
});

describe('creating and importing live with the list, not on the front door', () => {
  it('keeps them off the landing page entirely', () => {
    // They were two link-coloured words in the footer, then a block that
    // explained the *instance* password (SPEC §3.3) before offering them. The
    // explanation was the tell: almost nobody who loads `/` will ever meet
    // that password, so defining it there answers a question the page's
    // audience did not ask, and spends every visitor's attention to reassure
    // one. Neither the buttons nor the explanation belong here.
    expect(landing).not.toContain('to="/new"');
    expect(landing).not.toContain('to="/import"');
    // Narrowly: the *password* must not be explained here. "Browse events on
    // this instance" is fine and stays — that is the offer, not a caveat.
    expect(landing).not.toMatch(/instance(?:&rsquo;|’)s\s+password|instance\s+password/);
    expect(landing).not.toMatch(/Running this server/);
  });

  it('keeps the front door to one job', () => {
    // What is left: what this is, the two things a stranger can act on, and
    // what to do if they were handed an event link.
    expect(landing).toContain('to="/events"');
    expect(landing).toMatch(/Holding a link to an event/);
  });

  it('offers both from the event list, which is where the organiser is going', () => {
    // Both sit in the Admin menu there; `adminMenu.test.tsx` opens it.
    expect(eventList).toContain('<AdminMenu />');
  });

  it('names the instance password there, beside the buttons that want it', () => {
    // Two different passwords meet on that page and only that page: an event's
    // to enter one, the instance's to make one. Said where both are in view.
    expect(eventList).toMatch(/instance(?:&rsquo;|’)s\s+password/);
    expect(eventList).toMatch(/ask for a different one/);
  });
});

describe('the source link wears the mark', () => {
  it('puts GitHub in the footer, where provenance is looked for', () => {
    const footer = /<footer[\s\S]*?<\/footer>/.exec(landing)?.[0] ?? '';
    expect(footer).toContain('MIT licensed');
    expect(footer).toContain('<GitHubMark');
  });

  it("draws the mark filled, not as one of the app's stroke glyphs", () => {
    // It is somebody else's logo: reproduced as issued, taking `currentColor`
    // so it inherits the link's hover and dark-mode colours, which is the one
    // liberty GitHub's guidelines allow.
    const icons = readFileSync(join(WEB_SRC, 'components', 'icons.tsx'), 'utf8');
    const mark = /export function GitHubMark[\s\S]*?\n}/.exec(icons)?.[0] ?? '';
    expect(mark).toContain('fill="currentColor"');
    expect(mark).not.toContain('stroke=');
  });
});

describe('the page fits a phone', () => {
  it('pins the single column to the width that is there', () => {
    // No template means one `auto` column, and an auto track grows to the
    // widest unbreakable thing in it. The preview's address bar is `truncate`
    // (nowrap) — its `min-w-0` lets the flex row squeeze it but the row's own
    // minimum still counts the whole URL — so the column, and the page, ended
    // up wider than the phone. `grid-cols-1` is `minmax(0, 1fr)`: the track is
    // the width there is, and the rows inside truncate or wrap as they already
    // know how to. The same fault and fix as the schedule header's fold row.
    const grid = /className="grid[^"]*lg:grid-cols-2[^"]*"/.exec(landing)?.[0] ?? '';
    expect(grid).not.toBe('');
    expect(grid).toMatch(/\bgrid-cols-(1|\[minmax\(0,1fr\)\])\b/);
  });

  it('lets the address bar give way instead of the frame', () => {
    // The truncating item has to be the shrinkable one, or the fix above
    // only moves the overflow from the page to the frame.
    const address = /<span className="[^"]*truncate[^"]*"[^>]*>\s*example\.libresesh\.org/.exec(
      preview,
    )?.[0];
    expect(address).toBeDefined();
    expect(address).toContain('min-w-0');
    expect(address).toContain('flex-1');
  });
});

describe('the preview is framed as a picture, not offered as a board', () => {
  it('puts it in a browser window', () => {
    // It is built from the app's own classes, so its cards and its star look
    // exactly like the real ones — because they are. People clicked at them.
    // Chrome around a thing is read as "here is that thing, pictured".
    expect(preview).toContain('function WindowFrame');
    expect(preview).toContain('<WindowFrame>');
  });

  it('names a host nobody should try to visit', () => {
    expect(preview).toContain('example.libresesh.org');
  });

  it('does not answer the cursor', () => {
    // No hover state lights up, and no text selects: the two ways a picture
    // made of markup betrays that it is not one.
    expect(preview).toContain('[&_*]:pointer-events-none');
    expect(preview).toContain('select-none');
  });
});

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}
