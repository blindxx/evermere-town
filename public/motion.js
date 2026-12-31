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
  const key = (p) => p.join(","),
    distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const nodes = new Map(),
    edges = [];
  for (const { points } of ROADS)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        ak = key(a),
        bk = key(b),
        len = distance(a, b);
      if (!nodes.has(ak)) nodes.set(ak, { point: a, links: [] });
      if (!nodes.has(bk)) nodes.set(bk, { point: b, links: [] });
      nodes.get(ak).links.push([bk, len]);
      nodes.get(bk).links.push([ak, len]);
      edges.push([a, b]);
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
  function nearestRoad(p) {
    let best;
    for (const [a, b] of edges) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        t = Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)),
        ),
        q = [a[0] + dx * t, a[1] + dy * t],
        gap = distance(q, p);
      if (!best || gap < best.gap) best = { a, b, q, gap };
    }
    return best;
  }
  function route(from, to) {
    const { a, b, q } = nearestRoad(from),
      end = key(to);
    const choices = [a, b].map((p) => {
      const r = shortest(key(p), end);
      return { points: [q, ...r.points], cost: distance(q, p) + r.cost };
    });
    return choices
      .sort((x, y) => x.cost - y.cost)[0]
      .points.filter((p, i, all) => distance(p, i ? all[i - 1] : from) > 0.01);
  }
  function anchor(loc, locations) {
    const l = locations[loc];
    return [l.x, l.y];
  }
  function create(residents, locations) {
    return residents.map((a, i) => {
      const [x, y] = localTarget(a.loc, i, 0, locations);
      return {
        x,
        y,
        loc: a.loc,
        waypoints: [],
        moving: false,
        arrived: true,
        dwell: 0,
        cycle: 0,
        settled: false,
      };
    });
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
  function localTarget(loc, i, cycle, locations) {
    const [x, y] = anchor(loc, locations);
    const angle = i * 2.399 + cycle * 2.17;
    const r = loc === "square" ? 19 : loc.startsWith("home") ? 8 : 12;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  }
  // A visual outing stays near the authoritative location and uses its connected
  // street, not a fictional destination. Use staggered directions/distances so
  // neighbors do not march in lockstep. Returning to the porch gives time for props.
  function localOuting(loc, i, cycle, locations) {
    const center = anchor(loc, locations),
      slot = localTarget(loc, i, 0, locations);
    if (loc.startsWith("home")) return [slot];
    if (cycle % 2 === 1) return [center, slot];
    const links = nodes.get(key(center)).links;
    const [next, len] = links[(i + Math.floor(cycle / 2)) % links.length];
    const end = nodes.get(next).point;
    const d = Math.min(len * 0.68, 48 + (i % 3) * 9 + (Math.floor(cycle / 2) % 3) * 4);
    return [
      center,
      [center[0] + ((end[0] - center[0]) * d) / len, center[1] + ((end[1] - center[1]) * d) / len],
    ];
  }
  function meetingSlot([x, y], plan) {
    const gap = { chat: 17, moment: 14, dispute: 21, repair: 13, apology: 13 }[plan.kind];
    return [x + plan.offset + plan.side * gap, y];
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
        dest = anchor(a.loc, locations);
      const plan = meetingResidents?.get(i);
      if (reduced) {
        p.meeting = plan;
        const target = plan ? meetingSlot(dest, plan) : localTarget(a.loc, i, 0, locations);
        p.x = target[0];
        p.y = target[1];
        p.loc = a.loc;
        p.waypoints = [];
        p.moving = false;
        p.arrived = true;
        return;
      }
      if (p.loc !== a.loc) {
        p.loc = a.loc;
        p.waypoints = route([p.x, p.y], dest);
        if (a.loc.startsWith("home")) p.waypoints.push(localTarget(a.loc, i, 0, locations));
        p.arrived = false;
        p.settled = false;
        p.dwell = 0;
        p.cycle = 0;
        p.meeting = false;
      }
      if (!p.arrived) {
        step(p, p.waypoints, seconds * (speed === 12 ? 46 : speed === 3 ? 32 : 23));
        p.moving = p.waypoints.length > 0;
        if (!p.moving) {
          p.arrived = true;
          p.dwell = 0;
          p.settled = a.loc.startsWith("home");
        }
        if (!p.arrived || !plan) return;
      }
      // Keep the pair in their own two slots until the shared cue is retired.
      // Real trips above always take precedence over these decorative movements.
      if (plan) {
        if (p.meeting !== plan) {
          p.meeting = plan;
          const slot = meetingSlot(dest, plan);
          const approach = ["repair", "apology"].includes(plan.kind);
          p.waypoints = distance([p.x, p.y], dest) > 30 ? [dest] : [];
          if (approach) p.waypoints.push([dest[0] + plan.offset + plan.side * 23, dest[1]]);
          p.waypoints.push(slot);
        }
        step(p, p.waypoints, seconds * 26);
        p.moving = p.waypoints.length > 0;
        return;
      }
      if (p.meeting) {
        const { kind, side } = p.meeting;
        p.meeting = null;
        p.waypoints = [];
        p.dwell = 1 + (i % 3) * 0.5;
        if (kind === "dispute") p.waypoints.push([p.x + side * 12, p.y + 5]);
      }
      // Longer visual strolls between town ticks; no new simulation decisions.
      if (a.loc.startsWith("home") && p.settled) {
        p.moving = false;
        return;
      }
      if (p.waypoints.length) {
        step(p, p.waypoints, seconds * 26);
        p.moving = p.waypoints.length > 0;
        if (!p.moving) {
          p.settled = true;
          p.dwell = p.cycle % 2 === 0 ? 1.5 + (i % 3) * 0.75 : 0.55 + (i % 3) * 0.35;
        }
        return;
      }
      p.moving = false;
      p.dwell -= seconds;
      if (p.dwell <= 0) {
        p.waypoints = localOuting(a.loc, i, p.cycle++, locations);
        p.moving = true;
      }
    });
  }
  // Only a newly accepted, single live tick can enqueue cues. Refreshing the
  // UI, selecting a different resident and drawing frames never enqueue them.
  function encounterCues() {
    let pending = [],
      observed = [];
    function clear() {
      pending = [];
      observed = [];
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
        const offset = 66 * (group.indexOf(cue) - (group.length - 1) / 2);
        cue.plans = cue.e.ids.map((_, i) => ({ side: i ? 1 : -1, offset, kind: cue.e.kind }));
      }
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
    // Only retain a marker for a cue that actually appeared on this map.
    function recent(town) {
      return observed.filter((e) => current({ e }, town));
    }
    return { observe, visible, participants, recent, clear };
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
  function returningHome(a, p) {
    return (
      (a.activity === "napping at home" || a.activity === "sleeping at home") &&
      a.loc.startsWith("home") &&
      (p.loc !== a.loc || !p.arrived)
    );
  }
  const api = { returningHome, neighborsAt, encounterCues, ROADS, route, create, advance };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownMotion = api;
})(globalThis);
