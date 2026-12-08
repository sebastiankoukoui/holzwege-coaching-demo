/* Original, dimensionally coherent model in metres. No manufacturer geometry.
   Opaque solids and an explicitly open front make the section understandable. */
import * as THREE from './vendor/three/three.module.min.js';
import {OrbitControls} from './vendor/three/OrbitControls.js';

let active=null;
function install(host){
 if(active?.host===host)return;
 active?.dispose();
 const scene=new THREE.Scene();scene.background=new THREE.Color('#f5f5f7');
 const camera=new THREE.PerspectiveCamera(34,1,.1,120);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
 const canvas=renderer.domElement;canvas.tabIndex=0;
 canvas.setAttribute('aria-label','Räumliches Hausmodell. Mit Ziehen drehen; Bauteile auch über die beschrifteten Tasten wählen.');
 canvas.setAttribute('role','img');host.querySelector('.hs-model-loading')?.remove();host.append(canvas);
 const controls=new OrbitControls(camera,canvas);controls.enableDamping=false;
 controls.enablePan=false;controls.enableZoom=false;controls.minPolarAngle=.35;controls.maxPolarAngle=Math.PI/2.03;
 controls.target.set(0,2.5,0);
 const light=new THREE.DirectionalLight(0xfff6e7,3.5);light.position.set(-6,15,8);
 light.castShadow=true;light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:45});
 light.shadow.normalBias=.025;light.shadow.bias=-.0003;light.shadow.radius=3;scene.add(light);
 scene.add(new THREE.HemisphereLight(0xe8f2ff,0xb3a58a,2.5));
 const fill=new THREE.DirectionalLight(0xffffff,1.2);fill.position.set(8,5,-7);scene.add(fill);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#eeeae0',roughness:1}));
 floor.rotation.x=-Math.PI/2;floor.position.y=-.22;floor.receiveShadow=true;scene.add(floor);

 const parts=[],cutOnly=[],closedOnly=[];let mode='section',selected={};
 const materials={
  timber:new THREE.MeshStandardMaterial({color:'#c6a471',roughness:.72}),
  end:new THREE.MeshStandardMaterial({color:'#dec6a1',roughness:.88}),
  panel:new THREE.MeshStandardMaterial({color:'#dfccaa',roughness:.9}),
  cladding:new THREE.MeshStandardMaterial({color:'#a58c62',roughness:.86}),
  plaster:new THREE.MeshStandardMaterial({color:'#eeece3',roughness:.95}),
  concrete:new THREE.MeshStandardMaterial({color:'#b8bab1',roughness:.98}),
  roof:new THREE.MeshStandardMaterial({color:'#626d69',roughness:.88}),
  glass:new THREE.MeshStandardMaterial({color:'#8faeb4',metalness:.22,roughness:.24}),
  dark:new THREE.MeshStandardMaterial({color:'#65695f',roughness:.8}),
 };
 function mesh(geo,mat,part,layer=''){
  const m=new THREE.Mesh(geo,materials[mat].clone());m.castShadow=true;m.receiveShadow=true;
  m.userData={part,layer,base:m.material.color.clone()};scene.add(m);parts.push(m);return m;
 }
 function box(x,y,z,w,h,d,mat,part,layer=''){
  const m=mesh(new THREE.BoxGeometry(w,h,d),mat,part,layer);m.position.set(x,y,z);return m;
 }
 function beam(a,b,w,d,part='dach',layer='dach-tragwerk'){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
  const m=mesh(new THREE.BoxGeometry(w,delta.length(),d),'timber',part,layer);
  m.position.copy(start.add(end).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
 }
 function gable(z){
  const s=new THREE.Shape();s.moveTo(-4,5.8);s.lineTo(4,5.8);s.lineTo(0,8.25);s.closePath();
  const m=mesh(new THREE.ExtrudeGeometry(s,{depth:.2,bevelEnabled:false}),'plaster','aussenwand');m.position.z=z;return m;
 }
 // 8 × 7 m footprint, two 2.8 m storeys. Ground, floor and bearing lines agree.
 box(0,-.02,0,8.6,.30,7.6,'concrete','bodenplatte','bp-tragwerk');
 box(0,.16,0,8,.08,7,'panel','bodenplatte','bp-belag');
 // Rear wall, opaque with a genuine window opening built from four solids.
 box(0,2.95,-3.5,8,5.7,.24,'plaster','aussenwand','aw-tragwerk');gable(-3.6);
 // Left wall: sill, head and piers around two glazed openings.
 for(const [y,h] of [[.65,1.0],[2.43,.7],[3.5,.8],[5.55,.5]])box(-4,y,0,.24,h,7,'panel','aussenwand','aw-tragwerk');
 for(const z of [-3.45,-.7,3.45])box(-4,2.9,z,.24,5.6,z===-.7?1.4:.28,'panel','aussenwand','aw-tragwerk');
 // Right wall is fully present in the closed view, rear half in the section.
 box(4,2.95,-1.8,.24,5.7,3.4,'panel','aussenwand','aw-tragwerk');
 closedOnly.push(box(4,2.95,1.8,.24,5.7,3.4,'panel','aussenwand','aw-tragwerk'));
 for(const y of [1.65,4.55])for(const z of [-2.15,1.65]){
  const pane=box(-4.025,y,z,.10,1.08,1.72,'glass','fenster','fe-rahmen');
  for(const zz of [z-.91,z+.91])box(-4.10,y,zz,.16,1.30,.09,'timber','fenster','fe-rahmen');
  for(const yy of [y-.60,y+.60])box(-4.10,yy,z,.16,.1,1.9,'timber','fenster','fe-rahmen');
  box(-4.12,y,z,.15,1.15,.06,'timber','fenster','fe-rahmen');
 }
 // Facade boarding fixed to the left wall, stopped around the window openings.
 for(let z=-3.36;z<3.5;z+=.17){
  box(-4.18,.67,z,.10,.99,.15,'cladding','aussenwand','aw-schalung');
  box(-4.18,2.48,z,.10,.57,.15,'cladding','aussenwand','aw-schalung');
  box(-4.18,3.48,z,.10,.72,.15,'cladding','aussenwand','aw-schalung');
  box(-4.18,5.52,z,.10,.44,.15,'cladding','aussenwand','aw-schalung');
 }
 // Floor build-up with solid joists below a plate; front edge is a real cut.
 box(0,3.13,-.1,8,.15,6.8,'panel','geschossdecke','gd-unterlagsboden');
 for(let x=-3.7;x<=3.8;x+=.62)box(x,2.92,-.1,.12,.27,6.8,'timber','geschossdecke','gd-tragwerk');
 box(0,3.24,-.1,7.9,.06,6.7,'end','geschossdecke','gd-belag');
 // Posts and longitudinal beam support the floor across its width.
 for(const z of [-2.9,2.9])box(0,1.48,z,.22,2.6,.22,'timber','tragwerk','tw-stuetze');
 box(0,2.73,0,.22,.33,7,'timber','tragwerk','tw-traeger');
 // Ground floor partition with a real door opening.
 box(1.0,1.46,-2.5,.14,2.6,1.7,'plaster','innenwand','iw-beplankung');
 box(1.0,1.46,.15,.14,2.6,1.25,'plaster','innenwand','iw-beplankung');
 box(1.0,2.55,-1.08,.14,.42,1.2,'plaster','innenwand','iw-beplankung');
 box(.94,1.32,-1.05,.07,2.20,.88,'panel','tuer','tu-blatt');
 box(.875,1.27,-.72,.06,.08,.06,'dark','tuer','tu-zarge');
 // Upper partition is short; openings to the rear remain legible.
 box(1,4.55,-2.3,.14,2.4,2.1,'plaster','innenwand','iw-beplankung');
 // Roof: identical slopes, real overhang and ridge; front 45% is physically cut away.
 const pitch=Math.atan2(2.45,4),slope=Math.sqrt(4.5**2+(4.5*Math.tan(pitch))**2);
 function roofStrip(side,z,depth,closed=false){
  const x=side*2.25,y=8.25-2.25*Math.tan(pitch);
  const m=box(x,y,z,slope,.16,depth,'roof','dach','dach-schalung');m.rotation.z=-side*pitch;
  (closed?closedOnly:cutOnly).push(m);
  // Plywood/boarding is visible under a distinctly coloured roof covering.
  const underside=box(x,y-.14,z,slope,.07,depth,'panel','dach','dach-schalung');underside.rotation.z=-side*pitch;
  (closed?closedOnly:cutOnly).push(underside);
 }
 for(const side of [-1,1]){roofStrip(side,-1.65,4.1);roofStrip(side,2.30,3.80,true);}
 // Rafters: rear roof, plus front cut-edge. Purlins follow the full building length.
 for(const z of [-3.6,-2.8,-2.0,-1.2,-.4])for(const side of [-1,1])beam([0,8.10,z],[side*4.35,5.43,z],.14,.24);
 for(const x of [-3.8,0,3.8]){
  box(x,8.0-Math.abs(x)*Math.tan(pitch),-1.65,.18,.25,4.1,'timber','dach','dach-tragwerk');
  closedOnly.push(box(x,8.0-Math.abs(x)*Math.tan(pitch),2.3,.18,.25,3.8,'timber','dach','dach-tragwerk'));
 }
 // The front rafters belong to the cut-away part, toggled consistently.
 for(const z of [.5,1.3,2.1,2.9,3.7])for(const side of [-1,1])closedOnly.push(beam([0,8.1,z],[side*4.35,5.43,z],.14,.24));
 // Front wall only in the complete building view. Door opening stays solidly framed.
 for(const side of [-1,1])closedOnly.push(box(side*2.55,2.95,3.5,2.9,5.7,.24,'plaster','aussenwand','aw-tragwerk'));
 closedOnly.push(box(0,4.06,3.5,2.25,3.5,.24,'plaster','aussenwand','aw-tragwerk'),gable(3.4));
 for(const side of [-1,1])closedOnly.push(box(side*.825,1.25,3.5,.55,2.5,.24,'plaster','aussenwand','aw-tragwerk'));
 closedOnly.push(box(0,1.25,3.56,1.05,2.2,.12,'cladding','tuer','tu-blatt'));
 // Vordach lining and edge boards have their own selectable application.
 for(const side of [-1,1]){
  const b=beam([0,8.23,3.94],[side*4.52,5.46,3.94],.08,.24,'dach','dach-rand');closedOnly.push(b);
  box(side*4.22,5.51,-1.65,.58,.065,4.1,'panel','dach','dach-vordach');
  box(side*4.55,5.43,-1.65,.08,.25,4.1,'timber','dach','dach-rand');
  closedOnly.push(box(side*4.22,5.51,2.3,.58,.065,3.8,'panel','dach','dach-vordach'));
  closedOnly.push(box(side*4.55,5.43,2.3,.08,.25,3.8,'timber','dach','dach-rand'));
 }
 // Terrace as a separate exterior use, rather than an interior floor finish.
 for(let z=3.95;z<5.6;z+=.16)box(-1.5,.0,z,5,.10,.14,'cladding','terrasse','te-belag');
 for(const x of [-3.4,-1.5,.4])box(x,-.11,4.73,.09,.12,1.85,'timber','terrasse','te-uk');

 const buttons=[...host.parentElement.querySelectorAll('[data-hm-mode]')];
 function setMode(value){mode=value;closedOnly.forEach(m=>m.visible=value==='whole');cutOnly.forEach(m=>m.visible=true);buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hmMode===value)));if(selected.component)highlight(selected.component,selected.layer,selected.label);draw();}
 function reset(){camera.position.set(-14,11,18);controls.target.set(0,3.3,.1);controls.update();draw();}
 function draw(){renderer.render(scene,camera);}
 function choose(part,layer=''){
  host.dispatchEvent(new CustomEvent('house-part-select',{bubbles:true,detail:{component:part,layer}}));
 }
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
 canvas.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
 canvas.addEventListener('pointerup',e=>{
  if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>7)return;
  const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(parts.filter(m=>m.visible),false)[0]?.object;
  if(hit)choose(hit.userData.part,hit.userData.layer);
 });
 function resize(){const width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();}
 const observer=new ResizeObserver(resize);observer.observe(host);
 controls.addEventListener('change',draw);
 host.parentElement.querySelector('[data-hm-reset]')?.addEventListener('click',reset);
 buttons.forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.hmMode)));
 canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const angle=e.key==='ArrowLeft' ? 0.18 : -0.18;const d=camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),angle);camera.position.copy(controls.target).add(d);controls.update();draw();}if(e.key==='Home'){e.preventDefault();reset();}});
 const selection=document.createElement('p');selection.className='hm-selection';selection.setAttribute('aria-hidden','true');host.append(selection);
 function highlight(component,layer,label,contexts=null){
  selected={component,layer,label,contexts};let visible=false;
  for(const m of parts){
   const on=contexts?contexts.some(c=>m.userData.part===c.component_id&&(!c.layer_id||m.userData.layer===c.layer_id)):m.userData.part===component&&(!layer||m.userData.layer===layer);
   m.material.color.copy(m.userData.base);if(on)m.material.color.lerp(new THREE.Color('#79976e'),.55);
   m.material.emissive.set(on?'#28412a':'#000000');m.material.emissiveIntensity=on?.12:0;
   if(on&&!m.userData.outline){const line=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry,25),new THREE.LineBasicMaterial({color:'#2f5940'}));line.raycast=()=>{};m.add(line);m.userData.outline=line;}
   if(m.userData.outline)m.userData.outline.visible=on;
   if(on&&m.visible)visible=true;
  }
  selection.textContent=contexts&&!contexts.length?'':'✓ '+(label||component)+(visible?'':' · Funktion im Modell nicht einzeln dargestellt');draw();
 }

 function dispose(){observer.disconnect();controls.dispose();scene.traverse(o=>{o.geometry?.dispose();if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});renderer.dispose();canvas.remove();selection.remove();}
 active={host,highlight,dispose};host.dataset.ready='true';setMode('section');reset();resize();
 host.dispatchEvent(new CustomEvent('house-model-ready',{bubbles:true}));
}
window.holzwegeHouseModel={install,highlight:(component,layer,label,contexts)=>active?.highlight(component,layer,label,contexts)};
document.dispatchEvent(new Event('house-model-module-ready'));
