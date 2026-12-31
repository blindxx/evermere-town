const test = require("node:test"),
  assert = require("node:assert/strict");
const { fingerprints } = require("../scripts/fingerprint.cjs"),
  published = require("./fingerprint.json");

// Seeded towns live the same 30 days until a rule, number or wording changes.
// A difference is not always a mistake, but it must never be a surprise.
test("the same seed still gives the same town", () => {
  const now = fingerprints();
  assert.deepEqual(Object.keys(now), Object.keys(published));
  const changed = Object.entries(now).flatMap(([seed, codes]) => {
    const day = codes.findIndex((code, i) => code !== published[seed][i]);
    return day < 0 ? [] : ["seed " + seed + " from day " + (day + 1)];
  });
  assert.equal(
    changed.length,
    0,
    "The town now behaves differently: " +
      changed.join(", ") +
      ". If that is intended and approved, run node scripts/fingerprint.cjs and say so in the pull request.",
  );
});
