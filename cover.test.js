"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("./geo.js");

const view = {lat:35.3606, lon:138.7274, width:24};
const catalog = "https://tiles.openfreemap.org/planet";
const template = catalog + "/20261227_080001_pt/{z}/{x}/{y}.pbf";

// Build small, valid MVT fixtures locally. Place the attribute dictionaries
// after the features and reverse the key order to exercise indexed lookup.
function bytes(tag, payload) {
  const data = typeof payload === "string" ? Buffer.from(payload) : payload;
  const n = data.length;
  assert.ok(n < 16384);
  return [tag,...(n<128?[n]:[(n&127)|128,n>>7]),...data];
}
function layer(name, kind, sub=kind, type=3) {
  return {name, kind, sub, type};
}
function encode(name, items) {
  const values = [...new Set(items.flatMap(({kind,sub})=>[kind,sub]).filter(Boolean))];
  const ring = [9,0,0,26,32,0,0,32,31,0,15];
  const features = items.map(({kind,sub,type})=>{
    const tags = kind ? bytes(18,[1,values.indexOf(kind),0,values.indexOf(sub)]) : [];
    return bytes(18,[...tags,24,type,...bytes(34,ring)]);
  });
  return bytes(26,[...bytes(10,name),...features.flat(),
    ...bytes(26,"subclass"),...bytes(26,"class"),
    ...values.flatMap(value=>bytes(34,bytes(10,value))),40,16,120,2]);
}
function fixture(t,...layers) {
  const names = [...new Set(layers.map(layer=>layer.name))];
  const data = Uint8Array.from(names.flatMap(name=>encode(name,layers.filter(l=>l.name===name))));
  delete require.cache[require.resolve("./water.js")];
  t.mock.method(globalThis,"fetch",async url=>String(url)===catalog
    ? Response.json({tiles:[template]}) : new Response(data));
  require("./water.js");
}

test("landcover and landuse polygons align with identical water geometry",async t=>{
  fixture(t,layer("water"),layer("landcover","wood","forest"),
    layer("landuse","farmland"),layer("landcover","sand","dune"),
    layer("landcover","tundra"));
  const [tile]=await waterPaths(view);
  assert.match(tile.d,/^M.*Z$/);
  for(const key of ["forest","fields","desert","tundra"]) assert.equal(tile.cover[key],tile.d,key);
});

test("unrelated layers, unknown tags, beaches and non-polygons do not paint terrain",async t=>{
  fixture(t,layer("building","forest"),layer("landcover","sand","beach"),
    layer("landcover","urban"),layer("landcover","wood","forest",2));
  const [tile]=await waterPaths(view);
  assert.equal(tile.d,"");
  assert.deepEqual(tile.cover,{forest:"",fields:"",desert:"",tundra:""});
});

test("high latitude vegetation fallback excludes parks, golf courses and meadow",async t=>{
  fixture(t,layer("landcover","grass","park"),layer("landcover","grass","golf_course"),
    layer("landcover","grass","meadow"),layer("landcover","grass","grassland"),
    layer("landcover","scrub","heath"));
  const [warm]=await waterPaths(view);
  assert.equal(warm.cover.tundra,"");
  assert.match(warm.cover.fields,/^M.*Z$/);
  const [cold]=await waterPaths({...view,lat:65});
  assert.equal(cold.cover.tundra.match(/M/g)?.length,2);
  assert.equal(cold.cover.fields.match(/M/g)?.length,1);
});
