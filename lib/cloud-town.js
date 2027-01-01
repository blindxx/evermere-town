const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { isLive } = require("./deployment-mode");
require("../public/engine.js");
const History = require("../public/history.js");
const Town = globalThis.Town;
const BASE_MS = 5 * 60 * 1000;
const MAX_TICKS = 1440;
const DB_KEY = "evermere:shared-town:v1";
const HISTORY_KEY = "evermere:history:v1";
const NO_CACHE = { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  return crypto.timingSafeEqual(
    crypto.createHash("sha256").update(a).digest(),
    crypto.createHash("sha256").update(b).digest(),
  );
}
function newTown(now) {
  const town = Town.fresh();
  town.lastReal = now;
  const { tick } = town;
  return { revision: 0, town, requests: [], history: { world: now, from: tick, tick } };
}
// The town that history is following: its name, where its recording should have
// begun, and its last half-hour. So the private page can tell a history that has
// not begun from one that is not working.
function newWorld(state, now) {
  const { tick } = state.town;
  state.history = { world: Math.max(now, (state.history?.world ?? 0) + 1), from: tick, tick };
}
function follow(state, now) {
  const { tick } = state.town;
  // Saved before history was kept.
  if (!state.history) state.history = { world: 0, from: tick, tick };
  // Reset or imported by an older version, which did not know to begin another.
  else if (tick < state.history.tick) newWorld(state, now);
}
// lived is told about each half-hour and the real time that it stands for.
function syncClock(town, now, lived = () => {}) {
  if (town.paused) return 0;
  const interval = BASE_MS / town.speed;
  const ticks = Math.max(0, Math.floor((now - town.lastReal) / interval));
  const n = Math.min(ticks, MAX_TICKS);
  for (let i = 1; i <= n; i++) {
    Town.tick(town);
    lived(town, town.lastReal + i * interval);
  }
  town.lastReal += n * interval;
  return ticks - n;
}
function validImport(town) {
  if (
    !Town.valid(town) ||
    town.news.length > 600 ||
    town.traditions.length > 9 ||
    town.people.some(
      (p) =>
        p.mem.length > 35 ||
        typeof p.activity !== "string" ||
        !Number.isInteger(p.accomplished) ||
        p.accomplished < 0,
    )
  )
    return false;
  if (
    !Number.isInteger(town.lastEvent) ||
    !Number.isFinite(town.lastReal) ||
    typeof town.paused !== "boolean" ||
    !["Clear", "Rain", "Mist", "Cloudy"].includes(town.weather) ||
    (town.event && (!Town.eventById(town.event.id) || !Number.isInteger(town.event.until)))
  )
    return false;
  if (
    town.people.some((p) =>
      p.mem.some((m) => !Number.isInteger(m.day) || typeof m.text !== "string"),
    ) ||
    town.news.some(
      (n) =>
        !Number.isInteger(n.id) ||
        !Number.isInteger(n.day) ||
        !Number.isFinite(n.hour) ||
        typeof n.title !== "string" ||
        typeof n.body !== "string" ||
        typeof n.kind !== "string",
    )
  )
    return false;
  if (
    town.traditions.some(
      (t) =>
        !Object.hasOwn(Town.LOC, t.loc) ||
        typeof t.name !== "string" ||
        !Number.isInteger(t.every) ||
        t.every < 1 ||
        !Number.isFinite(t.hour) ||
        !Number.isInteger(t.first) ||
        !Number.isInteger(t.last) ||
        !Number.isInteger(t.gatherings) ||
        !Array.isArray(t.founders) ||
        !t.founders.every((i) => Number.isInteger(i) && i >= 0 && i < 6),
    )
  )
    return false;
  const pairs = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) pairs.push(Town.pair(i, j));
  return pairs.every((p) => Number.isFinite(town.rel[p]));
}
function applyAction(state, action, now, lived) {
  const s = state.town;
  switch (action.type) {
    case "event":
      if (!Town.EVENTS.some((e) => e.id === action.event)) return "Unknown event.";
      if (!Town.introduce(s, action.event))
        return "Only one observer event is permitted per town day.";
      break;
    case "speed":
      if (![1, 3, 12].includes(action.speed)) return "Invalid speed.";
      if (!s.paused) {
        const fraction = Math.max(0, Math.min(0.999, (now - s.lastReal) / (BASE_MS / s.speed)));
        s.lastReal = now - fraction * (BASE_MS / action.speed);
      }
      s.speed = action.speed;
      break;
    case "pause":
      if (typeof action.paused !== "boolean") return "Invalid pause state.";
      if (s.paused !== action.paused) {
        s.paused = action.paused;
        s.lastReal = now;
      }
      break;
    case "step":
      Town.tick(s);
      lived(s, now);
      break;
    case "reset":
      if (action.confirm !== true) return "Confirmation required.";
      state.town = newTown(now).town;
      newWorld(state, now);
      break;
    case "import":
      if (action.confirm !== true || !validImport(action.town)) return "Invalid town save.";
      state.town = action.town;
      state.town.lastReal = now;
      newWorld(state, now);
      break;
    default:
      return "Unknown action.";
  }
  return null;
}
function snapshot(state, backlog = 0) {
  return {
    town: state.town,
    revision: state.revision,
    serverTime: Date.now(),
    tickMs: BASE_MS / state.town.speed,
    backlog,
  };
}
async function processTown(db, action, now = Date.now()) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const raw = await db.get(DB_KEY);
    const state = raw === null ? newTown(now) : decodeState(raw);
    const previousTick = state.town.tick;
    follow(state, now);
    // Collected afresh on each attempt, and stored only with the save that succeeds.
    const history = [];
    const lived = (town, at) => {
      try {
        history.push(History.write(town, state.history.world, at));
      } catch {
        // History must never stop the town. A missing half-hour shows as a gap.
      }
    };
    const backlog = syncClock(state.town, now, lived);
    let status = 200,
      error = null,
      applied = false;
    if (action) {
      if (state.requests.includes(action.id)) {
        /* retries are idempotent */
      } else if (backlog) {
        status = 409;
        error = "Town is catching up. Try again once it has caught up.";
      } else {
        error = applyAction(state, action, now, lived);
        if (error) status = 400;
        else {
          state.requests.push(action.id);
          if (state.requests.length > 100) state.requests.shift();
          applied = true;
        }
      }
    }
    const changed = raw === null || state.town.tick !== previousTick || applied;
    if (changed) {
      state.revision++;
      state.history.tick = state.town.tick;
      if (!(await db.compareAndSet(DB_KEY, raw, encodeState(state), history))) continue;
    }
    return { status, body: { ...snapshot(state, backlog), ...(error ? { error } : {}) } };
  }
  return { status: 503, body: { error: "Town is busy. Please try again." } };
}
function encodeState(state) {
  return "gz:" + zlib.gzipSync(JSON.stringify(state)).toString("base64");
}
function decodeState(raw) {
  return JSON.parse(
    raw.startsWith("gz:")
      ? zlib.gunzipSync(Buffer.from(raw.slice(3), "base64")).toString("utf8")
      : raw,
  );
}
const SAVE =
    "local current=redis.call('GET',KEYS[1]); if (ARGV[1]=='missing' and not current) or (ARGV[1]=='exists' and current==ARGV[2]) then redis.call('SET',KEYS[1],ARGV[3]); ",
  SAVED = "return 1; end; return 0";
const CAS_SCRIPT = SAVE + SAVED;
// The same save, then its half-hours in the same step, so that history holds each
// saved half-hour once and in order. An error after the save is swallowed and
// answered with 2. Lines go in small groups because a script may pass only so many
// values at once, and the oldest are dropped about once a town day.
const HISTORY_SCRIPT =
  SAVE +
  "local stored=pcall(function() local limit,kept=tonumber(ARGV[4]),0; " +
  "for i=5,#ARGV,200 do kept=redis.call('RPUSH',KEYS[2],unpack(ARGV,i,math.min(i+199,#ARGV))); end; " +
  "if kept>=limit+48 then redis.call('LTRIM',KEYS[2],-limit,-1); end; end); if not stored then return 2; end; " +
  SAVED;
function makeRedis(env = process.env, fetcher = fetch) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("Cloud database not configured");
  async function cmd(parts) {
    const res = await fetcher(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(parts),
      cache: "no-store",
    });
    // refused: Redis itself answered with an error, or found the request too large,
    // so it is there and working.
    if (!res.ok)
      throw Object.assign(Error("Cloud database unavailable"), {
        refused: res.status === 400 || res.status === 413,
      });
    const data = await res.json();
    if (data.error)
      throw Object.assign(Error("Cloud database operation failed"), { refused: true });
    return data.result;
  }
  return {
    get: (key) => cmd(["GET", key]),
    async compareAndSet(key, expected, value, history = []) {
      const state = [expected === null ? "missing" : "exists", expected ?? "", value];
      if (history.length)
        try {
          const reply = Number(
            await cmd([
              "EVAL",
              HISTORY_SCRIPT,
              "2",
              key,
              HISTORY_KEY,
              ...state,
              String(History.LIMIT),
              ...history,
            ]),
          );
          if (reply === 2) console.error("The town was saved, but not its history.");
          return reply > 0;
        } catch (error) {
          // Save the town as before if Redis refuses this step. If it had saved after
          // all, the save below finds a newer town and the request starts again. A lost
          // reply or an outage stays an error, so that trouble never doubles the calls.
          if (!error.refused) throw error;
          console.error("Town history was refused. Saving the town without it.");
        }
      return Number(await cmd(["EVAL", CAS_SCRIPT, "1", key, ...state])) === 1;
    },
  };
}
function createHandler({ env = process.env, dbFactory = () => makeRedis(env) } = {}) {
  return async function handler(req, res) {
    Object.entries(NO_CACHE).forEach(([k, v]) => res.setHeader(k, v));
    if (!isLive(env))
      return res
        .status(403)
        .json({ error: "Live town API is disabled outside production. Use the local sandbox." });
    if (!env.TOWN_ACCESS_KEY || env.TOWN_ACCESS_KEY.length < 12)
      return res.status(503).json({ error: "Town access key is not configured." });
    const auth = String(req.headers.authorization || "");
    if (!safeEqual(auth, "Bearer " + env.TOWN_ACCESS_KEY))
      return res.status(401).json({ error: "A town access key is required." });
    if (!["GET", "POST"].includes(req.method)) {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed." });
    }
    let action = null;
    if (req.method === "POST") {
      try {
        action = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      } catch {
        return res.status(400).json({ error: "Invalid JSON." });
      }
      if (
        !action ||
        typeof action !== "object" ||
        typeof action.id !== "string" ||
        action.id.length > 100 ||
        action.id.length < 8 ||
        typeof action.type !== "string"
      )
        return res.status(400).json({ error: "Invalid request." });
      if (JSON.stringify(action).length > 500000)
        return res.status(413).json({ error: "Town save is too large." });
    }
    try {
      const out = await processTown(dbFactory(), action);
      if (
        req.method === "GET" &&
        out.status === 200 &&
        req.headers["x-town-revision"] !== undefined &&
        Number(req.headers["x-town-revision"]) === out.body.revision
      ) {
        const { revision, backlog, tickMs, serverTime } = out.body;
        return res.status(200).json({ unchanged: true, revision, backlog, tickMs, serverTime });
      }
      return res.status(out.status).json(out.body);
    } catch (e) {
      console.error("Town cloud operation failed:", e.message);
      return res
        .status(503)
        .json({ error: "The cloud town is temporarily unavailable. Try again shortly." });
    }
  };
}
module.exports = {
  createHandler,
  processTown,
  newTown,
  syncClock,
  makeRedis,
  BASE_MS,
  MAX_TICKS,
  validImport,
  decodeState,
  encodeState,
  DB_KEY,
  HISTORY_KEY,
};
