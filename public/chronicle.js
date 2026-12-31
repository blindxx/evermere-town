(function (root) {
  "use strict";
  // Published topics and turns are save data. Add new rows instead of changing old lines.
  const disputes = {
    square: [
      [
        "whose turn it was to sweep the square",
        "A broom between neighbors",
        "I swept this side yesterday.",
        "And I swept the steps.",
        "The steps hardly count.",
        "Try getting leaves out of those cracks.",
      ],
      [
        "coins in the fountain",
        "A penny for a wish?",
        "Those coins belong in the fountain.",
        "They clog the spout.",
        "They're wishes.",
        "Then wish for a bigger spout.",
      ],
    ],
    bakery: [
      [
        "the last loaf in the queue",
        "One loaf, two claims",
        "I was waiting for that loaf.",
        "You stepped outside.",
        "To hold the door for you!",
        "How was I meant to know?",
      ],
      [
        "cutting bread while it’s warm",
        "Too soon for a slice?",
        "Let it cool before you cut it.",
        "The butter won't melt then.",
        "You'll squash the middle.",
        "I'll take the middle.",
      ],
    ],
    garden: [
      [
        "where a missing garden tool went",
        "A trowel goes missing",
        "Where's the little trowel?",
        "I thought you put it away.",
        "Why is that always my job?",
        "I only asked you once.",
      ],
      [
        "whether to pull the wildflowers",
        "Weeds or wildflowers?",
        "Those flowers are crowding the beans.",
        "The bees need them.",
        "The beans need room.",
        "So move the beans.",
      ],
    ],
    workshop: [
      [
        "how loud a weather bell should be",
        "A bell loud enough for whom?",
        "You need to hear it across town.",
        "Even at dawn?",
        "A storm won't wait for breakfast.",
        "Neither will the complaints.",
      ],
      [
        "keeping bent nails",
        "The case for crooked nails",
        "That tin is full of bent nails.",
        "They can be straightened.",
        "You say that every time.",
        "And you throw things out too fast.",
      ],
    ],
    library: [
      [
        "folding the corners of book pages",
        "A page turned down",
        "Please don't fold that corner.",
        "How else will I find my place?",
        "Use a scrap of paper.",
        "It's one tiny fold.",
      ],
      [
        "talking in the reading room",
        "Hushed voices, raised eyebrows",
        "Could you whisper?",
        "I am whispering.",
        "I can hear you three shelves over.",
        "Then stop listening.",
      ],
    ],
    river: [
      [
        "skipping stones near the fishing spot",
        "Ripples at the fishing spot",
        "You'll scare the fish away.",
        "It's only a pebble.",
        "It's the fifth one.",
        "You can't have the whole river.",
      ],
      [
        "leaving the boat tied at the dock",
        "A tight squeeze on the dock",
        "That boat takes up half the dock.",
        "That's where boats go.",
        "Where am I supposed to sit?",
        "There’s a whole bank behind you.",
      ],
    ],
    inn: [
      [
        "leaving the inn window open",
        "A draft divides the room",
        "Please shut the window.",
        "It's stuffy in here.",
        "My tea's gone cold.",
        "Then move away from the window.",
      ],
      [
        "how long to steep the tea",
        "A strong opinion about tea",
        "Take the leaves out now.",
        "It's barely changed color.",
        "It'll taste bitter.",
        "It'll taste like tea.",
      ],
    ],
    any: [
      [
        "a badly timed joke",
        "A joke falls flat",
        "That wasn't funny.",
        "I was trying to help.",
        "By laughing at me?",
        "That isn't what I meant.",
      ],
      [
        "an interrupted explanation",
        "A word in edgewise",
        "Could I finish a sentence?",
        "I knew what you were going to say.",
        "You really didn't.",
        "Then say it.",
      ],
      [
        "a shortcut through town",
        "The long way round",
        "Your shortcut takes longer.",
        "Only if you walk slowly.",
        "I was waiting for you.",
        "I didn't ask you to wait.",
      ],
      [
        "an overambitious plan for the town",
        "Big plans, few volunteers",
        "Who’s going to do all that work?",
        "We could ask around.",
        "You mean I could ask around.",
        "You haven't even heard the whole idea.",
      ],
    ],
  };
  const friendly = new Map([
    [
      "exchanged a treasured recipe",
      [
        "Does yours call for honey?",
        "Just a spoonful, right at the end.",
        "Mine uses a pinch of cinnamon.",
        "Let's swap and try both.",
      ],
    ],
    [
      "traded book recommendations",
      [
        "Try the one with the blue spine.",
        "Is that the one about the sea?",
        "Yes. What should I read?",
        "The little green one beside it.",
      ],
    ],
    [
      "invented a peculiar toast",
      [
        "To the handles on teacups!",
        "And the toes on socks!",
        "What about the holes in socks?",
        "To the brave toes that find them!",
      ],
    ],
    [
      "debated the merits of sunflowers",
      [
        "I'd plant a whole wall of sunflowers.",
        "But then where would we see the sun?",
        "We'd have a hundred little ones.",
        "All right, you've sold me.",
      ],
    ],
    [
      "found a surprising use for a broken gear",
      [
        "Look at the edge of this gear.",
        "It looks like a tiny crown.",
        "Just the size for a chess piece.",
        "Long live the pawn!",
      ],
    ],
    [
      "invented a silly fountain game",
      [
        "Can you hop between the wet stones?",
        "Only if you count the splashes.",
        "Three splashes and you're out.",
        "Then you'd better start hopping.",
      ],
    ],
    [
      "discovered a smooth heart-shaped stone",
      [
        "Look at the shape of this one.",
        "A heart! Turn it over.",
        "Even the other side?",
        "Even the other side.",
      ],
    ],
  ]);
  const titles = {
    square: ["A game by the fountain", "Good news travels fast", "Naming the clouds"],
    bakery: ["The last cinnamon roll", "An extra pair of hands", "A recipe worth sharing"],
    garden: ["A row of new blooms", "A seedling gets a second chance", "In praise of sunflowers"],
    workshop: [
      "Music from a little box",
      "A mishap worth a laugh",
      "Another use for a broken gear",
    ],
    library: ["A note between the pages", "Travels from an armchair", "Two books worth borrowing"],
    river: ["A contest on the riverbank", "In the company of a heron", "A heart of stone"],
    inn: ["Tea for two", "An unusual toast", "When we were little"],
  };
  const specials = {
    rain: "One umbrella, two neighbors",
    market: "Matching charms",
    letter: "A clue in the letter",
    fireflies: "Lanterns by the river",
    power: "Stories by candlelight",
    puppy: "A whistle in the garden",
    kitten: "A shy visitor",
  };
  function pickDispute(s, loc, pick) {
    const local = disputes[loc],
      pool = [...local, ...local, ...disputes.any];
    const recent = [];
    for (let i = (s.social?.length || 0) - 1; i >= 0 && recent.length < 5; i--) {
      if (s.social[i].kind === "dispute") recent.push(s.social[i].topic);
    }
    return pick(pool.filter(([topic]) => !recent.includes(topic)))[0];
  }
  function dispute(e) {
    return [...(disputes[e.loc] || []), ...disputes.any].find((row) => row[0] === e.topic);
  }
  function lines(e) {
    if (e.kind === "dispute") return dispute(e)?.slice(2);
    if (e.kind === "moment") return friendly.get(e.topic);
    if (e.kind === "apology" || e.kind === "repair") {
      if (e.bonds[0][3] < -10)
        return [
          "I'm sorry for my part in it.",
          "I'm still upset.",
          "I'll give you some room.",
          "Thank you. I need that.",
        ];
      return e.kind === "repair"
        ? [
            "I'm sorry about our argument.",
            "I wish we'd talked it through.",
            "Could we start again?",
            "Let's take it slowly.",
          ]
        : [
            "I owe you an apology.",
            "I'm listening.",
            "I'm sorry. I could have been kinder.",
            "It helps to hear you say that.",
          ];
    }
  }
  function spoken(e) {
    if (e.script !== 1) return [];
    return (lines(e) || []).map((text, i) => ({ id: e.ids[i % 2], text }));
  }
  function article(e, place, people, moments, body) {
    const [a, b] = e.ids.map((i) => people[i].name),
      names = a + " and " + b;
    const [, , before, after] = e.bonds[0];
    const [x, y] = e.moods.map(([m, n]) => n - m);
    const choose = (options) => options[(e.id + e.ids[0] + e.tick) % options.length];
    const who = x && y ? "Both" : x ? a : y ? b : "";
    const index = moments[e.loc].indexOf(e.topic);
    let title,
      ending = "";
    if (e.kind === "dispute") {
      title = dispute(e)[1];
      if (before >= -35 && after < -35) {
        title = "A rivalry takes root at " + place;
        ending = names + " are now rivals.";
      } else if (after < before) {
        ending =
          after < 0
            ? choose([
                "The exchange deepened the tension between them.",
                "The two found even less common ground.",
                "The argument left them further apart.",
              ])
            : choose([
                "The exchange put a little distance between them.",
                "The disagreement cost them some goodwill.",
              ]);
      }
      if (who)
        ending +=
          " " +
          who +
          choose([" left in lower spirits.", " came away upset.", " took the argument to heart."]);
    } else {
      title =
        e.kind === "moment"
          ? e.trigger
            ? specials[e.trigger]
            : titles[e.loc][index]
          : e.kind === "repair"
            ? "An olive branch at " + place
            : a + " reaches out to " + b;
      if (before < 35 && after >= 35) {
        title = "A new friendship blossoms at " + place;
        ending = "By the end of it, the two could call each other friends.";
        if (e.topic === "held a pebble-skipping contest") {
          body = "A pebble-skipping contest at " + place + " brought " + names + " together.";
          if (who === "Both")
            return { title, body: body + " They came to compete and left smiling as friends." };
          ending = "The two left the riverbank as friends.";
        }
      } else if (before < 65 && after >= 65) {
        title = names + " become dear friends";
        ending = "The two now count each other among their dearest friends.";
      } else if (after > before) {
        if (after < -35) ending = "Some of the strain eased, though they remained rivals.";
        else if (before < 0)
          ending = choose([
            "Things felt a little easier between them.",
            "Some of the old tension lifted.",
            "The meeting helped smooth things over.",
          ]);
        else if (e.kind === "moment" && who === "Both") {
          const result = choose([
            "a little closer and in better spirits",
            "happier and closer than before",
            "feeling brighter and a little closer",
          ]);
          return { title, body: body.slice(0, -1) + ", leaving both " + result + "." };
        } else ending = "It brought the pair a little closer.";
      }
      if (who) {
        const lift =
          e.kind === "moment"
            ? choose([
                " came away smiling.",
                " left in brighter spirits.",
                " had a lift in spirits.",
              ])
            : choose([
                " felt lighter afterward.",
                " took comfort in the exchange.",
                " felt better for having talked.",
              ]);
        ending += " " + who + lift;
      }
    }
    return { title, body: (body + " " + ending.trim()).trim() };
  }
  const api = { pickDispute, lines, spoken, article };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownChronicle = api;
})(globalThis);
