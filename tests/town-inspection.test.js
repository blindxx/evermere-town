const test = require("node:test"),
  assert = require("node:assert/strict");
const { createHandler, encodeState, newTown, BASE_MS, DB_KEY } = require("../lib/cloud-town");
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
async function call(handler, method = "GET", key = tester, body) {
  const res = response();
  await handler(
    { method, headers: key === null ? {} : { authorization: "Bearer " + key }, body },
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

test("inspection Redis adapter uses only the read-only token and supports only GET", async () => {
  let calls = 0;
  const db = makeReadOnlyRedis(
    {
      KV_REST_API_URL: "https://example.invalid",
      KV_REST_API_TOKEN: "write-fixture",
      KV_REST_API_READ_ONLY_TOKEN: "read-fixture",
    },
    async (url, init) => {
      calls++;
      assert.equal(url, "https://example.invalid");
      assert.equal(init.headers.Authorization, "Bearer read-fixture");
      assert.deepEqual(JSON.parse(init.body), ["GET", DB_KEY]);
      return { ok: true, json: async () => ({ result: "snapshot" }) };
    },
  );
  assert.equal(await db.get(DB_KEY), "snapshot");
  assert.equal(calls, 1);
  assert.equal(db.compareAndSet, undefined);
  assert.throws(
    () =>
      makeReadOnlyRedis({
        KV_REST_API_URL: "https://example.invalid",
        KV_REST_API_TOKEN: "write-fixture",
      }),
    /Read-only database/,
  );
});
