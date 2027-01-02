const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
const T = globalThis.Town,
  { LOC, fresh } = T;
const {
  ROADS,
  BUILDINGS,
  DOORS,
  FOUNTAIN,
  FENCE,
  PLACES,
  STANDS,
  route,
  create,
  advance,
  whoIsAt,
  encounterCues,
} = require("../public/motion");
const { seeded, withRandom } = require("./support/random");
const at = (loc) => [LOC[loc].x, LOC[loc].y],
  where = (p) => [p.x, p.y];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const between = (a, b) => (p) => Math.abs(dist(a, p) + dist(p, b) - dist(a, b)) < 0.001;
const onRoad = (p) =>
  ROADS.some(({ points }) => points.slice(1).some((b, i) => between(points[i], b)(p)));
const inFence = ([x, y]) => x > FENCE.left && x < FENCE.right && y > FENCE.top && y < FENCE.bottom;
// Into or out of the garden beds, anywhere but at the gate.
const overFence = (a, b) =>
  inFence(a) !== inFence(b) &&
  !(b[0] > FENCE.gate[0] && b[0] < FENCE.gate[1] && Math.abs(b[1] - FENCE.bottom) < 5);
const inFountain = ([x, y]) =>
  ((x - FOUNTAIN.x) / FOUNTAIN.width) ** 2 + ((y - FOUNTAIN.y) / FOUNTAIN.height) ** 2 < 1;
const indoors = (activity) => !!T.activityInfo(activity).inside;
const spots = (loc) =>
  Object.values(PLACES[loc])
    .flat(2)
    .filter((p) => p.length === 3);
const fountain = PLACES.square.fountain.flat().map((p) => p.slice(0, 2));
// Six neighbors who all do the same.
const everyone = (loc, activity) =>
  T.PEOPLE.map((_, i) => ({ loc: loc === "home" ? "home" + i : loc, activity }));
// Lets this much real time pass, in frames of a tenth of a second.
function watch(positions, people, seconds, each = () => {}, speed = 1) {
  for (let n = 0; n < seconds * 10; n++) {
    const before = positions.map(where);
    advance(positions, people, LOC, 100, speed, false);
    each(before);
  }
}

test("every trip between places follows the roads, around the fountain and the garden fence", () => {
  for (const a of Object.keys(LOC))
    for (const b of Object.keys(LOC)) {
      if (a === b) continue;
      const points = route(at(a), at(b)),
        trip = a + " to " + b;
      assert.deepEqual(points.at(-1), at(b));
      [at(a), ...points].slice(0, -1).forEach((from, i) => {
        const to = points[i];
        for (let n = 0; n <= 10; n++) {
          const p = [
            from[0] + ((to[0] - from[0]) * n) / 10,
            from[1] + ((to[1] - from[1]) * n) / 10,
          ];
          assert(!inFountain(p), trip + " through the fountain");
          assert(!inFence(p), trip + " through the garden");
          // Only the ways around those two are not painted roads.
          const around = dist(p, [498, 310]) < 60 || dist(p, [790, 190]) < 65;
          assert(onRoad(p) || around, trip + " left the road at " + p);
        }
      });
    }
});
test("every place has room for all six, and what the list says about an activity can happen", () => {
  assert.deepEqual(
    Object.keys(PLACES).sort(),
    Object.keys(LOC)
      .filter((loc) => !loc.startsWith("home"))
      .sort(),
  );
  for (const loc of Object.keys(PLACES)) {
    const all = spots(loc);
    assert(all.length >= 6, loc);
    all.forEach((a, i) => {
      assert([-1, 0, 1].includes(a[2]), loc);
      assert(dist(a, at(loc)) <= 120, loc + ": too far away at " + a);
      // Far enough apart to tell neighbors from each other, and to tap one of them.
      for (const b of all.slice(i + 1)) assert(dist(a, b) >= 25, loc + ": " + a + " and " + b);
    });
  }
  for (const [text, { at: group, stay, roam, ...rest }] of Object.entries(STANDS)) {
    assert(Object.hasOwn(T.ACTIVITIES, text), "Not an activity: " + text);
    const { places } = T.ACTIVITIES[text];
    if (group)
      assert(
        places.some((loc) => Object.hasOwn(PLACES[loc], group)),
        text,
      );
    assert(!(stay && roam), text);
    for (const seconds of [stay, roam]) assert(seconds === undefined || seconds >= 3, text);
    assert.deepEqual(rest, rest.thinks ? { thinks: true } : {}, text);
  }
});
test("six neighbors at any activity each find a spot of their own, walk there and stay on foot", () => {
  for (const [activity, { places }] of Object.entries(T.ACTIVITIES))
    for (const loc of places) {
      if (loc === "home") continue;
      const label = activity + " at " + loc;
      // Everyone starts from home, and two change their minds on the way.
      const people = everyone("home", "sleeping at home"),
        positions = create(people, LOC),
        known = spots(loc).map((p) => p.slice(0, 2));
      people.forEach((a, i) => Object.assign(a, { loc: i < 2 ? "river" : loc, activity }));
      // Indoors there is one door for everyone, and nobody is left standing at it.
      const inside = indoors(activity);
      const apart = () => {
        const taken = positions.flatMap((p) => (p.spot === DOORS[p.loc] ? [] : [p.spot.join()]));
        assert.equal(new Set(taken).size, taken.length, label);
      };
      watch(positions, people, 2, apart, 12);
      for (const i of [0, 1]) people[i].loc = loc;
      watch(
        positions,
        people,
        50,
        (before) => {
          apart();
          positions.forEach((p, i) => {
            assert(dist(before[i], where(p)) <= 4.601, label + ": jumped");
            assert(!inFountain(where(p)), label + ": in the fountain");
            assert(!overFence(before[i], where(p)), label + ": over the fence");
          });
        },
        12,
      );
      positions.forEach((p) => {
        assert(p.arrived, label);
        assert.equal(p.inside, inside, label);
        if (inside) assert.deepEqual(where(p), DOORS[loc], label);
        else if (!p.moving)
          assert(
            known.some((spot) => dist(spot, where(p)) < 0.001),
            label,
          );
      });
    }
});
test("each activity is done where it belongs", () => {
  const belongs = (text, loc, fits, neighbors = 2) => {
    const people = everyone(loc, text).slice(0, neighbors);
    for (const p of create(people, LOC)) assert(fits(where(p)), text + " at " + where(p));
  };
  const inBeds = ([x, y]) => x > 671 && x < 791 && y > 123 && y < 191,
    // On the dock, or on the bank with dry feet. The river begins at about 535.
    byWater = ([x, y]) => (x > 485 && x < 524 ? y > 540 && y < 587 : y > 520 && y <= 536);
  for (const text of ["casting a line", "skipping stones", "watching fireflies"])
    belongs(text, "river", byWater, 6);
  // Fishing starts on the dock, out over the water.
  belongs("casting a line", "river", ([x, y]) => x > 485 && x < 524 && y > 540 && y < 587);
  for (const text of ["planting bulbs", "watering seedlings", "saving seeds"])
    belongs(text, "garden", inBeds);
  for (const text of ["admiring flowers", "looking for the puppy", "joining The Seed Swap"])
    belongs(text, "garden", (p) => !inBeds(p));
  for (const text of ["watching the fountain", "gathering in the square"])
    belongs(text, "square", (p) => dist(p, [498, 312]) < 60);
  for (const text of ["feeding crumbs to the birds", "drawing a treasure map"])
    belongs(text, "square", (p) => dist(p, [498, 312]) > 60);
  belongs("taking some space", "square", (p) => dist(p, [498, 312]) > 60);
});
test("a new place or a change of mind is walked to step by step, never jumped to", () => {
  const town = fresh(),
    p = create(town.people, LOC);
  const go = (loc, activity) => {
    Object.assign(town.people[0], { loc, activity });
    const before = where(p[0]);
    advance(p, town.people, LOC, 100, 1, false);
    assert.ok(dist(before, where(p[0])) <= 2.301);
    assert.equal(p[0].arrived, false);
    assert.equal(p[0].moving, true);
  };
  const arrive = () => {
    for (let i = 0; i < 1000 && !p[0].arrived; i++) advance(p, town.people, LOC, 100, 1, false);
    assert.equal(p[0].arrived, true);
    assert.equal(p[0].moving, false);
    assert.deepEqual(where(p[0]), p[0].spot.slice(0, 2));
    assert(spots(town.people[0].loc).includes(p[0].spot));
  };
  go("river", "enjoying the water");
  watch(p, town.people, 4);
  go("inn", "drinking tea");
  arrive();
  // Something else at the same place keeps a spot that fits, and only then.
  const tea = p[0].spot;
  town.people[0].activity = "listening to conversation";
  watch(p, town.people, 5);
  assert.equal(p[0].spot, tea);
  go("river", "casting a line");
  arrive();
  const dock = where(p[0]);
  town.people[0].activity = "comparing river stones";
  advance(p, town.people, LOC, 100, 1, false);
  assert.deepEqual([p[0].arrived, p[0].moving], [true, true]);
  assert(dist(dock, where(p[0])) <= 2.601);
  assert.notDeepEqual(p[0].spot.slice(0, 2), dock);
});
test("some activities stay put, some move now and then, and strolls keep going", () => {
  const visits = (activity, loc, seconds) => {
    const people = everyone(loc, activity).slice(0, 3),
      snapshot = JSON.stringify(people),
      positions = create(people, LOC),
      seen = positions.map(() => new Set()),
      walked = [0, 0, 0];
    watch(positions, people, seconds, (before) =>
      positions.forEach((p, i) => {
        seen[i].add(p.spot);
        walked[i] += dist(before[i], where(p));
        assert(dist(before[i], where(p)) <= 2.601, "jumped");
        assert(dist(where(p), at(loc)) <= 120, "left the neighborhood");
      }),
    );
    assert.equal(JSON.stringify(people), snapshot, "Moving about decides nothing");
    return { spots: Math.min(...seen.map((s) => s.size)), walked: Math.min(...walked) };
  };
  for (const [activity, loc] of [
    ["casting a line", "river"],
    ["reading a book", "library"],
    ["drinking tea", "inn"],
    ["joining Tea at Three", "inn"],
  ])
    assert.deepEqual(visits(activity, loc, 120), { spots: 1, walked: 0 }, activity);
  const beds = visits("watering seedlings", "garden", 60);
  assert(beds.spots >= 3 && beds.spots <= 6);
  for (const [activity, loc] of [
    ["strolling around", "square"],
    ["looking for the puppy", "garden"],
  ]) {
    const stroll = visits(activity, loc, 60);
    assert(stroll.spots >= 5 && stroll.walked > 300, activity);
  }
});
test("a lived week keeps everyone on their feet, apart, and out of the fountain", () => {
  withRandom(seeded(5), () => {
    const town = fresh(),
      positions = create(town.people, LOC),
      cues = encounterCues();
    while (town.tick < 7 * 48) {
      const last = town.tick,
        id = town.socialSeq ?? 0;
      T.tick(town);
      cues.observe(town, last, id);
      const snapshot = JSON.stringify(town);
      for (let n = 0; n < 250; n++) {
        const before = positions.map(where);
        advance(positions, town.people, LOC, 100, 12, false, false, cues.participants(town));
        positions.forEach((p, i) => {
          assert(dist(before[i], where(p)) <= 4.601, "jumped");
          assert(!inFountain(where(p)), "in the fountain");
        });
      }
      const taken = positions.flatMap((p) => (p.spot === DOORS[p.loc] ? [] : [p.spot.join()]));
      assert.equal(new Set(taken).size, taken.length);
      assert(positions.every((p) => p.arrived || p.moving));
      // Everyone who should be indoors is, unless they were wanted outside or are on the way.
      positions.forEach((p, i) => {
        if (p.inside) assert(indoors(town.people[i].activity));
      });
      assert.equal(JSON.stringify(town), snapshot);
    }
  });
});
test("resting at home happens indoors, and another way of resting is no reason to get up", () => {
  const town = fresh();
  Object.assign(town.people[0], { loc: "home0", activity: "napping at home" });
  const p = create(town.people, LOC);
  assert.equal(p[0].inside, true, "A town that opens with someone asleep has them in already");
  town.people[0].activity = "sleeping at home";
  watch(p, town.people, 2, (before) => assert.deepEqual(p.map(where)[0], before[0]));
  assert.deepEqual([p[0].inside, p[0].moving], [true, false]);
  // Anything else at home is done out front.
  town.people[0].activity = "out for a visit";
  advance(p, town.people, LOC, 100, 1, false);
  assert.equal(p[0].inside, false);
  watch(p, town.people, 10);
  const before = JSON.stringify(p[0]);
  watch(p, town.people, 10);
  assert.equal(JSON.stringify(p[0]), before);
  assert(dist(where(p[0]), at("home0")) <= 8.001);
});
test("work and rest happen behind a door, and visitors stay out front", () => {
  const people = T.PEOPLE.map(() => ({ loc: "square", activity: "watching the fountain" }));
  Object.assign(people[0], { loc: "bakery", activity: "kneading dough" });
  Object.assign(people[1], { loc: "bakery", activity: "stopping by for a warm roll" });
  const town = { people },
    p = create(
      people.map(() => ({ loc: "square", activity: "watching the fountain" })),
      LOC,
    );
  const here = () => whoIsAt("bakery", town, p);
  advance(p, people, LOC, 100, 1, false);
  assert.deepEqual(here(), { inside: [], front: [] }, "On the way is not there yet");
  watch(p, people, 60);
  assert.deepEqual(here(), { inside: [0], front: [1] });
  assert.deepEqual(where(p[0]), DOORS.bakery);
  // Work elsewhere starts with a walk out of the door, not a jump.
  people[0].loc = "library";
  people[0].activity = "mending old pages";
  watch(p, people, 2, (before) => assert(dist(before[0], where(p[0])) <= 4.601));
  assert.deepEqual([p[0].inside, here().inside], [false, []]);
  watch(p, people, 60);
  assert.deepEqual([p[0].inside, whoIsAt("library", town, p).inside], [true, [0]]);
  // Opening the town again, or catching up, finds everyone where they belong.
  const again = create(people, LOC);
  assert.deepEqual(
    again.map((q) => q.inside),
    [true, false, false, false, false, false],
  );
  // With reduced motion they are simply there.
  Object.assign(people[2], { loc: "workshop", activity: "sorting brass gears" });
  advance(again, people, LOC, 100, 1, false, true);
  assert.deepEqual([again[2].inside, again[2].moving], [true, false]);
});
test("a talk brings someone to the door for its bubble, and then they go back in", () => {
  for (const reduced of [false, true]) {
    const town = fresh();
    town.tick = 20;
    town.people.forEach((a) => Object.assign(a, { loc: "square", activity: "drinking tea" }));
    Object.assign(town.people[0], { loc: "bakery", activity: "kneading dough" });
    Object.assign(town.people[1], { loc: "bakery", activity: "stopping by for a warm roll" });
    town.social = [{ id: 1, kind: "moment", ids: [1, 0], tick: 20, loc: "bakery" }];
    const cues = encounterCues(),
      p = create(town.people, LOC);
    assert.equal(p[0].inside, true);
    cues.observe(town, 19, 0);
    let shown = 0;
    for (let now = 0; now < 60000; now += 100) {
      advance(p, town.people, LOC, 100, 1, false, reduced, cues.participants(town));
      if (!cues.visible(town, p, LOC, now).length) continue;
      shown += 100;
      assert.deepEqual([p[0].inside, p[1].inside], [false, false], "Seen while the bubble shows");
    }
    assert.equal(shown, 30000);
    assert.deepEqual([p[0].inside, p[1].inside], [true, false]);
  }
});
test("doors, the fountain and the fence are where they are painted", () => {
  for (const [loc, { x, y, size }] of Object.entries(BUILDINGS)) {
    const [doorX, doorY] = DOORS[loc];
    assert(Math.abs(doorX - x) <= 10 * size && doorY > y && doorY < y + 20 * size, loc);
    // Each is a few steps from where its place is.
    assert(dist(DOORS[loc], at(loc)) < 45, loc);
  }
  assert.deepEqual(
    Object.keys(BUILDINGS).sort(),
    Object.keys(LOC)
      .filter((loc) => !["square", "garden", "river"].includes(loc))
      .sort(),
  );
});
test("pause freezes movement and reduced motion uses stable destination positions", () => {
  const town = fresh(),
    p = create(town.people, LOC);
  Object.assign(town.people[0], { loc: "river", activity: "strolling around" });
  advance(p, town.people, LOC, 100, 1, false);
  const before = JSON.stringify(p);
  advance(p, town.people, LOC, 100, 1, true);
  assert.equal(JSON.stringify(p), before);
  advance(p, town.people, LOC, 100, 1, false, true);
  const reduced = JSON.stringify(p);
  for (let i = 0; i < 300; i++) advance(p, town.people, LOC, 100, 1, false, true);
  assert.equal(JSON.stringify(p), reduced);
  assert.equal(p[0].moving, false);
  assert.deepEqual(where(p[0]), p[0].spot.slice(0, 2));
  assert(spots("river").includes(p[0].spot));
});
test("two pairs in the garden at once come from the beds by the gate", () => {
  const people = everyone("garden", "planting bulbs"),
    positions = create(people, LOC),
    plans = new Map(
      [-33, 33].flatMap((offset, k) => [
        [2 * k, { side: -1, offset, kind: "apology" }],
        [2 * k + 1, { side: 1, offset, kind: "apology" }],
      ]),
    );
  // One of them has nearly reached the gate already.
  Object.assign(positions[3], { x: 731, y: 186 });
  for (const meeting of [plans, null])
    for (let n = 0; n < 300; n++) {
      const before = positions.map(where);
      advance(positions, people, LOC, 100, 1, false, false, meeting);
      positions.forEach((p, i) => assert(!overFence(before[i], where(p)), "At " + where(p)));
    }
  assert(positions.every((p) => p.arrived && inFence(where(p))));
});
test("with reduced motion, pausing moves nobody who is in place, and a pair stays together", () => {
  const people = everyone("garden", "admiring flowers"),
    p = create(people, LOC),
    plans = new Map([
      [0, { side: -1, offset: 0, kind: "repair" }],
      [2, { side: 1, offset: 0, kind: "repair" }],
    ]);
  advance(p, people, LOC, 100, 1, false, true, plans);
  const together = p.map(where);
  assert(dist(together[0], together[2]) < 60);
  // The bubble ends with the pause.
  advance(p, people, LOC, 100, 1, true, true, null);
  assert.deepEqual(p.map(where), together);
  // A choice made while paused still counts, and ordinary life brings them back to their spots.
  Object.assign(people[2], { loc: "river", activity: "casting a line" });
  people[5].activity = "watering seedlings";
  advance(p, people, LOC, 100, 1, true, true, null);
  assert(inFence(where(p[5])));
  assert.deepEqual(where(p[0]), together[0]);
  assert(spots("river").includes(p[2].spot));
  assert.deepEqual(where(p[2]), p[2].spot.slice(0, 2));
  advance(p, people, LOC, 100, 1, false, true, null);
  assert.deepEqual(where(p[0]), p[0].spot.slice(0, 2));
  // Asking for reduced motion while someone is on their way puts them in place.
  Object.assign(people[3], { loc: "inn", activity: "drinking tea" });
  advance(p, people, LOC, 100, 1, false);
  assert(p[3].moving);
  advance(p, people, LOC, 100, 1, true, true, null);
  assert.deepEqual(where(p[3]), p[3].spot.slice(0, 2));
});

// Six neighbors in place, and what has just been recorded about some of them.
function feeling(causes, activity = "drinking tea") {
  const town = fresh();
  town.tick = 30;
  Object.assign(town, { people: town.people.map((a) => ({ ...a, loc: "inn", activity })) });
  for (const [i, kind, delta, tick = 30] of causes) town.people[i].cause = { tick, kind, delta };
  const cues = encounterCues(),
    positions = create(town.people, LOC);
  const show = (now) =>
    cues.thoughts(town, positions, now).map(({ i, kind, cause }) => [i, kind, cause].join(" "));
  return { town, cues, positions, show };
}
test("a strong feeling shows for ten seconds, once its neighbor is in place", () => {
  // Moods are not whole numbers, so a change of 5 can be recorded as just under it.
  const { town, cues, positions, show } = feeling([
    [0, "achievement", 9],
    [1, "favorite", 5 - 1e-12],
    [2, "setback", -10],
    [3, "boredom", -3],
    [4, "fatigue", -5],
    [5, "setback", -10, 29],
  ]);
  const before = JSON.stringify(town);
  assert.deepEqual(show(0), [], "Nothing before the half-hour was seen to pass");
  cues.observe(town, 29, 0);
  positions[2].moving = true;
  // Small changes, tiredness and older causes are left out.
  const first = ["0 proud achievement", "1 glad favorite"];
  assert.deepEqual(show(1000), first);
  positions[2].moving = false;
  assert.deepEqual(show(4000), [...first, "2 upset setback"]);
  // It goes along to the next spot instead of blinking, but not on a trip.
  positions[1].moving = true;
  assert.deepEqual(show(5000), [...first, "2 upset setback"]);
  positions[1].arrived = false;
  assert.deepEqual(show(6000), [first[0], "2 upset setback"]);
  Object.assign(positions[1], { moving: false, arrived: true });
  assert.deepEqual(show(11000), ["2 upset setback"]);
  assert.deepEqual(show(14000), []);
  assert.deepEqual(show(15000), []);
  assert.equal(JSON.stringify(town), before);
  // Nothing old is replayed by a jump, a refresh, a pause or the next half-hour.
  for (const [last, skip, paused] of [
    [26, false, false],
    [29, true, false],
    [29, false, true],
  ]) {
    Object.assign(town, { paused });
    cues.observe(town, last, 0, skip);
    town.paused = false;
    assert.deepEqual(show(20000), []);
  }
  cues.observe(town, 29, 0);
  town.tick++;
  assert.deepEqual(show(21000), []);
  town.tick--;
  cues.observe(town, 29, 0);
  cues.clear();
  assert.deepEqual(show(22000), []);
});
test("the walk to a talk leaves most of the half-hour for its bubble, even at 12×", () => {
  const half = 25000;
  let encounters = 0,
    seconds = 0;
  for (const seed of [1, 2, 3])
    withRandom(seeded(seed), () => {
      const town = fresh(),
        cues = encounterCues(),
        positions = create(town.people, LOC);
      while (town.tick < 160) {
        const { tick, socialSeq = 0 } = town;
        T.tick(town);
        cues.observe(town, tick, socialSeq);
        encounters += (cues.participants(town)?.size ?? 0) / 2;
        for (let now = 0; now < half; now += 100) {
          advance(positions, town.people, LOC, 100, 12, false, false, cues.participants(town));
          seconds += cues.visible(town, positions, LOC, now).length / 10;
        }
      }
    });
  assert(encounters > 200);
  assert(seconds / encounters > 19, (seconds / encounters).toFixed(2) + " seconds each");
});
test("an encounter always comes before a feeling or a thought", () => {
  const { town, cues, positions, show } = feeling(
    [[0, "setback", -10]],
    "investigating the letter",
  );
  town.social = [{ id: 1, kind: "moment", ids: [0, 1], tick: 30, loc: "inn" }];
  cues.observe(town, 29, 0);
  const bubbles = (now) => {
    advance(positions, town.people, LOC, 0, 1, false, true, cues.participants(town));
    return cues.visible(town, positions, LOC, now).length;
  };
  const seen = new Set();
  for (let now = 0; now < 29000; now += 500) {
    assert.equal(bubbles(now), 1);
    for (const n of show(now)) seen.add(n);
  }
  assert.deepEqual([...seen].sort(), ["2 thinking ", "3 thinking ", "4 thinking ", "5 thinking "]);
});
test("a thought comes now and then, only to those with something to think about", () => {
  const { cues, positions, town, show } = feeling([], "writing town history");
  Object.assign(town.people[5], { activity: "drinking tea" });
  let shown = 0,
    together = 0;
  for (let now = 0; now < 240000; now += 1000) {
    const now6 = show(now);
    assert(!now6.some((n) => n.startsWith("5")));
    shown += now6.length;
    together = Math.max(together, now6.length);
  }
  // A sixth of the time, for each of the five.
  assert.equal(shown, 200);
  assert(together <= 2);
  const at0 = show(0);
  assert.deepEqual(at0, ["0 thinking "]);
  positions[0].moving = true;
  assert.deepEqual(show(0), []);
  positions[0].moving = false;
  town.paused = true;
  assert.deepEqual(cues.thoughts(town, positions, 0), []);
});
test("a yawn on the way home turns into sleep, which lasts and also shows while paused", () => {
  const { cues, positions, town, show } = feeling([[1, "setback", -10]]);
  town.people.forEach(
    (a, i) => i > 1 && Object.assign(a, { activity: "listening to conversation" }),
  );
  Object.assign(town.people[0], { loc: "home0", activity: "sleeping at home" });
  Object.assign(town.people[1], { loc: "home1", activity: "napping at home" });
  const walk = (seconds) => {
    for (let n = 0; n < seconds * 10; n++)
      advance(positions, town.people, LOC, 100, 12, false, false, null);
  };
  walk(1);
  assert.deepEqual(show(0), ["0 tired ", "1 tired "]);
  walk(60);
  assert.deepEqual(show(1000), ["0 asleep ", "1 napping "]);
  assert.deepEqual(show(500000), ["0 asleep ", "1 napping "]);
  town.paused = true;
  assert.deepEqual(show(500000), ["0 asleep ", "1 napping "]);
  town.paused = false;
  // A strong feeling comes first, for its few seconds.
  cues.observe(town, 29, 0);
  assert.deepEqual(show(600000), ["0 asleep ", "1 upset setback"]);
  assert.deepEqual(show(611000), ["0 asleep ", "1 napping "]);
  town.people[0].activity = "starting the day";
  walk(1);
  assert.deepEqual(show(620000), ["1 napping "]);
});
