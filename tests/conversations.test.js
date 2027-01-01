const test = require("node:test"),
  assert = require("node:assert/strict");
const { validImport, BASE_MS } = require("../lib/cloud-town");
const { openLocalStore, advanceClock, apply } = require("../public/sandbox");
const { account } = require("../public/guide");
const { encounterCues, create, advance } = require("../public/motion");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;

function reload(s) {
  return openLocalStore({ getItem: () => JSON.stringify(s) }, "preview:chat-test").sync();
}
function garden() {
  const s = T.fresh();
  s.people[0].loc = "garden";
  return s;
}
test("a casual exchange leaves scores, mood effects, news and encounter cooldowns alone", () => {
  const s = garden(),
    before = structuredClone(s);
  withRandom(
    () => 0.99,
    () => {
      T.tick(s);
      assert.equal(s.chats.length, 1);
      const chat = s.chats[0];
      assert.deepEqual(chat.ids, [0, 2]);
      assert.equal(chat.loc, "garden");
      assert.match(account(chat, T), /Mara: .*boot.*Juniper: .*Nasturtiums/);
      assert(!T.isEncounter(chat));
      for (const key of ["news", "seq", "rel", "interactions", "social", "socialSeq"])
        assert.deepEqual(s[key], before[key]);
      for (const p of s.people)
        assert(p.mem.every((m) => m.shift.kind === "setback" && !m.socialId));
      // A conversation itself adds nothing to the underlying routine.
      const control = structuredClone(before);
      control.chats = [{ ...chat, tick: s.tick - 1, id: "chat-" + (s.tick - 1) }];
      T.tick(control);
      assert.equal(control.chats.length, 1);
      assert.deepEqual(s.people, control.people);
      T.tick(s);
      T.tick(s);
      assert.equal(s.chats.length, 1);
      T.tick(s);
      assert.deepEqual(s.chats[1].ids, [2, 0]);
      assert.notEqual(s.chats[1].topic, chat.topic);
    },
  );
});
test("a mixed save preserves two-line chats alongside new four-line exchanges", () => {
  const s = garden();
  withRandom(
    () => 0.99,
    () => {
      for (let i = 0; i < 4; i++) T.tick(s);
    },
  );
  const [old, current] = s.chats,
    original = T.dialogue(old).slice(0, 2);
  delete old.turns;
  assert(validImport(s));
  const [first, second] = reload(s).town.chats;
  assert.deepEqual(T.dialogue(first), original);
  assert.deepEqual(
    T.dialogue(second).map((line) => line.id),
    [...current.ids, ...current.ids],
  );
  for (const invalid of [2, 3, "4", null]) {
    current.turns = invalid;
    assert(!validImport(s));
    assert.equal(reload(s).status, "invalid");
  }
});
test("chat cues require a new tick and both speakers, and skip pause and catch-up", () => {
  const s = withRandom(
      () => 0.99,
      () => T.tick(garden()),
    ),
    q = encounterCues(),
    positions = create(s.people, T.LOC);
  const visible = () => q.visible(s, positions, T.LOC, 0);
  q.observe(s, 16, 0, true);
  assert.deepEqual(visible(), []);
  q.observe(s, 15, 0);
  assert.deepEqual(visible(), []);
  s.paused = true;
  q.observe(s, 16, 0);
  assert.deepEqual(visible(), []);
  s.paused = false;
  q.observe(s, 16, 0);
  // Reduced motion puts them face to face at once.
  advance(positions, s.people, T.LOC, 0, 1, false, true, q.participants(s));
  positions[0].arrived = false;
  assert.deepEqual(visible(), []);
  positions[0].arrived = true;
  assert.deepEqual(visible(), s.chats);
  s.people[0].loc = "inn";
  assert.deepEqual(visible(), []);
});
test("a month of conversations stays bounded, local to a public place and separate from scored encounters", () => {
  withRandom(seeded(14), () => {
    let count = 0;
    const s = T.fresh(),
      pairs = new Set(),
      topics = new Set();
    for (let i = 0; i < 1440; i++) {
      T.tick(s);
      const chat = s.chats?.at(-1);
      if (chat?.tick !== s.tick) continue;
      count++;
      pairs.add(T.pair(...chat.ids));
      topics.add(chat.topic);
      assert(!chat.loc.startsWith("home"));
      assert(chat.ids.every((id) => s.people[id].loc === chat.loc));
      assert(
        !s.social?.some((e) => e.tick === s.tick && e.ids.some((id) => chat.ids.includes(id))),
      );
      assert.deepEqual(
        T.dialogue(chat).map((line) => line.id),
        [...chat.ids, ...chat.ids],
      );
      assert(T.dialogue(chat).every((line) => line.text.length > 0));
    }
    assert(count > 400);
    assert.equal(pairs.size, 15);
    assert(topics.size >= 15);
    assert.equal(s.chats.length, T.CHAT_LIMIT);
    assert(validImport(s));
    assert.deepEqual(reload(s).town.chats, s.chats);
  });
});
test("changing speed changes elapsed time only, including across a reload", () => {
  const run = (speed) =>
    withRandom(seeded(9), () => {
      const s = T.fresh();
      s.speed = speed;
      advanceClock(s, s.lastReal + (96 * BASE_MS) / speed);
      const restored = reload(s).town;
      advanceClock(restored, restored.lastReal + (96 * BASE_MS) / speed);
      return restored.chats;
    });
  assert.deepEqual(run(1), run(3));
  assert.deepEqual(run(1), run(12));
});
test("old saves remain valid and malformed or oversized chat histories are rejected", () => {
  assert(validImport(T.fresh()));
  const s = withRandom(
      () => 0.99,
      () => T.tick(garden()),
    ),
    e = s.chats[0];
  for (const chats of [
    null,
    {},
    [e, e],
    [{ ...e, topic: "__proto__" }],
    [{ ...e, topic: "otto" }],
    [{ ...e, loc: "river" }],
    [{ ...e, loc: "home0" }],
    [{ ...e, ids: [0, 0] }],
    [{ ...e, ids: [0, 6] }],
    [{ ...e, id: "chat-18", tick: 18 }],
    [{ ...e, body: "invented" }],
    [{ ...e, kind: "moment" }],
    Array.from({ length: 49 }, (_, i) => ({ ...e, tick: i + 1, id: "chat-" + (i + 1) })),
  ]) {
    const bad = { ...s, chats, tick: chats?.length === 49 ? 50 : s.tick };
    assert(!validImport(bad));
    assert.equal(reload(bad).status, "invalid");
  }
});
test("existing bonds still change but reinforcing extremes is harder", () => {
  function meeting(score, conflictRoll) {
    const s = garden();
    s.rel["0-2"] = score;
    // Six destination checks, five work checks, then the garden encounter.
    let rolls = 0;
    withRandom(
      () => (++rolls === 12 ? 0 : rolls === 13 ? conflictRoll : 0.99),
      () => T.tick(s),
    );
    assert(validImport(s));
    return s.rel["0-2"] - score;
  }
  assert.equal(meeting(0, 0.99), 9);
  assert.equal(meeting(75, 0.99), 3);
  assert.equal(meeting(0, 0), -19);
  assert.equal(meeting(-75, 0), -7);
});
test("puppies visit the garden while old kitten records and active visits survive", () => {
  const s = withRandom(seeded(1), () => {
    const town = T.fresh();
    assert(T.introduce(town, "puppy"));
    while (town.tick < 20) T.tick(town);
    return town;
  });
  assert(validImport(s));
  assert(s.people.some((p) => p.activity === "looking for the puppy"));
  assert(s.chats.some((e) => e.topic === "puppy" && e.loc === "garden"));
  assert(
    s.social.some((e) => e.trigger === "puppy" && e.loc === "garden" && e.topic.includes("puppy")),
  );
  assert(!T.introduce(T.fresh(), "kitten"));
  assert.throws(
    () => apply(T.fresh(), { type: "forceEvent", event: "kitten" }, Date.now()),
    /Unknown event/,
  );
  // Recreate the previous version's event, linked memories and article text.
  delete s.chats;
  s.event.id = "kitten";
  const old = T.eventById("kitten");
  for (const item of s.news)
    if (item.title === "Stray puppy") {
      item.title = old.name;
      item.body = old.desc;
    }
  const legacy = JSON.parse(
    JSON.stringify(s)
      .replaceAll(
        "coaxed the shy puppy closer with a gentle whistle",
        "coaxed the little kitten out with scraps of food",
      )
      .replaceAll("puppy", "kitten"),
  );
  assert(validImport(legacy));
  assert.deepEqual(reload(legacy).town, legacy);
  const restored = reload(legacy).town;
  withRandom(seeded(7), () => {
    while (restored.tick < 28) T.tick(restored);
  });
  assert.equal(restored.event, null);
  assert(validImport(restored));
  assert(restored.news.some((n) => n.title === old.name && n.body === old.desc));
  assert(restored.social.some((e) => e.trigger === "kitten" && e.topic.includes("kitten")));
  legacy.social.find((e) => e.trigger === "kitten").topic = "unknown";
  assert(!validImport(legacy));
});
