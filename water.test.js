"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("./geo.js");

const origin = "https://tiles.openfreemap.org/planet";
const template = origin + "/20261227_080001_pt/{z}/{x}/{y}.pbf";
const fuji = {lat:35.3606, lon:138.7274, width:24};

// A 16-unit MVT polygon, with a counter-wound square island. Geometry
// commands use zigzag-encoded deltas, including across ring boundaries.
const polygon = [
  9,0,0, 26,32,0,0,32,31,0, 15,
  9,8,23, 26,0,16,16,0,0,15, 15
];
const bytes = (tag, data) => [tag, data.length, ...data];
function tile(geometry=polygon, name="water") {
  const feature = [24,3, ...bytes(34,geometry)];
  const layer = [...bytes(10,Buffer.from(name)), ...bytes(18,feature), 40,16,120,2];
  return Uint8Array.from(bytes(26,layer));
}

function fixture(t, data, url=template, fail=false) {
  // Give each test a fresh tile cache and keep the entire suite offline.
  delete require.cache[require.resolve("./water.js")];
  const requests = [];
  t.mock.method(globalThis,"fetch",async resource=>{
    const key=String(resource);
    if(key===origin) return Response.json({tiles:[url],maxzoom:14,minzoom:0});
    if(fail){
      fail=false;
      return new Response(null,{status:503});
    }
    requests.push(key);
    return new Response(data);
  });
  require("./water.js");
  return requests;
}

test("water follows the terrain frame and preserves the island",async t=>{
  const requests=fixture(t,tile());
  const [path]=await waterPaths(fuji);
  assert.deepEqual(requests,[origin+"/20261227_080001_pt/10/906/404.pbf"]);
  const {x,y,span}=geo.frame(fuji);
  assert.ok(Math.abs(path.x-(450+(906-x)*900/span))<.01);
  assert.ok(Math.abs(path.y-(300+(404-y)*900/span))<.01);
  assert.ok(Math.abs(path.width-900/span)<.01);
  assert.equal(path.height,path.width);
  assert.equal(path.d.match(/M/g).length,2);
  assert.equal(path.d.match(/Z/gi).length,2);
  const points=path.d.match(/-?[0-9.]+/g).map(Number);
  assert.ok(Math.abs(points[0]-path.x)<.1 && Math.abs(points[1]-path.y)<.1);
  assert.ok(Math.abs(points[8]-path.x-path.width/4)<.1);
  assert.ok(Math.abs(points[9]-path.y-path.height/4)<.1);
});

test("water wraps tile requests at the date line while clip rectangles stay adjacent",async t=>{
  const requests=fixture(t,tile());
  const paths=await waterPaths({...fuji,lon:180});
  assert.ok(requests.some(url=>url.endsWith("/10/1023/404.pbf")));
  assert.ok(requests.some(url=>url.endsWith("/10/0/404.pbf")));
  const [left,right]=paths.sort((a,b)=>a.x-b.x);
  assert.ok(Math.abs(left.x+left.width-right.x)<.01);
  assert.ok(Math.abs(right.x-450)<.01);
});

test("non-water polygons do not create water",async t=>{
  fixture(t,tile(polygon,"building"));
  const paths=await waterPaths(fuji);
  assert.ok(paths.every(path=>!path.d));
});

test("truncated packed geometry cannot yield a partial water mask",async t=>{
  fixture(t,tile([9,0,0,26,8,0]));
  await assert.rejects(waterPaths(fuji));
});

test("the tile template cannot redirect requests to another host",async t=>{
  const requests=fixture(t,tile(),template.replace(".org/",".org.invalid/"));
  await assert.rejects(waterPaths(fuji));
  assert.equal(requests.length,0);
});

test("a failed tile fetch is retried and never cached as dry land",async t=>{
  const requests=fixture(t,tile(),template,true);
  await assert.rejects(waterPaths(fuji));
  const paths=await waterPaths(fuji);
  assert.ok(paths[0].d.length>0);
  assert.equal(requests.length,1);
});
