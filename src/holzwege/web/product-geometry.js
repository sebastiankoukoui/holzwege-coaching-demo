/* Original SVG geometry. Surface patterns cover complete faces, not screen-space patches. */
(()=>{
 'use strict';let serial=0;
 function prism({x=30,y=61,w=64,h=57,dx=150,dy=-31,c,front='',side='',top='',fills={}}){
  const clip='pg-top-'+(++serial);
  return `<g><defs><clipPath id="${clip}"><path d="M${x} ${y}l${dx} ${dy}h${w}l${-dx} ${-dy}Z"/></clipPath></defs><path class="pv-top-face" d="M${x} ${y}l${dx} ${dy}h${w}l${-dx} ${-dy}Z" fill="${fills.top||c[0]}"/><path class="pv-side-face" d="M${x+w} ${y}l${dx} ${dy}v${h}l${-dx} ${-dy}Z" fill="${fills.side||c[1]}"/><path class="pv-end-face" d="M${x} ${y}h${w}v${h}h${-w}Z" fill="${fills.front||c[2]}"/><g clip-path="url(#${clip})">${top}</g><g stroke="${c[3]}" stroke-width=".85" fill="none" stroke-linejoin="round"><path d="M${x} ${y}l${dx} ${dy}h${w}v${h}l${-dx} ${-dy}h${-w}Z M${x} ${y}h${w}v${h} M${x+w} ${y}l${dx} ${dy}"/>${front}${side}</g></g>`;
 }
 function texture(t){
  const id='pg-texture-'+(++serial),chip=t==='osb',particle=t==='spanplatte',dense=['faserplatte','hartfaserplatte'].includes(t),base=chip?'#d7b782':particle?'#dbc6a6':dense?'#b89a76':'#caa16b';let face='',edge='';
  for(let i=0;i<(chip?26:particle?48:60);i++){
   const x=(i*17.37)%40,y=(i*11.13)%30,color=chip?['#ac7a40','#eccd96','#c29256','#f0d6a6'][i%4]:i%2?'#9c7953':'#e5cfac';
   face+=chip?`<path d="M${x} ${y}l${8+i%11} ${-2+i%5}l-2 ${3+i%3}l-12 -1Z" transform="rotate(${i*37%110-55} ${x} ${y})" fill="${color}" opacity=".85"/>`:particle?`<circle cx="${x}" cy="${y}" r=".35" fill="${color}" opacity=".5"/>`:`<path d="M${x} ${y}l${dense?1.2:4} ${dense?.2:-1.5}" stroke="${color}" stroke-width="${dense?.25:.45}" opacity=".55"/>`;
  }
  for(let i=0;i<36;i++){const x=(i*7.7)%26,y=(i*5.3)%14;edge+=`<path d="M${x} ${y}l${particle?2+i%3:chip?3:1} ${i%2?.7:-.8}l-1 1Z" fill="${i%3?'#aa865a':'#ede0c8'}"/>`;}
  return {defs:`<defs><pattern id="${id}" width="40" height="30" patternUnits="userSpaceOnUse"><path d="M0 0h40v30H0Z" fill="${base}"/>${face}</pattern><pattern id="${id}-edge" width="26" height="14" patternUnits="userSpaceOnUse"><path d="M0 0h26v14H0Z" fill="${dense?'#ae8b67':base}"/>${dense?face:edge}</pattern></defs>`,fills:{top:`url(#${id})`,front:`url(#${id}-edge)`,side:`url(#${id}-edge)`}};
 }
 function profiledBoard({x,y,w=66,h=16,dx=107,dy=-49,c}){
  const a=h*.34,b=h*.66,j=7;
  const end=`M${x} ${y}h${w}v${a}h${j}v${b-a}h${-j}v${h-b}h${-w}v${b-h}h${j}v${a-b}h${-j}Z`;
  const side=`M${x+w} ${y}v${a}h${j}v${b-a}h${-j}v${h-b}l${dx} ${dy}v${b-h}h${j}v${a-b}h${-j}v${-a}Z`;
  return `<g data-profile="tongue-groove" data-tongue-edge="right" data-groove-edge="left" stroke="${c[3]}" stroke-width=".85" stroke-linejoin="round"><path d="M${x} ${y}h${w}l${dx} ${dy}h${-w}Z" fill="${c[0]}"/><path d="${side}" fill="${c[1]}"/><path class="pv-profile-end" d="${end}" fill="${c[2]}"/><path d="M${x+w+j} ${y+a}l${dx} ${dy}M${x+w+j} ${y+b}l${dx} ${dy}" fill="none"/></g>`;
 }
 function crossedWall(c){
  let art='';const angles=[0,90,45,0,-45,90,0];
  for(let i=0;i<angles.length;i++){
   const x=25+i*2,y=116-i*14,w=119,h=4,dx=109,dy=-18,angle=angles[i];let grain='',front='';
   for(let j=-10;j<20;j++){
    const k=j/8,uv=angle===0?[k,0,k,1]:angle===90?[0,k,1,k]:angle===45?[k,0,k-1,1]:[k,0,k+1,1];
    grain+=`<path d="M${x+w*uv[0]+dx*uv[1]} ${y+dy*uv[1]}L${x+w*uv[2]+dx*uv[3]} ${y+dy*uv[3]}" stroke="${c[3]}" stroke-width=".7"/>`;
   }
   for(let j=1;j<8;j++)front+=angle===90?`<path d="M${x} ${y+2}h${w}" opacity=".3"/>`:`<path d="M${x+w*j/8} ${y}l${angle===0?0:3} ${h}"/>`;
   art+=`<g class="pv-wall-layer" data-grain-angle="${angle}">${prism({x,y,w,h,dx,dy,c,top:grain,front})}</g>`;
  }
  return art+'<g class="pv-through-dowels" data-dowel-axis="normal-to-layers" stroke="#987044" stroke-width="3" fill="#b88d59"><path d="M83 25v97M132 25v97"/><ellipse cx="83" cy="25" rx="3" ry="1.7"/><ellipse cx="132" cy="25" rx="3" ry="1.7"/></g>';
 }
 function rebatedBoard({x,y,w=95,h=24,dx=126,dy=-52,c}){
  const j=8,end=`M${x+j} ${y}h${w-j}v${h/2}h${j}v${h/2}h${-w}v${-h/2}h${j}Z`;
  return `<g data-profile="rebate" stroke="${c[3]}" stroke-width=".85" stroke-linejoin="round"><path d="M${x+j} ${y}h${w-j}l${dx} ${dy}h${j-w}Z" fill="${c[0]}"/><path d="M${x+w} ${y}v${h/2}h${j}v${h/2}l${dx} ${dy}v${-h/2}h${-j}v${-h/2}Z" fill="${c[1]}"/><path d="${end}" fill="${c[2]}"/></g>`;
 }
 window.pvGeometry={prism,texture,profiledBoard,crossedWall,rebatedBoard};
})();
