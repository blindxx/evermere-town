(function (root) {
  "use strict";
  // Draws the map. The page passes in everything a frame shows. Nothing here
  // changes it, and only the painted scenery is kept between frames.
  const { PEOPLE, LOC, hour } = root.Town,
    { ROADS, BUILDINGS, DOORS, FOUNTAIN, FENCE, ASLEEP, whoIsAt } = root.TownMotion;
  // The map's own pixels. Places, roads and positions all use them.
  const W = 1000,
    H = 660;
  function path(c, pts, fill, stroke, width = 1) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (fill) {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.lineJoin = "round";
      c.lineCap = "round";
      c.stroke();
    }
  }
  function ellipse(c, x, y, rx, ry, fill, stroke = null, w = 1) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke();
    }
  }
  function round(c, x, y, w, h, r, fill, stroke = null, lw = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  function line(c, pts, color, width = 1) {
    path(c, pts, null, color, width);
  }
  function text(c, t, x, y, font, fill, align = "center") {
    c.font = font;
    c.fillStyle = fill;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(t, x, y);
  }
  // The scenery: painted once, always the same way, on a canvas of its own.
  let g, seed;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function trail(pts, w = 25) {
    line(g, pts, "#89aa72", w + 9);
    line(g, pts, "#d3c39b", w + 4);
    line(g, pts, "#e9d9b2", w);
    for (let i = 0; i < pts.length - 1; i++) {
      let [x, y] = pts[i],
        [u, v] = pts[i + 1],
        len = Math.hypot(x - u, y - v);
      for (let d = 8; d < len; d += 18) {
        let a = d / len;
        ellipse(
          g,
          x + (u - x) * a + (rand() - 0.5) * w * 0.6,
          y + (v - y) * a + (rand() - 0.5) * w * 0.6,
          2.5,
          1.2,
          "#b9a88766",
        );
      }
    }
  }
  function tree(x, y, k = 1, type = 0) {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    ellipse(g, 5, 9, 23, 12, "#486b493b");
    round(g, -4, -8, 8, 24, 2, "#7e6146");
    if (type === 1) {
      path(
        g,
        [
          [-25, 2],
          [0, -43],
          [25, 2],
        ],
        "#3f755d",
        "#365c49",
        1.5,
      );
      path(
        g,
        [
          [-19, -10],
          [0, -55],
          [19, -10],
        ],
        "#5c9270",
      );
      path(
        g,
        [
          [-12, -31],
          [0, -64],
          [12, -31],
        ],
        "#89aa75",
      );
    } else {
      ellipse(g, -14, -16, 15, 18, "#527c50");
      ellipse(g, 10, -17, 20, 19, "#659153");
      ellipse(g, 0, -29, 21, 22, "#79a45f");
      ellipse(g, -9, -33, 10, 13, "#9cbb70");
      ellipse(g, 13, -7, 13, 11, "#628f59");
      if (type === 2)
        for (let j = 0; j < 6; j++)
          ellipse(g, (rand() - 0.5) * 32, -10 - rand() * 28, 3, 3, "#dfb5a5");
    }
    g.restore();
  }
  function bush(x, y, k = 1) {
    for (let i = 0; i < 3; i++)
      ellipse(
        g,
        x + (i - 1) * 9 * k,
        y - (i === 1 ? 6 : 0) * k,
        9 * k,
        7 * k,
        ["#6e9858", "#93b46a", "#7da15a"][i],
      );
  }
  function flowers(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      let xx = x + (rand() - 0.5) * 30,
        yy = y + (rand() - 0.5) * 16;
      line(
        g,
        [
          [xx, yy],
          [xx, yy - 5],
        ],
        "#698d4b",
        1.3,
      );
      ellipse(g, xx, yy - 5, 2.8, 2.8, pickColor());
    }
  }
  function pickColor() {
    return ["#f4e3a6", "#f1bbb6", "#f5f0cb", "#cea4c9"][Math.floor(rand() * 4)];
  }
  function sign(label, x, y) {
    let w = g.measureText(label).width;
    g.font = "bold 13px Georgia";
    w = g.measureText(label).width + 18;
    round(g, x - w / 2, y - 10, w, 21, 6, "#f6edcf", "#867f62", 1);
    text(g, label, x, y + 1, "bold 13px Georgia", "#464c37");
  }
  function cottage(x, y, k, wall, roof, kind) {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    ellipse(g, 7, 9, 60, 26, "#445c3d25");
    let body = "#6b6d4c";
    path(
      g,
      [
        [-44, -48],
        [45, -48],
        [67, -30],
        [67, 9],
        [44, 21],
        [-44, 21],
      ],
      wall,
      "#6d7054",
      1.5,
    );
    path(
      g,
      [
        [45, -48],
        [67, -30],
        [67, 9],
        [45, 21],
      ],
      "#00000016",
    );
    round(g, -45, -45, 90, 65, 3, wall, body, 1.5);
    path(
      g,
      [
        [-58, -42],
        [0, -87],
        [59, -42],
        [79, -29],
        [22, -78],
        [0, -91],
      ],
      roof,
      "#6b5e43",
      2,
    );
    path(
      g,
      [
        [-58, -42],
        [0, -89],
        [57, -42],
      ],
      roof,
      "#655d48",
      2,
    );
    path(
      g,
      [
        [0, -89],
        [22, -78],
        [78, -29],
        [57, -42],
      ],
      "#00000024",
    );
    for (let yy = -45; yy < 17; yy += 10)
      line(
        g,
        [
          [-44, yy],
          [44, yy],
        ],
        "#624d3d14",
        1,
      );
    round(g, -9, -15, 20, 35, 3, "#8c6d49", "#5b5944", 1.2);
    ellipse(g, 6, 3, 2, 2, "#e4c17d");
    for (let wx of [-32, 21]) {
      round(g, wx, -23, 14, 17, 2, "#f5d995", "#735e49", 1.8);
      line(
        g,
        [
          [wx + 7, -22],
          [wx + 7, -7],
        ],
        "#9d8154",
        1.5,
      );
      line(
        g,
        [
          [wx, -15],
          [wx + 14, -15],
        ],
        "#9d8154",
        1.5,
      );
    }
    round(g, -29, -78, 12, 24, 1, "#977d5d", "#6c6751");
    round(g, -32, -80, 18, 5, 1, "#a28a64");
    if (kind) {
      round(g, -22, -37, 44, 11, 2, "#f7eed1", "#6e7358");
      text(g, kind, 0, -31, "bold 9px Georgia", "#555c43");
    }
    g.restore();
  }
  function scene() {
    g.fillStyle = "#a8c48a";
    g.fillRect(0, 0, W, H);
    let grad = g.createLinearGradient(0, 0, 1000, 660);
    grad.addColorStop(0, "#bfd29a");
    grad.addColorStop(1, "#92b279");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1300; i++) {
      let x = rand() * W,
        y = rand() * H;
      ellipse(
        g,
        x,
        y,
        rand() * 3 + 1,
        rand() * 1.8 + 0.5,
        rand() > 0.5 ? "#e1e6af55" : "#759d5d40",
      );
    }
    // The river loops around the southern edge.
    g.beginPath();
    g.moveTo(-30, 575);
    g.bezierCurveTo(170, 515, 232, 640, 395, 580);
    g.bezierCurveTo(515, 533, 657, 625, 784, 566);
    g.bezierCurveTo(903, 511, 955, 551, 1040, 483);
    g.strokeStyle = "#749e78";
    g.lineWidth = 89;
    g.stroke();
    g.strokeStyle = "#d6d1a8";
    g.lineWidth = 77;
    g.stroke();
    g.strokeStyle = "#75aab0";
    g.lineWidth = 66;
    g.stroke();
    g.strokeStyle = "#91c2c3";
    g.lineWidth = 50;
    g.stroke();
    for (let i = 0; i < 115; i++) {
      let x = rand() * 1000,
        y = 575 + Math.sin(x / 100) * 18;
      if (x > 770) y -= (x - 770) * 0.32;
      line(
        g,
        [
          [x, y],
          [x + 5 + rand() * 12, y],
        ],
        "#d9ebd66c",
        1.5,
      );
    }
    // patterned paths are a connected little street network.
    for (const road of ROADS) trail(road.points, road.width);
    // square and fountain
    ellipse(g, 498, 320, 80, 48, "#bcac81", "#9c9d72", 2);
    ellipse(g, 498, 320, 73, 43, "#e4d7b2");
    for (let i = 0; i < 12; i++) {
      let a = (i * Math.PI) / 6;
      line(
        g,
        [
          [498 + Math.cos(a) * 26, 320 + Math.sin(a) * 15],
          [498 + Math.cos(a) * 70, 320 + Math.sin(a) * 40],
        ],
        "#bdad8b99",
        1.3,
      );
    }
    ellipse(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.width, FOUNTAIN.height, "#8c9b91", "#736b57", 2);
    ellipse(g, 498, 304, 23, 13, "#80b6c1", "#d8e8d7", 2);
    round(g, 494, 282, 8, 21, 2, "#bbbca7");
    ellipse(g, 498, 283, 11, 5, "#e5dfc7");
    line(
      g,
      [
        [498, 280],
        [498, 266],
      ],
      "#f1f7e6",
      2,
    );
    for (let x of [435, 555]) {
      round(g, x - 13, 338, 26, 7, 2, "#8f7950");
      line(
        g,
        [
          [x - 10, 345],
          [x - 10, 352],
        ],
        "#665a42",
        3,
      );
      line(
        g,
        [
          [x + 10, 345],
          [x + 10, 352],
        ],
        "#665a42",
        3,
      );
    }
    // cottage neighborhoods and shop fronts
    for (const { x, y, size, wall, roof, board } of Object.values(BUILDINGS))
      cottage(x, y, size, wall, roof, board);
    // garden plots
    round(g, 671, 123, 120, 71, 9, "#d7c19a", "#9e966e", 2);
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 3; c++) {
        let x = 683 + c * 33,
          y = 135 + r * 26;
        round(g, x, y, 27, 18, 3, "#906f46");
        for (let j = 0; j < 3; j++) {
          let xx = x + 5 + j * 8;
          ellipse(g, xx, y + 8, 4, 5, "#7da154");
          ellipse(g, xx, y + 5, 3, 3, ["#e2ac56", "#e6a4a2", "#eae2a4"][c]);
        }
      }
    // The fence, with a gate where the path arrives.
    const { left, right, top, bottom, gate } = FENCE;
    for (const side of [
      [
        [left, top],
        [left, bottom],
        [gate[0], bottom],
      ],
      [
        [gate[1], bottom],
        [right, bottom],
        [right, top],
      ],
    ])
      line(g, side, "#c5b17f", 3);
    for (const x of [666, 679, 692, 705, 718, 744, 757, 770, 783, 796])
      line(
        g,
        [
          [x, 191],
          [x, 199],
        ],
        "#876c50",
        3,
      );
    // lush landscape clusters and scattered little flowers
    let woods = [
      [34, 85],
      [65, 92],
      [28, 145],
      [164, 112],
      [205, 137],
      [345, 88],
      [371, 116],
      [413, 62],
      [590, 61],
      [620, 87],
      [795, 55],
      [927, 76],
      [967, 108],
      [964, 181],
      [916, 230],
      [954, 327],
      [928, 478],
      [780, 474],
      [812, 518],
      [695, 532],
      [642, 551],
      [395, 543],
      [351, 555],
      [270, 510],
      [195, 525],
      [45, 509],
      [49, 395],
      [41, 261],
      [166, 294],
      [363, 311],
      [618, 314],
      [614, 424],
      [385, 427],
      [315, 367],
      [794, 365],
      [749, 289],
    ];
    woods.forEach(([x, y], i) =>
      tree(x, y, 0.65 + rand() * 0.45, i % 5 === 0 ? 1 : i % 4 === 0 ? 2 : 0),
    );
    for (let [x, y] of [
      [158, 190],
      [57, 345],
      [327, 224],
      [392, 203],
      [553, 159],
      [595, 229],
      [786, 239],
      [822, 401],
      [655, 430],
      [278, 441],
      [458, 445],
      [551, 503],
      [145, 463],
      [333, 484],
      [91, 100],
    ]) {
      bush(x, y, 0.9);
      flowers(x + 12, y + 10);
    }
    sign("Crumb & Clover", 292, 236);
    sign("Firefly Inn", 498, 151);
    sign("Sunpatch Garden", 731, 215);
    sign("Bellflower Square", 498, 363);
    sign("The Tinkery", 228, 428);
    sign("The Book Nook", 708, 416);
    sign("Whisperbank", 505, 514);

    g.strokeStyle = "#f5efd1a0";
    g.lineWidth = 1;
    g.strokeRect(7, 7, 986, 646);
  }
  // Everything that moves is drawn over the scenery on each frame.
  function bezierPoint(p, t) {
    let u = 1 - t;
    return [
      u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
      u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
    ];
  }
  const riverCurves = [
    [
      [-30, 575],
      [170, 515],
      [232, 640],
      [395, 580],
    ],
    [
      [395, 580],
      [515, 533],
      [657, 625],
      [784, 566],
    ],
    [
      [784, 566],
      [903, 511],
      [955, 551],
      [1040, 483],
    ],
  ];
  // The dock and the boat, drawn over the water's moving highlights.
  function dock(c) {
    round(c, 485, 540, 39, 47, 3, "#a2875e", "#746749", 2);
    for (let y = 544; y < 585; y += 7)
      line(
        c,
        [
          [485, y],
          [523, y],
        ],
        "#d6b88b",
        1.5,
      );
    ellipse(c, 558, 585, 24, 9, "#916846", "#5e6250", 2);
    ellipse(c, 558, 585, 17, 5, "#b7a480");
    line(
      c,
      [
        [548, 570],
        [566, 593],
      ],
      "#d9bd8e",
      3,
    );
  }
  function atmosphere(c, t, h, weather) {
    // Flowing short highlights remain on the river centerline and drift with its bends.
    riverCurves.forEach((curve, j) => {
      for (let i = 0; i < 9; i++) {
        const f = (i / 9 + t * 0.000022 + j * 0.07) % 1,
          [x, y] = bezierPoint(curve, f),
          offset = Math.sin(i * 3.2 + j) * 15;
        line(
          c,
          [
            [x - 5, y + offset],
            [x + 5 + Math.sin(t * 0.002 + i) * 3, y + offset],
          ],
          "#e3f5e57c",
          1.8,
        );
      }
    });
    dock(c);
    if (h >= 6 && h < 20 && weather !== "Rain") {
      // Smoke wanders from real chimneys; tiny butterflies orbit the planted beds.
      for (const { x, y, size: k } of [BUILDINGS.bakery, BUILDINGS.inn])
        for (let i = 0; i < 5; i++) {
          let f = (t * 0.00022 + i / 5) % 1;
          ellipse(
            c,
            x - 23 * k + f * 18 + Math.sin(f * 5 + i) * 5,
            y - 78 * k - f * 28,
            3 + f * 5,
            2 + f * 3,
            "rgba(243,239,218," + 0.24 * (1 - f) + ")",
          );
        }
      [
        [655, 211],
        [343, 244],
        [565, 160],
        [760, 222],
      ].forEach(([x, y], i) => {
        let px = x + Math.sin(t * 0.0008 + i * 2) * 12,
          py = y + Math.cos(t * 0.0011 + i) * 7,
          wing = 1 + Math.abs(Math.sin(t * 0.015 + i)) * 2.5;
        ellipse(c, px - wing, py, wing, 2.2, "#f3d18b");
        ellipse(c, px + wing, py, wing, 2.2, "#e9b9a2");
      });
    }
    // Fountain droplets.
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.001 + i / 5) % 1;
      ellipse(
        c,
        498 + Math.sin(f * Math.PI) * Math.cos(i * 2) * 14,
        280 - Math.sin(f * Math.PI) * 8 + f * 20,
        1.2,
        1.7,
        "#f0f9e6b0",
      );
    }
  }
  // A door stands open while someone awake is inside, and as anyone steps through it.
  function isOpen(loc, { town, positions }) {
    const [x, y] = DOORS[loc];
    return (
      whoIsAt(loc, town, positions).inside.some((i) => !ASLEEP.has(town.people[i].activity)) ||
      positions.some((p) => !p.inside && Math.hypot(p.x - x, p.y - y) < 12)
    );
  }
  function openDoors(c, view) {
    for (const [loc, { x, y, size }] of Object.entries(BUILDINGS)) {
      if (!isOpen(loc, view)) continue;
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      round(c, -9, -15, 20, 35, 3, "#57402e", "#5b5944", 1.2);
      path(c, [...pts(-8, 19, 10, 19), ...pts(7, 8, -5, 8)], "#f3d79a66");
      const leaf = [...pts(-9, -14, -18, -9), ...pts(-18, 25, -9, 19)];
      path(c, leaf, "#8c6d49");
      line(c, [...leaf, leaf[0]], "#5b5944", 1.2);
      ellipse(c, -16, 8, 1.5, 1.8, "#e4c17d");
      c.restore();
    }
  }
  // Whose cottage it is, on the full map only.
  function cottageNames(c) {
    for (const [loc, { name, x, y }] of Object.entries(LOC)) {
      if (!loc.startsWith("home")) continue;
      const label = name.split(" ")[0];
      c.font = "bold 10px Georgia";
      const w = c.measureText(label).width + 12;
      round(c, x - w / 2, y + 11, w, 15, 5, "#f6edcfd9", "#867f62", 0.8);
      text(c, label, x, y + 19, "bold 10px Georgia", "#464c37");
    }
  }
  // Points out a building: under the mouse, chosen, or with the followed neighbor inside.
  function outline(c, { x, y, size }) {
    const edge = [
      [-45, 21],
      [-45, -38],
      [-60, -41],
      [0, -92],
      [23, -80],
      [81, -28],
      [68, -28],
      [68, 10],
      [45, 21],
    ].map(([u, v]) => [x + u * size, y + v * size]);
    for (const [color, width] of [
      ["#2f4839", 5],
      ["#fff5bc", 2.5],
    ])
      line(c, [...edge, edge[0]], color, width);
  }
  // What a building shows for a neighbor inside: the name of the one being followed, and a
  // feeling or sleep over the roof.
  function overRoofs(c, view) {
    const { positions, thoughts, selected } = view,
      taken = new Map();
    const roof = (i) => {
      const { x, y, size } = BUILDINGS[positions[i].loc];
      return [x, y - 91 * size];
    };
    const named = positions[selected]?.inside;
    if (named) {
      const [x, y] = roof(selected);
      nameLabel(c, PEOPLE[selected].name, x, Math.max(12, y - 7));
    }
    for (const { i, kind } of thoughts) {
      if (!positions[i].inside) continue;
      const loc = positions[i].loc,
        before = taken.get(loc) || 0,
        size = view.small ? 1.7 : 1,
        [x, y] = roof(i);
      taken.set(loc, before + 1);
      const gap = named && positions[selected].loc === loc ? 20 + 4 * size : 6;
      drawThought(c, x + gap + before * 24 * size, Math.max(21 * size, y + 6), 1, kind, size);
    }
  }
  // Whether someone awake is there, inside or out front.
  function inUse(loc, { town, positions }) {
    const { inside, front } = whoIsAt(loc, town, positions);
    return [...inside, ...front].some((i) => !ASLEEP.has(town.people[i].activity));
  }
  const powerOut = (town) => town.event?.id === "power";
  // A building's windows shine while it is in use, and the others keep a faint glow.
  function nightLights(c, view) {
    const { town, time: t, darkness: night } = view;
    if (night <= 0.025) return;
    c.save();
    for (const [loc, { x, y, size: k }] of powerOut(town) ? [] : Object.entries(BUILDINGS)) {
      const lit = inUse(loc, view);
      c.globalAlpha = Math.min(0.8, night * 2.4) * (lit ? 1 : 0.3);
      for (const wx of [-25, 28]) {
        ellipse(c, x + wx * k, y - 15 * k, 11 * k, 10 * k, "#f9d67632");
        round(c, x + (wx - 5) * k, y - 21 * k, 10 * k, 12 * k, 2, "#f9d889");
      }
      if (lit && isOpen(loc, view)) round(c, x - 8 * k, y - 14 * k, 18 * k, 33 * k, 2, "#f9d88970");
    }
    c.restore();
    for (let i = 0; i < 18; i++) {
      let x = ((i * 151 + 55) % W) + Math.sin(t * 0.001 + i) * 6,
        y = 350 + ((i * 79) % 230) + Math.cos(t * 0.0013 + i) * 4;
      ellipse(c, x, y, 1.2 + Math.sin(t * 0.004 + i) * 0.65, 1.3, "#fff0a2aa");
    }
  }
  // When the town loses power every window turns dark, at any hour. A building in use has a
  // candle in each.
  function candlelight(c, view) {
    if (!powerOut(view.town)) return;
    const t = view.reduced ? 0 : view.time;
    for (const [loc, { x, y, size: k }] of Object.entries(BUILDINGS)) {
      const lit = inUse(loc, view);
      for (const wx of [-25, 28]) {
        const px = x + wx * k,
          py = y - 15 * k;
        round(c, px - 5.5 * k, py - 6.5 * k, 11 * k, 13 * k, 2, "#2b3338");
        if (!lit) continue;
        // No two flames move together. A cottage's is a little large for its window, so that
        // it can be seen on a phone.
        const flicker = Math.sin(t * 0.009 + px) * 0.6 + Math.sin(t * 0.023 + px * 2) * 0.4,
          size = Math.max(0.8, k),
          at = (aside, down, w, h, color) =>
            ellipse(c, px + aside, py + down, w * size, h * size, color);
        at(0, 0, 22 + flicker * 3, 21 + flicker * 3, "#ffb84a30");
        at(0, 0, 13 + flicker * 2, 13 + flicker * 2, "#ffc45c50");
        at(flicker * 0.5, 1, 2.8, 5.8 + flicker * 1.1, "#ff9d2e");
        at(flicker * 0.4, 2.4, 1.4, 3 + flicker * 0.6, "#fff3c0");
      }
    }
  }
  // What a neighbor can hold. Each is drawn as if they stood at 0, 0 and faced right, with
  // the hand near 11, -8. "sway" is a small movement up and down, and t the time.
  const glow = (c, x, y, r) => {
    ellipse(c, x, y, r, r, "#ffe08a30");
    ellipse(c, x, y, r * 0.6, r * 0.6, "#ffe08a48");
  };
  const kite = (c, x, y, sway) => {
    const [top, right, foot, left] = [
      [x, y - 11],
      [x + 7, y - 1],
      [x, y + 9],
      [x - 7, y - 1],
    ];
    line(c, [foot, [x - 3 + sway, y + 15], [x + 2 - sway, y + 21]], "#7fa7c4", 1.4);
    path(c, [top, right, foot, left], "#e0684f", "#8b3a2c", 0.9);
    path(c, [top, right, foot], "#f2c14e");
  };
  const ITEMS = {
    dough(c, sway) {
      ellipse(c, 12, -8, 7 + sway * 0.5, 4.5 - sway * 0.4, "#f6e8cb", "#b59b72");
    },
    loaf(c, sway) {
      ellipse(c, 12, -8 + sway, 7, 4, "#e5ba70", "#96724b");
      for (const x of [9, 12, 15]) line(c, pts(x, -10 + sway, x + 2, -7 + sway), "#f6e0a8", 1.2);
    },
    rolls(c) {
      for (const x of [9, 14, 19]) ellipse(c, x, -10, 3.2, 2.6, "#e5ba70", "#96724b");
      path(c, [...pts(5, -9, 23, -9), ...pts(20, -1, 8, -1)], "#a87f4f", "#6f5233");
    },
    bun(c, sway) {
      ellipse(c, 11, -12 + sway, 4.5, 3.4, "#e5ba70", "#96724b");
      ellipse(c, 10, -13 + sway, 1.8, 0.9, "#f6e0a8");
    },
    tray(c, sway, t) {
      for (const x of [10, 18]) {
        const rise = (t * 0.0005 + x / 16) % 1;
        ellipse(c, x, -14 - rise * 10, 1.3, 2, "rgba(255,255,255," + (1 - rise) + ")");
        ellipse(c, x, -9, 4.4, 3, "#e5ba70", "#96724b");
      }
      line(c, pts(4, -5, 24, -5), "#8a643c", 2.5);
    },
    birds(c, sway, t) {
      for (const [x, y] of [...pts(14, 4, 22, 7), [26, 3]]) ellipse(c, x, y, 0.9, 0.7, "#f6e4b8");
      for (const [x, y, way] of [
        [17, 3, 1],
        [30, 6, -1],
      ]) {
        const peck = y - 6 + Math.max(0, Math.sin(t * 0.004 + x)) * 3;
        line(c, pts(x - way * 3, y - 3, x - way * 7, y - 4.5), "#6d5543", 1.6);
        ellipse(c, x, y - 3, 3.8, 2.7, "#94775d", "#6d5543", 0.6);
        line(c, pts(x + way * 5, peck, x + way * 7, peck + 0.5), "#e0a03c", 1.3);
        ellipse(c, x + way * 3.4, peck, 2.1, 2, "#6d5543");
      }
    },
    cup(c, sway, t) {
      for (const k of [0, 1]) {
        const rise = (t * 0.0006 + k / 2) % 1;
        ellipse(c, 11 + k * 3, -15 - rise * 9, 1.3, 1.9, "rgba(255,255,255," + (1 - rise) + ")");
      }
      ellipse(c, 17, -9, 2.4, 2.6, "#0000", "#7a8f92", 1.4);
      round(c, 7, -13, 9, 8, 2, "#f4f1e4", "#7a8f92");
    },
    rod(c, sway, t) {
      const ripple = (t * 0.0005) % 1;
      line(c, [...pts(10, -10, 27, -23), [32, 8]], "#7a6348", 1.5);
      ellipse(c, 32, 11, 4 + ripple * 6, 2 + ripple * 2.5, "#0000", "#eefaf5aa");
      ellipse(c, 32, 10 + sway * 0.3, 3, 2, "#e0684f", "#fff6df");
    },
    spyglass(c) {
      line(c, pts(3, -23, 13, -25), "#8a5f3a", 4);
      line(c, pts(12, -25, 20, -26.5), "#c99a4b", 5);
    },
    pebble(c, sway) {
      ellipse(c, 12, -9 + sway * 0.5, 4.2, 3, "#9aa4a8", "#5f686c");
      ellipse(c, 11, -10 + sway * 0.5, 1.5, 0.8, "#d3dadb");
    },
    skips(c, sway, t, y) {
      ITEMS.pebble(c, sway);
      // No open water is in reach from the end of the dock, so only the stone shows there.
      if (y > 570) return;
      // Out across the river, one after another, short of the dock and the boat.
      const at = (t * 0.0007) % 1;
      [...pts(21, 19, 24, 26), [27, 31]].forEach(([x, y], k) => {
        const age = at * 4 - k;
        if (age > 0 && age < 1.6)
          ellipse(c, x, y, 2 + age * 4, 1 + age * 1.6, "#0000", "#f3fbf6cc", 1.2);
      });
    },
    net(c, sway) {
      const top = [5, 11, 17, 23],
        foot = [8, 12, 16, 20];
      for (const k of [0, 1, 2]) {
        line(c, pts(top[k], -13, foot[k + 1] + sway * 0.4, 3), "#8a7750", 1);
        line(c, pts(top[k + 1], -13, foot[k] + sway * 0.4, 3), "#8a7750", 1);
      }
      line(c, pts(4, -13, 24, -13), "#6f5f40", 1.5);
      for (const x of [5, 14, 23]) ellipse(c, x, -13, 2, 2, "#d9764f");
    },
    carving(c, sway) {
      path(c, [[16, -10], ...pts(21, -13, 21, -7)], "#c99a63", "#7a5a38", 0.9);
      ellipse(c, 12, -10, 5.5, 3, "#c99a63", "#7a5a38");
      ellipse(c, 8.8, -10.5, 0.8, 0.8, "#4d3a26");
      line(c, pts(8 + sway, -17, 14 + sway, -14), "#b9c4c6", 1.8);
    },
    boat(c, sway, t, y) {
      // On the water from the bank. No open water is in reach from the dock, so it stays in hand.
      const afloat = y > 515 && y < 545,
        [u, v] = afloat ? [24 + Math.sin(t * 0.0009) * 3, 26 + sway * 0.4] : [13, -9];
      if (afloat) ellipse(c, u, v + 2, 9, 2.5, "#0000", "#f3fbf6cc", 1.2);
      path(c, [[u, v - 10], ...pts(u + 4, v - 2, u - 4, v - 2)], "#fffdf4", "#8b979c", 0.8);
      path(
        c,
        [...pts(u - 8, v - 3, u + 8, v - 3), ...pts(u + 4, v + 2, u - 4, v + 2)],
        "#fffdf4",
        "#8b979c",
        0.8,
      );
    },
    posy(c, sway) {
      for (const [x, y, color] of [
        [8, -17, "#f2c14e"],
        [17, -16, "#d98aa8"],
        [12.5, -20, "#8f9fd6"],
      ]) {
        line(c, pts(11, -7, x + sway * 0.3, y), "#698d4b", 1.3);
        ellipse(c, x + sway * 0.3, y, 3, 3, color, "#fff6df", 0.8);
      }
    },
    trowel(c, sway) {
      line(c, pts(10, -9 + sway, 14, -3 + sway), "#8a5f3a", 3);
      path(c, [...pts(12, -4 + sway, 17, -4 + sway), [17, 4 + sway]], "#a9b6b8", "#5f6d70");
    },
    can(c, sway, t) {
      const fall = (t * 0.002) % 1;
      round(c, 7, -10 + sway, 10, 8, 2, "#719ba3", "#526b68");
      line(c, pts(16, -7 + sway, 23, -11 + sway), "#719ba3", 2.5);
      for (const k of [0, 1, 2])
        ellipse(c, 23 + k * 2, -8 + sway + ((fall + k / 3) % 1) * 11, 1, 1.8, "#d6eef0");
    },
    seeds(c) {
      round(c, 7, -15, 9, 11, 1, "#f3e6bd", "#8d7b4f");
      ellipse(c, 11.5, -10, 2.4, 2.4, "#e2ac56");
      line(c, pts(11.5, -8, 11.5, -5), "#698d4b", 1.3);
    },
    boot(c, sway) {
      const tip = 12 + sway * 0.4;
      line(c, pts(11.5, -11, tip, -20), "#698d4b", 1.6);
      for (const x of [-2.8, 2.8]) ellipse(c, tip + x, -20, 3, 1.8, "#7fa35a", "#55773b", 0.6);
      path(
        c,
        [...pts(7, -12, 15, -12), ...pts(15, -5, 22, -3), ...pts(22, 2, 7, 2)],
        "#8a5f3a",
        "#55402b",
      );
    },
    moonflower(c, sway) {
      line(c, pts(17, 6, 16, -7), "#5f8a5a", 1.8);
      ellipse(c, 20, -1, 3.4, 1.8, "#7fa35a");
      glow(c, 16, -10, 10);
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5 + sway * 0.05;
        ellipse(c, 16 + Math.cos(a) * 3.6, -10 + Math.sin(a) * 3.6, 2.6, 2.6, "#fbf9ff");
      }
      ellipse(c, 16, -10, 1.8, 1.8, "#f2d98a");
    },
    butterflies(c, sway, t) {
      ["#f0b45c", "#dd8f9f", "#f6e7a6"].forEach((color, k) => {
        const x = 18 + Math.sin(t * 0.0012 + k * 2.1) * 11,
          y = -17 + Math.cos(t * 0.0016 + k * 1.7) * 9,
          wing = 1.2 + Math.abs(Math.sin(t * 0.015 + k)) * 2.4;
        for (const way of [-1, 1]) ellipse(c, x + way * wing, y, wing, 2.5, color, "#7a5a4a", 0.5);
      });
    },
    tinbird(c, sway, t) {
      const key = 0.7 + Math.abs(Math.cos(t * 0.004)) * 2.6;
      path(c, [[9, -12], ...pts(2, -16, 3, -10)], "#a9bcc4", "#5f737b", 0.9);
      line(c, pts(21, -16.5, 25, -15.5), "#e2a33d", 2);
      ellipse(c, 13, -12, 6, 4.2, "#a9bcc4", "#5f737b");
      ellipse(c, 18.5, -16.5, 3, 2.8, "#a9bcc4", "#5f737b");
      ellipse(c, 19.2, -17, 0.8, 0.8, "#33434a");
      path(c, [...pts(10, -13, 16, -13), [10, -19 - sway * 1.6]], "#dce8ec", "#5f737b", 0.9);
      line(c, pts(13, -8, 13, -4), "#8d6a26", 1.5);
      ellipse(c, 13, -2.5, key, 2.2, "#e2b64e", "#8d6a26", 0.8);
    },
    cog(c, sway, t) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + t * 0.0008;
        ellipse(c, 13 + Math.cos(a) * 6, -10 + Math.sin(a) * 6, 1.7, 1.7, "#9b7630");
      }
      ellipse(c, 13, -10, 5.5, 5.5, "#d6a84c", "#9b7630");
      ellipse(c, 13, -10, 1.9, 1.9, "#8b7f6a");
    },
    hammer(c, sway) {
      line(c, pts(10, -9, 15 + sway, -19), "#735c46", 2.5);
      line(c, pts(11 + sway, -21, 19 + sway, -18), "#819291", 4);
    },
    bell(c, sway) {
      line(c, pts(13, -23, 13, -19), "#7a6348", 2);
      ellipse(c, 13 + sway, -5.5, 2, 2, "#8d6a26");
      path(
        c,
        [...pts(6, -7, 9, -11), ...pts(10, -18, 16, -18), ...pts(17, -11, 20, -7)],
        "#e2b64e",
        "#8d6a26",
      );
    },
    blueprint(c) {
      round(c, 5, -19, 16, 12, 1, "#5f8fb8", "#3d6285");
      line(c, pts(8, -16, 18, -16), "#e6f1f8", 1);
      ellipse(c, 11, -11.5, 2.2, 2.2, "#0000", "#e6f1f8");
      line(c, pts(15, -13, 18, -10), "#e6f1f8", 1);
    },
    sign(c, sway) {
      const lean = sway * 1.2;
      line(c, pts(15, 6, 15, -14), "#7a6348", 2.6);
      path(
        c,
        [...pts(6, -22 + lean, 24, -22 - lean), ...pts(24, -12 - lean, 6, -12 + lean)],
        "#e0c084",
        "#7a6348",
      );
      line(c, pts(10, -17 + lean * 0.6, 20, -17 - lean * 0.6), "#7a6348", 1.4);
    },
    newspaper(c, sway) {
      const y = sway * 0.3;
      round(c, 3, -21 + y, 21, 15, 1, "#f7f4ea", "#7d7a6c");
      line(c, pts(6, -18 + y, 21, -18 + y), "#4d4a42", 1.8);
      for (const d of [-14.5, -12, -9.5])
        for (const x of [6, 15]) line(c, pts(x, d + y, x + 6, d + y), "#9c988a", 1);
    },
    sketch(c, sway) {
      round(c, 4, -20, 17, 13, 1, "#fffaf0", "#8a7c66");
      line(c, [...pts(6, -10, 9.5, -15), ...pts(13, -10, 16, -14), [19, -10]], "#7d6a55", 1.3);
      line(c, pts(17 + sway, -11, 23 + sway, -19), "#d9a441", 2);
    },
    books(c) {
      ["#a05a4b", "#5f8a6d", "#c79b4a"].forEach((color, k) =>
        round(c, 6 + (k % 2), -8 - k * 4, 13, 4, 1, color, "#4d4438", 0.8),
      );
    },
    book(c) {
      path(c, [...pts(5, -17, 13, -15), ...pts(21, -17, 21, -8), ...pts(13, -6, 5, -8)], "#8a5a6b");
      path(c, [...pts(6, -18, 13, -16), ...pts(13, -8, 6, -10)], "#fbf3da", "#8d7b5f", 0.8);
      path(c, [...pts(13, -16, 20, -18), ...pts(20, -10, 13, -8)], "#f4e8c6", "#8d7b5f", 0.8);
    },
    quill(c, sway) {
      ITEMS.book(c);
      line(c, pts(16 + sway, -12, 22 + sway, -25), "#f7f4ea", 3.5);
      line(c, pts(15 + sway, -10, 22 + sway, -25), "#6d7f9c", 1);
    },
    pages(c, sway) {
      round(c, 10, -18, 10, 12, 1, "#efe0b8", "#8d7b5f", 0.8);
      round(c, 6, -15, 10, 12, 1, "#fbf3da", "#8d7b5f", 0.8);
      line(c, pts(8, -11, 14, -11 + sway * 0.3), "#b0563f", 1.3);
    },
    chart(c) {
      path(c, [...pts(4, -18, 10, -20), ...pts(16, -18, 22, -20)], null, "#8d6f43", 1);
      path(
        c,
        [
          ...pts(4, -18, 10, -20),
          ...pts(16, -18, 22, -20),
          ...pts(22, -8, 16, -6),
          ...pts(10, -8, 4, -6),
        ],
        "#eed7a1",
        "#8d6f43",
      );
      line(c, [...pts(7, -10, 11, -13), [15, -11]], "#7a8f5a", 1.2);
      line(c, pts(16, -16, 20, -12), "#b8432f", 1.5);
      line(c, pts(20, -16, 16, -12), "#b8432f", 1.5);
    },
    lens(c, sway) {
      line(c, pts(10, -7, 13, -11 + sway * 0.4), "#735c46", 3);
      ellipse(c, 17, -16 + sway * 0.4, 5.5, 5.5, "#dff0f2b0", "#8a6a34", 2);
    },
    ball(c, sway, t) {
      const up = Math.abs(Math.sin(t * 0.0032));
      ellipse(c, 14, -11 - up * 17, 4.2, 4.2, "#d9644f", "#8b3a2c");
      ellipse(c, 13, -12.5 - up * 17, 1.4, 1.1, "#ffe7d9");
    },
    kite(c, sway) {
      kite(c, 15, -12, sway);
    },
    kiteAloft(c, sway, t) {
      const x = 36 + Math.sin(t * 0.0011) * 6,
        y = -74 + Math.cos(t * 0.0017) * 4;
      line(c, [...pts(11, -9, 22, -28), [x, y]], "#fbf6e6", 1);
      kite(c, x, y, sway);
    },
    coin(c, sway, t) {
      // Up and into the water, then another from the pocket.
      const f = Math.min(1, (t * 0.0006) % 1.6),
        flying = (t * 0.0006) % 1.6 < 1;
      const [x, y] = flying ? [11 + f * 20, -10 - Math.sin(f * Math.PI) * 20 + f * 6] : [12, -10];
      ellipse(
        c,
        x,
        y,
        flying ? 0.8 + Math.abs(Math.cos(t * 0.02)) * 2 : 2.8,
        2.8,
        "#f0c648",
        "#96721f",
      );
    },
    lantern(c, sway, t) {
      glow(c, 14, -4, 12 + Math.sin(t * 0.004));
      ellipse(c, 14, -10, 3, 3, "#0000", "#4f5147", 1.2);
      round(c, 10, -9, 8, 10, 2, "#ffdf84", "#4f5147", 1.4);
    },
    candle(c, sway, t) {
      const flicker = Math.sin(t * 0.011) * 0.7;
      glow(c, 12, -18, 13 + flicker);
      round(c, 10, -14, 4, 9, 1, "#fbf6e6", "#a59a7c", 0.8);
      ellipse(c, 12, -17.5, 1.9, 3.4 + flicker * 0.5, "#ffb53d");
      ellipse(c, 12, -17, 0.9, 1.7, "#fff3c0");
    },
    basket(c) {
      ellipse(c, 11, -8, 2.6, 2.6, "#d9644f");
      ellipse(c, 16, -9, 2.6, 2.6, "#7fa7c4");
      ellipse(c, 13.5, -7, 7, 7, "#0000", "#8a643c", 1.5);
      path(c, [...pts(6, -7, 21, -7), ...pts(19, 1, 8, 1)], "#b98d57", "#6f5233");
    },
    letter(c, sway) {
      round(c, 5, -20 + sway * 0.3, 14, 12, 1, "#fffaf0", "#8a7c66");
      for (const y of [-17, -14.5, -12])
        line(c, pts(7.5, y + sway * 0.3, y < -13 ? 16.5 : 12, y + sway * 0.3), "#8b93a5", 1);
      ellipse(c, 16, -11 + sway * 0.3, 2, 2, "#b8432f");
    },
    treat(c, sway) {
      const y = -8 + sway;
      line(c, pts(11, y, 19, y - 3), "#f6ecd2", 3.5);
      for (const [x, dy] of [
        [10, -1.5],
        [11, 2],
        [19, -5],
        [20, -1.5],
      ])
        ellipse(c, x, y + dy, 2.2, 2.2, "#f6ecd2", "#a8987a", 0.7);
    },
    pennant(c, sway) {
      line(c, pts(11, -7, 13, -38), "#7a6348", 1.6);
      path(c, [...pts(13, -38, 29, -33 + sway), [13, -28]], "#d9644f", "#8b3a2c", 0.8);
      ellipse(c, 17, -33 + sway * 0.3, 1.8, 1.8, "#fbe3a0");
    },
  };
  function pts(x, y, u, v) {
    return [
      [x, y],
      [u, v],
    ];
  }
  // What each activity puts in someone's hands, found by its text like the rest of its
  // definition. A second item goes in the other hand. Anything not listed needs none. What is
  // held indoors stays out of sight until the town has interiors.
  const GEAR = {
    "kneading dough": ["dough"],
    "testing a honey loaf": ["loaf"],
    "packing warm rolls": ["rolls"],
    "cooling loaves by the door": ["tray"],
    "casting a line": ["rod"],
    "watching kingfishers": ["spyglass"],
    "comparing river stones": ["pebble", "pebble"],
    "mending a net": ["net"],
    "planting bulbs": ["trowel"],
    "watering seedlings": ["can"],
    "saving seeds": ["seeds"],
    "planting seeds in old boots": ["boot"],
    "sorting brass gears": ["cog"],
    "testing a contraption": ["hammer"],
    "sketching blueprints": ["blueprint"],
    "tuning the weather bell": ["bell", "hammer"],
    "cataloguing books": ["books"],
    "writing town history": ["quill"],
    "mending old pages": ["pages"],
    "straightening crooked signs": ["sign"],
    "drawing a treasure map": ["chart"],
    "looking for lost buttons": ["lens"],
    "inventing a game": ["ball"],
    "building a kite": ["kite"],
    "tinkering by lamplight": ["hammer", "lantern"],
    "reading by lamplight": ["book", "lantern"],
    "mapping the moonlit square": ["chart", "lantern"],
    "tending the moonflowers": ["moonflower", "lantern"],
    "browsing the market": ["basket"],
    "investigating the letter": ["letter"],
    "watching fireflies": ["lantern"],
    "holding a candle": ["candle"],
    "looking for the puppy": ["treat"],
    "looking for the kitten": ["treat"],
    "drinking tea": ["cup"],
    "skipping stones": ["skips"],
    "reading a book": ["book"],
    "looking through old maps": ["chart"],
    "tossing a coin in the fountain": ["coin"],
    "reading the Evermere Post": ["newspaper"],
    "floating a paper boat": ["boat"],
    "counting butterflies": ["butterflies"],
    "sketching the rooftops": ["sketch"],
    "watching the stars": ["spyglass"],
    "feeding crumbs to the birds": ["birds"],
    "whittling a wooden fish": ["carving"],
    "picking wildflowers": ["posy"],
    "winding up a tin bird": ["tinbird"],
    "jotting down gossip": ["quill"],
    "flying a kite": ["kiteAloft"],
    "stopping for an early tea": ["cup"],
    "stopping by for a warm roll": ["bun"],
    "taking a lunch break": ["bun"],
    "celebrating Founders’ Day": ["pennant"],
    "joining The shared loaf": ["loaf"],
    "joining Seed-swap afternoon": ["seeds"],
    "joining Make-do club": ["hammer"],
    "joining The secret story circle": ["book"],
    "joining Whisperbank lantern walk": ["lantern"],
    "joining Teatime tales": ["cup"],
  };
  // Only for someone who has arrived and stands still. An umbrella takes the other hand.
  function drawGear(c, view, { x, y, i, umbrella }, side) {
    const { activity } = view.town.people[i],
      t = view.time,
      sway = Math.sin(t * 0.006 + i) * 2;
    if (!Object.hasOwn(GEAR, activity)) return;
    GEAR[activity].slice(0, umbrella ? 1 : 2).forEach((item, k) => {
      c.save();
      c.translate(x, y);
      c.scale(k ? -side : side, 1);
      ITEMS[item](c, sway, t, y);
      c.restore();
    });
  }
  // Fades out on the way in, and back in on the way out, over the last few steps.
  function doorway({ x, y }) {
    const steps = Object.values(DOORS).map((door) => Math.hypot(x - door[0], y - door[1]));
    return Math.min(1, 0.2 + Math.min(...steps) / 10);
  }
  // Each neighbor has an umbrella in their own color, held in the hand on this side. A shared
  // one is wider, and held between the two.
  function drawUmbrella(c, x, y, side, color, shared) {
    c.save();
    c.translate(x, y);
    c.scale(shared ? -side * 1.4 : side, 1);
    line(c, pts(11, -8, 7, -56), "#6b5a45", 1.8);
    c.beginPath();
    c.moveTo(-10, -39);
    c.bezierCurveTo(-8, -58, 20, -58, 23, -39);
    c.quadraticCurveTo(17, -43, 12, -39);
    c.quadraticCurveTo(6.5, -43, 1, -39);
    c.quadraticCurveTo(-4, -43, -10, -39);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#424a3d";
    c.lineWidth = 1.2;
    c.stroke();
    line(c, [...pts(1, -39, 7, -53), [12, -39]], "#fff6df99", 1);
    c.restore();
  }
  function nameLabel(c, name, x, y) {
    const w = 42;
    round(c, x - w / 2, y - 9, w, 17, 6, "#2f4839", "#f8f0d3");
    text(c, name, x, y, "bold 11px Arial", "#fff6df");
  }
  // Draws one neighbor, and returns what belongs above everyone: their name and thought.
  function drawResident(c, view, resident) {
    const { x, y, i, umbrella } = resident;
    const { positions, selected, hover, ring, reduced, time: t } = view;
    let p = PEOPLE[i],
      { moving, arrived, spot } = positions[i];
    let bob = moving ? Math.sin(t * 0.016 + i) * 2 : Math.sin(t * 0.003 + i) * 0.6;
    const meeting = !moving && positions[i].meeting;
    // Toward the other one, or toward what this spot is for.
    const facing = meeting ? -meeting.side : moving ? 0 : spot?.[2] || 0,
      angry = meeting?.kind === "dispute";
    const turn = meeting && !reduced && Math.sin(t * 0.003) * facing > 0;
    if (turn) bob += meeting.kind === "moment" ? -3 : angry ? -1 : 1;
    let yy = y + bob;
    c.save();
    c.globalAlpha = doorway(positions[i]);
    ellipse(c, x, y + 5, 12, 5, "#29483150");
    if (i === selected) {
      ellipse(c, x, y + 2, 18, 10, "#fff4bd60", "#fff5bc", 2.5);
    }
    if (ring?.person === i) drawRing(c, x, y, ring.age, reduced);
    let leg = moving ? Math.sin(t * 0.024 + i) * 3 : 0;
    line(
      c,
      [
        [x - 4, yy - 3],
        [x - 5 + leg, yy + 5],
      ],
      "#4b4c47",
      4,
    );
    line(
      c,
      [
        [x + 4, yy - 3],
        [x + 5 - leg, yy + 5],
      ],
      "#4b4c47",
      4,
    );
    round(c, x - 8, yy - 18, 16, 16, 5, p.color, "#424a3d", 1.2);
    line(
      c,
      [
        [x - 7, yy - 15],
        [x - 11, yy - (turn && facing < 0 ? 16 : 7)],
      ],
      p.color,
      4,
    );
    line(
      c,
      [
        [x + 7, yy - 15],
        [x + 11, yy - (turn && facing > 0 ? 16 : 8)],
      ],
      p.color,
      4,
    );
    ellipse(c, x, yy - 23, 9, 10, "#f5cba6", "#554a3f", 1.1);
    ellipse(c, x, yy - 29, 9, 5, p.hair);
    ellipse(c, x - 3 + facing, yy - 23, 1.2, 1.3, "#493a31");
    ellipse(c, x + 3 + facing, yy - 23, 1.2, 1.3, "#493a31");
    line(
      c,
      [
        [x - 2, yy - 19],
        [x + facing, angry ? yy - 21 : yy - 18],
        [x + 3 + facing, yy - 19],
      ],
      "#a67558",
      0.8,
    );
    if (i === 0) {
      round(c, x - 9, yy - 35, 18, 8, 3, "#f9eee1", "#9d947e");
    }
    if (i === 1) {
      round(c, x - 11, yy - 33, 22, 4, 2, "#b7a16e");
    }
    if (i === 2) {
      ellipse(c, x + 7, yy - 30, 5, 5, "#efc65d");
    }
    if (i === 3) {
      ellipse(c, x - 3, yy - 23, 3.2, 3.2, "#f4d4ad66", "#55584f", 1);
      ellipse(c, x + 3, yy - 23, 3.2, 3.2, "#f4d4ad66", "#55584f", 1);
    }
    if (i === 4) {
      round(c, x - 9, yy - 14, 6, 9, 1, "#766184");
    }
    if (i === 5) {
      path(
        c,
        [
          [x - 10, yy - 30],
          [x + 2, yy - 40],
          [x + 12, yy - 30],
        ],
        "#eac569",
        "#8f7750",
      );
    }
    const side = -(facing || 1);
    if (arrived && !moving && !meeting) drawGear(c, view, resident, -side);
    if (umbrella) drawUmbrella(c, x, yy, side, p.color, umbrella === "shared");
    c.restore();
    return () => {
      const named = i === selected || i === hover;
      // Above an umbrella, except in an encounter, whose bubble would cover it there.
      if (named) nameLabel(c, p.name, x, yy - (umbrella && !meeting ? 67 : 50));
      const thought = view.thoughts.find((n) => n.i === i);
      if (!thought) return;
      // Clear of the name label or the umbrella, when one shows.
      const gap = umbrella ? 26 : named ? 22 : 11;
      drawThought(c, x + side * gap, yy - 29, side, thought.kind, view.small ? 1.7 : 1);
    };
  }
  // A small thought bubble beside the head, away from what they hold. Larger on a small map.
  function drawThought(c, x, y, side, kind, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    const cloud = [
      [side * 5, -11, 6.5, 6],
      [side * 15, -11, 6.5, 6],
      [side * 10, -14, 7.5, 6.5],
      [side * 10, -8.5, 7.5, 5],
    ];
    ellipse(c, 0, 1, 1.5, 1.5, "#fffdf0", "#6b6f5c", 0.8);
    ellipse(c, side * 3, -3, 2.3, 2, "#fffdf0", "#6b6f5c", 0.8);
    for (const part of cloud) ellipse(c, ...part, "#fffdf0", "#6b6f5c", 2);
    for (const part of cloud) ellipse(c, ...part, "#fffdf0");
    c.translate(side * 10, -11.5);
    if (kind === "thinking") for (const at of [-5, 0, 5]) ellipse(c, at, 0, 1.6, 1.6, "#5b6150");
    if (kind === "glad") {
      line(c, [...pts(-3, 3, -3, -5), ...pts(4, -6, 4, 2)], "#37704e", 1.5);
      for (const at of [-4.4, 2.6]) ellipse(c, at, at < 0 ? 3.5 : 2.5, 2.2, 1.7, "#37704e");
    }
    if (kind === "proud")
      path(
        c,
        Array.from({ length: 10 }, (_, k) => {
          const reach = k % 2 ? 2.8 : 6.5,
            a = (k * Math.PI) / 5 - Math.PI / 2;
          return [Math.cos(a) * reach, Math.sin(a) * reach];
        }),
        "#f0b429",
        "#9a6b12",
        0.9,
      );
    const face = { tired: "🥱", napping: "😴", asleep: "💤" }[kind];
    if (face) text(c, face, 0, 0.8, "12px sans-serif", "#37583f");
    if (kind === "upset")
      line(
        c,
        Array.from({ length: 26 }, (_, k) => [
          -5 + k * 0.4 + Math.cos(k * 0.9) * 2.4,
          Math.sin(k * 0.9) * 3.6,
        ]),
        "#913b30",
        1.3,
      );
    c.restore();
  }
  // A brief golden confirmation on phones. With reduced motion it appears and
  // goes without moving.
  function drawRing(c, x, y, age, reduced) {
    const grow = reduced ? 0.4 : 1 - (1 - age) ** 2;
    c.save();
    c.globalAlpha = reduced ? 1 : Math.min(1, 2 * (1 - age));
    for (const [width, color] of [
      [10, "#fff6d0"],
      [5, "#e0a01d"],
    ])
      ellipse(c, x, y - 10, 24 + grow * 24, 24 + grow * 24, "#0000", color, width);
    c.restore();
  }
  // What the page passes in on each frame:
  //   town, positions   the saved town, and where TownMotion has put everyone
  //   residents         who is outside, back to front: { x, y, i, umbrella }, where umbrella
  //                     is "own", "shared" or false
  //   selected, hover   resident numbers, or -1
  //   outlined          the places whose buildings to point out
  //   thoughts          { i, kind } for each small bubble beside a head or over a roof
  //   ring              { person, age } in seconds after a tap, or null
  //   time, darkness    the animation clock in ms, and how dark it is (0 to 1)
  //   reduced           hold still for reduced motion
  //   small             whether the map is small on screen, so that thoughts stay readable
  //   full              whether this is the full map, with its compass and cottage names
  //   routes            whether to show where everyone is walking
  function draw(ctx, scenery, view) {
    const { town, positions, residents, time, darkness } = view;
    ctx.drawImage(scenery, 0, 0);
    if (view.full) {
      ctx.save();
      ctx.translate(943, 56);
      ellipse(ctx, 0, 0, 30, 30, "#f8edd1c9", "#88956c", 1.5);
      path(
        ctx,
        [
          [0, -22],
          [6, 2],
          [0, 0],
          [-6, 2],
        ],
        "#44654c",
      );
      path(
        ctx,
        [
          [0, 21],
          [-5, -1],
          [0, 1],
          [5, -1],
        ],
        "#ab956f",
      );
      text(ctx, "N", 0, -37, "bold 12px Georgia", "#426943");
      ctx.restore();
    }
    atmosphere(ctx, time, hour(town), town.weather);
    openDoors(ctx, view);
    if (view.full) cottageNames(ctx);
    if (darkness > 0.005) {
      ctx.fillStyle = "rgba(31,48,88," + darkness + ")";
      ctx.fillRect(0, 0, W, H);
      nightLights(ctx, view);
    }
    candlelight(ctx, view);
    if (town.weather === "Rain") {
      for (let i = 0; i < 75; i++) {
        let x = (i * 117 + time * 0.09) % W,
          y = (i * 53 + time * 0.2) % H;
        line(
          ctx,
          [
            [x, y],
            [x - 4, y + 8],
          ],
          "#f0f6e780",
          1.5,
        );
      }
    } else if (town.weather === "Mist") {
      ctx.fillStyle = "#e8eee42e";
      ctx.fillRect(0, 0, W, H);
    }
    if (view.routes) {
      for (const { points: road } of ROADS) line(ctx, road, "#745a9c75", 2);
      positions.forEach((p, i) => {
        if (p.waypoints.length) line(ctx, [[p.x, p.y], ...p.waypoints], PEOPLE[i].color, 3);
      });
    }
    const { ring, selected } = view,
      at = positions[selected];
    const shown = new Set(at?.inside ? [...view.outlined, at.loc] : view.outlined);
    for (const loc of shown) if (BUILDINGS[loc]) outline(ctx, BUILDINGS[loc]);
    if (ring && positions[ring.person].inside) {
      const { x, y } = BUILDINGS[positions[ring.person].loc];
      drawRing(ctx, x, y, ring.age, view.reduced);
    }
    const above = residents.map((resident) => drawResident(ctx, view, resident));
    above.forEach((show) => show());
    overRoofs(ctx, view);
  }
  // Paints the scenery, then returns the function that draws one frame.
  function create(ctx) {
    const scenery = document.createElement("canvas");
    scenery.width = W;
    scenery.height = H;
    g = scenery.getContext("2d");
    seed = 8913;
    scene();
    return (view) => draw(ctx, scenery, view);
  }
  root.TownMap = { W, H, GEAR, create };
})(globalThis);
