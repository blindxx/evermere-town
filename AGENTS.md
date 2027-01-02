# AGENTS.md — Evermere Town

## Project purpose
Evermere is an original, persistent, cozy town with stories worth following. Residents live autonomously, develop relationships, make choices, and leave an understandable history. The design principle is **see it, understand it, remember it**: visible interactions, meaningful resident status and recorded consequences. Everyday life should make sense from watching the town. Show what happened and why through actions, readable cues, conversation and memories. Reserve the Town Guide for deeper explanations. Humans and future AI visitors should have a reason to return and discover what changed. `ROADMAP.md` is the canonical project direction and continuation handoff. When beginning a new chat or phase, read its Vision, the Still in force list and the section for that work, and verify the current PR and branch. The roadmap is a flexible guide. When a new idea fits better earlier, propose reordering, splitting or revising the relevant slice with Scott. Record the agreed change here in the repository before expanding scope. Planned features are not current authorization grants.

## Working conventions
- Branch from the intended base and use a focused pull request. Do not deploy to production, merge, reset the world, or change live configuration without the owner's approval.
- Keep changes scoped to the requested phase. Preserve the original art direction and existing functional behavior unless the task calls for a change.
- Update the Town Guide and relevant contextual help in the same PR whenever a mechanic, role, relationship, status, event, or control changes. Keep visitor-facing help concise, scannable, and free of implementation notes. Help must reflect actual behavior, distinguish visual decoration from simulated events, and never promise unimplemented features.
- Record durable project direction in `ROADMAP.md`; keep implementation details in README and standing review rules here. When a phase or slice is finished, move its section to `docs/history.md`, but keep any rule later work relies on in the roadmap's Still in force list. Do not advance a phase without owner approval.
- Runtime: Node.js 22 on Vercel. The project uses plain browser JavaScript and Canvas, a serverless API, and Upstash Redis REST. Avoid unnecessary packages and infrastructure.
- Run `npm test` (or `node --test`) from the repository root. Add regression tests for new behavior and bug fixes. Record actual test results; distinguish automated coverage from browser and live-service verification.
- Prettier lays out all JavaScript and CSS. Before pushing, run `npx --yes prettier@3.10.3 --write .`; Preview QA fails if a file differs. A long call can need a second run to settle. Never lay out code by hand, and keep the version here and in `.github/workflows/preview-qa.yml` the same. The page, docs, settings and test data are excluded in `.prettierignore`.
- `tests/fingerprint.test.js` fails whenever a seeded town would live differently. If you did not mean to change that, fix the code. If the change is approved, run `node scripts/fingerprint.cjs` and name it in the PR.
- Tests of the page, seeded towns and styles use the helpers in `tests/support`. Find records by what happened, never by number, and check a style's value, never its spacing.

## Where things live
Search by name instead of reading the large files end to end. Update this section when code moves.

| File | Holds |
| --- | --- |
| `public/engine.js` | The simulation and its rules: residents, places, events, activities, mood, encounters, traditions, small talk, and the save check `Town.valid`. Never touches the page |
| `public/chronicle.js` | Argument topics, spoken lines and newspaper headlines |
| `public/motion.js` | Buildings and their doors (`BUILDINGS`), the fountain and the garden fence, roads, footpaths, walking, where each activity stands (`PLACES`, `STANDS`), who is inside and which map bubbles show. Never changes the town |
| `public/map.js` | Draws the map: scenery, weather, night, neighbors and what they hold. Shows only what it is given on each frame and never changes it |
| `public/app.js` | The page: cloud sync, sandbox controls, panels and docking, profiles, newspaper, feed, map tips and bubbles, then `draw`, which runs each frame |
| `public/guide.js` | Town Guide, help tips, status chips and meters, and how encounters and feelings are worded |
| `public/sandbox.js` | Sandbox actions and local saves |
| `public/report.js` | What a town's records say and how they compare with simulated towns, plus the seeded generator. Read-only; `index.html` must not load it |
| `public/history.js` | The format of one recorded half-hour, how much is kept and the current rules' name. The server writes with it; `index.html` must not load it |
| `public/trends.js`, `public/charts.js` | What the recorded half-hours say over time, with a simulated town to try it on, and the small charts that show it. Read-only; `index.html` must not load them |
| `public/dev.html`, `public/dev.js`, `public/dev.css` | The private Observatory page, which shows that report. Not linked from the town |
| `public/index.html`, `public/style.css` | The page's structure, and its styles in the order they were added, so later rules win |
| `lib/cloud-town.js` | Live API: owner key, catch-up, owner actions, import checks, Redis, and the script that saves the town and its history together. `api/` only connects it to Vercel |
| `lib/town-inspection.js`, `lib/deployment-mode.js` | Read-only inspection of the town and its history; live or sandbox build and its credential check |
| `tests/`, `scripts/` | Tests, with helpers in `tests/support` and old saves in `tests/saves`; browser QA, seeded samples, the report as text (`town-report.cjs`) and test data tools |

**To add something, edit here.** Saved text and lists only grow; see the save rules below. Anything that changes a seeded town also needs new fingerprints.

- **Event:** `EVENTS`, `eventActivities` and `special` in `engine.js`, and `specials` in `chronicle.js`. What neighbors do during it is an activity of its own. Events that start in the evening are also listed in `advanceEvents`. An event that is retired must still load, as the kitten does.
- **Activity:** its definition in `ACTIVITIES` in `engine.js`, and its text in the list in `tests/saves.test.js`. Free time picks up a `free` one by itself. Any other also needs a resident's `work` list or a rule that chooses it, such as `destination` or `restChoice`. The sandbox offers it by itself; list it in `NOT_OFFERED` in `sandbox.js` if holding someone to it would tell a false story. `GEAR` in `map.js` puts something in their hands, drawn by `ITEMS`, or list it among those that need nothing in `tests/map.test.js`. `inside` in its definition sends whoever does it indoors, if the place has a building. Otherwise `STANDS` in `motion.js` places it, if not at the first group of spots there. A new kind of sleep also goes in `ASLEEP` there. The text is the permanent name, and some rules compare it exactly, so never reword one.
- **Tradition:** its name in `TRADITIONS` in `engine.js`, which is saved, so never reword one. What neighbors hold at it goes in `GEAR` in `map.js` as “joining” and the name, or among those that need nothing in `tests/map.test.js`.
- **A place to stand:** `PLACES` in `motion.js`. Every place keeps room for six, a neighbor apart, clear of its sign.
- **A building:** `BUILDINGS` in `motion.js`, which the painting, lights, doors, taps and keyboard all follow.
- **Something drawn on the map:** `map.js`. Anything new it needs to know is passed in by `draw` in `app.js`, and listed above `draw` in `map.js`.
- **Small talk topic:** `exchanges`, `followUps` and `writeChat` in `engine.js`.
- **Argument topic:** `disputes` in `chronicle.js`. **Friendly moment:** `moments` in `engine.js`, with its headline at the same position in `titles` and optional spoken lines in `friendly`, both in `chronicle.js`.
- **Mood effect of an encounter:** a new version in `responses`, named in `currentResponse`. **Other mood cause:** `influences` and `reasons` in `engine.js`, and `FEELINGS` in `guide.js`. If it can be strong, `FELT` in `motion.js` shows it beside their head.
- **Saved field:** make it optional and check it in `Town.valid`, so live imports and sandbox saves both get it. Add a town to `tests/saves`.
- **Sandbox control:** the control in `index.html`, `initSandbox` in `app.js`, and `apply` in `sandbox.js`. Inside `apply`, pass time with `tick` in that file, which keeps holds, never with `Town.tick`. **Owner action:** `applyAction` in `cloud-town.js`, and `apply` if the sandbox needs it too.
- **Observatory measure:** `measures` in `report.js`. The page, the copied text and the comparison all follow it.
- **Observatory trend:** `view`, `compare` and `text` in `trends.js`, and `trendCharts` in `dev.js` to draw it, always with a table of the same numbers.
- **Something to record each half-hour:** `write` and `read` in `history.js`, with the same change to "lines alone hold everything a town lived" in `tests/history.test.js`.
- **Guide text:** `content` in `guide.js`; short tips are in `HELP` and `TIPS`.
- **A resident's routine, habit or trait:** that resident's entry in `PEOPLE` in `engine.js`. Give a trait a name instead of checking a resident's number. **Another resident:** not a small change. Saves and many lists depend on six residents in a fixed order; see F4 and F6 in `docs/technical-debt.md`.

## Technical Director and handoffs
- **Continuing work** ("Continue PR 12"): follow `docs/handoff.md`. The PR description holds the approved scope, status and next step; its short reading list replaces reading the full roadmap. Keep that description current and push at every meaningful step, so another platform can take over.
- **Scott's go-ahead:** read his messages for meaning, not exact wording or spelling; no special phrases are needed. Build nothing until he gives a clear yes in any wording ("ok do it", "go for it", "fix that"). Ideas, questions and bug reports are discussion, not a go-ahead: keep a running list, suggest where each item fits, and save later ideas to the "Future ideas" issue (#11). A yes to a plan is not a yes to merge, deploy or touch the live town.
- **Implementing work:** the request includes the Technical Director reviews, so do not wait to be asked. Before writing code, follow `docs/technical-director.md`: clearly requested minor fixes go ahead with a short final check; features and major changes get a scope review, unless an approved phase plan already covers them, and a short plan, then wait for Scott's go-ahead. They end with a final review by an agent or session that did not write the code.
- **Starting a phase:** the planning agent drafts one plan for the whole phase, a separate agent or session reviews it as Technical Director, and Scott approves it with any scope changes before the first piece. Do this once per phase; its pieces follow the approved plan.
- `docs/technical-debt.md` is a ranked proposal. Only items in an approved phase plan are approved work.

## Code review guidelines

### Persistent world and cloud correctness
- Redis is the authoritative shared live state. Flag changes that make browser-local state authoritative, silently reset saves, discard catch-up time, or diverge across devices.
- Preserve atomic compare-and-set updates, retry idempotency and revision ordering. Flag a reproducible race, duplicated action, stale write, incorrect pause/speed accounting, or lost progress.
- Preserve existing save/import compatibility unless an explicit, tested migration is provided. Validate imported and request data before changing persistent state.
- Published mood responses, activity and topic wording, and conversation lines are save data. Add new ones and keep accepting the old. Never edit or rebuild a town in `tests/saves`, or an expected value in `tests/saves.test.js`, to make a test pass.
- Recorded history (`evermere:history:v1`) is written only by the script that saves the live town, in the same step, so each saved half-hour appears once and in order. It must never delay, change or stop a save, use the town's random numbers, or be filled in or rebuilt afterwards; a missing half-hour stays a visible gap, in the history and on every chart. Lines already recorded are save data: only add fields, raise `FORMAT` if a meaning changes, and keep the list bounded.
- Keep the simulation's rules separate from decorative rendering. A visual animation must not advance the authoritative clock, fabricate a persistent interaction, or trigger extra writes. Phase 3B should connect visible social expressions to real recorded events, including participants, causes and consequences; future agent visit summaries must be grounded in those records, not invented.

### Security, participation and deployment
- Existing releases are access-key gated. A later public town may allow read-only or deliberately scoped visitor actions; this must not accidentally grant admin capabilities. Enforce authorization and input validation on the server, not only in the UI.
- Reset, restore/import, global pause/speed and future moderation controls are owner-only unless the owner explicitly changes requirements. Public/agent writes must be scoped and bounded; do not expose unrestricted mutation endpoints.
- Never commit or log real Redis credentials, owner keys or other secrets; do not put them in public URLs, example files, or visitor-visible responses. Keep environment variable values in Vercel.
- Do not reuse DWP's project or database. Develop on a feature branch and test the Vercel preview sandbox before merging to production. Keep the original live prototype running now. The intended official public launch begins fresh after exporting and verifying a recoverable Founding Prototype archive; reset only with explicit owner approval and timing. See ROADMAP.md.
- Preview, development, missing and unknown deployment environments must default to an isolated browser-only sandbox. Save sandbox snapshots only to local storage keyed by environment and Git branch (or deployment fallback); use the stable branch preview URL across pushes, start fresh for a new phase branch, and catch up elapsed time without changing paused worlds. Keep a copy of a sandbox save that cannot be read before replacing it. Never silently replace a live save. Never read or reuse the live access key in sandbox mode, call the cloud town API, or persist sandbox changes to Redis; only production may access the live API, enforced server-side before authentication or database initialization. The explicit production sandbox link must remain isolated.
- The optional production inspection API uses TOWN_TEST_KEY and a Redis read-only token. It can read a saved snapshot and bounded pages of recorded history, never initialize, catch up, or change the town. Keep the owner API and test API separate. Reject invalid credentials, non-GET inspection requests, and non-production requests before opening the database. Do not reuse the owner key or fall back to a write-capable token. Never run destructive production smoke tests.
- The Observatory page (`/dev.html`) only reads. It offers the live town only in a production build, asks for the inspection key and never reads or accepts the owner key, sends only GET requests to the inspection API when asked, and never polls. Keep live data and typed keys out of storage and URLs, except an accepted inspection key in that tab's session storage and, if Scott agrees, in his browser or password manager. That saved key keeps its own name (“Evermere Observatory”), apart from the town access key (“Evermere town”), because both pages share one address. Offer to save only a key that has just worked. Add town text with `textContent`, clear live data on sign-out, failed sign-in or a change of source, and never save, advance or reset the sandbox it reads. Never put a live report in this public repository, a pull request or CI. Typing the inspection key into this page is the only use of it outside Vercel Production and the GitHub environment.
- Preview builds must fail if live credentials are present. The legacy Preview-only TOWN_ACCESS_KEY can contain only the explicit non-secret placeholder local-only until that environment entry is removed. Before opening an unsigned preview, verify the deployment's clean isolation build and API denial, then exempt only the intended stable branch URL from Vercel Deployment Protection. Do not open old deployments with unknown credentials. Keep production and older preview protection intact.
- Use the Preview QA workflow and inspect its safe sandbox screenshots and test results. The production inspection workflow runs manually from reviewed main with the evermere-production-test GitHub environment scoped to main; keep TOWN_TEST_KEY in that environment's secret and Vercel Production only. No secrets in workflow logs, artifacts, source, or memory. Do not publish actual live town data in public CI results.
- Developer tools (time jumps, forced weather/events, resident movement, route inspector and sandbox reset) are sandbox-only. Test new tools against local state and verify zero live API calls, including sandbox reload, reset and catch-up. Sandbox interventions bypass the daily limit and replace the one active event; never weaken the production event restriction as part of a sandbox change. A preview pass does not authorize any production mutation.
- Flag avoidable polling, writes, tight retry loops, or unbounded growth that could materially increase free-tier usage or degrade performance. Do not change the polling cadence without considering the impact.

### Frontend and animation
- Road routes should follow the same geometry as the displayed streets. Motion should remain continuous when a destination changes mid-walk; first load and major catch-up may align directly with the current snapshot instead of replaying stale travel.
- Keep visual movement independent of frame rate and network polling. Pause and reduced-motion settings must remain usable. Moving residents should remain selectable and their displayed profile should refer to the selected resident.
- Map interactions preserve the page position on every screen size, on the full map and the miniature. Opening a detailed profile or another section is an intentional navigation action, such as a name, shortcut or explicit button. Keep map tips short and inside the visible map, and derive displayed activity from one shared, read-only function.
- Check responsive layout and the map at practical desktop and mobile sizes when changing UI. A simulated browser test is not a substitute for visual verification; disclose if a real preview was not tested.
- **Phones:** preserve phone-first bottom navigation and the single shared live canvas, clock and active-event notice pinned above secondary mobile panes. Keep fixed navigation clear of device safe areas and access gates.
- **Desktop dashboard:** preserve all of these.
  - The compact desktop header and large map fit the first screen without cropping or distorting.
  - The map fills its left column unless viewport height limits it, with Around Evermere alongside it.
  - Full-width resident cards sit above traditions and interventions, with sandbox tools below.
  - The centered live map and sandbox shortcuts dock when about 28% of the full map has scrolled past. Preserve map geometry through the dock transition.
  - The newspaper has a dedicated reader with the live map.
- **Scrolling:** keep independent scroll areas for the feed and desktop resident profiles. Newspaper stories scroll independently, with the heading, masthead and pagination outside the scroll area, and with keyboard access. Collapsible panels remain in normal flow.
- **Residents:** cards on both screen sizes must expand inline one at a time while preserving one profile and the selected resident. Show personal memories separately from relationships and reserve exact resident scores for the sandbox Inspector. The one exception is the private Observatory page (`/dev.html`), which needs the inspection key to show the live town. Never show exact scores to visitors.
- **Changing width or pane:** changing width must preserve the open resident and the mobile panes. Switching panes must not mutate the town or create duplicate IDs, controls, or API calls.
- **Active town event notice:** it must reflect authoritative state, pulse only once per newly observed occurrence, remain visible while active, and respect reduced motion. On desktop it must fit above the full map on the initial screen and return to the status area below as the clock row scrolls out of view. Reuse the same live announcement in the dock and on phones.
- **Help and status:** contextual help must be keyboard accessible, dismissible, and must not interfere with live simulation controls. Use consistent status labels and visual meters across profiles and the guide; color alone must not communicate status.
- **Chapters and traditions:** displays must reflect actual stored accomplishments and gatherings, never invented dates or achievement records.
- **Later phases:** public clock controls in Phase 4 must affect only the visitor view; a resume must sync to authoritative real time. Phase 5 public event privileges and cooldowns must be enforced server-side.

### Review findings
- Prioritize actionable regressions in the changed code: data loss, security, synchronization, runtime errors, or materially incorrect behavior. Report the specific file/line, triggering scenario, impact and a practical fix.
- Do not raise speculative future requirements, style-only preferences, or unrelated legacy issues as blocking findings. Suggest optional improvements separately when useful.
- If no meaningful issues are found, say so. State which verification was performed and any significant untested areas.
