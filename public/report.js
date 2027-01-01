// What a town's records say, and how they compare with simulated towns. Used by
// the private page (dev.html), its tests and scripts/town-report.cjs. It only
// reads the town it is given, and index.html must never load it.
(function (root) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) {
    require("./engine.js");
    require("./guide.js");
  }
  const T = root.Town,
    G = root.TownGuide,
    C = root.TownChronicle;
  const DAY = 48,
    // Ten simulated towns, stopped early for a very old town so that a comparison
    // stays quick. Whole years are skipped, so Founders’ Day falls on the same day.
    SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    MAX_DAYS = 240,
    MAX_TEXT = 50000,
    // Scores hardly outside a range are not worth a look. Counts are whole numbers.
    CLOSE = 0.95,
    // The engine keeps this many solo outings, stories and memories per resident.
    OUTINGS = 12,
    STORIES = 600,
    MEMORIES = 35;
  const KINDS = {
    moment: "Friendly moments",
    dispute: "Arguments",
    repair: "Apologies after an argument",
    apology: "Apologies without a recent argument",
    space: "Choosing to give space",
    gathering: "Gatherings",
  };

  // The generator behind every seeded town in the tests, scripts and comparisons.
  // The same seed always gives the same town, so a change here changes all of them.
  function seeded(n) {
    return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  // Run something with a chosen Math.random, then put the real one back.
  function withRandom(random, fn) {
    const real = Math.random;
    try {
      Math.random = random;
      return fn();
    } finally {
      Math.random = real;
    }
  }

  const PAIRS = T.PEOPLE.flatMap((_, i) => T.PEOPLE.slice(i + 1).map((_, n) => [i, i + 1 + n]));
  const names = (ids) => {
    const list = ids.map((i) => T.PEOPLE[i].name);
    return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list.at(-1);
  };
  // Saved wording can hold anything, so keep each piece on one line.
  const tidy = (text) => String(text).replace(/\s+/g, " ").trim();
  const num = (n) => String(Math.round(n * 10) / 10).replace("-", "−");
  const signed = (n) => (Math.round(n * 10) > 0 ? "+" : "") + num(n);
  const times = (n, one) => n + " " + one + (n === 1 ? "" : "s");
  function when(tick) {
    const h = T.hour({ tick }),
      n = Math.floor(h);
    return (
      "Day " +
      T.day({ tick }) +
      ", " +
      (n % 12 || 12) +
      (h % 1 ? ":30" : ":00") +
      (n < 12 ? " AM" : " PM")
    );
  }
  const stamp = (ms) =>
    new Date(ms).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "long" });
  // A choice of nobody means everyone. Otherwise keep what involves all of them.
  const involves = (ids, chosen) => chosen.every((i) => ids.includes(i));
  const scored = (e) => T.isEncounter(e);
  // Encounters from before spoken words were kept. They have none to compare.
  const unspoken = (e) => scored(e) && e.script !== 1 && (e.kind !== "moment" || !!C.lines(e));
  const words = (e) =>
    T.dialogue(e)
      .map((line) => line.text)
      .join(" / ");
  function tally(rows, key) {
    const counts = new Map();
    for (const row of rows) {
      const k = key(row);
      if (k) counts.set(k, (counts.get(k) || 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]);
  }

  // What the live town's half-hourly history holds, from its two ends. Only the
  // live town has one. warning is set when half-hours are not being recorded.
  function recording(town, history) {
    if (!history || history.unavailable)
      return { reach: "Could not be read this time. Everything else here was." };
    const { world, from, kept, limit, first, last } = history;
    // Where this town's history has reached, or where it should have begun. It is
    // read just after the town, so it can be ahead, even by a whole reset.
    const reached = last?.world > world ? town.tick : last?.world === world ? last.tick : from,
      behind = reached === null ? 0 : Math.max(0, town.tick - reached),
      warning =
        behind &&
        "Recording is not working. The town’s latest " +
          times(behind, "half-hour") +
          " did not reach its history.";
    const facts = [];
    if (kept) {
      // Until the list is full nothing has been dropped, so half-hours from before its
      // first line were lost, not old.
      const due = first.world === world && from !== null && kept < limit ? from + 1 : first.tick,
        missing = last.tick - Math.min(due, first.tick) + 1 - kept,
        one = first.world === last.world && missing >= 0;
      facts.push(
        times(kept, "half-hour") +
          ", back to " +
          when(first.tick) +
          (one ? " (" + num((last.tick - first.tick + 1) / DAY) + " days)" : ""),
        one
          ? (missing ? times(missing, "half-hour") : "None") + " missing"
          : "That was before a reset or import, so missing ones are not counted here",
      );
      if (kept >= limit) facts.push("Older ones are gone");
      if (last.world < world) facts.push("Nothing yet since the latest reset or import");
      if (first.rules !== last.rules) facts.push("The town’s rules changed along the way");
    } else
      facts.push("Nothing yet", ...(behind ? [] : ["It starts with the next half-hour lived"]));
    return { reach: facts.join(". "), warning };
  }

  // How far back each kind of record goes. An empty list is never reported as a
  // zero: an older save may come from before the town kept that record.
  function coverage(town, recorded = null) {
    const span = (tick) => (town.tick - tick) / DAY;
    const maybe = (rows, limit) => rows?.length >= limit && "maybe";
    const row = (name, rows, limit, dropped, oldest, dayOnly = false) => ({
      name,
      kept: rows?.length || 0,
      limit,
      dropped: !!rows?.length && dropped,
      dayOnly,
      ...(rows?.length ? { oldest, days: span(oldest) } : {}),
    });
    const { social, chats, outings, news } = town,
      start = (day) => (day - 1) * DAY;
    // Memories are dated by day only. Report the resident whose memories stop first.
    const reach = town.people
      .filter((p) => p.mem.length)
      .map((p) => ({ mem: p.mem, day: p.mem.at(-1).day }))
      .sort((a, b) => b.day - a.day)[0];
    return [
      row(
        "Encounters and bond changes",
        social,
        T.HISTORY_LIMIT,
        town.socialSeq > social?.length,
        social?.[0]?.tick,
      ),
      // These lists have no running number, so a full one may or may not have
      // dropped something.
      row("Small talk", chats, T.CHAT_LIMIT, maybe(chats, T.CHAT_LIMIT), chats?.[0]?.tick),
      row("Solo outings", outings, OUTINGS, maybe(outings, OUTINGS), outings?.[0]?.tick),
      row(
        "Personal memories, shortest of six",
        reach?.mem,
        MEMORIES,
        maybe(reach?.mem, MEMORIES),
        reach && start(reach.day),
        true,
      ),
      row(
        "Newspaper stories",
        news,
        STORIES,
        town.seq > news.length,
        news.length && start(news.at(-1).day) + (news.at(-1).hour || 0) * 2,
      ),
      recorded
        ? { name: "Moods, energy, places, activities and bonds", recorded: recorded.reach }
        : { name: "Past moods, energy and activities", never: true },
    ];
  }

  // The half-hours that a list covers in full. Older records from the oldest
  // half-hour may already be gone, so counting starts with the one after it.
  function windows(town) {
    const from = (rows) => (rows?.length && rows[0].tick < town.tick ? rows[0].tick + 1 : null);
    const social = from(town.social);
    return {
      social,
      chats: from(town.chats),
      outings: from(town.outings),
      spoken: social !== null && !within(town.social, social).some(unspoken),
    };
  }
  const within = (rows, from) => (from === null ? null : rows.filter((e) => e.tick >= from));
  function select(town, since) {
    return {
      town,
      social: within(town.social, since.social),
      chats: within(town.chats, since.chats),
      outings: within(town.outings, since.outings),
      spoken: since.spoken,
    };
  }

  // One simulated town, run a little at a time. It keeps every record from the
  // chosen half-hours itself, because the town may drop them before the end.
  function simulation(seed, end, since) {
    const random = seeded(seed),
      town = withRandom(random, T.fresh),
      kept = { social: [], chats: [], outings: [] };
    function collect() {
      for (const list of Object.keys(kept)) {
        if (since[list] === null || town.tick < since[list]) continue;
        const now = [];
        for (let i = (town[list]?.length || 0) - 1; i >= 0; i--) {
          if (town[list][i].tick !== town.tick) break;
          now.unshift(town[list][i]);
        }
        kept[list].push(...now);
      }
    }
    return {
      // Returns true once the town has reached its age.
      run(ticks) {
        withRandom(random, () => {
          for (let i = 0; i < ticks && town.tick < end; i++) {
            T.tick(town);
            collect();
          }
        });
        return town.tick >= end;
      },
      result: () => ({
        town,
        social: since.social === null ? null : kept.social,
        chats: since.chats === null ? null : kept.chats,
        outings: since.outings === null ? null : kept.outings,
        spoken: since.spoken,
      }),
    };
  }

  // Everything that is counted, always in the same order for every town. The
  // least spread keeps a tiny difference in a score from ranking as a large one.
  function measures({ town, social, chats, outings, spoken }) {
    const rows = [],
      // Compared as shown, so that a rounding error never counts as a difference.
      add = (name, ids, value, least = 1) =>
        rows.push({ name, ids, value: Math.round(value * 10) / 10, least });
    const top = (list, key) => tally(list, key)[0]?.[1] || 0,
      again = (list, key) => tally(list, key).reduce((n, [, count]) => n + count - 1, 0),
      pairOf = (e) => T.pair(...e.ids),
      count = (list, ids) => list.filter((e) => involves(e.ids, ids)).length;
    const met = social?.filter(scored);
    if (social) {
      for (const [kind, name] of Object.entries(KINDS))
        add(name, [], social.filter((e) => e.kind === kind).length);
      add(
        "Two or more encounters for one resident in a half-hour",
        [],
        tally(
          met.flatMap((e) => e.ids.map((i) => e.tick + ":" + i)),
          (k) => k,
        ).filter(([, n]) => n > 1).length,
      );
      add("Most encounters between one pair", [], top(met, pairOf));
      add(
        "Same pair, same topic again",
        [],
        again(met, (e) => [pairOf(e), e.kind, e.topic].join()),
      );
      if (spoken) add("Same spoken words again", [], again(met, words));
    }
    if (chats) {
      add("Small talk", [], chats.length);
      add(
        "Small talk from 11 PM to 5 AM",
        [],
        chats.filter((e) => T.hour(e) >= 23 || T.hour(e) < 5).length,
      );
      add("Most small talk between one pair", [], top(chats, pairOf));
      add("Same small talk, word for word", [], again(chats, words));
    }
    if (outings) add("Solo outings", [], outings.length);
    for (const [i, a] of town.people.entries()) {
      const name = T.PEOPLE[i].name;
      add(name + ": mood now", [i], a.mood, 10);
      add(name + ": energy now", [i], a.energy, 10);
      if (social) {
        add(name + ": encounters", [i], count(met, [i]));
        add(
          name + ": arguments",
          [i],
          count(
            met.filter((e) => e.kind === "dispute"),
            [i],
          ),
        );
      }
      if (chats) add(name + ": small talk", [i], count(chats, [i]));
    }
    for (const ids of PAIRS) {
      add(names(ids) + ": bond now", ids, town.rel[T.pair(...ids)], 10);
      if (social) add(names(ids) + ": encounters", ids, count(met, ids));
    }
    return rows;
  }

  // Ten towns to compare a simulated one with, never itself.
  const others = (seed) => [...SEEDS, SEEDS.length + 1].filter((n) => n !== seed).slice(0, 10);

  // Compare one town with simulated ones at the same age and time of day, over
  // the same half-hours. Call run until it returns true, then read the result.
  function comparison(town, seeds = SEEDS) {
    const years = Math.max(0, Math.ceil((T.day(town) - MAX_DAYS) / T.YEAR_DAYS)),
      skipped = years * T.YEAR_DAYS,
      own = windows(town),
      since = Object.fromEntries(
        Object.entries(own).map(([k, from]) => [
          k,
          typeof from === "number" ? from - skipped * DAY : from,
        ]),
      ),
      end = town.tick - skipped * DAY;
    const towns = seeds.map((seed) => simulation(seed, end, since));
    let at = 0;
    return {
      total: seeds.length,
      done: () => at,
      run(ticks = Infinity) {
        if (at < towns.length && towns[at].run(ticks)) at++;
        return at === towns.length;
      },
      result() {
        const others = towns.map((sim) => measures(sim.result()));
        // How far outside a range, in widths of that range. Negative is below.
        const outside = ({ value, least }, range) => {
          const lo = Math.min(...range),
            hi = Math.max(...range),
            by = value > hi ? value - hi : value < lo ? value - lo : 0;
          return Math.abs(by) < CLOSE ? 0 : by / Math.max(hi - lo, least);
        };
        const rows = measures(select(town, own)).map((row, i) => {
          const range = others.map((list) => list[i].value);
          return {
            ...row,
            lo: Math.min(...range),
            hi: Math.max(...range),
            off: outside(row, range),
          };
        });
        // Checking each simulated town against the other nine shows how many
        // measures fall outside by chance. Nine make a narrower range than ten, by
        // about a tenth, so correct for that.
        const chance = (chosen) =>
          others.reduce(
            (n, list, j) =>
              n +
              list.filter(
                (row, i) =>
                  matches(row.ids, chosen) &&
                  outside(
                    row,
                    others.filter((_, k) => k !== j).map((other) => other[i].value),
                  ),
              ).length,
            0,
          ) /
          (others.length + 1);
        return { seeds, skipped, day: T.day({ tick: end }), since: own, chosen: [], rows, chance };
      },
    };
  }
  // A town-wide count belongs to nobody, so it is left out of a personal report.
  const matches = (ids, chosen) => !chosen.length || (!!ids.length && involves(ids, chosen));

  function bondChange(e) {
    if (!e.bonds) return "";
    if (e.bonds.length === 1) return num(e.bonds[0][2]) + " → " + num(e.bonds[0][3]);
    const moved = [...new Set(e.bonds.map(([, , old, next]) => signed(next - old)))];
    return moved.join(" or ") + " for each pair";
  }
  // Only moods that moved. Giving space records one mood, and a gathering none.
  const moodChange = (e) =>
    (e.moods || [])
      .flatMap(([old, next], i) =>
        old === next ? [] : [T.PEOPLE[e.ids[i]].name + " " + num(old) + " → " + num(next)],
      )
      .join(", ");

  // Everything the page and the copied text show. meta says where the town came
  // from: source, and for the live town its revision, clockAsOf, observedAt and history.
  function build(town, { meta = {}, chosen = [], compared = null } = {}) {
    // lines counts the half-hours of a simulated town, which has all of them.
    const recorded =
        meta.source === "live"
          ? recording(town, meta.history)
          : meta.lines
            ? { reach: times(meta.lines, "half-hour") + ", all that it lived" }
            : null,
      staged = new Set(Array.isArray(town.sandboxTests) ? town.sandboxTests : []),
      social = town.social || [],
      all = social.filter((e) => e.kind !== "drift");
    const entry = (e) => ({
      tick: e.tick,
      when: when(e.tick),
      kind: e.kind,
      place: T.LOC[e.loc].name,
      // The shared account, plus who came to a gathering.
      text: tidy(G.account(e, T)) + (e.kind === "gathering" ? " There: " + names(e.ids) + "." : ""),
      ...(e.kind === "chat"
        ? { opening: names(e.ids) + ", “" + tidy(T.dialogue(e)[0].text) + "”" }
        : {}),
      staged: staged.has(e.id),
      bond: bondChange(e),
      moods: moodChange(e),
    });
    const list = (rows = [], wanted = (e) => involves(e.ids, chosen)) =>
      rows.filter(wanted).map(entry).reverse();

    // The lowest score that carries each mood, so that a change has a direction.
    const rank = (label) =>
      Array.from({ length: 101 }, (_, mood) => T.mood({ mood })).indexOf(label);
    const residents = town.people.flatMap((a, i) => {
      if (chosen.length && !chosen.includes(i)) return [];
      const shift = T.lastMoodChange(a);
      return [
        {
          id: i,
          name: T.PEOPLE[i].name,
          mood: num(a.mood),
          label: T.mood(a),
          energy: num(a.energy),
          activity: tidy(a.activity),
          place: T.LOC[a.loc].name,
          // Causes fade from the save after three town hours.
          cause: a.cause
            ? signed(a.cause.delta) +
              " at " +
              when(a.cause.tick) +
              ": " +
              T.shiftReason(a.cause, i) +
              "."
            : "None in the last three town hours.",
          since: shift
            ? (rank(shift.to) > rank(shift.from) ? "Rose" : "Fell") +
              " from " +
              shift.from +
              " to " +
              shift.to +
              " at " +
              when(shift.tick) +
              ": " +
              T.shiftReason(shift, i) +
              "."
            : "No recorded change explains this mood.",
          chapter: num(a.progress) + " of 100, " + (a.accomplished || 0) + " finished",
        },
      ];
    });

    const bonds = PAIRS.filter((ids) => involves(ids, chosen)).map((ids) => {
      const key = T.pair(...ids),
        score = town.rel[key],
        changes = [],
        drift = { nights: 0, total: 0 },
        missing = { count: 0, total: 0 };
      let last = null;
      const gap = (value) => {
        if (last === null || Math.abs(value - last) < 0.05) return;
        missing.count++;
        missing.total += value - last;
      };
      for (const e of social)
        for (const [a, b, old, next] of e.bonds) {
          if (T.pair(a, b) !== key) continue;
          gap(old);
          last = next;
          if (e.kind === "drift") {
            drift.nights++;
            drift.total += next - old;
          } else
            changes.push({
              when: when(e.tick),
              place: T.LOC[e.loc].name,
              kind: e.kind,
              old: num(old),
              next: num(next),
              delta: signed(next - old),
              text: tidy(G.account(e, T)),
              moods: moodChange(e),
              staged: staged.has(e.id),
            });
        }
      gap(score);
      return {
        ids,
        name: names(ids),
        score: num(score),
        label: T.relation(score),
        changes: changes.reverse(),
        drift: { nights: drift.nights, total: signed(drift.total) },
        missing: { count: missing.count, total: signed(missing.total) },
      };
    });

    const met = all.filter((e) => scored(e) && involves(e.ids, chosen)),
      chats = (town.chats || []).filter((e) => involves(e.ids, chosen));
    const repeated = (rows, key) => tally(rows, key).filter(([, n]) => n > 1);
    const repeats = [
      {
        name: "Same pair in encounters",
        rows: repeated(met, (e) => names(e.ids.slice().sort((a, b) => a - b))),
      },
      {
        name: "Same topic in encounters",
        rows: repeated(met, (e) => KINDS[e.kind] + ": " + tidy(e.topic)),
      },
      {
        name:
          "Same spoken words" +
          (met.some(unspoken) ? ", leaving out encounters from before words were kept" : ""),
        rows: repeated([...met, ...chats], (e) => tidy(words(e))),
      },
    ].map((group) => ({
      name: group.name,
      rows: group.rows.slice(0, 10),
      more: Math.max(0, group.rows.length - 10),
    }));

    return {
      chosen,
      title: chosen.length ? names(chosen) : "Everyone",
      about: about(town, meta),
      warning: recorded?.warning || "",
      notes: notes(town, meta, staged, chosen),
      comparison: compared && {
        ...compared,
        chosen,
        rows: compared.rows.filter((row) => matches(row.ids, chosen)),
        chance: compared.chance(chosen),
      },
      residents,
      bonds,
      recorded: social.length > 0,
      encounters: list(all),
      chats: list(town.chats),
      // One neighbor goes alone, so a pair's list holds the outings of either.
      outings: list(town.outings, (e) => !chosen.length || chosen.includes(e.ids[0])),
      repeats,
      coverage: coverage(town, recorded),
    };
  }

  // Town time, the clock anchor, the read and the revision are four different
  // things. None of them is the time at which the town was saved.
  function about(town, meta) {
    const rows = [
      [
        "Source",
        { live: "Live town, as last saved", sandbox: "Sandbox saved in this browser" }[
          meta.source
        ] ||
          meta.source ||
          "Unknown",
      ],
      ["Town time", when(town.tick) + (town.paused ? ", paused" : ", " + town.speed + "× speed")],
    ];
    if (meta.clockAsOf !== undefined) rows.push(["Clock counted up to", stamp(meta.clockAsOf)]);
    if (meta.observedAt !== undefined) rows.push(["Read at", stamp(meta.observedAt)]);
    if (meta.revision !== undefined) rows.push(["Revision", String(meta.revision)]);
    rows.push([
      "Weather and event",
      tidy(town.weather) +
        ", " +
        (town.event ? T.eventById(town.event.id)?.name || "unknown event" : "no event"),
    ]);
    return rows;
  }
  function notes(town, meta, staged, chosen) {
    const list = [],
      met = (town.social || []).filter((e) => scored(e) && involves(e.ids, chosen)),
      versions = tally(met, (e) =>
        e.response === undefined ? "no version" : "version " + e.response,
      );
    if (town.paused)
      list.push("The town is paused, so its clock stands still until someone resumes it.");
    else if (meta.source === "live")
      list.push(
        "Reading does not move the town. It catches up when the owner next opens it, so it can be behind the real time.",
      );
    else if (meta.source === "sandbox")
      list.push("Reading does not move the sandbox. It catches up when its page is next opened.");
    if (meta.clockAsOf !== undefined)
      list.push(
        town.paused
          ? "“Clock counted up to” is the real time at which the clock stopped. It is not when the town was saved."
          : "“Clock counted up to” is the real time that this town time stands for. It is not when the town was saved.",
      );
    if (!meta.simulated)
      list.push(
        "Bonds and chapters can also carry effects from older versions of the town’s rules. Simulated towns have only known the current ones.",
      );
    if (versions.length)
      list.push(
        "Mood rules behind the recorded encounters: " +
          versions.map(([name, n]) => name + " for " + n).join(", ") +
          ".",
      );
    // Natural events are stories of another kind. Only the owner's differ from
    // what a simulated town can have, and they change moods and meetings.
    const introduced = (town.news || []).filter((story) => story.kind === "A little intervention");
    if (!meta.simulated && introduced.length)
      list.push(
        "Events introduced by hand in the kept stories: " +
          introduced.length +
          ", the latest on Day " +
          introduced[0].day +
          ". Simulated towns have none, so some differences below can come from these.",
      );
    if (meta.source !== "live" && !meta.simulated) {
      const rows = [...(town.social || []), ...(town.chats || [])].filter((e) =>
        involves(e.ids, chosen),
      );
      list.push(
        "Encounters or chats staged with the sandbox tools: " +
          rows.filter((e) => staged.has(e.id)).length +
          ". Changed weather, time jumps and choices made for a neighbor leave no mark here.",
      );
    }
    return list;
  }

  // The words around a comparison, shared by the page and the copied text.
  function compareNotes(c) {
    const count = c.rows.filter((row) => row.off).length,
      // A pair has no measure of its own for small talk or outings, nor one neighbor
      // for outings.
      covers = [
        ["encounters", c.since.social],
        ["small talk", c.since.chats],
        ["solo outings", c.since.outings],
      ].slice(0, 3 - c.chosen.length);
    const known = covers.filter(([, tick]) => tick !== null),
      unknown = covers.filter(([, tick]) => tick === null).map(([name]) => name);
    if (!c.chosen.length && c.since.social !== null && !c.since.spoken)
      unknown.push("spoken words in encounters");
    return [
      count +
        " of " +
        times(c.rows.length, "measure") +
        " are outside the range of " +
        c.seeds.length +
        " simulated towns. A simulated town is itself outside on about " +
        num(c.chance) +
        ", by chance alone. Outside means worth a look, not a fault. A score less than 1 point away counts as within.",
      "Seeds " +
        c.seeds.join(", ") +
        ", stopped on Day " +
        c.day +
        " at the same time of day." +
        (c.skipped
          ? " That is " +
            c.skipped +
            " days younger than this town, to keep the comparison quick. Bonds and moods may differ for that reason alone."
          : ""),
      ...(known.length
        ? [
            "Counts cover the same half-hours in every town: " +
              known.map(([name, tick]) => name + " from " + when(tick)).join(", ") +
              ".",
          ]
        : []),
      ...(unknown.length
        ? [
            "Not compared, because this town has too few records of them: " +
              unknown.join(", ") +
              ".",
          ]
        : []),
    ];
  }
  const range = (row) => num(row.lo) + " to " + num(row.hi);
  // Farthest outside first.
  const standouts = (c) =>
    c.rows.filter((row) => row.off).sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
  function reach(row) {
    if (row.never) return "Not kept at all";
    if (row.recorded) return row.recorded;
    if (!row.kept) return "No records: none yet, or this save is from before the town kept them";
    return (
      row.kept +
      " of " +
      row.limit +
      ", back to " +
      (row.dayOnly
        ? "Day " + T.day({ tick: row.oldest })
        : when(row.oldest) + " (" + num(row.days) + " days)") +
      (row.dropped === "maybe"
        ? ". Older ones may be gone"
        : row.dropped
          ? ". Older ones are gone"
          : "")
    );
  }
  function bondNotes(bond, recorded) {
    const list = [];
    if (!recorded) return ["No bond changes are recorded in this save."];
    if (!bond.changes.length) list.push("No encounter within the recorded history.");
    if (bond.drift.nights)
      list.push(
        "Midnight drift, separately: " +
          (bond.drift.total === "0"
            ? times(bond.drift.nights, "night") + " moved the score, up and down by the same."
            : bond.drift.total +
              " over " +
              times(bond.drift.nights, "night") +
              " that moved the score."),
      );
    if (bond.missing.count)
      list.push(
        "The score also moved " +
          bond.missing.total +
          " in " +
          times(bond.missing.count, "place") +
          " with no record of why.",
      );
    return list;
  }

  // The same facts as plain text, for pasting. It never holds a key or the save.
  // trends holds the lines of text for the chosen dates, if there are any.
  function text(report, trends = []) {
    const out = [],
      section = (title, lines) => out.push("", "## " + title, ...lines);
    const mark = (e) => (e.staged ? " [staged]" : "");
    const line = (e) => "- " + e.when + ", " + e.place + ": " + (e.opening || e.text) + mark(e);
    out.push("# Evermere report: " + report.title);
    if (report.warning) out.push("- " + report.warning);
    for (const [name, value] of report.about) out.push("- " + name + ": " + value);
    out.push(...report.notes.map((note) => "- " + note));
    const c = report.comparison;
    if (c) {
      section("What stands out", [
        ...compareNotes(c),
        ...standouts(c).map(
          (row) => "- " + row.name + ": " + num(row.value) + " (simulated " + range(row) + ")",
        ),
      ]);
      section(
        "Within the simulated range",
        c.rows
          .filter((row) => !row.off)
          .map((row) => "- " + row.name + ": " + num(row.value) + " (" + range(row) + ")"),
      );
    } else section("What stands out", ["The comparison had not finished when this was copied."]);
    if (trends.length) out.push("", ...trends);
    section(
      "Residents now",
      report.residents.flatMap((r) => [
        "- " +
          r.name +
          ": mood " +
          r.mood +
          " (" +
          r.label +
          "), energy " +
          r.energy +
          ", " +
          r.activity +
          " at " +
          r.place +
          ". Chapter " +
          r.chapter +
          ".",
        "  Latest cause: " + r.cause + " " + r.since,
      ]),
    );
    section(
      "Relationships, newest change first",
      report.bonds.flatMap((b) => [
        "- " + b.name + ": " + b.score + ", " + b.label,
        ...b.changes.map(
          (e) =>
            "  - " +
            e.when +
            ", " +
            e.place +
            ", " +
            e.old +
            " → " +
            e.next +
            ": " +
            e.text +
            (e.moods ? " Mood: " + e.moods + "." : "") +
            mark(e),
        ),
        ...bondNotes(b, report.recorded).map((note) => "  - " + note),
      ]),
    );
    section(
      "Repeats",
      report.repeats.flatMap((group) => [
        group.name + ":",
        ...(group.rows.length ? group.rows.map(([name, n]) => "- " + n + "× " + name) : ["- None"]),
        ...(group.more ? ["- and " + group.more + " more"] : []),
      ]),
    );
    section(
      "How far back this goes",
      report.coverage.map((row) => "- " + row.name + ": " + reach(row) + "."),
    );
    const gatherings = report.encounters.filter((e) => e.kind === "gathering");
    section("Gatherings", gatherings.length ? gatherings.map(line) : ["None recorded."]);
    section("Solo outings", report.outings.length ? report.outings.map(line) : ["None recorded."]);
    section(
      "Small talk, first line of each",
      report.chats.length ? report.chats.map(line) : ["None recorded."],
    );
    let result = out.join("\n");
    if (result.length > MAX_TEXT)
      result =
        result.slice(0, result.lastIndexOf("\n", MAX_TEXT)) +
        "\n\nCut short here. Choose one neighbor or a pair to see the rest.";
    return result + "\n";
  }

  const api = {
    seeded,
    withRandom,
    others,
    PAIRS,
    KINDS,
    MAX_DAYS,
    MAX_TEXT,
    names,
    num,
    signed,
    times,
    tidy,
    stamp,
    when,
    coverage,
    comparison,
    compareNotes,
    standouts,
    range,
    reach,
    bondNotes,
    build,
    text,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownReport = api;
})(globalThis);
