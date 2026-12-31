"use strict";
const crypto = require("node:crypto");
const { isLive } = require("./deployment-mode");
const { decodeState, DB_KEY } = require("./cloud-town");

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
  return {
    async get(key) {
      const response = await fetcher(url, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(["GET", key]),
        cache: "no-store",
      });
      if (!response.ok) throw Error("Read-only database access unavailable.");
      const data = await response.json();
      if (data.error) throw Error("Read-only database access unavailable.");
      return data.result;
    },
  };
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
    try {
      const raw = await dbFactory().get(DB_KEY);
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
      });
    } catch {
      // Do not print provider responses or error details that could contain credentials.
      return res.status(503).json({ error: "The saved town cannot be inspected right now." });
    }
  };
}

module.exports = { createInspectHandler, makeReadOnlyRedis };
