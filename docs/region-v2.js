/* A project's chosen area is a question for every source, not an origin claim. */
'use strict';

const v2RegionCountries={CH:'Schweiz',DE:'Deutschland',AT:'Österreich',FR:'Frankreich',IT:'Italien',LI:'Liechtenstein'};
const v2RegionPresets=[
 {id:'zentralschweiz',label:'Zentralschweiz',codes:['LU','NW','OW','SZ','UR','ZG'],kind:'BFS-Grossregion'},
 {id:'nordwestschweiz',label:'Nordwestschweiz',codes:['AG','BL','BS'],kind:'BFS-Grossregion'},
 {id:'genferseeregion',label:'Genferseeregion',codes:['GE','VD','VS'],kind:'BFS-Grossregion'},
 {id:'espace_mittelland',label:'Espace Mittelland',codes:['BE','FR','JU','NE','SO'],kind:'BFS-Grossregion'},
 {id:'zuerich',label:'Grossregion Zürich',codes:['ZH'],kind:'BFS-Grossregion'},
 {id:'ostschweiz',label:'Ostschweiz',codes:['AI','AR','GL','GR','SG','SH','TG'],kind:'BFS-Grossregion'},
 {id:'tessin',label:'Tessin',codes:['TI'],kind:'BFS-Grossregion'},
 {id:'innerschweiz',label:'Innerschweiz',codes:['LU','NW','OW','SZ','UR','ZG'],kind:'definierte Variante'},
 {id:'romandie_approx',label:'Romandie · kantonale Näherung',codes:['FR','GE','JU','NE','VD','VS'],kind:'Näherung'}
];
const v2RegionSearchUrl='https://api3.geo.admin.ch/rest/services/ech/SearchServer';
const v2RegionSearchSource=v2RegionSearchUrl;
let v2RegionDraftMode='';
let v2RegionDraftAgainst=null;
let v2RegionSearchResults={site:[],center:[]};
let v2RegionSearchPending={site:false,center:false};
let v2RegionEditorOpen=false;

function v2RegionEscape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function v2RegionMode(scope){return scope?.preset_id?'preset':scope?.mode||'country';}
function v2RegionLabel(scope){
 if(!scope)return 'Schweiz (Voreinstellung)';
 if(scope.mode==='country')return v2RegionCountries[scope.country_code]||scope.label||scope.country_code||'Land offen';
 if(scope.mode==='preset')return v2RegionPresets.find(x=>x.id===scope.preset_id)?.label||scope.label||'Region offen';
 if(scope.mode==='radius')return `${Number(scope.radius_km)||0} km Luftlinie um ${scope.center?.label||'gewählten Ort'}`;
 if(scope.mode==='reference_site')return `Bezugspunkt ${scope.center?.label||'gewählter Ort'} · ohne Gebietsgrenze`;
 if(scope.mode==='cantons'){
  const preset=v2RegionPresets.find(x=>x.id===scope.preset_id);
  if(preset)return preset.label;
  const codes=scope.canton_codes||[];
  return codes.length===1?(cantons?.[codes[0]]||codes[0]):`${codes.length} Kantone: ${codes.join(', ')}`;
 }
 return scope.label||'Region offen';
}
function v2RegionSelectedPreset(scope){return v2RegionPresets.find(x=>x.id===scope?.preset_id)||v2RegionPresets[0];}
function v2RegionPointLabel(point){return point?.label?`<span class="v2-region-selected-place"><strong>${v2RegionEscape(point.label)}</strong><small>Ort gewählt · ${Number(point.lat).toFixed(4)}° N, ${Number(point.lon).toFixed(4)}° E</small></span>`:'<span class="v2-region-selected-place is-empty">Noch kein Ort gewählt</span>';}
function v2RegionPlaceSearch(target,title,point){
 return `<div class="v2-region-place"><div class="v2-region-place-head"><label for="v2-region-search-${target}">${title}</label>${v2RegionPointLabel(point)}</div><div class="v2-region-search-row"><input id="v2-region-search-${target}" data-region-input="search" type="search" maxlength="120" placeholder="Adresse, Gemeinde oder PLZ suchen" autocomplete="off"><button class="subtle-button" type="button" data-region-action="search" data-region-target="${target}">Ort suchen</button></div><div id="v2-region-search-results-${target}" class="v2-region-search-results" role="status" aria-live="polite"></div><p class="v2-region-place-note">Städte und Anbieterorte sind lokal verfügbar. Weitere Orte sucht swisstopo online.</p></div>`;
}
function v2RegionEditor(scope,projectSite){
 if(v2RegionDraftMode&&v2RegionDraftAgainst!==scope){v2RegionDraftMode='';v2RegionDraftAgainst=null;}
 const active=v2RegionDraftMode||v2RegionMode(scope),preset=v2RegionSelectedPreset(scope);
 const countries=Object.entries(v2RegionCountries).map(([code,name])=>`<option value="${code}" ${code===(scope?.country_code||'CH')?'selected':''}>${v2RegionEscape(name)}</option>`).join('');
 const modes=[['country','Ganzes Land'],['preset','Bekannte Region'],['cantons','Kantone wählen'],['radius','Umkreis'],['reference_site','Nur Standort']];
 const modeInputs=modes.map(([id,label])=>`<label class="v2-region-mode ${id===active?'is-active':''}"><input type="radio" name="v2-region-mode" value="${id}" data-region-input="mode" ${id===active?'checked':''}><span>${label}</span></label>`).join('');
 const cantonList=Object.entries(cantons).filter(([code])=>code!=='CH').sort((a,b)=>a[1].localeCompare(b[1],'de-CH'));
 let controls='';
 if(active==='country')controls=`<div class="v2-region-control"><label for="v2-region-country">Land</label><select id="v2-region-country" data-region-input="country">${countries}</select><p>Für Schweizer Holzprodukte ist die Datenabdeckung in der Schweiz am breitesten. Ein anderes Land bleibt als persönliche Gebietsdefinition möglich.</p></div>`;
 else if(active==='preset')controls=`<div class="v2-region-control"><label for="v2-region-preset">Region</label><select id="v2-region-preset" data-region-input="preset">${v2RegionPresets.map(x=>`<option value="${x.id}" ${x.id===preset.id?'selected':''}>${v2RegionEscape(x.label)}</option>`).join('')}</select><p><strong>${v2RegionEscape(preset.kind)}:</strong> ${preset.codes.map(code=>`${v2RegionEscape(cantons?.[code]||code)} (${code})`).join(', ')}.</p>${preset.id==='romandie_approx'?'<p class="v2-region-caution">Nur kantonale Näherung: Französischsprachige Gebiete von Bern fehlen. Deutschsprachige Teile von Freiburg und Wallis sind eingeschlossen. Keine exakte Sprachgrenze.</p>':''}${preset.id==='innerschweiz'?'<p class="v2-region-caution">Hier als die sechs Kantone der Zentralschweiz definiert; andere Abgrenzungen sind möglich.</p>':''}<a href="https://dam-api.bfs.admin.ch/hub/api/dam/assets/32227045/master" target="_blank" rel="noopener noreferrer">BFS-Definition der Grossregionen ↗</a></div>`;
 else if(active==='cantons')controls=`<div class="v2-region-control"><p class="v2-region-control-lead">Wähle einen oder mehrere Kantone. Die Auswahl ist die Gebietsgrenze für diese Recherche, kein Nachweis zur Herkunft einzelner Lieferungen.</p><div class="v2-region-canton-grid">${cantonList.map(([code,name])=>`<label class="v2-region-canton ${scope?.mode==='cantons'&&!scope.preset_id&&scope.canton_codes?.includes(code)?'is-active':''}"><input type="checkbox" data-region-input="canton" value="${code}" ${scope?.mode==='cantons'&&!scope.preset_id&&scope.canton_codes?.includes(code)?'checked':''}><span>${v2RegionEscape(name)} <small>${code}</small></span></label>`).join('')}</div></div>`;
 else if(active==='radius')controls=`<div class="v2-region-control"><div class="v2-region-radius-line"><label for="v2-region-radius-km">Umkreis in km <span>(Luftlinie)</span></label><input id="v2-region-radius-km" data-region-input="radius" type="number" inputmode="decimal" min="1" max="20000" step="1" value="${v2RegionEscape(scope?.mode==='radius'?scope.radius_km:50)}"></div>${v2RegionPlaceSearch('center','Mittelpunkt',scope?.mode==='radius'?scope.center:null)}${projectSite?`<button type="button" class="text-button v2-region-use-site" data-region-action="use-site">Bauort «${v2RegionEscape(projectSite.label)}» als Mittelpunkt verwenden ↗</button>`:''}<p class="v2-region-caution">Der Umkreis ist eine Luftlinie. Eine CO₂- oder Transportberechnung braucht zusätzlich belegte Wege und Verkehrsmittel.</p></div>`;
 else if(active==='reference_site')controls=`<div class="v2-region-control"><p class="v2-region-control-lead">Ein einzelner Ort ist ein Bezugspunkt. Ohne Land, Kantone oder Radius gibt es keine eindeutige Grenze für «innerhalb der Region».</p>${v2RegionPlaceSearch('center','Bezugspunkt',scope?.mode==='reference_site'?scope.center:null)}${projectSite?`<button type="button" class="text-button v2-region-use-site" data-region-action="use-site">Bauort «${v2RegionEscape(projectSite.label)}» als Bezugspunkt verwenden ↗</button>`:''}</div>`;
 const draftNotice=v2RegionDraftMode?`<p class="v2-region-draft" role="status">Diese Wahl ist noch unvollständig. Bis ${active==='cantons'?'mindestens ein Kanton':'ein Ort'} gewählt ist, gilt weiterhin: <strong>${v2RegionEscape(v2RegionLabel(scope))}</strong>.</p>`:'';
 return `<section class="v2-region-editor" aria-labelledby="v2-region-title"><details class="v2-region-disclosure" ${v2RegionEditorOpen?'open':''}><summary><span><span class="eyebrow">GEBIET FÜR DIESES VORHABEN</span><strong id="v2-region-title">${v2RegionEscape(v2RegionLabel(scope))}</strong></span><span class="v2-region-edit">Gebiet ändern <span aria-hidden="true">⌄</span></span></summary><div class="v2-region-editor-body"><p class="v2-region-intro">Diese Definition ordnet Standorte und Recherchetreffer ein. Sie belegt weder die Rohholzherkunft noch das Lieferlos eines Artikels.</p><div class="v2-region-modes" role="group" aria-label="Gebiet definieren">${modeInputs}</div>${controls}${draftNotice}<div class="v2-region-site"><div><h3>Bauort <span>optional</span></h3><p>Er dient als Bezug für Entfernungen. Er ändert die gewählte Gebietsgrenze nicht automatisch.</p></div>${v2RegionPlaceSearch('site','Adresse oder Ort des Vorhabens',projectSite)}${projectSite?'<button class="text-button" type="button" data-region-action="clear-site">Bauort entfernen</button>':''}</div></div></details></section>`;
}

function v2RegionCommit(scope){
 v2.region_scope=scope;
 v2.canton=scope.mode==='cantons'&&scope.canton_codes?.length===1?scope.canton_codes[0]:'';
 v2RegionDraftMode='';
 v2RegionDraftAgainst=null;
 v2Persist();
 renderWorkspaceV2();
}
function v2RegionHandleInput(event){
 const el=event.target;if(!el?.dataset?.regionInput)return false;
 v2RegionEditorOpen=true;
 if(event.type==='input')return true;
 const kind=el.dataset.regionInput;
 if(kind==='search')return true;
 if(kind==='mode'){
  if(el.value==='radius'&&document.querySelector('#hw-area-active'))document.querySelector('#hw-area-active').checked=true;
  const mode=el.value;
  if(mode==='country')v2RegionCommit({mode:'country',country_code:v2.region_scope?.country_code||'CH'});
  else if(mode==='preset')v2RegionCommit({mode:'preset',preset_id:v2.region_scope?.preset_id||'zentralschweiz'});
  else if(mode==='cantons'){
   if(v2.region_scope?.mode==='cantons'&&!v2.region_scope.preset_id)v2RegionCommit(v2.region_scope);
   else{v2RegionDraftMode='cantons';v2RegionDraftAgainst=v2.region_scope;renderWorkspaceV2();}
  }
  else if(mode==='radius'||mode==='reference_site'){
   if(v2.region_scope?.mode===mode)v2RegionCommit(v2.region_scope);
   else if(v2.project_site){v2RegionCommit(mode==='radius'?{mode,center:v2.project_site,radius_km:50}:{mode,center:v2.project_site});}
   else{v2RegionDraftMode=mode;v2RegionDraftAgainst=v2.region_scope;renderWorkspaceV2();}
  }
  return true;
 }
 if(kind==='country'){v2RegionCommit({mode:'country',country_code:el.value});return true;}
 if(kind==='preset'){v2RegionCommit({mode:'preset',preset_id:el.value});return true;}
 if(kind==='canton'){
  const codes=[...document.querySelectorAll('[data-region-input="canton"]:checked')].map(x=>x.value);
  if(codes.length)v2RegionCommit({mode:'cantons',canton_codes:codes,label:codes.join(', ')});
  else{el.checked=true;toast('Mindestens ein Kanton muss gewählt bleiben.');}
  return true;
 }
 if(kind==='radius'){
  const radius=Number(el.value);
  if(!Number.isFinite(radius)||radius<=0||radius>20000){toast('Bitte einen Umkreis zwischen 1 und 20 000 km eingeben.');return true;}
  const center=v2.region_scope?.mode==='radius'?v2.region_scope.center:v2.project_site;
  if(center){v2.region_scope={mode:'radius',center,radius_km:radius};v2Persist();}
  else{v2RegionDraftMode='radius';v2RegionDraftAgainst=v2.region_scope;}
  return true;
 }
 return false;
}

function v2RegionPlainLabel(value){
 const text=String(value??'');
 if(typeof DOMParser==='undefined')return text.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 return (new DOMParser().parseFromString(text,'text/html').body.textContent||'').replace(/\s+/g,' ').trim();
}
function v2RegionRenderSearch(target,message=''){
 const host=document.getElementById(`v2-region-search-results-${target}`);if(!host)return;
 const results=v2RegionSearchResults[target]||[];
 host.innerHTML=message?`<p class="v2-region-search-message">${v2RegionEscape(message)}</p>`:results.length?`<ul>${results.map((row,index)=>`<li><button type="button" data-region-action="choose-place" data-region-target="${target}" data-region-index="${index}"><strong>${v2RegionEscape(row.label)}</strong><small>${v2RegionEscape(row.origin||'swisstopo-Ort')}</small></button></li>`).join('')}</ul>`:'<p class="v2-region-search-message">Keine passenden Orte gefunden. Bitte einen genaueren Suchbegriff eingeben.</p>';
}
async function v2RegionSearch(target){
 const field=document.getElementById(`v2-region-search-${target}`);
 const query=field?.value.trim()||'';
 if(query.length<3){v2RegionRenderSearch(target,'Mindestens drei Zeichen eingeben.');return;}

 const norm=s=>String(s).toLowerCase().replace(/ue/g,'ü').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
 const local=offlineCatalogue.hausschnitt.beispielorte.map(o=>({label:o.name,origin:'Stadtzentrum · Näherung',source:'Ortsliste Holzwege',lat:o.lat,lon:o.lon}));
 for(const p of offlineCatalogue.providers)for(const a of p.sites||[])if(a.locality&&a.lat&&a.lon&&!local.some(b=>b.label===a.locality&&b.zip===a.postal_code))local.push({label:a.locality,zip:a.postal_code,lat:a.lat,lon:a.lon,origin:'Ortspunkt · '+a.postal_code,source:a.coordinate_source});
 const matches=local.filter(b=>norm(b.label).startsWith(norm(query))||String(b.zip||'').startsWith(query));
 if(matches.length&&norm(query)){v2RegionSearchResults[target]=matches.slice(0,8);v2RegionRenderSearch(target);return;}
 if(v2RegionSearchPending[target])return;
 v2RegionSearchPending[target]=true;v2RegionRenderSearch(target,'Suche Orte …');
 const button=document.querySelector(`[data-region-action="search"][data-region-target="${target}"]`);if(button)button.disabled=true;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const url=new URL(v2RegionSearchUrl);url.searchParams.set('searchText',query);url.searchParams.set('type','locations');url.searchParams.set('origins','address,gg25,zipcode');url.searchParams.set('sr','4326');url.searchParams.set('limit','8');
  const response=await fetch(url.href,{signal:controller.signal});if(!response.ok)throw Error(`Ortssuche antwortet mit ${response.status}`);
  const payload=await response.json();
  v2RegionSearchResults[target]=(Array.isArray(payload.results)?payload.results:[]).map(row=>{
   const attrs=row.attrs||{},lat=Number(attrs.lat),lon=Number(attrs.lon);
   return {label:v2RegionPlainLabel(attrs.label||attrs.detail||row.label).slice(0,160),lat,lon,origin:String(attrs.origin||''),source:v2RegionSearchSource};
  }).filter(row=>row.label&&Number.isFinite(row.lat)&&Number.isFinite(row.lon)).slice(0,8);
  v2RegionRenderSearch(target);
 }catch(error){v2RegionSearchResults[target]=[];v2RegionRenderSearch(target,error.name==='AbortError'?'Ortssuche hat zu lange gedauert. Später erneut versuchen.':'Ort online nicht erreichbar. Lokal verfügbar sind z. B. Zürich, Bern, Luzern und Chur.');}
 finally{clearTimeout(timeout);v2RegionSearchPending[target]=false;if(button?.isConnected)button.disabled=false;}
}
async function v2RegionHandleClick(event){
 const button=event.target.closest?.('[data-region-action]');if(!button)return false;
 const action=button.dataset.regionAction;
 if(action==='search'){await v2RegionSearch(button.dataset.regionTarget);return true;}
 if(action==='choose-place'){
  const target=button.dataset.regionTarget,row=v2RegionSearchResults[target]?.[Number(button.dataset.regionIndex)];
  if(!row)return true;
  const radius=document.getElementById('v2-region-radius-km');if(radius&&!radius.reportValidity())return true;
  const point={label:row.label,lat:row.lat,lon:row.lon,source:row.source};
  if(target==='site'){
   v2.project_site=point;
   if(v2RegionDraftMode==='radius')v2.region_scope={mode:'radius',center:point,radius_km:Number(document.getElementById('v2-region-radius-km')?.value)||50};
   if(v2RegionDraftMode==='reference_site')v2.region_scope={mode:'reference_site',center:point};
   if(v2RegionDraftMode)v2.canton='';
   v2RegionDraftMode='';v2RegionDraftAgainst=null;v2Persist();renderWorkspaceV2();
  }else{
   const mode=v2RegionDraftMode||v2RegionMode(v2.region_scope);
   if(mode==='radius')v2RegionCommit({mode:'radius',center:point,radius_km:Number(document.getElementById('v2-region-radius-km')?.value)||50});
   else if(mode==='reference_site'){
    v2.project_site=v2.project_site||point;
    v2RegionCommit({mode:'reference_site',center:point});
   }
  }
  return true;
 }
 if(action==='use-site'){
  if(!v2.project_site)return true;
  const mode=v2RegionDraftMode||v2RegionMode(v2.region_scope);
  if(mode==='radius')v2RegionCommit({mode:'radius',center:v2.project_site,radius_km:Number(document.getElementById('v2-region-radius-km')?.value)||50});
  else if(mode==='reference_site')v2RegionCommit({mode:'reference_site',center:v2.project_site});
  return true;
 }
 if(action==='clear-site'){
  v2.project_site=null;v2Persist();renderWorkspaceV2();return true;
 }
 return false;
}

document.addEventListener('change',v2RegionHandleInput);
document.addEventListener('toggle',event=>{if(event.target?.isConnected&&event.target.matches?.('.v2-region-disclosure'))v2RegionEditorOpen=event.target.open;},true);
document.addEventListener('click',event=>{if(event.target.closest?.('[data-region-action]'))v2RegionHandleClick(event);});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&event.target?.dataset?.regionInput==='search'){
  event.preventDefault();v2RegionSearch(event.target.id.endsWith('-site')?'site':'center');
 }
});
