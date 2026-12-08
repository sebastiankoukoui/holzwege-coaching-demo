"""Typed early-planning needs and explicit source joins, without supply claims."""
from __future__ import annotations

import json
import math
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CANTONS = "AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH".split()
ORIGINS = {"swiss": "Schweizer Holz nachweisen", "regional": "Rohholzregion nachweisen", "own": "Eigenes Holz einsetzen", "open": "Herkunft noch offen"}
PROCUREMENT = {"private": "Privates Bauvorhaben", "public": "Öffentliche Beschaffung", "open": "Noch offen"}
SPECIES = ["offen", "Fichte", "Tanne", "Buche", "Esche", "Eiche", "Lärche", "Douglasie"]


def number(label, unit, minimum, maximum, default=None, required=False, integer=False):
    return {"label": label, "type": "number", "unit": unit, "min": minimum, "max": maximum,
            "default": default, "required": required, "integer": integer}


def choice(label, values, default="offen"):
    return {"label": label, "type": "select", "options": values, "default": default, "required": True}


COMPONENTS = {
    "innentuere": {
        "label": "Innentüren", "unit": "Stück", "integer_quantity": True, "npk": "622",
        "fields": {"width_mm": number("Mauerlichtbreite", "mm", 500, 2000, 1000, True),
                   "height_mm": number("Mauerlichthöhe", "mm", 1200, 3000, 2000, True),
                   "fire_requirement": choice("Brandschutzanforderung", ["offen", "keine", "EI30", "EI60"]),
                   "acoustic_db": number("Gefordertes Schalldämmmass Rw", "dB", 20, 65)},
        "business_categories": ["60"], "competence": "Schreinerei / Innenausbau; Türenfertigung gezielt bestätigen lassen",
        "lignum_areas": ["holzwerkstoff", "sia", "kbob"], "product_ids": [],
        "rating_purposes": ["Innentüren", "Innentüren mit Holzrahmen", "Innentüren mit Stahlzargen"],
    },
    "traeger": {
        "label": "Träger / Balken", "unit": "Stück", "integer_quantity": True, "npk": "335",
        "fields": {"length_mm": number("Bauteillänge", "mm", 100, 50000, 5000, True),
                   "width_mm": number("Querschnittbreite", "mm", 10, 2000, 100, True),
                   "height_mm": number("Querschnitthöhe", "mm", 10, 3000, 240, True),
                   "timber_type": choice("Holzproduktart", ["offen", "Vollholz", "Brettschichtholz", "Stabschichtholz"]),
                   "strength_class": choice("Geforderte Festigkeitsklasse", ["offen", "C18", "C24", "C30", "GL24h", "GL28h", "GL32h"])},
        "business_categories": ["30", "50"], "competence": "Sägerei / Holzindustrie oder Holzbau; Fertigung und Nachweise anfragen",
        "lignum_areas": ["bauholz", "verbindung", "sia", "kbob"],
        "product_ids": ["sh-2026-001", "olwo-114404"], "rating_purposes": ["Tragsystem"],
    },
    "fassadenbekleidung": {
        "label": "Holzbekleidung aussen", "unit": "m²", "integer_quantity": False, "npk": "343",
        "fields": {"thickness_mm": number("Bekleidungsdicke", "mm", 5, 150, 24, True),
                   "surface": choice("Oberfläche", ["offen", "unbehandelt", "behandelt"])},
        "business_categories": ["30", "50"], "competence": "Sägerei / Holzindustrie oder Holzbau; Hobelung und Fassadeneignung bestätigen",
        "lignum_areas": ["bekleidung", "oberflaeche", "sia", "kbob"],
        "product_ids": ["hgc-sw-h-hgc"], "rating_purposes": ["Fassadenbekleidung", "Fassaden- und Dachbekleidung"],
    },
    "innenbekleidung": {
        "label": "Holzbekleidung innen", "unit": "m²", "integer_quantity": False, "npk": "652",
        "fields": {"thickness_mm": number("Bekleidungsdicke", "mm", 5, 150, 20, True),
                   "acoustic_db": number("Gefordertes Schalldämmmass Rw", "dB", 20, 65)},
        "business_categories": ["30", "60"], "competence": "Sägerei / Holzindustrie oder Schreinerei; Bekleidungsprodukt bestätigen",
        "lignum_areas": ["bekleidung", "holzwerkstoff", "sia", "kbob"],
        "product_ids": ["hgc-sw-h-hgc"], "rating_purposes": ["Wandbekleidung", "Wand-/Deckenbekleidung", "Decken- und Wandbekleidung"],
    },
    "daemmung": {
        "label": "Holzfaserdämmung", "unit": "m²", "integer_quantity": False, "npk": "335",
        "fields": {"thickness_mm": number("Dämmstoffdicke", "mm", 20, 500, 160, True),
                   "lambda_max": number("Maximale Wärmeleitfähigkeit λD", "W/(m·K)", .015, .2),
                   "location": choice("Einbausituation", ["offen", "Aussenwand", "Dach", "Boden / Decke"])},
        "business_categories": ["30"], "competence": "Kategorie Holzindustrie; tatsächliche Holzfaser-Dämmstofffertigung separat prüfen",
        "lignum_areas": ["daemmung", "sia", "kbob"], "product_ids": ["sh-2026-002"],
        "rating_purposes": ["Wärmedämmung Aussenwand Holzbau", "Wärmedämmung Steildach", "Wärmedämmung Boden/Decke"],
    },
}


class NeedError(ValueError):
    def __init__(self, fields):
        self.fields = fields
        super().__init__("Bitte die markierten Bedarfsangaben prüfen.")


def schema():
    return {"version": 1, "components": COMPONENTS, "origins": ORIGINS, "procurement": PROCUREMENT,
            "species": SPECIES, "cantons": CANTONS,
            "note": "Eingabegrenzen prüfen die Plausibilität, nicht die technische Bemessung."}


def validate_need(payload):
    if not isinstance(payload, dict):
        raise NeedError({"form": "Ein Bedarfsobjekt wird erwartet."})
    errors = {}
    component = payload.get("component")
    if not isinstance(component, str) or component not in COMPONENTS:
        raise NeedError({"component": "Bitte ein angebotenes Bauteil wählen."})
    spec = COMPONENTS[component]
    need = {"component": component}
    for key, allowed in [("canton", CANTONS), ("origin_goal", ORIGINS), ("procurement", PROCUREMENT), ("species", SPECIES)]:
        value = payload.get(key)
        if not isinstance(value, str) or value not in allowed:
            errors[key] = "Bitte eine gültige Auswahl treffen."
        else:
            need[key] = value
    quantity_spec = number("Menge", spec["unit"], 1 if spec["integer_quantity"] else .01, 1000000, required=True, integer=spec["integer_quantity"])
    for key, field in {"quantity": quantity_spec, **spec["fields"]}.items():
        value = payload.get(key)
        if value in (None, ""):
            if field["required"]:
                errors[key] = "Diese Angabe ist erforderlich."
            need[key] = None
        elif field["type"] == "select":
            if value not in field["options"]:
                errors[key] = "Bitte einen vorgegebenen Wert wählen."
            else:
                need[key] = value
        elif isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            errors[key] = f"Eine Zahl in {field['unit']} wird erwartet."
        elif not field["min"] <= value <= field["max"] or (field["integer"] and value != int(value)):
            errors[key] = f"Erlaubt: {field['min']} bis {field['max']} {field['unit']}" + (", ganze Stückzahl." if field["integer"] else ".")
        else:
            need[key] = int(value) if value == int(value) else value
    if component == "traeger":
        timber, strength = need.get("timber_type") or "offen", need.get("strength_class") or "offen"
        if (timber == "Vollholz" and strength.startswith("GL")) or (timber == "Brettschichtholz" and strength.startswith("C")):
            errors["strength_class"] = "Festigkeitsklasse und Holzproduktart passen nicht zusammen."
        if timber == "Stabschichtholz" and strength != "offen":
            errors["strength_class"] = "Stabschichtholz benötigt den produktspezifischen Leistungsnachweis; Klasse hier offen lassen."
    for key in ("name", "deadline", "origin_region"):
        value = payload.get(key, "")
        if not isinstance(value, str) or len(value) > 160:
            errors[key] = "Text mit höchstens 160 Zeichen verwenden."
        else:
            need[key] = value.strip()
    if need.get("deadline"):
        try:
            date.fromisoformat(need["deadline"])
        except ValueError:
            errors["deadline"] = "Termin als gültiges Datum angeben."
    if need.get("origin_goal") == "regional" and not need.get("origin_region"):
        errors["origin_region"] = "Gewünschte Rohholzregion benennen; der Projektkanton allein legt sie nicht fest."
    if errors:
        raise NeedError(errors)
    return need


def lignum_links(component):
    navigation = json.loads((ROOT / "src/lignumdata_prototyp/navigation_2026-09-16.json").read_text(encoding="utf-8"))
    selected = COMPONENTS[component]["lignum_areas"]
    links = [{"title": item["title"], "url": item["url"], "role": "Originalkatalog öffnen und technische Angaben prüfen", "kind": item["kind"]}
             for item in navigation["areas"] if item["id"] in selected]
    links.insert(0, {"title": "Bauteile und Schichtaufbauten", "url": navigation["source"], "role": "Aufbau und geforderte Leistungen gemeinsam prüfen", "kind": "Bauteilreferenz"})
    return {"status": "guided_original_search", "checked_on": navigation["observed_on"], "links": links,
            "note": "Die Links folgen dem Bauteilbedarf. Keine Lignumdata-Produkte importiert; zugesagte API technisch noch nicht eingerichtet.",
            "needed_relationships": ["Bauteil → Schichten und Leistungsnachweise", "Schicht → identifizierter Herstellerartikel", "Artikel → SIA-Kennwerte und passende KBOB-/EPD-Referenz", "Artikel und Anwendung → geprüfte ecobau-RatingID", "Lieferlos → Herkunfts- und Liefernachweis"]}


TRADE_ROUTES = {
    "innentuere": "Holzwerkstoffe / Platten",
    "traeger": "Konstruktionsholz / Schnittholz",
    "fassadenbekleidung": "Hobelwaren / Verkleidung",
    "innenbekleidung": "Hobelwaren / Verkleidung",
    "daemmung": "Holzwerkstoffe / Platten",
}
TRADE_TERMS = {
    "innentuere": r"türrohling|türblatt|türenrohling",
    "traeger": r"brettschichtholz|konstruktionsvollholz|\bbsh\b|\bkvh\b|duobalken|triobalken",
    "fassadenbekleidung": r"fassaden|fassadenprofil|rhombus|stülpschalung",
    "innenbekleidung": r"täfer|innenverkleidung|innentäfer|profilbrett",
    "daemmung": r"holzfaser.*dämm|steico|pavatex|gutex|lignatherm",
}


def base_plan(need, products):
    spec = COMPONENTS[need["component"]]
    quantity = need["quantity"]
    measures = [{"label": "Bauteil", "value": spec["label"]}, {"label": "Projektkanton", "value": need["canton"]},
                {"label": "Menge", "value": f"{quantity:g} {spec['unit']}"}, {"label": "Herkunftsziel", "value": ORIGINS[need["origin_goal"]]}]
    for key, field in spec["fields"].items():
        value = need.get(key)
        measures.append({"label": field["label"], "value": "Noch offen" if value is None or value == "offen" else f"{value:g} {field['unit']}" if isinstance(value, (float, int)) else value})
    if need["component"] == "traeger":
        measures.append({"label": "Geometrisches Nettovolumen", "value": f"{quantity * need['length_mm'] * need['width_mm'] * need['height_mm'] / 1e9:.3f} m³; ohne Verschnitt"})
    candidates = []
    for product in products:
        curated = product["id"] in spec["product_ids"]
        trade_match = (product.get("catalogue_source") == "olwo-public"
                       and product["category"] == TRADE_ROUTES[need["component"]]
                       and re.search(TRADE_TERMS[need["component"]], product["name"], re.IGNORECASE))
        if not curated and not trade_match:
            continue
        if need["species"] != "offen" and product["species"] and need["species"] not in product["species"]:
            continue
        if need["component"] == "traeger" and need["timber_type"] != "offen":
            name = " ".join([product["name"], *product.get("applications", [])]).casefold()
            named_type = ("Brettschichtholz" if re.search(r"brettschichtholz|\bbsh\b", name)
                          else "Stabschichtholz" if "stabschichtholz" in name
                          else "Vollholz" if re.search(r"konstruktionsvollholz|\bkvh\b", name) else None)
            if named_type and named_type != need["timber_type"]:
                continue
        candidates.append({"id": product["id"], "name": product["name"], "company": product["company"],
                           "source_url": product["source_url"], "origin": product["origin_note"],
                           "selection_reason": ("Manuell ausgewähltes Quellenbeispiel zum Bauteilbereich" if curated else "Suchkandidat nach Quellkategorie und Wort in der Artikelbezeichnung") + "; keine Prüfung der eingegebenen Maße oder Leistung.",
                           "technical_fit": "unverified", "availability": None,
                           "origin_conflict": need["origin_goal"] in {"swiss", "regional"} and product["origin_country"] not in {None, "Schweiz"}})
    evidence = [
        {"label": "Technische Passung", "status": "offen", "action": "Maße, Funktion und Leistungsnachweise vom konkreten Artikel bestätigen lassen."},
        {"label": "Holzherkunft", "status": "offen", "action": "Holzart und Rohholzland je Lieferposition deklarieren; gewünschte Region bzw. eigenes Holz zusätzlich rückverfolgbar belegen."},
        {"label": "Beschaffbarkeit", "status": "offen", "action": "Menge, Fertigung, Trocknung und Liefertermin mit einem Betrieb klären."},
        {"label": "Ökologische Bewertung", "status": "offen", "action": "RatingID, konkreten Verwendungszweck, Einschränkungen und aktuellen Bewertungsstand am angebotenen Artikel prüfen."},
    ]
    steps = [
        {"title": "1 · Bedarf mit Betrieb abstimmen", "text": "Anforderungen und Termin übergeben. Sortiment, Maße, Leistung und Kapazität schriftlich bestätigen lassen."},
        {"title": "2 · Holzweg festlegen", "text": "Herkunftsziel, Verarbeitung und Transport getrennt klären. Bei eigenem Holz: Einschnitt, Ausbeute, Trocknung, Lagerung und Eigentum vor Auftragserteilung organisieren." if need["origin_goal"] == "own" else "Rohholzherkunft und Verarbeitungsstufen erfragen. Der Standort des Betriebs genügt nicht als Nachweis der Rohholzregion."},
        {"title": "3 · Vergleichbare Offerten verlangen", "text": "Gleiche Bauteilleistung, Menge, Qualitätsanforderung und Bilanzgrenze verwenden. Preise und Transport separat ausweisen lassen."},
        {"title": "4 · Nachweise bis zur Lieferung sichern", "text": "Angebot, Lieferschein und Rechnung mit Lieferposition, Holzart, Herkunft und passendem Label-/Zertifikatsnachweis verbinden."},
    ]
    public = need["procurement"] != "private"
    tender = ["ENTWURF – Bedarfs- und Nachweisspezifikation, fachlich zu vervollständigen.",
              f"Vorhaben: {need['name'] or 'Noch nicht benannt'}", *[f"{row['label']}: {row['value']}" for row in measures],
              f"Gewünschte Holzart: {need['species']}", f"Liefertermin: {need['deadline'] or 'Abzustimmen'}",
              "Angebot: Hersteller, genaue Artikel-/Variantenbezeichnung, Abmessungen und technische Leistungsnachweise angeben. Abweichungen ausdrücklich ausweisen.",
              "Herkunft/Nachweise: Holzart und Rohholzland je Position deklarieren. Nachhaltige Waldbewirtschaftung mit geeignetem Label oder gleichwertigem Nachweis belegen. Angaben auf Offerte, Lieferschein und Rechnung zuordnen.",
              "Umwelt: Gültige ecoProdukte-Bewertung für den Verwendungszweck sowie ihre Einschränkungen angeben, soweit vorhanden. Ökobilanzquelle mit Einheit und Bilanzgrenze getrennt benennen.",
              "Logistik: Produktionsorte, Transport, Verschnitt und bestätigten Liefertermin separat angeben.",
              "Öffentliche/ungeklärte Beschaffung: Herkunftsziel hier als Projektabsicht erfasst. Keine ausschliessende regionale Herkunftsklausel erzeugt. Verfahrenskonforme Kriterien und gleichwertige Nachweise mit der Beschaffungsstelle festlegen." if public else f"Privates Herkunftsziel: {ORIGINS[need['origin_goal']]}{(': ' + need['origin_region']) if need['origin_region'] else ''}. Den konkreten Nachweis vor Beauftragung vereinbaren.",
              f"Fachliche Ausschreibungsreferenz: ecoDevis / NPK {spec['npk']}; einschlägige Position und Allgemeine Anforderungen im Original prüfen."]
    return {"need": need, "component": spec["label"], "unit": spec["unit"], "summary": measures,
            "products": candidates[:8], "product_candidate_count": len(candidates),
            "trade_route": {"category": TRADE_ROUTES[need["component"]],
                            "total": sum(p["category"] == TRADE_ROUTES[need["component"]] for p in products),
                            "note": "Breiteres Ausgangssortiment. Die Quellkategorie allein belegt keine Bauteileignung."},
            "evidence": evidence, "steps": steps, "lignumdata": lignum_links(need["component"]),
            "rating_purposes": spec["rating_purposes"], "business_categories": spec["business_categories"],
            "business_reason": spec["competence"], "tender_draft": "\n\n".join(tender),
            "procurement_sources": [{"title": "Lignum · Ausschreiben mit Schweizer Holz", "url": "https://www.lignum.ch/leistungen/beratung/oeffentliches-beschaffungswesen/"},
                                    {"title": f"ecoDevis · NPK {spec['npk']}", "url": "https://www.ecobau.ch/index.cfm?Nav=60"}],
            "conclusion": "Anlaufstellen und Quellen für den nächsten Beschaffungsschritt. Noch keine technische Freigabe, Lieferzusage oder nachgewiesene regionale Lieferkette."}
