// A short code for each day of three seeded towns, compared by
// tests/fingerprint.test.js, and a name for those rules in public/history.js.
// After an intended change to how the town behaves: node scripts/fingerprint.cjs
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
require("../public/engine");
const { seeded, withRandom } = require("../tests/support/random");
const T = globalThis.Town,
  file = path.join(__dirname, "../tests/fingerprint.json"),
  historyFile = path.join(__dirname, "../public/history.js");
// The order in which fields were written is not part of how a town behaves.
const sorted = (key, value) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((k) => [k, value[k]]),
      )
    : value;
function days(seed, count) {
  return withRandom(seeded(seed), () => {
    const s = T.fresh(),
      codes = [];
    s.lastReal = 0;
    while (codes.length < count) {
      T.tick(s);
      // The last half-hour of a day. Midnight already belongs to the next one.
      if (s.tick % 48 === 47)
        codes.push(
          crypto.createHash("sha256").update(JSON.stringify(s, sorted)).digest("hex").slice(0, 8),
        );
    }
    return codes;
  });
}
// One short name for all of them. Recorded history carries it, so that life under
// different rules can be told apart.
const rulesCode = (all) =>
  crypto.createHash("sha256").update(JSON.stringify(all)).digest("hex").slice(0, 8);
const fingerprints = () => Object.fromEntries([1, 2, 3].map((seed) => [seed, days(seed, 30)]));
if (require.main === module) {
  const all = fingerprints();
  const lines = Object.entries(all).map(
    ([seed, codes]) => ' "' + seed + '":' + JSON.stringify(codes),
  );
  fs.writeFileSync(file, "{\n" + lines.join(",\n") + "\n}\n");
  fs.writeFileSync(
    historyFile,
    fs
      .readFileSync(historyFile, "utf8")
      .replace(/RULES = "[^"]*"/, 'RULES = "' + rulesCode(all) + '"'),
  );
  console.log(
    "Saved the new fingerprints. Say in the pull request which change to the town they record.",
  );
}
module.exports = { fingerprints, rulesCode };
