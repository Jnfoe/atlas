"use strict";
const $ = id => document.getElementById(id);
const palettes = {
  Volcanic: ["#111d28","#50a4ac","#f9ce79","#ff7741","#fc4932"],
  Vintage: ["#103536","#328980","#78c4aa","#eee7a7","#fefae1"],
  Blueprint: ["#f8f3e6","#9aaacb","#416cb7","#113682","#06184d"],
  Orchid: ["#241737","#764cbb","#e888d6","#f7abb3","#ffce91"],
  Minimal: ["#efece2","#9c998e","#57544e","#12120f"]
};

function mix(colors,t) {
  const x = t*(colors.length-1);
  const i = Math.min(Math.floor(x),colors.length-2);
  const channel = (n,k) => parseInt(colors[n].slice(k,k+2),16);
  return "rgb("+[1,3,5].map(k=>Math.round(channel(i,k)*(1-x+i)+channel(i+1,k)*(x-i))).join(",")+")";
}



const initial={lat:35.3606,lon:138.7274,width:24,name:"Mount Fuji",palette:"Volcanic",
  finish:"mapped",forest:true,fields:true,desert:true,tundra:true,
  title:true,water:true,legend:true,roads:true,buildings:true,labels:true,model:false,bands:40,weight:1.6,angle:32,gain:1,towers:1};
const places=[initial,{lat:37.7456,lon:-119.5936,name:"Yosemite Valley",width:32},
  {lat:37.751,lon:14.9934,name:"Mount Etna",width:36},
  {lat:39.09,lon:-120.04,name:"Lake Tahoe",width:66},
  {lat:48.8566,lon:2.3522,name:"Paris",width:2}];
let view={...initial}, grid, epoch=0, lines, animation;
const clean=text=>String(text).replace(/[<>&"'\u0000-\u001f]/g,"").slice(0,32);
const coords=v=>Math.abs(v.lat).toFixed(4)+"°"+(v.lat<0?"S":"N")+"  "+
  Math.abs(v.lon).toFixed(4)+"°"+(v.lon<0?"W":"E");
const clampWidth=w=>Math.max(2,Math.min(200,Math.round(w)));
const notify=text=>$("status").textContent=text;
const ranges={bands:["Contours",8,64,1],weight:["Line weight",.5,4,.1],
  angle:["Rotation",0,360,1],gain:["Vertical scale",.1,2,.1],towers:["Building height",.5,4,.1]};

function settings(str){
  const p=new URLSearchParams(str.split("#").pop());
  const v={...initial};
  if(!p.has("lat")||!p.has("lon")) throw Error("Missing coordinates");
  for(const key of ["lat","lon","width",...Object.keys(ranges)]){
    if(!p.has(key)) continue;
    const n=Number(p.get(key)), spec=ranges[key];
    if(key==="gain" && n===0 && p.get(key).trim()){ v.gain=.1; continue; }
    if(!Number.isFinite(n)||!p.get(key).trim()||spec&&(n<spec[1]||n>spec[2])) throw Error("Invalid setting");
    v[key]=spec?Math.round(n/spec[3])*spec[3]:n;
  }
  geo.frame(v);
  v.width=clampWidth(v.width);
  for(const key of ["title","water","legend","roads","buildings","labels",...types]) v[key]=p.get(key)!=="false";
  if([...types,"none"].includes(p.get("finish"))) v.finish=p.get("finish");
  v.model=p.get("model")==="true";
  v.name=clean(p.get("name")||"");
  if(Object.hasOwn(palettes,p.get("palette"))) v.palette=p.get("palette");
  return v;
}
for(const key of types){
  const {label}=surfaces[key];
  $("swatches").insertAdjacentHTML("beforeend",
    `<label><svg width="36" height="32" aria-hidden="true"><defs>${pattern(key,"sample-"+key)}</defs>
    <rect width="36" height="32" rx="4" fill="url(#tex-sample-${key})"/></svg>
    ${label}<input type="checkbox" id="${key}"></label>`);
}
$("finish").onchange=()=>{view.finish=$("finish").value; draw()};
function textureControls(){
  $("finish").value=view.finish;
  const mapped=view.finish==="mapped";
  $("swatches").hidden=!mapped;
  const names=types.filter(k=>grid.shore?.land?.present.has(k)).map(k=>surfaces[k].label);
  $("coverage").textContent=mapped?
    (grid.shore?(names.length?"Mapped here · "+names.join(", ")+".":"No mapped surfaces here. Try a closer zoom or an all-land style."):"Map coverage unavailable.")+
    " Desert and tundra are estimates.":
    view.finish==="none"?"Land textures hidden.":grid.shore?"Decorative fill across the print, excluding mapped water.":"Decorative fill across the print. Water data unavailable.";
}
function controls(){
  $("ranges").replaceChildren();
  for(const key of view.model?["angle","gain","towers"]:["bands","weight"]){
    const [label,min,max,step]=ranges[key];
    $("ranges").insertAdjacentHTML("beforeend",'<div class="row"><label for="'+key+'">'+label+
      '</label><output id="'+key+'Value" for="'+key+'"></output></div><input id="'+key+
      '" type="range" min="'+min+'" max="'+max+'" step="'+step+'">');
    $(key).oninput=()=>{
      view[key]=+$(key).value;
      cancelAnimationFrame(animation);
      animation=requestAnimationFrame(draw);
    };
  }
  $("name").value=view.name;
  for(const key of ["title","water","legend","roads","buildings","labels",...types]) $(key).checked=view[key];
}
for(const [name,colors] of Object.entries(palettes)){
  const button=document.createElement("button");
  button.title=name;
  button.setAttribute("aria-label",name);
  button.style.background="linear-gradient(145deg,"+colors.join(",")+")";
  button.onclick=()=>{view.palette=name;draw()};
  $("inks").append(button);
}


function renderDetails(map,options,paper){
  const light=["Blueprint","Minimal"].includes(options.palette);
  const buildings=options.buildings&&map.buildings?
    `<path id="building-footprints" d="${map.buildings}" fill="${light?"#538ba9":"#74b4d5"}" stroke="${paper}" stroke-width=".48" fill-opacity=".86"/>`:"";
  const roads=options.roads&&map.roads?
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <defs><path id="road-lines" d="${map.roads}"/></defs>
      <use href="#road-lines" stroke="#202934" stroke-width="3"/>
      <use href="#road-lines" stroke="#fff4cc" stroke-width="1.6"/>
    </g>`:"";
  const labels=options.labels?map.labels.filter(({x,y,name})=>y>(options.title&&!options.legend?65:20)&&y<(options.title&&!options.legend?546:580)&&x+name.length*8<895)
    .map(({x,y,name})=>`<text x="${x}" y="${y}">${name}</text>`).join(""):"";
  return `<g id="map-details">${buildings}${roads}<g font-family="Segoe UI,Arial,sans-serif" font-size="16" font-weight="600" paint-order="stroke" stroke="#101d27" stroke-width="4" fill="#fffbea">${labels}</g></g>`;
}

function draw(){
  if(!grid) return;
  const {heights,low,high}=grid;
  const {palette,angle,gain,bands,weight,model,title,width}=view;
  const [paper,...inks]=palettes[palette];
  const ink=["Blueprint","Minimal"].includes(palette)?"#152235":"#fff4dc";
  const label=clean(view.name).trim();
  textureControls();
  $("labels").disabled=model;
  $("map-note").textContent="Details depend on map coverage and zoom.";
  const texture=textureLayer(view,grid.shore);
  const water=view.water&&grid.shore?.visible;
  const scale=view.legend ? .86 : 1;
  let art;
  const map=grid.map||{roads:"",buildings:"",labels:[]};
  if(model){
    $("towers").disabled=!view.buildings||!map.blocks?.length;
    $("map-note").textContent=!grid.map?"Map details unavailable.":!map.blocks?.length?
      "Try Paris or a 1 km city radius for buildings.": "Building heights use map estimates or 9 m by default. Labels appear in Contours.";
  }else{
    if(!grid.map) $("map-note").textContent="Map details unavailable. Check your connection and retry.";
    else if(view.buildings&&!map.buildings) $("map-note").textContent="No building footprints here. Try a 1 km radius in a city or select Paris.";
    else if(view.roads&&!map.roads) $("map-note").textContent="No roads mapped at this scale.";
    else $("map-note").textContent="Roads use cream lines with dark edges. Buildings are blue.";
  }
  const detail=model?"":renderDetails(map,view,paper);
  if(model){
    art=relief({heights,angle,gain,paper,inks,width,towers:view.towers,
      urban:!!map.blocks?.length,blocks:view.buildings?map.blocks:[],streets:view.roads?map.streets:[],
      cover:texture.at,wet:water?grid.shore.wet:null});
    art=title?art:'<g transform="translate(0 45)">'+art+'</g>';
  }else{
    if(lines?.length!==bands){
      lines=Array.from({length:bands},(_,i)=>contour(heights,low+(high-low)*(i+.5)/bands));
    }
    art=lines.map((d,i)=>`<path stroke="${mix(inks,(i+.5)/bands)}" d="${d}"/>`).join("");
    art=`<g transform="translate(0 ${title?(view.legend?-3:-45):0})" fill="none" stroke-linejoin="round" stroke-width="${weight}">${texture.art}${art}${water?grid.shore.markup:""}${detail}</g>`;
  }
  const offset=title?255:300;
  const legend=view.legend?heightKey({inks,ink,low,high,water,title,flat:high-low<.01}):"";
  art=`<g transform="translate(0 ${title&&!model?0:offset*(1-scale)}) scale(${scale})"><svg width="900" height="600" overflow="hidden"><g id="moving">${art}</g></svg></g>`;
  const range=Math.round(low)+" to "+Math.round(high)+" m";
  const footer=title?`<rect y="510" width="900" height="90" fill="${paper}"/>
    <g fill="${ink}"><text x="25" y="562" font-family="Georgia,serif" font-size="${Math.min(39,660/Math.max(1,label.length))}">${label}</text>
    <g font-family="monospace" text-anchor="end" font-size="15" letter-spacing="1">
    <text x="873" y="544">${coords(view)}</text><text x="873" y="567">${range}  /  ${width} km</text></g></g>`:"";
  $("print").innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600" role="img" aria-label="${label} ${model?"relief":"contours"}">
    <metadata>Mapzen Terrain Tiles. Attribution in credits.txt and https://github.com/tilezen/joerd/blob/master/docs/attribution.md</metadata>
    <rect width="900" height="600" fill="${paper}"/>${waves}${texture.defs}${art}${legend}${footer}
    <rect x="0" y="580" width="505" height="20" fill="${paper}"/>
    <text x="25" y="593" font-size="10" font-family="Arial,sans-serif" fill="${ink}">ATLAS  /  Mapzen · USGS &amp; contributors${water||texture.at||grid.map?" · OpenFreeMap / OpenMapTiles © OpenStreetMap contributors":""}</text></svg>`;
  $("radius").value=width/2;
  $("width").textContent=width+" km";
  $("plus").disabled=width<=2;
  $("minus").disabled=width>=200;
  $("model").setAttribute("aria-pressed",model);
  $("map").setAttribute("aria-pressed",!model);
  $("palette").textContent=palette;
  for(const b of $("inks").children) b.setAttribute("aria-pressed",b.title===palette);
  for(const key of Object.keys(ranges)) if($(key)){
    $(key).value=view[key];
    $(key+"Value").value=Number(view[key].toFixed(1))+({angle:"°",weight:" px",gain:"×",towers:"×"}[key]||"");
  }
  $("hint").textContent=high-low<1?"Nearly flat area · Try zooming out":model?"Drag to rotate":"Drag to pan · Click to center";
  $("elevation").textContent=range;
}
function withLand(tiles){
  const shore=shoreline(tiles);
  shore.land=landCover(tiles);
  return shore;
}
async function fetchWater(next){
  try{
    if(next.lat===initial.lat && next.lon===initial.lon && next.width===initial.width && globalThis.fujiShore)
      return withLand(globalThis.fujiShore);
    return withLand(await waterPaths(next));
  }catch{return null}
}
async function load(next,replace=false){
  const token=++epoch;
  $("results").replaceChildren();
  notify("Loading elevation…");
  try{
    const [data,shore,map]=await Promise.all([
      geo.sample(next),fetchWater(next),mapFeatures(next).catch(()=>null)
    ]);
    data.shore=shore;data.map=map;
    if(token!==epoch) return;
    grid=data; lines=null;
    view=replace?{...next}:{...view,...next};
    $("query").value=view.lat.toFixed(5)+", "+view.lon.toFixed(5);
    controls(); draw(); notify(shore?"":"Map layers unavailable. Water boundaries are missing.");
  }catch(error){
    if(token!==epoch) return;
    console.warn(error);
    $("radius").value=view.width/2;
    notify("Could not load terrain. Check your connection or reset to Fuji.");
  }
}
function center(lat,lon,name,width=view.width){
  if(typeof lat!=="number"||typeof lon!=="number"||!Number.isFinite(lat+lon)||Math.abs(lat)>84||Math.abs(lon)>180) return notify("Use latitude ±84° and longitude ±180°.");
  load({lat,lon,name:clean(name),width});
}
const pan=(x,y)=>{
  const v=geo.move(view,x,y);
  center(v.lat,v.lon,"Selected terrain");
};
$("radius").onchange=()=>{
  const input=$("radius");
  if(!input.checkValidity()){
    input.value=view.width/2;
    return notify("Use 1-100 km in half-kilometer steps.");
  }
  load({lat:view.lat,lon:view.lon,width:2*input.value});
};
$("radius").onkeydown=e=>{if(e.key==="Enter") e.target.blur()};
$("plus").onclick=()=>load({lat:view.lat,lon:view.lon,width:clampWidth(view.width/1.5)});
$("minus").onclick=()=>load({lat:view.lat,lon:view.lon,width:clampWidth(view.width*1.5)});
$("reset").onclick=()=>load(initial,true);
[...$("presets").children].forEach((b,i)=>b.onclick=()=>{
  const {lat,lon,name,width}=places[i]; center(lat,lon,name,width);
});
for(const key of ["title","legend","water","roads","buildings","labels",...types]) $(key).onchange=()=>{view[key]=$(key).checked;draw()};
$("name").oninput=()=>{view.name=clean($("name").value);draw()};
for(const mode of ["map","model"]) $(mode).onclick=()=>{
  view.model=mode==="model"; controls(); draw();
};

let lastSearch=0;
document.querySelector("form").onsubmit=async event=>{
  event.preventDefault();
  const q=$("query").value.trim();
  $("results").replaceChildren();
  const pair=q.match(/^([+-]?(?:\d+\.?\d*|\.\d+))[,\s]+([+-]?(?:\d+\.?\d*|\.\d+))$/);
  if(pair) return center(+pair[1],+pair[2],"Selected terrain");
  if(!q || /^[\d.,+\s-]+$/.test(q)) return notify("Enter a place or latitude, longitude.");
  if(Date.now()-lastSearch<1200) return notify("Wait a moment before searching again.");
  lastSearch=Date.now();
  const token=++epoch;
  $("results").replaceChildren();
  notify("Searching Photon…");
  try{
    const r=await fetch("https://photon.komoot.io/api/?limit=4&lang=en&q="+encodeURIComponent(q),{signal:AbortSignal.timeout(12000)});
    if(!r.ok) throw Error();
    const {features}=await r.json();
    if(token!==epoch) return;
    notify(features.length?"":"No matches. Try coordinates.");
    for(const f of features.slice(0,4)){
      const [lon,lat]=f.geometry.coordinates,p=f.properties;
      const b=document.createElement("button");
      b.textContent=[p.name||p.street||q,p.city,p.state,p.country].filter(Boolean).join(", ");
      b.onclick=()=>center(lat,lon,p.name||p.street||q);
      $("results").append(b);
    }
  }catch{if(token===epoch) notify("Search unavailable. Enter latitude, longitude instead.")}
};

const surface=$("print");
let drag;
surface.onpointerdown=e=>{
  if(!grid||!e.isPrimary) return;
  if(view.legend&&e.clientX-surface.getBoundingClientRect().left>surface.clientWidth*.86) return;
  surface.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,angle:view.angle};
};
surface.onpointermove=e=>{
  if(!drag||!e.isPrimary) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(view.model){
    view.angle=(Math.round(drag.angle+dx*360/surface.clientWidth)%360+360)%360;
    cancelAnimationFrame(animation);
    animation=requestAnimationFrame(draw);
  }else {
    const k=900/surface.clientWidth/(view.legend ? .86 : 1);
    $("moving").setAttribute("transform","translate("+dx*k+" "+dy*k+")");
  }
};
surface.onpointercancel=()=>{drag=null;draw()};
surface.onpointerup=e=>{
  if(!drag||!e.isPrimary) return;
  const rect=surface.getBoundingClientRect(),dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag=null;
  if(view.model) return;
  $("moving").removeAttribute("transform");
  const scale=view.legend ? .86 : 1;
  if(Math.hypot(dx,dy)<5){
    const y=(e.clientY-rect.top)/rect.height;
    if(view.title&&y>.85) return;
    pan((e.clientX-rect.left)/rect.width/scale-.5,(y-(view.title ? .425 : .5))/scale);
  }else pan(-dx/rect.width/scale,-dy/rect.height/scale);
};
surface.onkeydown=e=>{
  const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta||e.repeat) return;
  e.preventDefault();
  if(view.model){view.angle=(view.angle+delta[0]*10+360)%360;draw()}
  else pan(delta[0]/5,delta[1]/5);
};
$("share").onclick=()=>{
  const file=location.protocol==="file:";
  $("link").value=(file?"":location.href.split("#")[0])+"#"+new URLSearchParams(view);
  $("advice").textContent=file?"Paste this code into Share on another copy of Atlas. Includes coordinates and title.":"This URL includes coordinates and title. Recipients need access to this site.";
  $("copy").textContent="Copy";
  $("sharing").showModal();
};
$("dismiss").onclick=()=>$("sharing").close();
$("copy").onclick=async()=>{
  $("link").select();
  try{await navigator.clipboard.writeText($("link").value);$("copy").textContent="Copied"}
  catch{$("copy").textContent="Select and copy manually"}
};
$("restore").onsubmit=e=>{
  e.preventDefault();
  try{
    const v=settings(e.target.elements[0].value);
    $("sharing").close();load(v,true);
  }catch{$("advice").textContent="Invalid settings. Paste an Atlas code or link."}
};
$("poster").onclick=()=>{$("downloads").close();window.print()};
async function start(){
  if(location.hash){
    if(!grid) await load(initial,true);
    try{return await load(settings(location.hash),true)}
    catch{await load(initial,true);notify("Invalid link. Showing Mount Fuji.");return}
  }
  await load(initial,true);
}
window.onhashchange=start;
start();

const dialog = $("downloads");
$("export").onclick = () => dialog.showModal();
$("close").onclick = () => dialog.close();
async function rasterize(blob) {
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 3600;
    canvas.height = 2400;
    canvas.getContext("2d").drawImage(image,0,0,3600,2400);
    return await new Promise(resolve=>canvas.toBlob(resolve));
  } finally { URL.revokeObjectURL(image.src); }
}
for (const format of ["png","svg"]) {
  $(format).onclick = async () => {
    const status = dialog.querySelector('[role="status"]');
    status.textContent = "Preparing print…";
    $("png").disabled = $("svg").disabled = true;
    const {lat,lon,palette} = view;
    try {
      const vector = new Blob([$("print").innerHTML],{type:"image/svg+xml"});
      const link = document.createElement("a");
      link.download = `atlas-${lat.toFixed(3)}-${lon.toFixed(3)}-${palette}.${format}`;
      link.href = URL.createObjectURL(format==="svg" ? vector : await rasterize(vector));
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      status.textContent = "";
      dialog.close();
    } catch {
      status.textContent = "Export failed. Try again or choose SVG.";
    } finally { $("png").disabled = $("svg").disabled = false; }
  };
}
