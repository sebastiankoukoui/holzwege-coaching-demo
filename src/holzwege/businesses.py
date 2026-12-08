"""Read the local provider register without inferring a supply chain."""
import json
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REGISTER = ROOT / "daten/lokal/betriebe/betriebe-label-schweizer-holz-2026-09.json"


@lru_cache(maxsize=2)
def _load(path, modified):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def register():
    if not REGISTER.is_file():
        return {"records": [], "status": "missing", "note": "Lokales Anbieterregister noch nicht importiert."}
    return _load(str(REGISTER), REGISTER.stat().st_mtime_ns)


def category(record):
    source = record.get("source_category", {})
    return str(source.get("code", source.get("category_code", "")))[:2]


def search_businesses(q="", canton="", categories=(), species="", page=1, page_size=30, cantons=()):
    data = register()
    records = data.get("records", [])
    matched = []
    for record in records:
        if categories and category(record) not in categories:
            continue
        if canton and record.get("site", {}).get("canton") != canton:
            continue
        if cantons and record.get("site", {}).get("canton") not in cantons:
            continue
        if species and species not in record.get("wood_species", []):
            continue
        haystack = " ".join(str(value or "") for value in [record.get("company"), record.get("site", {}).get("organisation_text"), record.get("site", {}).get("locality"), *record.get("activities", [])]).casefold()
        if q and q.casefold() not in haystack:
            continue
        matched.append(record)
    matched.sort(key=lambda r: ((r.get("company") or r.get("site", {}).get("organisation_text") or "").casefold(), r.get("id", "")))
    categories_observed = {category(r): r.get("source_category", {}).get("label_de", "Kategorie " + category(r)) for r in records}
    return {"available": bool(records), "total": len(matched), "register_total": len(records), "page": page,
            "pages": (len(matched) + page_size - 1) // page_size,
            "items": matched[(page - 1) * page_size:page * page_size],
            "categories": [{"value": key, "label": value} for key, value in sorted(categories_observed.items())],
            "metadata": {k: v for k, v in data.items() if k != "records"},
            "note": "Registereinträge mit Anbieterstatus und Tätigkeit. Sortiment, Kapazität, Liefergebiet und Rohholzherkunft sind dadurch nicht bestätigt."}


def plan_businesses(canton, categories):
    national = search_businesses(categories=categories, page_size=8)
    regional = search_businesses(canton=canton, categories=categories, page_size=8)
    return {"in_project_canton": regional, "national": national,
            "selection_rule": "Explizite Registerkategorie, danach Standortkanton. Keine Distanz-, Liefer- oder Herkunftsberechnung."}
