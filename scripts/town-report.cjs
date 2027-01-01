// The report from the private page (public/dev.html) as plain text, for a
// simulated town or a saved file. It never uses a key or the network.
// node scripts/town-report.cjs --seed 7 --days 21 [--for Mara,Finn]
// node scripts/town-report.cjs <export.json> [--for Otto]
// This repository is public: never commit a report or export of the live town.
const fs = require("node:fs"),
  path = require("node:path"),
  { parseArgs } = require("node:util");
const { decodeState } = require("../lib/cloud-town");
const R = require("../public/report"),
  Trends = require("../public/trends");
const T = globalThis.Town;
const usage =
  "Usage: node scripts/town-report.cjs <export.json> or --seed <number> --days <1 to " +
  R.MAX_DAYS +
  ">, with an optional --for <name> or <name,name>";

function run(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { seed: { type: "string" }, days: { type: "string" }, for: { type: "string" } },
  });
  const chosen = (values.for ? values.for.split(",") : []).map((name) =>
    T.PEOPLE.findIndex((p) => p.name.toLowerCase() === name.trim().toLowerCase()),
  );
  if (chosen.includes(-1) || chosen.length > 2 || new Set(chosen).size !== chosen.length)
    throw Error(usage);
  const [file, ...extra] = positionals,
    seed = Number(values.seed),
    days = Number(values.days);
  let town,
    meta,
    trends = [];
  if (file && !extra.length && values.seed === undefined && values.days === undefined) {
    // An export is the town itself. The stored form in tests/saves wraps it.
    const saved = decodeState(fs.readFileSync(file, "utf8").trim());
    town = saved.town || saved;
    if (!T.valid(town)) throw Error("This file is not a town that can be opened.");
    meta = { source: "Saved file " + path.basename(file), clockAsOf: town.lastReal };
  } else if (!file && seed > 0 && Number.isInteger(seed) && days >= 1 && days <= R.MAX_DAYS) {
    const lived = Trends.simulation(seed, days);
    lived.run();
    town = lived.town;
    trends = Trends.text(
      Trends.view(lived.lines, {
        from: 1,
        to: T.day(town),
        chosen,
        daily: Trends.DAILY_TEXT,
      }),
    );
    meta = { source: "Simulated town, seed " + seed, simulated: true, lines: lived.lines.length };
  } else throw Error(usage);
  // A simulated town is never compared with itself.
  const comparison = R.comparison(town, R.others(seed));
  while (!comparison.run());
  return R.text(R.build(town, { meta, chosen, compared: comparison.result() }), trends);
}
if (require.main === module)
  try {
    process.stdout.write(run(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
module.exports = { run };
