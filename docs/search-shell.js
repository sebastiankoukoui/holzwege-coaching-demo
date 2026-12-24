/* Product-led navigation. Existing project data and validation remain authoritative. */
'use strict';
const hw={page:'planen',ticket:0,regionOpen:false,projectTab:'selection',mapMode:'results',mapProducer:'',locations:[],selectedProducers:new Set()};
window.hw=hw;
try{const saved=localStorage.getItem('holzwege.vorhaben.tab');if(['selection','material','report'].includes(saved))hw.projectTab=saved;}catch{}
const hwIcon=(name)=>({pin:'<path d="M18 9c0 5-6 11-6 11S6 14 6 9a6 6 0 1 1 12 0Z"/><circle cx="12" cy="9" r="2"/>',maker:'<path d="M4 20V9l7 4V9l9 4v7ZM6 9V4h3v7M8 17h1m4 0h1m3 0h1"/>',filter:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>'}[name]||'');
const hwSVG=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${hwIcon(name)}</svg>`;
function hwCount(){return pagesSavedCount();}
function hwCountFullProject(){const ids=new Set(v2.positions.flatMap(p=>[...(p.producer_product_ids||[]),...(p.selected_products||[])]));project.saved.forEach(id=>ids.add(id));return ids.size;}
function hwUpdateCount(){const el=$('#saved-count');if(el)el.textContent=hwCount();}
async function hwSetup(){v2Tax=v2Tax||await api('/api/product-taxonomy');await mpLoadComponents();v2Types=v2Tax.groups.flatMap(g=>g.types.map(t=>({...t,group_id:g.id,group_label:g.label})));}
function hwPageFromHash(){const hash=location.hash.slice(1);return ({sortimente:'produkte',region:'karte',daten:'informationen'})[hash]||(['planen','produkte','karte','vorhaben','informationen','hilfe'].includes(hash)?hash:'planen');}
async function hwRenderPage(){
 const nextPage=hwPageFromHash(),pageChanged=nextPage!==hw.page;
 if(pageChanged){document.querySelector('#workspace video')?.pause();hwCloseMenus();hwGeo.release();hp.mapTicket++;hp.mapDetail=null;}
 if(hw.regionOpen&&!pageChanged){hwShowRegion();return;}
 const workspace=$('#workspace');workspace.inert=true;workspace.setAttribute('aria-busy','true');
 const ticket=++hw.ticket;hw.page=nextPage;route=nextPage;v2Ticket++;
 if(pageChanged&&(nextPage==='produkte'||nextPage==='planen'))hp.resultView='list';
 document.body.dataset.page=nextPage;
 $$('.site-header [data-nav]').forEach(a=>{const selected=a.dataset.nav===hw.page;a.classList.toggle('active',selected);if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});hwUpdateCount();
 try{
  await hwSetup();if(ticket!==hw.ticket)return;
  if(hw.page==='planen'){
   v2Entry='building';$('#workspace').innerHTML='<div class="hw-house-heading"><h1>Produkte am Haus entdecken</h1><a class="hw-direct-search" href="#produkte">Direkt suchen</a></div><div id="v2-building-entry"></div>';
   await hausschnittLaden();if(ticket!==hw.ticket)return;await hausschnittInstall();
  }else if(hw.page==='produkte'){
   $('#workspace').innerHTML='<section id="house-products" class="hp-library hw-catalog" aria-labelledby="hp-title"></section>';hpRender();
  }else if(hw.page==='hilfe')hwTutorial(workspace);
  else if(hw.page==='vorhaben')await hwRenderProject();
  else if(hw.page==='karte')await hwRenderMap(ticket);
  else if(hw.page==='gebaeude'){v2Entry='building';$('#workspace').innerHTML='<header class="hw-project-heading"><h1>Gebäudebedarf schätzen</h1><a href="#vorhaben">Zum Vorhaben ↗</a></header><div id="v2-building-entry">'+v2BuildingEntry()+'</div>';v2InstallBuildingExtras();document.querySelector('.building-estimate-more').open=true;const density=document.getElementById('building-density');density?.closest('.field')?.insertAdjacentHTML('beforebegin',buildingSelect('building-moisture','Einbau-/Feuchteumfeld',{unknown:'Noch offen',heated_interior:'Beheizter Innenraum',unheated_protected:'Unbeheizt, geschützt',exposed:'Witterung ausgesetzt'},buildingInput.moisture_context||'unknown'));await renderBuildingEstimate();}
  else if(hw.page==='quellen')renderProducerCatalog();
  else if(hw.page==='entdecken')renderDiscover();
  else $('#workspace').innerHTML=`<section class="hw-information"><h1>Über die Daten</h1><p>Die Suche zeigt 896 Angebote von 29 Anbietern. Die Schweizer Holzherkunft ist für den Artikel oder das Sortiment ausgewiesen. Varianten und Sammelartikel sind mitgezählt. Stand 23. Dezember 2026.</p><p>Holzherkunft, Anbieterstandort, technische Eignung und Lieferlos sind eigenständige Angaben. Ein fehlender Eintrag bedeutet nicht, dass es kein entsprechendes Angebot gibt.</p><a class="hw-link-button" href="#produkte">Produkte suchen</a><p>Die Produktkarten zeigen eigene Querschnittsschemata. Die Originalquellen findest du in den Produktdetails. Die Merkliste bleibt in diesem Browser gespeichert. Die Ortssuche verwendet zuerst lokale Daten. Für andere Orte wird die Suchanfrage an swisstopo übermittelt.</p><p>Kantonsgrenzen © swisstopo · <a href="vendor/three/LICENSE.txt">Three.js</a></p></section>`;
  if(ticket!==hw.ticket)return;hwUpgrade();if(hw.regionOpen)hwShowRegion();
 }catch(error){if(ticket===hw.ticket)$('#workspace').innerHTML=empty('Ansicht konnte nicht geladen werden.',error.message);}
 finally{if(ticket===hw.ticket){workspace.inert=false;workspace.removeAttribute('aria-busy');}}
}
window.hwRenderPage=hwRenderPage;
function hwRegionShortLabel(){
 const scope=v2.region_scope;
 if(!hpAreaApplied()||!scope)return 'Gebiet';
 if(scope.mode==='radius')return scope.radius_km+' km · '+scope.center.label;
 if(scope.mode==='cantons'&&!scope.preset_id&&scope.canton_codes.length>1)return scope.canton_codes.length<=3?scope.canton_codes.join(' · '):scope.canton_codes.length+' Kantone';
 return v2RegionLabel(scope);
}
function hwShowRegion(trigger=null){
 let panel=$('#hw-region-sheet');
 if(!panel){
  panel=document.createElement('div');
  panel.id='hw-region-sheet';panel.className='hw-region-dropdown hp-dropdown';
  panel.setAttribute('popover','auto');panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','hw-region-title');
  panel.addEventListener('beforetoggle',event=>{
   if(event.newState!=='closed')return;
   hw.regionOpen=false;
   hw.regionTrigger?.setAttribute('aria-expanded','false');
   v2RegionDraft=null;
   for(const request of Object.values(v2RegionSearchRequests))request.abort();
  });
  new ResizeObserver(()=>{if(panel.matches(':popover-open'))hpPlaceDropdown(panel,hw.regionTrigger);}).observe(panel);
  document.body.append(panel);
 }
 const siteOnly=hw.page==='vorhaben'||(hw.page==='karte'&&hw.mapMode==='project');
 if(!hw.regionOpen){
  hw.regionTrigger=trigger;
  hw.regionTrigger?.setAttribute('aria-expanded','true');
  hw.regionOpen=true;
  hw.regionExpanded=siteOnly;
  const saved=v2.region_scope;
  const scope=hpAreaApplied()&&['preset','cantons','radius'].includes(saved?.mode)?saved:{mode:'country',country_code:'CH'};
  const site=v2.project_site||(saved?.mode==='reference_site'?saved.center:null);
  v2RegionDraft=structuredClone({scope,site,siteOnly});
 }
 const {scope,site}=v2RegionDraft;
 const {controls,location}=v2RegionFields(scope,site);
 panel.innerHTML=`<header><strong id="hw-region-title">${siteOnly?'Projektstandort':'Anbieterstandorte'}</strong>
  <button type="button" data-hw-close-region aria-label="Schliessen"><svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></header>
  ${siteOnly?'':`<select id="hw-region-mode" aria-label="Gebiet wählen" data-search-choice data-region-input="mode">${v2RegionModes.map(([id,label])=>`<option value="${id}" ${id===v2RegionMode(scope)?'selected':''}>${label}</option>`).join('')}</select>
  <div class="hw-region-options">${controls}</div>
  <button type="button" class="hw-region-expand" data-hw-region-expand aria-controls="hw-region-site" aria-expanded="${hw.regionExpanded}"><span>Projektstandort <small>${esc(site?.label||'optional')}</small></span><span class="hp-chevron" aria-hidden="true"></span></button>`}
  <div id="hw-region-site" class="hw-region-advanced" ${hw.regionExpanded?'':'hidden'}>${location}</div>
  <footer><button type="button" data-hw-close-region>Abbrechen</button><button type="button" data-hw-apply-region>Übernehmen</button></footer>`;
 panel.querySelectorAll('select').forEach(select=>{select.setAttribute('data-search-choice','');hwUpgradeSearchSelect(select);});
 if(!panel.matches(':popover-open'))panel.showPopover();
 hpPlaceDropdown(panel,hw.regionTrigger);
}
function hwApplyRegion(){
 if(!v2RegionDraft)return;
 const {scope,site,siteOnly}=v2RegionDraft;
 if(!siteOnly&&scope.mode==='radius'){
  const km=$('#v2-region-radius-km');
  if(!km.reportValidity())return;
  scope.radius_km=Number(km.value);
  if(!scope.center||$('#v2-region-search-center').value.trim()){
   v2RegionRenderSearch('center','Bitte einen Ort suchen und aus der Liste wählen.');
   $('#v2-region-search-center').focus();return;
  }
 }
 if(!siteOnly&&scope.mode==='cantons'&&!scope.preset_id&&!scope.canton_codes.length){
  $('#hw-canton-hint').textContent='Bitte mindestens einen Kanton wählen.';
  $('[data-region-input="canton"]').focus();return;
 }
 if(hw.regionExpanded&&$('#v2-region-search-site').value.trim()){
  v2RegionRenderSearch('site','Bitte einen Ort aus der Liste wählen oder das Suchfeld leeren.');
  $('#v2-region-search-site').focus();return;
 }
 if(!siteOnly){
  hp.projectMapBrowse=false;
  hp.areaActive=scope.mode!=='country';
  v2.region_scope=scope;
  v2.canton=scope.mode==='cantons'&&scope.canton_codes?.length===1?scope.canton_codes[0]:'';
  hp.page=1;
 }
 v2.project_site=site;
 v2Persist();
 $('#hw-region-sheet').hidePopover();
 if($('#hp-grid')&&!siteOnly){hwUpdateArea();hpLoad();}
 else hwRenderPage();
}

function hwLegacyCards(){return data.products.filter(p=>project.saved.includes(p.id)).map(p=>`<article class="hw-position-card"><h2>${esc(p.name)}</h2><p>${esc(p.company)} · Frühere Quellenablage</p><button type="button" data-v2="assign-source" data-id="${esc(p.id)}">Position zuordnen ↗</button><button type="button" data-action="save" data-id="${esc(p.id)}">Entfernen</button></article>`).join('');}
async function hwRenderProject(){return pagesRenderSaved();}
async function hwRenderFullProject(){
 try{localStorage.setItem('holzwege.vorhaben.tab',hw.projectTab);}catch{}
 v2Entry='material';if(!v2.positions.some(p=>p.id===v2Active))v2Active=v2.positions[0]?.id||'';
 $('#workspace').innerHTML=`<header class="hw-project-heading"><h1>Mein Vorhaben</h1><div class="hw-project-actions">${v2Button('export-project','Speichern')}${v2Button('import-project','Öffnen')}<input id="v2-file" type="file" accept="application/json,.json" hidden><button type="button" data-hw-region>${hwSVG('pin')}${esc(v2.project_site?.label||'Projektstandort wählen')}</button></div></header><div class="hw-project-name">${v2Field('v2-name','Vorhaben',v2.name,'text','maxlength="160" placeholder="Mein Holzbauprojekt"')}${v2Field('v2-deadline','Benötigt bis',v2.deadline,'text','maxlength="80" placeholder="optional"')}</div><nav class="hw-project-tabs" aria-label="Vorhabenbereich">${[['selection','Merkliste'],['material','Material prüfen'],['report','Bericht']].map(([id,name])=>`<button type="button" data-hw-project-tab="${id}" aria-pressed="${hw.projectTab===id}">${name}${id==='selection'?` <span>${hwCount()}</span>`:''}</button>`).join('')}</nav><div id="hw-project-content"></div>`;
 const content=$('#hw-project-content');
 if(hw.projectTab==='selection'){
  content.innerHTML=`<div class="hw-project-tools"><span>${v2.positions.length} Materialpositionen</span><a href="#produkte">Produkte hinzufügen +</a><button type="button" data-hw-project-tab="material">Eigenen Bedarf erfassen +</button></div><div id="hw-saved-products" class="hp-grid"></div>`;
  if(!v2.positions.length){$('#hw-saved-products').innerHTML=project.saved.length?hwLegacyCards():'<div class="hw-empty"><h2>Deine Produktauswahl</h2><p>Mit dem Plus an einem Produkt ergänzt du deine Merkliste. Masse und Mengen kannst du anschliessend prüfen.</p><a href="#produkte">Produkte entdecken ↗</a></div>';return;}
  const analysis=v2Analysis||await v2Analyse();if(!content.isConnected||!analysis)return;
  const rows=analysis.positions.flatMap(r=>(r.producer_catalog?.selected||[]).map(x=>({...x,position:r.position})));
  $('#hw-saved-products').innerHTML=rows.map(r=>{const p=r.product;return `<article class="hp-card hw-saved-card"><button type="button" class="hp-card-open" data-hw-inspect="${esc(r.position.id)}">${productShape(p)}<span class="hp-card-copy"><span class="eyebrow">${productProducerLogo(p)}</span><strong>${esc(hpProductName(p))}</strong></span></button><div class="hp-card-meta"><p>${esc(productCompactDimensions(p,r.position.type_id).value)}</p><button type="button" class="hw-text-button" data-hw-inspect="${esc(r.position.id)}">Masse & Menge prüfen ↗</button></div></article>`;}).join('')+hwLegacyCards()+analysis.positions.filter(r=>!r.producer_catalog?.selected?.length).map(r=>`<article class="hw-position-card"><h2>${esc(r.position.title)}</h2><p>${esc(v2Amount(r.position))}</p><button type="button" data-hw-inspect="${esc(r.position.id)}">Position prüfen ↗</button></article>`).join('');
 }else{
  if(!v2.positions.length){content.innerHTML=`<div class="hw-empty"><h2>${hw.projectTab==='report'?'Noch keine Positionen im Bericht':'Welches Material möchtest du prüfen?'}</h2><p>Erfasse Produktart, Masse und Menge oder übernimm Produkte aus der Suche.</p>${v2Button('add','+ Materialposition','','button')} <a href="#produkte">Produkte suchen ↗</a></div>`;return;}
  content.innerHTML=`<div class="v2-workspace"><aside class="v2-positions"><div class="v2-list-heading"><h2>Materialpositionen</h2><span>${v2.positions.length}</span></div><div id="position-list">${v2.positions.map(p=>`<article class="position-row ${p.id===v2Active?'active':''}"><button class="v2-position-select" data-v2="activate" data-id="${esc(p.id)}"><strong>${esc(p.title)}</strong><span>${esc(v2Amount(p))}</span></button><div class="v2-row-actions">${v2Button('edit-position','Bearbeiten',`data-id="${esc(p.id)}"`,'text-button')}${v2Button('delete-position','Entfernen',`data-id="${esc(p.id)}"`,'text-button')}</div></article>`).join('')}</div>${v2Button('add','+ Materialposition','','button')}</aside><section class="v2-results"><nav class="v2-output-tabs" aria-label="Materialprüfung">${[['overview','Produkte'],['compare','Technik'],['providers','Anbieter'],['environment','Umwelt'],['report','Bericht']].map(([id,label])=>`<button type="button" data-v2="output" data-output="${id}" aria-selected="${v2Output===id}">${label}</button>`).join('')}</nav><div id="v2-output"></div></section></div>`;
  if(hw.projectTab==='report')v2Output='report';await renderV2Output();
 }
}
// Approximate Swiss projection, suitable for the municipality-level source coordinates.
function hwMapPoint(lat,lon){const a=(lat*3600-169028.66)/10000,b=(lon*3600-26782.5)/10000;const e=2600072.37+211455.93*b-10938.51*b*a-.36*b*a*a-44.54*b*b*b,n=1200147.07+308807.95*a+3745.25*b*b+76.63*a*a-194.56*b*b*a+119.79*a*a*a;return [(e-2480000)/620,(1300000-n)/620];}
async function hwRenderMap(ticket){
 if(hw.mapMode==='results'){
  $('#workspace').innerHTML=`<header class="hw-map-heading"><h1>Produkte auf der Karte</h1><div class="hp-origin"><button type="button" data-hw-map-mode="results" aria-pressed="true">Suchergebnisse</button><button type="button" data-hw-map-mode="all" aria-pressed="false">Alle Anbieter</button></div></header><section id="house-products" class="hp-library" aria-labelledby="hp-title"></section>`;hp.resultView='map';hpRender();return;
 }
 $('#workspace').innerHTML=`<header class="hw-map-heading"><h1>Produkte auf der Karte</h1><div class="hp-origin"><button type="button" data-hw-map-mode="all" aria-pressed="${hw.mapMode==='all'}">Alle Anbieter</button></div><button type="button" class="hw-region-trigger" data-hw-region>${hwSVG('pin')}${esc(hw.mapMode==='project'?v2.project_site?.label||'Projektstandort wählen':hwRegionShortLabel())}</button></header><div class="hw-map-layout"><div id="hw-map" class="hw-map"></div><aside id="hw-map-list"></aside></div><div id="hw-map-products" hidden></div>`;
 document.querySelector('.hw-map-heading .hp-origin').insertAdjacentHTML('afterbegin','<button type="button" data-hw-map-mode="results" aria-pressed="false">Suchergebnisse</button>');
 const response=await api('/api/producer-map?'+new URLSearchParams({area:hw.mapMode==='all'&&hp.areaActive?JSON.stringify(v2.region_scope):''}));if(ticket!==hw.ticket)return;hw.locations=response.locations||[];hw.selectedProducers=new Set();
 const selectedCounts=new Map();if(hw.mapMode==='project'&&v2.positions.length){const analysis=v2Analysis||await v2Analyse();if(ticket!==hw.ticket)return;for(const r of analysis?.positions||[])for(const name of [...(r.producer_catalog?.selected||[]).map(x=>x.product.producer),...(r.selected||[]).map(x=>x.company)]){hw.selectedProducers.add(name);selectedCounts.set(name,(selectedCounts.get(name)||0)+1);}}
 const locations=hw.locations.filter(x=>hw.mapMode!=='project'||hw.selectedProducers.has(x.producer)).map(x=>hw.mapMode==='project'?{...x,count:selectedCounts.get(x.producer)}:x);if(hw.mapMode==='project')for(const name of hw.selectedProducers)if(!locations.some(x=>x.producer===name))locations.push({producer:name,count:selectedCounts.get(name),site:null});
 const site=v2.project_site,point=site?hwMapPoint(site.lat,site.lon):null;
 hw.mapClusters=hwGeo.sites(locations);
 hwGeo.mount($('#hw-map'),hw.mapClusters,{project:hw.mapMode==='project',point,site,scope:hw.mapMode==='all'&&hp.areaActive?v2.region_scope:null});
 const mapped=locations.filter(l=>(l.sites||[l.site]).some(s=>s?.lat&&s?.lon)),siteCount=locations.reduce((n,l)=>n+(l.sites||[l.site]).filter(s=>s?.lat&&s?.lon).length,0);
 $('#hw-map-list').innerHTML=`<p class="hw-map-count">${mapped.length} Anbieter · ${siteCount} Standorte${hp.areaActive&&hw.mapMode==='all'?' · '+esc(v2RegionLabel(v2.region_scope)):''}</p><label class="hw-map-search"><span class="hs-sr-only">Anbieter oder Ort suchen</span><input id="hw-map-query" type="search" placeholder="Anbieter oder Ort suchen"></label><p class="hw-map-note">Orts- und PLZ-Näherungen. Linien sind Luftlinien – keine Lieferwege und kein Nachweis der Rohholzherkunft.</p>${!locations.length?`<p>${hw.mapMode==='project'?'Noch keine Produkte im Vorhaben. Merke zuerst Produkte oder wähle «Alle Anbieter».':'Keine Anbieter im gewählten Gebiet.'}</p>`:''}<div id="hw-map-provider-rows">${locations.map(l=>`<button type="button" class="hw-map-provider"  data-hw-map-producer="${esc(l.producer)}" aria-pressed="${hw.mapProducer===l.producer}"><strong>${esc(l.producer)}</strong><span>${(l.sites||[l.site]).filter(s=>s?.locality).map(s=>esc(s.locality)+' · '+esc(s.canton)).join(' / ')||'Standort nicht zugeordnet'}</span><span>${hw.mapMode==='project'?l.count+' gemerkt':l.browse_count?l.browse_count+' Produkte':l.count?'Originalbestand · noch nicht zugeordnet':'Sortiment noch nicht erfasst'}</span></button>`).join('')}</div>`;
}
function hwShowMapCluster(index){
 const group=hw.mapClusters?.[index];if(!group)return;let panel=$('#hw-map-cluster');if(!panel){panel=document.createElement('div');panel.id='hw-map-cluster';panel.className='hw-maker-popover';panel.setAttribute('popover','auto');document.body.append(panel);}
 panel.innerHTML=`<header><h3>Anbieter an diesem Ort</h3><button type="button" data-hw-close-cluster aria-label="Auswahl schliessen">×</button></header>${group.names.map(name=>`<button type="button" class="hw-map-provider" data-hw-map-producer="${esc(name)}"><strong>${esc(name)}</strong></button>`).join('')}`;panel.showPopover();
}
function hwChooseMapProducer(name){
 hp.projectMapBrowse=hw.mapMode==='project';
 const provider=hw.locations.find(l=>l.producer===name);$('#hw-map-cluster')?.hidePopover();hw.mapProducer=name;
 if(provider&&!provider.browse_count){const target=$('#hw-map-list');target.innerHTML=`<button type="button" class="hw-text-button" data-hw-map-mode="all">${hpArrow('back')} Alle Anbieter</button><section class="hw-map-contact"><h2>${esc(name)}</h2><p>${provider.count?'Originalbestand vorhanden, noch keiner Produktgruppe zugeordnet.':'Sortiment noch nicht erfasst.'}</p>${(provider.sites||[provider.site]).filter(Boolean).map(s=>`<p>${esc(s.locality)} · ${esc(s.canton)} <a href="${esc(s.source)}" target="_blank" rel="noreferrer">Standortquelle ↗</a></p>`).join('')}<a class="hw-link-button" href="${esc(provider.source_url||provider.site?.source||'#informationen')}" target="_blank" rel="noreferrer">Anbieter ansehen ↗</a></section>`;return;}
 Object.assign(hp,{newOnly:false,context:'catalog',searchContexts:[],type:'',q:'',group:'',producer:name,species:'',dimensions:{},lengthUpper:null,page:1,resultView:'map'});hw.mapMode='results';hwRenderPage();
}

// Custom menus retain the native select as the form/data contract, without a system popup.
let hwSelectId=0;
function hwUpgradeSearchSelect(select){
 const signature=[...select.options].map(o=>o.value+'|'+o.text+'|'+o.disabled).join('~');
 let field=select.nextElementSibling;
 if(!field?.classList.contains('hw-select')){
  field=document.createElement('span');field.className='hw-select';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='hp-filter-trigger hp-select-trigger';trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');
  const label=select.id==='hp-maker-select'?'Hersteller':[...(select.labels?.[0]?.childNodes||[])].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join(' ').trim()||select.getAttribute('aria-label')||'Auswahl';
  trigger.setAttribute('aria-label',label);const menu=document.createElement('div');menu.id='hw-select-'+(++hwSelectId);menu.className='hp-dropdown hw-select-menu';menu.setAttribute('popover','auto');menu.setAttribute('role','listbox');menu.setAttribute('aria-label',label);trigger.setAttribute('popovertarget',menu.id);trigger.setAttribute('aria-controls',menu.id);
  field.append(trigger,menu);select.after(field);select.hidden=true;select.tabIndex=-1;
  menu.addEventListener('toggle',()=>{const open=menu.matches(':popover-open');trigger.setAttribute('aria-expanded',String(open));if(open){hpPlaceDropdown(menu,trigger);if(!menu.contains(document.activeElement))menu.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});}});
  menu.addEventListener('click',event=>{const option=event.target.closest('[data-select-value]');if(!option)return;select.value=option.dataset.selectValue;menu.hidePopover();hwRefreshSearchSelect(select,field);trigger.focus({preventScroll:true});select.dispatchEvent(new Event('change',{bubbles:true}));});
  field.addEventListener('keydown',event=>{
   const options=[...menu.querySelectorAll('[role="option"]:not(:disabled)')];
   if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
    event.preventDefault();if(!menu.matches(':popover-open'))menu.showPopover();
    const index=options.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?options.length-1:event.key==='ArrowDown'?(index+1)%options.length:(index-1+options.length)%options.length;options[next]?.focus({preventScroll:false});
   }else if(event.key==='Escape'&&menu.matches(':popover-open')){event.preventDefault();menu.hidePopover();trigger.focus({preventScroll:true});}
  });
  select.addEventListener('change',()=>hwRefreshSearchSelect(select,field));
 }
 if(field.dataset.options!==signature){field.dataset.options=signature;field.lastElementChild.innerHTML=[...select.options].map(o=>`<button type="button" role="option" data-select-value="${esc(o.value)}" aria-selected="${o.selected}" ${o.disabled?'disabled':''}><span>${esc(o.text)}</span><span class="hw-select-mark" aria-hidden="true"></span></button>`).join('');}
 hwRefreshSearchSelect(select,field);
}
function hwRefreshSearchSelect(select,field){
 const label=select.selectedOptions[0]?.text||'Auswahl',trigger=field.firstElementChild;
 if(trigger.dataset.label!==label){trigger.dataset.label=label;trigger.innerHTML='<span class="hw-select-label">'+esc(label)+'</span><span class="hp-chevron" aria-hidden="true"></span>';}
 for(const b of field.lastElementChild.querySelectorAll('[data-select-value]')){const selected=String(b.dataset.selectValue===select.value);if(b.getAttribute('aria-selected')!==selected)b.setAttribute('aria-selected',selected);}
 trigger.disabled=select.disabled;
}
// Popovers stay open during scrolling, including nested menu scrolling.
// A single animation frame updates their anchors in parent-before-child order.
function hwCloseMenus(){document.querySelectorAll('.hp-dropdown:popover-open').forEach(panel=>panel.hidePopover());}
let hwMenuFrame=0,hwMenuResize=false;
function hwFollowMenus(event){
 hwMenuResize=hwMenuResize||event.type==='resize';
 if(hwMenuFrame)return;
 hwMenuFrame=requestAnimationFrame(()=>{hwMenuFrame=0;hpFollowDropdowns(hwMenuResize);hwMenuResize=false;});
}
document.addEventListener('scroll',hwFollowMenus,{capture:true,passive:true});
window.addEventListener('resize',hwFollowMenus);

function hwUpgrade(root=document){
 for(const d of root.querySelectorAll('details')){
  const summary=d.querySelector(':scope>summary');if(!summary)continue;const section=document.createElement('section');section.className=d.className+' hw-extra';if(d.id)section.id=d.id;
  const button=document.createElement('button');button.type='button';button.className='hw-extra-trigger';button.textContent=summary.textContent.trim();button.setAttribute('aria-expanded',String(d.open));
  const panel=document.createElement('div');panel.className='hw-extra-content';panel.hidden=!d.open;for(const child of [...d.childNodes])if(child!==summary)panel.append(child);section.append(button,panel);Object.defineProperty(section,'open',{get:()=>!panel.hidden,set:value=>{panel.hidden=!value;button.setAttribute('aria-expanded',String(!!value));}});button.addEventListener('click',()=>{section.open=!section.open;});d.replaceWith(section);
 }
 for(const select of root.querySelectorAll('select')){
  if(select.hasAttribute('data-search-choice')){hwUpgradeSearchSelect(select);continue;}
  const signature=[...select.options].map(o=>o.value+'|'+o.text+'|'+o.disabled).join('~');if(select.dataset.hwSignature===signature)continue;
  if(select.nextElementSibling?.classList.contains('hw-choice-field'))select.nextElementSibling.remove();
  select.dataset.hwSignature=signature;select.dataset.hwUpgraded='true';select.hidden=true;select.tabIndex=-1;const field=document.createElement('div');field.className='hw-choice-field';field.dataset.hwSelectFor=select.id;
  const group=document.createElement('div');group.className='hw-choices';group.setAttribute('role','group');group.setAttribute('aria-label',document.querySelector(`label[for="${CSS.escape(select.id)}"]`)?.textContent||select.getAttribute('aria-label')||'Auswahl');
  for(const option of select.options){const button=document.createElement('button');button.type='button';button.textContent=option.text;button.dataset.value=option.value;button.setAttribute('aria-pressed',String(option.selected));button.disabled=option.disabled;button.addEventListener('click',()=>{select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.value===select.value));});group.append(button);}
  if(select.options.length>10){const input=document.createElement('input');input.type='search';input.placeholder='Auswahl durchsuchen';input.setAttribute('aria-label',group.getAttribute('aria-label')+' durchsuchen');input.addEventListener('input',()=>{for(const b of group.children)b.hidden=!b.textContent.toLocaleLowerCase('de').includes(input.value.toLocaleLowerCase('de'));});field.append(input);}
  field.append(group);select.after(field);
 }
}
let hwUpgradeQueued=false;new MutationObserver(()=>{if(hwUpgradeQueued)return;hwUpgradeQueued=true;queueMicrotask(()=>{hwUpgradeQueued=false;hwUpgrade();});}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',async event=>{
 if(event.target.closest('.site-header [data-nav="produkte"]')&&hw.page==='produkte'&&hp.resultView==='map'){
  $('#house-products [data-hp-result-view="list"]')?.click();
 }
 const cluster=event.target.closest('[data-hw-map-cluster]');if(cluster){hwShowMapCluster(Number(cluster.dataset.hwMapCluster));return;}
 const marker=event.target.closest('.hw-map-marker');if(marker){hwChooseMapProducer(marker.dataset.hwMapProducer);return;}
 const b=event.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-hw-region'))hwShowRegion(b);
 if(b.hasAttribute('data-hw-region-expand')){
  hw.regionExpanded=!hw.regionExpanded;
  b.setAttribute('aria-expanded',String(hw.regionExpanded));
  $('#hw-region-site').hidden=!hw.regionExpanded;
  hpPlaceDropdown($('#hw-region-sheet'),hw.regionTrigger);
  if(hw.regionExpanded)$('#v2-region-search-site')?.focus({preventScroll:true});
 }
 if(b.hasAttribute('data-hw-close-region'))$('#hw-region-sheet')?.hidePopover();
 if(b.hasAttribute('data-hw-apply-region'))hwApplyRegion();
 if(b.dataset.hwProjectTab){hw.projectTab=b.dataset.hwProjectTab;await hwRenderProject();hwUpgrade();}
 if(b.dataset.hwInspect){v2Active=b.dataset.hwInspect;hw.projectTab='material';v2Output='overview';await hwRenderProject();hwUpgrade();}
 if(b.dataset.hwMapMode){hp.projectMapBrowse=false;hw.mapMode=b.dataset.hwMapMode;hwRenderPage();}
 if(b.hasAttribute('data-hw-close-cluster'))$('#hw-map-cluster')?.hidePopover();
 if(b.dataset.hwMapProducer)hwChooseMapProducer(b.dataset.hwMapProducer);
 if(b.hasAttribute('data-hw-legacy-shelf')){renderSourceShelfV2();hwUpgrade();}
});
document.addEventListener('keydown',event=>{const marker=event.target.closest('.hw-map-marker');if(marker&&['Enter',' '].includes(event.key)){event.preventDefault();marker.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
document.addEventListener('input',event=>{if(event.target.id!=='hw-map-query')return;const q=event.target.value.trim().toLocaleLowerCase('de');const names=new Set();document.querySelectorAll('#hw-map-provider-rows .hw-map-provider').forEach(b=>{b.hidden=!b.textContent.toLocaleLowerCase('de').includes(q);if(!b.hidden)names.add(b.dataset.hwMapProducer);});document.querySelectorAll('.hw-map-marker').forEach(m=>{m.style.display=(m.hasAttribute('data-hw-map-cluster')?hw.mapClusters[Number(m.dataset.hwMapCluster)].names.some(n=>names.has(n)):names.has(m.dataset.hwMapProducer))?'':'none';});hwGeo.redraw();});
function hwUpdateArea(){
 const button=$('[data-hw-region-filter]');
 if(!button)return;
 const label=hwRegionShortLabel();
 button.innerHTML='<span class="hw-area-label">'+esc(label)+'</span><span class="hp-chevron" aria-hidden="true"></span>';
 button.title=hpAreaApplied()?v2RegionLabel(v2.region_scope):'Anbieter nach Gebiet filtern';
}
renderRoute=hwRenderPage;

updateCount=hwUpdateCount;
if(data)hwRenderPage();
