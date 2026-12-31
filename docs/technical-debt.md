# Technical debt plan

Items B, C and D are approved in the cleanup plan, [issue #13](https://github.com/blindxx/evermere-town/issues/13). **Everything else here is a proposal.** The Technical Director keeps this list current and removes finished items.

From a full read-only review of `main` at `894097f` (after 3B.2B), rechecked against `main` at `45c65ea` (after 3B.3A). Names are used instead of line numbers because lines will move.

## What is already sound

Keep these; no rewrite is needed. The simulation never touches the page, and `motion.js` never changes the town. Live saves are atomic and retries are safe. Missing environment settings block live access. Thirty town days simulate in well under 0.1 seconds, so readability matters more than speed.

Saved history is protected. Mood responses have versions, and `tests/saves.test.js` fails if a published number, activity, topic or conversation line changes. To retune or reword, add a new version or entry and keep accepting the old one.

## Findings

| # | Finding | Why it matters |
| --- | --- | --- |
| F2 | Sandbox saves use the loose `Town.valid`; live imports use the stricter `validImport` | They disagree on weather, events and missing fields. A sandbox save with an unknown event passes, and the next tick crashes |
| F3 | Clock catch-up, speed, pause, step and reset are written twice (`cloud-town.js`, `sandbox.js`); the five-minute tick appears a third time in `app.js` | A fix in one place can leave live and sandbox behaving differently |
| F4 | Limits and thresholds are repeated as bare numbers: 6 residents, 48 ticks, 35 memories, 600 stories, 9 traditions, energy 17 | Easy to change one copy and miss another |
| F5 | Display text acts as logic and as save data: "taking a lunch break", "sleeping at home", "taking a walk in the moonlight", and event notices matched by title | Rewording a label can change behavior or invalidate saves |
| F6 | One event is spread over `EVENTS`, `eventActivities`, `special`, an evening list and puppy exceptions. Residents depend on array position in `routines`, dialogue, drawing and checks like `i===4` | New content needs many coordinated edits |
| F7 | `app.js` holds cloud sync, sandbox controls, layout, profiles, newspaper, feed and map drawing, sharing about 35 top-level declarations | Any UI change needs wide reading and can affect unrelated areas |
| F8 | Very dense lines: over 1,000 characters in `app.js` and `guide.js`, 7,000 in `style.css` | Unsafe edits, unreadable diffs, frequent merge conflicts |
| F9 | Tests build the fake page four times and copy the seeded random generator in several files; one sandbox test covers dozens of behaviors; 13 checks match exact CSS spacing; three social tests rely on exact seeds and record numbers | Slow to extend, unclear failures when a rule changes, and the CSS checks block formatting |
| F10 | `style.css` is ordered by phase, with 24 media blocks and at least nine class names that appear unused | Hard to find which rule wins |
| F11 | `AGENTS.md`, `ROADMAP.md` and `README.md` total about 90 KB, with no file map. Finished phases are about 25 KB of the roadmap | High reading cost at the start of every session |

## Order

Each item is its own PR, with no intended change to what visitors see. Depth refers to `docs/technical-director.md`.

### Approved: before 3B.3B starts

| Item | Covers | Value / risk | Depth | Done when |
| --- | --- | --- | --- | --- |
| **B. Test safety net.** Shared page and random helpers, with script order read from `index.html`; a "same seed, same town" test; replace the exact-spacing CSS checks | F9 | High / low | Standard | Same coverage, and an accidental rule change fails clearly |
| **C. Shorter docs.** File map and "to add X, edit here" in `AGENTS.md`; finished phases moved to `docs/`. Layout rules stay in `AGENTS.md` | F11 | High / low | Minor | No rule lost; a new session needs `AGENTS.md` and one roadmap section |
| **D. One formatting pass,** checked in CI only, without `index.html` or Markdown | F8 | High / low, but conflicts with every open branch | Major (adds a tool) | Formatting-only diff, all tests and browser QA pass, no other PR open |

D needs B merged and no other PR open. Issue #13 lists the backup steps to finish before it merges.

### Do alongside the phase that needs it

| Item | Covers | Before | Value / risk | Depth |
| --- | --- | --- | --- | --- |
| **F. Activity IDs and one definition per resident.** Keep resident order; it is part of the save format | F5, F6 | The first 3B.3B feature (activities, expressions, occupancy) | High / medium: activity text is stored in saves | Major |
| **G. Split map drawing out of `app.js`** | F7 | The first 3B.3B feature | High / medium | Major for the first split, then Standard |
| **H. Split feed, profiles and layout, with their CSS** | F7, F10 | 3B.3C | High / medium: docking is delicate | Standard each |
| **E. Shared constants, clock, actions and one validator** | F2–F4 | 3B.4 (removes tradition limits) | High / medium: a stricter sandbox check could reject existing local saves | Major |
| **I. One definition per event** | F6 | 3B.5 | High / low | Standard |
| **J. Split cloud sync and sandbox controls** | F7 | Phase 4 (public access) | Medium / medium | Standard |

Settle these two when 3B.3B is planned:

- **G:** use another plain script file, like `motion.js`, rather than native browser modules. The page tests join the files and run them together, and Node already loads them this way.
- **F:** the published activity text can stay the permanent ID, with a separate display label, so saves need no migration. "joining …" and "exploring …" are open-ended and need a fallback.

Until E is done, check any new saved field in `Town.valid`, so that both save paths get it.

### Leave until there is a reason

- Split the newspaper, and reorganize the remaining CSS, when a feature next changes them.
- Pass the random generator into the engine if test B proves awkward without it.

### Not recommended

A framework, TypeScript, a bundler, a full rewrite, or performance work. None solves a problem Evermere has now.

## Roadmap interactions

- The earlier review suggested event definitions before resident ones. This plan reverses that because 3B.3B needs activities and residents first.
- 3B.4 lets traditions grow without a fixed limit. Check the 500,000-character import limit in `cloud-town.js` when scoping it; a town of 30 days can already reach about 223,000 characters.
