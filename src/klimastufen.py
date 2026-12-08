"""Reine, bewusst enge Klimastufen-Berechnung für Bauprodukt-Szenarien.

Die Funktion importiert keine Produktdaten und enthält keine eigenen Grenzwerte.
Vergleichbarkeit, Quellen und Zielwerte müssen von der aufrufenden Anwendung
belegt werden. Die Stufe beschreibt nur Treibhausgasemissionen.
"""

from __future__ import annotations

from math import isfinite
from typing import Any, Mapping


PHYSICAL_UNITS = {"kg", "m2", "m3_fest", "Stk"}
NOT_ASSESSABLE = "nicht bewertbar"


def _positive_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value) and value > 0


def _nonnegative_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value) and value >= 0


def _class_for(value: float, low: float, medium: float) -> int:
    if value <= low:
        return 1
    if value <= medium:
        return 2
    return 3


def rate_climate(record: Mapping[str, Any], benchmark: Mapping[str, Any]) -> dict[str, Any]:
    """Ordne 1–3 Klimasymbole zu oder liefere ``nicht bewertbar``.

    ``record.value`` ist kg CO2-eq je ``record.source_unit``.
    ``record.quantity_per_reference`` ist die Menge dieser Einheit je
    ``benchmark.reference_unit``. Beide Werte beziehen sich auf denselben
    Indikator, Bilanzumfang und Verwendungszweck. 1 bedeutet geringere,
    3 höhere Treibhausgasemissionen. Grenzwerte sind einschliesslich.

    Optionale ``record.uncertainty_low/high`` sind eine belegte Spanne in
    der Quelleneinheit. Schneidet sie eine Klassengrenze, wird keine Stufe
    vergeben. Ohne Spanne wird Unsicherheit explizit als unquantifiziert
    ausgewiesen, nicht als null angenommen.
    """

    def unavailable(reason: str) -> dict[str, Any]:
        return {"status": NOT_ASSESSABLE, "symbols": None, "reason": reason}

    required_record = (
        "use_case_id", "indicator_id", "boundary_id", "method_id",
        "source_unit", "quantity_unit", "reference_unit", "source_url", "source_version",
    )
    required_benchmark = (
        "use_case_id", "indicator_id", "boundary_id", "method_id",
        "reference_unit", "source_url", "source_version",
    )
    if any(not isinstance(record.get(key), str) or not record[key].strip() for key in required_record):
        return unavailable("Quellen- oder Vergleichsangabe fehlt")
    if any(not isinstance(benchmark.get(key), str) or not benchmark[key].strip() for key in required_benchmark):
        return unavailable("Zielwertquelle oder Vergleichsangabe fehlt")
    if record["source_unit"] not in PHYSICAL_UNITS:
        return unavailable("keine physische Mengeneinheit")
    if record["quantity_unit"] != record["source_unit"]:
        return unavailable("Umrechnungseinheit stimmt nicht mit Faktor überein")
    if record.get("fits_use_case") is not True:
        return unavailable("funktionale Vergleichbarkeit nicht bestätigt")
    for key in ("use_case_id", "indicator_id", "boundary_id", "method_id", "reference_unit"):
        if record[key] != benchmark[key]:
            return unavailable(f"{key} stimmt nicht überein")

    value = record.get("value")
    quantity = record.get("quantity_per_reference")
    low = benchmark.get("low")
    medium = benchmark.get("medium")
    if not _nonnegative_number(value):
        return unavailable("Umweltwert fehlt oder ist ungültig")
    if not _positive_number(quantity):
        return unavailable("Menge je Vergleichseinheit fehlt oder ist ungültig")
    if not _nonnegative_number(low) or not _positive_number(medium) or low >= medium:
        return unavailable("Zielwerte fehlen oder sind ungültig")

    normalized = value * quantity
    if not isfinite(normalized):
        return unavailable("umgerechneter Umweltwert ist ungültig")

    uncertainty_low = record.get("uncertainty_low")
    uncertainty_high = record.get("uncertainty_high")
    if uncertainty_low is None and uncertainty_high is None:
        uncertainty = "nicht quantifiziert"
    else:
        if (not _nonnegative_number(uncertainty_low)
                or not _nonnegative_number(uncertainty_high)
                or uncertainty_low > value or value > uncertainty_high):
            return unavailable("Unsicherheitsspanne fehlt teilweise oder ist ungültig")
        lower_class = _class_for(uncertainty_low * quantity, low, medium)
        upper_class = _class_for(uncertainty_high * quantity, low, medium)
        if lower_class != upper_class:
            return unavailable("Unsicherheitsspanne überschneidet eine Klassengrenze")
        uncertainty = "quantifiziert; gleiche Stufe für gesamte Spanne"

    return {
        "status": "bewertbar",
        "symbols": _class_for(normalized, low, medium),
        "kg_co2_eq_per_reference": normalized,
        "reference_unit": benchmark["reference_unit"],
        "uncertainty": uncertainty,
        "reason": None,
    }
