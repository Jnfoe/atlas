const test=require("node:test");
const assert=require("node:assert/strict");
require("./layers.js");
require("./relief.js");
const options={inks:["#124366","#389964","#cc9966","#fedcba"],ink:"#ffffff",
  low:-200,high:1800,title:true,water:true};

test("legend lists five equally spaced meter values with high color at top",()=>{
  const key=heightKey(options);
  const ticks=[...key.matchAll(/<text x="833"[^>]*>([^<]+)/g)].map(m=>Number(m[1]));
  assert.deepEqual(ticks,[1800,1300,800,300,-200]);
  assert.ok(key.includes("Water"));
  assert.ok(key.includes('offset="1" stop-color="#fedcba"'));
  assert.ok(!heightKey({...options,water:false}).includes("Water"));
});
test("flat field has one tick, including below sea level",()=>{
  const key=heightKey({...options,flat:true,high:-200});
  assert.equal(key.match(/>-200</g).length,1);
});
test("relief water mask applies only to selected cells",()=>{
  const o={heights:new Float64Array(60501),paper:"#112233",inks:options.inks};
  assert.doesNotMatch(relief({...o,wet:()=>false}),/stroke-dasharray/);
  assert.match(relief({...o,wet:(x,y)=>x>130&&x<170&&y>80&&y<120}),/stroke-dasharray/);
});
