"""Local research website: typed needs, articles, providers and separate ratings.

Run ``python src/holzwege/server.py --port 8765``. No network calls, credentials,
or arbitrary repository files are exposed by this server.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from http.client import HTTPConnection, HTTPException
import mimetypes
import os
import re
import sqlite3
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from catalog import ROOT, bootstrap
from detail_adapter import current_detail_summaries, detail_coverage, detail_summary
from planning import NeedError, schema as planning_schema, validate_need, base_plan
from businesses import search_businesses, plan_businesses
from environment import compare_standard_interior_doors
from project import taxonomy, validate_project, analyse_project, ProjectError, CANTONS
from region_scope import region_presets
from hausschnitt import load_hausschnitt, HausschnittError
from transport import compare_transport_routes
from holzwege.building_estimate import estimate_building, BuildingEstimateInputError
import producer_catalog
import producer_matching
import math
from product_use import components as building_components, construction_guide


WEB = Path(__file__).resolve().parent / "web"
DB = ROOT / "daten/lokal/ecobau/ecoprodukte.sqlite"
OFFLINE_SNAPSHOT = ROOT / "daten/lokal/ecobau/produktliste_2026-09-16.html"
TRANSPORT_EXAMPLE = ROOT / "daten/planung/transportvergleich_beispiel.json"
POSSIBLE_TRANSPORT_NODES = ROOT / "daten/planung/saegewerke_standorte_pilot.json"
TRANSPORT_DISTANCE_REFERENCES = ROOT / "daten/planung/transportdistanz_referenzen_bafu2014.json"
WORKSPACE_ID = hashlib.sha256(str(ROOT.resolve()).casefold().encode()).hexdigest()[:16]
STATIC_SUFFIXES = {".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".pdf"}
SEARCH_FIELDS = ("company", "product_name", "purpose", "material_variant", "eco_bkp_code")
RATING_FIELDS = ("id", "rating_id", "company", "product_name", "purpose", "material_variant", "eco_bkp_code", "rating_code", "list_class_code", "manufacturer_filter_id", "product_group_id", "detail_url", "verification_level", "validity_state")


def transport_pilot() -> dict:
    """Calculate the fixed fictional routes; keep real site profiles unlinked."""
    example = json.loads(TRANSPORT_EXAMPLE.read_text(encoding="utf-8"))
    sites = json.loads(POSSIBLE_TRANSPORT_NODES.read_text(encoding="utf-8"))
    references = json.loads(TRANSPORT_DISTANCE_REFERENCES.read_text(encoding="utf-8"))
    return {
        "schema_version": example["schema_version"],
        "case_status": example["case_status"],
        "comparison": compare_transport_routes(example),
        "possible_nodes": sites["sites"],
        "possible_nodes_context": {
            "as_of": sites["as_of"],
            "purpose": sites["purpose"],
            "selection": sites["selection"],
            "limitations": sites["limitations"],
            "relation_note": "Werkprofile sind nur mögliche Knoten einer später zu belegenden Kette; keine Verbindung zu den fiktiven Routen oder einem Lieferlos.",
        },
        "distance_references": references["records"],
        "distance_references_context": {key: value for key, value in references.items() if key != "records"},
    }


def _connect(db_path: Path = DB) -> sqlite3.Connection | None:
    if not db_path.is_file():
        return None
    # SQLite's read-only URI prevents request handlers from changing the snapshot.
    connection = sqlite3.connect(db_path.resolve().as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    connection.create_function("py_casefold", 1,
                               lambda value: value.casefold() if isinstance(value, str) else "",
                               deterministic=True)
    return connection


def _latest_run(connection: sqlite3.Connection) -> dict | None:
    row = connection.execute("SELECT * FROM import_runs ORDER BY observed_on DESC, id DESC LIMIT 1").fetchone()
    return dict(row) if row else None


def _external_lists(connection: sqlite3.Connection, import_run_id: int | None) -> list[dict]:
    """Expose only the four documented external-list links, never raw snapshots."""
    if import_run_id is None or not connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'external_lists'"
    ).fetchone():
        return []
    rows = connection.execute(
        "SELECT company, product_name, purpose, target_url FROM external_lists "
        "WHERE import_run_id = ? ORDER BY row_ordinal", (import_run_id,)
    ).fetchall()
    return [dict(row) for row in rows]


def data_status(db_path: Path = DB) -> dict:
    connection = _connect(db_path)
    if connection is None:
        return {
            "service": "holzwege",
            "workspace_id": WORKSPACE_ID,
            "available": False,
            "ratings": 0,
            "observed_on": None,
            "source_url": None,
            "external_lists": [],
            "detail_coverage": {
                "total_ratings": 0, "attempted": 0, "parsed": 0, "matched": 0,
                "ever_matched": 0, "missing": 0, "errors": 0, "last_checked": None, "scopes": [],
                "fields_count": {"raw_fields_present": {}, "normalized_present": {}},
            },
            "message": "Lokaler ecobau-Listenstand fehlt. Im Projektordner `python scripts/ecobau_import.py --snapshot daten/lokal/ecobau/produktliste_2026-09-16.html --observed-on 2026-09-16` ausführen; die Website lädt keine Live-Daten.",
            "limitations": "Keine Aussage über aktuelle Gültigkeit, Artikelgleichheit oder Rechte zur öffentlichen Drittanzeige.",
        }
    try:
        run = _latest_run(connection)
        count = connection.execute("SELECT COUNT(*) FROM latest_ratings").fetchone()[0]
        return {
            "service": "holzwege",
            "workspace_id": WORKSPACE_ID,
            "available": bool(run),
            "ratings": count,
            "observed_on": run["observed_on"] if run else None,
            "imported_at_utc": run["imported_at_utc"] if run else None,
            "source_url": run["source_url"] if run else None,
            "source_sha256": run["source_sha256"] if run else None,
            "external_rows": run["external_row_count"] if run else 0,
            "external_lists": _external_lists(connection, run["id"] if run else None),
            "detail_coverage": detail_coverage(connection),
            "message": "Lokaler, nicht live geprüfter ecobau-Listenstand. Bewertungen sind pro Verwendungszweck getrennte Zeilen.",
            "limitations": "Listenpräsenz am Beobachtungstag; Detailseiten, vorzeitige Archivierung, aktuelle Gültigkeit und Zuordnung zu Lieferantenartikeln sind nicht allgemein geprüft. Rechte für öffentliche Drittanzeige offen.",
        }
    finally:
        connection.close()


def import_offline_snapshot_if_needed() -> None:
    """Import the one known local list snapshot on first start; never fetch data."""
    if DB.is_file() or not OFFLINE_SNAPSHOT.is_file():
        return
    command = [
        sys.executable, str(ROOT / "scripts/ecobau_import.py"),
        "--snapshot", str(OFFLINE_SNAPSHOT),
        "--observed-on", "2026-09-16",
        "--output", str(DB),
    ]
    result = subprocess.run(command, cwd=ROOT, stdin=subprocess.DEVNULL,
                            capture_output=True, text=True, check=False)
    if result.returncode:
        print("Lokaler ecobau-Import fehlgeschlagen; Start ohne Bewertungsdaten.", file=sys.stderr, flush=True)
        print(result.stderr.strip(), file=sys.stderr, flush=True)


def is_own_server(port: int) -> bool:
    """Probe only loopback; never follow another local service's redirect."""
    connection = HTTPConnection("127.0.0.1", port, timeout=0.15)
    try:
        connection.request("GET", "/api/health")
        response = connection.getresponse()
        if response.status != 200:
            return False
        payload = json.loads(response.read(1024))
        return payload.get("service") == "holzwege" and payload.get("workspace_id") == WORKSPACE_ID
    except (OSError, ValueError, UnicodeError, HTTPException):
        return False
    finally:
        connection.close()


def find_running_server(ports=range(8765, 8786)) -> int | None:
    """Find this workspace's server on the launcher's bounded loopback ports."""
    for port in ports:
        if is_own_server(port):
            return port
    return None


def _positive_int(raw: str, *, maximum: int, field: str) -> int:
    if not re.fullmatch(r"[1-9][0-9]*", raw) or int(raw) > maximum:
        raise ValueError(f"Ungültiger Wert für {field}")
    return int(raw)


def _one(query: dict[str, list[str]], name: str, default: str = "", maximum: int = 200) -> str:
    values = query.get(name, [default])
    if len(values) != 1 or len(values[0]) > maximum:
        raise ValueError(f"Ungültiger Parameter {name}")
    return values[0].strip()


def _filters(query: dict[str, list[str]]) -> tuple[str, list[str]]:
    clauses: list[str] = []
    args: list[str] = []
    q = _one(query, "q")
    if q:
        # SQLite NOCASE only folds ASCII. Python casefold handles German umlauts
        # and keeps '%'/'_' literal because instr() has no wildcard syntax.
        clauses.append("(" + " OR ".join(f"instr(py_casefold({field}), ?) > 0" for field in SEARCH_FIELDS) + ")")
        args.extend([q.casefold()] * len(SEARCH_FIELDS))
    for param, column in (("purpose", "purpose"), ("group", "product_group_id"), ("rating", "rating_code")):
        value = _one(query, param)
        if value:
            clauses.append(f"{column} = ?")
            args.append(value)
    detail = _one(query, "detail")
    if detail and detail not in {"checked", "missing", "issue"}:
        raise ValueError("Ungültiger Parameter detail")
    return (" WHERE " + " AND ".join(clauses) if clauses else ""), args


def _facet(connection: sqlite3.Connection, column: str) -> list[dict]:
    if column == "product_group_id":
        rows = connection.execute(
            "SELECT r.product_group_id AS value, "
            "COALESCE(f.filter_label, r.product_group_id) AS label, COUNT(*) AS count "
            "FROM latest_ratings r LEFT JOIN latest_rating_filters f "
            "ON f.filter_name = 'PrdgrpID' AND f.filter_value = r.product_group_id "
            "WHERE r.product_group_id IS NOT NULL AND r.product_group_id <> '' "
            "GROUP BY r.product_group_id, f.filter_label ORDER BY count DESC, label"
        ).fetchall()
        return [dict(row) for row in rows]
    rows = connection.execute(
        f"SELECT {column} AS value, {column} AS label, COUNT(*) AS count FROM latest_ratings "
        f"WHERE {column} IS NOT NULL AND {column} <> '' GROUP BY {column} ORDER BY count DESC, value"
    ).fetchall()
    return [dict(row) for row in rows]


def search_ratings(query: dict[str, list[str]], db_path: Path = DB) -> dict:
    page = _positive_int(_one(query, "page", "1"), maximum=100000, field="page")
    page_size = _positive_int(_one(query, "page_size", "30"), maximum=100, field="page_size")
    where, args = _filters(query)
    detail_filter = _one(query, "detail")
    result = {"items": [], "total": 0, "page": page, "page_size": page_size, "pages": 0,
              "facets": {"purposes": [], "groups": [], "ratings": []}}
    connection = _connect(db_path)
    if connection is None:
        return result
    try:
        rows = connection.execute(
            "SELECT " + ", ".join((*RATING_FIELDS, "import_run_id")) + " FROM latest_ratings" + where +
            " ORDER BY product_name COLLATE NOCASE, purpose COLLATE NOCASE, rating_id",
            args,
        ).fetchall()
        summaries, _ = current_detail_summaries(connection)
        items = []
        for row in rows:
            item = dict(row)
            summary = summaries.get((item["rating_id"], item["import_run_id"]), {
                "detail_status": "missing", "detail_checked_on": None, "unverified_detail": None,
            })
            item.pop("import_run_id")
            item["detail_status"] = summary["detail_status"]
            item["detail_checked_on"] = summary["detail_checked_on"]
            if not detail_filter or item["detail_status"] == detail_filter:
                items.append(item)
        result["total"] = len(items)
        result["pages"] = (result["total"] + page_size - 1) // page_size
        result["items"] = items[(page - 1) * page_size:page * page_size]
        result["facets"] = {
            "purposes": _facet(connection, "purpose"),
            "groups": _facet(connection, "product_group_id"),
            "ratings": _facet(connection, "rating_code"),
        }
        return result
    finally:
        connection.close()


def get_rating(rating_id: str, db_path: Path = DB) -> dict | None:
    if not re.fullmatch(r"[0-9]+", rating_id):
        return None
    connection = _connect(db_path)
    if connection is None:
        return None
    try:
        row = connection.execute(
            "SELECT " + ", ".join((*RATING_FIELDS, "import_run_id")) + " FROM latest_ratings WHERE rating_id = ?", (rating_id,)
        ).fetchone()
        if not row:
            return None
        result = dict(row)
        summary = detail_summary(connection, result["rating_id"], result["import_run_id"])
        result.pop("import_run_id")
        result.update(summary)
        result["source_note"] = "Listenzeile am dokumentierten Beobachtungstag; aktuelle Gültigkeit und Herstellerartikel-Zuordnung nicht live geprüft."
        return result
    finally:
        connection.close()


def handler_factory(web_dir: Path = WEB, db_path: Path = DB, producer_pointer: Path = producer_catalog.POINTER, *, forwarded_host: str = ""):
    web_dir = web_dir.resolve()

    class Handler(BaseHTTPRequestHandler):
        def _send(self, status: int, body: bytes, content_type: str, *, cache: str = "no-store") -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: https:; style-src 'self'; script-src 'self'; connect-src 'self' https://api3.geo.admin.ch; base-uri 'none'; object-src 'none'")
            if content_type=='image/svg+xml':self.send_header('Content-Security-Policy',"sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, status: int, value: object) -> None:
            self._send(status, json.dumps(value, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

        def _allowed_hosts(self) -> set[str]:
            hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
            if forwarded_host:
                hosts.add(forwarded_host)
            return hosts

        def _has_allowed_host(self) -> bool:
            hosts = self.headers.get_all("Host", [])
            return len(hosts) == 1 and hosts[0].lower() in self._allowed_hosts()

        def do_POST(self) -> None:
            if not self._has_allowed_host():
                return self._json(421, {"error": "Fremder Host nicht erlaubt"})
            origin = self.headers.get("Origin")
            origins = {"http://" + host for host in self._allowed_hosts() if host != forwarded_host}
            if forwarded_host:
                origins.add("https://" + forwarded_host)
            if origin and origin not in origins:
                return self._json(403, {"error": "Fremder Ursprung nicht erlaubt"})
            if self.path not in {"/api/plan", "/api/project", "/api/building-estimate"}:
                return self._json(404, {"error": "API-Pfad nicht gefunden"})
            if self.headers.get_content_type() != "application/json":
                return self._json(415, {"error": "JSON erwartet"})
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= (524288 if self.path == '/api/project' else 32768):
                    return self._json(413, {"error": "Ungültige Anfragegrösse"})
                self.connection.settimeout(5)
                value = json.loads(self.rfile.read(size).decode("utf-8"))
                if self.path == '/api/building-estimate':
                    return self._json(200, estimate_building(value))
                if self.path == '/api/project':
                    products = bootstrap()['products']
                    return self._json(200, analyse_project(validate_project(value, products), products, producer_pointer))
                need = validate_need(value)
                plan = base_plan(need, bootstrap()["products"])
                plan["businesses"] = plan_businesses(need["canton"], plan["business_categories"])
                plan["ratings"] = []
                for purpose in plan["rating_purposes"]:
                    found = search_ratings({"purpose": [purpose], "page_size": ["3"]}, db_path)
                    plan["ratings"].append({"purpose": purpose, "total": found["total"], "items": found["items"]})
                if need["component"] == "innentuere":
                    plan["environment"] = compare_standard_interior_doors(need["quantity"], need["width_mm"], need["height_mm"],
                        "none" if need["fire_requirement"] == "keine" else need["fire_requirement"], need["acoustic_db"], need["canton"], need["origin_goal"])
                else:
                    plan["environment"] = {"status": "nicht bewertbar", "results": [], "reason": "Für dieses Bauteil ist hier noch kein gleicher funktionaler Vergleich mit passenden Zielwerten hinterlegt."}
                return self._json(200, plan)
            except ProjectError as error:
                return self._json(400, {'error': str(error)})
            except BuildingEstimateInputError as error:
                return self._json(400, {'error': str(error)})
            except NeedError as error:
                return self._json(400, {"error": str(error), "fields": error.fields})
            except (ValueError, UnicodeError):
                return self._json(400, {"error": "Ungültige JSON-Anfrage"})
            except (OSError, sqlite3.Error):
                return self._json(503, {"error": "Lokaler Datenstand nicht lesbar"})

        def do_GET(self) -> None:
            if not self._has_allowed_host():
                return self._json(421, {"error": "Fremder Host nicht erlaubt"})
            parsed = urlsplit(self.path)
            try:
                if parsed.path == "/api/health":
                    return self._json(200, {"service": "holzwege", "workspace_id": WORKSPACE_ID})
                if parsed.path == '/api/producer-catalog/summary':
                    return self._json(200, producer_catalog.summary(producer_pointer))
                if parsed.path == '/api/producer-map':
                    from product_discovery import map_locations
                    from region_scope import normalize_scope
                    q=parse_qs(parsed.query,keep_blank_values=True)
                    area_text=_one(q,'area',maximum=4000)
                    if len(area_text)>4000:raise ValueError('Gebietsfilter zu lang')
                    area=normalize_scope(json.loads(area_text)) if area_text else None
                    locations=map_locations(producer_matching.products(producer_pointer),area)
                    return self._json(200,dict(locations=locations))
                if parsed.path == '/api/building-parts':
                    return self._json(200, {'components':building_components(), 'construction_guide':construction_guide()})
                if parsed.path in ('/api/producer-catalog/matches','/api/producer-catalog/explore'):
                    q=parse_qs(parsed.query, keep_blank_values=True)
                    spec_id=_one(q,'type_id')
                    specs={t['id'] for g in taxonomy()['groups'] for t in g['types']}
                    if spec_id not in specs and not (parsed.path.endswith('/explore') and not spec_id):raise ValueError('Unbekannte Produktart')
                    dims={k:float(_one(q,k)) for k in producer_matching.LABELS if _one(q,k)}
                    if any(not math.isfinite(v) or not 0<v<=100000 for v in dims.values()):raise ValueError('Ungültige Masse')
                    position=dict(type_id=spec_id,dimensions=dims,species=_one(q,'species'),strength_class=_one(q,'strength_class'),component_id=_one(q,'component_id'),layer_id=_one(q,'layer_id'))
                    query=_one(q,'q');producer=_one(q,'producer')
                    if len(query)>200 or len(producer)>200:raise ValueError('Suchtext zu lang')
                    if not spec_id and any(k!='length_mm' for k in dims):raise ValueError('Für Querschnittsmasse zuerst eine Produktart wählen')
                    contexts_text=_one(q,'contexts',maximum=8000)
                    if len(contexts_text)>8000:raise ValueError('Zu viele Bauteilfilter')
                    search_contexts=json.loads(contexts_text) if contexts_text else None
                    if search_contexts is not None:
                        if not isinstance(search_contexts,list) or len(search_contexts)>80:raise ValueError('Ungültige Bauteilauswahl')
                        for c in search_contexts:
                            if not isinstance(c,dict) or set(c)-{'component_id','layer_id'} or not isinstance(c.get('component_id'),str) or not isinstance(c.get('layer_id',''),str):raise ValueError('Ungültiger Bauteilfilter')
                            producer_matching.context(c['component_id'],c.get('layer_id',''))
                    area_text=_one(q,'area',maximum=4000)
                    if len(area_text)>4000:raise ValueError('Gebietsfilter zu lang')
                    area=json.loads(area_text) if area_text else None
                    if area:
                        from region_scope import normalize_scope
                        area=normalize_scope(area)
                    group=_one(q,'group')
                    upper_text=_one(q,'length_upper')
                    length_upper=float(upper_text) if upper_text else None
                    if length_upper is not None and (not math.isfinite(length_upper) or not 0<length_upper<=100000):raise ValueError('Ungültige obere Länge')
                    names_text=_one(q,'producer_names',maximum=4000)
                    producer_names=json.loads(names_text) if names_text else None
                    if producer_names is not None and (not isinstance(producer_names,list) or len(producer_names)>30 or any(not isinstance(n,str) or len(n)>200 for n in producer_names)):raise ValueError('Ungültige Anbieterwahl')
                    if len(group)>80:raise ValueError('Produktgruppenfilter zu lang')
                    return self._json(200,producer_matching.match(position,producer_pointer,origin=_one(q,'origin','CH'),verified_only=_one(q,'verified')=='1',limit=24,offset=(_positive_int(_one(q,'page','1'),maximum=100000,field='Seite')-1)*24,query=query,producer=producer,group=group,area=area,strict_filters=parsed.path.endswith('/explore'),length_operator=_one(q,'length_operator','gte'),search_contexts=search_contexts,length_upper=length_upper,producer_names=producer_names))
                if parsed.path == '/api/producer-catalog':
                    return self._json(200, producer_catalog.search(parse_qs(parsed.query, keep_blank_values=True), producer_pointer))
                if parsed.path == '/api/producer-catalog/product':
                    item = producer_catalog.detail(_one(parse_qs(parsed.query), 'id'), producer_pointer)
                    return self._json(200, item) if item else self._json(404, {'error':'Produktdatensatz nicht gefunden'})
                if parsed.path.startswith('/api/producer-files/'):
                    resource = producer_catalog.resource(unquote(parsed.path.removeprefix('/api/producer-files/')), producer_pointer)
                    return self._send(200, resource[0].read_bytes(), resource[1]) if resource else self._json(404, {'error':'Registrierte Datei nicht gefunden'})
                if parsed.path == "/api/planning-schema":
                    return self._json(200, planning_schema())
                if parsed.path == '/api/product-taxonomy':
                    return self._json(200, taxonomy())
                if parsed.path == '/api/region-presets':
                    return self._json(200, region_presets())
                if parsed.path == "/api/environment-demo":
                    return self._json(200, compare_standard_interior_doors(1))
                if parsed.path == "/api/hausschnitt":
                    try:
                        return self._json(200, load_hausschnitt())
                    except HausschnittError as error:
                        return self._json(500, {"error": str(error)})
                if parsed.path == "/api/transport-pilot":
                    return self._json(200, transport_pilot())
                if parsed.path == "/api/lignumdata-guide":
                    guide = json.loads((ROOT / "daten/planung/lignumdata-anbindung.json").read_text(encoding="utf-8"))
                    guide['public_navigation']['areas'] = {k: v for k, v in guide['public_navigation']['areas'].items()
                                                            if k in {'bauholz', 'holzwerkstoff', 'bekleidung', 'daemmung'}}
                    guide['scope'] = 'V2: vier Holzproduktbereiche; keine Übernahme der vollständigen Navigation.'
                    return self._json(200, guide)
                if parsed.path == "/api/businesses":
                    query = parse_qs(parsed.query, keep_blank_values=True)
                    canton_list = [code for code in _one(query, "cantons").split(",") if code in CANTONS]
                    return self._json(200, search_businesses(q=_one(query, "q"), canton=_one(query, "canton"),
                        categories=_one(query, "category").split(",") if _one(query, "category") else [], species=_one(query, "species"),
                        cantons=canton_list,
                        page=_positive_int(_one(query, "page", "1"), maximum=100000, field="page"),
                        page_size=_positive_int(_one(query, "page_size", "30"), maximum=100, field="page_size")))
                if parsed.path == "/api/bootstrap":
                    data = bootstrap()
                    data["stats"]["ratings"] = data_status(db_path)["ratings"]
                    return self._json(200, data)
                if parsed.path == "/api/data-status":
                    return self._json(200, data_status(db_path))
                if parsed.path == "/api/ratings":
                    query = parse_qs(parsed.query, keep_blank_values=True)
                    return self._json(200, search_ratings(query, db_path))
                if parsed.path.startswith("/api/ratings/"):
                    item = get_rating(parsed.path.removeprefix("/api/ratings/"), db_path)
                    return self._json(200, item) if item else self._json(404, {"error": "Bewertung nicht gefunden"})
                if parsed.path.startswith("/api/"):
                    return self._json(404, {"error": "API-Pfad nicht gefunden"})
                # Only resources inside the dedicated web directory and explicit
                # static types may be served; no repo-relative or symlink escapes.
                segments = unquote(parsed.path).split("/")
                if any(segment in {".", ".."} or segment.startswith(".") for segment in segments if segment):
                    return self._json(404, {"error": "Datei nicht gefunden"})
                target = (web_dir / ("index.html" if parsed.path == "/" else unquote(parsed.path).lstrip("/"))).resolve()
                if not target.is_relative_to(web_dir) or not target.is_file() or target.suffix.lower() not in STATIC_SUFFIXES:
                    return self._json(404, {"error": "Datei nicht gefunden"})
                mime = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
                self._send(200, target.read_bytes(), mime + ("; charset=utf-8" if mime.startswith("text/") or mime in {"application/javascript", "application/json"} else ""))
            except ValueError as error:
                self._json(400, {"error": str(error)})
            except (OSError, sqlite3.Error) as error:
                self.log_error("Datenzugriff fehlgeschlagen: %s", error)
                self._json(503, {"error": "Lokaler Datenstand nicht lesbar"})

    return Handler


def main() -> None:
    parser = argparse.ArgumentParser(description="Lokaler Holzwege-Forschungsprototyp")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--find-running", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--check-port", type=int, help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.find_running:
        found = find_running_server()
        raise SystemExit(found - 8764 if found is not None else 0)
    if args.check_port is not None:
        raise SystemExit(0 if is_own_server(args.check_port) else 1)
    import_offline_snapshot_if_needed()
    name = os.environ.get("CODESPACE_NAME", "")
    domain = os.environ.get("GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN", "")
    forwarded_host = ""
    if (os.environ.get("CODESPACES") == "true" and domain == "app.github.dev"
            and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name)):
        forwarded_host = f"{name}-{args.port}.{domain}"
    with ThreadingHTTPServer(("127.0.0.1", args.port),
                             handler_factory(forwarded_host=forwarded_host)) as server:
        print(f"Holzwege lokal: http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
