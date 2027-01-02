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
            outlined: ["inn"],
            thoughts: [
              { i: 1, kind: "thinking" },
              { i: 4, kind: "proud" },
            ],
            ring: { person: 2, age: 0.3 },
            time: 12345,
            darkness,
            reduced,
            small: false,
            full: true,
            routes: true,
          });
          const first = look(view);
          // The scenery comes first on every frame, and only once.
          assert.deepEqual([first[0][0], first[0].slice(2)], ["drawImage", [0, 0]]);
          assert.equal(first.filter(([name]) => name === "drawImage").length, 1);
          look({ ...view, time: 99999, selected: 5, hover: -1, ring: null, full: false });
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
  return (i, activity, { position = {}, loc = "square", umbrella = false, ...view } = {}) => {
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
      residents: [{ x: 500, y: 300, i, umbrella }],
      selected: -1,
      hover: -1,
      outlined: [],
      thoughts: [],
      ring: null,
      time: 1300,
      darkness: 0,
      reduced: false,
      small: false,
      full: false,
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
  const { ACTIVITIES, TRADITIONS } = globalThis.Town,
    gear = openPage().run("TownMap").GEAR,
    look = alone(),
    gatherings = Object.values(TRADITIONS).map((name) => "joining " + name);
  // A new activity or tradition needs something to hold, or a place here among those that
  // need nothing.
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
    "listening to the crickets",
    "starting the day",
    "looking for a friend",
    "taking some space",
    "out for a visit",
    "gathering in the square",
    "sharing a dry corner",
    "joining Fountain wishes",
  ];
  assert.deepEqual(
    [...Object.keys(gear), ...nothing].sort(),
    [...Object.keys(ACTIVITIES), ...gatherings].sort(),
  );
  const pictures = new Map();
  for (const activity of [
    ...Object.keys(ACTIVITIES),
    ...gatherings,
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
  // Tea is tea, alone or together.
  assert.equal(pictures.get("joining Teatime tales"), pictures.get("drinking tea"));
});
test("an umbrella shows walking, standing and talking, and leaves one hand for gear", () => {
  const { PEOPLE } = globalThis.Town,
    look = alone();
  const added = (i, activity, position, umbrella) => {
    const plain = look(i, activity, { position }),
      calls = look(i, activity, { position, umbrella });
    const own = (calls) => colors(calls).filter((color) => color === PEOPLE[i].color).length;
    return own(calls) - own(plain);
  };
  const meeting = { side: 1, offset: 0, kind: "moment" };
  for (const i of PEOPLE.keys())
    for (const position of [{}, { moving: true, arrived: false }, { meeting }])
      for (const umbrella of ["own", "shared"])
        assert.equal(added(i, "", position, umbrella), 1, PEOPLE[i].name + " " + umbrella);
  // Otto reads with a lantern in the other hand, until that hand holds an umbrella.
  const lantern = "#ffdf84",
    reads = (umbrella) => colors(look(3, "reading by lamplight", { umbrella })).includes(lantern);
  assert(reads(false));
  assert(!reads("own"));
  // Away from the other neighbor, so the two stay apart, or over both when it is shared.
  const side = (umbrella) => {
    const calls = look(0, "", { position: { meeting }, umbrella }),
      canopy = calls.findIndex(([name, x, y]) => name === "moveTo" && x === -10 && y === -39);
    return Math.sign(calls.slice(0, canopy).findLast(([name]) => name === "scale")[1]);
  };
  assert.deepEqual([side("own"), side("shared")], [1, -1]);
  // A name shows above an umbrella, except in an encounter, whose bubble is up there.
  const name = (view) => {
    const calls = look(0, "", { selected: 0, ...view });
    return 300 - calls.find(([name, words]) => name === "fillText" && words === "Mara")[3];
  };
  assert(name({}) < 56 && name({ position: { meeting } }) < 56);
  assert(name({ umbrella: "own" }) > 62);
  for (const umbrella of ["own", "shared"])
    assert(name({ umbrella, position: { meeting } }) < 56, "In an encounter: " + umbrella);
  // A thought shows beside an umbrella, not behind it.
  const aside = (umbrella) => {
    const calls = look(0, "", { umbrella, thoughts: [{ i: 0, kind: "glad" }] });
    return Math.abs(calls.findLast(([name, , y]) => name === "translate" && y > 200)[1] - 500);
  };
  assert(aside(false) < 23 && aside("own") > 23);
});
test("names and thoughts show in front of everyone, umbrellas included", () => {
  const { PEOPLE } = globalThis.Town,
    calls = indoors([], {
      selected: 0,
      thoughts: [{ i: 0, kind: "proud" }],
      residents: PEOPLE.map((_, i) => ({ x: 480 + i * 20, y: 300 + i, i, umbrella: "own" })),
    });
  const order = (found) => calls.findLastIndex(found),
    figures = order(([name, color]) => name === "fillStyle" && color === PEOPLE[5].color);
  assert(figures > 0);
  assert(order(([name, words]) => name === "fillText" && words === "Mara") > figures);
  assert(order(([name, x]) => name === "scale" && x === 1) > figures);
});
test("the tip and a tap allow for the size of an umbrella", () => {
  const page = openPage(),
    map = page.elem("map").listeners,
    box = page.elem("mapTip");
  Object.assign(box, { offsetWidth: 120, offsetHeight: 40 });
  // No phone navigation, so the whole map is free.
  page.elem(".mobile-nav").getBoundingClientRect = () => ({ top: 0, height: 0 });
  page.run(
    "action('pause',{paused:true});" +
      "s.people.forEach((a,i)=>Object.assign(a,{loc:i?'inn':'river',activity:'strolling around'}));" +
      "positions=TownMotion.create(s.people,LOC)",
  );
  const { x, y } = JSON.parse(page.run("JSON.stringify(positions[0])"));
  const tap = (carried, aside) => {
    page.run("Town.hasUmbrella=()=>" + carried + ";hideTip()");
    page.draw();
    map.pointerdown({ pointerType: "touch" });
    map.click({ clientX: x + aside, clientY: y - 50 });
    return page.run("tip?.person");
  };
  for (const aside of [-20, 0, 20]) {
    assert.equal(tap(false, aside), undefined, "Open ground above their head");
    assert.equal(tap(true, aside), 0);
  }
  const bottom = (carried) => {
    page.run("Town.hasUmbrella=()=>" + carried + ";showTip({person:0,pinned:true})");
    page.draw();
    return Number(box.style.transform.match(/,(-?\d+)px/)[1]) + 40;
  };
  assert(bottom(false) < y - 59, "Above the name");
  assert(bottom(true) < y - 76, "Above the name over an umbrella");
});
test("a tap picks a neighbor who is walking, where they are drawn at that moment", () => {
  const page = openPage(),
    map = page.elem("map").listeners;
  page.elem(".mobile-nav").getBoundingClientRect = () => ({ top: 0, height: 0 });
  page.run(
    "s.people.forEach((a)=>Object.assign(a,{loc:'inn',activity:'strolling around'}));" +
      "positions=TownMotion.create(s.people,LOC);" +
      "Object.assign(s.people[1],{loc:'river'})",
  );
  const places = new Set();
  for (let n = 0; n < 200; n++) {
    page.draw();
    const finn = JSON.parse(page.run("JSON.stringify({...positions[1],drawn:displayPos})"));
    if (n < 100 || n % 20 || !finn.moving) continue;
    const { x, y } = finn.drawn.find((p) => p.i === 1);
    page.run("hideTip();selected=0");
    map.pointerdown({ pointerType: "touch" });
    map.click({ clientX: x, clientY: y - 17 });
    assert.deepEqual([page.run("tip?.person"), page.run("selected")], [1, 1]);
    places.add(x + "," + y);
  }
  assert(places.size > 2, "Finn kept walking");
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
test("a paper boat floats on the water from the bank, and stays in hand on the dock", () => {
  const look = alone(),
    { bank, dock: pier } = globalThis.TownMotion.PLACES.river,
    hull = "#8b979c",
    ring = "#f3fbf6cc";
  const at = ([x, y, side], time) =>
    look(0, "floating a paper boat", {
      loc: "river",
      position: { x, y, spot: [x, y, side] },
      residents: [{ x, y, i: 0 }],
      time,
    });
  for (const group of [bank, pier])
    for (const spot of group.flat().filter((p) => p.length === 3))
      for (let time = 0; time < 9000; time += 90) {
        const calls = at(spot, time),
          [around, ...more] = shapes(calls, ring);
        assert(shapes(calls, hull).length, "There is a boat");
        assert.equal(more.length, 0);
        assert.equal(!!around, group === bank, "On the water at " + spot);
        if (!around) continue;
        for (const other of ["#a2875e", "#916846"].map((color) => shapes(calls, color)[0]))
          assert(
            Math.abs(around.x - other.x) > around.w + other.w ||
              Math.abs(around.y - other.y) > around.h + other.h,
            spot + ": against the dock or the boat",
          );
        assert(around.y - around.h > 536 && around.y + around.h < 597, "on the sand");
      }
});
test("a coin lands in the fountain from every side, and the birds stay off the water", () => {
  const look = alone(),
    { PLACES, FOUNTAIN } = globalThis.TownMotion,
    inWater = ({ x, y }) =>
      ((x - FOUNTAIN.x) / FOUNTAIN.width) ** 2 + ((y - FOUNTAIN.y) / FOUNTAIN.height) ** 2 < 1;
  const at = (activity, [x, y, side], time) =>
    look(0, activity, {
      loc: "square",
      position: { x, y, spot: [x, y, side] },
      residents: [{ x, y, i: 0 }],
      time,
    });
  const spots = (group) => PLACES.square[group].flat().filter((p) => p.length === 3);
  assert.equal(spots("fountain").length, 6);
  for (const spot of spots("fountain")) {
    const coin = (time) => shapes(at("tossing a coin in the fountain", spot, time), "#f0c648")[0];
    // One toss takes 1/0.0006 ms. This is its last moment, and then a new coin in hand.
    assert(inWater(coin(1660)), spot + ": " + JSON.stringify(coin(1660)));
    assert(Math.abs(coin(1700).x - spot[0]) < 13 && coin(1700).y < spot[1], "In hand at " + spot);
  }
  for (const spot of spots("lanes"))
    for (let time = 0; time < 4000; time += 100) {
      const birds = shapes(at("feeding crumbs to the birds", spot, time), "#94775d");
      assert.equal(birds.length, 2);
      for (const bird of birds) assert(!inWater(bird), spot + ": " + JSON.stringify(bird));
    }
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
// Two neighbors at one place, and the picture of it.
function indoors(people, { event, walking = {}, ...view } = {}) {
  const page = openPage(),
    { LOC, PEOPLE } = page.run("Town"),
    { ctx, calls } = recorder(),
    draw = page.run("TownMap").create(ctx);
  const everyone = PEOPLE.map((_, i) => people[i] || { loc: "square", activity: "drinking tea" }),
    positions = page.run("TownMotion").create(everyone, LOC);
  // Someone on their way, where the test wants them.
  for (const [i, at] of Object.entries(walking))
    Object.assign(positions[i], { inside: false, arrived: false, moving: true, ...at });
  calls.length = 0;
  draw({
    town: { ...page.town(), people: everyone, event: event ? { id: event } : null },
    positions,
    residents: positions.flatMap(({ x, y, inside }, i) => (inside ? [] : [{ x, y, i }])),
    selected: -1,
    hover: -1,
    outlined: [],
    thoughts: [],
    ring: null,
    time: 1300,
    darkness: 0,
    reduced: false,
    small: false,
    full: true,
    routes: false,
    ...view,
  });
  return [...calls];
}
test("a door stands open while someone awake is inside, and closes for sleep", () => {
  const leaf = "#57402e",
    open = (people) => shapes(indoors(people), leaf).length;
  assert.equal(open([]), 0);
  assert.equal(open([{ loc: "home0", activity: "sleeping at home" }]), 0);
  assert.equal(open([{ loc: "bakery", activity: "taking a lunch break" }]), 0);
  assert.equal(open([{ loc: "bakery", activity: "kneading dough" }]), 1);
  assert.equal(
    open([
      { loc: "bakery", activity: "kneading dough" },
      { loc: "home1", activity: "resting at home" },
    ]),
    2,
  );
  // It also opens for someone stepping through, who fades on the way, but not for a passer-by.
  const [x, y] = globalThis.TownMotion.DOORS.home1;
  const step = (away) => {
    const calls = indoors([{ loc: "home1", activity: "sleeping at home" }], {
      walking: { 0: { x, y: y + away } },
    });
    const coat = calls.findIndex(
      ([name, color]) => name === "fillStyle" && color === globalThis.Town.PEOPLE[0].color,
    );
    const alpha = calls.slice(0, coat).findLast(([name]) => name === "globalAlpha")[1];
    return [shapes(calls, leaf).length, Math.round(alpha * 10)];
  };
  assert.deepEqual(step(0), [1, 2]);
  assert.deepEqual(step(4), [1, 6]);
  assert.deepEqual(step(13), [0, 10]);
});
test("windows shine where someone is awake, or show candles there when the town loses power", () => {
  const { BUILDINGS } = globalThis.TownMotion;
  // How strongly the windows of each building are lit, both the same.
  const light = (people, view) => {
    const lit = {};
    let alpha = 1;
    for (const [name, ...args] of indoors(people, { darkness: 0.32, ...view })) {
      if (name === "globalAlpha") alpha = args[0];
      if (name !== "ellipse") continue;
      for (const [loc, { x, y, size }] of Object.entries(BUILDINGS))
        for (const side of [-25, 28])
          if (
            Math.abs(args[0] - (x + side * size)) < 0.01 &&
            Math.abs(args[1] - (y - 15 * size)) < 0.01
          ) {
            assert([undefined, alpha].includes(lit[loc]), loc);
            lit[loc] = alpha;
          }
    }
    return lit;
  };
  const shining = (people, view) =>
    Object.entries(light(people, view)).flatMap(([loc, alpha]) => (alpha > 0.5 ? [loc] : []));
  assert.deepEqual(Object.keys(light([])).sort(), Object.keys(BUILDINGS).sort());
  assert(Object.values(light([])).every((alpha) => alpha > 0.1 && alpha < 0.4));
  const people = [
    { loc: "workshop", activity: "tinkering by lamplight" },
    { loc: "inn", activity: "drinking tea" },
    { loc: "home2", activity: "sleeping at home" },
  ];
  assert.deepEqual(shining(people).sort(), ["inn", "workshop"]);
  // The buildings with a dark pane, and those with a flame, in both windows.
  const outage = (view) => {
    const calls = indoors(people, { darkness: 0.32, event: "power", ...view });
    return ["#2b3338", "#ff9d2e"].map((color) => {
      const drawn = shapes(calls, color),
        found = Object.entries(BUILDINGS).flatMap(([loc, { x, y, size }]) =>
          [-25, 28].every((side) =>
            drawn.some(
              (one) =>
                Math.abs(one.x - (x + side * size)) < 1 && Math.abs(one.y - (y - 15 * size)) < 3,
            ),
          )
            ? [loc]
            : [],
        );
      assert.equal(drawn.length, 2 * found.length);
      return found.sort();
    });
  };
  const all = Object.keys(BUILDINGS).sort();
  for (const event of [null, "fireflies"]) assert.deepEqual(outage({ event }), [[], []]);
  // Nobody lights a candle in their sleep.
  assert.deepEqual(outage(), [all, ["inn", "workshop"]]);
  assert.deepEqual(outage({ darkness: 0 }), [all, ["inn", "workshop"]], "Even at noon");
  const electric = (event) => shapes(indoors(people, { darkness: 0.32, event }), "#f9d889").length;
  assert.deepEqual([electric(null), electric("power")], [2 * all.length, 0]);
  // The flame moves, unless someone asked for less motion.
  const flame = (view) =>
    JSON.stringify(shapes(indoors(people, { darkness: 0.32, event: "power", ...view }), "#ff9d2e"));
  assert.notEqual(flame({ time: 1300 }), flame({ time: 1500 }));
  assert.equal(flame({ time: 1300, reduced: true }), flame({ time: 1500, reduced: true }));
  // An open door lets the light out.
  const glow = (people) => shapes(indoors(people, { darkness: 0.32 }), "#f9d88970").length;
  assert.deepEqual([glow(people), glow([people[1]])], [1, 0]);
  // Someone awake at home has candles too, and a place everyone left goes dark.
  people[1].loc = "square";
  people[2].activity = "resting at home";
  assert.deepEqual(outage(), [all, ["home2", "workshop"]]);
});
test("someone inside is not drawn, but their name, feeling and sleep show over the roof", () => {
  const coat = globalThis.Town.PEOPLE[0].color,
    words = (calls) => calls.filter(([name]) => name === "fillText").map(([, text]) => text);
  const home = [{ loc: "home0", activity: "sleeping at home" }];
  const plain = indoors(home),
    shown = indoors(home, { selected: 0, thoughts: [{ i: 0, kind: "asleep" }] });
  assert(!colors(plain).includes(coat));
  assert(!colors(shown).includes(coat));
  assert(!words(plain).includes("Mara"));
  assert.deepEqual(
    ["Mara", "💤"].filter((text) => words(shown).includes(text)),
    ["Mara", "💤"],
  );
  // The cottage of a followed neighbor is pointed out, like a chosen building.
  const edge = "#fff5bc",
    edges = (calls) => colors(calls).filter((color) => color === edge).length;
  assert.equal(edges(plain), 0);
  assert.equal(edges(shown), 1);
  assert.equal(edges(indoors(home, { selected: 0, outlined: ["home0", "inn"] })), 2);
  for (const [kind, face] of [
    ["napping", "😴"],
    ["tired", "🥱"],
  ])
    assert(words(indoors(home, { thoughts: [{ i: 0, kind }] })).includes(face));
  // Two at work under one roof each have a bubble of their own, side by side.
  const at = (activity) => ({ loc: "workshop", activity });
  for (const small of [false, true]) {
    const origins = indoors([at("sketching blueprints"), at("sorting brass gears")], {
      small,
      thoughts: [
        { i: 0, kind: "proud" },
        { i: 1, kind: "glad" },
      ],
    })
      .filter(([name], n, all) => name === "translate" && all[n + 1][0] === "scale")
      .slice(-2)
      .map(([, x]) => x);
    // Each is about 21 wide.
    assert(origins[1] - origins[0] >= 21 * (small ? 1.7 : 1), origins.join());
  }
});
test("the full map names each cottage, and the mini map does not", () => {
  const names = globalThis.Town.PEOPLE.map((p) => p.name + "'s"),
    seen = (view) =>
      indoors([], view)
        .filter(([name, text]) => name === "fillText" && names.includes(text))
        .map(([, text]) => text);
  assert.deepEqual(seen().sort(), names.sort());
  assert.deepEqual(seen({ full: false }), []);
});
test("a tap picks a drawn neighbor, then the building, then whoever is near", () => {
  const page = openPage(),
    map = page.elem("map").listeners;
  page.run('action("pause",{paused:true})');
  const put = (i, loc, activity) =>
    page.run("Object.assign(s.people[" + i + "]," + JSON.stringify({ loc, activity }) + ")");
  for (let i = 0; i < 6; i++) put(i, "square", "drinking tea");
  put(0, "bakery", "kneading dough");
  put(1, "bakery", "taking a lunch break");
  page.run("positions=TownMotion.create(s.people,LOC)");
  page.draw();
  const { x, y } = JSON.parse(page.run("JSON.stringify(positions[1])")),
    tap = (x, y) => {
      map.pointerdown({ pointerType: "touch" });
      map.click({ clientX: x, clientY: y });
      page.draw();
      return JSON.parse(page.run("JSON.stringify(tip)"));
    };
  const selected = () => page.run("selected"),
    list = () => page.elem("tipPeople").innerHTML.replace(/<[^>]*>/g, "|");
  // Finn stands in front of the bakery. A tap on Finn is for Finn.
  assert.deepEqual(tap(x, y - 15), { person: 1, pinned: true });
  assert.equal(selected(), 1);
  // Right behind the door Mara is at work, but a tap there is for the bakery.
  page.run("selected=5");
  assert.deepEqual(tap(...page.run("TownMotion.DOORS.bakery")), { place: "bakery", pinned: true });
  assert.equal(selected(), 5, "Looking inside follows nobody");
  assert.match(list(), /\|Inside\|.*Mara.*Kneading dough.*Out front.*Finn.*Taking a lunch break/);
  assert.equal(page.elem("tipName").textContent, "Crumb & Clover");
  // The wall beside Finn is still the bakery, although Finn is within reach.
  tap(330, 470);
  assert.deepEqual(tap(x + 14, y - 30), { place: "bakery", pinned: true });
  // The same tap again puts it away.
  assert.equal(tap(...page.run("TownMotion.DOORS.bakery")), null);
  // Near someone on open ground is still good enough, and nothing is nothing.
  assert.deepEqual(tap(x, y + 10), { person: 1, pinned: true });
  assert.equal(tap(330, 470), null);
  // An empty cottage says so.
  const { x: homeX, y: homeY } = page.run("TownMotion.BUILDINGS.home2");
  assert.deepEqual(tap(homeX, homeY - 20), { place: "home2", pinned: true });
  assert.match(list(), /Nobody is here right now/);
  // Choosing a name from a list follows them, and the tip stays at their building.
  tap(...page.run("TownMotion.DOORS.bakery"));
  page.elem("tipPeople").onclick({
    detail: 1,
    target: { closest: () => ({ dataset: { neighbor: "0" } }) },
  });
  page.draw();
  assert.deepEqual([selected(), page.run("tip.person")], [0, 0]);
  assert.equal(page.elem("tipActivity").textContent, "Kneading dough");
  assert.equal(page.elem("tipPeople").hidden, true);
});
test("a building's tip says what is behind a feeling, and goes with the mouse", () => {
  const page = openPage(),
    map = page.elem("map").listeners;
  page.run(
    "s.people.forEach((a,i)=>Object.assign(a,i?{loc:'square',activity:'drinking tea'}:" +
      "{loc:'bakery',activity:'kneading dough'}));positions=TownMotion.create(s.people,LOC);" +
      "cues.thoughts=()=>[{i:0,kind:'proud',cause:'achievement'}];selected=3",
  );
  page.draw();
  const { x, y } = page.run("TownMotion.BUILDINGS.bakery"),
    mouse = (clientX, clientY) => {
      map.pointermove({ pointerType: "mouse", clientX, clientY });
      page.draw();
    },
    people = page.elem("tipPeople"),
    hidden = () => page.elem("mapTip").hidden;
  const painted = watch(page),
    edges = () => painted(() => page.draw()).filter((color) => color === "#fff5bc").length;
  // The ring under Otto, who is being followed, has that color too.
  const before = edges();
  mouse(x, y - 30);
  assert.match(people.innerHTML, /<b>Mara<\/b> · Kneading dough, proud of/);
  assert.match(people.innerHTML, /role="group" aria-label="Inside"/);
  assert.equal(people.inert, true, "Only a pinned list can be chosen from");
  assert.equal(page.elem("map").style.cursor, "pointer");
  assert.equal(edges(), before + 1);
  mouse(330, 470);
  assert.deepEqual([hidden(), edges()], [true, before]);
  // Pinned, it stays when the mouse leaves, and its names can be chosen.
  map.pointerdown({ pointerType: "mouse" });
  map.click({ clientX: x, clientY: y - 30 });
  mouse(330, 470);
  assert.deepEqual([hidden(), people.inert], [false, false]);
  // What is written about a neighbor is text, never markup.
  page.run('s.people[0].activity="<i>kneading</i>";s.paused=true');
  page.draw();
  assert(people.innerHTML.includes("&lt;i&gt;kneading"));
  assert(!people.innerHTML.includes("<i>"));
});
test("a finger may land just beside a cottage, and a mouse may not", () => {
  const page = openPage(),
    map = page.elem("map").listeners;
  // The width of a phone's map.
  page.elem("map").getBoundingClientRect = () => ({ width: 360, height: 237.6, left: 0, top: 0 });
  page.run(
    "s.people.forEach(a=>Object.assign(a,{loc:'square',activity:'drinking tea'}));" +
      "positions=TownMotion.create(s.people,LOC)",
  );
  page.draw();
  const { x, y } = page.run("TownMotion.BUILDINGS.home2"),
    tap = (pointerType) => {
      page.run("hideTip()");
      map.pointerdown({ pointerType });
      map.click({ clientX: (x - 55) * 0.36, clientY: (y - 10) * 0.36 });
      return page.run("tip?.place");
    };
  assert.equal(tap("touch"), "home2");
  assert.equal(tap("mouse"), undefined);
});
