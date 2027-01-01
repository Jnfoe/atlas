"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {decode, geometry} = require("./mapfeatures.js");

test("vector geometry decodes a line and rejects a broken command", () => {
  const line = geometry(Uint8Array.from([9, 0, 0, 18, 20, 10, 20, 10]), 4096);
  assert.deepEqual(line[0].points, [[0,0],[10/4096,5/4096],[20/4096,10/4096]]);
  assert.throws(() => geometry(Uint8Array.from([10]),4096));
});

test("empty and malformed tiles are handled without injecting text", () => {
  assert.deepEqual(decode(Uint8Array.from([])), []);
  assert.throws(() => decode(Uint8Array.from([26, 5, 1])));
});

test("roof metadata survives decoding and only clipped, visible exteriors extrude",()=>{
  const {project}=require("./mapfeatures.js");
  const bytes=(id,data)=>[id*8+2,data.length,...data];
  const string=(id,text)=>bytes(id,Buffer.from(text));
  const float=Buffer.alloc(4);
  float.writeFloatLE(24.5);
  const feature=[...bytes(2,[0,0,1,1]),24,3,...bytes(4,[9,0,0,26,32,0,0,32,31,0,15])];
  const tile=Uint8Array.from(bytes(3,[...string(1,"building"),...bytes(2,feature),
    ...string(3,"render_height"),...string(3,"render_min_height"),
    ...bytes(4,[21,...float]),...bytes(4,[40,4]),40,16]));
  const [building]=decode(tile);
  const out={blocks:[],streets:[],roads:"",buildings:""};
  project([building,{...building,props:{hide_3d:1}},{...building,props:{}},
    {...building,parts:[{points:building.parts[0].points.slice().reverse(),closed:true}]}],
    -5,0,20,[0,0,900,600],out);
  assert.deepEqual(out.blocks.map(({height,base})=>[height,base]),[[24.5,4],[9,0]]);
  assert.ok(out.blocks[0].points.every(([x,y])=>x>=0&&x<=15&&y>=0&&y<=20));
  assert.ok(out.buildings.includes("Z"));
});

test("a road crossing two tile boundaries is clipped even with both endpoints outside",()=>{
  const {project}=require("./mapfeatures.js");
  const out={blocks:[],streets:[],roads:"",buildings:""};
  project([{layer:"transportation",parts:[{points:[[-1,.5],[2,.5]]}]}],0,0,100,[0,0,90,60],out);
  assert.deepEqual(out.streets,[[[0,50],[90,50]]]);
});
