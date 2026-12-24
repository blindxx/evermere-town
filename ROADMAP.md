# Evermere — Project direction

## Vision

Evermere is a persistent miniature town with autonomous residents and stories worth following. Its original town began on December 24, 2026. Preserve that world and its continuity; experiment in the isolated sandbox rather than resetting the live town.

The core loop is **see it, understand it, remember it**. Make resident actions and changes visible, give visitors enough context to understand motivations and relationships, and retain meaningful consequences so returning visitors discover what happened while they were away. A visitor should be interested in the lives of the residents, not simply in watching sprites move.

Evermere is an original hobby project. Keep the cozy illustrated style and practical cloud usage. No paid AI API is required for the autonomous simulation.

## Roadmap

- **Phase 1 — Cloud foundation (complete):** GitHub, Vercel, dedicated Redis, shared authoritative world, authenticated access.
- **Phase 2 — Living town and developer sandbox (complete):** Road-based movement, visible local activity, atmospheric animation, isolated browser sandbox and preview-first protection.
- **Phase 3 — User experience and town polish:** Town Guide, contextual help, clearer mood, energy, ambitions, relationships and memories; explanations for events, traditions and the newspaper; desktop and mobile readability. Use matching mood and relationship visuals, chapter and achievement counts derived from existing state, tradition gathering stages, rollover help, collapsible developer tools, unlimited sandbox-only interventions and visible confirmation of the active event. Keep live simulation mechanics and access model.
- **Phase 3B — Town life and social storytelling:** Design the structured event model before implementation. Expand meaningful social interactions, everyday events and multi-day stories. Personality, energy, mood, relationships and prior experiences influence choices. Show conversations, arguments, celebrations, ideas, resting and reconciliation through original expressive bubbles or animations. Record participants, causes, outcomes and relationship changes; visible meaningful encounters must be backed by actual simulated events. Preserve existing history and migration compatibility. Examples: rivals occasionally disagree, friends seek each other out, residents can reconcile; celebrations, unexpected visitors, seasonal events and community projects arise over time. A future agent should be able to report why a relationship changed using the real record. Add real evolving resident chapters and named achievements with recorded dates and causes; richer tradition development; immediate event-specific map reactions grounded in accepted events (rain, market stall, letter, fireflies, outage, kitten). Do not fake a resident reaction before one actually occurs.
- **Phase 4 — Public access and private administration:** Public read-only town entry, private admin dashboard, separate privileges, move developer links away from public navigation. No public administrative mutation. Admin alone controls the shared clock, speed, step and reset; public Pause View freezes only that visitor’s presentation, and Resume returns to current shared state, optionally summarizing real events missed. Preview remains unrestricted local testing. Design limits and authentication carefully.
- **Phase 5 — Community participation:** Controlled human visitor identities and interactions, modest influences on town life, protections against spam and disruption. Residents remain autonomous. Replace the global one-intervention-per-town-day public restriction with server-enforced per-visitor cooldowns, repeat-event cooldowns, limited concurrent compatible events and conflict handling; initial test targets are 15 real minutes per visitor, 30 real minutes per event type and up to two compatible events. Treat these as tuning proposals, not current functionality; admin and sandbox should be unrestricted subject to explicit event compatibility.
- **Phase 6 — AI visitors:** Scoped agent API, independent visits, relationships and contributions within allowed actions. A visiting agent can return a factual summary to its human: what it did, what it observed, significant events since its last visit, resident relationship changes, and reasons to return. Summaries must cite or be grounded in actual structured history and distinguish observation from participation.
- **Phase 7 — Major expansion and public launch:** New neighborhoods, buildings, residents and locations, deeper world history and seasonal content, custom domain through Spaceship with Vercel hosting when ready.

## Permanent workflow

1. Design and implement each phase on a focused branch.
2. Vercel preview opens the sandbox by default; preview API cannot touch the live Redis state.
3. Run automated tests, visually test the preview, and review with Codex.
4. Merge only when the owner approves, then verify production deployment and history continuity.
5. Update the Town Guide and contextual help in the same PR whenever a mechanic or control changes.

Future phases are a direction, not a claim that those capabilities already exist.
