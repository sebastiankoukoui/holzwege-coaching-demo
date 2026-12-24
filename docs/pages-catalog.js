/* Public catalogue. Save only item ids in this browser. */
'use strict';
const previewMode=false, reportMode=false;
let offlineCatalogue;
async function loadCatalogue(file){
  const res=await fetch(new URL(file+'?v=ch241226',document.baseURI));
  if(!res.ok)throw Error('Daten nicht abrufbar.');
  return res.json();
}
function pagesSwiss({product}) {
  return product.origin_region==='CH' && product.origin_status!=='Quellenkonflikt'
    && (!product.origin_countries?.length || product.origin_countries.every(c=>c==='CH'));
}
const pagesData=loadCatalogue('pages-data.json').then(data=>{
  data.catalogue=data.catalogue.filter(pagesSwiss);
  const counts=new Map();
  for(const {product} of data.catalogue)counts.set(product.producer,(counts.get(product.producer)||0)+1);
  data.providers=data.providers.filter(p=>counts.has(p.producer))
    .map(p=>({...p,count:counts.get(p.producer),browse_count:counts.get(p.producer)}));
  return offlineCatalogue=data;
});
const pagesStorageKey='holzwege.pages.saved.v1';
let pagesSaved = new Set();
try {
  const ids = JSON.parse(localStorage.getItem(pagesStorageKey) || '[]');
  if (Array.isArray(ids)) pagesSaved = new Set(ids.filter(id => typeof id === 'string'));
} catch {}

function pagesSavedCount() {return (offlineCatalogue?.catalogue||[]).filter(({product})=>pagesSaved.has(product.id)).length;}
function pagesIsSaved(id) {return pagesSaved.has(id);}

function pagesToggleSaved(id) {
  if (!offlineCatalogue.catalogue.some(({product})=>product.id===id)) return;
  if (pagesSaved.has(id)) pagesSaved.delete(id);
  else pagesSaved.add(id);
  try {localStorage.setItem(pagesStorageKey, JSON.stringify([...pagesSaved]));} catch {}
  hwUpdateCount();
  if (hw.page === 'vorhaben') return pagesRenderSaved();
  for (const button of document.querySelectorAll('[data-hp-save]')) {
    const selected = pagesIsSaved(button.dataset.hpSave);
    const label = selected ? 'Aus der Merkliste entfernen' : 'Zur Merkliste hinzufügen';
    button.setAttribute('aria-pressed', String(selected));
    button.querySelector('span').textContent = selected ? '✓' : '+';
    button.querySelector('.hp-save-tip').textContent = label;
    button.setAttribute('aria-label', label);
  }
  toast(pagesIsSaved(id) ? 'Produkt zur Merkliste hinzugefügt.' : 'Produkt aus der Merkliste entfernt.');
}

async function pagesRenderSaved() {
  const snapshot = await pagesData;
  if (hw.page !== 'vorhaben') return;
  const products = snapshot.catalogue.filter(row => pagesIsSaved(row.product.id));
  $('#workspace').innerHTML = `<header class="hw-project-heading"><h1>Merkliste</h1><a href="#produkte">Produkte suchen</a></header>
    <div class="hp-content"><div class="hp-grid">${products.map(({product}) => hpCard(pagesRow(product, product.presentation.type_ids[0]))).join('') ||
      '<div class="hp-empty"><p>Mit dem Plus an einem Produkt legst du es in der Merkliste ab.</p></div>'}</div>
    <aside id="hp-detail" class="hp-detail" hidden><button type="button" class="hp-close" data-hp-close>Zurück zur Merkliste</button><div id="hp-detail-body"></div></aside></div>`;
}

function pagesSites(provider, area) {
  const sites = provider?.sites || [];
  if (!area||area.mode==='reference_site') return sites;
  if (area.mode === 'country') return sites.filter(site => (site.country || (site.canton ? 'CH' : '')) === area.country_code);
  if (area.mode === 'cantons' || area.mode === 'preset') {
    const codes = area.canton_codes || v2RegionPresets.find(preset => preset.id === area.preset_id)?.codes || [];
    return sites.filter(site => codes.includes(site.canton));
  }
  if (area.mode === 'radius' && area.center) {
    const rad = value => value * Math.PI / 180;
    return sites.filter(site => {
      if (site.lat == null || site.lon == null) return false;
      const a = Math.sin(rad(site.lat - area.center.lat) / 2) ** 2 +
        Math.cos(rad(site.lat)) * Math.cos(rad(area.center.lat)) * Math.sin(rad(site.lon - area.center.lon) / 2) ** 2;
      return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a))) <= area.radius_km;
    });
  }
  return [];
}

function pagesRow(product, type, dimensionStatus = 'not_requested', matchedContext) {
  return {
    product, assignment: product.presentation, matched_type_id: type, matched_context: matchedContext,
    dimension_status: dimensionStatus,
    label: {match: 'Angefragte Nennmasse belegt', cut: 'Querschnitt belegt · Länge für Zuschnitt',
      range: 'Massbereich · konkrete Ausführung anfragen', unknown: 'Längenfilter erfüllt · Querschnitt noch offen'}[dimensionStatus],
  };
}

function pagesSearch(snapshot, params, fullFamily = false) {
  const area = JSON.parse(params.get('area') || 'null');
  const providers = new Map(snapshot.providers.map(provider => [provider.producer, provider]));
  const locationsByProducer = new Map(snapshot.providers.map(provider => [provider.producer, pagesSites(provider, area)]));
  const contexts = JSON.parse(params.get('contexts') || '[]').map(context => {
    const part = snapshot['building-parts'].components.find(component => component.id === context.component_id);
    const layers = part?.layers.filter(layer => !context.layer_id || layer.id === context.layer_id) || [];
    return [context, new Set(layers.flatMap(layer => layer.type_ids))];
  });
  const type = params.get('type_id'), groupId = params.get('group'), maker = params.get('producer');
  const makers = JSON.parse(params.get('producer_names') || 'null');
  const words = (params.get('q') || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const wood = (params.get('species') || '').split('/').filter(Boolean);
  const dimensions = ['width_mm','height_mm','thickness_mm'].filter(field => params.has(field));
  const length = Number(params.get('length_mm'));
  const upper = Number(params.get('length_upper'));
  const operator = params.get('length_operator') || 'gte';
  const compare = value => ({gte: value >= length, gt: value > length, lte: value <= length,
    lt: value < length, eq: value === length, between: value >= length && value <= upper})[operator];
  const rangeKinds = ['range', 'maximum', 'approximate_range'];

  function sectionCheck(product, field, candidateType) {
    const key = field === 'height_mm' && snapshot.linear.includes(candidateType) &&
      product.height_mm == null && !product.dimension_options?.height_mm ? 'thickness_mm' : field;
    const value = Number(params.get(field));
    const fixed = product[key]??(product.terrace_update&&key==='width_mm'?product.deck_width_mm:null);
    if (fixed != null) return Number(fixed) === value ? 'match' : false;
    const option = product.dimension_options?.[key];
    if (option?.kind === 'options') return option.values.includes(value) ? 'match' : false;
    if (rangeKinds.includes(option?.kind) && option.max != null && value >= (option.min ?? 0) && value <= option.max) return 'range';
    return false;
  }
  function lengthCheck(product) {
    if (!length) return 'not_requested';
    if (product.length_mm != null) return compare(product.length_mm) &&
      (operator === 'gte' && product.length_mm > length ? 'cut' : 'match');
    const option = product.dimension_options?.length_mm;
    if (option?.kind === 'options') return option.values.some(compare) &&
      (option.values.includes(length) ? 'match' : operator === 'gte' ? 'cut' : 'range');
    if (!rangeKinds.includes(option?.kind)) return false;
    const {min, max} = option;
    const matches = operator === 'between' ? min != null && max != null && Math.max(min, length) <= Math.min(max, upper) :
      operator === 'eq' ? min != null && max != null && min <= length && length <= max :
      ['gte','gt'].includes(operator) ? max != null && compare(max) : min != null && compare(min);
    return matches && 'range';
  }

  const items = [], typeCounts = {}, groups = new Map(), producerNames = new Set(), species = new Set(), locations = new Map();
  for (const entry of snapshot.catalogue) {
    if (!pagesSwiss(entry)) continue;
    const {product, group, woods} = entry;
    if(contexts.length && product.catalogue_only)continue;
    if(!reportMode && contexts.length===1 && contexts[0][0].layer_id==='dach-rand' &&
       !product.reviewed_layer_ids?.includes('dach-rand'))continue;
    const terraceOnly=contexts.length===1&&contexts[0][0].component_id==='terrasse';
    if(!reportMode&&terraceOnly&&!product.terrace_update&&!product.presentation.type_ids.includes('terrassendiele')&&
      !/doppellatt|unterkonstruktion|terrassen/i.test(product.family)) continue;
    if (previewMode && hp.newOnly && !product.review_status) continue;
    const name = product.producer;
    if (area && !locationsByProducer.get(name)?.length) continue;
    const contextMatches = contexts.filter(([context]) =>
      (!product.reviewed_component_ids?.length || product.reviewed_component_ids.includes(context.component_id)) &&
      (!product.reviewed_layer_ids?.length || !context.layer_id || product.reviewed_layer_ids.includes(context.layer_id)));
    const matchingTypes = product.presentation.type_ids.filter(id =>
      !contexts.length || contextMatches.some(([, allowed]) => allowed.has(id)));
    if (!matchingTypes.length) continue;
    woods.forEach(wood => species.add(wood));
    if (wood.length && !wood.some(value => woods.includes(value))) continue;
    const norm=s=>s.toLowerCase().replace(/ä/g,'ae').replace(/ü/g,'ue').replace(/ö/g,'oe');
    const tags=/stirnbrett/i.test(product.family)?'Dachrand Ortbrett Ortbretter Stirnbretter Ortgangbrett Ortladen Ortläden Stirnladen Stirnläden':
     /traufbrett/i.test(product.family)?'Dachrand Traufbretter':/traufbalken/i.test(product.family)?'Dachrand Traufe':
     product.presentation.type_ids.includes('terrassendiele')?'Terrasse Terrassendiele Terrassendielen Terrassenrost Holzrost Terrasseboden Terrassenboden Terrassenbelag':
     product.reviewed_layer_ids?.includes('te-uk')||/doppellatt/i.test(product.family)?'Unterkonstruktion UK Latten Unterkonstruktionslatten'+(product.terrace_update?' Terrasse Terrassenrost':''):'';
    const text = norm([product.family, name, product.manufacturer_article_number, product.id, ...woods, tags].join(' '));
    if (!words.every(word => text.includes(norm(word).replace(/doppellatten$/,'doppellatte')))) continue;
    const foundLength = lengthCheck(product);
    if (!foundLength) continue;
    const tests = new Map(matchingTypes.map(id => [id, dimensions.map(field => sectionCheck(product, field, id))]));
    for (const [id, checks] of tests) {
      if (checks.every(Boolean) && (!maker || maker === name) && (!groupId || group?.id === groupId)) typeCounts[id] = (typeCounts[id] || 0) + 1;
    }
    const current = type || matchingTypes[0];
    const checks = tests.get(current);
    if (!checks || !checks.every(Boolean)) continue;
    const fullSection = dimensions.includes('width_mm') && dimensions.includes(snapshot.linear.includes(current) ? 'height_mm' : 'thickness_mm');
    const status = fullSection ? checks.includes('range') || foundLength === 'range' ? 'range' : foundLength === 'cut' ? 'cut' : 'match' :
      dimensions.length || length ? 'unknown' : 'not_requested';
    if (params.get('verified') === '1' && !['match','cut'].includes(status)) continue;
    if (group && (!maker || maker === name)) {
      if (!groups.has(group.id)) groups.set(group.id, {...group, count: 0});
      groups.get(group.id).count++;
    }
    if (groupId && group?.id !== groupId) continue;
    producerNames.add(name);
    if ((maker && maker !== name) || (makers && !makers.includes(name))) continue;
    const context = contextMatches.find(([, types]) => types.has(current))?.[0];
    items.push(pagesRow(product, current, status, context));
    if (!locations.has(name)) {
      const sites = locationsByProducer.get(name) || [];
      locations.set(name, {producer: name, count: 0, site: sites[0] || null, sites});
    }
    locations.get(name).count++;
  }
  const rank = ['match','cut','range','unknown','not_requested'];
  const terraceRank=p=>contexts[0]?.[0]?.component_id==='terrasse'&&!(p.terrace_update||p.presentation.type_ids.includes('terrassendiele'))?1:0;
  items.sort((a,b) => terraceRank(a.product)-terraceRank(b.product)||rank.indexOf(a.dimension_status) - rank.indexOf(b.dimension_status) ||
    a.product.producer.localeCompare(b.product.producer, 'de') || a.product.family.localeCompare(b.product.family, 'de') ||
    a.product.id.localeCompare(b.product.id));
  const offset = (Math.max(1, Number(params.get('page')) || 1) - 1) * 24;
  return {items: fullFamily ? items : items.slice(offset, offset + 24), total: items.length, type_counts: typeCounts,
    groups: [...groups.values()], producers: [...producerNames].sort(), species_options: [...species].sort(),
    confirmed_count: items.filter(row => ['match','cut'].includes(row.dimension_status)).length, locations: [...locations.values()]};
}

async function pagesApi(path) {
  const url = new URL(path, 'https://holzwege.invalid/');
  if (url.pathname === '/cantons.json') return loadCatalogue('cantons.json');
  const snapshot = await pagesData;
  const route = url.pathname.replace(/^\/api\//, '');
  if (Object.hasOwn(snapshot, route)) return snapshot[route];
  if (route === 'producer-catalog/explore') return pagesSearch(snapshot, url.searchParams);
  if (route === 'producer-catalog/product') {
    const entry = snapshot.catalogue.find(row => row.product.id === url.searchParams.get('id'));
    if (entry) return entry;
  }
  if (route === 'producer-map') {
    const area = JSON.parse(url.searchParams.get('area') || 'null');
    return {locations: snapshot.providers.map(provider => {
      const sites = pagesSites(provider, area);
      return {...provider, sites, site: sites[0] || null};
    }).filter(provider => !area || provider.sites.length)};
  }
  throw Error('Für diese Auswahl sind keine Daten verfügbar.');
}
