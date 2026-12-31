const test = require("node:test");
const assert = require("node:assert/strict");
const { validImport } = require("../lib/cloud-town");
const motion = require("../public/motion");
const { linkedHistory } = require("../public/guide");
const T = globalThis.Town;

function roll(value, fn) {
  const random = Math.random;
  try {
    Math.random = () => value;
    return fn();
  } finally {
    Math.random = random;
  }
}
test("a quiet morning can leave Finn uneasy with a dated explanation and no invented chat", () => {
  const s = T.fresh(),
    finn = s.people[1];
  finn.mood = 48;
  roll(0.99, () => T.tick(s));
  assert.equal(T.mood(finn), "Uneasy");
  assert.deepEqual(finn.mem[0].shift, { tick: 17, from: "Quiet", to: "Uneasy", kind: "setback" });
  assert.match(T.moodExplanation(finn, 1), /blue fish/);
  assert(!s.social && !s.chats && s.news.length === 1);
  roll(0.99, () => T.tick(s));
  assert.equal(finn.mem.length, 1);
  assert(validImport(s));
  finn.mem[0].shift.tick = 19;
  assert(!validImport(s));
});
test("one recorded dispute, four turns, no extra mood memory, and no dialogue invented for old saves", () => {
  const s = T.fresh(),
    ids = [1, 2],
    loc = "garden";
  roll(0.99, () => T.tick(s, { kind: "dispute", ids, loc }));
  const e = s.social.at(-1);
  assert.deepEqual(
    T.dialogue(e).map((t) => t.id),
    [1, 2, 1, 2],
  );
  for (const id of ids) {
    assert.equal(s.people[id].mem.length, 1);
    assert.equal(s.people[id].mem[0].shift.kind, "dispute");
  }
  assert(!s.chats?.some((chat) => chat.ids.includes(1)));
  assert(validImport(s));
  const old = structuredClone(s);
  delete old.social.at(-1).script;
  assert(validImport(old));
  assert.deepEqual(T.dialogue(old.social.at(-1)), []);
  e.script = 2;
  assert(!validImport(s));
  e.script = 1;
  roll(0.99, () => T.tick(s, { kind: "repair", ids, loc }));
  const repair = s.social.at(-1);
  assert.equal(repair.source, e.id);
  assert.deepEqual(
    T.dialogue(repair).map((t) => t.id),
    [1, 2, 1, 2],
  );
  assert(validImport(s));
});
test("the last five arguments stay out of rotation and the missing trowel stays in the garden", () => {
  for (const loc of ["garden", "library", "inn", "workshop", "river", "square", "bakery"]) {
    const s = T.fresh(),
      topics = [];
    roll(0.99, () => {
      for (let j = 0; j < 12; j++) {
        T.tick(s, { kind: "dispute", ids: [0, 1], loc });
        const e = s.social.at(-1);
        assert(!topics.slice(-5).includes(e.topic));
        if (loc !== "garden") assert.doesNotMatch(e.topic, /garden tool/);
        topics.push(e.topic);
        assert.equal(T.dialogue(e).length, 4);
      }
    });
    assert(validImport(s));
  }
});
test("a friendly conversation and a quiet contest each get one factual story when friendship begins", () => {
  for (const [loc, rollValue, spoken] of [
    ["river", 0, 0],
    ["bakery", 0.85, 4],
  ]) {
    const s = T.fresh();
    s.rel["2-5"] = 34;
    roll(rollValue, () => T.tick(s, { kind: "moment", ids: [2, 5], loc }));
    const e = s.social.at(-1),
      stories = s.news.filter((n) => n.socialId === e.id && n.kind === "Connections");
    assert.equal(T.dialogue(e).length, spoken);
    assert.equal(stories.length, 1);
    assert.match(stories[0].title, /new friendship/);
    assert.match(stories[0].body, loc === "river" ? /pebble-skipping/ : /recipe/);
    assert.equal(linkedHistory(s, T, String, stories[0]), "");
    assert.doesNotMatch(stories[0].body, /Their bond grew stronger|Both felt happier/);
    assert(validImport(s));
  }
});
test("brief overnight walks and early tea allow real encounters, solo walks leave a bounded trace", () => {
  for (const tick of [51, 54, 56, 58]) {
    const s = T.fresh();
    s.tick = tick;
    s.people.forEach((p, i) => Object.assign(p, { activity: "sleeping at home", loc: "home" + i }));
    roll(0.01, () => T.tick(s));
    const entry = s.social.find((e) => T.isEncounter(e));
    assert.equal(entry.loc, tick === 58 ? "inn" : "square");
    assert(entry.ids.every((i) => s.people[i].loc === entry.loc));
    assert(!s.outings?.some((e) => e.ids.some((i) => entry.ids.includes(i))));
    assert(validImport(s));
  }
  const solo = T.fresh();
  solo.tick = 45;
  roll(0.1, () => T.tick(solo));
  assert.equal(solo.outings[0].topic, "tinkering by lamplight");
  roll(0.99, () => T.tick(solo));
  assert.equal(solo.outings.length, 1);
  assert(validImport(solo));
  solo.outings[0].loc = "garden";
  assert(!validImport(solo));
});
test("Otto walks straight along the cottage lane, then settles for a nap or sleep", () => {
  for (const speed of [1, 3, 12])
    for (const activity of ["napping at home", "sleeping at home"]) {
      const s = T.fresh(),
        pos = motion.create(s.people, T.LOC),
        p = pos[3],
        otto = s.people[3];
      Object.assign(otto, { loc: "home3", activity });
      assert(motion.returningHome(otto, p));
      for (let frame = 0; frame < 140; frame++) {
        motion.advance(pos, s.people, T.LOC, 100, speed, false);
        assert(p.x < 240 && p.y < 435);
        assert.equal(motion.returningHome(otto, p), !p.arrived);
      }
      assert(p.arrived && !p.moving);
      const before = structuredClone(p);
      for (let frame = 0; frame < 100; frame++)
        motion.advance(pos, s.people, T.LOC, 100, speed, false);
      assert.deepEqual(p, before);
    }
});
