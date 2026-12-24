# The Little Town That Keeps Going — Cloud Edition

A single shared Evermere, persisted in cloud Redis. The browser is a view and authorized controller, not the simulation authority. Evermere is a persistent cozy town with stories worth following: see resident interactions, understand their motivations and remember meaningful changes. See [ROADMAP.md](ROADMAP.md) for the canonical roadmap, future feature ideas, planned launch archive/reset and new-chat handoff. Read it alongside AGENTS.md when resuming work.

## Deployment

1. Use the existing GitHub repository `blindxx/evermere-town`, with the project at its root (including api, lib, public, tests, package.json, and vercel.json).
2. In Vercel, import the new repository into a **separate project** with the Other framework preset.
3. In Vercel Storage/Marketplace, create and link a dedicated **Upstash Redis** database on the free tier. Do not reuse Disney Wait Planner's database or project.
4. The integration should supply UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. The compatible KV_REST_API_URL and KV_REST_API_TOKEN names are also accepted.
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
- The page is access-key gated. Do not share the owner key with outside agents; they can be offered a separate scoped API later. No external agent integration is enabled now.

## Verification

Run `node --test` from the root. The tests cover server time and catch-up, concurrent requests, repeated actions, event limits, pause/speed, import validation, authentication, Redis REST commands, and a simulated browser client.

Live Redis, HTTPS deployment and real browser verification must be completed after provisioning the database. Tests do not consume real Redis quota.

## Developer sandbox

Open `/?sandbox=1` or choose **Sandbox** from the map. This creates an isolated, browser-only world using the same map and simulation, without loading the live key or calling the cloud API. Progress saves in browser storage after changes and catches up using elapsed time on return unless paused. Use one tab per sandbox for best results; cached snapshots are refreshed before changes. Clearing browser storage or resetting the sandbox starts it over. The collapsible developer controls advance time, choose a time of day, change weather, move a selected resident, gather residents, trigger unlimited interventions (each replaces the active event), inspect moving residents and road routes, and reset the isolated town. Export saves a sandbox-labeled JSON snapshot. Live import and cloud actions are not available in sandbox mode.

### Preview-first workflow

Vercel preview deployments open sandbox mode at the root automatically. The build generates public mode and sandbox scope from Vercel system environment variables; no secrets are exposed. Use the stable Git branch preview URL for the entire PR, not individual deployment URLs: browser storage is per origin, and the save key is scoped to the Git branch. A new phase branch starts fresh. Missing branch metadata falls back to a deployment-specific scope (or memory-only if neither identifier is available). The production sandbox has a separate save scope. Only production builds open the authenticated live town, and only production runtime permits the live town API. Missing or unrecognized environment values default to sandbox and deny the cloud API. In production, `/?sandbox=1` remains available; preview cannot switch into live mode. Local static development defaults to sandbox.

## Mobile navigation

On phones, use the fixed bottom navigation to switch between Town, Residents, Events (including traditions), News, and Guide. Town includes a full map, compact resident selector and View profile shortcut. On Residents, tap a neighbor to expand their profile inline; tap again to collapse or choose another. Energy uses a labeled meter and keeps its exact value available in the tooltip. Residents, Events and News keep the same interactive canvas pinned with a compact day/time strip and active-event notice while content scrolls; no duplicate simulation or canvas. Desktop retains the continuous layout. Switching views does not change town state, cloud behavior or permissions. Sandbox controls remain accessible under the map.

## Town Guide and contextual help

Open the concise **Town Guide** beside the map (close it with X, Escape, or a tap outside the dialog) or use the contextual information buttons beside resident metrics, relationships, events, traditions and the newspaper. Hover over an information button for a short explanation, or click/tap for the corresponding guide section. Mood and relationship meters share the guide’s labels; hover over a meter for its score. Chapters and achievement counts derive from actual completed ambitions. Tradition stages derive from recorded gathering counts. The status strip beneath the map confirms the active event above the followed resident label. New occurrences gently pulse once, with reduced-motion support, and disappear on expiry; actual resident reactions still follow the simulation clock. Update the relevant guide sections whenever changing a mechanic or interface control. Phase 3 improves understanding and presentation without changing live simulation rules or permissions.
