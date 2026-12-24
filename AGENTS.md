# AGENTS.md — Evermere Town

## Project purpose
Evermere is an original, persistent, cozy town with stories worth following. Residents live autonomously, develop relationships, make choices, and leave an understandable history. The design principle is **see it, understand it, remember it**: visible interactions, meaningful resident status and recorded consequences. Humans and future AI visitors should have a reason to return and discover what changed. Read `ROADMAP.md` as the canonical project direction and continuation handoff whenever beginning a new chat or phase; verify the current PR and branch. Planned features are not current authorization grants.

## Working conventions
- Branch from the intended base and use a focused pull request. Do not deploy to production, merge, reset the world, or change live configuration without the owner's approval.
- Keep changes scoped to the requested phase. Preserve the original art direction and existing functional behavior unless the task calls for a change.
- Update the Town Guide and relevant contextual help in the same PR whenever a mechanic, role, relationship, status, event, or control changes. Keep visitor-facing help concise, scannable, and free of implementation notes. Help must reflect actual behavior, distinguish visual decoration from simulated events, and never promise unimplemented features.
- Record durable project direction in `ROADMAP.md`; keep implementation details in README and standing review rules here. Do not advance a phase without owner approval.
- Runtime: Node.js 22 on Vercel. The project uses plain browser JavaScript and Canvas, a serverless API, and Upstash Redis REST. Avoid unnecessary packages and infrastructure.
- Run `npm test` (or `node --test`) from the repository root. Add regression tests for new behavior and bug fixes. Record actual test results; distinguish automated coverage from browser and live-service verification.

## Code review guidelines

### Persistent world and cloud correctness
- Redis is the authoritative shared state. Flag changes that make browser-local state authoritative, silently reset saves, discard catch-up time, or diverge across devices.
- Preserve atomic compare-and-set updates, retry idempotency and revision ordering. Flag a reproducible race, duplicated action, stale write, incorrect pause/speed accounting, or lost progress.
- Preserve existing save/import compatibility unless an explicit, tested migration is provided. Validate imported and request data before changing persistent state.
- Keep the simulation's rules separate from decorative rendering. A visual animation must not advance the authoritative clock, fabricate a persistent interaction, or trigger extra writes. Phase 3B should connect visible social expressions to real recorded events, including participants, causes and consequences; future agent visit summaries must be grounded in those records, not invented.

### Security, participation and deployment
- Existing releases are access-key gated. A later public town may allow read-only or deliberately scoped visitor actions; this must not accidentally grant admin capabilities. Enforce authorization and input validation on the server, not only in the UI.
- Reset, restore/import, global pause/speed and future moderation controls are owner-only unless the owner explicitly changes requirements. Public/agent writes must be scoped and bounded; do not expose unrestricted mutation endpoints.
- Never commit or log real Redis credentials, owner keys or other secrets; do not put them in public URLs, example files, or visitor-visible responses. Keep environment variable values in Vercel.
- Do not reuse DWP's project or database. Develop on a feature branch and test the Vercel preview sandbox before merging to production. Keep the original live prototype running now. The intended official public launch begins fresh after exporting and verifying a recoverable Founding Prototype archive; reset only with explicit owner approval and timing. See ROADMAP.md.
- Preview, development, missing and unknown deployment environments must default to a disposable, browser-only sandbox. Never read or reuse the live access key in sandbox mode, call the cloud town API, or persist sandbox changes to Redis; only production may access the live API, enforced server-side before authentication or database initialization. The explicit production sandbox link must remain isolated.
- Developer tools (time jumps, forced weather/events, resident movement, route inspector and sandbox reset) are sandbox-only. Test new tools against local state and verify zero live API calls. Sandbox interventions bypass the daily limit and replace the one active event; never weaken the production event restriction as part of a sandbox change. A preview pass does not authorize any production mutation.
- Flag avoidable polling, writes, tight retry loops, or unbounded growth that could materially increase free-tier usage or degrade performance. Do not change the polling cadence without considering the impact.

### Frontend and animation
- Road routes should follow the same geometry as the displayed streets. Motion should remain continuous when a destination changes mid-walk; first load and major catch-up may align directly with the current snapshot instead of replaying stale travel.
- Keep visual movement independent of frame rate and network polling. Pause and reduced-motion settings must remain usable. Moving residents should remain selectable and their displayed profile should refer to the selected resident.
- Check responsive layout and the map at practical desktop and mobile sizes when changing UI. Preserve phone-first bottom navigation, the single shared live canvas, clock and active-event notice pinned above secondary mobile panes, and the desktop continuous layout; mobile resident cards must expand inline one at a time while preserving one profile and the selected resident; switching panes must not mutate the town or create duplicate IDs, controls, or API calls. Keep fixed navigation clear of device safe areas and access gates. Contextual help must be keyboard accessible, dismissible, and must not interfere with live simulation controls. Use consistent status labels and visual meters across profiles and the guide; color alone must not communicate status. Chapter and tradition displays must reflect actual stored accomplishments and gatherings, never invented dates or achievement records. Public clock controls in Phase 4 must affect only the visitor view; a resume must sync to authoritative real time. Phase 5 public event privileges and cooldowns must be enforced server-side. The active town event notice must reflect authoritative state, pulse only once per newly observed occurrence, remain visible while active, and respect reduced motion. A simulated browser test is not a substitute for visual verification; disclose if a real preview was not tested.

### Review findings
- Prioritize actionable regressions in the changed code: data loss, security, synchronization, runtime errors, or materially incorrect behavior. Report the specific file/line, triggering scenario, impact and a practical fix.
- Do not raise speculative future requirements, style-only preferences, or unrelated legacy issues as blocking findings. Suggest optional improvements separately when useful.
- If no meaningful issues are found, say so. State which verification was performed and any significant untested areas.
