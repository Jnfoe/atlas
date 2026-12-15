(() => {
  "use strict";
  const step=3, cols=301, rows=201;

  // Each edge has one integer key shared by both adjacent cells.
  // Even keys point right from a sample, odd keys point down.
  function contour(heights, level) {
    const graph = new Map();
    function connect(a, b) {
      if (!graph.has(a)) graph.set(a, []);
      if (!graph.has(b)) graph.set(b, []);
      graph.get(a).push(b);
      graph.get(b).push(a);
    }
    for (let j = 0; j < rows - 1; j++) {
      for (let k = j * cols; k < (j + 1) * cols - 1; k++) {
        const a = heights[k] - level, b = heights[k + 1] - level;
        const c = heights[k + cols + 1] - level, d = heights[k + cols] - level;
        const top = k * 2, right = top + 3, bottom = top + cols * 2, left = top + 1;
        const mask = (a >= 0) | ((b >= 0) << 1) | ((c >= 0) << 2) | ((d >= 0) << 3);
        switch (mask) {
          case 1: case 14: connect(left, top); break;
          case 2: case 13: connect(top, right); break;
          case 3: case 12: connect(left, right); break;
          case 4: case 11: connect(right, bottom); break;
          case 6: case 9: connect(top, bottom); break;
          case 7: case 8: connect(bottom, left); break;
          case 5: case 10:
            // Use the bilinear saddle to decide which corners stay connected.
            if (a * c > b * d) {
              connect(top, right);
              connect(bottom, left);
            } else {
              connect(top, left);
              connect(right, bottom);
            }
        }
      }
    }

    function point(key) {
      const i = key >> 1, vertical = key & 1;
      const end = i + (vertical ? cols : 1);
      const t = (level - heights[i]) / (heights[end] - heights[i]);
      const x = i % cols + (vertical ? 0 : t);
      const y = Math.floor(i / cols) + (vertical ? t : 0);
      return (x * step).toFixed(2) + " " + (y * step).toFixed(2);
    }

    let path = "";
    function trace(start) {
      let key = start, previous;
      do {
        path += (previous === undefined ? "M" : "L") + point(key);
        const edges = graph.get(key);
        graph.delete(key);
        const next = edges[0] === previous ? edges[1] : edges[0];
        previous = key;
        key = next;
      } while (graph.has(key));
      if (key === start) path += "Z";
    }
    // Walk edge-to-edge lines first so a trace never starts mid-line.
    for (const [key, edges] of graph) if (edges.length === 1) trace(key);
    for (const key of graph.keys()) trace(key);
    return path;
  }
  globalThis.contour = contour;
})();
