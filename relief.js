/* Orthographic relief, sampled from a north-up 301 × 201 elevation grid. */
(() => {
  "use strict";

  function sample(grid, x, y) {
    x = Math.max(0, Math.min(300, x));
    y = Math.max(0, Math.min(200, y));
    const i = Math.min(299, Math.floor(x)), j = Math.min(199, Math.floor(y));
    const p = j * 301 + i, u = x - i, v = y - j;
    return (1-v) * ((1-u) * grid[p] + u * grid[p+1])
      + v * ((1-u) * grid[p+301] + u * grid[p+302]);
  }

  globalThis.relief = function relief({heights, angle = 0, gain = 1, paper, inks, wet, cover}) {
    if (heights.length !== 301 * 201 || !Number.isFinite(angle) || !Number.isFinite(gain))
      throw new RangeError("Expected a 301 × 201 grid and finite viewing parameters.");
    if (inks.length !== 4 || ![paper, ...inks].every(c => /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(c)))
      throw new TypeError("Use four ink colors and one paper color in hexadecimal.");

    let low = Infinity, high = -Infinity;
    for (const h of heights) {
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    if (!Number.isFinite(low) || !Number.isFinite(high))
      throw new RangeError("Missing elevation samples.");

    const radians = (angle % 360) * Math.PI / 180;
    const c = Math.cos(radians), s = Math.sin(radians);
    const halfWidth = 150 * Math.abs(c) + 100 * Math.abs(s);
    const halfDepth = 150 * Math.abs(s) + 100 * Math.abs(c);
    const rise = high === low ? 0 : 65 * Math.max(0, Math.min(2, gain));
    const slices = [];
    let top = Infinity, bottom = -Infinity;

    // Intersect screen-parallel rows with the rotated map rectangle.
    for (let row = 0; row <= 96; row++) {
      const depth = halfDepth * (row / 48 - 1);
      let left = -halfWidth, right = halfWidth;
      function clip(axis, offset, bound) {
        if (Math.abs(axis) < 1e-10) return;
        const a = (-bound - offset) / axis, b = (bound - offset) / axis;
        left = Math.max(left, Math.min(a, b));
        right = Math.min(right, Math.max(a, b));
      }
      clip(c, s * depth, 150);
      clip(-s, c * depth, 100);
      if (right - left < 1e-6) continue;

      const baseline = depth * 0.43;
      const n = Math.ceil(right - left);
      const points = [];
      for (let i = 0; i <= n; i++) {
        const x = left + (right - left) * i / n;
        const h = sample(heights, 150 + c*x + s*depth, 100 - s*x + c*depth);
        const y = baseline - rise * (h - low) / (high - low || 1);
        const u=150+c*x+s*depth, v=100-s*x+c*depth;
        points.push([x,y,wet && wet(u,v),cover && cover(u,v)]);
        top = Math.min(top, y);
      }
      bottom = Math.max(bottom, baseline);
      slices.push({points, baseline});
    }

    const scale = Math.min(844 / (2 * halfWidth), 462 / (bottom - top));
    const X = x => (450 + scale * x).toFixed(1);
    const Y = y => (255 + scale * (y - (top + bottom) / 2)).toFixed(1);
    const stops = inks.map((ink,i) => `<stop offset="${i/3}" stop-color="${ink}"/>`).join("");
    const gradients = [], paths = [];

    // A solid curtain under each ridge hides the farther slopes behind it.
    slices.forEach(({points, baseline}, i) => {
      const floor = Y(baseline);
      const line = "M" + points.map(([x,y]) => X(x) + " " + Y(y)).join("L");
      let stroke = inks[0];
      if (rise > 0.1) {
        gradients.push(`<linearGradient id="ridge-${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${floor}" y2="${Y(baseline - rise)}">${stops}</linearGradient>`);
        stroke = `url(#ridge-${i})`;
      }
      paths.push(`<path fill="${paper}" d="${line}L${X(points.at(-1)[0])} ${floor}L${X(points[0][0])} ${floor}Z"/>`);
      if(cover){
        const runs=new Map();
        let last;
        for(const [x,y,,key] of points){
          if(key) runs.set(key,(runs.get(key)||"")+(last===key?"L":"M")+X(x)+" "+Y(y));
          last=key;
        }
        for(const [key,d] of runs) paths.push(`<path fill="none" stroke="url(#tex-${key})" stroke-opacity=".8" stroke-width="5" d="${d}"/>`);
      }
      paths.push(`<path fill="none" stroke="${stroke}" d="${line}"/>`);
      if(wet){
        let d="", active=false;
        for(const [x,y,water] of points){
          if(water) d+=(active?"L":"M")+X(x)+" "+Y(y);
          active=water;
        }
        if(d) paths.push(`<path fill="none" stroke="#126693" stroke-width="6" d="${d}"/>
          <path fill="none" stroke="#7cdcf6" stroke-dasharray="5 5" stroke-dashoffset="${i%2*5}" d="${d}"/>`);
      }
    });
    return `<defs>${gradients.join("")}</defs><g stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">${paths.join("")}</g>`;
  };
})();
