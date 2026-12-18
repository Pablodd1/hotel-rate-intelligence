#!/usr/bin/env python3
"""11:30 PM Overnight Clerk Telnyx Voice AI Runner & 3:00 AM Retry (`scripts/overnight_clerk_caller.py`).

Uses the dedicated HotelRateIntel Telnyx Voice AI Assistant (`HRI_TELNYX_AI_ASSISTANT_ID`)
funded via the shared Telnyx account (`TELNYX_API_KEY`, `TELNYX_FROM_NUMBER`) — strictly
filtered by `assistant_id` so El Jefecito's calls/transcripts are NEVER read or mixed.

Safety & Compliance Rules:
1. Checks `do_not_contact` before every dial.
2. Enforces local overnight window (23:00–04:30 EST/EDT) on `--live` unless `--force-window`.
3. Never uses Task Scheduler StartWhenAvailable (so a daytime wake-up never dials at 10 AM).
4. Logs every HotelRateIntel transcript & extracted software/rate intel to
   `data/overnight_call_transcripts.jsonl` + `call_logs` for fine-tuning and review.
5. `--retry-busy` retries ONLY hotels from the last 8 hours whose 11:30 PM call was busy,
   voicemail, unanswered, or cut short (never re-calling `completed_intel` or `opted_out`).
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from hri import call_assistant as ca  # noqa: E402
from hri import campaign_engine as ce  # noqa: E402
from hri import config as cfgmod  # noqa: E402
from hri import db as dbmod  # noqa: E402
from hri.outreach_engine import _is_opted_out, add_opt_out  # noqa: E402

TRANSCRIPT_LOG = REPO_ROOT / "data" / "overnight_call_transcripts.jsonl"
SOFTWARE_KEYWORDS = (
    "opera", "cloudbeds", "mews", "synxis", "sabre", "travelclick", "ihotelier",
    "siteminder", "little hotelier", "stayntouch", "roomkey", "lighthouse",
    "ota insight", "roompricegenie", "pricepoint", "rategain", "atomize",
    "duetto", "ideas", "triptease", "sojern", "cendyn", "hijiffy", "asksuite", "akia",
)
BUSY_PHRASES = (
    "busy", "with a guest", "checking someone in", "check-in", "call back", "callback",
    "later", "not a good time", "hold on", "ocupado", "con un huésped", "más tarde", "llama luego",
)
OPT_OUT_PHRASES = (
    "do not call", "don't call", "stop calling", "remove us", "take us off", "no llame", "no me llame",
)


def _is_overnight_window() -> bool:
    now_hr = datetime.datetime.now().hour
    now_min = datetime.datetime.now().minute
    hm = now_hr * 60 + now_min
    return hm >= (23 * 60) or hm <= (4 * 60 + 30)


def _telnyx_get(path: str, tkey: str) -> dict:
    req = urllib.request.Request(
        f"https://api.telnyx.com/v2/{path}",
        headers={"Authorization": f"Bearer {tkey}", "Accept": "application/json", "User-Agent": "HotelRateIntel/1.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))


def _classify_transcript(messages: list[dict]) -> dict:
    user_msgs = [str(m.get("text") or m.get("content") or "").strip() for m in messages if m.get("role") == "user"]
    full_user = " ".join(user_msgs).lower()
    full_all = "\n".join(f"{m.get('role', '?')}: {str(m.get('text') or m.get('content') or '').strip()}" for m in messages)

    if any(p in full_user for p in OPT_OUT_PHRASES):
        outcome = "opted_out"
    elif any(p in full_user for p in BUSY_PHRASES) or len(user_msgs) < 2:
        outcome = "busy_or_retry"
    else:
        outcome = "completed_intel"

    occ = None
    m_occ = re.search(r"(\d{1,3})\s*(?:%|percent|por ciento)", full_user)
    if m_occ:
        occ = min(100, max(0, int(m_occ.group(1))))
    rate = None
    m_rate = re.search(r"\$?\s*([1-9]\d{2,3})\b", full_user)
    if m_rate and 60 <= int(m_rate.group(1)) <= 2500:
        rate = float(m_rate.group(1))
    rooms_left = None
    m_rm = re.search(r"(\d{1,3})\s+(?:rooms?|habitaciones?)\s*(?:left|available|open|disponibles?)?", full_user)
    if m_rm:
        rooms_left = int(m_rm.group(1))
    tools = [kw for kw in SOFTWARE_KEYWORDS if kw in full_user]
    return {
        "outcome": outcome,
        "user_turns": len(user_msgs),
        "reported_occupancy_pct": occ,
        "rooms_left": rooms_left,
        "quoted_walkin_rate": rate,
        "mentioned_software": tools,
        "transcript": full_all,
    }


def sync_telnyx_call_outcomes(conn) -> dict:
    """Pull ONLY HotelRateIntel AI Assistant conversations from Telnyx, log transcripts, and update call_logs."""
    tkey = os.environ.get("TELNYX_API_KEY", "").strip()
    hri_ai = os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID", "").strip()
    if not (tkey and hri_ai):
        return {"ok": False, "synced": 0, "reason": "missing_telnyx_env"}

    seen_ids: set[str] = set()
    if TRANSCRIPT_LOG.exists():
        for line in TRANSCRIPT_LOG.read_text(encoding="utf-8").splitlines():
            try:
                seen_ids.add(str(json.loads(line).get("conversation_id") or ""))
            except Exception:
                pass

    try:
        convs = (_telnyx_get("ai/conversations?page[size]=30", tkey).get("data") or [])
    except Exception as e:
        return {"ok": False, "synced": 0, "reason": str(e)[:160]}

    synced = 0
    outcomes_count: dict[str, int] = {}
    TRANSCRIPT_LOG.parent.mkdir(parents=True, exist_ok=True)
    for c in convs:
        meta = c.get("metadata") or {}
        aid = str(c.get("assistant_id") or meta.get("assistant_id") or "")
        if aid != hri_ai:
            continue  # Strictly ignore El Jefecito or any other assistant
        cid = str(c.get("id") or "")
        if not cid or cid in seen_ids:
            continue
        to_num = str(meta.get("to") or meta.get("telnyx_end_user_target") or "")
        call_ctrl = str(meta.get("call_control_id") or "")
        try:
            msgs = (_telnyx_get(f"ai/conversations/{cid}/messages", tkey).get("data") or [])
        except Exception:
            msgs = []
        msgs.sort(key=lambda m: str(m.get("created_at") or ""))
        parsed = _classify_transcript(msgs)
        outcome = parsed["outcome"]
        outcomes_count[outcome] = outcomes_count.get(outcome, 0) + 1

        # Match back to call_logs by call_control_id/recording_url or latest dispatched call to same phone
        log_row = None
        if call_ctrl:
            log_row = conn.execute("SELECT id, hotel_id, phone_dialed FROM call_logs WHERE recording_url=? LIMIT 1", (call_ctrl,)).fetchone()
        if not log_row and to_num:
            e164_to = ca._e164(to_num)
            if e164_to:
                tail = e164_to[-10:]
                log_row = conn.execute(
                    "SELECT id, hotel_id, phone_dialed FROM call_logs WHERE replace(replace(replace(replace(phone_dialed,'(',''),')',''),'-',''),' ','') LIKE ? ORDER BY called_at DESC LIMIT 1",
                    (f"%{tail}",),
                ).fetchone()

        if log_row:
            new_status = outcome
            conn.execute(
                """UPDATE call_logs
                   SET status=?, reported_occupancy_pct=COALESCE(?, reported_occupancy_pct),
                       rooms_left=COALESCE(?, rooms_left), quoted_walkin_rate=COALESCE(?, quoted_walkin_rate),
                       transcript=?
                   WHERE id=?""",
                (new_status, parsed["reported_occupancy_pct"], parsed["rooms_left"], parsed["quoted_walkin_rate"], parsed["transcript"], log_row["id"]),
            )
            if outcome == "opted_out":
                add_opt_out(conn, log_row["phone_dialed"] or to_num, channel="voice", reason="clerk_requested_dnc")
            conn.commit()

        entry = {
            "conversation_id": cid,
            "assistant_id": aid,
            "created_at": c.get("created_at"),
            "to": to_num,
            "call_control_id": call_ctrl,
            "hotel_id": int(log_row["hotel_id"]) if log_row else None,
            **parsed,
        }
        with open(TRANSCRIPT_LOG, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry) + "\n")
        seen_ids.add(cid)
        synced += 1

    return {"ok": True, "synced": synced, "outcomes": outcomes_count}


def select_overnight_targets(conn, limit: int = 5, retry_busy: bool = False) -> list[dict]:
    """Select either fresh prioritized Miami desks (11:30 PM) or busy/unanswered retries (3:00 AM)."""
    now = time.time()
    if retry_busy:
        since = now - 8 * 3600
        rows = conn.execute(
            """
            SELECT cl.hotel_id, h.name, h.area, h.booking_engine, h.software_stack,
                   cl.phone_dialed AS phone, cl.status, COALESCE(p.score, 0) AS score,
                   (SELECT COUNT(*) FROM call_logs c2 WHERE c2.hotel_id=cl.hotel_id AND c2.called_at >= ?) AS recent_attempts
            FROM call_logs cl
            JOIN hotels h ON h.id=cl.hotel_id
            LEFT JOIN prospects p ON p.hotel_id=h.id
            WHERE cl.called_at >= ?
              AND cl.status IN ('busy_or_retry', 'dispatched_live_voice')
              AND NOT EXISTS (
                SELECT 1 FROM call_logs c3
                WHERE c3.hotel_id=cl.hotel_id AND c3.called_at >= ?
                  AND c3.status IN ('completed_intel', 'verified_manual_call', 'opted_out')
              )
            GROUP BY cl.hotel_id
            HAVING recent_attempts < 2
            ORDER BY cl.called_at ASC
            """,
            (since, since, since),
        ).fetchall()
        picked = []
        for r in rows:
            ph = (r["phone"] or "").strip()
            if not ph or _is_opted_out(conn, ph):
                continue
            picked.append({
                "hotel_id": int(r["hotel_id"]),
                "name": r["name"],
                "area": r["area"] or "Miami Beach",
                "phone": ph,
                "booking_engine": r["booking_engine"] or "Unknown",
                "detected_tools": [],
                "score": int(r["score"] or 0),
                "retry": True,
            })
        return picked[: min(max(1, int(limit)), 10)]

    rows = conn.execute(
        """
        SELECT h.id, h.name, h.area, h.booking_engine, h.software_stack,
               p.score, p.tier,
               (SELECT c.value FROM contacts c WHERE c.hotel_id=h.id AND c.kind='phone' ORDER BY c.confidence DESC, c.id ASC LIMIT 1) AS phone,
               (SELECT MAX(cl.called_at) FROM call_logs cl WHERE cl.hotel_id=h.id AND cl.status IN ('dispatched_live_voice','verified_manual_call','completed_intel','busy_or_retry')) AS last_called
        FROM hotels h
        LEFT JOIN prospects p ON p.hotel_id=h.id
        ORDER BY COALESCE(p.score, 0) DESC, h.id ASC
        """
    ).fetchall()
    cooldown_sec = 7 * 24 * 3600
    picked = []
    for r in rows:
        ph = (r["phone"] or "").strip()
        if not ph or _is_opted_out(conn, ph):
            continue
        if r["last_called"] and (now - float(r["last_called"])) < cooldown_sec:
            continue
        stack = {}
        try:
            stack = json.loads(r["software_stack"] or "{}")
        except Exception:
            stack = {}
        high_spend_tools = (stack.get("rate_parity_and_direct") or []) + (stack.get("guest_messaging_crm") or [])
        picked.append({
            "hotel_id": int(r["id"]),
            "name": r["name"],
            "area": r["area"] or "Miami Beach",
            "phone": ph,
            "booking_engine": r["booking_engine"] or "Unknown",
            "detected_tools": high_spend_tools,
            "score": int(r["score"] or 0),
            "retry": False,
        })
    picked.sort(key=lambda x: (0 if x["detected_tools"] else 1, -x["score"], x["hotel_id"]))
    return picked[: min(max(1, int(limit)), 10)]


def test_call_owner(cfg: dict, to_phone: str) -> dict:
    """Dial a single live Telnyx Voice AI audition call to the owner's phone."""
    tn_key = os.environ.get("TELNYX_API_KEY", "").strip()
    tn_from = os.environ.get("TELNYX_FROM_NUMBER", "").strip()
    tn_ai_id = os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID", "").strip()
    tn_texml_id = os.environ.get("HRI_TELNYX_TEXML_APP_ID", "").strip()
    to_e164 = ca._e164(to_phone)
    if not (tn_key and tn_from and tn_ai_id and tn_texml_id and to_e164):
        return {"ok": False, "error": "Missing Telnyx AI Assistant env credentials or invalid phone"}
    req = urllib.request.Request(
        f"https://api.telnyx.com/v2/texml/ai_calls/{tn_texml_id}",
        data=json.dumps({
            "From": ca._e164(tn_from) or tn_from,
            "To": to_e164,
            "AIAssistantId": tn_ai_id,
            "AIAssistantDynamicVariables": {
                "hotel_name": "HotelRateIntel Test Audition",
                "my_occ": "78",
                "my_left": "10",
                "my_bar": "224",
            },
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {tn_key}", "Content-Type": "application/json", "User-Agent": "HotelRateIntel/1.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return {"ok": True, "status": r.status, "response": json.loads(r.read().decode("utf-8"))}


def main():
    ap = argparse.ArgumentParser(description="HotelRateIntel 11:30 PM Overnight Clerk Telnyx Voice AI Runner")
    ap.add_argument("--dry-run", action="store_true", help="Preview targets without dialing")
    ap.add_argument("--live", action="store_true", help="Place live Telnyx AI Voice calls")
    ap.add_argument("--retry-busy", action="store_true", help="3:00 AM retry pass for busy/unanswered 11:30 PM calls")
    ap.add_argument("--force-window", action="store_true", help="Override 23:00-04:30 overnight safety window")
    ap.add_argument("--sync-only", action="store_true", help="Only sync Telnyx transcripts/outcomes into local logs")
    ap.add_argument("--limit", type=int, default=5, help="Max hotels per wave (cap 10)")
    ap.add_argument("--test-to", default="", help="Dial a single audition test call to your own E.164 phone")
    args = ap.parse_args()

    cfg = cfgmod.load()
    if args.test_to:
        print(json.dumps(test_call_owner(cfg, args.test_to), indent=2))
        return

    conn = dbmod.open_db(cfg["database"])
    try:
        sync_res = sync_telnyx_call_outcomes(conn)
        if args.sync_only:
            print(json.dumps({"ok": True, "sync": sync_res}, indent=2))
            return

        targets = select_overnight_targets(conn, limit=args.limit, retry_busy=args.retry_busy)
        if args.dry_run or not args.live:
            print(json.dumps({
                "ok": True,
                "mode": "retry_3am_dry_run" if args.retry_busy else "1130pm_dry_run",
                "in_overnight_window": _is_overnight_window(),
                "telnyx_ai_ready": bool(os.environ.get("TELNYX_API_KEY") and os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID") and os.environ.get("HRI_TELNYX_TEXML_APP_ID")),
                "assistant_id": os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID", ""),
                "from_number_last4": os.environ.get("TELNYX_FROM_NUMBER", "")[-4:],
                "sync": sync_res,
                "ready_count": len(targets),
                "targets": targets,
            }, indent=2))
            return

        if not args.force_window and not _is_overnight_window():
            print(json.dumps({"ok": False, "reason": "outside_overnight_window_2300_0430", "local_time": datetime.datetime.now().isoformat()}, indent=2))
            return

        dispatched = []
        shift_label = "Overnight Retry (3:00 AM)" if args.retry_busy else "Overnight Audit (11:30 PM)"
        for t in targets:
            res = ca.place_or_log_courtesy_call(
                conn,
                cfg,
                {
                    "hotel_id": t["hotel_id"],
                    "phone_dialed": t["phone"],
                    "shift": shift_label,
                    "force_live": True,
                },
            )
            dispatched.append({"hotel": t["name"], "phone": t["phone"], "status": res.get("status"), "call_id": res.get("recording_url")})
            time.sleep(20)

        # Wait briefly and pull any fast-completing transcripts for Telegram report
        if dispatched:
            time.sleep(5)
            post_sync = sync_telnyx_call_outcomes(conn)
            ce._notify_telegram_summary(
                cfg,
                f"📞 HotelRateIntel {shift_label}: {len(dispatched)} call(s) placed · synced outcomes={post_sync.get('outcomes', {})}.",
            )
        print(json.dumps({"ok": True, "mode": shift_label, "dispatched": dispatched, "sync_before": sync_res}, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
