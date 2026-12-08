"""Explainable local product search: use, nominal sizes and origin stay separate."""
from __future__ import annotations

import json
import math
import re
from contextlib import closing
from functools import lru_cache
from pathlib import Path

import producer_catalog as catalog
from product_discovery import group_of,site_for,sites_for,in_area,site_in_area
from search_filters import strict_filter,species_names,LENGTH_OPERATORS
from producer_enrichment import extra_products
from product_use import LINEAR, classify, context, display_product

LABELS = {'width_mm':'Breite', 'height_mm':'Höhe', 'thickness_mm':'Stärke', 'length_mm':'Länge'}


@lru_cache(maxsize=3)
def _products(path, mtime, size):
    with closing(catalog.connect(path)) as con:
        rows=[]
        for r in con.execute('SELECT p.details_json,s.url FROM products p JOIN sources s ON s.id=p.source_id'):
            p=display_product(json.loads(r[0]));p['source_url']=r[1];rows.append(p)
        return rows


def products(pointer=catalog.POINTER):
    loc=catalog.location(pointer)
    if not loc: return []
    p=loc[0];stat=p.stat()
    rows=_products(p,stat.st_mtime_ns,stat.st_size)
    if Path(pointer).resolve()==catalog.POINTER.resolve():
        rows=rows+[display_product(x) for x in extra_products()]
    return rows


def dimension_check(key, requested, product, type_id):
    source_key='thickness_mm' if key=='height_mm' and type_id in LINEAR and product.get('height_mm') is None and 'height_mm' not in product.get('dimension_options',{}) else key
    fixed=product.get(source_key)
    option=product.get('dimension_options',{}).get(source_key,{})
    answer=dict(field=key, source_field=source_key, requested=requested, observed=fixed, option=option)
    if fixed is not None:
        status='match' if math.isclose(float(fixed),requested,abs_tol=1e-6) else 'cut' if key=='length_mm' and float(fixed)>requested else 'conflict'
    elif option.get('kind')=='options' and requested in option.get('values',[]):status='match'
    elif option.get('kind')=='options':status='conflict'
    elif option.get('kind') in ('range','maximum','approximate_range'):
        low=option.get('min',0);high=option.get('max')
        status='range' if high is not None and low<=requested<=high else 'conflict' if high is not None else 'unknown'
    else:status='unknown'
    answer['status']=status
    answer['label']=LABELS[key]+': '+{'match':'publiziertes Mass / angebotene Option','cut':'längere Handelslänge; Zuschnitt prüfen','range':'im publizierten Bereich; Ausführung anfragen','conflict':'weicht ab','unknown':'nicht eindeutig publiziert'}[status]
    if key=='width_mm' and status=='unknown' and product.get('deck_width_mm') is not None:
        answer['label']+='; Deckbreite ersetzt keine Nennbreite'
    return answer


def fits_reviewed_context(position,product):
    return not ((position.get('component_id') and product.get('reviewed_component_ids') and position['component_id'] not in product['reviewed_component_ids']) or (position.get('layer_id') and product.get('reviewed_layer_ids') and position['layer_id'] not in product['reviewed_layer_ids']))


def evaluate(position, product):
    if not fits_reviewed_context(position,product):return None
    use=product.get('presentation') or classify(product)
    if position['type_id'] not in use['type_ids']:return None
    checks=[dimension_check(k,float(v),product,position['type_id']) for k,v in position.get('dimensions',{}).items() if k in LABELS and v is not None]
    if any(c['status']=='conflict' for c in checks):return None
    requested_species=set(re.split(r'\s*[/,]\s*',position.get('species','').casefold()))-{''}
    observed_species={s.casefold() for s in product.get('species',[])}
    if requested_species and observed_species and not requested_species.intersection(observed_species):return None
    strength=position.get('strength_class','')
    declared=set(re.findall(r'\b(?:C\d{2}|D\d{2}|GL\d{2}[hc]|OSB/[34])\b',str(product.get('grade') or '')+' '+str(product.get('strength_class') or ''),re.I))
    strength_requested=bool(re.fullmatch(r'C\d{2}|D\d{2}|GL\d{2}[hc]|OSB/[34]',strength,re.I))
    if strength_requested and declared and strength.casefold() not in {s.casefold() for s in declared}:return None
    dims=position.get('dimensions',{})
    section_keys=('width_mm','height_mm') if position['type_id'] in LINEAR else ('thickness_mm','width_mm')
    section_complete=all(dims.get(k) for k in section_keys)
    status='not_requested' if not checks else 'unknown' if not section_complete or any(c['status']=='unknown' for c in checks) else 'range' if any(c['status']=='range' for c in checks) else 'cut' if any(c['status']=='cut' for c in checks) else 'match'
    open_items=[]
    if not section_complete:open_items.append('Benötigten Querschnitt vollständig angeben.')
    if requested_species and not observed_species:open_items.append('Gewünschte Holzart in der Quelle nicht eindeutig erfasst.')
    if strength_requested and not declared:open_items.append('Geforderte Festigkeitsklasse nicht publiziert / erfasst.')
    open_items.append('Eignung für die Anwendung, Lieferlos und aktuelle Lieferbarkeit bestätigen.')
    return dict(product=product,assignment=use,dimensions=checks,dimension_status=status,
                section_complete=section_complete,open_items=open_items,
                label={'match':'Angefragte Nennmasse belegt','cut':'Querschnitt belegt · Länge für Zuschnitt','range':'Massbereich · konkrete Ausführung anfragen','unknown':'Massangaben noch offen','not_requested':'Querschnitt noch nicht angegeben'}[status])


def match(position, pointer=catalog.POINTER, origin='CH', limit=12, offset=0, verified_only=False, query='', producer='', group='', area=None, strict_filters=False, length_operator='gte', search_contexts=None, length_upper=None, producer_names=None):
    if origin not in ('CH','all'):raise ValueError('Unbekannter Herkunftsfilter.')
    if length_operator not in LENGTH_OPERATORS:raise ValueError('Unbekannter Längenvergleich')
    if length_operator=='between' and (length_upper is None or length_upper<position.get('dimensions',{}).get('length_mm',0)):raise ValueError('Ungültiger Längenbereich')
    part,layer=context(position.get('component_id',''),position.get('layer_id',''))
    allowed=layer['type_ids'] if layer else list(dict.fromkeys(t for s in part['layers'] for t in s['type_ids'])) if part else None
    def context_types(c):
        part,layer=context(c.get('component_id',''),c.get('layer_id',''))
        return layer['type_ids'] if layer else list(dict.fromkeys(t for s in part['layers'] for t in s['type_ids'])) if part else []
    if search_contexts:
        allowed=list(dict.fromkeys(t for c in search_contexts for t in context_types(c)))
    if position['type_id'] and allowed is not None and position['type_id'] not in allowed:
        return dict(available=bool(catalog.location(pointer)),total=0,confirmed_count=0,items=[],selected=[],context_conflict=True,note='Produktart passt nicht zur gewählten Bauteilfunktion. Zuordnung bearbeiten.')
    rows=[];excluded_origin=0;producers=set();type_counts={};group_counts={};wood_options=set()
    terms=str(query).casefold().split()
    selected_ids=position.get('producer_product_ids',[]);selected=[]
    for p in products(pointer):
        if p['id'] in selected_ids:
            ev=evaluate(position,p)
            selected.append(ev or dict(product=p,assignment=classify(p),dimension_status='conflict',label='Auswahl passt nicht mehr zum Bedarf',dimensions=[],open_items=['Produktart, Holzart, Klasse oder Masse weichen ab.']))
            if p.get('origin_region')!='CH' or p.get('origin_status')=='Quellenkonflikt':
                selected[-1]['open_items']=selected[-1]['open_items']+['Keine konfliktfreie CH-Holzherkunft für diesen Eintrag dokumentiert.']
        fitting=[c for c in search_contexts if fits_reviewed_context(c,p)] if search_contexts else []
        if search_contexts and not fitting:continue
        if not search_contexts and not fits_reviewed_context(position,p):continue
        if not in_area(p.get('producer',''),area):continue
        use=p.get('presentation') or classify(p)
        types=[t for t in use['type_ids'] if allowed is None or t in allowed]
        if fitting:types=[t for t in types if any(t in context_types(c) for c in fitting)]
        if not position['type_id'] and not types:continue
        text=' '.join(str(p.get(k) or '') for k in ('family','producer','manufacturer_article_number','id')).casefold()
        facet_ok=(origin!='CH' or (p.get('origin_region')=='CH' and p.get('origin_status')!='Quellenkonflikt')) and p.get('record_type')!='table_row_unresolved' and all(term in text for term in terms) and (not producer or p.get('producer')==producer)
        if facet_ok and (not group or (group_of(p) or {}).get('id')==group):
            for type_ in types:
                facet_position={**position,'type_id':type_}
                if not strict_filters or strict_filter(facet_position,p,dimension_check,length_operator,length_upper):type_counts[type_]=type_counts.get(type_,0)+1
        current={**position,'type_id':position['type_id'] or types[0]}
        if fitting:
            selected_context=next((c for c in fitting if current['type_id'] in context_types(c)),None)
            if not selected_context:continue
            current.update(selected_context)
        wood_options.update(species_names(p.get('species',[])))
        if strict_filters and not strict_filter(current,p,dimension_check,length_operator,length_upper):continue
        evaluation=current
        if strict_filters:
            # Search comparisons do not describe a cut-to-length project need.
            evaluation={**current,'species':'','dimensions':{k:v for k,v in current.get('dimensions',{}).items() if k!='length_mm'}}
        ev=evaluate(evaluation,p)
        if not ev:continue
        if fitting:ev['matched_context']=selected_context
        if strict_filters and current.get('dimensions',{}).get('length_mm'):
            requested=current['dimensions']['length_mm'];option=p.get('dimension_options',{}).get('length_mm',{})
            length_status='cut' if length_operator=='gte' and p.get('length_mm',0) and p['length_mm']>requested else 'match' if p.get('length_mm') else 'match' if option.get('kind')=='options' and requested in option.get('values',[]) else 'cut' if length_operator=='gte' and option.get('kind')=='options' else 'range'
            length_check=dict(field='length_mm',source_field='length_mm',requested=requested,observed=p.get('length_mm'),option=option,status=length_status,label='Länge erfüllt Suchvergleich '+length_operator)
            ev['dimensions'].append(length_check)
            if ev['dimension_status']=='match' and length_status in ('cut','range'):ev['dimension_status']=length_status
            elif ev['dimension_status']=='not_requested':ev['dimension_status']='unknown'
            ev['label']={'match':'Angefragte Nennmasse belegt','cut':'Querschnitt belegt · Länge für Zuschnitt','range':'Massbereich · konkrete Ausführung anfragen','unknown':'Längenfilter erfüllt · Querschnitt noch offen'}[ev['dimension_status']]
        if verified_only and ev['dimension_status'] not in ('match','cut'):continue
        if origin=='CH' and (p.get('origin_region')!='CH' or p.get('origin_status')=='Quellenkonflikt'):
            excluded_origin+=1;continue
        if p.get('record_type')=='table_row_unresolved':continue
        text=' '.join(str(p.get(k) or '') for k in ('family','producer','manufacturer_article_number','id')).casefold()
        if terms and not all(term in text for term in terms):continue
        product_group=group_of(p)
        if product_group and (not producer or p.get('producer')==producer):
            id_=product_group['id'];group_counts.setdefault(id_,dict(**product_group,count=0));group_counts[id_]['count']+=1
        if group and (not product_group or product_group['id']!=group):continue
        producers.add(p.get('producer',''))
        if producer and p.get('producer')!=producer:continue
        if producer_names and p.get('producer') not in producer_names:continue
        ev['matched_type_id']=current['type_id']
        rows.append(ev)
    rank={'match':0,'cut':1,'range':2,'unknown':3,'not_requested':4}
    rows.sort(key=lambda x:(rank[x['dimension_status']],len(x['open_items']),x['product']['producer'],x['product']['family'],x['product']['id']))
    # Keep the response small; source prose and raw tables belong in details.
    for row in rows+selected:
        row['product']={k:v for k,v in row['product'].items() if k not in ('product_description','source_tables','source_row')}
    locations={}
    for row in rows:
        name=row['product']['producer'];known=[s for s in sites_for(name) if not area or site_in_area(s,area)];locations.setdefault(name,dict(producer=name,count=0,site=next(iter(known),None),sites=known));locations[name]['count']+=1
    return dict(available=bool(catalog.location(pointer)),total=len(rows),confirmed_count=sum(x['dimension_status'] in ('match','cut') for x in rows),
                items=rows[offset:offset+limit],selected=selected,excluded_origin_count=excluded_origin,origin_filter=origin,
                producers=sorted(producers),type_counts=type_counts,groups=list(group_counts.values()),locations=list(locations.values()),species_options=sorted(wood_options),
                missing_selected_ids=[id_ for id_ in selected_ids if not any(r['product']['id']==id_ for r in selected)],
                note='CH: produktbezogene Herstellerangabe ohne bekannten Konflikt. Suchzuordnung ist keine technische Freigabe.')
