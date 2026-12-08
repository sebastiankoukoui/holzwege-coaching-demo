"""Own search assignments, not manufacturer approvals or structural design."""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from producer_enrichment import media_for

ROOT = Path(__file__).resolve().parents[2]
LINEAR = {'dachlatte', 'konterlatte', 'vollholz_konstruktionsholz', 'kvh', 'bsh', 'stabschichtholz', 'furnierschichtholz', 'balkenschichtholz'}
# Specific names precede broad board/plate names. Formwork is never cladding.
RULES = [
    ('temporary_formwork', r'schalungsträger|h20|schaltafel|betonschal|schalungsplatte|schalungsmaterial', [], 'beam'),
    ('non_building', r'verpackung|paletten|bahnschwellen|schwellen.*bahn|pellet|brennholz|hackschnitz', [], 'other'),
    ('duo_trio', r'\bduo\b|\btrio\b|balkenschichtholz', ['balkenschichtholz'], 'laminated_beam'),
    ('clt', r'\bclt\b|brettsperrholz', ['clt_bsp'], 'panel'),
    ('ssh', r'stabschichtholz|\bssh\b', ['stabschichtholz'], 'laminated_beam'),
    ('lvl', r'furnierschichtholz|\blvl\b|baubuche', ['furnierschichtholz'], 'laminated_beam'),
    ('bsh', r'brettschichtholz|\bbsh\b', ['bsh'], 'laminated_beam'),
    ('kvh', r'konstruktionsvollholz|\bkvh\b', ['kvh'], 'beam'),
    ('solid_wall_system', r'(dübel|nagel|unverklebt).*wand|massivholzwand|holz100|vollholz.wandelement', ['massivholz_wandelement'], 'panel'),
    ('deck', r'brettstapel|dübelholz|dübeldecke', ['brettstapel_element'], 'panel'),
    ('osb', r'\bosb\b', ['osb'], 'wood_panel'),
    ('plywood', r'sperrholz|multiplex', ['sperrholz'], 'wood_panel'),
    ('three_layer', r'dreischichtplatte|3.schichtplatte', ['dreischichtplatte'], 'panel'),
    ('single_layer', r'einschicht|1.schichtplatte', ['einschicht_massivholzplatte'], 'panel'),
    ('multi_layer', r'mehrschicht.*platte', ['massivholzplatte_mehrschicht'], 'panel'),
    ('chipboard', r'spanplatte', ['spanplatte'], 'wood_panel'),
    ('wood_fibre_mat', r'holzfaser.*matte|dämmmatte.*holzfaser|\bflex 50\b|thermoflex', ['holzfaserdammmatte'], 'wood_panel'),
    ('wood_fibre', r'holzfaser.*dämm|weichfaser', ['holzfaserdammplatte'], 'wood_panel'),
    ('hardboard', r'hartfaser|harte.?faserplatte', ['hartfaserplatte'], 'wood_panel'),
    ('fibreboard', r'\bmdf\b|\bhdf\b|holzfaserplatte|faserplatte', ['faserplatte'], 'wood_panel'),
    ('acoustic', r'akustik', ['akustik_holzplatte'], 'panel'),
    ('counter_batten', r'konterlatte', ['konterlatte'], 'batten'),
    ('roof_batten', r'dachlatte|ziegellatte', ['dachlatte'], 'batten'),
    ('facade', r'fassade|aussen.*schal|außen.*schal|rhomb|stülp|keilstülp|deckleist|boden.deckel|ecogris|econoir|ecosatur|ecotherm|ecovert', ['fassadenbekleidung_holz'], 'cladding'),
    ('interior', r'innenschal|innenbekleid|täfer|taefer', ['innenbekleidung_holz'], 'cladding'),
    ('raw_board', r'dachschal|vordachschal|traufbrett|traufbretter|stirnbrett|stirnbretter|stirnlad|ortgangbrett|ortladen|blindschal|schalungsbrett|parallelbrett|schalbretter|rohbretter|rohs[aä]g.*brett', ['schalungsbrett'], 'board'),
    ('profile_board', r'profilbrett|nut.*kamm|schalung|profilholz', ['fassadenbekleidung_holz', 'innenbekleidung_holz'], 'cladding'),
    ('structural', r'kantholz|konstruktionsholz|bauholz|rahmenholz|kreuzholz', ['vollholz_konstruktionsholz'], 'beam'),
    ('batten', r'\blatten\b|\blattung\b', ['konterlatte'], 'batten'),
    ('board_form', r'brett|bretter|bohle|rohhobler|lamellen|bodenriemen|diele|terrassenboden|planches', [], 'board'),
    ('batten_form', r'latten|doppellatte|lattes|carrelets', [], 'batten'),
    ('panel_form', r'platte|table top', [], 'panel'),
    ('laminated_form', r'^duo$|^trio$|kerto', [], 'laminated_beam'),
]

LAYER_TYPES = {
    'dach-lattung': ['dachlatte', 'konterlatte'],
    'dach-tragwerk': ['vollholz_konstruktionsholz', 'kvh', 'bsh', 'balkenschichtholz', 'stabschichtholz', 'furnierschichtholz', 'clt_bsp', 'brettstapel_element'],
    'aw-lattung': ['konterlatte'],
    'aw-tragwerk': ['vollholz_konstruktionsholz', 'kvh', 'bsh', 'balkenschichtholz', 'clt_bsp'],
    'iw-staender': ['vollholz_konstruktionsholz', 'kvh', 'clt_bsp'],
    'aw-installation': ['konterlatte', 'vollholz_konstruktionsholz'],
    'tw-stuetze': ['vollholz_konstruktionsholz', 'kvh', 'bsh', 'balkenschichtholz', 'stabschichtholz', 'furnierschichtholz'],
    'tw-traeger': ['vollholz_konstruktionsholz', 'kvh', 'bsh', 'balkenschichtholz', 'stabschichtholz', 'furnierschichtholz'],
    'gd-tragwerk': ['vollholz_konstruktionsholz', 'kvh', 'bsh', 'balkenschichtholz', 'stabschichtholz', 'furnierschichtholz', 'clt_bsp', 'brettstapel_element'],
}


def classify(product):
    name = str(product.get('family') or '').casefold()
    if product.get('reviewed_type_ids'):
        return dict(rule='reviewed_family',type_ids=product['reviewed_type_ids'],kind=product.get('reviewed_kind','panel'),basis=product.get('reviewed_basis','Manuell geprüfte Produktfamilie; Quellen in Details'))
    # The source explicitly describes this particular frame timber as BSH.
    if 'rahmenholz' in name and re.search(r'\bbsh[- ]aufbau\b', str(product.get('product_description', ''))[:600], re.I):
        return dict(rule='bsh_frame', type_ids=['bsh'], kind='laminated_beam', basis='BSH-Aufbau in Produktbeschreibung')
    for id_, pattern, types, kind in RULES:
        if re.search(pattern, name):
            if id_=='temporary_formwork' and re.search(r'platte|tafel',name):kind='wood_panel'
            return dict(rule=id_, type_ids=types, kind=kind, basis='Suchzuordnung aus Produktbezeichnung')
    if re.search(r'fassade|aussenbekleidung', str(product.get('product_description', ''))[:500], re.I):
        return dict(rule='facade_description', type_ids=['fassadenbekleidung_holz'],kind='cladding',basis='Fassade in Produktbeschreibung')
    return dict(rule='unassigned', type_ids=[], kind='other', basis='Produktform nicht eindeutig zugeordnet')


def display_product(product):
    """Read-only enrichment from exact published cells; no inferred wood species."""
    from olwo_facts import enrich
    from origin_review import enrich as reviewed_origin
    from catalogue_rows import enrich as catalogue_row
    p=dict(catalogue_row(reviewed_origin(enrich(product))))
    if product.get('producer')=='OLWO' and re.search(r'duo.*trio',product.get('family',''),re.I) and isinstance(product.get('source_row'),list):
        # The fourth cell of this specific published table is the construction type.
        cells=product['source_row']
        if len(cells)>3 and cells[3] in ('Duo','Trio','Quattro'):
            p['source_family']=product['family'];p['construction_variant']=cells[3]
            p['lamella_count']={'Duo':2,'Trio':3,'Quattro':4}[cells[3]]
            p['family']=re.sub(r'Duo\s*/\s*Trio',cells[3],product['family'],flags=re.I)
    if not p.get('species') and isinstance(p.get('source_row'), list):
        names={'fichte':'Fichte','tanne':'Tanne','fichte/tanne':'Fichte/Tanne','buche':'Buche',
               'eiche':'Eiche','esche':'Esche','lärche':'Lärche','douglasie':'Douglasie','kiefer':'Kiefer'}
        for cell in p['source_row']:
            key=re.sub(r'\s*/\s*','/',str(cell).strip().casefold())
            if key in names:
                p['species']=names[key].split('/')
                p['species_evidence']='Explizite Holzart-Zelle der gespeicherten Originalzeile'
                break
    p['presentation']=classify(p)
    p.update(media_for(p,p['presentation']))
    return p


@lru_cache(maxsize=1)
def components():
    data = json.loads((ROOT/'daten/planung/hausschnitt-bauteile-v1.json').read_text(encoding='utf-8'))
    groups = {g['id']: g for g in data['produktgruppen']}
    parts = []
    for b in data['bauteile']:
        layers = []
        for s in b['schichten']:
            ids = s.get('search_types', LAYER_TYPES.get(s['id'], list(dict.fromkeys(t for g in s['produktgruppen'] for t in groups[g]['typen_v2']))))
            layers.append(dict(id=s['id'], name=s['name'], function=s['funktion'], type_ids=ids,
                               note=s.get('note',''), unmapped_options=s.get('unmapped_options', []), references=s.get('references', [])))
        parts.append(dict(id=b['id'], name=b['name'], layers=layers))
    return parts


@lru_cache(maxsize=1)
def construction_guide():
    """Navigation vocabulary only; independent of quantity-model coefficients."""
    return json.loads((ROOT/'daten/planung/holzbausysteme-v1.json').read_text(encoding='utf-8'))


def context(component_id='', layer_id=''):
    if not component_id:
        if layer_id: raise ValueError('Für eine Schicht zuerst das Bauteil wählen.')
        return None, None
    part = next((p for p in components() if p['id']==component_id), None)
    if not part: raise ValueError('Unbekanntes Bauteil.')
    layer = next((s for s in part['layers'] if s['id']==layer_id), None)
    if layer_id and not layer: raise ValueError('Schicht gehört nicht zum gewählten Bauteil.')
    return part, layer
