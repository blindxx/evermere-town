"use strict";
const assert = require("node:assert/strict");
const URL = "https://evermere-town.vercel.app/api/inspect-town?history=summary";
(async () => {
  const key = process.env.TOWN_TEST_KEY;
  if (typeof key !== "string" || key.trim().length < 32)
    throw Error("Configure the production tester secret first.");
  const options = { method: "GET", redirect: "error", cache: "no-store" };
  const anonymous = await fetch(URL, options);
  assert.equal(anonymous.status, 401, "Anonymous inspection should be denied");
  const response = await fetch(URL, { ...options, headers: { Authorization: "Bearer " + key } });
  assert.equal(response.status, 200, "Authenticated read-only snapshot should be available");
  assert.match(response.headers.get("cache-control") || "", /no-store/);
  const snapshot = await response.json();
  assert.equal(snapshot.access, "read-only");
  assert(Number.isInteger(snapshot.revision) && snapshot.revision >= 0);
  assert(Number.isFinite(snapshot.observedAt) && Number.isFinite(snapshot.clockAsOf));
  assert(Number.isInteger(snapshot.town?.tick) && snapshot.town.tick >= 0);
  assert.equal(snapshot.town?.people?.length, 6);
  assert(Array.isArray(snapshot.town?.news));
  assert(!Object.hasOwn(snapshot, "requests"));
  const { history, town } = snapshot;
  assert(Number.isInteger(history?.kept), "Recorded history should be readable");
  // Nothing is due until the first half-hour saved by a version that records.
  if (history.from !== null && town.tick > history.from)
    assert(
      history.last?.world >= history.world &&
        (history.last.world > history.world || history.last.tick >= town.tick),
      "Recorded history should have reached the saved town",
    );
  // Public repository: do not publish actual live history, timestamps, keys or scores.
  console.log(
    "Production inspection authenticated successfully. Saved-town shape, readable history and no-store verified.",
  );
})().catch(() => {
  console.error(
    "Production inspection failed. Check deployment, tester secret, read-only database configuration, authentication and whether history is being recorded.",
  );
  process.exitCode = 1;
});
