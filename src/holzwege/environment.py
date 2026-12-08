"""Enger, quellengebundener Umweltvergleich für die Holzwege-Planungsansicht.

Dieses Modul bewertet ausschliesslich Treibhausgasemissionen einer bereits
definierten funktionellen Einheit. Es ergänzt weder einen Herkunftsbonus noch
eine Transportannahme. Zahlen sind die primäre Anzeige; zwei veröffentlichte
Zielwerte ergänzen drei Textbereiche. Das interne Kompatibilitätsfeld ``symbols``
aus klimastufen wird in Holzwege nicht als Symbolrating dargestellt.
"""

from __future__ import annotations

import json
from math import isfinite
from pathlib import Path
from typing import Any, Mapping

from klimastufen import NOT_ASSESSABLE, rate_climate


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DEMO = ROOT / "daten" / "planung" / "umweltvergleich.json"


def _not_assessable(reason: str) -> dict[str, Any]:
    return {"status": NOT_ASSESSABLE, "symbols": None, "reason": reason}


def _text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def load_environment_demo(path: Path = DEFAULT_DEMO) -> dict[str, Any]:
    """Lade den kleinen, versionsgebundenen Demonstrationsdatenstand."""
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def _transport_result(record: Mapping[str, Any]) -> dict[str, Any]:
    """Gib Transport transparent aus, ohne ihn aus Herkunft abzuleiten."""
    transport = record.get("transport")
    if transport is None:
        return {
            "included": False,
            "status": "offen",
            "reason": "Transport zur Baustelle ist nicht Teil dieses Vergleichs.",
        }
    if not isinstance(transport, Mapping):
        return {
            "included": False,
            "status": "ungültig",
            "reason": "Transportangabe ist nicht strukturiert.",
        }
    included = transport.get("included")
    if included is not True and included is not False:
        return {
            "included": False,
            "status": "ungültig",
            "reason": "Transportangabe braucht das boolesche Feld included.",
        }
    if not included:
        return {
            "included": False,
            "status": "offen",
            "reason": transport.get("reason") if _text(transport.get("reason")) else
            "Transport zur Baustelle ist nicht Teil dieses Vergleichs.",
        }
    required = ("scenario_id", "mode", "distance_km", "factor_source_url", "factor_source_version")
    if any(not _text(transport.get(key)) for key in ("scenario_id", "mode", "factor_source_url", "factor_source_version")):
        return {
            "included": True,
            "status": "ungültig",
            "reason": "Für ein Transportszenario fehlen Szenario, Verkehrsmittel oder Faktorquelle.",
        }
    distance = transport.get("distance_km")
    if not isinstance(distance, (int, float)) or isinstance(distance, bool) or distance < 0:
        return {
            "included": True,
            "status": "ungültig",
            "reason": "Die Transportdistanz fehlt oder ist ungültig.",
        }
    return {
        "included": True,
        "status": "enthalten",
        "scenario_id": transport["scenario_id"],
        "mode": transport["mode"],
        "distance_km": distance,
        "factor_source_url": transport["factor_source_url"],
        "factor_source_version": transport["factor_source_version"],
        "reason": "Transport ist nur bewertbar, wenn Wert und Zielwert dieselbe Bilanzgrenze haben.",
    }


def evaluate_environment_record(record: Mapping[str, Any], benchmark: Mapping[str, Any]) -> dict[str, Any]:
    """Bewerte einen Datensatz und liefere eine API-taugliche, klare Aussage.

    ``record`` und ``benchmark`` verwenden die Eingabefelder von
    :func:`klimastufen.rate_climate`. Bei einem dokumentierten
    Transportszenario muss die Bilanzgrenze des Datensatzes bereits den
    Transport enthalten; dieses Modul addiert keinen Faktor nachträglich.
    """
    if not isinstance(record, Mapping) or not isinstance(benchmark, Mapping):
        return _not_assessable("Datensatz oder Vergleichsbasis ist nicht strukturiert")

    transport = _transport_result(record)
    if transport["status"] == "ungültig":
        result = _not_assessable(transport["reason"])
    else:
        result = rate_climate(record, benchmark)

    return {
        "record_id": record.get("record_id"),
        "label": record.get("name"),
        **result,
        "target_band_index": result.get("symbols"),
        "article_rating": False,
        "comparison": {
            "indicator": benchmark.get("indicator_id"),
            "boundary": benchmark.get("boundary_id"),
            "use_case_id": benchmark.get("use_case_id"),
            "benchmark_source_url": benchmark.get("source_url"),
            "benchmark_source_version": benchmark.get("source_version"),
        },
        "transport": transport,
        "origin": {
            "status": "nicht Teil der Klimastufe",
            "reason": "Regionale Herkunft reduziert die Klimawirkung nicht automatisch.",
        },
    }


def evaluate_environment_comparison(data: Mapping[str, Any]) -> dict[str, Any]:
    """Bewerte alle Records eines kleinen, expliziten Vergleichsdatensatzes."""
    if not isinstance(data, Mapping):
        return _not_assessable("Vergleichsdaten sind nicht strukturiert")
    comparison = data.get("comparison")
    benchmark = data.get("benchmark")
    records = data.get("records")
    if not isinstance(comparison, Mapping) or not isinstance(benchmark, Mapping) or not isinstance(records, list):
        return _not_assessable("Vergleichsdaten benötigen comparison, benchmark und records")
    if not _text(comparison.get("functional_unit")):
        return _not_assessable("Funktionelle Vergleichseinheit fehlt")

    return {
        "status": "bewertbar",
        "schema_version": data.get("schema_version"),
        "comparison": dict(comparison),
        "benchmark": {
            "low": benchmark.get("low"),
            "medium": benchmark.get("medium"),
            "reference_unit": benchmark.get("reference_unit"),
            "source_url": benchmark.get("source_url"),
            "source_version": benchmark.get("source_version"),
        },
        "results": [evaluate_environment_record(record, benchmark) for record in records],
        "limitations": data.get("limitations", []),
    }


def evaluate_environment_demo(path: Path = DEFAULT_DEMO) -> dict[str, Any]:
    """Lade und berechne die mitgelieferte Methodendemonstration."""
    return evaluate_environment_comparison(load_environment_demo(path))


def _project_input(
    quantity: int,
    width_mm: int,
    height_mm: int,
    fire_requirement: str,
    acoustic_db: float | None,
    project_canton: str | None,
    origin_target: str | None,
) -> dict[str, Any]:
    """Normalisiere die UI-Eingabe, ohne Herkunft als Umweltfaktor zu deuten."""
    return {
        "quantity": quantity,
        "quantity_unit": "Stk",
        "width_mm": width_mm,
        "height_mm": height_mm,
        "fire_requirement": fire_requirement,
        "acoustic_db": acoustic_db,
        "project_canton": project_canton,
        "origin_target": origin_target,
    }


def compare_standard_interior_doors(
    quantity: int,
    width_mm: int = 1000,
    height_mm: int = 2000,
    fire_requirement: str = "none",
    acoustic_db: float | None = None,
    project_canton: str | None = None,
    origin_target: str | None = None,
) -> dict[str, Any]:
    """Vergleiche die drei generischen Normtürvarianten für eine Projektmenge.

    Der Datensatz belegt ausschliesslich die Normtüre 1'000 x 2'000 mm ohne
    Brand- oder Schallschutz-Sonderanforderung. Abweichende Eingaben erhalten
    bewusst keine Ersatzklasse. ``project_canton`` und ``origin_target`` sind
    Beschaffungsangaben: Sie werden angezeigt, ändern aber keinen THG-Wert.
    """
    project = _project_input(
        quantity, width_mm, height_mm, fire_requirement, acoustic_db,
        project_canton, origin_target,
    )

    def unavailable(reason: str) -> dict[str, Any]:
        return {
            **_not_assessable(reason),
            "project": project,
            "results": [],
            "origin": {
                "status": "getrennte Beschaffungsangabe",
                "reason": "Projektkanton und Herkunftsziel verändern die Klimawirkung nicht automatisch.",
            },
        }

    if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity <= 0:
        return unavailable("Die Projektmenge muss eine positive ganze Zahl in Stück sein")
    if not isinstance(width_mm, int) or isinstance(width_mm, bool) or not isinstance(height_mm, int) or isinstance(height_mm, bool):
        return unavailable("Türbreite und -höhe müssen ganze Millimeterwerte sein")
    if width_mm != 1000 or height_mm != 2000:
        return unavailable("Für abweichende Türmasse ist die funktionale Vergleichbarkeit nicht bestätigt")
    if not isinstance(fire_requirement, str) or fire_requirement.strip().casefold() != "none":
        return unavailable("Für eine Brandschutzanforderung ist die Vergleichbarkeit der generischen Türtypen nicht bestätigt")
    if acoustic_db is not None:
        if not isinstance(acoustic_db, (int, float)) or isinstance(acoustic_db, bool) or not isfinite(acoustic_db) or acoustic_db < 0:
            return unavailable("Die Schallschutzanforderung ist ungültig")
        return unavailable("Für eine Schallschutzanforderung ist die Vergleichbarkeit der generischen Türtypen nicht bestätigt")
    if project_canton is not None and not _text(project_canton):
        return unavailable("Der Projektkanton ist leer oder ungültig")
    if origin_target is not None and not _text(origin_target):
        return unavailable("Das Herkunftsziel ist leer oder ungültig")

    comparison = evaluate_environment_demo()
    for result in comparison["results"]:
        if result["status"] == "bewertbar":
            # Die Quellenwerte sind dezimal, JSON soll keine Binärartefakte wie
            # 193.79999999999998 an die Anzeige weitergeben.
            result["kg_co2_eq_for_project"] = round(result["kg_co2_eq_per_reference"] * quantity, 6)
            result["project_quantity_unit"] = "Stk"
    return {
        **comparison,
        "project": project,
        "origin": {
            "status": "getrennte Beschaffungsangabe",
            "reason": "Projektkanton und Herkunftsziel verändern die Klimawirkung nicht automatisch.",
        },
    }
