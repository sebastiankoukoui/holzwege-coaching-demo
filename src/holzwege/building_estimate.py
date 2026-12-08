"""A transparent early-stage timber quantity and delivery scenario model.

This module deliberately stays on the *building concept* level.  It uses
geometrical model assumptions (not a structural calculation or an empirical
material consumption database) to turn a few building inputs into a range.
Missing or selected ``unknown`` systems remain unmodelled instead of being
silently filled with a typical value.

The optional regional comparison covers final LKW delivery to the site only.
It must not be added to a KBOB material value because such values can already
contain transport processes.
"""

from __future__ import annotations

from math import isfinite
from typing import Any, Mapping, Sequence

from .transport import TRUCK_FACTOR_KG_CO2_EQ_PER_TKM, TRUCK_FACTOR_SOURCE


class BuildingEstimateInputError(ValueError):
    """The concept estimate has incomplete or inconsistent inputs."""


# These values are intentionally published model assumptions, not normative
# consumption rates.  They represent a simple geometrical preliminary range:
# timber-frame values cover studs, rails and a small allowance for bracing;
# CLT values correspond to a selectable preliminary panel thickness range;
# skeleton and hollow-box values need a later grid/cross-section design.
SYSTEM_INTENSITIES_M3_PER_M2: dict[str, dict[str, Any]] = {
    "none": {
        "label": "kein entsprechendes Bauteil",
        "components": {"walls", "floors", "roof"},
        "minimum": 0.0,
        "maximum": 0.0,
        "assumption": "Für diesen Bauteiltyp wird im Vorentwurf kein Bauteil angenommen.",
    },
    "timber_frame": {
        "label": "Holzrahmenbau",
        "components": {"walls", "roof"},
        "minimum": 0.035,
        "maximum": 0.065,
        "assumption": "Vorentwurf: Ständer/Riegel beziehungsweise Sparren/Pfetten; Querschnitte, Achsabstände, Beplankung und Öffnungen sind noch nicht bemessen.",
    },
    "clt": {
        "label": "Brettsperrholz (CLT/BSP)",
        "components": {"walls", "floors", "roof"},
        "minimum": 0.08,
        "maximum": 0.2,
        "assumption": "Vorentwurf: Massivholzplatten mit 80 bis 200 mm rechnerischer Holzdicke; Öffnungen, Aufbauten und Statik fehlen.",
    },
    "skeleton": {
        "label": "Holzskelettbau",
        "components": {"walls", "floors", "roof"},
        "minimum": 0.02,
        "maximum": 0.08,
        "assumption": "Vorentwurf: Primärtragwerk ohne verbindlichen Raster, Querschnitt oder Aussteifungskonzept. Die Spanne ist besonders breit.",
    },
    "hollow_box": {
        "label": "Hohlkastendecke",
        "components": {"floors", "roof"},
        "minimum": 0.06,
        "maximum": 0.14,
        "assumption": "Vorentwurf: Holzkastenanteil; Spannweite, Rippen, Beplankung, Füllung und Aufbauten sind offen.",
    },
    "timber_concrete_composite": {
        "label": "Holz-Beton-Verbunddecke",
        "components": {"floors"},
        "minimum": 0.05,
        "maximum": 0.13,
        "assumption": "Nur der angenommene Holzanteil der Verbunddecke. Beton, Verbindungsmittel und Aufbauten gehören nicht zur Holzmenge.",
    },
    "joist_floor": {
        "label": "Balkenlage / Rippendecke",
        "components": {"floors"},
        "minimum": 0.05,
        "maximum": 0.12,
        "assumption": "Vorentwurf: tragende Balken oder Rippen ohne verbindliche Spannweite, Achsabstände, Beplankung oder Schüttung.",
    },
    "concrete": {
        "label": "Massivbau (mineralisch)",
        "components": {"floors", "walls", "roof"},
        "minimum": 0.0,
        "maximum": 0.0,
        "assumption": "Kein Holzvolumen in diesem Teilmodell. Die Umweltwirkung des mineralischen Bauteils wird hier nicht berechnet.",
    },
    "unknown": {
        "label": "noch offen",
        "components": {"walls", "floors", "roof"},
        "minimum": None,
        "maximum": None,
        "assumption": "Ohne gewähltes System wird für diesen Anteil keine Holzmenge angenommen.",
    },
}

BUILDING_TYPE_DEFAULTS: dict[str, dict[str, Any]] = {
    "einfamilienhaus": {"label": "Einfamilienhaus", "default_storeys": 2},
    "mehrfamilienhaus": {"label": "Mehrfamilienhaus", "default_storeys": 3},
    "carport": {"label": "Carport", "default_storeys": 1},
    "scheune": {"label": "Scheune", "default_storeys": 1},
    "other": {"label": "Anderes Vorhaben", "default_storeys": None},
}

MOISTURE_CONTEXTS = {
    "unknown": "Einbauklima noch offen",
    "heated_interior": "beheizter Innenraum",
    "unheated_protected": "unbeheizt, witterungsgeschützt",
    "exposed": "Witterung ausgesetzt",
}

MODEL_STATUS = "Vorentwurf mit transparenten Modellannahmen"
DELIVERY_SCOPE = "Nur Fertigprodukt-LKW-Lieferung zur Baustelle; keine Wald-, Säge-, Leimwerks- oder Rückfahrtetappen."
DEFAULT_DENSITY_KG_M3 = {
    "minimum": 400.0,
    "maximum": 500.0,
    "basis": "offene Modellannahme",
    "assumption": "Breite vorläufige Dichtespanne für eine frühe Mengenstudie. Sie ist keine Holzart-, Feuchte- oder Produktdeklaration und muss vor einer Ökobilanz durch Produktdaten ersetzt werden.",
}
BAFU_HISTORICAL_REFERENCE = {
    "source": "BAFU/BFH, Holzendverbrauch Schweiz, erschienen 2012; Bezugsjahr 2009, S. 31–32",
    "url": "https://www.bafu.admin.ch/dam/de/sd-web/DsJEF1mXaaoA/holzendverbrauchschweiz.pdf",
    "model_gross_floor_area_m2": 192,
    "new_single_family_structural_timber_m3": {"minimum": 27, "maximum": 40},
    "scope": "Historische Tragwerksbandbreite je neuem Einfamilienhaus, aus 232 Neubau- und Umbauprojekten. Andere Bauteilabgrenzung und historische Stichprobe; kein Kalibrierfaktor für das aktuelle Modell.",
}


def _number(value: Any, name: str, *, minimum: float = 0.0, maximum: float | None = None, positive: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise BuildingEstimateInputError(f"{name} muss eine Zahl sein")
    value = float(value)
    if maximum is not None and value > maximum:
        raise BuildingEstimateInputError(f"{name} darf höchstens {maximum:g} sein")
    if not isfinite(value) or value < minimum or (positive and value == 0):
        qualifier = "positiv" if positive else f"mindestens {minimum:g}"
        raise BuildingEstimateInputError(f"{name} muss endlich und {qualifier} sein")
    return value


def _positive_int(value: Any, name: str, *, allow_zero: bool = False) -> int:
    number = _number(value, name, minimum=0 if allow_zero else 1, positive=not allow_zero)
    if not number.is_integer():
        raise BuildingEstimateInputError(f"{name} muss eine ganze Zahl sein")
    return int(number)


def _round(value: float) -> float:
    return round(value, 3)


def _density(value: Any) -> dict[str, Any]:
    """Normalise an editable density number or density range.

    A range is the safe default when the species, product construction and
    installation moisture are still unknown.  A scalar remains convenient for
    a known, documented density and produces a single mass value as a range
    with equal endpoints.
    """
    if value is None:
        return dict(DEFAULT_DENSITY_KG_M3)
    if isinstance(value, Mapping):
        minimum = _number(value.get("minimum"), "density_kg_m3.minimum", positive=True, maximum=10_000)
        maximum = _number(value.get("maximum"), "density_kg_m3.maximum", positive=True, maximum=10_000)
        if maximum < minimum:
            raise BuildingEstimateInputError("density_kg_m3.maximum muss mindestens density_kg_m3.minimum sein")
        return {
            "minimum": minimum,
            "maximum": maximum,
            "basis": str(value.get("basis") or "Nutzereingabe"),
            "assumption": str(value.get("assumption") or "Dichtebereich durch Nutzerin oder Nutzer gesetzt."),
        }
    density = _number(value, "density_kg_m3", positive=True, maximum=10_000)
    return {
        "minimum": density,
        "maximum": density,
        "basis": "Nutzereingabe",
        "assumption": "Ein einzelner Dichtewert durch Nutzerin oder Nutzer gesetzt.",
    }


def _normalise_systems(value: Any, component: str) -> tuple[list[dict[str, Any]], float]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)) or not value:
        raise BuildingEstimateInputError(f"{component}_systems braucht mindestens eine Systemwahl")

    result: list[dict[str, Any]] = []
    total_share = 0.0
    for index, item in enumerate(value, start=1):
        if not isinstance(item, Mapping):
            raise BuildingEstimateInputError(f"{component}_systems[{index}] muss ein Objekt sein")
        system_id = item.get("system")
        if system_id not in SYSTEM_INTENSITIES_M3_PER_M2:
            raise BuildingEstimateInputError(f"Unbekanntes System in {component}_systems[{index}]")
        profile = SYSTEM_INTENSITIES_M3_PER_M2[system_id]
        if component not in profile["components"]:
            raise BuildingEstimateInputError(f"{profile['label']} ist für {component} nicht vorgesehen")
        share = _number(item.get("share", 1), f"{component}_systems[{index}].share", minimum=0, positive=True)
        total_share += share
        result.append({"system": system_id, "share": share, **profile})

    if total_share > 1 + 1e-9:
        raise BuildingEstimateInputError(f"Anteile von {component}_systems dürfen zusammen höchstens 1 ergeben")
    return result, total_share


def _component_estimate(
    component: str,
    basis_area_m2: float,
    systems: list[dict[str, Any]],
    selected_share: float,
) -> dict[str, Any]:
    entries: list[dict[str, Any]] = []
    volume_min = 0.0
    volume_max = 0.0
    unknown_share = max(0.0, 1.0 - selected_share)
    for item in systems:
        area_m2 = basis_area_m2 * item["share"]
        if item["minimum"] is None:
            unknown_share += item["share"]
            entries.append({
                "system": item["system"], "label": item["label"], "share": _round(item["share"]),
                "area_m2": _round(area_m2), "volume_m3": None, "assumption": item["assumption"],
            })
            continue
        minimum = area_m2 * item["minimum"]
        maximum = area_m2 * item["maximum"]
        volume_min += minimum
        volume_max += maximum
        entries.append({
            "system": item["system"], "label": item["label"], "share": _round(item["share"]),
            "area_m2": _round(area_m2),
            "intensity_m3_per_m2": {"minimum": item["minimum"], "maximum": item["maximum"]},
            "volume_m3": {"minimum": _round(minimum), "maximum": _round(maximum)},
            "assumption": item["assumption"],
        })
    return {
        "component": component,
        "basis_area_m2": _round(basis_area_m2),
        "systems": entries,
        "modelled_share": _round(max(0.0, selected_share - sum(item["share"] for item in systems if item["minimum"] is None))),
        "unmodelled_share": _round(min(1.0, unknown_share)),
        "volume_m3": {"minimum": _round(volume_min), "maximum": _round(volume_max)},
    }


def _transport_scenario(mass_kg: dict[str, float], raw: Any) -> dict[str, Any] | None:
    if raw is None:
        return None
    if not isinstance(raw, Mapping):
        raise BuildingEstimateInputError("transport muss ein Objekt sein")
    local = _number(raw.get("regional_delivery_km"), "transport.regional_delivery_km", minimum=0, maximum=5000)
    comparison = _number(raw.get("comparison_delivery_km"), "transport.comparison_delivery_km", minimum=0, maximum=5000)

    def emissions(distance: float) -> dict[str, float]:
        return {
            "distance_km": _round(distance),
            "kg_co2_eq": {
                "minimum": _round(mass_kg["minimum"] / 1000 * distance * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM),
                "maximum": _round(mass_kg["maximum"] / 1000 * distance * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM),
            },
        }

    difference_km = comparison - local
    return {
        "status": "hypothetisches Lieferszenario",
        "scope": DELIVERY_SCOPE,
        "factor": {"value": TRUCK_FACTOR_KG_CO2_EQ_PER_TKM, **TRUCK_FACTOR_SOURCE},
        "regional_delivery": emissions(local),
        "comparison_delivery": emissions(comparison),
        "comparison_minus_regional_kg_co2_eq": {
            "minimum": _round(min(mass_kg.values()) / 1000 * difference_km * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM)
            if difference_km >= 0 else _round(max(mass_kg.values()) / 1000 * difference_km * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM),
            "maximum": _round(max(mass_kg.values()) / 1000 * difference_km * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM)
            if difference_km >= 0 else _round(min(mass_kg.values()) / 1000 * difference_km * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM),
        },
        "interpretation": "Ein positiver Wert bedeutet in diesem Eingabeszenario weniger modellierte LKW-Emissionen bei der regionalen Lieferung. Er ist keine Produkt- oder Gesamtökobilanz.",
    }


def estimate_building(data: Mapping[str, Any]) -> dict[str, Any]:
    """Return a range for early timber demand and an optional delivery contrast.

    Required geometry is intentionally small: ``length_m``, ``width_m``,
    ``storeys`` and ``storey_height_m``.  Systems accept several shares so a
    mixed scheme can be represented.  Shares that are not selected and
    ``unknown`` shares stay visible as gaps in the result.
    """
    if not isinstance(data, Mapping):
        raise BuildingEstimateInputError("Vorhaben muss ein Objekt sein")
    building_type = data.get("building_type", "other")
    if building_type not in BUILDING_TYPE_DEFAULTS:
        raise BuildingEstimateInputError("Unbekannter building_type")
    moisture_context = data.get("moisture_context", "unknown")
    if moisture_context not in MOISTURE_CONTEXTS:
        raise BuildingEstimateInputError("Unbekannter moisture_context")
    length_m = _number(data.get("length_m"), "length_m", positive=True, maximum=500)
    width_m = _number(data.get("width_m"), "width_m", positive=True, maximum=500)
    storeys = _positive_int(data.get("storeys"), "storeys")
    if storeys > 30:
        raise BuildingEstimateInputError("storeys darf höchstens 30 sein")
    storey_height_m = _number(data.get("storey_height_m"), "storey_height_m", positive=True, maximum=10)
    opening_ratio = _number(data.get("opening_ratio", 0.2), "opening_ratio", minimum=0)
    if opening_ratio >= 1:
        raise BuildingEstimateInputError("opening_ratio muss kleiner als 1 sein")
    floor_deck_count = _positive_int(data.get("floor_deck_count", max(storeys - 1, 0)), "floor_deck_count", allow_zero=True)
    if floor_deck_count > storeys:
        raise BuildingEstimateInputError("floor_deck_count darf die Geschosszahl nicht übersteigen")
    density_kg_m3 = _density(data.get("density_kg_m3"))

    wall_systems, wall_share = _normalise_systems(data.get("wall_systems"), "walls")
    floor_systems, floor_share = _normalise_systems(data.get("floor_systems"), "floors")
    roof_systems, roof_share = _normalise_systems(data.get("roof_systems"), "roof")

    footprint_m2 = length_m * width_m
    gross_wall_m2 = 2 * (length_m + width_m) * storeys * storey_height_m
    net_wall_m2 = gross_wall_m2 * (1 - opening_ratio)
    floor_area_m2 = footprint_m2 * floor_deck_count
    # A real roof slope/overhang is unavailable at this stage.  The footprint
    # is a deliberately visible horizontal projected roof area.
    roof_area_m2 = footprint_m2

    components = [
        _component_estimate("walls", net_wall_m2, wall_systems, wall_share),
        _component_estimate("floors", floor_area_m2, floor_systems, floor_share),
        _component_estimate("roof", roof_area_m2, roof_systems, roof_share),
    ]
    volume_min = sum(component["volume_m3"]["minimum"] for component in components)
    volume_max = sum(component["volume_m3"]["maximum"] for component in components)
    mass_kg = {
        "minimum": _round(volume_min * density_kg_m3["minimum"]),
        "maximum": _round(volume_max * density_kg_m3["maximum"]),
    }
    unmodelled = [component["component"] for component in components
                  if component["unmodelled_share"] > 0 and component["basis_area_m2"] > 0]
    # A zero result for unknown systems would be mistaken for a fully mineral
    # building.  Keep deliberate concrete/none = zero, but make an entirely
    # unmodelled wood quantity unavailable instead of claiming zero impact.
    unavailable = bool(unmodelled and volume_max == 0)
    transport = None if unavailable else _transport_scenario(mass_kg, data.get("transport"))
    if transport is not None:
        distance_difference = (transport["comparison_delivery"]["distance_km"] -
                               transport["regional_delivery"]["distance_km"])
        transport["by_component"] = []
        for component in components:
            volume = component["volume_m3"]
            endpoints = [volume["minimum"] * density_kg_m3["minimum"] / 1000 * distance_difference * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM,
                         volume["maximum"] * density_kg_m3["maximum"] / 1000 * distance_difference * TRUCK_FACTOR_KG_CO2_EQ_PER_TKM]
            transport["by_component"].append({
                "component": component["component"],
                "comparison_minus_regional_kg_co2_eq": {
                    "minimum": _round(min(endpoints)), "maximum": _round(max(endpoints)),
                },
            })

    gross_floor_area_m2 = footprint_m2 * storeys
    historical_reference = {
        "status": "context_only" if building_type == "einfamilienhaus" and 150 <= gross_floor_area_m2 <= 235 and volume_max > 0 else "not_comparable",
        **BAFU_HISTORICAL_REFERENCE,
    }

    return {
        "status": ("Holzbedarf nicht abschätzbar" if unavailable else
                   MODEL_STATUS if not unmodelled else "Vorentwurf mit offenen Systemanteilen"),
        "estimate_completeness": "unavailable" if unavailable else "partial" if unmodelled else "complete",
        "building_type": {"id": building_type, **BUILDING_TYPE_DEFAULTS[building_type]},
        "moisture_context": {"id": moisture_context, "label": MOISTURE_CONTEXTS[moisture_context]},
        "geometry": {
            "length_m": _round(length_m), "width_m": _round(width_m), "storeys": storeys,
            "storey_height_m": _round(storey_height_m), "opening_ratio": _round(opening_ratio),
            "floor_deck_count": floor_deck_count, "footprint_m2": _round(footprint_m2),
            "gross_wall_m2": _round(gross_wall_m2), "net_wall_m2": _round(net_wall_m2),
            "floor_area_m2": _round(floor_area_m2), "roof_projected_area_m2": _round(roof_area_m2),
        },
        "historical_reference": historical_reference,
        "components": components,
        "total": {
            "wood_volume_m3": None if unavailable else {"minimum": _round(volume_min), "maximum": _round(volume_max)},
            "density_kg_m3": density_kg_m3,
            "mass_kg": None if unavailable else mass_kg,
        },
        "transport": transport,
        "assumptions": [
            "Das Ergebnis ist eine frühe Mengenbandbreite aus Gebäudeflächen und offen dargestellten Geometrieannahmen. Es ersetzt weder Bemessung noch Ausmass.",
            "Die Dichte ist eine Nutzerannahme für die Masse. Holzart, Holzfeuchte, Produktaufbau, Klebstoffe und Beschichtungen können die reale Masse verändern.",
            f"Gewählter Einbaukontext: {MOISTURE_CONTEXTS[moisture_context]}. Daraus wird keine Feuchtezahl oder Dichte abgeleitet.",
            "Dachfläche ist die horizontale Projektion ohne Neigung und Dachvorsprung. floor_deck_count zählt nur die tatsächlich als Holz betrachteten Deckenscheiben.",
            "Unbekannte oder nicht zugeteilte Systemanteile werden nicht geschätzt und machen die Bandbreite unvollständig.",
            "KBOB-Materialreferenzen sind nicht Teil dieser Rechnung. Eine separate Lieferstrecke darf nicht pauschal zu einem Materialwert addiert werden.",
        ],
        "open_items": (["Systemanteile offen: " + ", ".join(unmodelled)] if unmodelled else []) + [
            "Tragwerk, Öffnungen, Spannweiten, Querschnitte, Verschnitt, Verbindungsmittel, Aufbauten und genaue Produktdaten prüfen.",
            "Für einen regionalen Nachweis: konkrete Lieferkette, Werk, Rohholzherkunft, Transportmittel und Distanz je Etappe belegen.",
        ],
    }
