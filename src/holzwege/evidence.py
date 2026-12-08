"""Bounded dimension/origin checks and traceable supplier-register paths."""
from __future__ import annotations

import math
import re
import unicodedata

from businesses import register
from region_scope import RegionScopeError, SWISS_CANTONS, evaluate_scope, normalize_scope


CUTTABLE_LINEAR_TYPES = {'dachlatte', 'konterlatte', 'schalungsbrett',
                         'vollholz_konstruktionsholz', 'kvh', 'bsh',
                         'stabschichtholz', 'furnierschichtholz'}


def words(value):
    return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', str(value)).encode('ascii', 'ignore').decode().lower()).strip()


def millimetres(value, unit=None):
    text = str(value).strip().replace("'", '').replace('’', '').replace(',', '.')
    match = re.fullmatch(r'([0-9]+(?:\.[0-9]+)?)\s*(mm|cm|m)?', text)
    if not match:
        return None
    suffix = match[2] or unit
    if suffix not in {'mm', 'cm', 'm'}:
        return None
    return float(match[1]) * {'mm': 1, 'cm': 10, 'm': 1000}[suffix]


def dimensions_for(product):
    """Only labelled dimensions or an explicit length × width × thickness triple."""
    result = {}
    raw = product.get('dimension_values') or {}
    aliases = {'breite': 'width_mm', 'width': 'width_mm', 'laenge': 'length_mm',
               'lange': 'length_mm', 'length': 'length_mm', 'starke': 'thickness_mm',
               'staerke': 'thickness_mm', 'staerkehohe': 'thickness_mm', 'thickness': 'thickness_mm'}
    units = {'width_mm': raw.get('masseinheitBreite'), 'length_mm': raw.get('masseinheitLaenge'),
             'thickness_mm': raw.get('masseinheitStaerke')}
    for key, value in raw.items():
        target = aliases.get(words(key).replace(' ', ''))
        if target:
            mm = millimetres(value, units.get(target))
            if mm is not None:
                result[target] = mm
    # H+Z and several title fields use an explicit ordered 3-value mm triple.
    # Two-value sections and bare numbers have no safe axis convention here.
    for value in [product.get('dimensions'), product.get('name')]:
        match = re.search(r"(?<![\d.])([\d]+(?:[.,]\d+)?)\s*(?:mm\s*)?[x×]\s*([\d]+(?:[.,]\d+)?)\s*(?:mm\s*)?[x×]\s*([\d]+(?:[.,]\d+)?)\s*mm\b", value or '', re.I)
        if match:
            triple = [float(x.replace(',', '.')) for x in match.groups()]
            # A reversed thickness-first triple occurs in dealer display fields.
            # Use a triple only if the conventional largest-length order holds.
            if triple[0] >= triple[1] >= triple[2]:
                for key, mm in zip(['length_mm', 'width_mm', 'thickness_mm'], triple):
                    result.setdefault(key, mm)
    if re.search(r'\b(?:dachlatten?|konterlatten?|profillatten?)\b', product.get('name', ''), re.I):
        title = product['name']
        triple = re.search(r'(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*mm\b', title, re.I)
        if triple:
            a, b, length = [float(x.replace(',', '.')) for x in triple.groups()]
            if length > max(a, b):
                result.setdefault('length_mm', length)
                result.setdefault('section_mm', sorted([a, b]))
        else:
            section = re.search(r'(\d+(?:[.,]\d+)?)\s*[x/]\s*(\d+(?:[.,]\d+)?)\s*mm\b', title, re.I)
            length = re.search(r'Länge\s*=?\s*([\d,.]+)\s*(mm|cm|m)\b', title, re.I)
            if section:
                result.setdefault('section_mm', sorted(float(x.replace(',', '.')) for x in section.groups()))
            if length:
                result.setdefault('length_mm', millimetres(length[1], length[2]))
    return result


def technical_match(position, product):
    actual = dimensions_for(product)
    checks, conflicts, unknown = [], [], []
    labels = {'length_mm': 'Länge', 'width_mm': 'Breite', 'height_mm': 'Höhe', 'thickness_mm': 'Dicke'}
    wanted_section = [position.get('dimensions', {}).get('width_mm'), position.get('dimensions', {}).get('height_mm')]
    if actual.get('section_mm') and all(wanted_section):
        # The title gives a section, not an axis. Match its unordered dimensions;
        # never claim an installed orientation from that convention.
        section = actual['section_mm']
        if all(math.isclose(a, b, abs_tol=0.01) for a, b in zip(sorted(wanted_section), section)):
            actual['width_mm'], actual['thickness_mm'] = wanted_section
        else:
            actual['width_mm'], actual['thickness_mm'] = max(section), min(section)
    cuttable = position.get('type_id') in CUTTABLE_LINEAR_TYPES
    cut_required = False
    for key, wanted in position.get('dimensions', {}).items():
        if wanted is None:
            continue
        value = actual.get('thickness_mm' if key == 'height_mm' else key)
        if key == 'length_mm' and cuttable and value is not None:
            # A documented commercial length can be cut down to a nominal
            # component length. No unlisted stock length is inferred.
            status = 'match' if value + 0.01 >= wanted else 'conflict'
            cut_required = value > wanted + 0.01
        else:
            status = 'unknown' if value is None else 'match' if math.isclose(wanted, value, abs_tol=0.01) else 'conflict'
        checks.append({'field': key, 'label': labels[key], 'requested_mm': wanted, 'source_mm': value,
                       'status': status, 'cut_required': cut_required if key == 'length_mm' else False})
        if status == 'unknown':
            unknown.append(labels[key])
        elif status == 'conflict':
            if key == 'length_mm' and cuttable:
                conflicts.append(f'Länge: Zuschnitt {wanted:g} mm, Quelle {value:g} mm ist zu kurz. Andere Handelslänge anfragen.')
            else:
                conflicts.append(f'{labels[key]}: gewünscht {wanted:g} mm, Quelle {value:g} mm. Andere Ausführung; Zuschnitt/Eignung nicht bestätigt.')
    requested_class = position.get('strength_class')
    if requested_class and re.fullmatch(r'(?:GL\s*\d{2}\s*[ch]|[CD]\s*\d{2}|OSB\s*/?\s*[234])', requested_class, re.I):
        found = re.findall(r'\b(?:GL\s*\d{2}\s*[ch]|[CD]\s*\d{2}|OSB\s*/?\s*[234])\b', product.get('name', ''), re.I)
        if found and all(words(requested_class).replace(' ', '') != words(c).replace(' ', '') for c in found):
            conflicts.append('Klasse: gewünscht '+requested_class+', Quelltitel nennt '+', '.join(found)+'.')
        elif not found:
            unknown.append('Festigkeits-/Produktklasse')
    return {'status': 'conflict' if conflicts else 'unknown' if unknown or not checks else 'match',
            'checks': checks, 'unknown_fields': unknown, 'conflicts': conflicts,
            'cut_required': cut_required,
            'note': ('Quelllänge reicht rechnerisch für den gewünschten Zuschnitt; Sägeschnitt, Verschnitt, Stückzahl und Lieferlänge bestätigen. ' if cut_required else '')+
                    'Vergleich ausdrücklich erfasster Maße/Klasse. Tragfähigkeit, Feuchte, Oberfläche und Anwendung bleiben fachlich zu prüfen.'}


_COUNTRY_CODES = {
    'schweiz': 'CH', 'switzerland': 'CH', 'ch': 'CH',
    'deutschland': 'DE', 'germany': 'DE', 'de': 'DE',
    'osterreich': 'AT', 'austria': 'AT', 'at': 'AT',
    'frankreich': 'FR', 'france': 'FR', 'fr': 'FR',
    'italien': 'IT', 'italy': 'IT', 'it': 'IT',
    'liechtenstein': 'LI', 'li': 'LI',
    'schweden': 'SE', 'sweden': 'SE', 'se': 'SE',
}
_CANTON_CODES = {
    'aargau': 'AG', 'appenzell innerrhoden': 'AI', 'appenzell ausserrhoden': 'AR',
    'bern': 'BE', 'basel landschaft': 'BL', 'baselland': 'BL',
    'basel stadt': 'BS', 'freiburg': 'FR', 'fribourg': 'FR',
    'genf': 'GE', 'geneve': 'GE', 'glarus': 'GL', 'graubunden': 'GR',
    'jura': 'JU', 'luzern': 'LU', 'neuenburg': 'NE', 'neuchatel': 'NE',
    'nidwalden': 'NW', 'obwalden': 'OW', 'st gallen': 'SG', 'sankt gallen': 'SG',
    'schaffhausen': 'SH', 'solothurn': 'SO', 'schwyz': 'SZ',
    'thurgau': 'TG', 'tessin': 'TI', 'ticino': 'TI', 'uri': 'UR',
    'waadt': 'VD', 'vaud': 'VD', 'wallis': 'VS', 'valais': 'VS',
    'zug': 'ZG', 'zurich': 'ZH',
}


def _origin_claim(product, countries):
    """Extract only a stated origin; never infer it from a company/site."""
    subject = product.get('origin_subject')
    if subject not in {'raw_wood_origin', 'product_origin'}:
        subject = 'raw_wood_origin' if product.get('harvest_country') or product.get('raw_wood_origin_canton') else 'product_origin'
    country_values = countries
    if subject == 'raw_wood_origin' and product.get('harvest_country'):
        country_values = [product['harvest_country']]
    codes = [_COUNTRY_CODES.get(words(value)) for value in country_values]
    codes = [code for code in codes if code]
    canton_raw = product.get('raw_wood_origin_canton') if subject == 'raw_wood_origin' else product.get('origin_canton')
    canton = None
    if canton_raw:
        value = words(canton_raw)
        canton = value.upper() if len(value) == 2 and value.upper() in SWISS_CANTONS else _CANTON_CODES.get(value)
    location = product.get('origin_location') if isinstance(product.get('origin_location'), dict) else {}
    lat = location.get('lat', product.get('origin_lat'))
    lon = location.get('lon', product.get('origin_lon'))
    coordinate_source = location.get('source') or product.get('origin_coordinate_source')
    if lat is None or lon is None or not coordinate_source:
        lat = lon = None
    source = product.get('origin_evidence_url') or product.get('source_url') or product.get('origin_coordinate_source')
    claim_scope = 'article' if product.get('kind') == 'article' else 'product_family' if product.get('kind') == 'family' else 'unspecified'
    return {'subject': subject, 'country_codes': codes, 'canton_code': canton,
            'lat': lat, 'lon': lon, 'coordinate_source': coordinate_source,
            'source': source, 'claim_scope': claim_scope}


def _scope_origin_assessment(scope, claim):
    boundary = normalize_scope(scope)
    source = claim['source']
    country_codes = claim['country_codes']
    if not source and (country_codes or claim['canton_code'] or claim['lat'] is not None):
        result = evaluate_scope(boundary, {'subject': claim['subject'], 'basis': 'missing'})
        result['reason'] = 'Für die Herkunftsangabe fehlt die prüfbare Originalquelle.'
        return result
    if claim['canton_code'] and any(code != 'CH' for code in country_codes):
        result = evaluate_scope(boundary, {'subject': claim['subject'], 'basis': 'missing'})
        result['reason'] = 'Herkunftskanton und Länderangabe widersprechen sich; Herkunft zuerst prüfen.'
        return result
    if len(set(country_codes)) > 1:
        results = [evaluate_scope(boundary, {'subject': claim['subject'], 'basis': 'documented',
                                              'source': source, 'country_code': code,
                                              'claim_scope': claim['claim_scope']}) for code in sorted(set(country_codes))]
        result = results[0]
        # A mixed-country product cannot be asserted wholly inside or outside
        # when its variants or percentages are not separately documented.
        result['status'] = 'unknown'
        result['reason'] = 'Mehrere Herkunftsländer sind genannt; Anteil, Variante und konkretes Lieferlos sind nicht zugeordnet.'
        result['country_results'] = [{'country_code': code, 'status': item['status']}
                                     for code, item in zip(sorted(set(country_codes)), results)]
        return result
    evidence = {'subject': claim['subject'], 'basis': 'documented' if country_codes or claim['canton_code'] or claim['lat'] is not None else 'missing',
                'claim_scope': claim['claim_scope']}
    if evidence['basis'] != 'missing':
        evidence['source'] = claim['coordinate_source'] if claim['lat'] is not None else source
        if country_codes:
            evidence['country_code'] = country_codes[0]
        if claim['canton_code']:
            evidence['canton_code'] = claim['canton_code']
        if claim['lat'] is not None:
            evidence['lat'], evidence['lon'] = claim['lat'], claim['lon']
    try:
        return evaluate_scope(boundary, evidence)
    except RegionScopeError as exc:
        result = evaluate_scope(boundary, {'subject': claim['subject'], 'basis': 'missing'})
        result['reason'] = f'Herkunftsangabe ist nicht eindeutig auswertbar: {exc}'
        return result


def origin_assessment(position, product, scope=None):
    countries = list(product.get('origin_countries') or [])
    if not countries and product.get('origin_country') in {'Schweiz', 'Deutschland', 'Österreich', 'Frankreich', 'Schweden'}:
        countries = [product['origin_country']]
    if product.get('harvest_country') in {'Schweiz', 'Deutschland', 'Österreich', 'Frankreich', 'Schweden'}:
        if product['harvest_country'] not in countries:
            countries.append(product['harvest_country'])
    # Never inspect company names, CH title tokens, icons or site locations.
    if scope is None:
        regional = bool(product.get('origin_canton') and position.get('origin_region') and
                        words(product['origin_canton']) == words(position['origin_region']))
        region_result = None
    else:
        region_result = _scope_origin_assessment(scope, _origin_claim(product, countries))
        # Keep the familiar Swiss statement level for a country-only claim.
        # A narrower scope is only a match with an explicit canton or an
        # explicitly sourced origin point, never from a company address.
        boundary = normalize_scope(scope)
        regional = bool(region_result['status'] == 'inside' and boundary['mode'] in {'cantons', 'radius'} and
                        (product.get('origin_canton') or product.get('raw_wood_origin_canton') or
                         product.get('origin_coordinate_source') or
                         isinstance(product.get('origin_location'), dict) and product['origin_location'].get('source')))
    level = ('regional' if regional else 'swiss_statement' if countries == ['Schweiz'] else
             'mixed_countries' if len(countries) > 1 else 'other_country' if countries else 'unknown')
    labels = {'regional': 'Passende Herkunftsregion in der Produktquelle', 'swiss_statement': 'Schweiz in der Produktquelle',
              'mixed_countries': 'Mehrere Herkunftsländer in der Quelle', 'other_country': 'Andere Länderangabe in der Quelle',
              'unknown': 'Keine auswertbare Herkunftsangabe'}
    goal = position.get('origin_goal', 'open')
    if region_result is not None:
        # The goal explicitly asks for raw wood. A matching product-origin
        # statement is useful context, but cannot satisfy that goal.
        raw_claim = region_result['subject'] == 'raw_wood_origin'
        goal_match = (goal == 'open' or raw_claim and (
            goal == 'swiss' and level in {'regional', 'swiss_statement'} or
            goal == 'regional' and region_result['status'] == 'inside'))
    else:
        goal_match = (goal == 'open' or goal == 'swiss' and level in {'regional', 'swiss_statement'} or
                      goal == 'regional' and regional)
    result = {'level': level, 'label': labels[level], 'countries': countries,
              'goal_match': goal_match,
              'scope': product.get('origin_scope') or product.get('origin_note') or 'Rohholzregion und Lieferlos sind nicht belegt.'}
    if region_result is not None:
        result['region_scope_assessment'] = region_result
        result['region_scope_status'] = region_result['status']
        result['evidence_subject'] = region_result['subject']
        result['delivery_lot_verified'] = False
    return result


def supplier_links(product):
    supplier = product.get('supplier')
    if not supplier:
        return []
    # Exact normalized names only, no fuzzy company/product/rating join.
    records = [r for r in register().get('records', []) if words(r.get('company', '')) == words(supplier)]
    # SABAG's kreditorname is an explicit article supplier field. Other importers
    # may populate supplier from the shop identity; label that as provider only.
    relation = ('Artikel nennt Lieferant; gleicher Firmenname im Register' if product.get('source') == 'sabag' else
                'Anbieter der Produktquelle; gleicher Firmenname im Register')
    return [{**r, 'relation': relation,
             'supplier_name': supplier, 'article_source_url': product['source_url'],
             'relation_scope': 'Nachvollziehbarer Recherchepfad per exaktem Namensabgleich; kein Hersteller-, Rohholzregion- oder Lieferlosnachweis.'} for r in records]


def provider_scope_match(spec, record):
    """Require product/process words in the licence scope, not just category 30.

    Broad categories include specialised businesses (e.g. musical instruments).
    'Gesamtproduktion' alone therefore cannot justify a material enquiry.
    """
    group = spec['group_id']
    terms = {
        'latten_und_schalung': ['sagerei', 'schnitt', 'hobel', 'bauholz', 'latten', 'bretter', 'schalung'],
        'konstruktionsholz_und_traeger': ['sagerei', 'schnitt', 'hobel', 'bauholz', 'konstruktion', 'brettschicht', 'leimholz', 'stabschicht'],
        'massives_flaechenholz': ['platte', 'platten', 'brettsperr', 'brettstapel', 'clt', 'bsp', 'mehrschicht', 'dreischicht'],
        'holzwerkstoffplatten': ['platte', 'platten', 'holzwerkstoff', 'sperrholz', 'furnier', 'osb', 'mdf'],
        'bekleidung_und_ausbau': ['bekleidung', 'fassade', 'tafer', 'hobel', 'innenausbau', 'akustik', 'platten'],
        'holzfaser_und_daemmung': ['damm', 'faser', 'holzwolle'],
    }.get(group, [])
    scope = words(record.get('label', {}).get('scope', ''))
    return [term for term in terms if term in scope]


def decision_for(position, candidates, alternatives, scope=None):
    counts = {'candidates': len(candidates), 'dimension_conflicts': len(alternatives),
              'swiss_statement': sum(p['origin_assessment']['level'] == 'swiss_statement' for p in candidates),
              'regional': sum(p['origin_assessment']['level'] == 'regional' for p in candidates),
              'unknown_origin': sum(p['origin_assessment']['level'] == 'unknown' for p in candidates)}
    goal = position['origin_goal']
    boundary = normalize_scope(scope) if scope is not None else None
    region = boundary['label'] if boundary is not None else position.get('origin_region') or 'die gewünschte Region'
    if scope is not None:
        counts['scope_inside_statement'] = sum(p['origin_assessment'].get('region_scope_status') == 'inside' for p in candidates)
        counts['scope_outside_statement'] = sum(p['origin_assessment'].get('region_scope_status') == 'outside' for p in candidates)
        counts['scope_unknown_statement'] = sum(p['origin_assessment'].get('region_scope_status') == 'unknown' for p in candidates)
    if goal == 'regional':
        if boundary is not None and boundary['mode'] == 'reference_site':
            headline = 'Bauort gewählt; regionales Gebiet noch offen'
            summary = 'Ein Bauort allein bildet keine Region. Wähle dazu etwa einen Luftlinien-Umkreis, Kantone oder ein Land; dann können Herkunftsangaben verglichen werden.'
            next_step = 'Zum Bauort ein regionales Gebiet festlegen und danach Rohholzherkunft sowie Lieferlos beim gewählten Artikel belegen lassen.'
        elif scope is not None:
            n = counts['scope_inside_statement']
            headline = f'{n} Quellenaussagen zu {region}' if n else f'Keine passende Herkunftsangabe für {region}'
            summary = (f"{counts['swiss_statement']} Kandidaten nennen die Schweiz; {counts['scope_unknown_statement']} lassen sich "
                       f"für {region} nicht genau einordnen. Eine passende Produktaussage belegt kein konkretes Rohholz-Lieferlos.")
            next_step = f'Beim gewählten Artikel schriftlich Rohholz aus {region} und einen dem Lieferlos zuordenbaren Beleg anfragen; andere Herkunft getrennt anbieten lassen.'
        else:
            headline = f"{counts['regional']} Quellen mit passender Regionsangabe" if counts['regional'] else f'Keine belegte Rohholzoption für {region}'
            summary = f"{counts['swiss_statement']} Kandidaten nennen die Schweiz. Das belegt {region} nicht. Gezielt Rohholzregion und lieferbares Los anfragen."
            next_step = f'Beim gewählten Artikel schriftlich Rohholz aus {region} und einen dem Lieferlos zuordenbaren Beleg anfragen; andere Schweizer Herkunft getrennt anbieten lassen.'
    elif goal == 'swiss':
        headline = f"{counts['swiss_statement']} Kandidaten mit Schweizer Herkunftsangabe" if counts['swiss_statement'] else 'Keine eindeutige Schweizer Herkunftsangabe für diese Auswahl'
        summary = 'Schweizer Angaben stehen zuerst. Mehrländerangaben und unbekannte Herkunft bleiben eigene Alternativen; die konkrete Lieferung ist noch nicht bestätigt.'
        next_step = 'Beim gewählten Artikel Schweizer Rohholz, Geltungsbereich der Herkunftsangabe und Nachweis für die konkrete Lieferung bestätigen lassen.'
    elif goal == 'own':
        headline = 'Eigenes Holz braucht einen abgestimmten Verarbeitungsweg'
        summary = 'Kein Handelsartikel belegt die Verarbeitung deines Holzbestands. Passende Sägerei/Verarbeitung nach Dimensionen, Sortierung, Trocknung und Ausbeute fragen.'
        next_step = f'Eigenen Bestand ({region}) mit Holzart, nutzbaren Abmessungen und Zustand dokumentieren; Verarbeitung und benötigte Qualität mit einer Sägerei abstimmen.'
    else:
        headline = f"{len(candidates)} Quellenkandidaten für diese Materialposition"
        summary = f"{counts['swiss_statement']} nennen Schweizer Herkunft; {counts['unknown_origin']} haben keine auswertbare Länderangabe. Herkunftsziel wählen, um die nächsten Schritte einzugrenzen."
        next_step = 'Schweizer, bestimmte regionale oder eigene Rohholzherkunft als Ziel wählen; ein Betriebsstandort legt die Holzherkunft nicht fest.'
    return {'goal': goal, 'headline': headline, 'summary': summary, 'counts': counts,
            'regional_evidence_note': ('Die Gebietsprüfung bewertet die vorhandene Produkt- oder Rohholz-Herkunftsangabe. Ein Betriebsstandort belegt weder Rohholzherkunft noch Lieferlos.' if scope is not None else
                                       'Regional bezieht sich auf das Rohholz, nicht auf den Standort von Händler oder Verarbeitung.'),
            'next_steps': [next_step, 'Maße, technische Klasse, Anwendung, Menge und Termin der konkreten Ausführung bestätigen.',
                           'Artikel-Lieferant und passende Registerkontakte für den Bezugs-/Verarbeitungsweg prüfen; Lieferfähigkeit anfragen.',
                           'Für einen Umweltvergleich gleiche Funktion und Masse sowie belegte Transportwege verwenden. Ein regionaler Klimavorteil ist derzeit nicht beziffert.']}
