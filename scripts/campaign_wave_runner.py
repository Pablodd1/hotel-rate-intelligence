#!/usr/bin/env python3
"""Automated 48h-Cadence Campaign Wave Runner (`scripts/campaign_wave_runner.py`).

Designed for unattended daily or every-2-day Windows Task Scheduler runs:
1. Syncs Resend bounces/complaints first and erases + replaces any blocked emails.
2. Enforces the 3% post-cleanup bounce kill-switch before sending.
3. Advances each Miami hotel sequentially from Step 1 -> Step 20 up to --max-daily
   (respecting the 46h per-hotel cooldown and pre_send_gate on every email).
4. Alerts @OKjasbot via Telegram when sends finish or if the kill-switch trips.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from hri import campaign_engine as ce  # noqa: E402
from hri import config as cfgmod  # noqa: E402
from hri import db as dbmod  # noqa: E402
from hri import deliverability_guard as dg  # noqa: E402
from hri.hotel_sites import verify_email_mx  # noqa: E402


def run_wave(dry_run: bool = False, max_daily: int = 20) -> dict:
    """Sync Resend bounces, check safety guard, and dispatch unlocked Steps 1..20 up to max_daily."""
    hold_file = REPO_ROOT / "data" / "OUTREACH_HOLD.lock"
    if hold_file.exists():
        reason = hold_file.read_text(encoding="utf-8", errors="ignore").strip()
        return {
            "ok": False,
            "halted_by_outreach_hold": True,
            "hold_file": str(hold_file),
            "hold_reason": reason,
            "sent_total": 0,
        }
    cfg = cfgmod.load()
    conn = dbmod.open_db(cfg["database"])
    try:
        already_suppressed = {
            str(r[0]).lower()
            for r in conn.execute("SELECT email FROM email_suppressions").fetchall()
        }
        sync_res = ce.sync_resend_bounces(conn, cfg)
        for d in (sync_res.get("details") or []):
            em_s = str(d.get("suppressed") or "").lower()
            if em_s:
                already_suppressed.add(em_s)
        tripped, ks = ce.check_bounce_kill_switch(conn)
        if tripped and not dry_run:
            ce._notify_telegram_summary(
                cfg,
                f"⚠️ HotelRateIntel wave halted by 3% bounce guard: {ks.get('hard_bounces')}/{ks.get('sent_live')} ({ks.get('bounce_rate', 0)*100:.1f}%).",
            )
            return {"ok": False, "halted_by_kill_switch": True, "kill_switch": ks, "sync": sync_res}

        rkey = ce._get_resend_key(cfg)
        sender = ce._get_from_email(cfg)
        if not dry_run and not rkey:
            return {"ok": False, "error": "RESEND_API_KEY missing"}

        budget = min(max(1, int(max_daily)), 30)  # Safe human-paced warm cap
        seen_hotels: set[int] = set()
        sent_domains: set[str] = set()
        sent_by_step: dict[int, int] = {}
        preview_items: list[dict] = []
        total_sent = 0
        total_errors = 0
        halted_mid_wave = False

        for step_num in range(1, len(ce.CAMPAIGN_20_STEPS) + 1):
            if budget <= 0 or halted_mid_wave:
                break
            batch = ce.select_batch_recipients(conn, step_num=step_num, limit=budget)
            if not batch:
                continue
            for item in batch:
                if budget <= 0 or halted_mid_wave:
                    break
                hotel = item["hotel"]
                hid = int(hotel["id"])
                if hid in seen_hotels:
                    continue
                em = item["email"]
                dom = em.split("@", 1)[1].lower() if "@" in em else ""
                if dom and dom not in ce._PUBLIC_WEBMAIL_DOMAINS and dom in sent_domains:
                    continue
                rendered = ce.render_step_email(step_num, hotel, em)
                gate_ok, gate_reason = ce.pre_send_gate(rendered, em, step_num=step_num, conn=conn)
                if not gate_ok:
                    preview_items.append({"step": step_num, "hotel": hotel["name"], "email": em, "status": f"gate_blocked:{gate_reason}"})
                    continue
                seen_hotels.add(hid)
                if dom and dom not in ce._PUBLIC_WEBMAIL_DOMAINS:
                    sent_domains.add(dom)
                if dry_run:
                    preview_items.append({"step": step_num, "hotel": hotel["name"], "email": em, "subject": rendered["subject"], "status": "ready"})
                    budget -= 1
                    continue
                if not verify_email_mx(em):
                    ce.record_suppression(conn, em, "hard_bounce", "Failed live MX check pre-send")
                    continue
                ok, rid, err = ce.send_via_resend(rkey, em, rendered, from_email=sender)
                status = "sent_live" if ok else "failed"
                conn.execute(
                    "INSERT OR REPLACE INTO campaign_sends(hotel_id, email, department, step_number, subject, resend_id, status, delivery_status, sent_at) VALUES(?,?,?,?,?,?,?,?,?)",
                    (hotel["id"], em, item["department"], step_num, rendered["subject"], rid, status, "sent" if ok else "failed", time.time()),
                )
                conn.commit()
                if ok:
                    total_sent += 1
                    budget -= 1
                    sent_by_step[step_num] = sent_by_step.get(step_num, 0) + 1
                else:
                    total_errors += 1
                # Mid-wave bounce check every 3 sends — halt immediately ONLY if a NEW bounce/complaint lands
                if total_sent > 0 and total_sent % 3 == 0:
                    mid_sync = ce.sync_resend_bounces(conn, cfg)
                    mid_new_bounces = [
                        d for d in (mid_sync.get("details") or [])
                        if str(d.get("suppressed") or "").lower() not in already_suppressed
                    ]
                    mid_trip, _ = ce.check_bounce_kill_switch(conn)
                    if mid_new_bounces or mid_trip:
                        halted_mid_wave = True
                        break
                # Random human-like jitter (28–62s) instead of robotic 1.2s burst
                dg.sleep_human_jitter(28.0, 62.0)

        summary = {
            "ok": not halted_mid_wave,
            "dry_run": dry_run,
            "halted_mid_wave": halted_mid_wave,
            "sync_bounces_processed": sync_res.get("bounces_processed", 0),
            "sent_total": total_sent,
            "errors": total_errors,
            "sent_by_step": sent_by_step,
            "preview_count": len(preview_items),
            "preview": preview_items[:30] if dry_run else [],
        }
        if not dry_run and total_sent > 0:
            ce._notify_telegram_summary(
                cfg,
                f"📧 HotelRateIntel auto-wave complete: {total_sent} sent cleanly (steps={sent_by_step}, errors={total_errors}).",
            )
        return summary
    finally:
        conn.close()


def main():
    ap = argparse.ArgumentParser(description="HotelRateIntel automated 48h wave runner (Steps 1..20)")
    ap.add_argument("--dry-run", action="store_true", help="Preview eligible recipients without sending")
    ap.add_argument("--max-daily", type=int, default=60, help="Daily safety cap (max 80)")
    args = ap.parse_args()
    print(json.dumps(run_wave(dry_run=args.dry_run, max_daily=args.max_daily), indent=2))


if __name__ == "__main__":
    main()
