# Evermere - Project direction and continuation handoff

This is the canonical, living roadmap for Evermere Town. At the beginning of a new development chat, read this file, AGENTS.md and README.md from the current GitHub branch. Check the actual PR, deployment and test status before claiming a phase is complete. Update this roadmap whenever Scott approves a new direction or changes the scope. Future ideas are not current implemented capabilities or permission to advance a phase.

## Vision

Evermere is an original, persistent, cozy miniature town with autonomous residents and stories worth following. Its founding prototype began December 24, 2026. The core loop is **see it, understand it, remember it**: visible resident actions, understandable motivations and relationships, and meaningful recorded consequences. Humans and future AI visitors should have a reason to return even when they are not actively controlling anything. Residents remain autonomous; visitors influence the town rather than direct every decision.

Keep the warm illustrated art direction, simple controls, and practical cloud usage. No paid AI API is required for the autonomous simulation. Make common statuses readable at a glance without memorizing numbers; exact values remain available for interested visitors. Do not fabricate visual events or stories that the simulation did not produce.

## Current town and launch decision

- Keep the original live prototype running during development. Test and reset isolated sandbox worlds instead; preview save history is browser-local, never production.
- The intended official public launch will begin with a fresh town once the deeper simulation systems and launch prerequisites are ready, so those systems shape its history from Day 1.
- Before any launch reset, export and verify a recoverable snapshot of the founding prototype, label it **Founding Prototype**, preserve its history separately, and obtain explicit owner approval for the reset and timing. Do not reset as part of routine development, a PR merge, or a preview deployment.
- Distinguish the prototype's real-world founding date from the eventual public town's founding date and in-world calendar. A Founding Day celebration should be tied to the appropriate world's founding.

## Roadmap and scope

### Phase 1 - Cloud foundation (complete)
GitHub, Vercel, dedicated Upstash Redis, shared authoritative world, authenticated access, atomic state updates and elapsed-time catch-up.

### Phase 2 - Living town and developer sandbox (complete)
Road-based continuous walking, visible local activity and atmosphere, isolated browser-only sandbox, clock/weather/movement/event/route testing tools, and preview-first safety. Production is the only environment allowed to access live Redis.

### Phase 3 - User experience and town polish (complete, PR #2 merged)
- Town Guide and contextual help with short rollover explanations and click/tap access to the matching guide topic. Add help for new mechanics in the same PR.
- Clear profiles, roles, activity, energy, mood, relationships, ambitions and memories; consistent icons, colors, text labels and meters. Hide exact mood and relationship numbers behind hover/details; include ranges in guide.
- Present existing accomplishment counts and progress as chapters without inventing distinct historical goals, dates or achievements.
- Tradition cards based on actual founders, schedule and gathering counts, plus explicitly presentation-only stages. Improve newspaper history and pagination.
- Collapsible sandbox controls and unlimited sandbox interventions; one active sandbox event at a time, replacement allowed, no change to live daily limit.
- Show active town events (natural and manually introduced, e.g. rainstorm or letter) in the status strip beneath the map, above the followed resident. A one-time gentle pulse on a newly observed occurrence; steady until it ends, no recurrent flash on a refresh; respect reduced motion. Separate this from resident interactions and milestones that currently appear in memories and the newspaper.
- Phone-first navigation: persistent bottom bar for Town (map, clock, event notice, followed resident quick selector/profile shortcut), Residents, Events (interventions/traditions), News, and Guide. Compact header and collapsible sandbox tools; keep the same live interactive map pinned with day/time and the active-event notice above scrolling Residents, Events and News, with the full map and extra status details on Town. Residents use inline, one-at-a-time expandable cards on mobile; energy uses the same visual status style as mood. Guide remains a modal. Desktop retains the full two-column layout. Resize must not lose the selected resident or simulation state.
- Persistent browser-local preview worlds: save and catch up across reloads/closed browsers, preserve within the same PR branch via its stable preview URL, start fresh on a new phase branch; manual reset remains available. Paused sandbox time does not catch up; no Redis or live credentials.
- Keep live simulation mechanics, access model and history intact. Verify desktop/mobile preview before merge.

### Phase 3B - Town life and social storytelling
Design a backward-compatible structured event/history model first. Extend the simulation deliberately in small increments; verify the effect of relationships, mood, energy, personality and memories on choices.
- **Social encounters:** friends seek each other out, rivals may argue or avoid one another, unexpected friendships and reconciliation happen. Show short cartoon expressions or speech/thought bubbles, e.g. angry symbols or gibberish, friendly chats, celebrations, ideas, rest. Distinguish decorative motion from actual meaningful interactions. Record participants, place, cause, outcome, before/after relationship changes and time; expose reasons behind relationship status and changes in resident profiles and history.
- **Personal journeys:** genuinely evolving resident chapters, named achievements with recorded dates/causes, work milestones, discoveries, helping neighbors, friendship and other life achievements; visible collection/progress and meaningful long-term ambitions. Preserve legacy counters without inventing prior dates.
- **Town events:** distinct event-specific immediate map confirmation grounded in accepted state, such as rain, a market stall, an envelope at the library, fireflies at the river, darkened buildings/candles for outages, and a lost kitten. Actual resident reactions may follow on simulation ticks; do not fabricate them. Design additional everyday random events, visitors, seasonal events, community projects and multi-day story arcs. Keep natural and visitor-triggered town events compatible with a shared notice system.
- **Traditions and celebrations:** richer growth through repeat gatherings, attendance, popularity and community attachment. Celebrate annual **Founding Day** with a town gathering, decorations, activities, friendship/tradition opportunities and a special newspaper edition; remember past celebrations when recorded. Keep resident moments separate from town-wide events and community celebrations in the UI.
- **History and summaries:** strengthen noteworthy memories, newspaper stories and a structured timeline so returning visitors can see what changed and why. Build the factual records future AI visitors will use. Define retention and bounded storage, preserve existing history, and update the guide and Pip/contextual explanations.

#### First slice proposed for Phase 3B — resident encounters

Planning branch `phase-3b/resident-interactions` starts from PR #2's merge. The preview runs the Phase 3 rules until implementation begins. Use its stable branch URL for testing. Leave earlier branches, their sandbox saves and the live founding prototype intact.

**Player question.** Why did these two change how they treat each other? Follow one pair from an encounter on the map to both profiles and into their next decision. For example, Pip and Otto might argue over a joke at the inn, then choose different places to spend the afternoon. If they later make amends, show what improved and whether any tension remains. Each step requires its own evidence. A negative starting score alone cannot establish an earlier argument.

**Baseline.** The engine already seeks friends, rolls for disagreements and apologies, and rewards shared activities. The pair cooldown stores a tick. Memories and newspaper prose cannot reliably explain the exact score change. The rivalry headline can claim avoidance before anyone chooses it. During 100 seeded 30-day runs of the Phase 3 engine, 66,945 pair encounters occurred, including 20,887 disagreements. At the end, 1,125 of 1,500 pairs were either dear friends or rivals. Use these figures to compare pacing before increasing conflict. An apology could also push mood past 100.

1. **Record existing outcomes first.** Keep v1 saves and the existing pair cooldowns. Propose an optional, bounded social history with a separate increasing ID counter. Missing history means no recorded encounters yet. Never infer past causes or dates from scores or prose. Capture one record per resolved encounter inside the simulation tick, including quiet moments that never reach the newspaper. Store tick, participant IDs and roles, place, outcome, actual topic or trigger, relevant decision factors and relationship and mood values before and after applying limits. Clamp apology mood too. Use the same record ID for linked memories, threshold headlines and stories. Treat a tradition gathering as one cause with its pair changes. Account for daily drift separately so a changed score is never falsely attributed to an encounter.
2. **Show the evidence.** Give each relationship a short “What changed?” explanation with the last recorded cause, time, location, old and new labels, and optional exact values. Preserve existing text if a linked entry expires. Let readers trace the same encounter from either profile and a noteworthy newspaper item. Keep everyday encounters in personal history. Use factual wording for milestones, including rivalries. Update the Town Guide, contextual help and README alongside each visible change.
3. **Let history influence a choice.** Use recent structured outcomes alongside temperament, sociability, mood, energy and bond strength. A fresh dispute can favor giving someone space during free time. A later meeting can lead to repair even between friends. Record actual decisions, including who avoided whom and why, without claiming a meeting or altering a bond for a missed encounter. Link a repair to the dispute when known. Allow unexpected connections and preserve routine, rest and chance meetings. Compare matched scenarios with and without the prior dispute before tuning probabilities.
4. **Make it visible.** Draw a short chat, frustration or reconciliation symbol only for a newly observed encounter when both residents arrive at the recorded place. If they move away, skip the cue. Limit simultaneous bubbles to one per resident and keep all records. Avoid replay on initial load, duplicate polls, reload, imports and catch-up. Respect pause and reduced motion, retain a text equivalent and keep the town-wide event strip independent. Drawing never writes state or advances time.

**Verification before implementation is considered complete**

- Start with a proposed cap of 128 recent social records. Measure typical and worst-case JSON and compressed sizes, including full news and memories, against the 500,000-character request limit. Bound strings, validate IDs, ordering, ticks, participant pairs and values in both save paths. Test old saves, malformed imports, pruning, export and restore, repeated actions, concurrent writes and 1,440-tick catch-up without extra polling or writes.
- Test a quiet meeting, a friendship threshold crossing, a disagreement, an actual choice to avoid, a later repair, a gathering and midnight drift. Verify the same change appears once across views. Repeat seeded long runs to check relationship distribution, recovery, opportunity for quieter residents and mood bounds.
- Check desktop and mobile preview with several encounters in one tick, route changes, paused time, reduced motion and a closed-browser return. Verify branch-local reloads and zero live API calls. The first review should demonstrate one complete pair story before expanding to journeys, larger town events or celebrations.

### Phase 4 - Public access and private administration
- Public read-only entry without owner password, protected admin dashboard, server-side separate privileges, keep developer links/tools out of public navigation. Existing production access remains gated until approved; public entry is not public launch publicity.
- Owner-only global clock pause, speed, step, reset/import and moderation. Normal shared 1x is five real minutes per half-hour in town (one town day per four real hours); no visitor can accelerate or pause everyone.
- Public **Pause View** freezes only that visitor's presentation; Resume synchronizes immediately to the current authoritative state (not a delayed or independent world), optionally showing real events missed. Consider event replay/history later without changing the clock.
- Preview defaults to isolated sandbox; private production admin controls remain protected. No new public write permission until deliberately designed.

### Phase 5 - Community participation
- Human visitor identities and scoped participation; residents remain autonomous. Visitors can influence the world through manageable, meaningful choices without requiring an admin key.
- Replace the current global one-intervention-per-town-day restriction for public participation with server-enforced per-visitor cooldowns, repeat-event cooldowns, town-wide concurrency limits and compatibility/queue logic. Starting tuning proposals: 15 real minutes per visitor, 30 real minutes per event type, up to two compatible simultaneous events. Do not rely only on browser storage for enforcement, and prevent spam/disruption. Admin and sandbox should be unrestricted subject to explicit event compatibility; no arbitrary public global clock changes.
- Compatible combinations can create emergent stories (e.g. rain during a traveling market); conflicting events should queue or be temporarily disabled. Test actual effects and tune thresholds. No fake event outcomes.

### Phase 6 - AI visitors
- Scoped authenticated agent API and independent agent visits, permitted relationships/contributions, modest interventions, and a way to discover/learn about town life without handing out admin credentials.
- Agent visit summaries to their human: what the agent did, what it observed, events since its last visit, resident relationship changes and why, and reasons to return. Example: Pip and Mara disagreed, and later Pip reconciled with former rival Juniper, only if those events are recorded. Clearly distinguish observation from participation. Ground summaries in actual structured history, with event identifiers or other evidence rather than invented experience.

### Phase 7 - Major expansion and public launch
- Expand map with new neighborhoods, buildings, residents, locations, deeper world history, seasonal content and additional events after core systems are stable.
- Review launch readiness and the Founding Prototype archive plan; with explicit approval, begin the fresh official public world when ready rather than automatically resetting at a phase boundary.
- Consider custom domain through Spaceship (existing preferred registrar), keeping Vercel hosting. Launch publicly only when supported by working public read/admin separation, visitor protections, observability, clear guide and adequate testing.

## Permanent development workflow

1. Read this roadmap, AGENTS.md, README.md, current PR and deployment state when resuming work, including in a new chat. Continue the agreed phase, not an assumed later phase.
2. Design and implement changes on a focused branch or update the currently open PR when refining the same phase. Keep owner approval for phase advancement, merge and destructive/live changes.
3. Vercel preview opens the branch-scoped local sandbox by default; preview API cannot touch live Redis. Production history stays intact until an explicitly approved launch reset.
4. Run automated tests, review with Codex, visually test preview at practical desktop and mobile sizes; report what was actually verified. Merge only with owner approval, then verify production deployment/history continuity.
5. Update Town Guide, relevant contextual explanations, README and this roadmap in the same PR when mechanics, controls or project direction change. Keep AGENTS.md as standing review/implementation rules, and this file as the canonical source for ideas and decisions.
6. Medium reasoning is adequate for routine UI; consider High reasoning for complex simulation architecture, persistence, permissions and structured social-event design.

Do not treat this roadmap as automatic authorization to implement all future phases.
