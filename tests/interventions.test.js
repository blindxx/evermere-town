const test = require("node:test"),
  assert = require("node:assert/strict");
const { validImport, BASE_MS } = require("../lib/cloud-town");
const { apply, advanceClock } = require("../public/sandbox");
const T = globalThis.Town;

for (const [id, ticks] of Object.entries({
  rain: 3,
  market: 10,
  letter: 6,
  fireflies: 5,
  power: 4,
  puppy: 6,
})) {
  test(id + " uses the same town clock for manual and scheduled events", () => {
    for (const scheduled of [false, true]) {
      let town = T.fresh();
      if (scheduled) {
        town.tick = 48;
        town.plannedEvent = id;
        assert(validImport(town));
        const start = ["power", "fireflies"].includes(id) ? 86 : 64;
        while (town.tick < start) {
          assert.equal(town.event, null);
          T.tick(town);
        }
        assert.equal(town.plannedEvent, undefined);
        assert.equal(town.lastEvent, 0);
      } else {
        assert(T.introduce(town, id));
        assert(!T.introduce(town, "market"));
      }
      assert.equal(town.event.id, id);
      assert.equal(town.event.until, town.tick + ticks);
      const end = town.event.until;
      T.tick(town);
      town = JSON.parse(JSON.stringify(town));
      assert(validImport(town));
      while (town.tick < end - 1) T.tick(town);
      assert.equal(town.event.id, id);
      T.tick(town);
      assert.equal(town.event, null);
      assert(
        !town.people.some((p) =>
          /dry corner|browsing the market|investigating the letter|watching fireflies|holding a candle|looking for the puppy/.test(
            p.activity,
          ),
        ),
      );
      assert.equal(town.news.filter((n) => n.title === T.eventById(id).name).length, 1);
    }
  });
}

test("a midnight roll cannot overwrite an active visit, and catch-up respects pause and speed", () => {
  const town = T.fresh();
  town.tick = 46;
  town.speed = 3;
  T.introduce(town, "puppy");
  town.paused = true;
  const now = town.lastReal;
  assert(!advanceClock(town, now + BASE_MS * 2));
  assert.equal(town.tick, 46);
  town.paused = false;
  advanceClock(town, now + BASE_MS);
  assert.equal(town.tick, 49);
  assert.equal(town.event.id, "puppy");
  advanceClock(town, now + BASE_MS * 2);
  assert.equal(town.event, null);
  assert.equal(town.tick, 52);
});
test("a forced storm restores prior weather unless overridden and invalid schedules are rejected", () => {
  const town = T.fresh();
  town.weather = "Cloudy";
  T.introduce(town, "rain");
  assert.equal(town.weather, "Rain");
  const now = town.lastReal;
  apply(town, { type: "forceEvent", event: "letter" }, now);
  assert.equal(town.weather, "Cloudy");
  assert.equal(town.event.id, "letter");
  apply(town, { type: "forceEvent", event: "rain" }, now);
  apply(town, { type: "weather", weather: "Mist" }, now);
  for (let i = 0; i < 3; i++) T.tick(town);
  assert.equal(town.weather, "Mist");
  assert(!validImport({ ...town, plannedEvent: "unknown" }));
  assert(!validImport({ ...town, event: { id: "rain", previousWeather: "unknown", until: 30 } }));
});
