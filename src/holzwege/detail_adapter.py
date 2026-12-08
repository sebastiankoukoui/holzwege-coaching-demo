"""Read-only projection of optional ecobau detail imports.

The list snapshot remains authoritative for the index.  Detail responses are
only exposed when the importer has recorded an explicit ``matched`` result for
the *current* list row.  The module deliberately tolerates databases created
before detail imports existed.
"""

from __future__ import annotations

import json
import sqlite3
from collections import Counter
from typing import Any


DETAIL_TABLES = ("rating_details", "detail_import_runs")
DETAIL_COLUMNS = {
    "id", "detail_import_run_id", "source_rating_import_run_id", "rating_id", "detail_url",
    "source_observed_on", "source_observed_precision", "access_mode",
    "retrieved_at_utc", "http_status", "response_sha256", "parser_version", "parse_status",
    "field_check_json", "fields_json", "registration_number", "expiry_month",
    "methodology_version", "certificate_url", "wood_origin", "wood_species",
}
DETAIL_ORDER = "source_observed_on DESC, retrieved_at_utc IS NOT NULL DESC, retrieved_at_utc DESC, id DESC"


def _has_tables(connection: sqlite3.Connection) -> bool:
    names = {
        row[0]
        for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?)", DETAIL_TABLES
        )
    }
    if "rating_details" not in names:
        return False
    columns = {row[1] for row in connection.execute("PRAGMA table_info(rating_details)")}
    return DETAIL_COLUMNS.issubset(columns)


def _loads(value: Any, default: Any) -> Any:
    if not isinstance(value, str) or not value:
        return default
    try:
        decoded = json.loads(value)
    except (TypeError, ValueError):
        return default
    return decoded if isinstance(decoded, type(default)) else default


def _is_match(row: sqlite3.Row | dict[str, Any] | None) -> bool:
    """Only a successful, explicitly passed list comparison can qualify."""
    if (not row or row["http_status"] != 200
            or str(row["parse_status"] or "").casefold() != "success"):
        return False
    check = _loads(row["field_check_json"], {})
    return check.get("result") == "passed" and not check.get("list_mismatches")


def _restriction(raw_fields: dict[str, Any]) -> Any:
    """Expose a visible restriction when a source label clearly identifies it."""
    for label, value in raw_fields.items():
        normalized = str(label).casefold()
        if "einschränk" in normalized or "beschränk" in normalized:
            return value
    return None


def _safe_detail(row: sqlite3.Row) -> dict[str, Any]:
    """Project a stored detail without exposing local cache paths."""
    raw_fields = _loads(row["fields_json"], {})
    result = {
        "retrieved_at_utc": row["retrieved_at_utc"],
        "source_observed_on": row["source_observed_on"],
        "source_observed_precision": row["source_observed_precision"],
        "access_mode": row["access_mode"],
        "http_status": row["http_status"],
        "source_url": row["detail_url"],
        "response_sha256": row["response_sha256"],
        "parser_version": row["parser_version"],
        "parse_status": row["parse_status"],
        "field_check": _loads(row["field_check_json"], {}),
        "raw_fields": raw_fields,
        "normalized": {
            "registration_number": row["registration_number"],
            "expiry_month": row["expiry_month"],
            "method_version": row["methodology_version"],
            "certificate_url": row["certificate_url"],
            "wood_origin": row["wood_origin"],
            "wood_species": row["wood_species"],
            "restriction": _restriction(raw_fields),
        },
    }
    return result


def _safe_unverified_detail(row: sqlite3.Row) -> dict[str, Any]:
    """Expose observed fields from a current, unverified detail attempt only."""
    return {
        "raw_fields": _loads(row["fields_json"], {}),
        "source_url": row["detail_url"],
        "source_observed_on": row["source_observed_on"],
        "retrieved_at_utc": row["retrieved_at_utc"],
        "access_mode": row["access_mode"],
        "source_observed_precision": row["source_observed_precision"],
        "response_sha256": row["response_sha256"],
        "parser_version": row["parser_version"],
        "field_check": _loads(row["field_check_json"], {}),
    }


def _attempt_projection(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if not row:
        return None
    return {
        "checked_at_utc": row["retrieved_at_utc"],
        "source_observed_on": row["source_observed_on"],
        "source_observed_precision": row["source_observed_precision"],
        "access_mode": row["access_mode"],
        "http_status": row["http_status"],
        "parse_status": row["parse_status"],
        "field_check": _loads(row["field_check_json"], {}),
    }


def _details_for_rating(connection: sqlite3.Connection, rating_id: str, source_import_run_id: int) -> tuple[sqlite3.Row | None, sqlite3.Row | None]:
    """Return latest attempt and latest successful list-matching detail."""
    rows = connection.execute(
        "SELECT id, detail_import_run_id, source_rating_import_run_id, rating_id, detail_url, source_observed_on, "
        "source_observed_precision, access_mode, retrieved_at_utc, "
        "http_status, response_sha256, parser_version, parse_status, field_check_json, fields_json, "
        "registration_number, expiry_month, methodology_version, certificate_url, wood_origin, wood_species "
        "FROM rating_details WHERE rating_id = ? AND source_rating_import_run_id = ? "
        "ORDER BY " + DETAIL_ORDER,
        (rating_id, source_import_run_id),
    ).fetchall()
    latest = rows[0] if rows else None
    matching = next((row for row in rows if _is_match(row)), None)
    return latest, matching


def _summary_from_rows(rows: list[sqlite3.Row]) -> dict[str, Any]:
    latest = rows[0] if rows else None
    matching = next((row for row in rows if _is_match(row)), None)
    latest_attempt = _attempt_projection(latest)
    status = "missing" if latest is None else ("checked" if _is_match(latest) else "issue")
    detail = _safe_detail(matching) if matching else None
    unverified_detail = _safe_unverified_detail(latest) if latest and latest["http_status"] == 200 and str(latest["parse_status"] or "").casefold() == "success" and not _is_match(latest) else None
    if detail and latest_attempt:
        detail["latest_attempt"] = latest_attempt
    return {
        "detail_status": status,
        "detail_checked_on": latest["retrieved_at_utc"] if latest else None,
        "detail": detail,
        "unverified_detail": unverified_detail,
        "latest_attempt": latest_attempt,
    }


def detail_summary(connection: sqlite3.Connection, rating_id: str, source_import_run_id: int) -> dict[str, Any]:
    """Return index-friendly status plus the newest qualifying detail, if any."""
    if not _has_tables(connection):
        return {"detail_status": "missing", "detail_checked_on": None, "detail": None,
                "unverified_detail": None, "latest_attempt": None}
    latest, matching = _details_for_rating(connection, rating_id, source_import_run_id)
    return _summary_from_rows([row for row in (latest, matching) if row] if latest == matching else
                              [row for row in (latest, matching) if row])


def current_detail_summaries(connection: sqlite3.Connection) -> tuple[dict[tuple[str, int], dict[str, Any]], dict[tuple[str, int], list[sqlite3.Row]]]:
    """Load all details belonging to the current list snapshot in one query."""
    if not _has_tables(connection):
        return {}, {}
    rows = connection.execute(
        "SELECT d.id, d.detail_import_run_id, d.source_rating_import_run_id, d.rating_id, d.detail_url, "
        "d.source_observed_on, d.source_observed_precision, d.access_mode, d.retrieved_at_utc, d.http_status, "
        "d.response_sha256, d.parser_version, d.parse_status, "
        "d.field_check_json, d.fields_json, d.registration_number, d.expiry_month, d.methodology_version, "
        "d.certificate_url, d.wood_origin, d.wood_species "
        "FROM rating_details d JOIN latest_ratings r ON r.rating_id = d.rating_id "
        "AND r.import_run_id = d.source_rating_import_run_id "
        "ORDER BY d.rating_id, d.source_rating_import_run_id, d.source_observed_on DESC, "
        "d.retrieved_at_utc IS NOT NULL DESC, d.retrieved_at_utc DESC, d.id DESC"
    ).fetchall()
    grouped: dict[tuple[str, int], list[sqlite3.Row]] = {}
    for row in rows:
        grouped.setdefault((row["rating_id"], row["source_rating_import_run_id"]), []).append(row)
    return ({key: _summary_from_rows(value) for key, value in grouped.items()}, grouped)


def _fields_count(rows: list[sqlite3.Row]) -> dict[str, int]:
    counts: Counter[str] = Counter()
    for row in rows:
        if not _is_match(row):
            continue
        for key, value in _loads(row["fields_json"], {}).items():
            if value not in (None, "", [], {}):
                counts[str(key)] += 1
    return dict(sorted(counts.items()))


def _normalized_count(rows: list[sqlite3.Row]) -> dict[str, int]:
    columns = ("registration_number", "expiry_month", "methodology_version", "certificate_url", "wood_origin", "wood_species")
    return {column: sum(1 for row in rows if row[column] not in (None, "")) for column in columns}


def detail_coverage(connection: sqlite3.Connection) -> dict[str, Any]:
    """Coverage for the current ``latest_ratings`` snapshot only."""
    total = connection.execute("SELECT COUNT(*) FROM latest_ratings").fetchone()[0]
    empty = {
        "total_ratings": total, "attempted": 0, "parsed": 0, "matched": 0, "ever_matched": 0,
        "missing": total, "errors": 0, "last_checked": None, "scopes": [],
        "fields_count": {"raw_fields_present": {}, "normalized_present": {}},
    }
    if not _has_tables(connection):
        return empty

    ratings = connection.execute("SELECT rating_id, import_run_id FROM latest_ratings").fetchall()
    summaries_by_key, grouped = current_detail_summaries(connection)
    summaries = [summaries_by_key.get((row["rating_id"], row["import_run_id"]),
                                      {"detail_status": "missing", "detail_checked_on": None, "latest_attempt": None})
                 for row in ratings]
    attempted = [item for item in summaries if item["latest_attempt"]]
    latest_rows = [rows[0] for rows in grouped.values()]
    current_matches = [row for row in latest_rows if _is_match(row)]
    ever_matches = [next((row for row in rows if _is_match(row)), None) for rows in grouped.values()]
    ever_matches = [row for row in ever_matches if row]
    scopes_by_id = {}
    if _has_table(connection, "detail_import_runs"):
        scopes_by_id = {row["id"]: row["scope"] for row in connection.execute("SELECT id, scope FROM detail_import_runs")}
    scope_counter: dict[str, Counter[str]] = {}
    for row in latest_rows:
        scope = scopes_by_id.get(row["detail_import_run_id"])
        if scope:
            counts = scope_counter.setdefault(scope, Counter())
            counts["attempted"] += 1
            counts["matched" if _is_match(row) else "errors"] += 1
    scopes = [{"scope": scope, **dict(counts)} for scope, counts in sorted(scope_counter.items())]
    return {
        "total_ratings": total,
        "attempted": len(attempted),
        "parsed": sum(1 for item in attempted if item["latest_attempt"]["http_status"] == 200
                      and item["latest_attempt"]["parse_status"] == "success"),
        "matched": len(current_matches),
        "ever_matched": len(ever_matches),
        "missing": total - len(attempted),
        "errors": sum(1 for item in attempted if item["detail_status"] == "issue"),
        "last_checked": max((item["detail_checked_on"] for item in attempted if item["detail_checked_on"]), default=None),
        "scopes": scopes,
        "fields_count": {
            "raw_fields_present": _fields_count(current_matches),
            "normalized_present": _normalized_count(current_matches),
        },
    }


def _scope_for_detail(connection: sqlite3.Connection, run_id: int | None) -> str | None:
    if run_id is None or not _has_table(connection, "detail_import_runs"):
        return None
    row = connection.execute("SELECT scope FROM detail_import_runs WHERE id = ?", (run_id,)).fetchone()
    return row["scope"] if row else None


def _has_table(connection: sqlite3.Connection, name: str) -> bool:
    return connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (name,)
    ).fetchone() is not None
