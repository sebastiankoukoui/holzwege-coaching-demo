"""Building-section entry point: components, layers and producing companies.

The section is a navigation aid for early design, not a component proof. Layer
sequences are this project's own coarse catalogue; they are neither tested
assemblies nor a compatibility statement. A company inside a radius is a company
with a documented production site nearby, never evidence for the origin of the
wood in a delivery.

Distances are great-circle distances between approximate coordinates, reusing
``region_scope.haversine_km``. They are not road routes and not transport
kilometres.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from functools import lru_cache
from pathlib import Path
from typing import Any

from region_scope import haversine_km

ROOT = Path(__file__).resolve().parents[2]
COMPONENTS = ROOT / "daten/planung/hausschnitt-bauteile-v1.json"
PRODUCERS = ROOT / "daten/planung/hausschnitt-hersteller-stichprobe-2026-09-18.json"
TAXONOMY = ROOT / "daten/planung/holzprodukt-taxonomie-v2.json"
RATINGS_DB = ROOT / "daten/lokal/ecobau/ecoprodukte.sqlite"

# Switzerland including a small border tolerance. A coordinate outside this box
# is a data error, not a foreign site: the sample only holds Swiss production.
SWISS_BOUNDS = {"lat": (45.7, 47.9), "lon": (5.8, 10.6)}

# ecobau lists companies under their own legal name, which is not always the
# name a producer uses publicly. Every assignment here is a deliberate, named
# decision; no fuzzy or substring matching is used, because that would create
# false links between different companies.
ECOBAU_COMPANY_NAMES: dict[str, str] = {
    "Lignatur AG": "Lignatur AG",
    "Bauwerk Parkett AG": "Bauwerk Group Schweiz AG",
}
ECOBAU_REJECTED = [
    {
        "hersteller": "Lindner Suisse GmbH",
        "ecobau_eintrag": "Lindner SE",
        "grund": "Namensähnlichkeit ohne Identität: Lindner SE ist ein anderes Unternehmen. Die Einträge betreffen Systemböden, nicht die Holzwolle aus Wattwil.",
    },
]
ECOBAU_RULE = (
    "Zuordnung ausschliesslich über den vollständigen Firmennamen aus einer hier "
    "hinterlegten Liste. Es gibt keine Artikelzuordnung: Eine Bewertung belegt, dass "
    "das Unternehmen bewertete Produkte führt, nicht dass das im Hausschnitt gesuchte "
    "Produkt bewertet ist."
)


class HausschnittError(ValueError):
    """The section data is inconsistent and must not be displayed."""


def _read(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise HausschnittError(f"Datenbestand fehlt: {path.name}")
    return json.loads(path.read_text(encoding="utf-8"))


def _check_source(url: str, where: str) -> None:
    if not url.startswith("https://"):
        raise HausschnittError(f"Quelle ohne HTTPS bei {where}: {url}")


def _check_site(site: dict[str, Any], where: str, require_status: bool = True) -> None:
    lat, lon = site.get("lat"), site.get("lon")
    if lat is None or lon is None:
        return
    low, high = SWISS_BOUNDS["lat"]
    if not low <= lat <= high:
        raise HausschnittError(f"Breitengrad ausserhalb der Schweiz bei {where}: {lat}")
    low, high = SWISS_BOUNDS["lon"]
    if not low <= lon <= high:
        raise HausschnittError(f"Längengrad ausserhalb der Schweiz bei {where}: {lon}")
    if require_status and not site.get("coordinate_status"):
        raise HausschnittError(f"Koordinate ohne Statusangabe bei {where}")


def _ecobau(company: str) -> dict[str, Any] | None:
    """Return the ecobau summary for one deliberately named company."""
    listed = ECOBAU_COMPANY_NAMES.get(company)
    if not listed or not RATINGS_DB.is_file():
        return None
    with closing(sqlite3.connect(f"file:{RATINGS_DB}?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute(
            "SELECT rating_id, product_name, purpose, rating_code, detail_url, validity_state"
            " FROM ratings WHERE company = ? ORDER BY rating_code, product_name",
            (listed,),
        ).fetchall()
    if not rows:
        return None
    order = {"eco1": 0, "eco2": 1, "ecoBasis": 2}
    codes = sorted({row["rating_code"] for row in rows}, key=lambda code: order.get(code, 9))
    return {
        "firma_ecobau": listed,
        "anzahl": len(rows),
        "bewertungen": codes,
        "beste_bewertung": codes[0],
        "beispiele": [
            {
                "rating_id": row["rating_id"],
                "produkt": row["product_name"],
                "verwendung": row["purpose"],
                "bewertung": row["rating_code"],
                "detail_url": row["detail_url"],
            }
            for row in rows[:3]
        ],
        "pruefstand": sorted({row["validity_state"] for row in rows}),
        "hinweis": "Bonus zu einem ohnehin angezeigten Betrieb. Fehlt die Bewertung, heisst das nicht, dass ein Produkt schlechter ist.",
    }


@lru_cache(maxsize=1)
def _build(stamp: tuple[int, ...]) -> dict[str, Any]:
    components = _read(COMPONENTS)
    producers = _read(PRODUCERS)
    taxonomy = _read(TAXONOMY)

    known_types = {item["id"] for group in taxonomy["groups"] for item in group["types"]}
    groups = {group["id"]: group for group in components["produktgruppen"]}
    if len(groups) != len(components["produktgruppen"]):
        raise HausschnittError("Produktgruppen-IDs sind nicht eindeutig")

    for group in components["produktgruppen"]:
        for type_id in group["typen_v2"]:
            if type_id not in known_types:
                raise HausschnittError(f"Unbekannter Taxonomietyp {type_id} bei {group['id']}")

    for component in components["bauteile"]:
        for layer in component["schichten"]:
            for group_id in layer["produktgruppen"]:
                if group_id not in groups:
                    raise HausschnittError(f"Unbekannte Produktgruppe {group_id} bei {layer['id']}")

    places_block = components["beispielorte"]
    places = places_block["orte"]
    for place in places:
        _check_site(place, f"Beispielort {place['id']}", require_status=False)

    klassierung = producers["klassierung"]
    herkunft_stufen = set(klassierung["herkunft_stufe"]) - {"regel"}
    verarbeitung_stufen = set(klassierung["verarbeitung"]) - {"regel", "hintergrund"}

    records = []
    for record in producers["hersteller"]:
        site = record.get("site") or {}
        _check_site(site, f"Hersteller {record['id']}")
        if record["herkunft_stufe"] not in herkunft_stufen:
            raise HausschnittError(f"Unbekannte Herkunftsstufe bei {record['id']}: {record['herkunft_stufe']}")
        for stufe in record["verarbeitung"]:
            if stufe not in verarbeitung_stufen:
                raise HausschnittError(f"Unbekannte Verarbeitungsstufe bei {record['id']}: {stufe}")
        if not record["verarbeitung_beleg"]:
            raise HausschnittError(f"Verarbeitungsangabe ohne Beleg bei {record['id']}")
        for group_id in record["produktgruppen"]:
            if group_id not in groups:
                raise HausschnittError(f"Unbekannte Produktgruppe {group_id} bei {record['id']}")
        if not record.get("quellen"):
            raise HausschnittError(f"Hersteller ohne Quelle: {record['id']}")
        for source in record["quellen"]:
            _check_source(source["url"], record["id"])
            if not source.get("geprueft_am"):
                raise HausschnittError(f"Quelle ohne Prüfdatum bei {record['id']}")

        distances = {}
        if site.get("lat") is not None and site.get("lon") is not None:
            for place in places:
                distances[place["id"]] = round(
                    haversine_km(place["lat"], place["lon"], site["lat"], site["lon"]), 1
                )

        records.append(
            {
                **record,
                "distanzen_km": distances,
                "im_radius_bewertbar": bool(distances),
                "schweizer_holz_aussage": record["schweizer_holz"]["geltung"] != "keine Aussage",
                "ecobau": _ecobau(record["company"]),
            }
        )

    return {
        "schema_version": "1.0",
        "checked_on": producers["checked_on"],
        "bauteile": components["bauteile"],
        "produktgruppen": components["produktgruppen"],
        "beispielorte": places,
        "beispielorte_hinweis": places_block["hinweis"],
        "hersteller": records,
        "luecken": producers["luecken"],
        "korrekturen": producers.get("korrekturen", []),
        "scope": producers["scope"],
        "klassierung": klassierung,
        "taxonomie_bezug": components["taxonomie_bezug"],
        "ecobau_zuordnung": {
            "regel": ECOBAU_RULE,
            "zugeordnet": sorted(ECOBAU_COMPANY_NAMES),
            "abgelehnte_aehnlichkeit": ECOBAU_REJECTED,
            "datenstand": "Lokaler ecobau-Import, siehe daten/lokal/ecobau/",
        },
        "hinweise": [
            "Die Schichtenfolge ist ein eigener grober Katalog und kein geprüfter Bauteilaufbau. Verträglichkeiten zwischen Schichten sind nicht nachgewiesen.",
            "Distanzen sind Luftlinien zwischen Näherungskoordinaten, keine Transportkilometer und keine Fahrstrecken.",
            "Ein Betrieb im Umkreis belegt weder die Herkunft des Rohholzes noch eine Lieferfähigkeit.",
            "Eine leere Schicht heisst «in dieser Stichprobe nicht gefunden», nicht «gibt es nicht».",
        ],
    }


def load_hausschnitt() -> dict[str, Any]:
    """Return the section model; raises HausschnittError on inconsistent data."""
    stamp = tuple(
        path.stat().st_mtime_ns if path.is_file() else 0
        for path in (COMPONENTS, PRODUCERS, TAXONOMY, RATINGS_DB)
    )
    return _build(stamp)
