"""User-defined spatial scope for Holzwege, separate from origin evidence.

The scope says what a user means by *regional*. A business address, a
processing site, a product-origin statement and a raw-wood-origin statement
are evaluated independently. In particular, a business site inside the
scope never proves that its wood came from there.

Radius and optional project-site distances are great-circle (air-line)
distances between stated coordinates. They are not road routes or transport
distances and no canton centroids or coordinates are inferred here.
"""

from __future__ import annotations

from math import asin, cos, isfinite, radians, sin, sqrt
from typing import Any, Mapping


class RegionScopeError(ValueError):
    """A scope or location claim cannot be interpreted without ambiguity."""


SWISS_CANTONS = frozenset(
    "AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH".split()
)

# BFS Grossregionen are statistical, whole-canton definitions. They are
# choices for a user's boundary, not claims about timber catchment areas.
_BFS_SOURCE = "https://dam-api.bfs.admin.ch/hub/api/dam/assets/32227045/master"
_PRESETS: dict[str, dict[str, Any]] = {
    "genferseeregion": {
        "label": "Genferseeregion",
        "canton_codes": ("GE", "VD", "VS"),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus ganzen Kantonen.",
        "definition_kind": "official_statistical_region",
    },
    "espace_mittelland": {
        "label": "Espace Mittelland",
        "canton_codes": ("BE", "FR", "JU", "NE", "SO"),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus ganzen Kantonen.",
        "definition_kind": "official_statistical_region",
    },
    "nordwestschweiz": {
        "label": "Nordwestschweiz",
        "canton_codes": ("AG", "BL", "BS"),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus ganzen Kantonen; Solothurn gehört hier nicht dazu.",
        "definition_kind": "official_statistical_region",
    },
    "zuerich": {
        "label": "Grossregion Zürich",
        "canton_codes": ("ZH",),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus dem Kanton Zürich.",
        "definition_kind": "official_statistical_region",
    },
    "ostschweiz": {
        "label": "Ostschweiz",
        "canton_codes": ("AI", "AR", "GL", "GR", "SG", "SH", "TG"),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus ganzen Kantonen.",
        "definition_kind": "official_statistical_region",
    },
    "zentralschweiz": {
        "label": "Zentralschweiz",
        "canton_codes": ("LU", "NW", "OW", "SZ", "UR", "ZG"),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus ganzen Kantonen.",
        "definition_kind": "official_statistical_region",
    },
    "tessin": {
        "label": "Tessin",
        "canton_codes": ("TI",),
        "definition_source": _BFS_SOURCE,
        "definition_note": "BFS-Grossregion aus dem Kanton Tessin.",
        "definition_kind": "official_statistical_region",
    },
    "innerschweiz": {
        "label": "Innerschweiz (sechs Kantone)",
        "canton_codes": ("LU", "NW", "OW", "SZ", "UR", "ZG"),
        "definition_source": "https://www.bakom.admin.ch/dam/de/sd-web/BsHoqXH93xlu/rtvv-erlaeuterungen-konsolidierte-fassung-stand-1-10-2018.pdf",
        "definition_note": (
            "Hier als sechs ganze Kantone wie bei der Zentralschweiz definiert. "
            "Andere fachliche Gebietsabgrenzungen von Innerschweiz sind möglich."
        ),
        "definition_kind": "named_region_choice",
    },
    "romandie_approx": {
        "label": "Romandie (kantonale Näherung)",
        "canton_codes": ("FR", "GE", "JU", "NE", "VD", "VS"),
        "definition_source": "https://www.swissstats.bfs.admin.ch/data/webviewer/appId/ch.admin.bfs.swissstat/article/issue221517712200-01/package",
        "definition_note": (
            "Kantonale Näherung für die französische Schweiz, keine exakte Sprachgrenze: "
            "der zweisprachige Kanton Bern fehlt ganz, obwohl der Berner Jura französischsprachig ist; "
            "die zweisprachigen Kantone Freiburg und Wallis sind mitsamt ihren deutschsprachigen Gebieten eingeschlossen."
        ),
        "definition_kind": "informal_linguistic_approximation",
    },
}

_SUBJECTS = frozenset({"business_site", "processing_site", "raw_wood_origin", "product_origin"})
_BASES = frozenset({"documented", "user_input", "assumed", "missing"})
_CLAIM_SCOPES = frozenset({"supply_lot", "article", "product_family", "company", "site", "unspecified"})
_COUNTRY_NAMES = {"CH": "Schweiz", "DE": "Deutschland", "AT": "Österreich", "FR": "Frankreich", "IT": "Italien", "LI": "Liechtenstein"}


def _text(value: Any, field: str, *, required: bool = False, maximum: int = 500) -> str:
    if not isinstance(value, str) or len(value) > maximum:
        raise RegionScopeError(f"{field}: Text mit höchstens {maximum} Zeichen erwartet")
    result = value.strip()
    if required and not result:
        raise RegionScopeError(f"{field}: Angabe fehlt")
    return result


def _number(value: Any, field: str, low: float, high: float, *, low_exclusive: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise RegionScopeError(f"{field}: Zahl erwartet")
    number = float(value)
    if not isfinite(number) or number < low or number > high or (low_exclusive and number == low):
        raise RegionScopeError(f"{field}: Zahl im Bereich {low} bis {high} erwartet")
    return number


def _coordinates(value: Mapping[str, Any], prefix: str) -> tuple[float, float] | None:
    lat, lon = value.get("lat"), value.get("lon")
    if lat is None and lon is None:
        return None
    if lat is None or lon is None:
        raise RegionScopeError(f"{prefix}: Breiten- und Längengrad gemeinsam angeben")
    return (_number(lat, f"{prefix}.lat", -90, 90), _number(lon, f"{prefix}.lon", -180, 180))


def _point(value: Any, field: str) -> dict[str, Any]:
    if not isinstance(value, Mapping) or set(value) - {"lat", "lon", "label", "source"}:
        raise RegionScopeError(f"{field}: Standort mit lat, lon, label und source erwartet")
    coordinates = _coordinates(value, field)
    if coordinates is None:
        raise RegionScopeError(f"{field}: Koordinaten fehlen")
    return {
        "lat": coordinates[0],
        "lon": coordinates[1],
        "label": _text(value.get("label", "Gewählter Standort"), f"{field}.label", required=True, maximum=160),
        "source": _text(value.get("source", ""), f"{field}.source", required=True, maximum=1000),
    }


def normalize_site(raw: Mapping[str, Any]) -> dict[str, Any]:
    """Validate a project or scope reference point with coordinate provenance."""
    return _point(raw, "site")


def _project_site(raw: Mapping[str, Any], result: dict[str, Any]) -> None:
    if raw.get("project_site") is not None:
        result["project_site"] = _point(raw["project_site"], "project_site")


def _assert_fields(raw: Mapping[str, Any], allowed: set[str]) -> None:
    unknown = set(raw) - allowed
    if unknown:
        raise RegionScopeError(f"Unbekannte Gebietsangaben: {', '.join(sorted(unknown))}")


def region_presets() -> list[dict[str, Any]]:
    """Return source-stamped whole-canton choices, including flagged approximations."""
    return [
        {"id": ident, **{key: list(value) if key == "canton_codes" else value for key, value in preset.items()}}
        for ident, preset in _PRESETS.items()
    ]


def _preset_scope(preset_id: str, raw: Mapping[str, Any]) -> dict[str, Any]:
    preset = _PRESETS.get(preset_id)
    if preset is None:
        raise RegionScopeError("Unbekannte Regionsvorlage")
    result = {
        "mode": "cantons",
        "canton_codes": list(preset["canton_codes"]),
        "label": preset["label"],
        "preset_id": preset_id,
        "definition_source": preset["definition_source"],
        "definition_note": preset["definition_note"],
        "definition_kind": preset["definition_kind"],
    }
    _project_site(raw, result)
    return result


def normalize_scope(raw: Mapping[str, Any]) -> dict[str, Any]:
    """Validate one user boundary and return a JSON-ready canonical scope.

    A sole reference_site intentionally has no area: membership remains unknown.
    Project-site coordinates may accompany another boundary for an independent
    air-line distance, without changing its membership rule.
    """
    if not isinstance(raw, Mapping):
        raise RegionScopeError("Gebietsdefinition muss ein Objekt sein")
    mode = raw.get("mode")
    if mode == "preset":
        _assert_fields(raw, {"mode", "preset_id", "project_site"})
        preset_id = _text(raw.get("preset_id", ""), "preset_id", required=True, maximum=80)
        return _preset_scope(preset_id, raw)
    if mode == "country":
        _assert_fields(raw, {"mode", "country_code", "label", "project_site"})
        code = _text(raw.get("country_code", ""), "country_code", required=True, maximum=2).upper()
        if len(code) != 2 or not code.isascii() or not code.isalpha():
            raise RegionScopeError("country_code: ISO-Länderkürzel mit zwei Buchstaben erwartet")
        result = {"mode": "country", "country_code": code,
                  "label": _text(raw.get("label", _COUNTRY_NAMES.get(code, code)), "label", required=True, maximum=160)}
        _project_site(raw, result)
        return result
    if mode == "cantons":
        _assert_fields(raw, {"mode", "canton_codes", "label", "project_site", "preset_id",
                             "definition_source", "definition_note", "definition_kind"})
        values = raw.get("canton_codes")
        if not isinstance(values, (list, tuple)) or not values:
            raise RegionScopeError("canton_codes: mindestens einen Kanton wählen")
        if len(values) > 26 or any(not isinstance(code, str) or code.upper() not in SWISS_CANTONS for code in values):
            raise RegionScopeError("canton_codes: unbekannter Schweizer Kanton")
        codes = sorted({code.upper() for code in values})
        preset_id = raw.get("preset_id")
        if preset_id is not None:
            preset_id = _text(preset_id, "preset_id", required=True, maximum=80)
            preset = _PRESETS.get(preset_id)
            if preset is None or codes != sorted(preset["canton_codes"]):
                raise RegionScopeError("Regionsvorlage und Kantonsauswahl widersprechen sich")
            return _preset_scope(preset_id, raw)
        if any(raw.get(field) is not None for field in ("definition_source", "definition_note", "definition_kind")):
            raise RegionScopeError("Eigene Kantonsgruppe darf keine Vorlagenquelle beanspruchen")
        result = {"mode": "cantons", "canton_codes": codes,
                  "label": _text(raw.get("label", ", ".join(codes)), "label", required=True, maximum=160)}
        _project_site(raw, result)
        return result
    if mode == "radius":
        _assert_fields(raw, {"mode", "center", "radius_km", "label", "project_site"})
        center = _point(raw.get("center"), "center")
        radius = _number(raw.get("radius_km"), "radius_km", 0, 20_000, low_exclusive=True)
        result = {"mode": "radius", "center": center, "radius_km": radius,
                  "label": _text(raw.get("label", f"{radius:g} km um {center['label']}"), "label", required=True, maximum=160)}
        _project_site(raw, result)
        return result
    if mode == "reference_site":
        _assert_fields(raw, {"mode", "center", "label"})
        center = _point(raw.get("center"), "center")
        return {"mode": "reference_site", "center": center,
                "label": _text(raw.get("label", center["label"]), "label", required=True, maximum=160)}
    raise RegionScopeError("mode: country, cantons, preset, radius oder reference_site erwartet")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in km; never a road or freight-route estimate."""
    a_lat = _number(lat1, "lat1", -90, 90)
    a_lon = _number(lon1, "lon1", -180, 180)
    b_lat = _number(lat2, "lat2", -90, 90)
    b_lon = _number(lon2, "lon2", -180, 180)
    d_lat = radians(b_lat - a_lat)
    d_lon = radians(b_lon - a_lon)
    arc = sin(d_lat / 2) ** 2 + cos(radians(a_lat)) * cos(radians(b_lat)) * sin(d_lon / 2) ** 2
    return 2 * 6371.0088 * asin(min(1.0, sqrt(arc)))


def _evidence(raw: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise RegionScopeError("Ortsbeleg muss ein Objekt sein")
    _assert_fields(raw, {"subject", "basis", "source", "claim_scope", "country_code", "canton_code", "lat", "lon"})
    subject = raw.get("subject")
    if subject not in _SUBJECTS:
        raise RegionScopeError("subject: Betriebsstandort, Verarbeitungsstandort, Rohholz- oder Produktherkunft erwartet")
    basis = raw.get("basis")
    if basis not in _BASES:
        raise RegionScopeError("basis: documented, user_input, assumed oder missing erwartet")
    claim_scope = raw.get("claim_scope", "unspecified")
    if claim_scope not in _CLAIM_SCOPES:
        raise RegionScopeError("claim_scope: unbekannter Geltungsbereich")
    source = _text(raw.get("source", ""), "source", required=basis != "missing", maximum=1500)
    country = raw.get("country_code")
    if country is not None:
        country = _text(country, "country_code", required=True, maximum=2).upper()
        if len(country) != 2 or not country.isascii() or not country.isalpha():
            raise RegionScopeError("country_code: ISO-Länderkürzel mit zwei Buchstaben erwartet")
    canton = raw.get("canton_code")
    if canton is not None:
        canton = _text(canton, "canton_code", required=True, maximum=2).upper()
        if canton not in SWISS_CANTONS:
            raise RegionScopeError("canton_code: unbekannter Schweizer Kanton")
        if country is not None and country != "CH":
            raise RegionScopeError("Schweizer Kanton und anderes Herkunftsland widersprechen sich")
        country = "CH"  # A stated Swiss canton inherently identifies the country.
    coordinates = _coordinates(raw, "evidence")
    if basis == "missing" and (country is not None or canton is not None or coordinates is not None):
        raise RegionScopeError("basis missing darf keine Ortsangabe enthalten")
    return {"subject": subject, "basis": basis, "source": source, "claim_scope": claim_scope,
            "country_code": country, "canton_code": canton,
            "lat": coordinates[0] if coordinates else None,
            "lon": coordinates[1] if coordinates else None}


def evaluate_scope(
    scope: Mapping[str, Any],
    evidence: Mapping[str, Any],
    *,
    project_site: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Assess one specific site or origin claim against a user boundary.

    ``inside`` means the *stated location* fits the boundary, not that a
    particular delivered timber lot is proven regional. A coarse Swiss origin
    against a canton/radius boundary remains ``unknown``.
    """
    boundary = normalize_scope(scope)
    claim = _evidence(evidence)
    mode = boundary["mode"]
    status = "unknown"
    reason = "Für diesen Beleg fehlt eine auswertbare Ortsangabe."

    if mode == "country":
        if claim["country_code"] is not None:
            status = "inside" if claim["country_code"] == boundary["country_code"] else "outside"
            reason = ("Angegebenes Land liegt im gewählten Gebiet." if status == "inside"
                      else "Angegebenes Land liegt ausserhalb des gewählten Gebiets.")
        elif claim["lat"] is not None:
            reason = "Koordinaten allein belegen ohne Ländergrenze kein Herkunftsland."
    elif mode == "cantons":
        if claim["canton_code"] is not None:
            status = "inside" if claim["canton_code"] in boundary["canton_codes"] else "outside"
            reason = ("Angegebener Kanton liegt im gewählten Gebiet." if status == "inside"
                      else "Angegebener Kanton liegt ausserhalb des gewählten Gebiets.")
        elif claim["country_code"] is not None and claim["country_code"] != "CH":
            status = "outside"
            reason = "Angegebenes Ausland liegt ausserhalb der gewählten Schweizer Kantone."
        elif claim["country_code"] == "CH":
            reason = "Die Angabe Schweiz unterscheidet die gewählten Kantone nicht von den übrigen."
        elif claim["lat"] is not None:
            reason = "Koordinaten werden ohne Kantonsgrenzen nicht einem Kanton zugeordnet."
    elif mode == "radius":
        if claim["lat"] is not None:
            distance = haversine_km(boundary["center"]["lat"], boundary["center"]["lon"], claim["lat"], claim["lon"])
            status = "inside" if distance <= boundary["radius_km"] else "outside"
            reason = ("Angegebener Punkt liegt innerhalb des Luftlinienradius." if status == "inside"
                      else "Angegebener Punkt liegt ausserhalb des Luftlinienradius.")
        else:
            reason = "Für einen Umkreis sind Punktkoordinaten nötig; aus Land oder Kanton wird kein Mittelpunkt geschätzt."
    else:
        reason = "Ein Referenzstandort ohne Grenze definiert noch kein regionales Gebiet."

    # A project site is a separate reference for distance even when the user
    # defined a canton or radius boundary elsewhere. It never changes
    # inside/outside membership. The top-level project site takes precedence.
    point = normalize_site(project_site) if project_site is not None else (
        boundary.get("center") if mode in {"radius", "reference_site"} else boundary.get("project_site")
    )
    distance_km = None
    distance_reference = None
    if point is not None and claim["lat"] is not None:
        distance_km = round(haversine_km(point["lat"], point["lon"], claim["lat"], claim["lon"]), 3)
        distance_reference = (
            "project_site" if project_site is not None else
            "radius_center" if mode == "radius" else
            "reference_site" if mode == "reference_site" else "project_site"
        )

    if status == "inside":
        if claim["subject"] in {"business_site", "processing_site"}:
            reason += " Das belegt weder Rohholzherkunft noch Lieferung."
        elif claim["subject"] == "product_origin":
            reason += " Eine Produktherkunft belegt nicht automatisch die Rohholzherkunft oder das Lieferlos."
        else:
            reason += " Der Geltungsbereich der Herkunftsangabe und das konkrete Lieferlos bleiben separat zu prüfen."
    if claim["basis"] == "assumed":
        reason += " Die Ortsangabe ist nur eine Annahme."

    return {
        "status": status,
        "reason": reason,
        "subject": claim["subject"],
        "basis": claim["basis"],
        "source": claim["source"],
        "claim_scope": claim["claim_scope"],
        "scope_label": boundary["label"],
        "scope_definition_source": boundary.get("definition_source"),
        "scope_definition_note": boundary.get("definition_note"),
        "distance_km": distance_km,
        "distance_method": "air_line" if distance_km is not None else None,
        "distance_reference": distance_reference,
    }
