const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const R = require("../public/report");
const { read, html } = require("./support/page");
const { run } = require("../scripts/town-report.cjs");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;

function lived(days, seed = 5) {
  return withRandom(seeded(seed), () => {
    const s = T.fresh();
    for (let i = 0; i < days * 48; i++) T.tick(s);
    return s;
  });
}
function compared(town, seeds, batch) {
  const work = R.comparison(town, seeds);
  while (!work.run(batch));
  return work.result();
}
const value = (c, name) => c.rows.find((row) => row.name === name);

test("reading and comparing a town never changes it, its clock or the real random generator", () => {
  const town = lived(12),
    before = JSON.stringify(town),
    random = Math.random;
  const work = R.comparison(town);
  // Between batches the page carries on, so the real generator must be back.
  while (!work.run(100)) assert.equal(Math.random, random);
  R.text(R.build(town, { compared: work.result() }));
  R.build(town, { chosen: [3, 5] });
  assert.equal(JSON.stringify(town), before);
  assert.equal(Math.random, random);
});

test("a comparison gives the same answer in small batches as in one run", () => {
  const town = lived(9),
    { chance, ...whole } = compared(town),
    { chance: again, ...pieces } = compared(town, undefined, 7);
  assert.deepEqual(pieces, whole);
  assert.equal(again([]), chance([]));
});

// The town compared with itself must match exactly, although its own lists have
// dropped older records by then and a simulated one collects them as it runs.
test("simulated towns are counted over the same half-hours and the same age", () => {
  for (const days of [2, 15, 40]) {
    const c = compared(lived(days, 3), [3]);
    assert.equal(c.skipped, 0);
    for (const row of c.rows)
      assert.deepEqual([row.lo, row.hi, row.off], [row.value, row.value, 0]);
  }
  const town = lived(40, 3);
  // Counting starts after the oldest half-hour, which may have lost a record.
  assert.equal(compared(town, [3]).since.social, town.social[0].tick + 1);
  const c = compared(town, [1, 2]),
    fights = town.social.filter((e) => e.kind === "dispute" && e.tick > town.social[0].tick).length;
  assert.equal(value(c, "Arguments").value, fights);
});

test("a very old town is compared at the same time of day and point in the year", () => {
  const town = lived(8);
  town.tick += 400 * 48;
  for (const list of ["social", "chats", "outings"]) for (const e of town[list]) e.tick += 400 * 48;
  const c = compared(town);
  assert.equal(T.day(town) - c.day, c.skipped);
  assert.equal(c.skipped % T.YEAR_DAYS, 0);
  assert(c.day <= R.MAX_DAYS && c.day > R.MAX_DAYS - T.YEAR_DAYS);
  assert.match(
    R.compareNotes({ ...c, chance: 0 }).join(" "),
    new RegExp(c.skipped + " days younger"),
  );
});

test("a score hardly outside the range is not worth a look", () => {
  const town = lived(20, 3),
    name = "Mara: energy now";
  for (const [by, off] of [
    [0.5, 0],
    [1.5, 1],
  ]) {
    const c = compared(town, [1, 2]),
      near = structuredClone(town);
    near.people[0].energy = value(c, name).hi + by;
    assert.equal(Math.sign(value(compared(near, [1, 2]), name).off), off);
  }
  assert.match(R.compareNotes(compared(town, [1, 2])).join(" "), /less than 1 point away/);
});

test("the periods named for a neighbor or a pair are the ones their measures use", () => {
  const town = lived(20),
    c = compared(town, [1, 2]),
    covers = (chosen) =>
      R.compareNotes(R.build(town, { chosen, compared: c }).comparison).find((note) =>
        /^Counts cover/.test(note),
      );
  assert.match(covers([]), /encounters from .*small talk from .*solo outings from /);
  assert.match(covers([2]), /encounters from .*small talk from /);
  assert.doesNotMatch(covers([2]), /outings/);
  assert.match(covers([2, 4]), /encounters from /);
  assert.doesNotMatch(covers([2, 4]), /small talk|outings/);
});

test("drift that cancels out is not called nothing", () => {
  const note = (total) =>
    R.bondNotes({ changes: [1], drift: { nights: 2, total }, missing: { count: 0 } }, true)[0];
  assert.match(note("0"), /2 nights moved the score, up and down by the same\.$/);
  assert.match(note("−3"), /−3 over 2 nights that moved the score\.$/);
});

test("a simulated town is never compared with itself", () => {
  assert.deepEqual(R.others(4), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11]);
  for (const seed of [undefined, 11, 500])
    assert.deepEqual(R.others(seed), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("missing records are reported as missing, never as a count of zero", () => {
  const town = lived(6);
  delete town.chats;
  delete town.outings;
  town.social = undefined;
  const c = compared(town),
    report = R.build(town, { compared: c }),
    text = R.text(report);
  for (const name of ["Arguments", "Small talk", "Solo outings", "Mara: encounters"])
    assert.equal(value(c, name), undefined, name);
  assert(value(c, "Mara: mood now"));
  assert.match(text, /too few records of them: encounters, small talk, solo outings/);
  assert.match(text, /Small talk: No records: none yet, or this save is from before/);
  assert.match(text, /No bond changes are recorded in this save/);
  // An empty night in a town that does keep the record is a real zero.
  assert.equal(value(compared(lived(2)), "Small talk from 11 PM to 5 AM").value, 0);
});

test("encounters from before spoken words were kept are not counted as never repeating", () => {
  const { decodeState } = require("../lib/cloud-town");
  const file = path.join(__dirname, "saves/3b2b.txt"),
    { town } = decodeState(fs.readFileSync(file, "utf8").trim()),
    c = compared(town);
  assert.equal(value(c, "Same spoken words again"), undefined);
  assert(value(c, "Arguments"));
  const text = R.text(R.build(town, { compared: c }));
  assert.match(text, /too few records of them: .*spoken words in encounters/);
  assert.match(text, /Same spoken words, leaving out encounters from before words were kept:/);
  assert(value(compared(lived(8)), "Same spoken words again"));
});

test("scores are compared as shown, so a rounding error is never a difference", () => {
  const town = lived(3, 1);
  town.people[4].energy += 1e-9;
  assert.equal(value(compared(town, [1]), "Bea: energy now").off, 0);
  town.people[4].energy = 0;
  assert(value(compared(town, [1]), "Bea: energy now").off < 0);
});

// Many ordinary towns should, on average, be outside about as often as the page
// says that chance alone explains.
test("the number expected by chance matches what ordinary towns show", () => {
  let outside = 0,
    expected = 0;
  const runs = 24;
  for (let n = 0; n < runs; n++) {
    const seeds = Array.from({ length: 10 }, (_, i) => 1000 + n * 10 + i),
      c = compared(lived(8, 5000 + n), seeds);
    outside += R.standouts(c).length;
    expected += c.chance([]);
  }
  assert(Math.abs(outside - expected) / runs < 2, outside / runs + " against " + expected / runs);
});

test("coverage says how much is kept and whether older records are gone", () => {
  const rows = Object.fromEntries(R.coverage(lived(30)).map((row) => [row.name, row]));
  const social = rows["Encounters and bond changes"];
  assert.equal(social.kept, T.HISTORY_LIMIT);
  assert(social.dropped && social.days < 15);
  assert(rows["Small talk"].dropped);
  assert.match(R.reach(social), /^128 of 128, back to Day \d+, .* Older ones are gone$/);
  assert(rows["Past moods, energy and activities"].never);
  const young = R.coverage(lived(1))[0];
  assert(young.kept && !young.dropped);
  assert.doesNotMatch(R.reach(young), /gone/);
  assert.match(R.reach(rows["Small talk"]), /^48 of 48, .* Older ones may be gone$/);
  // Memories carry a day and no time.
  assert.match(R.reach(rows["Personal memories, shortest of six"]), /back to Day \d+\. Older/);
  for (const row of R.coverage(T.fresh())) assert.doesNotMatch(R.reach(row), /NaN|undefined/);
});

test("each bond adds up from its recorded changes, drift and anything unrecorded", () => {
  const town = lived(25),
    number = (text) => Number(text.replace("−", "-"));
  for (const [i, bond] of R.build(town).bonds.entries()) {
    const key = R.PAIRS[i].join("-"),
      rows = town.social.flatMap((e) =>
        e.bonds.filter(([a, b]) => a + "-" + b === key).map((change) => ({ e, change })),
      );
    assert.equal(number(bond.score), town.rel[key]);
    assert.equal(bond.missing.count, 0);
    assert.equal(bond.changes.length, rows.filter(({ e }) => e.kind !== "drift").length);
    assert.equal(bond.drift.nights, rows.filter(({ e }) => e.kind === "drift").length);
    const total = bond.changes.reduce((n, e) => n + number(e.delta), number(bond.drift.total));
    if (rows.length) assert.equal(rows[0].change[2] + total, town.rel[key]);
    assert(!bond.changes.some((e) => /midnight/i.test(e.text)));
  }
  // A change without a record is stated, and no reason is made up for it.
  const last = town.social.findLast((e) => e.kind === "dispute"),
    ids = last.ids.slice().sort();
  town.rel[ids.join("-")] += 6;
  const [bond] = R.build(town, { chosen: ids }).bonds;
  assert.deepEqual(bond.missing, { count: 1, total: "+6" });
  assert.match(R.bondNotes(bond, true).join(" "), /moved \+6 in 1 place with no record of why/);
});

test("choosing a neighbor or a pair leaves out everyone else’s records", () => {
  const town = lived(20),
    c = compared(town);
  const pip = R.build(town, { chosen: [5], compared: c });
  assert.deepEqual(
    pip.residents.map((r) => r.name),
    ["Pip"],
  );
  assert.equal(pip.bonds.length, 5);
  assert(pip.encounters.length && pip.encounters.every((e) => e.text.includes("Pip")));
  assert(pip.comparison.rows.every((row) => row.name.includes("Pip")));
  const pair = R.build(town, { chosen: [3, 5], compared: c });
  assert.equal(pair.bonds.length, 1);
  assert(pair.comparison.rows.every((row) => row.name.startsWith("Otto and Pip")));
  assert(pair.comparison.chance <= pair.comparison.rows.length);
  assert(R.text(pair).length < R.text(pip).length);
});

test("the copied text says where each encounter happened and who came to a gathering", () => {
  const report = R.build(lived(20)),
    lines = R.text(report)
      .split("\n")
      .filter((line) => line.startsWith("  - Day "));
  assert(lines.length > 100);
  const places = Object.values(T.LOC).map((l) => l.name);
  for (const line of lines)
    assert(
      places.some((name) => line.includes(", " + name + ", ")),
      line,
    );
  const gathering = report.encounters.find((e) => e.kind === "gathering");
  assert.match(gathering.text, /^Gathered for .*\. There: \w+(, \w+)* and \w+\.$/);
  assert(R.text(report).includes(gathering.place + ": " + gathering.text));
});

test("a change of mood says which way it went, as the town's own scores do", () => {
  const order = ["Grumpy", "Uneasy", "Quiet", "Content", "Delighted"],
    seen = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const town = lived(3, seed),
      { residents } = R.build(town);
    for (const [i, a] of town.people.entries()) {
      const shift = T.lastMoodChange(a);
      if (!shift) continue;
      const [, way, from, to] = residents[i].since.match(
        /^(Rose|Fell) from (\w+) to (\w+) at Day /,
      );
      assert.deepEqual([from, to], [shift.from, T.mood(a)]);
      assert.equal(way, order.indexOf(to) > order.indexOf(from) ? "Rose" : "Fell");
      seen.add(way);
    }
  }
  assert.equal(seen.size, 2);
});

test("a pair's solo outings are those of either neighbor", () => {
  const town = lived(20),
    outings = (chosen) => R.build(town, { chosen }).outings.map((e) => e.when + e.text);
  assert(town.outings.length && outings([]).length === town.outings.length);
  for (const pair of R.PAIRS)
    assert.deepEqual(outings(pair).sort(), pair.flatMap((i) => outings([i])).sort());
  const [a] = town.outings.at(-1).ids,
    pair = R.PAIRS.find((ids) => ids.includes(a)),
    text = R.text(R.build(town, { chosen: pair }));
  assert.doesNotMatch(text, /## Solo outings\nNone recorded/);
  assert(text.includes(T.PEOPLE[a].name + " was "));
});

test("labels say which records they count", () => {
  const town = lived(20),
    c = compared(town),
    kept = (kind) => town.social.filter((e) => e.kind === kind && e.tick > town.social[0].tick);
  assert.equal(value(c, "Apologies after an argument").value, kept("repair").length);
  assert.equal(value(c, "Apologies without a recent argument").value, kept("apology").length);
  const names = R.build(town).repeats.map((group) => group.name);
  assert.deepEqual(names, [
    "Same pair in encounters",
    "Same topic in encounters",
    "Same spoken words",
  ]);
});

test("staged encounters and older mood rules are labeled", () => {
  const town = lived(3);
  T.tick(town, { kind: "dispute", ids: [3, 5], loc: "bakery" });
  T.tick(town, { kind: "chat", ids: [0, 1], loc: "inn" });
  delete town.social[0].response;
  const report = R.build(town, { meta: { source: "sandbox" } });
  assert.equal(report.encounters.filter((e) => e.staged).length, 1);
  assert.equal(report.chats.filter((e) => e.staged).length, 1);
  assert.match(report.notes.join(" "), /staged with the sandbox tools: 2\./);
  assert.match(R.text(report), /\[staged\]/);
  assert.match(report.notes.join(" "), /version 2 for \d+/);
});

test("events introduced by hand are counted, because simulated towns have none", () => {
  const town = lived(6),
    notes = (source) => R.build(town, { meta: { source } }).notes.join(" ");
  assert(town.news.some((n) => n.kind === "Chance encounter"));
  assert.doesNotMatch(notes("live"), /introduced by hand/);
  assert(T.introduce(town, "market"));
  assert.match(notes("live"), /by hand in the kept stories: 1, the latest on Day 7\..*have none/);
  assert.match(notes("sandbox"), /by hand in the kept stories: 1,/);
});

test("a live report separates town time, clock, read and revision, and warns about older rules", () => {
  const meta = { source: "live", revision: 41, clockAsOf: 1.7e12, observedAt: 1.7e12 + 9e6 },
    { about, notes } = R.build(lived(2), { meta });
  const rows = Object.fromEntries(about);
  assert.equal(rows["Town time"], "Day 3, 8:00 AM, 1× speed");
  assert.equal(rows.Revision, "41");
  assert.notEqual(rows["Clock counted up to"], rows["Read at"]);
  assert.match(notes.join(" "), /not when the town was saved/);
  assert.match(notes.join(" "), /can be behind the real time/);
  assert.match(notes.join(" "), /Bonds and chapters.*older versions/);
  // A paused town does not catch up, so the page must not say that it will.
  const town = lived(2);
  town.paused = true;
  for (const source of ["live", "sandbox"]) {
    const text = R.build(town, { meta: { ...meta, source } }).notes.join(" ");
    assert.match(text, /paused, so its clock stands still.*at which the clock stopped/);
    assert.doesNotMatch(text, /catches up/);
  }
});

test("the copied text is bounded, keeps odd saved text on one line and holds no raw save", () => {
  const town = lived(30);
  town.people[0].activity = "joining a\n## Fake heading\n- list";
  const text = R.text(R.build(town, { compared: compared(town) }));
  assert(!/^## Fake/m.test(text));
  assert(!text.includes("lastReal") && !text.includes('"rel"'));
  assert(text.length <= R.MAX_TEXT);
  assert.doesNotMatch(text, /undefined|NaN|\[object/);
  // Even with far longer text than a save should hold.
  for (const e of town.social) e.topic = "x".repeat(400);
  const long = R.text(R.build(town));
  assert(long.length <= R.MAX_TEXT + 100);
  assert.match(long, /Cut short here/);
});

test("the report script covers simulated towns and saved files, and nothing else", () => {
  const text = run(["--seed", "3", "--days", "4", "--for", "otto,Pip"]);
  assert.match(text, /^# Evermere report: Otto and Pip\n- Source: Simulated town, seed 3\n/);
  // A simulated town is not compared with itself.
  assert.match(text, /Seeds 1, 2, 4, 5, 6, 7, 8, 9, 10, 11,/);
  for (const name of fs
    .readdirSync(path.join(__dirname, "saves"))
    .filter((f) => f.endsWith(".txt")))
    assert.match(run([path.join(__dirname, "saves", name)]), /How far back this goes/, name);
  for (const args of [[], ["--seed", "3"], ["--seed", "3", "--days", "9999"], ["a", "b"]])
    assert.throws(() => run(args), /Usage/);
  assert.throws(() => run(["--seed", "3", "--days", "2", "--for", "Nobody"]), /Usage/);
  assert.throws(() => run([path.join(__dirname, "fingerprint.json")]), /not a town/);
});

test("the private page stays apart from the town and never touches the owner key", () => {
  const page = read("dev.html"),
    script = read("dev.js");
  assert.match(page, /<meta name="robots" content="noindex,nofollow">/);
  assert.doesNotMatch(html, /report\.js|dev\.(html|js|css)/);
  assert.doesNotMatch(read("app.js"), /dev\.html|TownReport/);
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  assert.doesNotMatch(script, /evermere\.cloud\.key|api\/town|setInterval/);
  // It opens the sandbox to look, and never to save, advance or reset it.
  assert.doesNotMatch(script, /localStorage\.|\.(save|keep)\(|advanceClock|TownSandbox\.apply/);
  assert.doesNotMatch(read("report.js"), /fetch\(|Storage|\/api\//);
  // Both pages share one address, so a password manager needs a name for each key.
  const names = [html, page].map(
    (text) => /name="username" autocomplete="username" value="([^"]+)" readonly/.exec(text)[1],
  );
  assert.deepEqual(names, ["Evermere town", "Evermere Observatory"]);
});
