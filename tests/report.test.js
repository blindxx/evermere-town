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
  assert.match(text, /too few records: encounters, small talk, solo outings/);
  assert.match(text, /Small talk: No records: none yet, or this save is from before/);
  assert.match(text, /No bond changes are recorded in this save/);
  // An empty night in a town that does keep the record is a real zero.
  assert.equal(value(compared(lived(2)), "Small talk from 11 PM to 5 AM").value, 0);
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
  assert(pip.encounters.length && pip.encounters.every((e) => e.who.includes("Pip")));
  assert(pip.comparison.rows.every((row) => row.name.includes("Pip")));
  const pair = R.build(town, { chosen: [3, 5], compared: c });
  assert.equal(pair.bonds.length, 1);
  assert(pair.comparison.rows.every((row) => row.name.startsWith("Otto and Pip")));
  assert(pair.comparison.chance <= pair.comparison.rows.length);
  assert(R.text(pair).length < R.text(pip).length);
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
});

test("the copied text is bounded, keeps odd saved text on one line and holds no raw save", () => {
  const town = lived(30);
  town.people[0].activity = "joining a\n## Fake heading\n- list";
  const text = R.text(R.build(town, { compared: compared(town) }));
  assert(!/^## Fake/m.test(text));
  assert(!text.includes("lastReal") && !text.includes('"rel"'));
  assert(text.length <= R.MAX_TEXT);
  assert.doesNotMatch(text, /undefined|NaN|\[object/);
  // Even with every list full of the longest text that a save may hold.
  for (const e of town.social) e.topic = "x".repeat(96);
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
  assert.doesNotMatch(script, /localStorage\.|\.save\(|advanceClock|TownSandbox\.apply/);
  assert.doesNotMatch(read("report.js"), /fetch\(|Storage|\/api\//);
});
