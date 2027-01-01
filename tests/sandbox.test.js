const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
const Town = globalThis.Town;
const { pendingTicks, advanceClock, apply, openLocalStore } = require("../public/sandbox");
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
for (const [label, live, search] of [
  ["preview root", false, ""],
  ["production sandbox", true, "?sandbox=1"],
  ["missing mode", undefined, ""],
])
  test(
    label + " sandbox UI never reads live credentials or calls cloud API, even on actions",
    async () => {
      const page = openPage({ live, search, mobile: true }),
        { elem, run, calls, timers, events, mobileTabs } = page;
      const { mobile: media, reducedMotion: reduced } = page.media;
      const pulses = () =>
        elem("mapEvent").classList.added.filter((name) => name === "event-arrival").length;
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
      // Every relationship tier uses the same visitor-facing icon and label as the guide,
      // with exact values restricted to the sandbox Inspector.
      const originalRel = run("JSON.stringify(s.rel)");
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
      run("s.rel=" + originalRel + ";refresh()");

      const beforeViews = run("JSON.stringify(s)");
      for (const view of ["events", "news", "residents", "town"]) {
        const button = mobileTabs.find((b) => b.dataset.mobileTab === view);
        button.onclick();
        assert.equal(elem("body").attrs["data-mobile-view"], view);
        assert.equal(button.attrs["aria-current"], "page");
        assert.equal(mobileTabs.filter((b) => b.attrs["aria-current"] === "page").length, 1);
      }
      assert.equal(calls.scrolls, 4);
      assert.equal(run("JSON.stringify(s)"), beforeViews);
      // One existing profile moves immediately below the selected mobile card.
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
      assert.equal(run("JSON.stringify(s)"), beforeViews);
      mobileTabs[0].onclick();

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
      assert.equal(run("JSON.stringify(s)"), beforeViews);

      run('action("event",{event:"letter"})');
      assert.match(elem("mapEvent").textContent, /Mysterious letter/);
      assert.equal(elem("mapEvent").hidden, false);
      assert.doesNotMatch(elem("eventOptions").innerHTML, /disabled/);
      assert.equal(pulses(), 1);
      run("refresh(); refresh()");
      assert.equal(pulses(), 1);
      const banner = elem("mapEvent"),
        isPulsing = () => banner.classList.contains("event-arrival");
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

      assert.equal(elem("followedName").textContent, "Mara");
      run('action("event",{event:"rain"})');
      assert.match(elem("mapEvent").textContent, /Sudden rainstorm/);
      assert.equal(pulses(), 3);
      const obsoleteTimer = timers.at(-1);

      elem("devEvent").value = "market";
      elem("devForceEvent").onclick();
      assert.equal(run("s.event.id"), "market");
      assert.match(elem("mapEvent").textContent, /Traveling market/);
      assert.equal(pulses(), 4);
      obsoleteTimer();
      assert.equal(isPulsing(), true); // An older timer cannot clear the newer occurrence.
      timers.at(-1)();
      assert.equal(isPulsing(), false); // Fallback cleanup when no animationend arrives.
      // Events first observed in another pane animate there once, without replay on navigation.
      mobileTabs[2].onclick();
      run('action("event",{event:"letter"})');
      assert.match(banner.textContent, /Mysterious letter/);
      assert.equal(banner.hidden, false);
      assert.equal(isPulsing(), true);
      assert.equal(pulses(), 5);
      mobileTabs[0].onclick();
      run("refresh()");
      assert.equal(isPulsing(), false);
      assert.equal(pulses(), 5);
      // The banner remains visible across breakpoints; resize does not restart the pulse.
      media.matches = false;
      mobileTabs[1].onclick();
      run('action("event",{event:"market"})');
      assert.equal(isPulsing(), true);
      assert.equal(pulses(), 6);
      media.matches = true;
      run("refresh()");
      assert.equal(isPulsing(), true);
      assert.equal(pulses(), 6);
      mobileTabs[0].onclick();
      assert.equal(isPulsing(), false);
      // Respect reduced motion even without waiting for CSS animation events.
      reduced.matches = true;
      run('action("event",{event:"letter"})');
      assert.equal(isPulsing(), false);
      assert.equal(pulses(), 6);
      reduced.matches = false;

      // Real engine natural event scheduled at midnight: deterministic chance and first event.
      page.Math.random = () => 0;
      run("s.tick=47; while(s.tick<64)Town.tick(s); refresh()");
      assert.match(elem("mapEvent").textContent, /Sudden rainstorm/);
      assert.equal(pulses(), 7);
      assert.equal(elem("mapClockDay").textContent, "Day 2");
      assert.equal(elem("mapClockTime").textContent, elem("time").textContent);
      run("refresh()");
      assert.equal(pulses(), 7);
      // Advance the engine to the actual event expiration, without a new midnight.
      run("s.tick=s.event.until-1; Town.tick(s); refresh()");
      assert.equal(elem("mapEvent").hidden, true);
      assert.equal(elem("mapEvent").textContent, "");
      assert.equal(pulses(), 7);
      assert.equal(isPulsing(), false);
      delete page.Math.random;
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
      assert.equal(calls.network, 0);
      assert.equal(calls.session, 0);
    },
  );

// The phone layout, and the panes other than the town itself.
const phone = "(max-width:780px)",
  elsewhere = 'body:not([data-mobile-view="town"]) ';
test("event status strip follows the map and precedes resident label; pulse respects reduced motion", () => {
  assert.match(
    html,
    /<\/canvas><div id="mapCues"><\/div><div id="mapTip" [^>]*hidden>.*?<\/div><\/div><div class="map-status" id="mapStatus"><div class="map-event" id="mapEvent" role="status"[^>]*hidden><\/div><div class="maphint" id="mapHint">/,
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
