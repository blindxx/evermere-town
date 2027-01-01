// The save and the history run as a script inside Redis. These tests use a real
// one, so that the script itself is tested and not a copy of it.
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
  DB_KEY,
  HISTORY_KEY,
} = require("../lib/cloud-town");
const { createInspectHandler } = require("../lib/town-inspection");
const History = require("../public/history");
const R = require("../public/report");
const { openRedis } = require("./support/redis");
const now = 1700000000000;
const env = {
  VERCEL_ENV: "production",
  TOWN_ACCESS_KEY: "owner-test-placeholder",
  TOWN_TEST_KEY: "tester-placeholder-32-characters-minimum",
  UPSTASH_REDIS_REST_URL: "https://example.invalid",
  UPSTASH_REDIS_REST_TOKEN: "write-fixture",
  UPSTASH_REDIS_REST_READ_ONLY_TOKEN: "read-fixture",
};
const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("saving and recording in a real Redis", async (t) => {
  const redis = await openRedis();
  if (!redis) return t.skip("redis-server is not installed here");
  t.after(() => redis.close());
  let fetcher = redis.fetcher;
  const db = makeRedis(env, (...args) => fetcher(...args));
  const saved = async () => decodeState(await redis.command(["GET", DB_KEY]));
  const lines = async () =>
    (await redis.command(["LRANGE", HISTORY_KEY, "0", "-1"])).map((line) => JSON.parse(line));
  const ticks = async () => (await lines()).map((line) => line.tick);
  const fresh = async (state = newTown(now)) => {
    fetcher = redis.fetcher;
    await redis.command(["FLUSHALL"]);
    await redis.command(["SET", DB_KEY, encodeState(state)]);
  };
  const step = (n) => ({ id: "redis-step-" + n, type: "step" });

  // What the private page receives, through the read-only adapter.
  const real = global.fetch;
  t.after(() => (global.fetch = real));
  global.fetch = redis.fetcher;
  const read = async (query) => {
    const reply = {};
    await createInspectHandler({ env })(
      {
        method: "GET",
        url: "/api/inspect-town" + query,
        headers: { authorization: "Bearer " + env.TOWN_TEST_KEY },
      },
      {
        setHeader() {},
        status(n) {
          reply.status = n;
          return this;
        },
        json: (body) => (reply.body = body),
      },
    );
    assert.equal(reply.status, 200);
    return reply.body;
  };

  await t.test("a first town, a full catch-up and a step are each recorded once", async () => {
    await processTown(db, null, now);
    assert.deepEqual(await ticks(), []);
    await processTown(db, null, now + BASE_MS * MAX_TICKS);
    await processTown(db, step(1), now + BASE_MS * MAX_TICKS);
    assert.deepEqual(await ticks(), run(17, 17 + MAX_TICKS));
    assert.equal((await saved()).town.tick, 17 + MAX_TICKS);
  });

  await t.test("when visitors collide, only the half-hours that were saved are kept", async () => {
    await fresh();
    const replies = await Promise.all(
      [1, 2, 3, 4, 5, 5].map((n) => processTown(db, step(n), now + BASE_MS * 2)),
    );
    assert(replies.every((reply) => reply.status === 200));
    assert.deepEqual(await ticks(), run(17, 23));
    assert.equal((await saved()).town.tick, 23);
  });

  await t.test("a history that cannot be written never stops the town", async (t) => {
    const logged = t.mock.method(console, "error", () => {});
    await fresh();
    await redis.command(["SET", HISTORY_KEY, "not a list"]);
    let calls = 0;
    fetcher = (...args) => (calls++, redis.fetcher(...args));
    const reply = await processTown(db, step(1), now + BASE_MS * 3);
    assert.deepEqual([reply.status, (await saved()).town.tick], [200, 20]);
    assert.equal(await redis.command(["GET", HISTORY_KEY]), "not a list");
    // The script saved the town by itself: one read and one save, no second attempt.
    assert.equal(calls, 2);
    assert.match(logged.mock.calls[0].arguments.join(), /saved, but not its history/);
  });

  await t.test("only the latest lines are kept", async () => {
    await fresh();
    const old = Array.from({ length: History.LIMIT + 40 }, () => "{}");
    for (let i = 0; i < old.length; i += 1000)
      await redis.command(["RPUSH", HISTORY_KEY, ...old.slice(i, i + 1000)]);
    // Dropped about once a town day, not on every half-hour.
    await processTown(db, null, now + BASE_MS * 7);
    assert.equal(await redis.command(["LLEN", HISTORY_KEY]), History.LIMIT + 47);
    await processTown(db, null, now + BASE_MS * 8);
    assert.equal(await redis.command(["LLEN", HISTORY_KEY]), History.LIMIT);
    assert.deepEqual((await ticks()).slice(-8), run(17, 24));
  });

  // The worst case for the second attempt: Redis has saved, and still says no.
  await t.test("a refusal after the save never applies an action twice", async (t) => {
    t.mock.method(console, "error", () => {});
    const actions = {
      step: {},
      event: { event: "market" },
      speed: { speed: 12 },
      pause: { paused: true },
      reset: { confirm: true },
    };
    for (const [type, more] of Object.entries(actions)) {
      await fresh();
      let refused = 0;
      fetcher = async (url, init) => {
        const reply = await redis.fetcher(url, init),
          sent = JSON.parse(init.body);
        if (sent[0] !== "EVAL" || sent[2] !== "2" || refused++) return reply;
        return { ok: false, status: 400, json: async () => ({ error: "ERR" }) };
      };
      const reply = await processTown(
        db,
        { id: "redis-refused-" + type, type, ...more },
        now + BASE_MS * 2,
      );
      const { town, revision, requests } = await saved();
      assert.equal(refused, 1, type);
      assert.equal(reply.status, 200, type);
      assert.deepEqual([revision, requests], [1, ["redis-refused-" + type]], type);
      assert.equal(town.tick, { step: 19, reset: 16 }[type] || 18, type);
      assert.equal(
        town.news.filter((n) => n.title === "Traveling market").length,
        +(type === "event"),
      );
      assert.deepEqual(await ticks(), run(17, type === "step" ? 19 : 18), type);
    }
  });

  await t.test("if the database never accepts history, the page says so", async (t) => {
    t.mock.method(console, "error", () => {});
    await fresh();
    fetcher = async (url, init) =>
      JSON.parse(init.body)[2] === "2"
        ? { ok: false, status: 400, json: async () => ({ error: "ERR" }) }
        : redis.fetcher(url, init);
    const warning = async () => {
      const { town, history } = await read("?history=summary");
      return R.build(town, { meta: { source: "live", history } }).warning;
    };
    assert(!(await warning()));
    await processTown(db, null, now + BASE_MS * 480);
    assert.equal((await saved()).town.tick, 496);
    assert.match(await warning(), /not working.* latest 480 half-hours did not reach/);
    // A reset starts again: nothing is due yet, and then it is.
    const reset = { id: "redis-never-reset", type: "reset", confirm: true };
    await processTown(db, reset, now + BASE_MS * 480);
    assert(!(await warning()));
    await processTown(db, null, now + BASE_MS * 481);
    assert.match(await warning(), /latest 1 half-hour did not reach/);
  });

  await t.test("the inspection key reads it back, and reading changes nothing", async () => {
    await fresh();
    await processTown(db, null, now + BASE_MS * 60);
    const before = [await redis.command(["GET", DB_KEY]), await lines()];
    const { history, town } = await read("?history=summary");
    assert.deepEqual(
      [history.from, history.kept, history.first.tick, history.last.tick, town.tick],
      [16, 60, 17, 76, 76],
    );
    const page = await read("?history=0");
    assert.deepEqual([page.lines, page.more], [before[1], false]);
    assert.deepEqual((await read("?history=1")).lines, []);
    assert.deepEqual([await redis.command(["GET", DB_KEY]), await lines()], before);
  });
});
