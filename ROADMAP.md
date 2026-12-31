# Evermere - Project direction and continuation handoff

This is the canonical, living roadmap for Evermere Town. To start or continue work, read `AGENTS.md`, then the Vision, the short Still in force list and only the section for that work, from the current GitHub branch. `README.md` explains how existing features behave. Check the actual PR, deployment and test status before claiming a phase is complete. Update this roadmap whenever Scott approves a new direction or changes the scope. Future ideas are not current implemented capabilities or permission to advance a phase. The roadmap is a flexible development guide. Its order and scope may be adjusted with owner approval.

## Vision

Evermere is an original, persistent, cozy miniature town with autonomous residents and stories worth following. Its founding prototype began December 24, 2026. The core loop is **see it, understand it, remember it**: visible resident actions, understandable motivations and relationships, and meaningful recorded consequences. Humans and future AI visitors should have a reason to return even when they are not actively controlling anything. Residents remain autonomous; visitors influence the town rather than direct every decision.

Keep the warm illustrated art direction, simple controls, and practical cloud usage. No paid AI API is required for the autonomous simulation. Make common statuses readable at a glance without memorizing numbers; exact values remain available for interested visitors. Do not fabricate visual events or stories that the simulation did not produce. Prioritize making the town’s stories understandable through visible activity and concise contextual information. Reserve the Town Guide for deeper explanations.

## Current town and launch decision

- Keep the original live prototype running during development. Test and reset isolated sandbox worlds instead; preview save history is browser-local, never production.
- The intended official public launch will begin with a fresh town once the deeper simulation systems and launch prerequisites are ready, so those systems shape its history from Day 1.
- Before any launch reset, export and verify a recoverable snapshot of the founding prototype, label it **Founding Prototype**, preserve its history separately, and obtain explicit owner approval for the reset and timing. Do not reset as part of routine development, a PR merge, or a preview deployment.
- Distinguish the prototype's real-world founding date from the eventual public town's founding date and in-world calendar. A Founders’ Day celebration should be tied to the appropriate world's founding.

## Roadmap and scope

### Finished phases

The full records are in [docs/history.md](docs/history.md). New work does not need them.

| Phase | What it added | PR |
| --- | --- | --- |
| 1 | Cloud foundation: one shared town in Redis, owner access, safe updates and catch-up | |
| 2 | Walking residents, town atmosphere, and the browser-only sandbox with its tools | |
| 3 | Town Guide, clear profiles and meters, event notices, phone navigation, saved preview towns | [PR 2](https://github.com/blindxx/evermere-town/pull/2) |
| 3B.0 | Isolated previews, browser QA, and read-only production inspection | [PR 3](https://github.com/blindxx/evermere-town/pull/3) |
| 3B.0A | Desktop layout with a docked map | [PR 4](https://github.com/blindxx/evermere-town/pull/4) |
| 3B.1 | Recorded encounters that explain relationship changes and influence later choices | [PR 5](https://github.com/blindxx/evermere-town/pull/5) |
| 3B.2A | Everyday conversations and steadier relationships | [PR 6](https://github.com/blindxx/evermere-town/pull/6) |
| 3B.2B | Around Evermere, readable map cues, timed events, Founders’ Day | [PR 7](https://github.com/blindxx/evermere-town/pull/7) |
| 3B.3A | Moods, energy and daily routines with recorded causes | [PR 8](https://github.com/blindxx/evermere-town/pull/8) |

#### Still in force

Rules from finished phases that later work must keep. `AGENTS.md` and `README.md` hold the other rules and describe how each feature behaves.

- **Records (3B.1).** Each real encounter is recorded once, when it happens, and its memories, headlines and stories link to that record. Never work out a past cause or date from a score or from prose. Record daily drift separately, so an encounter is never blamed for it.
- **Text equivalent (3B.1).** Every map cue also has a text version, and a resident shows at most one bubble at a time.
- **Map and dock size (3B.2B).** Keep the full map, the centered mini map that docks after about 28% of the map scrolls past, and its height with shortcuts shown or hidden. 3B.3C builds on this layout.
- **Map cues (3B.2B).** No number badges, dates or times over buildings or residents. Sharing a place is not a conversation. Never hold residents in place just to show a cue.
- **Event deadlines (3B.2B).** A deadline ends an event without claiming that anyone solved it. 3B.5 adds real outcomes.
- **Founders’ Day (3B.2B).** Day 1 at 5:30 PM, then every 80 days, with actual attendance only. The square stays available for resident traditions.
- **Moods (3B.3A).** Content is the everyday baseline and Delighted is earned. Never enforce a mood quota, or add bad events only to reach a distribution. Never report exclusion, failure or an emotional cause without a record of it.
- **Rest (3B.3A).** Sleep, naps and late outings run on the town clock, so ordinary play and catch-up agree.
- **Names (3B.3A).** The newspaper is The Evermere Post: Evermere Post in the header, The Post beside the mini map, News on phones.

### Phase 3B - Town life and social storytelling
Design a backward-compatible structured event/history model first. Extend the simulation deliberately in small increments; verify the effect of relationships, mood, energy, personality and memories on choices.
- **Social encounters:** friends seek each other out, rivals may argue or avoid one another, unexpected friendships and reconciliation happen. Show short cartoon expressions or speech/thought bubbles, e.g. angry symbols or gibberish, friendly chats, celebrations, ideas, rest. Distinguish decorative motion from actual meaningful interactions. Record participants, place, cause, outcome, before/after relationship changes and time; expose reasons behind relationship status and changes in resident profiles and history.
- **Personal journeys:** genuinely evolving resident chapters, named achievements with recorded dates/causes, work milestones, discoveries, helping neighbors, friendship and other life achievements; visible collection/progress and meaningful long-term ambitions. Preserve legacy counters without inventing prior dates.
- **Town events:** distinct event-specific immediate map confirmation grounded in accepted state, such as rain, a market stall, an envelope at the library, fireflies at the river, darkened buildings/candles for outages, and a stray puppy. Actual resident reactions may follow on simulation ticks; do not fabricate them. Design additional everyday random events, visitors, seasonal events, community projects and multi-day story arcs. Keep natural and visitor-triggered town events compatible with a shared notice system.
- **Traditions and celebrations:** richer growth through repeat gatherings, attendance, popularity and community attachment. Celebrate annual **Founders’ Day** with a town gathering, decorations, activities, friendship/tradition opportunities and a special newspaper edition; remember past celebrations when recorded. Keep resident moments separate from town-wide events and community celebrations in the UI.
- **History and summaries:** strengthen noteworthy memories, newspaper stories and a structured timeline so returning visitors can see what changed and why. Build the factual records future AI visitors will use. Define retention and bounded storage, preserve existing history, and update the guide and Pip/contextual explanations.

#### Phase 3B sequence (separate PRs with owner approval per slice)

3B.0 to 3B.2 are finished.

- 3B.3 (three planned PRs) — 3B.3A emotional simulation and mood balance (merged in PR #8); 3B.3B expressive residents, activities, movement and building occupancy; 3B.3C observation improvements, including the compact Around Evermere feed, clickable locations and resident profile polish. Preserve reduced-motion support and ground visible cues in actual state or recorded events.
- 3B.4 — Traditions and their calendar: remove the fixed tradition-count and one-per-location gameplay restrictions, allow annual and seasonal resident-created gatherings, and plan for formation, growth, evolution, dormancy and revival. Separate longevity and gathering counts from actual popularity and individual emotional attachment. A tradition may be loved, divisive, neglected, abandoned, or revived; residents can remember and react to experiences. See the detailed 3B.4 plan below.
- 3B.5 — Everyday and major town events, including positive and negative multi-day consequences, community response and recovery. Extend event-specific activities, expressions and sandbox controls alongside new mechanics. Build on timed interventions with actual success/failure, early resolution when residents achieve an outcome, readable mysteries and random weather. See the event ideas under Phase 5 for details; public participation rules remain in Phase 5.
- 3B.6 — Enhanced personal memories, deeper relationships and lasting emotional consequences, town history, personal journeys, newspaper improvements, and a returning-visitor summary. Build the deeper emotional and relationship behavior on the richer memory model (see the detailed 3B.6 plan below). Make the Evermere Post a compact, clickable headline index with a lead story; opening a headline shows a short article (typically a few sentences) in an accessible dismissible reader. Link relevant recorded residents, places and events, e.g. how a tradition formed, what Otto completed and why his achievement mattered, or how a conflict was resolved. Use the actual stored event, earlier linked records and consequences; never invent unrecorded motives or accomplishments to fill an article. Preserve older editions and use the original short text when detailed history is unavailable. Use a browser-local, world-scoped last-seen marker initially; first visits show recent highlights, returning visits show meaningful changes and unresolved stories, and summaries remain accessible after dismissal. Explicitly indicate gaps in retained history. No account or paid AI required; later registered/AI visitors may have their own synced history. Add a brief About Evermere / Our Story section or link in the Town Guide, preserving the founding prototype date, original prompt if recovered, and collaborative origin; only document verified milestones or screenshots. No public launch or reset in these slices.

#### Follow-ups beyond 3B.2B

- **Conversation presentation.** Explore revealing turns as residents speak, with variable lengths and gestures. Let memories, bonds and nearby events influence the dialogue. Keep the entire exchange available in the log even after the bubble fades.
- **Town Guide cleanup following the interaction, tradition and event improvements.** Revisit scope after 3B.3 and review guide tabs and contextual help on desktop and phones. Separate events and traditions, shorten the intervention instructions, and keep sandbox rules separate from live guidance. Show icons, names and durations at a glance with optional details. Check text size and scrolling under the tab bar.

#### Phase 3B.3 — emotional simulation, expressive residents and observation (in progress)

Build these as separate PRs in the A/B/C order, with owner approval for each. Keep the approved 3B.2B map and overall dashboard layout stable.

**Next:** Developer Observatory B: start recording, then trends. Then plan 3B.3B. Encounter roles are fixed ([PR 21](https://github.com/blindxx/evermere-town/pull/21)). The technical debt cleanup before it is finished ([issue #13](https://github.com/blindxx/evermere-town/issues/13)).

##### Encounter role fairness (merged in PR 21)

Either neighbor can start an argument or friendly moment; either can apologize, weighted by sociability. Staged encounters preserve the selected order. No changes to outcome rules or past records. See [issue #20](https://github.com/blindxx/evermere-town/issues/20).

##### Developer Observatory (before 3B.3B)

A private, read-only page that shows what really happens in the town, how often and why, so that 3B.3B and later slices are tuned on evidence. It changes nothing visitors see and nothing about how the town behaves. The plan is in [issue #18](https://github.com/blindxx/evermere-town/issues/18), as three separate PRs.

- **A. Page and comparison** ([PR 19](https://github.com/blindxx/evermere-town/pull/19)). Read the live town through the existing inspection API, or the sandbox in that browser. Show residents, relationships, encounters, repeats and how far records go back, compare them with simulated towns, and copy the report as text. No API, save, engine or Redis change.
- **B1. Start recording.** The live town keeps a compact line for each half-hour it lives, for the latest 360 town days, stored in the same step that saves the town. The page shows how much is kept, what is missing and whether recording has stopped. It comes before 3B.3B because a half-hour that was not recorded cannot be recovered.
- **B2. Trends.** Date ranges, moods and energy over time, how neighbors spend their time, bond changes with midnight drift apart, encounters, a comparison of two periods, and a simulated town to try it on. Display only: no change to what is recorded, the API or the keys.

##### 3B.3B — expressive residents, activities and movement

- Open with two separate PRs that change nothing visitors see: items F (activity and resident definitions) and G (map drawing) in `docs/technical-debt.md`. Settle their design in this slice's plan.
- Add broader activity variety, left for this slice by 3B.3A.
- Distinguish an exhausted resident heading home (🥱) from someone actually asleep (💤). Keep distinct nap (😴) and sleep (💤) cues visible throughout rest after arrival and clear them on waking. Try small cottage labels on the full map while keeping the mini-map uncluttered. Cover late reading, tinkering, exploring and daytime naps. Most neighbors should still sleep through the night.

- Show the merchant arriving, setting up a stall, receiving visitors and departing. Show a neighbor reading the letter at the library. Give the puppy a visible path into town and, if a future search fails, out through the woods. Tie visuals to actual event state.
- Expand context-sensitive expressions for actual activities and emotions, not just encounters: searching for a puppy, sheltering from rain, sleeping, fishing, reading, gardening, inventing, working, thinking and other supported actions. Use selective, legible symbols or subtle animations, not a permanent icon above everyone. Preserve significant event highlights and reduced-motion support.
- Review natural movement, prolonged clustering and local activity pacing at normal and accelerated speeds. Residents may reasonably stay at a location for multiple ticks, but should have believable movement within it when their activity warrants it. Distinguish walking toward an activity from performing it. Fix fishing on paths away from water: use suitable dock/riverbank positions and only display fishing gear/animation once arrived. Introduce corresponding activity positions for gardens, books, work and other activities; use roads for travel.
- Add visible building occupancy: residents enter and exit through doors rather than standing outside while working or sleeping. Show contextual activity/occupancy indicators (e.g. sleeping at a cottage), and allow visitors to inspect who is inside and what they are doing, without requiring full interiors yet.
- Build on the resident picker to force supported activities (including sleep, fishing and event-specific actions), set mood/energy and pair relationship levels, and release temporary overrides back to autonomous behavior. Make location and activity compatible, and exercise actual mechanics with no production writes. Keep controls concise and collapsible.

##### 3B.3C — observation and resident profile improvements

- Make place names in Around Evermere selectable. Focus the map on the recorded building or outdoor location and briefly highlight it. Keep the logged time and place distinct from who is there now.
- Share the entire pinned layout between the town and Evermere Post, including map dimensions and shortcut visibility. Retain sandbox-only developer tools. When shortcuts are visible, Town returns from the Post. Show a separate Back to town only in the Post with shortcuts hidden.
- **Compact Around Evermere feed.** Preserve the approved 3B.2B map dimensions and dock height at each viewport and in both shortcut states. On desktop, move the day/time, active event notice and followed resident summary to the top of the existing right-hand dock column; place a mini chat below them. Aim to show two complete four-line conversations, including timestamps and locations, at typical desktop sizes. On phones, place a compact feed below the existing pinned map with room for one complete four-line exchange. Both versions should have their own scrollbar, a Hide/Show option and a shortcut to the full feed. Reuse the same chronological records, follow new entries unless the visitor is reading older ones, preserve their scroll position and support jumping to the latest activity. For tight viewports, reduce the number of visible entries or let the visitor collapse the mini chat while retaining readable text and the map size. Avoid duplicate history, additional cloud requests or any change to the simulation.
- Clean up Meet the neighbors without hiding important information: make the resident overview and expanded profile easier to scan, reduce excess spacing and inconsistent font sizes, organize activity, mood, energy, ambitions, relationships and personal memories logically, and preserve both desktop and phone usability. Preserve independent scrolling and readable text.
- Mock up compact resident cards before implementation. Keep role beside name (Finn · Fisher), traits, mood, activity and an ambition preview where space permits. Use equal heights and pin the open resident’s identity while details scroll.
- Share a quick resident overview between the full map toolbar and the left side of the pinned layout. Show clickable names, activities, mood icons and labels where possible. Compact to names and icons as shortcuts or width require. Support mood explanations on hover, focus and tap. Preserve map dimensions and make the phone view collapsible.

#### Phase 3B.4 — living traditions and calendar (planned)

- Current formation permits up to nine resident-created traditions and one per eligible public location; the seven existing locations effectively cap natural traditions at seven, plus Founders’ Day. Remove those fixed gameplay limits. Allow distinct traditions at the same place, including resident-created annual celebrations and seasonal gatherings when supported by meaningful experiences. Avoid duplicate traditions and scheduling conflicts through natural lifecycle and scheduling rules. Preserve existing traditions and actual gathering records.
- Let traditions grow, evolve, become dormant and be revived. Attendance, frequency, individual attachment and popularity may change over time. Keep historical or dormant traditions discoverable without crowding the upcoming calendar. Retain the established Founders’ Day calendar.
- **Tradition cards.** Keep the desktop two-column layout with consistent collapsed card heights, aligned stage badges and gathering dates, room for long titles without shrinking text, and expanded details spanning both columns. Preserve a readable phone layout. Avoid uneven whitespace when cards expand or their titles wrap.
- **Calendar controls.** Default to upcoming gatherings ordered by next day and time, with currently active gatherings featured first. Include newest-founded and oldest-founded sorting and filters for all traditions, recurring gatherings and annual celebrations. Add seasonal and dormant filters as those types become available; annual events can share the upcoming list and retain their badges. Consider today indicators, countdowns and browser-local visitor preferences. Keep the list independently scrollable so a mature town can retain many traditions without growing the dashboard indefinitely.
- Verify long-running towns, save compatibility, schedule accuracy, meaningful lifecycle changes and bounded storage costs. Keep active and historical traditions accessible as their number grows; avoid replacing the current gameplay limit with another arbitrary total.

#### Phase 3B.5 — town events and night skies (planned)

- Consider a rare shooting star (🌠) or a meteor shower (☄️) that can occur naturally at night or as an intervention. Try a two to three town-hour viewing window. Allow sleeping through it, waking up to watch and making a wish. Only actual observers should display a skywatching cue or remember watching.
- Build on the timed events and outcomes described in the sequence above. Keep random weather, readable mysteries, success or failure, returning a puppy and repairing lights tied to real actions and recorded outcomes.

#### Phase 3B.6 — enhanced memories, emotional depth, relationships and town history (planned)

- Give each participant a personal perspective on shared events, grounded in their own reactions. Develop the Post beyond the initial headline and copy improvements.
- Build richer, durable memories of meaningful encounters, ambitions, traditions and event outcomes. Let residents' future choices and emotions reflect those records. Provide understandable explanations and preserve older saves without inventing missing history.
- After the enhanced memory model is available, revisit the relationship spectrum. Explore acquaintances, warm connections, friends, best friends, tense relationships, rivals and enemies. Distinguish competitive or friendly rivalry from hostility; a rivalry should not automatically mean hatred. Existing Dear friends may become Best friends only through an explicit compatible design. Keep thresholds and wording subject to tuning and meaningful behavior.
- Make relationship differences visible in actual decisions: close friends seek each other out, support each other and build traditions; rivals compete and may cooperate; enemies may avoid one another or have meaningful conflict. Allow reconciliation, recovery or a change of relationship through real experiences, without forcing permanent hostility. Personality and shared history influence the response.
- Add lasting emotional consequences that draw on enhanced memories, including lingering frustration from unresolved disagreements, comfort from friends, unease around hostile residents, and relief after reconciliation. Let personal temperament influence intensity and recovery. Keep mood causes traceable and avoid repeated penalties or rewards for the same record merely because time advances or a view refreshes.
- Continue the personal journeys, readable newspaper articles, town history and returning-visitor summary work described in the Phase 3B sequence above. Split implementation further if needed; update the Town Guide and contextual help with each change.

#### Cross-phase pre-launch direction — quiet hours and environmental life

- Before private agent testing and public launch, make Evermere rewarding to observe even during quiet nights. Build adaptive ambient life and real environmental encounters, with occasional observations in Around Evermere. Let meaningful disturbances affect residents' sleep, energy, subsequent choices, mood and memories through actual recorded causes.
- Build foundations where they naturally fit across 3B.3B, 3B.3C, 3B.5 and 3B.6. Group interdependent work into focused slices as needed, with Scott's approval. Timing, event examples, rarity and detailed behavior remain exploratory in [Future Ideas (#11)](https://github.com/blindxx/evermere-town/issues/11). Keep the roadmap flexible and preserve autonomy, save compatibility and sandbox isolation.

### Phase 4 - Public access and private administration
- Public read-only entry without owner password, protected admin dashboard, server-side separate privileges, keep developer links/tools out of public navigation. Existing production access remains gated until approved; public entry is not public launch publicity.
- Owner-only global clock pause, speed, step, reset/import and moderation. Normal shared 1x is five real minutes per half-hour in town (one town day per four real hours); no visitor can accelerate or pause everyone.
- Public **Pause View** freezes only that visitor's presentation; Resume synchronizes immediately to the current authoritative state (not a delayed or independent world), optionally showing real events missed. Consider event replay/history later without changing the clock.
- Preview defaults to isolated sandbox; private production admin controls remain protected. No new public write permission until deliberately designed.

### Phase 5 - Community participation
- Human visitor identities and scoped participation; residents remain autonomous. Visitors can influence the world through manageable, meaningful choices without requiring an admin key.
- Replace the current global one-intervention-per-town-day restriction for public participation with server-enforced per-visitor cooldowns, repeat-event cooldowns, town-wide concurrency limits and compatibility/queue logic. Starting tuning proposals: 15 real minutes per visitor, 30 real minutes per event type, up to two compatible simultaneous events. Do not rely only on browser storage for enforcement, and prevent spam/disruption. Admin and sandbox should be unrestricted subject to explicit event compatibility; no arbitrary public global clock changes.
- Compatible combinations can create emergent stories (e.g. rain during a traveling market); conflicting events should queue or be temporarily disabled. Test actual effects and tune thresholds. No fake event outcomes.

- Give events individual endings. Rain can run its course. Residents may restore power early, return a puppy to its owner or fail to find it before time runs out. Add a random weather intervention with season-appropriate possibilities.
- Build a local collection of mysteries and clues without paid services. Choose a mystery once per letter, keep the note readable from its notice and let residents investigate through actions and dialogue. Report whether they solved it or ran out of time.
- Record real results in Around Evermere and the Evermere Post. Carry relevant consequences into mood, relationships, memories and achievements. Allow unsuccessful outcomes without fabricating a discovery or reward.

### Phase 6 - AI visitors
- Scoped authenticated agent API and independent agent visits, permitted relationships/contributions, modest interventions, and a way to discover/learn about town life without handing out admin credentials.
- Agent visit summaries to their human: what the agent did, what it observed, events since its last visit, resident relationship changes and why, and reasons to return. Example: Pip and Mara disagreed, and later Pip reconciled with former rival Juniper, only if those events are recorded. Clearly distinguish observation from participation. Ground summaries in actual structured history, with event identifiers or other evidence rather than invented experience.

#### Private agent beta (before public agent access)

- Run a private beta with Scott's authorized agents once the town experience and scoped integration are ready. Observe real visits and their effects, refine the experience and obtain Scott's approval before allowing public agents. Keep detailed beta scenarios in Future Ideas until selected for implementation.
- Generate fresh, separate beta-only credentials at beta setup, using a memorable random passphrase initially. Give each agent a distinct identity and enforce limited visitor privileges server-side. Keep owner and inspection access separate; this plan does not authorize any current credential or access changes.

### Phase 7 - Major expansion and public launch
- Expand map with new neighborhoods, buildings, residents, locations, deeper world history, seasonal content and additional events after core systems are stable.
- Candidate for this expansion (or earlier if practical): clickable illustrated building interiors in Evermere's existing minimalist style. Let visitors enter from a selected building, including one reached from the conversation log. Open a small animated scene without leaving the town and show actual occupants and activities such as reading, baking, inventing or sleeping. Similarly, inspect outdoor activity areas such as the garden. Build on the occupancy and activity positioning model rather than inventing a separate simulation.
- Review launch readiness and the Founding Prototype archive plan; with explicit approval, begin the fresh official public world when ready rather than automatically resetting at a phase boundary.
- Consider custom domain through Spaceship (existing preferred registrar), keeping Vercel hosting. Launch publicly only when supported by working public read/admin separation, visitor protections, observability, clear guide and adequate testing.

## Permanent development workflow

1. When resuming work, including in a new chat, read AGENTS.md, the current PR and its deployment state, and this roadmap's Vision, Still in force list and matching section. Continue the agreed phase, not an assumed later phase.
2. Discuss questions, feedback and proposed changes first; read/review relevant code when useful, but do not implement until Scott approves the specific fix or explicitly asks to fix/implement it. A roadmap note is not approval to implement. Once approved, use a focused branch or update the currently open PR when refining the same phase. Keep owner approval for phase advancement, merge and destructive/live changes.
3. Vercel preview opens the branch-scoped local sandbox by default; preview API cannot touch live Redis. Production history stays intact until an explicitly approved launch reset.
4. Run automated tests, review with Codex, visually test preview at practical desktop and mobile sizes; report what was actually verified. Merge only with owner approval, then verify production deployment/history continuity.
5. Update Town Guide, relevant contextual explanations, README and this roadmap in the same PR when mechanics, controls or project direction change. Keep AGENTS.md as standing review/implementation rules, and this file as the canonical source for agreed direction and decisions. When a phase or slice is finished, move its section to docs/history.md, add it to the Finished phases table and keep any rule that later work relies on under Still in force. New ideas wait in the "Future ideas" issue (#11) until Scott picks them.
6. Each plan for a new phase or major slice recommends a model and reasoning effort for GPT/Codex and Claude Code; see "Model and effort" in docs/technical-director.md.
7. Whenever a new simulation mechanic, activity or encounter is introduced, include appropriate sandbox-only controls or deterministic test scenarios in the same implementation so it can be reproduced without waiting for random events. Keep production autonomy and permissions unchanged.

Do not treat this roadmap as automatic authorization to implement all future phases.
