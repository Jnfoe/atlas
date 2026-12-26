"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {textureLayer,pattern,types}=require("./surfaces.js");
require("./relief.js");
const shore={wet:x=>x<10,visible:true,markup:"",land:{
  at:()=>"forest",markup:{forest:"TREES",fields:"ROWS"},present:new Set(["forest","fields"])
}};
test("each surface has a separate SVG pattern and ignores water",()=>{
  for(const key of types){
    const t=textureLayer({finish:key},shore);
    assert.ok(t.defs.includes(pattern(key)));
    assert.equal(t.at(20,5),key);
    assert.equal(t.at(0,5),null);
    assert.match(t.art,/land-mask/);
  }
});
test("mapped switches and missing data do not invent cover",()=>{
  const t=textureLayer({finish:"mapped",fields:true,desert:true},shore);
  assert.ok(t.art.includes("ROWS")&&!t.art.includes("TREES"));
  assert.ok(!t.defs.includes("tex-desert"));
  assert.equal(textureLayer({finish:"mapped",fields:true},null).art,"");
  assert.deepEqual(textureLayer({finish:"none",forest:true,fields:true},shore),{defs:"",art:"",at:null});
});
test("relief draws sampled textures underneath the elevation strokes",()=>{
  const art=relief({heights:new Float64Array(60501),inks:["#124","#468","#689","#abc"],
    paper:"#fff",cover:(x,y)=>x>180?"tundra":"fields"});
  assert.ok(art.includes("url(#tex-fields)")&&art.includes("url(#tex-tundra)"));
  assert.ok(!art.includes("url(#tex-desert)"));
});
