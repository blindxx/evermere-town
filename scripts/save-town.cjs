// Save a seeded town for tests/saves.test.js, in the form the live town is stored.
// node scripts/save-town.cjs <name> <seed> <days>
// Saved towns are evidence of what a published version wrote, so an existing
// file is never replaced. Never use the live town: this repository is public.
const fs = require("node:fs"),
  path = require("node:path");
const { encodeState, validImport } = require("../lib/cloud-town");
const { seeded } = require("../tests/support/random");
const T = globalThis.Town;
const [name, seed, days] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name || "") || !(Number(seed) > 0) || !(Number(days) > 0))
  throw Error("Usage: node scripts/save-town.cjs <name> <seed> <days>");
Math.random = seeded(Number(seed));
const town = T.fresh();
town.lastReal = Date.UTC(2026, 11, 31);
for (let i = 0; i < Number(days) * 48; i++) T.tick(town);
if (!validImport(town)) throw Error("This town would not load.");
const file = path.join(__dirname, "../tests/saves", name + ".txt");
fs.writeFileSync(file, encodeState({ revision: 0, town, requests: [] }) + "\n", { flag: "wx" });
console.log("Saved " + path.basename(file) + ", day " + T.day(town) + ".");
