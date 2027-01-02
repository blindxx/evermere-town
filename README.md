# The Little Town That Keeps Going — Cloud Edition

A single shared Evermere, persisted in cloud Redis. The browser is a view and authorized controller, not the simulation authority. Evermere is a persistent cozy town with stories worth following: see resident interactions, understand their motivations and remember meaningful changes. See [ROADMAP.md](ROADMAP.md) for the canonical roadmap, planned launch archive/reset and new-chat handoff, and [docs/history.md](docs/history.md) for finished phases. When resuming work, start with AGENTS.md; it also lists which file holds what.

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

Run `node --test` from the root. `tests/saves` holds seeded towns written by earlier versions; they must keep loading, and past conversations must keep their words. Add one with `scripts/save-town.cjs` when a change alters what is saved. `tests/fingerprint.json` holds a code for each day of three seeded towns, covering what every neighbor did in each half-hour. A fourth covers a silent first morning, and one town runs to its second Founders’ Day. Run `node scripts/fingerprint.cjs` only after an intended change to how the town behaves. `tests/history-redis.test.js` runs the real save in a throwaway local Redis. It is skipped where `redis-server` is not installed, except in Preview QA, which requires it. The other tests cover server time and catch-up, concurrent requests, repeated actions, event limits, pause/speed, import validation, authentication, Redis REST commands, and a simulated browser client.

Live Redis, HTTPS deployment and real browser verification must be completed after provisioning the database. Tests do not consume real Redis quota.

### Phase 3B.0 testing

**Browser QA.** GitHub Actions runs the Node tests, a formatting check and Playwright desktop (1360×900 and 1024×768) and phone (390×844 and 360×740) checks on PRs and main. The browser suite starts a local preview fixture using the actual preview mode and API handlers. It checks navigation, profile selection, guide, saved state, reload, catch-up, pause, reset, and both direct API denials; the page must make zero API requests. Its screenshots contain only disposable sandbox history and can be downloaded from the workflow artifacts.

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

Open `/?sandbox=1` or choose **Sandbox** from the map. This creates an isolated, browser-only world using the same map and simulation, without loading the live key or calling the cloud API. Progress saves in browser storage after changes and catches up using elapsed time on return unless paused. Use one tab per sandbox for best results; cached snapshots are refreshed before changes. Clearing browser storage or resetting the sandbox starts it over. If this version cannot read a save, for example after going back from a newer one, it starts a fresh town and keeps the latest such save for that branch. **Download the unreadable save** appears beside Reset. The collapsible developer controls advance time, choose a time of day, change weather, move a selected resident, gather residents, trigger unlimited interventions (each replaces the active event), inspect moving residents and road routes, and reset the isolated town. The resident picker defaults to **Follow map selection**. Pick a name to target movement, the neighbor controls and the Inspector independently of the open profile. Export saves a sandbox-labeled JSON snapshot. Live import and cloud actions are not available in sandbox mode.

**Choose for** that neighbor holds them to an activity and sets their mood, energy and bonds:

- The list has their own work, pastime and habits, rest, free time and everyday activities, each with the places that fit it. An event's activity is offered only during that event.
- **Hold** sends them there now and keeps them at it through the time jumps you press. Everything else in each half-hour is ordinary, so they still tire, make progress, meet and argue, and it is all saved in the sandbox. A staged encounter, Move or Gather borrows them until the next half-hour.
- The open page alone remembers a hold. It ends on **Release**, with its event, on a reset or reload, when another tab's save takes over, or when more than one half-hour passes at once without a jump you pressed.
- Mood, energy (0 to 100) and a bond (-100 to 100) are set once and then change as usual. They leave no encounter, memory or story.

`TownSandbox` in `public/sandbox.js` passes holds to `Town.tick` beside the town, as it does a staged encounter. The live API passes only the town and refuses these actions.

### Preview-first workflow

Vercel preview deployments open sandbox mode at the root automatically. The build generates public mode and sandbox scope from Vercel system environment variables; no secrets are exposed. Use the stable Git branch preview URL for the entire PR, not individual deployment URLs: browser storage is per origin, and the save key is scoped to the Git branch. A new phase branch starts fresh. Missing branch metadata falls back to a deployment-specific scope (or memory-only if neither identifier is available). The production sandbox has a separate save scope. Only production builds open the authenticated live town, and only production runtime permits the live town API. Missing or unrecognized environment values default to sandbox and deny the cloud API. In production, `/?sandbox=1` remains available; preview cannot switch into live mode. Local static development defaults to sandbox.

## Observatory (private, read-only)

`/dev.html` shows what a town has recorded and how it compares with simulated towns. The town does not link to it, and search engines are asked to skip it. It never saves, advances or changes a town, and loads one only when you choose **Read town**.

- **Sandbox** reads the one saved in that browser at that address, as last saved. Use it to see what a sandbox test did. It keeps no half-hourly history, so Trends stays empty.
- **Live town** appears only on the production site. It uses `GET /api/inspect-town` with the inspection key (`TOWN_TEST_KEY`), not the town access key. An accepted key stays in that tab until you close it or choose **Forget key**. A browser or password manager can also save it, under the name “Evermere Observatory”. The town access key is saved as “Evermere town”, because both pages share one address. Anyone can open the empty page. Anyone with the inspection key can read the whole saved town but not change it.
- **Simulated town** runs a new one in your browser from a seed, for up to 240 town days, by the rules of that build. It needs no key, so previews can show everything too. It is not compared with itself. The **seed** is any whole number from 1 to 999,999 that picks the town: under the same rules, the same seed and days always give the same town, and another seed gives another one. To see what a change of rules does, read the same seeds on the live site and on the preview. Use several, because one town can differ by chance.
- **Town time**, **Clock counted up to**, **Read at** and **Revision** are separate. None of them is the time of saving, and the live town can be behind until its owner next opens it.

**What stands out** compares the town with ten seeded towns run in your browser to the same age and time of day. Counts cover the same half-hours in each, because a town keeps only its latest records. A town older than 240 days is compared with younger ones, a whole number of 80-day years behind. Some measures always fall outside the range by chance, so the page also says how many do for a simulated town. Simulated towns have no events introduced by hand, so the page counts those too. Missing records are listed as missing, not as zero.

A score less than one point outside the range counts as within it.

Choose a neighbor or a pair under **Show** to see only theirs. **Copy report** copies the same facts as text, with Trends for the chosen days: 41,000 to 50,000 characters for everyone and 12,000 to 25,000 for one neighbor. It is cut short at 50,000, so a long report for everyone can lose its last sections. It never holds a key or the save itself.

The same report runs in a terminal, for a simulated town or an exported file. It takes no key:

```sh
node scripts/town-report.cjs --seed 7 --days 21
node scripts/town-report.cjs path/to/export.json --for Otto,Pip
```

This repository is public. Never commit an export or report of the live town, or paste one into a pull request.

### Trends

**Trends** shows what the recorded half-hours say over time, for the live town or a simulated one. A sandbox keeps no history.

- **Days** covers the latest 7, 14, 30 or 60 town days, everything recorded, or days you choose. More than 62 days are shown a week at a time, and copied text turns to weeks after 21.
- It shows average moods and energy, with the lowest and highest mood, time by place and by every activity, each bond, and encounters by kind. Each chart has a table of the same numbers. Point at a chart, or tap it, to read one day.
- A bond's change is split into encounters, gatherings and midnight drift. Anything left over happened while nothing was recorded, and is listed as **not recorded**.
- **Compare with** sets two periods side by side: encounters, moods, energy, bonds, and time by place and activity. Encounters are averaged for every 24 town hours recorded, because periods can differ in length, and both need at least one full day. Gaps in the other period are listed, and so is a change of rules anywhere between the first and last day compared.
- Missing half-hours are listed, break the lines and leave a gray band. Days recorded only in part have an open dot or a paler column, and say "in part" in tables. A dashed line marks a change of the town's rules. Trends starts with the town as it is now. After a reset or import, **Town** can choose an earlier one, which is then named as another town.
- **Read town** reads the latest 60 town days, about 2 MB. Older ones are read, once, only when the chosen days need them.

### Recorded history

The live town also records every half-hour it lives: each neighbor's place, activity, mood, energy, chapter and any cause for a mood that half-hour, all 15 bonds, the weather and event, and whole copies of its encounters, small talk and solo outings. **How far back this goes** says how much is kept and whether any is missing. If half-hours are not being recorded, whether recording stopped or never began, the report says so at the top.

- It starts with the first half-hour after this version is deployed. Earlier ones cannot be recovered, and a gap is never filled in.
- The latest 360 town days are kept, about 11 to 13 MB: 60 real days at 1×, 20 at 3× and 5 at 12×. The oldest are dropped about once a town day.
- The script that saves the town stores them in the same step, so visitors who collide or retry never record a half-hour twice. If the database refuses the history, the town is saved without it, and the Vercel log says so.
- Each half-hour names the rules it was lived by (`RULES` in `public/history.js`). `node scripts/fingerprint.cjs` changes that name with the fingerprints. A reset or import starts a new town in the same history.
- Going back to an older version leaves a gap and nothing else. If the town is reset there, recording begins another town when it resumes, unless the new town has already passed the last recorded half-hour; then it shows only as a gap. The sandbox records none, and **Export** does not include it.
- `GET /api/inspect-town?history=summary` adds how much is kept to the usual reply. `?history=0` to `?history=6` return up to 60 town days each, newest page first. Both use the inspection key and the read-only token.

At 1× with one page open all month, recording adds about 8,600 database commands to an estimated 112,000. At 12× it adds about 104,000 to 570,000.

## Following a pair of residents

**Around Evermere** combines recent conversations and social encounters. Select a resident’s name in the log to follow them and open their profile. The log follows new exchanges at the bottom and keeps your place while you read older ones. Choose **↓ New activity** below the log to catch up. Only active exchanges carry the Now label.

**On the map.** Selecting a resident follows them and leaves the page where it is, on the full map and the miniature alike. If a profile is already open, it switches to the followed resident in place. The name in the following bar opens the full profile. Hovering over a resident or bubble with a mouse, or tapping one on a phone, shows a short tip with who, what and where. It stays inside the visible part of the map. Tap elsewhere or press Escape to dismiss it. An opened bubble offers **Read in Around Evermere**, which moves to that exchange and briefly highlights it. On desktop the feed beside the map highlights the exchange right away. A touch also draws a golden ring for about a second, without movement when reduced motion is on.

**Who is inside.** Tapping a building or cottage, or pointing to it, lists who is inside, who is out front and what they are doing. Someone still on the way is not listed. Choosing a name in a tapped list follows that neighbor, and looking follows nobody. A tap on a drawn neighbor picks them, a tap elsewhere on a building picks the building, and anywhere else the nearest neighbor within reach. Nobody inside can be picked from the map. `hit` in `public/app.js` holds this order. For the keyboard each building is also a button in `#mapPlaces`: one Tab stop, then the arrow keys, Enter and Escape. Following someone inside outlines their building with their name over the roof.

While a bubble is showing, the tip, following bar, resident card and profile all describe that encounter, for example “Arguing with Otto”. `activityAt` in `public/app.js` is the single source for this wording. It reads the encounters currently drawn and the stored activity, and never writes to the town.

**Where neighbors stand.** `PLACES` in `public/motion.js` lists the spots at each place, and `STANDS` says where an activity belongs and whether it stays put, changes spot now and then, or strolls. Everyone outdoors takes the free spot that fits and is nearest the middle of the place, so no two share one and every activity has room for all six. An activity that is not listed, such as joining a tradition, stays at the place's first group of spots. Trips follow the roads and go around the fountain and the fenced garden, which is entered only by its gate. Other footpaths only lead from a road to a spot. All of this is for show. The town knows only the place and the activity, and nothing here uses its random numbers.

**Indoors.** An activity marked `inside` in `public/engine.js` is done behind a door: most work at the bakery, workshop and library, rest at home, and a few others such as holding a candle at the inn. `BUILDINGS` in `public/motion.js` is the one list of buildings, for the painting, the lights, taps and `DOORS`. Neighbors walk in and out through the door, and a loaded town or a long catch-up starts them inside. Nobody is kept in: an encounter brings someone to its usual meeting place out front, and then they go back. `whoIsAt` says who is inside and out front. A door stands open while someone awake is inside. At night a building's windows shine while someone awake is there, and the others keep a faint glow. During Lights go out the whole town loses power: every window is dark at any hour, and candles flicker wherever someone awake is there. Between 8 AM and 8 PM, about 5 of 6 neighbors are outdoors on average.

**What they hold.** `GEAR` in `public/map.js` gives an activity something to hold, whoever does it. It appears once the neighbor has arrived and stands still, and not during an encounter. What is held indoors is out of sight. Gathering for a tradition is the activity “joining” and its name, so those are listed there too.

**Umbrellas.** Anyone outdoors in the rain may carry one, on the way and standing still. `umbrella` in a neighbor's entry in `PEOPLE` is how likely that is on a Content day, in ordinary rain and in the Sudden rainstorm. Each step of mood below Content adds 10 points and Delighted takes 10 away, but it always stays between 5% and 95%. `hasUmbrella` in `public/engine.js` rolls once for each neighbor, place and day, without the town's random numbers, so every device shows the same. While they stay there, it only opens or closes when their mood or the kind of rain changes. Two neighbors whose moment is sharing an umbrella have one between them. It changes only the picture and the map tip, no mood.

**Small bubbles for one neighbor.** They show beside the head, or over the roof for someone inside. A yawn goes along on a tired walk home. 😴 for a nap or 💤 for sleep stays over the cottage until its neighbor wakes, also while the town is paused. Dots show a thought, for four seconds in every 24, during a few activities such as writing the town history. A note, a star or a scribble shows a cheerful, proud or upset feeling for ten seconds. It needs a cause recorded in the half-hour that just passed that moved their mood by at least 5 points. In simulated towns that is about 20 times a town day for all six together. A feeling waits until its neighbor is in place, an encounter always comes first, and opening a save, catching up or a pause never replays one. The map tip and screen readers get its cause in words. The following bar, cards and profile keep the plain activity, so the page does not move.

`public/map.js` draws the map itself. On each frame `draw` in `public/app.js` moves the neighbors, then hands it the town, where everyone is, who is selected or under the mouse, which building is chosen, the small bubbles to show, the time and a few switches. The same frame always gives the same picture. Encounter bubbles and tips are page elements above the map and stay in `public/app.js`.

A speech bubble marks a conversation, a smile a friendly moment, an angry face an argument and a heart an apology. The pair meets face to face and stays together while the cue is visible. Friends bounce, arguments end with a step apart, and neighbors move closer for an apology. A cue starts when both reach their spots and lasts up to 30 real seconds. A new tick, departure or pause can end it sooner. Opening a save and catching up never replay old meetings. Neighbors can share a location without talking.

Open a profile and select **Shared history** beside another resident to trace their relationship. A disagreement can affect a later free-time choice for up to one town day. Choosing another destination leaves the bond unchanged. An apology may ease tension while the pair remain rivals. The more sociable neighbor is more likely to say sorry, but either can. **Personal memories** is a separate section with three recent entries and a button for older memories. New arguments, apologies and selected friendly moments carry four spoken lines in the same entry as their outcome. Other moments stay brief. The town rotates 18 dispute topics, matching local ones to the place and skipping the last five arguments. The Evermere Post draws its headlines and accounts from these same events. Older entries keep their original wording. Exact scores stay in the sandbox Inspector.

**Sandbox developer tools → Stage an encounter** advances the local world by one half-hour tick. Choose a public place and a random pair or two different residents. Conversations use the existing dialogue library. Friendly moments, arguments and reconciliations use the regular consequences, including memories and eligible stories. With no recent dispute, a reconciliation records an apology. The sandbox stores up to 128 staged IDs for test labels. No live API action is added.

In **Sandbox developer tools → Advance time**, **Jump to next encounter** runs the ordinary simulation until a scored pair encounter occurs or one town day elapses. It skips ordinary small talk. This advances and saves the sandbox. Resume a paused clock first and wait for elapsed-time catch-up to finish; the button is disabled while ticks remain pending. The action also rejects attempts that would leave catch-up debt after one batch, without changing the saved clock anchor. If a meeting occurs the map shows that final tick, without replaying earlier events. At normal speed the clock advances once every five real minutes, so natural meetings can be far apart.

Version 1 saves gain optional `social` and `socialSeq` fields on the first recorded outcome. The latest 128 records are ordered by ID. Each carries a simulation tick, location, topic, participant IDs, outcome and bond changes. For choices and apologies the first participant is the actor. A choice records the alternative destination and the place avoided. A gathering stores all affected pairs together. An older memory or article keeps its text even if the referenced record expires. Existing saves start without inferred history. No new database keys, API requests or polling intervals are required.

### Phase 3B.2A — everyday conversations

Open **Sandbox developer tools → Inspector** to read the latest chat. Step the clock or advance a town day to sample one. The two speech bubbles mark a casual chat. At 1× each tick takes five real minutes, at 3× it takes 100 seconds, and at 12× it takes 25 seconds. A chat needs two available neighbors in the same public place. There may be quiet stretches, especially at night. Paused towns, reloads and catch-up do not replay the chat as live.

The engine records at most one casual exchange per tick. It skips people involved in a consequential record that tick, waits at least three ticks before reusing a pair, and favors pairs who have waited longest. Speakers trade turns. Place, activity, recent disagreements, weather, energy, mood and relationships help select a topic. The optional version 1 `chats` array keeps the last 48 exchanges in tick order, each with a stable ID, tick, speaker IDs, location, kind and template key. New exchanges include `turns: 4`. `Town.dialogue` expands each into two turns per speaker in one entry. Old exchanges without a turn count retain their original two lines. Keep published template keys and their lines stable for old saves. No additional random draws, mood or relationship rewards, permanent memories, headlines or cloud requests come from small talk.

Scored encounters now limit how much an existing bond biases conflict. Positive moments give smaller gains for close friends and disputes do less damage in deep rivalries. Relationship thresholds and the bond gain from an apology are preserved. New natural and manual stray visits feature a puppy in Sunpatch Garden. Old kitten visits can finish and historical kitten records remain readable.

### Phase 3B.3A — mood, energy and routines

Each town half-hour brings mood part of the way back to a personal baseline. Work attempts can advance an ambition or stall for that half-hour. Stalls cost mood without erasing progress. A visit to a workplace alone earns no progress. Outdoor rain, time alone, repetition, preferred places, fatigue, rest and individual reactions to encounters also matter. Chat alone changes no scores. Only a sandbox Inspector shows numerical scores.

Ordinary changes within two points of a mood boundary can keep the previous label. A dispute, apology, repair or achievement can cross that boundary immediately when it pushes the mood in the same direction as the overall change. Scores still update each tick. The optional `moodBand` preserves a held label on reload. Mara’s optional `lastStall` tick lets consecutive stalls hurt a little less. Otto recovers faster and takes work setbacks less hard than in the first preview. Juniper feels disputes more keenly.

Mara and Finn start early. Juniper, Otto, Bea and Pip sometimes choose a late activity at bedtime and can stay out until 1:30 AM if energy allows. A late walker may also take a brief walk before dawn. Early risers sometimes meet for tea. Solo outings occasionally appear in Around Evermere. On the map, residents heading home finish their walk before their status switches to napping or sleeping. Short nights can mean sleeping in. A tired resident may nap in the afternoon, and anyone below 17 energy heads home on their next autonomous choice. Naps last until at least 60 energy or bedtime. Sandbox staging reserves just its chosen tick.

`public/engine.js` holds one definition for each neighbor (`PEOPLE`, with their routine, habits and traits) and one for each activity (`ACTIVITIES`: its kind, where it can happen, whether that is indoors, and the hours and weather it needs). An activity’s text is its permanent name in saves and recorded history. “Joining” a tradition, “exploring” a place and any other text have no definition and are shown as written. `Town.activityInfo(text)` answers for all of them.

**Free time.** At each place a neighbor picks at random among the `free` activities that suit the hour and weather. Each neighbor also has a `pastime` of their own, which takes about half of their free time at its place, when it fits. An activity ends at the first half-hour that no longer suits it: a kite comes down at 7 PM, or at the next half-hour after it starts to rain. “Joining” a tradition ends with its gathering, an hour and a half after it starts. Watching the clouds and planting flowers together are friendly moments for daylight only (`momentNeeds`). The neighbors who work indoors each have one kind of work outside, so that they are seen more.

Version 1 saves remain readable. The optional resident counters `alone` and `repeating` cap at 48 half-hours. The optional `cause` stores the strongest actual influence in the most recent affected tick and expires after three town hours. Whenever a half-hour changes a mood label, the strongest influence in the direction of that change is saved as a dated `shift` in the existing 35-entry memory history, attached to the corresponding encounter where applicable. The profile turns the shift behind the current label into a short undated line, such as “Discouraged by a setback at work.” It names a neighbor only when the linked record is still available and stays empty when nothing was recorded. Personal memories keep the date, account and resulting mood. Routine mood changes stay out of chat. Older saves gain these explanations as new changes happen.

The optional `outings` list holds up to 12 solo observations. Encounters marked `script: 1` use the dialogue in `public/chronicle.js` without adding a second chat or applying consequences twice. New articles marked `edition: 1` already describe the outcome. Scored encounters validate mood effects against the initial bond and the rules saved with that encounter. Keep unversioned rules and published response tables unchanged. The first preview used `response: 1`, and new encounters use `response: 2`. Give future changes to social effects a new version. No additional clock, requests or history stream are needed.

On a quiet first morning, a wandering neighbor may visit the bakery. From 9:30 AM until noon, the feed can open with one resident’s actual solo work progress if nobody has appeared in it yet.

Run `node scripts/opening-sample.cjs` for 24 fresh towns through the beginning of Day 15. Of 12,175 changes, 1,220 reversed on the next tick (10.0%, down from 19.1% at `b972910`). Each change had one matching memory and profile explanation. All 24 feeds opened by 9:30 AM, four with solo progress. Timing varies with the simulation.

Run `node scripts/mood-sample.cjs` for 20 seeded towns over 94 days, sampling all six residents after the first 30 days (368,640 observations). These are simulation results, independent of the production town.

| Engine | Delighted | Content | Quiet | Uneasy | Grumpy |
| --- | ---: | ---: | ---: | ---: | ---: |
| PR #7 | 83.4% | 9.3% | 1.9% | 1.4% | 4.0% |
| PR #21 | 17.1% | 53.6% | 21.0% | 6.3% | 2.0% |
| 3B.3B piece 7, part 1 | 17.7% | 53.7% | 20.7% | 6.1% | 1.8% |

Otto spent 7.0% of sampled time Grumpy, 34.1% Content and 4.3% Delighted. All 908 tracked Grumpy episodes across the town reached Quiet or better within a day. Someone was out at midnight on 570 of 1,280 sampled nights. From 11 PM until 5 AM the sample recorded 64 chats, 22 scored meetings and 558 solo observations. The hour starting at 5 AM had 125 chats and scored meetings combined. These are observations, never targets imposed on residents.

Run `node scripts/social-sample.cjs` for 100 seeded towns over 30 days. In the fixed 6:30 AM to 10:30 PM comparison window, 67,961 of 96,000 ticks had a chat or scored meeting (70.8%). Median first exchange and scored meeting arrived after two and five ticks respectively. All 15 pairings chatted. Median first resident tradition was on Day 3, with 77 towns starting one by Day 4. There were 53,494 scored meetings, 17,312 disputes, 7,103 decisions to give space and 3,228 linked repairs. 721 of 1,500 pairs ended as Dear friends or Rivals. The median import request used 196,587 characters (about 25 KB gzipped). With full chat history, 600 padded stories, 35 memories per resident and 128 six-person gatherings, the stress fixture used 364,931 characters against a limit of 500,000.

### Small interventions

Each town tick advances half an hour. Natural and visitor events use the same durations.

| Event | Town hours |
| --- | --- |
| Sudden rainstorm | 1.5 |
| Traveling market | 5 |
| Mysterious letter | 3 |
| Firefly night | 2.5 |
| Lights go out | 2 |
| Stray puppy | 3 |

The daily 45% roll at midnight schedules a possible visit for 8 AM, or 7 PM for Firefly night and Lights go out. If another event is still active at that time, it keeps its remaining time and the scheduled visit is skipped. Saves retain the scheduled event and any existing deadline. A rainstorm temporarily overrides the weather. Expiry clears the notice and releases event activities without announcing an invented outcome.

Select **Read** on the active Mysterious letter notice to view one sample note. Opening it has no effect on the clock or residents. Close with ×, Escape or a click outside. Resident investigation and outcomes are planned.

## Desktop and mobile navigation

On phones, Town shows the map, Around Evermere and a quick profile selector. The bottom bar also opens Residents, Events (including traditions), News and Guide. Secondary panes keep the same canvas, clock and active-event notice pinned. Select a neighbor to expand one profile inline. The followed resident persists across panes and screen sizes.

On desktop, Around Evermere ends at the lower edge of the map. Scroll within a panel to keep its title in place. The active event notice moves from the header to below the map when the header leaves view, then beside the compact map. After about 28% of the map scrolls past, a centered live map without the compass stays in view. Meet the neighbors spans the page above Town traditions and Small interventions. The map eases between sizes unless reduced motion is enabled. Hide shortcuts to give the map more room. In the sandbox, Hide tools also removes the Sandbox badge and developer controls. The browser tab and new bookmarks use Evermere and its flower icon. Small interventions grows to fit the event cards and any sandbox note. Open the Evermere Post from the header or compact map to read earlier editions alongside the town. New marks an unread headline in this browser. On phones, use News.

Founders’ Day falls on Day 1 at 5:30 PM in Bellflower Square and repeats every 80 days. Existing saves get the calendar entry without invented attendance. It is separate from resident traditions. For those, qualifying encounters now need a bond above 35 and have a 25% chance to start a tradition.

## Town Guide and contextual help

Open the concise **Town Guide** beside the map (close it with X, Escape, or a tap outside the dialog) or use the contextual information buttons beside resident metrics, relationships, events, traditions and the newspaper. Hover over an information button for a short explanation, or click/tap for the corresponding guide section. Mood and relationship meters share the guide’s labels and show progress visually. Chapters and achievement counts derive from actual completed ambitions. Tradition stages derive from recorded gathering counts. The active event appears in the map clock or status strip. New occurrences gently pulse once, with reduced-motion support, and disappear on expiry; actual resident reactions still follow the simulation clock. Update the relevant guide sections whenever changing a mechanic or interface control.
