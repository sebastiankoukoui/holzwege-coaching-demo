/* Isolated transport method demo. Its fictional routes never attach to an article or project. */
'use strict';

let v2TransportPromise;
const v2TransportNumber = value => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(value);

function v2TransportPlaceholder() {
  return `<section id="v2-transport-pilot" class="v2-transport-pilot" aria-label="Transportannahmen"><details class="v2-transport-disclosure"><summary><span><span class="eyebrow">TRANSPORT · METHODENBEISPIEL</span><strong>Angenommene Wege vergleichen</strong><small>Keine Route eines Artikels oder Vorhabens ist hinterlegt.</small></span><span class="v2-transport-open">Annahmen ansehen <span aria-hidden="true">⌄</span></span></summary><div id="v2-transport-content" class="v2-transport-loading"><span class="spinner" aria-hidden="true"></span>Transportannahmen werden geladen …</div></details></section>`;
}

function v2TransportRoute(route, title, tone, maxLeg, factorValue) {
  return `<article class="v2-transport-route ${tone}"><header><p class="eyebrow">REIN FIKTIV · ${esc(route.legs.length)} ETAPPEN</p><h4>${esc(title)}</h4><strong>${v2TransportNumber(route.total_kg_co2_eq)} <small>kg CO₂-eq</small></strong><span>${v2TransportNumber(route.total_tkm)} tkm · angenommene LKW-Kette</span></header><ol>${route.legs.map(leg => {
    return `<li><div class="v2-transport-leg-head"><strong>${esc(leg.stage)}</strong><b>${v2TransportNumber(leg.kg_co2_eq)} kg CO₂-eq</b></div><p>${esc(leg.from)} → ${esc(leg.to)}</p><progress class="v2-transport-bar" max="${maxLeg}" value="${leg.kg_co2_eq}" aria-label="Anteil dieser Etappe am grössten Etappenwert"></progress><p class="v2-transport-equation">${v2TransportNumber(leg.mass_t)} t × ${v2TransportNumber(leg.distance_km)} km × ${v2TransportNumber(factorValue)} kg CO₂-eq/tkm</p></li>`;
  }).join('')}</ol></article>`;
}

function v2TransportNodes(payload) {
  const nodes = payload.possible_nodes || [];
  if (!nodes.length) return '';
  return `<details class="v2-transport-nodes"><summary>Belegte Werkstandorte als mögliche spätere Knoten (${nodes.length})</summary><p>Diese Werke sind <strong>nicht</strong> Teil der fiktiven Routen. Standort und Funktion belegen weder den Weg eines Artikels noch den Rohholzursprung. Beschaffungsradien sind keine gefahrenen Strecken. ${esc(payload.possible_nodes_context?.selection || '')}</p><div>${nodes.map(site => `<article><strong>${esc(site.organisation)} · ${esc(site.site)}</strong><span>${esc(site.address)} · ${esc(site.roles.slice(0, 4).join(', '))}</span>${site.site_sources?.[0] ? external(site.site_sources[0], 'Standortquelle') : ''}</article>`).join('')}</div><p>Keines dieser Standortprofile ist automatisch einer Materialposition zugeordnet.</p></details>`;
}

function v2TransportDistanceReferences(payload) {
  const context = payload.distance_references_context;
  const requested = ['Stammholz', 'rohe Schnittwaren', 'Brettschichtholz'];
  const records = requested.map(stage => (payload.distance_references || []).find(item => item.product_stage === stage)).filter(Boolean);
  if (!context || !records.length) return '';
  return `<aside class="v2-transport-history" aria-label="Historische Transportdistanzen"><div><p class="eyebrow">SEPARATE STATISTIK · NICHT IN DEN ROUTEN VERWENDET</p><h4>Historische Distanzreferenzen ${esc(context.reference_year)}</h4><p>Gewichtete Mittel aus einer <strong>statistisch nicht repräsentativen Betriebserhebung</strong>, keine heutigen Fahrstrecken oder Liefernachweise. Die Beispielrouten oben verwenden weiterhin ausschliesslich ihre frei angenommenen Distanzen.</p></div><div class="v2-transport-history-values">${records.map(item => `<div><strong>${v2TransportNumber(item.mean_km)} <small>km</small></strong><span>${esc(item.product_stage)}</span></div>`).join('')}</div><p class="v2-transport-history-source">${esc(context.source_title)} · ${esc(context.reference)} · veröffentlicht ${esc(context.publication_year)}. ${external(context.source_url, 'BAFU-Quelle öffnen')}</p></aside>`;
}

function v2TransportView(payload) {
  const comparison = payload.comparison;
  if (!comparison?.regional?.legs?.length || !comparison?.alternative?.legs?.length) throw Error('Transportbeispiel unvollständig.');
  const allLegs = [...comparison.regional.legs, ...comparison.alternative.legs];
  const maxLeg = Math.max(1, ...allLegs.map(leg => leg.kg_co2_eq));
  const difference = comparison.alternative_minus_regional_kg_co2_eq;
  const factor = comparison.factor;
  return `<div class="v2-transport-intro"><div><p class="eyebrow">METHODENPILOT · REIN HYPOTHETISCH</p><h3>Was ändern zwei angenommene Transportketten?</h3><p>Ein unabhängiges Rechenbeispiel für <strong>${esc(comparison.functional_unit)}</strong>. Alle Knoten, Massen und Strecken der beiden Routen sind frei angenommen. Keine dieser Zahlen gehört zu deinem Vorhaben, einem realen Werk oder einem Lieferlos.</p></div><span class="v2-transport-fiction">FIKTIVE ROUTEN</span></div>
    <div class="v2-transport-factor"><div><small>FAKTOR FÜR JEDE LKW-ETAPPE</small><strong>${v2TransportNumber(factor.value)} <span>kg CO₂-eq/tkm</span></strong></div><p>${esc(factor.name)} · ${esc(factor.dataset_id)} «${esc(factor.dataset)}», Blatt ${esc(factor.sheet)}, Zelle ${esc(factor.cell)}. ${external(factor.url, 'Originalwert öffnen')}</p></div>
    <div class="v2-transport-routes">${v2TransportRoute(comparison.regional, 'Beispielroute A · kürzere angenommene Kette', 'route-a', maxLeg, factor.value)}${v2TransportRoute(comparison.alternative, 'Beispielroute B · längere angenommene Kette', 'route-b', maxLeg, factor.value)}</div>
    <div class="v2-transport-difference"><div><small>RECHNERISCHE DIFFERENZ DIESER ANNAHMEN</small><strong>${v2TransportNumber(Math.abs(difference))} <span>kg CO₂-eq</span></strong></div><p>${difference >= 0 ? 'Die erste fiktive Route verursacht im Beispiel entsprechend weniger modellierte LKW-Transportemissionen.' : 'Die erste fiktive Route verursacht im Beispiel entsprechend mehr modellierte LKW-Transportemissionen.'} Das ist <strong>kein gemessener regionaler Vorteil</strong> und keine Aussage über die gesamte Produktökobilanz.</p></div>
    <div class="v2-transport-limits"><p><strong>Gleiche Vergleichsbasis:</strong> ${esc(comparison.boundary)}. Technisch gleichwertige Produkte und eine vollständige Kette sind fachliche Annahmen des Beispiels, nicht automatisch geprüft.</p><p><strong>Für einen echten Projektvergleich fehlen:</strong> Rohholzlos und beteiligte Werke, Massen je Stufe, belegte Strassenstrecken, Verkehrsmittel sowie eine gleichwertige Produktvariante. Ein Werkstandort oder Beschaffungsradius ersetzt diese Angaben nicht.</p><p><strong>Keine Addition zu KBOB-Materialwerten:</strong> Diese können Transport bereits enthalten. Der Transportpilot zeigt nur die separate Differenz der angenommenen LKW-Ketten.</p></div>${v2TransportDistanceReferences(payload)}${v2TransportNodes(payload)}`;
}

async function v2HydrateTransportPilot() {
  const mount = document.querySelector('#v2-transport-content');
  if (!mount) return;
  try {
    v2TransportPromise ||= api('/api/transport-pilot');
    const payload = await v2TransportPromise;
    if (mount.isConnected) {
      mount.classList.remove('v2-transport-loading');
      mount.innerHTML = v2TransportView(payload);
    }
  } catch (error) {
    v2TransportPromise = null;
    if (mount.isConnected) {
      mount.classList.remove('v2-transport-loading');
      mount.innerHTML = `<div class="v2-transport-error"><strong>Das lokale Transportbeispiel ist derzeit nicht verfügbar.</strong><p>${esc(error.message)}</p></div>`;
    }
  }
}
