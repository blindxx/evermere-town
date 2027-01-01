const test = require("node:test"),
  assert = require("node:assert/strict");
const { validImport, processTown, BASE_MS } = require("../lib/cloud-town");
const { openLocalStore } = require("../public/sandbox");
const { pairHistory, linkedHistory } = require("../public/guide");
const { encounterCues, create, advance } = require("../public/motion");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;
function run(tick = 162, seed = 14) {
  return withRandom(seeded(seed), () => {
    const s = T.fresh();
    while (s.tick < tick) T.tick(s);
    return s;
  });
}
// The first seeded town with a record that fits. Any change to the town's rules
// moves its records, so look for what happened and never for a record's number.
function find(fits, tick = 130) {
  for (let seed = 1; seed <= 100; seed++) {
    const s = run(tick, seed),
      e = s.social?.find((e) => fits(e, s));
    if (e) return { s, e };
  }
  assert.fail("No seeded town has a record where " + fits);
}
// One half-hour in which every roll is the same, with an optional staged pair.
const step = (s, roll, staged) =>
  withRandom(
    () => roll,
    () => T.tick(s, staged),
  );
// Otto and Pip, long-standing rivals, argue at the inn. With every roll the
// same, Otto then picks a free place, and Pip is already there.
function strained() {
  const s = T.fresh();
  s.rel["3-5"] = -80;
  s.tick = 36;
  step(s, 0.99, { kind: "dispute", ids: [3, 5], loc: "inn" });
  const unaware = forget(s);
  step(unaware, 0.1);
  s.people[5].loc = unaware.people[3].loc;
  return s;
}
// The same town saved by a version that kept no social history.
function forget(town) {
  const s = structuredClone(town);
  delete s.social;
  delete s.socialSeq;
  for (const m of [...s.news, ...s.people.flatMap((p) => p.mem)]) delete m.socialId;
  return s;
}
// An argument at the bakery while two others chat in the garden.
function busy() {
  const s = T.fresh();
  s.people[0].loc = "garden";
  step(s, 0.99, { kind: "dispute", ids: [3, 5], loc: "bakery" });
  assert.deepEqual([s.social.length, s.chats.length], [1, 1]);
  return s;
}
// Everyone in place at once, as with reduced motion, and each pair face to face.
const inPlace = (q, s, pos = create(s.people, T.LOC)) => {
  advance(pos, s.people, T.LOC, 0, 1, false, true, q.participants(s));
  return pos;
};
function readLocal(s) {
  return openLocalStore({ getItem: () => JSON.stringify(s) }, "preview:test").sync();
}
test("quiet moments, friendship and rivalry share a cause with memories and any headlines", () => {
  for (const [fits, label] of [
    [(e, s) => e.kind === "moment" && !s.news.some((x) => x.socialId === e.id)],
    [(e) => e.kind === "moment" && e.bonds[0][2] < 35 && e.bonds[0][3] >= 35, /new friendship/],
    [(e) => e.kind === "dispute" && e.bonds[0][2] >= -35 && e.bonds[0][3] < -35, /rivalry/],
  ]) {
    // The same moment may also have started a tradition, with its own story.
    const { s, e } = find(fits),
      stories = s.news.filter((x) => x.socialId === e.id && x.kind !== "Town traditions");
    for (const i of e.ids)
      assert.equal(s.people[i].mem.filter((x) => x.socialId === e.id).length, 1);
    assert.equal(stories.length, label ? 1 : 0);
    if (!label) continue;
    assert.match(stories[0].title, label);
    assert.doesNotMatch(stories[0].body, /avoid/);
  }
});
test("same free choice with and without recorded history, no invented past on v1", () => {
  const s = strained(),
    legacy = forget(s),
    dispute = s.social[0],
    from = s.people[5].loc;
  assert(validImport(legacy));
  assert.equal(readLocal(legacy).status, "saved");
  assert.match(pairHistory(legacy, T, String, 3, 5), /No recent record/);
  step(s, 0.1);
  step(legacy, 0.1);
  assert.equal(legacy.people[3].loc, from);
  assert.notEqual(s.people[3].loc, from);
  const choices = () => s.social.filter((e) => e.kind === "space" && e.source === dispute.id),
    [choice] = choices();
  assert.equal(choices().length, 1);
  assert.deepEqual(choice.ids, [3, 5]);
  assert.equal(choice.from, from);
  assert.equal(choice.loc, s.people[3].loc);
  assert.equal(choice.source, dispute.id);
  // Keeping a distance changes where they go, not how they feel about it.
  const score = dispute.bonds[0][3];
  assert.deepEqual(choice.bonds, [[3, 5, score, score]]);
  assert.equal(s.rel["3-5"], score);
  assert.equal(legacy.rel["3-5"], score);
  // He keeps his distance once. Then he goes there, even with Pip around.
  s.people[5].loc = from;
  step(s, 0.1);
  assert.equal(s.people[3].loc, from);
  assert.equal(choices().length, 1);
  assert(validImport(s));
});
test("dispute, taking space, intervening drift and a repair are traceable from both profiles", () => {
  const s = strained();
  step(s, 0.1);
  while (s.tick % 48) step(s, 0.99);
  step(s, 0.99, { kind: "moment", ids: [3, 5], loc: "inn" });
  step(s, 0.99, { kind: "repair", ids: [3, 5], loc: "garden" });
  assert(validImport(s));
  const shared = s.social.filter((e) => e.bonds.some(([a, b]) => T.pair(a, b) === "3-5")),
    repair = shared.at(-1);
  assert.deepEqual(
    shared.map((e) => e.kind),
    ["dispute", "space", "drift", "moment", "repair"],
  );
  assert.equal(repair.source, shared[0].id);
  const [, , before, after] = repair.bonds[0];
  assert.equal(after, before + 13);
  assert(after < -35);
  const profile = pairHistory(s, T, String, 3, 5);
  assert.equal(profile, pairHistory(s, T, String, 5, 3));
  for (const e of shared)
    assert.equal(profile.split('data-encounter="' + e.id + '"').length, 2, e.kind);
  for (const item of [s.news[0], s.people[3].mem[0], s.people[5].mem[0]]) {
    assert.equal(item.socialId, repair.id);
    if (item.title) {
      assert.match(item.body, /strain eased, though they remained rivals/);
      assert.equal(linkedHistory(s, T, String, item), "");
    } else
      assert.match(linkedHistory(s, T, String, item), /tension eased, though they remained rivals/);
  }
});
test("gatherings have a single record for all participants, drift is separate, mood stays bounded", () => {
  const s = run(1456, 2);
  assert.equal(s.social.length, 128);
  assert(s.socialSeq > 128);
  const group = s.social.find((e) => e.kind === "gathering" && e.ids.length >= 3);
  assert(group);
  assert.equal(group.bonds.length, (group.ids.length * (group.ids.length - 1)) / 2);
  assert.equal(
    s.news.filter((x) => x.socialId === group.id && x.kind === "Town traditions").length,
    1,
  );
  assert(s.social.some((e) => e.kind === "drift" && e.tick % 48 === 0));
  // Making amends near the top stops at 100, whatever its usual effect.
  Object.assign(s.people[2], { mood: 99, energy: 80 });
  step(s, 0.99, { kind: "repair", ids: [2, 3], loc: "garden" });
  const [before, after] = s.social.at(-1).moods[0];
  assert(before < 100);
  assert.equal(after, 100);
  assert(validImport(s));
  assert.deepEqual(readLocal(s).town, s);
  const old = s.news.find((x) => x.socialId && x.socialId < s.social[0].id);
  assert(old.body);
  assert.equal(linkedHistory(s, T, String, old), "");
});
test("response versions on gatherings and taking space are rejected without throwing", () => {
  for (const kind of ["gathering", "space"]) {
    const { s, e: row } = find((e) => e.kind === kind, 480);
    assert(validImport(s));
    for (const version of [2, 3]) {
      row.response = version;
      assert.equal(validImport(s), false);
      assert.equal(readLocal(s).status, "invalid");
    }
  }
});
test("malformed history cannot be restored through either save path", () => {
  const s = run(),
    at = s.social.findIndex((e) => e.kind === "moment");
  for (const mutate of [
    (t) => t.social.reverse(),
    (t) => (t.social = null),
    (t) => t.socialSeq++,
    (t) => (t.news[0].socialId = 999),
    // Each of these changes one ordinary moment.
    (t, e) => (e.tick = 999),
    (t, e) => (e.id = 0),
    (t, e) => (e.loc = "home0"),
    (t, e) => (e.topic = "a".repeat(97)),
    (t, e) => (e.source = 1),
    (t, e) => (e.conflict = 2),
    (t, e) => (e.unexpected = true),
    (t, e) => (e.ids = [2, 2]),
    (t, e) => (e.ids[0] = 7),
    (t, e) => (e.energy[0] = -1),
    (t, e) => (e.moods[0][1] = 101),
    (t, e) => (e.bonds = [null]),
    (t, e) => (e.bonds[0][0] = 5),
    (t, e) => (e.bonds[0][3] = 101),
    (t, e) => (e.bonds[0][3] = e.bonds[0][2] + 10),
    (t, e) => (e.bonds[0][3] = e.bonds[0][2] - 1),
  ]) {
    const bad = structuredClone(s);
    mutate(bad, bad.social?.[at]);
    assert(!validImport(bad), String(mutate));
    assert.equal(readLocal(bad).status, "invalid");
  }
});
test("export, concurrent identical steps and catch-up preserve ordering without extra writes", async () => {
  const s = run();
  let raw = null,
    writes = 0;
  const db = {
    async get() {
      return raw;
    },
    async compareAndSet(key, old, next) {
      if (old !== raw) return false;
      raw = next;
      writes++;
      return true;
    },
  };
  const now = s.lastReal;
  const restored = await processTown(
    db,
    { type: "import", confirm: true, town: JSON.parse(JSON.stringify(s)), id: "restore" },
    now,
  );
  assert.deepEqual(restored.body.town.social, s.social);
  await Promise.all([1, 2].map(() => processTown(db, { type: "step", id: "same-step" }, now)));
  const later = now + 1440 * BASE_MS;
  const caught = (await processTown(db, null, later)).body.town;
  assert.equal(caught.tick, s.tick + 1441);
  assert(validImport(caught));
  assert.equal(caught.social.length, 128);
  assert(caught.socialSeq > s.socialSeq);
  await processTown(db, null, later);
  assert.equal(writes, 3);
});
test("cues wait for arrival, respect route changes, pause, catch-up and one cue per resident", () => {
  const s = busy(),
    q = encounterCues(),
    pos = create(s.people, T.LOC),
    last = s.tick - 1;
  const [dispute] = s.social,
    [i] = dispute.ids,
    chat = s.chats[0].id;
  const before = JSON.stringify(s),
    show = (now) => q.visible(s, pos, T.LOC, now),
    shown = (now) => show(now).some((e) => e.id === dispute.id);
  assert.equal(show(0).length, 0);
  q.observe(s, last, 0);
  inPlace(q, s, pos);
  pos[i].arrived = false;
  assert(!shown(1));
  pos[i].arrived = true;
  assert(shown(2));
  assert.equal(show(30002).length, 0);
  assert.equal(JSON.stringify(s), before);
  // An encounter already seen, a jump in time and a deliberate skip show nothing old.
  for (const [args, ids] of [
    [[last, dispute.id], [chat]],
    [[last - 3, 0], []],
    [[last, 0, true], []],
  ]) {
    q.observe(s, ...args);
    inPlace(q, s, pos);
    assert.deepEqual(
      show(8100).map((e) => e.id),
      ids,
    );
  }
  s.paused = true;
  q.observe(s, last, 0);
  s.paused = false;
  assert.equal(show(8200).length, 0);
  q.observe(s, last, 0);
  s.people[i].loc = "home" + i;
  assert(!shown(8300));
  s.people.forEach((p) => (p.loc = "square"));
  s.social = [
    { id: 3, ids: [0, 1], kind: "moment" },
    { id: 4, ids: [1, 2], kind: "dispute" },
    { id: 5, ids: [3, 4], kind: "repair" },
  ].map((e) => ({ ...e, tick: s.tick, loc: "square" }));
  q.observe(s, last, 2);
  assert.deepEqual(
    q.visible(s, inPlace(q, s), T.LOC, 9000).map((e) => e.id),
    [4, 5],
  );
  assert.equal(s.social.length, 3);
});

test("actual walking residents return from local strolls and hold a readable cue at each speed", () => {
  for (const speed of [1, 3, 12]) {
    const s = busy(),
      q = encounterCues(),
      [e] = s.social;
    s.people[e.ids[0]].loc = e.loc;
    s.people[e.ids[1]].loc = e.loc;
    const pos = create(s.people, T.LOC),
      before = JSON.stringify(s);
    // Start in a decorative outing and a real trip from another building.
    pos[e.ids[0]].x += 55;
    pos[e.ids[0]].waypoints = [[pos[e.ids[0]].x + 10, pos[e.ids[0]].y]];
    const traveler = pos[e.ids[1]];
    Object.assign(traveler, {
      ...create(
        s.people.map((p, i) => (i === e.ids[1] ? { loc: "home5" } : p)),
        T.LOC,
      )[e.ids[1]],
    });
    q.observe(s, s.tick - 1, 0);
    let start = null,
      shown = 0;
    for (let ms = 0; ms < 90000; ms += 100) {
      advance(pos, s.people, T.LOC, 100, speed, false, false, q.participants(s));
      if (q.visible(s, pos, T.LOC, ms).some((x) => x.id === e.id)) {
        start ??= ms;
        shown += 100;
      }
    }
    assert(start > 0, "Waited for both arrivals");
    assert.equal(shown, 30000, "Cue stays visible for its full duration");
    assert.equal(q.participants(s), null);
    assert.equal(JSON.stringify(s), before);
  }
});
test("headcounts exclude passers-by and only observed meetings count as recent", () => {
  const { neighborsAt } = require("../public/motion");
  const s = busy(),
    q = encounterCues(),
    pos = create(s.people, T.LOC),
    [meeting] = s.social;
  const [i, j] = meeting.ids;
  assert(neighborsAt(s, pos).get(meeting.loc).includes(i));
  pos[i].arrived = false;
  assert(!neighborsAt(s, pos).get(meeting.loc)?.includes(i));
  assert.deepEqual(q.recent(s), []);
  q.observe(s, s.tick - 1, 0);
  inPlace(q, s, pos);
  pos[i].arrived = false;
  q.visible(s, pos, T.LOC, 0);
  assert(!q.recent(s).includes(meeting));
  pos[i].arrived = true;
  q.visible(s, pos, T.LOC, 1000);
  assert.equal(q.visible(s, pos, T.LOC, 31000).length, 0);
  assert(q.recent(s).includes(meeting));
  s.people[j].loc = "home" + j;
  assert(!q.recent(s).includes(meeting));
  q.clear();
  assert.deepEqual(q.recent(s), []);
});
test("sandbox jump matches ordinary simulation through the first real pair outcome", () => {
  const { apply } = require("../public/sandbox");
  for (let seed = 1; seed <= 30; seed++) {
    const s = T.fresh(),
      expected = structuredClone(s);
    withRandom(seeded(seed), () => {
      do {
        T.tick(expected);
      } while (
        expected.tick < s.tick + 48 &&
        !expected.social?.some((e) => e.tick === expected.tick && T.isEncounter(e))
      );
    });
    withRandom(seeded(seed), () => apply(s, { type: "nextEncounter" }, s.lastReal));
    assert.deepEqual(s, expected);
    assert(validImport(s));
    s.paused = true;
    assert.throws(() => apply(s, { type: "nextEncounter" }, s.lastReal), /Resume/);
  }
});

test("Founders’ Day welcomes the town each spring without taking a resident tradition slot", () => {
  const s = run(34);
  assert.deepEqual(T.foundersDay(s), {
    name: "Founders’ Day",
    loc: "square",
    first: 1,
    every: 80,
    hour: 17.5,
    last: 0,
    gatherings: 0,
  });
  T.tick(s);
  assert.deepEqual(s.founding, { last: 1, gatherings: 1 });
  assert.equal(s.social.at(-1).ids.length, 6);
  assert.equal(s.social.at(-1).topic, "Founders’ Day");
  assert(!s.traditions.some((t) => t.name === "Founders’ Day"));
  T.tick(s);
  T.tick(s);
  assert.equal(s.founding.gatherings, 1);
  const old = structuredClone(s);
  delete old.founding;
  assert(validImport(old));
  assert.equal(T.foundersDay(old).gatherings, 0);
  for (const town of [old, s]) {
    town.tick = 80 * 48 + 34;
    town.people.forEach((p) => (p.energy = 80));
    T.tick(town);
    assert.equal(town.founding.last, 81);
    assert.equal(town.founding.gatherings, town === old ? 1 : 2);
    assert(validImport(town));
    town.founding.gatherings = 3;
    assert(!validImport(town));
  }
});
test("a scheduled holiday with fewer than two attendees is never recorded as a gathering", () => {
  const s = run(34);
  s.people.forEach((p) => (p.energy = 1));
  T.tick(s);
  assert.equal(T.foundersDay(s).gatherings, 0);
});

test("each encounter holds a distinct pose, then releases the pair without replay", () => {
  for (const kind of ["chat", "moment", "dispute", "repair", "apology"]) {
    const s = T.fresh(),
      q = encounterCues(),
      ids = [0, 1];
    for (const i of ids) s.people[i].loc = "square";
    const e = { kind, ids, tick: s.tick, loc: "square", id: 1 };
    s[kind === "chat" ? "chats" : "social"] = [e];
    const pos = create(s.people, T.LOC);
    q.observe(s, s.tick - 1, 0);
    let first, hold;
    for (let ms = 0; ms < 40000; ms += 100) {
      advance(pos, s.people, T.LOC, 100, 1, false, false, q.participants(s));
      if (q.visible(s, pos, T.LOC, ms).length) {
        first ??= ms;
        const coords = ids.map((i) => [pos[i].x, pos[i].y]);
        hold ??= coords;
        assert.deepEqual(coords, hold);
        assert.equal(
          coords[1][0] - coords[0][0],
          { chat: 34, moment: 28, dispute: 42, repair: 26, apology: 26 }[kind],
        );
      } else if (first !== undefined) assert(ms - first >= 30000);
    }
    assert(hold);
    assert(!pos[0].meeting);
    assert.notDeepEqual([pos[0].x, pos[0].y], hold[0]);
  }
});

test("natural encounter roles are fair across all pairs and apologies follow sociability", () => {
  const counts = { dispute: {}, moment: {}, apology: {} };
  for (let seed = 1; seed <= 24; seed++)
    withRandom(seeded(seed), () => {
      const s = T.fresh();
      while (s.tick < 30 * 48) {
        T.tick(s);
        for (const e of s.social || []) {
          if (e.tick !== s.tick || !T.isEncounter(e)) continue;
          const kind = e.kind === "repair" ? "apology" : e.kind;
          const key = e.ids.join("-");
          counts[kind][key] = (counts[kind][key] || 0) + 1;
        }
      }
      assert(validImport(s));
    });
  const share = (kind, a, b) => {
    const first = counts[kind][a + "-" + b] || 0,
      second = counts[kind][b + "-" + a] || 0;
    assert(first > 0 && second > 0, kind + ": " + a + "-" + b);
    return first / (first + second);
  };
  for (let a = 0; a < 6; a++)
    for (let b = a + 1; b < 6; b++) {
      share("apology", a, b);
      for (const kind of ["dispute", "moment"]) {
        const first = share(kind, a, b);
        assert(first > 0.35 && first < 0.65, kind + ": " + a + "-" + b);
      }
    }
  assert(share("apology", 5, 3) > 0.6, "Pip more often apologizes to Otto");
  const overall = (id) => {
    let first = 0,
      total = 0;
    for (let other = 0; other < 6; other++) {
      if (other === id) continue;
      first += counts.apology[id + "-" + other];
      total += counts.apology[id + "-" + other] + counts.apology[other + "-" + id];
    }
    return first / total;
  };
  assert(overall(5) > overall(3));
});

test("staging preserves either order, with matching records, memories, news and dialogue", () => {
  const { account, interaction, cueSummary } = require("../public/guide");
  for (const ids of [
    [0, 5],
    [5, 0],
  ]) {
    const [a, b] = ids,
      actor = T.PEOPLE[a].name,
      recipient = T.PEOPLE[b].name;
    for (const kind of ["moment", "dispute", "repair"]) {
      const s = T.fresh();
      if (kind === "repair") step(s, 0.99, { kind: "dispute", ids: [b, a], loc: "garden" });
      step(s, 0.99, { kind, ids, loc: "garden" });
      const e = s.social.at(-1);
      assert.deepEqual(e.ids, ids);
      assert.equal(e.kind, kind);
      assert(validImport(s));
      if (e.script)
        assert.deepEqual(
          T.dialogue(e).map((line) => line.id),
          [a, b, a, b],
        );
      if (kind === "repair") {
        const copy = actor + " apologized to " + recipient;
        assert(account(e, T).startsWith(copy));
        assert.equal(interaction(e, a, T), "Apologizing to " + recipient);
        assert.equal(interaction(e, b, T), "Listening to " + actor + "’s apology");
        assert.equal(cueSummary(e, T), actor + " is apologizing");
        for (const id of ids)
          assert(s.people[id].mem.find((m) => m.socialId === e.id).text.startsWith(copy));
        assert(s.news.find((n) => n.socialId === e.id).body.startsWith(copy));
      }
    }
    const s = T.fresh();
    step(s, 0.99, { kind: "repair", ids, loc: "garden" });
    assert.equal(s.social.at(-1).kind, "apology");
    assert.deepEqual(s.social.at(-1).ids, ids);
    assert(validImport(s));
  }
});
