// Day 1 at 8 AM through the start of Day 15, with no staged events.
const assert = require("node:assert/strict");
require("../public/engine.js");
const { seeded } = require("../tests/support/random");
const T = globalThis.Town;
const labels = ["Grumpy", "Uneasy", "Quiet", "Content", "Delighted"];
const rows = T.PEOPLE.map((p) => ({
  name: p.name,
  ...Object.fromEntries(labels.map((l) => [l, 0])),
}));
let shifts = 0,
  reversals = 0,
  soloFirst = 0;
const firstEntries = [],
  firstMeetings = [];
for (let seed = 1; seed <= 24; seed++) {
  Math.random = seeded(seed);
  const s = T.fresh(),
    start = s.tick,
    prev = s.people.map(T.mood),
    prior = [];
  let first = false,
    meeting = false;
  while (s.tick < 14 * 48) {
    T.tick(s);
    if (!meeting && (s.chats?.length || s.social?.some(T.isEncounter))) {
      meeting = true;
      firstMeetings.push((s.tick - start) / 2);
    }
    if (!first && (meeting || s.outings?.length)) {
      first = true;
      firstEntries.push((s.tick - start) / 2);
      if (!meeting) soloFirst++;
    }
    s.people.forEach((a, i) => {
      const label = T.mood(a);
      rows[i][label]++;
      const records = a.mem.filter((m) => m.shift?.tick === s.tick);
      assert.equal(records.length, Number(label !== prev[i]));
      if (label === prev[i]) return;
      const change = records[0].shift;
      assert.equal(change.from, prev[i]);
      assert.equal(change.to, label);
      assert.equal(T.moodExplanation(a, i), T.shiftReason(change, i) + ".");
      shifts++;
      if (prior[i]?.tick === s.tick - 1 && prior[i].from === label) reversals++;
      prior[i] = change;
      prev[i] = label;
    });
  }
  assert(first && meeting);
  assert(T.valid(JSON.parse(JSON.stringify(s))));
}
for (const row of rows) {
  const total = labels.reduce((sum, label) => sum + row[label], 0);
  for (const label of labels) row[label] = ((100 * row[label]) / total).toFixed(2);
}
console.table(rows);
console.log({
  shifts,
  reversals,
  reversalPercent: ((100 * reversals) / shifts).toFixed(1),
  soloFirst,
  longestWaitHours: Math.max(...firstEntries),
  longestPairWaitHours: Math.max(...firstMeetings),
});
