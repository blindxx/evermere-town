// Small charts for the private page, one subject in each. The page shows the same
// numbers in a table, so nothing can only be read by pointing. index.html must
// never load this file.
(function (root) {
  "use strict";
  // The drawing stretches to fill its space and runs from 0 to 100 both ways, so
  // words stay outside it and lines keep their width.
  function shape(tag, attributes, ...children) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  }
  function html(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }
  // Stretches of neighboring values. A day that was not recorded breaks a line.
  function runs(values) {
    const found = [];
    values.forEach((value, i) => {
      if (value === null) return;
      if (i && values[i - 1] !== null) found.at(-1).push(i);
      else found.push([i]);
    });
    return found;
  }

  // buckets are the days or weeks along the bottom. A chart has either lines, each
  // with its values, or columns. partly says whether a bucket was recorded only in
  // part, which is always marked. about describes the whole period and read one
  // bucket, when the reader points at it.
  function chart({ name, about, buckets, lo, hi, ticks, lines = [], band, columns, partly, read }) {
    const n = buckets.length,
      x = (i) => ((i + 0.5) / n) * 100,
      y = (v) => ((hi - v) / (hi - lo)) * 100,
      path = (className, d) => shape("path", { class: className, d }),
      marks = [];
    buckets.forEach((b, i) => {
      if (!b.recorded)
        marks.push(
          shape("rect", { class: "missing", x: (i / n) * 100, y: 0, width: 100 / n, height: 100 }),
        );
    });
    for (const tick of ticks) marks.push(path(tick ? "grid" : "base", "M0 " + y(tick) + "H100"));
    if (band)
      for (const run of runs(band.high)) {
        // A day on its own has no neighbor to reach, so give it a little width.
        const side = run.length > 1 ? 0 : Math.min(25 / n, 3),
          edge = (i, values) => [
            x(i) - side + " " + y(values[i]),
            ...(side ? [x(i) + side + " " + y(values[i])] : []),
          ];
        marks.push(
          path(
            "band",
            "M" +
              [
                ...run.flatMap((i) => edge(i, band.high)),
                ...run.toReversed().flatMap((i) => edge(i, band.low).reverse()),
              ].join("L") +
              "Z",
          ),
        );
      }
    if (columns) {
      const width = Math.min((100 / n) * 0.72, 7);
      columns.forEach((value, i) => {
        if (value)
          marks.push(
            shape("rect", {
              class: "column" + (partly(buckets[i]) ? " pale" : ""),
              x: x(i) - width / 2,
              y: y(value),
              width,
              height: y(0) - y(value),
            }),
          );
      });
    }
    buckets.forEach((b, i) => {
      if (b.rules) marks.push(path("rules", "M" + x(i) + " 0V100"));
    });
    for (const { className, values } of lines)
      for (const run of runs(values))
        marks.push(
          path("line " + className, "M" + run.map((i) => x(i) + " " + y(values[i])).join("L")),
        );
    // A dot marks the latest value, a day with no neighbor to draw a line to, and
    // each day recorded only in part, which is left open. A dot is a line of no
    // length with round ends.
    for (const { className, values } of lines)
      for (const run of runs(values))
        for (const i of run) {
          const part = partly(buckets[i]);
          if (!part && run.length > 1 && values.slice(i + 1).some((value) => value !== null))
            continue;
          for (const layer of ["ring", "dot " + className, ...(part ? ["open"] : [])])
            marks.push(path(layer, "M" + x(i) + " " + y(values[i]) + "h0.001"));
        }
    const cursor = path("cursor", "M0 0");
    const plot = shape(
        "svg",
        {
          viewBox: "0 0 100 100",
          preserveAspectRatio: "none",
          role: "img",
          "aria-label": name + ", " + about,
        },
        ...marks,
        cursor,
      ),
      said = html("span", "reading", about);
    const point = (event) => {
      const box = plot.getBoundingClientRect(),
        i = Math.min(n - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * n)));
      cursor.setAttribute("d", "M" + x(i) + " 0V100");
      said.textContent =
        buckets[i].name +
        (buckets[i].recorded && partly(buckets[i]) ? " (in part)" : "") +
        ": " +
        (buckets[i].recorded ? read(i) : "nothing recorded");
    };
    plot.addEventListener("pointerdown", point);
    plot.addEventListener("pointermove", point);
    plot.addEventListener("pointerleave", (event) => {
      // A lifted finger leaves too, but its reading should stay.
      if (event.pointerType === "touch") return;
      cursor.setAttribute("d", "M0 0");
      said.textContent = about;
    });
    const scale = ticks.map((tick) => html("span", "", String(tick).replace("-", "−")));
    return html(
      "figure",
      "chart",
      html("figcaption", "", html("strong", "", name), said),
      html("div", "plot", html("div", "scale", ...scale.toReversed()), plot),
      html(
        "div",
        "ends",
        html("span", "", buckets[0].name),
        n > 1 ? html("span", "", buckets.at(-1).name) : "",
      ),
    );
  }
  root.EvermereCharts = { chart };
})(globalThis);
