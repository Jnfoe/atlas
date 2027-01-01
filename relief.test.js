"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("./relief.js");

// An off-centre summit makes half-turns observable even on a symmetric grid.
const heights = Float64Array.from({length:301 * 201}, (_, i) => {
  const x = (i % 301 - 80) / 25;
  const y = (Math.floor(i / 301) - 60) / 35;
  return 3400 * Math.exp(-x*x - y*y) - 150;
});
const options = {
  heights, paper:"#112233", inks:["#567890","#80dfff","#ff9900","#ff2200"]
};
const draw = changes => globalThis.relief({...options, ...changes});

function checkFrame(markup) {
  assert.ok(!/NaN|Infinity|undefined|<(?:svg|text|script)\b/i.test(markup));
  assert.ok(markup.includes(options.paper), "Expected opaque relief curtains");
  let sections = 0;
  for (const [, d] of markup.matchAll(/\bd="([^"]+)"/g)) {
    const values = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert.equal(values.length % 2, 0, "Expected absolute point pairs");
    for (let i = 0; i < values.length; i += 2) {
      assert.ok(values[i] >= 0 && values[i] <= 900, "Outside print width");
      assert.ok(values[i+1] >= 0 && values[i+1] <= 510, "Outside print height");
    }
    sections++;
  }
  assert.ok(sections > 10, "Expected multiple cross sections");
}

test("relief is reproducible and preserves the input grid", () => {
  const original = heights.slice();
  const north = draw({angle:0});
  assert.ok(north === draw({angle:0, gain:1}));
  assert.ok(north === draw({angle:360}));
  assert.deepEqual(heights, original);
});

test("rotation and vertical gain both change the projected summit", () => {
  const north = draw({angle:0, gain:1});
  assert.ok(north !== draw({angle:180, gain:1}));
  assert.ok(north !== draw({angle:0, gain:0}));
  assert.ok(north !== draw({angle:0, gain:2}));
});

test("flat seafloor and exaggerated ridges fit the print at different bearings", () => {
  checkFrame(draw({heights:new Float64Array(301 * 201).fill(-10), angle:0}));
  for (const angle of [0, 37, 90, 135, 180, 270, 359]) {
    checkFrame(draw({angle, gain:2}));
  }
});

test("opaque depth curtains precede their colored ridgelines", () => {
  const svg = draw({angle:28});
  const layers = [...svg.matchAll(/<path [^>]+>/g)].map(match => match[0]);
  assert.ok(layers.length > 10 && layers.length % 2 === 0);
  for (let i = 0; i < layers.length; i += 2) {
    assert.ok(layers[i].includes('fill="' + options.paper + '"'));
    const gradient = /stroke="url\(#([^)]*)\)"/.exec(layers[i+1]);
    assert.ok(gradient && svg.includes('id="' + gradient[1] + '"'));
  }
});

test("malformed or missing terrain never becomes a print", () => {
  const incomplete = heights.slice();
  incomplete[23] = NaN;
  assert.throws(() => draw({heights:incomplete}), RangeError);
  assert.throws(() => draw({heights:heights.slice(1)}), RangeError);
  assert.throws(() => draw({angle:Infinity}), RangeError);
  assert.throws(() => draw({paper:"not a color"}), TypeError);
});

test("projected streets and building heights respond to 3D controls",()=>{
  const blocks=[{points:[[420,290],[470,290],[470,330],[420,330]],base:0,height:20}];
  const streets=[[[200,200],[600,325]]];
  const scene={blocks,streets,width:2,urban:true};
  const city=draw(scene);
  assert.match(city,/data-layer="roads"/);
  assert.match(city,/data-layer="buildings"/);
  assert.notEqual(city,draw({...scene,towers:2}));
  assert.doesNotMatch(draw({...scene,blocks:[]}),/data-layer="buildings"/);
  assert.doesNotMatch(draw({...scene,streets:[]}),/data-layer="roads"/);
});
