const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
const T = globalThis.Town,
  { TOPICS, bands, content, init } = require("../public/guide");
test("guide covers engine relationship and mood labels at every score", () => {
  for (const [label, min, max, topic] of [
    [T.relation, -100, 100, "relationships"],
    [(n) => T.mood({ mood: n }), 0, 100, "wellbeing"],
  ]) {
    const ranges = bands(label, min, max),
      html = content(topic, T);
    assert.equal(ranges[0].min, min);
    assert.equal(ranges.at(-1).max, max);
    for (let n = min; n <= max; n++) {
      const b = ranges.find((r) => n >= r.min && n <= r.max);
      assert.equal(b.label, label(n));
      assert.ok(html.includes(b.label));
    }
  }
});
test("guide reflects all current residents, ambitions, and events", () => {
  const roles = content("residents", T),
    events = content("town", T);
  for (const p of T.PEOPLE) {
    assert.ok(roles.includes(p.name));
    assert.ok(roles.includes(p.role));
    assert.ok(roles.includes(p.goal.replace(/&/g, "&amp;").replace(/'/g, "&#39;")));
    assert.ok(roles.includes(T.LOC[p.job].name.replace(/&/g, "&amp;")));
  }
  for (const e of T.EVENTS) assert.ok(events.includes(e.name));
  for (const [topic] of TOPICS) assert.ok(content(topic, T).includes("<h3>"));
  assert.equal(content("unknown", T), content("welcome", T));
});
test("the guide names each neighbor's own pastime", () => {
  const cards = content("residents", T).split("<article>").slice(1);
  assert.equal(cards.length, 6);
  T.PEOPLE.forEach((p, i) => {
    assert(cards[i].includes("<strong>" + p.name + " "), p.name);
    assert(cards[i].includes("Pastime: " + p.pastime + "<"), p.pastime);
  });
});
test("guide opens at the requested topic, navigates, closes, and restores focus", () => {
  let listener,
    focused = "";
  const handlers = {};
  const buttons = TOPICS.map(([id]) => ({
    dataset: { guideNav: id },
    setAttribute(k, v) {
      this[k] = v;
    },
  }));
  const dialog = {
    open: false,
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
      handlers.close();
    },
    addEventListener(n, f) {
      handlers[n] = f;
    },
    getBoundingClientRect() {
      return { left: 20, right: 380, top: 50, bottom: 750 };
    },
  };
  const nav = { querySelectorAll: () => buttons },
    panel = { scrollTop: 99 },
    close = {
      focus() {
        focused = "close";
      },
    },
    trigger = {
      dataset: { guideTopic: "relationships" },
      isConnected: true,
      focus() {
        focused = "trigger";
      },
    };
  const nodes = {
    townGuide: dialog,
    guideNav: nav,
    guideContent: panel,
    guideClose: close,
    mainHelp: trigger,
  };
  const doc = {
    getElementById: (id) => nodes[id],
    addEventListener(n, f) {
      listener = f;
    },
  };
  init(doc, T);
  const click = (target) => listener({ target: { closest: () => target }, preventDefault() {} });
  click(trigger);
  assert.equal(dialog.open, true);
  assert.equal(focused, "close");
  assert.match(panel.innerHTML, /How relationships work/);
  assert.equal(panel.scrollTop, 0);
  click(buttons[2]);
  assert.equal(buttons[2]["aria-pressed"], "true");
  assert.equal(buttons[3]["aria-pressed"], "false");
  assert.match(panel.innerHTML, /Understanding a resident/);
  close.onclick();
  assert.equal(dialog.open, false);
  assert.equal(focused, "trigger");
  // Pressing inside the dialog, scrolling/dragging out, or cancelling a touch
  // does not dismiss it. A complete backdrop tap closes and restores focus.
  click(trigger);
  const inside = { target: dialog, clientX: 30, clientY: 60, button: 0, preventDefault() {} };
  const outside = { target: dialog, clientX: 10, clientY: 40, button: 0, preventDefault() {} };
  handlers.pointerdown(inside);
  handlers.click(inside);
  assert.equal(dialog.open, true);
  handlers.pointerdown(inside);
  handlers.click(outside);
  assert.equal(dialog.open, true);
  handlers.pointerdown(outside);
  handlers.pointercancel();
  handlers.click(outside);
  assert.equal(dialog.open, true);
  handlers.pointerdown(outside);
  handlers.click(outside);
  assert.equal(dialog.open, false);
  assert.equal(focused, "trigger");
  click(trigger);
  close.onclick();
  assert.equal(dialog.open, false);
});

test("visual statuses share engine labels, signed scales, and safe chapter counts", () => {
  const { chip, track, chapter, help } = require("../public/guide");
  for (const n of [-100, -36, -10, 0, 10, 65, 100]) {
    const html = track(n, T.relation(n), -100, 100);
    assert.match(html, /bipolar/);
    assert.doesNotMatch(html, /aria-valuenow|title=/);
    assert.ok(chip(T.relation(n)).includes(T.relation(n)));
    assert.ok(content("relationships", T).includes(chip(T.relation(n))));
  }
  assert.match(track(-100, "Rivals", -100, 100), /left:0%;width:50%/);
  assert.match(track(100, "Dear friends", -100, 100), /left:50%;width:50%/);
  assert.match(track(0, "Acquainted", -100, 100), /left:50%;width:0%/);
  assert.match(chapter({ accomplished: 2, progress: 62 }, T.PEOPLE[0]), /Chapter 3/);
  assert.match(
    chapter({ accomplished: 2, progress: 62 }, T.PEOPLE[0]),
    /2 completed ambition chapters/,
  );
  assert.match(chapter({ accomplished: 0, progress: 0 }, T.PEOPLE[0]), /First achievement awaits/);
  assert.match(
    help("wellbeing", "What energy means"),
    /title="Being active costs energy. Sleep and naps at home restore it."/,
  );
});
test("tradition card reflects real gathering count and next scheduled day", () => {
  const { traditionStage, traditionCard } = require("../public/guide");
  assert.deepEqual([0, 1, 4, 5, 9, 10].map(traditionStage), [0, 1, 1, 2, 2, 3]);
  const t = {
    name: "Tea",
    loc: "inn",
    every: 3,
    first: 2,
    last: 5,
    hour: 12,
    founders: [0, 1],
    gatherings: 1,
  };
  const card = traditionCard(t, T, () => "Noon", 5, 12);
  assert.match(card, /<details class="trad-card"[^>]+ open>/);
  assert.match(
    traditionCard(t, T, () => "Noon", 5, 12, false),
    /<details class="trad-card"[^>]+><summary/,
  );
  assert.match(card, /Next gathering: Day 8/);
  assert.match(card, /Growing/);
  assert.match(card, /Day 8/);
  assert.match(card, /Mara &amp; Finn/);
  assert.match(
    traditionCard({ ...t, last: 2 }, T, () => "Noon", 5, 10),
    /Next gathering<\/small><b>Day 5/,
  );
  assert.match(
    traditionCard({ ...t, last: 2 }, T, () => "Noon", 5, 14),
    /Next gathering<\/small><b>Day 8/,
  );
});

test("energy status is visual, uses the engine rest threshold, and keeps the exact meter value private", () => {
  const { energyLabel, energyChip, energyTrack } = require("../public/guide");
  for (const [n, label] of [
    [100, "Energized"],
    [75, "Energized"],
    [74, "Steady"],
    [45, "Steady"],
    [44, "Tired"],
    [17, "Tired"],
    [16.9, "Needs rest"],
    [0, "Needs rest"],
  ]) {
    assert.equal(energyLabel(n), label);
    assert.ok(energyChip(n).includes(label));
    assert.doesNotMatch(energyChip(n), /title=|%/);
    assert.doesNotMatch(energyTrack(n), /aria-valuenow|title=/);
    assert.ok(energyTrack(n).includes('aria-label="Energy: ' + label + '"'));
    assert.ok(content("wellbeing", T).includes(label));
  }
});

test("reader summaries describe changed values only, including the mood cap", () => {
  const { effects } = require("../public/guide");
  const e = {
    kind: "moment",
    ids: [0, 5],
    bonds: [[0, 5, 97, 100]],
    moods: [
      [100, 100],
      [100, 100],
    ],
  };
  assert.equal(effects(e, T), "Their bond grew stronger.");
  e.bonds[0][2] = 100;
  assert.equal(effects(e, T), "");
  e.moods[1][0] = 95;
  assert.equal(effects(e, T), "Pip felt happier.");
});

test("the guide describes the log direction, catch-up button and brief map highlight", () => {
  const help = content("relationships", T);
  assert.match(help, /newest exchange at the bottom/);
  assert.match(help, /↓ New activity/);
  assert.match(help, /briefly highlights/);
});
