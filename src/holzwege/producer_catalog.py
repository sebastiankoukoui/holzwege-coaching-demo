"""Read-only access to the explicitly configured local producer snapshot."""
from __future__ import annotations

import json
import mimetypes
import sqlite3
from product_use import display_product
import producer_enrichment as enrichment
import origin_review
import catalogue_rows
from collections import Counter
from contextlib import closing
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
POINTER=ROOT/'daten/lokal/produzenten/stand.json'


def location(pointer=POINTER):
    if not pointer.is_file():return None
    spec=json.loads(pointer.read_text(encoding='utf-8'))
    path=(pointer.parent/Path(spec['database'])).resolve()
    root=(pointer.parent/Path(spec['data_root'])).resolve()
    if path.name!='produkte.sqlite3' or not path.is_relative_to(root) or not path.is_file():
        raise ValueError('Konfigurierter Produzentenbestand fehlt oder liegt ausserhalb der Datenablage')
    return path,root


def additions(pointer):
    return enrichment.extra_products() if Path(pointer).resolve()==POINTER.resolve() else []

def addition_groups(products):
    groups=[]
    for product in products:
        family=product.get('record_type')=='product_family_with_options'
        groups.append(dict(id='reviewed-group:'+product['id'],producer=product['producer'],name=product['family'],
                           description=product.get('product_description',''),product_ids=[product['id']],
                           source_ids=[product['source_id'],*product.get('additional_source_ids',[])],
                           variant_records=int(not family),family_records=int(family),
                           detail_status='Geprüfte Angebotsfamilie' if family else 'Dokumentierte Ausführung'))
    return groups


def addition_filter(item,query,view):
    producer=one(query,'producer');q=one(query,'q').casefold();group=one(query,'group');origin=one(query,'origin')
    if producer and item['producer']!=producer:return False
    if q and q not in ' '.join(str(item.get(k) or '') for k in ('family','producer','id')).casefold():return False
    if group and view=='products' and group!='reviewed-group:'+item['id']:return False
    if origin=='CH' and (item.get('origin_region')!='CH' or item.get('origin_status')=='Quellenkonflikt'):return False
    if origin=='unknown' and (item.get('origin_region') is not None or item.get('origin_countries') or item.get('origin_status')=='Quellenkonflikt'):return False
    if origin=='multiple' and len(item.get('origin_countries',[]))<2:return False
    if origin=='conflict' and item.get('origin_status')!='Quellenkonflikt':return False
    if origin=='foreign' and item.get('origin_region') in ('CH',None):return False
    return True


def connect(path):
    con=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    con.row_factory=sqlite3.Row
    con.create_function('fold',1,lambda s:str(s or '').casefold(),deterministic=True)
    from olwo_facts import enrich
    def reviewed(raw):return catalogue_rows.enrich(origin_review.enrich(enrich(json.loads(raw))))
    con.create_function('hw_origin',1,lambda raw:reviewed(raw).get('origin_region'),deterministic=True)
    con.create_function('hw_origin_status',1,lambda raw:reviewed(raw).get('origin_status'),deterministic=True)
    con.create_function('hw_origin_count',1,lambda raw:len(reviewed(raw).get('origin_countries',[])),deterministic=True)
    return con


def one(query,key,default=''):
    value=query.get(key,[default])[0]
    return str(value)[:200]


def summary(pointer=POINTER):
    loc=location(pointer)
    if not loc:return dict(available=False,coverage=[],report={},note='Noch kein lokaler Produzentenbestand angebunden.')
    with closing(connect(loc[0])) as con:
        metadata={r['key']:json.loads(r['value_json']) for r in con.execute('SELECT * FROM metadata')}
    report=metadata['report']
    public={k:v for k,v in report.items() if k not in ['unresolved_pdf_rows','parse_errors','pending_valid_urls']}
    public['unresolved_pdf_rows']=len(report['unresolved_pdf_rows'])
    public['parse_errors']=len(report['parse_errors'])
    public['pending_valid_urls']=len(report['pending_valid_urls'])
    types=report['counts_by_record_type']
    public['structured_variants']=report['product_records']-types.get('product_family_with_options',0)-types.get('table_row_unresolved',0)
    public['family_records']=types.get('product_family_with_options',0)
    extra=additions(pointer)
    if extra:
        by_type=Counter(p['record_type'] for p in extra)
        families=by_type['product_family_with_options']
        public['product_records']+=len(extra)
        public['family_records']+=families
        public['structured_variants']+=len(extra)-families
        public['product_groups']+=len(extra)
        public['counts_by_record_type']=dict(Counter(types)+by_type)
        coverage=[dict(c) for c in metadata['coverage']]
        for p in extra:
            c=next((c for c in coverage if c['name']==p['producer']),None)
            if not c:
                c=dict(name=p['producer'],groups=0,variant_records=0,family_records=0,note='Quellengeprüfte Ergänzungen.')
                coverage.append(c)
            c['groups']+=1
            key='family_records' if p['record_type']=='product_family_with_options' else 'variant_records'
            c[key]+=1
        metadata['coverage']=coverage
        with closing(connect(loc[0])) as con:urls={r[0] for r in con.execute('SELECT url FROM sources')}
        public['distinct_source_urls']+=len({p['source_url'] for p in extra}-urls)
    return dict(available=True,report=public,coverage=metadata['coverage'],
                note='Gespeicherte Sortimentsgruppen und Ausführungen; kein vollständiger ERP- oder Lagerbestand. CH bedeutet Herstellerangabe, keinen Chargennachweis.')


def _like(value):
    return '%'+value.casefold().replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%'


def search(query,pointer=POINTER):
    loc=location(pointer)
    if not loc:return dict(available=False,total=0,items=[],page=1,pages=0)
    view=one(query,'view','groups')
    if view not in ('groups','products'):raise ValueError('Unbekannte Ansicht')
    try:page=max(1,min(100000,int(one(query,'page','1'))));size=max(1,min(100,int(one(query,'page_size','24'))))
    except ValueError:raise ValueError('Ungültige Seitennummer')
    extra=additions(pointer)
    params=[];where=[]
    producer=one(query,'producer');q=one(query,'q');gid=one(query,'group');region=one(query,'origin')
    if producer:where.append(('g' if view=='groups' else 'p')+'.producer=?');params.append(producer)
    if q:
        if view=='groups':where.append("fold(g.name||' '||g.producer) LIKE ? ESCAPE '\\'")
        else:where.append("fold(p.family||' '||p.producer||' '||p.id||' '||coalesce(json_extract(p.details_json,'$.grade'),'')||' '||coalesce(json_extract(p.details_json,'$.surface'),'')) LIKE ? ESCAPE '\\'")
        params.append(_like(q))
    if view=='products' and gid:
        where.append('EXISTS(SELECT 1 FROM product_group_links l WHERE l.product_id=p.id AND l.group_id=?)');params.append(gid)
    origin_where=None
    if region=='CH':origin_where="hw_origin(p.details_json)='CH' AND hw_origin_status(p.details_json)!='Quellenkonflikt'"
    elif region=='unknown':origin_where="hw_origin(p.details_json) IS NULL AND hw_origin_count(p.details_json)=0 AND hw_origin_status(p.details_json)!='Quellenkonflikt'"
    elif region=='conflict':origin_where="hw_origin_status(p.details_json)='Quellenkonflikt'"
    elif region=='foreign':origin_where="hw_origin(p.details_json) IS NOT NULL AND hw_origin(p.details_json)!='CH' AND hw_origin_status(p.details_json)!='Quellenkonflikt'"
    elif region=='multiple':origin_where="hw_origin_count(p.details_json)>1 AND hw_origin_status(p.details_json)!='Quellenkonflikt'"
    elif region:raise ValueError('Unbekannter Herkunftsfilter')
    if origin_where:
        where.append(origin_where if view=='products' else 'EXISTS(SELECT 1 FROM product_group_links l JOIN products p ON p.id=l.product_id WHERE l.group_id=g.id AND '+origin_where+')')
    table='product_groups g' if view=='groups' else 'products p'
    alias='g' if view=='groups' else 'p'
    suffix=' WHERE '+' AND '.join(where) if where else ''
    with closing(connect(loc[0])) as con:
        total=con.execute('SELECT count(*) FROM '+table+suffix,params).fetchone()[0]
        rows=con.execute('SELECT '+alias+'.details_json FROM '+table+suffix+' ORDER BY '+alias+'.producer,'+alias+('.name' if view=='groups' else '.family')+f' LIMIT ? OFFSET ?',params+([100000,0] if extra else [size,(page-1)*size])).fetchall()
        items=[json.loads(r[0]) for r in rows]
        if extra:
            found=[p for p in extra if addition_filter(p,query,view)]
            items+=addition_groups(found) if view=='groups' else found
            items.sort(key=lambda p:(p['producer'],p['name' if view=='groups' else 'family']))
            total=len(items);items=items[(page-1)*size:page*size]
        if view=='products':
            items=[display_product(p) for p in items]
        if view=='groups':
            for g in items:
                g['description']=g['description'][:500]
                g['product_count']=len(g.pop('product_ids'))
    return dict(available=True,total=total,items=items,page=page,page_size=size,pages=(total+size-1)//size,view=view)


def detail(id_,pointer=POINTER):
    if Path(pointer).resolve()==POINTER.resolve():
        extra=enrichment.extra_detail(id_)
        if extra:return dict(product=display_product(extra['product']),sources=extra['sources']+origin_review.sources_for(extra['product']))
    loc=location(pointer)
    if not loc:return None
    with closing(connect(loc[0])) as con:
        row=con.execute('SELECT details_json FROM products WHERE id=?',(id_,)).fetchone()
        if not row:return None
        p=display_product(json.loads(row[0]));ids=[p['source_id']]+p.get('additional_source_ids',[])
        if p.get('drawing_reference'):ids.append(p['drawing_reference']['source_id'])
        for claim in p.get('origin_claims',[]):ids.append(claim['source_id'])
        sources=[]
        for id_ in dict.fromkeys(ids):
            row=con.execute('SELECT details_json FROM sources WHERE id=?',(id_,)).fetchone()
            if row:
                s=json.loads(row[0]);s['is_pdf']=s.get('local_file','').endswith('.pdf');sources.append(s)
        sources += enrichment.extra_sources_for(p) + origin_review.sources_for(p)
        unique={}
        for source in sources:
            unique.setdefault(source['url'], source)
        sources=list(unique.values())
        return dict(product=display_product(p),sources=sources)


def resource(id_,pointer=POINTER):
    loc=location(pointer)
    if not loc:return None
    db,root=loc
    if id_.startswith('origin-review:') and Path(pointer).resolve()==POINTER.resolve():
        return origin_review.resource(id_)
    if id_.startswith('media:') and Path(pointer).resolve()==POINTER.resolve():
        return enrichment.media_resource(id_[6:],root)
    if any(c in id_ for c in ['/','\\','\x00']):return None
    with closing(connect(db)) as con:
        if id_.startswith('cad:'):
            row=con.execute('SELECT file FROM cad_assets WHERE id=?',(id_[4:],)).fetchone()
            path=(db.parent/row[0]).resolve() if row else None
        elif id_.startswith('export:'):
            names={'sqlite':'produkte.sqlite3','json':'produkte.json','csv':'produkte.csv'}
            name=names.get(id_[7:]);path=(db.parent/name).resolve() if name else None
        else:
            row=con.execute('SELECT details_json FROM sources WHERE id=?',(id_,)).fetchone()
            s=json.loads(row[0]) if row else {}
            path=Path(s['original_file']).resolve() if s.get('original_file') else None
    if not path or not path.is_relative_to(root) or not path.is_file():return None
    if path.suffix.lower() not in ('.pdf','.dxf','.sqlite3','.json','.csv','.html'):return None
    mime={'.dxf':'application/dxf','.sqlite3':'application/octet-stream','.html':'text/plain; charset=utf-8'}.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    return path,mime
