/* Strata • deterministic contour geometry. No DOM or rendering dependencies. */
(() => {
  "use strict";

  const step = 3;
  const cols = 900 / step + 1;
  const rows = 600 / step + 1;

  // Interpolate projections onto seeded gradients at the four lattice corners.
  function noiseField(seed) {
    const gradients = new Float64Array(512);
    for (let i = 0; i < gradients.length; i += 2) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const angle = seed * (2 * Math.PI / 4294967296);
      gradients[i] = Math.cos(angle);
      gradients[i + 1] = Math.sin(angle);
    }
    function dot(x, y, dx, dy) {
      const i = ((x * 73 ^ y * 157) & 255) * 2;
      return gradients[i] * dx + gradients[i + 1] * dy;
    }
    const fade = t => t * t * t * (t * (6 * t - 15) + 10);
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y);
      const u = x - i, v = y - j, a = fade(u), b = fade(v);
      const top = (1 - a) * dot(i, j, u, v) + a * dot(i + 1, j, u - 1, v);
      const bottom = (1 - a) * dot(i, j + 1, u, v - 1) + a * dot(i + 1, j + 1, u - 1, v - 1);
      return top + b * (bottom - top);
    };
  }

  function relief(seed, detail) {
    const noise = noiseField(seed);
    const heights = new Float64Array(cols * rows);
    let low = Infinity, high = -Infinity;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * step / 340 + 0.43, y = j * step / 340 + 0.61;
        // Warp the domain before layering increasingly fine ridges.
        const u = x + 0.53 * noise(x + 24, y + 8);
        const v = y + 0.53 * noise(x + 3, y + 33);
        const h = noise(u, v) + 0.32 * noise(2 * v + 11, -2 * u)
          + detail * (0.016 * noise(4 * u, 4 * v + 7)
          + 0.005 * noise(8 * v, 8 * u) + 0.0016 * noise(16 * u, 16 * v));
        heights[j * cols + i] = h;
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
    }
    return { heights, low, high };
  }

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

  globalThis.terrain = function terrain({ seed = 4271, detail = 5, bands = 32 } = {}) {
    const { heights, low, high } = relief(seed, detail);
    return Array.from({ length: bands }, (_, i) =>
      contour(heights, low + (high - low) * (i + 0.5) / bands));
  };
})();
