# Planning

Working documents that are not the product: what was decided, what is planned,
what was examined. The living queue is [`../STATUS.md`](../STATUS.md); the
public record of what shipped is [`../CHANGELOG.md`](../CHANGELOG.md).

One folder per kind of document, and a file is named for what it is:

| Folder | Holds | File names |
| --- | --- | --- |
| `specs/` | What a feature is and why, written before it is built | `YYYY-MM-DD-name.md`, dated by the last day its content changed, in `implemented/`, `partially-implemented/` or `not-implemented/` |
| `plans/` | How a spec is built, with the decisions settled on the way | `YYYY-MM-DD-name.md`, dated when written |
| `reviews/` | Audits, briefings and reviews of something that already exists | `YYYY-MM-DD-name.md` or `.html` for a rendered page |
| `backlog/` | Queues split out of STATUS.md at the user's request, one line there pointing here | `topic.md` |
| `deps/` | Dependency audits, kept as the baseline a plan measured against | `what-when.json` |
| `tools/` | One-off scripts written for planning work, not for the app | as the script is called |
| `design/` | Mockups, screenshots and the landing-page draft; the approved mockup is `mockup.jsx` and is never imported | `what-it-shows.ext` |

The brand assets the app ships — logos, marks, the favicon — are not planning
and live in [`../assets/`](../assets/).

## Frontmatter

Every Markdown file here except this one opens with YAML frontmatter. The date
in a plan's or review's filename is the day it was written and nothing more;
a spec's is the day it was last updated;
the frontmatter says the rest.

```yaml
---
title: Nostr publishing
kind: spec # spec | plan | review | backlog
status: built # draft | active | built | final | superseded | retired
implemented: yes # specs only: no | partial | yes
implemented_set_by: human # human | agent: who judged the value above
implemented_set: 2026-12-18 # the day that judgement was made
written: 2026-09-16 # the day the document was written
updated: 2026-10-02 # the last day its content changed
decisions: # the numbered decisions this document carries
  - id: D6
    state: open # open | decided <date> | dropped <date>
    where: STATUS.md, Awaiting your review (LIB-221) # where it is recorded
linear: # the Linear projects or issues it is the spec or plan for
  - id: P-LIB-32
    open: # a project lists the issues not yet Done or Canceled
      - LIB-220 Todo
  - id: LIB-106
    state: Todo # an issue carries its own state
linear_checked: 2026-12-18 # the day the Linear states were last read
---
```

- `status` means: **draft**, written but not agreed; **active**, agreed and
  being built or partly built; **built**, shipped and in CHANGELOG; **final**,
  a review or audit, complete as written; **superseded**, replaced by another
  document, named in `superseded_by`; **retired**, dropped without a successor.
- In a spec, each entry under `decisions` says whether the decision is settled and
  where it is recorded. Each entry under `linear` shows what is still open:
  a project lists its issues that are not Done or Canceled, with their
  state; an issue shows its own state. These are a copy of Linear as of
  `linear_checked` and go stale; refresh them whenever the spec is edited
  or an issue it names is closed. Refreshing them is not a content change. Plans, reviews and backlog
  files keep the short form, `decisions: [D6]` and `linear: [P-LIB-32]`.
- `decisions` and `linear` are always lists, empty when there is nothing to
  list. A document lists only the decisions decided inside it or filed from it,
  not every one it mentions. Where a Linear project exists for the document,
  list the project (`P-LIB-32`) rather than every issue in it; list an issue
  (`LIB-106`) where the document is the plan for that issue alone.
- A spec's filename opens with its `updated` date, so the date moves when
  the content does: rename the file and fix every path that names it in the
  same commit. A change that only repairs links or moves the file does not
  count as a content change. `CHANGELOG.md` sections that are already
  released and migration files keep the path they were written with.
- A spec also carries `implemented`: **no**, **partial** or **yes**. Whether
  a spec counts as implemented is the maintainer's decision.
  `implemented_set_by` says who judged the value shown: **human** when the
  maintainer stated it, **agent** when an agent derived it from `status` or
  the code and no person has confirmed it. An agent may set or change a
  value marked `agent`, and never one marked `human` unless told to.
  A spec whose Linear
  entries still list open issues is **partial** until the maintainer says
  it is implemented; an agent does not set **yes** on such a spec.
  `implemented_set` is the day of that judgement. A spec with `yes` lives in
  `specs/implemented/`, one with `partial` in
  `specs/partially-implemented/`, one with `no` in
  `specs/not-implemented/`, and it moves in the commit that changes the
  value. Changing these fields alone is not a content change.
- A spec that carries one numbered decision may keep the decision in its name,
  as `2026-09-10-D3-security-hardening.md` does; a new file is named for its
  subject and carries the decision in `decisions`.
- `.html` files take no frontmatter; a rendered page is named for its date and
  subject like the Markdown beside it.
