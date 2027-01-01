const test = require("node:test"),
  assert = require("node:assert/strict");
const { processTown } = require("../lib/cloud-town"),
  { openPage } = require("./support/page");
test("browser client opens authenticated shared town, submits a step, and reloads same state", async () => {
  let raw = null;
  const db = {
    async get() {
      return raw;
    },
    async compareAndSet(k, p, v) {
      if (p !== raw) return false;
      raw = v;
      return true;
    },
  };
  const session = {},
    calls = [];
  const { elem, run, draw } = openPage({
    live: true,
    sessionStorage: {
      getItem: (k) => session[k] ?? null,
      setItem: (k, v) => (session[k] = v),
      removeItem: (k) => delete session[k],
    },
    fetch: async (url, init) => {
      calls.push(init);
      if (init.headers.Authorization !== "Bearer correct-test-key")
        return { status: 401, ok: false, json: async () => ({ error: "invalid key" }) };
      const x = await processTown(db, init.body ? JSON.parse(init.body) : null, 1700000000000);
      return { status: x.status, ok: x.status === 200, json: async () => x.body };
    },
  });
  assert.equal(calls.length, 0);
  elem("accessKey").value = "correct-test-key";
  await elem("accessForm").onsubmit({ preventDefault() {} });
  assert.equal(elem("cloudGate").hidden, true);
  assert.equal(elem("time").textContent, "8:00 AM");
  assert.match(elem("people").innerHTML, /Mara/);
  draw(2500);
  assert.equal(elem("time").textContent, "8:00 AM");
  elem("step").onclick();
  await run("queue");
  assert.equal(elem("time").textContent, "8:30 AM");
  assert.equal(JSON.parse(calls.at(-1).body).type, "step");
  assert.equal(elem("saveStatus").textContent, "Cloud synced");
  elem("signOut").onclick();
  assert.equal(elem("cloudGate").hidden, false);
  assert.equal(session["evermere.cloud.key"], undefined);
});
test("a paused live town puts a neighbor with a new activity in place at once", async () => {
  require("../public/engine");
  const town = globalThis.Town.fresh();
  Object.assign(town, { paused: true });
  Object.assign(town.people[1], { loc: "river", activity: "comparing river stones" });
  let revision = 1;
  const page = openPage({
    live: true,
    sessionStorage: { getItem: () => "correct-test-key", setItem() {}, removeItem() {} },
    fetch: async () => ({
      status: 200,
      ok: true,
      json: async () => ({ town: JSON.parse(JSON.stringify(town)), revision: revision++ }),
    }),
  });
  const { run } = page,
    at = () => run("JSON.stringify([positions[1].x,positions[1].y])"),
    spot = () => run("JSON.stringify(positions[1].spot.slice(0,2))");
  await run("request()");
  const first = at();
  town.people[1].activity = "casting a line";
  await run("request()");
  page.draw();
  assert(run("TownMotion.PLACES.river.dock.flat().includes(positions[1].spot)"));
  assert.notEqual(at(), first);
  assert.equal(at(), spot());
});
