/* Local producer data: published groups, concrete variants and original sources. */
(() => {
  'use strict';
  const state={producer:'',q:'',origin:'',view:'groups',group:'',groupName:'',page:1};
  let request=0, debounce;
  const typeLabel={article_variant:'Artikelvariante',documented_variant:'Dokumentierte Ausführung',catalogue_variant:'Katalogausführung',catalogue_variant_with_options:'Katalogausführung mit Optionen',product_family_with_options:'Angebotsfamilie',table_row_unresolved:'Tabellenzeile · Masse offen'};
  const fileURL=id=>'/api/producer-files/'+encodeURIComponent(id);
  const decimal=value=>Number(value).toLocaleString('de-CH',{maximumFractionDigits:3});
  const originLabel=p=>p.origin_status==='Quellenkonflikt'?'Herkunftskonflikt':p.origin_region?`Herstellerangabe ${p.origin_region}`:'Holzherkunft offen';
  const dimensionText=p=>{
    const fields=[['thickness_mm','Stärke'],['height_mm','Höhe'],['width_mm','Breite'],['deck_width_mm','Deckbreite'],['length_mm','Länge']];
    const parts=fields.flatMap(([key,label])=>{
      if(p[key]!=null)return [`${label} ${decimal(p[key])} mm`];
      const o=p.dimension_options?.[key];if(!o)return [];
      if(o.kind==='range'||o.kind==='approximate_range')return [`${label} ${decimal(o.min)}–${decimal(o.max)} mm`];
      if(o.kind==='maximum')return [`${label} bis ${decimal(o.max)} mm`];
      if(o.kind==='options')return [`${label} ${o.values.map(decimal).join(' / ')} mm`];
      if(o.kind==='mixed_widths')return [`${label} gemischt: ${o.values.map(decimal).join(' / ')} mm`];
      return [`${label}: ${o.raw||'offen'}`];
    });
    return parts.length?parts.join(' · '):'Masse nach Angebot oder im Original prüfen';
  };
  const badge=p=>`<span class="pc-origin ${p.origin_status==='Quellenkonflikt'?'pc-conflict':p.origin_region==='CH'?'pc-ch':''}">${esc(originLabel(p))}</span>`;
  const errors=message=>`<p class="pc-error" role="alert">${esc(message)}</p>`;
  window.renderProducerCatalog=async function(){
    const workspace=$('#workspace');
    workspace.innerHTML='<section id="producer-catalog" class="producer-catalog"><p class="eyebrow">LOKAL GESPEICHERTE PRODUZENTENDATEN</p><h1>Originalbestände</h1><p class="pc-intro">Produktgruppen, Ausführungen und Herkunft anhand ihrer Originalquellen prüfen.</p><div class="loading" role="status">Sortimentsbestand wird geladen …</div></section>';
    try{
      const info=await api('/api/producer-catalog/summary');
      if(!['#sortimente','#quellen'].includes(location.hash))return;
      const root=$('#producer-catalog');
      if(!info.available){root.innerHTML+=errors(info.note);root.querySelector('.loading')?.remove();return;}
      const r=info.report;
      root.innerHTML=`<p class="eyebrow">LOKAL GESPEICHERTE PRODUZENTENDATEN</p><h1>Originalbestände</h1><p class="pc-intro">Öffentlich beschriebene Sortimente von Sägereien und Holzproduzenten. Suche nach Produktname, Produktgruppe oder Artikelnummer und prüfe Masse und Herkunft in der zugehörigen Quelle.</p>
      <div class="pc-kpis"><div><strong>${num(r.product_groups)}</strong><span>Sortimentsgruppen</span></div><div><strong>${num(r.structured_variants)}</strong><span>Artikel / dokumentierte Ausführungen</span></div><div><strong>${num(r.distinct_source_urls)}</strong><span>Originalquellen · ${num(r.pdf_files)} PDF-Stände</span></div></div>
      <p class="pc-count-note">Zusätzlich ${num(r.family_records)} Datensätze mit Angebotsfamilien oder offenen Optionen. Die Zahlen sind keine vollständige Artikelanzahl der Unternehmen.</p>
      <details class="pc-coverage"><summary>Abdeckung nach Produzent ansehen</summary><div class="pc-table-scroll"><table><thead><tr><th>Produzent / Anbieter</th><th>Gruppen</th><th>Ausführungen</th><th>Familien / Optionen</th><th>Einordnung</th></tr></thead><tbody>${info.coverage.map(c=>`<tr><td><button type="button" class="pc-producer-choice" data-pc-producer="${esc(c.name)}">${esc(c.name)}</button></td><td>${num(c.groups)}</td><td>${num(c.variant_records)}</td><td>${num(c.family_records)}</td><td>${esc(c.note)}</td></tr>`).join('')}</tbody></table></div></details>
      <div class="pc-controls"><div class="field pc-search"><label for="pc-query">Produkt, Gruppe oder Artikelnummer</label><input id="pc-query" type="search" placeholder="z. B. Dachlatten, Brettschichtholz, 100229" value="${esc(state.q)}"></div><div class="field"><label for="pc-producer">Produzent / Anbieter</label><select id="pc-producer">${opts(info.coverage.map(c=>c.name),state.producer,'Alle Produzenten')}</select></div><div class="field"><label for="pc-view">Ansicht</label><select id="pc-view"><option value="groups" ${state.view==='groups'?'selected':''}>Sortimentsgruppen</option><option value="products" ${state.view==='products'?'selected':''}>Artikel und Ausführungen</option></select></div><div class="field"><label for="pc-origin">Holzherkunft</label><select id="pc-origin">${opts([{value:'CH',label:'CH · Herstellerangabe'},{value:'foreign',label:'Andere Herkunftsangabe'},{value:'unknown',label:'Unbekannt'},{value:'multiple',label:'Mehrere Herkunftsländer'},{value:'conflict',label:'Quellenkonflikt'}],state.origin,'Alle Herkunftsstände')}</select></div></div>
      <div id="pc-context"></div><div class="pc-result-heading"><p id="pc-result-status" role="status" aria-live="polite"></p><div class="pc-exports"><span>Bestand:</span><a href="${fileURL('export:sqlite')}" download="produzenten.sqlite3">SQLite</a><a href="${fileURL('export:json')}" download="produzenten.json">JSON</a><a href="${fileURL('export:csv')}" download="produzenten.csv">CSV</a></div></div><div id="pc-results" class="pc-grid"></div><div id="pc-pagination"></div>
      <p class="pc-boundary">CH bezeichnet eine dokumentierte Herstellerangabe. Firmensitz, Herstellungsort und Rohholzherkunft bleiben getrennt. Unternehmensangaben und unbekannte Herkunft werden nicht als Liefernachweis ausgegeben.</p>`;
      root.querySelector('#pc-query').addEventListener('input',e=>{state.q=e.target.value;state.page=1;clearTimeout(debounce);debounce=setTimeout(load,180);});
      for(const [id,key] of [['pc-producer','producer'],['pc-view','view'],['pc-origin','origin']])root.querySelector('#'+id).addEventListener('change',e=>{state[key]=e.target.value;state.page=1;if(key==='producer'||key==='view'){state.group='';state.groupName='';}load();});
      root.addEventListener('click',event=>{
        const button=event.target.closest('button');if(!button)return;
        if(button.dataset.pcProducer!=null){state.producer=button.dataset.pcProducer;state.group='';state.page=1;$('#pc-producer').value=state.producer;load();}
        if(button.dataset.pcGroup){state.group=button.dataset.pcGroup;state.groupName=button.dataset.pcName;state.view='products';state.page=1;state.q='';$('#pc-query').value='';$('#pc-view').value='products';load();}
        if(button.hasAttribute('data-pc-clear')){state.group='';state.groupName='';state.view='groups';state.page=1;$('#pc-view').value='groups';load();}
        if(button.dataset.pcPage){state.page=Number(button.dataset.pcPage);load();}
        if(button.dataset.pcProduct)showProduct(button.dataset.pcProduct);
      });
      load();
    }catch(error){if(['#sortimente','#quellen'].includes(location.hash))$('#producer-catalog').innerHTML+=errors(error.message);}
  };
  async function load(){
    const mine=++request;
    const results=$('#pc-results');if(!results)return;
    results.setAttribute('aria-busy','true');
    $('#pc-result-status').textContent='Passende Einträge werden geladen …';
    $('#pc-context').innerHTML=state.group?`<div class="pc-group-context">Gruppe: <strong>${esc(state.groupName)}</strong><button type="button" data-pc-clear>Alle Gruppen ansehen</button></div>`:'';
    try{
      const params=new URLSearchParams({...state,page_size:'24'});
      const found=await api('/api/producer-catalog?'+params);
      if(mine!==request||!['#sortimente','#quellen'].includes(location.hash))return;
      $('#pc-result-status').textContent=`${num(found.total)} ${state.view==='groups'?'Sortimentsgruppen':'Datensätze'} gefunden`;
      results.innerHTML=found.items.length?found.items.map(state.view==='groups'?groupCard:productCard).join(''):'<p class="pc-no-results">Keine passenden Einträge in diesem Datenstand. Filter ändern oder Originalquellen prüfen.</p>';
      $('#pc-pagination').innerHTML=found.pages>1?`<div class="pc-pages"><button type="button" data-pc-page="${found.page-1}" ${found.page<=1?'disabled':''}>← Zurück</button><span>Seite ${num(found.page)} / ${num(found.pages)}</span><button type="button" data-pc-page="${found.page+1}" ${found.page>=found.pages?'disabled':''}>Weiter →</button></div>`:'';
    }catch(error){if(mine===request)results.innerHTML=errors(error.message);}
    finally{if(mine===request)results.removeAttribute('aria-busy');}
  }
  function groupCard(g){
    return `<article class="pc-card pc-group"><p class="eyebrow">${esc(g.producer)}</p><h2>${esc(g.name)}</h2><p class="pc-description">${esc(g.description.slice(0,190))}${g.description.length>190?' …':''}</p><p class="pc-card-count">${num(g.variant_records)} dokumentierte Ausführungen · ${num(g.source_ids.length)} Quellenstände</p><p class="pc-detail-status">${esc(g.detail_status)}</p><button type="button" class="button" data-pc-group="${esc(g.id)}" data-pc-name="${esc(g.name)}">Gruppe ansehen ↗</button></article>`;
  }
  function productCard(p){
    return `<article class="pc-card">${productShape(p)}<p class="eyebrow">${productProducerLogo(p)}</p><h2>${esc(p.family)}</h2><p class="pc-type">${esc(typeLabel[p.record_type]||'Dokumentierter Datensatz')}${p.manufacturer_article_number?' · Art. '+esc(p.manufacturer_article_number):''}</p><p class="pc-dimensions pc-compact-dimensions"><strong>${esc(productCompactDimensions(p,p.presentation?.type_ids?.[0]).value)}</strong><small>${esc(productCompactDimensions(p,p.presentation?.type_ids?.[0]).label)}</small></p>${productOriginBadge(p)}${p.grade||p.surface?`<p class="pc-attributes">${esc([p.grade,p.surface].filter(Boolean).join(' · '))}</p>`:''}${p.cad_options?.length?'<p class="pc-cad-tag">DXF-Optionen · eigene Ableitungen</p>':''}<button type="button" class="button" data-pc-product="${esc(p.id)}">Details & Quellen ↗</button></article>`;
  }
  window.showProducerProduct=showProduct;
  async function showProduct(id,target=null){
    const dialog=$('#detail-dialog'),body=target||$('#dialog-body'),heading=target?'hp-detail-title':'dialog-title';
    body.dataset.productId=id;
    body.innerHTML=`<h2 id="${heading}" tabindex="-1">Produktdetails werden geladen …</h2>`;
    if(!target&&!dialog.open)dialog.showModal();
    try{
      const {product:p,sources}=await api('/api/producer-catalog/product?id='+encodeURIComponent(id));
      if(!body.isConnected||body.dataset.productId!==id||(!target&&!dialog.open))return;
      const ref=p.drawing_reference;
      const imageSource=p.media?`<p class="pc-image-credit">${external(p.media.source_page,'Bildquelle: '+p.media.credit)} · ${esc({family:'Produktbeispiel; keine Darstellung jeder Einzelvariante',technical_drawing:'Herstellerzeichnung; Profilprinzip, kein Formatvergleich',application:'Anwendungsbeispiel',production:'Produktionsbeispiel'}[p.media.kind]||'Herstellerbild')}</p>`:'';
      const claims=p.origin_claims?.length?'<h3>Herkunftsaussagen</h3>'+p.origin_claims.map(c=>`<p class="pc-evidence"><strong>${esc(c.region)}</strong> · ${esc(c.evidence)}<br><span>${esc(c.scope)} · ${esc(c.locator)}</span></p>`).join(''):'';
      body.innerHTML=`<div class="pc-product-detail">${productShape(p)}${imageSource}<p class="eyebrow">${esc(p.producer)}</p><h2 id="${heading}" tabindex="-1">${esc(p.family)}</h2><p class="pc-type">${esc(typeLabel[p.record_type]||'Dokumentierter Datensatz')}${p.manufacturer_article_number?' · Art. '+esc(p.manufacturer_article_number):''}</p><p class="hw-reference">${p.terrace_update ? esc(p.product_description)+'<br><a href="Varianten.html#id='+encodeURIComponent(p.id)+'" target="_blank" rel="noopener">Alle Masse ansehen ↗</a>' : '<a href="Varianten.html#id='+encodeURIComponent(p.id)+'" target="_blank" rel="noopener">Masse der Produktfamilie ansehen ↗</a>'}</p><p class="pc-dimensions">${esc(dimensionText(p))}</p>${productOriginBadge(p)}<dl><dt>Qualität</dt><dd>${esc(p.grade||'nicht angegeben')}</dd><dt>Oberfläche</dt><dd>${esc(p.surface||'nicht angegeben')}</dd><dt>Holzarten</dt><dd>${esc(p.species?.join(' / ')||'nicht angegeben')}</dd>${p.density_kg_m3?`<dt>Rohdichte</dt><dd>${esc(p.density_kg_m3)} kg/m³ · keine Plattendicke</dd>`:''}${p.edge_profiles?.length?`<dt>Kanten</dt><dd>${esc(p.edge_profiles.join(' / '))}</dd>`:''}<dt>Anbieterrolle</dt><dd>${esc(p.producer_role||'Eigenproduktion / Handel je Produkt prüfen')}</dd></dl>
      ${p.origin_review?`<p class="pc-evidence">Herkunftsprüfung ${esc(p.origin_review.checked_on)} · ${esc(p.origin_review.reason)}</p>`:''}${claims}${p.context_origin_claims?.length?'<h3>Weiterer Quellenkontext</h3>'+p.context_origin_claims.map(c=>`<p class="pc-evidence">${esc(c.region)} · ${esc(c.evidence)}<br>Allgemeine Sortimentsangabe; nicht derselben konkreten Tabellenzeile zugeordnet.</p>`).join(''):''}${p.material_construction?`<p class="pc-evidence"><strong>Aufbau:</strong> ${esc(p.material_construction)}</p>`:''}${p.execution_options?.length?`<p class="pc-evidence"><strong>Auf Wunsch:</strong> ${esc(p.execution_options.join(' · '))}</p>`:''}${p.origin_context?`<p class="pc-evidence">${esc(p.origin_context)}</p>`:''}${p.facts_checked_on?`<p class="pc-evidence">Artikeldetails zusätzlich geprüft: ${esc(p.facts_checked_on)}. Die verknüpften Detailquellen stehen unten.</p>`:''}
      ${p.issues?.length?`<h3>Offene Punkte</h3><ul>${p.issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:''}
      ${p.cad_options?.length?`<h3>DXF-Kantenoptionen</h3><p>Eigene Nennkonturen. Kantenoption ausdrücklich wählen; keine Hersteller- oder Fertigungsfreigabe.</p><div class="pc-file-links">${p.cad_options.map(a=>`<a href="${fileURL('cad:'+a.asset_id)}" download>${esc(a.edge_option)} · DXF herunterladen</a>`).join('')}</div>`:''}
      <h3>Originalquellen</h3>${sources.map(s=>`<div class="pc-source"><strong>${esc(s.producer||p.producer)}</strong><p>${esc(s.url)}</p><div class="pc-file-links">${external(s.url,'Original beim Anbieter')}${s.is_pdf?`<a href="${fileURL(s.id)}${ref?.source_id===s.id&&ref.pdf_page?'#page='+Number(ref.pdf_page):''}" target="_blank" rel="noopener noreferrer">Gespeichertes PDF${ref?.source_id===s.id&&ref.pdf_page?' · Seite '+Number(ref.pdf_page):''}</a>`:''}</div><small>Abruf: ${esc(s.retrieved_at?.slice(0,10)||'dokumentierter Quellenstand')} · SHA-256: ${esc(s.sha256?.slice(0,16)||'nicht vorhanden')}…</small></div>`).join('')}
      <details class="pc-original"><summary>Übertragene Originalangaben und Fundstelle</summary><p>${esc(p.source_locator)}</p><pre>${esc(Array.isArray(p.source_row)?p.source_row.join(' | '):p.source_row||'')}</pre>${p.source_tables?.length?`<pre>${esc(p.source_tables.map(t=>t.map(r=>r.join(' | ')).join('\n')).join('\n\n'))}</pre>`:''}${p.product_description?`<p>${esc(p.product_description)}</p>`:''}</details><p class="pc-boundary">Geometrie: ${esc(p.geometry_status)}. Ein unbekannter Wert ist keine bestätigte Null und kein Liefernachweis.</p></div>`;
      if(target&&['hp-detail-body','hp-map-product-detail'].includes(body.id))hpPresentDetail(body,p);
    }catch(error){if(body.isConnected&&body.dataset.productId===id)body.innerHTML=`<h2 id="${heading}">Produktdetail nicht verfügbar</h2>`+errors(error.message);}
  }
})();
