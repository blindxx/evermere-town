"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const { chromium } = require("playwright");
const { clientConfig, assertPreviewIsolation } = require("../lib/deployment-mode");
const { createHandler } = require("../lib/cloud-town");
const { createInspectHandler } = require("../lib/town-inspection");
const publicDir = path.join(__dirname, "../public");
const screenshots = path.join(__dirname, "../qa-artifacts");
const fixtureBranch = "qa/isolated-preview";
function localPreview() {
  const env = { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: fixtureBranch };
  assertPreviewIsolation(env);
  const forbidden = () => {
    throw Error("Preview must never open a database");
  };
  const handlers = {
    "/api/town": createHandler({ env, dbFactory: forbidden }),
    "/api/inspect-town": createInspectHandler({ env, dbFactory: forbidden }),
  };
  return http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (handlers[pathname]) {
      const adapter = {
        setHeader: (k, v) => res.setHeader(k, v),
        status(n) {
          res.statusCode = n;
          return this;
        },
        json(v) {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(v));
          return this;
        },
      };
      handlers[pathname](req, adapter);
      return;
    }
    if (pathname === "/deployment-mode.js") {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(clientConfig(env));
    }
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (!/^[a-z-]+\.(html|js|css|svg)$/.test(file) || !fs.existsSync(path.join(publicDir, file))) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    res.setHeader(
      "Content-Type",
      { html: "text/html", js: "application/javascript", css: "text/css", svg: "image/svg+xml" }[
        file.split(".").at(-1)
      ],
    );
    res.end(fs.readFileSync(path.join(publicDir, file)));
  });
}
function previewUrl(input) {
  const url = new URL(input);
  // Never point browser tests or their direct denial checks at a production or arbitrary host.
  assert.equal(url.protocol, "https:");
  assert.match(
    url.hostname,
    /^evermere-town-git-[a-z0-9-]+-scotts-projects-b7c2d62b\.vercel\.app$/,
  );
  assert.equal(url.pathname, "/");
  assert.equal(url.search, "");
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.equal(url.port, "");
  assert.equal(url.hash, "");
  return url.origin + "/";
}
async function denied(base) {
  for (const endpoint of ["api/town", "api/inspect-town", "api/inspect-town?history=0"]) {
    for (const method of ["GET", "POST"]) {
      const response = await fetch(new URL(endpoint, base), {
        method,
        redirect: "error",
        ...(method === "POST"
          ? { headers: { "Content-Type": "application/json" }, body: "{}" }
          : {}),
      });
      assert.equal(response.status, 403, endpoint + " " + method + " must deny preview access");
      assert.match((await response.json()).error, /disabled outside production/);
    }
  }
}
// Exercise the live navigation with a synthetic snapshot on localhost only.
async function checkLiveNavigation(browser, base) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const page = await browser.newPage({
    viewport: { width: 1360, height: 900 },
    reducedMotion: "no-preference",
  });
  try {
    await page.route("**/deployment-mode.js", (r) =>
      r.fulfill({ contentType: "application/javascript", body: "globalThis.EVERMERE_LIVE=true;" }),
    );
    await page.route("**/api/town", (r) =>
      r.fulfill({ json: { town: globalThis.Town.fresh(), revision: 1 } }),
    );
    await page.addInitScript(() => sessionStorage.setItem("evermere.cloud.key", "qa-fixture"));
    await page.goto(base);
    await page.waitForSelector("#cloudGate", { state: "hidden", timeout: 5000 });
    const toggle = page.locator("#toolToggle");
    assert.equal(await toggle.textContent(), "Hide shortcuts");
    assert.equal(await page.locator(".desktop-nav button:visible").count(), 5);
    await toggle.click();
    assert.equal(await toggle.textContent(), "Show shortcuts");
    assert(await page.locator(".desktop-nav").isHidden());
    assert(await page.locator("#saveStatus").isVisible());
    await toggle.click();
    assert(await page.locator("#desktopDevTab").isHidden());
    assert(await page.locator("#sandboxPanel").isHidden());
    await page.evaluate(() => scrollTo(0, 400));
    await page.waitForSelector("body.desktop-map-docked", { timeout: 5000 });
    await page.evaluate(() =>
      Promise.all(
        document
          .querySelector(".map-scene")
          .getAnimations()
          .map((a) => a.finished.then(() => true)),
      ),
    );
    assert.equal(await page.locator("#dockTools .desktop-nav button:visible").count(), 5);
    await page.screenshot({ path: path.join(screenshots, "live-navigation-fixture.png") });
  } finally {
    await page.close();
  }
}
// The private page reads the sandbox saved in this browser and nothing else.
function observedTown() {
  const { seeded, withRandom } = require("../public/report");
  return withRandom(seeded(4), () => {
    const town = globalThis.Town.fresh();
    for (let i = 0; i < 12 * 48; i++) globalThis.Town.tick(town);
    globalThis.Town.tick(town, { kind: "dispute", ids: [3, 5], loc: "bakery" });
    // Long overdue, so a page that caught up would be noticed. The activity
    // would run as a script if town text were ever added as HTML.
    town.lastReal = Date.UTC(2026, 11, 1);
    town.people[2].activity = 'joining <img src=x onerror="window.qaInjected=1">';
    return town;
  });
}
// A seeded town that comes to something by itself, before and after that half-hour, and the
// roll that led to it. It is searched for, because neighbors live differently whenever the
// town's rules change.
function comesTo(happened, days) {
  const T = globalThis.Town,
    { withRandom } = require("../public/report");
  const live = (seed, done) => {
    let n = seed;
    const random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
    return withRandom(random, () => {
      const town = T.fresh();
      while (town.tick < days * 48 && !done(town)) T.tick(town);
      return { town, roll: n };
    });
  };
  // Everything recorded in the half-hour that the town has just lived.
  const now = (town) =>
    [...(town.social || []), ...(town.chats || [])].filter((e) => e.tick === town.tick);
  for (let seed = 1; seed <= 400; seed++) {
    const { town } = live(seed, (town) => happened(town, now(town)));
    if (!happened(town, now(town))) continue;
    const before = live(seed, ({ tick }) => tick === town.tick - 1);
    return { before: before.town, after: town, roll: before.roll };
  }
  throw Error("No seeded town comes to this");
}
const sandboxes = {
  // Pip says sorry to Mara in the square by day, and neither meets anyone else just then.
  apology: comesTo((town, now) => {
    const theirs = now.filter((e) => e.ids.includes(0) || e.ids.includes(5)),
      hour = globalThis.Town.hour(town);
    return (
      theirs.length === 1 &&
      theirs[0].kind === "apology" &&
      theirs[0].ids.join() === "5,0" &&
      theirs[0].loc === "square" &&
      hour >= 9 &&
      hour < 18
    );
  }, 5),
  // Pip and Otto argue, Pip gives Otto space at the library, and then says sorry. They remain
  // rivals, and the day's paper has the story.
  rivals: comesTo((town, now) => {
    const last = now.find((e) => e.kind === "repair" && e.ids.join() === "5,3");
    return (
      last &&
      town.social.some(
        (e) =>
          e.id > last.source && e.kind === "space" && e.ids.join() === "5,3" && e.loc === "library",
      ) &&
      town.news.some((n) => n.socialId === last.id && /remained rivals/.test(n.body))
    );
  }, 20),
  // On the first morning, Pip and Finn have a moment or an argument at Whisperbank, and
  // nobody else has anything to say.
  morning: comesTo(
    (town, now) =>
      now.length === 1 &&
      ["moment", "dispute"].includes(now[0].kind) &&
      now[0].ids.join() === "5,1" &&
      now[0].loc === "river" &&
      town.tick > 17 &&
      town.tick < 24,
    0.5,
  ),
};
const compared = (page) =>
  page.waitForFunction(() => document.querySelector("#standouts table"), null, { timeout: 20000 });
const fits = async (page) =>
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "The private page must not scroll sideways",
  );
async function checkObservatory(browser, base, width, height, scope) {
  const context = await browser.newContext({ viewport: { width, height } }),
    page = await context.newPage(),
    apiCalls = [],
    errors = [];
  page.setDefaultTimeout(6500);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) apiCalls.push(request.url());
  });
  const saveKey = "evermere.sandbox.v1:" + scope;
  const save = (value) =>
    page.evaluate(([key, value]) => localStorage.setItem(key, value), [saveKey, value]);
  const saved = () => page.evaluate((key) => localStorage.getItem(key), saveKey);
  const read = () => page.getByRole("button", { name: "Read town" }).click();
  try {
    await page.goto(new URL("dev.html", base).href);
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 1);
    // A preview has no live town, so there must be nowhere to type a key.
    assert.equal(await page.locator("#key, #liveChoice, [type=password]").count(), 0);
    await read();
    assert.match(await page.locator("#status").innerText(), /No sandbox is saved/);
    assert(await page.locator("#report").isHidden());
    assert.equal(await page.evaluate(() => localStorage.length), 0);

    const town = JSON.stringify(observedTown());
    await save(town);
    // Twice, because an unchanged save must still be shown again.
    for (let i = 0; i < 2; i++) {
      await read();
      await compared(page);
    }
    assert.match(await page.locator("#about").innerText(), /Sandbox saved in this browser/);
    assert.match(await page.locator("#trends").innerText(), /sandbox keeps no history/);
    assert(await page.locator("#trendTools").isHidden());
    assert.match(await page.locator("#about").innerText(), /Day 13, 8:30 AM/);
    assert.match(await page.locator("#standouts").innerText(), /10 simulated towns/);
    assert.equal(await page.locator("#residents article").count(), 6);
    assert.equal(await page.locator("#relationships details").count(), 15);
    assert.match(await page.locator("#residents").innerText(), /joining <img src=x/);
    assert.equal(await page.evaluate(() => window.qaInjected), undefined);
    assert.equal(await page.locator("#encounters .badge").first().innerText(), "Staged");
    await fits(page);
    await page.screenshot({
      path: path.join(screenshots, width + "-observatory.png"),
      fullPage: true,
    });

    // Choosing a pair leaves only theirs, on the page and in the copied text.
    await page.locator("#who").selectOption("3-5");
    await compared(page);
    assert.equal(await page.locator("#relationships details").count(), 1);
    assert.match(
      await page.locator("#relationships").innerText(),
      /(?:Otto and Pip|Pip and Otto) argued/,
    );
    // Others are named only where they came to a gathering of this pair.
    assert.doesNotMatch(
      (await page.locator("#sections").innerText()).replace(/There: .*/g, ""),
      /Mara|Finn|Juniper|Bea/,
    );
    await page.evaluate(() => {
      window.qaCopies = [];
      navigator.clipboard.writeText = async (text) => void window.qaCopies.push(text);
    });
    await page.locator("#copy").click();
    await page.waitForFunction(() => window.qaCopies.length);
    const copy = await page.evaluate(() => window.qaCopies[0]);
    assert.match(copy, /^# Evermere report: Otto and Pip/);
    assert.match(copy, /What stands out[^]*Relationships[^]*How far back/);
    assert.match(await page.locator("#copied").innerText(), /^Copied [\d,]+ characters/);
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(Error("refused"));
    });
    await page.locator("#copy").click();
    await page.locator("#manualText").waitFor({ state: "visible" });
    assert.equal(await page.locator("#manualText").inputValue(), copy);
    await fits(page);
    await page.screenshot({ path: path.join(screenshots, width + "-observatory-pair.png") });
    await checkSimulated(page, width, copy);

    // Reading never saved, advanced or reset anything.
    assert.equal(await saved(), town);
    await save("{broken");
    await read();
    assert.match(await page.locator("#status").innerText(), /could not be read/);
    assert(await page.locator("#report").isHidden());
    assert.equal(await page.locator("#sections").innerText(), "");
    assert.equal(await page.locator("#manualText").inputValue(), "");
    assert.equal(await saved(), "{broken");
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 1);
    assert.deepEqual(apiCalls, []);
    assert.deepEqual(errors, []);
    console.log(width + "x" + height + ": private page, sandbox only, passed.");
  } finally {
    await context.close();
  }
}
// Trends with a simulated town, which needs no live data.
// Column names stay while a list scrolls down its box, and row names while it swipes
// sideways. Returns how far the box moved, so that a check cannot pass by not moving.
async function pinned(page, name) {
  const box = page.locator('.scroller[aria-label="' + name + '"]');
  const [down, across, top, corner, row, edge] = await box.evaluate((node) => {
    for (let n = node.closest("details"); n; n = n.parentElement.closest("details")) n.open = true;
    node.scrollTop = node.scrollLeft = 300;
    const frame = node.getBoundingClientRect(),
      head = node.querySelector("thead th").getBoundingClientRect(),
      first = node.querySelector("tbody th").getBoundingClientRect();
    const seen = [node.scrollTop, node.scrollLeft, head.top - frame.top];
    seen.push(head.left - frame.left, first.left - frame.left);
    seen.push(getComputedStyle(node.querySelector("tbody th")).boxShadow);
    node.scrollTop = node.scrollLeft = 0;
    return seen;
  });
  if (down) assert(Math.abs(top) < 2, name + " keeps its column names");
  assert(Math.abs(corner) < 2 && Math.abs(row) < 2, name + " keeps its row names");
  // A wide table can scroll sideways on a computer too, so the names always have an edge.
  assert.notEqual(edge, "none", name + " marks where the row names end");
  return { down, across };
}
async function checkSimulated(page, width, sandboxCopy) {
  const trends = page.locator("#trends"),
    status = page.locator("#status"),
    read = () => page.getByRole("button", { name: "Read town" }).click();
  assert.doesNotMatch(sandboxCopy, /## Trends/);
  await page.locator("#who").selectOption("");
  await page.getByLabel("Simulated town").check();
  assert(await page.locator("#report").isHidden());
  await page.locator("#length").fill("500");
  await read();
  assert.match(await status.innerText(), /from 1 to 240 town days/);
  await page.locator("#length").fill("16");
  await page.locator("#seed").fill("0");
  await read();
  assert.match(await status.innerText(), /Choose a seed/);
  await page.locator("#seed").fill("7");
  await read();
  await compared(page);
  assert.match(await page.locator("#about").innerText(), /Simulated town, seed 7/);
  assert.match(
    await page.locator("#coverage").innerText(),
    /activities and bonds\s+768 half-hours, all that it lived/,
  );
  assert.match(await trends.innerText(), /Day 11 to Day 17: .* None missing/);
  // Everything starts open on a wide screen. A phone opens moods first.
  const groups = trends.locator("details.group");
  assert.deepEqual(
    await groups.evaluateAll((list) => list.map((node) => node.open)),
    width > 780 ? [true, true, true, true] : [true, false, false, false],
  );
  await groups.evaluateAll((list) => list.forEach((node) => (node.open = true)));
  assert.equal(await trends.locator(".chart").count(), 6 + 15 + 8);
  assert.equal(await trends.locator(".missing").count(), 0);
  await fits(page);
  const activities = await pinned(page, "Share of recorded time by activity"),
    places = await pinned(page, "Share of recorded time by place");
  assert(activities.down > 0);
  if (width < 780) assert(activities.across > 0 && places.across > 0);
  // Pointing at a chart reads out one day, and the table has the same numbers.
  const chart = trends.locator(".chart").first(),
    plot = chart.locator("svg"),
    box = await (await plot.scrollIntoViewIfNeeded(), plot.boundingBox());
  assert.match(await plot.getAttribute("aria-label"), /^Mara, average mood \d+, energy \d+$/);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  const said = await chart.locator(".reading").innerText();
  assert.match(said, /^Day 14: mood \d+ \(\d+ to \d+\), energy \d+$/);
  await page.mouse.move(0, 0);
  assert.match(await chart.locator(".reading").innerText(), /^average mood/);
  await trends.getByText("Average mood (lowest to highest) and energy by day as a table").click();
  const row = trends.locator("tr", { has: page.getByRole("rowheader", { name: "Day 14" }) });
  const cells = await row.first().locator("td").allTextContents();
  assert.deepEqual(cells.slice(0, 2), [/mood (.+),/.exec(said)[1], /energy (\d+)/.exec(said)[1]]);
  await trends.screenshot({ path: path.join(screenshots, width + "-observatory-trends.png") });

  // Comparing, choosing days and choosing a neighbor all follow through to the copy.
  await page.locator("#against").selectOption("before");
  assert.match(await trends.innerText(), /Compared with Day 4 to Day 10/);
  // What was opened stays open when the days change.
  assert.equal(await groups.evaluateAll((list) => list.every((node) => node.open)), true);
  assert((await pinned(page, "Share of time by activity")).down > 0);
  await page.locator("#period").selectOption("pick");
  assert.equal(await page.locator("#from").inputValue(), "11");
  await page.locator("#from").fill("15");
  await page.locator("#to").fill("12");
  await page.locator("#to").blur();
  assert.match(await page.locator("#trendStatus").innerText(), /first one not after the last/);
  assert.equal(await page.locator("#trendBody").innerText(), "");
  await page.locator("#from").fill("9");
  await page.locator("#from").blur();
  await page.locator("#who").selectOption("3");
  await compared(page);
  const shown = await trends.innerText();
  assert.match(shown, /Day 9 to Day 12: 192 half-hours recorded/);
  assert.match(shown, /Compared with Day 5 to Day 8/);
  assert.equal(await trends.locator(".chart").count(), 1 + 5 + 8);
  await fits(page);
  await trends.screenshot({ path: path.join(screenshots, width + "-observatory-compare.png") });
  await page.evaluate(() => {
    window.qaCopies = [];
    navigator.clipboard.writeText = async (text) => void window.qaCopies.push(text);
  });
  await page.locator("#copy").click();
  await page.waitForFunction(() => window.qaCopies.length);
  assert.match(
    await page.evaluate(() => window.qaCopies[0]),
    /^# Evermere report: Otto[^]*## Trends: Day 9 to Day 12[^]*compared with Day 5 to Day 8[^]*## Residents now/,
  );
  await page.locator("#period").selectOption("all");
  await page.locator("#against").selectOption("");
  assert.match(await trends.innerText(), /Day 1 to Day 17: 768 half-hours/);
  await page.locator("#who").selectOption("");
  await page.getByLabel("Sandbox in this browser").check();
  assert(await page.locator("#report").isHidden());
  assert.equal(await page.locator("#sections").innerText(), "");
}
// The live half of the private page, with made-up replies on localhost only.
async function checkLiveObservatory(browser, base) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } }),
    page = await context.newPage(),
    calls = [],
    errors = [];
  page.setDefaultTimeout(6500);
  page.on("pageerror", (error) => errors.push(error.message));
  const good = "qa-inspection-key-of-32-characters",
    snapshot = {
      access: "read-only",
      revision: 41,
      observedAt: Date.UTC(2026, 11, 31, 18),
      clockAsOf: Date.UTC(2026, 11, 31, 15),
      town: observedTown(),
    };
  // Recording that began on this town's second day and missed two half-hours.
  const end = (tick) => ({ world: 1, tick, at: snapshot.clockAsOf, rules: "fixture" });
  const history = (last) => ({
    world: 1,
    from: 59,
    kept: last - 60 - 1,
    limit: 17280,
    first: end(60),
    last: end(last),
  });
  snapshot.history = history(snapshot.town.tick);
  // The lines themselves, in small pages: a town before a reset, then this one with
  // one day and three half-hours missing and new rules on its last day.
  const R = require("../public/report"),
    History = require("../public/history"),
    PAGE = 150;
  const made = (world, days) =>
    R.withRandom(R.seeded(4), () => {
      const town = globalThis.Town.fresh();
      return Array.from({ length: days * 48 }, (_, i) => {
        globalThis.Town.tick(town);
        return JSON.parse(History.write(town, world, snapshot.clockAsOf + i * 300000));
      });
    });
  const lines = [
    ...made(0, 3),
    ...made(1, 12).filter(
      ({ tick }) => !(tick >= 384 && tick < 432) && !(tick >= 450 && tick < 453),
    ),
  ];
  for (const line of lines.slice(-20)) line.rules = "newer";
  const pageOf = (n) => {
    const found = lines.slice(-(n + 1) * PAGE, n ? -n * PAGE : undefined);
    return { access: "read-only", page: n, more: found.length === PAGE, lines: found };
  };
  let hold = null,
    holdPages = null,
    pagesFail = 0,
    failFrom = 0,
    revoked = false;
  try {
    await page.route("**/deployment-mode.js", (r) =>
      r.fulfill({
        contentType: "application/javascript",
        body: 'globalThis.EVERMERE_LIVE=true;globalThis.EVERMERE_SANDBOX_SCOPE="production-sandbox";',
      }),
    );
    await page.route("**/api/**", async (r) => {
      const request = r.request(),
        accepted = !revoked && request.headers().authorization === "Bearer " + good;
      calls.push({ method: request.method(), url: request.url() });
      const part = new URL(request.url()).searchParams.get("history");
      if (hold) await hold;
      if (holdPages && part !== "summary") await holdPages;
      // The page may have given up on a held reply.
      await r
        .fulfill(
          !accepted || (pagesFail === 401 && part !== "summary")
            ? { status: 401, json: { error: "A town inspection key is required." } }
            : part === "summary"
              ? { json: snapshot }
              : pagesFail && Number(part) >= failFrom
                ? { status: pagesFail, json: { error: "Not now." } }
                : { json: pageOf(Number(part)) },
        )
        .catch(() => {});
    });
    await page.addInitScript(() => {
      window.qaOffered = [];
      navigator.credentials.store = async ({ id, password }) =>
        void window.qaOffered.push([id, password]);
      window.qaKeysRead = [];
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (name) {
        window.qaKeysRead.push(name);
        return get.call(this, name);
      };
    });
    await page.goto(new URL("dev.html", base).href);
    await page.evaluate(() => sessionStorage.setItem("evermere.cloud.key", "owner-fixture"));
    await page.reload();
    const read = () => page.getByRole("button", { name: "Read town" }).click();
    const stored = () =>
      page.evaluate(() =>
        Object.entries(sessionStorage).filter(([k]) => k !== "evermere.cloud.key"),
      );
    const empty = async () => {
      assert(await page.locator("#report").isHidden());
      assert.equal(await page.locator("#sections").textContent(), "");
    };
    const enter = async (key) => {
      await page.locator("#key").fill(key);
      await read();
    };
    // Nothing loads until it is asked for, and a short key is never sent.
    assert(await page.locator("#key").isVisible());
    await enter("owner-fixture");
    assert.match(await page.locator("#status").innerText(), /at least 32 characters/);
    assert.deepEqual(calls, []);
    await enter("a-wrong-key-that-is-long-enough-to-send");
    await page.waitForFunction(() =>
      /not accepted/.test(document.querySelector("#status").innerText),
    );
    assert.deepEqual(await stored(), []);
    await empty();
    // A browser may save the key, but only one that worked and under its own name.
    const offered = () => page.evaluate(() => window.qaOffered);
    assert.deepEqual(await offered(), []);
    const fields = await page
      .locator("#keyEntry input")
      .evaluateAll((list) => list.map((node) => [node.autocomplete, node.value]));
    assert.deepEqual(fields, [
      ["username", "Evermere Observatory"],
      ["current-password", ""],
    ]);

    await enter(good);
    await compared(page);
    assert.deepEqual(await offered(), [["Evermere Observatory", good]]);
    // Reading again with the key this tab already has does not ask again.
    await read();
    await compared(page);
    assert.equal((await offered()).length, 1);
    const about = await page.locator("#about").innerText();
    for (const words of [
      /Live town, as last saved/,
      /Clock counted up to/,
      /Read at/,
      /Revision\s+41/,
    ])
      assert.match(about, words);
    assert.match(about, /older versions of the town’s rules/);
    assert.deepEqual(await stored(), [["evermere.inspection.key", good]]);
    assert.match(await page.locator("#status").innerText(), /^Showing Day 13/);
    assert(await page.locator("#key").isHidden());
    assert.equal(await page.locator("#key").inputValue(), "");
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    await page.screenshot({ path: path.join(screenshots, "live-observatory-fixture.png") });
    const coverage = page.locator("#coverage");
    assert.match(
      await coverage.innerText(),
      /Moods, energy, places, activities and bonds\s+\d+ half-hours, back to Day 2, .* 2 half-hours missing/,
    );
    assert.doesNotMatch(about, /not working/);
    await coverage.screenshot({ path: path.join(screenshots, "live-observatory-history.png") });

    // Trends reads only as far back as the chosen days need, and each page once.
    const trends = page.locator("#trends"),
      parts = () => calls.map((call) => new URL(call.url).searchParams.get("history")),
      settled = (words) =>
        page.waitForFunction(
          (source) =>
            !document.querySelector("#trendStatus").textContent &&
            RegExp(source).test(document.querySelector("#trendBody").textContent),
          words.source,
        );
    await settled(/Day 7 to Day 13: /);
    const first = parts().lastIndexOf("summary");
    assert.deepEqual(parts().slice(first), ["summary", "0", "1"]);
    const seen = await trends.innerText();
    assert.match(seen, /51 half-hours missing in these days/);
    assert.match(seen, /Missing: 48 half-hours from Day 9, 12:00 AM; 3 half-hours from Day 10/);
    assert.match(seen, /rules changed at Day 1[23]/);
    assert.match(seen, /In real time, /);
    assert(await page.locator("#townChoice").isHidden());
    assert((await trends.locator(".chart .missing").count()) >= 29);
    assert((await trends.locator(".chart .rules").count()) >= 29);
    // Days recorded in part are left open on lines, and say so when read.
    const mara = trends.locator(".chart").first(),
      across = await (await mara.scrollIntoViewIfNeeded(), mara.locator("svg").boundingBox());
    assert.equal(await mara.locator(".open").count(), 4);
    await page.mouse.move(across.x + across.width * 0.99, across.y + 20);
    assert.match(await mara.locator(".reading").innerText(), /^Day 13 \(in part\): mood /);
    await page.mouse.move(0, 0);
    await trends.screenshot({ path: path.join(screenshots, "live-observatory-trends.png") });
    // One day alone still shows its range and averages.
    await page.locator("#period").selectOption("pick");
    await page.locator("#from").fill("8");
    await page.locator("#to").fill("8");
    await page.locator("#to").blur();
    await settled(/Day 8: 48 half-hours recorded/);
    assert.equal(await mara.locator(".dot").count(), 2);
    assert((await mara.locator(".band").evaluate((node) => node.getBBox().width)) > 1);
    await trends
      .locator(".group")
      .first()
      .screenshot({ path: path.join(screenshots, "live-observatory-day.png") });
    await page.locator("#period").selectOption("all");
    await settled(/Day 1 to Day 13: /);
    assert.deepEqual(parts().slice(first), ["summary", "0", "1", "2", "3", "4"]);
    await page.locator("#which").selectOption("0");
    await settled(/Day 1 to Day 4: 144 half-hours recorded/);
    assert.match(await trends.innerText(), /Before a reset or import/);
    await page.locator("#which").selectOption("1");
    await page.locator("#period").selectOption("7");
    await settled(/Day 7 to Day 13: /);
    assert.equal(parts().length, first + 6);

    // Trouble with the history leaves the rest of the report in place.
    pagesFail = 503;
    await read();
    await compared(page);
    await page.waitForFunction(() =>
      /could not be read this time/.test(document.querySelector("#trendStatus").textContent),
    );
    assert.match(await page.locator("#about").innerText(), /Live town/);
    // Older pages that fail are told on the page and in the copy, until days are
    // chosen that do not need them.
    const copied = async () => {
      await page.evaluate(() => {
        window.qaCopies = [];
        navigator.clipboard.writeText = async (text) => void window.qaCopies.push(text);
      });
      await page.locator("#copy").click();
      await page.waitForFunction(() => window.qaCopies.length);
      return page.evaluate(() => window.qaCopies[0]);
    };
    failFrom = 1;
    await read();
    await compared(page);
    await page.waitForFunction(() =>
      /Older days could not be read/.test(document.querySelector("#trendStatus").textContent),
    );
    assert.match(await copied(), /## Trends: .*\n- Older days could not be read this time/);
    await page.locator("#period").selectOption("pick");
    await page.locator("#from").fill("12");
    await page.locator("#to").fill("13");
    await page.locator("#to").blur();
    await settled(/Day 12 to Day 13: /);
    assert.doesNotMatch(await copied(), /could not be read/);
    pagesFail = failFrom = 0;
    await page.locator("#period").selectOption("7");

    // Just after a reset nothing is recorded, so an earlier town is never shown as
    // this one, and it says so when it is chosen.
    snapshot.history.world = 2;
    await read();
    await compared(page);
    await page.waitForFunction(() =>
      /Nothing has been recorded since the latest reset/.test(
        document.querySelector("#trendStatus").textContent,
      ),
    );
    assert.equal(await page.locator("#trendBody").innerText(), "");
    assert.match(await copied(), /## Trends\n- No trends were on the page/);
    const towns = () => page.locator("#which option").allTextContents();
    assert.match((await towns()).join("|"), /^This town: nothing yet\|Before a reset .*Day 13/);
    await page.locator("#which").selectOption("1");
    await settled(/Day 7 to Day 13: /);
    assert.match(await page.locator("#trendBody .warning").innerText(), /from another town/);
    assert.match(await copied(), /## Trends: Day 7 to Day 13\n- These days are from another town/);
    // Reading again, or coming from a simulated town, starts with this one.
    await read();
    await compared(page);
    await page.waitForFunction(() => document.querySelector("#which").value === "2");
    await page.getByLabel("Simulated town").check();
    await page.locator("#length").fill("2");
    await read();
    await compared(page);
    assert.equal(await page.locator("#which").inputValue(), "0");
    await page.getByLabel("Live town").check();
    snapshot.history.world = 1;
    await read();
    await compared(page);
    await settled(/Day 7 to Day 13: /);
    assert.equal(await page.locator("#trendBody .warning").count(), 0);
    // A town whose latest half-hours never reached its history says so at the top.
    snapshot.history = history(snapshot.town.tick - 3);
    await read();
    await compared(page);
    assert.match(
      await page.locator("#about .warning").innerText(),
      /Recording is not working.* latest 3 half-hours did not reach its history/,
    );
    await page.screenshot({ path: path.join(screenshots, "live-observatory-behind.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#about .warning").scrollIntoViewIfNeeded();
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "The private page must not scroll sideways on a phone",
    );
    await page.screenshot({ path: path.join(screenshots, "live-observatory-behind-phone.png") });
    await coverage.screenshot({
      path: path.join(screenshots, "live-observatory-history-phone.png"),
    });
    await page.setViewportSize({ width: 1360, height: 900 });
    snapshot.history = history(snapshot.town.tick);

    // A late reply must not bring back a source that is no longer chosen.
    let release;
    const holdReplies = () => (hold = new Promise((resolve) => (release = resolve)));
    const settle = async () => {
      release();
      hold = null;
      await page.waitForTimeout(150);
    };
    holdReplies();
    await read();
    await empty();
    await page.getByLabel("Sandbox in this browser").check();
    await settle();
    await empty();
    assert(await page.locator("#liveKey").isHidden());

    // The same while its history is still arriving.
    await page.getByLabel("Live town").check();
    let releasePages;
    holdPages = new Promise((resolve) => (releasePages = resolve));
    await read();
    await compared(page);
    assert.match(await trends.innerText(), /Reading the recorded history/);
    await page.getByLabel("Sandbox in this browser").check();
    releasePages();
    holdPages = null;
    await page.waitForTimeout(150);
    await empty();

    // A key that stops working between the town and its history clears both.
    await page.getByLabel("Live town").check();
    pagesFail = 401;
    await read();
    await page.waitForFunction(() =>
      /not accepted/.test(document.querySelector("#status").innerText),
    );
    pagesFail = 0;
    await empty();
    assert.deepEqual(await stored(), []);
    await enter(good);
    await compared(page);

    // Forgetting the key clears the town, and a late reply must not restore either.
    await page.getByLabel("Live town").check();
    await read();
    await compared(page);
    holdReplies();
    await read();
    await page.locator("#forget").click();
    await settle();
    await empty();
    assert.deepEqual(await stored(), []);
    assert(await page.locator("#key").isVisible());

    // A key that stops working clears the town that it had opened.
    // Its history has to arrive first, or the key is refused before it is used again.
    await enter(good);
    await compared(page);
    await settled(/Day 7 to Day 13: /);
    revoked = true;
    await read();
    await page.waitForFunction(() =>
      /not accepted/.test(document.querySelector("#status").innerText),
    );
    await empty();
    assert.deepEqual(await stored(), []);

    assert(calls.length >= 6);
    for (const call of calls) {
      assert.equal(call.method, "GET");
      assert.equal(new URL(call.url).pathname, "/api/inspect-town");
      assert.match(new URL(call.url).search, /^\?history=(?:summary|[0-6])$/);
    }
    assert(!(await page.evaluate(() => window.qaKeysRead)).includes("evermere.cloud.key"));
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.deepEqual(errors, []);
    console.log("Private page with made-up live replies passed.");
  } finally {
    await context.close();
  }
}
// The map selects and explains. It must never move the page or open a section.
async function checkMap(browser, base, width, height, reducedMotion) {
  const phone = width < 781;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion,
  });
  const page = await context.newPage(),
    errors = [],
    apiCalls = [];
  page.setDefaultTimeout(6500);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) apiCalls.push(request.url());
  });
  try {
    await page.goto(base);
    await page.waitForFunction(
      () =>
        document.querySelector("#cloudGate").hidden &&
        / of 6 moving/.test(document.querySelector("#devInspector").textContent),
    );
    const at = (id) =>
      page.evaluate((id) => {
        const p = positions[id],
          r = document.querySelector("#map").getBoundingClientRect();
        return { x: r.left + (p.x * r.width) / 1000, y: r.top + ((p.y - 17) * r.height) / 660 };
      }, id);
    const press = async ({ x, y }) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    // Let the map finish docking, which takes longer on a busy machine, then draw twice.
    const settle = () =>
      page.evaluate(async () => {
        await Promise.allSettled(
          document
            .querySelector(".map-scene")
            .getAnimations()
            .map((a) => a.finished),
        );
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
    // Everything a map interaction must leave alone.
    const place = () =>
      page.evaluate(() => [
        scrollY,
        document.querySelector("#residentsBody").scrollTop,
        document.querySelector("#newsStories").scrollTop,
        document.body.dataset.mobileView,
        document.body.classList.contains("desktop-map-docked"),
        document.activeElement === document.body,
      ]);
    const tip = page.locator("#mapTip");
    const contained = async (label) => {
      const [box, limit] = await page.evaluate(() => {
        const rect = (el) => {
          const { left, top, right, bottom } = el.getBoundingClientRect();
          return { left, top, right, bottom };
        };
        const nav = document.querySelector(".mobile-nav").getBoundingClientRect();
        return [
          rect(document.querySelector("#mapTip")),
          { ...rect(document.querySelector("#map")), screen: nav.height ? nav.top : innerHeight },
        ];
      });
      assert(
        box.right - box.left > 50 &&
          box.left >= limit.left - 1 &&
          box.right <= limit.right + 1 &&
          box.top >= Math.max(0, limit.top) - 1 &&
          box.bottom <= Math.min(limit.screen, limit.bottom) + 1,
        label + " tip left the map: " + JSON.stringify([box, limit]),
      );
    };
    // Paused neighbors stand still at the outermost places on the map.
    await page.evaluate(() => {
      action("pause", { paused: true });
      ["home0", "home1", "home2", "river", "inn", "home5"].forEach((loc, person) =>
        action("move", { person, loc }),
      );
    });
    await settle();
    const sweep = async (label) => {
      const before = await place();
      for (let id = 0; id < 6; id++) {
        await press(await at(id));
        await settle();
        const name = await page
          .locator("#residentButton" + id + " b")
          .evaluate((el) => el.firstChild.data);
        assert.equal(await page.locator("#followedName").textContent(), name, label);
        const exploring = await page.evaluate(
          (id) =>
            "Exploring " +
            Town.LOC[s.people[id].loc].name +
            (Town.hasUmbrella(s, id) ? " under an umbrella" : ""),
          id,
        );
        assert.deepEqual((await tip.innerText()).split("\n"), [name, exploring], label);
        await contained(label + " " + name);
        assert.deepEqual(await place(), before, label + ": selecting " + name + " moved the page");
      }
      // Open ground dismisses the tip and moves nothing.
      const river = await page.evaluate(() => {
        const r = document.querySelector("#map").getBoundingClientRect();
        return { x: r.left + r.width * 0.72, y: r.top + r.height * 0.82 };
      });
      await press(river);
      await settle();
      assert(await tip.isHidden(), label + ": tapping open ground closes the tip");
      assert.deepEqual(await place(), before);
    };
    await sweep("full map");
    // Umbrellas reach higher than heads, also at the top of the map.
    await page.evaluate(() => (s.weather = "Rain"));
    await settle();
    const umbrellas = await page.evaluate(() => displayPos.filter((p) => p.umbrella).length);
    assert(umbrellas > 0 && umbrellas < 6, "Some carry an umbrella: " + umbrellas);
    await sweep("rain");
    await page.evaluate(() => (s.weather = "Clear"));
    await settle();
    assert(await page.locator("#profile").isHidden(), "Following does not open a profile");
    if (phone) {
      // Partly scrolled away: stay inside what is still on screen.
      await page.evaluate(() =>
        scrollTo(0, document.querySelector("#map").getBoundingClientRect().top + scrollY + 30),
      );
      await settle();
      const scrolled = await place();
      await press(await at(1));
      await settle();
      await contained("scrolled map");
      assert.deepEqual(await place(), scrolled);
      // The same neighbor closes the tip, and so does the page around the map.
      await page.waitForFunction(() => !ring);
      await press(await at(1));
      await settle();
      assert(await tip.isHidden());
      assert(await page.evaluate(() => !ring), "Closing a tip does not repeat the ring");
      await press(await at(1));
      await settle();
      assert(await tip.isVisible());
      await page.locator("#aroundHeading").tap({ position: { x: 4, y: 4 } });
      await settle();
      assert(await tip.isHidden());
      assert.equal(await page.locator("#followedName").textContent(), "Finn");
      // The golden ring is brief, and holds still when motion is reduced.
      const ringPixels = () =>
        page.evaluate(() => {
          const p = positions[3];
          return ctx
            .getImageData(p.x - 60, p.y - 75, 120, 130)
            .data.reduce((sum, v, i) => (sum * 31 + v + i) >>> 0, 7);
        });
      await page.waitForFunction(() => !ring);
      await page.evaluate(() => scrollTo(0, 0));
      await press(await at(3));
      await settle();
      assert(await page.evaluate(() => ring?.person === 3), "A tap shows the ring");
      await page.screenshot({
        path: path.join(screenshots, width + "-" + reducedMotion + "-ring.png"),
      });
      if (reducedMotion === "reduce") {
        // The town is paused, so only a moving ring could change these pixels.
        await press(await at(3));
        await settle();
        const still = await ringPixels();
        await page.waitForTimeout(250);
        assert(await page.evaluate(() => !!ring));
        assert.equal(await ringPixels(), still, "Reduced motion keeps the ring still");
      }
      await page.waitForFunction(() => !ring, null, { timeout: 2500 });
      for (const view of ["events", "news"]) {
        await page.locator('[data-mobile-tab="' + view + '"]').tap();
        await page.evaluate(() => scrollTo(0, 120));
        await settle();
        await page.evaluate(() => document.activeElement.blur());
        await sweep(view + " mini map");
      }
      // Switching an open profile near the end of the list used to scroll far away.
      await page.locator('[data-mobile-tab="residents"]').tap();
      await page.locator("#residentButton3").tap();
      await page.evaluate(() => {
        scrollBy(0, 250);
        document.activeElement.blur();
      });
      await settle();
      await sweep("open profile");
      await press(await at(0));
      await page.waitForTimeout(150);
      assert(
        await page.locator("#residentSlot0 #profile").isVisible(),
        "An open profile follows the selected neighbor",
      );
      await page.screenshot({
        path: path.join(screenshots, width + "-" + reducedMotion + "-map-tip.png"),
      });
    } else {
      const cursor = () => page.locator("#map").evaluate((el) => getComputedStyle(el).cursor);
      const finn = await at(1);
      await page.mouse.move(finn.x, finn.y);
      await settle();
      assert.equal(await cursor(), "pointer");
      assert(await tip.isVisible());
      await contained("hover");
      assert(await tip.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await page.screenshot({ path: path.join(screenshots, width + "-map-tip.png") });
      await page.keyboard.press("Escape");
      assert(await tip.isHidden(), "Escape dismisses a hovered tip");
      await page.mouse.move(finn.x + 90, finn.y);
      await settle();
      assert.equal(await cursor(), "default");
      await page.mouse.move(finn.x, finn.y);
      await settle();
      assert(await tip.isVisible());
      await page.mouse.move(4, 4);
      await settle();
      assert(await tip.isHidden());
      assert.equal(await page.locator("#map").getAttribute("title"), null);
      // The miniature follows the same rules, with and without an open profile.
      await page.evaluate(() =>
        scrollTo(
          0,
          document.querySelector("#mapSlot").getBoundingClientRect().top +
            scrollY +
            innerHeight * 0.45,
        ),
      );
      await page.waitForFunction(() => document.body.classList.contains("desktop-map-docked"));
      await settle();
      await sweep("mini map");
      await page.locator("#residentButton3").evaluate((el) => el.click());
      await page.evaluate(() => {
        document.querySelector("#residentsBody").scrollTop = 60;
        document.activeElement.blur();
      });
      await settle();
      await sweep("open profile");
      assert(
        await page.locator("#residentSlot5 #profile").isVisible(),
        "An open profile follows the selected neighbor",
      );
      await page.locator("#followedName").click();
      await page.waitForFunction(() => document.activeElement.id === "residentButton5");
      await page.locator("#dockPost").click();
      await settle();
      await page.evaluate(() => document.activeElement.blur());
      await sweep("Evermere Post map");
      await page.locator("#followedName").click();
      await page.waitForFunction(
        () =>
          !document.body.classList.contains("reading-post") &&
          document.activeElement.id === "residentButton5",
      );
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForFunction(() => !document.body.classList.contains("desktop-map-docked"));
      await settle();
    }
    // Pairs at one place: the bubbles stay clear of each other, and each points at its pair.
    const pairs = async (tab, count) => {
      const label = tab + " map";
      await page.evaluate((count) => {
        action("reset", { confirm: true });
        action("stageEncounter", { kind: "dispute", first: 0, second: 1, loc: "inn" });
        const first = s.social.at(-1);
        const all = [
          first,
          { ...first, id: first.id + 1, kind: "moment", ids: [3, 4] },
          { ...first, id: first.id + 2, kind: "repair", ids: [2, 5] },
        ];
        s.social = all.slice(0, count);
        // Nobody else may start talking there.
        s.chats = [];
        const there = s.social.flatMap((e) => e.ids);
        s.people.forEach((a, i) => (a.loc = there.includes(i) ? "inn" : "river"));
        // Start them there, because a walk across town can take longer than the wait below.
        positions = TownMotion.create(s.people, Town.LOC);
        cues.clear();
        cues.observe(s, s.tick - 1, first.id - 1);
      }, count);
      // Staging an encounter returns to Town, so choose the view again.
      if (phone) await page.locator('[data-mobile-tab="' + tab + '"]').tap();
      await page.waitForFunction((count) => talking.length === count, count, { timeout: 25000 });
      await settle();
      const seen = await page.evaluate(() => {
        const map = document.querySelector("#map").getBoundingClientRect();
        return talking.map((e) => {
          const cue = document.querySelector("#cue-" + e.id),
            { left, right } = cue.getBoundingClientRect(),
            // A border, then the tail: a square of 11 pixels, turned so that a corner is the tip.
            style = getComputedStyle(cue, "::after"),
            turned = new DOMMatrix(style.transform).transformPoint({ x: 5.5, y: 5.5 }),
            tail = left + 2 + parseFloat(style.left) + 5.5 + turned.x,
            [a, b] = e.ids.map((i) => positions[i].x);
          return { left, right, tail, pair: map.left + ((a + b) / 2000) * map.width };
        });
      });
      seen.sort((a, b) => a.left - b.left);
      for (const [k, { left }] of seen.entries())
        assert(!k || seen[k - 1].right <= left + 0.5, label + ": overlap " + JSON.stringify(seen));
      for (const { tail, pair } of seen)
        assert(Math.abs(tail - pair) < 4, label + ": a tail is off " + JSON.stringify(seen));
      await page.screenshot({
        path: path.join(
          screenshots,
          [width, label.replace(" ", "-"), count, "pairs.png"].join("-"),
        ),
      });
      await page.evaluate(() => cues.clear());
      await settle();
    };
    for (const tab of phone ? ["town", "residents"] : ["town"])
      for (const count of [2, 3]) await pairs(tab, count);
    if (phone) await page.locator('[data-mobile-tab="town"]').tap();
    // One real encounter, described the same way everywhere until it ends.
    const encounter = await page.evaluate(() => {
      // Taps pick the nearest neighbor, so keep the garden to this pair.
      do {
        action("reset", { confirm: true });
        action("stageEncounter", { kind: "repair", first: 0, second: 2, loc: "garden" });
      } while (s.people.some((a, i) => i !== 0 && i !== 2 && a.loc === "garden"));
      scrollTo(0, 0);
      selected = 0;
      openResident = 0;
      refresh();
      return s.social.at(-1).id;
    });
    // Another pair may start talking first, so wait for this one's own bubble.
    const cue = page.locator("#cue-" + encounter);
    await cue.waitFor({ state: "visible", timeout: 25000 });
    const wording = () =>
      page.evaluate(() =>
        ["residentActivity0", "currentActivity", "followedActivity", "residentActivity2"].map(
          (id) => document.getElementById(id).textContent,
        ),
      );
    assert.deepEqual(await wording(), [
      "Apologizing to Juniper",
      "Apologizing to Juniper",
      " · Sunpatch Garden · Apologizing to Juniper",
      "Listening to Mara’s apology",
    ]);
    assert.equal(await cue.getAttribute("title"), null);
    assert.equal(
      await cue.getAttribute("aria-label"),
      "Apology: Mara and Juniper, Sunpatch Garden",
    );
    await page.evaluate(() => document.activeElement.blur());
    const before = await place(),
      spot = await cue.boundingBox(),
      center = { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2 };
    if (!phone) {
      await page.mouse.move(center.x, center.y);
      await settle();
      assert.equal(await tip.innerText(), "Mara & Juniper\nMara is apologizing\nSunpatch Garden");
      await contained("bubble hover");
    }
    await press(center);
    await settle();
    assert.equal(
      await tip.innerText(),
      "Mara & Juniper\nMara is apologizing\nSunpatch Garden\nRead in Around Evermere",
    );
    await contained("bubble");
    assert.deepEqual(
      (await place()).slice(0, 5),
      before.slice(0, 5),
      "Opening a bubble moved the page",
    );
    if (!phone)
      assert(
        await page.locator(".exchange.chosen").isVisible(),
        "The feed beside the map points out the exchange",
      );
    await page.screenshot({
      path: path.join(screenshots, width + "-" + reducedMotion + "-bubble-tip.png"),
    });
    // From the keyboard: open, step into the tip, and return to the bubble.
    await page.keyboard.press("Escape");
    assert(await tip.isHidden());
    await cue.focus();
    await page.keyboard.press("Enter");
    assert(await page.locator("#tipRead").evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Escape");
    assert(await tip.isHidden());
    assert(await cue.evaluate((el) => el === document.activeElement));
    await press(await at(2));
    await settle();
    assert.equal(await tip.innerText(), "Juniper\nListening to Mara’s apology\nSunpatch Garden");
    await press(center);
    await settle();
    await page.locator("#tipRead").click();
    assert(
      await page
        .locator("#encounters .exchange")
        .last()
        .evaluate((el) => el === document.activeElement),
    );
    // The mouse may now rest on another pair's bubble. An opened tip would survive leaving the map.
    if (!phone) {
      await page.mouse.move(4, 4);
      await settle();
    }
    assert(await tip.isHidden());
    // Pausing retires the bubble. Ordinary life resumes in every view at once.
    await page.evaluate(() => {
      scrollTo(0, 0);
      selectResident(0);
    });
    await press(await at(0));
    await settle();
    await page.evaluate(() => action("pause", { paused: true }));
    await settle();
    assert.equal(await page.locator(".map-cue").count(), 0);
    assert.deepEqual(await wording(), [
      "Out for a visit",
      "Out for a visit",
      " · Sunpatch Garden · Out for a visit",
      "Out for a visit",
    ]);
    assert.match(await tip.innerText(), /Out for a visit/);
    if (phone) {
      // The following bar is hidden here, so a bubble that ends hands the keyboard to the current tab.
      const next = await page.evaluate(() => {
        action("pause", { paused: false });
        action("stageEncounter", { kind: "dispute", first: 0, second: 2, loc: "garden" });
        return s.social.at(-1).id;
      });
      await page.locator('[data-mobile-tab="residents"]').tap();
      const again = page.locator("#cue-" + next);
      await again.waitFor({ state: "visible", timeout: 25000 });
      await again.focus();
      await page.keyboard.press("Enter");
      assert(await page.locator("#tipRead").evaluate((el) => el === document.activeElement));
      await page.evaluate(() => action("pause", { paused: true }));
      await settle();
      assert(await tip.isHidden());
      assert(
        await page
          .locator('[data-mobile-tab="residents"]')
          .evaluate((el) => el === document.activeElement),
        "The keyboard keeps its place when a bubble ends",
      );
    }
    // Who is inside: a building lists its neighbors, and a name follows one of them.
    await page.evaluate(() => {
      action("pause", { paused: true });
      for (let person = 0; person < 6; person++)
        action("hold", { person, activity: "drinking tea", loc: "inn" });
      action("hold", { person: 0, activity: "kneading dough", loc: "bakery" });
      action("hold", { person: 1, activity: "stopping by for a warm roll", loc: "bakery" });
      selected = 5;
      refresh();
    });
    const on = (loc) =>
      page.evaluate((loc) => {
        const { x, y, size } = TownMotion.BUILDINGS[loc],
          r = document.querySelector("#map").getBoundingClientRect();
        return {
          x: r.left + (x * r.width) / 1000,
          y: r.top + ((y - 45 * size) * r.height) / 660,
        };
      }, loc);
    const lists = async (label) => {
      await page.evaluate(() => document.activeElement.blur());
      await settle();
      const before = await place();
      await press(await on("bakery"));
      await settle();
      assert.equal(
        (await tip.innerText()).replace(/\n+/g, "\n"),
        "Crumb & Clover\nInside\nMara · Kneading dough\nOut front\nFinn · Stopping by for a warm roll",
        label,
      );
      await contained(label + " bakery");
      const spare = await on("bakery");
      assert(
        await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).id === "map", spare),
        label + ": the list leaves its building free",
      );
      assert.equal(
        await page.locator("#followedName").textContent(),
        "Pip",
        label + ": looking inside follows nobody",
      );
      await page.screenshot({
        path: path.join(screenshots, width + "-" + reducedMotion + "-" + label + "-inside.png"),
      });
      const name = tip.locator('[data-neighbor="0"]');
      assert((await name.boundingBox()).height >= 27, label + ": room for a finger");
      await (phone ? name.tap() : name.click());
      await settle();
      assert.equal(await page.locator("#followedName").textContent(), "Mara", label);
      assert.deepEqual((await tip.innerText()).split("\n"), [
        "Mara",
        "Kneading dough",
        "Crumb & Clover",
      ]);
      await contained(label + " Mara inside");
      // Mara cannot be tapped through the wall, and the same tap twice puts the list away.
      await press(await on("bakery"));
      await settle();
      assert.match(await tip.innerText(), /^Crumb & Clover/);
      await press(await on("bakery"));
      await settle();
      assert(await tip.isHidden(), label);
      // Four names fit, or scroll, on the smallest map.
      await press(await on("inn"));
      await settle();
      await contained(label + " inn");
      await tip.locator('[data-neighbor="5"]').scrollIntoViewIfNeeded();
      await (phone
        ? tip.locator('[data-neighbor="5"]').tap()
        : tip.locator('[data-neighbor="5"]').click());
      await settle();
      assert.equal(await page.locator("#followedName").textContent(), "Pip", label);
      assert.deepEqual(
        (await place()).slice(0, 5),
        before.slice(0, 5),
        label + ": the page stays where it is",
      );
      // The keyboard: one stop for the buildings, then arrows, Enter and Escape.
      assert.equal(await page.locator("#mapPlaces [tabindex='0']").count(), 1);
      await page.locator("#place-inn").focus();
      await page.keyboard.press("ArrowLeft");
      assert.match(await tip.innerText(), /^Crumb & Clover/, label);
      // Tab goes on from the buildings, past names that cannot be chosen yet.
      await page.keyboard.press("Tab");
      assert(
        await page.evaluate(
          () =>
            document.activeElement !== document.body &&
            !document.activeElement.closest("#mapTip, #mapPlaces"),
        ),
        label + ": Tab leaves the buildings",
      );
      assert(await tip.isHidden());
      await page.locator("#place-inn").focus();
      await page.keyboard.press("ArrowLeft");
      // A key held down opens the list, and chooses nobody.
      for (let n = 0; n < 4; n++) await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
      assert(await name.evaluate((el) => el === document.activeElement), label);
      assert.equal(await page.locator("#followedName").textContent(), "Pip", label);
      // If that neighbor leaves, the keyboard stays with the building.
      await page.evaluate(() => action("move", { person: 0, loc: "river" }));
      await settle();
      assert.equal(await page.evaluate(() => document.activeElement.id), "place-bakery", label);
      assert.doesNotMatch(await tip.innerText(), /Mara/);
      await page.evaluate(() =>
        action("hold", { person: 0, activity: "kneading dough", loc: "bakery" }),
      );
      await settle();
      await page.keyboard.press("Escape");
      assert(await tip.isHidden());
      assert.equal(await page.evaluate(() => document.activeElement.id), "place-bakery", label);
      // With nobody there, the tip itself has the focus, so that it is read out.
      await page.locator("#place-library").focus();
      await page.keyboard.press("Enter");
      assert.match(await tip.innerText(), /Nobody is here right now/);
      assert.equal(await page.evaluate(() => document.activeElement.id), "mapTip", label);
      await page.keyboard.press("Escape");
      assert.equal(await page.evaluate(() => document.activeElement.id), "place-library", label);
      await page.evaluate(() => document.activeElement.blur());
    };
    if (phone) {
      await page.evaluate(() => scrollTo(0, 0));
      await lists("mini");
      await page.locator('[data-mobile-tab="town"]').tap();
      await page.evaluate(() => scrollTo(0, 0));
      await lists("full");
    } else {
      await page.evaluate(() => scrollTo(0, 0));
      await lists("full");
      await page.evaluate(() => scrollTo(0, 700));
      await page.waitForFunction(() => document.body.classList.contains("desktop-map-docked"));
      await lists("mini");
      await page.evaluate(() => scrollTo(0, 0));
    }
    if (width === 1360 || width === 390) {
      // A real ordinary-play apology that the old fixed order could never produce.
      const { before, roll } = sandboxes.apology,
        { tick } = before;
      await page.evaluate(
        (town) =>
          localStorage.setItem(
            "evermere.sandbox.v1:" + EVERMERE_SANDBOX_SCOPE,
            JSON.stringify({ ...town, lastReal: Date.now() }),
          ),
        before,
      );
      await page.reload();
      await page.waitForFunction(
        (tick) => document.querySelector("#cloudGate").hidden && s.tick === tick,
        tick,
      );
      const apology = await page.evaluate((n) => {
        const real = Math.random;
        try {
          Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
          action("step");
        } finally {
          Math.random = real;
        }
        return s.social.find(
          (e) => e.tick === s.tick && e.kind === "apology" && e.ids.join() === "5,0",
        );
      }, roll);
      assert(apology, "Pip naturally apologizes to Mara");
      const reverseCue = page.locator("#cue-" + apology.id);
      await reverseCue.waitFor({ state: "visible", timeout: 25000 });
      await reverseCue.click();
      await settle();
      assert.match(await tip.innerText(), /Pip & Mara\nPip is apologizing\nBellflower Square/);
      await page.screenshot({ path: path.join(screenshots, width + "-reverse-apology-tip.png") });
      await page.locator("#tipRead").click();
      const log = page.locator("#exchange-" + apology.id);
      assert(await log.isVisible());
      assert.match(await log.innerText(), /Pip apologized to Mara/);
      await log.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(screenshots, width + "-reverse-apology-feed.png") });
      if (phone) await page.locator('[data-mobile-tab="residents"]').tap();
      await page.locator("#residentButton5").evaluate((el) => el.click());
      assert.match(await page.locator("#profile").innerText(), /Pip apologized to Mara/);
      assert.match(await page.locator("#profile").innerText(), /apologizing to Mara/);
      await page
        .locator("#profile .memory-list li")
        .filter({ hasText: "Pip apologized to Mara" })
        .first()
        .scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(screenshots, width + "-reverse-apology-profile.png"),
      });
      if (phone) await page.locator('[data-mobile-tab="news"]').tap();
      else await page.locator("#dockPost").evaluate((el) => el.click());
      assert.match(await page.locator("#newsPanel").innerText(), /Pip apologized to Mara/);
      await page.screenshot({ path: path.join(screenshots, width + "-reverse-apology-news.png") });
    }
    assert.deepEqual(apiCalls, []);
    assert.deepEqual(errors, []);
    console.log(
      width +
        "x" +
        height +
        " (" +
        reducedMotion +
        " motion): map selection, tips, bubbles and activity wording passed.",
    );
  } catch (error) {
    await page.screenshot({
      path: path.join(screenshots, width + "-" + reducedMotion + "-map-failure.png"),
    });
    console.error("map", width, reducedMotion, errors.slice(0, 5));
    throw error;
  } finally {
    await context.close();
  }
}
async function checkView(browser, base, width, height, scope) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width < 781,
    reducedMotion: "reduce",
  });
  const page = await context.newPage(),
    apiCalls = [],
    errors = [];
  page.setDefaultTimeout(6500);
  try {
    const key = "evermere.sandbox.v1:" + scope,
      prior = "evermere.sandbox.v1:preview:qa-previous-phase";
    await page.addInitScript(
      ({ prior }) => {
        const get = Storage.prototype.getItem;
        window.qaLiveKeyReads = 0;
        Storage.prototype.getItem = function (name) {
          if (name === "evermere.cloud.key") window.qaLiveKeyReads++;
          return get.call(this, name);
        };
        if (!localStorage.getItem(prior)) localStorage.setItem(prior, "previous-preview");
      },
      { prior },
    );
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) apiCalls.push(request.method());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const ready = async () => {
      await page.waitForFunction(
        () =>
          document.querySelector("#cloudGate")?.hidden &&
          document.querySelector("#townTitle")?.textContent === "Evermere" &&
          !document.querySelector("#mobileMode").hidden,
      );
      await page.waitForFunction((key) => !!localStorage.getItem(key), key);
      assert.equal(await page.evaluate(() => window.qaLiveKeyReads), 0);
    };
    const scrollToSection = async (id) => {
      await page.evaluate((id) => {
        const section = document.querySelector(id).getBoundingClientRect();
        scrollTo(0, Math.max(0, section.top + scrollY - innerHeight * 0.26));
      }, id);
    };
    const dockReady = async () =>
      page.waitForFunction(
        () =>
          document.body.classList.contains("desktop-map-docked") &&
          Math.abs(document.querySelector(".mapwrap").getBoundingClientRect().y) < 2,
      );
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await ready();
    assert.equal(await page.title(), "Evermere");
    assert.equal(await page.locator(".tagline").textContent(), "The Little Town That Keeps Going");
    const icon = await page.request.get(
      await page.locator('link[rel="icon"]').evaluate((el) => el.href),
    );
    assert.equal(icon.status(), 200);
    assert.match(icon.headers()["content-type"], /image\/svg\+xml/);
    assert.equal((await state()).tick, 16);
    assert.equal((await state()).people.length, 6);
    assert.equal((await state()).news.length, 1);
    assert(await page.locator("#map").isVisible());
    assert.equal(await page.locator("#map").count(), 1);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    assert.match(
      await page.locator("#encounters").innerText(),
      /Waiting for the first conversation/,
    );
    assert.equal(
      await page.locator("#encounters button").count(),
      0,
      "Activities belong in resident cards",
    );
    if (width >= 781) {
      const fit = async () =>
        page.waitForFunction(() => {
          const map = document.querySelector("#map").getBoundingClientRect();
          const column = document.querySelector(".mapwrap").getBoundingClientRect();
          const expected = Math.min(
            column.width,
            Math.floor((Math.max(160, innerHeight - map.top - 12) * 1000) / 660),
          );
          const feed = document.querySelector("#aroundPanel").getBoundingClientRect();
          return (
            Math.abs(feed.bottom - map.bottom) < 2 &&
            scrollY === 0 &&
            map.top >= 0 &&
            map.bottom <= innerHeight - 8 &&
            Math.abs(map.width / map.height - 1000 / 660) < 0.01 &&
            Math.abs(map.width - expected) < 2
          );
        });
      await fit();
      // A wide, short window is the worst case for the initial map height.
      await page.setViewportSize({ width: 1600, height: 720 });
      await fit();
      const shortMap = await page.locator("#map").boundingBox(),
        shortWrap = await page.locator(".mapwrap").boundingBox();
      assert(
        shortMap.width < shortWrap.width - 10,
        "Wide, short displays constrain the map proportionally",
      );
      await page.screenshot({ path: path.join(screenshots, width + "-wide-short.png") });
      await page.setViewportSize({ width, height });
      await fit();
    }
    assert(await page.locator("#mobileMode").isVisible());
    await page.screenshot({ path: path.join(screenshots, width + "-town.png") });
    if (width < 781) {
      assert(await page.locator(".desktop-nav").isVisible());
      const map = page.locator("#map");
      assert.equal(
        await map.evaluate((el) => getComputedStyle(el).webkitTapHighlightColor),
        "rgba(0, 0, 0, 0)",
      );
      // Tap Finn on the rendered map, outdoors. Return to Mara for the profile checks below.
      // Start Finn there, because a slow machine could tap where he was a moment ago.
      await page.evaluate(() => {
        action("move", { person: 1, loc: "square" });
        positions = TownMotion.create(s.people, Town.LOC);
      });
      await page.waitForFunction(() => {
        const { x, y } = positions[1];
        return displayPos.some((p) => p.i === 1 && p.x === x && p.y === y);
      });
      const point = await map.evaluate((el) => {
        const p = displayPos.find((p) => p.i === 1),
          r = el.getBoundingClientRect();
        return { x: (p.x * r.width) / 1000, y: ((p.y - 17) * r.height) / 660 };
      });
      await map.tap({ position: point });
      assert.match(await page.locator("#mapHint").textContent(), /Following Finn/);
      assert.equal(
        await page.locator("body").getAttribute("data-mobile-view"),
        "town",
        "A map tap stays in Town",
      );
      assert.equal(await page.locator("#residentButton1").getAttribute("aria-expanded"), "false");
      // The name is the deliberate way to the profile.
      await page.locator("#followedName").tap();
      await page.waitForFunction(
        () => document.querySelector("#residentButton1").getAttribute("aria-expanded") === "true",
      );
      assert.equal(await page.locator("body").getAttribute("data-mobile-view"), "residents");
      await page.locator("#residentButton0").click();
      await page.locator('[data-mobile-tab="town"]').click();
      await page.locator("#quickProfile").click();
      assert(await page.locator("#profile").isVisible());
      await page.locator("#residentButton1").click();
      assert.equal(await page.locator("#residentButton1").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("#residentButton0").getAttribute("aria-expanded"), "false");
      assert.equal(await page.locator("#profile .profile-heading h4").textContent(), "Finn");
      assert.match(await page.locator("#residentButton1").innerText(), /Finn/);
      assert.match(await page.locator("#profile").innerText(), /Fisher/);
      assert(await page.locator("#map").isVisible());
      assert(!(await page.locator("#newsPanel").isVisible()));
      await page.screenshot({ path: path.join(screenshots, width + "-residents.png") });
      await page.locator('[data-mobile-tab="events"]').click();
      assert(await page.locator("#eventsPanel").isVisible());
      assert(await page.locator("#interventionBody").isVisible());
      assert(!(await page.locator("#residentsPanel").isVisible()));
      assert(!(await page.locator("#newsPanel").isVisible()));
      await page.locator('[data-mobile-tab="news"]').click();
      assert(await page.locator("#newsPanel").isVisible());
      assert(!(await page.locator("#eventsPanel").isVisible()));
      assert.equal(
        await page.locator("#newsStories").evaluate((el) => getComputedStyle(el).overflowY),
        "visible",
      );
      assert(await page.locator("#map").isVisible());
      assert.equal(
        await page.locator(".mapwrap").evaluate((el) => getComputedStyle(el).position),
        "sticky",
      );
      await page.locator('[data-mobile-tab="town"]').click();
    } else {
      // A mature resident may have the maximum retained memories. Seed only
      // this isolated browser fixture so we can test real overflow.
      await page.evaluate((key) => {
        const s = JSON.parse(localStorage.getItem(key));
        s.people[1].mem = Array.from({ length: 35 }, (_, i) => ({
          day: 1,
          text: "Fixture memory " + i + ": Finn and Bea spent time together at the river.",
        }));
        localStorage.setItem(key, JSON.stringify(s));
      }, key);
      await page.reload();
      await ready();
      const beforeLayout = await state();
      assert(!(await page.locator("#profile").isVisible()));
      assert(!(await page.locator("#newsPanel").isVisible()));
      assert(await page.locator("#unread").isVisible());
      assert.match(
        await page.locator("#postLabel").innerText(),
        /^(Breaking news · )?Evermere Post$/,
      );
      await page.locator("#postLink").click();
      assert(await page.locator("#newsPanel").isVisible());
      assert.equal(
        (await page.locator("#newsHeading").innerText()).replace(/\s+/g, " ").trim(),
        "The Evermere Post",
      );
      await page.locator("#toTown").click();
      assert(!(await page.locator("#unread").isVisible()));
      await page.locator("#toolToggle").click();
      assert(!(await page.locator(".desktop-nav").isVisible()));
      assert(!(await page.locator("#sandboxPanel").isVisible()));
      assert.equal(await page.locator("#townTitle").innerText(), "Evermere");
      assert(!(await page.locator("#mobileMode").isVisible()));
      await page.locator("#toolToggle").click();
      assert.equal(await page.locator("#townTitle").innerText(), "Evermere");
      assert(await page.locator("#mobileMode").isVisible());
      assert(await page.locator("#eventsPanel").isVisible());
      assert(await page.locator("#sandboxPanel").isVisible());
      assert(await page.locator("#interventionBody").isVisible());
      assert(await page.locator(".desktop-nav").isVisible());
      const mapBox = await page.locator(".mapwrap").boundingBox(),
        resBox = await page.locator("#residentsPanel").boundingBox(),
        eventsBox = await page.locator("#eventsPanel").boundingBox();
      const feed = await page.locator("#aroundPanel").boundingBox(),
        trad = await page.locator("#traditionsPanel").boundingBox();
      assert(feed.x >= mapBox.x + mapBox.width - 1 && Math.abs(feed.y - mapBox.y) < 3);
      assert(Math.abs(resBox.x - mapBox.x) < 2 && resBox.y >= mapBox.y + mapBox.height);
      assert(
        Math.abs(resBox.width - mapBox.width - feed.width - (feed.x - mapBox.x - mapBox.width)) < 3,
      );
      assert(
        Math.abs(trad.y - eventsBox.y) < 2 &&
          trad.y >= resBox.y + resBox.height &&
          eventsBox.x > trad.x,
      );
      const cards = await page
        .locator(".person")
        .evaluateAll((rows) => rows.map((el) => el.getBoundingClientRect().top));
      assert.equal(new Set(cards).size, 2);
      const overviewMap = await page.locator("#map").boundingBox();
      assert(overviewMap.y + overviewMap.height <= height - 8, "Whole map fits on first screen");
      assert(
        Math.abs(overviewMap.width / overviewMap.height - 1000 / 660) < 0.01,
        "Map preserves native proportions",
      );
      assert(
        Math.abs(overviewMap.width - mapBox.width) < 2 ||
          overviewMap.y + overviewMap.height >= height - 15,
        "Map takes the greatest size that fits",
      );
      await page.locator("#residentButton1").click();
      assert.match(await page.locator("#profile").innerText(), /Fisher/);
      assert.equal(await page.locator("#residentSlot1 #profile").count(), 1);
      const residentBody = page.locator("#residentsBody");
      assert.equal(await page.locator("#profile .memory-list li").count(), 3);
      assert.equal(await page.locator("#profile details").count(), 0);
      await page.locator("#moreMemories").evaluate((el) => el.click());
      assert.equal(await page.locator("#profile .memory-list li").count(), 35);
      await page.locator('[data-desktop-jump="residents"]').click();
      await dockReady();
      assert(
        await page.locator("#residentsPanel").evaluate((panel) => {
          const title = panel.querySelector(".sectionhead").getBoundingClientRect();
          return (
            title.top >= document.querySelector(".mapwrap").getBoundingClientRect().bottom - 1 &&
            title.bottom <= document.querySelector("#residentsBody").getBoundingClientRect().top
          );
        }),
      );
      assert(
        await page
          .locator("#profile .memory-list li")
          .first()
          .evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 16),
      );
      await page.screenshot({ path: path.join(screenshots, width + "-sticky-titles.png") });
      await residentBody.evaluate((el) => (el.scrollTop = 0));
      await page.waitForFunction(() =>
        document.querySelector("#residentsBody").classList.contains("resident-overflow"),
      );
      assert(
        await residentBody.evaluate((el) => el.scrollHeight > el.clientHeight),
        "Long memories overflow only the resident body",
      );
      const expandedPanel = await page.locator("#residentsPanel").boundingBox();
      assert(expandedPanel.height < height * 0.72, "Profile stays in a bounded panel");
      const pageY = await page.evaluate(() => scrollY);
      const mapY = (await page.locator("#map").boundingBox()).y;
      const eventsTop = await page
        .locator("#eventsPanel")
        .evaluate((el) => el.getBoundingClientRect().top + scrollY);
      const panelHeadingY = (await page.locator("#residentsHeading").boundingBox()).y;
      const bodyRect = await residentBody.boundingBox();
      await page.mouse.move(
        bodyRect.x + bodyRect.width / 2,
        Math.min(bodyRect.y + 180, height - 50),
      );
      await page.mouse.wheel(0, 420);
      await page.waitForFunction(() => document.querySelector("#residentsBody").scrollTop > 100);
      assert.equal(
        await page.evaluate(() => scrollY),
        pageY,
        "Resident scrolling must not move the document",
      );
      assert(
        Math.abs((await page.locator("#map").boundingBox()).y - mapY) < 2,
        "Large map stays in place",
      );
      assert(
        Math.abs((await page.locator("#residentsHeading").boundingBox()).y - panelHeadingY) < 2,
        "Heading stays outside scrolling body",
      );
      assert(
        Math.abs(
          (await page
            .locator("#eventsPanel")
            .evaluate((el) => el.getBoundingClientRect().top + scrollY)) - eventsTop,
        ) < 2,
        "Events remain in place",
      );
      await residentBody.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await page.waitForFunction(() => {
        const e = document.querySelector("#residentsBody");
        return e.scrollTop + e.clientHeight >= e.scrollHeight - 2;
      });
      await page.mouse.wheel(0, 220);
      await page.waitForTimeout(150);
      assert.equal(
        await page.evaluate(() => scrollY),
        pageY,
        "Wheel at end of resident panel must not scroll the page",
      );
      await page.locator("#residentButton4").click();
      assert.equal(await page.locator("#residentButton1").getAttribute("aria-expanded"), "false");
      assert.equal(await page.locator("#residentSlot4 #profile").count(), 1);
      await page.screenshot({ path: path.join(screenshots, width + "-residents.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[data-mobile-tab="residents"]').click();
      assert.equal(
        await page.locator("#residentsBody").evaluate((el) => getComputedStyle(el).overflowY),
        "visible",
        "Mobile continues page scrolling",
      );
      assert.equal(await page.locator("#residentSlot4 #profile").count(), 1);
      assert(await page.locator("#profile").isVisible());
      await page.setViewportSize({ width, height });
      assert.equal(await page.locator("#residentSlot4 #profile").count(), 1);
      await page.locator("#residentButton4").click();
      assert(!(await page.locator("#profile").isVisible()));
      assert.match(await page.locator("#mapHint").innerText(), /Following Bea/);
      await page.locator('[data-panel-toggle="residentsBody"]').click();
      assert(!(await page.locator("#people").isVisible()));
      await page.locator('[data-panel-toggle="residentsBody"]').click();
      assert(await page.locator("#people").isVisible());
      await scrollToSection("#eventsPanel");
      // Docking moves this button by hundreds of pixels, so let it finish first.
      await dockReady();
      await page.locator("#interventionToggle").click();
      assert(!(await page.locator("#interventionBody").isVisible()));
      await page.locator("#interventionToggle").click();
      assert(await page.locator("#interventionBody").isVisible());
      for (const [body, toggle] of [["#traditionsBody", "traditionsBody"]]) {
        await page.locator('[data-panel-toggle="' + toggle + '"]').click();
        assert(!(await page.locator(body).isVisible()));
        await page.locator('[data-panel-toggle="' + toggle + '"]').click();
        assert(await page.locator(body).isVisible());
      }
      assert.deepEqual(await state(), beforeLayout);
    }
    if (width >= 781) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForFunction(() => !document.body.classList.contains("desktop-map-docked"));
    }
    const guide =
      width < 781
        ? page.getByRole("button", { name: "Guide", exact: true })
        : page.locator("#mainHelp");
    await guide.click();
    assert(await page.locator("#townGuide").isVisible());
    await page.locator("#guideClose").click();
    assert(!(await page.locator("#townGuide").isVisible()));
    const tools = page.locator(".dev-disclosure");
    await tools.locator("summary").click();
    await page.locator('[data-dev-ticks="2"]').click();
    assert.equal((await state()).tick, 18);
    await page.locator("#devEvent").selectOption("letter");
    await page.locator("#devForceEvent").click();
    assert.equal((await state()).event.id, "letter");
    const before = await state();
    await page.reload();
    await ready();
    assert.deepEqual(await state(), before);
    const eventBanner = page.locator("#mapEvent");
    assert.equal(await eventBanner.count(), 1);
    assert.match(await eventBanner.innerText(), /Happening now:.*Mysterious letter/);
    if (width >= 781) {
      const verifyTopEvent = async () =>
        page.waitForFunction(() => {
          const e = document.querySelector("#mapEvent").getBoundingClientRect(),
            m = document.querySelector("#map").getBoundingClientRect();
          return (
            scrollY === 0 &&
            e.top >= 0 &&
            e.bottom <= m.top &&
            m.bottom <= innerHeight - 8 &&
            e.width > 80 &&
            !!document.querySelector("header #mapEvent") &&
            (e.right <= document.querySelector("#postLink").getBoundingClientRect().left ||
              e.bottom <= document.querySelector("#postLink").getBoundingClientRect().top)
          );
        });
      await page.evaluate(() => scrollTo(0, 0));
      await verifyTopEvent();
      await page.screenshot({ path: path.join(screenshots, width + "-active-event-top.png") });
      const read = eventBanner.getByRole("button", { name: "Read mysterious letter" });
      await read.focus();
      await page.keyboard.press("Enter");
      const letter = page.locator("#letterDialog");
      assert(await letter.isVisible());
      assert.match(await letter.innerText(), /Dear neighbor/);
      await page.screenshot({ path: path.join(screenshots, width + "-letter.png") });
      await page.keyboard.press("Escape");
      assert(!(await letter.isVisible()));
      await eventBanner.click();
      await page.mouse.click(4, 4);
      assert(!(await letter.isVisible()));
      assert.deepEqual(await state(), before);
      await page.setViewportSize({ width: 1600, height: 720 });
      await verifyTopEvent();
      await page.screenshot({
        path: path.join(screenshots, width + "-active-event-wide-short.png"),
      });
      const mapGeometry = () =>
        page.locator("#map").evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [r.width, r.height, r.top + scrollY];
        });
      assert(!(await page.evaluate(() => document.body.classList.contains("desktop-map-docked"))));
      const verifyMidEvent = async () =>
        page.waitForFunction(() => {
          const e = document.querySelector("#mapEvent"),
            r = e.getBoundingClientRect(),
            m = document.querySelector("#map").getBoundingClientRect();
          return (
            document.querySelector("body>header").getBoundingClientRect().bottom <= 0 &&
            !document.body.classList.contains("desktop-map-docked") &&
            e.parentElement.id === "mapStatus" &&
            !e.hidden &&
            r.top >= m.bottom - 1 &&
            r.bottom <= innerHeight &&
            r.height > 0
          );
        });
      const checkMiddle = async () => {
        const initial = await mapGeometry();
        await page.evaluate(() =>
          scrollTo(
            0,
            Math.ceil(
              document.querySelector("#mapSlot").getBoundingClientRect().top + scrollY + 50,
            ),
          ),
        );
        await verifyMidEvent();
        const after = await mapGeometry();
        assert(
          initial.every((v, i) => Math.abs(v - after[i]) < 1),
          "Moving the banner resized or shifted the map: " + initial + " vs " + after,
        );
        return initial;
      };
      await checkMiddle();
      await page.evaluate(() => scrollTo(0, 0));
      await verifyTopEvent();
      await page.setViewportSize({ width, height });
      await verifyTopEvent();
      const geometry = await checkMiddle();
      await page.screenshot({ path: path.join(screenshots, width + "-active-event-middle.png") });
      await page.evaluate(() => scrollTo(0, 0));
      await verifyTopEvent();
      // A fresh edition may be too short to scroll the entire map out of view.
      await tools.evaluate((el) => (el.open = true));
      await page.evaluate(() => {
        const s = document.querySelector("#mapSlot").getBoundingClientRect();
        scrollTo(0, Math.ceil(s.top + scrollY + 50));
      });
      await verifyMidEvent();
      const midY = await page.evaluate(() => scrollY);
      await page.evaluate(() => {
        const s = document.querySelector("#mapSlot").getBoundingClientRect();
        scrollTo(0, Math.ceil(s.bottom + scrollY + 5));
      });
      await dockReady();
      assert(await eventBanner.isVisible());
      assert(
        await eventBanner.evaluate(
          (el) =>
            el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight,
        ),
      );
      await page.screenshot({ path: path.join(screenshots, width + "-active-event-docked.png") });
      await read.click();
      assert(await letter.isVisible());
      await letter.getByRole("button", { name: "Close letter" }).click();
      await page.evaluate((y) => scrollTo(0, y), midY);
      await verifyMidEvent();
      const returned = await mapGeometry();
      assert(
        geometry.every((v, i) => Math.abs(v - returned[i]) < 1),
        "Undocking shifted the full map",
      );
      await page.evaluate(() => scrollTo(0, 0));
      await verifyTopEvent();
      assert.deepEqual(await state(), before, "Banner relocation never changes town history");
    } else {
      assert(
        await eventBanner.evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <=
            document.querySelector("#map").getBoundingClientRect().top,
        ),
      );
    }
    if (width < 781) {
      await page.locator('[data-mobile-tab="events"]').click();
      await eventBanner.getByRole("button", { name: "Read mysterious letter" }).click();
      assert(await page.locator("#letterDialog").isVisible());
      await page.screenshot({ path: path.join(screenshots, width + "-letter.png") });
      await page.getByRole("button", { name: "Close letter" }).click();
      await page.locator('[data-mobile-tab="town"]').click();
      assert.deepEqual(await state(), before);
    }
    // Backdate only this disposable browser's save, emulating a closed browser.
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key));
      s.lastReal -= 300001;
      localStorage.setItem(key, JSON.stringify(s));
    }, key);
    await page.reload();
    await ready();
    assert.equal((await state()).tick, 19);
    await page.locator("#play").click();
    assert.equal((await state()).paused, true);
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key));
      s.lastReal -= 3600000;
      localStorage.setItem(key, JSON.stringify(s));
    }, key);
    await page.reload();
    await ready();
    assert.equal((await state()).tick, 19);
    // Seed a legitimate tradition in this disposable sandbox only; verify compact
    // presentation, expanded details and refresh/resize behavior without live writes.
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key));
      s.traditions = [
        {
          name: "Teatime tales",
          loc: "inn",
          every: 2,
          first: 1,
          hour: 12,
          founders: [0, 1],
          gatherings: 2,
          last: 1,
        },
      ];
      for (let i = 0; i < 8; i++)
        s.news.unshift({
          ...s.news[0],
          id: ++s.seq,
          title: "Fixture story " + i,
          body: "A long day in the garden. ".repeat(15),
        });
      localStorage.setItem(key, JSON.stringify(s));
    }, key);
    await page.reload();
    await ready();
    if (width < 781) await page.locator('[data-mobile-tab="events"]').click();
    else {
      await scrollToSection("#traditionsPanel");
    }
    assert.match(await page.locator(".holiday").innerText(), /Founders’ Day/);
    const tradition = page.locator(".trad-card:not(.holiday)");
    assert.equal(await tradition.evaluate((el) => el.open), width < 781);
    assert.match(await tradition.innerText(), /Teatime tales/);
    if (width >= 781) {
      assert(await tradition.locator(".trad-next").isVisible());
      await tradition.locator("summary").click();
      assert(await tradition.locator(".trad-stats").isVisible());
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForFunction(() => !document.body.classList.contains("desktop-map-docked"));
      await page.locator("#residentButton0").click();
      assert(await tradition.locator(".trad-stats").isVisible());
      await tradition.locator("summary").click();
      assert(!(await tradition.locator(".trad-stats").isVisible()));
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForFunction(() => !document.body.classList.contains("desktop-map-docked"));
      const pin = page.locator(".mapwrap"),
        initialMapSize = await page.locator("#map").boundingBox();
      const initialSlot = await page.locator("#mapSlot").boundingBox();
      const beforeTabs = await state();
      // Scroll partway down: original map still occupies normal document flow.
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.floor(initialSlot.y + initialMapSize.height * 0.17),
      );
      await page.waitForTimeout(100);
      assert(
        !(await page.evaluate(() => document.body.classList.contains("desktop-map-docked"))),
        "No premature dock",
      );
      assert(Math.abs((await page.locator("#map").boundingBox()).width - initialMapSize.width) < 2);
      const framed = async (selector) =>
        assert(
          await page.locator(selector).evaluate((panel) => {
            const title = panel.querySelector(".sectionhead").getBoundingClientRect(),
              bounds = panel.getBoundingClientRect();
            const inset = document.body.classList.contains("desktop-map-docked")
              ? document.querySelector(".mapwrap").getBoundingClientRect().bottom
              : 0;
            return (
              title.top >= inset - 1 &&
              title.bottom <= bounds.bottom + 1 &&
              Math.abs(title.left - bounds.left) < 2 &&
              Math.abs(title.right - bounds.right) < 2
            );
          }),
          selector + " heading stays visible within its panel",
        );
      await framed("#aroundPanel");
      // Cross the 28% boundary and check that the overview gives way to the resident panel.
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.ceil(initialMapSize.y + initialMapSize.height * 0.3),
      );
      await dockReady();
      const checkPin = async () => {
        await dockReady();
        assert.equal(await pin.evaluate((el) => getComputedStyle(el).position), "fixed");
        const mapRect = await page.locator("#map").boundingBox(),
          dock = await pin.boundingBox(),
          viewport = await page.evaluate(() => innerHeight);
        assert(mapRect.y >= 0 && mapRect.y + mapRect.height <= viewport);
        assert(mapRect.width < initialMapSize.width * 0.94, "Dock map is meaningfully smaller");
        assert(dock.height < viewport * 0.47, "Dock leaves most of the screen for reading");
        assert(
          Math.abs(mapRect.width - Math.min(viewport * 0.66, width * 0.55, 858)) < 2,
          "Dock uses extra space",
        );
        assert(Math.abs(mapRect.x + mapRect.width / 2 - dock.width / 2) < 3, "Map is centered");
        assert(await page.locator(".mobile-map-clock").isVisible());
        assert(await page.locator(".desktop-nav").isVisible());
        assert(await page.locator("#desktopDevTab").isVisible());
        assert.equal(await page.locator("#map").count(), 1);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
      };
      await checkPin();
      const beforeToggle = await state(),
        pinnedY = await page.evaluate(() => scrollY);
      const noInnerScroll = () =>
        page
          .locator("#interventionBody")
          .evaluate((el) => el.clientHeight > 0 && el.scrollHeight <= el.clientHeight + 1);
      assert(await noInnerScroll(), "All interventions and the sandbox note fit");
      await page.locator("#toolToggle").click();
      assert(await page.locator(".desktop-nav").isHidden());
      assert(await page.locator("#toTown").isVisible());
      assert(await page.locator("#dockPost").isVisible());
      assert.match(await page.locator("#dockPost").innerText(), /^The Post( · New)?$/);
      const enlarged = await page.locator("#map").boundingBox();
      assert(Math.abs(enlarged.width - Math.min(height * 0.72, width * 0.6, 936)) < 2);
      assert(Math.abs(enlarged.x + enlarged.width / 2 - width / 2) < 3);
      assert(await noInnerScroll());
      await page.screenshot({ path: path.join(screenshots, width + "-larger-map.png") });
      await page.locator("#toolToggle").click();
      assert.deepEqual(await state(), beforeToggle);
      assert.equal(
        await page.evaluate(() => scrollY),
        pinnedY,
        "Toggling tools must preserve the pin boundary",
      );
      await checkPin();
      assert(
        Math.abs(
          (await page.locator("#residentsPanel").boundingBox()).y -
            (await pin.boundingBox()).height,
        ) < 32,
        "No gap below compact map",
      );
      await page.evaluate(() => scrollBy(0, 65));
      await framed("#residentsPanel");
      await page.screenshot({ path: path.join(screenshots, width + "-partial-scroll.png") });
      const fontSize = (selector) =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      assert((await fontSize("#eventsPanel .event")) >= 16);
      assert((await fontSize("#eventsPanel .event-copy small")) >= 15);
      await page.locator('[data-desktop-jump="events"]').click();
      assert.equal(
        await page.locator("#eventsHeading").evaluate((el) => el === document.activeElement),
        true,
      );
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.ceil(initialMapSize.y + initialMapSize.height * 0.81),
      );
      await dockReady();
      await page.locator('[data-desktop-jump="news"]').click();
      assert.equal(
        await page.locator("#newsHeading").evaluate((el) => el === document.activeElement),
        true,
      );
      assert(await page.locator("#newsBody").isVisible());
      assert(await page.locator("#map").isVisible());
      assert(
        (await page.locator("#map").boundingBox()).width >=
          Math.min(height * 0.54, width * 0.49, 710),
      );
      await eventBanner.getByRole("button", { name: "Read mysterious letter" }).click();
      assert(await page.locator("#letterDialog").isVisible());
      await page.keyboard.press("Escape");
      const cards = page.locator("#articles .article");
      const first = await cards.nth(0).boundingBox(),
        second = await cards.nth(1).boundingBox();
      assert(
        second.x > first.x + first.width - 1 && Math.abs(second.y - first.y) < 2,
        "Newspaper uses two readable columns",
      );
      await page.screenshot({ path: path.join(screenshots, width + "-dashboard.png") });
      assert(await page.locator("#toTown").isVisible());
      const paperStories = page.locator("#newsStories");
      await page.waitForFunction(() =>
        document.querySelector("#newsStories").classList.contains("news-overflow"),
      );
      const newsY = await page.evaluate(() => scrollY),
        mastheadY = (await page.locator("#newsHeading").boundingBox()).y,
        footerY = (await page.locator(".paperfooter").boundingBox()).y;
      const paperRect = await paperStories.boundingBox();
      await page.mouse.move(
        paperRect.x + paperRect.width / 2,
        Math.min(paperRect.y + 80, height - 40),
      );
      await page.mouse.wheel(0, 380);
      await page.waitForFunction(() => document.querySelector("#newsStories").scrollTop > 0);
      assert.equal(
        await page.evaluate(() => scrollY),
        newsY,
        "Reading newspaper does not scroll the document",
      );
      assert(
        Math.abs((await page.locator("#newsHeading").boundingBox()).y - mastheadY) < 2,
        "Masthead remains visible",
      );
      assert(
        Math.abs((await page.locator(".paperfooter").boundingBox()).y - footerY) < 2,
        "Edition controls remain outside the scrolling stories",
      );
      await paperStories.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await page.mouse.wheel(0, 260);
      await page.waitForTimeout(120);
      assert.equal(
        await page.evaluate(() => scrollY),
        newsY,
        "Paper does not scroll the page at its end",
      );
      assert(await page.locator("#map").isVisible());
      await page.screenshot({ path: path.join(screenshots, width + "-pinned-news.png") });
      await page.locator("#toTown").click();
      await page.locator('[data-desktop-jump="sandbox"]').click();
      assert(await page.locator("#devReset").isVisible());
      await page.setViewportSize({ width, height: 600 });
      await scrollToSection("#sandboxPanel");
      await checkPin();
      await page.screenshot({ path: path.join(screenshots, width + "-pinned-tools.png") });
      await page.setViewportSize({ width, height });
      assert.deepEqual(await state(), beforeTabs);
      await dockReady();
      await page.locator('[data-desktop-jump="town"]').click();
      await page.waitForFunction(() => !document.body.classList.contains("desktop-map-docked"));
      assert.equal(await pin.evaluate((el) => getComputedStyle(el).position), "relative");
      assert(Math.abs((await page.locator("#map").boundingBox()).width - initialMapSize.width) < 2);
      assert.equal(await page.locator("#mapSlot").evaluate((el) => el.style.height), "");
      await scrollToSection("#sandboxPanel");
    } else {
      assert(await tradition.locator(".trad-stats").isVisible());
      await page.locator('[data-mobile-tab="town"]').click();
    }
    if (width < 781) await tools.locator("summary").click();
    page.once("dialog", (d) => d.accept());
    await page.locator("#devReset").click();
    assert.equal((await state()).tick, 16);
    assert.equal((await state()).paused, false);
    assert.equal(
      await page.evaluate((prior) => localStorage.getItem(prior), prior),
      "previous-preview",
    );
    if (width !== 1024) {
      // Replay a real seeded dispute, a choice to give space, and a repair.
      const made = structuredClone(sandboxes.rivals.after);
      made.paused = true;
      made.traditions = [
        "Teatime tales",
        "Seed-swap afternoon",
        "Fountain wishes",
        "Whisperbank lantern walk",
        "The shared loaf",
        "The secret story circle",
      ].map((name, i) => ({
        name,
        loc: ["inn", "garden", "square", "river", "bakery", "library"][i],
        every: 2,
        first: 1,
        hour: 19,
        founders: [0, 1],
        gatherings: 18,
        last: 3,
      }));
      await page.evaluate(
        ([key, town]) => localStorage.setItem(key, town),
        [key, JSON.stringify(made)],
      );
      await page.reload();
      await ready();
      assert.equal(await page.locator("#encounterStatus").textContent(), "");
      if (width >= 1150) {
        await scrollToSection("#traditionsPanel");
        await page.waitForTimeout(200);
        assert.equal(await page.locator(".trad-card").count(), 7);
        assert(
          await page.locator("#traditionsPanel").evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        await page.screenshot({ path: path.join(screenshots, width + "-traditions.png") });
        await page.evaluate(() => scrollTo(0, 0));
      } else await page.locator('[data-mobile-tab="residents"]').click();
      for (const id of [3, 5]) {
        await page.locator("#residentButton" + id).evaluate((el) => el.click());
        await page.locator('#profile [data-history="3-5"]').evaluate((el) => el.click());
        const history = page.locator('#profile [data-evidence="3-5"]');
        await history.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const copy = await history.innerText();
        assert.match(copy, /Pip apologized to Otto/);
        assert.match(copy, /Pip chose The Book Nook/);
        assert.match(copy, /(?:Otto and Pip|Pip and Otto) argued/);
        assert.match(copy, /remained rivals/);
        assert.doesNotMatch(copy, /What changed|→/);
        if (id === 3) await page.screenshot({ path: path.join(screenshots, width + "-pair.png") });
      }
      if (width < 781) await page.locator('[data-mobile-tab="news"]').click();
      else await page.locator("#dockPost").evaluate((el) => el.click());
      const news = await page.locator("#newsPanel").innerText();
      assert.match(news, /remained rivals/);
      await page.screenshot({ path: path.join(screenshots, width + "-chronicle.png") });
      assert.match(news, /Pip apologized to Otto/);
      assert.doesNotMatch(news, /What changed|→/);
      // All fifteen pair outcomes survive, with just three simultaneous cues.
      if (width >= 1150) await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate((key) => {
        const town = Town.fresh();
        town.speed = 3;
        town.people.forEach((p) => (p.loc = "square"));
        localStorage.setItem(key, JSON.stringify(town));
        scrollTo(0, 0);
      }, key);
      await page.reload();
      await ready();
      await page.evaluate(() => {
        const random = Math.random;
        let rolls = 0;
        try {
          Math.random = () => (++rolls <= 7 ? 0.9 : 0);
          document.querySelector("#step").click();
        } finally {
          Math.random = random;
        }
      });
      await page.waitForFunction(
        () => document.querySelector("#encounterStatus").textContent.split("argued").length === 4,
        null,
        { timeout: 8000 },
      );
      assert.equal((await state()).social.length, 15);
      assert.equal(
        (await page.locator("#encounterStatus").textContent()).split("argued").length,
        4,
      );
      if (width >= 1150) {
        await page.waitForTimeout(4500);
        assert.equal(
          (await page.locator("#encounterStatus").textContent()).split("argued").length,
          4,
          "Walking residents hold the cues for reading",
        );
      }
      await page.screenshot({ path: path.join(screenshots, width + "-bubbles.png") });
      await page.reload();
      await ready();
      await page.waitForTimeout(120);
      assert.equal(await page.locator("#encounterStatus").textContent(), "");
      assert.equal((await state()).social.length, 15);
      // Read an older entry while a deterministic ordinary chat arrives below it.
      const feed = page.locator("#encounters");
      const atEnd = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 2;
      assert(await feed.evaluate(atEnd), "Reload opens the newest exchanges");
      const anchor = await feed.evaluate((list) => {
        list.scrollTop = 300;
        const top = list.getBoundingClientRect().top;
        const row = [...list.children].find((el) => el.getBoundingClientRect().bottom > top);
        return { id: row.id, offset: row.getBoundingClientRect().top - top };
      });
      await page.evaluate(() => {
        const random = Math.random;
        try {
          Math.random = () => 0.99;
          document.querySelector("#step").click();
        } finally {
          Math.random = random;
        }
      });
      const offset = await feed.evaluate(
        (list, id) =>
          document.getElementById(id).getBoundingClientRect().top -
          list.getBoundingClientRect().top,
        anchor.id,
      );
      assert(
        Math.abs(offset - anchor.offset) < 2,
        "An incoming exchange must preserve the reading position",
      );
      assert.equal(await page.locator("#newEntries").innerText(), "↓ New activity");
      assert(
        await page
          .locator("#newEntries")
          .evaluate(
            (el) =>
              el.getBoundingClientRect().top >=
              document.querySelector("#encounters").getBoundingClientRect().bottom - 1,
          ),
      );
      await page.locator("#newEntries").click();
      assert(await feed.evaluate(atEnd));
      assert(!(await page.locator("#newEntries").isVisible()));
      await page.evaluate(() => {
        const random = Math.random;
        try {
          Math.random = () => 0.99;
          document.querySelector("#step").click();
        } finally {
          Math.random = random;
        }
      });
      assert(await feed.evaluate(atEnd), "Follow newly appended activity");
      assert.doesNotMatch(await feed.innerText(), /Recent/);
      const toggle = page.locator('[data-panel-toggle="aroundBody"]');
      await toggle.click();
      assert(!(await feed.isVisible()));
      // Collapsing chat puts its Show button below the taller map. Scrolling
      // it to the center would cross the dock boundary and hide the button.
      if (width >= 781)
        await toggle.evaluate((el) => el.scrollIntoView({ block: "nearest", behavior: "instant" }));
      await toggle.click();
      assert(await feed.isVisible());
      // Finn and Pip are about to meet at Whisperbank. Run the regular
      // 1x clock over a five-minute boundary without clicking Step or Gather.
      const { before, roll } = sandboxes.morning;
      await page.evaluate(
        ([key, town]) =>
          localStorage.setItem(key, JSON.stringify({ ...town, lastReal: Date.now() })),
        [key, before],
      );
      await page.reload();
      await ready();
      await page.evaluate(() => scrollTo(0, 0));
      assert.equal((await state()).speed, 1);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(screenshots, width + "-together.png") });
      await page.evaluate((n) => {
        const clock = Date.now;
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
        Date.now = () => clock() + 300000;
      }, roll);
      const hasCue = () => document.querySelector("#encounterStatus").textContent.length > 0;
      await page.waitForFunction(
        () => document.querySelector("#encounterStatus").textContent.includes("Pip and Finn"),
        null,
        { timeout: 12000 },
      );
      assert.match(await page.locator("#encounterStatus").textContent(), /Pip and Finn/);
      assert.equal((await state()).tick, before.tick + 1);
      await page.screenshot({ path: path.join(screenshots, width + "-natural.png") });
      if (width >= 1150) {
        await page.waitForFunction(
          () => !document.querySelector("#encounterStatus").textContent,
          null,
          { timeout: 35000 },
        );
        await page.screenshot({ path: path.join(screenshots, width + "-recent.png") });
      }
      await page.reload();
      await ready();
      await tools.evaluate((el) => (el.open = true));
      await page.evaluate(() => {
        let n = 14;
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
      });
      await page.locator("#devNextEncounter").click();
      await page.waitForFunction(hasCue, null, { timeout: 5000 });
      await page.waitForFunction(
        () => scrollY === 0 && !document.body.classList.contains("desktop-map-docked"),
      );
      const jumped = await state();
      assert(jumped.tick > before.tick + 1 && jumped.tick <= before.tick + 49);
      assert(
        jumped.social.some(
          (e) =>
            e.tick === jumped.tick && ["moment", "repair", "dispute", "apology"].includes(e.kind),
        ),
      );
      await page.screenshot({ path: path.join(screenshots, width + "-next.png") });
      await page.reload();
      await ready();
      assert.equal((await state()).tick, jumped.tick);
      assert.equal(await page.locator("#encounterStatus").textContent(), "");
      // One ordinary garden chat, with no consequential meeting on the tick.
      await page.evaluate((key) => {
        const town = Town.fresh();
        town.people[0].loc = "garden";
        localStorage.setItem(key, JSON.stringify(town));
      }, key);
      await page.reload();
      await ready();
      await page.evaluate(() => {
        const random = Math.random;
        try {
          Math.random = () => 0.99;
          document.querySelector("#step").click();
        } finally {
          Math.random = random;
        }
      });
      await page.waitForFunction(hasCue, null, { timeout: 8000 });
      assert(await page.locator(".chat-cue svg").first().isVisible());
      assert(await page.locator("#encounters .symbol svg").first().isVisible());
      const chat = await page.locator("#devChat").textContent();
      assert.match(chat, /Sunpatch Garden.*Mara.*Juniper/);
      assert.deepEqual(
        await page
          .locator("#encounters article")
          .last()
          .locator("[data-speaker]")
          .allTextContents(),
        ["Mara", "Juniper", "Mara", "Juniper"],
      );
      assert(chat.includes(await page.locator("#encounterStatus").textContent()));
      assert.equal((await state()).socialSeq, undefined);
      assert.equal(await page.locator('[data-event="puppy"]').count(), 1);
      assert.equal(await page.locator('[data-event="kitten"]').count(), 0);
      await page.reload();
      await ready();
      assert.equal(await page.locator("#devChat").textContent(), chat);
      assert.equal(await page.locator("#encounterStatus").textContent(), "");
      await tools.evaluate((el) => (el.open = true));
      await page.locator("#devChat").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: path.join(screenshots, width + "-chat.png") });
    }
    assert.equal(await page.evaluate(() => window.qaLiveKeyReads), 0);
    // Exercise the sandbox tool, map, feed and profile as one visitor journey.
    await tools.evaluate((el) => (el.open = true));
    const originalFollow = await page.locator("#mapHint").textContent();
    await page.locator("#devResident").selectOption("3");
    assert.match(await page.locator("#devScores").textContent(), /^Otto/);
    assert.equal(await page.locator("#mapHint").textContent(), originalFollow);
    await page.locator("#devLocation").selectOption("workshop");
    await page.locator("#devMove").click();
    assert.equal((await state()).people[3].activity, "exploring The Tinkery");
    // Hold Otto to his work, see it last through a jump, then set how he feels.
    const ottoDoes = async () => (await state()).people[3].activity,
      held = page.locator("#devHeld");
    assert.equal(await held.textContent(), "No one is held.");
    await page.locator("#devActivity").selectOption("testing a contraption");
    await page.locator("#devHold").click();
    assert.equal(await held.textContent(), "Held: Otto (testing a contraption, The Tinkery).");
    await page.locator('[data-dev-ticks="2"]').click();
    assert.equal(await ottoDoes(), "testing a contraption");
    await page.locator("#devMood").fill("10");
    await page.locator("#devEnergy").fill("90");
    await page.locator("#devFeelings").click();
    await page.locator("#devOther").selectOption("0");
    await page.locator("#devCloseness").fill("-60");
    await page.locator("#devBond").click();
    assert.match(await page.locator("#devChoice").textContent(), /Otto and Mara.*-60, Rivals/);
    assert.match(await page.locator("#devScores").textContent(), /Mood 10 · Energy 90.*Mara -60/);
    // A half-hour leaves the lists alone, so one that is open stays open. An event changes
    // the activities on offer, but never whom the bond is meant for.
    const lists = ["#devActivity", "#devSpot", "#devOther"],
      tag = (q) => page.locator(q).evaluate((el) => (el.firstElementChild.qaSame = true)),
      kept = (q) => page.locator(q).evaluate((el) => el.firstElementChild.qaSame === true);
    await page.evaluate(() => {
      s.event = null;
      refresh();
    });
    await Promise.all(lists.map(tag));
    await page.evaluate(() => refresh());
    for (const q of lists) assert(await kept(q), q + " was built again");
    await page.locator("#devOther").selectOption("4");
    await page.locator("#devCloseness").fill("50");
    const offersMarket = () =>
      page.locator("#devActivity").evaluate((el) => el.textContent.includes("browsing the market"));
    for (const event of [{ id: "market", until: 1e6 }, null]) {
      await page.evaluate((event) => {
        s.event = event;
        refresh();
      }, event);
      assert.equal(await offersMarket(), !!event);
      assert.equal(await page.locator("#devOther").inputValue(), "4");
      assert.equal(await page.locator("#devCloseness").inputValue(), "50");
    }
    await page.locator("#devCloseness").fill("");
    await page.locator("#devHeld").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: path.join(screenshots, width + "-held.png") });
    await page.locator("#devRelease").press("Enter");
    assert.equal(await held.textContent(), "No one is held.");
    assert(await page.locator("#devHeld").evaluate((el) => el === document.activeElement));
    await page.locator("#devResident").selectOption("follow");
    await page.locator("#devRandom").uncheck();
    await page.locator("#devFirst").selectOption("0");
    await page.locator("#devSecond").selectOption("5");
    await page.locator("#devKind").selectOption("dispute");
    await page.locator("#devPlace").selectOption("garden");
    await page.locator("#devStage").click();
    const staged = (await state()).social.at(-1);
    assert.deepEqual(staged.ids, [0, 5]);
    assert.equal(staged.kind, "dispute");
    const bubble = page.locator("#cue-" + staged.id),
      row = page.locator("#exchange-" + staged.id);
    assert.equal(
      await page.locator("#encounters article").last().getAttribute("id"),
      "exchange-" + staged.id,
    );
    assert.doesNotMatch(
      await page.locator("#mapHint").textContent(),
      /Sunpatch Garden.*Sunpatch Garden/,
    );
    // The two walk over first, for 5 seconds or more on a busy machine.
    await bubble.waitFor({ state: "visible", timeout: 25000 });
    await page.screenshot({ path: path.join(screenshots, width + "-staged.png") });
    await bubble.focus();
    await bubble.press("Enter");
    // The bubble opens a short tip. Reading the exchange is a second step.
    assert(await page.locator("#tipRead").evaluate((el) => el === document.activeElement));
    assert.equal(
      await page.locator("#mapTip").innerText(),
      "Mara & Pip\nHaving an argument\nSunpatch Garden\nRead in Around Evermere",
    );
    await page.keyboard.press("Enter");
    assert(await page.locator("#mapTip").isHidden());
    assert(await row.evaluate((el) => el === document.activeElement));
    assert(await row.evaluate((el) => el.classList.contains("chosen")));
    await page.waitForFunction(() => !document.querySelector(".exchange.chosen"), null, {
      timeout: 3500,
    });
    await row.locator(".outcome").click();
    assert(
      !(await row.evaluate(
        (el) => el.classList.contains("chosen") || getComputedStyle(el).outlineStyle === "solid",
      )),
    );
    assert.match(await row.innerText(), /Sandbox test/);
    assert.match(await row.innerText(), /Mara and Pip argued/);
    if (width >= 781) await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await row.locator(".spoken").count(), 4);
    await row.locator('.spoken [data-speaker="5"]').last().click();
    if (width >= 781) {
      // The card used to open, then the animated dock scrolled back to chat.
      await page.waitForTimeout(850);
      assert(
        await page.evaluate(() => {
          const dock = document.querySelector(".mapwrap").getBoundingClientRect();
          const resident = document.querySelector("#residentButton5").getBoundingClientRect();
          const profile = document.querySelector("#profile").getBoundingClientRect();
          return (
            document.body.classList.contains("desktop-map-docked") &&
            resident.top >= dock.bottom - 1 &&
            resident.bottom <= innerHeight &&
            profile.top < innerHeight &&
            profile.bottom > dock.bottom
          );
        }),
        "The selected resident and start of their profile must stay below the pinned map",
      );
      await page.screenshot({ path: path.join(screenshots, width + "-chat-profile.png") });
    }
    assert.equal(await page.locator("#residentButton5").getAttribute("aria-expanded"), "true");
    assert.match(await page.locator("#profile .memory-list").innerText(), /Mara and Pip argued/);
    assert.doesNotMatch(await page.locator("#profile").innerText(), /What changed|→/);
    await page.reload();
    await ready();
    // For a moment after a reload the page can be back at the resident panel,
    // where the feed is not drawn. innerText then includes hidden words, so look
    // at the Now label itself.
    assert.equal(await bubble.count(), 0);
    assert(await row.locator(".now").evaluate((el) => el.hidden));
    await page.evaluate(() => scrollTo(0, 0));
    await row.waitFor({ state: "visible" });
    assert(await row.locator(".now").isHidden());
    assert.doesNotMatch(await row.textContent(), /Recent/);
    assert.equal(await page.evaluate(() => window.qaLiveKeyReads), 0);
    assert.deepEqual(apiCalls, []);
    assert.deepEqual(errors, []);
    // Exercise the same profile after a new shift and a reload.
    await page.evaluate((key) => {
      const town = Town.fresh();
      town.people[3].mood = 36;
      Town.tick(town, { kind: "dispute", ids: [3, 5], loc: "bakery" });
      town.paused = true;
      localStorage.setItem(key, JSON.stringify(town));
    }, key);
    await page.reload();
    await ready();
    if (width < 781) await page.locator('[data-mobile-tab="residents"]').click();
    await page.locator("#residentButton3").evaluate((el) => el.click());
    assert.equal(
      await page.locator(".mood-reason").innerText(),
      "Upset after an argument with Pip.",
    );
    const memory = page.locator("#profile .memory-list li").first();
    assert.match(await memory.innerText(), /Day 1 · 8:30 AM[\s\S]*Otto and Pip argued/);
    assert.doesNotMatch(await memory.innerText(), /Uneasy to|weighed heavily|Both felt worse/);
    assert.match(await memory.locator(".memory-shift").innerText(), /Became\s+😠\s+Grumpy/);
    await memory.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.screenshot({ path: path.join(screenshots, width + "-mood.png") });
    assert.deepEqual(apiCalls, []);
    assert.deepEqual(errors, []);
    console.log(
      width +
        "x" +
        height +
        ": sandbox, layout, profile, guide, reload, catch-up, pause and reset passed.",
    );
  } catch (error) {
    await page.screenshot({ path: path.join(screenshots, width + "-failure.png") });
    console.error(width, errors.slice(0, 5));
    throw error;
  } finally {
    await context.close();
  }
}
(async () => {
  fs.mkdirSync(screenshots, { recursive: true });
  let server, browser;
  try {
    let base;
    if (process.env.PREVIEW_URL) {
      base = previewUrl(process.env.PREVIEW_URL);
    } else {
      server = localPreview();
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      base = "http://127.0.0.1:" + server.address().port + "/";
    }
    const response = await fetch(new URL("deployment-mode.js", base), { redirect: "error" });
    assert.equal(response.status, 200);
    const mode = await response.text();
    assert.match(mode, /globalThis\.EVERMERE_LIVE = false;/);
    const match = mode.match(/globalThis\.EVERMERE_SANDBOX_SCOPE = ("preview:[^"]+");/);
    assert(match, "Preview must expose a branch-specific local save scope");
    const scope = JSON.parse(match[1]);
    if (process.env.PREVIEW_URL)
      assert.equal(scope, "preview:" + process.env.EXPECTED_PREVIEW_BRANCH);
    await denied(base);
    browser = await chromium.launch();
    const layouts = [
      [1360, 900],
      [1024, 768],
      [390, 844],
    ].map(([w, h]) => checkView(browser, base, w, h, scope));
    if (!process.env.PREVIEW_URL) layouts.push(checkLiveNavigation(browser, base));
    const runs = await Promise.allSettled(layouts);
    // A second group, so the added pages do not slow the timed checks above.
    runs.push(
      ...(await Promise.allSettled(
        [
          [1360, 900, "no-preference"],
          [1024, 768, "reduce"],
          [390, 844, "no-preference"],
          [360, 740, "reduce"],
        ].map(([w, h, motion]) => checkMap(browser, base, w, h, motion)),
      )),
    );
    const observatory = [
      [1360, 900],
      [390, 844],
    ].map(([w, h]) => checkObservatory(browser, base, w, h, scope));
    if (!process.env.PREVIEW_URL) observatory.push(checkLiveObservatory(browser, base));
    runs.push(...(await Promise.allSettled(observatory)));
    for (const run of runs) if (run.status === "rejected") console.error(run.reason);
    assert(
      runs.every((run) => run.status === "fulfilled"),
      "One or more browser layouts failed",
    );
    console.log("Preview browser checks passed; both APIs denied GET and POST.");
  } finally {
    await browser?.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
