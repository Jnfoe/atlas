"use strict";
const $ = id => document.getElementById(id);
const palettes = {
  Ember: ["#111d28","#327f91","#7bc4bb","#f9ce79","#ff7741","#fc4932"],
  Alpine: ["#103536","#328980","#78c4aa","#eee7a7","#fefae1"],
  Cobalt: ["#f8f3e6","#9aaacb","#416cb7","#113682","#06184d"],
  Orchid: ["#241737","#764cbb","#e888d6","#f7abb3","#ffce91"],
  Carbon: ["#efece2","#9c998e","#57544e","#12120f"]
};
const defaults = {seed:4271,detail:5,bands:32,weight:1.6,palette:"Ember",title:true};
const historyStack = [defaults];
let cursor = 0, frame, cacheKey, paths;
const current = () => historyStack[cursor];

function commit(change) {
  const next = {...current(), ...change};
  if (JSON.stringify(next) === JSON.stringify(current())) return render(current());
  historyStack.splice(cursor+1, Infinity, next);
  if (historyStack.length > 100) historyStack.shift();
  else cursor++;
  render(next);
}

for (const [id,label,min,max,step] of [
  ["bands","Contours",8,48,1], ["detail","Ruggedness",1,10,1], ["weight","Line weight",0.5,4,0.1]
]) {
  $("ranges").insertAdjacentHTML("beforeend",
    `<div class="row"><label for="${id}">${label}</label><output id="${id}Value" for="${id}"></output></div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}">`);
  $(id).oninput = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => render({...current(),[id]:+$(id).value}));
  };
  $(id).onchange = () => commit({[id]:+$(id).value});
}

for (const [name,colors] of Object.entries(palettes)) {
  const button = document.createElement("button");
  button.title = name;
  button.setAttribute("aria-label",name);
  button.style.background = `linear-gradient(145deg,${colors.join(",")})`;
  button.onclick = () => commit({palette:name});
  $("inks").append(button);
}

function mix(colors,t) {
  const x = t*(colors.length-1);
  const i = Math.min(Math.floor(x),colors.length-2);
  const channel = (n,k) => parseInt(colors[n].slice(k,k+2),16);
  return "rgb("+[1,3,5].map(k=>Math.round(channel(i,k)*(1-x+i)+channel(i+1,k)*(x-i))).join(",")+")";
}

function landscape(seed) {
  const first = ["Copper","Silent","Ash","Juniper","Granite","Echo","Silver","Ochre"];
  const last = ["Basin","Divide","Ridge","Range","Hollow","Pass","Valley"];
  return first[seed%8]+" "+last[Math.floor(seed/8)%7];
}

function render(state) {
  cancelAnimationFrame(frame);
  const {seed,bands,detail,weight,palette,title} = state;
  for (const id of ["seed","bands","detail","weight"]) {
    $(id).value = state[id];
    if (id !== "seed") $(id+"Value").value = id==="weight" ? weight.toFixed(1)+" px" : state[id];
  }
  $("title").checked = title;
  $("back").disabled = cursor===0;
  $("forward").disabled = cursor===historyStack.length-1;
  $("palette").textContent = palette;
  for (const button of $("inks").children) button.setAttribute("aria-pressed",button.title===palette);

  const key = [seed,bands,detail].join("/");
  if (key !== cacheKey) {
    paths = terrain({seed,bands,detail});
    cacheKey = key;
  }
  const [paper,...inks] = palettes[palette];
  const ink = ["Carbon","Cobalt"].includes(palette) ? "#1b2232" : "#fff5dc";
  const name = landscape(seed);
  const lines = paths.map((d,i)=>`<path d="${d}" stroke="${mix(inks,i/(bands-1))}"/>`).join("");
  $("print").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600" role="img" aria-label="${name}, ${palette} contour print">
    <rect width="900" height="600" fill="${paper}"/>
    <g fill="none" stroke-width="${weight}" stroke-linejoin="round">${lines}</g>
    ${title ? `<g fill="${ink}">
      <rect y="514" width="900" height="86" fill="${paper}"/>
      <text x="30" y="570" font-family="Georgia,serif" font-size="39">${name}</text>
      <text x="866" y="563" text-anchor="end" font-family="monospace" font-size="15" letter-spacing="2">STRATA / ${String(seed).padStart(6,"0")}</text>
    </g>` : ""}
  </svg>`;
}

$("seed").onchange = () => {
  if ($("seed").checkValidity()) commit({seed:+$("seed").value});
  else $("seed").value = current().seed;
};
$("seed").onkeydown = e => { if(e.key==="Enter") e.target.blur(); };
$("title").onchange = () => commit({title:$("title").checked});
$("shuffle").onclick = () => commit({seed:1+(current().seed+Math.floor(Math.random()*999998))%999999});
$("reset").onclick = () => commit(defaults);
$("back").onclick = () => render(historyStack[--cursor]);
$("forward").onclick = () => render(historyStack[++cursor]);

const dialog = document.querySelector("dialog");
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
    const {seed,palette} = current();
    try {
      const vector = new Blob([$("print").innerHTML],{type:"image/svg+xml"});
      const link = document.createElement("a");
      link.download = `strata-${seed}-${palette}.${format}`;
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
render(defaults);
