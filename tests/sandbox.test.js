const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
const Town = globalThis.Town;
const {
  pendingTicks,
  advanceClock,
  activities,
  apply,
  openLocalStore,
} = require("../public/sandbox");
const { seeded, withRandom } = require("./support/random");
const { openPage, html } = require("./support/page"),
  { values } = require("./support/styles");
test("sandbox controls alter only the local town; reset leaves another town intact", () => {
  const now = 1700000000000,
    live = Town.fresh(),
    before = JSON.stringify(live);
  let town = Town.fresh();
  town.lastReal = now;
  town = apply(town, { type: "pause", paused: true }, now);
  town = apply(town, { type: "advance", ticks: 12 }, now);
  assert.equal(town.tick, 28);
  town = apply(town, { type: "time", hour: 22 }, now);
  assert.equal(Town.hour(town), 22);
  town = apply(town, { type: "weather", weather: "Rain" }, now);
  assert.equal(town.weather, "Rain");
  town = apply(town, { type: "move", person: 0, loc: "river" }, now);
  assert.equal(town.people[0].loc, "river");
  town = apply(town, { type: "gather" }, now);
  assert.ok(town.people.every((p) => p.loc === "square"));
  town = apply(town, { type: "forceEvent", event: "market" }, now);
  assert.equal(town.event.id, "market");
  town = apply(town, { type: "forceEvent", event: "puppy" }, now);
  assert.equal(town.event.id, "puppy");
  assert.throws(() => apply(town, { type: "move", person: 9, loc: "river" }, now));
  assert.throws(() => apply(town, { type: "reset" }, now));
  town = apply(town, { type: "reset", confirm: true }, now);
  assert.equal(town.tick, 16);
  assert.equal(town.news.length, 1);
  assert.equal(JSON.stringify(live), before);
});
test("sandbox clock follows speed, pause, and bounded elapsed-time advancement", () => {
  const now = 1700000000000;
  let town = Town.fresh();
  town.lastReal = now;
  assert.equal(advanceClock(town, now + 300000), true);
  assert.equal(town.tick, 17);
  town = apply(town, { type: "speed", speed: 12 }, now + 300000);
  advanceClock(town, now + 325000);
  assert.equal(town.tick, 18);
  town = apply(town, { type: "pause", paused: true }, now + 325000);
  assert.equal(advanceClock(town, now + 999999), false);
  assert.equal(town.tick, 18);
});
// Every address that must open a sandbox. Whatever a test does there, the page may
// not read the live key or call the cloud.
function onEverySandbox(name, check) {
  for (const [label, live, search] of [
    ["preview root", false, ""],
    ["production sandbox", true, "?sandbox=1"],
    ["missing mode", undefined, ""],
  ])
    test(name + " (" + label + ")", async () => {
      const page = openPage({ live, search, mobile: true });
      await check(page, live);
      assert.equal(page.calls.network, 0);
      assert.equal(page.calls.session, 0);
    });
}
onEverySandbox(
  "the sandbox opens without a key and its buttons change that town",
  ({ elem, run }, live) => {
    assert.equal(elem("cloudGate").hidden, true);
    assert.equal(elem("sandboxPanel").hidden, false);
    assert.equal(elem("sandboxExit").hidden, !live);
    assert.equal(elem("townTitle").textContent, "Evermere");
    assert.match(elem("saveStatus").textContent, /local only/);
    elem("step").onclick();
    assert.equal(elem("time").textContent, "8:30 AM");
    elem("devLocation").value = "river";
    elem("devMove").onclick();
    assert.equal(run("s.people[0].loc"), "river");
    elem("devWeather").value = "Rain";
    elem("devWeather").onchange();
    assert.equal(run("s.weather"), "Rain");
    elem("devGather").onclick();
    assert.equal(run('s.people.every(p=>p.loc==="square")'), true);
    assert.match(elem("profile").innerHTML, /Chapter 1/);
    assert.match(elem("residentMood0").innerHTML, /status-chip/);
    assert.match(elem("quickEnergy").innerHTML, /Energized/);
  },
);
// Every relationship tier uses the same visitor-facing icon and label as the guide,
// with exact values restricted to the sandbox Inspector.
onEverySandbox("exact bonds are only in the Inspector", ({ elem, run }) => {
  for (const score of [-80, -20, 0, 20, 50, 80]) {
    run("s.rel[pair(0,1)]=" + score + ";refresh()");
    const label = run("Town.relation(" + score + ")");
    const chip = run("TownGuide.chip(Town.relation(" + score + "))");
    const profile = elem("profile").innerHTML;
    assert.ok(profile.includes(chip));
    assert.ok(profile.includes('aria-label="' + label + '"'));
    assert.doesNotMatch(profile, /aria-valuenow|What changed|<details/);
    assert.ok(elem("devScores").textContent.includes("Finn " + score));
    assert.ok(!profile.includes(">" + score + "</"));
  }
});
onEverySandbox(
  "moving between phone panes leaves the town alone",
  ({ elem, run, calls, mobileTabs }) => {
    const before = run("JSON.stringify(s)");
    for (const view of ["events", "news", "residents", "town"]) {
      const button = mobileTabs.find((b) => b.dataset.mobileTab === view);
      button.onclick();
      assert.equal(elem("body").attrs["data-mobile-view"], view);
      assert.equal(button.attrs["aria-current"], "page");
      assert.equal(mobileTabs.filter((b) => b.attrs["aria-current"] === "page").length, 1);
    }
    assert.equal(calls.scrolls, 4);
    assert.equal(run("JSON.stringify(s)"), before);
  },
);
onEverySandbox("one profile opens below the selected card at every width", (page) => {
  const { elem, run, mobileTabs } = page,
    { mobile: media } = page.media,
    before = run("JSON.stringify(s)");
  mobileTabs[1].onclick();
  assert.equal(elem("profile").hidden, true);
  const profileNode = elem("profile"),
    peopleMarkup = elem("people").innerHTML;
  elem("residentButton0").onclick();
  assert.equal(profileNode.hidden, false);
  assert.equal(profileNode.parentElement, elem("residentSlot0"));
  assert.equal(elem("residentButton0").attrs["aria-expanded"], "true");
  assert.equal(elem("residentButton0").revealed, true);
  run("refresh()");
  assert.equal(elem("people").innerHTML, peopleMarkup);
  assert.equal(profileNode.parentElement, elem("residentSlot0"));
  elem("residentButton0").onclick();
  assert.equal(profileNode.hidden, true);
  assert.equal(elem("residentButton0").attrs["aria-expanded"], "false");
  assert.equal(run("selected"), 0);
  elem("residentButton2").onclick();
  assert.equal(profileNode.parentElement, elem("residentSlot2"));
  elem("residentButton4").onclick();
  assert.equal(profileNode.parentElement, elem("residentSlot4"));
  assert.equal(elem("residentButton2").attrs["aria-expanded"], "false");
  assert.equal(elem("residentButton4").attrs["aria-expanded"], "true");
  media.matches = false;
  media.listener();
  assert.equal(profileNode.hidden, false);
  assert.equal(profileNode.parentElement, elem("residentSlot4"));
  assert.equal(elem("residentButton4").attrs["aria-expanded"], "true");
  elem("residentButton4").onclick();
  assert.equal(profileNode.hidden, true);
  assert.equal(elem("interventionBody").hidden, false);
  elem("interventionToggle").onclick();
  assert.equal(elem("interventionBody").hidden, true);
  elem("residentButton4").onclick();
  assert.equal(profileNode.parentElement, elem("residentSlot4"));
  media.matches = true;
  media.listener();
  assert.equal(profileNode.parentElement, elem("residentSlot4"));
  assert.equal(elem("residentButton4").attrs["aria-expanded"], "true");
  assert.equal(run("JSON.stringify(s)"), before);
});
onEverySandbox("the phone's Following list selects a neighbor and opens the profile", (page) => {
  const { elem, run, mobileTabs } = page,
    before = run("JSON.stringify(s)");
  elem("quickResident").value = "4";
  elem("quickResident").onchange();
  assert.equal(elem("followedName").textContent, "Bea");
  assert.match(elem("profile").innerHTML, /Bea/);
  elem("quickProfile").onclick();
  assert.equal(elem("body").attrs["data-mobile-view"], "residents");
  assert.equal(elem("profile").parentElement, elem("residentSlot4"));
  assert.equal(elem("profile").hidden, false);
  mobileTabs[0].onclick();
  assert.equal(elem("quickResident").value, "4");
  assert.match(elem("quickGoal").textContent, /history/i);
  elem("quickResident").value = "0";
  elem("quickResident").onchange();
  assert.equal(elem("followedName").textContent, "Mara");
  assert.equal(run("JSON.stringify(s)"), before);
});
// The event notice, whether it is moving, and how often it has started to.
function notice({ elem }) {
  const banner = elem("mapEvent");
  return {
    banner,
    isPulsing: () => banner.classList.contains("event-arrival"),
    pulses: () => banner.classList.added.filter((name) => name === "event-arrival").length,
  };
}
onEverySandbox("the event notice pulses once for each occurrence", (page) => {
  const { elem, run, timers, mobileTabs } = page,
    { banner, isPulsing, pulses } = notice(page);
  run('action("event",{event:"letter"})');
  assert.match(banner.textContent, /Mysterious letter/);
  assert.equal(banner.hidden, false);
  assert.doesNotMatch(elem("eventOptions").innerHTML, /disabled/);
  assert.equal(pulses(), 1);
  run("refresh(); refresh()");
  assert.equal(pulses(), 1);
  assert.equal(isPulsing(), true);
  // Completion removes the class instead of merely relying on refresh deduplication.
  banner.listeners.animationend({ target: banner, animationName: "event-arrival" });
  assert.equal(isPulsing(), false);
  for (const view of ["residents", "events", "news", "town"]) {
    mobileTabs.find((b) => b.dataset.mobileTab === view).onclick();
    run("refresh()");
    assert.equal(isPulsing(), false);
    assert.equal(pulses(), 1);
  }

  // An accepted repeat in the same tick has the same event expiry but a new event story.
  run('action("event",{event:"letter"})');
  assert.equal(pulses(), 2);
  // Leaving while the animation is still running clears it synchronously.
  assert.equal(isPulsing(), true);
  mobileTabs[1].onclick();
  assert.equal(isPulsing(), false);
  mobileTabs[0].onclick();
  run("refresh()");
  assert.equal(isPulsing(), false);
  assert.equal(pulses(), 2);

  run('action("event",{event:"rain"})');
  assert.match(banner.textContent, /Sudden rainstorm/);
  assert.equal(pulses(), 3);
  const obsoleteTimer = timers.at(-1);
  elem("devEvent").value = "market";
  elem("devForceEvent").onclick();
  assert.equal(run("s.event.id"), "market");
  assert.match(banner.textContent, /Traveling market/);
  assert.equal(pulses(), 4);
  obsoleteTimer();
  assert.equal(isPulsing(), true); // An older timer cannot clear the newer occurrence.
  timers.at(-1)();
  assert.equal(isPulsing(), false); // Fallback cleanup when no animationend arrives.
});
onEverySandbox("the event notice pulses where it is first seen, and never again", (page) => {
  const { run, mobileTabs } = page,
    { mobile: media, reducedMotion: reduced } = page.media,
    { banner, isPulsing, pulses } = notice(page);
  // Events first observed in another pane animate there once, without replay on navigation.
  mobileTabs[2].onclick();
  run('action("event",{event:"letter"})');
  assert.match(banner.textContent, /Mysterious letter/);
  assert.equal(banner.hidden, false);
  assert.equal(isPulsing(), true);
  assert.equal(pulses(), 1);
  mobileTabs[0].onclick();
  run("refresh()");
  assert.equal(isPulsing(), false);
  assert.equal(pulses(), 1);
  // The banner remains visible across breakpoints; resize does not restart the pulse.
  media.matches = false;
  mobileTabs[1].onclick();
  run('action("event",{event:"market"})');
  assert.equal(isPulsing(), true);
  assert.equal(pulses(), 2);
  media.matches = true;
  run("refresh()");
  assert.equal(isPulsing(), true);
  assert.equal(pulses(), 2);
  mobileTabs[0].onclick();
  assert.equal(isPulsing(), false);
  // Respect reduced motion even without waiting for CSS animation events.
  reduced.matches = true;
  run('action("event",{event:"letter"})');
  assert.equal(isPulsing(), false);
  assert.equal(pulses(), 2);
});
onEverySandbox("the event notice follows a natural event from start to end", (page) => {
  const { elem, run } = page,
    { banner, isPulsing, pulses } = notice(page);
  // Real engine natural event scheduled at midnight: deterministic chance and first event.
  page.Math.random = () => 0;
  run("s.tick=47; while(s.tick<64)Town.tick(s); refresh()");
  assert.match(banner.textContent, /Sudden rainstorm/);
  assert.equal(pulses(), 1);
  assert.equal(elem("mapClockDay").textContent, "Day 2");
  assert.equal(elem("mapClockTime").textContent, elem("time").textContent);
  run("refresh()");
  assert.equal(pulses(), 1);
  // Advance the engine to the actual event expiration, without a new midnight.
  run("s.tick=s.event.until-1; Town.tick(s); refresh()");
  assert.equal(banner.hidden, true);
  assert.equal(banner.textContent, "");
  assert.equal(pulses(), 1);
  assert.equal(isPulsing(), false);
});
onEverySandbox("drawing, returning, the key form and a reset all stay local", async (page) => {
  const { elem, timers, events } = page;
  elem("step").onclick();
  elem("devEvent").value = "market";
  elem("devForceEvent").onclick();
  assert.equal(elem("mapEvent").hidden, false);
  page.draw(2500);
  timers.shift()();
  events.visibilitychange();
  await elem("accessForm").onsubmit({ preventDefault() {} });
  elem("signOut").onclick();
  elem("devReset").onclick();
  assert.equal(elem("time").textContent, "8:00 AM");
  assert.equal(elem("mapClockDay").textContent, elem("date").textContent);
  assert.equal(elem("mapClockTime").textContent, "8:00 AM");
  assert.equal(elem("mapEvent").hidden, true);
});

// The phone layout, and the panes other than the town itself.
const phone = "(max-width:780px)",
  elsewhere = 'body:not([data-mobile-view="town"]) ';
test("event status strip follows the map and precedes resident label; pulse respects reduced motion", () => {
  assert.match(
    html,
    /<\/canvas><div id="mapPlaces" role="group"[^>]*><\/div><div id="mapCues"><\/div><div id="mapTip" [^>]*hidden>.*?<\/div><\/div><div class="map-status" id="mapStatus"><div class="map-event" id="mapEvent" role="status"[^>]*hidden><\/div><div class="maphint" id="mapHint">/,
  );
  assert.deepEqual(values(".map-event.event-arrival", "animation"), [
    "event-arrival 850ms ease-out 1",
  ]);
  assert.deepEqual(
    values(".map-event.event-arrival", "animation", "(prefers-reduced-motion:reduce)"),
    ["none"],
  );
});

test("mobile navigation uses existing unique sections and remains mobile-only", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [tab, id] of [
    ["town", "worldPanel"],
    ["residents", "residentsPanel"],
    ["events", "eventsPanel"],
    ["news", "newsPanel"],
  ])
    assert.ok(html.includes('data-mobile-tab="' + tab + '" aria-controls="' + id + '"'));
  assert.match(html, /id="mobileGuide" data-guide-topic="welcome"/);
  for (const name of [".mobile-only", ".mobile-brand", ".mobile-nav"])
    assert.deepEqual(values(name, "display"), ["none"], name);
  for (const id of ["#residentsPanel", "#eventsPanel", "#newsPanel"])
    assert.deepEqual(values('body[data-mobile-view="town"] ' + id, "display", phone), ["none"], id);
  assert.deepEqual(values(".locked .mobile-nav", "display", phone), ["none"]);
});

test("secondary mobile panes retain a single sticky map, clock and event notice", () => {
  assert.equal([...html.matchAll(/<canvas\b/g)].length, 1);
  assert.match(
    html,
    /<div class="mapwrap"><div class="mobile-map-clock"[^>]*>.*?id="mapClockDay".*?id="mapClockTime".*?<\/div><div class="map-scene"><canvas/,
  );
  for (const [part, property, expected] of [
    [".world", "display", ["contents"]],
    [".mapwrap", "position", ["sticky"]],
    [".mapwrap", "top", ["0"]],
    [".mapwrap", "padding", ["calc(18px + env(safe-area-inset-top,0px)) 0 9px"]],
    [".mapwrap .map-scene", "width", ["min(100%,330px,40vh)", "min(100%,330px,40dvh)"]],
    [".mobile-map-clock", "display", ["flex"]],
    // The hint gives way to the event notice, which stays.
    [".map-status .maphint", "display", ["none"]],
  ])
    assert.deepEqual(values(elsewhere + part, property, phone), expected, part + " " + property);
  // No screen size hides them.
  assert.deepEqual(values(elsewhere + ".map-status", "display", "any"), []);
  for (const view of ["events", "residents", "news"])
    for (const part of [".mapwrap", ".world"])
      assert.deepEqual(
        values('body[data-mobile-view="' + view + '"] ' + part, "display", "any"),
        [],
        view + " keeps " + part,
      );
});

test("sandbox local store preserves snapshots, isolates scopes, detects stale saves, and falls back without storage", () => {
  const data = new Map(),
    storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const a = openLocalStore(storage, "preview:phase-3"),
    b = openLocalStore(storage, "preview:phase-3");
  const t = Town.fresh();
  assert.equal(a.sync().status, "empty");
  assert.equal(a.save(t).status, "saved");
  assert.deepEqual(b.sync().town, t);
  const next = apply(t, { type: "step" }, t.lastReal);
  a.save(next);
  const conflict = b.save(Town.fresh());
  assert.equal(conflict.changed, true);
  assert.equal(conflict.town.tick, next.tick);
  assert.equal(openLocalStore(storage, "preview:phase-3b").sync().status, "empty");
  assert.equal(openLocalStore(storage, "production-sandbox").sync().status, "empty");
  const broken = openLocalStore(
    {
      getItem() {
        throw Error("blocked");
      },
    },
    "preview:phase-3",
  );
  assert.equal(broken.sync().status, "unavailable");
  assert.equal(broken.save(t).status, "unavailable");
  const corrupted = openLocalStore(storage, "corrupted");
  data.set(corrupted.key, "bad JSON");
  assert.equal(corrupted.sync().status, "invalid");
  assert.equal(corrupted.save(t).status, "saved");
});
test("a save this version cannot read is kept apart before a new town replaces it", () => {
  const data = new Map(),
    full = { now: false },
    storage = {
      getItem: (k) => data.get(k) ?? null,
      // A fresh town is small, so it can fit where a copy of an old one does not.
      setItem: (k, v) => {
        if (full.now && k.endsWith(":unreadable")) throw Error("full");
        data.set(k, v);
      },
    },
    town = Town.fresh(),
    open = (scope = "branch") => openLocalStore(storage, scope),
    { key } = open();
  // Written by a newer version, with an outing that this one does not know.
  const newer = JSON.stringify({
    ...Town.fresh(),
    outings: [{ kind: "outing", id: "outing-9", tick: 9, ids: [2], loc: "garden", topic: "new" }],
  });
  data.set(key, newer);
  // Looking changes nothing, which the private page relies on.
  const store = open();
  assert.equal(store.sync().status, "invalid");
  assert.deepEqual([...data], [[key, newer]]);
  assert.equal(store.kept(), null);
  assert.equal(store.save(town).status, "saved");
  assert.equal(store.kept(), newer);
  assert.deepEqual(JSON.parse(data.get(key)), town);
  // Later saves and readers leave the copy alone, and other branches never see it.
  town.speed = 3;
  store.save(town);
  assert.equal(open().sync().status, "saved");
  assert.deepEqual([open().kept(), open("other").kept()], [newer, null]);
  // The same when another tab writes it while this one is open. Only the latest stays.
  data.set(key, "newer still");
  assert.equal(store.save(town).status, "invalid");
  assert.equal(store.save(town).status, "saved");
  assert.equal(store.kept(), "newer still");
  // If a readable town turns up in its place, there is nothing to copy.
  data.set(key, "soon repaired");
  assert.equal(store.sync().status, "invalid");
  data.set(key, JSON.stringify(Town.fresh()));
  assert.equal(store.save(town).status, "saved");
  assert.equal(store.save(town).status, "saved");
  assert.equal(store.kept(), "newer still");
  // With no room for a copy, the unreadable save is not replaced.
  data.set(key, "no room");
  const cramped = open();
  cramped.sync();
  full.now = true;
  assert.equal(cramped.save(town).status, "unavailable");
  assert.equal(data.get(key), "no room");
});
test("the sandbox page offers a save it could not read as a download", () => {
  const data = new Map([["evermere.sandbox.v1:branch", "not a town"]]),
    page = openPage({
      scope: "branch",
      now: () => 1700000000000,
      localStorage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
    });
  assert.match(page.elem("devStatus").textContent, /unreadable.*downloaded below/);
  assert.equal(page.elem("devKept").hidden, false);
  const sent = page.run(
    "(() => { const sent = []; download = (...file) => sent.push(file); " +
      '$("devKept").onclick(); return sent; })()',
  );
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    ["not a town", "Evermere-sandbox-unreadable.json"],
  ]);
  // The same when another tab writes one while a page is open: the page says so and
  // offers that save, whatever it was doing when it noticed.
  const noticed = [
    "advanceSandbox(true)",
    'sandboxAction("step")',
    "persistSandbox()",
    // Nothing else may be said over it on the next look either.
    "advanceSandbox(true);advanceSandbox(true)",
  ];
  noticed.forEach((code, i) => {
    const key = "evermere.sandbox.v1:tab" + i,
      tab = openPage({
        scope: "tab" + i,
        now: () => 1700000000000,
        localStorage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
      });
    assert.equal(tab.elem("devKept").hidden, true);
    for (const written of ["from another tab", "and again"]) {
      data.set(key, written);
      tab.elem("devStatus").textContent = "";
      tab.run(code);
      assert.match(tab.elem("devStatus").textContent, /unreadable.*downloaded below/, code);
      assert.match(tab.elem("saveStatus").textContent, /save pending/, code);
      assert.equal(data.get(key + ":unreadable"), written);
      assert.equal(tab.elem("devKept").hidden, false);
      assert.equal(tab.town().tick, 16);
      // The other tab may be a newer version that is still using its town.
      assert.equal(data.get(key), written);
    }
    tab.run('sandboxAction("step")');
    assert.equal(JSON.parse(data.get(key)).tick, 17);
    assert.match(tab.elem("saveStatus").textContent, /saved locally/);
    assert.equal(data.get(key + ":unreadable"), "and again");
  });
  // With no room for a copy, nothing promises one.
  const full = openPage({
    scope: "branch",
    now: () => 1700000000000,
    localStorage: {
      getItem: (k) => (k === "evermere.sandbox.v1:branch" ? "not a town" : null),
      setItem() {
        throw Error("full");
      },
    },
  });
  assert.match(full.elem("devStatus").textContent, /Started a fresh sandbox\.$/);
  assert.equal(full.elem("devKept").hidden, true);
  assert.match(full.elem("saveStatus").textContent, /saving unavailable/);
  const usual = openPage({
    scope: "other",
    now: () => 1700000000000,
    localStorage: { getItem: () => null, setItem() {} },
  });
  assert.equal(usual.elem("devKept").hidden, true);
});
test("elapsed catch-up keeps backlog and does not discard the time beyond the batch limit", () => {
  const t = Town.fresh(),
    now = 1700000000000;
  t.lastReal = now;
  const later = now + 1500 * 300000;
  advanceClock(t, later);
  assert.equal(t.tick, 16 + 1440);
  assert.equal(t.lastReal, now + 1440 * 300000);
  advanceClock(t, later);
  assert.equal(t.tick, 16 + 1500);
  assert.equal(t.lastReal, later);
});
test("jump to encounter cannot discard outstanding elapsed time at 12x", () => {
  const t = Town.fresh(),
    start = 1700000000000,
    interval = 25000,
    now = start + 10000 * interval;
  t.speed = 12;
  t.lastReal = start;
  advanceClock(t, now);
  advanceClock(t, now);
  const before = structuredClone(t);
  assert.equal(pendingTicks(t, now), 7120);
  assert.throws(() => apply(t, { type: "nextEncounter" }, now), /catching up/);
  assert.deepEqual(t, before);
  while (pendingTicks(t, now) > 0) advanceClock(t, now);
  assert.equal(t.tick, 16 + 10000);
  assert.equal(t.lastReal, now);
  const caught = t.tick;
  apply(t, { type: "nextEncounter" }, now);
  assert(t.tick > caught && t.tick <= caught + 48);
  assert.equal(t.lastReal, now);
  assert.equal(advanceClock(t, now + interval - 1), false);
  assert.equal(advanceClock(t, now + interval), true);
});
test("browser sandbox reload catches up, preserves pause and resets only the active branch, with no live access", () => {
  const data = new Map(),
    pages = [];
  let now = 1700000000000,
    writes = 0;
  const localStorage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      writes++;
      data.set(k, v);
    },
  };
  function browser(scope, live = false) {
    const page = openPage({
      live,
      scope,
      search: live ? "?sandbox=1" : "",
      now: () => now,
      localStorage,
    });
    pages.push(page);
    return page;
  }
  const first = browser("preview:phase-3");
  assert.equal(first.town().tick, 16);
  assert.match(first.elem("saveStatus").textContent, /saved locally/);
  const count = writes;
  first.run("refresh();advanceSandbox()");
  assert.equal(writes, count);
  first.run('action("forceEvent",{event:"letter"})');
  const before = first.town();
  assert.ok(before.news.some((n) => n.title === "Mysterious letter"));
  now += 48 * 300000;
  const again = browser("preview:phase-3");
  const caught = again.town();
  assert.equal(caught.tick, 64);
  assert.equal(caught.lastReal, now);
  assert.ok(caught.news.some((n) => n.title === "Mysterious letter"));
  assert.ok(caught.news.length > before.news.length);
  assert.ok(caught.people.some((p) => p.progress > 0 || p.mem.length > 0));
  again.run('action("pause",{paused:true})');
  now += 12 * 300000;
  const paused = browser("preview:phase-3");
  assert.equal(paused.town().tick, 64);
  assert.equal(paused.town().paused, true);
  paused.run('action("pause",{paused:false})');
  now += 300000;
  paused.events.visibilitychange();
  assert.equal(paused.town().tick, 65);
  const nextPhase = browser("preview:phase-3b");
  assert.equal(nextPhase.town().tick, 16);
  const productionSandbox = browser("production-sandbox", true);
  assert.equal(productionSandbox.town().tick, 16);
  paused.run('action("reset",{confirm:true})');
  assert.equal(browser("preview:phase-3").town().tick, 16);
  assert.equal(browser("preview:phase-3b").town().tick, 16);
  const long = browser("preview:long-absence");
  long.run('action("speed",{speed:12})');
  const start = long.town();
  now += 10000 * 25000;
  const returning = browser("preview:long-absence");
  assert.equal(returning.town().tick, start.tick + 2880);
  assert.equal(returning.elem("devNextEncounter").disabled, true);
  assert.match(returning.elem("encounterHelp").textContent, /Town catching up/);
  const stillCatching = returning.town(),
    writesBefore = writes;
  // A stale click or direct dispatch must be safe even if it bypasses disabled.
  returning.run('action("nextEncounter")');
  assert.deepEqual(returning.town(), stillCatching);
  assert.equal(writes, writesBefore);
  assert.match(returning.elem("devStatus").textContent, /catching up/);
  for (let i = 0; i < 5; i++) returning.run("advanceSandbox()");
  assert.equal(returning.town().tick, start.tick + 10000);
  assert.equal(returning.town().lastReal, now);
  assert.equal(returning.elem("devNextEncounter").disabled, false);
  assert.doesNotMatch(returning.elem("encounterHelp").textContent, /catching up/);
  assert.match(returning.elem("devStatus").textContent, /Catch-up complete/);
  assert.deepEqual(
    JSON.parse(data.get("evermere.sandbox.v1:preview:long-absence")),
    returning.town(),
  );
  for (const { calls } of pages) assert.deepEqual([calls.network, calls.session], [0, 0]);
});

test("staged encounters use the chosen speaker order, memories and linked repairs", () => {
  const s = Town.fresh(),
    now = s.lastReal,
    stage = (kind) =>
      apply(s, { type: "stageEncounter", kind, first: 5, second: 0, loc: "garden" }, now);
  const old = s.rel["0-5"];
  stage("chat");
  assert.deepEqual(s.chats.at(-1).ids, [5, 0]);
  assert.equal(s.rel["0-5"], old);
  assert.equal(s.people[5].mem.length, 0);
  stage("moment");
  assert.ok(s.rel["0-5"] > old);
  stage("dispute");
  const dispute = s.social.at(-1);
  assert.equal(dispute.kind, "dispute");
  assert.deepEqual(dispute.ids, [5, 0]);
  assert.ok(dispute.bonds[0][3] < dispute.bonds[0][2]);
  for (const i of dispute.ids) assert.equal(s.people[i].mem[0].socialId, dispute.id);
  assert.equal(s.news[0].socialId, dispute.id);
  stage("repair");
  const repair = s.social.at(-1);
  assert.equal(repair.kind, "repair");
  assert.equal(repair.source, dispute.id);
  assert.equal(repair.topic, dispute.topic);
  assert.equal(s.sandboxTests.at(-1), repair.id);
  assert.equal(s.tick, 20);
  assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
});
test("random sandbox pairs are distinct, bounded and survive save validation", () => {
  const s = Town.fresh(),
    action = { type: "stageEncounter", kind: "chat", first: null, second: null, loc: "river" };
  for (let i = 0; i < 145; i++) {
    apply(s, action, s.lastReal);
    const chat = s.chats.at(-1);
    assert.notEqual(chat.ids[0], chat.ids[1]);
    assert.equal(chat.loc, action.loc);
    assert.equal(chat.id, s.sandboxTests.at(-1));
  }
  assert.equal(s.sandboxTests.length, 128);
  assert.ok(Town.valid(s));
});
test("invalid staging, paused time and deferred catch-up cannot replace a sandbox tick", () => {
  const s = Town.fresh(),
    action = { type: "stageEncounter", kind: "repair", first: 0, second: 1, loc: "square" };
  for (const bad of [
    { first: 1 },
    { first: null },
    { loc: "home0" },
    { kind: "unknown" },
    { second: 6 },
  ])
    assert.throws(() => apply(s, { ...action, ...bad }, s.lastReal), /Choose/);
  s.paused = true;
  assert.throws(() => apply(s, action, s.lastReal), /Resume/);
  s.paused = false;
  assert.throws(() => apply(s, action, s.lastReal + 365 * 86400000), /catching up/);
  assert.equal(s.tick, 16);
  apply(s, action, s.lastReal);
  assert.equal(s.social.at(-1).kind, "apology");
  assert.equal(s.social.at(-1).source, undefined);
});

// Neighbor controls. What the page holds someone to is passed beside the town.
const ANGLING = { type: "hold", person: 1, activity: "casting a line", loc: "river" };
const doing = (s, i) => [s.people[i].loc, s.people[i].activity];
test("a held neighbor keeps at it through every jump, and the town never stores it", () =>
  withRandom(seeded(5), () => {
    const s = Town.fresh(),
      now = s.lastReal,
      held = {},
      fields = Object.keys(s.people[1]);
    const press = (action) => {
      apply(s, action, now, held);
      assert.deepEqual(doing(s, 1), ["river", "casting a line"], action.type);
      assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
    };
    press(ANGLING);
    assert.equal(s.tick, 16);
    const others = new Set();
    for (const action of [
      { type: "step" },
      { type: "advance", ticks: 2 },
      { type: "time", hour: 22 },
      { type: "time", hour: 6 },
      { type: "nextEncounter" },
      { type: "advance", ticks: 48 },
      { type: "weather", weather: "Rain" },
    ]) {
      press(action);
      others.add(s.people[0].activity);
    }
    assert.ok(others.size > 2, "The others live as usual");
    assert.ok(s.people[1].progress > 0 || s.people[1].accomplished > 0);
    assert.ok(Object.keys(s).every((key) => !/held|hold/.test(key)));
    for (const key of Object.keys(s.people[1]))
      assert.ok([...fields, "cause", "alone", "repeating", "moodBand", "lastStall"].includes(key));
    // Nobody is moved by a release. They choose for themselves from the next half-hour.
    press({ type: "release", person: 1 });
    assert.deepEqual(held, {});
    const later = new Set();
    for (let i = 0; i < 24; i++)
      later.add(apply(s, { type: "step" }, now, held).people[1].activity);
    assert.ok(later.size > 2);
  }));
test("a hold lasts one half-hour that passes by itself, but not two", () => {
  const s = Town.fresh(),
    now = s.lastReal,
    held = {};
  apply(s, ANGLING, now, held);
  advanceClock(s, now + 300000, held);
  assert.deepEqual(held, { 1: ["river", "casting a line"] });
  advanceClock(s, now + 3 * 300000, held);
  assert.deepEqual(held, {});
  // A jump after an absence starts without it.
  apply(s, ANGLING, now + 3 * 300000, held);
  apply(s, { type: "advance", ticks: 2 }, now + 5 * 300000, held);
  assert.deepEqual(held, {});
  assert.equal(s.tick, 16 + 5 + 2);
});
test("a reset ends every hold, and one or all can be released", () => {
  const held = {};
  let s = Town.fresh();
  const now = s.lastReal;
  const all = () => {
    for (let person = 0; person < 6; person++)
      apply(s, { type: "hold", person, activity: "drinking tea", loc: "inn" }, now, held);
    assert.equal(Object.keys(held).length, 6);
  };
  all();
  apply(s, { type: "release", person: 3 }, now, held);
  assert.deepEqual(Object.keys(held), ["0", "1", "2", "4", "5"]);
  apply(s, { type: "release", person: null }, now, held);
  assert.deepEqual(held, {});
  all();
  assert.throws(() => apply(s, { type: "reset" }, now, held), /Confirmation/);
  assert.equal(Object.keys(held).length, 6);
  s = apply(s, { type: "reset", confirm: true }, now, held);
  assert.deepEqual(held, {});
  assert.throws(() => apply(s, { type: "release", person: 6 }, now, held), /neighbor/);
});
test("a hold for an event ends with that event, even in the middle of a jump", () =>
  withRandom(seeded(9), () => {
    const s = Town.fresh(),
      now = s.lastReal,
      held = {},
      browse = { type: "hold", person: 2, activity: "browsing the market", loc: "square" };
    assert.throws(() => apply(s, browse, now, held), /activity and a place/);
    apply(s, { type: "forceEvent", event: "market" }, now, held);
    apply(s, ANGLING, now, held);
    apply(s, browse, now, held);
    for (let left = Town.eventById("market").ticks; left > 1; left--) {
      apply(s, { type: "step" }, now, held);
      assert.deepEqual(doing(s, 2), ["square", "browsing the market"]);
    }
    apply(s, { type: "step" }, now, held);
    assert.equal(s.event, null);
    assert.notEqual(s.people[2].activity, "browsing the market");
    assert.deepEqual(Object.keys(held), ["1"]);
    // Another market within the same jump does not bring it back.
    apply(s, { type: "time", hour: 6 }, now, held);
    apply(s, { type: "forceEvent", event: "market" }, now, held);
    apply(s, browse, now, held);
    s.event.until = s.tick + 2;
    s.plannedEvent = "market";
    apply(s, { type: "time", hour: 12 }, now, held);
    assert.equal(s.event.id, "market");
    assert.deepEqual(Object.keys(held), ["1"]);
    // Nor does one that starts in the half-hour when the first ends.
    apply(s, { type: "time", hour: 6 }, now, held);
    apply(s, { type: "forceEvent", event: "market" }, now, held);
    apply(s, browse, now, held);
    s.event.until = s.tick + 4;
    s.plannedEvent = "market";
    apply(s, { type: "advance", ticks: 2 }, now, held);
    assert.deepEqual(Object.keys(held), ["1", "2"]);
    apply(s, { type: "advance", ticks: 2 }, now, held);
    assert.equal(s.event.until, s.tick + Town.eventById("market").ticks);
    assert.deepEqual(Object.keys(held), ["1"]);
    // Replacing the event ends it at once.
    for (const event of ["market", "puppy"]) {
      apply(s, browse, now, held);
      apply(s, { type: "forceEvent", event }, now, held);
      assert.deepEqual(Object.keys(held), ["1"]);
    }
  }));
test("held neighbors still talk, meet, argue and gather like anyone else", () =>
  withRandom(seeded(3), () => {
    const s = Town.fresh(),
      held = {};
    for (const person of [1, 3])
      apply(
        s,
        { type: "hold", person, activity: "watching the fountain", loc: "square" },
        s.lastReal,
        held,
      );
    s.traditions.push({
      name: "Fountain wishes",
      loc: "square",
      every: 2,
      first: 1,
      hour: 12,
      founders: [0, 1],
      gatherings: 0,
      last: 1,
    });
    for (let i = 0; i < 6; i++) apply(s, { type: "advance", ticks: 48 }, s.lastReal, held);
    const met = s.social.filter((e) => Town.isEncounter(e)),
      withHeld = met.filter((e) => e.ids.some((i) => held[i]));
    assert.ok(new Set(withHeld.map((e) => e.kind)).size > 1);
    assert.ok(
      withHeld.some((e) => e.ids.some((i) => !held[i])),
      "someone came by",
    );
    assert.ok(
      withHeld.some((e) => e.ids.every((i) => held[i])),
      "the two held together",
    );
    assert.ok(
      met.some((e) => !e.ids.some((i) => held[i])),
      "neighbors elsewhere",
    );
    assert.ok(s.chats.some((e) => e.ids.some((i) => held[i])));
    assert.ok(s.social.some((e) => e.kind === "gathering" && e.ids.includes(1)));
    const latest = withHeld.at(-1),
      i = latest.ids.find((id) => held[id]);
    assert.ok(s.people[i].mem.some((m) => m.socialId === latest.id));
    assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
  }));
test("a staged encounter borrows only the two it needs, for its half-hour", () => {
  const s = Town.fresh(),
    held = {},
    nap = { type: "hold", person: 0, activity: "napping at home", loc: "home0" };
  apply(s, ANGLING, s.lastReal, held);
  apply(s, nap, s.lastReal, held);
  apply(
    s,
    { type: "stageEncounter", kind: "moment", first: 1, second: 4, loc: "library" },
    s.lastReal,
    held,
  );
  assert.deepEqual(doing(s, 1), ["library", "out for a visit"]);
  assert.deepEqual(doing(s, 0), ["home0", "napping at home"]);
  apply(s, { type: "step" }, s.lastReal, held);
  assert.deepEqual(doing(s, 1), ["river", "casting a line"]);
});
test("without a hold the town lives exactly as it would", () => {
  const live = (...extra) =>
    withRandom(seeded(21), () => {
      const s = Town.fresh();
      s.lastReal = 0;
      for (let i = 0; i < 10 * 48; i++) Town.tick(s, ...extra);
      return JSON.stringify(s);
    });
  const plain = live();
  assert.equal(live(null, null), plain);
  assert.equal(live(null, {}), plain);
  assert.notEqual(live(null, { 1: ["river", "casting a line"] }), plain);
});
test("the tools offer what fits each neighbor, with every place it can happen", () => {
  const s = Town.fresh(),
    texts = (town, i) => activities(town, i).map((c) => c.activity);
  const offered = new Set();
  for (const [i, { work, pastime, routine }] of Town.PEOPLE.entries()) {
    const list = texts(s, i);
    for (const own of [...work, pastime, routine.early, routine.late].filter(Boolean))
      assert.ok(list.includes(own), own);
    for (const [j, other] of Town.PEOPLE.entries())
      if (j !== i)
        for (const text of [...other.work, other.pastime]) assert.ok(!list.includes(text), text);
    assert.equal(list.includes("taking a walk in the moonlight"), !!routine.late);
    for (const { activity, places } of activities(s, i)) {
      offered.add(activity);
      assert.notEqual(Town.activityInfo(activity).kind, "event");
      assert.deepEqual(
        places,
        Town.activityInfo(activity).places.map((loc) => (loc === "home" ? "home" + i : loc)),
      );
    }
  }
  for (const { id } of Town.EVENTS) {
    apply(s, { type: "forceEvent", event: id }, s.lastReal);
    const during = texts(s, 0).filter((text) => Town.activityInfo(text).kind === "event");
    assert.equal(during.length, 1, id);
    offered.add(during[0]);
  }
  // A new activity is offered by itself. Leave one out only for a reason in sandbox.js.
  assert.deepEqual(
    Object.keys(Town.ACTIVITIES).filter((text) => !offered.has(text)),
    [
      "resting at home",
      "looking for the kitten",
      "taking some space",
      "celebrating Founders’ Day",
      "out for a visit",
      "gathering in the square",
    ],
  );
});
test("an activity, place, number or neighbor that does not fit changes nothing", () => {
  const s = Town.fresh(),
    held = {},
    before = JSON.stringify(s);
  for (const bad of [
    { ...ANGLING, loc: "square" },
    { ...ANGLING, person: 0 },
    { ...ANGLING, person: 6 },
    { ...ANGLING, person: "1" },
    { ...ANGLING, activity: "constructor" },
    { ...ANGLING, activity: "sleeping at home", loc: "home0" },
    { ...ANGLING, activity: "sleeping at home", loc: "home" },
    { ...ANGLING, activity: "watching fireflies" },
    { type: "feelings", person: 1, mood: null, energy: null },
    { type: "feelings", person: 1, mood: 101, energy: null },
    { type: "feelings", person: 1, mood: 50, energy: -1 },
    { type: "feelings", person: 1, mood: NaN, energy: null },
    { type: "feelings", person: 9, mood: 50, energy: null },
    { type: "bond", first: 1, second: 1, value: 10 },
    { type: "bond", first: 1, second: 2, value: 101 },
    { type: "bond", first: 1, second: 2, value: 1.5 },
    { type: "bond", first: 1, second: 2, value: null },
    { type: "bond", first: 1, second: 7, value: 10 },
  ])
    assert.throws(() => apply(s, bad, s.lastReal, held), /Choose|Enter/, JSON.stringify(bad));
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(held, {});
  assert.throws(() => apply(s, ANGLING, s.lastReal + 365 * 86400000, held), /catching up/);
  assert.equal(JSON.stringify(s), before);
});
test("mood and energy are set once, without upsetting the save", () =>
  withRandom(seeded(4), () => {
    const s = Town.fresh(),
      set = (mood, energy) => apply(s, { type: "feelings", person: 0, mood, energy }, s.lastReal);
    // Mara's label is still the earlier one, as it is just past a level.
    Object.assign(s.people[0], { mood: 64, moodBand: "Content" });
    assert.ok(Town.valid(s));
    set(20, null);
    assert.deepEqual([s.people[0].mood, s.people[0].energy], [20, Town.fresh().people[0].energy]);
    assert.equal(Town.mood(s.people[0]), "Grumpy");
    assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
    set(null, 9);
    assert.deepEqual([s.people[0].mood, s.people[0].energy], [20, 9]);
    assert.equal(s.people[0].mem.length, 0);
    assert.equal(s.news.length, 1);
    for (let i = 0; i < 12; i++) apply(s, { type: "step" }, s.lastReal);
    assert.notEqual(s.people[0].mood, 20);
    assert.ok(s.people[0].energy > 9, "A nap restores it");
    assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
  }));
test("a bond set by hand leaves no encounter, memory or story", () => {
  const s = Town.fresh(),
    expected = structuredClone(s);
  apply(s, { type: "bond", first: 4, second: 2, value: -60 }, s.lastReal);
  expected.rel["2-4"] = -60;
  assert.deepEqual(s, expected);
  assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
});

// What someone does with the neighbor controls.
function chooseFor(page, person, activity, loc) {
  const { elem } = page;
  elem("devResident").value = String(person);
  elem("devResident").onchange();
  elem("devActivity").value = activity;
  elem("devActivity").onchange();
  if (loc) elem("devSpot").value = loc;
}
onEverySandbox("the neighbor controls hold, release and set one neighbor", (page) => {
  const { elem, run } = page;
  assert.equal(elem("devWho").textContent, "Mara");
  assert.equal(elem("devHeld").textContent, "No one is held.");
  assert.equal(elem("devRelease").disabled, true);
  assert.match(elem("devActivity").innerHTML, /kneading dough/);
  assert.match(elem("devActivity").innerHTML, /"Own pastime".*feeding crumbs to the birds/);
  assert.doesNotMatch(elem("devActivity").innerHTML, /casting a line|During this event/);
  // Following someone else on the map offers what fits them.
  run("selectResident(1)");
  assert.equal(elem("devWho").textContent, "Finn");
  assert.match(elem("devActivity").innerHTML, /casting a line/);
  assert.doesNotMatch(elem("devOther").innerHTML, /Finn/);

  chooseFor(page, 4, "taking a lunch break", "inn");
  assert.match(elem("devSpot").innerHTML, /Crumb & Clover|Crumb &amp; Clover/);
  elem("devHold").onclick();
  assert.equal(elem("devHeld").textContent, "Held: Bea (taking a lunch break, Firefly Inn).");
  assert.equal(elem("devReleaseAll").hidden, true);
  chooseFor(page, 1, "casting a line");
  elem("devHold").onclick();
  assert.match(elem("devHeld").textContent, /Finn \(casting a line.*Bea \(/);
  assert.equal(elem("devReleaseAll").hidden, false);
  // Coming back to someone shows what they are held to.
  chooseFor(page, 4, "drinking tea");
  chooseFor(page, 1, "skipping stones");
  elem("devResident").value = "4";
  elem("devResident").onchange();
  assert.deepEqual(
    [elem("devActivity").value, elem("devSpot").value],
    ["taking a lunch break", "inn"],
  );
  for (const jump of ["step", "devNextEncounter"]) {
    elem(jump).onclick();
    assert.equal(run("s.people[4].activity"), "taking a lunch break");
    assert.equal(run("s.people[1].activity"), "casting a line");
  }
  assert.equal(elem("devChoice").textContent, "");
  elem("devRelease").onclick();
  assert.match(elem("devHeld").textContent, /^Held: Finn \(/);
  // Not on a button, where keeping Enter pressed would hold someone again.
  assert.equal(page.calls.focus.at(-1), "devHeld");
  elem("devReleaseAll").onclick();
  assert.equal(elem("devHeld").textContent, "No one is held.");

  // An empty box leaves that one alone, and a used one is emptied.
  const energy = run("s.people[4].energy");
  elem("devMood").value = "10";
  elem("devFeelings").onclick();
  assert.equal(elem("devChoice").textContent, "Set for Bea · Mood 10, Grumpy");
  assert.deepEqual([run("s.people[4].mood"), run("s.people[4].energy")], [10, energy]);
  assert.equal(elem("devMood").value, "");
  assert.match(elem("devScores").textContent, /^Bea · Mood 10 /);
  elem("devEnergy").value = "500";
  elem("devFeelings").onclick();
  assert.match(elem("devChoice").textContent, /from 0 to 100/);
  assert.equal(elem("devEnergy").value, "500");
  elem("devOther").value = "0";
  elem("devCloseness").value = "-60";
  elem("devBond").onclick();
  assert.equal(elem("devChoice").textContent, "Set for Bea and Mara · Bond -60, Rivals");
  assert.equal(run('s.rel["0-4"]'), -60);
  assert.equal(elem("devCloseness").value, "");
});
test("a choice never leaves the page behind its town", () => {
  let now = 1700000000000;
  const { elem, run, town } = openPage({ live: false, now: () => now });
  // Half an hour was due, and what was asked for is refused.
  now += 300000;
  elem("devFeelings").onclick();
  assert.match(elem("devChoice").textContent, /from 0 to 100/);
  assert.equal(town().tick, 17);
  assert.equal(elem("time").textContent, "8:30 AM");
  // Sending someone away ends the bubble they were in. Nothing else does.
  const bubbles = () =>
    run(`(() => {
      const places = TownMotion.create(s.people, LOC);
      TownMotion.advance(places, s.people, LOC, 0, 1, false, true, cues.participants(s));
      return cues.visible(s, places, LOC, performance.now()).length;
    })()`);
  for (const [act, left] of [
    ['action("bond", { first: 0, second: 1, value: 5 })', 1],
    ['action("hold", { person: 0, activity: "watching the fountain", loc: "square" })', 1],
    ['action("hold", { person: 3, activity: "drinking tea", loc: "inn" })', 1],
    ['action("hold", { person: 0, activity: "napping at home", loc: "home0" })', 0],
  ]) {
    run('action("stageEncounter", { kind: "moment", first: 0, second: 1, loc: "square" })');
    assert.equal(bubbles(), 1);
    run(act);
    assert.equal(bubbles(), left, act);
  }
});
test("while the town is paused, a choice puts its neighbor in place at once", () => {
  const page = openPage({ live: false }),
    { elem, run } = page,
    dock = () => run("TownMotion.PLACES.river.dock.flat().includes(positions[1].spot)"),
    there = () =>
      run("positions[1].x===positions[1].spot[0]&&positions[1].y===positions[1].spot[1]");
  run('action("pause",{paused:true})');
  for (const [activity, onDock] of [
    ["comparing river stones", false],
    ["casting a line", true],
    ["watching kingfishers", false],
  ]) {
    chooseFor(page, 1, activity);
    elem("devHold").onclick();
    page.draw();
    assert.equal(run("s.people[1].loc"), "river");
    assert.deepEqual([dock(), there()], [onDock, true], activity);
  }
});
onEverySandbox("an event's activity is offered and held only during that event", (page) => {
  const { elem, run } = page;
  elem("devEvent").value = "fireflies";
  elem("devForceEvent").onclick();
  assert.match(elem("devActivity").innerHTML, /During this event.*watching fireflies/);
  chooseFor(page, 2, "watching fireflies");
  elem("devHold").onclick();
  assert.deepEqual(
    run("[s.people[2].loc, s.people[2].activity].join()"),
    "river,watching fireflies",
  );
  run('action("advance", { ticks: 12 })');
  assert.equal(elem("devHeld").textContent, "No one is held.");
  assert.doesNotMatch(elem("devActivity").innerHTML, /fireflies/);
  assert.notEqual(elem("devActivity").value, "watching fireflies");
});
test("a hold belongs to one page: a reload, another tab, a reset or an absence ends it", () => {
  const data = new Map();
  let now = 1700000000000;
  const open = () =>
    openPage({
      live: false,
      scope: "preview:holds",
      now: () => now,
      localStorage: {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => data.set(k, v),
      },
    });
  const heldBy = ({ elem }) => elem("devHeld").textContent,
    hold = (page) => {
      chooseFor(page, 1, "casting a line");
      page.elem("devHold").onclick();
      assert.match(heldBy(page), /^Held: Finn/);
    };
  const first = open();
  hold(first);
  // What Finn is doing is saved. That a page holds Finn to it is not.
  const saved = JSON.parse(data.get("evermere.sandbox.v1:preview:holds"));
  assert.equal(saved.people[1].activity, "casting a line");
  assert.deepEqual(saved, first.town());
  // The next half-hour comes by itself.
  now += 300000;
  first.run("advanceSandbox()");
  assert.equal(first.town().tick, 17);
  assert.match(heldBy(first), /^Held: Finn/);

  const second = open();
  assert.equal(heldBy(second), "No one is held.");
  second.run('action("step")');
  first.events.storage({ key: "evermere.sandbox.v1:preview:holds" });
  assert.equal(heldBy(first), "No one is held.");
  assert.deepEqual(first.town(), second.town());

  hold(first);
  first.elem("devReset").onclick();
  assert.equal(heldBy(first), "No one is held.");

  // Away for an hour of town time.
  hold(first);
  now += 2 * 300000;
  first.events.visibilitychange();
  assert.equal(first.town().tick, 18);
  assert.equal(heldBy(first), "No one is held.");
  // Paused time does not pass.
  first.run('action("pause",{paused:true})');
  hold(first);
  now += 50 * 300000;
  first.events.visibilitychange();
  assert.match(heldBy(first), /^Held: Finn/);
  for (const { calls } of [first, second]) assert.deepEqual([calls.network, calls.session], [0, 0]);
});
