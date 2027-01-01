"use strict";
const crypto = require("node:crypto");
const { isLive } = require("./deployment-mode");
const { decodeState, DB_KEY, HISTORY_KEY } = require("./cloud-town");
const History = require("../public/history.js");

function same(a, b) {
  return (
    typeof a === "string" &&
    typeof b === "string" &&
    crypto.timingSafeEqual(
      crypto.createHash("sha256").update(a).digest(),
      crypto.createHash("sha256").update(b).digest(),
    )
  );
}

// Deliberately use the database's read-only credential. Never fall back to the owner adapter.
function makeReadOnlyRedis(env = process.env, fetcher = fetch) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_READ_ONLY_TOKEN || env.KV_REST_API_READ_ONLY_TOKEN;
  if (!url || !token) throw Error("Read-only database access is not configured.");
  async function read(parts) {
    const response = await fetcher(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(parts),
      cache: "no-store",
    });
    if (!response.ok) throw Error("Read-only database access unavailable.");
    const data = await response.json();
    if (data.error) throw Error("Read-only database access unavailable.");
    return data.result;
  }
  return {
    get: (key) => read(["GET", key]),
    count: (key) => read(["LLEN", key]),
    lines: (key, from, to) => read(["LRANGE", key, String(from), String(to)]),
  };
}

// The optional ?history= of a request: nothing, "summary", or a page of lines
// counted back from the newest, 0 first. Anything else is refused.
const LAST_PAGE = Math.ceil((History.LIMIT + 48) / History.PAGE) - 1;
function wantedHistory(req) {
  let asked;
  try {
    asked = new URL(req.url || "/", "http://localhost").searchParams.getAll("history");
  } catch {
    return undefined;
  }
  if (!asked.length) return null;
  const [one] = asked;
  if (asked.length > 1 || (one !== "summary" && !/^\d$/.test(one))) return undefined;
  return one === "summary" ? one : Number(one) <= LAST_PAGE ? Number(one) : undefined;
}
// How much is recorded, from its two ends alone. Reading it all to say this would
// use far more of the database's allowance.
async function summary(db, state) {
  try {
    const kept = await db.count(HISTORY_KEY);
    const end = async (i) => {
      const { world, tick, at, rules } = JSON.parse((await db.lines(HISTORY_KEY, i, i))[0]);
      return { world, tick, at, rules };
    };
    const [first, last] = kept ? await Promise.all([end(0), end(kept - 1)]) : [null, null];
    // from is where this town's recording should have begun. Unknown until the first
    // save by a version that records.
    const { world = 0, from = null } = state.history || {};
    return { world, from, kept, limit: History.LIMIT, first, last };
  } catch {
    // The town itself was read, so still show that.
    return { unavailable: true };
  }
}
// Newer lines push older ones back between two requests, so a line can come twice
// but is never skipped. Readers drop repeats by world and tick.
async function linesOf(db, page) {
  const found = await db.lines(HISTORY_KEY, -(page + 1) * History.PAGE, -page * History.PAGE - 1);
  const lines = found.flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  return { page, more: found.length === History.PAGE, lines };
}

function createInspectHandler({
  env = process.env,
  dbFactory = () => makeReadOnlyRedis(env),
  now = Date.now,
} = {}) {
  return async function inspect(req, res) {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Even a correctly authenticated tester cannot inspect a preview.
    if (!isLive(env))
      return res
        .status(403)
        .json({ error: "Live town API is disabled outside production. Use the local sandbox." });
    const key = env.TOWN_TEST_KEY,
      owner = env.TOWN_ACCESS_KEY;
    if (
      typeof key !== "string" ||
      key.trim().length < 32 ||
      typeof owner !== "string" ||
      owner.length < 12 ||
      same(key, owner)
    )
      return res.status(503).json({ error: "Town inspection is not configured." });
    if (!same(String(req.headers.authorization || ""), "Bearer " + key))
      return res.status(401).json({ error: "A town inspection key is required." });
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({ error: "Town inspection is read-only." });
    }
    const wanted = wantedHistory(req);
    if (wanted === undefined) return res.status(400).json({ error: "Unknown history request." });
    try {
      const db = dbFactory();
      if (typeof wanted === "number")
        return res.status(200).json({ access: "read-only", ...(await linesOf(db, wanted)) });
      const raw = await db.get(DB_KEY);
      if (raw === null) return res.status(404).json({ error: "No saved town is available." });
      const state = decodeState(raw);
      // No processTown/syncClock call, world initialization, or compare-and-set.
      // The real-time anchor can lag behind now while no owner is viewing the town.
      return res.status(200).json({
        access: "read-only",
        revision: state.revision,
        observedAt: now(),
        clockAsOf: state.town.lastReal,
        town: state.town,
        // Read after the town, so history can be ahead of it but never look behind.
        ...(wanted ? { history: await summary(db, state) } : {}),
      });
    } catch {
      // Do not print provider responses or error details that could contain credentials.
      return res.status(503).json({ error: "The saved town cannot be inspected right now." });
    }
  };
}

module.exports = { createInspectHandler, makeReadOnlyRedis };
