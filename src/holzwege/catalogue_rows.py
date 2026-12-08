"""Reviewed corrections for exact source rows, without rewriting source snapshots."""
import copy
from producer_enrichment import ROOT, read

FILE = ROOT / 'daten/planung/katalogzeilen-korrekturen-v1.json'


def enrich(product):
    row = read(FILE).get('products', {}).get(product.get('id'))
    if not row or product.get('source_id') != row['source_id']:
        return product
    if product.get('source_row') != row['expected_source_row']:
        return product
    p = dict(product)
    patch = copy.deepcopy(row['patch'])
    if patch.get('family') and patch['family'] != p.get('family'):
        p['source_family'] = p.get('family')
    p.update(patch)
    return p
