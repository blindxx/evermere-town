(function (root) {
  "use strict";
  // Draws the map. The page passes in everything a frame shows. Nothing here
  // changes it, and only the painted scenery is kept between frames.
  const { PEOPLE, hour } = root.Town,
    { ROADS } = root.TownMotion;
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
    ellipse(g, 498, 308, 28, 17, "#8c9b91", "#736b57", 2);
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
    cottage(103, 147, 0.64, "#f1d4af", "#ad7656");
    cottage(94, 440, 0.67, "#e8e1bc", "#71938d");
    cottage(862, 111, 0.65, "#f4e1b2", "#a87855");
    cottage(113, 289, 0.62, "#e3d2af", "#77917b");
    cottage(881, 400, 0.65, "#ecd4c7", "#987a94");
    cottage(863, 280, 0.62, "#efd3a0", "#b99052");
    cottage(292, 182, 1.02, "#f5d9af", "#bc7759", "BAKERY");
    cottage(498, 100, 0.91, "#ede4be", "#7d9c73", "FIRE FLY");
    cottage(228, 375, 0.95, "#dfd0b1", "#7b8d8a", "TINKERY");
    cottage(708, 361, 1, "#e9d5b7", "#8a799a", "BOOKS");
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
    line(
      g,
      [
        [666, 125],
        [666, 194],
        [797, 194],
        [797, 125],
      ],
      "#c5b17f",
      3,
    );
    for (let x = 666; x <= 800; x += 13)
      line(
        g,
        [
          [x, 191],
          [x, 199],
        ],
        "#876c50",
        3,
      );
    // river pier and boat
    round(g, 485, 540, 39, 47, 3, "#a2875e", "#746749", 2);
    for (let y = 544; y < 585; y += 7)
      line(
        g,
        [
          [485, y],
          [523, y],
        ],
        "#d6b88b",
        1.5,
      );
    ellipse(g, 558, 585, 24, 9, "#916846", "#5e6250", 2);
    ellipse(g, 558, 585, 17, 5, "#b7a480");
    line(
      g,
      [
        [548, 570],
        [566, 593],
      ],
      "#d9bd8e",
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
  const houses = [
    [103, 147, 0.64],
    [94, 440, 0.67],
    [862, 111, 0.65],
    [113, 289, 0.62],
    [881, 400, 0.65],
    [863, 280, 0.62],
    [292, 182, 1.02],
    [498, 100, 0.91],
    [228, 375, 0.95],
    [708, 361, 1],
  ];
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
    if (h >= 6 && h < 20 && weather !== "Rain") {
      // Smoke wanders from real chimneys; tiny butterflies orbit the planted beds.
      for (const [x, y, k] of [houses[6], houses[7]])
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
  function nightLights(c, t, night) {
    if (night <= 0.025) return;
    c.save();
    c.globalAlpha = Math.min(0.8, night * 2.4);
    for (const [x, y, k] of houses) {
      for (const wx of [-25, 28]) {
        ellipse(c, x + wx * k, y - 15 * k, 11 * k, 10 * k, "#f9d67632");
        round(c, x + (wx - 5) * k, y - 21 * k, 10 * k, 12 * k, 2, "#f9d889");
      }
    }
    c.restore();
    for (let i = 0; i < 18; i++) {
      let x = ((i * 151 + 55) % W) + Math.sin(t * 0.001 + i) * 6,
        y = 350 + ((i * 79) % 230) + Math.cos(t * 0.0013 + i) * 4;
      ellipse(c, x, y, 1.2 + Math.sin(t * 0.004 + i) * 0.65, 1.3, "#fff0a2aa");
    }
  }
  function activityProp(c, view, x, y, i) {
    const a = view.town.people[i],
      p = view.positions[i],
      t = view.time;
    if (p.moving || a.loc.startsWith("home")) return;
    const swing = Math.sin(t * 0.006 + i) * 3;
    if (i === 1 && a.loc === "river") {
      line(
        c,
        [
          [x + 10, y - 10],
          [x + 27, y - 23],
          [x + 32, y + 8],
        ],
        "#7a6348",
        1.5,
      );
      ellipse(c, x + 32, y + 10, 3, 1.7, "#e2a36d");
    }
    if (i === 2 && a.loc === "garden") {
      round(c, x + 8, y - 7 + swing, 9, 7, 2, "#719ba3", "#526b68");
      line(
        c,
        [
          [x + 17, y - 6 + swing],
          [x + 22, y - 3 + swing],
        ],
        "#719ba3",
        2,
      );
      ellipse(c, x + 24, y + 1 + swing, 1, 2, "#d6eef0");
    }
    if (i === 0 && a.loc === "bakery") {
      ellipse(c, x + 11, y - 8 + swing, 6, 3, "#e5ba70", "#96724b");
      line(
        c,
        [
          [x + 9, y - 10 + swing],
          [x + 13, y - 7 + swing],
        ],
        "#f6e0a8",
      );
    }
    if (i === 4 && a.loc === "library") {
      round(c, x + 8, y - 12, 8, 7, 1, "#f4deb7", "#7d6956");
      line(
        c,
        [
          [x + 12, y - 11],
          [x + 12, y - 6],
        ],
        "#7d6956",
      );
    }
    if (i === 3 && a.loc === "workshop") {
      line(
        c,
        [
          [x + 10, y - 11],
          [x + 14 + swing, y - 19],
        ],
        "#735c46",
        2.5,
      );
      line(
        c,
        [
          [x + 11 + swing, y - 20],
          [x + 17 + swing, y - 18],
        ],
        "#819291",
        3,
      );
    }
  }
  function drawResident(c, view, x, y, i) {
    const { positions, selected, hover, ring, reduced, time: t } = view;
    let p = PEOPLE[i],
      moving = positions[i].moving;
    let bob = moving ? Math.sin(t * 0.016 + i) * 2 : Math.sin(t * 0.003 + i) * 0.6;
    const meeting = !moving && positions[i].meeting;
    const facing = meeting ? -meeting.side : 0,
      angry = meeting?.kind === "dispute";
    const turn = meeting && !reduced && Math.sin(t * 0.003) * facing > 0;
    if (turn) bob += meeting.kind === "moment" ? -3 : angry ? -1 : 1;
    let yy = y + bob;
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
    if (!meeting) activityProp(c, view, x, y, i);
    if (i === selected || i === hover) {
      let w = 42;
      round(c, x - w / 2, yy - 59, w, 17, 6, "#2f4839", "#f8f0d3");
      text(c, p.name, x, yy - 50, "bold 11px Arial", "#fff6df");
    }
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
  //   residents         who to draw, back to front: { x, y, i }
  //   selected, hover   resident numbers, or -1
  //   ring              { person, age } in seconds after a tap, or null
  //   time, darkness    the animation clock in ms, and how dark it is (0 to 1)
  //   reduced           hold still for reduced motion
  //   compass, routes   whether to show each
  function draw(ctx, scenery, view) {
    const { town, positions, residents, time, darkness } = view;
    ctx.drawImage(scenery, 0, 0);
    if (view.compass) {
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
    if (darkness > 0.005) {
      ctx.fillStyle = "rgba(31,48,88," + darkness + ")";
      ctx.fillRect(0, 0, W, H);
      nightLights(ctx, time, darkness);
    }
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
    residents.forEach((p) => drawResident(ctx, view, p.x, p.y, p.i));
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
  root.TownMap = { W, H, create };
})(globalThis);
