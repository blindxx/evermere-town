(function (root) {
  const chronicle = root.TownChronicle || require("./chronicle.js");
  const LOC = {
    square: { name: "Bellflower Square", x: 498, y: 326, icon: "⛲" },
    bakery: { name: "Crumb & Clover", x: 292, y: 220, icon: "🥐" },
    garden: { name: "Sunpatch Garden", x: 731, y: 202, icon: "🌻" },
    workshop: { name: "The Tinkery", x: 228, y: 413, icon: "🔧" },
    library: { name: "The Book Nook", x: 708, y: 401, icon: "📚" },
    river: { name: "Whisperbank", x: 505, y: 525, icon: "🌊" },
    inn: { name: "Firefly Inn", x: 498, y: 137, icon: "☕" },
    home0: { name: "Mara's cottage", x: 103, y: 177 },
    home1: { name: "Finn's cottage", x: 94, y: 472 },
    home2: { name: "Juniper's cottage", x: 862, y: 138 },
    home3: { name: "Otto's cottage", x: 113, y: 320 },
    home4: { name: "Bea's cottage", x: 881, y: 431 },
    home5: { name: "Pip's cottage", x: 863, y: 310 },
  };
  // One definition for each neighbor. Saves depend on this order.
  // Rates in a routine are per half-hour, and recovery pulls toward a personal resting
  // mood. A late habit can be chosen once, at bedtime, never rerolled each half-hour.
  // A pastime belongs to that neighbor alone, and turns up in free time at its place.
  // Named traits, so that no rule depends on a neighbor's number:
  //   solitary   time alone lifts their mood
  //   restless   repeating an activity wears on them more
  //   crowdShy   arriving at a busy market is too much
  //   rainproof  rain outdoors bothers them less
  // umbrella is how likely they are to carry one on a Content day, in ordinary rain and in a
  // rainstorm. It only shows on the map. See hasUmbrella.
  const PEOPLE = [
    {
      name: "Mara",
      role: "Baker",
      icon: "🥐",
      color: "#d79a72",
      hair: "#a94d35",
      trait: "Generous · stubborn",
      bio: "Believes there is no sorrow a warm loaf cannot soften. Hates wasting anything.",
      job: "bakery",
      favorite: "square",
      social: 0.83,
      temper: 0.43,
      umbrella: { rain: 0.75, storm: 0.9 },
      goal: "Perfect a signature honey loaf",
      work: [
        "kneading dough",
        "testing a honey loaf",
        "packing warm rolls",
        "cooling loaves by the door",
      ],
      pastime: "feeding crumbs to the birds",
      project: "the honey loaf",
      achievement: "Mara's signature honey loaf emerges from the oven to rave reviews.",
      routine: {
        base: 69,
        recovery: 0.067,
        joy: 7,
        setback: 16,
        repeatSetback: 12,
        bed: 21,
        wake: 5.5,
        rest: 5,
        drain: 2.3,
        early: "stopping for an early tea",
      },
    },
    {
      name: "Finn",
      role: "Fisher",
      icon: "🐟",
      color: "#6596a0",
      hair: "#5a4638",
      trait: "Quiet · observant",
      bio: "Keeps a pocket full of river stones and remembers the things others forget.",
      job: "river",
      favorite: "inn",
      social: 0.42,
      temper: 0.14,
      umbrella: { rain: 0.05, storm: 0.2 },
      goal: "Find the river's legendary blue fish",
      work: ["casting a line", "watching kingfishers", "comparing river stones", "mending a net"],
      pastime: "whittling a wooden fish",
      project: "the search for the blue fish",
      achievement: "Finn caught a remarkable blue fish, sketched it, and released it.",
      solitary: true,
      routine: {
        base: 67,
        recovery: 0.075,
        joy: 6,
        setback: 10,
        bed: 21,
        wake: 5,
        rest: 5,
        drain: 2.1,
        early: "stopping for an early tea",
      },
    },
    {
      name: "Juniper",
      role: "Gardener",
      icon: "🌻",
      color: "#8caa6d",
      hair: "#754d34",
      trait: "Optimistic · impulsive",
      bio: "Plants seeds everywhere, including in boots. Thinks every problem deserves a flower.",
      job: "garden",
      favorite: "river",
      social: 0.74,
      temper: 0.28,
      umbrella: { rain: 0.05, storm: 0.15 },
      goal: "Grow a garden everyone can share",
      work: ["planting bulbs", "watering seedlings", "saving seeds", "planting seeds in old boots"],
      pastime: "picking wildflowers",
      project: "the community garden",
      achievement: "Juniper opens a new community flower bed to everyone.",
      rainproof: true,
      routine: {
        base: 73,
        recovery: 0.083,
        joy: 10,
        setback: 10,
        bed: 22,
        wake: 6,
        rest: 5,
        drain: 2.3,
        late: "tending the moonflowers",
      },
    },
    {
      name: "Otto",
      role: "Inventor",
      icon: "🛠",
      color: "#c4a067",
      hair: "#675e53",
      trait: "Curious · prickly",
      bio: "Fixes broken clocks and creates inventions nobody asked for. Secretly loves compliments.",
      job: "workshop",
      favorite: "garden",
      social: 0.36,
      temper: 0.76,
      umbrella: { rain: 0.25, storm: 0.7 },
      goal: "Build a self-ringing weather bell",
      work: [
        "sorting brass gears",
        "testing a contraption",
        "sketching blueprints",
        "tuning the weather bell",
      ],
      pastime: "winding up a tin bird",
      project: "the weather bell",
      achievement: "Otto's self-ringing bell actually works. Mostly.",
      routine: {
        base: 67,
        recovery: 0.06,
        joy: 7,
        setback: 12,
        bed: 23,
        wake: 7,
        rest: 5,
        drain: 2.2,
        late: "tinkering by lamplight",
      },
    },
    {
      name: "Bea",
      role: "Librarian",
      icon: "📚",
      color: "#a88cb4",
      hair: "#4d3a44",
      trait: "Thoughtful · orderly",
      bio: "Collects stories, straightens crooked signs, and knows more gossip than she admits.",
      job: "library",
      favorite: "inn",
      social: 0.63,
      temper: 0.37,
      umbrella: { rain: 0.8, storm: 0.9 },
      goal: "Write the first history of Evermere",
      work: [
        "cataloguing books",
        "writing town history",
        "mending old pages",
        "straightening crooked signs",
      ],
      pastime: "jotting down gossip",
      project: "the town history",
      achievement: "Bea completes a new volume of the town's history.",
      solitary: true,
      crowdShy: true,
      routine: {
        base: 68,
        recovery: 0.072,
        joy: 7,
        setback: 12,
        bed: 22.5,
        wake: 6.5,
        rest: 5,
        drain: 2.1,
        late: "reading by lamplight",
      },
    },
    {
      name: "Pip",
      role: "Wanderer",
      icon: "🪁",
      color: "#dfb45f",
      hair: "#bf7742",
      trait: "Playful · adventurous",
      bio: "An enthusiastic explorer with a knack for losing things and finding better ones.",
      job: "square",
      favorite: "river",
      social: 0.93,
      temper: 0.49,
      umbrella: { rain: 0.2, storm: 0.6 },
      goal: "Map every secret corner of town",
      work: [
        "drawing a treasure map",
        "looking for lost buttons",
        "inventing a game",
        "building a kite",
      ],
      pastime: "flying a kite",
      project: "the map of Evermere",
      achievement: "Pip reveals a new hidden corner on the secret map.",
      restless: true,
      routine: {
        base: 71,
        recovery: 0.08,
        joy: 11,
        setback: 11,
        bed: 22,
        wake: 6.5,
        rest: 5.5,
        drain: 2.25,
        late: "mapping the moonlit square",
      },
    },
  ];
  const freePlaces = ["square", "inn", "river", "garden", "library"],
    townPlaces = Object.keys(LOC).filter((loc) => !loc.startsWith("home"));
  // One definition for each activity. Its text is its permanent name: visitors read it, and
  // saves and recorded history keep it. So add new ones, and never reword or remove one.
  //   kind    work, rest, late (in the quiet hours), event (only during its event),
  //           free (picked for free time), pastime (free time of one neighbor) or other
  //   places  where it can happen. "home" is the neighbor's own cottage
  //   inside  it happens indoors. Visitors to the inn, bakery and library stay out front
  //   from    the hour when it can begin
  //   until   the hour when it ends, on the same day. It cannot pass midnight
  //   weather the kinds of weather it needs. It ends when they do
  const DAYLIGHT = { from: 6, until: 19 },
    DRY = ["Clear", "Cloudy", "Mist"];
  const ACTIVITIES = {
    "kneading dough": { kind: "work", places: ["bakery"], inside: true },
    "testing a honey loaf": { kind: "work", places: ["bakery"], inside: true },
    "packing warm rolls": { kind: "work", places: ["bakery"], inside: true },
    "cooling loaves by the door": { kind: "work", places: ["bakery"], weather: DRY },
    "casting a line": { kind: "work", places: ["river"] },
    "watching kingfishers": { kind: "work", places: ["river"] },
    "comparing river stones": { kind: "work", places: ["river"] },
    "mending a net": { kind: "work", places: ["river"] },
    "planting bulbs": { kind: "work", places: ["garden"] },
    "watering seedlings": { kind: "work", places: ["garden"] },
    "saving seeds": { kind: "work", places: ["garden"] },
    "planting seeds in old boots": { kind: "work", places: ["garden"] },
    "sorting brass gears": { kind: "work", places: ["workshop"], inside: true },
    "testing a contraption": { kind: "work", places: ["workshop"], inside: true },
    "sketching blueprints": { kind: "work", places: ["workshop"], inside: true },
    "tuning the weather bell": { kind: "work", places: ["workshop"] },
    "cataloguing books": { kind: "work", places: ["library"], inside: true },
    "writing town history": { kind: "work", places: ["library"], inside: true },
    "mending old pages": { kind: "work", places: ["library"], inside: true },
    "straightening crooked signs": { kind: "work", places: ["library"] },
    "drawing a treasure map": { kind: "work", places: ["square"] },
    "looking for lost buttons": { kind: "work", places: ["square"] },
    "inventing a game": { kind: "work", places: ["square"] },
    "building a kite": { kind: "work", places: ["square"] },

    "sleeping at home": { kind: "rest", places: ["home"], inside: true },
    "napping at home": { kind: "rest", places: ["home"], inside: true },
    // Only in saves from before neighbors had their own bedtimes.
    "resting at home": { kind: "rest", places: ["home"], inside: true },

    "tinkering by lamplight": { kind: "late", places: ["workshop"], inside: true },
    "reading by lamplight": { kind: "late", places: ["library"], inside: true },
    "mapping the moonlit square": { kind: "late", places: ["square"] },
    "tending the moonflowers": { kind: "late", places: ["garden"] },
    "taking a walk in the moonlight": { kind: "late", places: ["square"] },

    "sharing a dry corner": { kind: "event", places: ["inn"], inside: true },
    "browsing the market": { kind: "event", places: ["square"] },
    "investigating the letter": { kind: "event", places: ["library"] },
    "watching fireflies": { kind: "event", places: ["river"] },
    "holding a candle": { kind: "event", places: ["inn"], inside: true },
    "looking for the puppy": { kind: "event", places: ["garden"] },
    // Only while an old save finishes its kitten visit.
    "looking for the kitten": { kind: "event", places: ["garden"] },

    // Free time picks at random from those at one place that suit the hour and weather.
    "strolling around": { kind: "free", places: ["square"] },
    "watching the fountain": { kind: "free", places: ["square"] },
    "tossing a coin in the fountain": { kind: "free", places: ["square"] },
    "drinking tea": { kind: "free", places: ["inn"] },
    "listening to conversation": { kind: "free", places: ["inn"] },
    "reading the Evermere Post": { kind: "free", places: ["inn"] },
    "skipping stones": { kind: "free", places: ["river"] },
    "enjoying the water": { kind: "free", places: ["river"] },
    "floating a paper boat": { kind: "free", places: ["river"], weather: DRY },
    "admiring flowers": { kind: "free", places: ["garden"] },
    "enjoying the fresh air": { kind: "free", places: ["garden"] },
    "counting butterflies": { kind: "free", places: ["garden"], ...DAYLIGHT, weather: DRY },
    "listening to the crickets": { kind: "free", places: ["garden"], from: 19, weather: DRY },
    "reading a book": { kind: "free", places: ["library"] },
    "looking through old maps": { kind: "free", places: ["library"] },
    "sketching the rooftops": { kind: "free", places: ["library"], weather: DRY },
    "watching the stars": {
      kind: "free",
      places: ["square", "river"],
      from: 20,
      weather: ["Clear"],
    },

    "feeding crumbs to the birds": {
      kind: "pastime",
      places: ["square"],
      ...DAYLIGHT,
      weather: DRY,
    },
    "whittling a wooden fish": { kind: "pastime", places: ["inn"] },
    "picking wildflowers": { kind: "pastime", places: ["river"], ...DAYLIGHT, weather: DRY },
    "winding up a tin bird": { kind: "pastime", places: ["garden"], ...DAYLIGHT, weather: DRY },
    "jotting down gossip": { kind: "pastime", places: ["inn"] },
    "flying a kite": { kind: "pastime", places: ["river"], ...DAYLIGHT, weather: DRY },

    "stopping for an early tea": { kind: "other", places: ["inn"], until: 6 },
    "starting the day": { kind: "other", places: ["inn", "square", "river", "garden"] },
    "stopping by for a warm roll": { kind: "other", places: ["bakery"], until: 10 },
    "taking a lunch break": { kind: "other", places: ["bakery", "inn"] },
    "looking for a friend": { kind: "other", places: townPlaces },
    "taking some space": { kind: "other", places: freePlaces },
    "celebrating Founders’ Day": { kind: "other", places: ["square"], until: 19 },
    // Only from the sandbox tools.
    "out for a visit": { kind: "other", places: townPlaces },
    "gathering in the square": { kind: "other", places: ["square"] },
  };
  // "joining" a tradition, "exploring" a place and any other text have no definition.
  // They are shown as written, and no rule expects anything of them.
  const undefinedActivity = { kind: "other", places: [] };
  function activityInfo(text) {
    return Object.hasOwn(ACTIVITIES, text) ? ACTIVITIES[text] : undefinedActivity;
  }
  // A choice is a place and an activity. This is the choice of one that has a single place.
  const only = (text) => [ACTIVITIES[text].places[0], text];
  // Whether the hour and weather allow something that needs them.
  const suits = (s, { from, until, weather }) =>
    !(hour(s) < from || hour(s) >= until || (weather && !weather.includes(s.weather)));
  const freeTime = {};
  for (const [text, { kind, places }] of Object.entries(ACTIVITIES))
    if (kind === "free") for (const loc of places) (freeTime[loc] ??= []).push(text);
  const EVENTS = [
    {
      id: "rain",
      ticks: 3,
      icon: "🌧",
      name: "Sudden rainstorm",
      desc: "Rain sends the neighbors searching for shelter.",
      weather: "Rain",
    },
    {
      id: "market",
      ticks: 10,
      icon: "🧺",
      name: "Traveling market",
      desc: "A cart full of unusual trinkets rolls into the square.",
    },
    {
      id: "letter",
      ticks: 6,
      icon: "✉",
      name: "Mysterious letter",
      desc: "An unsigned letter appears at the library, inviting anyone curious to solve a riddle.",
    },
    {
      id: "fireflies",
      ticks: 5,
      icon: "✨",
      name: "Firefly night",
      desc: "Hundreds of fireflies appear along the river. Someone has brought a lantern.",
    },
    {
      id: "power",
      ticks: 4,
      icon: "🕯",
      name: "Lights go out",
      desc: "The whole town loses power. Neighbors light candles and gather at the inn.",
    },
    {
      id: "puppy",
      ticks: 6,
      icon: "🐶",
      name: "Stray puppy",
      desc: "A floppy-eared puppy peeks out from the garden, its tail brushing the flowers.",
    },
  ];
  // Let an in-progress kitten visit finish as recorded. Only puppies start now.
  const legacyKitten = {
    id: "kitten",
    icon: "🐈",
    name: "Stray kitten",
    desc: "A tiny ginger kitten is spotted near the garden, looking very pleased with itself.",
  };
  function eventById(id) {
    return id === "kitten" ? legacyKitten : EVENTS.find((e) => e.id === id);
  }
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
    pick = (a) => a[Math.floor(Math.random() * a.length)],
    chance = (p) => Math.random() < p;
  const pair = (a, b) => [Math.min(a, b), Math.max(a, b)].join("-");
  const day = (s) => Math.floor(s.tick / 48) + 1,
    hour = (s) => (s.tick % 48) / 2;
  function story(s, title, body, kind = "Around town", ids = [], socialId) {
    s.news.unshift({
      id: ++s.seq,
      day: day(s),
      hour: hour(s),
      title,
      body,
      kind,
      ...(socialId ? { socialId } : {}),
    });
    if (s.news.length > 600) s.news.length = 600;
    ids.forEach((i) => remember(s, i, body, socialId));
  }
  function remember(s, i, t, socialId) {
    let m = s.people[i].mem;
    m.unshift({ day: day(s), text: t, ...(socialId ? { socialId } : {}) });
    if (m.length > 35) m.length = 35;
    return m[0];
  }
  function fresh() {
    let s = {
      version: 1,
      tick: 16,
      seq: 0,
      lastReal: Date.now(),
      paused: false,
      speed: 1,
      weather: "Clear",
      event: null,
      lastEvent: 0,
      news: [],
      traditions: [],
      interactions: {},
      rel: {},
      people: PEOPLE.map((p, i) => ({
        loc: p.job,
        activity: pick(p.work),
        energy: 80,
        mood: 65,
        progress: 0,
        accomplished: 0,
        mem: [],
        lastSocial: 0,
      })),
    };
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) s.rel[pair(i, j)] = Math.floor(Math.random() * 23) - 5;
    s.rel["0-2"] = 22;
    s.rel["1-4"] = 18;
    s.rel["3-5"] = -8;
    story(
      s,
      "A little town wakes up",
      "Six neighbors begin a new chapter in Evermere. Mara has opened the bakery, the river is glinting, and nobody knows quite what today will bring.",
      "First edition",
    );
    return s;
  }
  // What neighbors found at each place. Being there is the activity "joining" and its name.
  const TRADITIONS = {
    square: "Fountain wishes",
    bakery: "The shared loaf",
    garden: "Seed-swap afternoon",
    workshop: "Make-do club",
    library: "The secret story circle",
    river: "Whisperbank lantern walk",
    inn: "Teatime tales",
  };
  const moodLabels = ["Grumpy", "Uneasy", "Quiet", "Content", "Delighted"];
  const thresholds = [25, 45, 65, 85];
  const buffer = 2;
  function rawMood(score) {
    return moodLabels[thresholds.filter((t) => score >= t).length];
  }
  // Store only a label held just across a boundary. Old saves need no migration.
  function withinBuffer(score, label) {
    const i = moodLabels.indexOf(label);
    if (i < 0) return false;
    const lower = thresholds[i - 1] ?? -Infinity,
      upper = thresholds[i] ?? Infinity;
    return (score >= lower - buffer && score < lower) || (score >= upper && score < upper + buffer);
  }
  function mood(p) {
    return p.moodBand !== undefined && withinBuffer(p.mood, p.moodBand)
      ? p.moodBand
      : rawMood(p.mood);
  }
  // Whether someone carries an umbrella where they are now, or on the way there. Their habit
  // gives the chance on a Content day. Each step of mood below that adds to it, and the step
  // above takes some away, but nobody always or never has one. The roll is the same all day at
  // one place, so an umbrella only opens or closes there when their mood or the kind of rain
  // changes. Every device gets the same sum, and it never uses the town's random numbers.
  function hasUmbrella(s, i) {
    if (s.weather !== "Rain") return false;
    const { rain, storm } = PEOPLE[i].umbrella,
      a = s.people[i],
      steps = moodLabels.indexOf("Content") - moodLabels.indexOf(mood(a)),
      chance = (s.event?.id === "rain" ? storm : rain) + steps * 0.1;
    let n = (day(s) * 64 + Object.keys(LOC).indexOf(a.loc)) * 8 + i;
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
    return ((n ^ (n >>> 15)) >>> 0) / 2 ** 32 < Math.min(0.95, Math.max(0.05, chance));
  }
  const significant = new Set(["dispute", "repair", "apology", "achievement"]);
  function settleLabel(a, before, changes) {
    delete a.moodBand;
    if (!withinBuffer(a.mood, before.label)) return;
    // An opposing event must not release a held label in the wrong direction.
    const direction = moodLabels.indexOf(rawMood(a.mood)) - moodLabels.indexOf(before.label);
    if (
      (a.mood - before.mood) * direction <= 0 ||
      !changes.some((c) => significant.has(c.kind) && c.delta * direction > 0)
    ) {
      a.moodBand = before.label;
    }
  }
  function relation(n) {
    return n >= 65
      ? "Dear friends"
      : n >= 35
        ? "Friends"
        : n >= 10
          ? "Warm"
          : n >= -10
            ? "Acquainted"
            : n >= -35
              ? "Tense"
              : "Rivals";
  }
  // Entries are oldest first. A gathering or midnight adjustment has many
  // bond changes but only one cause. No reconstruction from old prose.
  const HISTORY_LIMIT = 128;
  function record(s, kind, ids, loc, topic, bonds, extra = {}) {
    const entry = {
      id: (s.socialSeq ?? 0) + 1,
      tick: s.tick,
      kind,
      ids,
      loc,
      topic,
      bonds,
      ...extra,
    };
    s.socialSeq = entry.id;
    const history = (s.social ??= []);
    history.push(entry);
    if (history.length > HISTORY_LIMIT) history.shift();
    return entry;
  }
  function bond(s, i, j, amount) {
    const k = pair(i, j),
      old = s.rel[k],
      next = clamp(old + amount, -100, 100);
    s.rel[k] = next;
    return [Math.min(i, j), Math.max(i, j), old, next];
  }
  function milestone([i, j, old, next]) {
    const names = PEOPLE[i].name + " and " + PEOPLE[j].name;
    if (old < 35 && next >= 35) return names + " became friends";
    if (old < 65 && next >= 65) return names + " became dear friends";
    if (old >= -35 && next < -35) return names + " became rivals";
    return "";
  }
  function recentDispute(s, i, j) {
    const history = s.social || [];
    for (let n = history.length - 1; n >= 0; n--) {
      const e = history[n];
      if (s.tick - e.tick > 48) break;
      if (!e.ids.includes(i) || !e.ids.includes(j)) continue;
      if (e.kind === "repair") break;
      if (e.kind === "dispute") return e;
    }
    return null;
  }
  function freeChoice(s, i, choice) {
    const [loc] = choice,
      p = PEOPLE[i],
      a = s.people[i];
    for (let j = 0; j < s.people.length; j++) {
      if (j === i || s.people[j].loc !== loc) continue;
      const dispute = recentDispute(s, i, j);
      if (
        !dispute ||
        s.social.some((e) => e.kind === "space" && e.source === dispute.id && e.ids[0] === i)
      )
        continue;
      const score = s.rel[pair(i, j)];
      const odds = clamp(
        0.32 +
          p.temper * 0.27 -
          p.social * 0.18 -
          score / 400 +
          (100 - a.mood) / 550 +
          (100 - a.energy) / 700,
        0.1,
        0.8,
      );
      if (!chance(odds)) continue;
      const alternate = pick(freePlaces.filter((place) => place !== loc));
      const entry = record(
        s,
        "space",
        [i, j],
        alternate,
        dispute.topic,
        [[Math.min(i, j), Math.max(i, j), score, score]],
        {
          source: dispute.id,
          from: loc,
          odds,
          energy: [a.energy],
          moods: [[a.mood, a.mood]],
        },
      );
      remember(
        s,
        i,
        p.name +
          " chose " +
          LOC[alternate].name +
          " instead of " +
          LOC[loc].name +
          " to give " +
          PEOPLE[j].name +
          " space after their disagreement about " +
          dispute.topic +
          ".",
        entry.id,
      );
      return [alternate, "taking some space"];
    }
    return choice;
  }
  function drift(s) {
    const changes = [];
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) {
        const old = s.rel[pair(i, j)],
          next = Math.round(old * 0.97);
        if (next !== old) changes.push(bond(s, i, j, next - old));
      }
    if (changes.length) record(s, "drift", [], null, "Midnight drift", changes);
  }
  function gathering(s, t, ids) {
    const changes = [];
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) changes.push(bond(s, ids[i], ids[j], 4));
    const e = record(s, "gathering", ids, t.loc, t.name, changes, {
      moods: ids.map((i) => [s.people[i].mood, s.people[i].mood]),
    });
    const text =
      ids.map((i) => PEOPLE[i].name).join(", ") +
      " gathered at " +
      LOC[t.loc].name +
      " for " +
      t.name +
      ".";
    story(s, t.name + " brings neighbors together", text, "Town traditions", ids, e.id);
    for (const change of changes) {
      const headline = milestone(change);
      if (headline)
        story(
          s,
          headline,
          headline + " while celebrating " + t.name + " at " + LOC[t.loc].name + ".",
          "Connections",
          [],
          e.id,
        );
    }
  }
  function endEvent(s) {
    if (s.event?.id === "rain" && s.event.previousWeather && s.weather === "Rain")
      s.weather = s.event.previousWeather;
    s.event = null;
  }
  function beginEvent(s, e, kind) {
    endEvent(s);
    s.event = { id: e.id, until: s.tick + e.ticks };
    if (e.weather) {
      s.event.previousWeather = s.weather;
      s.weather = e.weather;
    }
    story(s, e.name, e.desc, kind);
  }
  function introduce(s, id) {
    const e = EVENTS.find((x) => x.id === id);
    if (!e || s.lastEvent === day(s)) return false;
    s.lastEvent = day(s);
    beginEvent(s, e, "A little intervention");
    return true;
  }
  function advanceEvents(s, h) {
    if (s.event && s.tick >= s.event.until) endEvent(s);
    if (h === 0) {
      drift(s);
      const weather = pick(["Clear", "Clear", "Cloudy", "Mist", "Rain", "Clear"]);
      if (s.event?.previousWeather) s.event.previousWeather = weather;
      else s.weather = weather;
      // Keep the daily roll, but wait until residents are awake to start a short event.
      if (chance(0.45)) s.plannedEvent = pick(EVENTS).id;
      else delete s.plannedEvent;
    }
    if (!s.plannedEvent || h !== (["power", "fireflies"].includes(s.plannedEvent) ? 19 : 8)) return;
    const e = eventById(s.plannedEvent);
    delete s.plannedEvent;
    if (!s.event && e) beginEvent(s, e, "Chance encounter");
  }
  // Four 20-day seasons. The town holiday never reserves a resident tradition slot.
  const YEAR_DAYS = 80;
  function foundersDay(s) {
    return {
      name: "Founders’ Day",
      loc: "square",
      first: 1,
      every: YEAR_DAYS,
      hour: 17.5,
      last: s.founding?.last ?? 0,
      gatherings: s.founding?.gatherings ?? 0,
    };
  }
  function celebrating(s) {
    return (day(s) - 1) % YEAR_DAYS === 0 && hour(s) >= 17.5 && hour(s) < 19;
  }
  const eventActivities = {
    rain: only("sharing a dry corner"),
    market: only("browsing the market"),
    letter: only("investigating the letter"),
    fireflies: only("watching fireflies"),
    power: only("holding a candle"),
    puppy: only("looking for the puppy"),
    kitten: only("looking for the kitten"),
  };
  // What belongs to an event can happen only while that event is on.
  function canHappen(s, activity) {
    return (
      activityInfo(activity).kind !== "event" || activity === eventActivities[s.event?.id]?.[1]
    );
  }
  const walk = "taking a walk in the moonlight";
  // From its second meeting on, a tradition gathers for an hour and a half.
  const underWay = (s, t) =>
    day(s) > t.first &&
    day(s) % t.every === t.first % t.every &&
    hour(s) >= t.hour &&
    hour(s) < t.hour + 1.5;
  function restChoice(s, i) {
    const a = s.people[i],
      r = PEOPLE[i].routine,
      h = hour(s);
    if (h >= r.bed || h < r.wake) {
      if (r.late && a.energy >= 17) {
        if (h === r.bed) {
          const roll = Math.random();
          if (roll < 0.08) return only(walk);
          if (roll < 0.22) return only(r.late);
        } else if (h >= r.bed || h < 1.5) {
          if (a.activity === walk) return only(walk);
          if (a.activity === r.late) return only(r.late);
        } else if (h < 5 && a.activity === "sleeping at home" && a.energy >= 50 && chance(0.018)) {
          return only(walk);
        }
      }
      return ["home" + i, "sleeping at home"];
    }
    if (a.activity === "sleeping at home" && a.energy < 78) return ["home" + i, a.activity];
    // A short night can catch up with a resident in the afternoon.
    if (
      a.energy < 17 ||
      (h >= 12 && h < 16.5 && a.energy < 39) ||
      (a.activity === "napping at home" && a.energy < 60)
    )
      return ["home" + i, "napping at home"];
    return null;
  }
  function chooseActivity(s, i, staged, held) {
    const a = s.people[i],
      now = activityInfo(a.activity),
      h = hour(s);
    if (staged?.ids.includes(i)) return [staged.loc, "out for a visit"];
    if (held?.[i] && canHappen(s, held[i][1])) return held[i];
    const rest = restChoice(s, i);
    if (rest) return rest;
    const joined = s.traditions.find((t) => a.activity === "joining " + t.name);
    if (
      a.loc.startsWith("home") ||
      now.kind === "late" ||
      !suits(s, now) ||
      !canHappen(s, a.activity) ||
      (joined && !underWay(s, joined)) ||
      h === 12 ||
      h === 14 ||
      h === 17.5 ||
      (s.event && chance(0.65)) ||
      chance(0.28)
    )
      return destination(s, i);
    return [a.loc, a.activity];
  }
  const influences = [
    "progress",
    "setback",
    "achievement",
    "solitude",
    "loneliness",
    "boredom",
    "favorite",
    "bustle",
    "rain",
    "fatigue",
    "rest",
    "moment",
    "dispute",
    "apology",
    "repair",
  ];
  function feel(s, i, kind, amount, changes) {
    const a = s.people[i],
      before = a.mood;
    a.mood = clamp(before + amount, 0, 100);
    const delta = a.mood - before;
    if (delta) changes[i].push({ kind, delta });
    // Retain only the largest actual change of the latest affected tick.
    if (delta && (a.cause?.tick !== s.tick || Math.abs(delta) > Math.abs(a.cause.delta)))
      a.cause = { tick: s.tick, kind, delta };
  }
  function validRoutine(s, a) {
    if (
      a.lastStall !== undefined &&
      (!Number.isSafeInteger(a.lastStall) || !inRange(a.lastStall, 0, s.tick))
    )
      return false;
    if (a.moodBand !== undefined && !withinBuffer(a.mood, a.moodBand)) return false;
    const c = a.cause;
    return (
      (a.alone === undefined || (Number.isInteger(a.alone) && inRange(a.alone, 0, 48))) &&
      (a.repeating === undefined ||
        (Number.isInteger(a.repeating) && inRange(a.repeating, 0, 48))) &&
      (c === undefined ||
        (c &&
          Object.keys(c).length === 3 &&
          influences.includes(c.kind) &&
          Number.isSafeInteger(c.tick) &&
          inRange(c.tick, Math.max(0, s.tick - 5), s.tick) &&
          inRange(c.delta, -100, 100) &&
          c.delta !== 0))
    );
  }
  function routineMood(s, i, same, changes) {
    const a = s.people[i],
      p = PEOPLE[i],
      r = p.routine,
      home = a.loc.startsWith("home");
    if (a.cause && s.tick - a.cause.tick >= 6) delete a.cause;
    const settling = (r.base - a.mood) * r.recovery;
    a.mood += settling;
    if (settling) changes[i].push({ kind: "settling", delta: settling });
    const exertion = p.work.includes(a.activity) ? 0.45 : 0;
    a.energy = clamp(a.energy + (home ? r.rest : -r.drain - exertion), 0, 100);
    a.alone =
      !home && !s.people.some((b) => b !== a && b.loc === a.loc)
        ? Math.min(48, (a.alone ?? 0) + 1)
        : 0;
    a.repeating = !home && same ? Math.min(48, (a.repeating ?? 0) + 1) : 0;
    if (home) {
      if (a.mood < r.base) feel(s, i, "rest", Math.min(1.5, r.base - a.mood), changes);
      return;
    }
    if (a.alone >= 6 && p.social > 0.65) feel(s, i, "loneliness", -4 * p.social, changes);
    if (a.alone >= 2 && p.solitary && a.alone % 3 === 2) feel(s, i, "solitude", 3, changes);
    if (a.repeating >= 5 && !p.work.includes(a.activity))
      feel(s, i, "boredom", p.restless ? -5 : -2, changes);
    if (p.crowdShy && a.activity === "browsing the market" && !same)
      feel(s, i, "bustle", -5, changes);
    if (!same && a.loc === p.favorite) feel(s, i, "favorite", r.joy / 2, changes);
    if (s.weather === "Rain" && ["square", "river", "garden"].includes(a.loc))
      feel(s, i, "rain", p.rainproof ? -1 : -3, changes);
    if (a.energy < 35) feel(s, i, "fatigue", a.energy < 20 ? -5 : -2, changes);
  }
  function quietOpening(s) {
    return day(s) === 1 && !s.event && !s.chats?.length && !s.social?.length && !s.outings?.length;
  }
  function freeActivity(s, i, loc) {
    const { pastime } = PEOPLE[i],
      fits = (text) => ACTIVITIES[text].places.includes(loc) && suits(s, ACTIVITIES[text]);
    // At its own place, about half of that neighbor's free time.
    if (fits(pastime) && chance(0.5)) return pastime;
    return pick(freeTime[loc].filter(fits));
  }
  function destination(s, i) {
    let p = PEOPLE[i],
      h = hour(s);
    if (celebrating(s)) return only("celebrating Founders’ Day");
    let e = s.event?.id;
    if (e && chance(0.72)) {
      return eventActivities[e];
    }
    let tradition = s.traditions.find((t) => underWay(s, t));
    if (tradition && chance(0.85)) return [tradition.loc, "joining " + tradition.name];
    // On a quiet first morning an already wandering neighbor may visit the bakery.
    if (h >= 9 && h < 10 && p.job !== "bakery" && quietOpening(s) && chance(0.45))
      return only("stopping by for a warm roll");
    if (h < 6 && p.routine.early) return chance(0.28) ? only(p.routine.early) : [p.job, p.work[0]];
    if (h < 8) return [chance(0.55) ? "inn" : p.favorite, "starting the day"];
    if (h < 12 || (h >= 14 && h < 17.5)) {
      if (chance(0.82)) return [p.job, pick(p.work.filter((text) => suits(s, ACTIVITIES[text])))];
    }
    if (h >= 12 && h < 14) {
      return [chance(0.55) ? "bakery" : "inn", "taking a lunch break"];
    }
    let candidates = s.people
      .map((x, j) => j)
      .filter((j) => j !== i && s.rel[pair(i, j)] > 34 && !s.people[j].loc.startsWith("home"));
    if (candidates.length && chance(0.45 * p.social)) {
      return freeChoice(s, i, [s.people[pick(candidates)].loc, "looking for a friend"]);
    }
    let dest = pick([p.favorite, p.favorite, "square", "inn", "river", "garden", "library"]);
    return freeChoice(s, i, [dest, freeActivity(s, i, dest)]);
  }
  const moments = {
    square: [
      "invented a silly fountain game",
      "shared a piece of good news",
      "watched clouds and made up names for them",
    ],
    bakery: [
      "split the last cinnamon roll",
      "helped carry a tray of fresh bread",
      "exchanged a treasured recipe",
    ],
    garden: [
      "planted a row of flowers together",
      "saved a wilting seedling",
      "debated the merits of sunflowers",
    ],
    workshop: [
      "repaired a tiny music box",
      "laughed at an invention that went wrong",
      "found a surprising use for a broken gear",
    ],
    library: [
      "discovered an anonymous note in a book",
      "read aloud from an old travel journal",
      "traded book recommendations",
    ],
    river: [
      "held a pebble-skipping contest",
      "watched a heron in comfortable silence",
      "discovered a smooth heart-shaped stone",
    ],
    inn: ["shared a pot of tea", "invented a peculiar toast", "swapped childhood stories"],
  };
  // Friendly moments that need a certain hour or weather. The others fit any.
  const momentNeeds = {
    "watched clouds and made up names for them": { ...DAYLIGHT, weather: ["Clear", "Cloudy"] },
    "planted a row of flowers together": DAYLIGHT,
  };
  const special = {
    rain: "shared an umbrella and laughed at the puddles",
    market: "bought matching little wooden charms",
    letter: "pieced together a clue in the strange letter",
    fireflies: "made paper lanterns and watched the fireflies",
    power: "told stories together by candlelight",
    puppy: "coaxed the shy puppy closer with a gentle whistle",
    kitten: "coaxed the little kitten out with scraps of food",
  };
  // A response version is part of a saved encounter. Never retune a published
  // table or its bonuses. Add a new version for future changes to social effects.
  const responses = {
    1: { joy: [7, 6, 10, 7, 7, 11], dispute: [14, 11, 12, 18, 13, 15] },
    2: { joy: [7, 6, 10, 7, 7, 11], dispute: [14, 11, 15, 18, 13, 15] },
  };
  const currentResponse = 2;
  function encounterLift(version, kind, id, bondBefore) {
    const r = responses[version];
    if (kind === "dispute") return -r.dispute[id] - (bondBefore < -35 ? 3 : 0);
    if (kind === "moment") return r.joy[id] + (bondBefore >= 35 ? 3 : 0);
    return r.joy[id] + 5;
  }
  function interaction(s, a, b, loc, forced, changes) {
    let A = PEOPLE[a],
      B = PEOPLE[b],
      pa = s.people[a],
      pb = s.people[b];
    const k = pair(a, b),
      r = s.rel[k],
      place = LOC[loc].name;
    if (!forced && s.tick - (s.interactions[k] ?? -100) < 4) return;
    s.interactions[k] = s.tick;
    const event = s.event?.id,
      dispute = recentDispute(s, a, b);
    const friction =
      {
        "0-2": -0.1,
        "0-3": 0.12,
        "0-5": -0.07,
        "1-3": 0.1,
        "1-4": -0.12,
        "2-3": 0.13,
        "2-5": -0.06,
        "3-5": 0.16,
        "4-5": 0.1,
      }[k] || 0;
    const conflict = clamp(
      0.2 +
        (A.temper + B.temper) * 0.16 -
        clamp(r, -35, 35) / 550 +
        friction +
        (pa.mood < 40 || pb.mood < 40 ? 0.12 : 0),
      0.07,
      0.72,
    );
    const repair = dispute
      ? clamp(
          0.22 +
            (A.social + B.social) * 0.09 +
            (pa.energy + pb.energy) / 1600 -
            (A.temper + B.temper) * 0.045,
          0.18,
          0.55,
        )
      : r < 0
        ? 0.45
        : 0;
    let kind,
      topic,
      delta,
      body,
      section,
      publish = true,
      trigger;
    if (forced ? forced === "dispute" : chance(conflict)) {
      kind = "dispute";
      topic = chronicle.pickDispute(s, loc, pick);
      delta = -7 - Math.floor(Math.random() * 13);
      section = "Town gossip";
    } else if (forced ? forced === "repair" : repair && chance(repair)) {
      kind = dispute ? "repair" : "apology";
      topic = dispute?.topic ?? "an apology";
      delta = 13;
      section = "Connections";
    } else {
      kind = "moment";
      const fitting = (moments[loc] || moments.square).filter((text) =>
        suits(s, momentNeeds[text] || {}),
      );
      if (event && (event === "rain" || eventActivities[event]?.[0] === loc) && chance(0.7)) {
        const repeated = s.social?.slice(-4).some((row) => row.trigger === event);
        if (repeated) topic = fitting[(s.tick + a + b) % fitting.length];
        else {
          topic = special[event];
          trigger = event;
        }
      } else topic = pick(fitting);
      delta = 3 + Math.floor(Math.random() * 7);
      publish = chance(0.44) || !!event;
      section = "Little moments";
    }
    // Choose who acts only after the outcome is decided. Staged encounters
    // preserve the requested order; natural apologies favor sociability.
    const apologies = kind === "repair" || kind === "apology";
    if (!forced && !chance(apologies ? A.social / (A.social + B.social) : 0.5)) {
      [a, b] = [b, a];
      [A, B] = [B, A];
      [pa, pb] = [pb, pa];
    }
    const names = A.name + " and " + B.name;
    if (kind === "dispute") body = names + " argued about " + topic + " at " + place + ".";
    else if (apologies)
      body =
        A.name +
        " apologized to " +
        B.name +
        " at " +
        place +
        (dispute ? " after their disagreement about " + topic : "") +
        ".";
    else body = names + " " + topic + " at " + place + ".";
    const moods = [pa, pb].map((p, i) => {
      const old = clamp(p.mood, 0, 100);
      const id = i === 0 ? a : b;
      feel(s, id, kind, encounterLift(currentResponse, kind, id, r), changes);
      if (old !== p.mood) changes[id].at(-1).socialId = (s.socialSeq ?? 0) + 1;
      return [old, p.mood];
    });
    // Slow reinforcement near the extremes. Keep the existing score ranges
    // and leave the full impact of apologies and changes of direction intact.
    if (kind === "moment" && r >= 45)
      delta = Math.max(3, Math.round(delta * (r >= 55 ? 0.35 : 0.65)));
    if (kind === "dispute" && r < -55) delta = -7;
    const change = bond(s, a, b, delta),
      headline = milestone(change);
    const entry = record(s, kind, [a, b], loc, topic, [change], {
      response: currentResponse,
      moods,
      energy: [pa.energy, pb.energy],
      conflict,
      repair,
      ...(trigger ? { trigger } : {}),
      ...(kind === "repair" ? { source: dispute.id } : {}),
    });
    if (chronicle.lines(entry)) entry.script = 1;
    if (publish || headline) {
      const article = chronicle.article(entry, place, PEOPLE, moments, body);
      story(s, article.title, article.body, headline ? "Connections" : section, [], entry.id);
      s.news[0].edition = 1;
    }
    for (const i of [a, b]) remember(s, i, body, entry.id);
    if (kind !== "moment") return;
    if (
      s.rel[k] > 35 &&
      s.traditions.length < 9 &&
      chance(0.25) &&
      !s.traditions.some((x) => x.loc === loc)
    ) {
      let name = TRADITIONS[loc];
      if (name) {
        let every = pick([2, 3, 4]);
        s.traditions.push({
          name,
          loc,
          every,
          first: day(s),
          hour: Math.max(8, Math.min(20, Math.floor(hour(s)))),
          founders: [a, b],
          gatherings: 0,
          last: day(s),
        });
        story(
          s,
          "A tradition is born: " + name,
          A.name +
            " and " +
            B.name +
            " have decided to meet at " +
            place +
            " every " +
            every +
            " days. They hope others will join in.",
          "Town traditions",
          [],
          entry.id,
        );
      }
    }
  }
  // Short exchanges have their own bounded history. Template keys are part of
  // the save format. Each reply belongs to its speaker in PEOPLE order.
  const CHAT_LIMIT = 48;
  const exchanges = {
    square: [
      "Where would you toss a wishing coin?",
      "Into the flour jar. We could use a little luck.",
      "Where the ripples meet.",
      "Right beside the first dandelion.",
      "Into a machine that gives it back.",
      "That depends. Who collects the wishes?",
      "Over my shoulder. Half the fun is finding it again.",
    ],
    bakery: [
      "What would you put in a picnic basket?",
      "A warm loaf. Two, actually.",
      "Something I can eat with one hand.",
      "Radishes with the leaves still on.",
      "A better hinge for the lid.",
      "A mystery short enough for a lunch break.",
      "A second picnic basket. Imagine their faces.",
    ],
    garden: [
      "What would you grow in a spare boot?",
      "Rosemary for the bread.",
      "Reeds. They like wet feet.",
      "Nasturtiums! I’d plant the other boot too.",
      "A spring. Oh, you meant a plant.",
      "A bookmark garden. Pressed violets, perhaps.",
      "Something that walks away when it blooms.",
    ],
    workshop: [
      "What does this town need an invention for?",
      "Getting the last bit of honey out of a jar.",
      "Untangling fishing line.",
      "Watering the high baskets.",
      "How long have you got?",
      "Returning books on time.",
      "Finding the things I lose on the way to find other things.",
    ],
    library: [
      "Which shelf would you visit first?",
      "Cookbooks. Look for the pages with stains.",
      "River maps, especially the old ones.",
      "Anything with a pressed leaf inside.",
      "The repair manuals. Some need correcting.",
      "The returns. That’s where all the interesting gossip is.",
      "The highest one. Nobody checks up there.",
    ],
    river: [
      "What do you see in the water?",
      "That ripple looks like a twist of dough.",
      "Watch the little rings. Something’s feeding.",
      "A fine spot for water lilies.",
      "A current strong enough for a little wheel.",
      "The start of a very good mystery.",
      "A map of the sky, upside down.",
    ],
    inn: [
      "What goes best with a pot of tea?",
      "The heel of a honey loaf.",
      "A window seat.",
      "A sprig of mint.",
      "Five minutes without a ticking clock.",
      "A story you’ve been saving up.",
      "A dare. Or three biscuits.",
    ],
    rain: [
      "Do you like the sound of rain?",
      "Yes, especially on the bakery roof.",
      "It hides the sound of my boots.",
      "Every drop saves me a trip with the watering can.",
      "Only when it stays out of the gears.",
      "It makes the quiet parts of a book even quieter.",
      "I like the splash at the end.",
    ],
    puppy: [
      "How do we get that puppy to come closer?",
      "Sit still. Let those paws come to us.",
      "Quietly. Like waiting for a bite.",
      "Let’s make a path through the flowers.",
      "A squeaky toy ought to do it.",
      "Try a soft voice.",
      "I could get down on all fours and introduce myself.",
    ],
    tired: [
      "Mind if I take a breather?",
      "Of course. I’ll keep you company.",
      "We can sit quietly.",
      "Let’s find a soft patch of grass.",
      "Even clockwork needs a rest.",
      "Take your time. I brought a book.",
      "I’ll save the long way round for later.",
    ],
    wary: [
      "Can we keep things quiet for a bit?",
      "All right. I’ll keep my opinions to myself.",
      "Quiet suits me.",
      "Sure. I’ll leave you some room.",
      "Fine by me.",
      "Gladly.",
      "I can try.",
    ],
    familiar: [
      "What shall we do on our next free afternoon?",
      "Come by the bakery. We’ll try something new.",
      "I know a good bend in the river.",
      "Let’s plant something together.",
      "I could use a second pair of hands.",
      "Let’s pick a book for each other.",
      "Let’s get a little lost.",
    ],
    lunch: [
      "Fancy swapping half a lunch?",
      "Only if you leave me the crust.",
      "Which half?",
      "You can have the strawberries.",
      "Depends how precisely we split it.",
      "I’ll hear your offer.",
      "Deal! No peeking first.",
    ],
    after: [
      "Could we talk about something else for a while?",
      "Yes. How do you feel about cinnamon?",
      "We could just listen for birds.",
      "I’d love that. Pick a flower.",
      "Anything but that.",
      "I know a story we could start instead.",
      "Want to guess what’s in my pocket?",
    ],
    // A personal question for each possible opener.
    mara: [
      "How dark do you like a crust?",
      "",
      "Just golden.",
      "Dark enough to crunch.",
      "Exactly the color of brass.",
      "The color of an old book cover.",
      "Dark enough to draw on.",
    ],
    finn: [
      "Ever found a stone worth keeping?",
      "One would make a lovely pie weight.",
      "",
      "I like the ones with moss.",
      "A round one could be a bearing.",
      "Flat ones hold my pages open.",
      "All of them. That’s the problem with pockets.",
    ],
    juniper: [
      "What color should the next flower bed be?",
      "Honey gold.",
      "Deep blue.",
      "",
      "Copper, if you can manage it.",
      "Something the color of ink.",
      "All of them, in stripes.",
    ],
    otto: [
      "Would a bell that rings itself be useful?",
      "If it knows when bread is ready.",
      "Would it scare the fish?",
      "Could it remind me to water the seedlings?",
      "",
      "Far from the library, perhaps.",
      "Can it ring before I’m late?",
    ],
    bea: [
      "What belongs on the first page of a town history?",
      "A recipe people will keep.",
      "The river. It was here first.",
      "A seed packet.",
      "A diagram, obviously.",
      "",
      "A map with a few things missing.",
    ],
    pip: [
      "If we drew a secret map, where would it start?",
      "At the kitchen door.",
      "The end of the dock.",
      "Under a flowerpot.",
      "At a point we can measure.",
      "On the back of a library card.",
      "",
    ],
  };
  const personal = ["mara", "finn", "juniper", "otto", "bea", "pip"];
  // The first reply varies by resident. The next two turns stay on that topic.
  // Old records have no turns field and keep the exact exchange visitors saw.
  const followUps = {
    square: ["Do you have to say the wish out loud?", "Only if you want the ducks to hear it."],
    bakery: ["And if it rains halfway through lunch?", "We’ll picnic under the table at the inn."],
    garden: ["Should we leave the laces in?", "Of course. Something might need to climb."],
    workshop: ["I’ll draw up a plan on this napkin.", "Leave a corner for the on switch."],
    library: ["Save me a place beside you?", "Look for the chair with the squeaky leg."],
    river: ["It’s gone all wobbly.", "That’s my fault. I dipped a toe in."],
    inn: ["Shall I pour us a cup?", "Please. I’ll warm my hands on mine."],
    rain: ["Listen. There’s a little beat behind it.", "That’s a drip landing in a tin pail."],
    puppy: ["There goes one ear. Did you see?", "I did. Let’s give the little thing a minute."],
    tired: ["Just till that cloud clears the rooftops.", "I hope it’s a slow one."],
    wary: ["Thanks. I needed that.", "Take your time."],
    familiar: ["Shall we meet by the fountain after lunch?", "I’ll be on the sunny side."],
    lunch: ["My half comes with a rather squashed pear.", "Good. Mine comes with a spoon."],
    after: ["Let’s start over after a little quiet.", "I’d like that."],
    mara: ["You can have the end of the next loaf.", "I’ll bring the butter."],
    finn: [
      "My best one has a white stripe all the way round.",
      "Bring it tomorrow. I’d like to see that.",
    ],
    juniper: [
      "I’ll try a little patch beside the gate.",
      "I’ll be the first to look when it blooms.",
    ],
    otto: [
      "Maybe I should start with a very small bell.",
      "Try it on a day when nobody’s napping.",
    ],
    bea: ["I’ve left a space in the margin for a drawing.", "I’ll sharpen a pencil."],
    pip: ["And where do we put the treasure?", "Somewhere we’ll remember this time."],
  };
  function dialogue(e) {
    if (e.kind !== "chat") return chronicle.spoken(e);
    const [a, b] = e.ids,
      lines = exchanges[e.topic];
    const exchange = [
      { id: a, text: lines[0] },
      { id: b, text: lines[1 + b] },
    ];
    if (e.turns === 4) {
      const [question, reply] = followUps[e.topic];
      exchange.push({ id: a, text: question }, { id: b, text: reply });
    }
    return exchange;
  }
  function validChats(s) {
    if (s.chats === undefined) return true;
    if (!Array.isArray(s.chats) || s.chats.length > CHAT_LIMIT) return false;
    let prev = 0;
    for (const e of s.chats) {
      if (
        !e ||
        !Number.isSafeInteger(e.tick) ||
        e.tick <= prev ||
        e.tick > s.tick ||
        e.id !== "chat-" + e.tick ||
        e.kind !== "chat" ||
        !publicPlace(e.loc) ||
        !Array.isArray(e.ids) ||
        e.ids.length !== 2 ||
        !e.ids.every(residentId) ||
        e.ids[0] === e.ids[1] ||
        typeof e.topic !== "string" ||
        !Object.hasOwn(exchanges, e.topic) ||
        Object.keys(e).length !== (e.turns === 4 ? 7 : 6)
      )
        return false;
      if (personal.includes(e.topic) && personal[e.ids[0]] !== e.topic) return false;
      if (
        (publicPlace(e.topic) && e.loc !== e.topic) ||
        (e.topic === "puppy" && e.loc !== "garden")
      )
        return false;
      prev = e.tick;
    }
    return true;
  }
  function smallTalk(s) {
    // No additional random draws: a chat never changes the next consequential roll.
    const history = s.chats || [],
      busy = new Set();
    for (let k = (s.social?.length || 0) - 1; k >= 0 && s.social[k].tick === s.tick; k--) {
      for (const id of s.social[k].ids) busy.add(id);
    }
    const choices = [];
    for (let i = 0; i < PEOPLE.length; i++) {
      const a = s.people[i];
      if (busy.has(i) || !publicPlace(a.loc)) continue;
      for (let j = i + 1; j < PEOPLE.length; j++) {
        const b = s.people[j];
        if (busy.has(j) || a.loc !== b.loc) continue;
        const last = history.findLast((e) => e.ids.includes(i) && e.ids.includes(j));
        if (last && s.tick - last.tick < 3) continue;
        // Rotate through available neighbors, giving less talkative pairs a turn.
        choices.push({ i, j, last });
      }
    }
    if (!choices.length) return;
    const oldest = Math.min(...choices.map((c) => c.last?.tick || 0));
    const pool = choices.filter((c) => (c.last?.tick || 0) === oldest);
    const { i, j, last } = pool[s.tick % pool.length];
    const [a, b] = last ? last.ids.slice().reverse() : (s.tick + i + j) % 2 ? [i, j] : [j, i];
    writeChat(s, a, b);
  }
  function writeChat(s, a, b, forced = false) {
    const history = s.chats || [],
      loc = s.people[a].loc,
      score = s.rel[pair(a, b)];
    const topics = [loc, personal[a]];
    if (s.weather === "Rain") topics.unshift("rain");
    if (score >= 35) topics.unshift("familiar");
    if (
      s.people[a].activity === "taking a lunch break" &&
      s.people[b].activity === "taking a lunch break"
    )
      topics.unshift("lunch");
    if (s.people[a].energy < 45 || s.people[a].mood < 35) topics.unshift("tired");
    if (s.event?.id === "puppy" && loc === "garden") topics.unshift("puppy");
    const unsettled = recentDispute(s, a, b);
    if (score < -10 || unsettled) {
      topics.splice(0, topics.length, "wary", loc);
      if (unsettled) topics.unshift("after");
    }
    const recent = history.slice(-4);
    const topic =
      topics.find((key) => !recent.some((e) => e.topic === key)) ||
      topics.find((key) => !recent.some((e) => e.topic === key && e.ids[1] === b)) ||
      (forced && loc);
    if (!topic) return;
    history.push({
      id: "chat-" + s.tick,
      tick: s.tick,
      kind: "chat",
      ids: [a, b],
      loc,
      topic,
      turns: 4,
    });
    if (history.length > CHAT_LIMIT) history.shift();
    s.chats = history;
  }
  const reasons = {
    setback: "Work stalled",
    progress: "Work moved forward",
    achievement: "An ambition was fulfilled",
    solitude: "A little time alone helped",
    loneliness: "The hours alone felt lonely",
    boredom: "The same routine grew dull",
    favorite: "A visit to a favorite spot helped",
    bustle: "The busy market was overwhelming",
    rain: "The rain dampened spirits",
    fatigue: "Tiredness caught up",
    rest: "Rest helped",
    settling: "The earlier mood gradually faded",
    moment: "A friendly moment helped",
    dispute: "An argument weighed heavily",
    repair: "Making amends helped",
    apology: "An apology helped",
  };
  function shiftReason(shift, i) {
    if (shift.kind === "setback") return "No progress on " + PEOPLE[i].project + " this time";
    if (shift.kind === "progress")
      return "A step forward on " + PEOPLE[i].project + " lifted spirits";
    if (shift.kind === "settling") {
      const name = PEOPLE[i].name;
      if (shift.from === "Delighted") return name + "’s excitement began to settle";
      if (shift.from === "Grumpy") return name + " began to cool off";
      if (shift.from === "Uneasy") return name + " began to feel more at ease";
      return name + " settled back into a familiar mood";
    }
    return reasons[shift.kind];
  }
  function lastMoodChange(a) {
    const note = a.mem.find((m) => m.shift)?.shift;
    return note && note.to === mood(a) ? note : null;
  }
  function moodExplanation(a, i) {
    const note = lastMoodChange(a);
    return note ? shiftReason(note, i) + "." : "";
  }
  function finishDaybook(s, before, changes) {
    for (const [i, a] of s.people.entries()) {
      const from = before[i].label;
      settleLabel(a, before[i], changes[i]);
      const to = mood(a);
      if (from !== to) {
        // Record one net change. A small improvement on an otherwise difficult
        // half-hour should never be blamed for a downward shift.
        const effect = changes[i]
          .filter((c) => c.delta * (a.mood - before[i].mood) > 0)
          .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))[0];
        if (effect) {
          const shift = { tick: s.tick, from, to, kind: effect.kind };
          const reason = shiftReason(shift, i) + ".";
          // Pair the explanation with the precise meeting even on a busy tick.
          const linked = effect.socialId && a.mem.find((m) => m.socialId === effect.socialId);
          const current =
            linked ||
            (a.mem[0] !== before[i].latest && !a.mem[0].socialId
              ? a.mem[0]
              : remember(s, i, reason));
          current.shift = shift;
        }
      }
      if (
        a.activity === before[i].activity ||
        !outingPlace(i, a.activity) ||
        a.loc !== outingPlace(i, a.activity)
      )
        continue;
      if (s.people.some((other) => other !== a && other.loc === a.loc)) continue;
      const log = (s.outings ??= []);
      if (log.some((e) => s.tick - e.tick < 8 || (e.ids[0] === i && s.tick - e.tick < 48)))
        continue;
      log.push({
        kind: "outing",
        tick: s.tick,
        id: "outing-" + s.tick,
        ids: [i],
        loc: a.loc,
        topic: a.activity,
      });
      if (log.length > 12) log.shift();
    }
  }
  // Give a silent opening one observation of actual progress. No extra rolls,
  // meetings, rewards or repeated activity reports.
  function morningNote(s, changes) {
    if (!quietOpening(s) || hour(s) < 9.5 || hour(s) >= 12) return;
    const workers = s.people.flatMap((a, i) =>
      changes[i].some((c) => c.kind === "progress") &&
      !s.people.some((b) => a !== b && b.loc === a.loc)
        ? [i]
        : [],
    );
    if (!workers.length) return;
    const i = workers[s.tick % workers.length],
      a = s.people[i];
    s.outings = [
      {
        kind: "outing",
        tick: s.tick,
        id: "outing-" + s.tick,
        ids: [i],
        loc: a.loc,
        topic: a.activity,
        progress: true,
      },
    ];
  }
  function outingPlace(i, topic) {
    const { early, late } = PEOPLE[i].routine;
    if ([early, late, late && walk].includes(topic)) return activityInfo(topic).places[0];
  }
  function validOutings(s) {
    return (
      s.outings === undefined ||
      (Array.isArray(s.outings) &&
        s.outings.length <= 12 &&
        s.outings.every(
          (e, i, rows) =>
            e &&
            e.kind === "outing" &&
            e.id === "outing-" + e.tick &&
            Number.isSafeInteger(e.tick) &&
            inRange(e.tick, 0, s.tick) &&
            (!i || rows[i - 1].tick < e.tick) &&
            Array.isArray(e.ids) &&
            e.ids.length === 1 &&
            residentId(e.ids[0]) &&
            publicPlace(e.loc) &&
            (e.progress === undefined
              ? outingPlace(e.ids[0], e.topic) === e.loc
              : e.progress === true &&
                day(e) === 1 &&
                hour(e) >= 9.5 &&
                hour(e) < 12 &&
                PEOPLE[e.ids[0]].job === e.loc &&
                PEOPLE[e.ids[0]].work.includes(e.topic)),
        ))
    );
  }
  function validShift(s, m) {
    if (!m || m.shift === undefined) return true;
    const v = m.shift,
      labels = moodLabels;
    return (
      v &&
      Number.isSafeInteger(v.tick) &&
      inRange(v.tick, 0, s.tick) &&
      day(v) === m.day &&
      labels.includes(v.from) &&
      labels.includes(v.to) &&
      v.from !== v.to &&
      typeof v.kind === "string" &&
      Object.hasOwn(reasons, v.kind)
    );
  }
  // Only the sandbox passes more than the town. staged is one encounter that must
  // happen now. held is what some neighbors must do, as { number: [place, activity] }.
  function tick(s, staged = null, held = null) {
    s.tick++;
    let h = hour(s);
    advanceEvents(s, h);
    const same = [],
      before = s.people.map((a) => ({
        mood: a.mood,
        label: mood(a),
        activity: a.activity,
        latest: a.mem[0],
      }));
    const changes = s.people.map(() => []);
    for (let i = 0; i < 6; i++) {
      const a = s.people[i];
      a.mood = clamp(a.mood, 0, 100);
      a.energy = clamp(a.energy, 0, 100);
      const [loc, activity] = chooseActivity(s, i, staged, held);
      same.push(loc === a.loc && activity === a.activity);
      a.loc = loc;
      a.activity = activity;
    }
    // Measure solitude only after everyone has chosen their destination.
    for (let i = 0; i < 6; i++) {
      const a = s.people[i],
        p = PEOPLE[i];
      routineMood(s, i, same[i], changes);
      if (a.loc !== p.job || !p.work.includes(a.activity) || h < 8 || h >= 18) continue;
      if (!chance(0.72)) {
        const r = p.routine;
        const repeated = a.lastStall === s.tick - 1;
        if (r.repeatSetback) a.lastStall = s.tick;
        feel(
          s,
          i,
          "setback",
          -(repeated && r.repeatSetback ? r.repeatSetback : r.setback),
          changes,
        );
        continue;
      }
      a.progress += Math.floor(Math.random() * 3) + 1;
      if (a.progress < 100) {
        feel(s, i, "progress", 4, changes);
        continue;
      }
      a.progress = 0;
      a.accomplished++;
      feel(s, i, "achievement", 22, changes);
      story(
        s,
        p.name + "'s big little achievement",
        (a.accomplished === 1
          ? p.achievement
          : p.name + " reached a new chapter in their ambition: " + p.goal.toLowerCase() + ".") +
          " The neighbors are rather proud.",
        "Milestones",
        [i],
      );
    }
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) {
        let l = s.people[i].loc;
        if (staged && (staged.ids.includes(i) || staged.ids.includes(j))) continue;
        if (
          l === s.people[j].loc &&
          !l.startsWith("home") &&
          chance(0.085 + (PEOPLE[i].social + PEOPLE[j].social) * 0.08)
        )
          interaction(s, i, j, l, null, changes);
      }
    if (celebrating(s) && s.founding?.last !== day(s)) {
      const holiday = foundersDay(s);
      const attendees = s.people.flatMap((p, i) =>
        p.loc === "square" && p.activity === "celebrating Founders’ Day" ? [i] : [],
      );
      if (attendees.length >= 2) {
        s.founding = { last: day(s), gatherings: holiday.gatherings + 1 };
        gathering(s, holiday, attendees);
      }
    }
    for (let t of s.traditions) {
      if (day(s) > t.last && underWay(s, t)) {
        let ids = s.people.map((p, i) => (p.loc === t.loc ? i : -1)).filter((i) => i >= 0);
        if (ids.length >= 2) {
          t.last = day(s);
          t.gatherings++;
          gathering(s, t, ids);
        }
      }
    }
    // A sandbox scenario reserves this half-hour for one chosen pair.
    // The rest of the town keeps its ordinary routines and history.
    if (staged) {
      const {
        kind,
        ids: [a, b],
        loc,
      } = staged;
      if (kind === "chat") writeChat(s, a, b, true);
      else interaction(s, a, b, loc, kind, changes);
      const event = kind === "chat" ? s.chats.at(-1) : s.social.at(-1);
      s.sandboxTests = [...(Array.isArray(s.sandboxTests) ? s.sandboxTests : []), event.id].slice(
        -128,
      );
    }
    if (staged?.kind !== "chat") smallTalk(s);
    finishDaybook(s, before, changes);
    if (!staged) morningNote(s, changes);
    return s;
  }
  const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const residentId = (n) => Number.isInteger(n) && n >= 0 && n < PEOPLE.length;
  const publicPlace = (loc) =>
    typeof loc === "string" && Object.hasOwn(LOC, loc) && !loc.startsWith("home");
  const socialKinds = ["moment", "dispute", "apology", "repair", "space", "drift", "gathering"];
  function validSocial(s) {
    const rows = s.social === undefined ? [] : s.social,
      total = s.socialSeq === undefined ? 0 : s.socialSeq;
    if (
      !Array.isArray(rows) ||
      !Number.isSafeInteger(total) ||
      total < 0 ||
      total >= Number.MAX_SAFE_INTEGER ||
      rows.length !== Math.min(total, HISTORY_LIMIT)
    )
      return false;
    const byId = new Map();
    let previousTick = 0;
    for (const e of rows) {
      if (
        !e ||
        e.id !== total - rows.length + byId.size + 1 ||
        !Number.isSafeInteger(e.tick) ||
        e.tick < previousTick ||
        e.tick > s.tick ||
        !socialKinds.includes(e.kind) ||
        typeof e.topic !== "string" ||
        !e.topic.trim() ||
        e.topic.length > 96 ||
        !Array.isArray(e.ids) ||
        e.ids.length > 6 ||
        !e.ids.every(residentId) ||
        new Set(e.ids).size !== e.ids.length ||
        !Array.isArray(e.bonds) ||
        !e.bonds.length ||
        e.bonds.length > 15
      )
        return false;
      const isDrift = e.kind === "drift",
        group = e.kind === "gathering",
        space = e.kind === "space";
      const keys = ["id", "tick", "kind", "topic", "loc", "ids", "bonds"];
      if (isDrift) {
        if (e.loc !== null || e.ids.length || e.tick % 48 !== 0 || e.topic !== "Midnight drift")
          return false;
      } else {
        keys.push("moods");
        if (
          !publicPlace(e.loc) ||
          e.ids.length < 2 ||
          (!group && e.ids.length !== 2) ||
          e.bonds.length !== (e.ids.length * (e.ids.length - 1)) / 2 ||
          !Array.isArray(e.moods) ||
          e.moods.length !== (space ? 1 : e.ids.length) ||
          !e.moods.every(
            (m) => Array.isArray(m) && m.length === 2 && m.every((v) => inRange(v, 0, 100)),
          )
        )
          return false;
        if (
          e.response !== undefined &&
          (group || space || !Number.isInteger(e.response) || !Object.hasOwn(responses, e.response))
        )
          return false;
        if (!group) {
          keys.push("energy");
          if (
            !Array.isArray(e.energy) ||
            e.energy.length !== e.moods.length ||
            !e.energy.every((v) => inRange(v, 0, 100))
          )
            return false;
          if (space) {
            keys.push("from", "odds");
            if (!publicPlace(e.from) || e.from === e.loc || !inRange(e.odds, 0, 1)) return false;
          } else {
            keys.push("conflict", "repair", "response", "script");
            if (
              e.script !== undefined &&
              (e.script !== 1 || !Array.isArray(e.bonds[0]) || !chronicle.lines(e))
            )
              return false;
            if (!inRange(e.conflict, 0, 1) || !inRange(e.repair, 0, 1)) return false;
            if (e.kind === "moment" && e.trigger !== undefined) {
              keys.push("trigger");
              if (!eventById(e.trigger) || e.topic !== special[e.trigger]) return false;
            }
          }
          if (space || e.kind === "repair") {
            keys.push("source");
            const source = byId.get(e.source);
            if (
              !Number.isSafeInteger(e.source) ||
              e.source < 1 ||
              e.source >= e.id ||
              (source &&
                (source.kind !== "dispute" ||
                  source.topic !== e.topic ||
                  !e.ids.every((i) => source.ids.includes(i)) ||
                  e.tick - source.tick > 48))
            )
              return false;
          }
        }
        const lift = { dispute: [-8, -6], moment: [5, 5], repair: [7, 7], apology: [7, 7] }[e.kind];
        if (
          e.moods.some(([old, next], i) => {
            const delta =
              e.response !== undefined
                ? encounterLift(e.response, e.kind, e.ids[i], e.bonds[0]?.[2])
                : (lift?.[i] ?? 0);
            return next !== clamp(old + delta, 0, 100);
          })
        )
          return false;
      }
      if (Object.keys(e).some((k) => !keys.includes(k))) return false;
      const seen = new Set();
      for (const change of e.bonds) {
        if (!Array.isArray(change) || change.length !== 4) return false;
        const [a, b, old, next] = change,
          k = pair(a, b);
        if (
          !residentId(a) ||
          !residentId(b) ||
          a >= b ||
          seen.has(k) ||
          (!isDrift && (!e.ids.includes(a) || !e.ids.includes(b))) ||
          !inRange(old, -100, 100) ||
          !inRange(next, -100, 100)
        )
          return false;
        const [min, max] = {
          moment: [3, 9],
          dispute: [-19, -7],
          repair: [13, 13],
          apology: [13, 13],
          space: [0, 0],
          gathering: [4, 4],
          drift: [0, 0],
        }[e.kind];
        if (
          isDrift
            ? next !== Math.round(old * 0.97) || next === old
            : !inRange(next, clamp(old + min, -100, 100), clamp(old + max, -100, 100))
        )
          return false;
        seen.add(k);
      }
      previousTick = e.tick;
      byId.set(e.id, e);
    }
    function link(item, i) {
      if (!item) return false;
      if (item.socialId === undefined) return true;
      const e = byId.get(item.socialId);
      return (
        Number.isSafeInteger(item.socialId) &&
        item.socialId >= 1 &&
        item.socialId <= total &&
        (!e ||
          (e.kind !== "drift" &&
            item.day === day(e) &&
            (i === undefined ? item.hour === hour(e) : e.ids.includes(i))))
      );
    }
    return (
      s.news.every((n) => link(n)) &&
      s.people.every((p, i) => p.mem.every((m) => link(m, i) && validShift(s, m)))
    );
  }
  function validFounding(s) {
    const f = s.founding;
    return (
      f === undefined ||
      (!!f &&
        Number.isSafeInteger(f.last) &&
        f.last >= 1 &&
        f.last <= day(s) &&
        (f.last - 1) % YEAR_DAYS === 0 &&
        Number.isSafeInteger(f.gatherings) &&
        f.gatherings > 0 &&
        f.gatherings <= 1 + (f.last - 1) / YEAR_DAYS)
    );
  }
  function valid(s) {
    return (
      s &&
      (s.plannedEvent === undefined || EVENTS.some((e) => e.id === s.plannedEvent)) &&
      (s.event?.previousWeather === undefined ||
        (s.event.id === "rain" &&
          ["Clear", "Rain", "Cloudy", "Mist"].includes(s.event.previousWeather))) &&
      validFounding(s) &&
      s.version === 1 &&
      Number.isInteger(s.tick) &&
      s.tick >= 0 &&
      Number.isFinite(s.lastReal) &&
      Number.isInteger(s.seq) &&
      [1, 3, 12].includes(s.speed) &&
      Array.isArray(s.people) &&
      s.people.length === 6 &&
      s.people.every(
        (p) =>
          p &&
          validRoutine(s, p) &&
          Object.hasOwn(LOC, p.loc) &&
          Array.isArray(p.mem) &&
          Number.isFinite(p.energy) &&
          Number.isFinite(p.mood) &&
          Number.isFinite(p.progress),
      ) &&
      Array.isArray(s.news) &&
      Array.isArray(s.traditions) &&
      s.rel &&
      s.interactions &&
      Object.keys(s.rel).length === 15 &&
      Object.entries(s.rel).every(
        ([k, v]) => /^[0-5]-[0-5]$/.test(k) && k[0] < k[2] && inRange(v, -100, 100),
      ) &&
      Object.entries(s.interactions).every(
        ([k, v]) => Object.hasOwn(s.rel, k) && Number.isSafeInteger(v) && v >= 0 && v <= s.tick,
      ) &&
      s.traditions.every(
        (t) => t && publicPlace(t.loc) && typeof t.name === "string" && t.name.length <= 96,
      ) &&
      validSocial(s) &&
      validChats(s) &&
      validOutings(s)
    );
  }
  // Pair outcomes that can be shown as a map encounter.
  const isEncounter = (e) => ["moment", "dispute", "repair", "apology"].includes(e.kind);
  root.Town = {
    lastMoodChange,
    moodExplanation,
    shiftReason,
    foundersDay,
    YEAR_DAYS,
    eventById,
    dialogue,
    CHAT_LIMIT,
    isEncounter,
    LOC,
    PEOPLE,
    ACTIVITIES,
    TRADITIONS,
    activityInfo,
    canHappen,
    EVENTS,
    fresh,
    tick,
    day,
    hour,
    mood,
    hasUmbrella,
    relation,
    introduce,
    valid,
    pair,
    HISTORY_LIMIT,
  };
})(globalThis);
