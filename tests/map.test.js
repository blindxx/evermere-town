const test = require("node:test"),
  assert = require("node:assert/strict");
const { openPage } = require("./support/page");
require("../public/engine");
require("../public/motion");

// Every color, word and ellipse painted while something runs. The fake browser
// gives the map and its scenery the same context, so both can be watched.
function watch(page) {
  const ctx = page.run("ctx");
  let seen;
  ctx.stroke = () => seen.push(String(ctx.strokeStyle));
  ctx.fill = ctx.fillRect = () => seen.push(String(ctx.fillStyle));
  ctx.fillText = (words) => seen.push(words);
  ctx.ellipse = (...shape) => seen.push(shape.join());
  return (run) => {
    seen = [];
    run();
    return seen;
  };
}
// Every call and setting, in order, for an exact comparison of two pictures.
function recorder() {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args) => {
          calls.push([name, ...args]);
          return { width: 50, addColorStop() {} };
        },
      set: (_, name, value) => calls.push([name, value]) > 0,
    },
  );
  return { ctx, calls };
}
function freeze(value) {
  if (value && typeof value === "object") Object.values(Object.freeze(value)).forEach(freeze);
  return value;
}

test("drawing changes nothing it is given, and the same frame always looks the same", () => {
  const page = openPage();
  page.run('action("stageEncounter",{kind:"dispute",first:0,second:3,loc:"garden"})');
  const kept = [];
  // Neighbors walking there, then standing together.
  for (let i = 0; i < 600 && kept.length < 2; i++) {
    page.draw();
    const state = JSON.parse(page.run("JSON.stringify({town:s,positions,residents:displayPos})"));
    const met = state.positions.some((p) => p.meeting && !p.moving);
    if (!met && kept.length) continue;
    // Give the neighbors who are not meeting something to hold.
    for (const [i, activity] of [
      [1, "casting a line"],
      [2, "watering seedlings"],
      [4, "holding a candle"],
    ]) {
      state.town.people[i].activity = activity;
      Object.assign(state.positions[i], { moving: false, arrived: true, meeting: null });
    }
    kept.push(state);
  }
  assert.equal(kept.length, 2);
  page.Math.random = () => assert.fail("The map must not use the town's random numbers");
  page.run("performance").now = () => assert.fail("The map is told the time");
  const { create } = page.run("TownMap");
  const { ctx, calls } = recorder(),
    draw = create(ctx);
  const look = (view) => {
    calls.length = 0;
    draw(view);
    return [...calls];
  };
  const pictures = new Set();
  for (const { town, positions, residents } of kept)
    for (const weather of ["Clear", "Rain", "Mist"])
      for (const darkness of [0, 0.32])
        for (const reduced of [false, true]) {
          const view = freeze({
            town: { ...town, weather },
            positions,
            residents,
            selected: 2,
            hover: 4,
            thoughts: [
              { i: 1, kind: "thinking" },
              { i: 4, kind: "proud" },
            ],
            ring: { person: 2, age: 0.3 },
            time: 12345,
            darkness,
            reduced,
            small: false,
            compass: true,
            routes: true,
          });
          const first = look(view);
          // The scenery comes first on every frame, and only once.
          assert.deepEqual([first[0][0], first[0].slice(2)], ["drawImage", [0, 0]]);
          assert.equal(first.filter(([name]) => name === "drawImage").length, 1);
          look({ ...view, time: 99999, selected: 5, hover: -1, ring: null, compass: false });
          assert.deepEqual(look(view), first);
          pictures.add(JSON.stringify(first));
        }
  assert.equal(pictures.size, 24, "Each of these frames looks different");
});
// One neighbor alone on the map, doing this, with a way to change the frame.
function alone() {
  const page = openPage(),
    { LOC, PEOPLE } = page.run("Town"),
    { ctx, calls } = recorder(),
    draw = page.run("TownMap").create(ctx);
  return (i, activity, { position = {}, loc = "square", ...view } = {}) => {
    const people = PEOPLE.map(() => ({ loc, activity })),
      // The same spot whatever they do, so that only what they hold differs.
      positions = page.run("TownMotion").create(
        people.map(({ loc }) => ({ loc })),
        LOC,
      );
    Object.assign(positions[i], position);
    calls.length = 0;
    draw({
      town: { ...page.town(), people },
      positions,
      residents: [{ x: 500, y: 300, i }],
      selected: -1,
      hover: -1,
      thoughts: [],
      ring: null,
      time: 1300,
      darkness: 0,
      reduced: false,
      small: false,
      compass: false,
      routes: false,
      ...view,
    });
    return [...calls];
  };
}
// The colors set from one frame to the next, where they differ.
const colors = (calls) =>
  calls.filter(([name]) => /^(fill|stroke)Style$/.test(name)).map(([, color]) => color);
test("gear follows the activity, whoever does it, and never shows on the way", () => {
  const { ACTIVITIES } = globalThis.Town,
    gear = openPage().run("TownMap").GEAR,
    look = alone();
  // A new activity needs something to hold, or a place here among those that need nothing.
  const nothing = [
    "sleeping at home",
    "napping at home",
    "resting at home",
    "taking a walk in the moonlight",
    "strolling around",
    "watching the fountain",
    "listening to conversation",
    "enjoying the water",
    "admiring flowers",
    "enjoying the fresh air",
    "starting the day",
    "looking for a friend",
    "taking some space",
    "out for a visit",
    "gathering in the square",
  ];
  assert.deepEqual([...Object.keys(gear), ...nothing].sort(), Object.keys(ACTIVITIES).sort());
  const pictures = new Map();
  for (const activity of [
    ...Object.keys(ACTIVITIES),
    "joining Tea at Three",
    "exploring",
    "constructor",
  ])
    for (const i of [0, 1, 3]) {
      const plain = colors(look(i, "")),
        seen = colors(look(i, activity)),
        extra = seen.length - plain.length,
        label = i + " " + activity;
      assert.equal(extra > 0, Object.hasOwn(gear, activity), label);
      if (!extra) assert.deepEqual(seen, plain, label);
      // What is added is the same for everyone.
      const from = plain.findIndex((color, n) => color !== seen[n]),
        start = from < 0 ? plain.length : from,
        held = seen.slice(start, start + extra).join();
      if (pictures.has(activity)) assert.equal(held, pictures.get(activity), label);
      pictures.set(activity, held);
      const meeting = { side: 1, offset: 0, kind: "chat" };
      for (const position of [{ moving: true }, { arrived: false }, { meeting }])
        assert.deepEqual(look(i, activity, { position }), look(i, "", { position }), label);
    }
  // Otto at the river has Finn's line, and Finn at the same river only looks through a glass.
  const line = "#e0684f";
  assert(pictures.get("casting a line").includes(line));
  assert(!pictures.get("watching kingfishers").includes(line));
});
// The shapes drawn in a color, wherever the drawing had moved to by then.
function shapes(calls, wanted) {
  const found = [],
    kept = [];
  let at = { x: 0, y: 0, k: 1 },
    shape;
  for (const [name, ...args] of calls) {
    if (name === "save") kept.push({ ...at });
    else if (name === "restore") at = kept.pop();
    else if (name === "translate") {
      at.x += args[0] * at.k;
      at.y += args[1];
    } else if (name === "scale") at.k *= args[0];
    else if (name === "ellipse") {
      const [x, y, w, h] = args;
      shape = { x: at.x + x * at.k, y: at.y + y, w, h };
    } else if (name === "roundRect") {
      const [x, y, w, h] = args;
      shape = { x: at.x + x + w / 2, y: at.y + y + h / 2, w: w / 2, h: h / 2 };
    } else if (/^(fill|stroke)Style$/.test(name) && args[0] === wanted) found.push(shape);
  }
  return found;
}
test("a skipped stone lands on the water, never on the dock or the boat", () => {
  const look = alone(),
    { bank, dock: pier } = globalThis.TownMotion.PLACES.river,
    spots = [...bank, ...pier].flat().filter((spot) => spot.length === 3),
    counts = [];
  for (const spot of spots) {
    const [x, y] = spot,
      landed = new Set();
    for (let time = 0; time < 1430; time += 10) {
      const calls = look(0, "skipping stones", {
        loc: "river",
        position: { x, y, spot },
        residents: [{ x, y, i: 0 }],
        time,
      });
      const [[dock], [boat]] = ["#a2875e", "#916846"].map((color) => shapes(calls, color));
      for (const ring of shapes(calls, "#f3fbf6cc")) {
        landed.add(ring.x);
        for (const other of [dock, boat])
          assert(
            Math.abs(ring.x - other.x) > ring.w + other.w ||
              Math.abs(ring.y - other.y) > ring.h + other.h,
            [x, y] + ": " + JSON.stringify(ring),
          );
        assert(ring.y - ring.h > 536 && ring.y + ring.h < 597, "on the sand");
      }
    }
    counts.push(landed.size);
  }
  // From the end of the dock no open water is in reach, so nothing is shown landing.
  assert.deepEqual(counts, [3, 3, 3, 3, 3, 0]);
});
test("the river's moving highlights pass under the dock and the boat", () => {
  const order = colors(alone()(0, ""));
  const water = order.lastIndexOf("#e3f5e57c");
  assert(water > 0);
  for (const color of ["#a2875e", "#916846", "#d9bd8e"])
    assert(order.indexOf(color, water) > water, color);
});
test("a small bubble shows beside the neighbor it belongs to, larger on a small map", () => {
  const look = alone(),
    plain = look(2, "");
  const bubble = (kind, more) => look(2, "", { thoughts: [{ i: 2, kind }], ...more });
  // Each has its own picture, and none is empty.
  const pictures = ["thinking", "glad", "proud", "upset", "empty"].map((kind) =>
    JSON.stringify(bubble(kind)),
  );
  assert.equal(new Set([...pictures, JSON.stringify(plain)]).size, 6);
  assert.deepEqual(look(2, "", { thoughts: [{ i: 3, kind: "glad" }] }), plain);
  const size = (more) => bubble("glad", more).find(([name]) => name === "scale")[1];
  assert(size({ small: true }) > size({ small: false }));
  const told = (options) => {
    const page = openPage(options),
      scales = [];
    page.run("ctx").scale = (size) => scales.push(size);
    page.run('cues.thoughts=()=>[{i:0,kind:"glad",cause:"favorite"}]');
    page.draw();
    return scales;
  };
  const [large, phone] = [told({}), told({ mobile: true })];
  assert(large.includes(size({ small: false })) && !large.includes(size({ small: true })));
  assert(phone.includes(size({ small: true })));
  assert.deepEqual(
    Object.values(globalThis.TownMotion.FELT).filter((k) => !/^(glad|proud|upset)$/.test(k)),
    [],
  );
});
test("no spot is in front of the sign of a place", () => {
  const { LOC } = globalThis.Town,
    { PLACES } = globalThis.TownMotion,
    page = openPage(),
    signs = [];
  const names = Object.keys(PLACES).map((loc) => LOC[loc].name);
  page.run("ctx").fillText = (...sign) => names.includes(sign[0]) && signs.push(sign);
  page.run("TownMap.create(ctx)");
  assert.equal(signs.length, names.length);
  for (const [loc, groups] of Object.entries(PLACES))
    for (const [x, feet, face] of Object.values(groups).flat(2)) {
      if (face === undefined) continue;
      for (const [words, middle, line] of signs) {
        const beside = Math.abs(x - middle) >= 12 + words.length * 3.8,
          above = feet <= line - 11,
          below = feet - 38 >= line + 7;
        assert(beside || above || below, loc + ": " + [x, feet] + " hides " + words);
      }
    }
});
test("the scenery is painted once, and the same way each time", () => {
  const page = openPage(),
    painted = watch(page);
  const again = () => painted(() => page.run("TownMap.create(ctx)"));
  const first = again();
  assert(first.includes("Crumb & Clover") && first.length > 1000);
  assert.deepEqual(again(), first);
  assert(!painted(() => page.draw()).includes("Crumb & Clover"));
});
test("each frame shows what the page knows: weather, night, names, taps, compass and routes", () => {
  const page = openPage(),
    map = page.elem("map").listeners,
    painted = watch(page);
  const frame = () => painted(() => page.draw());
  const shows = (what) => frame().includes(what);
  const names = () => {
    const seen = frame();
    return [...page.run("PEOPLE.map(p=>p.name)")].filter((name) => seen.includes(name));
  };
  const at = (id) => page.run("(({x,y})=>({clientX:x,clientY:y-17}))(positions[" + id + "])");
  // Reduced motion changes the light at once instead of over several frames.
  page.run('action("pause",{paused:true});reducedMotion.matches=true');
  const butterfly = "#f3d18b";
  for (const [hour, night] of [
    [12, false],
    [22, true],
  ]) {
    page.run('action("time",{hour:' + hour + '});action("weather",{weather:"Clear"})');
    assert.deepEqual([shows("#f9d889"), shows(butterfly)], [night, !night], "Hour " + hour);
  }
  page.run('action("time",{hour:12})');
  for (const [weather, rain, mist] of [
    ["Rain", true, false],
    ["Mist", false, true],
    ["Clear", false, false],
  ]) {
    page.run("action('weather',{weather:'" + weather + "'})");
    assert.deepEqual(
      [shows("#f0f6e780"), shows("#e8eee42e"), shows(butterfly)],
      [rain, mist, !rain],
      weather,
    );
  }
  ["river", "inn", "garden", "workshop", "library", "bakery"].forEach((loc, person) =>
    page.run("action('move',{person:" + person + ",loc:'" + loc + "'})"),
  );

  // Whoever stands further down the map is drawn in front.
  const coats = [...page.run("PEOPLE.map(p=>p.color)")],
    heights = [...page.run("positions.map(p=>p.y)")];
  assert.deepEqual(
    [...new Set(frame().filter((color) => coats.includes(color)))],
    coats.toSorted((a, b) => heights[coats.indexOf(a)] - heights[coats.indexOf(b)]),
  );

  page.run("selectResident(3)");
  assert.deepEqual(names(), ["Otto"]);
  map.pointermove({ pointerType: "mouse", ...at(1) });
  assert.deepEqual(names(), ["Finn", "Otto"]);
  map.pointerleave();
  assert.deepEqual(names(), ["Otto"]);

  // The golden ring follows a tap and is over after a second.
  const ring = "#e0a01d";
  assert.equal(shows(ring), false);
  map.pointerdown({ pointerType: "touch" });
  map.click(at(4));
  assert.deepEqual(names(), ["Bea"]);
  // Reduced motion and a pause hold it and the rest of the map still.
  const before = frame();
  page.run("ring.start-=900");
  assert.equal(shows(ring), true);
  assert.deepEqual(frame(), before);
  page.run("reducedMotion.matches=false");
  const late = frame();
  page.run("ring.start+=500");
  assert.notDeepEqual(frame(), late);
  page.run("ring.start-=600");
  assert.equal(shows(ring), false);
  assert.equal(page.run("ring"), null);
  assert.deepEqual(frame(), frame());
  page.run('action("pause",{paused:false})');
  assert.notDeepEqual(frame(), frame());

  // The compass belongs to the full map, and routes to the sandbox tools.
  assert.equal(shows("N"), true);
  page.run("docked=true");
  assert.equal(shows("N"), false);
  const phone = openPage({ mobile: true }),
    onPhone = watch(phone);
  for (const view of ["town", "residents", "events", "news"]) {
    phone.run('setMobileView("' + view + '")');
    assert.equal(onPhone(() => phone.draw()).includes("N"), view === "town", view);
  }
  const route = "#745a9c75";
  assert.equal(shows(route), false);
  page.elem("devRoutes").checked = true;
  assert.equal(shows(route), true);
  page.run("toolsHidden=true");
  assert.equal(shows(route), false);
});
