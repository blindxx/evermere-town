# Technical debt plan

**Everything here is a proposal.** The cleanup in [issue #13](https://github.com/blindxx/evermere-town/issues/13) is finished: saved towns are protected, the tests are stronger, the docs are shorter and Prettier lays out the code. The Technical Director keeps this list current and removes finished items.

From a full read-only review of `main` at `894097f` (after 3B.2B), rechecked against `main` at `fac3925` (after the Observatory). Names are used instead of line numbers because lines will move.

## What is already sound

Keep these; no rewrite is needed. The simulation never touches the page, and `motion.js` never changes the town. Live saves are atomic and retries are safe. Missing environment settings block live access. Thirty town days simulate in well under 0.1 seconds, so readability matters more than speed.

Saved history is protected. Mood responses have versions, and `tests/saves.test.js` fails if a published number, activity, topic or conversation line changes. To retune or reword, add a new version or entry and keep accepting the old one.

The tests share one page, one random generator and one style reader in `tests/support`. `tests/fingerprint.test.js` names the first day on which a seeded town differs, in any half-hour, so an accidental rule change is noticed. It does not cover map drawing or sandbox-only wording.

## Findings

| # | Finding | Why it matters |
| --- | --- | --- |
| F2 | Sandbox saves use the loose `Town.valid`; live imports use the stricter `validImport` | They disagree on weather, events and missing fields. A sandbox save with an unknown event passes, then stops the page each time it opens, before Reset can be reached. A save that `Town.valid` refuses is kept as a copy |
| F3 | Clock catch-up, speed, pause, step and reset are written twice (`cloud-town.js`, `sandbox.js`); the five-minute tick appears a third time in `app.js`. So do the 1,440-tick limit and, in `app.js` and `dev.js`, the name of the sandbox save | A fix in one place can leave live and sandbox behaving differently |
| F4 | Limits and thresholds are repeated as bare numbers: 6 residents, 48 ticks, 35 memories, 600 stories, 12 outings, 9 traditions, energy 17. `report.js` repeats four of them, `dev.js` the 6, and `history.js` and `report.js` each list the pairs | Easy to change one copy and miss another |
| F5 | Display text acts as logic and as save data: "taking a lunch break", "sleeping at home", "taking a walk in the moonlight", and event notices matched by title. `app.js` also searches the activity text for the place name | Rewording a label can change behavior or invalidate saves |
| F6 | One event is spread over `EVENTS`, `eventActivities`, `special`, an evening list and puppy exceptions. Residents depend on array position in `routines`, dialogue, drawing and checks like `i === 4` or `i < 2` | New content needs many coordinated edits |
| F7 | `app.js` holds cloud sync, sandbox controls, layout, profiles, newspaper, feed and map drawing, sharing about 80 top-level variables, more than half of which change | Any UI change needs wide reading and can affect unrelated areas |
| F9 | One sandbox test covers dozens of behaviors | Its failures need reading to place. Split it when a feature next changes those controls |
| F10 | `style.css` is ordered by phase, with 26 media blocks and at least nine class names that appear unused | Hard to find which rule wins |

### To check before adding cloud use

**The cost of running the live town at 12×.** With one page left open all month, polling and saves come to an estimated 570,000 Redis commands and 16 GB, or 674,000 commands with recorded history. The free plan's limits are 500,000 commands and 10 GB a month. At 1× it is about 121,000 commands with history. The account was checked on December 31, 2026 for Observatory B: about 1,900 commands and 45 MB a day at 1×, well inside the plan. Look again before running the live town at 12× for weeks, or before Phase 4 adds visitors.

## Order

Each item is its own PR, with no intended change to what visitors see. Depth refers to `docs/technical-director.md`.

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

- **G:** use another plain script file, like `motion.js`, rather than native browser modules. The page tests run the files in the order `index.html` lists them, and Node already loads them this way.
- **F:** the published activity text can stay the permanent ID, with a separate display label, so saves need no migration. "joining …" and "exploring …" are open-ended and need a fallback.

Until E is done, check any new saved field in `Town.valid`, so that both save paths get it.

### Leave until there is a reason

- Split the long Town Guide text in `guide.js` when it is next edited. Prettier does not break up text, so a few lines still run to about 1,900 characters.
- Split the newspaper, and reorganize the remaining CSS, when a feature next changes them.
- Pass the random generator into the engine if the seeded tests, or the Observatory's comparison, become awkward without it.

### Not recommended

A framework, TypeScript, a bundler, a full rewrite, or performance work. None solves a problem Evermere has now.

## Roadmap interactions

- The earlier review suggested event definitions before resident ones. This plan reverses that because 3B.3B needs activities and residents first.
- 3B.4 lets traditions grow without a fixed limit. Check the 500,000-character import limit in `cloud-town.js` when scoping it; a town of 30 days can already reach about 223,000 characters.
