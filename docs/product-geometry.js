// Procedural timber in local face coordinates. One surface texture follows the
// extrusion while end grain turns with each lamella in the exposed section.
(()=>{
 'use strict';
 let serial=0;
 const compact = n => +n.toFixed(2);
 const url = id => 'url(#'+id+')';

 function gradient(id, stops, radial=false) {
   const name = radial?'radialGradient':'linearGradient';
   const orientation = radial?'':' x1="0" y1="0" x2=".27" y2="1"';
   return `<${name} id="${id}"${orientation}>` +
     stops.map(([offset,color,opacity])=>`<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')+
     `</${name}>`;
 }

 // Project the contact shadow onto the support plane. Longer cast shadows
 // follow the beam axis, so separated boards have their own contact points.
 function shadow(x,y,w,dx,dy) {
   const id='pg-cast-'+(++serial);
   const width=w+21;
   const depth=Math.max(20,-dy);
   const skew=dx/depth;
   return `<defs>${gradient(id,[[0,'#493727',.23],[.55,'#524337',.15],[1,'#5b4d3e',0]],true)}</defs>
     <g transform="translate(${x+7} ${y+6}) matrix(1 0 ${-compact(skew)} 1 0 0)">
       <ellipse cx="${w/2}" cy="${-depth/2}" rx="${width*.68}" ry="${depth*.69}" fill="${url(id)}"/>
     </g>`;
 }

 // One path per tone keeps the cost of a product grid independent of the
 // number of fibres. Project the paths onto the top and side of the piece.
 function grain() {
   let late='',early='',fine='';
   for(let i=0;i<26;i++){
     const y=compact(i*3.95+.77*Math.sin(3*i));
     const bend=compact(5*Math.sin(i*.37)+2.2*Math.cos(i*.27));
     const line=`M-2 ${y}c32 ${bend} 49 ${-bend} 104 0`;
     if(i%4===1) late+=line;
     else early+=line;
     fine+=`M${i*13%55} ${y+1.2}q15 ${bend*.34} 36 0`;
   }
   return `<g fill="none"><path d="${late}" stroke="#7f461b" stroke-width=".94" opacity=".26"/>
     <path d="${early}" stroke="#844319" stroke-width=".53" opacity=".32"/>
     <path d="${fine}" stroke="#fff5d7" stroke-width=".67" opacity=".47"/></g>`;
 }
 const grainPaths=grain();

 function rings() {
   let paths='',light='';
   for(let i=0;i<14;i++){
     const y=compact(-22+i*11+.9*Math.sin(i*1.7));
     paths+=`M-20 ${y+17}Q47 ${y-42} 122 ${y+8}`;
     light+=`M-20 ${y+19}Q47 ${y-39} 122 ${y+10}`;
   }
   return `<g fill="none"><path d="${paths}" stroke="#965b2d" stroke-width="1.35" opacity=".55"/>
     <path d="${light}" stroke="#fff2c9" stroke-width="1.5" opacity=".62"/></g>`;
 }
 const ringPaths = rings();

 function endGrain(x,y,w,h,cols,rows,id) {
   const width=w/cols, height=h/rows;
   if (height<5 || width<5) return '';
   const count = cols*rows;
   const opacity = count>6?.64:.76;
   let art=`<defs><clipPath id="${id}-cell"><rect width="100" height="100"/></clipPath>
     <g id="${id}-rings" clip-path="${url(id+'-cell')}">${ringPaths}</g></defs>`;
   for(let row=0;row<rows;row++) for(let col=0;col<cols;col++){
     const alternate=(row*3+col)%2;
     const left=compact(x+width*col),top=compact(y+height*row);
     art+=`<use href="#${id}-rings" transform="translate(${left} ${top}) scale(${width/100} ${height/100}) rotate(${alternate?180:0} 50 50)" opacity="${opacity}"/>`;
   }
   return art;
 }

 function finish({x,y,w,h,dx,dy,topPath,sidePath,endPath,cols=1,rows=1,wood=true,rise=0}){
   const id = 'pg-finish-'+(++serial);
   let art=`<defs>
     ${gradient(id+'-s',[[0,'#fff4dc',.11],[.42,'#683d20',.04],[1,'#402310',.24]])}
     ${gradient(id+'-t',[[0,'#fff8e9',.4],[.62,'#fff6e2',.06],[1,'#b36625',.11]])}
     ${gradient(id+'-e',[[0,'#fff6df',.13],[1,'#99521f',.19]])}
     </defs>
     <path d="${topPath}" fill="${url(id+'-t')}"/>
     <path d="${sidePath}" fill="${url(id+'-s')}"/>
     <path d="${endPath}" fill="${url(id+'-e')}"/>`;
   if(!wood) return art;
   art+=`<defs><g id="${id}-fibre">${grainPaths}</g>
     <clipPath id="${id}-side"><path d="${sidePath}"/></clipPath>
     <clipPath id="${id}-top"><path d="${topPath}"/></clipPath>
     <clipPath id="${id}-end"><path d="${endPath}"/></clipPath></defs>
     <g clip-path="${url(id+'-top')}"><use href="#${id}-fibre" transform="matrix(${dx/100} ${dy/100} ${w/100} ${rise/100} ${x} ${y})"/></g>
     <g clip-path="${url(id+'-side')}"><use href="#${id}-fibre" transform="matrix(${dx/100} ${dy/100} 0 ${(h-rise)/100} ${x+w} ${y+rise})"/></g>
     <g clip-path="${url(id+'-end')}">${endGrain(x,y,w,h,cols,rows,id)}</g>`;
   return art;
 }

 function prism({x=30,y=61,w=64,h=57,dx=150,dy=-31,c,front='',side='',top='',fills={},cols=1,rows=1,cast=true,grain=true}){
   const topPath=`M${x} ${y}l${dx} ${dy}h${w}l${-dx} ${-dy}Z`;
   const sidePath=`M${x+w} ${y}l${dx} ${dy}v${h}l${-dx} ${-dy}Z`;
   const endPath=`M${x} ${y}h${w}v${h}h${-w}Z`;
   const clip='pg-top-'+(++serial);
   const finishArt=finish({x,y,w,h,dx,dy,topPath,sidePath,endPath,cols,rows,wood:!fills.top&&grain});
   return `<g>${cast?shadow(x,y+h,w,dx,dy):''}
     <path class="pv-top-face" d="${topPath}" fill="${fills.top||c[0]}"/><path class="pv-side-face" d="${sidePath}" fill="${fills.side||c[1]}"/><path class="pv-end-face" d="${endPath}" fill="${fills.front||c[2]}"/>
     ${finishArt}
     <g stroke="${c[3]}" stroke-width=".75" fill="none" stroke-linejoin="round">
     <path d="M${x} ${y}l${dx} ${dy}h${w}v${h}l${-dx} ${-dy}h${-w}Z M${x} ${y}h${w}v${h} M${x+w} ${y}l${dx} ${dy}" stroke-opacity=".64"/>
     ${front}${side}</g>
     ${top?`<defs><clipPath id="${clip}"><path d="${topPath}"/></clipPath></defs><g clip-path="${url(clip)}">${top}</g>`:''}
     <path d="M${x+1} ${y-.6}h${w-1}l${dx} ${dy}" stroke="#fff9e7" stroke-width=".9" opacity=".8" fill="none"/></g>`;
 }

 function profile({x,y,w,h,dx,dy,c,endPath,sidePath,topPath,name,attrs='',lines='',rise=0}){
   const wood=!c[0].startsWith('url(');
   const surface=finish({x,y,w,h,dx,dy,endPath,sidePath,topPath,wood,rise});
   return `<g data-profile="${name}" ${attrs}>${shadow(x,y+h,w,dx,dy)}
     <g stroke="${c[3]}" stroke-width=".8" stroke-opacity=".74" stroke-linejoin="round">
       <path class="pv-top-face" d="${topPath}" fill="${c[0]}"/><path class="pv-side-face" d="${sidePath}" fill="${c[1]}"/>
       <path class="pv-profile-end" d="${endPath}" fill="${c[2]}"/></g>
       ${surface}${lines}
       <path d="M${x+w} ${y+rise}l${dx} ${dy}" fill="none" stroke="#fff3d6" stroke-width="1" opacity=".8"/>
     </g>`;
 }
 function slopingBoard({x,y,w,h,dx,dy,c,slant=0,rise=0,name=rise?'tapered-eaves-board':'rhomboid'}){
   const endPath=rise?`M${x} ${y}l${w} ${rise}v${h-rise}h${-w}Z`:`M${x} ${y}h${w}l${slant} ${h}h${-w}Z`;
   const sidePath=`M${x+w} ${y+rise}l${dx} ${dy}l${slant} ${h-rise}l${-dx} ${-dy}Z`;
   const topPath=`M${x} ${y}l${dx} ${dy}l${w} ${rise}l${-dx} ${-dy}Z`;
   return profile({x,y,w,h,dx,dy,c,endPath,sidePath,topPath,rise,name});
 }
 function profiledBoard({x,y,w=66,h=16,dx=107,dy=-49,c}){
   const a=h*.34,b=h*.66,j=7;
   const endPath=`M${x} ${y}h${w}v${a}h${j}v${b-a}h${-j}v${h-b}h${-w}v${b-h}h${j}v${a-b}h${-j}Z`;
   const sidePath=`M${x+w} ${y}v${a}h${j}v${b-a}h${-j}v${h-b}l${dx} ${dy}v${b-h}h${j}v${a-b}h${-j}v${-a}Z`;
   const topPath=`M${x} ${y}h${w}l${dx} ${dy}h${-w}Z`;
   const lines=`<path d="M${x+w+j} ${y+a}l${dx} ${dy}" stroke="#fff0d0" stroke-width="1.4"/>
     <path d="M${x+w+j} ${y+b}l${dx} ${dy}" stroke="#583314" opacity=".6" stroke-width="1.3"/>`;
   return profile({x,y,w,h,dx,dy,c,endPath,sidePath,topPath,lines,name:'tongue-groove',attrs:'data-tongue-edge="right" data-groove-edge="left"'});
 }
 function rebatedBoard({x,y,w=95,h=24,dx=126,dy=-52,c}){
   const j=8;
   const endPath=`M${x+j} ${y}h${w-j}v${h/2}h${j}v${h/2}h${-w}v${-h/2}h${j}Z`;
   const sidePath=`M${x+w} ${y}v${h/2}h${j}v${h/2}l${dx} ${dy}v${-h/2}h${-j}v${-h/2}Z`;
   const topPath=`M${x+j} ${y}h${w-j}l${dx} ${dy}h${j-w}Z`;
   const lines=`<path d="M${x+w+j} ${y+h/2}l${dx} ${dy}" stroke="#fff2c9" stroke-width="1.3"/>`;
   return profile({x,y,w,h,dx,dy,c,endPath,sidePath,topPath,lines,name:'rebate'});
 }

 function texture(t){
  const id='pg-texture-'+(++serial),chip=t==='osb',particle=t==='spanplatte',dense=['faserplatte','hartfaserplatte'].includes(t),base=chip?'#c6a16d':particle?'#dbc6a6':dense?'#b89a76':t==='holzfaserdammmatte'?'#aa7950':t==='holzwolleplatte'?'#c6ae86':'#d99954';let face='',edge='';
  for(let i=0;i<(chip?40:particle?58:60);i++){
   const x=(i*17.37+i*i*.74)%40,y=(i*11.13+i*i*.11)%30,color=chip?['#a16a38','#eccd96','#c29256','#f4ddaf'][i%4]:i%2?'#9c7953':'#e5cfac';
   face+=chip?`<path d="M${x} ${y}l${8+i%11} ${-2+i%5}l-2 ${3+i%3}l-12 -1Z" transform="rotate(${i*37%110-55} ${x} ${y})" fill="${color}" opacity=".85"/>`:particle?`<circle cx="${x}" cy="${y}" r=".35" fill="${color}" opacity=".5"/>`:`<path d="M${x} ${y}l${dense?1.2:4} ${dense?.2:-1.5}" stroke="${color}" stroke-width="${dense?.25:.45}" opacity=".55"/>`;
  }
  for(let i=0;i<36;i++){const x=(i*7.7+i*i*.51)%26,y=(i*5.3+i*i*.14)%14;edge+=`<path d="M${x} ${y}l${particle?2+i%3:chip?3:1} ${i%2?.7:-.8}l-1 1Z" fill="${i%3?'#aa865a':'#ede0c8'}"/>`;}
  return {defs:`<defs><pattern id="${id}" width="40" height="30" patternUnits="userSpaceOnUse"><path d="M0 0h40v30H0Z" fill="${base}"/>${face}</pattern><pattern id="${id}-edge" width="26" height="14" patternUnits="userSpaceOnUse"><path d="M0 0h26v14H0Z" fill="${dense?'#ae8b67':base}"/>${dense?face:edge}</pattern></defs>`,fills:{top:`url(#${id})`,front:`url(#${id}-edge)`,side:`url(#${id}-edge)`}};
 }
 function crossedWall(c){
  let art=shadow(25,120,119,109,-18);const angles=[0,90,45,0,-45,90,0];
  for(let i=0;i<angles.length;i++){
   const x=25+i*2,y=116-i*14,w=119,h=4,dx=109,dy=-18,angle=angles[i];let grain='',front='';
   for(let j=-10;j<20;j++){
    const k=j/8,uv=angle===0?[k,0,k,1]:angle===90?[0,k,1,k]:angle===45?[k,0,k-1,1]:[k,0,k+1,1];
    grain+=`<path d="M${x+w*uv[0]+dx*uv[1]} ${y+dy*uv[1]}L${x+w*uv[2]+dx*uv[3]} ${y+dy*uv[3]}" stroke="${c[3]}" stroke-width=".7"/>`;
   }
   for(let j=1;j<8;j++)front+=angle===90?`<path d="M${x} ${y+2}h${w}" opacity=".3"/>`:`<path d="M${x+w*j/8} ${y}l${angle===0?0:3} ${h}"/>`;
   art+=`<g class="pv-wall-layer" data-grain-angle="${angle}">${prism({x,y,w,h,dx,dy,c,top:grain,front,cast:false,grain:false})}</g>`;
  }
  return art+'<g class="pv-through-dowels" data-dowel-axis="normal-to-layers" stroke="#987044" stroke-width="3" fill="#b88d59"><path d="M83 25v97M132 25v97"/><ellipse cx="83" cy="25" rx="3" ry="1.7"/><ellipse cx="132" cy="25" rx="3" ry="1.7"/></g>';
 }
 window.pvGeometry={prism,texture,profiledBoard,crossedWall,rebatedBoard,slopingBoard,shadow};
})();
