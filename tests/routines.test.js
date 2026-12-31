const test = require("node:test"),
  assert = require("node:assert/strict");
const { validImport, BASE_MS, syncClock } = require("../lib/cloud-town");
const { openLocalStore, apply } = require("../public/sandbox");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;

const withRoll = (roll, fn) => withRandom(() => roll, fn);
function local(town) {
  return openLocalStore({ getItem: () => JSON.stringify(town) }, "preview:routines").sync();
}
function work(roll, progress = 0) {
  const town = T.fresh();
  for (const a of town.people) a.progress = progress;
  withRoll(roll, () => T.tick(town));
  return town;
}
test("only work attempts can stall or advance an ambition and completion is earned", () => {
  const good = work(0.5),
    bad = work(0.99),
    done = work(0.5, 99);
  for (const [i, a] of good.people.entries()) {
    assert(a.progress > 0 && a.mood > 65);
    assert.equal(a.cause.kind, "progress");
    assert.equal(bad.people[i].progress, 0);
    assert.equal(bad.people[i].cause.kind, "setback");
    assert(bad.people[i].mood < 65);
    assert.equal(done.people[i].cause.kind, "achievement");
    assert.equal(done.people[i].accomplished, 1);
    assert.equal(done.people[i].progress, 0);
  }
  assert(bad.people[0].mood < bad.people[1].mood);
  const visit = T.fresh();
  visit.people[0].activity = "taking a lunch break";
  withRoll(0.5, () => T.tick(visit));
  assert.equal(visit.people[0].progress, 0);
  assert.equal(visit.people[0].cause, undefined);
});
test("quiet time suits Finn while Pip misses company, gets bored and tires", () => {
  const s = T.fresh();
  s.people.forEach((p) => (p.activity = "enjoying the fresh air"));
  withRoll(0.99, () => {
    for (let n = 0; n < 5; n++) T.tick(s);
  });
  assert.equal(s.people[1].cause.kind, "solitude");
  assert(s.people[1].mood > 65);
  withRoll(0.99, () => T.tick(s));
  assert.equal(s.people[5].cause.kind, "boredom");
  assert(s.people[5].mood < 60);
  s.people[5].activity = "inventing a game";
  withRoll(0.99, () => T.tick(s));
  assert.equal(s.people[5].cause.kind, "setback");
  const tired = T.fresh();
  tired.people[5].activity = "watching the fountain";
  tired.people[5].energy = 20;
  withRoll(0.99, () => T.tick(tired));
  assert.equal(tired.people[5].cause.kind, "fatigue");
  const alone = T.fresh();
  alone.people[5].alone = 5;
  alone.people[5].activity = "watching the fountain";
  withRoll(0.99, () => T.tick(alone));
  assert.equal(alone.people[5].cause.kind, "loneliness");
  alone.people[0].loc = "square";
  withRoll(0.99, () => T.tick(alone));
  assert.equal(alone.people[5].alone, 0);
});
test("rain matters outside and sleep returns both extremes toward a personal baseline", () => {
  const s = T.fresh();
  s.weather = "Rain";
  s.people.forEach((a) => (a.activity = "out for a visit"));
  withRoll(0.99, () => T.tick(s));
  assert.equal(s.people[1].cause.kind, "rain");
  assert(!s.people[0].cause);
  s.tick = 47;
  s.people[0].mood = 0;
  s.people[1].mood = 100;
  withRoll(0.99, () => {
    for (let i = 0; i < 9; i++) T.tick(s);
  });
  assert(s.people[0].mood > 25 && s.people[0].mood < 69);
  assert(s.people[1].mood < 85 && s.people[1].mood > 67);
  assert.equal(s.people[1].cause, undefined);
});
test("each argument affects both participants once, with distinct responses, then repair", () => {
  const s = T.fresh(),
    ids = [2, 3],
    loc = "inn";
  withRoll(0.99, () => {
    T.tick(s, { kind: "dispute", ids, loc });
    const dispute = s.social.at(-1);
    const [juniper, otto] = dispute.moods.map(([old, next]) => next - old);
    assert(otto < juniper && juniper < 0);
    for (const id of ids) assert.equal(s.people[id].cause.kind, "dispute");
    T.tick(s, { kind: "repair", ids, loc });
    const repair = s.social.at(-1);
    assert.equal(repair.source, dispute.id);
    assert(repair.moods.every(([a, b]) => b > a));
    assert(validImport(s));
    // v1 histories can contain both original and new meetings.
    delete dispute.response;
    dispute.moods = dispute.moods.map(([a], i) => [a, a - (i ? 6 : 8)]);
    assert(validImport(s));
    repair.moods[0][1]--;
    assert(!validImport(s));
  });
});
test("the same friendly moment and argument have different weight in established bonds", () => {
  function change(kind, score) {
    const s = T.fresh();
    s.rel["0-1"] = score;
    withRoll(0.99, () => T.tick(s, { kind, ids: [0, 1], loc: "garden" }));
    const [a, b] = s.social.at(-1).moods[0];
    return b - a;
  }
  assert(change("moment", 50) > change("moment", 0));
  assert(change("dispute", -50) < change("dispute", 0));
});
test("night owls can stay up, sleep in, and return to their day without rerolling overnight", () => {
  const s = T.fresh();
  s.tick = 45;
  s.people[3].energy = 31;
  withRoll(0.1, () => T.tick(s));
  withRoll(0.99, () => {
    T.tick(s);
    T.tick(s);
    assert.equal(s.people[3].activity, "tinkering by lamplight");
    assert.equal(s.people[3].loc, "workshop");
    assert.equal(s.people[0].activity, "sleeping at home");
    while (T.hour(s) < 7) T.tick(s);
    assert.equal(s.people[3].activity, "sleeping at home");
    assert(!s.people[1].loc.startsWith("home"));
    while (T.hour(s) < 9) T.tick(s);
    assert(!s.people[3].loc.startsWith("home"));
  });
});
test("daytime exhaustion leads to a sustained nap, including through a reload", () => {
  let s = T.fresh();
  s.tick = 25;
  s.people[1].energy = 16;
  withRoll(0.99, () => {
    T.tick(s);
    assert.equal(s.people[1].activity, "napping at home");
    s = local(s).town;
    for (let i = 0; i < 5; i++) T.tick(s);
    assert.equal(s.people[1].loc, "home1");
    while (T.hour(s) < 18) T.tick(s);
    assert(!s.people[1].loc.startsWith("home"));
  });
});
test("old saves acquire bounded state from play and reject malformed routine data", () => {
  const s = T.fresh();
  assert(validImport(s));
  assert(!s.people[0].cause);
  withRoll(0.99, () => T.tick(s));
  assert.deepEqual(local(s).town, s);
  for (const bad of [
    { alone: -1 },
    { repeating: 49 },
    { cause: null },
    { cause: { ...s.people[0].cause, tick: 999 } },
    { cause: { ...s.people[0].cause, kind: "speculation" } },
    { cause: { ...s.people[0].cause, delta: 0 } },
  ]) {
    const copy = structuredClone(s);
    Object.assign(copy.people[0], bad);
    assert(!validImport(copy));
    assert.equal(local(copy).status, "invalid");
  }
});
test("a month of cloud catch-up agrees with uninterrupted play across a sandbox reload", () => {
  const s = T.fresh(),
    now = s.lastReal,
    copy = structuredClone(s);
  withRoll(0.75, () => {
    apply(copy, { type: "pause", paused: true }, now);
    const snapshot = structuredClone(copy);
    syncClock(copy, now + BASE_MS * 48);
    assert.deepEqual(copy, snapshot);
    apply(copy, { type: "pause", paused: false }, now);
  });
  withRandom(seeded(37), () => {
    for (let i = 0; i < 1440; i++) T.tick(s);
  });
  const loaded = withRandom(seeded(37), () => {
    syncClock(copy, now + BASE_MS * 720);
    const town = local(copy).town;
    syncClock(town, now + BASE_MS * 1440);
    return town;
  });
  s.lastReal = now + BASE_MS * 1440;
  assert(validImport(loaded));
  assert.deepEqual(loaded, s);
});

// The published numbers themselves are fixed in saves.test.js.
test("versioned responses survive retuning and reject altered history on both save paths", () => {
  const town = T.fresh();
  withRoll(0.99, () => T.tick(town, { kind: "dispute", ids: [2, 3], loc: "inn" }));
  const current = town.social.at(-1).response;
  assert(Number.isInteger(current) && current > 1);
  const older = structuredClone(town),
    record = older.social.at(-1);
  record.response = 1;
  record.moods = record.moods.map(([mood], i) => [mood, mood - [12, 18][i]]);
  const previous = T.PEOPLE[2].temper;
  try {
    T.PEOPLE[2].temper = 0.95;
    for (const s of [town, older]) {
      assert(validImport(s));
      assert.deepEqual(local(s).town, s);
      const forged = structuredClone(s);
      forged.social.at(-1).moods[0][1]++;
      assert(!validImport(forged));
      assert.equal(local(forged).status, "invalid");
    }
  } finally {
    T.PEOPLE[2].temper = previous;
  }
  withRoll(0.99, () => T.tick(older, { kind: "moment", ids: [2, 3], loc: "garden" }));
  assert.deepEqual(
    older.social.slice(-2).map((e) => e.response),
    [1, current],
  );
  assert(validImport(older));
  for (const version of [0, 9999, "1", null]) {
    const invalid = structuredClone(older);
    invalid.social.at(-1).response = version;
    assert(!validImport(invalid));
  }
});

test("ordinary boundary changes persist through reload until the resident clears the buffer", () => {
  const town = T.fresh();
  town.people[1].mood = 61.7;
  withRoll(0.5, () => T.tick(town));
  const finn = town.people[1];
  assert(finn.mood > 65 && finn.mood < 67);
  assert.equal(T.mood(finn), "Quiet");
  assert.equal(finn.mem.length, 0);
  const copy = local(town).town;
  assert.equal(T.mood(copy.people[1]), "Quiet");
  const bad = structuredClone(copy);
  bad.people[1].moodBand = "Grumpy";
  assert(!validImport(bad));
  withRoll(0.5, () => {
    T.tick(town);
    T.tick(copy);
  });
  assert.deepEqual(copy, town);
  assert.equal(T.mood(finn), "Content");
  assert.equal(finn.moodBand, undefined);
  assert.deepEqual(finn.mem[0].shift, { tick: 18, from: "Quiet", to: "Content", kind: "progress" });
});

test("a dispute, an apology and a milestone immediately cross even a narrow boundary", () => {
  for (const [kind, boundary, from, label] of [
    ["dispute", 45, "Quiet", "Uneasy"],
    ["apology", 65, "Quiet", "Content"],
  ]) {
    function meet(start) {
      const town = T.fresh();
      town.people[2].mood = start;
      withRoll(0.99, () =>
        T.tick(town, { kind: kind === "apology" ? "repair" : kind, ids: [2, 3], loc: "inn" }),
      );
      return town.people[2];
    }
    // Find a start that ends just past the boundary, whatever the size of the change.
    const starts = Array.from({ length: 21 }, (_, i) => 45 + i).filter(
      (n) => T.mood({ mood: n }) === from,
    );
    const start = starts.find((n) => {
      const past = (meet(n).mood - boundary) * (kind === "dispute" ? -1 : 1);
      return past > 0 && past < 2;
    });
    assert(start !== undefined, "No start in " + from + " ends just past " + boundary);
    const resident = meet(start);
    assert.equal(T.mood(resident), label);
    assert.equal(resident.mem[0].shift.kind, kind);
  }
  const s = T.fresh(),
    finn = s.people[1];
  Object.assign(finn, { mood: 64, progress: 99 });
  withRoll(0.5, () => T.tick(s));
  assert(finn.mood >= 85 && finn.mood < 87);
  assert.equal(T.mood(finn), "Delighted");
  assert.equal(finn.mem[0].shift.kind, "achievement");
});

test("Mara takes a smaller hit only on consecutive stalls and Otto can settle back to Content", () => {
  const s = T.fresh();
  withRoll(0.99, () => T.tick(s));
  assert.equal(s.people[0].cause.delta, -16);
  assert.equal(s.people[3].cause.delta, -12);
  const copy = local(s).town;
  withRoll(0.99, () => T.tick(copy));
  assert.equal(copy.people[0].cause.delta, -12);
  withRoll(0.5, () => T.tick(copy));
  withRoll(0.99, () => T.tick(copy));
  assert.equal(copy.people[0].cause.delta, -16);
  const otto = s.people[3];
  s.tick = 45;
  otto.mood = 44;
  withRoll(0.99, () => {
    for (let i = 0; i < 15; i++) T.tick(s);
  });
  assert.equal(T.mood(otto), "Content");
  assert.equal(T.lastMoodChange(otto).to, "Content");
});

test("a silent opening can yield a single real work observation without an invented conversation", () => {
  const s = T.fresh();
  withRoll(0.5, () => {
    T.tick(s);
    T.tick(s);
  });
  assert(!s.outings);
  const before = s.people.map((a) => a.progress);
  withRoll(0.5, () => T.tick(s));
  const note = s.outings[0],
    id = note.ids[0];
  assert.equal(note.tick, 19);
  assert.equal(note.progress, true);
  assert(s.people[id].progress > before[id]);
  assert.equal(note.topic, s.people[id].activity);
  assert.equal(note.loc, s.people[id].loc);
  assert(!s.social && !s.chats);
  assert.deepEqual(local(s).town, s);
  withRoll(0.5, () => {
    while (T.hour(s) < 11.5) T.tick(s);
  });
  assert.equal(s.outings.length, 1);
  assert(validImport(s));
  note.topic = "invented work";
  assert(!validImport(s));
  const quiet = T.fresh();
  withRoll(0.99, () => {
    T.tick(quiet);
    T.tick(quiet);
    T.tick(quiet);
  });
  assert(!quiet.outings);
});
