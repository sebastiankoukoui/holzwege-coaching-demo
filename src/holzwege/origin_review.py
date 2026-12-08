"""Per-record origin reviews; unknowns stay unknown without scoped evidence."""
from pathlib import Path
from producer_enrichment import ROOT, read

FILE = ROOT / 'daten/planung/herkunftspruefung-v1.json'
SNAPSHOTS = ROOT / 'daten/lokal/herkunftspruefung-2026-10-28'


def enrich(product):
    review = read(FILE).get('products', {}).get(product.get('id'))
    if not review:
        return product
    p = dict(product)
    p['origin_review'] = {k: review[k] for k in ('status', 'checked_on', 'reason')}
    codes = review.get('countries', [])
    if not codes:
        return p
    old = set(p.get('origin_countries') or ([p['origin_region']] if p.get('origin_region') else []))
    if p.get('origin_status') == 'Quellenkonflikt' or (old and old != set(codes)):
        p['origin_status'] = 'Quellenkonflikt'
        p['origin_context'] = 'Abweichende Herkunftsangaben; Quellen einzeln prüfen.'
        return p
    p['origin_countries'] = codes
    p['origin_region'] = codes[0] if len(codes) == 1 else None
    p['origin_status'] = 'Produktbezogene Anbieterangabe' if len(codes) == 1 else 'Mehrere Herkunftsländer'
    p['origin_context'] = review['reason'] + ' ' + review.get('scope', '')
    p['origin_evidence'] = {k: review[k] for k in ('source_ids', 'urls', 'checked_on', 'scope')}
    p['additional_source_ids'] = list(dict.fromkeys(p.get('additional_source_ids', []) + review['source_ids']))
    return p


def sources_for(product):
    data = read(FILE)
    ids = data.get('products', {}).get(product.get('id'), {}).get('source_ids', [])
    return [dict(data['sources'][key]) for key in ids if key in data.get('sources', {})]


def resource(key):
    source = read(FILE).get('sources', {}).get(key)
    if not source or not source.get('is_pdf'):
        return None
    path = (SNAPSHOTS / source['snapshot_file']).resolve()
    if not path.is_relative_to(SNAPSHOTS.resolve()) or not path.is_file():
        return None
    return path, 'application/pdf'
