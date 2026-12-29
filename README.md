# The Little Town That Keeps Going — Cloud Edition

A single shared Evermere, persisted in cloud Redis. The browser is a view and authorized controller, not the simulation authority. Evermere is a persistent cozy town with stories worth following: see resident interactions, understand their motivations and remember meaningful changes. See [ROADMAP.md](ROADMAP.md) for the canonical roadmap, future feature ideas, planned launch archive/reset and new-chat handoff. Read it alongside AGENTS.md when resuming work.

## Deployment

1. Use the existing GitHub repository `blindxx/evermere-town`, with the project at its root (including api, lib, public, tests, package.json, and vercel.json).
2. In Vercel, import the new repository into a **separate project** with the Other framework preset.
3. In Vercel Storage/Marketplace, create and link a dedicated **Upstash Redis** database on the free tier. Do not reuse Disney Wait Planner's database or project.
4. Connect Redis to Production only. The integration should supply UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. The compatible KV_REST_API_URL and KV_REST_API_TOKEN names are also accepted. Keep all Redis credentials and real town keys out of Preview and Development. The legacy Preview-only TOWN_ACCESS_KEY may be set to the non-secret placeholder local-only until that entry is removed.
5. Add a secret production environment variable TOWN_ACCESS_KEY with a unique long password or random key (minimum 12 characters). Never commit this or the Redis token to GitHub.
6. Redeploy, open the HTTPS website, and enter your town key. The first authorized request initializes the town. No continuously running server or scheduled task is required.

## Behavior

- Every authorized browser sees the same town. Its clock, weather, residents, memories, relationships, traditions and newspaper are global.
- Residents visibly travel along the village roads, linger at their destinations, and show role-specific activities. River glints, chimney smoke, butterflies, fountain droplets and evening lights are presentation-only; no additional requests or saved state are needed. Pausing freezes motion; reduced-motion users see stable positions.
- The server simulates missed time on the next request, in batches of up to 30 game days without discarding remaining time.
- 1× = five real minutes per town half-hour; 3× and 12× speed up the whole town. Pause persists globally.
- Writes are atomic and immediate retries are idempotent. The saved state is compressed to reduce database transfer.
- The newspaper retains the latest 600 stories and each resident the latest 35 memories. Export to retain an external snapshot.
- Existing standalone JSON saves can be imported with confirmation.
- The live page is owner-key gated. The optional production inspection API has separate read-only testing access; no external visitor or agent participation is enabled.

## Verification

Run `node --test` from the root. The tests cover server time and catch-up, concurrent requests, repeated actions, event limits, pause/speed, import validation, authentication, Redis REST commands, and a simulated browser client.

Live Redis, HTTPS deployment and real browser verification must be completed after provisioning the database. Tests do not consume real Redis quota.

### Phase 3B.0 testing

**Browser QA.** GitHub Actions runs the Node tests and Playwright desktop (1360×900 and 1024×768) and phone (390×844) checks on PRs and main. The browser suite starts a local preview fixture using the actual preview mode and API handlers. It checks navigation, profile selection, guide, saved state, reload, catch-up, pause, reset, and both direct API denials; the page must make zero API requests. Its screenshots contain only disposable sandbox history and can be downloaded from the workflow artifacts.

Run locally with Node 22:

```sh
npm test
npm install --no-save --package-lock=false --ignore-scripts playwright@1.62.1
npx playwright install chromium
node scripts/browser-smoke.cjs
```

For deployed-preview QA, use the same script with PREVIEW_URL set to the stable Evermere branch URL, including HTTPS, and EXPECTED_PREVIEW_BRANCH set to the exact Git branch. The script accepts only Evermere Git preview domains in the project account and verifies the branch scope. The Preview QA workflow also accepts these inputs for manual runs once the workflow is on main. Do not point browser tests at production.

**Opening a preview for direct testing.** Keep Vercel Authentication enabled at project level. First verify that all live credentials are Production-only. The preview build fails if it sees any of the known town/Redis credential environment variables, except the exact non-secret legacy placeholder local-only for TOWN_ACCESS_KEY (it reports only variable names). Verify the new deployment's isolation build message and the preview API denial, then enable a Deployment Protection Exception only for its stable Git branch URL. Anyone with that URL can load the independent sandbox. Leave historical protected deployments and the production access gate unchanged. Older deployments keep their original environment and should not be made public without checking them. Repeat this check for new phase URLs.

**Production tester setup (owner-approved, after the code is ready).** The optional GET /api/inspect-town endpoint returns the last persisted snapshot, its revision, the simulation clock anchor (clockAsOf), and when the read occurred (observedAt). It never initializes, catches up, or changes the town. The clock anchor may be behind real time if no owner has visited. The regular owner route continues to catch up on authorized requests. The tester key cannot use the owner route; all mutations remain owner-only.

1. Generate a unique random inspection key (for example, with a password manager or `openssl rand -hex 32`) of at least 32 characters and configure TOWN_TEST_KEY as a **sensitive Production-only** variable. Never reuse TOWN_ACCESS_KEY. The inspection endpoint also requires the provider's **read-only** REST token (UPSTASH_REDIS_REST_READ_ONLY_TOKEN or KV_REST_API_READ_ONLY_TOKEN) and will never use the write-capable token.
2. In GitHub repository Settings → Environments, create an environment named evermere-production-test, restrict deployment branches to main only, and add the same value as an environment secret named TOWN_TEST_KEY. Use the environment secret, not a repository-wide secret accessible to feature workflows. Keep the owner and Redis keys out of GitHub.
3. After the owner approves and the production deployment includes the endpoint and key, dispatch the Production inspection workflow from main. It uses only GET requests against the fixed production hostname; no live snapshot content or credentials are printed. A missing key leaves the feature disabled. Verify write denials in the unit tests and isolated previews instead of trying destructive actions against production.
4. To revoke access, remove the tester variable from Vercel, redeploy production with owner approval, and delete the GitHub environment secret. To rotate it, replace both values with a new random key and redeploy. Do not save credentials in chat memory, source files, URLs, screenshots, or logs.

## Developer sandbox

Open `/?sandbox=1` or choose **Sandbox** from the map. This creates an isolated, browser-only world using the same map and simulation, without loading the live key or calling the cloud API. Progress saves in browser storage after changes and catches up using elapsed time on return unless paused. Use one tab per sandbox for best results; cached snapshots are refreshed before changes. Clearing browser storage or resetting the sandbox starts it over. The collapsible developer controls advance time, choose a time of day, change weather, move a selected resident, gather residents, trigger unlimited interventions (each replaces the active event), inspect moving residents and road routes, and reset the isolated town. Export saves a sandbox-labeled JSON snapshot. Live import and cloud actions are not available in sandbox mode.

### Preview-first workflow

Vercel preview deployments open sandbox mode at the root automatically. The build generates public mode and sandbox scope from Vercel system environment variables; no secrets are exposed. Use the stable Git branch preview URL for the entire PR, not individual deployment URLs: browser storage is per origin, and the save key is scoped to the Git branch. A new phase branch starts fresh. Missing branch metadata falls back to a deployment-specific scope (or memory-only if neither identifier is available). The production sandbox has a separate save scope. Only production builds open the authenticated live town, and only production runtime permits the live town API. Missing or unrecognized environment values default to sandbox and deny the cloud API. In production, `/?sandbox=1` remains available; preview cannot switch into live mode. Local static development defaults to sandbox.

## Following a pair of residents

Open a resident, expand **Relationships**, then choose **What changed?** under a neighbor. Both profiles use the same records. A disagreement can change a later free-time choice for up to one town day. Choosing another destination leaves the bond unchanged. An apology can help without ending a rivalry. Midnight changes and shared gatherings have separate explanations. A memory or Post story with a retained record also offers **What changed?**.

The map shows a brief conversation (…), disagreement (!) or apology (♥) when a pair arrives at the recorded place on a new tick. Residents pause their decorative strolls for the eight-second cue, then resume walking. A green count shows how many neighbors have arrived together. A small timed marker keeps one observed encounter per location visible until the next tick or departure. The heart means making amends. The cues have a text equivalent and never advance time. Opening a save, changing tabs and skipping ahead do not replay old meetings.

In **Sandbox developer tools → Advance time**, **Jump to next encounter** runs the ordinary simulation until a scored pair encounter occurs or one town day elapses. It skips ordinary small talk. This advances and saves the sandbox. Resume a paused clock first and wait for elapsed-time catch-up to finish; the button is disabled while ticks remain pending. The action also rejects attempts that would leave catch-up debt after one batch, without changing the saved clock anchor. If a meeting occurs the map shows that final tick, without replaying earlier events. At normal speed the clock advances once every five real minutes, so natural meetings can be far apart.

Version 1 saves gain optional `social` and `socialSeq` fields on the first recorded outcome. The latest 128 records are ordered by ID. Each carries a simulation tick, location, topic, participant IDs, outcome and bond changes. For choices and apologies the first participant is the actor. A choice records the alternative destination and the place avoided. A gathering stores all affected pairs together. An older memory or article keeps its text even if the referenced record expires. Existing saves start without inferred history. No new database keys, API requests or polling intervals are required.

### Phase 3B.2A — everyday conversations

Open **Sandbox developer tools → Inspector** to read the latest chat. Step the clock or advance a town day to sample one. The … cue can now signal a casual chat as well as a shared moment. At 1× each tick takes five real minutes, at 3× it takes 100 seconds, and at 12× it takes 25 seconds. A chat needs two available neighbors in the same public place. There may be quiet stretches, especially at night. Paused towns, reloads and catch-up do not replay the chat as live.

The engine records at most one casual exchange per tick. It skips people involved in a consequential record that tick, waits at least three ticks before reusing a pair, and favors pairs who have waited longest. Speakers trade turns. Place, activity, recent disagreements, weather, energy, mood and relationships help select a topic. The optional version 1 `chats` array keeps the last 48 exchanges in tick order, each with a stable ID, tick, speaker IDs, location, kind and template key. `Town.dialogue` resolves that key to two speaker-specific lines. Keep published template keys and their lines stable for old saves. No additional random draws, mood or relationship rewards, permanent memories, headlines or cloud requests come from small talk.

Scored encounters now limit how much an existing bond biases conflict. Positive moments give smaller gains for close friends and disputes do less damage in deep rivalries. Existing scores, thresholds and apology effects are preserved. New natural and manual stray visits feature a puppy in Sunpatch Garden. Old kitten visits can finish and historical kitten records remain readable.

Run `node scripts/social-sample.cjs` to simulate 100 seeded towns over 30 days. Across 96,000 waking ticks, 76,037 had a chat or a scored meeting (79.2%, compared with 43.0% for meetings in 3B.1). The median first exchange came after three ticks, compared with eight for a scored meeting. All 15 pairings chatted. The sample produced 64,315 scored meetings, 20,757 disputes, 7,730 decisions to give space and 4,376 linked repairs. Endings in Dear friends or Rivals fell from 1,184 to 789 of 1,500 pairings. The median import request used 180,199 characters (19,416 bytes gzipped). A stress fixture with full chat history, 600 padded stories, 35 memories per resident and 128 six-person gatherings used 362,404 characters (138,999 bytes gzipped) against the 500,000-character limit. Actual sizes vary with imported prose.

## Desktop and mobile navigation

On phones, use the fixed bottom navigation to switch between Town, Residents, Events (including traditions), News, and Guide. Town includes a full map, compact resident selector and View profile shortcut. On Residents, tap a neighbor to expand their profile inline; tap again to collapse or choose another. Energy uses a labeled meter and keeps its exact value available in the tooltip. Residents, Events and News keep the same interactive canvas pinned with a compact day/time strip and active-event notice while content scrolls; no duplicate simulation or canvas. On desktop, a compact header leaves room for the full map on the first screen; the map fills the left column unless viewport height requires proportionally reducing it with interventions and traditions below. At widths of 1,150 pixels and up, these panels share the full dashboard width. Each fits six cards in three rows. The clock reserves the banner’s space as it moves below the map to keep the canvas steady. Residents expand independently on the right in a scroll area that grows to the available screen height beside the map, bounded by its overview row, with the panel header outside it. Long profiles and memories scroll inside the panel; mobile keeps its original page scrolling. An active event appears between the day and time above the map on the initial desktop view, moves below the map after the clock row scrolls out of view, and remains in the compact dock. Scroll past the original map to reveal a smaller live map, clock, active-event notice and compact section shortcuts at the top of the viewport. The Evening Post spans both columns below the overview, with articles in two columns in a separate scrolling story area; the masthead and edition controls remain outside it. The shortcuts jump to visible sections instead of hiding other content. The dashboard uses one document scrollbar plus the intentionally independent desktop resident and newspaper story panels when they overflow. Main content panels remain independently collapsible. Sandbox tools follow the lower content. Resident cards expand inline on both layouts and can all be collapsed without losing the followed resident. Traditions start expanded on phones (as before) and collapsed on desktop; open a card for its gathering history and founders. Changing the browser width preserves the resident selection and expanded profile. Navigation does not change town state, cloud behavior or permissions. Sandbox tools remain accessible via the compact dock shortcut and normal page flow.

## Town Guide and contextual help

Open the concise **Town Guide** beside the map (close it with X, Escape, or a tap outside the dialog) or use the contextual information buttons beside resident metrics, relationships, events, traditions and the newspaper. Hover over an information button for a short explanation, or click/tap for the corresponding guide section. Mood and relationship meters share the guide’s labels; hover over a meter for its score. Chapters and achievement counts derive from actual completed ambitions. Tradition stages derive from recorded gathering counts. The active event appears in the map clock or status strip. New occurrences gently pulse once, with reduced-motion support, and disappear on expiry; actual resident reactions still follow the simulation clock. Update the relevant guide sections whenever changing a mechanic or interface control.
