const test = require("node:test"),
  assert = require("node:assert/strict");
const { fingerprints, rulesCode } = require("../scripts/fingerprint.cjs"),
  published = require("./fingerprint.json");

// Seeded towns live the same days until a rule, number or wording changes.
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

// By 11:30 PM nearly everyone is asleep, so the end of a day shows little of how it
// was spent. Finn's work in another order changes only what he does by day.
test("a change to what neighbors do during the day is noticed", () => {
  const { work } = Town.PEOPLE[1],
    order = [...work];
  try {
    work.reverse();
    const now = fingerprints();
    for (const [seed, codes] of Object.entries(published))
      assert.notEqual(now[seed][0], codes[0], "seed " + seed + " on its first day");
    assert.notEqual(rulesCode(now), rulesCode(published));
  } finally {
    work.splice(0, work.length, ...order);
  }
});
