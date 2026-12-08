"""Cross-manufacturer product groups and explicitly linked provider sites."""
import re
import json
from pathlib import Path
from functools import lru_cache
from hausschnitt import load_hausschnitt
from region_scope import evaluate_scope

GROUPS=[('traufbalken','Traufbalken',r'traufbalken'),('traufbretter','Traufbretter',r'traufbrett'),
        ('ort-stirnbretter','Ort- und Stirnbretter aus Massivholzplatten',r'ort.*stirnbrett'),
        ('doppellatten','Doppellatten',r'doppellatte'),('rhomboid','Rhomboidschalung',r'rhomboid|rhombus'),('sichtnut','Schalung mit Sichtnut',r'sichtnut'),
        ('stuelp','Stülpschalung',r'stülp|stuelp'),('nut-kamm','Nut- und Kammbretter',r'nut.*kamm|nut.*feder'),
        ('deckleisten','Deckleisten / Deckelschalung',r'deckleist|deckel'),('schirm','Schirmbretter',r'schirmbrett'),
        ('duo','Duo',r'^duo(?!.*trio)'),('trio','Trio',r'^trio'),('quattro','Quattro',r'^quattro')]

def group_of(p):
    for id_,label,pattern in GROUPS:
        if re.search(pattern,p.get('family',''),re.I):return dict(id=id_,label=label)
    return None

# Only reviewed identity links. A firm address is not a wood-origin point.
ALIASES={'Schilliger Holz':'Schilliger Holz AG','Blumer Lehmann':'Blumer Lehmann AG',
         'Hüsser Holzleimbau':'Hüsser Holzleimbau AG','OLWO':'OLWO AG',
         'Tschopp':'Tschopp Holzindustrie AG','Swiss Krono':'SWISS KRONO AG',
         'Tschopp Holzindustrie':'Tschopp Holzindustrie AG','SWISS KRONO':'SWISS KRONO AG',
         'Fagus Suisse':'Fagus Suisse SA','Lignatherm':'Lignatherm AG'}

SITE_FILE=Path(__file__).resolve().parents[2]/'daten/planung/anbieter-standorte-v1.json'

@lru_cache(maxsize=1)
def reviewed_sites():
    return json.loads(SITE_FILE.read_text(encoding='utf-8'))['providers']

def sites_for(producer):
    canonical=ALIASES.get(producer,producer)
    reviewed=next((p for p in reviewed_sites() if p['producer']==canonical),None)
    return reviewed['sites'] if reviewed else ([sites()[canonical]] if canonical in sites() else [])

@lru_cache(maxsize=1)
def sites():
    return {p['company']:dict(p.get('site') or {},source=p['quellen'][0]['url']) for p in load_hausschnitt()['hersteller']}

def site_for(producer):
    return next(iter(sites_for(producer)),None)

def map_locations(products,area=None):
    """All known providers, including unclassified stock and curated contacts.

    Counts describe the local catalogue, never an offered range or capacity.
    Identity links are explicit; no fuzzy matching or parent-site inference.
    """
    from product_use import classify
    locations={}
    for p in products:
        name=p['producer'];key=ALIASES.get(name,name)
        row=locations.setdefault(key,dict(producer=name,count=0,browse_count=0,source_url=p.get('source_url','')))
        row['count']+=1
        if (p.get('presentation') or classify(p))['type_ids'] and p.get('record_type')!='table_row_unresolved':row['browse_count']+=1
    for p in load_hausschnitt()['hersteller']:
        locations.setdefault(p['company'],dict(producer=p['company'],count=0,browse_count=0,source_url=p['quellen'][0]['url']))
    result=[]
    for row in locations.values():
        known=sites_for(row['producer'])
        shown=[s for s in known if not area or site_in_area(s,area)]
        if area and not shown:continue
        result.append(dict(**row,sites=shown,site=next(iter(shown),None)))
    return sorted(result,key=lambda r:r['producer'].casefold())

def site_in_area(site,scope):
    evidence=dict(subject='business_site',basis='documented',source=site['source'],claim_scope='site',country_code=site.get('country'),canton_code=site.get('canton'),lat=site.get('lat'),lon=site.get('lon'))
    return evaluate_scope(scope,evidence)['status']=='inside'

def in_area(producer,scope):
    if not scope:return True
    return any(site_in_area(s,scope) for s in sites_for(producer))
