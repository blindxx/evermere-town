const test = require("node:test"),
  assert = require("node:assert/strict");
require("../public/engine");
require("../public/motion");
const { feeling, felt, interaction, cueSummary } = require("../public/guide");
const { seeded, withRandom } = require("./support/random"),
  { openPage, read, html } = require("./support/page");
const T = globalThis.Town;

const score = { Grumpy: 10, Uneasy: 35, Quiet: 55, Content: 75, Delighted: 95 };
const raises = [
  "progress",
  "achievement",
  "solitude",
  "favorite",
  "rest",
  "moment",
  "apology",
  "repair",
];
const lowers = ["setback", "loneliness", "boredom", "bustle", "rain", "fatigue", "dispute"];
function shifted(id, kind, from, to, record) {
  const s = T.fresh();
  s.tick = 40;
  if (record) s.social = [{ id: 1, tick: 40, loc: "garden", topic: "tea", ...record }];
  s.people[id].mood = score[to];
  s.people[id].mem = [
    {
      day: 1,
      text: "What happened.",
      ...(record ? { socialId: 1 } : {}),
      shift: { tick: 40, from, to, kind },
    },
  ];
  return s;
}
test("the mood line is undated, covers every recorded influence and agrees with the label", () => {
  for (const [kinds, moves] of [
    [
      raises,
      [
        ["Grumpy", "Uneasy", false],
        ["Uneasy", "Quiet", false],
        ["Quiet", "Content", true],
        ["Content", "Delighted", true],
      ],
    ],
    [
      lowers,
      [
        ["Delighted", "Content", false],
        ["Content", "Quiet", true],
        ["Quiet", "Uneasy", true],
        ["Uneasy", "Grumpy", true],
      ],
    ],
  ])
    for (const kind of kinds)
      for (const [from, to, strong] of moves) {
        const copy = feeling(shifted(3, kind, from, to), T, 3),
          softer = /^(Feeling a little better|A little less cheerful) after /;
        assert.match(copy, /^[A-Z][^.]+\.$/, kind);
        assert.doesNotMatch(copy, /Day|AM|PM|\d|undefined/);
        assert.equal(softer.test(copy), !strong, kind + " " + to + ": " + copy);
      }
  assert.equal(
    feeling(shifted(3, "setback", "Quiet", "Uneasy"), T, 3),
    "Discouraged by a setback at work.",
  );
  assert.equal(
    feeling(shifted(3, "setback", "Delighted", "Content"), T, 3),
    "A little less cheerful after a setback at work.",
  );
  assert.equal(
    feeling(shifted(3, "settling", "Delighted", "Content"), T, 3),
    "Calm again after a cheerful spell.",
  );
  assert.equal(
    feeling(shifted(3, "settling", "Grumpy", "Uneasy"), T, 3),
    "Slowly settling after a rough patch.",
  );
  assert.equal(
    feeling(shifted(3, "settling", "Quiet", "Content"), T, 3),
    "Back to a familiar, easy mood.",
  );
});
test("the mood line names a neighbor only from a matching record and never invents a cause", () => {
  const line = (kind, ids, id = 3) =>
    feeling(
      shifted(id, kind, "Quiet", lowers.includes(kind) ? "Uneasy" : "Content", { kind, ids }),
      T,
      id,
    );
  assert.equal(line("dispute", [3, 5]), "Upset after an argument with Pip.");
  assert.equal(line("moment", [2, 3]), "Cheered by a friendly moment with Juniper.");
  assert.equal(line("repair", [4, 3]), "Relieved after making amends with Bea.");
  assert.equal(line("apology", [3, 4]), "Relieved after apologizing to Bea.");
  assert.equal(line("apology", [4, 3]), "Relieved after Bea’s apology.");
  // A record about other people, of another kind or already pruned adds no name.
  assert.equal(line("dispute", [0, 1]), "Upset after an argument.");
  assert.equal(
    feeling(shifted(3, "dispute", "Quiet", "Uneasy", { kind: "moment", ids: [3, 5] }), T, 3),
    "Upset after an argument.",
  );
  const pruned = shifted(3, "dispute", "Quiet", "Uneasy", { kind: "dispute", ids: [3, 5] });
  pruned.social = [];
  assert.equal(feeling(pruned, T, 3), "Upset after an argument.");
  assert.equal(feeling(T.fresh(), T, 0), "");
  // The recorded change no longer explains a different label.
  const moved = shifted(3, "setback", "Quiet", "Uneasy");
  moved.people[3].mood = 75;
  assert.equal(feeling(moved, T, 3), "");
  // An influence that contradicts the direction is left unexplained.
  assert.equal(feeling(shifted(3, "progress", "Content", "Quiet"), T, 3), "");
  const held = shifted(3, "setback", "Quiet", "Uneasy");
  held.tick += 49;
  assert.equal(feeling(held, T, 3), "Feeling much the same for a while now.");
});
test("every mood change in seeded towns gets a line without changing the town", () => {
  let lines = 0;
  for (let seed = 1; seed <= 8; seed++)
    withRandom(seeded(seed), () => {
      const s = T.fresh();
      for (let i = 0; i < 48 * 20; i++) {
        T.tick(s);
        if (i % 7) continue;
        const before = JSON.stringify(s);
        for (let id = 0; id < 6; id++)
          if (T.lastMoodChange(s.people[id])) {
            assert(feeling(s, T, id));
            lines++;
          }
        assert.equal(JSON.stringify(s), before);
      }
    });
  assert(lines > 1000);
});
test("encounter wording follows the recorded kind and who apologized", () => {
  const e = (kind, ids = [0, 1]) => ({ kind, ids });
  assert.equal(interaction(e("chat"), 0, T), "Chatting with Finn");
  assert.equal(interaction(e("chat"), 1, T), "Chatting with Mara");
  assert.equal(interaction(e("dispute", [0, 3]), 0, T), "Arguing with Otto");
  assert.equal(interaction(e("moment", [2, 0]), 0, T), "Spending time with Juniper");
  for (const kind of ["apology", "repair"]) {
    assert.equal(interaction(e(kind, [3, 4]), 3, T), "Apologizing to Bea");
    assert.equal(interaction(e(kind, [3, 4]), 4, T), "Listening to Otto’s apology");
    assert.equal(cueSummary(e(kind, [3, 4]), T), "Otto is apologizing");
  }
  for (const kind of ["chat", "moment", "dispute"]) assert(cueSummary(e(kind), T).length < 30);
});

function sees(page, i) {
  page.run(
    "selected=" + i + ";openResident=" + i + ";refresh();showTip({person:" + i + ",pinned:true})",
  );
  const views = [
    page.elem("residentActivity" + i),
    page.elem("currentActivity"),
    page.elem("tipActivity"),
  ].map((el) => el.textContent);
  assert.equal(new Set(views).size, 1, views.join(" | "));
  assert(page.elem("followedActivity").textContent.endsWith(" · " + views[0]));
  assert.equal(page.elem("followedName").textContent, T.PEOPLE[i].name);
  return views[0];
}
test("the tip, following bar, card and profile share one activity while a pair is together", () => {
  const page = openPage();
  page.run('action("stageEncounter",{kind:"dispute",first:0,second:3,loc:"garden"})');
  const ordinary = (i) => {
    const a = page.run("s.people[" + i + "].activity");
    return a[0].toUpperCase() + a.slice(1);
  };
  // Still on their way: no encounter is claimed before the bubble shows.
  assert.equal(sees(page, 0), ordinary(0));
  const saved = page.run("JSON.stringify(s)");
  for (let i = 0; i < 600 && !page.run("talking.some(e=>e.ids.includes(0))"); i++) page.draw();
  assert.equal(sees(page, 0), "Arguing with Otto");
  assert.equal(sees(page, 3), "Arguing with Mara");
  const idle = page.run("PEOPLE.findIndex((_,i)=>!talking.some(e=>e.ids.includes(i)))");
  assert.equal(sees(page, idle), ordinary(idle));
  assert.equal(page.run("JSON.stringify(s)"), saved, "Presentation never writes to the town");
  // The town moves on before the next frame can retire the bubble.
  page.run("s.tick++;refresh()");
  assert.equal(sees(page, 0), ordinary(0));
  page.run("s.tick--;s.paused=true;refresh()");
  assert.equal(sees(page, 0), ordinary(0));
  page.run("s.paused=false");
  page.draw();
  assert.equal(sees(page, 0), "Arguing with Otto");
  page.run("cues.clear()");
  page.draw();
  assert.equal(page.elem("residentActivity0").textContent, ordinary(0));
  assert.equal(page.elem("residentActivity3").textContent, ordinary(3));
});
test("the map tip and screen readers get a strong feeling in words, and nothing else moves", () => {
  const { FELT } = globalThis.TownMotion;
  for (const kind of Object.keys(FELT)) assert.match(felt(kind), /^[a-z]+ [a-z ]+$/, kind);
  const page = openPage();
  let now = 0;
  page.run("performance").now = () => now;
  const ordinary = (i) => {
    const a = page.run("s.people[" + i + "].activity");
    return a[0].toUpperCase() + a.slice(1);
  };
  const look = (i, ms = 100) => {
    now += ms;
    page.run("showTip({person:" + i + ",pinned:true})");
    page.draw();
    assert.equal(page.elem("residentActivity" + i).textContent, ordinary(i));
    return [page.elem("tipActivity").textContent, page.elem("feelingStatus").textContent];
  };
  page.run('s.people[2].cause={tick:s.tick,kind:"setback",delta:-10}');
  assert.deepEqual(look(2), [ordinary(2), ""], "A town just opened replays nothing");
  page.run("cues.observe(s,s.tick-1,s.socialSeq??0)");
  const saved = page.run("JSON.stringify(s)"),
    spoken = "Juniper: discouraged by a setback at work.";
  assert.deepEqual(look(2), [ordinary(2) + ", discouraged by a setback at work", spoken]);
  assert.deepEqual(look(4), [ordinary(4), spoken]);
  assert.equal(page.run("JSON.stringify(s)"), saved, "Presentation never writes to the town");
  assert.deepEqual(look(2, 11000), [ordinary(2), ""]);
});
test("the map tip says who is under an umbrella, and a shared one is held by one of the two", () => {
  const page = openPage(),
    tip = (i) => {
      page.run("showTip({person:" + i + ",pinned:true})");
      page.draw();
      return page.elem("tipActivity").textContent;
    },
    held = () => JSON.parse(page.run("JSON.stringify(displayPos)")).sort((a, b) => a.i - b.i);
  page.run(
    "s.people.forEach(a=>Object.assign(a,{loc:'river',activity:'strolling around'}));" +
      "Object.assign(s.people[5],{loc:'home5',activity:'resting at home'});" +
      "positions=TownMotion.create(s.people,LOC);Town.hasUmbrella=(s,i)=>i===0||i===5",
  );
  assert.equal(tip(0), "Strolling around under an umbrella");
  assert.equal(tip(1), "Strolling around");
  assert.equal(tip(5), "Resting at home", "Nobody needs one indoors");
  // On the way to work the umbrella shows, but the work is not done under it.
  page.run(
    "Object.assign(s.people[0],{loc:'bakery',activity:'kneading dough'});" +
      "Object.assign(positions[0],{loc:'bakery',inside:false,arrived:false})",
  );
  assert.equal(tip(0), "Kneading dough");
  assert.equal(held().find(({ i }) => i === 0).umbrella, "own");
  page.run(
    "Object.assign(s.people[0],{loc:'river',activity:'strolling around'});" +
      "positions=TownMotion.create(s.people,LOC)",
  );
  page.draw();
  assert.deepEqual(
    held().map(({ umbrella }) => umbrella),
    ["own", false, false, false, false],
  );
  // Two who share one have a single umbrella, whatever each would carry alone.
  page.run(
    "cues.visible=()=>[{id:1,tick:s.tick,loc:'river',kind:'moment',trigger:'rain',ids:[1,0]}]",
  );
  page.draw();
  for (const i of [0, 1]) assert.match(tip(i), /^Spending time with \w+ under an umbrella$/);
  assert.deepEqual(
    held().map(({ umbrella }) => umbrella),
    [false, "shared", false, false, false],
  );
});
test("screen readers hear each feeling once, as it starts", () => {
  const page = openPage();
  const heard = [];
  let last = "";
  for (const now of [[], [2], [2, 4], [0, 2, 4], [0, 4], [0], [], [], [2]]) {
    page.run("globalThis").showing = now.map((i) => ({ i, kind: "glad", cause: "favorite" }));
    page.run("cues.thoughts=()=>showing");
    page.draw();
    const text = page.elem("feelingStatus").textContent;
    if (text && text !== last) heard.push(text);
    last = text;
  }
  const said = ["Juniper", "Bea", "Mara", "Juniper"].map(
    (name) => name + ": " + felt("favorite") + ".",
  );
  assert.deepEqual(heard, said);
});
test("following from the map never scrolls, changes view, moves focus or opens a closed profile", () => {
  for (const mobile of [false, true]) {
    const page = openPage({ mobile });
    page.run('setMobileView("' + (mobile ? "residents" : "town") + '")');
    Object.assign(page.calls, { scrolls: 0, reveals: 0, focus: [] });
    const view = page.run("mobileView");
    page.run("followOnMap(4)");
    assert.equal(page.elem("followedName").textContent, "Bea");
    assert.equal(page.elem("profile").hidden, true);
    // An already open profile keeps matching the followed neighbor.
    page.run("openResident=4;followOnMap(2)");
    assert.equal(page.elem("profile").hidden, false);
    assert.match(page.elem("profile").innerHTML, /Juniper/);
    assert.equal(page.run("mobileView"), view);
    assert.deepEqual(page.calls, { ...page.calls, scrolls: 0, reveals: 0, focus: [] });
    // The name in the following bar is the deliberate way to the profile.
    page.run("openResident=null;refresh()");
    page.elem("followedName").onclick();
    assert.equal(page.elem("profile").hidden, false);
    assert.equal(page.run("mobileView"), mobile ? "residents" : "town");
    assert(page.calls.reveals > 0);
  }
});
test("map cues and residents no longer carry native tooltips or a crosshair", () => {
  assert.doesNotMatch(read("app.js"), /canvas\.title|button\.title\s*=\s*description|crosshair/);
  assert.doesNotMatch(read("style.css"), /crosshair/);
});
test("the newspaper uses one name in the masthead, header, mini map and guide", () => {
  assert.match(html, /<h2 id="newsHeading" tabindex="-1">The Evermere<br> Post<\/h2>/);
  assert.match(html, /<strong id="postLabel">Evermere Post<\/strong>/);
  assert.match(html, /<button id="dockPost"[^>]*>The Post<\/button>/);
  assert.match(html, /data-mobile-tab="news"[^>]*><span[^>]*>[^<]*<\/span>News<\/button>/);
  for (const name of ["index.html", "app.js", "guide.js", "engine.js", "chronicle.js"])
    assert.doesNotMatch(read(name), /Evening Post/);
  assert.match(
    globalThis.TownGuide.content("newspaper", T),
    /<h3>The Evermere Post<\/h3><p>Open the Evermere Post /,
  );
  // Unread and breaking headlines change the labels, never the name.
  const page = openPage(),
    labels = (kind, read) => {
      page.run(
        "s.news[0].kind=" +
          JSON.stringify(kind) +
          ";readStory=" +
          (read ? "JSON.stringify([s.news[0].day,s.news[0].id,s.news[0].title])" : '"older"') +
          ";updatePostLink(false)",
      );
      return [page.elem("postLabel").textContent, page.elem("dockPost").textContent];
    };
  assert.deepEqual(labels("Town news", true), ["Evermere Post", "The Post"]);
  assert.deepEqual(labels("Town news", false), ["Evermere Post", "The Post · New"]);
  assert.deepEqual(labels("Milestones", false), [
    "Breaking news · Evermere Post",
    "The Post · New",
  ]);
});
