/* Roads, building footprints and a sparse place label layer from OpenFreeMap. */
(() => {
  "use strict";
  const endpoint = "https://tiles.openfreemap.org/planet";
  const cache = new Map();
  let template;
  const utf8 = new TextDecoder();
  class Reader {
    constructor(data) { this.data = data; this.i = 0; }
    uint() {
      let n = 0;
      for (let shift = 0; shift < 56; shift += 7) {
        const b = this.data[this.i++];
        if (b === undefined) throw Error("Truncated vector tile");
        n += (b & 127) * 2 ** shift;
        if (!(b & 128)) return n;
      }
      throw Error("Invalid vector tile integer");
    }
    zig() { const n = this.uint(); return (n >>> 1) ^ -(n & 1); }
    fields(callback) {
      while (this.i < this.data.length) {
        const tag = this.uint(), field = tag >>> 3, wire = tag & 7;
        if (!field) throw Error("Invalid vector tile field");
        if (wire === 0) callback(field, this.uint());
        else if (wire === 2) {
          const length = this.uint(), end = this.i + length;
          if (end > this.data.length) throw Error("Truncated vector tile field");
          callback(field, this.data.subarray(this.i, end)); this.i = end;
        } else if (wire === 1 || wire === 5) {
          const dv = new DataView(this.data.buffer,this.data.byteOffset,this.data.byteLength);
          callback(field,wire === 1 ? dv.getFloat64(this.i,true) : dv.getFloat32(this.i,true));
          this.i += wire === 1 ? 8 : 4;
        }
        else throw Error("Unsupported vector tile field");
        if (this.i > this.data.length) throw Error("Truncated vector tile");
      }
    }
  }
  function geometry(bytes, extent) {
    const r = new Reader(bytes), parts = [];
    let x = 0, y = 0, points = 0, part;
    while (r.i < bytes.length) {
      const cmd = r.uint(), type = cmd & 7, count = cmd >>> 3;
      if (!count || count > 100000) throw Error("Invalid geometry command");
      if (type === 7) { if (part) part.closed = true; continue; }
      if (type !== 1 && type !== 2) throw Error("Invalid geometry command");
      for (let k = 0; k < count; k++) {
        x += r.zig(); y += r.zig();
        if (++points > 180000) throw Error("Tile is too complex");
        if (type === 1) { part = {points: [], closed: false}; parts.push(part); }
        if (!part) throw Error("Missing geometry origin");
        part.points.push([x / extent, y / extent]);
      }
    }
    return parts;
  }
  function decode(bytes) {
    if (bytes.length > 8 * 1024 * 1024) throw Error("Tile is too large");
    const result = [];
    new Reader(bytes).fields((id, layer) => {
      if (id !== 3) return;
      let name = "", extent = 4096;
      const features = [], keys = [], values = [];
      new Reader(layer).fields((field, value) => {
        if (field === 1) name = utf8.decode(value);
        if (field === 2) features.push(value);
        if (field === 3) keys.push(utf8.decode(value));
        if (field === 4) { let text; new Reader(value).fields((i, v) => { if (i === 1) text = utf8.decode(v);
          else if (i===6) text = (v>>>1)^-(v&1);
          else if (i>=2 && i<=7) text = v; }); values.push(text); }
        if (field === 5) extent = value;
      });
      if (!["transportation", "building", "place", "poi"].includes(name)) return;
      if (!extent || extent > 65536) throw Error("Invalid tile extent");
      for (const feature of features) {
        let type, geom, tags;
        new Reader(feature).fields((field, value) => {
          if (field === 2) tags = value;
          if (field === 3) type = value;
          if (field === 4) geom = value;
        });
        if (!geom || (!tags && name !== "building")) continue;
        tags ??= new Uint8Array();
        if (name === "transportation" && type !== 2 || name === "building" && type !== 3 || (name === "place" || name === "poi") && type !== 1) continue;
        const props = {}, t = new Reader(tags);
        while (t.i < tags.length) {
          const k = t.uint(), v = t.uint();
          if (k >= keys.length || v >= values.length) throw Error("Invalid tile tags");
          if (["class", "name", "name:en", "rank", "render_height", "render_min_height", "hide_3d"].includes(keys[k])) props[keys[k]] = values[v];
        }
        if (name === "poi" && !["peak", "volcano", "national_park", "attraction", "monument"].includes(props.class)) continue;
        if (name === "transportation" && !["motorway", "trunk", "primary", "secondary", "tertiary", "street", "minor", "service"].includes(props.class)) continue;
        result.push({layer: name, props, parts: geometry(geom, extent)});
        if (result.length > 12000) throw Error("Too many map features");
      }
    });
    return result;
  }
  async function get(url) {
    if (cache.has(url)) return cache.get(url);
    const response = await fetch(url, {credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw Error("Map details unavailable");
    const data = decode(new Uint8Array(await response.arrayBuffer()));
    if (cache.size >= 16) cache.delete(cache.keys().next().value);
    cache.set(url, data);
    return data;
  }
  async function source() {
    if (template) return template;
    const response = await fetch(endpoint, {credentials: "omit", signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw Error("Map details unavailable");
    const url = (await response.json()).tiles?.[0];
    if (!/^https:\/\/tiles\.openfreemap\.org\/planet\/[\w-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(url)) throw Error("Unexpected map tile source");
    template = url; return url;
  }
  // Keep buffered geometry only within the owning tile and the visible frame.
  function clipStreet(points, bounds, streets) {
    let run;
    for(let i=1;i<points.length;i++){
      const a=points[i-1], b=points[i];
      let start=0, end=1;
      for(let axis=0;axis<2;axis++){
        const diff=b[axis]-a[axis];
        if(!diff){
          if(a[axis]<bounds[axis] || a[axis]>bounds[axis+2]) end=-1;
          continue;
        }
        const t=(bounds[axis]-a[axis])/diff, u=(bounds[axis+2]-a[axis])/diff;
        start=Math.max(start,Math.min(t,u));
        end=Math.min(end,Math.max(t,u));
      }
      if(start>=end){run=null;continue}
      const at=t=>a.map((v,k)=>v+t*(b[k]-v));
      if(!run || start>0){run=[at(start)];streets.push(run)}
      run.push(at(end));
      if(end<1) run=null;
    }
  }
  function clipBlock(points,bounds) {
    for(let edge=0;edge<4 && points.length;edge++){
      const axis=edge%2, limit=bounds[edge];
      const inside=p=>edge<2?p[axis]>=limit:p[axis]<=limit;
      let a=points.at(-1);
      const clipped=[];
      for(const b of points){
        if(inside(a)!==inside(b)){
          const t=(limit-a[axis])/(b[axis]-a[axis]);
          clipped.push(a.map((v,k)=>k===axis?limit:v+t*(b[k]-v)));
        }
        if(inside(b)) clipped.push(b);
        a=b;
      }
      points=clipped;
    }
    return points;
  }
  function project(features, x, y, size, viewbox, out) {
    const [left, top, right, bottom] = viewbox;
    const bounds=[Math.max(left,x),Math.max(top,y),Math.min(right,x+size),Math.min(bottom,y+size)];
    for (const feature of features) {
      for (const part of feature.parts) {
        const points = part.points.map(([a,b]) => [x+a*size,y+b*size]);
        if (!points.length) continue;
        if(feature.layer==="transportation") clipStreet(points,bounds,out.streets);
        if(feature.layer==="building" && !feature.props.hide_3d){
          const footprint=clipBlock(points,bounds);
          // MVT exterior rings are clockwise in screen space.
          let area=0;
          for(let i=0;i<footprint.length;i++){
            const a=footprint[i],b=footprint[(i+1)%footprint.length];
            area+=a[0]*b[1]-a[1]*b[0];
          }
          if(area>0){
            const base=Math.max(0,Math.min(1000,Number(feature.props.render_min_height)||0));
            const roof=Number(feature.props.render_height);
            const height=roof>base && roof<=1200 ? roof : base+9;
            out.blocks.push({points:footprint,height,base});
          }
        }
        if (!points.some(([a,b]) => a>=left && a<=right && b>=top && b<=bottom)) continue;
        if (feature.layer === "place" || feature.layer === "poi") {
          const name = feature.props["name:en"] || feature.props.name;
          if (typeof name !== "string" || !name || name.length > 40 || /[<>\x00-\x1f]/.test(name)) continue;
          const safeName = name.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
          out.labels.push({x: points[0][0], y: points[0][1], name:safeName, rank: Number(feature.props.rank) || (feature.layer === "place" ? 8 : 15)});
          continue;
        }
        const d = "M" + points.map(([a,b]) => a.toFixed(2)+" "+b.toFixed(2)).join("L") + (part.closed ? "Z" : "");
        if (feature.layer === "transportation") out.roads += d;
        else out.buildings += d;
      }
    }
  }
  globalThis.mapFeatures = async view => {
    const {x,y,z,n,span} = geo.frame(view);
    const url = await source(), left=x-span/2, top=y-span/3, size=900/span;
    const out = {roads:"",buildings:"",labels:[],streets:[],blocks:[]};
    const jobs=[];
    for (let row=Math.floor(top);row<y+span/3;row++) for(let col=Math.floor(left);col<x+span/2;col++) {
      const tileUrl=url.replace("{z}",z).replace("{x}",((col%n)+n)%n).replace("{y}",row);
      jobs.push(get(tileUrl).then(features=>project(features,(col-left)*size,(row-top)*size,size,[0,0,900,600],out)));
    }
    await Promise.all(jobs);
    out.labels.sort((a,b)=>a.rank-b.rank);
    const chosen=[];
    for(const item of out.labels) {
      if(chosen.length>=12) break;
      if(chosen.some(other=>Math.abs(other.x-item.x)<Math.max(65,item.name.length*7) && Math.abs(other.y-item.y)<25)) continue;
      chosen.push(item);
    }
    out.labels=chosen;
    return out;
  };
  if (typeof module !== "undefined") module.exports = {decode,geometry,project};
})();
