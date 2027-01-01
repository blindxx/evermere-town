// The private, read-only page. It reads one town when asked, keeps it in memory
// only, and never saves, advances or changes it. Town text is always added as
// text, never as HTML.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id),
    R = TownReport,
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
    compared = null;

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

  function clear() {
    turn++;
    request?.abort();
    request = town = compared = null;
    meta = {};
    $("report").hidden = $("manual").hidden = true;
    $("sections").replaceChildren();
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
    $("liveKey").hidden = source() !== "live";
    $("keyEntry").hidden = !!key;
    $("keyKept").hidden = !key;
  }

  async function readLive(mine) {
    const sent = key || $("key").value.trim();
    // The server asks for at least 32 characters. Do not send it anything shorter,
    // or anything that a request cannot carry.
    if (sent.length < 32 || /[^ -~]/.test(sent)) {
      say("Enter the inspection key. It has at least 32 characters, with no accents or emoji.");
      return;
    }
    say("Reading the live town…");
    request = new AbortController();
    let response, data;
    try {
      response = await fetch("/api/inspect-town?history=summary", {
        headers: { Authorization: "Bearer " + sent },
        cache: "no-store",
        redirect: "error",
        signal: request.signal,
      });
      // A refusal counts by its status, whatever its body holds.
      data = await response.json().catch(() => null);
    } catch {
      if (mine === turn) say("The live town could not be reached. Try again.");
      return;
    }
    if (mine !== turn) return;
    if (response.status !== 200) {
      if (response.status === 401 || response.status === 403) setKey("");
      say(
        response.status === 401
          ? "That key was not accepted. Use the inspection key, not the town access key."
          : data?.error || "The live town could not be read.",
      );
      return;
    }
    setKey(sent);
    let readable = false;
    try {
      readable = Town.valid(data.town);
    } catch {}
    if (!readable) {
      say("The reply was not a town this page can read.");
      return;
    }
    show(data.town, {
      source: "live",
      revision: data.revision,
      clockAsOf: data.clockAsOf,
      observedAt: data.observedAt,
      history: data.history,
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

  function show(next, from) {
    town = next;
    meta = from;
    $("report").hidden = false;
    say("Showing " + R.when(town.tick) + ".");
    render();
    compare(turn);
  }
  // Run a little at a time, so the page stays responsive.
  function compare(mine) {
    const work = R.comparison(town);
    function step() {
      if (mine !== turn) return;
      const until = performance.now() + 12;
      let finished;
      do finished = work.run(240);
      while (!finished && performance.now() < until);
      if (finished) compared = work.result();
      renderComparison(work);
      if (!finished) setTimeout(step);
    }
    step();
  }
  const report = () =>
    R.build(town, {
      meta,
      compared,
      chosen: $("who").value ? $("who").value.split("-").map(Number) : [],
    });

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
  function table(caption, rows) {
    const cell = (tag, text, scope) => {
      const node = el(tag, "", text);
      if (scope) node.scope = scope;
      return node;
    };
    return el(
      "table",
      "",
      el("caption", "", caption),
      el(
        "thead",
        "",
        el(
          "tr",
          "",
          ...["Measure", "This town", "Simulated"].map((name) => cell("th", name, "col")),
        ),
      ),
      el(
        "tbody",
        "",
        ...rows.map((row) =>
          el(
            "tr",
            "",
            cell("th", row.name, "row"),
            cell("td", R.num(row.value) + (row.off ? (row.off > 0 ? " · above" : " · below") : "")),
            cell("td", R.range(row)),
          ),
        ),
      ),
    );
  }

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
  }

  $("reader").onsubmit = (event) => {
    event.preventDefault();
    const mine = clear();
    if (live && source() === "live") readLive(mine);
    else readSandbox();
  };
  $("who").onchange = () => {
    render();
    if (compared) renderComparison();
  };
  $("copy").onclick = async () => {
    const mine = turn,
      text = R.text(report());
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
    for (const input of document.querySelectorAll("[name=source]"))
      input.onchange = () => {
        clear();
        $("key").value = "";
        showKey();
      };
  } else {
    // Previews and local copies have no live town, so there is nothing to ask for.
    $("liveChoice").remove();
    $("liveKey").remove();
  }
})();
