/* Web Mercator coordinates in tile units. Sample at pixel centers. */
(() => {
  "use strict";
  const rad = Math.PI/180;
  const wrap = (x,n) => ((x%n)+n)%n;
  const decode = (r,g,b) => r*256+g+b/256-32768;
  function frame({lat,lon,width}) {
    if (![lat,lon,width].every(Number.isFinite) || Math.abs(lat)>84 || Math.abs(lon)>180 || width<2 || width>200)
      throw Error("Use latitude ±84°, longitude ±180° and a width of 2–200 km.");
    const world = 40075.017*Math.cos(lat*rad);
    const z = Math.min(14,Math.round(Math.log2(world/width)));
    const n = 2**z, span = width*n/world;
    const x = (lon+180)/360*n, y = (1-Math.asinh(Math.tan(lat*rad))/Math.PI)/2*n;
    return {x,y,n,z,span};
  }
  function move(view,dx,dy) {
    const {x,y,n,span} = frame(view);
    return {...view, lon:wrap((x+dx*span)*360/n,360)-180,
      lat:Math.atan(Math.sinh(Math.PI*(1-2*(y+dy*span*2/3)/n)))/rad};
  }
  // Reject isolated vertical excursions before interpolation spreads them.
  function despike(values){
    const result=values.slice();
    const offsets=[-257,-256,-255,-1,1,255,256,257];
    for(let y=1;y<255;y++) for(let x=1;x<255;x++){
      const i=y*256+x,h=values[i];
      let above=0,below=0;
      for(const offset of offsets){
        const delta=values[i+offset]-h;
        if(delta>600) above++;
        if(delta< -600) below++;
      }
      if(above>=6||below>=6){
        const sorted=offsets.map(o=>values[i+o]).sort((a,b)=>a-b);
        result[i]=(sorted[3]+sorted[4])/2;
      }
    }
    return result;
  }
  const cache = new Map();
  async function tile(key) {
    if (cache.has(key)) return cache.get(key);
    const src = key==="10/906/404" ? globalThis.fujiTile :
      "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"+key+".png";
    const response = await fetch(src,{signal:AbortSignal.timeout(16000),credentials:"omit"});
    if (!response.ok) throw Error("Tile unavailable");
    const bitmap = await createImageBitmap(await response.blob(),{colorSpaceConversion:"none"});
    const canvas = document.createElement("canvas");
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    const rgba=ctx.getImageData(0,0,256,256).data;
    const values=new Float32Array(65536);
    for(let i=0;i<values.length;i++){
      if(rgba[i*4+3]!==255) throw Error("Incomplete tile");
      values[i]=decode(rgba[i*4],rgba[i*4+1],rgba[i*4+2]);
    }
    if(cache.size>=40) cache.delete(cache.keys().next().value);
    cache.set(key,despike(values));
    return cache.get(key);
  }
  async function sample(view,load=tile) {
    const {x,y,n,z,span}=frame(view);
    const left=(x-span/2)*256-.5, top=(y-span/3)*256-.5, step=span*256/300;
    const tiles=new Map(), jobs=[];
    for(let j=Math.floor(top/256);j<=Math.floor((top+200*step+1)/256);j++){
      for(let i=Math.floor(left/256);i<=Math.floor((left+300*step+1)/256);i++){
        const key=[z,wrap(i,n),j].join("/");
        jobs.push(load(key).then(data=>tiles.set(i+","+j,data)));
      }
    }
    await Promise.all(jobs);
    function at(i,j) {
      return tiles.get(Math.floor(i/256)+","+Math.floor(j/256))[(j&255)*256+(i&255)];
    }
    const heights=new Float64Array(301*201);
    let low=Infinity,high=-Infinity;
    for(let row=0;row<=200;row++) for(let col=0;col<=300;col++){
      const u=left+col*step,v=top+row*step,i=Math.floor(u),j=Math.floor(v);
      const a=u-i,b=v-j;
      const h=(1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
      heights[row*301+col]=h;
      low=Math.min(low,h);
      high=Math.max(high,h);
    }
    if(!Number.isFinite(low+high)) throw Error("Missing samples");
    return {heights,low,high};
  }
  globalThis.geo={despike,decode,frame,move,sample};
})();
