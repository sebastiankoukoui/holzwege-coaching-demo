"""Nachvollziehbarer, isolierter Transportvergleich für Holzprodukte.

Es werden ausschliesslich LKW-Transportemissionen zwischen ausdrücklich
angegebenen Knoten berechnet. Das Ergebnis ist keine Produktökobilanz und
wird nicht zu einem KBOB-Materialwert addiert.
"""

from __future__ import annotations

from math import isfinite
from typing import Any, Mapping


TRUCK_FACTOR_KG_CO2_EQ_PER_TKM = 0.142
TRUCK_FACTOR_SOURCE = {
    "name": "KBOB/ecobau Ökobilanzdaten im Baubereich v9.0",
    "dataset": "Lastwagen, Durchschnitt",
    "dataset_id": "62.016",
    "sheet": "Transporte Transports",
    "cell": "V35",
    "unit": "kg CO2-eq/tkm",
    "url": "https://www.kbob.admin.ch/dam/de/sd-web/GUOl1trUNEVH/%C3%96kobilanzdaten_im_Baubereich_V9.0.xlsx",
}


class TransportInputError(ValueError):
    """Ein Routenvergleich besitzt keine vollständig auswertbaren Eingaben."""


def _required_text(value: Any, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise TransportInputError(f"{name} fehlt oder ist leer")
    return value.strip()


def _nonnegative_number(value: Any, name: str, *, positive: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TransportInputError(f"{name} muss eine Zahl sein")
    number = float(value)
    if not isfinite(number) or number < 0 or (positive and number == 0):
        raise TransportInputError(f"{name} muss endlich und {'positiv' if positive else 'nicht negativ'} sein")
    return number


def _basis(leg: Mapping[str, Any], field: str) -> str:
    basis = _required_text(leg.get(f"{field}_basis"), f"{field}_basis")
    if basis not in {"hypothetical", "documented", "statistical_reference"}:
        raise TransportInputError(
            f"{field}_basis muss hypothetical, documented oder statistical_reference sein"
        )
    if basis != "hypothetical":
        _required_text(leg.get(f"{field}_source"), f"{field}_source")
    return basis


def calculate_route(route: Mapping[str, Any]) -> dict[str, Any]:
    """Summiere tkm und THG je tatsächlicher oder hypothetischer Etappe.

    Jede Etappe besitzt ihr eigenes Gewicht, weil beim Sägen, Trocknen und
    Verleimen Material verloren gehen oder hinzukommen kann. Der KBOB-Faktor
    beinhaltet bereits die modellierte Flottenauslastung; Rückfahrten werden
    deshalb nicht pauschal verdoppelt.
    """
    if not isinstance(route, Mapping):
        raise TransportInputError("Route muss ein Objekt sein")
    route_id = _required_text(route.get("route_id"), "route_id")
    legs = route.get("legs")
    if not isinstance(legs, list) or not legs:
        raise TransportInputError(f"Route {route_id} braucht mindestens eine Etappe")

    results: list[dict[str, Any]] = []
    for index, leg in enumerate(legs, start=1):
        if not isinstance(leg, Mapping):
            raise TransportInputError(f"Etappe {index} in {route_id} muss ein Objekt sein")
        stage = _required_text(leg.get("stage"), f"Etappe {index}: stage")
        origin = _required_text(leg.get("from"), f"Etappe {index}: from")
        destination = _required_text(leg.get("to"), f"Etappe {index}: to")
        mass_t = _nonnegative_number(leg.get("mass_t"), f"Etappe {index}: mass_t", positive=True)
        distance_km = _nonnegative_number(leg.get("distance_km"), f"Etappe {index}: distance_km")
        mass_basis = _basis(leg, "mass")
        distance_basis = _basis(leg, "distance")
        tkm = mass_t * distance_km
        results.append({
            "stage": stage,
            "from": origin,
            "to": destination,
            "mass_t": mass_t,
            "distance_km": distance_km,
            "mass_basis": mass_basis,
            "distance_basis": distance_basis,
            "mass_source": leg.get("mass_source") if mass_basis != "hypothetical" else None,
            "distance_source": leg.get("distance_source") if distance_basis != "hypothetical" else None,
            "tkm": round(tkm, 6),
            "kg_co2_eq": round(tkm * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM, 6),
        })

    if any(
        leg["mass_basis"] == "hypothetical" or leg["distance_basis"] == "hypothetical"
        for leg in results
    ):
        status = "hypothetisches Szenario"
    elif any(
        leg["mass_basis"] == "statistical_reference" or leg["distance_basis"] == "statistical_reference"
        for leg in results
    ):
        status = "Szenario mit statistischen Referenzwerten"
    else:
        status = "Szenario mit referenzierten Eingaben"

    return {
        "route_id": route_id,
        "status": status,
        "legs": results,
        "total_tkm": round(sum(leg["tkm"] for leg in results), 6),
        "total_kg_co2_eq": round(sum(leg["kg_co2_eq"] for leg in results), 6),
    }


def compare_transport_routes(data: Mapping[str, Any]) -> dict[str, Any]:
    """Vergleiche zwei Routen für dieselbe deklarierte funktionelle Einheit.

    Die technische Gleichwertigkeit und die Kettenvollständigkeit sind
    fachliche Eingaben, keine durch diese Funktion überprüften Belege.
    """
    if not isinstance(data, Mapping):
        raise TransportInputError("Vergleich muss ein Objekt sein")
    functional_unit = _required_text(data.get("functional_unit"), "functional_unit")
    boundary = _required_text(data.get("boundary"), "boundary")
    regional = calculate_route(data.get("regional"))
    alternative = calculate_route(data.get("alternative"))
    if regional["route_id"] == alternative["route_id"]:
        raise TransportInputError("Die zwei Routen brauchen verschiedene IDs")

    difference = round(alternative["total_kg_co2_eq"] - regional["total_kg_co2_eq"], 6)
    route_statuses = (regional["status"], alternative["status"])
    if any("hypothetisch" in status for status in route_statuses):
        status = "hypothetisches Szenario"
    elif any("statistisch" in status for status in route_statuses):
        status = "Szenario mit statistischen Referenzwerten"
    else:
        status = "Szenario mit referenzierten Eingaben"
    return {
        "status": status,
        "functional_unit": functional_unit,
        "boundary": boundary,
        "factor": {"value": TRUCK_FACTOR_KG_CO2_EQ_PER_TKM, **TRUCK_FACTOR_SOURCE},
        "regional": regional,
        "alternative": alternative,
        "alternative_minus_regional_kg_co2_eq": difference,
        "interpretation": (
            "Positiv bedeutet weniger modellierte LKW-Transportemissionen für die regionale Route; "
            "negativ bedeutet mehr. Keine Aussage zur gesamten Umweltwirkung des Produkts."
        ),
        "limitations": [
            "Gleiche technische Leistung, Menge und vollständige Transportgrenze sind vorausgesetzt, nicht automatisch geprüft.",
            "Nur explizit eingegebene Etappen zählen; fehlende Transporte werden nicht geschätzt.",
            "Referenzierte Eingabequellen werden gespeichert, aber durch die Rechenfunktion nicht unabhängig geprüft.",
            "Statistische Distanzreferenzen belegen keine reale Route oder den heutigen Beschaffungsweg.",
            "KBOB-Materialwerte können bereits Transporte enthalten; dieser Wert wird nicht dazuaddiert.",
        ],
    }
