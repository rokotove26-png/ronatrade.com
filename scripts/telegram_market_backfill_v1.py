#!/usr/bin/env python3
"""Date-bounded, resumable historical PDF collection using the existing RONA V3 ingest.
No new credentials, storage permissions, data authority or source adapters.
This helper is executed only by the existing authorized main workflow.
"""
from __future__ import annotations

import argparse
from datetime import date, datetime, timezone
import json
import os
from pathlib import Path
import sys
import tempfile
import time

ALLOWED_CHANNELS = {"platts_digits": 12, "Samantahlil": 6}
MAX_PAGES = 20


def parse_range(first: str, last: str, today: date | None = None):
    start, end = date.fromisoformat(first), date.fromisoformat(last)
    today = today or datetime.now(timezone.utc).date()
    if start > end or (end - start).days > 29 or end > today:
        raise ValueError("HISTORY_RANGE_INVALID")
    return start, end


def message_day(timestamp: str) -> date:
    value = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    if value.tzinfo is None:
        raise ValueError("HISTORY_TIMESTAMP_TZ_REQUIRED")
    return value.astimezone(timezone.utc).date()


def scan_chunk(fetch_page, start, end, before, max_docs, max_pages=MAX_PAGES):
    if not 1 <= max_docs <= 12 or not 1 <= max_pages <= MAX_PAGES:
        raise ValueError("HISTORY_LIMIT_INVALID")
    if before is not None and before <= 0:
        raise ValueError("HISTORY_CURSOR_INVALID")
    selected = []
    seen = set()
    cursor = before
    for _ in range(max_pages):
        ids, dates, candidates = fetch_page(cursor)
        ids = sorted(set(ids), reverse=True)
        if not ids:
            return selected, cursor, False, "PREVIEW_EMPTY"
        if cursor is not None and min(ids) >= cursor:
            return selected, cursor, False, "CURSOR_STALLED"
        for item in sorted(candidates, key=lambda x: int(x["message_id"]), reverse=True):
            mid = int(item["message_id"])
            if mid in seen or mid not in ids or (cursor is not None and mid >= cursor):
                continue
            seen.add(mid)
            day = message_day(item["message_timestamp"])
            if not start <= day <= end:
                continue
            selected.append(item)
            if len(selected) == max_docs:
                return selected, mid, False, "DOCUMENT_LIMIT"
        cursor = min(ids)
        if len(dates) == len(ids) and dates and max(dates) < start:
            return selected, cursor, True, "DATE_BOUNDARY_REACHED"
    return selected, cursor, False, "PAGE_LIMIT"


def self_test():
    start, end = parse_range("2026-11-02", "2026-12-01", date(2026, 12, 1))
    records = [
        {"message_id": 12, "message_timestamp": "2026-11-30T12:00:00Z"},
        {"message_id": 11, "message_timestamp": "2026-11-20T12:00:00Z"},
        {"message_id": 10, "message_timestamp": "2026-11-01T12:00:00Z"},
    ]
    def page(cursor):
        rows = [r for r in records if cursor is None or r["message_id"] < cursor]
        return [r["message_id"] for r in rows], [message_day(r["message_timestamp"]) for r in rows], rows
    a, cursor, complete, reason = scan_chunk(page, start, end, None, 1)
    assert [r["message_id"] for r in a] == [12] and cursor == 12 and not complete and reason == "DOCUMENT_LIMIT"
    b, cursor2, _, _ = scan_chunk(page, start, end, cursor, 1)
    assert [r["message_id"] for r in b] == [11] and cursor2 == 11
    c, _, complete, reason = scan_chunk(page, start, end, cursor2, 1)
    assert not c and complete and reason == "DATE_BOUNDARY_REACHED"
    assert scan_chunk(lambda _: ([], [], []), start, end, None, 1)[3] == "PREVIEW_EMPTY"
    assert scan_chunk(lambda _: ([12], [end], []), start, end, 12, 1)[3] == "CURSOR_STALLED"
    try:
        parse_range("2026-11-01", "2026-12-01", date(2026, 12, 1))
    except ValueError:
        pass
    else:
        raise AssertionError("range must be at most 30 calendar days")
    print("HISTORY_CONTRACT_TESTS_PASS")


def run(prod_scripts: str):
    channel = os.environ.get("HISTORY_CHANNEL", "platts_digits").strip()
    if channel not in ALLOWED_CHANNELS:
        raise ValueError("HISTORY_CHANNEL_DENIED")
    start, end = parse_range(os.environ["HISTORY_FROM"], os.environ["HISTORY_TO"])
    raw_before = os.environ.get("HISTORY_BEFORE", "").strip()
    before = int(raw_before) if raw_before else None
    if before is not None and before <= 0:
        raise ValueError("HISTORY_CURSOR_INVALID")
    sys.path.insert(0, str(Path(prod_scripts).resolve()))
    # V3 installs exactly the existing allowlist, OIDC refresh and binary verification.
    import telegram_public_pdf_ingest_v3 as v3
    base, resilient, v2 = v3.base, v3.resilient, v3.v2
    ingest_url = base.required_env("RONA_TELEGRAM_INGEST_URL")
    oidc = base.required_env("RONA_INGEST_OIDC_TOKEN")
    run_key = base.required_env("RONA_TELEGRAM_RUN_KEY")
    counters = base.Counters()
    session = base.requests.Session()

    def read_page(cursor):
        url = f"https://t.me/s/{channel}" if cursor is None else f"https://t.me/s/{channel}?before={cursor}"
        soup = base.BeautifulSoup(base.fetch_html(session, url), "lxml")
        ids, dates, candidates = [], {}, []
        for element in soup.select(".tgme_widget_message[data-post]"):
            mid = base.parse_message_id(element.get("data-post", ""), channel)
            if mid is None or (cursor is not None and mid >= cursor):
                continue
            ids.append(mid)
            timestamp = base.parse_timestamp(element)
            if timestamp:
                dates[mid] = message_day(timestamp)
            parsed = resilient.parse_preview_element(element, channel, url)
            if parsed is None or not parsed.get("is_document"):
                continue
            if not str(parsed.get("file_name") or "").lower().endswith(".pdf"):
                continue
            parsed = v2._strip_post_html_candidate(parsed, channel)
            existing = [str(x) for x in parsed.get("media_urls") or [] if x]
            mirrors = v3._rsshub_urls(channel, mid)
            parsed["media_urls"] = existing + [u for u in mirrors if u not in existing]
            if mirrors and not parsed.get("_binary_provenance"):
                parsed["_binary_provenance"] = v3.RSSHUB_PROVENANCE
            candidates.append(parsed)
        time.sleep(0.2)
        return list(set(ids)), list(dates.values()), candidates

    status, reason, next_before, complete = "FAILED", "HISTORY_FAILED", before, False
    started = False
    try:
        base.post_json(ingest_url, oidc, "run-status", {
            "run_key": run_key, "source": resilient.PUBLIC_RUN_SOURCE,
            "status": "STARTED", "channels": [channel]})
        started = True
        selected, next_before, complete, reason = scan_chunk(
            read_page, start, end, before, ALLOWED_CHANNELS[channel])
        with tempfile.TemporaryDirectory(prefix="rona-history-") as tmp:
            for item in selected:
                counters.scanned_messages += 1
                resilient.process_message(session, Path(tmp), ingest_url, oidc, channel, item, counters)
        if counters.failed_files:
            status = "PARTIAL" if counters.accepted_files else "FAILED"
        elif not selected:
            status = "BLOCKED" if complete or reason in {"PREVIEW_EMPTY", "CURSOR_STALLED"} else "PARTIAL"
        else:
            status = "SUCCESS" if reason not in {"PREVIEW_EMPTY", "CURSOR_STALLED"} else "PARTIAL"
    except Exception as exc:
        # Never output credentials or request URLs with query secrets.
        reason = "HISTORY_" + type(exc).__name__.upper()
        status = "PARTIAL" if counters.accepted_files else "FAILED"
    finally:
        if started:
            base.post_json(ingest_url, oidc, "run-status", {
                "run_key": run_key, "source": resilient.PUBLIC_RUN_SOURCE,
                "status": status, "channels": [channel],
                **counters.__dict__,
                "error_code": None if status == "SUCCESS" else reason})
        session.close()
    # Scan completion is not fact coverage. Verify canonical source/fact dates separately.
    print(json.dumps({"event": "HISTORY_CHUNK_COMPLETE", "channel": channel,
                      "from": str(start), "to": str(end), "next_before": next_before,
                      "scan_complete": complete, "reason": reason, "status": status,
                      **counters.__dict__}, ensure_ascii=False))
    return 0 if status in {"SUCCESS", "PARTIAL"} else 2


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--production-scripts", default="scripts")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        raise SystemExit(run(args.production_scripts))
