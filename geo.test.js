const test=require("node:test");
const assert=require("node:assert/strict");
require("./geo.js");
require("./contour.js");
const fuji={lat:35.3606,lon:138.7274,width:24};

test("Terrarium supports negative heights and fractional meters",()=>{
  assert.equal(geo.decode(128,0,0),0);
  assert.equal(geo.decode(127,255,128),-.5);
  assert.equal(geo.decode(142,128,64),3712.25);
});
test("opening print uses only the bundled tile",async()=>{
  const keys=[];
  const terrain=await geo.sample(fuji,async key=>{
    keys.push(key);
    return new Float32Array(65536).fill(10);
  });
  assert.deepEqual(keys,["10/906/404"]);
  assert.equal(terrain.heights.length,60501);
  assert.ok(Math.abs(terrain.high-10)<1e-9);
});
test("a linear slope crosses four tile seams continuously",async()=>{
  const grid=await geo.sample({lat:0,lon:0,width:40},async key=>{
    const [,x,y]=key.split("/").map(Number);
    return Float32Array.from({length:65536},(_,i)=>x*256+i%256+y*256+(i>>8));
  });
  const h=grid.heights;
  assert.ok(Math.abs(h[30250]-(grid.low+grid.high)/2)<1e-6);
  for(let i=1;i<301;i++) assert.ok(Math.abs(h[i]-h[i-1]-(h[1]-h[0]))<1e-6);
  assert.match(contour(h,h[30250]),/^M/);
});
test("panning wraps east and north decreases Mercator y",()=>{
  const v=geo.move({...fuji,lon:179.999},.5,-.3);
  assert.ok(v.lon< -179 && v.lat>fuji.lat);
  assert.throws(()=>geo.frame({...fuji,lat:90}));
  assert.throws(()=>geo.frame({...fuji,width:NaN}));
});
test("missing tile rejects the whole print",async()=>{
  await assert.rejects(geo.sample(fuji,async()=>{throw Error("unavailable")}),/unavailable/);
});

test("isolated spikes are suppressed, coherent negative terrain and cliffs remain",()=>{
  const data=new Float32Array(65536).fill(-800);
  for(let y=0;y<256;y++) data.fill(1900,y*256,y*256+128);
  data[62*256+85]=-4079;
  data[61*256+85]=4231;
  const out=geo.despike(data);
  assert.equal(out[62*256+85],1900);
  assert.equal(out[61*256+85],1900);
  assert.equal(out[62*256+127],1900);
  assert.equal(out[62*256+128],-800);
  assert.equal(data[62*256+85],-4079);
});
