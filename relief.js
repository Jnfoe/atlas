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

  globalThis.relief = function relief({heights, angle = 0, gain = 1, paper, inks, wet, cover, blocks=[], streets=[], width=24, towers=1, urban=blocks.length>0}) {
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
    // Keep small variations in a city from turning into artificial cliffs.
    const units = 300 / (width * 1000);
    const amplitude = urban ? Math.min(65, (high-low)*units*2) : 65;
    const rise = high === low ? 0 : amplitude * Math.max(0, Math.min(2, gain));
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
      slices.push({points, baseline, depth});
    }

    // Rotate in the same coordinate system as the ridge samples.
    function ground([a,b]){
      const u=a/3, v=b/3;
      const depth=s*(u-150)+c*(v-100);
      const alt=rise*(sample(heights,u,v)-low)/(high-low||1);
      return {x:c*(u-150)-s*(v-100),depth,alt,y:depth*.43-alt};
    }
    const rows=slices.map(()=>({roads:"",houses:[]}));
    function bucket(d){
      const index=Math.round((d-slices[0].depth)*48/halfDepth);
      return rows[Math.max(0,Math.min(index,rows.length-1))];
    }
    for(const block of blocks){
      const pts=block.points.map(ground);
      if(pts.length<3) continue;
      let pad=-Infinity, depth=0;
      for(const p of pts){pad=Math.max(pad,p.alt); depth+=p.depth}
      depth/=pts.length;
      const roof=pad+block.height*units*towers;
      for(const p of pts) top=Math.min(top,p.depth*.43-roof);
      bucket(depth).houses.push({pts,depth,roof,base:block.base*units*towers});
    }

    const scale = Math.min(844 / (2 * halfWidth), 462 / (bottom - top));
    const X = x => (450 + scale * x).toFixed(1);
    const Y = y => (255 + scale * (y - (top + bottom) / 2)).toFixed(1);
    const stops = inks.map((ink,i) => `<stop offset="${i/3}" stop-color="${ink}"/>`).join("");
    const gradients = [], paths = [];

    // Split long road segments so they bend over ridges and disappear behind hills.
    for(const line of streets){
      if(line.length<2) continue;
      let prev=ground(line[0]);
      for(let j=1;j<line.length;j++){
        const [a,b]=line[j-1],dx=line[j][0]-a,dy=line[j][1]-b;
        const n=Math.ceil(Math.hypot(dx,dy)/5);
        for(let k=1;k<=n;k++){
          const next=ground([a+dx*k/n,b+dy*k/n]);
          bucket((prev.depth+next.depth)/2).roads+=`M${X(prev.x)} ${Y(prev.y)}L${X(next.x)} ${Y(next.y)}`;
          prev=next;
        }
      }
    }
    function city({roads,houses}){
      if(roads) paths.push(`<path data-layer="roads" fill="none" stroke="#292832" stroke-width="3" d="${roads}"/><path fill="none" stroke="#ffe8ac" stroke-width="1.65" d="${roads}"/>`);
      if(!houses.length) return;
      houses.sort((a,b)=>a.depth-b.depth);
      paths.push('<g data-layer="buildings" stroke="#173449" stroke-width=".35">');
      for(const {pts,roof,base} of houses){
        const point=(p,h)=>X(p.x)+" "+Y(p.depth*.43-h);
        let outline="",dark="",light="";
        for(let j=0;j<pts.length;j++){
          const a=pts[j], b=pts[(j+1)%pts.length];
          outline+=(j?"L":"M")+point(a,roof);
          // Clockwise tile rings have their visible faces on decreasing x edges.
          if(b.x>=a.x) continue;
          const wall="M"+point(a,a.alt+base)+"L"+point(b,b.alt+base)+"L"+point(b,roof)+"L"+point(a,roof)+"Z";
          if(b.depth>a.depth) dark+=wall; else light+=wall;
        }
        if(dark) paths.push(`<path fill="#336487" d="${dark}"/>`);
        if(light) paths.push(`<path fill="#5898b6" d="${light}"/>`);
        paths.push(`<path fill="#b4dfec" d="${outline}Z"/>`);
      }
      paths.push("</g>");
    }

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
      city(rows[i]);
    });
    return `<defs>${gradients.join("")}</defs><g stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">${paths.join("")}</g>`;
  };
})();
