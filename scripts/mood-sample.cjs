// Seeded engine observations only. Skip the first 30 days of each town.
const assert = require("node:assert/strict");
require("../public/engine.js");
const { seeded } = require("../tests/support/random");
const T = globalThis.Town;
const labels = ["Delighted", "Content", "Quiet", "Uneasy", "Grumpy"];
const rows = [...T.PEOPLE.map((p) => p.name), "All"].map((name) => ({
  name,
  ...Object.fromEntries(labels.map((l) => [l, 0])),
}));
const overnight = { chats: 0, meetings: 0, solo: 0, early: 0 };
let nights = 0,
  active = 0,
  naps = 0,
  grumpy = 0,
  recovered = 0,
  extremes = 0;
for (let seed = 1; seed <= 20; seed++) {
  Math.random = seeded(seed);
  const s = T.fresh(),
    since = Array(6).fill(null);
  for (let i = 0; i < 94 * 48; i++) {
    T.tick(s);
    if (i < 30 * 48) continue;
    const h = T.hour(s);
    const chat = s.chats?.at(-1)?.tick === s.tick;
    const meetings = s.social?.filter((e) => e.tick === s.tick && T.isEncounter(e)).length || 0;
    if (h >= 23 || h < 5) {
      overnight.chats += Number(chat);
      overnight.meetings += meetings;
      overnight.solo += Number(s.outings?.at(-1)?.tick === s.tick);
    }
    if (h >= 5 && h < 6) overnight.early += Number(chat) + meetings;
    if (h === 0) {
      nights++;
      if (s.people.some((p) => !p.loc.startsWith("home"))) active++;
    }
    s.people.forEach((p, j) => {
      assert(p.energy >= 0 && p.energy <= 100 && p.mood >= 0 && p.mood <= 100);
      const label = T.mood(p);
      rows[j][label]++;
      rows.at(-1)[label]++;
      if (p.activity === "napping at home") naps++;
      if (label === "Grumpy" && since[j] === null && i < 93 * 48) {
        since[j] = i;
        grumpy++;
      }
      if (since[j] !== null && ["Quiet", "Content", "Delighted"].includes(label)) {
        if (i - since[j] <= 48) recovered++;
        since[j] = null;
      }
    });
  }
  assert(T.valid(JSON.parse(JSON.stringify(s))));
  extremes += Object.values(s.rel).filter((v) => Math.abs(v) === 100).length;
}
for (const row of rows) {
  const total = labels.reduce((n, l) => n + row[l], 0);
  for (const l of labels) row[l] = ((100 * row[l]) / total).toFixed(1);
}
console.table(rows);
console.log(overnight);
console.log({ nights, active, napTicks: naps, grumpy, recoveredInDay: recovered, extremes });
