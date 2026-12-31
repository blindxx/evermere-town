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
