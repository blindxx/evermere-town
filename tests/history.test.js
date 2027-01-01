const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  processTown,
  newTown,
  encodeState,
  decodeState,
  makeRedis,
  BASE_MS,
  MAX_TICKS,
} = require("../lib/cloud-town");
const History = require("../public/history");
const R = require("../public/report");
const { rulesCode } = require("../scripts/fingerprint.cjs");
const { read: file, html } = require("./support/page");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;
const now = 1700000000000;

// A saved town and its history, stored together or not at all.
function store(state) {
  let raw = state ? encodeState(state) : null;
  const lines = [];
  return {
    get: async () => raw,
    async compareAndSet(_key, old, next, history = []) {
      if (old !== raw) return false;
      raw = next;
      lines.push(...history);
      return true;
    },
    state: () => decodeState(raw),
    lines: () => lines.map(History.read),
  };
}
const act = (type, n, more = {}) => ({ id: "history-" + type + "-" + n, type, ...more });
const ticks = (lines) => lines.map((line) => line.tick);
const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("history names the rules that seeded towns live by", () => {
  assert.equal(History.RULES, rulesCode(require("./fingerprint.json")));
});

test("the town page never loads history", () => {
  assert.doesNotMatch(html, /history\.js/);
  assert.doesNotMatch(file("app.js"), /TownHistory/);
});

// Half-hours cannot be recorded again later. So before any are, show that lines
// alone answer what the page will ask: moods, energy, time use, bonds and why they
// moved, encounters, words and chapters.
test("lines alone hold everything a town lived", () => {
  const town = withRandom(seeded(12), T.fresh),
    first = { ...town.rel },
    lines = [];
  const close = (a, b) => assert(b <= a + 1e-9 && a - b < 0.0101, a + " recorded as " + b);
  withRandom(seeded(13), () => {
    for (let i = 0; i < 45 * 48; i++) {
      if (i === 500) assert(T.introduce(town, "market"));
      T.tick(town);
      const text = History.write(town, 7, now + i * BASE_MS),
        line = History.read(text);
      lines.push(line);
      assert.deepEqual(
        [line.world, line.tick, line.at, line.weather, line.event, line.rules, line.v],
        [
          7,
          town.tick,
          now + i * BASE_MS,
          town.weather,
          town.event || null,
          History.RULES,
          History.FORMAT,
        ],
      );
      for (const [n, a] of town.people.entries()) {
        const kept = line.people[n];
        assert.deepEqual(
          [kept.loc, kept.activity, kept.progress, kept.accomplished, T.mood(kept)],
          [a.loc, a.activity, a.progress, a.accomplished, T.mood(a)],
        );
        close(a.mood, kept.mood);
        close(a.energy, kept.energy);
        // An older cause must not be blamed for this half-hour.
        assert.equal(kept.cause?.kind, a.cause?.tick === town.tick ? a.cause.kind : undefined);
      }
      assert.deepEqual(Object.keys(line.rel).sort(), Object.keys(town.rel).sort());
      for (const [pair, score] of Object.entries(town.rel)) close(score, line.rel[pair]);
    }
  });
  // Every change of every bond has a recorded reason, with midnight drift apart.
  let before = first,
    drift = 0;
  for (const line of lines) {
    const moved = Object.fromEntries(Object.keys(first).map((pair) => [pair, 0]));
    for (const e of line.social) {
      drift += e.kind === "drift";
      for (const [a, b, old, next] of e.bonds) moved[T.pair(a, b)] += next - old;
    }
    for (const pair of Object.keys(first))
      assert(Math.abs(line.rel[pair] - before[pair] - moved[pair]) < 0.03, pair);
    before = line.rel;
  }
  assert(drift > 30);
  // No encounter is lost, and each is the town's own record with all its details.
  const all = (list) => lines.flatMap((line) => line[list]);
  assert.deepEqual(
    all("social").map((e) => e.id),
    run(1, town.socialSeq),
  );
  assert(town.socialSeq > T.HISTORY_LIMIT);
  for (const list of ["social", "chats", "outings"])
    assert.deepEqual(all(list).slice(-town[list].length), town[list]);
  const event = lines.find((line) => line.event?.id === "market" && line.lastEvent);
  assert.equal(event.lastEvent, T.day({ tick: event.tick - 1 }));
});

test("a mood just under a boundary is never recorded as the better one", () => {
  const town = withRandom(seeded(3), T.fresh);
  town.people[0].mood = 64.99999;
  const [a] = History.read(History.write(town, 0, now)).people;
  assert.equal(T.mood(a), T.mood(town.people[0]));
});

test("a page of lines fits in one reply", () => {
  let largest = 0;
  for (const seed of [1, 2, 3])
    withRandom(seeded(seed), () => {
      const town = T.fresh(),
        sizes = [];
      let page = 0;
      for (let i = 0; i < 150 * 48; i++) {
        T.tick(town);
        sizes.push(Buffer.byteLength(History.write(town, now, now + i * BASE_MS)) + 1);
        page += sizes[i] - (sizes[i - History.PAGE] || 0);
        largest = Math.max(largest, page);
      }
    });
  // Vercel sends at most 4.5 MB. Leave room for busier towns than these.
  assert(largest < 3e6, largest + " bytes");
});

test("each half-hour is recorded once, whether watched, caught up or stepped", async () => {
  const db = store();
  await processTown(db, null, now);
  assert.deepEqual(db.lines(), []);
  await processTown(db, null, now + BASE_MS);
  // Reading again within the half-hour adds nothing.
  await processTown(db, null, now + BASE_MS * 1.5);
  assert.deepEqual(ticks(db.lines()), [17]);
  await processTown(db, null, now + BASE_MS * (MAX_TICKS + 51));
  await processTown(db, null, now + BASE_MS * (MAX_TICKS + 51));
  await processTown(db, act("step", 1), now + BASE_MS * (MAX_TICKS + 51));
  const lines = db.lines(),
    { town, history } = db.state();
  assert.deepEqual(ticks(lines), run(17, town.tick));
  assert(lines.every((line) => line.world === now));
  // Caught-up half-hours carry the time that they stand for, not the visit's.
  assert(lines.slice(0, -1).every((line, i) => line.at === now + (i + 1) * BASE_MS));
  assert.equal(lines.at(-2).at, town.lastReal);
  assert.deepEqual(history, { world: now, from: 16, tick: town.tick });
});

test("several visitors and repeated requests never record a half-hour twice", async () => {
  const db = store();
  await processTown(db, null, now);
  const steps = [1, 2, 3, 4, 4].map((n) => processTown(db, act("step", n), now + BASE_MS * 3));
  assert((await Promise.all(steps)).every((reply) => reply.status === 200));
  await processTown(db, act("step", 2), now + BASE_MS * 3);
  assert.equal(db.state().town.tick, 23);
  assert.deepEqual(ticks(db.lines()), run(17, 23));
});

test("a reset or import starts another town, after what the old one still lived", async () => {
  const state = newTown(now);
  // As saved before history was kept.
  delete state.history;
  const db = store(state);
  await processTown(db, null, now + BASE_MS);
  await processTown(db, act("reset", 1, { confirm: true }), now + BASE_MS * 3);
  assert.deepEqual(
    db.lines().map((line) => [line.world, line.tick]),
    [17, 18, 19].map((tick) => [0, tick]),
  );
  const second = db.state().history.world;
  assert.deepEqual(db.state().history, { world: now + BASE_MS * 3, from: 16, tick: 16 });
  // Even at the same moment, the next town is a different one.
  const town = newTown(now).town;
  await processTown(db, act("import", 1, { confirm: true, town }), now + BASE_MS * 3);
  const third = db.state().history.world;
  assert(third > second);
  await processTown(db, act("step", 1), now + BASE_MS * 3);
  assert.deepEqual([db.lines().at(-1).world, db.lines().at(-1).tick], [third, 17]);
  // Refused actions change nothing.
  await processTown(db, act("reset", 2), now + BASE_MS * 3);
  assert.equal(db.state().history.world, third);
});

// An older version keeps the town but knows nothing of its history.
test("after going back to an older version, a reset there still begins another town", async () => {
  const state = newTown(now);
  for (let i = 0; i < 100; i++) T.tick(state.town);
  state.history.tick = 116;
  // It only carried on: the same town, with a gap.
  T.tick(state.town);
  const db = store(state);
  await processTown(db, null, now + BASE_MS);
  assert.deepEqual([db.lines()[0].world, db.lines()[0].tick], [now, 118]);
  // It was reset there. The same half-hours must not look lived twice by one town.
  const reset = store({ ...state, town: newTown(now).town });
  await processTown(reset, null, now + BASE_MS);
  const { world, from } = reset.state().history;
  assert(world > now);
  assert.equal(from, 16);
  assert.deepEqual([reset.lines()[0].world, reset.lines()[0].tick], [world, 17]);
});

test("trouble writing a line leaves a gap and never stops the town", async (t) => {
  const db = store();
  await processTown(db, null, now);
  const write = History.write;
  t.after(() => (History.write = write));
  History.write = (town, ...rest) => {
    if (town.tick === 18) throw Error("cannot write this one");
    return write(town, ...rest);
  };
  const reply = await processTown(db, null, now + BASE_MS * 3);
  assert.deepEqual([reply.status, reply.body.town.tick], [200, 19]);
  assert.deepEqual(ticks(db.lines()), [17, 19]);
});

// A database that answers each call in turn. The last answer is used from then on.
function answering(...answers) {
  const calls = [];
  const redis = makeRedis(
    { UPSTASH_REDIS_REST_URL: "https://example.invalid", UPSTASH_REDIS_REST_TOKEN: "fixture" },
    async (_url, init) => {
      calls.push(JSON.parse(init.body));
      const answer = answers[Math.min(calls.length, answers.length) - 1];
      if (answer instanceof Error) throw answer;
      const { status = 200, ...body } = answer;
      return { ok: status === 200, status, json: async () => body };
    },
  );
  return { redis, calls };
}
test("if the database refuses history, the town is saved exactly as it was before", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const plain = answering({ result: 1 });
  await plain.redis.compareAndSet("key", "old", "next");
  const refusals = [{ status: 400, error: "ERR" }, { status: 413 }, { error: "ERR" }];
  for (const refusal of refusals) {
    const { redis, calls } = answering(refusal, { result: 1 });
    assert.equal(await redis.compareAndSet("key", "old", "next", ["a line"]), true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].at(-1), "a line");
    assert.deepEqual(calls[1], plain.calls[0]);
  }
  assert.equal(logged.mock.callCount(), refusals.length);
  // An ordinary conflict is not a refusal.
  const { redis, calls } = answering({ result: 0 });
  assert.equal(await redis.compareAndSet("key", "old", "next", ["a line"]), false);
  assert.equal(calls.length, 1);
});
test("an outage or a lost reply is reported at once, without a second call", async () => {
  for (const trouble of [
    Error("lost"),
    { status: 401 },
    { status: 429 },
    { status: 500 },
    { status: 503 },
  ]) {
    const { redis, calls } = answering(trouble);
    await assert.rejects(redis.compareAndSet("key", "old", "next", ["a line"]));
    assert.equal(calls.length, 1);
  }
});

test("the page says how much is recorded, what is missing and when it has stopped", () => {
  const town = withRandom(seeded(5), () => {
    const s = T.fresh();
    for (let i = 0; i < 100; i++) T.tick(s);
    return s;
  });
  const end = (tick, world = 9, rules = "aaaa") => ({ world, tick, at: now, rules });
  const shown = (history, source = "live") => {
    const report = R.build(town, { meta: { source, history } }),
      row = report.coverage.at(-1);
    return { report, text: row.name + ": " + R.reach(row), copied: R.text(report) };
  };
  const base = { world: 9, from: 16, limit: 17280 };
  const quiet = (seen) => {
    assert(!seen.report.warning, seen.report.warning);
    assert.doesNotMatch(seen.copied, /not working/);
  };
  const warns = (seen, half) => {
    assert.match(seen.report.warning, new RegExp("not working.* latest " + half + " did not"));
    assert(seen.copied.includes(seen.report.warning));
  };
  const whole = shown({ ...base, kept: 100, first: end(17), last: end(116) });
  assert.match(
    whole.text,
    /: 100 half-hours, back to Day 1, 8:30 AM \(2\.1 days\)\. None missing$/,
  );
  assert(whole.copied.includes(whole.text));
  assert.doesNotMatch(whole.copied, /Not kept at all/);
  quiet(whole);
  const gap = shown({ ...base, kept: 97, first: end(17), last: end(116) });
  assert.match(gap.text, /3 half-hours missing$/);
  quiet(gap);
  // The first ones were lost before recording began to work.
  const late = shown({ ...base, kept: 10, first: end(107), last: end(116) });
  assert.match(late.text, /: 10 half-hours, back to .* \(0\.2 days\)\. 90 half-hours missing$/);
  quiet(late);
  const full = shown({ ...base, limit: 90, kept: 100, first: end(17), last: end(116) });
  assert.match(full.text, /None missing\. Older ones are gone$/);
  const trimmed = shown({ ...base, limit: 90, kept: 90, first: end(27), last: end(116) });
  assert.match(trimmed.text, /None missing\. Older ones are gone$/);
  warns(shown({ ...base, kept: 98, first: end(17), last: end(114) }), "2 half-hours");

  const mixed = shown({ ...base, kept: 150, first: end(900, 0), last: end(116, 9, "bbbb") });
  assert.match(
    mixed.text,
    /back to Day 19, .* before a reset or import, so missing ones are not counted here/,
  );
  assert.match(mixed.text, /rules changed along the way/);
  quiet(mixed);
  // Straight after a reset or import, the last line is still from the town before.
  const before = { kept: 100, first: end(17, 0), last: end(900, 0) };
  const reset = shown({ ...base, ...before, from: 116 });
  assert.match(reset.text, /Nothing yet since the latest reset or import/);
  quiet(reset);
  // A half-hour later that is no longer normal.
  warns(shown({ ...base, ...before, from: 115 }), "1 half-hour");

  // A new history is quiet until something should have been in it.
  const none = { kept: 0, first: null, last: null };
  for (const from of [null, 116]) {
    const fresh = shown({ ...base, ...none, from });
    assert.match(fresh.text, /Nothing yet\. It starts with the next half-hour lived$/);
    quiet(fresh);
  }
  const never = shown({ ...base, ...none });
  assert.match(never.text, /Nothing yet$/);
  warns(never, "100 half-hours");

  // The town can be saved again between the two reads, or even be reset.
  const ahead = shown({ ...base, kept: 101, first: end(17), last: end(117) });
  assert.match(ahead.text, /None missing$/);
  quiet(ahead);
  quiet(shown({ ...base, kept: 101, first: end(17), last: end(17, 10) }));
  for (const missing of [undefined, { unavailable: true }])
    assert.match(shown(missing).text, /Could not be read this time/);
  assert.match(shown(undefined, "sandbox").text, /Not kept at all/);
});
