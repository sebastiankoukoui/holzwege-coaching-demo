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
let v2RegionDraft=null;
const v2RegionModes=[['country','Ganze Schweiz'],['preset','Region'],['cantons','Kantone'],['radius','Umkreis']];
let v2RegionSearchResults={site:[],center:[]};
const v2RegionSearchRequests={};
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
function v2RegionPointLabel(point){
 return point?.label?`<strong class="v2-region-selected-place">${v2RegionEscape(point.label)}</strong>`:'';
}
function v2RegionPlaceSearch(target,title,point){
 return `<div class="v2-region-place"><div class="v2-region-place-head"><label for="v2-region-search-${target}">${title}</label>${v2RegionPointLabel(point)}</div>
 <div class="v2-region-search-row"><input id="v2-region-search-${target}" data-region-input="search" type="search" maxlength="120" placeholder="${point?'Anderen Ort suchen':'Adresse, Ort oder PLZ'}" autocomplete="off"><button class="subtle-button" type="button" data-region-action="search" data-region-target="${target}">Suchen</button></div>
 <div id="v2-region-search-results-${target}" class="v2-region-search-results" role="status" aria-live="polite"></div>
 <p class="v2-region-place-note">Fehlt der Ort in der lokalen Liste, sucht swisstopo online.</p></div>`;
}
function v2RegionFields(scope,site){
 let controls='';
 const mode=v2RegionMode(scope);
 if(mode==='preset'){
  const preset=v2RegionSelectedPreset(scope);
  controls=`<label for="v2-region-preset">Region wählen</label><select id="v2-region-preset" data-region-input="preset">${v2RegionPresets.map(p=>`<option value="${p.id}" ${p.id===preset.id?'selected':''}>${v2RegionEscape(p.label)}</option>`).join('')}</select><span class="hw-region-hint">Kantone · ${preset.codes.join(', ')}</span>`;
 }else if(mode==='cantons'){
  const names=Object.entries(cantons).filter(([code])=>code!=='CH').sort((a,b)=>a[1].localeCompare(b[1],'de-CH'));
  controls=`<span id="hw-canton-hint" class="hw-region-hint" role="status">Einen oder mehrere Kantone wählen</span>
  <div class="v2-region-canton-grid">${names.map(([code,name])=>`<label class="v2-region-canton"><input type="checkbox" data-region-input="canton" value="${code}" ${scope.canton_codes?.includes(code)?'checked':''}><span>${v2RegionEscape(name)}</span></label>`).join('')}</div>`;
 }else if(mode==='radius'){
  controls=`<div class="v2-region-radius-line"><label for="v2-region-radius-km">Umkreis in km <span>(Luftlinie)</span></label><input id="v2-region-radius-km" data-region-input="radius" type="number" inputmode="numeric" required min="1" max="20000" step="1" value="${v2RegionEscape(scope.radius_km)}"></div>
  ${v2RegionPlaceSearch('center','Mittelpunkt',scope.center)}
  ${site&&(site.lat!==scope.center?.lat||site.lon!==scope.center?.lon)?`<button type="button" class="text-button v2-region-use-site" data-region-action="use-site">Projektstandort «${v2RegionEscape(site.label)}» verwenden</button>`:''}`;
 }
 const location=`<div class="v2-region-site">${v2RegionPlaceSearch('site','Projekt auf der Karte markieren',site)}
 ${site?'<button class="text-button" type="button" data-region-action="clear-site">Projektstandort entfernen</button>':''}</div>`;
 return {controls,location};
}
function v2RegionEditor(scope,site){
 const {controls,location}=v2RegionFields(scope,site);
 return `<section class="v2-region-editor"><details class="v2-region-disclosure" ${v2RegionEditorOpen?'open':''}><summary>Gebiet · ${v2RegionEscape(v2RegionLabel(scope))}</summary>
 <div class="v2-region-editor-body"><div class="v2-region-modes">${v2RegionModes.map(([id,label])=>`<label class="v2-region-mode"><input type="radio" name="v2-region-mode" data-region-input="mode" value="${id}" ${id===v2RegionMode(scope)?'checked':''}>${label}</label>`).join('')}</div>${controls}${location}</div></details></section>`;
}
// In the popover, changes remain local to the draft until Übernehmen.
function v2RegionCommit(scope,site){
 if(v2RegionDraft){
  v2RegionDraft.scope=scope;v2RegionDraft.site=site;hwShowRegion();return;
 }
 v2.region_scope=scope;v2.project_site=site;
 v2.canton=scope.mode==='cantons'&&scope.canton_codes?.length===1?scope.canton_codes[0]:'';
 v2Persist();renderWorkspaceV2();
}
function v2RegionHandleInput(event){
 const el=event.target,kind=el?.dataset?.regionInput;
 if(!kind||kind==='search')return;
 v2RegionEditorOpen=true;
 const state=v2RegionDraft||{scope:v2.region_scope,site:v2.project_site};
 const {scope,site}=state;
 if(kind==='mode'){
  if(el.value==='country')v2RegionCommit({mode:'country',country_code:'CH'},site);
  if(el.value==='preset')v2RegionCommit({mode:'preset',preset_id:'zentralschweiz'},site);
  if(el.value==='cantons')v2RegionCommit({mode:'cantons',canton_codes:[]},site);
  if(el.value==='radius')v2RegionCommit({mode:'radius',center:site,radius_km:50},site);
 }
 if(kind==='preset')v2RegionCommit({mode:'preset',preset_id:el.value},site);
 if(kind==='canton'){
  const codes=[...el.closest('.v2-region-canton-grid').querySelectorAll('input:checked')].map(x=>x.value);
  const next={mode:'cantons',canton_codes:codes,label:codes.join(', ')};
  if(v2RegionDraft){
   state.scope=next;
   document.getElementById('hw-canton-hint').textContent=codes.length?'Ausgewählt · '+codes.join(', '):'Einen oder mehrere Kantone wählen';
  }else v2RegionCommit(next,site);
 }
 if(kind==='radius'){
  if(v2RegionDraft)scope.radius_km=el.value;
  else if(el.checkValidity())v2RegionCommit({...scope,radius_km:Number(el.value)},site);
 }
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
 v2RegionSearchRequests[target]?.abort();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 v2RegionSearchRequests[target]=controller;
 const current=()=>field.isConnected&&field.value.trim()===query&&controller===v2RegionSearchRequests[target];
 const button=field.parentElement.querySelector('button');
 button.disabled=true;
 v2RegionRenderSearch(target,'Suche Orte …');
 try{
  const norm=s=>String(s).toLowerCase().replace(/ue/g,'ü').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
  const catalogue=typeof offlineCatalogue!=='undefined'?offlineCatalogue:null;
  const cities=catalogue?.hausschnitt?.beispielorte||hsData?.beispielorte||(await api('/api/hausschnitt')).beispielorte||[];
  if(!current())return;
  const local=cities.map(o=>({label:o.name,origin:'Stadtzentrum · Näherung',source:'Ortsliste Holzwege',lat:o.lat,lon:o.lon}));
  for(const p of catalogue?.providers||[])for(const a of p.sites||[]){
   if(a.locality&&a.lat&&a.lon&&!local.some(b=>b.label===a.locality&&b.zip===a.postal_code)){
    local.push({label:a.locality,zip:a.postal_code,lat:a.lat,lon:a.lon,origin:'Ortspunkt · '+a.postal_code,source:a.coordinate_source});
   }
  }
  const matches=local.filter(b=>norm(b.label).startsWith(norm(query))||String(b.zip||'').startsWith(query));
  if(matches.length&&norm(query)){
   v2RegionSearchResults[target]=matches.slice(0,8);
   v2RegionRenderSearch(target);return;
  }
  const url=new URL(v2RegionSearchUrl);url.searchParams.set('searchText',query);url.searchParams.set('type','locations');url.searchParams.set('origins','address,gg25,zipcode');url.searchParams.set('sr','4326');url.searchParams.set('limit','8');
  const response=await fetch(url.href,{signal:controller.signal});if(!response.ok)throw Error(`Ortssuche antwortet mit ${response.status}`);
  const payload=await response.json();
  if(!current())return;
  v2RegionSearchResults[target]=(Array.isArray(payload.results)?payload.results:[]).map(row=>{
   const attrs=row.attrs||{},lat=Number(attrs.lat),lon=Number(attrs.lon);
   return {label:v2RegionPlainLabel(attrs.label||attrs.detail||row.label).slice(0,160),lat,lon,origin:String(attrs.origin||''),source:v2RegionSearchSource};
  }).filter(row=>row.label&&Number.isFinite(row.lat)&&Number.isFinite(row.lon)).slice(0,8);
  v2RegionRenderSearch(target);
 }catch(error){
  if(!current())return;
  v2RegionSearchResults[target]=[];
  v2RegionRenderSearch(target,error.name==='AbortError'?'Ortssuche hat zu lange gedauert. Später erneut versuchen.':'Ort online nicht erreichbar. Lokal verfügbar sind z. B. Zürich, Bern, Luzern und Chur.');
 }finally{
  clearTimeout(timeout);
  if(controller===v2RegionSearchRequests[target]){delete v2RegionSearchRequests[target];if(button.isConnected)button.disabled=false;}
 }
}
function v2RegionHandleClick(event){
 const button=event.target.closest?.('[data-region-action]');if(!button)return;
 const {regionAction:action,regionTarget:target,regionIndex:index}=button.dataset;
 const {scope,site}=v2RegionDraft||{scope:v2.region_scope,site:v2.project_site};
 if(action==='search')return v2RegionSearch(target);
 if(action==='choose-place'){
  const row=v2RegionSearchResults[target]?.[Number(index)];if(!row)return;
  const point={label:row.label,lat:row.lat,lon:row.lon,source:row.source};
  if(target==='center')v2RegionCommit({...scope,center:point},site);
  else v2RegionCommit(scope.mode==='radius'&&!scope.center?{...scope,center:point}:scope,point);
 }
 if(action==='use-site'&&site)v2RegionCommit({...scope,center:site},site);
 if(action==='clear-site')v2RegionCommit(scope,null);
}
document.addEventListener('input',event=>{
 const el=event.target;
 if(el?.dataset?.regionInput!=='search')return;
 const target=el.id.endsWith('-site')?'site':'center';
 document.getElementById(`v2-region-search-results-${target}`).replaceChildren();
 v2RegionSearchRequests[target]?.abort();
});

document.addEventListener('change',v2RegionHandleInput);
document.addEventListener('toggle',event=>{if(event.target?.isConnected&&event.target.matches?.('.v2-region-disclosure'))v2RegionEditorOpen=event.target.open;},true);
document.addEventListener('click',event=>{if(event.target.closest?.('[data-region-action]'))v2RegionHandleClick(event);});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&event.target?.dataset?.regionInput==='search'){
  event.preventDefault();v2RegionSearch(event.target.id.endsWith('-site')?'site':'center');
 }
});
