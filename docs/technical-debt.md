# Technical debt plan

**Status: proposed. Nothing here is approved to start.** Scott approves each item separately. The Technical Director keeps this list current and removes finished items.

From a full read-only review of `main` at `894097f` (after 3B.2B), rechecked against PR 8 (3B.3A) at `b7eee3e`. Names are used instead of line numbers because lines will move.

## What is already sound

Keep these; no rewrite is needed. The simulation never touches the page, and `motion.js` never changes the town. Live saves are atomic and retries are safe. Missing environment settings block live access. Thirty town days simulate in well under 0.1 seconds, so readability matters more than speed.

## Findings

| # | Finding | Why it matters |
| --- | --- | --- |
| F1 | **From PR 8:** save validation recomputes each encounter's mood change from the current `routines` and temperament values (`encounterLift`, used by `validSocial`) | Tuning those numbers later makes existing saves invalid. In a test, changing one resident's `joy` by 1 made 20 of 20 saves fail. The sandbox then starts over, and exported towns cannot be imported, including a future Founding Prototype archive |
| F2 | Sandbox saves use the loose `Town.valid`; live imports use the stricter `validImport` | They already disagree on weather, events and missing fields. A damaged sandbox save can pass and then crash the page |
| F3 | Clock catch-up, speed, pause, step and reset are written twice (`cloud-town.js`, `sandbox.js`); the five-minute tick appears a third time in `app.js` | A fix in one place can leave live and sandbox behaving differently |
| F4 | Limits and thresholds are repeated as bare numbers: 6 residents, 48 ticks, 35 memories, 600 stories, 9 traditions, energy 17 | Easy to change one copy and miss another |
| F5 | Display text acts as logic: "taking a lunch break", "sleeping at home", "celebrating Founders’ Day", and event notices matched by title | Rewording a label can silently change behavior |
| F6 | One event is spread over `EVENTS`, `eventActivities`, `special`, an evening list and puppy exceptions. Residents depend on array position in `routines`, dialogue, drawing and checks like `i===4` | New content needs many coordinated edits |
| F7 | `app.js` holds cloud sync, sandbox controls, layout, profiles, newspaper, feed and map drawing, sharing about 30 top-level variables | Any UI change needs wide reading and can affect unrelated areas |
| F8 | Very dense lines: over 1,000 characters in `app.js` and `guide.js`, 7,000 in `style.css` | Unsafe edits, unreadable diffs, frequent merge conflicts |
| F9 | Tests rebuild the fake page and seeded random generator in several files; one sandbox test covers dozens of behaviors; about 13 checks match exact CSS spacing | Slow to extend, unclear failures, and they block formatting |
| F10 | `style.css` is ordered by phase, with 24 media blocks and at least nine class names that appear unused | Hard to find which rule wins |
| F11 | `AGENTS.md`, `ROADMAP.md` and `README.md` total about 76 KB, with no file map | High reading cost at the start of every session |

## Proposed order

Each item is its own PR, with no intended change to what visitors see. Depth refers to `docs/technical-director.md`.

### Do first: after 3B.3A merges, before 3B.3B starts

| Item | Covers | Value / risk | Depth | Done when |
| --- | --- | --- | --- | --- |
| **A. Protect saved history.** Validate records against fixed bounds, or values frozen per record version, not live tuning | F1 | High / low | Major | Saves from `main` and 3B.3A still load after a test changes the tuning |
| **B. Test safety net.** Shared page and random helpers; a "same seed, same town" test; replace exact-spacing CSS checks | F9 | High / low | Standard | Same coverage, and an accidental rule change fails clearly |
| **C. Shorter docs.** File map and "to add X, edit here" in `AGENTS.md`; detailed layout rules and finished phases moved to `docs/` | F11 | High / low | Minor | No rule lost; a new session needs `AGENTS.md` and one roadmap section |
| **D. One formatting pass,** enforced in CI | F8 | High / low, but conflicts with every open branch | Major (adds a tool) | Formatting-only diff, all tests and browser QA pass, no other PR open |

A stands alone and matters most: do it before any mood tuning. D needs B first and a moment with no open PRs.

### Do alongside the phase that needs it

| Item | Covers | Before | Value / risk | Depth |
| --- | --- | --- | --- | --- |
| **E. Shared constants, clock, actions and one validator** | F2–F4 | 3B.4 (removes tradition limits) | High / medium: a stricter sandbox check could reject existing local saves | Major |
| **F. Activity IDs and one definition per resident.** Keep resident order; it is part of the save format | F5, F6 | 3B.3B (activities, expressions, occupancy) | High / medium: activity text is stored in saves | Major |
| **G. Split map drawing out of `app.js`** | F7 | 3B.3B | High / medium | Major for the first split, then Standard |
| **H. Split feed, profiles and layout, with their CSS** | F7, F10 | 3B.3C | High / medium: docking is delicate | Standard each |
| **I. One definition per event** | F6 | 3B.5 | High / low | Standard |
| **J. Split cloud sync and sandbox controls** | F7 | Phase 4 (public access) | Medium / medium | Standard |

The first split needs one decision from Scott: native browser modules (recommended; no build step, but server loading must be proven on a Vercel preview) or more plain script files.

### Leave until there is a reason

- Split the newspaper, and reorganize the remaining CSS, when a feature next changes them.
- Pass the random generator into the engine if test B proves awkward without it.

### Not recommended

A framework, TypeScript, a bundler, a full rewrite, or performance work. None solves a problem Evermere has now.

## Roadmap interactions

- The earlier review suggested event definitions before resident ones. This plan reverses that because 3B.3B needs activities and residents first.
- 3B.4 lets traditions grow without a fixed limit. Check the 500,000-character import limit in `cloud-town.js` when scoping it; a mature town is already about 190,000 characters.
