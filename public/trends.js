// What the recorded half-hours say over time: days, averages, time use, bonds and
// encounters, for the live town's history or a simulated town. Used by the private
// page and scripts/town-report.cjs. It only reads, and index.html must never load
// it. A half-hour that was not recorded is counted as missing and never filled in.
(function (root) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) {
    require("./report.js");
    require("./history.js");
  }
  const T = root.Town,
    R = root.TownReport,
    H = root.TownHistory;
  const DAY = 48,
    // Longer periods are shown a week at a time, so a year stays readable. Copied
    // text turns to weeks sooner, to stay short enough to paste.
    WEEK = 7,
    DAILY = 62,
    DAILY_TEXT = 21,
    HOME = "At home",
    // What can move a bond, and how each encounter of the town is counted.
    PARTS = { met: "encounters", gathered: "gatherings", drift: "midnight drift" },
    KINDS = { ...R.KINDS, chat: "Small talk", outing: "Solo outings" };
  const { num, signed, times, tidy, names, when } = R;
  const dayOf = (line) => T.day(line),
    start = (day) => (day - 1) * DAY,
    days = (from, to) => "Day " + from + (to > from ? " to Day " + to : ""),
    mean = (list) => (list.length ? list.reduce((n, v) => n + v, 0) / list.length : null),
    percent = (share) => num(share * 100) + "%",
    // Short forms for tables, where a tenth is only noise.
    whole = (n) => num(Math.round(n)),
    part = (share) => (share > 0 && share < 0.005 ? "<1%" : whole(share * 100) + "%"),
    place = (loc) => (loc.startsWith("home") ? HOME : T.LOC[loc]?.name || "Somewhere else");

  // A seeded town with a line for each half-hour, written as the live town writes
  // its own. Runs a little at a time and returns true once it has reached its age.
  function simulation(seed, length) {
    const random = R.seeded(seed),
      town = R.withRandom(random, T.fresh),
      lines = [],
      end = town.tick + length * DAY;
    return {
      town,
      lines,
      run(ticks = Infinity) {
        R.withRandom(random, () => {
          for (let i = 0; i < ticks && town.tick < end; i++) {
            T.tick(town);
            lines.push(H.read(H.write(town, 0, 0)));
          }
        });
        return town.tick >= end;
      },
    };
  }

  // Lines arrive in pages that can overlap, and a reset or import starts another
  // town in the same history. Newest town first, each with its lines in order.
  function towns(lines) {
    const found = new Map();
    for (const line of lines) {
      if (!found.has(line.world)) found.set(line.world, new Map());
      found.get(line.world).set(line.tick, line);
    }
    return [...found]
      .sort(([a], [b]) => b - a)
      .map(([world, kept]) => ({
        world,
        lines: [...kept.values()].sort((a, b) => a.tick - b.tick),
      }));
  }

  // One town's lines over whole town days, from and to included. With nobody
  // chosen it covers everyone, and a pair covers only what involves both.
  function view(lines, { from, to, chosen = [], daily = DAILY }) {
    const inside = lines.filter((line) => dayOf(line) >= from && dayOf(line) <= to),
      step = to - from + 1 > daily ? WEEK : 1,
      ids = chosen.length ? chosen : T.PEOPLE.map((_, i) => i),
      ours = (e) => chosen.every((i) => e.ids.includes(i));
    const buckets = [];
    for (let day = from; day <= to; day += step) {
      const last = Math.min(day + step - 1, to);
      buckets.push({ from: day, to: last, name: days(day, last), due: (last - day + 1) * DAY });
    }
    for (const bucket of buckets) bucket.lines = [];
    for (const line of inside) buckets[Math.floor((dayOf(line) - from) / step)].lines.push(line);
    const each = (fn) => buckets.map((b) => (b.lines.length ? fn(b.lines) : null));

    const people = ids.map((i) => {
      const moods = inside.map((line) => line.people[i].mood);
      return {
        id: i,
        name: T.PEOPLE[i].name,
        mood: mean(moods),
        energy: mean(inside.map((line) => line.people[i].energy)),
        buckets: each((list) => {
          const now = list.map((line) => line.people[i].mood);
          return {
            mood: mean(now),
            low: Math.min(...now),
            high: Math.max(...now),
            energy: mean(list.map((line) => line.people[i].energy)),
          };
        }),
      };
    });

    // The share of recorded half-hours that each neighbor spent on something.
    const shares = (key) => {
      const counts = new Map();
      for (const line of inside)
        ids.forEach((i, n) => {
          const name = key(line.people[i]);
          if (!counts.has(name)) counts.set(name, Array(ids.length).fill(0));
          counts.get(name)[n]++;
        });
      return [...counts]
        .map(([name, list]) => ({
          name,
          shares: list.map((n) => n / inside.length),
          all: mean(list) / inside.length,
        }))
        .sort((a, b) => b.all - a.all);
    };
    const bonds = R.PAIRS.filter((pair) => chosen.every((i) => pair.includes(i))).map((pair) => {
      const key = T.pair(...pair),
        parts = { met: 0, gathered: 0, drift: 0 },
        moved = (line, add) => {
          let total = 0;
          for (const e of line.social)
            for (const [a, b, old, next] of e.bonds)
              if (T.pair(a, b) === key) {
                total += next - old;
                add?.(e, next - old);
              }
          return total;
        };
      if (!inside.length) return { ids: pair, name: names(pair), buckets: each(() => null) };
      // The score just before this period, from its first half-hour.
      const before = inside[0].rel[key] - moved(inside[0]),
        end = inside.at(-1).rel[key];
      for (const line of inside)
        moved(line, (e, by) => {
          parts[e.kind === "drift" ? "drift" : e.kind === "gathering" ? "gathered" : "met"] += by;
        });
      const lost = end - before - parts.met - parts.gathered - parts.drift;
      return {
        ids: pair,
        name: names(pair),
        before,
        end,
        change: end - before,
        parts,
        // Scores are kept to two places. Anything more was not recorded.
        lost: Math.abs(lost) < 0.05 ? 0 : lost,
        buckets: each((list) => list.at(-1).rel[key]),
      };
    });

    const kinds = Object.entries(KINDS).map(([kind, name]) => {
      const count = (list) =>
        list.reduce(
          (n, line) =>
            n +
            (kind === "chat"
              ? line.chats.filter(ours)
              : kind === "outing"
                ? // One neighbor goes alone, so a pair's count holds the outings of either.
                  line.outings.filter((e) => ids.includes(e.ids[0]))
                : line.social.filter((e) => e.kind === kind && ours(e))
            ).length,
          0,
        );
      return { kind, name, total: count(inside), buckets: each(count) };
    });

    // What is missing between two recorded half-hours, and where the rules changed.
    const gaps = [],
      changes = [];
    lines.forEach((line, i) => {
      const last = lines[i - 1];
      if (!last) return;
      const first = Math.max(last.tick + 1, start(from)),
        end = Math.min(line.tick, start(to + 1));
      if (end > first) gaps.push({ from: first, count: end - first });
      if (line.rules !== last.rules) changes.push(line.tick);
    });
    const rules = changes.filter((tick) => T.day({ tick }) >= from && T.day({ tick }) <= to);
    return {
      from,
      to,
      name: days(from, to),
      step,
      chosen,
      recorded: inside.length,
      buckets: buckets.map(({ lines: kept, ...bucket }) => ({
        ...bucket,
        recorded: kept.length,
        rules: rules.some((tick) => T.day({ tick }) >= bucket.from && T.day({ tick }) <= bucket.to),
      })),
      people,
      places: shares((a) => place(a.loc)),
      activities: shares((a) => tidy(a.activity)),
      bonds,
      kinds,
      gaps,
      rules,
      // Every change in this town's history, because one between two periods matters
      // when they are compared.
      changes,
      first: inside[0],
      last: inside.at(-1),
    };
  }
  const moods = (b) => whole(b.mood) + " (" + whole(b.low) + " to " + whole(b.high) + ")",
    perDay = (kind, v) => (kind.total / v.recorded) * DAY;

  // Two periods side by side. They can differ in length, so counts are for every 24
  // hours recorded. Less than a day says too little about either.
  function compare(now, before) {
    if (now.recorded < DAY || before.recorded < DAY) return null;
    const row = (name, a, b, show = num) => ({
      name,
      now: show(a),
      before: show(b),
      change: signed((a - b) * (show === percent ? 100 : 1)),
    });
    const match = (a, b) => {
      const all = new Map(a.map((r) => [r.name, [r.all, 0]]));
      for (const r of b) all.set(r.name, [all.get(r.name)?.[0] || 0, r.all]);
      return [...all].map(([name, [x, y]]) => row(name, x, y, percent));
    };
    return [
      {
        name: "Encounters for every 24 hours recorded",
        rows: now.kinds.map((kind, i) =>
          row(kind.name, perDay(kind, now), perDay(before.kinds[i], before)),
        ),
      },
      {
        name: "Average mood and energy",
        rows: now.people.flatMap((a, i) => [
          row(a.name + ": mood", a.mood, before.people[i].mood),
          row(a.name + ": energy", a.energy, before.people[i].energy),
        ]),
      },
      { name: "Share of time by place", rows: match(now.places, before.places) },
      { name: "Share of time by activity", rows: match(now.activities, before.activities) },
      ...(now.bonds.length
        ? [
            {
              name: "Bond at the end of each period",
              rows: now.bonds.map((bond, i) => row(bond.name, bond.end, before.bonds[i].end)),
            },
          ]
        : []),
    ];
  }

  // How much of a period is there, and what is not.
  function covered(v) {
    const missing = v.gaps.reduce((n, gap) => n + gap.count, 0);
    return (
      v.name +
      ": " +
      times(v.recorded, "half-hour") +
      " recorded, from " +
      when(v.first.tick) +
      " to " +
      when(v.last.tick) +
      ". " +
      // A gap can also lie before the first of them or after the last.
      (missing
        ? times(missing, "half-hour") + " missing in these days."
        : "None missing between them.")
    );
  }
  const gone = (v) =>
      v.gaps.length
        ? [
            "Missing: " +
              v.gaps
                .slice(0, 5)
                .map((gap) => times(gap.count, "half-hour") + " from " + when(gap.from))
                .join("; ") +
              (v.gaps.length > 5 ? "; and " + times(v.gaps.length - 5, "more gap") : "") +
              ".",
          ]
        : [],
    changed = (ticks, more = "") =>
      ticks.length
        ? ["The town’s rules changed at " + ticks.map(when).join(" and ") + more + "."]
        : [];
  // What the numbers rest on. Shared by the page and the copied text.
  function notes(v) {
    if (!v.recorded) return ["No half-hours are recorded for " + v.name + "."];
    const list = [covered(v)];
    // A simulated town has no real time.
    if (v.first.at)
      list.push("In real time, " + R.stamp(v.first.at) + " to " + R.stamp(v.last.at) + ".");
    list.push(...gone(v), ...changed(v.rules));
    const some = v.buckets.filter((b) => b.recorded && b.recorded < b.due);
    if (some.length)
      list.push(
        "Recorded only in part: " +
          some
            .slice(0, 4)
            .map((b) => b.name + ", " + b.recorded + " of " + times(b.due, "half-hour"))
            .join("; ") +
          (some.length > 4 ? "; and " + (some.length - 4) + " more" : "") +
          ". Their counts are lower, and their averages lean toward the hours that were recorded.",
      );
    return list;
  }
  function compareNotes(now, before) {
    if (!before.recorded) return ["No half-hours are recorded for " + before.name + "."];
    if (now.recorded < DAY || before.recorded < DAY)
      return ["Each period needs at least one full day recorded before they can be compared."];
    // A change of the rules counts from the first day compared to the last, so one
    // that lies between the two periods is told as well.
    const first = Math.min(now.first.tick, before.first.tick),
      last = Math.max(now.last.tick, before.last.tick),
      list = [
        now.name + " against " + before.name + ". Time is compared in points of a percentage.",
        covered(before),
        ...gone(before),
        ...changed(
          now.changes.filter((tick) => tick > first && tick <= last),
          ", so differences can come from that",
        ),
      ];
    if ([now, before].some((v) => v.recorded < (v.to - v.from + 1) * DAY))
      list.push(
        "At least one period has days recorded only in part, so small differences can come from the hours that are missing.",
      );
    return list;
  }
  // Why a bond moved, with the nightly drift kept apart from what neighbors did.
  const bondParts = (bond) =>
    [
      ...Object.entries(PARTS).map(([part, name]) => [name, bond.parts[part]]),
      ["not recorded", bond.lost],
    ]
      .filter(([, by]) => Math.abs(by) >= 0.05)
      .map(([name, by]) => name + " " + signed(by))
      .join(", ") || "nothing moved it";

  // The same facts as lines of plain text, for the copied report. remarks are what
  // the page says above them.
  function text(v, before = null, remarks = []) {
    const out = ["## Trends: " + v.name, ...[...remarks, ...notes(v)].map((note) => "- " + note)];
    if (v.recorded) {
      const add = (title, lines) => out.push("", "### " + title, ...lines),
        by = v.step > 1 ? "week" : "day",
        table = (cells) =>
          v.buckets.map(
            (b, i) =>
              "- " +
              b.name +
              (b.recorded && b.recorded < b.due ? " (in part)" : "") +
              ": " +
              (b.recorded ? cells(i).join(", ") || "none" : "not recorded"),
          ),
        use = (rows, all = true) =>
          rows.map(
            (row) =>
              "- " +
              row.name +
              ": " +
              v.people
                .map((a, n) => [a.name, row.shares[n]])
                .filter(([, share]) => all || share)
                .map(([name, share]) => name + " " + part(share))
                .join(", "),
          );
      add(
        "Average mood by " + by + " (lowest to highest)",
        table((i) => v.people.map((a) => a.name + " " + moods(a.buckets[i]))),
      );
      add(
        "Average energy by " + by,
        table((i) => v.people.map((a) => a.name + " " + whole(a.buckets[i].energy))),
      );
      add("Share of time by place", use(v.places));
      // Many activities belong to one neighbor, so name only those who did them.
      add("Share of time by activity", use(v.activities, false));
      add(
        "Bonds",
        v.bonds.map(
          (b) =>
            "- " +
            b.name +
            ": " +
            num(b.before) +
            " → " +
            num(b.end) +
            " (" +
            signed(b.change) +
            "): " +
            bondParts(b),
        ),
      );
      add(
        "Encounters by " + by,
        table((i) => v.kinds.filter((k) => k.buckets[i]).map((k) => k.name + " " + k.buckets[i])),
      );
    }
    if (before) {
      out.push("", "## Trends compared with " + before.name);
      out.push(...compareNotes(v, before).map((note) => "- " + note));
      for (const { name, rows } of compare(v, before) || []) {
        // The page lists every activity. Here the many small ones would crowd out the end.
        const listed = name.endsWith("by activity")
          ? rows.filter((r) => Math.max(parseFloat(r.now), parseFloat(r.before)) >= 1)
          : rows;
        out.push(
          "",
          "### " + name,
          ...listed.map(
            (r) => "- " + r.name + ": " + r.now + ", before " + r.before + " (" + r.change + ")",
          ),
          ...(listed.length < rows.length
            ? ["- and " + (rows.length - listed.length) + " more, each under 1% in both periods"]
            : []),
        );
      }
    }
    return out;
  }

  const api = {
    DAY,
    DAILY_TEXT,
    simulation,
    towns,
    view,
    perDay,
    moods,
    compare,
    notes,
    compareNotes,
    bondParts,
    whole,
    part,
    days,
    text,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownTrends = api;
})(globalThis);
