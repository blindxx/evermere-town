// A short code for each day of four seeded towns, compared by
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
const text = (value) => JSON.stringify(value, sorted);
// What the next half-hour replaces, so the end of a day cannot show it: where each
// neighbor was, what they were doing and how they felt. Memories are kept until then.
const moment = (s) => text([s.weather, s.event, s.people.map(({ mem, ...a }) => a)]);
// Town 3 goes on to the second Founders' Day, on Day 81. Town 4 is the only one with
// a silent first morning, when a neighbor's own progress opens the feed.
const DAYS = { 1: 30, 2: 30, 3: 81, 4: 1 };
function days(seed, count) {
  return withRandom(seeded(seed), () => {
    const s = T.fresh(),
      codes = [];
    s.lastReal = 0;
    let lived = crypto.createHash("sha256");
    while (codes.length < count) {
      T.tick(s);
      lived.update(moment(s));
      // The last half-hour of a day. Midnight already belongs to the next one.
      if (s.tick % 48 === 47) {
        codes.push(lived.update(text(s)).digest("hex").slice(0, 8));
        lived = crypto.createHash("sha256");
      }
    }
    return codes;
  });
}
// The live town was already recording under this name when the codes began to cover
// more. Add a line only when the check changes and the town does not, and show in the
// pull request that engine.js and chronicle.js are unchanged.
const SAME = { d182f595: "61694512" };
// One short name for all of them. Recorded history carries it, so that life under
// different rules can be told apart.
const rulesCode = (all) => {
  const code = crypto.createHash("sha256").update(JSON.stringify(all)).digest("hex").slice(0, 8);
  return SAME[code] || code;
};
const fingerprints = () =>
  Object.fromEntries(Object.entries(DAYS).map(([seed, count]) => [seed, days(seed, count)]));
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
