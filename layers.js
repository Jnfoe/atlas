"use strict";
// Use one clipped shoreline geometry for the SVG and the relief sampling mask.
function shoreline(tiles){
  const canvas=document.createElement("canvas");
  canvas.width=900; canvas.height=600;
  const ctx=canvas.getContext("2d");
  let markup="";
  for(const [i,{d,x,y,width,height}] of tiles.entries()){
    if(!d) continue;
    ctx.save();
    ctx.beginPath(); ctx.rect(x,y,width,height); ctx.clip();
    ctx.fill(new Path2D(d),"nonzero");
    ctx.restore();
    markup+=`<clipPath id="tile${i}"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath>
      <path d="${d}" clip-path="url(#tile${i})" fill="url(#waves)" stroke="#72dafa" stroke-width=".85"/>`;
  }
  const pixels=ctx.getImageData(0,0,900,600).data;
  const wet=(x,y)=>pixels[4*(Math.min(599,Math.max(0,Math.floor(3*y)))*900+
    Math.min(899,Math.max(0,Math.floor(3*x))))+3]>127;
  return {markup,wet,visible:pixels.some((v,i)=>i%4===3&&v>127)};
}

const waves=`<defs><pattern id="waves" width="32" height="16" patternUnits="userSpaceOnUse">
  <rect width="32" height="16" fill="#126693"/>
  <path d="M-8 4q4-3 8 0t8 0t8 0t8 0t8 0t8 0 M-4 12q4-3 8 0t8 0t8 0t8 0t8 0"
  stroke="#7cdcf6" stroke-width="1.1" fill="none"/></pattern></defs>`;

function heightKey({inks,ink,low,high,water,title,flat}){
  const y=title?0:40;
  const colors=flat?[inks[0],inks[0]]:inks;
  const stops=colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join("");
  const ticks=Array.from({length:flat?1:5},(_,i)=>{
    const t=flat ? .5 : i/4, h=high-(high-low)*t;
    return `<path stroke="${ink}" d="M819 ${92+316*t}h7"/>
      <text x="833" y="${98+316*t}">${Number(h.toFixed(high-low<5?1:0))}</text>`;
  }).join("");
  return `<g transform="translate(0 ${y})" font-family="monospace" font-size="16" fill="${ink}">
    <defs><linearGradient id="heights" x1="0" x2="0" y1="1" y2="0">${stops}</linearGradient></defs>
    <text x="797" y="48" font-size="15" letter-spacing="1">ELEVATION</text>
    <text x="797" y="69" font-size="13">meters</text>
    <rect x="799" y="92" width="16" height="316" rx="2" fill="url(#heights)"/>${ticks}
    ${water?'<rect x="797" y="451" width="27" height="20" rx="2" fill="url(#waves)"/><text x="831" y="466">Water</text>':""}
  </g>`;
}
if(typeof module!=="undefined") globalThis.heightKey=heightKey;
