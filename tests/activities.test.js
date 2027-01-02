// Every activity and neighbor has one definition in public/engine.js.
const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
const { apply } = require("../public/sandbox");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;
const isHome = (loc) => loc.startsWith("home");

// Activities that a town no longer begins, or only with the sandbox tools.
const RETIRED = ["resting at home", "looking for the kitten"],
  SANDBOX = ["out for a visit", "gathering in the square"];

test("the town only chooses activities that are defined, and uses each of their places", () => {
  const seen = {};
  function note(s, seed) {
    s.people.forEach((a, i) => {
      const where = a.activity + " at " + a.loc + ", town " + seed + ", half-hour " + s.tick;
      // Named after the tradition, so these have no definition.
      const t = s.traditions.find((t) => a.activity === "joining " + t.name);
      if (t) {
        assert.equal(a.loc, t.loc, where);
        assert(T.day(s) > t.first && T.day(s) % t.every === t.first % t.every, where);
        assert(T.hour(s) >= t.hour && T.hour(s) < t.hour + 1.5, "Already over: " + where);
        return;
      }
      assert(Object.hasOwn(T.ACTIVITIES, a.activity), "Not defined in ACTIVITIES: " + where);
      if (isHome(a.loc)) assert.equal(a.loc, "home" + i, where);
      const place = isHome(a.loc) ? "home" : a.loc;
      const { places, kind, from, until, weather } = T.activityInfo(a.activity);
      assert(places.includes(place), "Not one of its places: " + where);
      if (kind === "pastime") assert.equal(a.activity, T.PEOPLE[i].pastime, where);
      assert(!(T.hour(s) < from || T.hour(s) >= until), "Not at this hour: " + where);
      assert(!weather || weather.includes(s.weather), "Not in " + s.weather + ": " + where);
      (seen[a.activity] ??= new Set()).add(place);
    });
  }
  // Each activity below turns up in more than half of these towns.
  for (let seed = 1; seed <= 60; seed++)
    withRandom(seeded(seed), () => {
      const s = T.fresh();
      note(s, seed);
      for (let i = 0; i < 20 * 48; i++) {
        T.tick(s);
        note(s, seed);
      }
    });
  for (const [text, { places }] of Object.entries(T.ACTIVITIES))
    assert.deepEqual(
      [...(seen[text] || [])].sort(),
      [...RETIRED, ...SANDBOX].includes(text) ? [] : [...places].sort(),
      "Where towns were seen " + text,
    );
  const s = T.fresh();
  T.tick(s, { ids: [0, 1], kind: "chat", loc: "workshop" });
  note(s, "staged");
  note(apply(s, { type: "gather" }, s.lastReal), "gathered");
  for (const text of SANDBOX) assert(seen[text], text);
});

test("each neighbor's own activities are defined where that neighbor does them", () => {
  for (const { name, job, favorite, work, pastime, routine } of T.PEOPLE) {
    for (const text of work)
      assert.deepEqual([T.activityInfo(text).kind, T.activityInfo(text).places], ["work", [job]]);
    // Whatever the weather, there is always something to work on.
    assert(work.filter((text) => !T.activityInfo(text).weather).length >= 3, name);
    const own = T.activityInfo(pastime);
    assert.deepEqual([own.kind, own.places], ["pastime", [favorite]], name);
    if (routine.late) assert.equal(T.activityInfo(routine.late).kind, "late", name);
    if (routine.early) assert(Object.hasOwn(T.ACTIVITIES, routine.early), name);
  }
  for (const [text, { kind, places }] of Object.entries(T.ACTIVITIES)) {
    assert.equal(kind === "rest", places.includes("home"), text + " is rest only at home");
    for (const loc of places)
      assert(loc === "home" || (Object.hasOwn(T.LOC, loc) && !isHome(loc)), text + ": " + loc);
  }
});

// Scott's choice for 3B.3B: only work, rest and a few indoor moments go inside. Those who
// work indoors also have one kind of work outside, so that they are seen more.
test("only work, rest and a few moments happen indoors", () => {
  const inside = Object.keys(T.ACTIVITIES).filter((text) => T.activityInfo(text).inside);
  const indoorWork = T.PEOPLE.filter((p) => ["bakery", "workshop", "library"].includes(p.job));
  assert.deepEqual(
    inside.sort(),
    [
      ...indoorWork.flatMap((p) => p.work.slice(0, 3)),
      "sleeping at home",
      "napping at home",
      "resting at home",
      "tinkering by lamplight",
      "reading by lamplight",
      "sharing a dry corner",
      "holding a candle",
    ].sort(),
  );
});

test("an activity without a definition is shown as written and never stops the town", () => {
  for (const text of [
    "joining Teatime tales",
    "exploring The Tinkery",
    "something from another version",
    "constructor",
    "__proto__",
    "",
    undefined,
  ]) {
    assert.deepEqual(T.activityInfo(text), { kind: "other", places: [] });
    const s = T.fresh();
    s.people[2].activity = text;
    withRandom(
      () => 0.99,
      () => T.tick(s),
    );
    assert.equal(s.people[2].activity, text);
    withRandom(seeded(3), () => {
      for (let i = 0; i < 48; i++) T.tick(s);
    });
    assert(T.valid(s));
    assert.notEqual(s.people[2].activity, text);
  }
});

test("an activity ends when its hour, its event or the night is over", () => {
  // With these rolls, a neighbor carries on unless something ends the activity.
  function next(text, hour, event, weather = "Clear") {
    const s = T.fresh(),
      otto = s.people[3];
    s.weather = weather;
    s.tick = 48 + hour * 2 - 1;
    Object.assign(otto, { activity: text, loc: T.activityInfo(text).places[0] });
    if (event) s.event = { id: event, until: s.tick + 9 };
    withRandom(
      () => 0.99,
      () => T.tick(s),
    );
    return otto.activity;
  }
  assert.equal(next("drinking tea", 10), "drinking tea");
  for (const text of [
    "stopping by for a warm roll",
    "tinkering by lamplight",
    "taking a walk in the moonlight",
    "browsing the market",
    "looking for the kitten",
    "watching the stars",
    "listening to the crickets",
  ])
    assert.notEqual(next(text, 10), text);
  assert.equal(next("stopping by for a warm roll", 9.5), "stopping by for a warm roll");
  assert.equal(next("browsing the market", 10, "market"), "browsing the market");
  assert.notEqual(next("browsing the market", 10, "puppy"), "browsing the market");
  // Daylight lasts until 7 PM here, and rain sends the butterflies home.
  assert.equal(next("counting butterflies", 18.5), "counting butterflies");
  assert.notEqual(next("counting butterflies", 19), "counting butterflies");
  assert.notEqual(next("counting butterflies", 10, null, "Rain"), "counting butterflies");
  assert.notEqual(
    next("cooling loaves by the door", 10, null, "Rain"),
    "cooling loaves by the door",
  );
  assert.equal(next("watching the stars", 21), "watching the stars");
  assert.notEqual(next("watching the stars", 21, null, "Cloudy"), "watching the stars");
});

// The hours and weather that Scott approved with the list of activities.
test("the activities that need an hour or weather are these, and no others", () => {
  const dry = ["Clear", "Cloudy", "Mist"],
    byDay = [6, 19, dry];
  const needs = Object.entries(T.ACTIVITIES)
    .filter(([, a]) => a.from !== undefined || a.until !== undefined || a.weather)
    .map(([text, { from, until, weather }]) => [text, [from, until, weather]]);
  assert.deepEqual(Object.fromEntries(needs), {
    "cooling loaves by the door": [undefined, undefined, dry],
    "floating a paper boat": [undefined, undefined, dry],
    "sketching the rooftops": [undefined, undefined, dry],
    "listening to the crickets": [19, undefined, dry],
    "watching the stars": [20, undefined, ["Clear"]],
    "counting butterflies": byDay,
    "feeding crumbs to the birds": byDay,
    "picking wildflowers": byDay,
    "winding up a tin bird": byDay,
    "flying a kite": byDay,
    "stopping for an early tea": [undefined, 6, undefined],
    "stopping by for a warm roll": [undefined, 10, undefined],
    "celebrating Founders’ Day": [undefined, 19, undefined],
  });
});

test("joining a tradition ends when its gathering does", () => {
  const joining = "joining Teatime tales";
  function next(day, hour) {
    const s = T.fresh();
    s.tick = (day - 1) * 48 + hour * 2 - 1;
    s.traditions = [
      {
        name: "Teatime tales",
        loc: "inn",
        every: 2,
        first: 1,
        hour: 15,
        founders: [0, 1],
        gatherings: 0,
        last: 1,
      },
    ];
    Object.assign(s.people[3], { activity: joining, loc: "inn" });
    withRandom(
      () => 0.99,
      () => T.tick(s),
    );
    return s.people[3].activity;
  }
  for (const hour of [15, 15.5, 16]) assert.equal(next(3, hour), joining, "" + hour);
  for (const hour of [14.5, 16.5, 17]) assert.notEqual(next(3, hour), joining, "" + hour);
  assert.notEqual(next(4, 15), joining, "Not on this day");
});

test("friendly moments fit the hour and the weather", () => {
  const clouds = "watched clouds and made up names for them",
    planting = "planted a row of flowers together";
  // What one pair shares in a few half-hours, in many towns.
  function topics(loc, hour, weather, event) {
    const found = new Set();
    for (let n = 1; n <= 24; n++) {
      const s = T.fresh();
      s.tick = 48 + hour * 2 - 1;
      s.weather = weather;
      if (event) s.event = { id: event, until: s.tick + 9 };
      withRandom(seeded(n), () => {
        for (let k = 0; k < (event ? 4 : 1); k++) {
          T.tick(s, { ids: [0, 2], kind: "moment", loc });
          found.add(s.social.at(-1).topic);
        }
      });
    }
    return found;
  }
  for (const weather of ["Clear", "Cloudy"]) assert(topics("square", 12, weather).has(clouds));
  for (const [hour, weather] of [
    [12, "Rain"],
    [12, "Mist"],
    [5, "Clear"],
    [19, "Clear"],
    [23, "Cloudy"],
  ]) {
    const at = topics("square", hour, weather);
    assert(!at.has(clouds), hour + " in " + weather);
    assert(at.size >= 2, "There is still a choice");
  }
  assert(topics("garden", 12, "Rain").has(planting));
  assert(!topics("garden", 21, "Clear").has(planting));
  // An event that already had its own moment picks from the others by turns.
  const market = topics("square", 20, "Clear", "market");
  assert(market.has("bought matching little wooden charms") && !market.has(clouds));
  assert.equal(market.size, 3);
});

test("a neighbor's pastime takes about half of their free time at its place", () => {
  const free = T.PEOPLE.map(() => [0, 0]);
  for (let seed = 1; seed <= 20; seed++)
    withRandom(seeded(seed), () => {
      const s = T.fresh();
      let before = [];
      for (let n = 0; n < 20 * 48; n++) {
        T.tick(s);
        s.people.forEach((a, i) => {
          const { kind } = T.activityInfo(a.activity),
            { from, until, weather, places } = T.activityInfo(T.PEOPLE[i].pastime);
          // Only when it begins, at a place, hour and weather that suit the pastime.
          if (a.activity === before[i] || a.loc !== places[0]) return;
          if (!["free", "pastime"].includes(kind) || T.hour(s) < from || T.hour(s) >= until) return;
          if (weather && !weather.includes(s.weather)) return;
          free[i][kind === "pastime" ? 1 : 0]++;
        });
        before = s.people.map((a) => a.activity);
      }
    });
  free.forEach(([other, own], i) => {
    const share = own / (own + other);
    assert(own + other > 40, T.PEOPLE[i].name + ": " + (own + other));
    assert(share > 0.3 && share < 0.65, T.PEOPLE[i].name + ": " + share);
  });
});

test("a solo outing is only accepted from a neighbor with that habit", () => {
  const from = (loc, ...names) => ({ loc, names });
  for (const [topic, { loc, names }] of Object.entries({
    "stopping for an early tea": from("inn", "Mara", "Finn"),
    "taking a walk in the moonlight": from("square", "Juniper", "Otto", "Bea", "Pip"),
    "tinkering by lamplight": from("workshop", "Otto"),
    "reading by lamplight": from("library", "Bea"),
    "mapping the moonlit square": from("square", "Pip"),
    "tending the moonflowers": from("garden", "Juniper"),
    "flying a kite": from("river"),
    "drinking tea": from("inn"),
  }))
    T.PEOPLE.forEach(({ name }, i) => {
      const s = T.fresh();
      s.tick = 68;
      s.outings = [{ kind: "outing", tick: 20, id: "outing-20", ids: [i], loc, topic }];
      assert.equal(T.valid(s), names.includes(name), name + ": " + topic);
      s.outings[0].loc = "bakery";
      assert(!T.valid(s), name + ": " + topic + " at the bakery");
    });
});

// The first change of mood with a cause, after one neighbor's traits are replaced.
function feels(i, traits, prepare, roll = 0.99) {
  const person = T.PEOPLE[i],
    before = { ...person };
  for (const name of ["solitary", "restless", "crowdShy", "rainproof"]) delete person[name];
  Object.assign(person, traits);
  try {
    const s = T.fresh();
    s.people.forEach((a) => (a.activity = "enjoying the fresh air"));
    prepare(s, s.people[i]);
    withRandom(
      () => roll,
      () => T.tick(s),
    );
    return s.people[i].cause;
  } finally {
    for (const name of Object.keys(person)) delete person[name];
    Object.assign(person, before);
  }
}
test("a trait works for whichever neighbor has it, not for a neighbor's number", () => {
  const alone = (s, a) => (a.alone = 1),
    bored = (s, a) => (a.repeating = 4),
    wet = (s, a) => {
      a.loc = "garden";
      s.weather = "Rain";
    },
    market = (s) => {
      // At noon everyone chooses again.
      s.tick = 23;
      s.event = { id: "market", until: 40 };
    };
  for (let i = 0; i < 6; i++) {
    const { name } = T.PEOPLE[i];
    assert.equal(feels(i, { solitary: true }, alone).kind, "solitude", name);
    assert.equal(feels(i, {}, alone), undefined, name);
    assert.equal(feels(i, { restless: true }, bored).delta, -5, name);
    assert.equal(feels(i, {}, bored).delta, -2, name);
    assert.equal(feels(i, { rainproof: true }, wet).delta, -1, name);
    assert.equal(feels(i, {}, wet).delta, -3, name);
    assert.equal(feels(i, { crowdShy: true }, market, 0.5).kind, "bustle", name);
    assert.notEqual(feels(i, {}, market, 0.5)?.kind, "bustle", name);
  }
  const having = (trait) => T.PEOPLE.filter((p) => p[trait]).map((p) => p.name);
  assert.deepEqual(having("solitary"), ["Finn", "Bea"]);
  assert.deepEqual(having("restless"), ["Pip"]);
  assert.deepEqual(having("crowdShy"), ["Bea"]);
  assert.deepEqual(having("rainproof"), ["Juniper"]);
});
test("an umbrella is a likelihood, by habit, kind of rain and mood, and never a certainty", () => {
  const { PEOPLE, LOC, hasUmbrella } = Town,
    places = Object.keys(LOC);
  // How often a neighbor has one over many days and places. No dice of the town's are thrown.
  const often = (i, mood, storm) =>
    withRandom(
      () => assert.fail("An umbrella must not use the town's random numbers"),
      () => {
        let yes = 0;
        for (let day = 0; day < 400; day++)
          for (const loc of places) {
            const people = PEOPLE.map(() => ({ loc, mood }));
            const event = storm ? { id: "rain" } : null;
            const s = { tick: day * 48, weather: "Rain", event, people };
            yes += hasUmbrella(s, i);
            assert(!hasUmbrella({ ...s, weather: "Cloudy" }, i));
          }
        return yes / (400 * places.length);
      },
    );
  for (const [i, { name, umbrella }] of PEOPLE.entries()) {
    assert(umbrella.storm > umbrella.rain, name + " minds a rainstorm more");
    for (const [storm, chance] of [umbrella.rain, umbrella.storm].entries()) {
      const label = name + (storm ? " in a storm" : " in rain"),
        [grumpy, content, delighted] = [10, 70, 95].map((mood) => often(i, mood, storm));
      assert(Math.abs(content - chance) < 0.03, label + ": " + content);
      assert(grumpy > content && content >= delighted, label);
      for (const share of [grumpy, content, delighted]) assert(share > 0.02 && share < 0.98, label);
    }
  }
  // Each has a roll of their own. Mara and Bea have almost the same habit, and still differ.
  let differ = 0;
  for (let day = 0; day < 400; day++) {
    const people = PEOPLE.map(() => ({ loc: "square", mood: 70 })),
      s = { tick: day * 48, weather: "Rain", event: null, people };
    differ += hasUmbrella(s, 0) !== hasUmbrella(s, 4);
  }
  assert(differ > 400 * 0.25 && differ < 400 * 0.45, "Days apart: " + differ);
});
test("whether someone has an umbrella holds while they stay, and changes nothing", () =>
  withRandom(seeded(5), () => {
    const s = Town.fresh();
    s.weather = "Rain";
    const before = JSON.stringify(s),
      all = () => s.people.map((_, i) => Town.hasUmbrella(s, i)),
      first = all();
    for (let n = 0; n < 5; n++) assert.deepEqual(all(), first);
    assert.equal(JSON.stringify(s), before);
    // Later that day, in the same place and mood.
    s.tick += 3;
    assert.equal(Town.day(s), 1);
    assert.deepEqual(all(), first);
  }));
