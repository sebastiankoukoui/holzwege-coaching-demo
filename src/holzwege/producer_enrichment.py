"""Small, reviewed additions and media mappings, separate from the source snapshot."""
from __future__ import annotations
import json
import re
from functools import lru_cache
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
FILE=ROOT/'daten/planung/produzenten-ergaenzungen-v1.json'
MEDIA=ROOT/'daten/planung/produkt-medien-v1.json'

@lru_cache(maxsize=4)
def _read(path,mtime):
    return json.loads(Path(path).read_text(encoding='utf-8'))

def read(path):
    return _read(str(path),path.stat().st_mtime_ns) if path.is_file() else {}

def extra_products():
    return [dict(p) for p in read(FILE).get('products',[])]

def extra_sources_for(product):
    ids = {product['source_id'], *product.get('additional_source_ids', [])}
    ids.update(claim['source_id'] for claim in product.get('origin_claims', []))
    return [dict(source, is_pdf=False) for source in read(FILE).get('sources', []) if source['id'] in ids]

def extra_detail(id_):
    p = next((dict(p) for p in read(FILE).get('products', []) if p['id'] == id_), None)
    return dict(product=p, sources=extra_sources_for(p)) if p else None

def media_for(product,use):
    data=read(MEDIA);assets=data.get('assets',{})
    def public(id_):
        a=assets.get(id_,{})
        if not a.get('local_file'):return None
        return {**{k:a.get(k,'') for k in ('id','alt','credit','kind','source_page','rights','usage','preview_use','label')},
                'url':'/api/producer-files/media:'+id_}
    result={}
    logo=public(data.get('logos',{}).get(product.get('producer')))
    if logo:result['producer_logo']=logo
    asset_id=product.get('media_id')
    if not asset_id:
        for binding in data.get('bindings',[]):
            if binding['producer']!=product.get('producer'):continue
            if not set(binding.get('type_ids',[])).intersection(use.get('type_ids',[])):continue
            if binding.get('family_regex') and not re.search(binding['family_regex'],product.get('family',''),re.I):continue
            asset_id=binding['asset_id'];break
    image=public(asset_id)
    if image:
        linear={'vollholz_konstruktionsholz','kvh','bsh','balkenschichtholz','stabschichtholz','furnierschichtholz','dachlatte','konterlatte'}
        fixed=(product.get('width_mm') or product.get('deck_width_mm')) and (product.get('height_mm') or product.get('thickness_mm')) and set(use.get('type_ids',[]))&linear
        # A family photo cannot illustrate different nominal beam sections accurately.
        if image.get('preview_use')=='context_only' or (fixed and product.get('id') not in assets[asset_id].get('variant_ids',[])):
            result['reference_media']=image
        else:
            image['alternatives']=[a for id_ in product.get('media_alternatives',[]) if (a:=public(id_))]
            result['media']=image
    return result

def media_resource(id_,root):
    a=read(MEDIA).get('assets',{}).get(id_,{})
    if not a.get('local_file'):return None
    path=(root/a['local_file']).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():return None
    if path.suffix.lower() not in ('.svg','.png','.jpg','.jpeg','.webp'):return None
    return path,a['mime']
