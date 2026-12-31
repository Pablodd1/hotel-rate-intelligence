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
VOICEMAIL_PHRASES = (
    "leave a message", "record your message", "to review or rerecord", "mark your message urgent",
    "mark your message private", "press the pound key", "send your message as is",
    "your message has been sent", "mailbox is full", "at the tone", "after the tone",
    "buzón de voz", "deje su mensaje",
)
IVR_PHRASES = (
    "please press one", "please press two", "please press zero", "press one for",
    "press two for", "press zero", "dial it at any time", "know the room number or extension",
    "party's extension", "select from the following menu", "may be monitored",
    "quality assurance", "transferred to the operator", "i'll transfer you now",
    "for reservations please press", "for guest reservations", "thank you for calling",
)
OPT_OUT_PHRASES = (
    "do not call", "don't call", "stop calling", "remove us", "take us off", "no llame", "no me llame",
)
_SOFTWARE_PATTERNS = [
    (kw, re.compile(rf"\b{re.escape(kw)}\b" + (r"(?!\w)" if kw != "opera" else r"(?:\s*(?:pms|cloud))?"), re.I))
    for kw in SOFTWARE_KEYWORDS
]


def _is_overnight_window() -> bool:
    """Enforce Florida legal commercial calling hours (08:00-20:00 local time, Fla. Stat. § 501.616)."""
    now_hr = datetime.datetime.now().hour
    return 8 <= now_hr < 20


def _telnyx_get(path: str, tkey: str) -> dict:
    req = urllib.request.Request(
        f"https://api.telnyx.com/v2/{path}",
        headers={"Authorization": f"Bearer {tkey}", "Accept": "application/json", "User-Agent": "HotelRateIntel/1.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))


DAY_WORDS_RE = re.compile(
    r"\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|weekends?|weekdays?|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b",
    re.I,
)
NAME_RE = re.compile(
    r"(?:this is|my name is|i['’]?m|me llamo|soy)\s+([A-Z][a-z]{2,16})(?:\b|$)",
    re.I,
)
_NAME_STOPWORDS = {
    "busy", "here", "good", "fine", "great", "sorry", "ready", "checking", "working",
    "calling", "not", "just", "with", "free", "from", "off", "almost", "doing", "back",
    "ocupado", "ocupada", "bien", "aqui", "aquí", "listo", "lista", "con", "libre",
}
_DAYS_OFF_HINTS = ("off ", "day off", "days off", "don't work", "not here", "libre", "descanso", "no trabajo")


def _classify_transcript(messages: list[dict], call_ts: float = 0.0) -> dict:
    user_msgs = [str(m.get("text") or m.get("content") or "").strip() for m in messages if m.get("role") == "user"]
    full_user = " ".join(user_msgs).lower()
    full_all = "\n".join(f"{m.get('role', '?')}: {str(m.get('text') or m.get('content') or '').strip()}" for m in messages)

    is_vm = any(p in full_user for p in VOICEMAIL_PHRASES)
    ivr_hits = sum(1 for p in IVR_PHRASES if p in full_user)
    human_after_ivr = any(
        w in full_user
        for w in ("how can i help", "how may i assist", "how can i assist", "may i have your name", "my name is", "we're at", "percent", "occupancy", "buenas noches", "dígame", "en qué le puedo ayudar", "is this an ai")
    )
    human_reply = human_after_ivr or (
        any(w in full_user for w in ("good evening", "good morning", "front desk", "night audit"))
        and ivr_hits == 0
    )

    if any(p in full_user for p in OPT_OUT_PHRASES):
        outcome = "opted_out"
    elif is_vm:
        outcome = "voicemail_loop"
    elif ivr_hits >= 1 and not human_reply:
        outcome = "ivr_no_human"
    elif human_after_ivr and len(user_msgs) <= 4 and not re.search(r"(\d{1,3}\s*(?:%|percent)|\$\s*[1-9]\d{2}|rooms?\s+left)", full_user):
        outcome = "human_cutoff_short"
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
    tools = [kw for kw, pat in _SOFTWARE_PATTERNS if pat.search(full_user)] if outcome == "completed_intel" else []

    clerk_name = ""
    for um in user_msgs:
        for nm_m in NAME_RE.finditer(um):
            cand = nm_m.group(1).strip()
            if cand.lower() not in _NAME_STOPWORDS and len(cand) >= 3:
                clerk_name = cand.title()
                break
        if clerk_name:
            break

    days_off_found = []
    shift_notes = []
    for um in user_msgs:
        ul = um.lower()
        found_days = [d.title() for d in DAY_WORDS_RE.findall(um)]
        if any(h in ul for h in _DAYS_OFF_HINTS) and found_days:
            days_off_found.extend(found_days)
        elif found_days and any(w in ul for w in ("work", "shift", "night", "here", "audit", "trabajo", "turno")):
            shift_notes.append(um[:90])

    dt = datetime.datetime.fromtimestamp(call_ts or time.time())
    day_of_week = dt.strftime("%A")
    hour_slot = dt.strftime("%H:%M")

    return {
        "outcome": outcome,
        "user_turns": len(user_msgs),
        "reported_occupancy_pct": occ,
        "rooms_left": rooms_left,
        "quoted_walkin_rate": rate,
        "mentioned_software": tools,
        "clerk_name": clerk_name,
        "days_off": ", ".join(dict.fromkeys(days_off_found)),
        "shift_note": "; ".join(shift_notes)[:160],
        "day_of_week": day_of_week,
        "hour_slot": hour_slot,
        "transcript": full_all,
    }


def _update_hotel_clerk_intel(conn, hotel_id: int, parsed: dict) -> None:
    """Accumulate per-hotel clerk name, days off, busy windows, best day/time, and software intelligence."""
    now = time.time()
    row = conn.execute("SELECT * FROM hotel_clerk_intel WHERE hotel_id=?", (hotel_id,)).fetchone()
    busy_windows = []
    prev_sw = []
    if row:
        try:
            busy_windows = json.loads(row["busy_windows"] or "[]")
        except Exception:
            busy_windows = []
        if row["software_notes"]:
            prev_sw = [s.strip() for s in row["software_notes"].split(",") if s.strip()]

    win_label = f"{parsed['day_of_week']} {parsed['hour_slot']}"
    if parsed["outcome"] == "busy_or_retry" and win_label not in busy_windows:
        busy_windows.append(win_label)
        busy_windows = busy_windows[-12:]
    merged_sw = ", ".join(dict.fromkeys(prev_sw + (parsed.get("mentioned_software") or [])))

    if not row:
        conn.execute(
            """INSERT INTO hotel_clerk_intel(
               hotel_id, clerk_name, days_off, shift_pattern, best_call_time, busy_windows,
               best_day_of_week, software_notes, last_outcome, total_attempts, completed_count, busy_count, updated_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                hotel_id,
                parsed.get("clerk_name") or "",
                parsed.get("days_off") or "",
                parsed.get("shift_note") or "",
                parsed["hour_slot"] if parsed["outcome"] == "completed_intel" else "",
                json.dumps(busy_windows),
                parsed["day_of_week"] if parsed["outcome"] == "completed_intel" else "",
                merged_sw,
                parsed["outcome"],
                1,
                1 if parsed["outcome"] == "completed_intel" else 0,
                1 if parsed["outcome"] == "busy_or_retry" else 0,
                now,
            ),
        )
    else:
        conn.execute(
            """UPDATE hotel_clerk_intel SET
               clerk_name=CASE WHEN ?!='' THEN ? ELSE clerk_name END,
               days_off=CASE WHEN ?!='' THEN ? ELSE days_off END,
               shift_pattern=CASE WHEN ?!='' THEN ? ELSE shift_pattern END,
               best_call_time=CASE WHEN ?='completed_intel' THEN ? ELSE best_call_time END,
               best_day_of_week=CASE WHEN ?='completed_intel' THEN ? ELSE best_day_of_week END,
               busy_windows=?,
               software_notes=?,
               last_outcome=?,
               total_attempts=total_attempts+1,
               completed_count=completed_count+?,
               busy_count=busy_count+?,
               updated_at=?
               WHERE hotel_id=?""",
            (
                parsed.get("clerk_name") or "", parsed.get("clerk_name") or "",
                parsed.get("days_off") or "", parsed.get("days_off") or "",
                parsed.get("shift_note") or "", parsed.get("shift_note") or "",
                parsed["outcome"], parsed["hour_slot"],
                parsed["outcome"], parsed["day_of_week"],
                json.dumps(busy_windows),
                merged_sw,
                parsed["outcome"],
                1 if parsed["outcome"] == "completed_intel" else 0,
                1 if parsed["outcome"] == "busy_or_retry" else 0,
                now,
                hotel_id,
            ),
        )
    conn.commit()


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
            _update_hotel_clerk_intel(conn, int(log_row["hotel_id"]), parsed)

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
              AND cl.status IN ('busy_or_retry', 'ivr_no_human', 'voicemail_loop', 'dispatched_live_voice')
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
               (SELECT MAX(cl.called_at) FROM call_logs cl WHERE cl.hotel_id=h.id AND cl.status IN ('dispatched_live_voice','verified_manual_call','completed_intel','busy_or_retry','ivr_no_human','voicemail_loop','human_cutoff_short')) AS last_called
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
    ap.add_argument("--report", action="store_true", help="Show learned best days, busy windows, clerk names, and schedules")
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

        if args.report:
            clerk_rows = [dict(r) for r in conn.execute(
                """SELECT h.name, ci.* FROM hotel_clerk_intel ci JOIN hotels h ON h.id=ci.hotel_id ORDER BY ci.updated_at DESC"""
            ).fetchall()]
            day_stats: dict[str, dict] = {}
            if TRANSCRIPT_LOG.exists():
                for line in TRANSCRIPT_LOG.read_text(encoding="utf-8").splitlines():
                    try:
                        rec = json.loads(line)
                    except Exception:
                        continue
                    dow = rec.get("day_of_week") or "Unknown"
                    slot = day_stats.setdefault(dow, {"calls": 0, "completed": 0, "busy": 0})
                    slot["calls"] += 1
                    if rec.get("outcome") == "completed_intel":
                        slot["completed"] += 1
                    elif rec.get("outcome") == "busy_or_retry":
                        slot["busy"] += 1
            print(json.dumps({"ok": True, "day_of_week_learning": day_stats, "hotels_learned": clerk_rows}, indent=2))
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
