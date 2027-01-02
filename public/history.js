// One line of history for each half-hour that the live town lives. The server
// writes them (lib/cloud-town.js) and the private page reads them. index.html
// must never load this file. Lines already recorded can never be filled in or
// rebuilt, so only add fields, and raise FORMAT if the meaning of one changes.
(function (root) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) require("./engine.js");
  const T = root.Town;
  const FORMAT = 1,
    // Names the rules that a half-hour was lived by. scripts/fingerprint.cjs
    // changes it whenever a seeded town would live differently.
    RULES = "08b0c8e2",
    // 360 town days, read at most 60 at a time to stay under Vercel's 4.5 MB reply.
    LIMIT = 360 * 48,
    PAGE = 60 * 48;
  const PAIRS = T.PEOPLE.flatMap((_, i) => T.PEOPLE.slice(i + 1).map((_, n) => [i, i + 1 + n]));
  const LISTS = ["social", "chats", "outings"];
  // Always down, never up: a mood of 64.996 must not become the 65 of a better one.
  const short = (n) => Math.floor(n * 100) / 100;

  // The half-hour that the town has just lived. world tells one town from the
  // next after a reset or import, and at is the real time it stands for.
  function write(town, world, at) {
    const line = {
      v: FORMAT,
      rules: RULES,
      world,
      tick: town.tick,
      at: Math.round(at),
      weather: town.weather,
      event: town.event || undefined,
      lastEvent: town.lastEvent,
      people: town.people.map((a) => [
        a.loc,
        a.activity,
        short(a.mood),
        short(a.energy),
        a.progress,
        a.accomplished,
        a.moodBand || 0,
        // Only a cause from this half-hour. An older one belongs to an earlier line.
        ...(a.cause?.tick === town.tick ? [a.cause.kind, short(a.cause.delta)] : []),
      ]),
      bonds: PAIRS.map((ids) => short(town.rel[T.pair(...ids)])),
    };
    // The town's own records, whole. It keeps only the latest of each itself.
    for (const list of LISTS) {
      const now = (town[list] || []).filter((e) => e.tick === town.tick);
      if (now.length) line[list] = now;
    }
    return JSON.stringify(line);
  }

  // A line with names for its parts. Each resident and rel read like the town's own.
  // The inspection API sends lines already parsed.
  function read(saved) {
    const { people, bonds, ...line } = typeof saved === "string" ? JSON.parse(saved) : saved;
    return {
      event: null,
      social: [],
      chats: [],
      outings: [],
      ...line,
      people: people.map(
        ([loc, activity, mood, energy, progress, accomplished, band, kind, delta]) => ({
          loc,
          activity,
          mood,
          energy,
          progress,
          accomplished,
          ...(band ? { moodBand: band } : {}),
          ...(kind ? { cause: { tick: line.tick, kind, delta } } : {}),
        }),
      ),
      rel: Object.fromEntries(PAIRS.map((ids, i) => [T.pair(...ids), bonds[i]])),
    };
  }

  const api = { FORMAT, RULES, LIMIT, PAGE, write, read };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownHistory = api;
})(globalThis);
