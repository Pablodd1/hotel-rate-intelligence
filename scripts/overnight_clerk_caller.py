#!/usr/bin/env python3
"""11:30 PM Overnight Clerk Telnyx Voice AI Runner (`scripts/overnight_clerk_caller.py`).

Uses the dedicated HotelRateIntel Telnyx Voice AI Assistant (`HRI_TELNYX_AI_ASSISTANT_ID`)
funded via the shared Telnyx account (`TELNYX_API_KEY`, `TELNYX_FROM_NUMBER`) — completely
isolated from El Jefecito's assistant.

Safety & Compliance Rules:
1. Checks `do_not_contact` before every dial.
2. Enforces `--limit` (default 5, hard cap 10 per night) and 15-second pacing between calls.
3. Supports `--dry-run` (default) to preview prioritized Miami hotels with verified phones
   and detected software stacks, `--test-to +17869708366` to audition on the owner's phone,
   and `--live` for actual 11:30 PM hotel desk calls.
"""
from __future__ import annotations

import argparse
import json
import os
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
from hri.outreach_engine import _is_opted_out  # noqa: E402


def select_overnight_targets(conn, limit: int = 5) -> list[dict]:
    """Select prioritized Miami hotels with verified phones, prioritizing Triptease/Sojern/phone-only/hot leads."""
    rows = conn.execute(
        """
        SELECT h.id, h.name, h.area, h.booking_engine, h.software_stack,
               p.score, p.tier,
               (SELECT c.value FROM contacts c WHERE c.hotel_id=h.id AND c.kind='phone' ORDER BY c.confidence DESC, c.id ASC LIMIT 1) AS phone,
               (SELECT MAX(cl.called_at) FROM call_logs cl WHERE cl.hotel_id=h.id AND cl.status IN ('dispatched_live_voice','verified_manual_call')) AS last_called
        FROM hotels h
        LEFT JOIN prospects p ON p.hotel_id=h.id
        ORDER BY COALESCE(p.score, 0) DESC, h.id ASC
        """
    ).fetchall()
    now = time.time()
    cooldown_sec = 7 * 24 * 3600  # Do not re-call the same hotel desk more than once per 7 days
    picked: list[dict] = []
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
        })
    # Prioritize hotels already paying for Triptease/Sojern/Cendyn/HiJiffy/Asksuite/Akia first, then highest score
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
    ap.add_argument("--dry-run", action="store_true", help="Preview top Miami hotel desks ready to call without dialing")
    ap.add_argument("--live", action="store_true", help="Place live Telnyx AI Voice calls")
    ap.add_argument("--limit", type=int, default=5, help="Max hotels to dial in one 11:30 PM wave (cap 10)")
    ap.add_argument("--test-to", default="", help="Dial a single audition test call to your own E.164 phone")
    args = ap.parse_args()

    cfg = cfgmod.load()
    if args.test_to:
        print(json.dumps(test_call_owner(cfg, args.test_to), indent=2))
        return

    conn = dbmod.open_db(cfg["database"])
    try:
        targets = select_overnight_targets(conn, limit=args.limit)
        if args.dry_run or not args.live:
            print(json.dumps({
                "ok": True,
                "mode": "dry_run",
                "telnyx_ai_ready": bool(os.environ.get("TELNYX_API_KEY") and os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID") and os.environ.get("HRI_TELNYX_TEXML_APP_ID")),
                "assistant_id": os.environ.get("HRI_TELNYX_AI_ASSISTANT_ID", ""),
                "from_number_last4": os.environ.get("TELNYX_FROM_NUMBER", "")[-4:],
                "ready_count": len(targets),
                "targets": targets,
            }, indent=2))
            return

        dispatched = []
        for t in targets:
            res = ca.place_or_log_courtesy_call(
                conn,
                cfg,
                {
                    "hotel_id": t["hotel_id"],
                    "phone_dialed": t["phone"],
                    "shift": "Overnight Audit (11:30PM-4:00AM)",
                    "force_live": True,
                },
            )
            dispatched.append({"hotel": t["name"], "phone": t["phone"], "status": res.get("status"), "call_id": res.get("recording_url")})
            time.sleep(15)

        ce._notify_telegram_summary(
            cfg,
            f"📞 HotelRateIntel 11:30 PM Telnyx AI Voice wave complete: {len(dispatched)} calls processed.",
        )
        print(json.dumps({"ok": True, "mode": "live", "dispatched": dispatched}, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
