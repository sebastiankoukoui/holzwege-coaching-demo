/* Own explanatory product sections. Manufacturer media are explicitly mapped, never guessed. */
(()=>{
 'use strict';
 let mode='photo';try{mode=localStorage.getItem('holzwege.images.v1')||'photo';}catch{}
 if(!['photo','schema'].includes(mode))mode='photo';
 window.productMediaMode=()=>mode;
 window.setProductMediaMode=value=>{mode=value==='schema'?'schema':'photo';try{localStorage.setItem('holzwege.images.v1',mode);}catch{}};
 const mediaURL=value=>/^\/api\/producer-files\/media:[a-z0-9-]+$/.test(value||'')?value:'#';
 const names={bodenriemen:'Bodenriemen',bsh:'Brettschichtholz',balkenschichtholz:'Duo / Trio',stabschichtholz:'Stabschichtholz',furnierschichtholz:'Furnierschichtholz (LVL)',clt_bsp:'Brettsperrholz (CLT)',dreischichtplatte:'Dreischichtplatte',sperrholz:'Sperrholz',brettstapel_element:'Gedübelter Brettstapel',massivholz_wandelement:'Gedübeltes Wandelement',osb:'OSB',spanplatte:'Spanplatte',faserplatte:'MDF / HDF',hartfaserplatte:'Hartfaserplatte',holzfaserdammmatte:'Holzfaserdämmmatte',holzfaserdammplatte:'Holzfaserdämmplatte',holzwolleplatte:'Holzwolleplatte',einschicht_massivholzplatte:'Einschichtplatte',massivholzplatte_mehrschicht:'Massivholzplatte',dachlatte:'Dachlatten',konterlatte:'Latten',vollholz_konstruktionsholz:'Bauholz / Kantholz',kvh:'Konstruktionsvollholz',akustik_holzplatte:'Akustikbekleidung',betonschalungsplatte:'Betonschalungsplatte',schalungsbrett:'Schalungsbretter',terrassendiele:'Terrassendiele',fassadenbekleidung_holz:'Fassadenbretter',innenbekleidung_holz:'Innenbekleidung'};
 function typeOf(p,a){return p.visual_type_id||p.reviewed_type_ids?.[0]||(a||p.presentation)?.type_ids?.[0]||({beam:'vollholz_konstruktionsholz',laminated_beam:'bsh',batten:'dachlatte',panel:'dreischichtplatte',wood_panel:'spanplatte',cladding:'fassadenbekleidung_holz',board:'schalungsbrett'}[(a||p.presentation)?.kind])||'other';}
 function palette(p){const wood=(p.species||[]).join('/').toLowerCase();if(/eiche/.test(wood))return ['#ccaa76','#a67743','#d7ad74','#644325'];if(/buche/.test(wood))return ['#d5a78a','#b88266','#efd0ba','#88634b'];if(/lärche|douglasie/.test(wood))return ['#e8a96d','#c17c49','#f3ba81','#8c4c22'];if(/esche/.test(wood))return ['#ddcfaa','#beb087','#f2e7c9','#8b7c59'];return ['#f1ce96','#d5a56b','#f2ce96','#85552c'];}
 const {prism,texture,profiledBoard,crossedWall,rebatedBoard,slopingBoard,shadow}=window.pvGeometry;
 function section(p,a){
  const t=typeOf(p,a),c=palette(p);let art='',caption=names[t]||'Produktform offen';
  if(t==='other')return `<div class="pv-frame pv-unknown"><span>Produktform noch offen</span></div>`;
  if(t==='vollholz_konstruktionsholz'&&p.record_type==='product_family_with_options'&&!(p.width_mm&&(p.height_mm||p.thickness_mm))){
   for(let i=0;i<3;i++)art+=prism({x:23+i*38,y:101-i*13,w:36,h:23+i*9,dx:130,dy:-28,c});
   caption='Bauholz · Sortimentsbeispiel';
  }else if(['bsh','balkenschichtholz','stabschichtholz','furnierschichtholz','kvh','vollholz_konstruktionsholz'].includes(t)&&p.visual_profile!=='glulam_floor'){
   const bw=Number(p.width_mm||p.deck_width_mm),bh=Number(p.height_mm||p.thickness_mm),known=bw>0&&bh>0,scale=known?Math.min(.56,86/Math.max(bw,bh)):1;
   const w=known?bw*scale:t==='balkenschichtholz'?57:58,h=known?bh*scale:t==='balkenschichtholz'?82:70,dx=156,dy=-Math.min(51,116-h),x=known?(280-w-dx)/2:30,y=known?(150-h-dy)/2:126-h;
   let f='',s='',top='',cols=1,rows=1;
   if(t==='bsh'||t==='furnierschichtholz'){
    const n=t==='bsh'?6:22;rows=n;
    for(let i=0;i<n;i+=2){
      const yy=y+h*i/n;
      f+=`<path d="M${x} ${yy}h${w}v${h/n}h${-w}Z" fill="#965631" fill-opacity=".17" stroke="none"/>`;
      s+=`<path d="M${x+w} ${yy}l${dx} ${dy}v${h/n}l${-dx} ${-dy}Z" fill="#6e390d" fill-opacity=".14" stroke="none"/>`;
    }
    for(let i=1;i<n;i++){const yy=y+h*i/n;f+=`<path d="M${x} ${yy}h${w}"/>`;s+=`<path d="M${x+w} ${yy}l${dx} ${dy}"/>`;}
    caption=t==='bsh'?'BSH · Brettlamellen':'LVL · dünne Furnierlagen';
   }else if(t==='stabschichtholz'){
    cols=5;rows=5;
    for(let i=1;i<5;i++){f+=`<path d="M${x+w*i/5} ${y}v${h} M${x} ${y+h*i/5}h${w}"/>`;top+=`<path d="M${x+w*i/5} ${y}l${dx} ${dy}" stroke="${c[3]}" stroke-width=".8"/>`;s+=`<path d="M${x+w} ${y+h*i/5}l${dx} ${dy}"/>`;}
    for(let r=0;r<5;r++)for(let col=0;col<5;col++){
     const tint=(col*3+r*2)%7<3?'#fff2d7':'#7d411d';
     f+=`<path d="M${x+col*w/5} ${y+r*h/5}h${w/5}v${h/5}h${-w/5}Z" stroke="none" fill="${tint}" fill-opacity=".21"/>`;
    }
    caption='SSH · kleine Vollholzstäbe';
   }else if(t==='balkenschichtholz'){
    const n=p.lamella_count||(/trio/i.test(p.family||'')&&!/duo/i.test(p.family||'')?3:2);
    // One solid outline, with one shared glue line per joint. No gap or doubled edges.
    for(let i=1;i<n;i++){f+=`<path class="pv-glue-seam" d="M${x+w*i/n} ${y}v${h}" stroke-width="1.1"/>`;top+=`<path d="M${x+w*i/n} ${y}l${dx} ${dy}" stroke="${c[3]}" stroke-width="1.1"/>`;}
    cols=n;
    for(let i=1;i<n;i+=2){
     f+=`<path d="M${x+i*w/n} ${y}h${w/n}v${h}h${-w/n}Z" fill="#7d4217" fill-opacity=".13" stroke="none"/>`;
     top+=`<path d="M${x+i*w/n} ${y}h${w/n}l${dx} ${dy}h${-w/n}Z" fill="#7d4217" fill-opacity=".13"/>`;
    }
    caption=n===4?'Quattro · vier verbundene Hölzer':n===3?'Trio · drei verbundene Hölzer':'Duo · zwei verbundene Hölzer';
   }else if(t==='kvh'){
    const at=x+w+dx*.48;
    const start=y+dy*.48;
    s+=`<path d="M${at} ${start}l${Array(6).fill('-7 '+(h/12-7*dy/dx)+' 7 '+(h/12+7*dy/dx)).join(' ')}" stroke-width=".95"/>`;
   }
   art=`<g class="pv-timber" data-section-width="${known?bw:''}" data-section-height="${known?bh:''}" data-section-basis="${p.width_mm?'nominal':'source_deck_width'}" data-drawing-width="${w}" data-drawing-height="${h}">${prism({x,y,w,h,dx,dy,c,front:f,side:s,top,cols,rows})}</g>`;
   if(known)caption+=' · Querschnitt proportional zu Quellenmassen, Länge verkürzt'+(!p.width_mm?' · Breite in der Quelle als Deckbreite bezeichnet, Nennbreite nicht bestätigt':'');
  }else if(t==='massivholz_wandelement'){
   art=crossedWall(c);caption='Kreuzweise und diagonal gelegte Bretter · Holzdübel senkrecht durch die Lagen · Prinzip auseinandergezogen';
  }else if(t==='brettstapel_element'||p.visual_profile==='glulam_floor'){
   const wall=t==='massivholz_wandelement',x=wall?50:25,y=wall?39:84,w=wall?145:160,h=wall?85:30,dx=wall?43:78,dy=-25,n=wall?9:12;let f='',top='';
   for(let i=1;i<n;i++){f+=`<path d="M${x+w*i/n} ${y}v${h}"/>`;top+=`<path d="M${x+w*i/n} ${y}l${dx} ${dy}" stroke="${c[3]}" stroke-width=".8"/>`;}
   if(p.visual_profile!=='glulam_floor'){
    if(wall){for(let i=1;i<n;i+=2)f+=`<circle cx="${x+w*i/n+4}" cy="${y+h*.33}" r="3.3" fill="#a37e4b"/><circle cx="${x+w*i/n+4}" cy="${y+h*.72}" r="3.3" fill="#a37e4b"/>`;}
    else f+=`<path d="M${x-7} ${y+h/2}h${w+14}" stroke="#9e7242" stroke-width="4"/><ellipse cx="${x+w+7}" cy="${y+h/2}" rx="3" ry="4" fill="#bb9460"/>`;
   }
   art=prism({x,y,w,h,dx,dy,c,front:f,top,cols:n});caption=wall?'Vollholzwand · Holzdübel':p.visual_profile==='glulam_floor'?'Verleimtes Deckenelement':'Parallele Bretter · Holzdübel';
  }else if(['dachlatte','konterlatte'].includes(t)){
   const bw=Number(p.width_mm||p.deck_width_mm),bh=Number(p.height_mm||p.thickness_mm);
   if(bw>0&&bh>0){const scale=Math.min(.88,84/Math.max(bw,bh)),w=bw*scale,h=bh*scale,x=(124-w)/2,y=(201-h)/2;art=`<g data-section-width="${bw}" data-section-height="${bh}" data-section-basis="${p.width_mm?'nominal':'source_deck_width'}">${prism({x,y,w,h,dx:156,dy:-51,c})}</g>`;caption+=' · eigener Querschnitt, Länge verkürzt';}
   else for(let i=0;i<3;i++)art+=prism({x:24+i*34,y:90+i*8,w:25,h:21,dx:145,dy:-52,c});
  }else if(p.dimension_options?.thickness_mm?.kind==='taper_edge_values'){
   const edges=p.dimension_options.thickness_mm.values,lo=Math.min(...edges),hi=Math.max(...edges),bw=Number(p.width_mm||p.deck_width_mm)||120,s=Math.min(.6,86/bw),w=bw*s,x=30,bottom=126,yl=bottom-hi*s,yr=bottom-lo*s,dx=145,dy=-40;
   art=slopingBoard({x,y:yl,w,h:bottom-yl,dx,dy,c,rise:yr-yl});caption='Konisches Profil · zwei Kantenstärken '+lo+'/'+hi+' mm · Profilprinzip';
  }else if(['schalungsbrett','fassadenbekleidung_holz','innenbekleidung_holz','terrassendiele','bodenriemen'].includes(t)){
   const name=p.family||'';
   const rhomb=/rhomboid|rhombus/i.test(name);
   const tongue=/nut.*kamm|nut.*feder|sichtnut/i.test(name);
   const lap=/stülp/i.test(name),rebate=/wechselfalz/i.test(name);
   const strip=/deckleist|lamellenschalung|leistenschalung/i.test(name);
   for(let i=0;i<(strip?3:2);i++){
    const x=22+i*69,y=94+i*17,w=57,h=15,dx=112,dy=-57;
    if(rhomb)art+=slopingBoard({x,y,w,h,dx,dy,c,slant:9});
    else if(rebate)art+=rebatedBoard({x,y,w,h,dx,dy,c});
    else if(tongue)art+=profiledBoard({x:18+i*79,y:91+i*20,c,dx:100});
    else if(lap)art+=slopingBoard({x,y,w,h:19,dx,dy,c,rise:12,name:'lap'});
    else if(strip)art+=prism({x:21+i*39,y:80+i*12,w:29,h:19,dx:123,dy:-52,c});
    else art+=prism({x,y,w,h,dx,dy,c});
   }
   caption=t==='terrassendiele'?'Terrassendielen · Profil schematisch':rhomb?'Rhomboid · schräge Schmalseiten':rebate?'Wechselfalz · schematisch':tongue?'Bekleidung · Nut und Kamm, schematisch':lap?'Stülpschalung · Profilbeispiel':strip?'Leisten · Profilbeispiel':'Bretter · Profil nicht spezifiziert';
  }else{
   const x=23,y=87,w=107,h=t==='clt_bsp'?41:t==='hartfaserplatte'?5:t==='sperrholz'?16:t==='holzfaserdammmatte'?35:t==='dreischichtplatte'?21:24,dx=122,dy=-56;let f='',s='',top='',defs='',fills={};
   const cross=['clt_bsp','dreischichtplatte','sperrholz','massivholzplatte_mehrschicht','betonschalungsplatte'].includes(t);
   const n=t==='clt_bsp'?5:t==='sperrholz'?9:3;
   if(cross){for(let i=1;i<n;i++){f+=`<path d="M${x} ${y+h*i/n}h${w}"/>`;s+=`<path d="M${x+w} ${y+h*i/n}l${dx} ${dy}"/>`;}
    // Alternating transverse plies expose end grain on different faces.
    for(let i=0;i<n;i++){
      const yy=y+h*i/n;
      if(i%2){
        f+=`<path d="M${x} ${yy}h${w}v${h/n}h${-w}Z" fill="#8d4b1d" fill-opacity=".32" stroke="none"/>`;
        for(let j=1;j<7;j++)s+=`<path d="M${x+w+dx*j/7} ${yy+dy*j/7}v${h/n}"/>`;
      }else{
        for(let j=1;j<6;j++)f+=`<path d="M${x+w*j/6} ${yy}v${h/n}"/>`;
      }
    }
    for(let i=1;i<6;i++)top+=`<path d="M${x+w*i/6} ${y}l${dx} ${dy}" stroke="${c[3]}" opacity=".35"/>`;
   }
   if(['osb','spanplatte','faserplatte','hartfaserplatte','holzfaserdammplatte','holzfaserdammmatte','holzwolleplatte'].includes(t)){
    const tex=texture(t);defs=tex.defs;fills=tex.fills;
    caption={osb:'OSB · lange Holzspäne auf Fläche und Schnittkanten',spanplatte:'Spanplatte · feine Oberfläche, gröbere Späne im Kern',faserplatte:'MDF / HDF · homogene feine Faserstruktur',hartfaserplatte:'Hartfaser · dünne verdichtete Platte',holzfaserdammplatte:'Holzfaserdämmplatte · formstabil',holzfaserdammmatte:'Holzfaserdämmmatte · flexibel, faserig'}[t]||caption;
    if(t==='holzfaserdammmatte')for(let i=0;i<32;i++)f+=`<path d="M${x+3+i*2.8} ${y+h}l${i%2?2:-1} ${2+i%3}" stroke-width=".6"/>`;
   }
   if(t==='akustik_holzplatte'){
     for(let j=1;j<14;j++){
       top+=`<path d="M${x+w*j/14} ${y}l${dx} ${dy}" fill="none" stroke="#553217" stroke-width="3"/>`;
       f+=`<path d="M${x+w*j/14} ${y}v10" stroke="#603618" stroke-width="3"/>`;
     }
     caption='Akustikbekleidung · Beispiel mit Längsnuten';
   }
   art=defs+prism({x,y,w,h,dx,dy,c,front:f,side:s,top,fills,rows:cross?n:1,cols:cross?6:1});
   if(t==='holzfaserdammmatte'){
    art=defs+shadow(27,123,95,126,-52)+`<g data-material-form="flexible-mat" stroke="${c[3]}" stroke-width=".55"><path class="pv-top-face" d="M27 88Q69 78 122 88L248 36Q194 27 153 36Z" fill="${fills.top}"/><path class="pv-side-face" d="M122 88L248 36V71L122 123Z" fill="${fills.side}"/><path class="pv-end-face" d="M27 88Q69 78 122 88V123Q69 113 27 123Z" fill="${fills.front}"/>${f}</g>`;
   }
   if(t==='holzfaserdammplatte'&&p.edge_profiles?.length){
    const textured=[fills.top,fills.side,fills.front,c[3]];
    if(p.edge_profiles.includes('Nut und Kamm'))art=defs+profiledBoard({x,y,w,h,dx,dy,c:textured});
    else if(p.edge_profiles.includes('Stufenfalz'))art=defs+prism({x:18,y:78,w:95,h:17,dx:116,dy:-43,c, fills})+rebatedBoard({x:38,y:112,w:95,h:17,dx:116,dy:-43,c:textured});
    caption+=' · '+p.edge_profiles.join(' / ')+' · Profilprinzip, nicht massstäblich';
   }
  }
  return `<figure class="pv-frame pv-schema" data-visual-type="${esc(t)}"><svg viewBox="0 0 280 150" role="img" aria-label="${esc(caption)} · schematische eigene Darstellung">${art}</svg><figcaption>${esc(caption)} · Schema</figcaption></figure>`;
 }
 window.productShape=function(p,a,options={}){
  const schema=section(p,a);
  if((options.mode||mode)==='schema'||!p.media?.url)return schema;
  const m=p.media,label={family:'Produktbeispiel',technical_drawing:'Herstellerzeichnung'}[m.kind]||'Herstellerbild';
  const pictures=m.kind==='technical_drawing'?`<div class="pv-drawing-set">${[m,...m.alternatives||[]].map(im=>`<div><img src="${esc(mediaURL(im.url))}" alt="${esc(im.alt)}" loading="lazy"><span>${esc(im.label)}</span></div>`).join('')}</div>`:`<img src="${esc(mediaURL(m.url))}" alt="${esc(m.alt||p.family)} · ${esc(m.credit)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  return `<figure class="pv-frame pv-photo pv-media-${esc(m.kind)}" data-visual-type="${esc(typeOf(p,a))}">${pictures}<div class="pv-photo-fallback" hidden>${schema}</div><figcaption>${esc(label)} · ${esc(m.credit)}</figcaption></figure>`;
 };
 window.productCompactDimensions=function(p,type=''){
  const linear=['vollholz_konstruktionsholz','kvh','bsh','balkenschichtholz','stabschichtholz','furnierschichtholz','dachlatte','konterlatte'].includes(type);
  const format=v=>new Intl.NumberFormat('de-CH',{maximumFractionDigits:1}).format(v);
  const value=key=>{if(p[key]!=null)return format(p[key]);const o=p.dimension_options?.[key];if(!o)return null;if(o.kind==='range'||o.kind==='approximate_range')return format(o.min)+'–'+format(o.max);if(o.kind==='maximum')return '≤'+format(o.max);if(o.kind==='mixed_widths')return o.values.map(format).join('/')+' gemischt';if(o.kind==='taper_edge_values')return o.values.map(format).join('–');if(o.kind==='options')return o.values.length<=3?o.values.map(format).join('/'):'variabel';return null;};
  const width=value('width_mm'),deck=!width?value('deck_width_mm'):null,height=linear?(value('height_mm')||value('thickness_mm')):value('thickness_mm'),length=value('length_mm');
  const axes=(deck?'Deck-B':'B')+' × '+(linear?'H':'D')+' × L';
  if(!width&&!deck&&!height&&!length)return {value:'Masse auf Anfrage',label:'',open:true};
  const fields=[width||deck,height,length], short=[deck?'Deckbreite':'Breite',linear?'Höhe':'Dicke','Länge'];
  const known=fields.map((v,i)=>[v,short[i]]).filter(([v])=>v);
  if(known.length===1){
    const [v,field]=known[0];
    return {value:field+' '+v+(v==='variabel'?'':' mm'),label:field,open:false};
  }
  if(!length)return {value:fields.slice(0,2).join(' × ')+' mm',label:axes.slice(0,-4)+' · Länge offen',open:false};
  if(known.length<3)return {value:known.map(([v,field])=>field+' '+v+(v==='variabel'?'':' mm')).join(' · '),label:known.map(k=>k[1]).join(' · '),open:false};
  return {value:fields.join(' × ')+' mm',label:axes,open:false};
 };
 window.productProducerLogo=p=>p.producer_logo?.url?`<span class="pv-producer"><img class="pv-producer-logo ${p.producer_logo.id==='strattura-logo'?'pv-logo-dark':p.producer_logo.id==='dahinden-logo'?'pv-logo-ink':''}" src="${esc(mediaURL(p.producer_logo.url))}" alt="${esc(p.producer)}" title="${esc(p.producer)}" loading="lazy"><span class="pv-producer-fallback" hidden>${esc(p.producer)}</span></span>`:`<span class="pv-producer-name">${esc(p.producer)}</span>`;
 window.productOriginBadge=function(p,{compact=false}={}){
  const countries={CH:'Schweiz',AT:'Österreich',DE:'Deutschland',FR:'Frankreich',IT:'Italien',FI:'Finnland',SE:'Schweden',NO:'Norwegen',PL:'Polen',CZ:'Tschechien',RU:'Russland',CA:'Kanada',US:'USA',NZ:'Neuseeland',EU:'EU (Region)'};
  const conflict=p.origin_status==='Quellenkonflikt',ch=p.origin_region==='CH'&&!conflict,label=conflict?'Herkunftskonflikt':ch?'Schweizer Holz':p.origin_region?'Herkunft '+(countries[p.origin_region]||p.origin_region):p.origin_countries?.length?'Mögliche Herkunft: '+p.origin_countries.map(c=>countries[c]||c).join(' / '):'Herkunft offen';
  const explanation=conflict?'Quellen widersprechen sich. Herkunft vor Verwendung klären.':ch?'Schweizer Holz laut produktbezogener Anbieterangabe oder dokumentiertem Label-Geltungsbereich. Kein Nachweis für das einzelne Lieferlos.':p.origin_context||(p.origin_region?'Holzherkunft gemäss Angebotsangabe. Der Anbieterort kann in einem anderen Land liegen.':p.origin_countries?.length?'Je nach Ausführung oder Lieferung sind mehrere Länder möglich. Für das Lieferlos nachfragen.':'Für dieses Produkt ist die Rohholzherkunft nicht erfasst. Schweizer Firmensitz oder Produktion allein belegen sie nicht.');
  const flag=ch?'<svg class="pv-flag" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="4" fill="#da291c"/><path fill="#fff" d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7Z"/></svg>':`<span aria-hidden="true">${conflict?'!':p.origin_region?esc(p.origin_region):'?'}</span>`;
  return `<button type="button" class="pv-origin ${ch?'is-ch':''} ${conflict?'pc-conflict':''} ${compact?'pv-origin-compact':''}" aria-label="Holzherkunft: ${esc(label)}. ${esc(explanation)}" data-origin-label="${esc(label)}" data-origin-explanation="${esc(explanation)}">${flag}${compact?'':`<span>${esc(label)}</span>`}</button>`;
 };
 document.addEventListener('error',event=>{const im=event.target;if(im.matches?.('.pv-photo img')){const frame=im.closest('.pv-photo');frame.querySelectorAll('img').forEach(i=>i.hidden=true);if(frame.querySelector('.pv-drawing-set'))frame.querySelector('.pv-drawing-set').hidden=true;frame.classList.add('pv-photo-failed');frame.querySelector('.pv-photo-fallback').hidden=false;frame.querySelector(':scope>figcaption').textContent='Schema · Herstellerbild nicht verfügbar';}if(im.matches?.('.pv-producer-logo')){im.hidden=true;im.nextElementSibling.hidden=false;}},true);
})();
