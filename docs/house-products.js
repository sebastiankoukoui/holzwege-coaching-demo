/* Contextual discovery with one compact filter form and a product-only map rail. */
'use strict';
const hp={group:'',groups:[],areaActive:false,context:'',type:'',q:'',producer:'',page:1,dimensions:{},species:'',speciesOptions:[],lengthOperator:'gte',lengthUpper:null,resultView:'list',searchContexts:[],locations:[],verified:false,items:[],ticket:0,saving:false,positions:new Map(),typeCounts:null,emptyShown:false,needOpen:false,draftWoods:[],draftRange:[0,12000],mapRows:[],mapTotal:0,mapPoint:null,mapPage:1,mapDetail:null,mapTicket:0};

let demoInitial=guidedDeck;
let radiusExample=new URLSearchParams(location.search).get('beispiel')==='zuerich';
const hpKind=id=>({massivparkett:'board',mehrschichtparkett:'board',fensterkantel:'laminated_beam',werk_weitere:'board',bodenriemen:'board',bsh:'laminated_beam',vollholz_konstruktionsholz:'beam',kvh:'beam',dachlatte:'batten',konterlatte:'batten',fassadenbekleidung_holz:'cladding',innenbekleidung_holz:'cladding',schalungsbrett:'board',betonschalungsplatte:'wood_panel'}[id]||'panel');
const hpTypeLabel=id=>({fassadenbekleidung_holz:'Fassadenschalung',vollholz_konstruktionsholz:'Bauholz / Kantholz',balkenschichtholz:'Duo / Trio',innenbekleidung_holz:'Innenbekleidung',dachlatte:'Dachlatten',konterlatte:'Latten',faserplatte:'MDF / HDF'}[id]||v2Spec(id)?.label||id);
function hpBrowse(){return !!window.hw&&hw.page!=='planen';}
function hpAreaApplied(){return hp.areaActive&&!(window.hw?.page==='karte'&&(hw.mapMode==='project'||hp.projectMapBrowse));}
function hpContexts(){return window.hw?.page==='planen'?hsContexts():window.hw?.page==='karte'&&hw.mapMode==='results'?hp.searchContexts:[];}
function hpComponent(){const c=hpContexts();return c.length===1?c[0].component_id:'';}
function hpLayer(){const c=hpContexts();return c.length===1?c[0].layer_id:'';}
function hpTypes(){const contexts=hpContexts();if(!contexts.length)return v2Types.map(t=>t.id);return [...new Set(contexts.flatMap(ctx=>{const c=mpComponents.find(c=>c.id===ctx.component_id),layer=c?.layers.find(s=>s.id===ctx.layer_id);return (layer?[layer]:c?.layers||[]).flatMap(s=>s.type_ids);}))].filter(id=>v2Spec(id));}
function hpPositionKey(type){return JSON.stringify([hpContexts(),type,hp.dimensions,hp.species]);}
function hpSavedPosition(type){return v2.positions.find(p=>p.id===hp.positions.get(hpPositionKey(type)));}
function hpRangeLabel(range=hp.draftRange){const [lo,hi]=range;const m=n=>(n/1000).toLocaleString('de-CH',{maximumFractionDigits:1})+' m';return !lo&&hi===12000?'Alle Längen':hi===12000?m(lo)+' +':!lo?'Bis '+m(hi):lo===hi?m(lo):m(lo)+' – '+m(hi);}
function hpResetDraft(){hp.draftWoods=hp.species?hp.species.split('/'):[];const value=hp.dimensions.length_mm||0;hp.draftRange=hp.lengthOperator==='between'?[value,hp.lengthUpper]:hp.lengthOperator==='eq'?[value,value]:hp.lengthOperator==='lte'||hp.lengthOperator==='lt'?[0,value]:[value,12000];}
window.hpRender=function(){
 const host=$('#house-products');if(!host)return;host.hidden=hw.page==='planen'&&!Object.keys(hsChoices()).length;if(host.hidden){hp.context='';hp.ticket++;hp.mapTicket++;hp.items=[];host.dataset.ready='false';host.innerHTML='<div class="hp-context-empty" hidden><h2 id="hp-title">Produkte zur Bauteilwahl</h2><div id="hp-grid"></div></div>';return;}if(['planen','produkte'].includes(hw.page))hp.projectMapBrowse=false;const contexts=hpContexts(),context=contexts.length?JSON.stringify(contexts):'catalog';hp.searchContexts=contexts;
 if(hp.context===context&&host.dataset.ready)return;
 const terraceWood=(!reportMode&&hp.context.includes('terrasse')&&context.includes('terrasse'))?hp.species:'';
 if(hp.context!==context){Object.assign(hp,{context,group:'',type:'',producer:'',q:'',page:1,dimensions:{},species:terraceWood,lengthUpper:null,lengthOperator:'gte',verified:false,typeCounts:null,emptyShown:false});}
 if(radiusExample&&hw.page==='karte'){
  radiusExample=false;hp.areaActive=true;
  v2.region_scope={mode:'radius',center:{label:'Zürich',lat:47.377,lon:8.54,source:'Ortsliste Holzwege'},radius_km:150};
 }
 if(demoInitial&&hw.page==='planen'&&hpLayer()==='te-belag'){
  demoInitial=false;hp.species='Lärche/Douglasie';hp.areaActive=true;
  v2.region_scope={mode:'radius',center:{label:'Zürich',lat:47.377,lon:8.54,source:'Ortsliste Holzwege'},radius_km:150};
 }
 hpResetDraft();host.dataset.ready='true';
 host.innerHTML=`<header class="hp-heading"><div><${hw.page==='produkte'?'h1':'h2'} id="hp-title" tabindex="-1">${hw.page==='planen'?'Passende Produkte':'Produkte'} <button type="button" class="hp-info" popovertarget="hp-image-info" aria-label="Hinweise zu Bildern und Herkunft">i</button></${hw.page==='produkte'?'h1':'h2'}><p class="hp-context-path">${hpBrowse()?'':esc(hsSelectionLabel())}</p></div><div class="hp-heading-switches"><div class="hp-result-switch" role="group" aria-label="Ergebnisansicht"><button type="button" data-hp-result-view="list" aria-pressed="${hp.resultView==='list'}">Produkte</button><button type="button" data-hp-result-view="map" aria-pressed="${hp.resultView==='map'}">Karte</button></div></div></header>
 <div class="hp-taxonomy"><p class="hp-stage-label">${hw.page==='planen'?'Nach Produktgruppe filtern':'Produktgruppen'}</p><div id="hp-types" class="hp-types" role="group" aria-label="Produktgruppe wählen"></div><div id="hp-groups" class="hw-profile-groups" role="group" aria-label="Profil wählen"></div></div>
 <form id="hp-search-form" class="hp-compact-search" role="search"><label class="hp-query-field"><span class="hs-sr-only">Produktname oder Artikelnummer</span><input id="hp-query" type="search" maxlength="200" placeholder="Produkt / Artikelnummer" value="${esc(hp.q)}"></label><button type="button" class="hp-filter-trigger" popovertarget="hp-woods" id="hp-woods-trigger">Holzarten <span class="hp-chevron" aria-hidden="true"></span></button><button type="button" class="hp-filter-trigger" popovertarget="hp-length-panel" id="hp-length-trigger">${esc(hpRangeLabel())} <span class="hp-chevron" aria-hidden="true"></span></button><button type="button" class="hp-filter-trigger" popovertarget="hp-dimensions" id="hp-dim-trigger">Querschnitt <span class="hp-chevron" aria-hidden="true"></span></button><label class="hp-maker-field"><span class="hs-sr-only">Hersteller</span><select id="hp-maker-select" data-search-choice><option value="">Alle Hersteller</option></select></label><button type="button" class="hp-filter-trigger" data-hw-region data-hw-region-filter><span class="hw-area-label">${esc(hwRegionShortLabel())}</span> <span class="hp-chevron" aria-hidden="true"></span></button><button type="submit" class="hp-submit">OK</button></form>
 <div id="hp-woods" class="hp-dropdown" popover><header><strong>Holzarten</strong><small>Mehrere wählbar</small></header><div id="hp-wood-options" class="hp-choice-list"></div><footer><button type="button" data-hp-woods-reset>Alle Holzarten</button><button type="button" popovertarget="hp-woods" popovertargetaction="hide" data-hp-apply>Fertig</button></footer></div>
 <div id="hp-length-panel" class="hp-dropdown hp-length-dropdown" popover><header><strong>Länge</strong><small>Bereich in Metern</small></header><div class="hp-range-summary"><span id="hp-range-low-label"></span><span id="hp-range-high-label"></span></div><div class="hp-dual-range"><div class="hp-range-track"></div><div id="hp-range-fill" class="hp-range-fill"></div><input id="hp-length-min" type="range" min="0" max="12000" step="100" value="${hp.draftRange[0]}" aria-label="Minimale Länge"><input id="hp-length-max" type="range" min="0" max="12000" step="100" value="${hp.draftRange[1]}" aria-label="Maximale Länge"></div><div class="hp-range-scale"><span>0 / unter 1 m</span><span>12 m +</span></div><div class="hp-range-values"><label>Von <input id="hp-range-from" type="number" min="0" max="12000" step="100" value="${hp.draftRange[0]}"> mm</label><label>Bis <input id="hp-range-to" type="number" min="0" max="12000" step="100" value="${hp.draftRange[1]}"> mm</label></div><p>12 m + lässt längere Produkte zu. Gleiche Werte suchen eine exakte Länge.</p><footer><button type="button" data-hp-length-reset>Zurücksetzen</button><button type="button" popovertarget="hp-length-panel" popovertargetaction="hide" data-hp-apply>Fertig</button></footer></div>
 <div id="hp-dimensions" class="hp-dropdown" popover><header><strong>Querschnitt</strong><small>Millimeter</small></header><div id="hp-need"></div><footer><button type="button" popovertarget="hp-dimensions" popovertargetaction="hide" data-hp-apply>Fertig</button></footer></div>
 <div id="hp-active-filters" class="hw-active-filters"></div><div class="hw-result-bars"><p id="hp-status" class="hp-status" role="status"></p>${previewMode?'<button type="button" class="hw-new-only" data-only-new aria-pressed="'+!!hp.newOnly+'">Nur neue Angebote</button>':''}</div><section id="hp-result-map" class="hp-result-map" ${hp.resultView==='map'?'':'hidden'} aria-label="Produkte auf der Karte"></section><div class="hp-content" ${hp.resultView==='map'?'hidden':''}><div class="hp-results"><div id="hp-grid" class="hp-grid"></div><div id="hp-pages"></div></div><aside id="hp-detail" class="hp-detail" hidden><button type="button" class="hp-close" data-hp-close>Zurück zu den Produkten</button><div id="hp-detail-body"></div></aside></div><div id="hp-image-info" class="hp-info-popover" popover><strong>Bilder und Herkunft</strong><p>Die Produktkarten zeigen eigene Querschnittsschemata. Die Suche zeigt nur Angebote, für die der Anbieter Schweizer Holz ausweist. Der Kartenpunkt zeigt die Adresse des Anbieters. Das konkrete Werk und die Herkunft einer Lieferung können abweichen.</p></div><p id="hp-saved-status" class="hp-saved-status" role="status"></p>`;
 hpRenderTypes();hpUpdateSpecies();hpUpdateRange();hpLoad();
};
function hpUpdateSpecies(){const focused=document.activeElement?.dataset?.hpWood;const list=$('#hp-wood-options');if(!list)return;const names=[...new Set([...hp.speciesOptions,...hp.draftWoods])].sort((a,b)=>a.localeCompare(b,'de'));list.innerHTML=names.map(s=>`<button type="button" class="hp-dot-choice" data-hp-wood="${esc(s)}" aria-pressed="${hp.draftWoods.includes(s)}"><span class="hp-choice-dot" aria-hidden="true"></span>${esc(s)}</button>`).join('');$('#hp-woods-trigger').innerHTML=(hp.draftWoods.length?esc(hp.draftWoods.length===1?hp.draftWoods[0]:hp.draftWoods.length+' Holzarten'):'Holzarten')+' <span class="hp-chevron" aria-hidden="true"></span>';if(focused&&$('#hp-woods').matches(':popover-open'))document.querySelector('[data-hp-wood="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});}
function hpUpdateRange(){const [lo,hi]=hp.draftRange;for(const [id,value]of [['hp-length-min',lo],['hp-length-max',hi],['hp-range-from',lo],['hp-range-to',hi]])if($('#'+id))$('#'+id).value=value;const m=n=>(n/1000).toLocaleString('de-CH',{maximumFractionDigits:1})+' m';if($('#hp-range-low-label')){$('#hp-range-low-label').textContent=lo?m(lo):'Keine Mindestlänge';$('#hp-range-high-label').textContent=hi===12000?'12 m +':m(hi);$('#hp-range-fill').style.left=(lo/120)+'%';$('#hp-range-fill').style.width=((hi-lo)/120)+'%';$('#hp-length-trigger').innerHTML=esc(hpRangeLabel())+' <span class="hp-chevron" aria-hidden="true"></span>';}}
function hpRenderTypes(renderNeed=true){
 const focused=document.activeElement?.dataset?.hpType;const types=hpTypes(),empty=types.filter(id=>hp.typeCounts&&!(hp.typeCounts[id]>0)),shown=types.filter(id=>!hp.typeCounts||hp.typeCounts[id]>0);if(hp.type&&empty.includes(hp.type))hp.emptyShown=true;
 const tile=id=>`<button type="button" class="hp-type ${empty.includes(id)?'hp-type-empty':''}" data-hp-type="${esc(id)}" aria-pressed="${hp.type===id}">${productShape({visual_type_id:id,presentation:{kind:hpKind(id)}},null,{mode:'schema'})}<strong>${esc(hpTypeLabel(id))}</strong>${empty.includes(id)?'<small>Keine Treffer im Filter</small>':''}</button>`;
 $('#hp-types').innerHTML='<div class="hp-types-matching"><button type="button" class="hp-type hp-type-all" data-hp-type="" aria-pressed="'+!hp.type+'"><span class="hp-all-art">▥</span><strong>Alle Gruppen</strong></button>'+shown.map(tile).join('')+'</div>'+(empty.length?`<button type="button" class="hp-gap-toggle" data-hp-gaps aria-expanded="${hp.emptyShown}">${hp.emptyShown?'Weniger Gruppen':'Weitere Gruppen'} <small>${empty.length} ohne Treffer</small></button><div class="hp-types-extra" ${hp.emptyShown?'':'hidden'}>${empty.map(tile).join('')}</div>`:'');
 if(renderNeed)hpRenderNeed();if(focused!==undefined)document.querySelector('[data-hp-type="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
}
function hpRenderNeed(){const spec=v2Spec(hp.type);$('#hp-need').innerHTML=spec?`<div class="hp-cross-fields">${spec.dimension_fields.filter(f=>f.id!=='length_mm').map(f=>`<label>${esc(f.label)}<input id="hp-${esc(f.id)}" data-hp-dimension="${esc(f.id)}" type="number" min="0.001" max="100000" step="any" value="${esc(hp.dimensions[f.id]||'')}" placeholder="Alle"></label>`).join('')}</div>`:'<p>Wähle zuerst eine Produktgruppe für Breite, Höhe oder Stärke.</p>';}
window.hpChooseType=function(type){if(!hpTypes().includes(type)&&type)return;hp.type=type;hp.group='';hp.dimensions=hp.dimensions.length_mm?{length_mm:hp.dimensions.length_mm}:{};hp.page=1;hpCloseDetail();hpRenderTypes();hpLoad();};
function hpParams(){return new URLSearchParams({component_id:'',layer_id:'',contexts:hpContexts().length?JSON.stringify(hpContexts()):'',type_id:hp.type,q:hp.q,origin:'CH',producer:hp.producer,page:hp.page,verified:hp.verified?'1':'0',species:hp.species,length_operator:hp.lengthOperator,length_upper:hp.lengthUpper||'',group:hp.group,area:hpAreaApplied()?JSON.stringify(v2.region_scope):'',...hp.dimensions});}
function hpFilterDraft(){
 const dimensions={};
 document.querySelectorAll('[data-hp-dimension]').forEach(field=>{
   if(field.value)dimensions[field.dataset.hpDimension]=Number(field.value);
 });
 const [lo,hi]=hp.draftRange;
 let lengthOperator='gte',lengthUpper=null;
 if(lo||hi<12000){
   dimensions.length_mm=lo||hi;
   lengthOperator=hi===12000?'gte':lo===hi?'eq':!lo?'lte':'between';
   if(lengthOperator==='between')lengthUpper=hi;
 }
 return {q:$('#hp-query').value.trim(),producer:$('#hp-maker-select').value,
   species:hp.draftWoods.join('/'),dimensions,lengthOperator,lengthUpper};
}
function hpSyncSubmit(){
 const submit=$('#hp-search-form .hp-submit');
 if(!submit)return false;
 const draft=hpFilterDraft();
 const changed=['q','producer','species','lengthOperator','lengthUpper'].some(k=>draft[k]!==hp[k])||
   Object.keys({...draft.dimensions,...hp.dimensions}).some(k=>draft.dimensions[k]!==hp.dimensions[k]);
 submit.classList.toggle('is-pending',changed);
 submit.setAttribute('aria-label',changed?'OK – Änderungen anwenden':'OK – Produkte suchen');
 return changed;
}
function hpReadFilters(){
 const invalid=document.querySelector('#hp-dimensions input:invalid');
 if(invalid){
   const panel=$('#hp-dimensions');
   if(!panel.matches(':popover-open'))panel.showPopover();
   invalid.reportValidity();return;
 }
 Object.assign(hp,hpFilterDraft(),{page:1});
 document.querySelectorAll('.hp-dropdown:popover-open').forEach(p=>p.hidePopover());
 hpLoad();
}
function hpArrow(direction){
 const path=direction==='next'?'M9 5l7 7-7 7':'M15 5l-7 7 7 7';
 return `<svg class="hp-arrow" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
async function hpLoad(){
 hpSyncSubmit();
 hpCloseDetail();
 const ticket=++hp.ticket,grid=$('#hp-grid'),status=$('#hp-status');if(!grid)return;hp.mapTicket++;hp.mapPoint=null;hp.mapDetail=null;hp.mapPage=1;hp.items=[];grid.inert=true;grid.setAttribute('aria-busy','true');status.textContent='Produkte werden geladen …';
 try{const m=await api('/api/producer-catalog/explore?'+hpParams());if(ticket!==hp.ticket||!grid.isConnected)return;hp.items=m.items;hp.locations=m.locations||[];hp.typeCounts=m.type_counts||{};hp.groups=m.groups||[];hp.speciesOptions=m.species_options||[];hp.mapRows=m.items;hp.mapTotal=m.total;hpRenderTypes(false);hpUpdateSpecies();
 status.dataset.total=m.total;status.dataset.confirmed=m.confirmed_count;status.textContent=num(m.total)+(m.total===1?' Produkt':' Produkte')+' aus Schweizer Holz';
 if(!reportMode&&hpComponent()==='terrasse'&&hpLayer()!=='te-belag')status.textContent+=' · Bei Latten die Eignung für den Aussenbereich prüfen.';
 const maker=$('#hp-maker-select'),current=maker.value;maker.innerHTML='<option value="">Alle Hersteller</option>'+[...new Set([...(m.producers||[]),...(hp.producer?[hp.producer]:[])])].map(s=>`<option value="${esc(s)}" ${s===(hp.producer||current)?'selected':''}>${esc(s)}</option>`).join('');
 const profileParent=hp.type||(hpTypes().length===1?hpTypes()[0]:'');$('#hp-groups').innerHTML=profileParent&&(hp.groups.length||hp.group)?`<span class="hp-stage-label">Profile · ${esc(hpTypeLabel(profileParent))}</span><div class="hp-profile-segments"><button type="button" data-hp-group="" aria-pressed="${!hp.group}"><span class="hp-choice-dot"></span>Alle Profile</button>${hp.groups.map(g=>`<button type="button" data-hp-group="${esc(g.id)}" aria-pressed="${hp.group===g.id}"><span class="hp-choice-dot"></span>${esc(g.label)}</button>`).join('')}</div>`:'';
 $('.hp-context-path').textContent=[hpBrowse()?'':hsSelectionLabel(),hp.type?hpTypeLabel(hp.type):'',hp.group?hp.groups.find(g=>g.id===hp.group)?.label||hp.groupLabel:''].filter(Boolean).join(' › ');
 const chips=[hp.producer?['producer',hp.producer]:null,hp.group?['group',hp.groups.find(g=>g.id===hp.group)?.label||hp.groupLabel||hp.group]:null,hp.species?['species',hp.species.split('/').join(', ')]:null,hp.dimensions.length_mm?['length',hpRangeLabel()]:null,...Array.from(document.querySelectorAll('[data-hp-dimension]'),field=>{
   const key=field.dataset.hpDimension,value=hp.dimensions[key];
   return value?['dim-'+key,field.closest('label').textContent.trim()+' '+num(value)+' mm']:null;
 }),hpAreaApplied()?['area',hwRegionShortLabel()]:null].filter(Boolean);$('#hp-active-filters').innerHTML=chips.map(([id,label])=>`<button type="button" data-hp-clear="${id}" aria-label="${esc(label)} entfernen">${esc(label)} <span aria-hidden="true">×</span></button>`).join('');
 grid.innerHTML=m.items.length?m.items.map(hpCard).join(''):hpTypes().length?'<div class="hp-empty"><h3>Keine Produkte in dieser Auswahl</h3><p>Ändere die Filter oder wähle eine andere Produktgruppe.</p></div>':'<div class="hp-empty"><h3>Produkte noch nicht erfasst</h3><p>Für diese Anwendung ist noch keine Produktgruppe zugeordnet. Wähle eine andere Funktion oder suche direkt nach Produkten.</p></div>';$('#hp-pages').innerHTML=hpPagination(m.total,hp.page,'data-hp-page');hpRenderResultMap();
 }catch(e){if(ticket===hp.ticket&&grid.isConnected){status.textContent='Produkte konnten nicht geladen werden.';grid.innerHTML=`<p role="alert">${esc(e.message)} <button type="button" data-hp-retry>Erneut laden</button></p>`;}}
 finally{if(ticket===hp.ticket){grid.removeAttribute('aria-busy');grid.inert=false;}}
}
function hpPagination(total,page,attr){return total>24?`<nav class="hp-pages" aria-label="Produktseiten"><button type="button" ${attr}="${page-1}" ${page===1?'disabled':''}>${hpArrow('back')}Zurück</button><span>${page} / ${Math.ceil(total/24)}</span><button type="button" ${attr}="${page+1}" ${page*24>=total?'disabled':''}><span>Weitere<span class="hp-page-long"> Produkte</span></span>${hpArrow('next')}</button></nav>`:'';}
function hpRenderResultMap(){
 const pane=$('#hp-result-map'); if(!pane)return;
 pane.hidden=hp.resultView!=='map'; $('.hp-content').hidden=!pane.hidden;
 if(pane.hidden){hwGeo.release();pane.replaceChildren();return;}
 const groups=hwGeo.sites(hp.locations);
 const missing=hp.locations.length-new Set(groups.flatMap(g=>g.names)).size;
 hp.mapClusters=groups;
 pane.innerHTML='<div class="hp-map-workspace"><div class="hp-map-canvas"><div class="hw-map"></div></div><aside class="hp-map-products" aria-label="Produkte am gewählten Standort"><div id="hp-map-rail"></div></aside></div>';
 const site=v2.project_site;
 hwGeo.mount(pane.querySelector('.hw-map'),groups,{results:true,missing,scope:hpAreaApplied()?v2.region_scope:null,
   site,point:site?hwMapPoint(site.lat,site.lon):null});
 hpRenderMapRail();
}
function hpMapCard(row){return hpCard(row).replaceAll('data-hp-detail=','data-hp-map-detail=').replaceAll('aria-controls="hp-detail"','aria-controls="hp-map-product-detail"');}
function hpRenderMapRail(){
 const rail=$('#hp-map-rail');if(!rail)return;
 const point=hp.mapPoint===null?null:hp.mapClusters[hp.mapPoint];
 const subtitle=point?hwGeo.place(point):(hp.locations.length===1?'1 Anbieter':num(hp.locations.length)+' Anbieter');
 rail.innerHTML=`<header class="hp-map-rail-head">${point?'<button type="button" data-hp-map-all>'+hpArrow('back')+'Alle Standorte</button>':''}<h3>${num(hp.mapTotal)} ${hp.mapTotal===1?'Produkt':'Produkte'}</h3><p>${esc(subtitle)}</p></header><div id="hp-map-product-list" class="hp-map-product-list">${hp.mapRows.map(hpMapCard).join('')||'<p>Keine Produkte für diese Auswahl.</p>'}</div><div id="hp-map-product-detail" hidden></div><div id="hp-map-pagination">${hpPagination(hp.mapTotal,hp.mapPage,'data-hp-map-page')}</div>`;
 rail.parentElement.scrollTop=0;
}
function hpMapBack(){
 const id=hp.mapDetail;
 hp.mapTicket++;hp.mapDetail=null;hpRenderMapRail();
 const rail=$('#hp-map-rail');
 rail.parentElement.scrollTop=hp.mapScroll||0;
 if(id)rail.querySelector('[data-hp-map-detail="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
}
async function hpLoadMapPoint(index,page=1){const ticket=++hp.mapTicket;hp.mapDetail=null;hp.mapScroll=0;hp.mapPoint=index;hp.mapPage=page;document.querySelectorAll('.hp-result-marker').forEach(m=>m.classList.toggle('is-selected',index!==null&&Number(m.dataset.hpMapCluster)===index));const rail=$('#hp-map-rail');if(!rail)return;rail.innerHTML='<p class="hp-map-loading" role="status">Produkte werden geladen …</p>';const params=hpParams();params.set('page',page);if(index!==null)params.set('producer_names',JSON.stringify(hp.mapClusters[index].providers.map(p=>p.producer)));try{const m=await api('/api/producer-catalog/explore?'+params);if(ticket!==hp.mapTicket||!rail.isConnected)return;hp.mapRows=m.items;hp.mapTotal=m.total;hpRenderMapRail();}catch(error){if(ticket===hp.mapTicket&&rail.isConnected)rail.innerHTML=`<p>${esc(error.message)}</p><button type="button" data-hp-map-all>${hpArrow("back")}Zurück zu allen Produkten</button>`;}}
async function hpMapDetail(id){const ticket=++hp.mapTicket;hp.mapDetail=id;const rail=$('#hp-map-rail');hp.mapScroll=rail.parentElement.scrollTop;rail.parentElement.scrollTop=0;rail.innerHTML=`<header class="hp-map-rail-head"><button type="button" data-hp-map-back>${hpArrow("back")}${hp.mapTotal===1?'Zurück zum Produkt':'Zurück zu '+num(hp.mapTotal)+' Produkten'}</button></header><div id="hp-map-product-detail"></div>`;await window.showProducerProduct(id,$('#hp-map-product-detail'));if(ticket===hp.mapTicket&&rail.isConnected)$('#hp-map-product-detail h2')?.focus({preventScroll:true});}

function hpProductName(p){
 // Only remove information already shown on the card; keep the original in details/title.
 let name=p.family||'Produkt';
 name=name.replace(/^kvz[- ]/i,'');
 for(const wood of [(p.species||[]).join('/'),...(p.species||[])].filter(Boolean))if(name.toLocaleLowerCase('de').endsWith(' '+wood.toLocaleLowerCase('de')))name=name.slice(0,-wood.length-1);
 name=name.replace(/\s*·\s*$/,'');return name.charAt(0).toLocaleUpperCase('de')+name.slice(1);
}
function hpSaveMarkup(p,saved){
 return ` <button type="button" class="hp-save" data-hp-save="${esc(p.id)}" aria-pressed="${!!saved}" aria-label="${saved?'Aus der Merkliste entfernen':'Zur Merkliste hinzufügen'}: ${esc(p.family)}"><span aria-hidden="true">${saved?'✓':'+'}</span><span class="hp-save-tip" role="tooltip">${saved?'Aus der Merkliste entfernen':'Zur Merkliste hinzufügen'}</span></button>`;
}
function hpCard(row){
 const p=row.product,saved=pagesIsSaved(p.id),d=productCompactDimensions(p,row.matched_type_id);
 return `<article class="hp-card ${p.origin_region==='CH'&&p.origin_status!=='Quellenkonflikt'?'hp-card-ch':'hp-card-origin-open'}" data-hp-product="${esc(p.id)}" data-hp-producer-name="${esc(p.producer)}" data-hp-status="${esc(row.dimension_status)}">
 <button type="button" class="hp-card-open" data-hp-detail="${esc(p.id)}" aria-expanded="false" aria-controls="hp-detail">${productShape(p,row.assignment)}<span class="hp-card-copy"><span class="eyebrow">${productProducerLogo(p)}${p.review_status?'<span class="hw-review-tag">Prüfung offen</span>':''}</span><strong title="${esc(p.family)}">${esc(hpProductName(p))}</strong></span></button>
 <div class="hp-card-meta"><p class="hp-dimension ${d.open?'hp-value-open':''}" title="${esc(d.label)}${d.label.includes('Deck')?'; Deckbreite ersetzt keine Nennbreite':''}"><strong>${esc(d.value)}</strong></p><div class="hp-material-line">${p.species?.length?`<span class="hp-species-known">${esc(p.species.join(' / '))}</span>`:''}${p.density_kg_m3?`<span class="hp-density" title="Rohdichte, keine Plattendicke">${esc(p.density_kg_m3)} kg/m³</span>`:''}${p.grade?`<span class="hp-grade">${esc(p.grade)}</span>`:''}</div>${row.dimension_status!=='not_requested'?`<p class="hp-match ${row.dimension_status==='unknown'?'hp-value-open':''}">${esc(row.label)}</p>`:''}</div>
 ${hpSaveMarkup(p,saved)}</article>`;
}

function hpCloseDetail(){
 const detail=$('#hp-detail');if(!detail)return;
 detail.hidden=true;
 const body=$('#hp-detail-body');
 delete body.dataset.productId;body.replaceChildren();
 detail.closest('.hp-content')?.append(detail);
 document.querySelectorAll('[data-hp-detail][aria-expanded=true]').forEach(b=>b.setAttribute('aria-expanded','false'));
}
function hpPlaceDetail(button,detail){
 const grid=button.closest('.hp-grid'),card=button.closest('.hp-card');
 if(!grid||!card)return;
 // Keep the result grid at its original width even on a partially filled last row.
 const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
 const cards=[...grid.children].filter(c=>c.classList.contains('hp-card'));
 const end=cards[Math.min(cards.length,Math.ceil((cards.indexOf(card)+1)/cols)*cols)-1];
 if(end.nextElementSibling!==detail)end.after(detail);
}
async function hpDetail(button){
 const detail=$('#hp-detail'),body=$('#hp-detail-body');if(!detail)return;
 if(button.getAttribute('aria-expanded')==='true'){hpCloseDetail();button.focus({preventScroll:true});return;}
 const before=button.getBoundingClientRect().top;
 document.querySelectorAll('[data-hp-detail]').forEach(b=>b.setAttribute('aria-expanded',String(b===button)));
 hpPlaceDetail(button,detail);
 detail.hidden=false;
 detail.querySelector('[data-hp-close]').setAttribute('aria-label','Produktdetails schliessen');
 const shift=button.getBoundingClientRect().top-before;
 if(shift)window.scrollBy({top:shift,behavior:'instant'});
 await window.showProducerProduct(button.dataset.hpDetail,body);
 if(!body.isConnected||detail.hidden||body.dataset.productId!==button.dataset.hpDetail)return;
 body.querySelector('h2')?.focus({preventScroll:true});
 const bounds=detail.getBoundingClientRect(),delta=Math.min(bounds.top-100,bounds.bottom-innerHeight+18);
 if(delta>0)window.scrollBy({top:delta,behavior:'instant'});
}
window.addEventListener('resize',()=>{
 const selected=document.querySelector('[data-hp-detail][aria-expanded=true]');
 if(selected)hpPlaceDetail(selected,$('#hp-detail'));
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||document.querySelector(':popover-open,dialog[open]'))return;
 if(hp.mapDetail&&$('#hp-map-rail')){hpMapBack();return;}
 const selected=document.querySelector('[data-hp-detail][aria-expanded=true]');
 if(selected){hpCloseDetail();selected.focus({preventScroll:true});selected.scrollIntoView({block:'nearest'});}
});
document.addEventListener('click',e=>{
 const detail=$('#hp-detail');
 if(!detail||detail.hidden||e.target.closest('#hp-detail,.hp-card,.hp-dropdown,[popover],#origin-tooltip'))return;
 hpCloseDetail();
},true);
function hpPresentDetail(body,p){
 const entry=body.querySelector('.pc-product-detail');if(!entry)return;
 const image=entry.querySelector(':scope>.pv-frame');
 const info=document.createElement('div');info.className='hp-specs';
 const summary=document.createElement('div');summary.className='hp-summary';
 const facts=document.createElement('div');facts.className='hp-facts';
 const sources=document.createElement('section');sources.className='hp-details-more';sources.hidden=true;
 const dl=entry.querySelector('dl');
 for(const node of [...entry.children]){
   if(node===image)continue;
   if(node===dl||node.matches('.hw-reference'))facts.append(node);
   else if(node.matches('.eyebrow,h2,.pc-type,.pc-dimensions,.pv-origin,.pc-origin'))summary.append(node);
   else sources.append(node);
 }
 const dims=summary.querySelector('.pc-dimensions');
 const sizes=productCompactDimensions(p,p.presentation?.type_ids?.[0]);
 if(dims&&!sizes.open&&(p.length_mm||p.terrace_update||hpComponent()==='terrasse')&&(p.height_mm||p.thickness_mm)&&(p.width_mm||p.deck_width_mm)){
   const exact=dims.cloneNode(true);sources.prepend(exact);
   dims.textContent=sizes.value;
   const caption=document.createElement('small');caption.textContent=sizes.label;
   dims.append(caption);
 }
 const details=document.createElement('button');
 details.type='button';details.className='hp-proof';
 const proofLabel=()=>{details.textContent=sources.hidden?'Belege und Quellen':'Belege ausblenden';details.setAttribute('aria-expanded',String(!sources.hidden));};
 proofLabel();
 details.addEventListener('click',()=>{sources.hidden=!sources.hidden;proofLabel();});
 const actions=document.createElement('div');actions.className='hp-info-actions';
 const row=[...hp.items,...hp.mapRows].find(row=>row.product.id===p.id);
 const saved=typeof pagesIsSaved==='function'?pagesIsSaved(p.id):row&&hpSavedPosition(row.matched_type_id)?.producer_product_ids.includes(p.id);
 actions.innerHTML=hpSaveMarkup(p,saved);
 actions.firstElementChild.classList.add('hp-inline-save');
 if(p.source_url&&/^https?:\/\//.test(p.source_url)){
   const url=document.createElement('a');url.href=p.source_url;url.textContent='Anbieter ↗';url.target='_blank';url.rel='noopener noreferrer';actions.append(url);
 }
 if(sources.children.length)actions.append(details);
 if(p.review_status)summary.insertAdjacentHTML('afterbegin','<span class="hw-review-tag">Prüfung offen</span>');
 summary.append(actions);
 if(image)info.append(image);
 info.append(summary,facts);
 entry.replaceChildren(info,sources);
 if(typeof pagesData!=='undefined'&&!p.review_status&&body.id==='hp-detail-body'){
   pagesData.then(snapshot=>hpVariantLinks(snapshot,p,facts,body));
 }
}
function hpVariantLinks(snapshot,p,facts,body){
 if(!body.isConnected||body.dataset.productId!==p.id||!facts.isConnected)return;
 if(hw.page==='vorhaben')return;
 const family=snapshot.catalogue.filter(({product:v})=>v.producer===p.producer&&v.family===p.family&&v.origin_region==='CH'&&v.origin_status!=='Quellenkonflikt');
 if(family.length<2)return;
 // Keep the quick switch inside the active search. The separate comparison page shows the entire family.
 const all=facts.querySelector('.hw-reference a');
 if(all)all.textContent='Alle '+num(family.length)+' Ausführungen vergleichen ↗';
 const params=hpParams();
 params.set('page','1');
 // The article search is the entry point into the family, even when only one article number matches.
 params.set('q','');
 const matching=pagesSearch({...snapshot,catalogue:family},params,true);
 const also=matching.items.map(row=>row.product);
 if(also.length<2||!also.some(v=>v.id===p.id))return;
 const set=document.createElement('div');set.className='hp-variant-links';
 set.innerHTML='<strong>'+(also.length===family.length?'Ausführungen':'Passende Ausführungen')+' · '+num(also.length)+'</strong>';
 const list=document.createElement('div');
 also.sort((a,b)=>(a.width_mm||a.deck_width_mm||0)-(b.width_mm||b.deck_width_mm||0)||(a.height_mm||a.thickness_mm||0)-(b.height_mm||b.thickness_mm||0));
 const selected=also.findIndex(v=>v.id===p.id);
 const sameGrade=also.every(o=>o.grade===p.grade),sameOrigin=also.every(o=>o.origin_region===p.origin_region);
 const sameWood=also.every(o=>o.species?.join('/')===p.species?.join('/'));
 const start=Math.max(0,Math.min(selected-3,also.length-9));
 for(const v of also.slice(start,start+9)){
   const b=document.createElement('button');b.type='button';
   const d=productCompactDimensions(v,v.presentation.type_ids[0]);
   const grade=sameGrade?'':v.grade;
   const country=sameOrigin?'':v.origin_region||'Herkunft offen';
   b.textContent=[d.open?v.manufacturer_article_number||'Auf Anfrage':d.value,grade,sameWood?'':v.species?.join('/'),country].filter(Boolean).join(' · ');
   b.setAttribute('aria-pressed',String(v.id===p.id));
   b.title=[v.manufacturer_article_number,v.grade,v.species?.join('/'),v.surface].filter(Boolean).join(' · ');
   b.addEventListener('click',async()=>{
     if(v.id===p.id)return;
     const visible=body.closest('.hp-grid')?.querySelector('[data-hp-detail="'+CSS.escape(v.id)+'"]');
     if(visible && visible.closest('.hp-card').getBoundingClientRect().top===body.closest('.hp-grid').querySelector('[data-hp-detail][aria-expanded=true]').closest('.hp-card')?.getBoundingClientRect().top){
       document.querySelector('[data-hp-detail][aria-expanded=true]')?.setAttribute('aria-expanded','false');
       visible.setAttribute('aria-expanded','true');
     }
     await window.showProducerProduct(v.id,body);
     if(body.dataset.productId===v.id)body.querySelector('h2')?.focus({preventScroll:true});
   });
   list.append(b);
 }
 set.append(list);if(all)all.closest('.hw-reference').before(set);else facts.prepend(set);
}
async function hpSave(id,button){return pagesToggleSaved(id,button);}
async function hpSaveFullProject(id,button){
 if(hp.saving)return;const row=[...hp.items,...hp.mapRows].find(r=>r.product.id===id);if(!row)return;
 const key=hpPositionKey(row.matched_type_id),revision=v2Revision;
 let p=hpSavedPosition(row.matched_type_id);
 if(!p)p=v2.positions.find(p=>p.type_id===row.matched_type_id&&p.component_id===hpComponent()&&p.layer_id===hpLayer()&&JSON.stringify(p.dimensions)===JSON.stringify(hp.dimensions)&&p.species===hp.species&&p.producer_product_ids.includes(id));
 const existing=!!p;
 if(!p){if(v2.positions.length>=80)return toast('Bis zu 80 Positionen je Vorhaben.');p=v2NewPosition(row.matched_type_id);const ctx=row.matched_context||{component_id:hpComponent(),layer_id:hpLayer()};p.component_id=ctx.component_id;p.layer_id=ctx.layer_id;p.dimensions={...hp.dimensions};if(!['gte','eq'].includes(hp.lengthOperator))delete p.dimensions.length_mm;p.species=hp.species;p.origin_goal='swiss';p.title=(hpBrowse()?'':mpContextText(p)+' · ')+v2Spec(p.type_id).label;}
 else p=structuredClone(p);
 const selected=p.producer_product_ids.includes(id);if(!selected&&p.producer_product_ids.length>=12)return toast('Bis zu zwölf Produkte je Position merken.');
 p.producer_product_ids=selected?p.producer_product_ids.filter(x=>x!==id):[...p.producer_product_ids,id];
 const next=structuredClone(v2);if(existing)next.positions[next.positions.findIndex(x=>x.id===p.id)]=p;else next.positions.push(p);
 hp.saving=true;button.disabled=true;
 try{
  const response=await fetch('/api/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)}),out=await response.json();if(!response.ok)throw Error(out.error);
  if(v2Revision!==revision)throw Error('Das Vorhaben wurde zwischenzeitlich geändert. Bitte erneut merken.');
  v2=out.project;v2Active=p.id;hp.positions.set(key,p.id);v2Persist();
  const material=document.querySelector('[data-v2="entry-mode"][data-mode="material"]');if(material)material.innerHTML=`Material gezielt prüfen <span>${v2.positions.length}</span>`;
  const message=selected?'Produkt aus der Position entfernt.':`Für «${p.title}» gemerkt. ${v2.positions.length} Materialpositionen im Vorhaben.`;
  const status=$('#hp-saved-status');if(status)status.textContent=message;toast(message);
  document.querySelectorAll('[data-hp-save]').forEach(b=>{const r=[...hp.items,...hp.mapRows].find(x=>x.product.id===b.dataset.hpSave),saved=r&&hpSavedPosition(r.matched_type_id)?.producer_product_ids.includes(r.product.id);b.setAttribute('aria-pressed',String(!!saved));b.querySelector('span').textContent=saved?'✓':'+';b.setAttribute('aria-label',saved?'Aus der Merkliste entfernen':'Zur Merkliste hinzufügen');b.querySelector('.hp-save-tip').textContent=saved?'Aus der Merkliste entfernen':'Zur Merkliste hinzufügen';});
 }catch(e){toast('Nicht gespeichert: '+e.message);}finally{hp.saving=false;button.disabled=false;}
}


document.addEventListener('submit',event=>{if(event.target.id==='hp-search-form'){event.preventDefault();hpReadFilters();}});
document.addEventListener('input',event=>{
 const id=event.target.id;if(!['hp-length-min','hp-length-max','hp-range-from','hp-range-to'].includes(id))return;
 let [lo,hi]=hp.draftRange;const value=Math.max(0,Math.min(12000,Number(event.target.value)||0));if(['hp-length-min','hp-range-from'].includes(id))lo=Math.min(value,hi);else hi=Math.max(100,value,lo);hp.draftRange=[lo,hi];hpUpdateRange();
});
document.addEventListener('input',event=>{
 if(event.target.closest('#hp-search-form,#hp-length-panel,#hp-dimensions'))hpSyncSubmit();
});
document.addEventListener('change',event=>{
 if(event.target.id==='hp-maker-select'&&hpSyncSubmit())hpReadFilters();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&!event.defaultPrevented&&event.target.matches('#hp-length-panel input,#hp-dimensions input')){
   event.preventDefault();event.target.closest('.hp-dropdown').querySelector('[data-hp-apply]').click();
 }
});
document.addEventListener('click',event=>{
 const b=event.target.closest('button');const marker=event.target.closest('[data-hp-map-cluster]');
 if(marker){
   const index=Number(marker.dataset.hpMapCluster);
   if(hp.mapPoint===index){if(hp.mapDetail)hpMapBack();else{hwGeo.home();hpLoadMapPoint(null);}}
   else hpLoadMapPoint(index);
   return;
 }
 if(!b){
   const card=event.target.closest('.hp-card[data-hp-product]');
   if(card&&!event.target.closest('a,input,select'))card.querySelector('.hp-card-open')?.click();
   return;
 }
 if(b.hasAttribute('data-only-new')){
   hp.newOnly=!hp.newOnly; b.setAttribute('aria-pressed',String(hp.newOnly));hp.page=1;hpLoad();return;
 }
 if(b.hasAttribute('data-hp-type'))hpChooseType(b.dataset.hpType);
 if(b.hasAttribute('data-hp-gaps')){hp.emptyShown=!hp.emptyShown;hpRenderTypes(false);document.querySelector('[data-hp-gaps]')?.focus({preventScroll:true});if(hp.emptyShown){const list=$('#hp-types'),extra=list.querySelector('.hp-types-extra');list.scrollTo({left:Math.max(0,extra.offsetLeft-list.offsetLeft-120),behavior:'smooth'});}}
 if(b.hasAttribute('data-hp-group')){hp.group=b.dataset.hpGroup;hp.groupLabel=b.textContent;hp.page=1;hpLoad();}
 if(b.hasAttribute('data-hp-apply')){
   event.preventDefault();
   const panel=b.closest('.hp-dropdown');
   if(hpSyncSubmit())hpReadFilters();
   else panel.hidePopover();
   if(!panel.matches(':popover-open'))document.querySelector('#hp-search-form [popovertarget="'+panel.id+'"]')?.focus({preventScroll:true});
   return;
 }
 if(b.hasAttribute('data-hp-wood')){const s=b.dataset.hpWood;hp.draftWoods=hp.draftWoods.includes(s)?hp.draftWoods.filter(v=>v!==s):[...hp.draftWoods,s];hpUpdateSpecies();}
 if(b.hasAttribute('data-hp-woods-reset')){hp.draftWoods=[];hpUpdateSpecies();}
 if(b.hasAttribute('data-hp-length-reset')){hp.draftRange=[0,12000];hpUpdateRange();}
 if(b.matches('[data-hp-wood],[data-hp-woods-reset],[data-hp-length-reset]'))hpSyncSubmit();
 if(b.dataset.hpClear){const key=b.dataset.hpClear;if(key==='area')hp.areaActive=false;else if(key.startsWith('dim-')){
   delete hp.dimensions[key.slice(4)];hpRenderNeed();
 }else if(key==='length'){delete hp.dimensions.length_mm;hp.lengthUpper=null;hp.lengthOperator='gte';}else hp[key]='';hpResetDraft();hpUpdateSpecies();hpUpdateRange();if(key==='producer')$('#hp-maker-select').value='';hp.page=1;hwUpdateArea();hpLoad();}
 if(b.dataset.hpResultView){
  if(hw.page==='karte'&&b.dataset.hpResultView==='list'){location.hash='produkte';return;}
   if(hp.resultView===b.dataset.hpResultView)return;
   hpCloseDetail();hp.mapTicket++;hp.mapPoint=null;hp.mapDetail=null;
   if(b.dataset.hpResultView==='map'){hp.page=1;hp.mapPage=1;hp.resultView='map';hpLoad();}
  hp.resultView=b.dataset.hpResultView;
  document.querySelectorAll('[data-hp-result-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
   if(hp.resultView==='list')hpRenderResultMap();
 }
 if(b.dataset.hpView){hpCloseDetail();setProductMediaMode(b.dataset.hpView);document.querySelectorAll('[data-hp-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#hp-grid').innerHTML=hp.items.map(hpCard).join('');if(hp.resultView==='map'){if(hp.mapDetail)hpMapDetail(hp.mapDetail);else hpRenderMapRail();}}
 if(b.dataset.hpPage){
   hp.page=Number(b.dataset.hpPage);
   const requested=hp.page;
   hpLoad().then(()=>{
     if(hp.page!==requested||hp.resultView!=='list')return;
     const status=$('#hp-status');
     if(!status||status.getClientRects().length===0)return;
     status.scrollIntoView({block:'start'});
     $('#hp-grid .hp-card-open')?.focus({preventScroll:true});
   });
 }
 if(b.dataset.hpMapPage)hpLoadMapPoint(hp.mapPoint,Number(b.dataset.hpMapPage));
 if(b.hasAttribute('data-hp-map-all')){hwGeo.home();hpLoadMapPoint(null);}
 if(b.hasAttribute('data-hp-map-back'))hpMapBack();
 if(b.dataset.hpMapDetail)hpMapDetail(b.dataset.hpMapDetail);
 if(b.dataset.hpDetail)hpDetail(b);
 if(b.hasAttribute('data-hp-close')){const selected=document.querySelector('[data-hp-detail][aria-expanded="true"]');hpCloseDetail();selected?.focus({preventScroll:true});selected?.scrollIntoView({block:'nearest'});}
 if(b.dataset.hpSave)hpSave(b.dataset.hpSave,b);
 if(b.hasAttribute('data-hp-retry'))hpLoad();
});
document.addEventListener('keydown',event=>{const marker=event.target.closest('.hp-result-marker');if(marker&&['Enter',' '].includes(event.key)){event.preventDefault();marker.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
// Retain each menu's opening placement relative to its own trigger. Scrolling
// moves both together; it must not close the menu or pin it to the viewport.
const hpDropdownAnchors=new WeakMap();
function hpPlaceDropdown(panel,trigger){
 if(!panel||!trigger)return;
 const r=trigger.getBoundingClientRect(),left=Math.max(12,Math.min(r.left,innerWidth-panel.offsetWidth-12)),top=Math.max(12,Math.min(r.bottom+8,innerHeight-panel.offsetHeight-12));
 panel.style.margin='0';panel.style.left=left+'px';panel.style.top=top+'px';
 hpDropdownAnchors.set(panel,{trigger,x:left-r.left,y:top-r.bottom});
}
function hpFollowDropdowns(resize=false){
 document.querySelectorAll('.hp-dropdown:popover-open').forEach(panel=>{
  const anchor=hpDropdownAnchors.get(panel);if(!anchor)return;
  if(!anchor.trigger.isConnected){panel.hidePopover();return;}
  if(resize){hpPlaceDropdown(panel,anchor.trigger);return;}
  const r=anchor.trigger.getBoundingClientRect();panel.style.left=(r.left+anchor.x)+'px';panel.style.top=(r.bottom+anchor.y)+'px';
 });
}
document.addEventListener('click',event=>{const b=event.target.closest('[popovertarget]');if(!b)return;requestAnimationFrame(()=>{const panel=$('#'+CSS.escape(b.getAttribute('popovertarget')));if(panel?.classList.contains('hp-dropdown')&&panel.matches(':popover-open'))hpPlaceDropdown(panel,b);});});

// Native popovers keep Escape, outside-click dismissal and keyboard focus behavior.
// Position the explanation beside its trigger without covering the selected product.
document.addEventListener('click',event=>{
 const trigger=event.target.closest('[popovertarget]');if(!trigger)return;
 requestAnimationFrame(()=>{
  const bubble=document.getElementById(trigger.getAttribute('popovertarget'));
  if(!bubble?.matches(':popover-open')||!bubble.classList.contains('hp-info-popover'))return;
  const r=trigger.getBoundingClientRect();bubble.style.margin='0';
  bubble.style.left=Math.max(16,Math.min(r.left,innerWidth-bubble.offsetWidth-16))+'px';
  bubble.style.top=Math.max(16,Math.min(r.bottom+10,innerHeight-bubble.offsetHeight-16))+'px';
 });
});

// Fine pointers reveal the action only after dwelling. Scrolling cancels it;
// keyboard focus, an opened card and touch input expose it immediately.
let hpDwellTimer=null,hpDwellCard=null,hpScrollTimer=null,hpLastPointer=null;
function hpCancelDwell(){clearTimeout(hpDwellTimer);hpDwellTimer=null;hpDwellCard=null;document.querySelectorAll('.hp-actions-ready').forEach(c=>c.classList.remove('hp-actions-ready'));}
document.addEventListener('pointermove',event=>{
 if(event.pointerType!=='mouse')return;hpLastPointer={x:event.clientX,y:event.clientY};clearTimeout(hpScrollTimer);const card=event.target.closest?.('.hp-card');
 if(!card){if(hpDwellCard)hpCancelDwell();return;}
 if(hpDwellCard===card)return;hpCancelDwell();hpDwellCard=card;hpDwellTimer=setTimeout(()=>{if(card.isConnected)card.classList.add('hp-actions-ready');},450);
});
document.addEventListener('pointerout',event=>{if(!event.relatedTarget)hpLastPointer=null;if(hpDwellCard&&!hpDwellCard.contains(event.relatedTarget))hpCancelDwell();});
document.addEventListener('scroll',()=>{hpCancelDwell();clearTimeout(hpScrollTimer);hpScrollTimer=setTimeout(()=>{if(!hpLastPointer)return;const card=document.elementFromPoint(hpLastPointer.x,hpLastPointer.y)?.closest('.hp-card');if(!card||!card.matches(':hover'))return;hpDwellCard=card;hpDwellTimer=setTimeout(()=>{if(card.isConnected)card.classList.add('hp-actions-ready');},450);},220);},true);
