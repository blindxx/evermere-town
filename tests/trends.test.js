const test = require("node:test"),
  assert = require("node:assert/strict");
const Trends = require("../public/trends");
const R = require("../public/report");
const History = require("../public/history");
const { run } = require("../scripts/town-report.cjs");
const { html } = require("./support/page");
const { seeded, withRandom } = require("./support/random");
const T = globalThis.Town;
const DAY = 48;

function lived(days, seed = 5) {
  const work = Trends.simulation(seed, days);
  work.run();
  return work;
}
const near = (a, b, by = 0.02) => assert(Math.abs(a - b) <= by, a + " is not near " + b);
const mean = (list) => list.reduce((n, v) => n + v, 0) / list.length;
const on = (lines, day) => lines.filter((line) => T.day(line) === day);
const named = (rows, name) => rows.find((row) => row.name === name);

test("a simulated town lives exactly as any seeded town, in one run or many", () => {
  const random = Math.random,
    plain = withRandom(seeded(9), () => {
      const s = T.fresh();
      for (let i = 0; i < 6 * DAY; i++) T.tick(s);
      return s;
    });
  const pieces = Trends.simulation(9, 6);
  while (!pieces.run(7)) assert.equal(Math.random, random);
  assert.equal(Math.random, random);
  for (const { town, lines } of [lived(6, 9), pieces]) {
    assert.deepEqual({ ...town, lastReal: 0 }, { ...plain, lastReal: 0 });
    assert.deepEqual(
      lines.map((line) => line.tick),
      Array.from({ length: 6 * DAY }, (_, i) => i + 17),
    );
  }
});

// Watch a town half-hour by half-hour and keep the sums apart from its lines.
test("averages, time use, bonds and counts match what the town lived", () => {
  const random = seeded(21),
    town = withRandom(random, T.fresh),
    lines = [],
    seen = [];
  for (let i = 0; i < 20 * DAY; i++) {
    const before = { ...town.rel };
    withRandom(random, () => T.tick(town));
    lines.push(History.read(History.write(town, 3, 0)));
    seen.push({
      day: T.day(town),
      moods: town.people.map((a) => a.mood),
      energy: town.people.map((a) => a.energy),
      locs: town.people.map((a) => a.loc),
      activities: town.people.map((a) => a.activity),
      before,
      rel: { ...town.rel },
      met: (town.social || []).filter((e) => e.tick === town.tick),
      chats: (town.chats || []).filter((e) => e.tick === town.tick),
      outings: (town.outings || []).filter((e) => e.tick === town.tick),
    });
  }
  const v = Trends.view(lines, { from: 5, to: 11 }),
    days = seen.filter((s) => s.day >= 5 && s.day <= 11);
  assert.deepEqual([v.recorded, v.step, v.buckets.length], [7 * DAY, 1, 7]);
  assert.deepEqual([v.gaps, v.rules], [[], []]);
  for (const a of v.people) {
    near(a.mood, mean(days.map((s) => s.moods[a.id])));
    near(a.energy, mean(days.map((s) => s.energy[a.id])));
    a.buckets.forEach((b, i) => {
      const moods = days.filter((s) => s.day === 5 + i).map((s) => s.moods[a.id]);
      near(b.mood, mean(moods));
      near(b.low, Math.min(...moods));
      near(b.high, Math.max(...moods));
    });
  }
  const share = (rows, name, i) => named(rows, name).shares[i],
    spent = (i, wanted) => days.filter((s) => wanted(s, i)).length / days.length;
  for (const i of [0, 3, 5]) {
    near(
      share(v.places, "At home", i),
      spent(i, (s) => s.locs[i].startsWith("home")),
      1e-9,
    );
    near(
      share(v.places, T.LOC.inn.name, i),
      spent(i, (s) => s.locs[i] === "inn"),
      1e-9,
    );
    near(
      share(v.activities, "sleeping at home", i),
      spent(i, (s) => s.activities[i] === "sleeping at home"),
      1e-9,
    );
    // Every half-hour is somewhere and doing something.
    for (const rows of [v.places, v.activities])
      near(
        rows.reduce((n, row) => n + row.shares[i], 0),
        1,
        1e-9,
      );
  }
  // Every activity has its own row, in order, and none is folded into another.
  const done = new Set(days.flatMap((s) => s.activities));
  assert.deepEqual(new Set(v.activities.map((row) => row.name)), done);
  assert(done.size > 30);
  assert(v.activities.every((row, i) => !i || v.activities[i - 1].all >= row.all));
  // For a pair, both count toward the order and the total.
  const pair = Trends.view(lines, { from: 5, to: 11, chosen: [3, 5] });
  near(
    named(pair.activities, "sleeping at home").all,
    (spent(3, (s) => s.activities[3] === "sleeping at home") +
      spent(5, (s) => s.activities[5] === "sleeping at home")) /
      2,
    1e-9,
  );
  // The copied text names only those who did it.
  const copied = Trends.text(v).join("\n");
  assert.match(copied, /\n- kneading dough: Mara \d+%\n/);
  assert.match(copied, /\n- sleeping at home: Mara .*, Finn .*, Juniper .*, Otto .*, Bea .*, Pip /);
  for (const bond of v.bonds) {
    const key = T.pair(...bond.ids),
      moved = { met: 0, gathered: 0, drift: 0 };
    for (const e of days.flatMap((s) => s.met))
      for (const [a, b, old, next] of e.bonds)
        if (T.pair(a, b) === key)
          moved[{ drift: "drift", gathering: "gathered" }[e.kind] || "met"] += next - old;
    near(bond.before, days[0].before[key]);
    near(bond.end, days.at(-1).rel[key]);
    for (const part of Object.keys(moved)) near(bond.parts[part], moved[part], 1e-6);
    near(bond.change, moved.met + moved.gathered + moved.drift, 0.05);
    assert.equal(bond.lost, 0);
    bond.buckets.forEach((score, i) => near(score, days.findLast((s) => s.day === 5 + i).rel[key]));
  }
  assert(v.bonds.some((bond) => bond.parts.drift && bond.parts.met && bond.parts.gathered));
  for (const kind of v.kinds) {
    const rows = (s) =>
      kind.kind === "chat"
        ? s.chats
        : kind.kind === "outing"
          ? s.outings
          : s.met.filter((e) => e.kind === kind.kind);
    assert.equal(kind.total, days.flatMap(rows).length, kind.name);
    assert.deepEqual(
      kind.buckets,
      [5, 6, 7, 8, 9, 10, 11].map((day) => days.filter((s) => s.day === day).flatMap(rows).length),
    );
    near(Trends.perDay(kind, v), kind.total / 7, 1e-9);
  }
  assert(named(v.kinds, "Friendly moments").total && named(v.kinds, "Small talk").total);
  // Midnight drift is never counted as an encounter.
  assert(!v.kinds.some((kind) => /drift/i.test(kind.kind + kind.name)));
});

test("a neighbor or a pair sees only what involves them", () => {
  const { lines } = lived(8),
    all = lines.flatMap((line) => line.social);
  const one = Trends.view(lines, { from: 1, to: 9, chosen: [3] }),
    pair = Trends.view(lines, { from: 1, to: 9, chosen: [3, 5] });
  assert.deepEqual(
    one.people.map((a) => a.name),
    ["Otto"],
  );
  assert.equal(one.bonds.length, 5);
  assert.deepEqual(
    pair.bonds.map((bond) => bond.name),
    ["Otto and Pip"],
  );
  const fights = (...ids) =>
    all.filter((e) => e.kind === "dispute" && ids.every((i) => e.ids.includes(i))).length;
  assert.equal(named(one.kinds, "Arguments").total, fights(3));
  assert.equal(named(pair.kinds, "Arguments").total, fights(3, 5));
  assert(fights(3, 5) < fights(3));
});

test("missing half-hours are shown as missing and never filled in", () => {
  const { lines } = lived(9),
    gone = new Set(on(lines, 4).map((line) => line.tick));
  const cut = on(lines, 6)
    .slice(10, 13)
    .map((line) => line.tick);
  for (const tick of cut) gone.add(tick);
  const kept = lines.filter((line) => !gone.has(line.tick)),
    v = Trends.view(kept, { from: 3, to: 7 }),
    whole = Trends.view(lines, { from: 3, to: 7 });
  assert.deepEqual(
    v.buckets.map((b) => b.recorded),
    [48, 0, 48, 45, 48],
  );
  assert.deepEqual(v.gaps, [
    { from: 3 * DAY, count: 48 },
    { from: cut[0], count: 3 },
  ]);
  for (const list of [
    ...v.people.map((a) => a.buckets),
    ...v.bonds.map((bond) => bond.buckets),
    ...v.kinds.map((kind) => kind.buckets),
  ]) {
    assert.equal(list[1], null);
    assert(list.every((b, i) => i === 1 || b !== null));
  }
  const notes = Trends.notes(v).join(" ");
  assert.match(notes, /189 half-hours recorded, from Day 3, 12:00 AM to Day 7, 11:30 PM\. 51 half/);
  assert.match(notes, /Missing: 48 half-hours from Day 4, 12:00 AM; 3 half-hours from Day 6, 5:00/);
  assert.match(notes, /only in part: Day 6, 45 of 48 half-hours\. Their counts are lower/);
  // Bonds still end where they ended, with what nobody recorded kept apart.
  let lost = 0;
  v.bonds.forEach((bond, i) => {
    near(bond.change, whole.bonds[i].change);
    near(bond.change, bond.parts.met + bond.parts.gathered + bond.parts.drift + bond.lost, 0.05);
    if (bond.lost) {
      lost++;
      assert.match(Trends.bondParts(bond), /not recorded [+−]/);
    }
  });
  assert(lost > 5);
  const text = Trends.text(v).join("\n");
  assert.match(text, /- Day 4: not recorded/);
  assert.match(text, /- Day 6 \(in part\): /);
  // A gap that reaches into the period counts only the part inside it.
  assert.deepEqual(Trends.view(kept, { from: 4, to: 5 }).gaps, [{ from: 3 * DAY, count: 48 }]);
  assert.deepEqual(Trends.view(kept, { from: 1, to: 3 }).gaps, []);
  const across = lines.filter(({ tick }) => tick < 3 * DAY - 6 || tick >= 3 * DAY + 5);
  assert.deepEqual(Trends.view(across, { from: 4, to: 5 }).gaps, [{ from: 3 * DAY, count: 5 }]);
  assert.deepEqual(Trends.view(across, { from: 2, to: 3 }).gaps, [{ from: 3 * DAY - 6, count: 6 }]);
  // Nothing at all is said plainly, and none of it breaks.
  const none = Trends.view(kept, { from: 4, to: 4 });
  assert.equal(none.recorded, 0);
  assert.deepEqual(Trends.notes(none), ["No half-hours are recorded for Day 4."]);
  assert.match(Trends.text(none).join("\n"), /No half-hours are recorded for Day 4/);
});

test("pages can overlap, and a reset or import starts another town", () => {
  const one = lived(3, 1).lines.map((line) => ({ ...line, world: 100 })),
    two = lived(2, 2).lines.map((line) => ({ ...line, world: 200 }));
  // Newest page first, as the page reads them, with some half-hours in both.
  const all = [...one, ...two],
    found = Trends.towns([...all.slice(-120), ...all.slice(-200, -80), ...all.slice(0, -190)]);
  assert.deepEqual(
    found.map((t) => t.world),
    [200, 100],
  );
  assert.deepEqual(found[0].lines, two);
  assert.deepEqual(found[1].lines, one);
});

test("a change of rules is shown where it happened", () => {
  const { lines } = lived(5),
    from = on(lines, 3)[20].tick,
    changed = lines.map((line) => (line.tick < from ? line : { ...line, rules: "newer" })),
    v = Trends.view(changed, { from: 2, to: 4 });
  assert.deepEqual(v.rules, [from]);
  assert.deepEqual(
    v.buckets.map((b) => b.rules),
    [false, true, false],
  );
  assert.match(Trends.notes(v).join(" "), /rules changed at Day 3, 10:00 AM\./);
  assert.deepEqual(Trends.view(changed, { from: 4, to: 5 }).rules, []);
});

test("a long period is shown by the week with the same totals", () => {
  const { lines } = lived(70),
    weeks = Trends.view(lines, { from: 2, to: 65 }),
    days = Trends.view(lines, { from: 2, to: 65, daily: 100 });
  assert.deepEqual(
    [weeks.step, weeks.buckets.length, days.step, days.buckets.length],
    [7, 10, 1, 64],
  );
  assert.equal(weeks.buckets.at(-1).name, "Day 65");
  assert.equal(weeks.buckets[0].name, "Day 2 to Day 8");
  weeks.kinds.forEach((kind, i) => {
    const total = (list) => list.reduce((n, v) => n + v, 0);
    assert.equal(kind.total, days.kinds[i].total);
    assert.equal(total(kind.buckets), kind.total);
    assert.equal(kind.buckets[0], total(days.kinds[i].buckets.slice(0, 7)));
  });
  assert.equal(Trends.view(lines, { from: 1, to: 62 }).step, 1);
});

test("two periods are compared for every 24 hours recorded", () => {
  const { lines } = lived(15),
    now = Trends.view(lines, { from: 9, to: 14 }),
    before = Trends.view(lines, { from: 6, to: 8 }),
    groups = Trends.compare(now, before);
  const fights = (from, to) =>
    lines
      .filter((line) => T.day(line) >= from && T.day(line) <= to)
      .flatMap((line) => line.social)
      .filter((e) => e.kind === "dispute").length;
  const rate = [fights(9, 14) / 6, fights(6, 8) / 3],
    row = named(groups[0].rows, "Arguments");
  assert.deepEqual(row, {
    name: "Arguments",
    now: R.num(rate[0]),
    before: R.num(rate[1]),
    change: R.signed(rate[0] - rate[1]),
  });
  const bond = named(named(groups, "Bond at the end of each period").rows, "Otto and Pip");
  assert.equal(bond.now, R.num(on(lines, 14).at(-1).rel[T.pair(3, 5)]));
  assert.equal(bond.before, R.num(on(lines, 8).at(-1).rel[T.pair(3, 5)]));
  const home = named(named(groups, "Share of time by place").rows, "At home");
  assert.match(home.now, /^\d+(\.\d)?%$/);
  const activity = named(named(groups, "Share of time by activity").rows, "sleeping at home"),
    asleep = (from, to) => {
      const people = lines
        .filter((line) => T.day(line) >= from && T.day(line) <= to)
        .flatMap((line) => line.people);
      return people.filter((a) => a.activity === "sleeping at home").length / people.length;
    };
  assert.equal(activity.now, R.num(asleep(9, 14) * 100) + "%");
  assert.equal(activity.before, R.num(asleep(6, 8) * 100) + "%");
  // A place that was used in one period only still has both numbers.
  const away = (list) =>
    list.map((line) => ({ ...line, people: line.people.map((a) => ({ ...a, loc: "river" })) }));
  const river = Trends.view(away(lines), { from: 9, to: 14 }),
    places = named(Trends.compare(river, before), "Share of time by place").rows;
  assert.deepEqual(
    [named(places, "Whisperbank").now, named(places, "At home").now],
    ["100%", "0%"],
  );
  // Copied places are never left out, not even one that a neighbor saw just once.
  const visit = on(lines, 9)[0],
    once = lines.map((line) => ({
      ...line,
      people: line.people.map((a) => ({
        ...a,
        loc: line === visit && a === line.people[0] ? "garden" : "river",
      })),
    }));
  assert.match(
    Trends.text(Trends.view(once, { from: 9, to: 14 }), Trends.view(once, { from: 6, to: 8 })).join(
      "\n",
    ),
    /\n- Sunpatch Garden: 0\.1%, before 0% \(\+0\.1\)\n/,
  );
  // Too little of either period is said, not stretched into a daily number.
  const short = Trends.view(lines.slice(0, 20), { from: 1, to: 1 });
  assert.equal(Trends.compare(now, short), null);
  assert.match(Trends.compareNotes(now, short).join(), /at least one full day/);
  const none = Trends.view(lines, { from: 40, to: 41 });
  assert.equal(Trends.compare(now, none), null);
  assert.match(Trends.compareNotes(now, none).join(), /No half-hours are recorded for Day 40 to/);
  const copied = Trends.text(now, before).join("\n");
  assert.match(copied, /compared with Day 6 to Day 8[^]*Arguments: /);
  // The smallest activities are counted instead of listed.
  const against = copied.slice(copied.indexOf("## Trends compared with"));
  const all = named(groups, "Share of time by activity").rows,
    [, listed, more] =
      /### Share of time by activity\n(- sleeping at home: [^]*)\n- and (\d+) more, each under 1% in both periods\n/.exec(
        against,
      );
  assert.equal(listed.split("\n").length + +more, all.length);
  for (const r of all)
    assert.equal(
      listed.includes("- " + r.name + ": " + r.now + ", before " + r.before),
      parseFloat(r.now) >= 1 || parseFloat(r.before) >= 1,
      r.name,
    );
  // Places always name everyone, even those who were never there.
  const spots = /### Share of time by place\n([^]*?)\n\n/.exec(copied)[1].split("\n");
  for (const spot of spots)
    assert.match(spot, /: Mara .*%, Finn .*%, Juniper .*%, Otto .*%, Bea .*%, Pip .*%$/);
  assert.match(spots.join(), / 0%/);
});

test("a comparison tells of changed rules between its periods and of earlier gaps", () => {
  const change = 9 * DAY + 20,
    lines = lived(18)
      .lines.filter(({ tick }) => tick < 3 * DAY + 10 || tick > 3 * DAY + 15)
      .map((line) => ({ ...line, rules: line.tick < change ? "old" : "new" })),
    view = (from, to) => Trends.view(lines, { from, to }),
    told = (now, before) => Trends.compareNotes(now, before).join("\n");
  assert.deepEqual(
    Trends.notes(view(15, 18))
      .join()
      .match(/rules changed/),
    null,
  );
  // Between the two, inside the earlier one, and whichever is chosen first.
  for (const [now, before] of [
    [view(15, 18), view(3, 6)],
    [view(15, 18), view(8, 12)],
    [view(3, 6), view(15, 18)],
  ])
    assert.match(told(now, before), /rules changed at Day 10, 10:00 AM, so differences can/);
  // Rules that changed before or after both periods do not matter.
  assert.doesNotMatch(told(view(15, 18), view(11, 14)), /rules/);
  assert.doesNotMatch(told(view(5, 6), view(2, 3)), /rules/);
  assert.match(
    told(view(15, 18), view(3, 6)),
    /Day 3 to Day 6: 186 half-hours recorded.* 6 half-hours missing in these days\.\nMissing: 6 half-hours from Day 4, 5:00 AM/,
  );
  assert.match(Trends.text(view(15, 18), view(3, 6)).join("\n"), /so differences can come/);
  // A period that begins inside a gap does not claim a half-hour on both sides.
  const inside = lines.filter(({ tick }) => tick < 4 * DAY || tick > 4 * DAY + 9);
  assert.match(
    Trends.notes(Trends.view(inside, { from: 5, to: 5 }))[0],
    /^Day 5: 38 half-hours recorded, from Day 5, 5:00 AM .* 10 half-hours missing in these days\.$/,
  );
  assert.deepEqual(Trends.text(view(5, 5), null, ["Another town."]).slice(0, 2), [
    "## Trends: Day 5",
    "- Another town.",
  ]);
});

test("a day's mood is written with its lowest and highest", () => {
  assert.equal(Trends.moods({ mood: 61.4, low: 20, high: 90.6 }), "61 (20 to 91)");
});

test("the first recorded half-hour alone can be shown", () => {
  const line = lived(1).lines.at(-1),
    v = Trends.view([line], { from: T.day(line), to: T.day(line) });
  assert.equal(v.recorded, 1);
  assert(v.bonds.every((bond) => bond.lost === 0));
  assert.match(Trends.notes(v)[0], /1 half-hour recorded/);
  assert.doesNotMatch(Trends.text(v).join("\n"), /NaN|undefined|null|Infinity/);
});

test("lines read the same from storage and from the inspection API", () => {
  const { town } = lived(3),
    text = History.write(town, 8, 1234);
  assert.deepEqual(History.read(JSON.parse(text)), History.read(text));
});

test("the report in a terminal follows a simulated town over its days", () => {
  const text = run(["--seed", "3", "--days", "30", "--for", "Otto,Pip"]);
  assert.match(text, /## Trends: Day 1 to Day 31\n- .*1440 half-hours recorded.*None missing/);
  assert.match(
    text,
    /### Average mood by week \(lowest to highest\)\n- Day 1 to Day 7 \(in part\): Otto \d+ \(\d+ to \d+\), Pip \d+ \(\d+ to \d+\)\n/,
  );
  assert.match(text, /- Otto and Pip: .* → .*midnight drift/);
  assert.match(text, /activities and bonds: 1440 half-hours, all that it lived/);
  assert(text.indexOf("## Trends") < text.indexOf("## Residents now"));
  assert.doesNotMatch(text, /NaN|undefined/);
});

test("the town page never loads trends or charts", () => {
  assert.doesNotMatch(html, /(?:trends|charts)\.js/);
});
