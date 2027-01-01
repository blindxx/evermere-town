const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  createHandler,
  processTown,
  newTown,
  BASE_MS,
  MAX_TICKS,
  validImport,
  makeRedis,
  decodeState,
} = require("../lib/cloud-town");
const Town = globalThis.Town;
const DB = () => {
  let raw = null;
  return {
    async get() {
      return raw;
    },
    async compareAndSet(_key, prev, next) {
      if (prev !== raw) return false;
      raw = next;
      return true;
    },
    read: () => decodeState(raw),
  };
};
const now = 1700000000000;
test("single authoritative town and elapsed time while nobody is watching", async () => {
  const db = DB();
  const first = await processTown(db, null, now);
  assert.equal(first.body.town.tick, 16);
  const after = await processTown(db, null, now + BASE_MS * 48);
  assert.equal(after.body.town.tick, 64);
  assert.equal(after.body.revision, 2);
  const same = await processTown(db, null, now + BASE_MS * 48);
  assert.equal(same.body.revision, 2);
  assert.deepEqual(same.body.town, after.body.town);
});
test("concurrent reads and steps do not lose updates or double advance clock", async () => {
  const db = DB();
  await processTown(db, null, now);
  const steps = Array.from({ length: 5 }, (_, i) =>
    processTown(db, { type: "step", id: "step-test-" + i }, now + BASE_MS * 3),
  );
  const out = await Promise.all(steps);
  assert(out.every((x) => x.status === 200));
  const latest = await processTown(db, null, now + BASE_MS * 3);
  assert.equal(latest.body.town.tick, 24);
});
test("retries do not duplicate interventions or steps", async () => {
  const db = DB();
  const a = { id: "test-event-0001", type: "event", event: "puppy" };
  await processTown(db, null, now);
  const results = await Promise.all([processTown(db, a, now), processTown(db, a, now)]);
  assert(results.every((r) => r.status === 200));
  assert.equal(db.read().town.news.filter((n) => n.title === "Stray puppy").length, 1);
  const blocked = await processTown(
    db,
    { id: "test-event-0002", type: "event", event: "market" },
    now,
  );
  assert.equal(blocked.status, 400);
  const step = { id: "test-step-0001", type: "step" };
  await processTown(db, step, now);
  await processTown(db, step, now);
  assert.equal(db.read().town.tick, 17);
});
test("no live action can hold a neighbor or set how they feel", async () => {
  const db = DB(),
    { tick } = Town,
    given = [];
  await processTown(db, null, now);
  const before = db.read();
  for (const [i, action] of [
    { type: "hold", person: 1, activity: "casting a line", loc: "river" },
    { type: "release", person: null },
    { type: "feelings", person: 1, mood: 90, energy: 90 },
    { type: "bond", first: 0, second: 1, value: 100 },
    { type: "stageEncounter", kind: "moment", first: 0, second: 1, loc: "square" },
    { type: "move", person: 1, loc: "river" },
  ].entries()) {
    const refused = await processTown(db, { ...action, id: "test-sandbox-" + i }, now);
    assert.deepEqual([refused.status, refused.body.error], [400, "Unknown action."]);
  }
  assert.deepEqual(db.read(), before);
  // The live town is only ever given itself, whatever a request or a save carries.
  const held = { 1: ["river", "casting a line"] };
  const town = { ...Town.fresh(), held };
  Town.tick = (...args) => given.push(args.length) && tick(...args);
  try {
    await processTown(db, null, now + 3 * BASE_MS);
    await processTown(db, { type: "step", id: "test-sandbox-step", held }, now + 3 * BASE_MS);
    await processTown(
      db,
      { type: "import", confirm: true, town, held, id: "test-sandbox-import" },
      now + 3 * BASE_MS,
    );
    await processTown(db, null, now + 5 * BASE_MS);
  } finally {
    Town.tick = tick;
  }
  assert.equal(db.read().town.tick, 16 + 2);
  assert.deepEqual(given, Array(3 + 1 + 2).fill(1));
});
test("pause, speed, and manual advancement are global; paused time does not catch up", async () => {
  const db = DB();
  await processTown(db, null, now);
  await processTown(db, { id: "test-pause-0001", type: "pause", paused: true }, now + BASE_MS);
  await processTown(db, { id: "test-speed-0001", type: "speed", speed: 12 }, now + BASE_MS * 100);
  let x = await processTown(db, null, now + BASE_MS * 100);
  assert.equal(x.body.town.tick, 17);
  assert.equal(x.body.town.speed, 12);
  await processTown(
    db,
    { id: "test-play-0001", type: "pause", paused: false },
    now + BASE_MS * 100,
  );
  x = await processTown(db, null, now + BASE_MS * 101);
  assert.equal(x.body.town.tick, 29);
});
test("huge backlog is capped per request, never discarded", async () => {
  const db = DB();
  await processTown(db, null, now);
  let x = await processTown(db, null, now + BASE_MS * (MAX_TICKS + 50));
  assert.equal(x.body.backlog, 50);
  x = await processTown(db, null, now + BASE_MS * (MAX_TICKS + 50));
  assert.equal(x.body.backlog, 0);
  assert.equal(x.body.town.tick, 16 + MAX_TICKS + 50);
});
test("valid existing standalone save imports, invalid input rejected", async () => {
  const db = DB();
  await processTown(db, null, now);
  const old = newTown(now).town;
  for (let i = 0; i < 96; i++) Town.tick(old);
  assert(validImport(old));
  let x = await processTown(
    db,
    { id: "test-import-0001", type: "import", confirm: true, town: old },
    now,
  );
  assert.equal(x.status, 200);
  assert.equal(x.body.town.tick, 112);
  x = await processTown(
    db,
    { id: "test-import-0002", type: "import", confirm: true, town: { people: [] } },
    now,
  );
  assert.equal(x.status, 400);
});
test("API refuses unauthenticated access and unconfigured deployment", async () => {
  const db = DB();
  let called = 0;
  const mkres = () => ({
    statusCode: 0,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(s) {
      this.statusCode = s;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
  });
  const handler = createHandler({
    env: { VERCEL_ENV: "production", TOWN_ACCESS_KEY: "long-test-key-only" },
    dbFactory: () => {
      called++;
      return db;
    },
  });
  let res = mkres();
  await handler({ method: "GET", headers: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(called, 0);
  res = mkres();
  await handler({ method: "GET", headers: { authorization: "Bearer long-test-key-only" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(called, 1);
  res = mkres();
  await createHandler({ env: { VERCEL_ENV: "production" } })({ method: "GET", headers: {} }, res);
  assert.equal(res.statusCode, 503);
});
test("Redis REST adapter sends credentials privately and compares in a single atomic command", async () => {
  const requests = [];
  const redis = makeRedis(
    { UPSTASH_REDIS_REST_URL: "https://example.invalid", UPSTASH_REDIS_REST_TOKEN: "secret-test" },
    async (url, init) => {
      requests.push({ url, init });
      return { ok: true, json: async () => ({ result: requests.length === 1 ? null : 1 }) };
    },
  );
  assert.equal(await redis.get("test"), null);
  assert(await redis.compareAndSet("test", null, "state"));
  assert.equal(requests[0].init.headers.Authorization, "Bearer secret-test");
  assert.equal(JSON.parse(requests[1].init.body)[0], "EVAL");
  assert.equal(JSON.parse(requests[1].init.body).at(-1), "state");
});
