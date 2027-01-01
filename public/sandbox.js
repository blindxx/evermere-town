(function (root) {
  "use strict";
  const BASE_MS = 300000,
    MAX_BATCH = 1440;
  function pendingTicks(town, now) {
    return town.paused
      ? 0
      : Math.max(0, Math.floor((now - town.lastReal) / (BASE_MS / town.speed)));
  }
  function advanceClock(town, now) {
    if (town.paused) return false;
    const interval = BASE_MS / town.speed,
      n = Math.min(MAX_BATCH, pendingTicks(town, now));
    for (let i = 0; i < n; i++) root.Town.tick(town);
    town.lastReal += n * interval;
    return n > 0;
  }
  function apply(town, action, now) {
    const T = root.Town;
    // Reject before advancing if a single batch cannot clear elapsed time.
    // Otherwise the jump would reset lastReal and erase the remaining debt.
    if (
      ["nextEncounter", "stageEncounter"].includes(action.type) &&
      pendingTicks(town, now) > MAX_BATCH
    )
      throw Error("Town catching up. Try again when caught up.");
    advanceClock(town, now);
    switch (action.type) {
      case "reset":
        if (action.confirm !== true) throw Error("Confirmation required.");
        town = T.fresh();
        town.lastReal = now;
        break;
      case "speed":
        if (![1, 3, 12].includes(action.speed)) throw Error("Invalid speed.");
        if (!town.paused) {
          const fraction = Math.max(
            0,
            Math.min(0.999, (now - town.lastReal) / (BASE_MS / town.speed)),
          );
          town.lastReal = now - fraction * (BASE_MS / action.speed);
        }
        town.speed = action.speed;
        break;
      case "pause":
        if (typeof action.paused !== "boolean") throw Error("Invalid pause state.");
        if (town.paused !== action.paused) {
          town.paused = action.paused;
          town.lastReal = now;
        }
        break;
      case "step":
        T.tick(town);
        break;
      case "stageEncounter": {
        if (town.paused) throw Error("Resume the sandbox before staging an encounter.");
        const { first, second, kind, loc } = action;
        const valid = (id) => Number.isInteger(id) && id >= 0 && id < T.PEOPLE.length;
        if (
          !["chat", "moment", "dispute", "repair"].includes(kind) ||
          typeof loc !== "string" ||
          !Object.hasOwn(T.LOC, loc) ||
          loc.startsWith("home")
        )
          throw Error("Choose an encounter and a public location.");
        let ids = [first, second];
        if (first === null && second === null) {
          const pool = T.PEOPLE.map((_, i) => i);
          ids = [
            pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
            pool[Math.floor(Math.random() * pool.length)],
          ];
        }
        if (!ids.every(valid) || ids[0] === ids[1]) throw Error("Choose two different neighbors.");
        T.tick(town, { ids, kind, loc });
        town.lastReal = now;
        break;
      }
      case "nextEncounter": {
        if (town.paused) throw Error("Resume the sandbox to watch an encounter.");
        // Stop on the first matching tick, without changing anyone's destination,
        // encounter odds or cooldown. Allow the full interval to watch the result.
        for (let i = 0; i < 48; i++) {
          T.tick(town);
          if (town.social?.some((e) => e.tick === town.tick && T.isEncounter(e))) break;
        }
        town.lastReal = now;
        break;
      }
      case "advance":
        if (![2, 12, 48].includes(action.ticks)) throw Error("Invalid time jump.");
        for (let i = 0; i < action.ticks; i++) T.tick(town);
        break;
      case "time":
        if (![6, 12, 18, 22].includes(action.hour)) throw Error("Invalid hour.");
        {
          const n = (action.hour * 2 - (town.tick % 48) + 48) % 48;
          for (let i = 0; i < n; i++) T.tick(town);
        }
        break;
      case "weather":
        if (!["Clear", "Rain", "Mist", "Cloudy"].includes(action.weather))
          throw Error("Invalid weather.");
        town.weather = action.weather;
        if (town.event) delete town.event.previousWeather;
        break;
      case "move":
        if (
          !Number.isInteger(action.person) ||
          !town.people[action.person] ||
          !Object.hasOwn(T.LOC, action.loc)
        )
          throw Error("Invalid resident or location.");
        town.people[action.person].loc = action.loc;
        town.people[action.person].activity = "exploring " + T.LOC[action.loc].name;
        break;
      case "gather":
        for (const person of town.people) {
          person.loc = "square";
          person.activity = "gathering in the square";
        }
        break;
      case "event":
      case "forceEvent":
        if (!T.EVENTS.some((e) => e.id === action.event)) throw Error("Unknown event.");
        town.lastEvent = 0;
        if (!T.introduce(town, action.event)) throw Error("Could not introduce event.");
        break;
      default:
        throw Error("Unknown sandbox action.");
    }
    return town;
  }
  // Only sandbox snapshots use this store. Each browser origin and phase branch
  // has a distinct key. Read failures degrade to the in-memory sandbox.
  function openLocalStore(storage, scope) {
    const key = typeof scope === "string" && scope ? "evermere.sandbox.v1:" + scope : null,
      keptKey = key + ":unreadable";
    let raw,
      unreadable = false,
      enabled = !!storage && !!key;
    function sync() {
      if (!enabled) return { status: "unavailable", changed: false };
      try {
        const next = storage.getItem(key);
        if (next === raw) return { status: next === null ? "empty" : "saved", changed: false };
        raw = next;
        unreadable = false;
        if (next === null) return { status: "empty", changed: true };
        try {
          const town = JSON.parse(next);
          if (root.Town.valid(town)) return { status: "saved", changed: true, town };
        } catch {}
        unreadable = true;
        return { status: "invalid", changed: true };
      } catch {
        enabled = false;
        return { status: "unavailable", changed: false };
      }
    }
    // Another version may still read what this one cannot, so copy it before a new town
    // replaces it. Without room for a copy, saving stops and the old save stays.
    function keep() {
      try {
        storage.setItem(keptKey, raw);
        unreadable = false;
      } catch {
        enabled = false;
      }
    }
    function save(town) {
      if (!enabled) return { status: "unavailable", changed: false };
      // Avoid overwriting a newer snapshot already written by another tab.
      const latest = sync();
      if (latest.changed || latest.status === "unavailable") return latest;
      try {
        const next = JSON.stringify(town);
        if (unreadable) keep();
        if (!enabled) return { status: "unavailable", changed: false };
        if (next !== raw) storage.setItem(key, next);
        raw = next;
        return { status: "saved", changed: false };
      } catch {
        enabled = false;
        return { status: "unavailable", changed: false };
      }
    }
    // The latest save that had to make way for a new town, exactly as it was.
    function kept() {
      try {
        return (enabled && storage.getItem(keptKey)) || null;
      } catch {
        return null;
      }
    }
    return { key, sync, save, keep, kept };
  }
  const api = { pendingTicks, advanceClock, apply, openLocalStore };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownSandbox = api;
})(globalThis);
