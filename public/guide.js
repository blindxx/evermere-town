(function (root) {
  "use strict";
  const TOPICS = [
    ["welcome", "Getting started"],
    ["residents", "Residents & roles"],
    ["wellbeing", "Mood & ambitions"],
    ["relationships", "Relationships"],
    ["town", "Events & traditions"],
    ["newspaper", "The newspaper"],
  ];
  const escape = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  function bands(label, min, max) {
    const result = [];
    for (let n = min; n <= max; n++) {
      const value = label(n),
        last = result.at(-1);
      if (last && last.label === value) last.max = n;
      else result.push({ label: value, min: n, max: n });
    }
    return result;
  }
  const relationDescriptions = {
    Rivals: "Relations are strained; awkward encounters and disagreements are more likely.",
    Tense: "They have some friction. Positive encounters may repair the relationship.",
    Acquainted: "They know one another, but the bond is still uncertain.",
    Warm: "They are becoming comfortable with each other.",
    Friends: "Friendship makes seeking each other out more likely.",
    "Dear friends": "A strong bond, built through repeated positive encounters.",
  };
  const STATUS = {
    Delighted: ["😃", "great"],
    Content: ["🙂", "good"],
    Quiet: ["😐", "neutral"],
    Uneasy: ["😟", "uneasy"],
    Grumpy: ["😠", "low"],
    "Dear friends": ["♥", "great"],
    Friends: ["♡", "good"],
    Warm: ["✧", "good"],
    Acquainted: ["—", "neutral"],
    Tense: ["∿", "uneasy"],
    Rivals: ["⚡", "low"],
    Energized: ["⚡", "great"],
    Steady: ["●", "good"],
    Tired: ["☾", "uneasy"],
    "Needs rest": ["!", "low"],
  };
  function chip(label) {
    const [icon, tone] = STATUS[label] || ["", "neutral"];
    return (
      '<span class="status-chip tone-' +
      tone +
      '"><span aria-hidden="true">' +
      icon +
      "</span> " +
      escape(label) +
      "</span>"
    );
  }
  function track(value, label, min = 0, max = 100) {
    const n = Math.max(min, Math.min(max, Number(value))),
      pos = ((n - min) / (max - min)) * 100,
      zero = min < 0 ? (-min / (max - min)) * 100 : 0;
    const tone = STATUS[label]?.[1] || "neutral";
    return (
      '<div class="status-track tone-' +
      tone +
      (min < 0 ? " bipolar" : "") +
      '" role="img" aria-label="' +
      escape(label) +
      '"><i style="left:' +
      Math.min(pos, zero) +
      "%;width:" +
      Math.abs(pos - zero) +
      '%"></i>' +
      (min < 0 ? '<span class="track-zero"></span>' : "") +
      "</div>"
    );
  }
  function energyLabel(value) {
    return value >= 75
      ? "Energized"
      : value >= 45
        ? "Steady"
        : value >= 17
          ? "Tired"
          : "Needs rest";
  }
  function energyChip(value) {
    return chip(energyLabel(value));
  }
  function energyTrack(value) {
    return track(value, energyLabel(value)).replace(
      'aria-label="' + energyLabel(value) + '"',
      'aria-label="Energy: ' + energyLabel(value) + '"',
    );
  }
  function chapter(resident, person) {
    const completed = resident.accomplished,
      goal = escape(person.goal);
    return (
      '<div class="chapter-card"><div class="chapter-top"><span>Chapter ' +
      (completed + 1) +
      '</span><span class="chapter-count">' +
      completed +
      " achievement" +
      (completed === 1 ? "" : "s") +
      "</span></div><strong>" +
      goal +
      '</strong><div class="chapter-progress"><span>In progress</span></div>' +
      track(resident.progress, "Ambition progress") +
      '<div class="chapter-awards">' +
      (completed
        ? '<span class="award-mark" aria-hidden="true">&#9733;</span> <span>' +
          completed +
          " completed ambition chapter" +
          (completed === 1 ? "" : "s") +
          "</span>"
        : '<span class="award-mark" aria-hidden="true">&#9734;</span> First achievement awaits') +
      "</div></div>"
    );
  }
  function traditionStage(count) {
    return count >= 10 ? 3 : count >= 5 ? 2 : count >= 1 ? 1 : 0;
  }
  function traditionCard(
    t,
    T,
    formatTime,
    day,
    hour,
    open = true,
    key = JSON.stringify([t.loc, t.first, t.name]),
  ) {
    const stages = ["New", "Growing", "Established", "Beloved"],
      stage = traditionStage(t.gatherings),
      next = day + ((t.every - ((day - t.first) % t.every)) % t.every);
    if (t.name === "Founders’ Day" && !t.founders) {
      const upcoming =
        next === day && (t.last === day || hour >= t.hour + 1.5) ? next + t.every : next;
      return (
        '<details class="trad-card holiday" data-trad-key="' +
        escape(key) +
        '"' +
        (open ? " open" : "") +
        '><summary class="trad-summary"><span class="trad-top"><strong>Founders’ Day</strong><span class="trad-stage">Annual</span></span><small>Bellflower Square · ' +
        formatTime(t.hour) +
        "</small><small>Next gathering · Day " +
        upcoming +
        "</small></summary><p>Each spring, the town celebrates the day Evermere began.</p><small>Founded on Day 1 · Recorded gatherings: " +
        t.gatherings +
        "</small></details>"
      );
    }
    const nextDay =
      next === t.first || (next === day && (t.last === day || hour >= t.hour + 1.5))
        ? next + t.every
        : next;
    return (
      '<details class="trad-card" data-trad-key="' +
      escape(key) +
      '"' +
      (open ? " open" : "") +
      '><summary class="trad-summary"><span class="trad-top"><strong>' +
      escape(t.name) +
      '</strong><span class="trad-stage">' +
      stages[stage] +
      "</span></span><small>" +
      escape(T.LOC[t.loc].name) +
      " &middot; Every " +
      t.every +
      " days at " +
      formatTime(t.hour) +
      '</small><small class="trad-next">Next gathering: Day ' +
      nextDay +
      '</small></summary><div class="trad-stats"><div><small>Founded</small><b>Day ' +
      t.first +
      "</b></div><div><small>Gatherings</small><b>" +
      t.gatherings +
      "</b></div><div><small>Next gathering</small><b>Day " +
      nextDay +
      '</b></div></div><div class="trad-steps" aria-label="Tradition stage: ' +
      stages[stage] +
      '">' +
      stages
        .map((x, i) => '<span class="' + (i <= stage ? "reached" : "") + '">' + x + "</span>")
        .join("") +
      "</div><small>Founders: " +
      t.founders.map((i) => escape(T.PEOPLE[i].name)).join(" &amp; ") +
      "</small></details>"
    );
  }
  const HELP = {
    welcome: "Learn how Evermere works.",
    residents: "Learn about each resident and their role.",
    wellbeing: "Mood, energy, and ambition explained.",
    relationships: "How encounters shape relationships.",
    town: "How interventions and traditions work.",
    newspaper: "Find and read past town stories.",
  };
  const TIPS = {
    "What mood means":
      "Mood settles at a personal pace. The line below it says what is behind the feeling. Personal memories keep the dated history.",
    "What energy means": "Being active costs energy. Sleep and naps at home restore it.",
    "How ambition chapters and achievements work":
      "Complete an ambition to earn an achievement and begin the next chapter.",
    "How relationships change": "Shared history shows encounters, time apart and gradual changes.",
  };
  function help(topic, label) {
    return (
      '<button type="button" class="info-button" data-guide-topic="' +
      topic +
      '" aria-label="' +
      escape(label) +
      '" title="' +
      escape(TIPS[label] || HELP[topic] || label) +
      '">i</button>'
    );
  }
  function content(topic, T) {
    switch (topic) {
      case "welcome":
        return '<h3>Welcome to Evermere</h3><p>Six neighbors live their own lives. Watch them work, make friends and chase ambitions. The live town catches up when you return.</p><h4>Explore the town</h4><ul><li>Select a resident on the map to follow them and see what they are doing. The page stays where it is. Choose the name after Following, or a card in Meet the neighbors, to open the full profile. Select the card again to collapse it. On phones, the Following line is in Town.</li><li>On phones, switch between Town, Residents, Events, News and Guide. Residents, Events and News keep the map, clock and event notice in view.</li><li>On desktop, read Around Evermere beside the map. On a quiet first morning, you may see a neighbor making progress on their own. The two speech bubbles mark a conversation. Select them for a short description, then choose Read in Around Evermere for every word. Scroll down to keep a smaller map in view while exploring Meet the neighbors, Town traditions and Small interventions. Scroll inside a panel to keep its title in sight.</li><li>Use the shortcuts to jump between sections. Hide them to enlarge the desktop mini map. Dev tools are available only in the sandbox.</li></ul><h4>The town clock</h4><p>At 1x, five real minutes equal half an hour in town. Owner access allows pause, 3x, 12x or step to control the shared clock. Sandbox controls affect only your local test town, saved in this browser. Reopen the same branch preview URL in the same browser to catch up unless paused. New pushes to that URL keep your save. In sandbox developer tools, Jump to next encounter advances up to one town day and saves the result. Resume the clock and wait for any elapsed-time catch-up to finish first.</p><h4>What neighbors show on the map</h4><p>Neighbors walk to a spot that suits what they are doing. Once there, many hold something that shows it, such as a fishing line at the dock, a watering can among the flower beds or the letter outside the library. Kites and butterflies are for dry days, and stars for clear nights. Most traditions have something to hold too, such as a cup of tea at Teatime tales.</p><p>Neighbors go inside to rest and for most work in the buildings, and visitors stay out front. An open door means someone awake is inside. At night the windows shine where someone is up. When the town loses power, every window goes dark, except for candles wherever someone is up. Someone inside comes to the door to talk.</p><p>Tap a building or cottage, or point to it, to see who is there and what they are doing. Once you have tapped it, choose a name to follow that neighbor. With a keyboard, move to the map with Tab, go between buildings with the arrow keys and press Enter to choose.</p><p>A yawn 🥱 means a tired neighbor is walking home. Over a cottage, 😴 means a nap and 💤 means asleep.</p><p>Now and then a small bubble shows beside one neighbor’s head. Dots mean a thought, a note means cheerful, a star proud and a scribble upset. For someone inside it shows over the roof. While it shows, point to that neighbor or the building they are in, or tap it, to read what is behind a feeling.</p><p>In the rain, a neighbor outdoors may carry an umbrella. Mara and Bea often do, Otto and Pip more often in a Sudden rainstorm, and Finn and Juniper only now and then. Anyone in a low mood is more likely to take one.</p><p class="guide-note">Moving from spot to spot, coming to the door, the dots for a thought and who carries an umbrella are only for show. The resident profile shows their actual activity and location.</p>';
      case "residents":
        return (
          '<h3>Meet the neighbors</h3><p>Each resident has a role, personality and goal. Routines, energy and friendships guide their choices. In free time, each also has a pastime of their own. Some pastimes need daylight and dry weather.</p><div class="guide-residents">' +
          T.PEOPLE.map(
            (p) =>
              '<article><span class="guide-portrait" style="background:' +
              escape(p.color) +
              '">' +
              escape(p.icon) +
              "</span><div><strong>" +
              escape(p.name) +
              " &middot; " +
              escape(p.role) +
              "</strong><small>" +
              escape(p.trait) +
              " &middot; " +
              escape(T.LOC[p.job].name) +
              '</small><p class="guide-goal">Ambition: ' +
              escape(p.goal) +
              '</p><p class="guide-goal">Pastime: ' +
              escape(p.pastime) +
              "</p></div></article>",
          ).join("") +
          "</div>"
        );
      case "wellbeing":
        return (
          '<h3>Understanding a resident</h3><h4>Mood</h4><p>Friends, making up and progress at work can lift spirits. Arguments, stalled work, rain and fatigue can bring them down. Finn enjoys time alone, while Pip can get lonely or bored. Small changes near a boundary can leave the mood label steady. Arguments, apologies and achievements can change it right away. Each neighbor settles back at a different pace.</p><div class="guide-scale">' +
          bands((n) => T.mood({ mood: n }), 0, 100)
            .reverse()
            .map(
              (b) =>
                "<div>" +
                chip(b.label) +
                track(Math.round((b.min + b.max) / 2), b.label, 0, 100) +
                "</div>",
            )
            .join("") +
          '</div><h4>Energy</h4><p>Work takes extra energy. Sleep and naps at home restore it.</p><div class="guide-energy">' +
          ["Energized", "Steady", "Tired", "Needs rest"].map(chip).join(" ") +
          "</div><p>Mara and Finn rise early. Others sometimes stay up past midnight, sleep in or head home for an afternoon nap. Watch for a late walk, an early tea or Juniper among the moonflowers in Around Evermere.</p><h4>Personal ambition</h4><p>Fill the ambition meter to earn an achievement and unlock the next chapter of the same goal.</p><h4>Personal memories</h4><p>The line beneath Mood says what is behind the feeling. Personal memories keep the dates, what happened and how the resident felt afterward. Choose Show older memories for more.</p>"
        );
      case "relationships":
        return (
          '<h3>How relationships work</h3><p>Left means tension; right means friendship. Encounters, personality and mood shape each bond, which slowly drifts toward neutral each day.</p><div class="guide-scale guide-relationships">' +
          bands(T.relation, -100, 100)
            .reverse()
            .map(
              (b) =>
                "<div>" +
                chip(b.label) +
                track(Math.round((b.min + b.max) / 2), b.label, -100, 100) +
                "<p>" +
                escape(
                  relationDescriptions[b.label] || "Their connection changes through encounters.",
                ) +
                "</p></div>",
            )
            .join("") +
          '</div><p class="guide-note">Read Shared history in a profile to trace a pair’s bond. Recent memories and Post stories include effects where recorded. Older accounts may have only their original text.</p><p>A disagreement can lead someone to choose a different place during free time for one town day. Giving space leaves the bond alone. Even friends can apologize. The more sociable neighbor is more likely to say sorry, but either can. A repair may leave some tension.</p><p>A speech bubble marks a chat, a smile a friendly moment, an angry face an argument and a heart an apology. Point to one or tap it to see who is involved. Bubbles last up to 30 seconds while the pair is together, and each neighbor’s activity says what they are doing until the bubble fades. The log follows the newest exchange at the bottom. Scroll up to read earlier conversations and choose ↓ New activity to catch up. Read in Around Evermere briefly highlights the exchange. Select a name in the log to open that neighbor’s profile. Small talk leaves mood and relationships unchanged. Some encounters include the words exchanged. Strong bonds grow more gradually, and deep rivalries have room to recover.</p><p>In sandbox tools, choose a resident to change and inspect without changing who you follow. Hold keeps them at an activity, in a place that fits it, until you choose Release. They still meet people, and your time jumps do not end it. A hold also ends with its event, a reset or a reload, when another tab changes the town, or when you are away for more than half a town hour. You can also set their mood, energy or a bond once. The Inspector shows exact scores and the latest chat. Jump to next encounter skips small talk and looks for a meeting that affects a pair. Use Stage encounter in sandbox tools to choose a pair or let chance decide. This advances half an hour, moves them to the chosen place and applies real consequences in your sandbox.</p>'
        );
      case "town":
        return (
          '<h3>Events and town traditions</h3><h4>Small interventions</h4><ul><li>On desktop, scroll to Events, then open Small interventions to choose an event. Introduce one event per town day in the live town. In the sandbox, events are unlimited and replace the active event.</li><li>Natural events can start at 8 AM, or at 7 PM for fireflies and power outages. Events end automatically as town time passes. Look for Happening now in the desktop header, below the full map as you scroll, or beside the smaller map. On phones, check the event notice above the town or in the pinned map.</li><li>Select the Mysterious letter notice to read a sample mystery. You can open it again while the event lasts.</li><li>Residents decide how to react. Their memorable moments appear in memories and the newspaper.</li></ul><div class="guide-events">' +
          T.EVENTS.map(
            (e) =>
              "<div><strong>" +
              escape(e.icon) +
              " " +
              escape(e.name) +
              " · " +
              e.ticks / 2 +
              " town hours</strong><p>" +
              escape(e.desc) +
              "</p></div>",
          ).join("") +
          "</div><h4>Traditions</h4><p>The town celebrates Founders’ Day in Bellflower Square at 5:30 PM on Day 1 and every 80 days after that. Friends can start their own recurring gatherings. Each lasts an hour and a half, and then neighbors move on. Open a tradition card for its founders and gathering history. Stages reflect gathering counts:</p><ul><li>New: 0</li><li>Growing: 1-4</li><li>Established: 5-9</li><li>Beloved: 10+</li></ul><h4>Seasons and weather</h4><p>The weather can change each day, and rain can dampen the mood of anyone outdoors. Each season lasts 20 days and shows beside the weather.</p>"
        );
      case "newspaper":
        return '<h3>The Evermere Post</h3><p>Open the Evermere Post from the desktop header or choose News on your phone. New marks an unread headline. Breaking news highlights a milestone or tradition. The town stays visible while you read.</p><ul><li>Use Earlier or Later to browse recorded days. On desktop, scroll inside the newspaper to read longer editions without moving the page.</li><li>Long editions offer a button to read the remaining stories.</li><li>Read how a meeting turned out, then compare it with each neighbor’s memories.</li></ul><p class="guide-note">The town keeps up to 600 recent stories and 35 memories per resident.</p>';
      default:
        return content("welcome", T);
    }
  }
  function init(doc, T) {
    const dialog = doc.getElementById("townGuide"),
      nav = doc.getElementById("guideNav"),
      panel = doc.getElementById("guideContent"),
      close = doc.getElementById("guideClose");
    if (!dialog || !nav || !panel || !close) return;
    let opener = null,
      backdropPress = false;
    doc.querySelectorAll?.("[data-guide-topic]").forEach((b) => {
      if (!b.title)
        b.title =
          {
            "About events and interventions":
              "Introduce an event that influences resident activities.",
            "About town traditions": "Friendships can lead to recurring gatherings.",
          }[b.getAttribute?.("aria-label")] ||
          HELP[b.dataset.guideTopic] ||
          "";
    });
    nav.innerHTML = TOPICS.map(
      ([id, label]) =>
        '<button type="button" data-guide-nav="' +
        id +
        '" aria-pressed="false">' +
        label +
        "</button>",
    ).join("");
    function select(topic) {
      if (!TOPICS.some(([id]) => id === topic)) topic = "welcome";
      panel.innerHTML = content(topic, T);
      panel.scrollTop = 0;
      nav
        .querySelectorAll("[data-guide-nav]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.guideNav === topic)));
    }
    function open(topic, trigger) {
      if (!dialog.open) {
        backdropPress = false;
        opener = trigger;
        select(topic);
        dialog.showModal();
        close.focus();
      } else select(topic);
    }
    close.onclick = () => dialog.close();
    // The native backdrop retargets pointer events to the dialog. Only dismiss
    // when the press and click occur outside its actual box, not after a drag.
    function outside(event) {
      if (event.target !== dialog) return false;
      const box = dialog.getBoundingClientRect();
      return (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      );
    }
    dialog.addEventListener("pointerdown", (event) => {
      backdropPress = event.button === 0 && outside(event);
    });
    dialog.addEventListener("pointercancel", () => {
      backdropPress = false;
    });
    dialog.addEventListener("click", (event) => {
      const dismiss = dialog.open && backdropPress && outside(event);
      backdropPress = false;
      if (dismiss) {
        event.preventDefault();
        dialog.close();
      }
    });

    dialog.addEventListener("close", () => {
      const target = opener?.isConnected
        ? opener
        : root.matchMedia?.("(max-width: 780px)").matches
          ? doc.getElementById("mobileGuide")
          : doc.getElementById("mainHelp");
      target?.focus?.();
      opener = null;
      backdropPress = false;
    });
    doc.addEventListener("click", (event) => {
      const target = event.target?.closest?.("[data-guide-topic],[data-guide-nav]");
      if (!target) return;
      event.preventDefault();
      if (target.dataset.guideTopic) open(target.dataset.guideTopic, target);
      else select(target.dataset.guideNav);
    });
    return { open, select };
  }
  // One shared account for a pair, their memories and the Evermere Post.
  function account(e, T) {
    const [a, b] = e.ids.map((i) => T.PEOPLE[i].name),
      names = a + " and " + b;
    switch (e.kind) {
      case "outing":
        return e.progress
          ? a + " made progress while " + e.topic + "."
          : a + " was " + e.topic + ".";
      case "chat":
        return T.dialogue(e)
          .map((line) => T.PEOPLE[line.id].name + ": “" + line.text + "”")
          .join(" ");
      case "dispute":
        return names + " argued about " + e.topic + ".";
      case "repair":
        return a + " apologized to " + b + " about " + e.topic + ".";
      case "apology":
        return a + " apologized to " + b + ".";
      case "space":
        return (
          a +
          " chose " +
          T.LOC[e.loc].name +
          " instead of " +
          T.LOC[e.from].name +
          " to give " +
          b +
          " space after their disagreement about " +
          e.topic +
          "."
        );
      case "gathering":
        return "Gathered for " + e.topic + ".";
      case "drift":
        return "The bond moved toward neutral at midnight.";
      default:
        return names + " " + e.topic + ".";
    }
  }
  // What one neighbor is doing while their recorded encounter shows on the map.
  function interaction(e, id, T) {
    const name = T.PEOPLE[e.ids.find((other) => other !== id)].name;
    switch (e.kind) {
      case "chat":
        return "Chatting with " + name;
      case "dispute":
        return "Arguing with " + name;
      case "repair":
      case "apology":
        return e.ids[0] === id ? "Apologizing to " + name : "Listening to " + name + "’s apology";
      default:
        return "Spending time with " + name;
    }
  }
  // The same encounter seen as a pair. The feed holds the words exchanged.
  function cueSummary(e, T) {
    switch (e.kind) {
      case "chat":
        return "Having a chat";
      case "dispute":
        return "Having an argument";
      case "repair":
      case "apology":
        return T.PEOPLE[e.ids[0]].name + " is apologizing";
      default:
        return "Sharing a friendly moment";
    }
  }
  // Whether each influence lifts spirits, how it feels and what happened.
  const FEELINGS = {
    progress: [true, "Encouraged by", "progress at work"],
    achievement: [true, "Proud of", "a recent achievement"],
    solitude: [true, "Refreshed by", "quiet time alone"],
    favorite: [true, "Cheered by", "a visit to a favorite spot"],
    rest: [true, "Refreshed by", "some rest"],
    moment: [true, "Cheered by", "a friendly moment"],
    repair: [true, "Relieved after", "making amends"],
    apology: [true, "Relieved after", "an apology"],
    setback: [false, "Discouraged by", "a setback at work"],
    loneliness: [false, "Feeling lonely after", "hours alone"],
    boredom: [false, "Restless after", "too much of the same routine"],
    bustle: [false, "Overwhelmed by", "the busy market"],
    rain: [false, "Downcast after", "time out in the rain"],
    fatigue: [false, "Worn down by", "a tiring stretch"],
    dispute: [false, "Upset after", "an argument"],
  };
  // What is behind a feeling that shows on the map, to follow an activity and a comma.
  function felt(kind) {
    const [, verb, cause] = FEELINGS[kind];
    return verb.toLowerCase() + " " + cause;
  }
  const MOOD_ORDER = ["Grumpy", "Uneasy", "Quiet", "Content", "Delighted"];
  // Why the resident feels this way now, from the recorded change behind the
  // current label. The dated account belongs to Personal memories.
  function feeling(s, T, id) {
    const a = s.people[id],
      shift = T.lastMoodChange(a);
    if (!shift) return "";
    if (s.tick - shift.tick > 48) return "Feeling much the same for a while now.";
    const brighter = MOOD_ORDER.indexOf(shift.to) > MOOD_ORDER.indexOf(shift.from);
    const cheerful = ["Content", "Delighted"].includes(shift.to);
    if (shift.kind === "settling") {
      if (!brighter) return shift.from === "Delighted" ? "Calm again after a cheerful spell." : "";
      return cheerful ? "Back to a familiar, easy mood." : "Slowly settling after a rough patch.";
    }
    const known = FEELINGS[shift.kind];
    if (!known || known[0] !== brighter) return "";
    let cause = known[2];
    // Name a neighbor only when the linked record is still available.
    const link = a.mem.find((m) => m.shift === shift).socialId;
    const row =
      link && s.social?.find((e) => e.id === link && e.kind === shift.kind && e.ids.includes(id));
    if (row) {
      const name = T.PEOPLE[row.ids.find((other) => other !== id)].name;
      cause =
        shift.kind !== "apology"
          ? cause + " with " + name
          : row.ids[0] === id
            ? "apologizing to " + name
            : name + "’s apology";
    }
    // A small lift from a low mood, or a small dip from a high one, still
    // needs words that agree with the label beside them.
    if (brighter !== cheerful)
      return (
        (brighter ? "Feeling a little better after " : "A little less cheerful after ") +
        cause +
        "."
      );
    return known[1] + " " + cause + ".";
  }
  // Describe only changes supported by the recorded before/after values.
  function effects(e, T, key, includeMood = true) {
    if (e.kind === "drift" || e.kind === "space" || !e.bonds) return "";
    const parts = [],
      changes = e.bonds.filter(([a, b]) => !key || T.pair(a, b) === key);
    if (changes.length === 1) {
      const [a, b, old, next] = changes[0];
      if (next !== old) {
        const closer = next > old;
        const change = closer
          ? next <= 0
            ? "Some tension eased"
            : "Their bond grew stronger"
          : next < 0
            ? "Tension grew"
            : "They grew a little less close";
        parts.push(
          change + (old < -35 && next < -35 && closer ? ", though they remained rivals." : "."),
        );
      }
    } else if (changes.some(([, , a, b]) => b > a))
      parts.push("The gathering strengthened ties among the neighbors.");
    if (includeMood)
      for (const up of [true, false]) {
        const names = e.ids
          .filter((id, i) => {
            const values = e.moods?.[i];
            return values && values[0] !== values[1] && values[1] > values[0] === up;
          })
          .map((i) => T.PEOPLE[i].name);
        if (names.length)
          parts.push(
            (names.length === 2 ? "Both" : names.join(" and ")) +
              (up ? " felt happier." : " felt worse."),
          );
      }
    return parts.join(" ");
  }
  function evidence(T, formatTime, rows, key) {
    const rendered = rows
      .map((e) => {
        const where = e.loc ? " · " + T.LOC[e.loc].name : "";
        const when = "Day " + T.day(e) + " · " + formatTime(T.hour(e)) + where;
        return (
          '<div class="encounter" data-encounter="' +
          e.id +
          '"><small>' +
          escape(when) +
          "</small>" +
          escape(account(e, T) + " " + effects(e, T, key)) +
          "</div>"
        );
      })
      .join("");
    return '<section class="evidence" data-evidence="' + key + '">' + rendered + "</section>";
  }
  function pairHistory(s, T, formatTime, i, j) {
    const key = T.pair(i, j),
      all = (s.social || [])
        .filter((e) => e.bonds.some(([a, b]) => T.pair(a, b) === key))
        .reverse();
    if (!all.length) return '<small class="no-encounter">No recent record for this pair.</small>';
    // Keep the last personal cause accessible even after several midnights.
    const recent = all.slice(0, 3),
      last = all.find((e) => e.kind !== "drift" && e.kind !== "space");
    if (last && !recent.includes(last)) recent.push(last);
    for (const e of recent.slice()) {
      if (!e.source) continue;
      // Include the intervening choices and changes to show what led up to the repair.
      for (const step of all) {
        if (step.id >= e.source && step.id < e.id && !recent.includes(step)) recent.push(step);
      }
    }
    return evidence(
      T,
      formatTime,
      recent.sort((a, b) => b.id - a.id),
      key,
    );
  }
  function linkedHistory(s, T, formatTime, item) {
    if (item.title && item.edition === 1) return "";
    const row = item.socialId && s.social?.find((e) => e.id === item.socialId);
    if (!row) return "";
    // A tradition announcement may link to its founding encounter, but
    // the pair's outcome belongs to that encounter, not the announcement.
    if (
      item.title &&
      ((item.kind === "Town traditions" && row.kind !== "gathering") ||
        (row.kind === "gathering" && item.kind === "Connections"))
    )
      return "";
    return escape(effects(row, T, undefined, !item.shift));
  }
  const api = {
    interaction,
    cueSummary,
    feeling,
    felt,
    account,
    effects,
    pairHistory,
    linkedHistory,
    TOPICS,
    bands,
    content,
    init,
    chip,
    track,
    energyLabel,
    energyChip,
    energyTrack,
    chapter,
    traditionStage,
    traditionCard,
    help,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TownGuide = api;
  if (typeof document !== "undefined") init(document, root.Town);
})(globalThis);
