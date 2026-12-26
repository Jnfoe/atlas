"use strict";
// Vector motifs repeat in map coordinates, independently of tile boundaries.
const surfaces={
  forest:{label:"Forest",color:"#286146",accent:"#93d598",size:28,
    marks:'<path d="M2 9l4-6 4 6H8l3 4H1l3-4ZM16 23l4-6 4 6h-2l3 4H15l3-4Z"/>'},
  fields:{label:"Fields",color:"#797030",accent:"#e2d577",size:24,
    marks:'<path d="M0 3H12M0 7H12M0 11H12M15 0V12M19 0V12M23 0V12M3 12V24M7 12V24M11 12V24M12 15H24M12 19H24M12 23H24"/>'},
  desert:{label:"Desert",color:"#9b582c",accent:"#ffd08a",size:32,
    marks:'<path d="M-8 10Q0 0 8 10T24 10T40 10M-4 23Q4 13 12 23T28 23T44 23"/><circle cx="17" cy="6" r=".8"/><circle cx="5" cy="28" r=".8"/>'},
  tundra:{label:"Tundra",color:"#515486",accent:"#cbcaff",size:24,
    marks:'<path d="M2 6l3 4V4m0 6 4-4m5 12 3 4v-6m0 6 4-4M16 4h2M4 18h2"/>'}
};
const types=Object.keys(surfaces);
function pattern(key,id=key){
  const {color,accent,size,marks}=surfaces[key];
  return `<pattern id="tex-${id}" patternUnits="userSpaceOnUse" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" fill="${color}"/>
    <g stroke="${accent}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" fill="none">${marks}</g></pattern>`;
}

// Build one indexed mask so the two projections agree on overlapping classes.
function landCover(tiles){
  const canvas=document.createElement("canvas");
  canvas.width=900; canvas.height=600;
  const ctx=canvas.getContext("2d");
  const markup={};
  for(const [index,key] of types.entries()){
    let paths="";
    tiles.forEach(({x,y,width,height,cover},i)=>{
      const d=cover?.[key];
      if(!d) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(x,y,width,height); ctx.clip();
      ctx.fillStyle="rgb("+((index+1)*50)+",0,0)";
      ctx.fill(new Path2D(d));
      ctx.restore();
      paths+=`<clipPath id="${key}-${i}"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath>
        <path clip-path="url(#${key}-${i})" fill="url(#tex-${key})" d="${d}"/>`;
    });
    markup[key]=paths;
  }
  const rgba=ctx.getImageData(0,0,900,600).data;
  const mask=new Uint8Array(900*600), present=new Set();
  for(let i=0;i<mask.length;i++){
    if(rgba[i*4+3]<128) continue;
    mask[i]=Math.round(rgba[i*4]/50);
    present.add(types[mask[i]-1]);
  }
  function at(x,y){
    const col=Math.max(0,Math.min(899,Math.floor(3*x)));
    const row=Math.max(0,Math.min(599,Math.floor(3*y)));
    return types[mask[row*900+col]-1];
  }
  return {markup,at,present};
}

function textureLayer(view,shore){
  if(view.finish==="none") return {defs:"",art:"",at:null};
  const land=shore?.land;
  const manual=types.includes(view.finish);
  const enabled=manual?[view.finish]:types.filter(key=>view[key]&&land?.present.has(key));
  if(!enabled.length) return {defs:"",art:"",at:null};
  const defs="<defs>"+enabled.map(k=>pattern(k)).join("")+"</defs>";
  const fill=manual?`<rect width="900" height="600" fill="url(#tex-${view.finish})"/>`:
    enabled.map(k=>land.markup[k]).join("");
  const at=(x,y)=>{
    if(shore?.wet(x,y)) return null;
    const key=manual?view.finish:land.at(x,y);
    return enabled.includes(key)?key:null;
  };
  const mask=shore?.visible?`<mask id="land-mask"><rect width="900" height="600" fill="white"/>${shore.markup.replaceAll('id="tile','id="exclude').replaceAll('#tile','#exclude').replaceAll('url(#waves)','black').replaceAll('#72dafa','black')}</mask>`:"";
  return {defs,art:mask+'<g opacity=".73"'+(mask?' mask="url(#land-mask)"':'')+'>'+fill+'</g>',at};
}
if(typeof module!=="undefined") module.exports={textureLayer,types,pattern};
