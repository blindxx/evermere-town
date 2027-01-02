(function (root) {
  "use strict";
  // The same centerlines used to paint the village paths. Coordinates are map pixels.
  const ROADS = [
    // The cottage lane skirts the west wall of The Tinkery.
    {
      points: [
        [113, 320],
        [144, 367],
        [160, 425],
      ],
      width: 18,
    },
    {
      points: [
        [103, 177],
        [170, 235],
        [292, 220],
        [395, 245],
        [498, 326],
        [708, 401],
        [881, 431],
      ],
      width: 27,
    },
    {
      points: [
        [94, 472],
        [160, 425],
        [228, 413],
        [360, 391],
        [498, 326],
        [570, 251],
        [731, 202],
        [862, 138],
      ],
      width: 25,
    },
    {
      points: [
        [113, 320],
        [228, 320],
        [292, 220],
        [395, 176],
        [498, 137],
        [590, 185],
        [731, 202],
        [830, 255],
        [863, 310],
        [708, 401],
      ],
      width: 22,
    },
    {
      points: [
        [498, 137],
        [498, 326],
        [505, 525],
      ],
      width: 28,
    },
    {
      points: [
        [228, 413],
        [333, 475],
        [505, 525],
        [650, 480],
        [708, 401],
      ],
      width: 20,
    },
  ];
  // Every building: where it stands, its size and its colors. The map paints, lights and names
  // them from this list, taps find them by it, and neighbors go in and out of their doors.
  const BUILDINGS = {
    home0: { x: 103, y: 147, size: 0.64, wall: "#f1d4af", roof: "#ad7656" },
    home1: { x: 94, y: 440, size: 0.67, wall: "#e8e1bc", roof: "#71938d" },
    home2: { x: 862, y: 111, size: 0.65, wall: "#f4e1b2", roof: "#a87855" },
    home3: { x: 113, y: 289, size: 0.62, wall: "#e3d2af", roof: "#77917b" },
    home4: { x: 881, y: 400, size: 0.65, wall: "#ecd4c7", roof: "#987a94" },
    home5: { x: 863, y: 280, size: 0.62, wall: "#efd3a0", roof: "#b99052" },
    bakery: { x: 292, y: 182, size: 1.02, wall: "#f5d9af", roof: "#bc7759", board: "BAKERY" },
    inn: { x: 498, y: 100, size: 0.91, wall: "#ede4be", roof: "#7d9c73", board: "FIRE FLY" },
    workshop: { x: 228, y: 375, size: 0.95, wall: "#dfd0b1", roof: "#7b8d8a", board: "TINKERY" },
    library: { x: 708, y: 361, size: 1, wall: "#e9d5b7", roof: "#8a799a", board: "BOOKS" },
  };
  // The fountain's basin and the garden's fence, with its gate. They are painted from here too.
  const FOUNTAIN = { x: 498, y: 308, width: 28, height: 17 },
    FENCE = { left: 666, right: 797, top: 125, bottom: 194, gate: [718, 744] };
  // Just inside each door, where a neighbor steps out of sight.
  const DOORS = Object.fromEntries(
    Object.entries(BUILDINGS).map(([loc, { x, y, size }]) => [loc, [x + size, y + 20 * size - 7]]),
  );
  // Where people stand, place by place. What happens at a place belongs to its first group,
  // unless STANDS says otherwise, and the other groups have room when that one is full.
  // Each group is one or more footpaths, in walking order. [x, y, face] is a spot, with the
  // side its visitor faces (-1 left, 1 right, 0 ahead). [x, y] is only on the way.
  const PLACES = {
    square: {
      fountain: [
        [
          [498, 326],
          [458, 340, 1],
          [446, 314, 1],
          [462, 289, 1],
          [498, 276],
          [534, 289, -1],
          [550, 314, -1],
          [534, 340, -1],
          [498, 326],
        ],
      ],
      lanes: [[[418, 332, 1]], [[578, 332, -1]], [[498, 242, 0]], [[500, 412, 0]]],
    },
    bakery: {
      front: [
        [
          [202, 224, 1],
          [228, 217, 1],
          [254, 213, 1],
          [330, 213, -1],
          [356, 213, -1],
          [382, 232, -1],
        ],
      ],
      lanes: [[[376, 186, -1]], [[251, 286, 1]]],
    },
    garden: {
      fence: [
        [
          [648, 156, 1],
          [650, 188, 1],
          [646, 222, 1],
        ],
        // Along the front of the fence and around its corner.
        [
          [731, 202],
          [805, 206],
          [814, 176, -1],
          [816, 146, -1],
        ],
        [[810, 222, -1]],
      ],
      // Two rows between the plants. The only way in is the gate.
      beds: [
        [
          [731, 202],
          [731, 184],
          [700, 183, 1],
          [678, 183],
          [678, 157, 1],
          [710, 157, 1],
          [750, 157, -1],
          [784, 157, -1],
          [784, 183],
          [762, 183, -1],
          [731, 184],
        ],
      ],
    },
    workshop: {
      front: [
        [
          [166, 411, 1],
          [192, 404, 1],
          [264, 404, -1],
          [290, 405, -1],
          [316, 401, -1],
          [342, 397, -1],
        ],
      ],
      lanes: [[[142, 436, 1]], [[292, 451, -1]]],
    },
    library: {
      front: [
        [
          [622, 372, 1],
          [646, 385, 1],
          [670, 393, 1],
          [746, 393, -1],
          [772, 396, -1],
          [798, 401, -1],
        ],
      ],
      lanes: [[[661, 465, 1]], [[780, 424, -1]]],
    },
    river: {
      bank: [
        [
          [420, 530, 1],
          [446, 526, 1],
        ],
        [
          [566, 532, -1],
          [592, 536, -1],
        ],
      ],
      dock: [
        [
          [505, 525],
          [495, 561, -1],
          [514, 580, 1],
        ],
      ],
      lanes: [[[425, 502, 1]], [[572, 504, -1]], [[503, 462, 0]]],
    },
    inn: {
      front: [
        [
          [410, 153, 1],
          [436, 139, 1],
          [462, 131, 1],
          [534, 131, -1],
          [560, 137, -1],
          [586, 158, -1],
        ],
      ],
      lanes: [[[428, 177, 1]], [[564, 182, -1]], [[498, 200, 0]]],
    },
  };
  // How an activity looks from outside, found by its text like the rest of its definition in
  // engine.js. Anything not listed takes the nearest free spot and stays there.
  //   at      the group of spots it belongs to, when not the first
  //   stay    seconds at one spot before moving to another in the same group
  //   roam    seconds at one spot before walking on to any other at that place
  //   thinks  shows a thought bubble now and then
  const STANDS = {
    "casting a line": { at: "dock" },
    "watching kingfishers": { stay: 26 },
    "comparing river stones": { stay: 20 },
    "planting bulbs": { at: "beds", stay: 18 },
    "watering seedlings": { at: "beds", stay: 12 },
    "saving seeds": { at: "beds", stay: 18 },
    "planting seeds in old boots": { stay: 18 },
    "sketching blueprints": { thinks: true },
    "writing town history": { thinks: true },
    "straightening crooked signs": { stay: 14 },
    "drawing a treasure map": { at: "lanes", thinks: true },
    "looking for lost buttons": { roam: 4 },
    "inventing a game": { thinks: true },
    "building a kite": { thinks: true },
    "tending the moonflowers": { at: "beds", stay: 18 },
    "taking a walk in the moonlight": { roam: 3 },
    "browsing the market": { stay: 9 },
    "investigating the letter": { thinks: true },
    "looking for the puppy": { roam: 4 },
    "looking for the kitten": { roam: 4 },
    "strolling around": { roam: 3 },
    "skipping stones": { stay: 30 },
    "admiring flowers": { stay: 16 },
    "enjoying the fresh air": { stay: 22 },
    "counting butterflies": { stay: 18 },
    "listening to the crickets": { stay: 28 },
    "watching the stars": { stay: 28 },
    "feeding crumbs to the birds": { at: "lanes" },
    "picking wildflowers": { stay: 12 },
    "jotting down gossip": { thinks: true },
    "flying a kite": { at: "lanes" },
    "starting the day": { stay: 24 },
    "looking for a friend": { roam: 4 },
    "taking some space": { at: "lanes", thinks: true },
  };
  // Roads run on under the fountain and a corner of the fenced garden. People walk around both.
  const blocked = ([x, y]) =>
    ((x - FOUNTAIN.x) / FOUNTAIN.width) ** 2 + ((y - FOUNTAIN.y) / FOUNTAIN.height) ** 2 < 1 ||
    (x > FENCE.left && x < FENCE.right && y > FENCE.top && y < FENCE.bottom);
  const standing = (text) => (Object.hasOwn(STANDS, text) ? STANDS[text] : {});
  const key = ([x, y]) => x + "," + y,
    distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // The roads and footpaths as one network, so that one search finds any walk. Each edge is
  // [from, to, effort]. Leaving a road takes more effort, so that nobody cuts across on a trip.
  const edges = network(),
    nodes = new Map();
  for (const [a, b, effort] of edges) {
    for (const p of [a, b]) if (!nodes.has(key(p))) nodes.set(key(p), { point: p, links: [] });
    const cost = distance(a, b) * effort;
    nodes.get(key(a)).links.push([key(b), cost]);
    nodes.get(key(b)).links.push([key(a), cost]);
  }
  function network() {
    const pieces = (points, effort) => points.slice(1).map((b, i) => [points[i], b, effort]),
      real = ([a, b]) => distance(a, b) > 0;
    let roads = ROADS.flatMap(({ points }) => pieces(points, 1));
    const footpaths = [];
    // A few steps from the nearest road.
    const join = (p) => {
      const { edge, q } = nearest(p, roads),
        split = pieces([edge[0], q, edge[1]], 1).filter(real);
      roads = roads.flatMap((e) => (e === edge ? split : [e]));
      footpaths.push([q, p, 3]);
    };
    for (const groups of Object.values(PLACES))
      for (const [group, lines] of Object.entries(groups))
        for (const line of lines) {
          footpaths.push(...pieces(line, 1));
          if (group === "beds") continue;
          // Each of the others can be reached from the road.
          line.forEach(join);
        }
    Object.values(DOORS).forEach(join);
    const open = ([a, b]) =>
      ![1, 2, 3, 4, 5, 6, 7, 8, 9].some((n) =>
        blocked([a[0] + ((b[0] - a[0]) * n) / 10, a[1] + ((b[1] - a[1]) * n) / 10]),
      );
    return [...roads.filter(open), ...footpaths.filter(real)];
  }
  function shortest(start, end) {
    const costs = new Map([[start, 0]]),
      prev = new Map(),
      pending = new Set(nodes.keys());
    while (pending.size) {
      let current = null,
        best = Infinity;
      for (const k of pending) {
        const cost = costs.get(k) ?? Infinity;
        if (cost < best) {
          current = k;
          best = cost;
        }
      }
      if (current === null) break;
      if (current === end) {
        const points = [];
        for (let k = end; k !== undefined; k = prev.get(k)) points.unshift(nodes.get(k).point);
        return { points, cost: best };
      }
      pending.delete(current);
      for (const [next, len] of nodes.get(current).links) {
        if (best + len < (costs.get(next) ?? Infinity)) {
          costs.set(next, best + len);
          prev.set(next, current);
        }
      }
    }
    throw new Error("Disconnected town road");
  }
  function nearest(p, among) {
    let best;
    for (const edge of among) {
      const [a, b] = edge,
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        t = Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)),
        ),
        q = [a[0] + dx * t, a[1] + dy * t],
        gap = distance(q, p);
      if (!best || gap < best.gap) best = { edge, q, gap };
    }
    return best;
  }
  function route(from, to) {
    const { edge, q } = nearest(from, edges),
      end = key(to);
    const [a, b, effort] = edge;
    const choices = [a, b].map((p) => {
      const r = shortest(key(p), end);
      return { points: [q, ...r.points], cost: distance(q, p) * effort + r.cost };
    });
    return choices
      .sort((x, y) => x.cost - y.cost)[0]
      .points.filter((p, i, all) => distance(p, i ? all[i - 1] : from) > 0.01);
  }
  const anchor = (loc, locations) => [locations[loc].x, locations[loc].y],
    atHome = (loc) => loc.startsWith("home");
  // A neighbor's own doorstep. Cottages have no other spots.
  function porch(loc, i, locations) {
    const [x, y] = anchor(loc, locations),
      angle = i * 2.399;
    return [x + Math.cos(angle) * 8, y + Math.sin(angle) * 8];
  }
  // Work and rest happen indoors, and so do a few other activities. engine.js says which.
  const goesIn = ({ loc, activity }) =>
    Object.hasOwn(DOORS, loc) && !!root.Town.activityInfo(activity).inside;
  const spotsIn = (loc, group) => PLACES[loc][group].flat().filter((p) => p.length === 3),
    free = (positions, spot) => positions.every((p) => p.spot !== spot);
  // Chooses where to stand for what a neighbor does now. Whoever is already at a fitting
  // spot keeps it, and nobody is sent to a spot that someone else has.
  function takeSpot(positions, i, { loc, activity }, locations) {
    const p = positions[i],
      moved = p.loc !== loc || p.spot === DOORS[loc],
      { at, stay, roam } = standing(activity);
    Object.assign(p, { loc, activity, turn: 0, wait: stay || roam });
    if (goesIn({ loc, activity })) {
      p.spot = DOORS[loc];
      return;
    }
    if (atHome(loc)) {
      if (moved) p.spot = porch(loc, i, locations);
      return;
    }
    const groups = Object.keys(PLACES[loc]),
      first = groups.includes(at) ? at : groups[0];
    if (spotsIn(loc, first).includes(p.spot)) return;
    const door = anchor(loc, locations);
    p.spot = [first, ...groups.filter((g) => g !== first)]
      .flatMap((g) => spotsIn(loc, g).sort((a, b) => distance(a, door) - distance(b, door)))
      .find((spot) => free(positions, spot));
  }
  // Some activities change spot now and then, and strolls keep going. This is only seen on
  // the map. The town decides nothing here.
  function moveOn(positions, i, seconds) {
    const p = positions[i],
      { at, stay, roam } = standing(p.activity);
    if (p.inside || atHome(p.loc) || !(stay || roam)) return;
    p.wait -= seconds;
    if (p.wait > 0) return;
    p.turn++;
    // Not all at once, when several do the same.
    p.wait = (stay || roam) * (0.8 + ((i + p.turn) % 5) / 10);
    const groups = Object.keys(PLACES[p.loc]),
      group = groups.includes(at) ? at : groups[0],
      spots = (roam ? groups : [group]).flatMap((g) => spotsIn(p.loc, g)),
      from = spots.indexOf(p.spot) + (roam ? 1 + ((i + p.turn) % 3) : 1);
    p.spot =
      spots.map((_, k) => spots[(from + k) % spots.length]).find((spot) => free(positions, spot)) ||
      p.spot;
  }
  function create(residents, locations) {
    const positions = [];
    residents.forEach((a, i) => {
      const p = { waypoints: [], moving: false, arrived: true, meeting: null };
      positions.push(p);
      takeSpot(positions, i, a, locations);
      p.inside = p.spot === DOORS[a.loc];
      p.heading = p.spot;
      [p.x, p.y] = p.spot;
    });
    return positions;
  }
  function step(p, queue, amount) {
    while (queue.length && amount > 0) {
      const target = queue[0],
        d = distance([p.x, p.y], target);
      if (d <= amount + 0.001) {
        p.x = target[0];
        p.y = target[1];
        queue.shift();
        amount -= d;
      } else {
        p.x += ((target[0] - p.x) * amount) / d;
        p.y += ((target[1] - p.y) * amount) / d;
        amount = 0;
      }
    }
  }
  function walk(from, spot, loc, locations) {
    return nodes.has(key(spot))
      ? route(from, spot)
      : [...route(from, anchor(loc, locations)), spot];
  }
  function meetingSlot([x, y], plan) {
    const gap = { chat: 17, moment: 14, dispute: 21, repair: 13, apology: 13 }[plan.kind];
    return [x + plan.offset + plan.side * gap, y];
  }
  // Both walk to the middle of the place, but stop short of each other.
  function approach(from, middle, plan) {
    const way = distance(from, middle) > 30 || blocked(from) ? route(from, middle) : [];
    // From inside the garden, the way leads through the gate first.
    if (!blocked(way.at(-2) || from)) way.pop();
    if (["repair", "apology"].includes(plan.kind))
      way.push([middle[0] + plan.offset + plan.side * 23, middle[1]]);
    return [...way, meetingSlot(middle, plan)];
  }
  function advance(
    positions,
    residents,
    locations,
    dt,
    speed,
    paused,
    reduced = false,
    meetingResidents = null,
  ) {
    if (paused && !reduced) return;
    const seconds = Math.min(Math.max(dt, 0), 100) / 1000;
    residents.forEach((a, i) => {
      const p = positions[i],
        plan = meetingResidents?.get(i) || null,
        middle = anchor(a.loc, locations),
        left = p.loc !== a.loc,
        changed = left || p.activity !== a.activity;
      if (changed) takeSpot(positions, i, a, locations);
      if (left) p.arrived = false;
      if (reduced) {
        // Pausing leaves everyone where they stand, even partway through a talk.
        if (paused && !changed && p.arrived && !p.moving) return;
        p.meeting = plan;
        p.heading = plan || p.spot;
        [p.x, p.y] = plan ? meetingSlot(middle, plan) : p.spot;
        p.waypoints = [];
        p.moving = false;
        p.arrived = true;
        p.inside = p.heading === DOORS[a.loc];
        return;
      }
      // A real trip always comes first. It ends in the middle if someone is waiting there.
      // Keep a pair in their own two slots until the shared cue is retired.
      const meeting = p.arrived ? plan : null,
        heading = meeting || (plan ? locations[a.loc] : p.spot);
      if (p.heading !== heading) {
        const from = [p.x, p.y];
        if (meeting) p.waypoints = approach(from, middle, meeting);
        else if (plan) p.waypoints = route(from, middle);
        else {
          const apart = p.meeting?.kind === "dispute" && !left;
          if (apart) {
            from[0] += p.meeting.side * 12;
            from[1] += 5;
          }
          p.waypoints = [...(apart ? [from] : []), ...walk(from, p.spot, a.loc, locations)];
        }
        p.meeting = meeting;
        p.heading = heading;
      }
      const trip = speed === 12 ? 46 : speed === 3 ? 32 : 23;
      step(p, p.waypoints, seconds * (!p.arrived ? trip : meeting ? Math.max(26, trip) : 26));
      const there = !p.waypoints.length;
      if (there) p.arrived = true;
      // Someone who has just come to meet a neighbor still has the last steps to walk.
      p.moving = !there || (plan !== null && !meeting);
      // Nobody is kept in. Whoever is wanted outside comes to the door, and goes back in after.
      p.inside = !p.moving && p.heading === DOORS[a.loc];
      if (!p.moving) moveOn(positions, i, seconds);
    });
  }
  // How far apart two pairs stand when they talk at one place. The map bubbles in style.css
  // count on it too.
  const PAIR_GAP = 66;
  // How a recorded cause looks beside a neighbor's head, when it moved their mood this much.
  // The causes left out never do. Encounters have bubbles of their own, and tiredness is for
  // the way home.
  const STRONG = 5,
    FELT = {
      achievement: "proud",
      favorite: "glad",
      setback: "upset",
      boredom: "upset",
      bustle: "upset",
    };
  // Only a newly accepted, single live tick can enqueue cues. Refreshing the
  // UI, selecting a different resident and drawing frames never enqueue them.
  function encounterCues() {
    let pending = [],
      observed = [],
      feelings = [];
    function clear() {
      pending = [];
      observed = [];
      feelings = [];
    }
    function observe(town, previousTick, previousId, skip = false) {
      if (skip || town.paused || town.tick !== previousTick + 1) {
        clear();
        return;
      }
      observed = [];
      const priority = { dispute: 3, repair: 2, apology: 2, moment: 1, chat: 0 };
      const used = new Set();
      const chat = town.chats?.at(-1);
      const candidates = (town.social || []).filter(
        (e) => e.id > previousId && e.tick === town.tick && priority[e.kind],
      );
      if (chat?.tick === town.tick) candidates.push(chat);
      pending = candidates
        .sort((a, b) => priority[b.kind] - priority[a.kind])
        .filter((e) => {
          if (e.ids.some((id) => used.has(id))) return false;
          e.ids.forEach((id) => used.add(id));
          return true;
        })
        .map((e) => ({ e, started: null }));
      for (const cue of pending) {
        const group = pending.filter((c) => c.e.loc === cue.e.loc);
        const offset = PAIR_GAP * (group.indexOf(cue) - (group.length - 1) / 2);
        cue.plans = cue.e.ids.map((_, i) => ({ side: i ? 1 : -1, offset, kind: cue.e.kind }));
      }
      feelings = town.people.flatMap(({ cause }, i) =>
        cause?.tick === town.tick && Math.abs(cause.delta) + 0.001 >= STRONG && FELT[cause.kind]
          ? [{ i, tick: cause.tick, kind: FELT[cause.kind], cause: cause.kind, started: null }]
          : [],
      );
    }
    function current(cue, town) {
      return cue.e.tick === town.tick && cue.e.ids.every((i) => town.people[i].loc === cue.e.loc);
    }
    function participants(town) {
      if (town.paused || !pending.length) return null;
      const plans = new Map();
      for (const cue of pending)
        if (current(cue, town)) cue.e.ids.forEach((id, i) => plans.set(id, cue.plans[i]));
      return plans;
    }
    function visible(town, positions, locations, now) {
      const result = [];
      if (!pending.length || town.paused) return result;
      pending = pending.filter((cue) => {
        const { e } = cue;
        if (!current(cue, town)) return false;
        const site = locations[e.loc];
        if (
          !e.ids.every((i, k) => {
            const p = positions[i];
            if (!p.arrived || p.loc !== e.loc || p.moving) return false;
            const offset = p.meeting === cue.plans[k] ? cue.plans[k].offset : 0;
            return Math.hypot(p.x - site.x - offset, p.y - site.y) <= 26;
          })
        )
          return cue.started === null;
        if (cue.started === null) {
          cue.started = now;
          observed.push(e);
        }
        if (now - cue.started >= 30000) return false;
        result.push(e);
        return true;
      });
      return result;
    }
    // The small bubbles for one neighbor, beside their head or over the roof they are under: a
    // strong feeling for a few seconds after it was recorded, sleep for as long as it lasts, a
    // yawn on a tired walk home, or a thought now and then. An encounter always comes first.
    // Only sleep also shows in a paused town.
    function thoughts(town, positions, now) {
      const resting = (i) => positions[i].inside && ASLEEP.get(town.people[i].activity);
      if (town.paused)
        return town.people.flatMap((_, i) => (resting(i) ? [{ i, kind: resting(i) }] : []));
      const meeting = participants(town),
        here = (i) =>
          positions[i].arrived && positions[i].loc === town.people[i].loc && !meeting?.has(i),
        settled = (i) => here(i) && !positions[i].moving;
      feelings = feelings.filter((f) => {
        if (f.tick !== town.tick || (f.started !== null && now - f.started >= 10000)) return false;
        if (settled(f.i)) f.started ??= now;
        return true;
      });
      return town.people.flatMap(({ activity }, i) => {
        // Once it shows, a feeling also comes along to the next spot.
        const felt = feelings.find((f) => f.i === i && f.started !== null);
        if (felt && here(i)) return [{ i, kind: felt.kind, cause: felt.cause }];
        if (resting(i)) return [{ i, kind: resting(i) }];
        if (returningHome(town.people[i], positions[i])) return [{ i, kind: "tired" }];
        if (!settled(i)) return [];
        // Four seconds in every 24, and not everyone at once.
        const thinking = standing(activity).thinks && (now / 1000 + i * 7) % 24 < 4;
        return thinking ? [{ i, kind: "thinking" }] : [];
      });
    }
    // Only retain a marker for a cue that actually appeared on this map.
    function recent(town) {
      return observed.filter((e) => current({ e }, town));
    }
    return { observe, visible, participants, thoughts, recent, clear };
  }
  // Who is at one place now, inside and out front. Someone still on the way is neither.
  function whoIsAt(loc, town, positions) {
    const here = town.people.flatMap((a, i) =>
      a.loc === loc && positions[i].loc === loc && positions[i].arrived ? [i] : [],
    );
    return {
      inside: here.filter((i) => positions[i].inside),
      front: here.filter((i) => !positions[i].inside),
    };
  }
  // A headcount indicates shared space only. Never infer a conversation
  // from proximity, passing on the road or a resident who has not arrived.
  function neighborsAt(town, positions) {
    const groups = new Map();
    positions.forEach((p, i) => {
      if (!p.arrived || p.loc !== town.people[i].loc || p.loc.startsWith("home")) return;
      if (!groups.has(p.loc)) groups.set(p.loc, []);
      groups.get(p.loc).push(i);
    });
    for (const [loc, ids] of groups) if (ids.length < 2) groups.delete(loc);
    return groups;
  }
  const ASLEEP = new Map([
    ["sleeping at home", "asleep"],
    ["napping at home", "napping"],
  ]);
  function returningHome(a, p) {
    return ASLEEP.has(a.activity) && a.loc.startsWith("home") && (p.loc !== a.loc || !p.arrived);
  }
  const api = {
    returningHome,
    neighborsAt,
    whoIsAt,
    ASLEEP,
    encounterCues,
    PAIR_GAP,
    ROADS,
    BUILDINGS,
    DOORS,
    FOUNTAIN,
    FENCE,
    PLACES,
    STANDS,
    FELT,
    route,
    create,
    advance,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownMotion = api;
})(globalThis);
