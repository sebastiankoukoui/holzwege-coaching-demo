"""Source-bound articles, curated cases and forest context; ratings stay separate."""

from __future__ import annotations

import csv
import json
import sqlite3
from collections import Counter
from contextlib import closing
from functools import lru_cache
from pathlib import Path
from businesses import register


ROOT = Path(__file__).resolve().parents[2]
PRODUCTS = ROOT / "daten/planung/produkte.json"
BUSINESSES = ROOT / "daten/beispiele/holzverarbeitung_beispiel_2026-09-16.json"
FOREST_OBSERVATIONS = ROOT / "daten/walddaten/beobachtungen.csv"
FOREST_SOURCES = ROOT / "daten/walddaten/quellen.json"
TRADE = ROOT / "daten/lokal/handel/produkte.json"
TRADE_DB = ROOT / "daten/lokal/handel/haendler.sqlite"
SABAG_DB = ROOT / "daten/lokal/handel/sabag.sqlite"
HOLZSTUERM_DB = ROOT / "daten/lokal/handel/holzstuerm.sqlite"
SPA_DB = ROOT / "daten/lokal/handel/spa.sqlite"
HOLZPLATTEN_DB = ROOT / "daten/lokal/handel/holzplatten.sqlite"
HGC_DB = ROOT / "daten/lokal/handel/hgc.sqlite"
GASSER_DB = ROOT / "daten/lokal/handel/gasser.sqlite"
KUENG_DB = ROOT / "daten/lokal/handel/kueng.sqlite"
OLWO_DETAILS = ROOT / "daten/lokal/handel/olwo-details.json"


@lru_cache(maxsize=2)
def _trade_file(path, modified):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def trade_catalog():
    if not TRADE.is_file():
        return {"products": [], "metadata": {"status": "missing"}}
    return _trade_file(str(TRADE), TRADE.stat().st_mtime_ns)


@lru_cache(maxsize=16)
def _merchant_rows(path, modified):
    with closing(sqlite3.connect(Path(path).resolve().as_uri() + '?mode=ro', uri=True)) as db:
        return [json.loads(row[0]) for row in db.execute(
            "SELECT data_json FROM trade_products ORDER BY source, article_id")]


def merchant_catalog():
    indexed = {}
    for path in (TRADE_DB, SABAG_DB, HOLZSTUERM_DB, SPA_DB, HOLZPLATTEN_DB, HGC_DB, GASSER_DB, KUENG_DB):
        if path.is_file():
            for product in _merchant_rows(str(path), path.stat().st_mtime_ns):
                indexed[product["id"]] = product
    return list(indexed.values())


def olwo_detail_catalog():
    if not OLWO_DETAILS.is_file():
        return []
    return _trade_file(str(OLWO_DETAILS), OLWO_DETAILS.stat().st_mtime_ns).get("products", [])


def normalize_product(product):
    product = dict(product)
    # Dealer material fields also contain accessory materials. Preserve the raw
    # value, but do not expose steel or plastic as botanical wood species.
    raw_species = product.get("species") or []
    product["species_raw"] = list(raw_species)
    nonwood = [s for s in raw_species if s.casefold() in {"edelstahl", "stahl", "kunststoff", "aluminium", "pvc", "abs"}]
    product["species"] = [s for s in raw_species if s not in nonwood]
    product["accessory_materials"] = nonwood
    fastener = "fassadenschrauben" in product.get("name", "").casefold()
    product["planning_excluded"] = bool(nonwood and not product["species"] or fastener)
    product["planning_exclusion_note"] = ("Befestigungsmittel laut Artikelbezeichnung; kein Holzprodukt." if fastener else
                                         "Explizite Nicht-Holz-Materialangabe: " + ", ".join(nonwood) if product["planning_excluded"] else None)
    product.setdefault("applications", [])
    product.setdefault("availability", None)
    product.setdefault("origin_note", None)
    product.setdefault("limitations", [])
    product.setdefault("source_label", "Original-Artikeldetail")
    evidence = product.get("origin_evidence")
    if isinstance(evidence, dict):
        product["origin_evidence"] = f"{evidence.get('label', 'Herkunft')}: {evidence.get('raw', '')}"
    if not product["origin_note"] and product.get("origin_raw"):
        product["origin_note"] = "Herkunftsangabe auf der Artikeldetailseite; konkretes Lieferlos und Rohholz-Kanton ungeprüft."
    return product


def bootstrap() -> dict:
    with PRODUCTS.open(encoding="utf-8") as handle:
        product_file = json.load(handle)
    with BUSINESSES.open(encoding="utf-8") as handle:
        business_file = json.load(handle)
    with FOREST_OBSERVATIONS.open(encoding="utf-8-sig", newline="") as handle:
        observations = list(csv.DictReader(handle))
    with FOREST_SOURCES.open(encoding="utf-8") as handle:
        forest_file = json.load(handle)

    trade = trade_catalog()
    legacy_coverage = trade["metadata"].get("coverage", {})
    merchants = merchant_catalog()
    merchant_sources = dict(sorted(Counter(p["source"] for p in merchants).items()))
    olwo_details = olwo_detail_catalog()
    curated_ids = {p["id"] for p in product_file["products"]}
    # The original OLWO /de/r/ import observed listing/family routes. A number
    # printed there is not yet an individually verified /de/p/ article. Keep the
    # count for audit, but offer only checked detail records as product articles.
    indexed = {p["id"]: {**normalize_product(p), "catalogue_source": f"{p['source']}-public"}
               for p in merchants}
    indexed.update({p["id"]: {**normalize_product(p), "catalogue_source": "olwo-public"}
                    for p in olwo_details if p.get("kind") == "article"})
    indexed.update({p["id"]: {**normalize_product(p), "catalogue_source": "curated"} for p in product_file["products"]})
    products = sorted(indexed.values(), key=lambda p: (p["catalogue_source"] != "curated", p["name"].casefold(), p["id"]))
    businesses = business_file["records"]
    providers = register().get("records", [])
    return {
        "products": products,
        "businesses": businesses,
        "trade_metadata": {"legacy_olwo_status": "listing_hits_not_articles",
                           "legacy_olwo_observed_on": trade["metadata"].get("generated_on"),
                           "coverage": {
                               "route_url_candidates": legacy_coverage.get("route_url_candidates", 0),
                               "selected_route_urls": legacy_coverage.get("selected_route_urls", 0),
                               "listing_hits_before_deduplication": legacy_coverage.get("article_records_before_deduplication", 0),
                               "listing_hits_after_deduplication": len(trade["products"]),
                               "route_index_or_no_identifier": legacy_coverage.get("route_index_or_no_article_id", 0),
                           },
                           "olwo_listing_hits_not_articles": len(trade["products"]),
                           "verified_merchant_articles": len(merchants),
                           "verified_merchant_sources": merchant_sources,
                           "verified_olwo_details": sum(p.get("kind") == "article" for p in olwo_details),
                           "detail_overlap_with_curated": sum(p["id"] in curated_ids
                                                              for p in [*merchants, *olwo_details])},
        "forest": {
            "observations": observations,
            "sources": forest_file["sources"],
            "checked_on": forest_file["checked_on"],
        },
        "sources": [
            {
                "label": "Label Schweizer Holz: drei Produktbeispiele",
                "path": "docs/QUELLEN_LABEL_SCHWEIZER_HOLZ_2026-09-16.md",
                "limitations": "Keine Charge, kein Rohholz-Kanton und kein Nachweis einer konkreten Lieferung; öffentliches Anbieter-Verzeichnis ist keine Produktcharge.",
            },
            {
                "label": "Lieferanten: vier Einzelquellen",
                "path": "docs/LIEFERANTEN_PRODUKTSTICHPROBE_2026-09-16.md",
                "limitations": "Kleine manuelle Auswahl; weder Sortiment noch Preis, Lieferfähigkeit oder Recht auf Katalogübernahme.",
            },
            {
                "label": "Drei Verarbeitungsbeispiele",
                "path": "docs/SAEGEREIEN_HOLZVERARBEITUNG_BEISPIEL_2026-09-16.md",
                "limitations": "Betriebssitz und Holzartengruppen belegen keine Rohholz-Beschaffungsregion.",
            },
            {
                "label": "Amtliche Waldstatistik",
                "path": "docs/WALDDATEN_SCHWEIZ_2026-09-16.md",
                "limitations": "LFI-Vorrat, BFS-Ernte und BL-Holzabgabe sind verschiedene Kennzahlen und keine Produktherkunft; lokale akademische Anzeige, LFI-Publikationsrecht offen.",
            },
            {
                "label": "ecobau ecoProdukte-Listenstand",
                "path": "docs/ECOBAU_DATENZUGANG.md",
                "limitations": "Separater lokaler Listensnapshot; einzelne Bewertungen und aktuelle Gültigkeit nicht live verifiziert. Nutzungsbedingungen für öffentliche Drittanzeige offen.",
            },
        ],
        "stats": {
            "products": len(products),
            "businesses": len(businesses),
            "curated_products": len(product_file["products"]),
            "imported_products": sum(p["catalogue_source"] != "curated" for p in products),
            "olwo_listing_hits": len(trade["products"]),
            "verified_merchant_articles": len(merchants),
            "merchant_sources": merchant_sources,
            "verified_olwo_details": sum(p.get("kind") == "article" for p in olwo_details),
            "article_products": sum(p["kind"] == "article" for p in products),
            "family_products": sum(p["kind"] != "article" for p in products),
            "planning_products": sum(not p.get("planning_excluded") for p in products),
            "nonwood_accessory_products": sum(bool(p.get("planning_excluded")) for p in products),
            "business_register": len(providers),
            "processing_businesses": sum(p.get("processing_eligibility", {}).get("is_processing_category", False) for p in providers),
            "forest_observations": len(observations),
        },
    }
