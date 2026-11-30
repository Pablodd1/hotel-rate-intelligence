#!/usr/bin/env python3
"""
Automated 5:30 AM Live Rate Refresh & 6:00 AM Daily Email + SMS Brief Runner.

1. Refreshes live Miami hotel rates (or reads latest snapshot with --skip-scrape).
2. Saves the dated snapshot into Cloud Postgres (hri_daily_snapshots) when DATABASE_URL is set.
3. Dispatches crisp 6:00 AM Daily Rate & Parity Brief emails (Resend) and optional SMS alerts (Twilio)
   for every registered hotel account in Cloud Postgres plus optional --test-email / PILOT_RECIPIENTS.
"""
from __future__ import annotations

import argparse
import base64
import datetime
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from hri import cloud_store  # noqa: E402

SNAPSHOT_PATH = REPO_ROOT / "api" / "snapshot_hotels.json"


def _load_hotels() -> List[Dict[str, Any]]:
    latest = cloud_store.get_latest_daily_snapshot() if cloud_store.is_db_configured() else None
    if latest and latest[1]:
        return latest[1]
    if SNAPSHOT_PATH.exists():
        return json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8")).get("hotels") or []
    return []


def _send_resend_email(to_email: str, subject: str, html_body: str, text_body: str) -> Dict[str, Any]:
    api_key = (os.environ.get("RESEND_API_KEY") or "").strip()
    if not api_key:
        return {"ok": False, "error": "RESEND_API_KEY not set"}
    payload = json.dumps({
        "from": "HotelRateIntel Miami <jasmel@hotelrateintel.com>",
        "to": [to_email],
        "reply_to": ["jasmel@hotelrateintel.com"],
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "HotelRateIntel-DailyBrief/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return {"ok": True, "response": json.loads(resp.read().decode("utf-8"))}


def _send_twilio_sms(to_phone: str, body_text: str) -> Dict[str, Any]:
    sid = (os.environ.get("TWILIO_ACCOUNT_SID") or "").strip()
    tok = (os.environ.get("TWILIO_AUTH_TOKEN") or "").strip()
    frm = (os.environ.get("TWILIO_FROM_NUMBER") or "").strip()
    if not (sid and tok and frm and to_phone):
        return {"ok": False, "skipped": True, "reason": "Twilio env or phone not configured"}
    auth = base64.b64encode(f"{sid}:{tok}".encode("utf-8")).decode("ascii")
    encoded = urllib.parse.urlencode({"To": to_phone, "From": frm, "Body": body_text}).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
        data=encoded,
        headers={"Authorization": f"Basic {auth}", "Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return {"ok": True, "response": json.loads(resp.read().decode("utf-8"))}


def build_brief_content(account: Dict[str, Any], all_hotels: List[Dict[str, Any]], today_str: str) -> Dict[str, str]:
    hid = int(account.get("primary_hotel_id") or 23)
    primary = next((h for h in all_hotels if int(h.get("id") or 0) == hid), all_hotels[0] if all_hotels else {})
    hname = account.get("hotel_name") or primary.get("name") or "Your Miami Hotel"
    area = primary.get("area") or account.get("area") or "Miami Beach"
    my_bar = round(float(primary.get("price") or 220))
    peers = [h for h in all_hotels if int(h.get("id") or 0) != hid and h.get("area") == area and h.get("price")][:6]
    if not peers:
        peers = [h for h in all_hotels if int(h.get("id") or 0) != hid and h.get("price")][:6]
    comp_avg = round(sum(float(p["price"]) for p in peers) / len(peers)) if peers else my_bar
    undercut_channels = [
        c for c in (primary.get("ota_channels") or [])
        if c.get("rate") and float(c["rate"]) < my_bar
    ]
    rec_bar = round(my_bar + max(8, my_bar * 0.04)) if my_bar < comp_avg else my_bar
    action = f"Raise Direct BAR to ${rec_bar}/nt" if rec_bar > my_bar else f"Hold Direct BAR at ${my_bar}/nt & protect parity"

    leak_line = (
        f"ALERT: {undercut_channels[0].get('name')} is undercutting your direct rate at ${round(float(undercut_channels[0]['rate']))}/nt."
        if undercut_channels
        else "Clean parity: no major OTA is undercutting your direct website today."
    )
    peer_rows_html = "".join(
        f"<tr><td style='padding:6px 8px;border-bottom:1px solid #e2e8f0;'>{p.get('name')}</td>"
        f"<td style='padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:700;'>${round(float(p['price']))}/nt</td>"
        f"<td style='padding:6px 8px;border-bottom:1px solid #e2e8f0;'>{p.get('parity_status') or 'PARITY'}</td></tr>"
        for p in peers[:5]
    )

    subject = f"6:00 AM Rate Brief ({today_str}) — {hname}: Direct ${my_bar} vs Comp Avg ${comp_avg}"
    html = f"""
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0B1B3B;">
      <div style="background:#0B1B3B;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;">
        <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#FCD34D;font-weight:800;">HotelRateIntel · 6:00 AM Daily Brief</div>
        <h2 style="margin:6px 0 0;font-size:20px;">{hname} ({area})</h2>
      </div>
      <div style="border:1px solid #DCE7F8;border-top:0;padding:20px 22px;border-radius:0 0 14px 14px;background:#fff;">
        <p style="margin:0 0 12px;font-size:14px;"><strong>Your Direct BAR:</strong> ${my_bar}/nt &nbsp;|&nbsp; <strong>{area} Comp Avg:</strong> ${comp_avg}/nt</p>
        <div style="background:#F2F6FD;border-left:4px solid #2563EB;padding:12px 14px;border-radius:8px;margin-bottom:14px;font-size:13px;">
          <strong>Recommended Action:</strong> {action}<br/>
          <span style="color:#475B80;">{leak_line}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <thead><tr style="background:#F8FAFC;text-align:left;"><th style="padding:6px 8px;">Nearby Competitor</th><th style="padding:6px 8px;">Live BAR</th><th style="padding:6px 8px;">Status</th></tr></thead>
          <tbody>{peer_rows_html}</tbody>
        </table>
        <a href="https://hotelrateintel.com/portal" style="display:inline-block;background:#2563EB;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;font-size:13px;">Review in Client Portal →</a>
        <p style="margin:16px 0 0;font-size:11px;color:#64748B;">HotelRateIntel · North Miami, FL · Reply directly to this email or call +1 (786) 970-8366.</p>
      </div>
    </div>
    """
    text = (
        f"HotelRateIntel 6:00 AM Brief ({today_str}) — {hname}\n"
        f"Direct BAR: ${my_bar}/nt | {area} Comp Avg: ${comp_avg}/nt\n"
        f"Action: {action}\n{leak_line}\n"
        f"Portal: https://hotelrateintel.com/portal"
    )
    sms = f"HRI 6AM ({hname}): Direct ${my_bar} vs Comp ${comp_avg}. {action}. {leak_line} https://hotelrateintel.com/portal"
    return {"subject": subject, "html": html, "text": text, "sms": sms[:300]}


def main() -> None:
    parser = argparse.ArgumentParser(description="Run 5:30 AM live snapshot refresh and 6:00 AM daily briefs.")
    parser.add_argument("--skip-scrape", action="store_true", help="Skip live scraping and use current snapshot.")
    parser.add_argument("--dry-run", action="store_true", help="Print briefs without sending live emails or SMS.")
    parser.add_argument("--test-email", default="", help="Send a single live test brief to this email address.")
    parser.add_argument("--test-hotel-id", type=int, default=23, help="Hotel ID for --test-email.")
    args = parser.parse_args()

    today_str = datetime.date.today().isoformat()
    hotels = _load_hotels()

    if not args.skip_scrape:
        try:
            from hri.collector import refresh_all_hotels  # type: ignore

            refreshed = refresh_all_hotels()
            if refreshed:
                hotels = refreshed
                print(f"Refreshed {len(hotels)} hotels via live collector.")
        except Exception as exc:
            print(f"Live collector skipped/fallback ({exc}); using latest snapshot ({len(hotels)} hotels).")

    if hotels and cloud_store.is_db_configured() and not args.dry_run:
        cloud_store.save_daily_snapshot(today_str, hotels)
        print(f"Saved snapshot {today_str} ({len(hotels)} hotels) to Cloud Postgres.")

    recipients: List[Dict[str, Any]] = []
    if args.test_email:
        recipients.append({
            "hotel_name": "Avalon Hotel South Beach",
            "primary_hotel_id": args.test_hotel_id,
            "alert_email": args.test_email,
            "alert_phone": "",
        })
    else:
        recipients.extend(cloud_store.list_active_brief_accounts())

    print(f"Prepared {len(recipients)} daily brief recipient(s) for {today_str}.")
    for acc in recipients:
        brief = build_brief_content(acc, hotels, today_str)
        to_email = acc.get("alert_email") or acc.get("email") or ""
        to_phone = acc.get("alert_phone") or ""
        if args.dry_run:
            print(f"[DRY-RUN] To: {to_email} | Subject: {brief['subject']}\n  SMS: {brief['sms']}")
            continue
        if to_email:
            res = _send_resend_email(to_email, brief["subject"], brief["html"], brief["text"])
            print(f"Email -> {to_email}: {res.get('ok')}")
        if to_phone:
            sres = _send_twilio_sms(to_phone, brief["sms"])
            print(f"SMS -> {to_phone}: {sres.get('ok')}")


if __name__ == "__main__":
    main()
