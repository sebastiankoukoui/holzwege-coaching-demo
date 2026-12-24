/* Local SVG map. Draw coordinates in the Swiss projection, controls in screen pixels. */
'use strict';
const hwGeo = (() => {
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  let active, remembered;

  function sites(locations) {
    const byLocation = new Map();
    for (const provider of locations) {
      for (const s of provider.sites?.length ? provider.sites : [provider.site]) {
        if (!s?.lat || !s?.lon) continue;
        const [x,y] = hwMapPoint(Number(s.lat), Number(s.lon));
        if (![x,y].every(Number.isFinite)) continue;
        const key = x.toFixed(3)+'/'+y.toFixed(3);
        if (!byLocation.has(key)) byLocation.set(key, {x,y,sites:[],providers:[],names:[]});
        const group = byLocation.get(key);
        if (group.names.includes(provider.producer)) continue;
        group.names.push(provider.producer);
        group.sites.push(s);
        group.providers.push(provider);
      }
    }
    return [...byLocation.values()];
  }

  function place(g) {
    if (!g) return '';
    const towns = [...new Set(g.sites.map(s=>[s.locality,s.canton].filter(Boolean).join(' · ')).filter(Boolean))];
    return towns.join(' / ') || g.names.join(' / ');
  }
  const paths = {
    in: 'M5 12h14M12 5v14', out: 'M5 12h14',
    home: 'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5'
  };
  const tool=(key,label)=>'<button type="button" data-geo="'+key+'" aria-label="'+label+'" title="'+label+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg></button>';

  function release(clear=true) {
    active?.destroy();
    active=null;
    if(clear) remembered=null;
  }
  function mount(host, groups, {results=false, project=false, point=null, site=null, scope=null, missing=0}={}) {
    release(false);
    if (!mapData) {host.textContent='Kantonsgrenzen konnten nicht geladen werden.';return;}
    // Follow the same great-circle distances as the provider filter, then project to LV95.
    const center = scope?.mode === 'radius' && scope.center?.lat != null && scope.center?.lon != null
      ? {...scope.center,lat:Number(scope.center.lat),lon:Number(scope.center.lon)} : null;
    const kmRadius = Number(scope?.radius_km);
    const showRadius = center && [center.lat,center.lon,kmRadius].every(Number.isFinite) && kmRadius > 0;
    let ring = '';
    if (showRadius) {
      site = center;
      point = hwMapPoint(center.lat,center.lon);
      const rad = Math.PI / 180, lat = center.lat * rad, arc = kmRadius / 6371.0088;
      const edge = Array.from({length:180}, (_,i)=>{
        const az = 2 * i * rad;
        const y = Math.asin(Math.sin(lat)*Math.cos(arc) + Math.cos(lat)*Math.sin(arc)*Math.cos(az));
        const dx = Math.atan2(Math.sin(az)*Math.sin(arc)*Math.cos(lat), Math.cos(arc)-Math.sin(lat)*Math.sin(y));
        return hwMapPoint(y/rad,center.lon+dx/rad).map(n=>n.toFixed(3)).join(' ');
      });
      ring = '<path class="geo-radius" d="M'+edge.join('L')+'Z" vector-effect="non-scaling-stroke" fill="#2979b8" fill-opacity=".08" stroke="#246697" stroke-dasharray="6 4" stroke-width="1.8" pointer-events="none"/>';
    }
    const layer = (results ? 'results' : project ? 'project' : 'providers') +
      (showRadius ? '/'+center.lat+'/'+center.lon+'/'+kmRadius : '');
    const extras = new Set();
    const hasNew = g=>g.names.some(n=>extras.has(n));
    const path=c=>c.rings.map(r=>'M'+r.map(([x,y])=>((x-2480000)/620).toFixed(2)+','+((1300000-y)/620).toFixed(2)).join('L')+'Z').join('');
    const cantons=mapData.cantons.map(c=>'<path class="hw-map-canton" data-region="'+esc(c.properties.ak)+'" d="'+path(c)+'"/>').join('');
    const lines=point && project ? groups.map(g=>'<path class="hw-map-connection" d="M'+point.join(' ')+'L'+g.x+' '+g.y+'"/>').join('') : '';
    function pin(g,i) {
      const value = results ? g.providers.reduce((sum,p)=>sum+p.count,0) : g.names.length;
      const text = results || value>1 ? String(value) : '';
      const label = place(g)+' · '+g.providers.map(p=>p.producer+(results?' ('+p.count+')':'')).join(', ')+(hasNew(g)?' · Prüfung offen':'');
      const data = results ? 'data-hp-map-cluster="'+i+'"' : g.names.length>1 ? 'data-hw-map-cluster="'+i+'"' : 'data-hw-map-producer="'+esc(g.names[0])+'"';
      const cls = (results?'hp-result-marker':'hw-map-marker')+(hasNew(g)?' is-new-site':'');
      return '<g role="button" tabindex="0" class="geo-pin '+cls+'" '+data+' aria-label="'+esc(label)+'" data-geo-id="'+i+'"><circle r="'+(text.length>3?19:text?15:10)+'"/><text class="hw-cluster-count" x="0" y="0">'+text+'</text></g>';
    }
    const projectPoint=point?'<g class="hw-map-site" pointer-events="none"><circle r="11"/><path d="M-5 0h10M0 -5v10"/><title>'+esc((showRadius?'Suchmittelpunkt ':'Projektstandort ')+(site.label||''))+'</title></g>':'';
    host.classList.add('geo-frame');
    host.innerHTML='<div class="geo-stage"><svg class="geo-surface" tabindex="0" role="group" aria-label="Schweiz. Mit Plus, Minus und Pfeiltasten zoomen und verschieben."><g class="geo-land">'+cantons+ring+lines+'</g><g class="geo-leaders">'+groups.map(()=>'<line/>').join('')+'</g><g class="geo-labels" pointer-events="none"></g><g class="geo-pins">'+groups.map(pin).join('')+'</g>'+projectPoint+'</svg>'+
      '<div class="geo-controls">'+tool('in','Vergrössern')+tool('out','Verkleinern')+tool('home','Ganze Schweiz anzeigen')+'</div>'+
      '<div class="geo-tip" hidden></div><div class="geo-scale" aria-hidden="true"></div></div>'+
      '<div class="geo-legend"><span class="geo-dot">'+(results?'Produkte am Anbieterort':'Anbieterort')+'</span>'+(groups.some(hasNew)?'<span class="geo-dot extra">Prüfung offen</span>':'')+
      (showRadius?'<span class="geo-radius-key" style="color:#205b86">⊕ '+esc(site.label||'Suchmittelpunkt')+' · '+kmRadius+' km Luftlinie</span>':point?'<span>⊕ Projektstandort</span>':'')+'<span>'+(missing?missing+' ohne Ort · ':'')+'Orts- oder PLZ-Punkte</span></div>';
    const stage=host.querySelector('.geo-stage'), svg=stage.querySelector('.geo-surface');
    const land=svg.querySelector('.geo-land'), pins=[...svg.querySelectorAll('.geo-pin')], leaders=[...svg.querySelectorAll('line')];
    const tip=host.querySelector('.geo-tip'), scale=host.querySelector('.geo-scale');
    const max=18, min=1, home={x:290,y:186,z:1,layer};
    let view = {...(remembered?.layer===layer ? remembered : home)}, base=1, width=0, height=0;
    let frame=0, pressed=new Map(), moved=false, ignoreClick=false;
    function projectXY([x,y]){return [width/2+(x-view.x)*base*view.z,height/2+(y-view.y)*base*view.z];}
    function draw() {
      frame=0;
      width=stage.clientWidth; height=stage.clientHeight;
      if(!width||!height) return;
      base=Math.min((width-44)/580,(height-56)/370);
      const k=base*view.z;
      for(const [key,extent,span] of [['x',580,width],['y',372,height]]) {
        const pad=Math.min(extent/2, (span/2-36)/k);
        view[key]=clamp(view[key],pad,extent-pad);
      }
      remembered={...view};
      host.dataset.zoom=view.z.toFixed(2);
      const [tx,ty]=projectXY([0,0]);
      land.setAttribute('transform','translate('+tx+' '+ty+') scale('+k+')');
      const taken=point?[[...projectXY(point),14]]:[], positions=[];
      const middle = showRadius ? projectXY(point) : null;
      const keepInside = middle && kmRadius*k/.62 > 54;
      const limit = kmRadius*k/.62;
      // Reserve the map controls, particularly on small screens.
      const farRight=width-(width<480?23:33);
      for(const y of [32,66,101,124])taken.push([farRight,y,23]);
      const compact=width<500&&view.z<1.8;
      svg.classList.toggle('geo-dense',compact);
      // Keep neighbouring markers clickable. Leader lines point back to their actual locations.
      groups.forEach((g,i)=>{
        const el=pins[i], leader=leaders[i];
        const [x,y]=projectXY([g.x,g.y]);
        const count=el.querySelector('text').textContent.length;
        const r=(count===0?10:count===4?19:15)-(compact?3:0)+1;
        el.querySelector('circle').setAttribute('r',r-1);
        const visible=el.style.display!=='none'&&x>-r&&x<width+r&&y>-r&&y<height+r;
        el.style.visibility=visible?'visible':'hidden';
        leader.style.visibility='hidden';
        if(!visible) return;
        let a=x,b=y;
        for(let j=0;j<460;j++){
          const beyond = keepInside && j<140 && Math.hypot(a-middle[0],b-middle[1])>limit && j>0;
          if(!beyond && !taken.some(([u,v,s])=>(u-a)**2+(v-b)**2<(s+r+1)**2))break;
          const radius=5.4*Math.sqrt(j+1),angle=(j+1)*2.39996+i*.72;
          a=clamp(x+Math.cos(angle)*radius,r+1,width-r-1);
          b=clamp(y+Math.sin(angle)*radius,r+1,height-r-1);
        }
        positions[i]=[a,b,r];taken.push(positions[i]);
        el.setAttribute('transform','translate('+a+' '+b+')');
        if(Math.hypot(x-a,y-b)>r+1){
          for(const [key,val] of Object.entries({x1:x,y1:y,x2:a,y2:b}))leader.setAttribute(key,val);
          leader.style.visibility='visible';
        }
      });
      const labels=[];
      const busy=taken.slice();
      const selected=results?hp.mapPoint:null;
      const labelOrder=groups.map((g,i)=>i).sort((i,j)=>(j===selected)-(i===selected));
      for(const i of labelOrder){
        const group=groups[i],pin=pins[i],title=group.sites[0]?.locality;
        if(!title || !positions[i] || (view.z<1.75&&selected!==i)||labels.some(l=>l.title===title))continue;
        const [a,b,r]=positions[i], half=3.2*title.length+7, h=10;
        if(2*half>width-22)continue;
        const lx=clamp(a,half+5,width-half-5);
        for(const ly of [b+r+h+3,b-r-h-3]){
          if(ly<14||ly>height-14||lx+half>width-60&&ly<147||ly>height-38&&lx-half<130)continue;
          if(busy.some(([x,y,s])=>Math.abs(x-lx)<s+half&&Math.abs(y-ly)<s+h))continue;
          if(labels.some(({x,y,w})=>Math.abs(x-lx)<w+half+4&&Math.abs(y-ly)<2*h+2))continue;
          labels.push({x:lx,y:ly,w:half,title,chosen:i===selected});break;
        }
      }
      svg.querySelector('.geo-labels').innerHTML=labels.map(({x,y,w,title,chosen})=>
        '<g transform="translate('+x+' '+y+')" class="'+(chosen?'chosen':'')+'"><rect x="'+(-w)+'" y="-10" height="20" width="'+(2*w)+'" rx="6"/><text y="0">'+esc(title)+'</text></g>').join('');
      if(point)svg.querySelector('.hw-map-site').setAttribute('transform','translate('+projectXY(point).join(' ')+')');
      const km=[100,50,25,10,5,2,1].find(n=>n*k/.62<=Math.min(105,width*.2))||1;
      scale.style.width=(km*k/.62)+'px';
      scale.textContent=km+' km';
      stage.querySelector('[data-geo=in]').disabled=view.z>=max;
      stage.querySelector('[data-geo=out]').disabled=view.z<=min;
      stage.querySelector('[data-geo=home]').disabled=view.z===1;
    }
    function schedule() {tip.hidden=true;if(!frame)frame=requestAnimationFrame(draw);}
    function zoom(factor,px=width/2,py=height/2) {
      const z=clamp(view.z*factor,min,max), diff=(1/view.z-1/z)/base;
      view.x+=(px-width/2)*diff;view.y+=(py-height/2)*diff;view.z=z;schedule();
    }
    function homeView() {view={...home};schedule();}
    function focus(g) {
      if(!g)return;
      view={x:g.x,y:g.y,z:Math.max(2.8,view.z),layer};schedule();
    }
    function local(e){const box=svg.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];}
    function pointerStats() {
      const [a,b]=[...pressed.values()];
      return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(b[0]-a[0],b[1]-a[1])]:[...a,0];
    }
    stage.querySelector('.geo-controls').addEventListener('click',e=>{
      const key=e.target.closest('button')?.dataset.geo;
      if(key==='home')homeView();else if(key)zoom(key==='in'?1.5:1/1.5);
    });
    svg.addEventListener('wheel',e=>{
      if(!e.deltaY || e.metaKey)return;
      e.preventDefault();
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
      zoom(Math.exp(-clamp(dy,-200,200)*.0026),...local(e));
    },{passive:false});
    svg.addEventListener('dblclick',e=>{if(!e.target.closest('.geo-pin'))zoom(1.8,...local(e));});
    svg.addEventListener('keydown',e=>{
      const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      if(d){view.x+=d[0]*60/(base*view.z);view.y+=d[1]*60/(base*view.z);schedule();}
      else if(['+','='].includes(e.key))zoom(1.5);
      else if(e.key==='-')zoom(1/1.5);
      else if(e.key==='Home'||e.key==='0')homeView();
      else return;
      e.preventDefault();
    });
    let start;
    svg.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      ignoreClick=false;
      const pos=local(e);
      if(!pressed.size){moved=false;start=pos;}
      pressed.set(e.pointerId,pos);
      // Capture on the original element so that taps still select markers.
      e.target.setPointerCapture(e.pointerId);
      if(pressed.size>1)moved=true;
    });
    svg.addEventListener('pointermove',e=>{
      if(!pressed.has(e.pointerId))return;
      const pos=local(e);
      if(!moved && Math.hypot(pos[0]-start[0],pos[1]-start[1])<4)return;
      moved=true;svg.classList.add('is-dragging');
      const [x,y,d]=pointerStats();
      pressed.set(e.pointerId,pos);
      const [nx,ny,nd]=pointerStats();
      if(d>2&&nd>2)zoom(nd/d,x,y);
      view.x-=(nx-x)/(base*view.z);
      view.y-=(ny-y)/(base*view.z);
      schedule();
    });
    function finish(e){
      if(!pressed.delete(e.pointerId))return;
      if(!pressed.size){svg.classList.remove('is-dragging');ignoreClick=moved;}
    }
    for(const key of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(key,finish);
    svg.addEventListener('click',e=>{
      if(ignoreClick&&e.detail){ignoreClick=false;e.stopPropagation();e.preventDefault();return;}
      const pin=e.target.closest('.geo-pin');
      if(!pin)return;
      const g=groups[Number(pin.dataset.geoId)];
      if(!results||hp.mapPoint!==Number(pin.dataset.geoId))focus(g);
    },true);
    function show(e){
      const pin=e.target.closest('.geo-pin');
      if(!pin||pressed.size||e.pointerType==='touch')return;
      const g=groups[Number(pin.dataset.geoId)];
      tip.innerHTML='<strong>'+esc(place(g))+'</strong><span>'+esc(g.names.join(' · '))+'</span>'+(hasNew(g)?'<small>Prüfung offen</small>':'');
      tip.hidden=false;
      const rect=pin.getBoundingClientRect(), bounds=stage.getBoundingClientRect();
      const above=rect.top-bounds.top-tip.offsetHeight-9;
      tip.style.left=clamp(rect.x-bounds.x+rect.width/2-tip.offsetWidth/2,6,width-tip.offsetWidth-6)+'px';
      tip.style.top=(above>5?above:rect.bottom-bounds.top+8)+'px';
    }
    for(const evt of ['focusin','pointerover'])svg.addEventListener(evt,show);
    for(const evt of ['focusout','pointerout'])svg.addEventListener(evt,()=>{tip.hidden=true;});
    const observer=new ResizeObserver(schedule);observer.observe(stage);
    active={homeView,focus,stage,draw,destroy(){observer.disconnect();cancelAnimationFrame(frame);}};
    draw();
    if(groups.length===1 && !project && !showRadius)focus(groups[0]);
    else if(groups.length>1 && pins.every(pin=>pin.style.visibility==='hidden'))homeView();
  }
  return {mount,sites,place,release,home:()=>active?.homeView(),focus:g=>active?.focus(g),redraw:()=>active?.draw()};
})();
