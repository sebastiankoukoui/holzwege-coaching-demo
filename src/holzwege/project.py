"""Multi-position early design workspace. Sources never imply product suitability."""
from __future__ import annotations

import json
import math
import re
import unicodedata
from pathlib import Path
from urllib.parse import urlsplit, urlencode, parse_qsl, urlunsplit

from businesses import search_businesses
import producer_matching
from product_use import context as component_context
from evidence import technical_match, origin_assessment, supplier_links, decision_for, provider_scope_match
from region_scope import normalize_scope, normalize_site, evaluate_scope
from holzwege.building_estimate import estimate_building, BuildingEstimateInputError

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = 'holzwege.project.v2'
CANTONS = set('AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH'.split())
DIMENSIONS = {'length_mm', 'width_mm', 'height_mm', 'thickness_mm'}
# EN 338 distinguishes sawn softwood and hardwood strength classes. These are
# deliberately not treated as whole-product classes for GLT, LVL or panels.
# https://www.dinmedia.de/de/norm/din-en-338/252007656
# https://www.holzbau-deutschland.de/fileadmin/user_upload/eingebundene_Downloads/Information-Bauschnittholz-Kennzeichnung.pdf
SAWN_TYPES = {'dachlatte', 'konterlatte', 'schalungsbrett', 'vollholz_konstruktionsholz', 'kvh'}
SOFTWOODS = {'fichte', 'tanne', 'larche', 'douglasie', 'kiefer'}
HARDWOODS = {'buche', 'eiche', 'esche', 'ahorn', 'pappel', 'birke', 'robinie', 'kastanie'}
# EN 338:2016 class sets (also reproduced by the timber association proHolz).
# https://risponde.promolegno.com/domanda/data/ho-visto-che-e-in-vigore-la-nuova-uni-en-3382016-ci-sono-cambiamenti-rispetto-alla-vecchia-versio/index.html
C_CLASSES = {'C14', 'C16', 'C18', 'C20', 'C22', 'C24', 'C27', 'C30', 'C35', 'C40', 'C45', 'C50'}
D_CLASSES = {'D18', 'D24', 'D27', 'D30', 'D35', 'D40', 'D45', 'D50', 'D55', 'D60', 'D65', 'D70', 'D75', 'D80'}
MOISTURE_CONTEXTS = {'unknown', 'heated_interior', 'unheated_protected', 'exposed'}
# A transparent planning reserve for each cut between usable pieces. This is
# neither a machine specification nor an allowance for trimming/defects.
STOCK_SAW_KERF_MM = 5


class ProjectError(ValueError):
    pass


def taxonomy():
    return json.loads((ROOT / 'daten/planung/holzprodukt-taxonomie-v2.json').read_text(encoding='utf-8'))


def types():
    return {t['id']: {**t, 'group_id': g['id'], 'group_label': g['label']}
            for g in taxonomy()['groups'] for t in g['types']}


def text(value, field, maximum=500):
    if not isinstance(value, str) or len(value) > maximum:
        raise ProjectError(f'{field}: Text mit höchstens {maximum} Zeichen erwartet.')
    return value.strip()


def number(value, field, maximum=1_000_000):
    if value is None or value == '':
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 < value <= maximum:
        raise ProjectError(f'{field}: positive endliche Zahl bis {maximum} erwartet.')
    return value


def positive_integer(value, field, maximum=1_000_000):
    amount = number(value, field, maximum)
    if amount is not None and amount != int(amount):
        raise ProjectError(f'{field}: positive ganze Zahl erwartet.')
    return int(amount) if amount is not None else None


def strength_family(spec, species):
    if spec['id'] not in SAWN_TYPES or not species:
        return None
    names = {fold(part) for part in re.split(r'[/,]', species) if fold(part)}
    if names and names <= SOFTWOODS:
        return 'softwood'
    if names and names <= HARDWOODS:
        return 'hardwood'
    return None


def validate_strength_class(spec, species, strength):
    if not strength:
        return
    grade = strength.upper().replace(' ', '')
    # Free text such as "Leistung nachweisen" remains an open planning request.
    sawn = re.fullmatch(r'[CD]\d{2}', grade)
    glulam = re.fullmatch(r'GL\d{2}[HC]', grade)
    if sawn:
        if grade not in C_CLASSES | D_CLASSES:
            raise ProjectError('Unbekannte C-/D-Festigkeitsklasse nach EN 338.')
        if spec['id'] not in SAWN_TYPES:
            raise ProjectError('C-/D-Festigkeitsklassen gelten hier nicht als Produktklasse; Produktleistung separat angeben.')
        family = strength_family(spec, species)
        if family == 'softwood' and not grade.startswith('C'):
            raise ProjectError('Für das gewählte Nadelholz eine C-Festigkeitsklasse angeben.')
        if family == 'hardwood' and not grade.startswith('D'):
            raise ProjectError('Für das gewählte Laubholz eine D-Festigkeitsklasse angeben.')
    elif glulam and spec['id'] != 'bsh':
        raise ProjectError('GL-Festigkeitsklassen sind hier nicht die Produktklasse.')
    elif spec['id'] == 'bsh' and (grade.startswith('C') or grade.startswith('D')):
        raise ProjectError('Für Brettschichtholz die Produktklasse (z. B. GL24h) angeben.')
    elif spec['id'] == 'furnierschichtholz' and (grade.startswith('C') or grade.startswith('D') or grade.startswith('GL')):
        raise ProjectError('Für Furnierschichtholz die LVL-Produktleistung separat angeben.')
    elif grade.startswith('LVL') and spec['id'] != 'furnierschichtholz':
        raise ProjectError('LVL-Produktleistung gehört zu Furnierschichtholz.')
    elif grade.startswith('OSB') and spec['id'] != 'osb':
        raise ProjectError('OSB-Produktklasse gehört zu OSB-Platten.')


def validate_project(value, products):
    if not isinstance(value, dict) or value.get('schema') != SCHEMA:
        raise ProjectError('Kein Holzwege-Vorhaben im Format v2.')
    if set(value) - {'schema', 'name', 'canton', 'region_scope', 'project_site', 'deadline', 'notes', 'positions', 'building_scenario'}:
        raise ProjectError('Unbekannte Projektfelder; Importformat prüfen.')
    catalogue = {p['id']: p for p in products}
    specs = types()
    canton = text(value.get('canton', ''), 'Projektkanton', 2)
    if canton and canton not in CANTONS:
        raise ProjectError('Unbekannter Projektkanton.')
    try:
        # Old saved projects used `canton` for the provider comparison. Preserve
        # that explicit choice on import; new projects provide a structured scope.
        region_scope = normalize_scope(value.get('region_scope') or
                                       ({'mode': 'cantons', 'canton_codes': [canton]}
                                        if canton else {'mode': 'country', 'country_code': 'CH'}))
        project_site = value.get('project_site')
        if project_site is not None:
            project_site = normalize_site(project_site)
    except ValueError as exc:
        raise ProjectError(str(exc)) from exc
    positions = value.get('positions')
    if not isinstance(positions, list) or len(positions) > 80:
        raise ProjectError('Ein Vorhaben unterstützt bis zu 80 Materialpositionen.')
    building_scenario = value.get('building_scenario')
    if building_scenario is not None:
        if not isinstance(building_scenario, dict) or set(building_scenario) - {
                'building_type', 'length_m', 'width_m', 'storeys', 'storey_height_m',
                'opening_ratio', 'floor_deck_count', 'wall_systems', 'floor_systems',
                'roof_systems', 'density_kg_m3', 'moisture_context', 'transport'}:
            raise ProjectError('Unbekannte Felder in der Gebäudeskizze.')
        for field in ('wall_systems', 'floor_systems', 'roof_systems'):
            rows = building_scenario.get(field)
            if isinstance(rows, list) and any(isinstance(row, dict) and set(row) - {'system', 'share'} for row in rows):
                raise ProjectError('Unbekannte Bauweisenfelder in der Gebäudeskizze.')
        transport = building_scenario.get('transport')
        if isinstance(transport, dict) and set(transport) - {'regional_delivery_km', 'comparison_delivery_km'}:
            raise ProjectError('Unbekannte Transportfelder in der Gebäudeskizze.')
        density = building_scenario.get('density_kg_m3')
        if isinstance(density, dict):
            if set(density) - {'minimum', 'maximum', 'basis', 'assumption'}:
                raise ProjectError('Unbekannte Rohdichtefelder in der Gebäudeskizze.')
            for key in ('basis', 'assumption'):
                if key in density:
                    text(density[key], 'Rohdichte '+key, 200)
        try:
            estimate_building(building_scenario)
        except BuildingEstimateInputError as exc:
            raise ProjectError('Gebäudeskizze: '+str(exc)) from exc
        building_scenario = json.loads(json.dumps(building_scenario))
    legacy_canton = region_scope['canton_codes'][0] if region_scope['mode'] == 'cantons' and len(region_scope['canton_codes']) == 1 else ''
    result = {'schema': SCHEMA, 'name': text(value.get('name', ''), 'Name', 160),
              'canton': legacy_canton, 'region_scope': region_scope, 'project_site': project_site,
              'deadline': text(value.get('deadline', ''), 'Termin', 80),
              'notes': text(value.get('notes', ''), 'Projektnotiz', 2000),
              'building_scenario': building_scenario, 'positions': []}
    seen = set()
    for p in positions:
        if not isinstance(p, dict):
            raise ProjectError('Ungültige Materialposition.')
        if set(p) - {'component_id', 'layer_id', 'producer_product_ids', 'id', 'type_id', 'title', 'quantity', 'unit', 'dimensions', 'species', 'strength_class',
                     'application', 'origin_goal', 'origin_region', 'notes', 'selected_products', 'references', 'mass_kg', 'mass_note',
                     'piece_count', 'stock_length_mm', 'density_kg_m3', 'density_min_kg_m3', 'density_max_kg_m3',
                     'density_note', 'moisture_context', 'estimate_link'}:
            raise ProjectError('Unbekannte Positionsfelder; Importformat prüfen.')
        ident = text(p.get('id'), 'Positionskennung', 80)
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', ident) or ident in seen:
            raise ProjectError('Positionskennungen müssen eindeutig sein.')
        seen.add(ident)
        spec = specs.get(text(p.get('type_id'), 'Produktart', 80))
        if not spec:
            raise ProjectError('Unbekannte Holzproduktart.')
        unit = p.get('unit', spec['default_unit'])
        if unit not in spec['allowed_units']:
            raise ProjectError('Unzulässige Mengeneinheit für diese Produktart.')
        quantity = number(p.get('quantity'), 'Menge')
        if unit in {'Stk', 'Stück', 'Stk.'} and quantity is not None and quantity != int(quantity):
            raise ProjectError('Stückmengen müssen ganzzahlig sein.')
        dims = p.get('dimensions', {})
        allowed = {f['id'] if isinstance(f, dict) else f for f in spec['dimension_fields']}
        if not isinstance(dims, dict) or set(dims) - allowed:
            raise ProjectError('Unpassende Massfelder für diese Produktart.')
        dims = {k: number(v, 'Mass '+k, 100_000) for k, v in dims.items()}
        piece_count = positive_integer(p.get('piece_count'), 'Stückzahl')
        if piece_count is not None and unit != 'm':
            raise ProjectError('Eine zusätzliche Stückzahl ist nur bei Mengeneinheit m vorgesehen.')
        cut_length = dims.get('length_mm')
        stock_length = number(p.get('stock_length_mm'), 'Handelslänge mm', 100_000)
        if stock_length is not None and 'length_mm' not in allowed:
            raise ProjectError('Für diese Produktart ist keine Handelslänge vorgesehen.')
        if stock_length is not None and cut_length is not None and stock_length < cut_length:
            raise ProjectError('Die angegebene Handelslänge muss mindestens so lang wie die Zuschnittlänge sein.')
        if unit == 'm' and quantity is not None and piece_count is not None and cut_length is not None:
            net_length = piece_count * cut_length / 1000
            if not math.isclose(quantity, net_length, rel_tol=0, abs_tol=0.001):
                raise ProjectError('Meterzahl und Stückzahl × Zuschnittlänge widersprechen sich; Netto-Bedarf in m angeben.')
        density = number(p.get('density_kg_m3'), 'Rohdichte kg/m³', 10_000)
        density_min = number(p.get('density_min_kg_m3'), 'untere Rohdichte kg/m³', 10_000)
        density_max = number(p.get('density_max_kg_m3'), 'obere Rohdichte kg/m³', 10_000)
        if (density_min is None) != (density_max is None):
            raise ProjectError('Für eine Rohdichtespanne sowohl Unter- als auch Obergrenze angeben.')
        if density_min is not None and (density is None or not density_min <= density <= density_max):
            raise ProjectError('Die Rohdichte muss innerhalb der angegebenen Spanne liegen.')
        density_note = text(p.get('density_note', ''), 'Rohdichtequelle oder Annahme', 400)
        if density is not None and not density_note:
            raise ProjectError('Zur Rohdichte eine Quelle oder eigene Annahme angeben.')
        if density is None and density_note:
            raise ProjectError('Zur Rohdichtenotiz auch eine Rohdichte angeben.')
        moisture_context = text(p.get('moisture_context', 'unknown'), 'Einsatz-/Feuchtekontext', 30) or 'unknown'
        if moisture_context not in MOISTURE_CONTEXTS:
            raise ProjectError('Unbekannter Einsatz-/Feuchtekontext.')
        selected = p.get('selected_products', [])
        if not isinstance(selected, list) or len(selected) > 12 or any(not isinstance(x, str) or x not in catalogue for x in selected):
            raise ProjectError('Unbekannte Produktkennung in der Vergleichsauswahl.')
        goal = text(p.get('origin_goal', 'open'), 'Herkunftsziel', 20)
        if goal not in {'open', 'swiss', 'regional', 'own'}:
            raise ProjectError('Unbekanntes Herkunftsziel.')
        origin_region = text(p.get('origin_region', ''), 'Rohholzregion', 160)
        # A regional intention may be incomplete during early design. Report the
        # missing region, never infer it from the project canton.
        refs = p.get('references', [])
        if not isinstance(refs, list) or len(refs) > 12:
            raise ProjectError('Höchstens zwölf eigene Originalverweise pro Position.')
        references = []
        for ref in refs:
            if not isinstance(ref, dict):
                raise ProjectError('Ungültiger Originalverweis.')
            url = text(ref.get('url'), 'Original-URL', 1500)
            parsed = urlsplit(url)
            if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.port or re.search(r'[\s\x00-\x1f]', url):
                raise ProjectError('Eine öffentliche HTTPS-Originalquelle ohne Zugangsdaten erwartet.')
            references.append({'url': url, 'note': text(ref.get('note', ''), 'Quellennotiz', 300)})
        species = text(p.get('species', ''), 'Holzart', 100)
        strength = text(p.get('strength_class', ''), 'Festigkeitsklasse', 60)
        validate_strength_class(spec, species, strength)
        component_id = text(p.get('component_id', ''), 'Bauteil', 80)
        layer_id = text(p.get('layer_id', ''), 'Bauteilfunktion', 80)
        try:
            component_context(component_id, layer_id)
        except ValueError as error:
            raise ProjectError(str(error)) from error
        producer_ids = p.get('producer_product_ids', [])
        if not isinstance(producer_ids, list) or len(producer_ids)>12 or any(not isinstance(x,str) or not 1<=len(x)<=180 for x in producer_ids):
            raise ProjectError('Bis zu zwölf Produzentenprodukte je Position auswählen.')
        row = {'id': ident, 'type_id': spec['id'], 'title': text(p.get('title', ''), 'Positionsname', 160),
               'component_id': component_id, 'layer_id': layer_id,
               'producer_product_ids': list(dict.fromkeys(producer_ids)),
               'quantity': quantity, 'unit': unit, 'dimensions': dims,
               'piece_count': piece_count, 'stock_length_mm': stock_length,
               'mass_kg': number(p.get('mass_kg'), 'Gesamtmasse kg', 100_000_000),
               'mass_note': text(p.get('mass_note', ''), 'Massenbeleg / Annahme', 400),
               'density_kg_m3': density, 'density_min_kg_m3': density_min, 'density_max_kg_m3': density_max,
               'density_note': density_note, 'moisture_context': moisture_context,
               'species': species,
               'strength_class': strength,
               'application': text(p.get('application', ''), 'Anwendung', 300),
               'origin_goal': goal, 'origin_region': origin_region,
               'notes': text(p.get('notes', ''), 'Positionsnotiz', 1500),
               'estimate_link': text(p.get('estimate_link', ''), 'Verknüpfung zur Gebäudeskizze', 80),
               'selected_products': list(dict.fromkeys(selected)), 'references': references}
        if row['estimate_link'] and not re.fullmatch(r'(walls|floors|roof):(timber_frame|skeleton|clt)', row['estimate_link']):
            raise ProjectError('Unbekannte Verknüpfung zur Gebäudeskizze.')
        if row['estimate_link']:
            system = row['estimate_link'].split(':', 1)[1]
            expected_type = 'clt_bsp' if system == 'clt' else 'vollholz_konstruktionsholz'
            if row['type_id'] != expected_type:
                raise ProjectError('Verknüpfung und Materialart widersprechen sich.')
        if row['mass_kg'] is not None and not row['mass_note']:
            raise ProjectError('Zur Gesamtmasse den Beleg oder die eigene Annahme angeben.')
        result['positions'].append(row)
    return result


def fold(value):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', str(value)).encode('ascii', 'ignore').decode().lower())


def species_match(requested, observed):
    # Common trade groups such as Fichte/Tanne mean either named species.
    alternatives = [fold(part) for part in re.split(r'[/,]', requested) if fold(part)]
    return not requested or not observed or any(part in fold(item) for part in alternatives for item in observed)


def match_terms(spec, product):
    """Transparent source-name query; no claim of dimensions or technical fit."""
    def words(value):
        return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', value.casefold()).encode('ascii', 'ignore').decode()).strip()
    hay = words(' '.join([product.get('name', ''), *product.get('applications', [])]))
    matched = []
    for term in spec.get('trade_terms', []):
        normalized = words(term)
        if not normalized:
            continue
        # Short abbreviations are whole words. Longer terms may introduce a
        # compound/plural, but never start inside another word (Glattung).
        pattern = r'\b' + r'\s*'.join(map(re.escape, normalized.split()))
        if len(fold(term)) <= 3:
            pattern += r'\b'
        if re.search(pattern, hay):
            matched.append(term)
    return matched


def sources_for(spec):
    guide = json.loads((ROOT / 'daten/planung/lignumdata-anbindung.json').read_text(encoding='utf-8'))
    areas = spec.get('lignum_area', [])
    if isinstance(areas, str):
        areas = [areas]
    result = []
    for area in areas:
        if area not in {'bauholz', 'holzwerkstoff', 'bekleidung', 'daemmung'}:
            continue
        base = guide['public_navigation']['areas'][area]
        parts = urlsplit(base)
        query = dict(parse_qsl(parts.query))
        query['bezeichnung'] = spec.get('lignum_query') or (spec.get('trade_terms') or [spec['label']])[0]
        result.append({'label': 'Lignumdata · '+area, 'area': area, 'url': urlunsplit((*parts[:3], urlencode(query), '')),
                       'category_url': base, 'scope': 'Originalsuche; Suchwort bei Bedarf erweitern. Technische Eigenschaften dort prüfen.'})
    return result


def stock_cut_estimate(position):
    """Keep an assumed procurement length separate from the net component need.

    The result is conditional on one uniform stock length and cross-section.
    Five millimetres are reserved between adjacent usable pieces; real cutting
    patterns, end trimming and defects can increase the number of bars.
    """
    pieces = position.get('piece_count')
    cut_mm = position['dimensions'].get('length_mm')
    stock_mm = position.get('stock_length_mm')
    if position['unit'] != 'm' or pieces is None or cut_mm is None or stock_mm is None:
        return {
            'status': 'missing_inputs', 'pieces_per_stock': None, 'stock_count': None,
            'net_length_m': None, 'gross_length_m': None, 'difference_length_m': None,
            'gross_volume_m3': None, 'difference_volume_m3': None,
            'gross_mass_kg': None, 'gross_mass_min_kg': None, 'gross_mass_max_kg': None,
            'note': 'Für eine Stangenabschätzung Stückzahl, Zuschnittlänge und angenommene Handelslänge in der Einheit m angeben.',
        }

    # k pieces require k * cut_mm + (k - 1) * kerf_mm of a stock bar.
    per_stock = math.floor((stock_mm + STOCK_SAW_KERF_MM) / (cut_mm + STOCK_SAW_KERF_MM))
    # validate_project already rejects stock lengths shorter than one cut.
    per_stock = max(1, per_stock)
    stocks = math.ceil(pieces / per_stock)
    net_length = pieces * cut_mm / 1000
    gross_length = stocks * stock_mm / 1000
    difference_length = gross_length - net_length
    dims = position['dimensions']
    cross_section = dims.get('width_mm') and (dims.get('height_mm') or dims.get('thickness_mm'))
    gross_volume = gross_length * dims['width_mm'] * (dims.get('height_mm') or dims.get('thickness_mm')) / 1_000_000 if cross_section else None
    difference_volume = difference_length * dims['width_mm'] * (dims.get('height_mm') or dims.get('thickness_mm')) / 1_000_000 if cross_section else None
    density = position.get('density_kg_m3')
    density_min = position.get('density_min_kg_m3')
    density_max = position.get('density_max_kg_m3')
    return {
        'status': 'estimated' if gross_volume is not None and density is not None else
                  'missing_cross_section' if gross_volume is None else 'missing_density',
        'pieces_per_stock': per_stock, 'stock_count': stocks,
        'piece_count': pieces, 'cut_length_mm': cut_mm, 'stock_length_mm': stock_mm,
        'saw_kerf_reserve_mm': STOCK_SAW_KERF_MM,
        'net_length_m': round(net_length, 3), 'gross_length_m': round(gross_length, 3),
        'difference_length_m': round(difference_length, 3),
        'difference_percent_of_gross': round(difference_length / gross_length * 100, 2),
        'gross_volume_m3': round(gross_volume, 6) if gross_volume is not None else None,
        'difference_volume_m3': round(difference_volume, 6) if difference_volume is not None else None,
        'gross_mass_kg': round(gross_volume * density, 3) if gross_volume is not None and density is not None else None,
        'gross_mass_min_kg': round(gross_volume * density_min, 3) if gross_volume is not None and density_min is not None else None,
        'gross_mass_max_kg': round(gross_volume * density_max, 3) if gross_volume is not None and density_max is not None else None,
        'note': 'Reines Stangen-Planungsmodell mit 5 mm Sägeschnittreserve zwischen nutzbaren Stücken. Differenz ist Restlänge einschliesslich Schnittverlust, nicht zwingend Abfall. Endbeschnitt, Fehler, Wiederverwendung, reale Lieferlängen und Verfügbarkeit sind offen.',
    }


def environment_for(position, spec):
    path = ROOT / 'daten/planung/holz-umweltreferenzen-v2.json'
    refs = json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {'records': []}
    records = [r for r in refs['records'] if spec['id'] in r.get('allowed_type_ids', [])]
    dims = position['dimensions']
    quantity, unit = position['quantity'], position['unit']
    cut_length = dims.get('length_mm')
    piece_count = position.get('piece_count')
    net_length_m = quantity if unit == 'm' else None
    if unit == 'm' and net_length_m is None and piece_count is not None and cut_length:
        net_length_m = piece_count * cut_length / 1000
    volume = None
    if quantity is not None or net_length_m is not None:
        if unit in {'m3', 'm³'}:
            volume = quantity
        elif unit in {'m2', 'm²'} and dims.get('thickness_mm'):
            volume = quantity * dims['thickness_mm'] / 1000
        elif unit == 'm' and dims.get('width_mm') and (dims.get('height_mm') or dims.get('thickness_mm')):
            volume = net_length_m * dims['width_mm'] * (dims.get('height_mm') or dims['thickness_mm']) / 1_000_000
        elif unit in {'Stk', 'Stk.', 'Stück'} and dims.get('length_mm') and dims.get('width_mm') and (dims.get('height_mm') or dims.get('thickness_mm')):
            volume = quantity * dims['length_mm'] * dims['width_mm'] * (dims.get('height_mm') or dims['thickness_mm']) / 1_000_000_000
    density = position.get('density_kg_m3')
    density_min = position.get('density_min_kg_m3')
    density_max = position.get('density_max_kg_m3')
    stock_estimate = stock_cut_estimate(position)
    # Density depends on product and moisture. Never derive it from EN 338's
    # characteristic design density or from a species name alone.
    # https://www.woodsolutions.com.au/sites/default/files/2025-10/WS%20TDG%2046%20-%20Wood%20Construction%20Systems.pdf
    mass_estimate = {
        'status': 'estimated' if volume is not None and density is not None else
                  'missing_volume' if volume is None else 'missing_density',
        'mass_kg': round(volume * density, 3) if volume is not None and density is not None else None,
        'min_kg': round(volume * density_min, 3) if volume is not None and density_min is not None else None,
        'max_kg': round(volume * density_max, 3) if volume is not None and density_max is not None else None,
        'volume_m3': volume, 'density_kg_m3': density,
        'density_min_kg_m3': density_min, 'density_max_kg_m3': density_max,
        'density_note': position.get('density_note', ''),
        'moisture_context': position.get('moisture_context', 'unknown'),
        'basis': 'Geometrischer Nettobedarf × eingegebene Rohdichte; ohne Verschnitt, Fugen, Profilierung, Klebstoff- oder Feuchtekorrektur. Kein Waagenwert.',
        'range_note': 'Spanne aus eingegebenen Rohdichte-Grenzen.' if density_min is not None else
                      'Keine numerische Unsicherheitsspanne eingegeben.',
    }
    effective_mass = position.get('mass_kg')
    mass_mode = 'entered' if effective_mass is not None else 'density_estimate' if mass_estimate['mass_kg'] is not None else 'none'
    if effective_mass is None:
        effective_mass = mass_estimate['mass_kg']
    projections = []
    for record in records:
        reference = dict(record)
        amount = effective_mass if record['unit'] == 'kg' else quantity if unit == record['unit'] else volume if record['unit'] in {'m3', 'm³'} else None
        reference['project_value'] = round(record['value'] * amount, 3) if amount is not None else None
        reference['reference_quantity'] = amount
        reference['mass_basis'] = mass_mode if record['unit'] == 'kg' else 'not_applicable'
        reference['project_value_min'] = round(record['value'] * mass_estimate['min_kg'], 3) if record['unit'] == 'kg' and mass_mode == 'density_estimate' and mass_estimate['min_kg'] is not None else None
        reference['project_value_max'] = round(record['value'] * mass_estimate['max_kg'], 3) if record['unit'] == 'kg' and mass_mode == 'density_estimate' and mass_estimate['max_kg'] is not None else None
        gross_mass = stock_estimate['gross_mass_kg']
        gross_quantity = gross_mass if record['unit'] == 'kg' else stock_estimate['gross_volume_m3'] if record['unit'] in {'m3', 'm³'} else None
        gross_min = stock_estimate['gross_mass_min_kg'] if record['unit'] == 'kg' else None
        gross_max = stock_estimate['gross_mass_max_kg'] if record['unit'] == 'kg' else None
        gross_endpoints = sorted((round(record['value'] * gross_min, 3), round(record['value'] * gross_max, 3))) if gross_min is not None and gross_max is not None else None
        reference['stock_scenario'] = {
            'reference_quantity': gross_quantity,
            'project_value': round(record['value'] * gross_quantity, 3) if gross_quantity is not None else None,
            'project_value_min': gross_endpoints[0] if gross_endpoints else None,
            'project_value_max': gross_endpoints[1] if gross_endpoints else None,
            'note': 'Nur falls volle angenommene Handelsstangen diesem Vorhaben zugerechnet werden. Reststücke, weitere Nutzung, reale Artikel-/Lieferkette und Bilanzgrenze prüfen.',
        }
        reference['quantity_note'] = ('Eigene Gesamtmassenangabe: ' + position['mass_note'] + '. Szenario mit gleicher Masse; technische Gleichwertigkeit nicht belegt.' if record['unit'] == 'kg' and mass_mode == 'entered'
                                      else 'Grobe Massenannahme aus geometrischem Nettovolumen und eingegebener Rohdichte: '+position.get('density_note', '')+'. Holzfeuchte und Einsatzkontext separat prüfen; kein Artikel- oder Messwert.' if record['unit'] == 'kg' and mass_mode == 'density_estimate'
                                      else 'Materialbezugsgrösse 1 kg; Menge in m, m² oder m³ wird ohne belegte Dichte nicht in Masse umgerechnet.' if record['unit'] == 'kg'
                                      else 'Geometrischer Nettobedarf ohne Verschnitt oder Lieferzuschlag.')
        projections.append(reference)
    return {'records': projections, 'volume_m3': volume, 'net_length_m': net_length_m,
            'piece_count': piece_count, 'cut_length_mm': cut_length,
             'stock_length_mm': position.get('stock_length_mm'),
             'stock_estimate': stock_estimate,
            'mass_estimate': mass_estimate, 'mass_basis': mass_mode,
            'status': 'generic_reference' if projections else 'missing_reference',
            'note': 'Gleiche Funktion, technische Leistung, Bezugseinheit und Bilanzgrenze vor einem Variantenentscheid prüfen. Kein Herkunftsbonus. Transport und Wiederverwendung sind separat zu belegen.'}


def analyse_project(project, products, producer_pointer=producer_matching.catalog.POINTER):
    catalogue = {p['id']: p for p in products}
    specs = types()
    rows = []
    for p in project['positions']:
        spec = specs[p['type_id']]
        candidates, alternatives = [], []
        for product in products:
            if product.get('planning_excluded'):
                continue
            terms = match_terms(spec, product)
            if terms:
                species = product.get('species', [])
                # Explicit search criterion; unknown species remain research candidates.
                if not species_match(p['species'], species):
                    continue
                item = {**product, 'match_terms': terms,
                        'technical_match': technical_match(p, product),
                        'origin_assessment': origin_assessment(p, product, scope=project['region_scope']),
                        'supplier_links': supplier_links(product),
                        'match_note': 'Suchkandidat nach Quellbezeichnung: '+', '.join(terms)+'. Eignung nicht geprüft.'}
                (alternatives if item['technical_match']['status'] == 'conflict' else candidates).append(item)
        if p['origin_goal'] != 'open':
            priority = {'regional': 0, 'swiss_statement': 1, 'mixed_countries': 2, 'other_country': 3, 'unknown': 4}
            candidates.sort(key=lambda item: (priority[item['origin_assessment']['level']], item['technical_match']['status'] != 'match', item['name']))
        # Supply/processing enquiry, not all businesses that might install wood.
        # Sawmills/woodworks for own wood, otherwise add timber traders.
        categories = ['30'] if p['origin_goal'] == 'own' else ['30', '80']
        national = search_businesses(categories=categories, page_size=1000)
        broad_count = national['total']
        scoped = []
        for business in national['items']:
            scope_terms = provider_scope_match(spec, business)
            if scope_terms:
                scoped.append({**business, 'matching_scope_terms': scope_terms})
        national['items'], national['total'] = scoped, len(scoped)
        regional, outside, unknown = [], [], []
        for business in national['items']:
            site = business.get('site') or {}
            evidence = {'subject': 'business_site', 'basis': 'documented',
                        'source': site.get('canton_source_url') or (business.get('source') or {}).get('url') or 'Anbieterregister',
                        'country_code': site.get('country') or None, 'canton_code': site.get('canton') or None,
                        'claim_scope': 'site'}
            if site.get('lat') is not None and site.get('lon') is not None and site.get('coordinate_source'):
                evidence.update(lat=site['lat'], lon=site['lon'], source=site['coordinate_source'])
            assessment = evaluate_scope(project['region_scope'], evidence, project_site=project.get('project_site'))
            if site.get('canton_status'):
                assessment['site_precision_note'] = site['canton_status']
            item = {**business, 'site_scope_assessment': assessment}
            {'inside': regional, 'outside': outside, 'unknown': unknown}[assessment['status']].append(item)
        gaps = ['Artikelvariante und technische Eignung für die Anwendung bestätigen.',
                'Rohholzland, Rohholzregion und Lieferlos mit Angebots-/Lieferbeleg klären.',
                'Aktuelle Liefermenge, Verarbeitung, Trocknung, Termin und Transportweg anfragen.',
                'ecobau nur mit passender Produktidentität, Anwendung und aktuellem Geltungsstand zuordnen.']
        if not p['quantity'] and not (p['unit'] == 'm' and p.get('piece_count') and p['dimensions'].get('length_mm')):
            gaps.insert(0, 'Menge im weiteren Entwurf festlegen.')
        if p['origin_goal'] == 'own' and not p['origin_region']:
            gaps.insert(0, 'Eigenen Holzbestand und seine Herkunft näher beschreiben; ein Betriebsstandort ist kein Herkunftsbeleg.')
        elif p['origin_goal'] == 'regional':
            gaps.insert(0, 'Rohholzherkunft im gewählten Gebiet für die konkrete Lieferung belegen; ein Betriebsstandort ist kein Herkunftsbeleg.')
        selected = []
        for ident in p['selected_products']:
            item = dict(catalogue[ident])
            item['technical_match'] = technical_match(p, item)
            item['origin_assessment'] = origin_assessment(p, item, scope=project['region_scope'])
            item['supplier_links'] = supplier_links(item)
            warnings = list(item['technical_match']['conflicts'])
            if item.get('planning_excluded'):
                warnings.append(item['planning_exclusion_note'])
            species = item.get('species', [])
            if not species_match(p['species'], species):
                warnings.append('Holzartkonflikt: gewünscht '+p['species']+', Quelle nennt '+', '.join(species)+'. Auswahl prüfen.')
            if not match_terms(spec, item):
                warnings.append('Manuell zugeordnete Quelle ausserhalb der Suchbegriffe dieser Produktart. Fachliche Passung prüfen.')
            item['selection_warnings'] = warnings
            selected.append(item)
            gaps.extend(item['name']+': '+warning for warning in warnings)
        decision = decision_for(p, candidates, alternatives, scope=project['region_scope'])
        gaps.insert(0, decision['next_steps'][0])
        rows.append({'position': p, 'type': spec, 'candidates': candidates, 'alternatives': alternatives,
                     'producer_catalog': producer_matching.match(p, producer_pointer, limit=6),
                     'decision': decision,
                     'selected': selected,
                     'sources': sources_for(spec),
                     'providers': {'categories': categories, 'regional': regional[:8], 'regional_count': len(regional),
                                   'outside': outside[:8], 'outside_count': len(outside), 'unknown_count': len(unknown),
                                   'unknown': unknown[:8], 'region_scope': project['region_scope'],
                                   'national_count': national['total'],
                                   'broad_category_count': broad_count, 'without_specific_scope_count': broad_count - national['total'],
                                   'note': 'Vorschau nach Säge-/Holzwerk oder Holzhandel und passenden Produkt-/Verarbeitungswörtern im Lizenz-Nutzungsbereich; pauschale Gesamtproduktion reicht nicht. Standort im gewählten Gebiet ist weder Sortiment, Liefergebiet noch Rohholzbeleg. Ohne ausreichende Standortdaten bleibt die Zuordnung unbekannt.'},
                     'environment': environment_for(p, spec), 'gaps': gaps})
    return {'project': project, 'positions': rows,
            'building_estimate': estimate_building(project['building_scenario']) if project.get('building_scenario') else None,
            'scope': 'Frühe Planung und Quellenvergleich. Keine bestätigte Verfügbarkeit, Bemessung oder Bestellung.'}
