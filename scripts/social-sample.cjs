// Reproducible observations of normal towns, no production data or writes.
const { gzipSync } = require("node:zlib");
const assert = require("node:assert/strict");
const { validImport } = require("../lib/cloud-town");
const { seeded } = require("../tests/support/random");
const T = globalThis.Town;
const stats = {
  encounters: 0,
  disputes: 0,
  space: 0,
  repairs: 0,
  extremes: 0,
  opportunities: Array(6).fill(0),
};
const firstTradition = [],
  sizes = [],
  first = [],
  firstMeeting = [],
  chatPairs = new Set();
const pacing = {
  awakeTicks: 0,
  meetingTicks: 0,
  chatTicks: 0,
  either: 0,
  chats: Array(6).fill(0),
  endBands: {},
};

function size(s) {
  const json = JSON.stringify({ type: "import", id: "x".repeat(100), confirm: true, town: s });
  return { chars: json.length, gzip: gzipSync(json).length };
}
let example;
for (let seed = 1; seed <= 100; seed++) {
  Math.random = seeded(seed);
  const s = T.fresh();
  let firstSeen = false,
    met = false;
  for (let i = 0; i < 1440; i++) {
    T.tick(s);
    const chat = s.chats?.at(-1)?.tick === s.tick ? s.chats.at(-1) : null;
    const meeting = s.social?.some((e) => e.tick === s.tick && T.isEncounter(e));
    if (meeting && !met) {
      firstMeeting.push(i + 1);
      met = true;
    }
    if ((chat || meeting) && !firstSeen) {
      first.push(i + 1);
      firstSeen = true;
    }
    if (T.hour(s) >= 6.5 && T.hour(s) < 22.5) {
      pacing.awakeTicks++;
      if (meeting) pacing.meetingTicks++;
      if (chat) pacing.chatTicks++;
      if (meeting || chat) pacing.either++;
    }
    if (chat) {
      chat.ids.forEach((id) => pacing.chats[id]++);
      chatPairs.add(T.pair(...chat.ids));
      assert(chat.ids.every((id) => s.people[id].loc === chat.loc));
    }
    for (let j = (s.social?.length || 0) - 1; j >= 0 && s.social[j].tick === s.tick; j--) {
      const e = s.social[j];
      if (e.kind === "space") {
        stats.space++;
        continue;
      }
      if (["gathering", "drift"].includes(e.kind)) continue;
      stats.encounters++;
      e.ids.forEach((id) => stats.opportunities[id]++);
      if (e.kind === "dispute") stats.disputes++;
      if (e.kind === "repair") stats.repairs++;
    }
    assert(s.people.every((p) => p.mood >= 0 && p.mood <= 100));
  }
  assert(validImport(s));
  firstTradition.push(s.traditions[0]?.first ?? Infinity);
  stats.extremes += Object.values(s.rel).filter((x) => x >= 65 || x < -35).length;
  for (const score of Object.values(s.rel)) {
    const band = T.relation(score);
    pacing.endBands[band] = (pacing.endBands[band] || 0) + 1;
  }
  sizes.push(size(s));
  example = s;
}
console.log(
  "Resident traditions, median first day / towns by Day 4",
  firstTradition.sort((a, b) => a - b)[50],
  firstTradition.filter((d) => d <= 4).length,
);
console.log(
  pacing,
  "Pairs chatting",
  chatPairs.size,
  "Median ticks to first exchange / scored meeting",
  first.sort((a, b) => a - b)[50],
  firstMeeting.sort((a, b) => a - b)[50],
);
console.log(
  stats,
  "Median",
  sizes.sort((a, b) => a.chars - b.chars)[50],
  "Largest sampled",
  sizes.at(-1),
);
// Stress the serialization envelope with full history and padded prose,
// including a maximum-size, six-person gathering on each retained row.
const prose = (n) =>
  Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join(
    "",
  );
const s = example;
s.tick = 9999999;
for (const p of s.people) if (p.cause) p.cause.tick = s.tick;
s.news = Array.from({ length: 600 }, (_, i) => ({
  id: 9000000 - i,
  day: 200000,
  hour: 17.5,
  kind: "A little intervention",
  title: prose(90),
  body: prose(180),
  socialId: 1,
}));
s.seq = 9000000;
for (const p of s.people)
  p.mem = Array.from({ length: 35 }, () => ({ day: 200000, text: prose(180), socialId: 1 }));
const ids = [0, 1, 2, 3, 4, 5],
  bonds = Object.keys(s.rel).map((k) => [...k.split("-").map(Number), -100, -96]);
s.socialSeq = 1000000;
s.social = Array.from({ length: T.HISTORY_LIMIT }, (_, i) => ({
  id: s.socialSeq - T.HISTORY_LIMIT + 1 + i,
  tick: s.tick - 128 + i,
  kind: "gathering",
  topic: prose(96),
  ids,
  loc: "workshop",
  bonds,
  moods: ids.map(() => [99.99999999999999, 99.99999999999999]),
}));
assert(validImport(s));
assert(size(s).chars < 500000);
console.log("Full-capacity stress fixture", size(s));
