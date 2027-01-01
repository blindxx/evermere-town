const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  createHandler,
  encodeState,
  newTown,
  BASE_MS,
  DB_KEY,
  HISTORY_KEY,
} = require("../lib/cloud-town");
const History = require("../public/history");
const { createInspectHandler, makeReadOnlyRedis } = require("../lib/town-inspection");
const owner = "owner-test-placeholder";
const tester = "tester-placeholder-32-characters-minimum";
const now = 1700000000000;
const env = { VERCEL_ENV: "production", TOWN_ACCESS_KEY: owner, TOWN_TEST_KEY: tester };
function response() {
  return {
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
  };
}
async function call(handler, method = "GET", key = tester, body, url) {
  const res = response();
  await handler(
    { method, url, headers: key === null ? {} : { authorization: "Bearer " + key }, body },
    res,
  );
  return res;
}

test("tester reads the saved snapshot without initializing, syncing, or modifying it", async () => {
  const state = newTown(now);
  state.revision = 7;
  state.requests = ["private-request-id"];
  const raw = encodeState(state);
  let reads = 0,
    writes = 0,
    stored = raw;
  const handler = createInspectHandler({
    env,
    now: () => now + 48 * BASE_MS,
    dbFactory: () => ({
      async get(key) {
        assert.equal(key, DB_KEY);
        reads++;
        return stored;
      },
      async compareAndSet() {
        writes++;
        throw Error("must never write");
      },
    }),
  });
  for (let i = 0; i < 2; i++) {
    const result = await call(handler);
    assert.equal(result.statusCode, 200);
    assert.equal(result.headers["Cache-Control"], "no-store, max-age=0");
    assert.equal(result.body.access, "read-only");
    assert.equal(result.body.revision, 7);
    assert.equal(result.body.observedAt, now + 48 * BASE_MS);
    assert.equal(result.body.clockAsOf, now);
    assert.deepEqual(result.body.town, state.town);
    assert.equal(Object.hasOwn(result.body, "requests"), false);
    // History comes only when asked for. This database could not even answer.
    assert.equal(Object.hasOwn(result.body, "history"), false);
  }
  assert.equal(reads, 2);
  assert.equal(writes, 0);
  assert.equal(stored, raw);
  stored = null;
  const absent = await call(handler);
  assert.equal(absent.statusCode, 404);
  assert.equal(stored, null);
  assert.equal(writes, 0);
});

test("inspection authentication, configuration and methods fail before opening the database", async () => {
  let opens = 0;
  const dbFactory = () => {
    opens++;
    throw Error("must not open database");
  };
  for (const VERCEL_ENV of ["preview", "development", "staging", undefined]) {
    const handler = createInspectHandler({ env: { ...env, VERCEL_ENV }, dbFactory });
    for (const method of ["GET", "POST"])
      assert.equal((await call(handler, method)).statusCode, 403);
  }
  for (const TOWN_TEST_KEY of [undefined, "short", owner, " ".repeat(32)]) {
    const handler = createInspectHandler({ env: { ...env, TOWN_TEST_KEY }, dbFactory });
    assert.equal((await call(handler)).statusCode, 503);
  }
  const sameLong = "a".repeat(40);
  assert.equal(
    (
      await call(
        createInspectHandler({
          env: { ...env, TOWN_TEST_KEY: sameLong, TOWN_ACCESS_KEY: sameLong },
          dbFactory,
        }),
        "GET",
        sameLong,
      )
    ).statusCode,
    503,
  );
  const handler = createInspectHandler({ env, dbFactory });
  for (const key of [null, "wrong", owner])
    assert.equal((await call(handler, "GET", key)).statusCode, 401);
  for (const method of ["POST", "PUT", "DELETE", "PATCH", "HEAD"]) {
    const result = await call(handler, method, tester, {
      type: "reset",
      confirm: true,
      id: "test-reset-0001",
    });
    assert.equal(result.statusCode, 405);
    assert.equal(result.headers.Allow, "GET");
  }
  assert.equal(opens, 0);
});

test("tester cannot use the owner endpoint for reads, catch-up, or any mutations", async () => {
  let opens = 0;
  const handler = createHandler({
    env,
    dbFactory: () => {
      opens++;
      throw Error("must not open database");
    },
  });
  assert.equal((await call(handler, "GET")).statusCode, 401);
  for (const type of ["reset", "import", "event", "pause", "speed", "step"]) {
    assert.equal(
      (await call(handler, "POST", tester, { type, confirm: true, id: "test-action-" + type }))
        .statusCode,
      401,
    );
  }
  assert.equal(opens, 0);
});

test("inspection Redis adapter uses only the read-only token and only reads", async () => {
  const calls = [];
  const db = makeReadOnlyRedis(
    {
      KV_REST_API_URL: "https://example.invalid",
      KV_REST_API_TOKEN: "write-fixture",
      KV_REST_API_READ_ONLY_TOKEN: "read-fixture",
    },
    async (url, init) => {
      calls.push(JSON.parse(init.body));
      assert.equal(url, "https://example.invalid");
      assert.equal(init.headers.Authorization, "Bearer read-fixture");
      return { ok: true, json: async () => ({ result: "snapshot" }) };
    },
  );
  assert.equal(await db.get(DB_KEY), "snapshot");
  await db.count(HISTORY_KEY);
  await db.lines(HISTORY_KEY, -10, -1);
  assert.deepEqual(calls, [
    ["GET", DB_KEY],
    ["LLEN", HISTORY_KEY],
    ["LRANGE", HISTORY_KEY, "-10", "-1"],
  ]);
  assert.deepEqual(Object.keys(db), ["get", "count", "lines"]);
  assert.throws(
    () =>
      makeReadOnlyRedis({
        KV_REST_API_URL: "https://example.invalid",
        KV_REST_API_TOKEN: "write-fixture",
      }),
    /Read-only database/,
  );
});

// A saved town and a list of lines that can only be read.
function recorded(state, lines) {
  const asked = [];
  const at = (i) => (i < 0 ? Math.max(0, lines.length + i) : i);
  const handler = createInspectHandler({
    env,
    now: () => now,
    dbFactory: () => ({
      async get(key) {
        asked.push([key]);
        return encodeState(state);
      },
      async count(key) {
        asked.push([key]);
        return lines.length;
      },
      async lines(key, from, to) {
        asked.push([key, from, to]);
        const end = to < 0 ? lines.length + to : to;
        return end < 0 ? [] : lines.slice(at(from), end + 1);
      },
    }),
  });
  return {
    asked,
    read: (query, method = "GET", key = tester) =>
      call(handler, method, key, undefined, "/api/inspect-town" + query),
  };
}
const line = (tick, world = 5) => JSON.stringify({ v: 1, rules: "r", world, tick, at: tick });

test("a summary reads only the two ends of the history", async () => {
  const state = { ...newTown(now), revision: 3, history: { world: 5, from: 16, tick: 20 } },
    { asked, read } = recorded(state, [line(17), line(18), line(20)]);
  const { statusCode, body } = await read("?history=summary");
  assert.equal(statusCode, 200);
  assert.deepEqual(body.town, state.town);
  assert.deepEqual(body.history, {
    world: 5,
    from: 16,
    kept: 3,
    limit: History.LIMIT,
    first: { world: 5, tick: 17, at: 17, rules: "r" },
    last: { world: 5, tick: 20, at: 20, rules: "r" },
  });
  // The town first, so that history can never look older than it is.
  assert.deepEqual(asked, [[DB_KEY], [HISTORY_KEY], [HISTORY_KEY, 0, 0], [HISTORY_KEY, 2, 2]]);

  const old = newTown(now);
  delete old.history;
  const none = (await recorded(old, []).read("?history=summary")).body.history;
  assert.deepEqual([none.world, none.from, none.kept, none.last], [0, null, 0, null]);
});

test("history that cannot be read never hides the town", async () => {
  const state = newTown(now);
  for (const lines of [["{broken"], [line(17), "null"]]) {
    const { statusCode, body } = await recorded(state, lines).read("?history=summary");
    assert.equal(statusCode, 200);
    assert.deepEqual(body.town, state.town);
    assert.deepEqual(body.history, { unavailable: true });
  }
});

test("pages of history run back from the newest line and stay within bounds", async () => {
  const total = History.LIMIT + 47,
    lines = Array.from({ length: total }, (_, i) => line(17 + i));
  lines[total - 5] = "{broken";
  const { asked, read } = recorded(newTown(now), lines);
  const seen = [];
  let page = 0,
    more = true;
  while (more) {
    const { statusCode, body } = await read("?history=" + page);
    assert.equal(statusCode, 200);
    assert.deepEqual(Object.keys(body), ["access", "page", "more", "lines"]);
    assert.equal(body.page, page++);
    assert(body.lines.length <= History.PAGE);
    seen.unshift(...body.lines.map((row) => row.tick));
    more = body.more;
  }
  assert.equal(page, 7);
  assert.equal(seen.length, total - 1);
  assert(seen.every((tick, i) => !i || tick > seen[i - 1]));
  assert(!seen.includes(17 + total - 5));
  // Pages leave the saved town alone, and one request never asks for more than one page.
  assert(asked.every(([key, from, to]) => key === HISTORY_KEY && to - from + 1 === History.PAGE));
});

test("unknown history requests are refused before opening the database", async () => {
  const { asked, read } = recorded(newTown(now), [line(17)]);
  for (const query of [
    "?history=",
    "?history=7",
    "?history=-1",
    "?history=00",
    "?history=1e3",
    "?history=all",
    "?history=0&history=1",
    "?history=summary&history=summary",
  ])
    assert.equal((await read(query)).statusCode, 400, query);
  for (const [method, key, status] of [
    ["GET", owner, 401],
    ["GET", null, 401],
    ["POST", tester, 405],
    ["DELETE", tester, 405],
  ])
    assert.equal((await read("?history=0", method, key)).statusCode, status);
  assert.deepEqual(asked, []);
});
