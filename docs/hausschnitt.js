/* Hausschnitt: Einstieg über ein Bauteil statt über ein Auswahlmenü.
   Der Schnitt ist eine Navigationshilfe, kein Bauteilnachweis. Distanzen sind
   Luftlinien zwischen Näherungskoordinaten und keine Transportkilometer. */
'use strict';

const hsKey = 'holzwege.hausschnitt.v2';
const hsDefaults = {choices:{},bauteil: 'aussenwand', schicht: '', radius: 100, herkunft: 'alle',
  ort: {label: 'Bern', lat: 46.948, lon: 7.447, quelle: 'Beispielort aus dem Bauteilkatalog'}};
let hsState = {...hsDefaults};
let hsData = null;
let hsOrtTreffer = [];
let hsOrtMeldung = '';
try {const saved = JSON.parse(localStorage.getItem(hsKey) || 'null'); if (saved && typeof saved === 'object') hsState = {...hsState, ...saved};} catch {}


const guidedDeck = !reportMode && new URLSearchParams(location.search).get('beispiel')==='terrasse';
if(guidedDeck)hsState={...hsState,choices:{terrasse:['te-belag']},bauteil:'terrasse',schicht:'te-belag'};
const hsRadien = [
  {value: 25, label: '25 km'}, {value: 50, label: '50 km'}, {value: 100, label: '100 km'},
  {value: 150, label: '150 km'}, {value: 0, label: 'ganze Schweiz'}
];

/* Herkunft ist gestuft und nicht «Schweizer Holz ja/nein»: Aussagen gelten unterschiedlich weit. */
const hsHerkunftFilter = {
  alle: {label: 'alle Betriebe', stufen: null},
  mit_aussage: {label: 'mit Herkunftsaussage', stufen: ['schweiz', 'schweiz_und_europa', 'unklar']},
  schweiz: {label: 'Schweizer Holz ausgewiesen', stufen: ['schweiz']},
  mehrere: {label: 'mehrere Länder ausgewiesen', stufen: ['schweiz_und_europa']}
};

const hsOrtSuchUrl = 'https://api3.geo.admin.ch/rest/services/ech/SearchServer';
const hsOrtQuelle = 'Ortssuche swisstopo / geo.admin.ch';
const ERDRADIUS_KM = 6371.0;

function hsDistanzKm(record) {
  const site = record.site || {}, ort = hsState.ort;
  if (site.lat === undefined || site.lat === null || !ort) return undefined;
  const rad = grad => grad * Math.PI / 180;
  const dPhi = rad(site.lat - ort.lat), dLambda = rad(site.lon - ort.lon);
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(rad(ort.lat)) * Math.cos(rad(site.lat)) * Math.sin(dLambda / 2) ** 2;
  return Math.round(2 * ERDRADIUS_KM * Math.asin(Math.sqrt(a)) * 10) / 10;
}

/* Component labels are independent of the 3D model and product catalogue. */
const hsMarker = {
  dach:{kurz:'Dach'}, aussenwand:{kurz:'Aussenwand'}, innenwand:{kurz:'Innenwand'},
  geschossdecke:{kurz:'Geschossdecke'}, tragwerk:{kurz:'Stützen / Unterzüge'},
  fenster:{kurz:'Fenster'}, tuer:{kurz:'Türen'}, bodenplatte:{kurz:'Boden'}, terrasse:{kurz:'Terrasse'}
};

function hsSave() {if(guidedDeck)return;try {localStorage.setItem(hsKey, JSON.stringify(hsState));} catch {}}
function hsChoices(){return hsState.choices||{};}
function hsContexts(){return Object.entries(hsChoices()).flatMap(([component_id,layers])=>layers.length?layers.map(layer_id=>({component_id,layer_id})):[{component_id,layer_id:''}]);}
function hsClearPart(){
  hsState.choices={};
  hsState.bauteil=hsDefaults.bauteil;
  hsState.schicht='';
  hsSave();
  hsRender();
}
function hsTogglePart(id){
  if(Object.hasOwn(hsChoices(),id)){hsClearPart();return;}
  hsState.choices={[id]:[]};
  hsState.bauteil=id;
  hsState.schicht='';
  hsSave();
  hsRender();
}
function hsToggleLayer(component,id){const choices=structuredClone(hsChoices());const same=choices[component]?.[0]===id;choices[component]=!id||same?[]:[id];hsState.choices=choices;hsState.bauteil=component;hsState.schicht=choices[component][0]||'';hsSave();hsRender({focus:true});}

function hsBauteil(id) {return hsData?.bauteile.find(b => b.id === id);}
function hsGruppe(id) {return hsData?.produktgruppen.find(g => g.id === id);}

/* Ein Betrieb passt, wenn er zu einer der Produktgruppen gehört und die Filter erfüllt. */
function hsPasst(record, gruppen) {
  if (gruppen && !record.produktgruppen.some(id => gruppen.includes(id))) return false;
  const stufen = hsHerkunftFilter[hsState.herkunft]?.stufen;
  if (stufen && !stufen.includes(record.herkunft_stufe)) return false;
  if (hsState.radius) {
    const km = hsDistanzKm(record);
    if (km === undefined || km > hsState.radius) return false;
  }
  return true;
}

function hsGruppenVon(bauteil, schichtId = '') {
  const schichten = schichtId ? bauteil.schichten.filter(s => s.id === schichtId) : bauteil.schichten;
  return [...new Set(schichten.flatMap(s => s.produktgruppen))];
}

function hsTreffer(bauteilId, schichtId = '') {
  const bauteil = hsBauteil(bauteilId);
  if (!bauteil) return [];
  const gruppen = hsGruppenVon(bauteil, schichtId);
  return hsData.hersteller.filter(r => hsPasst(r, gruppen))
    .sort((a, b) => (hsDistanzKm(a) ?? 9e9) - (hsDistanzKm(b) ?? 9e9));
}

/* --- Zeichnung ------------------------------------------------------------ */

function hsModelInstall() {
  const host=document.getElementById('hs-model');
  if(!host||host.dataset.ready==='true')return;
  if(!window.holzwegeHouseModel)return;
  try{window.holzwegeHouseModel.install(host);window.holzwegeHouseModel.highlight(hsState.bauteil,hsState.schicht,hsSelectionLabel(),hsContexts());}
  catch(error){host.innerHTML='<p class="hs-model-unavailable">3D ist in diesem Browser nicht verfügbar. Alle Bauteile sind über die beschrifteten Tasten erreichbar.</p>';console.warn('3D-Ansicht:',error.message);}
}
document.addEventListener('house-model-module-ready',hsModelInstall);
document.addEventListener('house-part-select',event=>{
  const {component,layer}=event.detail;
  const part=hsBauteil(component);if(!part)return;
  const selectedLayer=part.schichten.some(s=>s.id===layer)?layer:'';
  if(Object.hasOwn(hsChoices(),component)&&hsState.schicht===selectedLayer){hsClearPart();return;}
  hsState.choices={[component]:selectedLayer?[selectedLayer]:[]};
  hsState.bauteil=component;
  hsState.schicht=selectedLayer;
  hsSave();
  hsRender();
});

/* --- Panel ---------------------------------------------------------------- */

function hsOrtTrefferListe() {
  if (hsOrtMeldung) return `<p class="hs-ort-meldung">${esc(hsOrtMeldung)}</p>`;
  if (!hsOrtTreffer.length) return '';
  return `<ul class="hs-ort-treffer">${hsOrtTreffer.map((row, index) =>
    `<li><button type="button" class="text-button" data-hs-ort-wahl="${index}">${esc(row.label)}</button></li>`).join('')}</ul>`;
}

function hsFilter() {
  const beispiele = hsData.beispielorte.map(o =>
    `<option value="${o.id}" ${o.name === hsState.ort.label ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
  const radien = hsRadien.map(r => `<option value="${r.value}" ${r.value === hsState.radius ? 'selected' : ''}>${r.label}</option>`).join('');
  const herkunft = Object.entries(hsHerkunftFilter).map(([key, item]) =>
    `<option value="${key}" ${key === hsState.herkunft ? 'selected' : ''}>${esc(item.label)}</option>`).join('');
  return `<div class="hs-filter">
    <p class="eyebrow">FILTER</p>

    <div class="field"><label for="hs-ort-suche">Bauort</label>
      <div class="hs-ort-zeile"><input id="hs-ort-suche" type="search" maxlength="120" autocomplete="off"
        placeholder="Adresse, Gemeinde oder PLZ"><button type="button" class="subtle-button" data-hs-ort-suchen>Suchen</button></div>
      <p class="hs-gewaehlt">Gewählt: <strong>${esc(hsState.ort.label)}</strong><small>${esc(hsState.ort.quelle)}</small></p>
      ${hsOrtTrefferListe()}
      <details class="hs-beispielorte"><summary>Beispielort statt Suche</summary>
        <select data-hs="beispielort"><option value="">– wählen –</option>${beispiele}</select></details>
      <p class="hs-filter-note">Die Ortssuche geht erst beim Klick an swisstopo / geo.admin.ch. Ohne Suche gilt der Beispielort mit Näherungskoordinate.</p>
    </div>

    <div class="field"><label for="hs-radius">Umkreis</label><select id="hs-radius" data-hs="radius">${radien}</select></div>

    <div class="field"><label for="hs-herkunft">Holzherkunft</label><select id="hs-herkunft" data-hs="herkunft">${herkunft}</select>
      <small class="hs-hint">Die Stufe kommt aus der öffentlichen Aussage des Betriebs. Sie ist nicht nachgeprüft und gilt nie für ein einzelnes Lieferlos.</small></div>

    <p class="hs-filter-note">Eine ecobau-Bewertung ist <strong>kein Filter</strong>, sondern erscheint als Bonus auf der Betriebskarte.</p>
  </div>`;
}

function hsSchichten(bauteil) {
  const rows = bauteil.schichten.map(schicht => {
    const treffer = hsTreffer(bauteil.id, schicht.id).length;
    const gruppen = schicht.produktgruppen.map(id => esc(hsGruppe(id)?.name || id)).join(' · ') || 'keine Holzproduktgruppe hinterlegt';
    const aktiv = hsState.schicht === schicht.id;
    return `<button type="button" class="hs-schicht ${aktiv ? 'is-active' : ''}" data-hs-schicht="${schicht.id}" aria-pressed="${aktiv}">
      <span class="hs-schicht-name">${esc(schicht.name)}</span>
      <span class="hs-schicht-funktion">${esc(schicht.funktion)}</span>
      <span class="hs-schicht-gruppen">${gruppen}</span>
      <span class="hs-schicht-zahl ${treffer ? '' : 'is-empty'}">${treffer}</span>
    </button>${schicht.abhaengigkeit ? `<p class="hs-abhaengig">${esc(schicht.abhaengigkeit)}</p>` : ''}`;
  }).join('');
  return `<section class="hs-aufbau"><h4>Schichtaufbau</h4>
    <p class="hs-aufbau-note">Eigener grober Katalog zur Navigation. Geprüfte Aufbauten und die Verträglichkeit der Schichten sind damit nicht nachgewiesen.</p>
    <div class="hs-schichten">${rows}</div>
    ${hsState.schicht ? `<button type="button" class="text-button" data-hs-schicht="">Schichtfilter aufheben</button>` : ''}</section>`;
}

function hsKarte(record) {
  const km = hsDistanzKm(record);
  const quelle = record.quellen[0];
  const eco = record.ecobau;
  return `<article class="hs-karte">
    <header><h5>${esc(record.company)}</h5>
      <span class="hs-ort">${esc([record.site?.locality, record.site?.canton].filter(Boolean).join(' ') || 'Standort nicht geprüft')}</span></header>
    <p class="hs-distanz">${km === undefined ? 'Keine Koordinate erfasst, deshalb nicht im Umkreis bewertbar.'
      : `${new Intl.NumberFormat('de-CH', {maximumFractionDigits: 0}).format(km)} km Luftlinie ab ${esc(hsState.ort.label)}`}</p>
    <p class="hs-produkte">${esc(record.produkte_beleg)}</p>
    <p class="hs-herkunft"><strong>Holzherkunft:</strong> ${esc(record.schweizer_holz.aussage)}
      <em>Geltung: ${esc(record.schweizer_holz.geltung)}</em></p>
    ${eco ? `<p class="hs-eco"><strong>ecobau-Bonus</strong> ${esc(eco.beste_bewertung)} · ${eco.anzahl} Eintrag${eco.anzahl === 1 ? '' : 'e'} unter «${esc(eco.firma_ecobau)}». ${esc(eco.hinweis)}</p>` : ''}
    ${record.korrektur ? `<p class="hs-korrektur">${esc(record.korrektur)}</p>` : ''}
    <p class="hs-unbekannt"><strong>Unbekannt:</strong> ${esc(record.unbekannt.join(', '))}</p>
    <p class="hs-quelle">${external(quelle.url, 'Quelle')} · geprüft am ${esc(quelle.geprueft_am)}</p>
  </article>`;
}

function hsErgebnis() {
  const bauteil = hsBauteil(hsState.bauteil);
  const treffer = hsTreffer(bauteil.id, hsState.schicht);
  const gruppen = hsGruppenVon(bauteil, hsState.schicht);
  const luecken = hsData.luecken.filter(l => gruppen.includes(l.produktgruppe));
  const ohneTyp = gruppen.map(id => hsGruppe(id)).filter(g => g && !g.typen_v2.length);
  const schicht = bauteil.schichten.find(s => s.id === hsState.schicht);
  return `<div class="hs-ergebnis">
    <div class="hs-ergebnis-kopf">
      <p class="eyebrow">BAUTEIL ${esc(hsMarker[bauteil.id].kurz).toUpperCase()}</p>
      <h3>${esc(bauteil.name)}${schicht ? ` · ${esc(schicht.name)}` : ''}</h3>
      <p>${treffer.length} von ${hsData.hersteller.length} Betrieben der Stichprobe
        ${hsState.radius ? `im Umkreis von ${hsState.radius} km um ${esc(hsState.ort.label)}` : 'in der ganzen Schweiz'}.</p>
    </div>
    ${hsSchichten(bauteil)}
    <section class="hs-betriebe"><h4>Betriebe mit Produktion in der Schweiz</h4>
      ${treffer.length ? treffer.map(hsKarte).join('')
        : '<p class="hs-leer">Für diese Auswahl ist in der Stichprobe kein Betrieb erfasst. Das heisst «hier nicht gefunden», nicht «gibt es nicht».</p>'}
    </section>
    ${luecken.length ? `<section class="hs-luecken"><h4>Dokumentierte Lücken</h4>
      ${luecken.map(l => `<p><strong>${esc(hsGruppe(l.produktgruppe)?.name || l.produktgruppe)}:</strong> ${esc(l.befund)} ${esc(l.bedeutung)}</p>`).join('')}</section>` : ''}
    ${ohneTyp.length ? `<p class="hs-taxonomie">Ohne Typ in der Produkttaxonomie v2: ${ohneTyp.map(g => esc(g.name)).join(', ')}.
      ${esc(ohneTyp[0].typen_v2_luecke || '')} Das ist ein Ergebnis für den Anforderungskatalog, keine Aussage über den Markt.</p>` : ''}
  </div>`;
}

function hsZeichneZustand() {
  for (const group of document.querySelectorAll('[data-hs-bauteil]')) {
    const selected = Object.hasOwn(hsChoices(),group.dataset.hsBauteil);
    group.classList.toggle('is-selected', selected);
    group.setAttribute('aria-pressed', String(selected));
  }
}

function hsSystemGuide() {
  const guide=mpConstructionGuide;
  if(!guide)return '';
  return `<details class="hs-system-guide"><summary>Bauweisen und Bauteilausführungen verstehen</summary>
    <p class="hs-guide-intro">Die Bauweise beschreibt das Gebäude oder sein Tragwerk. Eine Funktion wie Fassade kann bei unterschiedlichen Bauweisen aus Holz bestehen.</p>
    <div class="hs-guide-grid"><section><h4>Bauweise / Tragwerk</h4>
    ${guide.construction_families.map(f=>`<p><strong>${esc(f.label)}</strong><br>${esc(f.variants?.join(' · ')||f.note)}</p>`).join('')}
    <p><strong>${esc(guide.combinations.label)}</strong><br>${esc(guide.combinations.scope)}</p></section>
    <section><h4>Ausführung eines Bauteils</h4><p>Bei einer Geschossdecke zum Beispiel:</p><ul>${guide.floor_constructions.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>
    <p><strong>${esc(guide.prefabrication.label)}</strong><br>${esc(guide.prefabrication.scope)}</p>
    <p>Produktarten wie BSH, CLT oder OSB wählst du erst für eine konkrete Funktion. Diese Einordnung verändert keine Mengenkoeffizienten.</p></section></div>
    <p class="mp-footnote">${esc(guide.matching_boundary)}</p><p class="hs-guide-sources">Grundlagen: ${guide.sources.map(s=>external(s.url,s.title)).join(' · ')}</p></details>`;
}

function hsSelectionLabel(){return Object.entries(hsChoices()).map(([id,layers])=>{const part=mpComponents.find(c=>c.id===id);return hsMarker[id].kurz+(layers.length?' · '+layers.map(l=>part?.layers.find(s=>s.id===l)?.name).filter(Boolean).join(', '):'');}).join(' + ')||'Alle Bauteile';}
function hsProductPanel(){
 const choices=hsChoices(),ids=Object.keys(choices),part=mpComponents.find(c=>c.id===hsState.bauteil),layers=choices[hsState.bauteil]||[];
 if(!ids.length)return '';
 return `<section class="hw-house-functions"><div class="hs-linked-title"><h3 id="hs-choice-title" tabindex="-1">${esc(hsMarker[hsState.bauteil].kurz)} eingrenzen</h3></div><div class="hs-function-chips hs-segmented" role="group" aria-label="Eine Funktion wählen"><button type="button" data-hs-schicht="" aria-pressed="${!layers.length}">Alle Funktionen</button>${(part?.layers||[]).map(s=>`<button type="button" data-hs-schicht="${esc(s.id)}" aria-pressed="${layers.includes(s.id)}">${esc(s.name)}</button>`).join('')}</div><button type="button" class="hs-show-products" data-hs-products aria-controls="house-products">Passende Produkte anzeigen <span aria-hidden="true">↓</span></button></section>`;
}

function hsRender({filter = false, focus = false} = {}) {
  const box = document.getElementById('hs-ergebnis');
  if (box) {
    box.innerHTML = hsProductPanel();
    if(focus)box.querySelector('#hs-choice-title')?.focus({preventScroll:true});
    const hasSelection=Object.keys(hsChoices()).length>0;
    const clear=document.getElementById('hs-clear-part'),status=document.getElementById('hs-status');
    if(clear)clear.hidden=!hasSelection;
    if(status)status.textContent=hasSelection?'Gewählt: '+hsSelectionLabel()+'.':'Noch kein Bauteil gewählt.';
  }
  const research=document.getElementById('hs-research-body');
  if(research){
    research.innerHTML=hsErgebnis();
    const layers=research.querySelector('.hs-aufbau');
    if(layers){const details=document.createElement('details');details.className='hs-detail-layers';details.innerHTML='<summary>Alle Funktionen und zugeordnete Produktgruppen</summary>';layers.before(details);details.append(layers);}
  }
  if (filter) {
    const host = document.getElementById('hs-filter-host');
    if (host) host.innerHTML = hsFilter();
  }
  hsZeichneZustand();
  window.holzwegeHouseModel?.highlight(hsState.bauteil,hsState.schicht,hsSelectionLabel(),hsContexts());
  window.hpRender?.();
}

/* Der Suchbegriff geht erst auf Klick an geo.admin.ch, nie beim Tippen. */
async function hsOrtSuche() {
  const feld = document.getElementById('hs-ort-suche');
  const query = (feld?.value || '').trim();
  if (query.length < 2) {hsOrtMeldung = 'Mindestens zwei Zeichen eingeben.'; hsOrtTreffer = []; return hsRender({filter: true});}
  hsOrtMeldung = 'Orte werden gesucht …'; hsOrtTreffer = []; hsRender({filter: true});
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const url = new URL(hsOrtSuchUrl);
    url.searchParams.set('searchText', query);
    url.searchParams.set('type', 'locations');
    url.searchParams.set('origins', 'address,gg25,zipcode');
    url.searchParams.set('sr', '4326');
    url.searchParams.set('limit', '8');
    const response = await fetch(url.href, {signal: controller.signal});
    if (!response.ok) throw Error(`Ortssuche antwortet mit ${response.status}`);
    const payload = await response.json();
    hsOrtTreffer = (Array.isArray(payload.results) ? payload.results : []).map(row => {
      const attrs = row.attrs || {};
      return {label: String(attrs.label || attrs.detail || '').replace(/<[^>]*>/g, '').slice(0, 140),
        lat: Number(attrs.lat), lon: Number(attrs.lon)};
    }).filter(row => row.label && Number.isFinite(row.lat) && Number.isFinite(row.lon));
    hsOrtMeldung = hsOrtTreffer.length ? '' : 'Kein Treffer. Anderen Suchbegriff versuchen.';
  } catch (error) {
    hsOrtTreffer = [];
    hsOrtMeldung = error.name === 'AbortError'
      ? 'Ortssuche hat zu lange gedauert. Der bisherige Bauort bleibt.'
      : 'Ortssuche nicht erreichbar. Der bisherige Bauort bleibt.';
  } finally {
    clearTimeout(timeout);
    hsRender({filter: true});
  }
}

async function hausschnittInstall() {
  const host = document.getElementById('v2-building-entry');
  if (!host || document.getElementById('hs-block')) return;
  host.insertAdjacentHTML('afterbegin', `<section id="hs-block" class="hs-block" aria-label="Produkte am Haus wählen">

    <div class="hs-layout"><aside class="hs-house-controls"><div class="hs-part-heading"><h2 class="hw-control-label">Bauteil wählen</h2><button type="button" id="hs-clear-part" aria-controls="hs-ergebnis" hidden>Auswahl aufheben</button></div><div class="hs-part-buttons" role="group" aria-label="Ein Bauteil wählen">${hsData.bauteile.map(b=>`<button type="button" data-hs-bauteil="${esc(b.id)}" aria-controls="hs-ergebnis" aria-pressed="false">${b.id==='geschossdecke'?'<span class="hs-wide-label">Geschossdecke</span><span class="hs-compact-label">Decke</span>':esc(hsMarker[b.id].kurz)}</button>`).join('')}</div>
    <div id="hs-ergebnis"></div></aside><div class="hs-house-nav"><figure class="hs-bild"><div id="hs-model" class="hs-model"><p class="hs-model-loading">Räumliches Modell wird geladen …</p></div><figcaption>Ziehen zum Drehen · Bauteil anklicken<span>Eigenes Modell · schematischer Aufbau</span></figcaption></figure>
    </div></div><p id="hs-status" class="hs-sr-only" role="status"></p>
    <section id="house-products" class="hp-library" aria-labelledby="hp-title" tabindex="-1"></section></section>`);
  hsRender();
  hsModelInstall();
}

async function hausschnittLaden() {
  if (hsData) return hsData;
  hsData = await api('/api/hausschnitt');
  if (!hsBauteil(hsState.bauteil)) hsState.bauteil = hsData.bauteile[0].id;
  if(!hsBauteil(hsState.bauteil).schichten.some(s=>s.id===hsState.schicht))hsState.schicht='';
  hsState.choices=Object.fromEntries(Object.entries(hsChoices()).filter(([id,layers])=>hsBauteil(id)&&Array.isArray(layers)).map(([id,layers])=>[id,layers.filter(l=>hsBauteil(id).schichten.some(s=>s.id===l)).slice(0,1)]));
  const selected=Object.hasOwn(hsState.choices,hsState.bauteil)?hsState.bauteil:Object.keys(hsState.choices).at(-1);if(selected){hsState.choices={[selected]:hsState.choices[selected]};hsState.bauteil=selected;hsState.schicht=hsState.choices[selected][0]||'';}hsSave();
  return hsData;
}

document.addEventListener('click', event => {
  if (event.target.closest?.('[data-hs-products]')) {
    const products = document.getElementById('house-products');
    products?.querySelector('#hp-title')?.focus({preventScroll:true});
    products?.scrollIntoView({block:'start'});
    return;
  }
  if (event.target.closest?.('[data-hs-ort-suchen]')) {event.preventDefault(); hsOrtSuche(); return;}
  const wahl = event.target.closest?.('[data-hs-ort-wahl]');
  if (wahl) {
    const row = hsOrtTreffer[Number(wahl.dataset.hsOrtWahl)];
    if (row) {
      hsState.ort = {label: row.label, lat: row.lat, lon: row.lon, quelle: hsOrtQuelle};
      hsOrtTreffer = []; hsOrtMeldung = ''; hsSave(); hsRender({filter: true});
    }
    return;
  }
  if (event.target.closest?.('#hs-clear-part')) {
    const activePart=document.querySelector('.hs-part-buttons [aria-pressed="true"]');
    hsClearPart();
    activePart?.focus({preventScroll:true});
    return;
  }
  const bauteil = event.target.closest?.('[data-hs-bauteil]');
  if (event.target.closest?.('[data-hs-only]')){hsState.choices={[hsState.bauteil]:hsChoices()[hsState.bauteil]||[]};hsSave();hsRender();return;}
  if (bauteil) {hsTogglePart(bauteil.dataset.hsBauteil);return;}
  const schicht = event.target.closest?.('[data-hs-schicht]');
  if (schicht) hsToggleLayer(hsState.bauteil,schicht.dataset.hsSchicht);
});

document.addEventListener('change', event => {
  if(event.target.id==='hs-function-component'){hsState.bauteil=event.target.value;hsState.schicht=hsChoices()[hsState.bauteil]?.length===1?hsChoices()[hsState.bauteil][0]:'';hsSave();hsRender();return;}
  const field = event.target.closest?.('[data-hs]');
  if (!field) return;
  const key = field.dataset.hs;
  if (key === 'beispielort') {
    const ort = hsData?.beispielorte.find(o => o.id === field.value);
    if (!ort) return;
    hsState.ort = {label: ort.name, lat: ort.lat, lon: ort.lon, quelle: 'Beispielort, Näherungskoordinate auf Gemeindeebene'};
    hsOrtTreffer = []; hsOrtMeldung = ''; hsSave(); hsRender({filter: true});
    return;
  }
  hsState[key] = key === 'radius' ? Number(field.value) : field.value;
  hsSave(); hsRender({filter: false});
});

document.addEventListener('keydown', event => {
  if (event.target.id === 'hs-ort-suche' && event.key === 'Enter') {event.preventDefault(); hsOrtSuche();}
});
