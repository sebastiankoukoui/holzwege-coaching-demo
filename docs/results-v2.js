/* Visual result layer for the whole project and the active material position. */
'use strict';

function v2ResultState(tone, label) {
  return `<span class="v2-result-state ${esc(tone)}">${esc(label)}</span>`;
}

function v2ResultOrigin(row) {
  const selected = row.selected || [];
  const declared=(row.producer_catalog?.selected||[]).filter(r=>r.product.origin_region==='CH'&&r.product.origin_status!=='Quellenkonflikt');
  if(declared.length)return {tone:'supported',title:`${declared.length} CH-Angabe${declared.length===1?'':'n'} in Produzentenquelle`,note:'Herstellerangabe zur Holzherkunft; Rohholzregion und Lieferlos bleiben offen.'};
  const swiss = selected.filter(item => v2OriginAssessment(item).level === 'swiss_statement');
  const regional = selected.filter(item => v2OriginAssessment(item).level === 'regional');
  if (regional.length) return { tone: 'supported', title: `${regional.length} regionale Quellenangabe${regional.length === 1 ? '' : 'n'}`, note: 'Geltung der Angabe und Lieferlos separat prüfen.' };
  if (swiss.length) {
    const articleField = swiss.every(item => item.kind === 'article' && item.origin_evidence?.includes('Artikelfeld'));
    return { tone: 'supported', title: `${swiss.length} CH-Angabe${swiss.length === 1 ? '' : 'n'} ${articleField ? 'im Artikel' : 'in Quelle'}`, note: 'Zielregion und konkretes Rohholzlos bleiben offen.' };
  }
  return { tone: 'open', title: 'Rohholzherkunft offen', note: 'Label-Register oder Betriebsort sind kein Artikelnachweis.' };
}

function v2ResultTechnical(row) {
  const selected = row.selected || [];
  const producer=row.producer_catalog?.selected||[];
  if(!selected.length&&producer.length){
    if(producer.some(r=>r.dimension_status==='conflict'))return {tone:'issue',title:'Auswahl prüfen',note:'Ein gemerktes Produkt passt nicht mehr zum Bedarf.'};
    if(producer.every(r=>['match','cut'].includes(r.dimension_status)))return {tone:'partial',title:'Nennmasse abgeglichen',note:'Klasse, Anwendung, Zuschnitt und Freigabe bleiben separat zu prüfen.'};
    return {tone:'open',title:'Masse teils offen',note:'Bereiche und unbekannte Masse sind keine bestätigte Ausführung.'};
  }
  if (!selected.length) return { tone: 'open', title: 'Eignung offen', note: 'Noch kein Artikel ausgewählt.' };
  if (selected.some(item => v2Technical(item).status === 'conflict')) return { tone: 'issue', title: 'Maßkonflikt', note: 'Mindestens eine ausgewählte Ausführung weicht ab.' };
  if (selected.every(item => v2Technical(item).status === 'match')) return { tone: 'partial', title: 'Maße abgeglichen', note: 'Sortierung, Leistung und Eignung sind weiter zu prüfen.' };
  return { tone: 'open', title: 'Technik teils offen', note: 'Fehlende Maße oder Leistungswerte abklären.' };
}

function v2ResultItem(row, index) {
  const p = row.position, selected = row.selected || [], origin = v2ResultOrigin(row), tech = v2ResultTechnical(row);
  const providerCount = row.providers?.national_count || 0;
  const environmental = Boolean(row.environment?.records?.length);
  const candidateCount = row.candidates?.length || 0, conflictCount = row.alternatives?.length || 0;
  const chosenCount=selected.length+(row.producer_catalog?.selected?.length||0);
  const articleLabel = chosenCount ? `${chosenCount} ausgewählt` : candidateCount ? `${candidateCount} Kandidaten` : 'Originalsuche nötig';
  const articleTone = chosenCount ? 'partial' : candidateCount ? 'lead' : 'open';
  const need = [p.application, p.species && `Holzart ${p.species}`, p.strength_class && `Leistung ${p.strength_class}`].filter(Boolean).join(' · ') || 'Anwendung und Leistung noch festlegen';
  return `<article class="v2-result-item ${p.id === v2Active ? 'active' : ''}" aria-label="Position ${index + 1}: ${esc(p.title || row.type.label)}">
    <div class="v2-result-item-head"><div><span class="v2-result-number">${String(index + 1).padStart(2, '0')}</span><div><p class="eyebrow">${esc(row.type.label)} · ${esc(v2Amount(p))}</p><h3>${esc(p.title || row.type.label)}</h3></div></div>${v2Button('activate', 'Details ansehen ↗', `data-id="${esc(p.id)}" data-focus="true"`, 'v2-result-open')}</div>
    <div class="v2-result-need"><strong>Bedarf</strong><span>${esc(v2Dims(p))}<br>${esc(need)}<br>Herkunftsziel: ${esc(v2Origin[p.origin_goal] || 'offen')} · Gebiet ${esc(v2RegionLabel(v2.region_scope))}${p.origin_region ? ' · Zusatzwunsch ' + esc(p.origin_region) : ''}</span></div>
    <div class="v2-result-track" aria-label="Belegstand dieser Position">
      <div><small>Artikel</small>${v2ResultState(articleTone, articleLabel)}</div>
      <div><small>Technik</small>${v2ResultState(tech.tone, tech.title)}</div>
      <div><small>Herkunft</small>${v2ResultState(origin.tone, origin.title)}</div>
      <div><small>Betriebe</small>${v2ResultState(providerCount ? 'lead' : 'open', providerCount ? `${providerCount} Registertreffer` : 'Noch offen')}</div>
      <div><small>Umwelt</small>${v2ResultState(environmental ? 'lead' : 'open', environmental ? 'KBOB generisch' : 'Keine Referenz')}</div>
    </div>
    <p class="v2-result-clarifier">${chosenCount ? `<strong>Auswahl:</strong> ${[...selected.map(item=>item.company||item.name),...(row.producer_catalog?.selected||[]).map(item=>item.product.producer+' · '+item.product.family)].map(esc).join(' · ')}` : '<strong>Nächster Schritt:</strong> Artikelkandidaten prüfen und eine konkrete Ausführung auswählen.'} ${conflictCount ? `<span>${conflictCount} Quelle${conflictCount === 1 ? '' : 'n'} mit erkanntem Maßkonflikt.</span>` : ''} <span>Rohholzlos und Lieferfähigkeit: offen.</span></p>
  </article>`;
}

function v2BuildingContextCard(){
 const estimate=v2Analysis?.building_estimate;if(!estimate)return '';
 const volume=estimate.total?.wood_volume_m3,mass=estimate.total?.mass_kg,difference=estimate.transport?.comparison_minus_regional_kg_co2_eq;
 const fmt=range=>range?`${fmtV2(range.minimum)}–${fmtV2(range.maximum)}`:'noch offen';
 const linked=v2.positions.filter(p=>p.estimate_link).length;
 return `<section class="v2-linked-building" aria-label="Gebäudeskizze im Vorhaben"><div><p class="eyebrow">DEINE GEBÄUDESKIZZE · VORENTWURF</p><h3>${esc(estimate.building_type.label)} · ${fmtV2(estimate.geometry.length_m)} × ${fmtV2(estimate.geometry.width_m)} m · ${estimate.geometry.storeys} Geschoss${estimate.geometry.storeys===1?'':'e'}</h3><p>Modellierter Holzbedarf <strong>${volume?fmt(volume)+' m³':'noch offen'}</strong> · Masse <strong>${mass?fmtV2(mass.minimum/1000)+'–'+fmtV2(mass.maximum/1000)+' t':'noch offen'}</strong>. ${difference?`Hypothetische Lieferdifferenz: <strong>${fmt(difference)} kg CO₂-eq</strong>.`:''}</p><p>${estimate.estimate_completeness==='partial'?'Nur gewählte Bauweisen sind enthalten; offene Anteile fehlen. ':estimate.estimate_completeness==='unavailable'?'Ohne Bauweise ist keine Holzmenge schätzbar. ':''}${linked} Materialposition${linked===1?'':'en'} wurde${linked===1?'':'n'} aus der Skizze angelegt. Deren Mengen sind editierbare Startwerte und werden nach Änderungen an der Skizze nicht stillschweigend angepasst.</p></div>${v2Button('entry-mode','Gebäudeskizze bearbeiten ↗','data-mode="building"','text-button')}</section>`;
}
function v2ProjectDashboard() {
  const rows = v2Analysis?.positions || [];
  const selectedCount = rows.reduce((sum, row) => sum + (row.selected || []).length + (row.producer_catalog?.selected?.length||0), 0);
  const withGeneric = rows.filter(row => row.environment?.records?.length).length;
  return `<section class="v2-project-board" id="v2-project-board" aria-labelledby="v2-board-title">
    <header class="v2-board-heading"><div><p class="eyebrow">DAS ERGEBNIS · GANZES VORHABEN</p><h2 id="v2-board-title">${rows.length} Materialposition${rows.length === 1 ? '' : 'en'} im Blick.</h2><p>Der Überblick zeigt den Arbeitsstand. Artikelquellen, Herkunft und Umweltwerte bleiben unterschiedliche Prüfungen.</p></div><div class="v2-board-actions">${v2Button('output', 'Vorhabenbericht öffnen ↗', 'data-output="report"', 'button')}</div></header>
    <div class="v2-board-facts" aria-label="Umfang des Arbeitsstands"><div><strong>${rows.length}</strong><span>Materialbedarf${rows.length === 1 ? '' : 'e'}</span></div><div><strong>${selectedCount}</strong><span>ausgewählte Quelle${selectedCount === 1 ? '' : 'n'}</span></div><div><strong>${withGeneric}</strong><span>Position${withGeneric === 1 ? '' : 'en'} mit generischem Umweltkontext</span></div></div>
    ${v2BuildingContextCard()}
    <details class="v2-board-position-list"><summary><span><strong>Positionen und Belegstand anzeigen</strong><small>${rows.length} Position${rows.length === 1 ? '' : 'en'} · Auswahl, Technik, Herkunft, Anlaufstellen und Umwelt getrennt</small></span><span aria-hidden="true">⌄</span></summary><p class="v2-board-legend">Belegstufen: ${v2ResultState('supported', 'Quellenangabe')} ${v2ResultState('partial', 'teilweise geprüft')} ${v2ResultState('lead', 'Recherchehinweis')} ${v2ResultState('open', 'offen')} ${v2ResultState('issue', 'Konflikt')}</p><div class="v2-result-list">${rows.map(v2ResultItem).join('')}</div></details>
    <details class="v2-board-method"><summary>Wie der Belegstand zu lesen ist</summary><p>Ein Registereintrag zeigt einen möglichen Kontakt oder Labelumfang. Er belegt weder das Rohholzlos noch eine Lieferbeziehung. KBOB-Werte sind generische Materialreferenzen; ecobau und Lignumdata sind hier keinem Handelsartikel verlässlich zugeordnet.</p></details>
  </section>`;
}

function v2FocusProduct(item, position) {
  const technical = v2Technical(item), origin = v2OriginAssessment(item), chosen = position.selected_products.includes(item.id);
  const tone = origin.level === 'swiss_statement' || origin.level === 'regional' ? 'supported' : 'open';
  const originStatement = item.origin_evidence?.includes('Artikelfeld') ? `Im Artikelfeld: «${esc(item.origin_raw || item.origin_country || 'Wortlaut offen')}»` : item.origin_raw ? `Erfasster Wortlaut: «${esc(item.origin_raw)}»` : esc(item.origin_country || 'Keine artikelbezogene Herkunftsangabe');
  return `<article class="v2-focus-product"><div class="v2-focus-product-top"><p class="eyebrow">${chosen ? 'AUSGEWÄHLT' : 'KANDIDAT'} · ${item.kind === 'article' ? 'ARTIKEL ' + esc(item.article_id || '') : 'PRODUKTFAMILIE'}</p>${v2ResultState(technical.status === 'conflict' ? 'issue' : technical.status === 'match' ? 'partial' : 'open', technical.status === 'match' ? 'Erfasste Maße passen' : v2TechnicalLabel(item))}</div><h4>${esc(item.name)}</h4><p class="v2-focus-company">${esc(item.company)}</p><div class="v2-focus-product-grid"><div><small>TECHNIK</small><strong>${esc(v2TechnicalChecks(technical) || item.dimensions || 'Maße offen')}</strong><span>${esc(technical.note || 'Eignung separat prüfen.')}</span></div><div><small>HERKUNFT</small>${v2ResultState(tone, origin.label || 'Herkunft offen')}<span>${originStatement}<br>${esc(origin.scope || 'Rohholzregion und Lieferlos offen.')}</span></div></div><div class="v2-focus-product-actions">${external(item.source_url, 'Quellseite öffnen ↗')}${v2Button('detail', 'Quelldetails', `data-id="${esc(item.id)}"`, 'text-button')}${v2Button('select-candidate', chosen ? 'Aus Auswahl nehmen' : 'Für Vergleich auswählen', `data-id="${esc(item.id)}" aria-pressed="${chosen}"`, 'text-button')}</div>${item.source_label ? `<p class="v2-focus-source-scope">Quellenumfang: ${esc(item.source_label)}</p>` : ''}</article>`;
}

function v2ImpactPanel(row) {
  const refs = row.environment?.records || [];
  const scaled = refs.filter(ref => ref.project_value !== null && ref.project_value !== undefined);
  const mass = row.position.mass_kg ?? row.environment?.mass_estimate?.mass_kg;
  const massNote = row.position.mass_note || row.position.density_note || 'eigene Mengenannahme';
  return `<section class="v2-impact-panel" aria-labelledby="v2-impact-title"><div class="v2-focus-section-head"><div><p class="eyebrow">QUANTITATIVER UMWELTKONTEXT</p><h3 id="v2-impact-title">Drei verschiedene Aussageebenen</h3><p>Ein Materialfaktor, eine Hochrechnung und ein Artikelwert brauchen unterschiedliche Belege.</p></div>${v2Button('output', 'Alle KBOB-Referenzen ↗', 'data-output="environment"', 'text-button')}</div>
    <div class="v2-impact-levels">
      <article class="v2-impact-level"><div class="v2-impact-level-head"><span>01</span><div><small>VORHANDEN</small><h4>Generischer KBOB-Materialwert</h4></div></div>${refs.length ? `<div class="v2-impact-values">${refs.slice(0, 3).map(ref => `<div><strong>${fmtV2(ref.value)} <small>kg CO₂-eq / ${esc(ref.unit)}</small></strong><span>${esc(ref.label)}</span>${external(ref.source_url, 'KBOB-Quelle ↗')}</div>`).join('')}</div>${refs.length > 3 ? `<p>${refs.length - 3} weitere Referenz${refs.length - 3 === 1 ? '' : 'en'} im Umweltbereich.</p>` : ''}` : '<p>Für diesen Typ ist keine passende generische Referenz hinterlegt.</p>'}<p class="v2-impact-note">${refs[0] ? `${esc(refs[0].source_version)} · ${esc(refs[0].boundary || 'Bilanzgrenze in Quelle prüfen')}.` : 'Zuerst passenden Faktor und Bilanzgrenze bestimmen.'} Kein Wert eines ausgewählten Artikels.</p></article>
      <article class="v2-impact-level"><div class="v2-impact-level-head"><span>02</span><div><small>${scaled.length ? 'BEDINGTES SZENARIO' : 'EINGABE FEHLT'}</small><h4>Hochrechnung für die Position</h4></div></div>${scaled.length ? `<div class="v2-impact-values">${scaled.slice(0, 3).map(ref => `<div><strong>${fmtV2(ref.project_value)} <small>kg CO₂-eq</small></strong><span>${esc(ref.label)} · ${fmtV2(ref.reference_quantity)} ${esc(ref.unit)}</span></div>`).join('')}</div>${scaled.length > 3 ? `<p>${scaled.length - 3} weitere Szenariowerte im Umweltbereich.</p>` : ''}<p>Massenbasis: ${fmtV2(mass)} kg · ${esc(massNote)}. Dies ist nur ein massenskalierter KBOB-Materialwert.</p>` : '<strong class="v2-impact-missing">Kein Projektwert berechenbar</strong><p>Erforderlich: eine Gesamtmasse mit Beleg oder eine geometrische Menge mit ausdrücklich angegebener Rohdichte und Quelle. Einbaufeuchte und Produktdaten bleiben zu prüfen.</p>'}<p class="v2-impact-note">Transport, Montage, Nutzung und Austausch sind hier nicht berechnet. Der ecobau-Holzrechner 2024 ist nicht integriert.</p></article>
      <article class="v2-impact-level"><div class="v2-impact-level-head"><span>03</span><div><small>WEITERHIN OFFEN</small><h4>Artikel und regionale Wirkung</h4></div></div><strong class="v2-impact-missing">Nicht belegt</strong><p>Für einen Artikelwert fehlen die geprüfte Artikel-/Faktor-Zuordnung, Produktmasse und gegebenenfalls eine passende EPD. Für einen Transportvergleich fehlen reale Strecken, Verkehrsmittel und Mengen.</p><p class="v2-impact-note">Der Holzrechner modelliert generische Szenarien je m³ fest mit Produktart, Länderanteilen, Verarbeitung und Transport. Ohne diese Eingaben entsteht kein regionaler CO₂-Vorteil.</p></article>
    </div></section>`;
}

function v2PositionFocus(row) {
  const p = row.position, selected = row.selected || [], shown = selected.length ? selected : (row.candidates || []).slice(0, 2);
  const origin = v2ResultOrigin(row), tech = v2ResultTechnical(row);
  const links = [...(row.supplier_links || []), ...selected.flatMap(item => item.supplier_links || [])];
  const firstLink = links[0], firstEnv = row.environment?.records?.[0];
  const gaps = (row.gaps || []).slice(0, 3);
  return `<section class="v2-position-focus" id="v2-position-focus" aria-labelledby="v2-focus-title">
    <div class="v2-focus-title"><div><p class="eyebrow">POSITION IM DETAIL · ${esc(row.type.group_label)}</p><h2 id="v2-focus-title">${esc(p.title || row.type.label)}</h2><p>${esc(v2Amount(p))} · ${esc(v2Dims(p))}</p></div>${v2Button('edit-position', 'Bedarf bearbeiten', `data-id="${esc(p.id)}"`, 'subtle-button')}</div>
    <div class="v2-focus-demand"><div><small>ANWENDUNG</small><strong>${esc(p.application || 'Noch zu konkretisieren')}</strong></div><div><small>GEFORDERT</small><strong>${esc([p.species || 'Holzart offen', p.strength_class || 'Leistung offen'].join(' · '))}</strong></div><div><small>HERKUNFTSZIEL</small><strong>${esc(v2Origin[p.origin_goal] || 'Offen')}</strong><span>Gebiet: ${esc(v2RegionLabel(v2.region_scope))}${p.origin_region ? ' · Zusatzwunsch: ' + esc(p.origin_region) : ''}</span></div></div>
    <div class="v2-focus-outcome"><small>ENTSCHEIDUNGSSTAND DIESER POSITION</small><strong>${esc(row.producer_catalog?.selected?.length?'Produzentenquelle gemerkt; Freigabe offen':row.decision?.headline || 'Nachweise weiter klären')}</strong><p>${esc(row.producer_catalog?.selected?.length?'Massprüfung und Herkunft stehen bei den gemerkten Produkten. Technische Eignung, Lieferlos und Verfügbarkeit bestätigen.':row.decision?.summary || 'Artikelquelle, technische Eignung, Herkunft und Lieferlos getrennt prüfen.')}</p></div>
    <div class="v2-focus-section-head"><div><p class="eyebrow">ARTIKELWEG</p><h3>${selected.length ? `${selected.length} ausgewählte Quelle${selected.length === 1 ? '' : 'n'}` : 'Weitere Artikelquellen'}</h3><p>${selected.length ? 'Die Auswahl dokumentiert geprüfte Quellen, keine Bestellung oder Freigabe.' : 'Diese Treffer passen zur Produkttyp-Suche; Maße und Verwendung sind noch zu prüfen.'}</p></div>${v2Button('output', 'Alle Artikel & Technik ↗', 'data-output="compare"', 'text-button')}</div>
    ${shown.length ? `<div class="v2-focus-products">${shown.map(item => v2FocusProduct(item, p)).join('')}</div>` : `<div class="v2-inline-empty">Im lokalen Bestand gibt es keinen Kandidaten ohne erkannten Maßkonflikt.${row.alternatives?.length ? ` ${row.alternatives.length} Quellen weichen bei erfassten Maßen ab.` : ''} Öffne die Originalsuche oder frage einen geeigneten Betrieb an. ${v2Button('output', 'Artikelvergleich öffnen ↗', 'data-output="compare"', 'text-button')}</div>`}
    <div class="v2-focus-section-head"><div><p class="eyebrow">VIER GETRENNTE PRÜFUNGEN</p><h3>Was ist belegt, was fehlt?</h3></div></div>
    <div class="v2-focus-evidence">
      <article><small>01 · TECHNISCHE PASSUNG</small>${v2ResultState(tech.tone, tech.title)}<p>${esc(tech.note)}</p>${v2Button('output', 'Prüfung vertiefen ↗', 'data-output="compare"', 'text-button')}</article>
      <article><small>02 · ROHHOLZHERKUNFT</small>${v2ResultState(origin.tone, origin.title)}<p>${esc(origin.note)} Ziel: ${esc(v2Origin[p.origin_goal] || 'offen')} · ${esc(v2RegionLabel(v2.region_scope))}${p.origin_region ? ' · zusätzlicher Wunsch: ' + esc(p.origin_region) : ''}.</p><p>Ein Label-Firmenname ist kein Nachweis für das konkrete Rohholzlos.</p></article>
      <article><small>03 · BEZUG & VERARBEITUNG</small>${v2ResultState(row.providers?.national_count ? 'lead' : 'open', `${row.providers?.regional_count || 0} im Gebiet · ${row.providers?.outside_count || 0} ausserhalb · ${row.providers?.unknown_count || 0} offen`)}<p>${firstLink ? `${esc(firstLink.supplier_name || firstLink.company || 'Registerkontakt')}: ${esc(firstLink.relation_scope || firstLink.relation || 'Registerhinweis')}` : 'Registertreffer sind Anlaufstellen nach Tätigkeit und Standort. Sortiment und Lieferfähigkeit anfragen.'}</p>${firstLink?.source?.url ? external(firstLink.source.url, 'Registerbeleg ↗') : ''}${v2Button('output', 'Anlaufstellen öffnen ↗', 'data-output="providers"', 'text-button')}</article>
      <article><small>04 · UMWELTKONTEXT</small>${v2ResultState(firstEnv ? 'lead' : 'open', firstEnv ? `${row.environment.records.length} KBOB-Referenz${row.environment.records.length === 1 ? '' : 'en'}` : 'Keine Referenz')}<p>Generische Werte, Hochrechnung und Artikelbilanz sind getrennt. Zahlen und fehlende Eingaben stehen direkt darunter.</p>${v2Button('output', 'Umweltkontext öffnen ↗', 'data-output="environment"', 'text-button')}</article>
    </div>
    ${v2ImpactPanel(row)}
    ${v2TransportPlaceholder()}
    <div class="v2-focus-next"><div><p class="eyebrow">VOR DEM ENTSCHEID</p><h3>Diese Nachweise fehlen noch</h3></div><ul>${gaps.length ? gaps.map(gap => `<li>${esc(gap)}</li>`).join('') : '<li>Produktvariante, Lieferlos und Gültigkeit der Quellen bestätigen.</li>'}</ul>${v2Button('output', 'Im Vorhabenbericht ansehen ↗', 'data-output="report"', 'text-button')}</div>
    <details class="v2-focus-method"><summary>Quellen- und Methodengrenzen</summary><p>Die Lignumdata-Verweise führen zur Originalsuche; eine verlässliche Artikel-ID-Verknüpfung liegt hier noch nicht vor. ecobau-Bewertungen sind anwendungsbezogen und keinem gezeigten Handelsartikel bestätigt zugeordnet. Der Holzrechner ist nicht integriert. KBOB zeigt generische Materialwerte, keine regionale CO₂-Einsparung.</p>${row.sources.map(source => `<p>${external(source.url, source.label + ' · Originalsuche')}</p>`).join('')}${p.references.map(ref => `<p>${external(ref.url, 'Eigener Originalverweis')} · ${esc(ref.note)}</p>`).join('')}</details>
  </section>`;
}
