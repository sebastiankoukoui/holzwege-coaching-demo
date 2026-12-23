/* Original sectional study in metres. The front and one roof bay are cut away.
   All surfaces are opaque, including the reflected sky in the glazing. */
import * as THREE from './vendor/three/three.module.min.js';
import {OrbitControls} from './vendor/three/OrbitControls.js';

let active=null;

// The three small textures are generated locally. Identical grain and joints on each
// visit keep the model deterministic and let the two catalogue editions run offline.
function texture(width,height,paint){
 const canvas=document.createElement('canvas');
 canvas.width=width;
 canvas.height=height;
 paint(canvas.getContext('2d'),width,height);
 const map=new THREE.CanvasTexture(canvas);
 map.colorSpace=THREE.SRGBColorSpace;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;
 map.anisotropy=4;
 return map;
}

function timberTexture(boards){
 return texture(512,512,(ctx,w,h)=>{
  ctx.fillStyle='#fff9ee';
  ctx.fillRect(0,0,w,h);
  let seed=712;
  function random(){
   seed=(seed*16807)%2147483647;
   return seed/2147483647;
  }
  for(let i=0;i<270;i++){
   const y=random()*h, wave=random()*4;
   ctx.lineWidth=.5+random()*1.6;
   ctx.strokeStyle='rgba(114,62,26,'+(.06+random()*.15)+')';
   ctx.beginPath();
   ctx.moveTo(0,y);
   ctx.bezierCurveTo(w*.34,y+wave,w*.66,y-wave,w,y);
   ctx.stroke();
  }
  if(!boards)return;
  for(let i=0;i<8;i++){
   const y=i*h/8;
   ctx.fillStyle='rgba(116,64,25,'+random()*.11+')';
   ctx.fillRect(0,y,w,h/8);
   ctx.fillStyle='#c9b398';
   ctx.fillRect(0,y,w,1.5);
   ctx.fillRect(((i*173)%w),y,.9,h/8);
  }
 });
}

function glassTexture(){
 return texture(128,256,(ctx,w,h)=>{
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#6489a0');
  sky.addColorStop(.65,'#b9d2d9');
  sky.addColorStop(.68,'#9fb8c1');
  sky.addColorStop(1,'#59717b');
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle='rgba(249,253,255,.18)';
  ctx.beginPath();
  ctx.moveTo(0,110);
  ctx.lineTo(w,27);
  ctx.lineTo(w,70);
  ctx.lineTo(0,153);
  ctx.fill();
 });
}

// Static pieces sharing a material and a selectable layer are drawn in one call.
// Preserve face normals and UVs so raycasting and the cut edges use the same solids.
function joinGeometry(group){
 const positions=[],normals=[],uvs=[],colours=[],indices=[];
 for(const piece of group){
  const {position,normal,uv}=piece.geometry.attributes;
  const offset=positions.length/3;
  for(let i=0;i<position.count;i++){
   positions.push(position.getX(i),position.getY(i),position.getZ(i));
   normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
   uvs.push(uv.getX(i),uv.getY(i));
   colours.push(piece.shade,piece.shade,piece.shade);
  }
  const index=piece.geometry.index;
  for(let i=0;i<(index?.count??position.count);i++)indices.push(offset+(index?index.getX(i):i));
  piece.geometry.dispose();
 }
 const geo=new THREE.BufferGeometry();
 geo.setIndex(indices);
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
 return geo;
}

function buildHouse(scene){
 const timber=timberTexture(false), floorboards=timberTexture(true);
 const palette={
  timber:{color:'#cf995c',map:timber},
  end:{color:'#e1b784',map:timber},
  panel:{color:'#e3c296',map:timber},
  boards:{color:'#ecd0a8',map:floorboards},
  cladding:{color:'#ca975e',map:timber},
  deck:{color:'#b98453',map:timber},
  plaster:{color:'#f1ede3'},
  concrete:{color:'#b6b8bb'},
  roof:{color:'#414e59',roughness:.68},
  seam:{color:'#5b6b75',roughness:.58},
  glass:{color:'#ffffff',map:glassTexture(),roughness:.31,metalness:.14},
  dark:{color:'#353f44',roughness:.58},
 };
 const batches=new Map();
 function add(geometry,mat,part,layer,shade=1){
  const key=[mat,part,layer].join('/');
  if(!batches.has(key))batches.set(key,{part,layer,mat,group:[]});
  batches.get(key).group.push({geometry,shade});
 }
 function box(x,y,z,w,h,d,mat,part,layer,rotation=0,shade=1){
  const geo=new THREE.BoxGeometry(w,h,d);
  if(palette[mat].map===timber){
   // Local component length determines the grain direction on each face.
   const {uv,position}=geo.attributes;
   const size=[w,h,d];
   for(let i=0;i<uv.count;i++){
    const normalAxis=Math.floor(i/8);
    let along=normalAxis===0?2:0;
    let across=normalAxis===1?2:1;
    if(size[along]<size[across])[along,across]=[across,along];
    const u=position.getComponent(i,along)/3.5;
    const v=position.getComponent(i,across)/.85;
    uv.setXY(i,u+z*.14,v+x*.27);
   }
  }else if(mat==='boards'){
   const uv=geo.attributes.uv;
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2.25,uv.getY(i)*4.25);
  }
  geo.rotateZ(rotation);
  geo.translate(x,y,z);
  add(geo,mat,part,layer,shade);
 }
 const wall='aussenwand', structural='aw-tragwerk';
 const panel=(x,y,z,w,h,d)=>box(x,y,z,w,h,d,'plaster',wall,structural);
 // Ground floor and the suspended terrace have separate supporting layers.
 box(0,-.04,0,8.57,.26,7.60,'concrete','bodenplatte','bp-tragwerk');
 box(0,.11,0,8.16,.04,7.25,'dark','bodenplatte','bp-daemmung');
 box(0,.16,0,8,.06,7.08,'concrete','bodenplatte','bp-unterlagsboden');
 box(0,.21,0,8,.04,7,'boards','bodenplatte','bp-belag');
 for(let i=0;i<11;i++)box(-1.4,.05,3.915+.16*i,5,.062,.145,'deck','terrasse','te-belag',0,.89+.106*Math.sin(i*43));
 for(const x of [-3.66,-2.55,-1.44,-.33,.78])box(x,-.055,4.715,.11,.15,1.76,'timber','terrasse','te-uk');

 // Window bays are true holes. The jambs, sill and dark seals meet the cladding.
 const centres=[1.75,4.62], sill=0.72;
 function windowBay(x,y,z,side){
  function detail(out,vertical,across,depth,height,width,mat,layer='fe-rahmen'){
   const axis=side?[x-out,y+vertical,z+across,depth,height,width]:
                   [x+across,y+vertical,z-out,width,height,depth];
   box(...axis,mat,'fenster',layer);
  }
  detail(0,0,0,.058,1.30,1.79,'glass');
  for(const pos of [-.91,.91])detail(.04,0,pos,.32,1.44,.10,'timber','fe-futter');
  for(const pos of [-.67,.67])detail(.04,pos,0,.32,.10,1.74,'timber','fe-futter');
  for(const pos of [-.85,.85])detail(.044,0,pos,.13,1.245,.05,'dark');
  for(const pos of [-.60,.60])detail(.044,pos,0,.13,.05,1.66,'dark');
  detail(.04,0,0,.16,1.20,.076,'dark');
  detail(.09,-.72,0,.36,.049,2,'seam','fe-futter');
 }
 const bands=[[.21,centres[0]-sill],[centres[0]+sill,centres[1]-sill],[centres[1]+sill,5.74]];
 for(const [bottom,top] of bands){
  panel(-4,(bottom+top)/2,0,.24,top-bottom,7.04);
  panel(0,(bottom+top)/2,-3.52,7.76,top-bottom,.24);
 }
 for(const y of centres){
  for(const [z,width] of [[-3.12,.8],[0,1.6],[3.12,.8]])panel(-4,y,z,.24,sill*2,width);
  for(const [x,width] of [[-3.42,.92],[0,2.08],[3.42,.92]])panel(x,y,-3.52,width,sill*2,.24);
  for(const z of [-1.76,1.76])windowBay(-4,y,z,true);
  for(const x of [-2,2])windowBay(x,y,-3.52,false);
 }
 panel(4,2.975,-1.81,.24,5.53,3.62);
 const gable=new THREE.Shape();
 gable.moveTo(-4.12,5.74);
 gable.lineTo(4.12,5.74);
 gable.lineTo(0,8.26);
 gable.closePath();
 add(new THREE.ExtrudeGeometry(gable,{depth:.24,bevelEnabled:false}).translate(0,0,-3.64),'plaster',wall,structural);

 function board(x,z,width,overWindow,side,height=5.74){
  const segments=overWindow?bands:[[.21,height]];
  const tone=.87+.14*Math.cos(46*z+29*x);
  for(const [lo,hi] of segments){
   const sizes=side?[.061,hi-lo,width-.016]:[width-.016,hi-lo,.061];
   box(x,(lo+hi)/2,z,...sizes,'cladding',wall,'aw-schalung',0,tone);
  }
 }
 for(let i=0;i<44;i++){
  const z=(i-21.5)*.16;
  board(-4.155,z,.16,Math.abs(Math.abs(z)-1.76)<.96,true);
 }
 for(let i=0;i<50;i++){
  const x=(i-24.5)*.16;
  const high=8.18-Math.abs(x)*.6125;
  const inOpening=Math.abs(Math.abs(x)-2)<.96;
  board(x,-3.675,.16,inOpening,false,high);
  if(inOpening)box(x,(5.74+high)/2,-3.675,.148,high-5.74,.061,'cladding',wall,'aw-schalung',0,.88+.105*Math.cos(29*x));
 }
 for(let i=0;i<23;i++)board(4.155,-3.63+(i+.5)*.158,.158,false,true);
 for(const side of [-1,1]){
  box(side*4.077,2.99,-3.625,.157,5.57,.175,'cladding',wall,'aw-schalung');
 }
 box(-4.012,5.757,2.04,.337,.066,3.02,'end',wall,structural);
 for(const y of [.26,3.055,5.665]){
  box(-4.195,y,0,.05,.052,7.065,'dark',wall,'aw-lattung');
  box(0,y,-3.716,8.29,.052,.05,'dark',wall,'aw-lattung');
  box(4.195,y,-1.818,.05,.052,3.635,'dark',wall,'aw-lattung');
 }
 for(const [x,z] of [[-4,3.517],[4,.005]])box(x,2.975,z,.274,5.54,.061,'end',wall,structural);

 // Joists on two bearing lines, a visible strip of screed and a boarded floor.
 for(let i=0;i<13;i++)box((i-6)*.61,2.903,-.03,.128,.27,6.97,'timber','geschossdecke','gd-tragwerk');
 box(0,3.08,-.025,7.85,.084,6.95,'panel','geschossdecke','gd-unterlagsboden');
 box(0,3.139,-.025,7.85,.034,6.95,'dark','geschossdecke','gd-trittschall');
 box(0,3.187,-.025,7.85,.062,6.95,'boards','geschossdecke','gd-belag');
 for(const x of [-.67,3.7]){
  box(x,1.33,2.96,.235,2.2,.235,'timber','tragwerk','tw-stuetze');
  box(x,.29,2.96,.265,.13,.265,'dark','tragwerk','tw-stuetze');
 }
 box(0,2.593,2.96,7.91,.35,.25,'timber','tragwerk','tw-traeger');

 // Both interior partitions face into the open cut, leaving the door faces visible.
 function room(level,x,z,top){
  const height=top-level;
  const partition=(dx,dy,w,h)=>box(x+dx,level+dy,z,w,h,.15,'plaster','innenwand','iw-beplankung');
  partition(-.815,height/2,.59,height);
  const right=3.88-x;
  partition((right+.52)/2,height/2,right-.52,height);
  partition(0,(height+2.14)/2,1.04,height-2.14);
  box(x-1.04,(top+level)/2,(z-3.47)/2,.14,height,z+3.33,'plaster','innenwand','iw-beplankung');
  box(x-1.087,(top+level)/2,z+.077,.064,height,.034,'end','innenwand','iw-staender');
  for(const side of [-1,1])box(x+.493*side,level+1.066,z,.074,2.132,.206,'timber','tuer','tu-zarge');
  box(x,level+2.128,z,1.06,.088,.206,'timber','tuer','tu-zarge');
  box(x,level+1.044,z+.021,.925,2.088,.066,'panel','tuer','tu-blatt');
  box(x+.322,level+1.012,z+.102,.194,.045,.096,'dark','tuer','tu-blatt');
 }
 room(.23,2.02,.76,2.768);
 room(3.218,1.97,-.92,5.785);

 // Standing seams, eaves and roof structure follow the same pitch.
 const pitch=Math.atan2(2.45,4);
 const length=4.55/Math.cos(pitch);
 const roofDepth=4.54, roofZ=-1.68;
 for(const side of [-1,1]){
  function slope(y,z,w,h,d,mat,layer){
   box(side*w*Math.cos(pitch)/2,y-w*Math.sin(pitch)/2,z,w,h,d,mat,'dach',layer,-side*pitch);
  }
  slope(8.445,roofZ,length,.095,roofDepth,'roof','dach-schalung');
  slope(8.346,roofZ,length,.067,roofDepth,'panel','dach-unterdach');
  for(let i=0;i<=8;i++)slope(8.514,roofZ-roofDepth/2+.035+i*(roofDepth-.07)/8,length,.034,.036,'seam','dach-schalung');
  for(let i=0;i<6;i++)slope(8.153,-3.76+i*.824,length,.245,.147,'timber','dach-tragwerk');
  slope(8.202,roofZ+roofDepth/2-.056,length,.194,.103,'end','dach-rand');
  box(side*4.495,5.526,roofZ,.118,.255,roofDepth,'timber','dach','dach-rand');
  box(side*4.521,5.615,roofZ,.162,.126,roofDepth+.04,'dark','dach','dach-rand');
  box(side*4.326,5.428,roofZ,.464,.06,roofDepth,'panel','dach','dach-vordach');
  box(side*3.886,5.551,roofZ,.16,.24,roofDepth,'timber','dach','dach-tragwerk');
 }
 box(0,8.496,roofZ,.17,.117,roofDepth+.044,'seam','dach','dach-rand');
 box(0,7.89,roofZ,.203,.256,roofDepth,'timber','dach','dach-tragwerk');

 const parts=[];
 for(const {part,layer,mat,group} of batches.values()){
  const options={roughness:.82,vertexColors:true,...palette[mat]};
  const mesh=new THREE.Mesh(joinGeometry(group),new THREE.MeshStandardMaterial(options));
  mesh.userData={part,layer,base:mesh.material.color.clone()};
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  scene.add(mesh);
  parts.push(mesh);
 }
 return parts;
}

function setUpLighting(scene,renderer){
 scene.background=new THREE.Color('#f5f5f7');
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 renderer.shadowMap.needsUpdate=true;
 const sun=new THREE.DirectionalLight('#fff5ea',2.24);
 sun.position.set(-9,14,4);
 sun.castShadow=true;
 sun.shadow.mapSize.set(1536,1536);
 Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:32});
 sun.shadow.normalBias=.018;
 sun.shadow.bias=-.00015;
 scene.add(sun);
 scene.add(new THREE.HemisphereLight('#f5f9ff','#c3af9c',1.62));
 const fill=new THREE.DirectionalLight('#fffaf1',.87);
 fill.position.set(3,7,9);
 scene.add(fill);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(46,46),new THREE.ShadowMaterial({color:'#364551',opacity:.061}));
 floor.rotation.x=-Math.PI/2;
 floor.position.y=-.18;
 floor.receiveShadow=true;
 scene.add(floor);
 // A soft contact shadow seats the slab without introducing a visible horizon.
 const contact=texture(256,256,ctx=>{
  ctx.filter='blur(9px)';
  ctx.fillStyle='rgba(39,33,26,.31)';
  ctx.fillRect(48,49,160,149);
  ctx.fillRect(55,194,94,29);
 });
 const shade=new THREE.Mesh(new THREE.PlaneGeometry(13.9,13.6),new THREE.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}));
 shade.position.y=-.175;
 shade.rotation.x=-Math.PI/2;
 scene.add(shade);
}

function install(host){
 if(active?.host===host)return;
 active?.dispose();
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(34,1,.1,120);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','Räumliches Hausmodell. Mit Ziehen drehen, mit einem Klick ein Bauteil wählen. Mit Pos1 zur Ausgangsansicht.');
 canvas.setAttribute('role','img');
 host.querySelector('.hs-model-loading')?.remove();
 host.append(canvas);
 setUpLighting(scene,renderer);
 const parts=buildHouse(scene);
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;
 controls.enableZoom=false;
 controls.minPolarAngle=.35;
 controls.maxPolarAngle=Math.PI/2.03;
 function reset(){
  camera.position.set(-13.48,10.66,18.39);
  controls.target.set(0,2.69,.13);
  controls.update();
 }
 function draw(){
  renderer.render(scene,camera);
 }
 function resize(){
  const width=host.clientWidth,height=host.clientHeight;
  if(!width||!height)return;
  renderer.setSize(width,height,false);
  camera.aspect=width/height;
  camera.zoom=Math.min(1,camera.aspect/1.04);
  camera.updateProjectionMatrix();
  draw();
 }
 reset();
 resize();
 const observer=new ResizeObserver(resize);
 observer.observe(host);
 controls.addEventListener('change',draw);
 canvas.addEventListener('keydown',e=>{
  if(e.key==='Home'){
   e.preventDefault();
   reset();
  }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();
   const angle=e.key==='ArrowLeft' ? .18 : -.18;
   const d=camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),angle);
   camera.position.copy(controls.target).add(d);
   controls.update();
  }
 });
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 let down=null;
 canvas.addEventListener('pointerdown',event=>down=[event.clientX,event.clientY]);
 canvas.addEventListener('pointercancel',()=>down=null);
 canvas.addEventListener('pointerup',event=>{
  const start=down;
  down=null;
  if(!start||Math.hypot(event.clientX-start[0],event.clientY-start[1])>7)return;
  const rect=canvas.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(parts,false)[0]?.object;
  if(!hit)return;
  const detail={component:hit.userData.part,layer:hit.userData.layer};
  host.dispatchEvent(new CustomEvent('house-part-select',{bubbles:true,detail}));
 });
 const selection=document.createElement('p');
 selection.className='hm-selection';
 selection.setAttribute('aria-hidden','true');
 host.append(selection);
 const accent=new THREE.Color('#328564');
 function highlight(component,layer,label,contexts=null){
  const selected=contexts??[{component_id:component,layer_id:layer}];
  let visible=false;
  for(const mesh of parts){
   const info=mesh.userData;
   const match=selected.some(c=>c.component_id===info.part&&(!c.layer_id||c.layer_id===info.layer));
   mesh.material.color.copy(info.base);
   if(match)mesh.material.color.lerp(accent,.86);
   mesh.material.emissive.set(match?'#0f3928':'#000000');
   visible ||= match;
  }
  selection.textContent=selected.length?'✓ '+(label||component)+(visible?'':' · Funktion im Modell nicht einzeln dargestellt'):'';
  draw();
 }
 function dispose(){
  observer.disconnect();
  controls.dispose();
  const textures=new Set();
  scene.traverse(o=>{
   o.geometry?.dispose();
   if(o.material?.map)textures.add(o.material.map);
   o.material?.dispose();
   o.shadow?.dispose();
  });
  for(const map of textures)map.dispose();
  renderer.dispose();
  canvas.remove();
  selection.remove();
 }
 active={host,highlight,dispose};
 host.dataset.ready='true';
 host.dispatchEvent(new CustomEvent('house-model-ready',{bubbles:true}));
}
window.holzwegeHouseModel={install,highlight:(component,layer,label,contexts)=>active?.highlight(component,layer,label,contexts)};
document.dispatchEvent(new Event('house-model-module-ready'));
