// The private, read-only page. It reads one town when asked, keeps it in memory
// only, and never saves, advances or changes it. Town text is always added as
// text, never as HTML.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id),
    R = TownReport,
    Trends = TownTrends,
    { chart } = EvermereCharts,
    live = globalThis.EVERMERE_LIVE === true,
    // Never the owner key's name. This page must not read or accept that key.
    KEY = "evermere.inspection.key";
  // Every read, switch of source and forgotten key starts a new turn. Replies
  // and comparisons that belong to an older turn are dropped.
  let turn = 0,
    request = null,
    key = "",
    town = null,
    meta = {},
    compared = null,
    // The half-hours read so far, for Trends. Null for a town that keeps none.
    history = null;
  // Kept by hand, because clearing the report takes them off the page.
  const trendPanel = $("trends"),
    trendBody = $("trendBody"),
    trendControl = (id) => trendPanel.querySelector("#" + id);

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((c) => c !== "" && c !== null));
    return node;
  }
  const items = (tag, className, rows) =>
    el(tag, className, ...rows.map((row) => el("li", "", ...[row].flat())));
  const say = (text) => ($("status").textContent = text);
  const source = () => document.querySelector("[name=source]:checked").value;

  // Reading the same source again keeps the chosen days. Otherwise nothing of the
  // last town stays, not even in a hidden control.
  function clear(again = false) {
    turn++;
    request?.abort();
    request = town = compared = history = null;
    meta = {};
    $("report").hidden = $("manual").hidden = true;
    $("sections").replaceChildren();
    trendBody.replaceChildren();
    trendControl("which").replaceChildren();
    trendControl("trendStatus").textContent = "";
    if (!again) {
      trendControl("period").value = "7";
      for (const id of ["from", "to", "against", "from2", "to2"]) trendControl(id).value = "";
    }
    $("manualText").value = $("copied").textContent = "";
    say("");
    return turn;
  }
  function setKey(next) {
    const focused = $("liveKey").contains(document.activeElement);
    key = next;
    try {
      if (next) sessionStorage.setItem(KEY, next);
      else sessionStorage.removeItem(KEY);
    } catch {}
    $("key").value = "";
    showKey();
    // The control in use has just been hidden, so hand the keyboard on.
    if (focused) $(key ? "read" : "key").focus();
  }
  function showKey() {
    if (!live) return;
    $("liveKey").hidden = source() !== "live";
    $("keyEntry").hidden = !!key;
    $("keyKept").hidden = !key;
  }

  // The one request this page makes, always with the inspection key. A status of 0
  // means that no answer came.
  async function ask(part, sent) {
    request = new AbortController();
    try {
      const response = await fetch("/api/inspect-town?history=" + part, {
        headers: { Authorization: "Bearer " + sent },
        cache: "no-store",
        redirect: "error",
        signal: request.signal,
      });
      // A refusal counts by its status, whatever its body holds.
      return { status: response.status, data: await response.json().catch(() => null) };
    } catch {
      return { status: 0 };
    }
  }
  // Chrome and Edge offer to save a key when told that it worked. Other browsers and
  // password managers notice the form themselves. It is saved apart from the town
  // access key, under the name on this page, and only if the person agrees.
  function offerToSave(typed) {
    try {
      navigator.credentials
        .store(new PasswordCredential({ id: $("keyName").defaultValue, password: typed }))
        .catch(() => {});
    } catch {}
  }
  const refusal = (status, data) =>
    status === 0
      ? "The live town could not be reached. Try again."
      : status === 401
        ? "That key was not accepted. Use the inspection key, not the town access key."
        : data?.error || "The live town could not be read.";
  async function readLive(mine) {
    const sent = key || $("key").value.trim();
    // The server asks for at least 32 characters. Do not send it anything shorter,
    // or anything that a request cannot carry.
    if (sent.length < 32 || /[^ -~]/.test(sent)) {
      say("Enter the inspection key. It has at least 32 characters, with no accents or emoji.");
      return;
    }
    say("Reading the live town…");
    const { status, data } = await ask("summary", sent);
    if (mine !== turn) return;
    if (status !== 200) {
      if (status === 401 || status === 403) {
        clear();
        setKey("");
      }
      say(refusal(status, data));
      return;
    }
    if (!key) offerToSave(sent);
    setKey(sent);
    let readable = false;
    try {
      readable = Town.valid(data.town);
    } catch {}
    if (!readable) {
      say("The reply was not a town this page can read.");
      return;
    }
    show(
      data.town,
      {
        source: "live",
        revision: data.revision,
        clockAsOf: data.clockAsOf,
        observedAt: data.observedAt,
        history: data.history,
      },
      {
        // Which of the towns in the history is the one on this page.
        world: data.history?.world ?? 0,
        lines: [],
        page: 0,
        more: !!data.history?.kept,
        trouble: !!data.history?.unavailable,
      },
    );
  }
  // Run a little at a time, so the page stays responsive.
  function gently(mine, work, progress) {
    (function step() {
      if (mine !== turn) return;
      const until = performance.now() + 12;
      let finished;
      do finished = work(240);
      while (!finished && performance.now() < until);
      progress(finished);
      if (!finished) setTimeout(step);
    })();
  }
  function readSimulated(mine) {
    const seed = Number($("seed").value),
      length = Number($("length").value);
    if (!Number.isInteger(seed) || seed < 1 || seed > 999999)
      return say("Choose a seed from 1 to 999,999.");
    if (!Number.isInteger(length) || length < 1 || length > R.MAX_DAYS)
      return say("Choose from 1 to " + R.MAX_DAYS + " town days.");
    const work = Trends.simulation(seed, length);
    gently(mine, work.run, (finished) => {
      if (!finished) return say("Running the simulated town, day " + Town.day(work.town) + "…");
      show(
        work.town,
        {
          source: "Simulated town, seed " + seed,
          simulated: true,
          seed,
          lines: work.lines.length,
        },
        { world: 0, lines: work.lines, more: false },
      );
    });
  }
  function readSandbox() {
    let storage = null;
    try {
      storage = window.localStorage;
    } catch {}
    // The same save as the town page opens.
    const scope =
      globalThis.EVERMERE_SANDBOX_SCOPE === undefined
        ? live
          ? "production-sandbox"
          : "local:development"
        : globalThis.EVERMERE_SANDBOX_SCOPE;
    // A store reports only what changed since its last look, so use a new one
    // for every read. Otherwise an unchanged save would come back without a town.
    const found = TownSandbox.openLocalStore(storage, scope).sync();
    if (found.town)
      show(found.town, {
        source: "sandbox",
        clockAsOf: found.town.lastReal,
        observedAt: Date.now(),
      });
    else
      say(
        {
          empty: "No sandbox is saved in this browser yet. Open the town’s sandbox first.",
          invalid: "The saved sandbox could not be read. It has been left as it is.",
        }[found.status] || "No saved sandbox can be opened here, in this browser or preview.",
      );
  }

  function show(next, from, half = null) {
    town = next;
    meta = from;
    history = half;
    $("report").hidden = false;
    say("Showing " + R.when(town.tick) + ".");
    render();
    readLines();
    const work = R.comparison(town, R.others(meta.seed));
    gently(turn, work.run, (finished) => {
      if (finished) compared = work.result();
      renderComparison(work);
    });
  }
  const chosen = () => ($("who").value ? $("who").value.split("-").map(Number) : []),
    report = () => R.build(town, { meta, compared, chosen: chosen() });

  function section(id, title, ...children) {
    const heading = el("h2", "", title),
      node = el("section", "panel", heading, ...children);
    node.id = id;
    heading.id = id + "Title";
    node.setAttribute("aria-labelledby", heading.id);
    return node;
  }
  function facts(rows) {
    return el(
      "dl",
      "",
      ...rows.map(([name, value]) => el("div", "", el("dt", "", name), el("dd", "", value))),
    );
  }
  function fold(summary, open, ...children) {
    const node = el("details", "", el("summary", "", ...[summary].flat()), ...children);
    node.open = open;
    return node;
  }
  // Long lists scroll on their own and can be reached with the keyboard.
  function scroller(label, node) {
    const box = el("div", "scroller", node);
    box.tabIndex = 0;
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", label);
    return box;
  }
  // A short table that may be wider than a phone.
  function wide(label, node) {
    const box = scroller(label, node);
    box.classList.add("whole");
    return box;
  }
  const badge = (e) => (e.staged ? el("span", "badge", "Staged") : null);
  const entries = (label, rows, empty) =>
    rows.length
      ? scroller(
          label,
          items(
            "ol",
            "entries",
            rows.map((e) => [
              el("small", "", e.when + " · " + e.place),
              badge(e),
              el("span", "", e.text),
              e.bond ? el("small", "", "Bond " + e.bond) : null,
              e.moods ? el("small", "", "Mood: " + e.moods) : null,
            ]),
          ),
        )
      : el("p", "note", empty);
  // Rows start with their own name. A cell can be text or a ready-made piece.
  function grid(caption, heads, rows) {
    const cell = (tag, content, scope) => {
      const node = el(tag, "", content);
      if (scope) node.scope = scope;
      return node;
    };
    return el(
      "table",
      "",
      el("caption", "", caption),
      el("thead", "", el("tr", "", ...heads.map((name) => cell("th", name, "col")))),
      el(
        "tbody",
        "",
        ...rows.map(([name, ...cells]) =>
          el("tr", "", cell("th", name, "row"), ...cells.map((content) => cell("td", content))),
        ),
      ),
    );
  }
  const table = (caption, rows) =>
    grid(
      caption,
      ["Measure", "This town", "Simulated"],
      rows.map((row) => [
        row.name,
        R.num(row.value) + (row.off ? (row.off > 0 ? " · above" : " · below") : ""),
        R.range(row),
      ]),
    );

  function renderComparison(work) {
    const node = $("standouts");
    if (!compared) {
      node.replaceChildren(
        node.firstChild,
        el("p", "note", "Comparing with simulated towns: " + work.done() + " of " + work.total),
      );
      return;
    }
    const c = report().comparison,
      inside = c.rows.filter((row) => !row.off),
      outside = R.standouts(c);
    node.replaceChildren(
      node.firstChild,
      ...R.compareNotes(c).map((text) => el("p", "note", text)),
      outside.length ? table("Outside the simulated range, farthest first", outside) : "",
      inside.length
        ? fold(
            "Within the simulated range (" + inside.length + ")",
            false,
            table("Within the simulated range", inside),
          )
        : "",
    );
  }
  function render() {
    const r = report();
    $("copied").textContent = $("manualText").value = "";
    $("manual").hidden = true;
    $("sections").replaceChildren(
      section(
        "about",
        "This report: " + r.title,
        r.warning ? el("p", "warning", r.warning) : "",
        facts(r.about),
        ...r.notes.map((text) => el("p", "note", text)),
      ),
      section("standouts", "What stands out"),
      trendPanel,
      section(
        "residents",
        "Residents now",
        el(
          "div",
          "cards",
          ...r.residents.map((a) =>
            el(
              "article",
              "",
              el("h3", "", a.name),
              facts([
                ["Mood", a.mood + " · " + a.label],
                ["Energy", a.energy],
                ["Activity", a.activity],
                ["Place", a.place],
                ["Chapter", a.chapter],
              ]),
              el("p", "", el("strong", "", "Latest cause "), a.cause),
              el("p", "note", a.since),
            ),
          ),
        ),
      ),
      section(
        "relationships",
        "Relationships",
        ...r.bonds.map((b) =>
          fold(
            [
              el("strong", "", b.name),
              el("span", "", b.score + " · " + b.label),
              el("small", "", b.changes.length + (b.changes.length === 1 ? " record" : " records")),
            ],
            r.bonds.length === 1,
            b.changes.length
              ? items(
                  "ol",
                  "entries",
                  b.changes.map((e) => [
                    el(
                      "small",
                      "",
                      e.when +
                        " · " +
                        e.place +
                        " · " +
                        e.old +
                        " → " +
                        e.next +
                        " (" +
                        e.delta +
                        ")",
                    ),
                    badge(e),
                    el("span", "", e.text),
                  ]),
                )
              : "",
            ...R.bondNotes(b, r.recorded).map((text) => el("p", "note", text)),
          ),
        ),
      ),
      section(
        "encounters",
        "Encounters",
        entries("Encounters, newest first", r.encounters, "None in the recorded history."),
        fold(
          "Small talk (" + r.chats.length + ")",
          false,
          entries("Small talk, newest first", r.chats, "None in the recorded history."),
        ),
        fold(
          "Solo outings (" + r.outings.length + ")",
          false,
          entries("Solo outings, newest first", r.outings, "None in the recorded history."),
        ),
      ),
      section(
        "repeats",
        "Repeats",
        ...r.repeats.flatMap((group) => [
          el("h3", "", group.name),
          group.rows.length
            ? items(
                "ul",
                "counts",
                group.rows.map(([name, n]) => [el("strong", "", n + "×"), el("span", "", name)]),
              )
            : el("p", "note", "Nothing twice in the recorded history."),
          group.more ? el("p", "note", "And " + group.more + " more.") : "",
        ]),
      ),
      section(
        "coverage",
        "How far back this goes",
        facts(r.coverage.map((row) => [row.name, R.reach(row)])),
      ),
    );
    renderTrends();
  }

  // Which town and which days Trends shows, from its controls and what has been
  // read. problem says what to change when they make no sense.
  function wanted() {
    const { world } = history,
      towns = Trends.towns(history.lines);
    // Just after a reset or import, only an earlier town has a history. Never show
    // it as this one.
    if (!towns.some((t) => t.world === world)) {
      towns.push({ world, lines: [] });
      towns.sort((a, b) => b.world - a.world);
    }
    const shown =
      towns.find((t) => String(t.world) === $("which").value) ||
      towns.find((t) => t.world === world);
    if (!shown.lines.length)
      return {
        towns,
        shown,
        problem: "Nothing has been recorded since the latest reset or import.",
      };
    const first = Town.day(shown.lines[0]),
      last = Town.day(shown.lines.at(-1)),
      days = (from, to) => {
        const pair = { from: Number($(from).value), to: Number($(to).value) };
        return Number.isInteger(pair.from) && Number.isInteger(pair.to) && pair.from >= 1
          ? pair
          : null;
      },
      choice = $("period").value,
      now =
        choice === "pick"
          ? days("from", "to")
          : choice === "all"
            ? { from: first, to: last }
            : { from: Math.max(1, last - Number(choice) + 1), to: last };
    if (!now || now.to < now.from || now.to > last)
      return {
        towns,
        shown,
        problem: "Choose days up to Day " + last + ", with the first one not after the last.",
      };
    const against = $("against").value;
    let before = null;
    if (against === "pick") {
      before = days("from2", "to2");
      if (!before || before.to < before.from || before.to > last)
        return {
          towns,
          shown,
          problem:
            "Choose days to compare with, up to Day " +
            last +
            ", with the first one not after the last.",
        };
    } else if (against === "before") {
      if (now.from === 1)
        return {
          towns,
          shown,
          problem: "There are no days before Day 1 to compare with. Choose fewer days.",
        };
      before = { from: Math.max(1, now.from * 2 - now.to - 1), to: now.from - 1 };
    }
    return { towns, shown, now, before };
  }
  // Whether the history read so far reaches back to the chosen days.
  function enough() {
    if (!history.more) return true;
    if (!history.lines.length) return false;
    const { towns, shown, now, before } = wanted();
    if (!now) return true;
    if ($("period").value === "all") return false;
    const from = Math.min(now.from, before?.from ?? now.from);
    return shown !== towns.at(-1) || shown.lines[0].tick <= (from - 1) * Trends.DAY;
  }
  // Newest page first, and only as far back as the chosen days need.
  async function readLines() {
    const mine = history;
    if (!mine || mine.busy) return;
    mine.busy = true;
    while (!mine.trouble && !enough()) {
      renderTrends();
      const { status, data } = await ask(mine.page, key);
      if (mine !== history) return;
      if (status === 401 || status === 403) {
        clear();
        setKey("");
        say(refusal(status, data));
        return;
      }
      if (status !== 200 || !Array.isArray(data?.lines)) {
        mine.trouble = true;
        break;
      }
      for (const line of data.lines)
        try {
          const read = TownHistory.read(line);
          if (read.people.length === 6) mine.lines.push(read);
        } catch {
          // An unreadable line stays a gap.
        }
      mine.page++;
      mine.more = !!data.more;
    }
    mine.busy = false;
    renderTrends();
  }

  // Trends is drawn again whenever the days or the neighbor change, so remember
  // what was opened. A phone starts with moods alone, because the rest is long.
  const opened = new Map();
  function part(id, title, open, ...children) {
    const node = fold(title, opened.get(id) ?? open, ...children);
    node.ontoggle = () => opened.set(id, node.open);
    return node;
  }
  const topic = (id, title, ...children) => {
    const node = part(id, el("h3", "", title), id === "moods" || innerWidth > 780, ...children);
    node.className = "group";
    return node;
  };
  const fraction = (n, top) => {
    const bar = el("span", "");
    bar.style.width = (top ? (n / top) * 100 : 0) + "%";
    return el("span", "share", Trends.part(n), bar);
  };
  // A round number at or above the busiest day, for one scale across the charts.
  const ceiling = (n) => [4, 10, 20, 30, 40, 60, 80, 100, 200].find((top) => top >= n) || n;
  const legend = (...rows) =>
    el("p", "legend", ...rows.map(([className, text]) => el("span", "", el("i", className), text)));
  function trendCharts(v) {
    const weekly = v.step > 1,
      unit = weekly ? "week" : "day",
      partly = (b) => b.recorded < b.due,
      some = v.buckets.some((b) => b.recorded && partly(b)),
      // An open dot on lines, and a paler column for counts.
      open = some ? [["part", "Recorded only in part"]] : [],
      gone = v.buckets.some((b) => !b.recorded),
      shared = [
        ...(gone ? [["missing", "Not recorded"]] : []),
        ...(v.rules.length ? [["rules", "The town’s rules changed"]] : []),
      ],
      value = (n, show = Trends.whole) => (n === null || n === undefined ? "–" : show(n)),
      byDay = (caption, heads, cells) =>
        part(
          caption,
          caption + " as a table",
          false,
          scroller(
            caption,
            grid(
              caption,
              [weekly ? "Week" : "Day", ...heads],
              v.buckets.map((b, i) => [
                b.name + (b.recorded && partly(b) ? " (in part)" : ""),
                ...cells(i),
              ]),
            ),
          ),
        ),
      share = (caption, rows, box = wide) => {
        const top = Math.max(...rows.flatMap((row) => row.shares));
        return box(
          caption,
          grid(
            caption,
            ["", ...v.people.map((a) => a.name)],
            rows.map((row) => [row.name, ...row.shares.map((n) => fraction(n, top))]),
          ),
        );
      },
      busiest = ceiling(Math.max(...v.kinds.flatMap((kind) => kind.buckets)));
    return [
      topic(
        "moods",
        "Moods and energy by " + unit,
        legend(
          ["mood", "Average mood"],
          ["band", "Lowest to highest mood"],
          ["energy", "Average energy"],
          ...open,
          ...shared,
        ),
        el(
          "div",
          "charts",
          ...v.people.map((a) =>
            chart({
              name: a.name,
              about: "average mood " + Trends.whole(a.mood) + ", energy " + Trends.whole(a.energy),
              buckets: v.buckets,
              lo: 0,
              hi: 100,
              ticks: [0, 50, 100],
              partly,
              band: {
                low: a.buckets.map((b) => b && b.low),
                high: a.buckets.map((b) => b && b.high),
              },
              lines: ["energy", "mood"].map((key) => ({
                className: key,
                values: a.buckets.map((b) => b && b[key]),
              })),
              read: (i) => {
                const b = a.buckets[i];
                return "mood " + Trends.moods(b) + ", energy " + Trends.whole(b.energy);
              },
            }),
          ),
        ),
        byDay(
          "Average mood (lowest to highest) and energy by " + unit,
          v.people.flatMap((a) => [a.name + " mood", a.name + " energy"]),
          (i) =>
            v.people.flatMap((a) => [
              value(a.buckets[i], Trends.moods),
              value(a.buckets[i]?.energy),
            ]),
        ),
      ),
      topic(
        "time",
        "How time was spent",
        share("Share of recorded time by place", v.places),
        // About 50 activities in a month, so they scroll on their own.
        share("Share of recorded time by activity", v.activities, scroller),
      ),
      topic(
        "bonds",
        "Bonds by " + unit,
        legend(
          ["bond", "Score at the end of each " + unit + ", from −100 to 100"],
          ...open,
          ...shared,
        ),
        el(
          "div",
          "charts",
          ...v.bonds.map((bond) =>
            chart({
              name: bond.name,
              about:
                R.num(bond.before) +
                " → " +
                R.num(bond.end) +
                " (" +
                R.signed(bond.change) +
                "): " +
                Trends.bondParts(bond),
              buckets: v.buckets,
              lo: -100,
              hi: 100,
              ticks: [-100, 0, 100],
              partly,
              lines: [{ className: "bond", values: bond.buckets }],
              read: (i) => R.num(bond.buckets[i]),
            }),
          ),
        ),
        byDay(
          "Bonds by " + unit,
          v.bonds.map((bond) => bond.name),
          (i) => v.bonds.map((bond) => value(bond.buckets[i], R.num)),
        ),
      ),
      topic(
        "encounters",
        "Encounters by " + unit,
        legend(
          ["count", "Number each " + unit],
          ...(some ? [["count pale", "Recorded only in part"]] : []),
          ...shared,
        ),
        el(
          "div",
          "charts",
          ...v.kinds.map((kind) =>
            chart({
              name: kind.name,
              about:
                kind.total +
                " in all" +
                (v.recorded < Trends.DAY
                  ? ""
                  : ", " + R.num(Trends.perDay(kind, v)) + " for every 24 hours recorded"),
              buckets: v.buckets,
              lo: 0,
              hi: busiest,
              ticks: [0, busiest / 2, busiest],
              columns: kind.buckets,
              partly,
              read: (i) => String(kind.buckets[i]),
            }),
          ),
        ),
        byDay(
          "Encounters by " + unit,
          v.kinds.map((kind) => kind.name),
          (i) => v.kinds.map((kind) => value(kind.buckets[i], String)),
        ),
      ),
    ];
  }
  function trendComparison(v, before) {
    return [
      el("h3", "", "Compared with " + before.name),
      ...Trends.compareNotes(v, before).map((text) => el("p", "note", text)),
      ...(Trends.compare(v, before) || []).map(({ name, rows }, i) =>
        part(
          name,
          name,
          i < 2,
          (rows.length > 20 ? scroller : wide)(
            name,
            grid(
              name,
              ["Measure", v.name, before.name, "Change"],
              rows.map((row) => [row.name, row.now, row.before, row.change]),
            ),
          ),
        ),
      ),
    ];
  }
  function renderTrends() {
    const tell = (text) => {
      $("trendStatus").textContent = text;
      trendBody.replaceChildren();
    };
    $("trendTools").hidden = !history?.lines.length;
    $("periodDays").hidden = $("period").value !== "pick";
    $("againstDays").hidden = $("against").value !== "pick";
    if (!history)
      return tell(
        "A sandbox keeps no history, so there is nothing to show over time. Choose Simulated town to try this.",
      );
    const reading = history.busy && !enough();
    if (!history.lines.length)
      return tell(
        history.trouble
          ? "The recorded history could not be read this time. Choose Read town to try again."
          : reading
            ? "Reading the recorded history…"
            : "Nothing has been recorded yet.",
      );
    const { towns, shown, now, before, problem } = wanted();
    $("townChoice").hidden = towns.length < 2;
    $("which").replaceChildren(
      ...towns.map((t) => {
        const option = choice(
          String(t.world),
          (t.world === history.world
            ? "This town: "
            : (t.world < history.world ? "Before" : "After") + " a reset or import: ") +
            (t.lines.length
              ? Trends.days(Town.day(t.lines[0]), Town.day(t.lines.at(-1)))
              : "nothing yet"),
        );
        option.selected = t === shown;
        return option;
      }),
    );
    if (problem) return tell(problem);
    const v = Trends.view(shown.lines, { ...now, chosen: chosen() }),
      old = before && Trends.view(shown.lines, { ...before, chosen: chosen() });
    $("trendStatus").textContent = reading
      ? "Reading older days…"
      : history.trouble && !enough()
        ? "Older days could not be read this time. Choose Read town to try again."
        : "";
    trendBody.replaceChildren(
      ...earlier(shown).map((text) => el("p", "warning", text)),
      ...Trends.notes(v).map((text) => el("p", "note", text)),
      ...(old && v.recorded ? trendComparison(v, old) : []),
      ...(v.recorded ? trendCharts(v) : []),
    );
  }
  const earlier = (shown) =>
    shown.world === history.world
      ? []
      : ["These days are from another town, not the one in the rest of this report."];
  // The chosen days as text, for the copied report.
  function trendText() {
    if (!history) return [];
    const { shown, now, before } = history.lines.length ? wanted() : {};
    if (!now || (history.busy && !enough()))
      return ["## Trends", "- No trends were on the page when this was copied."];
    const view = (days) =>
      Trends.view(shown.lines, { ...days, chosen: chosen(), daily: Trends.DAILY_TEXT });
    return Trends.text(view(now), before && view(before), [
      ...earlier(shown),
      ...(history.trouble && !enough()
        ? ["Older days could not be read this time, so days shown as not recorded may exist."]
        : []),
    ]);
  }
  for (const id of ["which", "period", "from", "to", "against", "from2", "to2"])
    $(id).onchange = () => {
      if (!history) return;
      // Start choosing from the days on the page.
      const newest = wanted().shown.lines.at(-1);
      if (newest && $("period").value === "pick" && !$("from").value && !$("to").value) {
        const last = Town.day(newest);
        $("to").value = last;
        $("from").value = Math.max(1, last - 6);
      }
      renderTrends();
      readLines();
    };

  $("reader").onsubmit = (event) => {
    event.preventDefault();
    const mine = clear(true);
    if (live && source() === "live") readLive(mine);
    else if (source() === "simulated") readSimulated(mine);
    else readSandbox();
  };
  $("who").onchange = () => {
    render();
    if (compared) renderComparison();
  };
  $("copy").onclick = async () => {
    const mine = turn,
      text = R.text(report(), trendText());
    try {
      await navigator.clipboard.writeText(text);
      if (mine === turn)
        $("copied").textContent = "Copied " + text.length.toLocaleString("en-US") + " characters.";
    } catch {
      // Some browsers refuse the clipboard. Leave the text ready to copy by hand.
      if (mine !== turn) return;
      $("copied").textContent = "";
      $("manual").hidden = false;
      $("manualText").value = text;
      $("manualText").select();
    }
  };
  const choice = (value, text) => {
    const option = el("option", "", text);
    option.value = value;
    return option;
  };
  const group = (label, options) => {
    const node = el("optgroup", "", ...options);
    node.label = label;
    return node;
  };
  $("who").append(
    choice("", "Everyone"),
    group(
      "One neighbor",
      Town.PEOPLE.map((p, i) => choice(String(i), p.name)),
    ),
    group(
      "A pair",
      R.PAIRS.map((ids) => choice(ids.join("-"), R.names(ids))),
    ),
  );
  if (live) {
    try {
      key = sessionStorage.getItem(KEY) || "";
    } catch {}
    $("liveChoice").hidden = false;
    document.querySelector("[value=live]").checked = true;
    showKey();
    $("forget").onclick = () => {
      clear();
      setKey("");
      say("The inspection key has been forgotten.");
    };
  } else {
    // Previews and local copies have no live town, so there is nothing to ask for.
    $("liveChoice").remove();
    $("liveKey").remove();
  }
  for (const input of document.querySelectorAll("[name=source]"))
    input.onchange = () => {
      clear();
      if (live) $("key").value = "";
      $("simulated").hidden = source() !== "simulated";
      showKey();
    };
  // A reload can bring back an earlier choice of source.
  $("simulated").hidden = source() !== "simulated";
})();
