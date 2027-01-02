// What published versions wrote must keep loading and keep its meaning.
//
// Never edit or rebuild a saved town, or change an expected value here, to make
// a test pass: a real town would break the same way. Keep accepting the old
// value in the game, and add the new one. When a change alters what is saved,
// add a town with scripts/save-town.cjs. Saved towns are seeded, never live.
const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { validImport, processTown, decodeState, BASE_MS } = require("../lib/cloud-town");
const { openLocalStore } = require("../public/sandbox");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;
const folder = path.join(__dirname, "saves"),
  lines = require("./saves/lines.json");

// Both ways a town is opened: a cloud import and a sandbox reload.
function opens(town, note) {
  assert(validImport(town), note + ": cloud import refused it");
  const local = openLocalStore({ getItem: () => JSON.stringify(town) }, "preview:saves").sync();
  assert.equal(local.status, "saved", note + ": the sandbox would start over");
  assert.deepEqual(local.town, town, note);
}

// Each town, the commit whose engine wrote it, and what makes it worth keeping.
const towns = {
  // a7990dc, seed 34. Before chats, with the kitten that puppies later replaced.
  "3b1": (s) => !s.chats && s.event.id === "kitten" && s.social.some((e) => e.trigger === "kitten"),
  // 433ed88, seed 5. The last version before mood responses, with full histories.
  "3b2b": (s) =>
    s.chats.length === 48 &&
    s.social.length === 128 &&
    s.socialSeq > 128 &&
    s.founding &&
    s.traditions.length,
  // b972910, seed 6. A preview of 3B.3A that wrote response version 1.
  "3b3a-first-responses": (s) =>
    s.social.some((e) => e.response === 1 && e.script === 1) && s.outings.length,
  // 45c65ea, seed 39. Published 3B.3A, with held mood labels and a day-one note.
  "3b3a": (s) =>
    s.social.some((e) => e.response === 2) &&
    s.people.some((p) => p.moodBand) &&
    s.outings.some((e) => e.progress),
  // Seed 397, written by the pull request that added Juniper's habit, the pastimes and more
  // kinds of work (3B.3B piece 7, part 1).
  "3b3b-activities": (s) =>
    s.outings.some((e) => e.topic === "tending the moonflowers") &&
    s.outings.some((e) => e.ids[0] === 2 && e.loc === "square") &&
    s.people[2].activity === "planting seeds in old boots" &&
    s.people[5].activity === "building a kite",
};
test("every saved town is listed here", () => {
  const files = fs
    .readdirSync(folder)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => f.slice(0, -4));
  assert.deepEqual(files.sort(), Object.keys(towns).sort());
});
for (const [name, special] of Object.entries(towns))
  test("the saved " + name + " town opens and carries on", async () => {
    const raw = fs.readFileSync(path.join(folder, name + ".txt"), "utf8").trim();
    const { town } = decodeState(raw);
    assert(special(town), "This town no longer holds what it was kept for");
    opens(town, name);
    // The live server continues a stored town without validating it first.
    let stored = raw;
    const db = {
      // Under any other key the live site would find nothing and start a new town.
      async get(key) {
        assert.equal(key, "evermere:shared-town:v1");
        return stored;
      },
      async compareAndSet(key, old, next) {
        assert.equal(key, "evermere:shared-town:v1");
        if (old !== stored) return false;
        stored = next;
        return true;
      },
    };
    const random = Math.random;
    let later;
    try {
      Math.random = seeded(5);
      later = (await processTown(db, null, town.lastReal + BASE_MS * 96)).body.town;
    } finally {
      Math.random = random;
    }
    assert.equal(later.tick, town.tick + 96);
    opens(later, name + " two days later");
    // Two more days add history. They never rewrite what was already recorded.
    for (const old of town.social) {
      const now = later.social.find((e) => e.id === old.id);
      if (now) assert.deepEqual(now, old);
    }
  });

// Mood changes by resident, in PEOPLE order. A bond of 35 or more adds to a
// friendly moment and one below -35 to an argument.
const effects = {
  1: {
    moment: [7, 6, 10, 7, 7, 11],
    friends: [10, 9, 13, 10, 10, 14],
    dispute: [-14, -11, -12, -18, -13, -15],
    rivals: [-17, -14, -15, -21, -16, -18],
    repair: [12, 11, 15, 12, 12, 16],
    apology: [12, 11, 15, 12, 12, 16],
  },
  2: {
    moment: [7, 6, 10, 7, 7, 11],
    friends: [10, 9, 13, 10, 10, 14],
    dispute: [-14, -11, -15, -18, -13, -15],
    rivals: [-17, -14, -18, -21, -16, -18],
    repair: [12, 11, 15, 12, 12, 16],
    apology: [12, 11, 15, 12, 12, 16],
  },
};
// Earlier records have no version. Only who spoke first made a difference.
const unversioned = {
  moment: [5, 5],
  friends: [5, 5],
  dispute: [-8, -6],
  rivals: [-8, -6],
  repair: [7, 7],
  apology: [7, 7],
};
function meeting(type, ids) {
  const s = T.fresh(),
    kind = { friends: "moment", rivals: "dispute", apology: "repair" }[type] || type;
  // Bonds on both sides of each boundary.
  s.rel[T.pair(...ids)] = { moment: 34, friends: 35, dispute: -35, rivals: -36 }[type] ?? 0;
  withRandom(
    () => 0.99,
    () => {
      if (type === "repair") T.tick(s, { kind: "dispute", ids, loc: "garden" });
      T.tick(s, { kind, ids, loc: "garden" });
    },
  );
  const row = s.social.at(-1);
  assert.equal(row.kind, type === "apology" ? type : kind);
  return { s, row };
}
test("the current mood responses are listed here, so that they stay as published", () => {
  const { response } = meeting("moment", [0, 1]).row;
  assert(
    effects[response],
    "Add response version " + response + " to effects, and save a town that uses it",
  );
});
test("published mood changes stay valid for every resident, kind of meeting and bond", () => {
  for (const [version, byType] of [...Object.entries(effects), [null, unversioned]])
    for (const type of Object.keys(unversioned)) {
      for (let i = 0; i < 6; i++) {
        const ids = [i, (i + 1) % 6],
          { s, row } = meeting(type, ids);
        if (version === null) delete row.response;
        else row.response = Number(version);
        row.moods = ids.map((id, n) => [50, 50 + byType[type][version === null ? n : id]]);
        opens(
          s,
          "Response " +
            (version ?? "without a version") +
            ", " +
            type +
            ", " +
            ids.map((id) => T.PEOPLE[id].name).join(" and "),
        );
      }
    }
});

// Saves and recorded history name what a neighbor was doing by these words.
const activities = [
  ["kneading dough", "testing a honey loaf", "packing warm rolls"],
  ["casting a line", "watching kingfishers", "comparing river stones"],
  ["planting bulbs", "watering seedlings", "saving seeds"],
  ["sorting brass gears", "testing a contraption", "sketching blueprints"],
  ["cataloguing books", "writing town history", "mending old pages"],
  ["drawing a treasure map", "looking for lost buttons", "inventing a game"],
  ["sleeping at home", "napping at home", "resting at home"],
  ["tinkering by lamplight", "reading by lamplight", "mapping the moonlit square"],
  ["taking a walk in the moonlight"],
  ["sharing a dry corner", "browsing the market", "investigating the letter"],
  ["watching fireflies", "holding a candle", "looking for the puppy", "looking for the kitten"],
  ["strolling around", "watching the fountain", "drinking tea", "listening to conversation"],
  ["skipping stones", "enjoying the water", "admiring flowers", "enjoying the fresh air"],
  ["reading a book", "looking through old maps"],
  ["stopping for an early tea", "starting the day", "stopping by for a warm roll"],
  ["taking a lunch break", "looking for a friend", "taking some space"],
  ["celebrating Founders’ Day", "out for a visit", "gathering in the square"],
  ["cooling loaves by the door", "mending a net", "planting seeds in old boots"],
  ["tuning the weather bell", "straightening crooked signs", "building a kite"],
  ["feeding crumbs to the birds", "whittling a wooden fish", "picking wildflowers"],
  ["winding up a tin bird", "jotting down gossip", "flying a kite"],
  ["tossing a coin in the fountain", "reading the Evermere Post", "floating a paper boat"],
  ["counting butterflies", "sketching the rooftops"],
  ["watching the stars", "listening to the crickets", "tending the moonflowers"],
].flat();
test("every published activity is still known by the same words", () => {
  assert.deepEqual(
    Object.keys(T.ACTIVITIES).sort(),
    activities.sort(),
    "Add a new activity to this list. Never reword or remove one",
  );
});

test("published activities, event moments and held moods stay valid", () => {
  const outing = (id, loc, topic, tick = 20, extra = {}) => {
    const s = T.fresh();
    s.tick = 68;
    s.outings = [{ kind: "outing", tick, id: "outing-" + tick, ids: [id], loc, topic, ...extra }];
    return s;
  };
  for (const [loc, topic, ids] of [
    ["inn", "stopping for an early tea", [0, 1]],
    ["square", "taking a walk in the moonlight", [2, 3, 4, 5]],
    ["garden", "tending the moonflowers", [2]],
    ["workshop", "tinkering by lamplight", [3]],
    ["library", "reading by lamplight", [4]],
    ["square", "mapping the moonlit square", [5]],
  ])
    for (const id of ids) opens(outing(id, loc, topic), topic);
  // A quiet first morning, from 9:30 to 11:30, records one resident at work.
  for (const [id, [loc, ...work]] of [
    [
      "bakery",
      "kneading dough",
      "testing a honey loaf",
      "packing warm rolls",
      "cooling loaves by the door",
    ],
    ["river", "casting a line", "watching kingfishers", "comparing river stones", "mending a net"],
    [
      "garden",
      "planting bulbs",
      "watering seedlings",
      "saving seeds",
      "planting seeds in old boots",
    ],
    [
      "workshop",
      "sorting brass gears",
      "testing a contraption",
      "sketching blueprints",
      "tuning the weather bell",
    ],
    [
      "library",
      "cataloguing books",
      "writing town history",
      "mending old pages",
      "straightening crooked signs",
    ],
    [
      "square",
      "drawing a treasure map",
      "looking for lost buttons",
      "inventing a game",
      "building a kite",
    ],
  ].entries())
    for (const topic of work)
      for (const tick of [19, 23]) opens(outing(id, loc, topic, tick, { progress: true }), topic);
  for (const [trigger, topic] of [
    ["rain", "shared an umbrella and laughed at the puddles"],
    ["market", "bought matching little wooden charms"],
    ["letter", "pieced together a clue in the strange letter"],
    ["fireflies", "made paper lanterns and watched the fireflies"],
    ["power", "told stories together by candlelight"],
    ["puppy", "coaxed the shy puppy closer with a gentle whistle"],
    ["kitten", "coaxed the little kitten out with scraps of food"],
  ]) {
    const { s, row } = meeting("moment", [0, 2]);
    delete row.script;
    Object.assign(row, { trigger, topic });
    opens(s, topic);
  }
  // A label can be held up to two points past each boundary.
  for (const [boundary, below, above] of [
    [25, "Grumpy", "Uneasy"],
    [45, "Uneasy", "Quiet"],
    [65, "Quiet", "Content"],
    [85, "Content", "Delighted"],
  ]) {
    for (const [mood, moodBand] of [
      [boundary - 2, above],
      [boundary + 1.9, below],
    ]) {
      const s = T.fresh();
      Object.assign(s.people[3], { mood, moodBand });
      opens(s, moodBand + " held at " + mood);
      assert.equal(T.mood(s.people[3]), moodBand);
    }
  }
  // Weather now, and the weather that returns after a storm.
  for (const weather of ["Clear", "Cloudy", "Mist", "Rain"]) {
    const s = T.fresh();
    s.weather = weather;
    opens(s, weather);
    s.weather = "Rain";
    s.event = { id: "rain", until: s.tick + 3, previousWeather: weather };
    opens(s, "A storm after " + weather);
  }
  // The reasons residents remember for a change of mood.
  for (const kind of [
    "setback",
    "progress",
    "achievement",
    "solitude",
    "loneliness",
    "boredom",
    "favorite",
    "bustle",
    "rain",
    "fatigue",
    "rest",
    "settling",
    "moment",
    "dispute",
    "repair",
    "apology",
  ]) {
    const s = T.fresh(),
      a = s.people[3];
    a.mem = [
      {
        day: 1,
        text: "What happened.",
        shift: { tick: s.tick, from: "Quiet", to: "Content", kind },
      },
    ];
    if (kind !== "settling") a.cause = { tick: s.tick, kind, delta: 3 };
    opens(s, "A change because of " + kind);
  }
});

test("a town filled to every published limit opens", () => {
  const { town } = decodeState(fs.readFileSync(path.join(folder, "3b2b.txt"), "utf8").trim());
  const note = town.people[0].mem.find((m) => !m.socialId),
    place = town.traditions[0];
  assert(note);
  for (const a of town.people) while (a.mem.length < 35) a.mem.push({ ...note });
  while (town.news.length < 600)
    town.news.push({
      id: 1,
      day: 1,
      hour: 8,
      title: "Old news",
      body: "A quiet day.",
      kind: "Town news",
    });
  while (town.traditions.length < 9)
    town.traditions.push({ ...place, name: "Tradition " + town.traditions.length });
  town.outings = Array.from({ length: 12 }, (_, i) => ({
    kind: "outing",
    tick: 60 + i * 9,
    id: "outing-" + (60 + i * 9),
    ids: [1],
    loc: "inn",
    topic: "stopping for an early tea",
  }));
  assert.equal(town.social.length, 128);
  assert.equal(town.chats.length, 48);
  opens(town, "A full town");
});

// Only topics are saved. The words come from the game each time, so an edited
// line would change a conversation that visitors have already read.
test("published conversations keep their exact words", () => {
  const said = (e) => T.dialogue(e).map((line) => line.text);
  const names = T.PEOPLE.map((p) => p.name.toLowerCase());
  for (const [topic, { ask, replies, then }] of Object.entries(lines.chats))
    replies.forEach((reply, b) => {
      const own = names.indexOf(topic),
        ids = [own < 0 ? (b + 1) % 6 : own, b];
      if (ids[0] === b) return;
      assert.deepEqual(said({ kind: "chat", ids, topic }), [ask, reply], topic);
      assert.deepEqual(said({ kind: "chat", ids, topic, turns: 4 }), [ask, reply, ...then], topic);
    });
  for (const { place, topic, lines: expected } of lines.disputes) {
    for (const loc of place === "any" ? ["square", "inn"] : [place])
      assert.deepEqual(
        said({ kind: "dispute", script: 1, ids: [0, 1], loc, topic }),
        expected,
        topic,
      );
  }
  for (const { topic, lines: expected } of lines.moments)
    assert.deepEqual(
      said({ kind: "moment", script: 1, ids: [0, 1], loc: "square", topic }),
      expected,
      topic,
    );
  for (const { kind, bond, lines: expected } of lines.amends)
    assert.deepEqual(
      said({
        kind,
        script: 1,
        ids: [0, 1],
        loc: "square",
        topic: "an apology",
        bonds: [[0, 1, bond - 13, bond]],
      }),
      expected,
      kind + " " + bond,
    );
});
