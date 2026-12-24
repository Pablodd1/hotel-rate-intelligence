#!/usr/bin/env python3
"""Expand Easy-to-Reach Independent Local Hotel Leads & Email/Phone Capture.

Applies the DOAC / Chris Koerner + Daniel Priestley playbook (RlA_Hv5gESY):
- Focuses on EASY-TO-REACH independent owner-operated boutique hotels, beach motels, and inns
  (10–85 rooms, non-corporate chains) within local driving / coffee-meeting distance:
  North Beach / Surfside / Sunny Isles, Hollywood Beach Broadwalk, Lauderdale-by-the-Sea,
  Fort Lauderdale Beach, Miami Beach / MiMo / Coral Gables / Coconut Grove, Key Biscayne,
  Pompano / Deerfield Beach, and Key Largo / Islamorada.
- Pulls live OpenStreetMap Overpass records (with website/phone/email tags).
- Re-crawls any existing `hri.db` hotels missing email or phone using the upgraded scraper
  (Cloudflare cfemail decoder, WhatsApp links, JSON-LD, 4 subpages, live DNS MX check).
- Inserts verified new independent local hotels into `hri.db` and exports a prioritized
  Local Coffee & Direct Call Sheet (`exports/easy_reach_local_hotels_call_sheet.csv` & `.html`).
"""
from __future__ import annotations

import csv
import html as html_lib
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from hri import config as cfgmod  # noqa: E402
from hri import db as dbmod  # noqa: E402
from hri.campaign_engine import NON_MIAMI_NOISE_PATTERNS  # noqa: E402
from hri.hotel_sites import classify_department, scrape_hotel_contacts, verify_email_mx  # noqa: E402
from hri.prospects import score_all  # noqa: E402

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# Skip mega corporate chains where owners cannot be reached on a coffee/call
MEGA_CHAIN_KEYWORDS = (
    "marriott", "hilton", "hyatt", "ihg", "intercontinental", "holiday inn",
    "crowne plaza", "indigo", "staybridge", "candlewood", "kimpton",
    "courtyard", "fairfield", "residence inn", "springhill", "towneplace",
    "aloft", "moxy", "w hotel", "w miami", "w fort lauderdale", "st. regis", "ritz-carlton",
    "ritz carlton", "jw marriott", "westin", "sheraton", "four points", "le meridien",
    "doubletree", "hampton inn", "embassy suites", "homewood suites", "home2 suites",
    "tru by", "curio", "tapestry", "waldorf astoria", "conrad",
    "wyndham", "ramada", "days inn", "super 8", "howard johnson", "la quinta",
    "wingate", "microtel", "trademark", "best western", "comfort inn", "comfort suites",
    "quality inn", "sleep inn", "clarion", "econo lodge", "rodeway", "cambria",
    "motel 6", "studio 6", "red roof", "extended stay", "sonesta", "loews",
    "four seasons", "mandarin oriental", "omni ", "hard rock", "margaritaville",
    "radisson", "country inn", "ac hotel", "element ", "even hotel", "avid hotel",
    "hyatt place", "hyatt house", "hyatt centric", "hyatt regency", "renaissance",
    "autograph collection", "tribute portfolio", "citizenm", "nobu hotel", "fontainebleau",
    "diplomat beach", "trump international", "acqualina", "st regis",
)

# High-value local South Florida bounding boxes (lat_s, lon_w, lat_n, lon_e, default_area)
LOCAL_ZONES = [
    (25.760, -80.290, 25.975, -80.115, "Miami Beach / North Miami"),
    (25.975, -80.160, 26.250, -80.080, "Hollywood / Lauderdale-by-the-Sea / FTL"),
    (24.900, -80.660, 25.200, -80.280, "Key Largo / Islamorada"),
]

SKIP_HOST_KEYWORDS = (
    "booking.com", "expedia.com", "hotels.com", "airbnb.com", "vrbo.com",
    "tripadvisor.com", "yelp.com", "facebook.com", "instagram.com",
    "marriott.com", "hilton.com", "hyatt.com", "ihg.com", "wyndhamhotels.com",
    "choicehotels.com", "bestwestern.com", "sonesta.com", "radissonhotels.com",
    "motel6.com", "extendedstayamerica.com", "redroof.com", "fourseasons.com",
)


def classify_local_area(lat: float, lon: float, city: str, fallback: str) -> str:
    cl = (city or "").strip().lower()
    if "lauderdale-by-the-sea" in cl or "lauderdale by the sea" in cl:
        return "Lauderdale-by-the-Sea"
    if "hollywood" in cl or "hallandale" in cl:
        return "Hollywood Beach"
    if "fort lauderdale" in cl or "ft. lauderdale" in cl or "wilton manors" in cl:
        return "Fort Lauderdale Beach"
    if "pompano" in cl or "deerfield" in cl:
        return "Pompano / Deerfield Beach"
    if "sunny isles" in cl or "surfside" in cl or "bal harbour" in cl or "bay harbor" in cl:
        return "North Beach / Sunny Isles"
    if "coral gables" in cl:
        return "Miami (Coral Gables)"
    if "coconut grove" in cl:
        return "Miami (Coconut Grove)"
    if "key biscayne" in cl:
        return "Key Biscayne"
    if "key largo" in cl or "islamorada" in cl or "tavernier" in cl:
        return "Key Largo / Islamorada"
    if "miami beach" in cl:
        if lat >= 25.845:
            return "North Beach"
        if lat >= 25.805:
            return "Mid-Beach"
        return "South Beach"
    # Lat-based fallback
    if 26.175 <= lat <= 26.205 and lon > -80.115:
        return "Lauderdale-by-the-Sea"
    if 25.995 <= lat <= 26.055 and lon > -80.145:
        return "Hollywood Beach"
    if 26.055 < lat < 26.175:
        return "Fort Lauderdale Beach"
    if lat >= 26.205:
        return "Pompano / Deerfield Beach"
    if 25.875 <= lat <= 25.975 and lon > -80.145:
        return "North Beach / Sunny Isles"
    if 25.760 <= lat < 25.805 and lon > -80.150:
        return "South Beach"
    if 25.805 <= lat < 25.875 and lon > -80.150:
        return "Mid-Beach / North Beach"
    return fallback


def is_independent_easy_target(name: str, tags: dict, website: str) -> bool:
    blob = f"{name} {tags.get('brand', '')} {tags.get('operator', '')} {website}".lower()
    if any(k in blob for k in MEGA_CHAIN_KEYWORDS):
        return False
    if website:
        host = urllib.parse.urlparse(website).netloc.lower()
        if any(sh in host for sh in SKIP_HOST_KEYWORDS):
            return False
    # Exclude non-hotel rentals/hostels only if clearly apartments/condos without hotel ops
    if any(bad in name.lower() for bad in ("condo ", "condominium", "apartments", "vacation rental by")):
        return False
    return True


def fetch_overpass_hotels() -> list[dict]:
    found: dict[str, dict] = {}
    for s, w, n, e, fallback_area in LOCAL_ZONES:
        q = f"""
        [out:json][timeout:30];
        (
          node["tourism"~"^(hotel|motel|guest_house|resort)$"]({s},{w},{n},{e});
          way["tourism"~"^(hotel|motel|guest_house|resort)$"]({s},{w},{n},{e});
        );
        out center tags;
        """
        data = None
        for ep in OVERPASS_ENDPOINTS:
            try:
                req = urllib.request.Request(
                    ep,
                    data=urllib.parse.urlencode({"data": q}).encode("utf-8"),
                    headers={"User-Agent": "HotelRateIntel-LocalLeadDiscovery/1.0"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=35) as resp:
                    data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                break
            except Exception as exc:
                print(f"  ! Overpass {ep} ({fallback_area}): {exc}")
                time.sleep(1.0)
        if not data:
            continue
        for el in data.get("elements") or []:
            tags = el.get("tags") or {}
            name = (tags.get("name") or "").strip()
            if not name or len(name) < 3:
                continue
            website = (tags.get("website") or tags.get("contact:website") or tags.get("url") or "").strip()
            if website and not website.startswith(("http://", "https://")):
                website = "https://" + website
            phone = (tags.get("phone") or tags.get("contact:phone") or "").strip()
            email = (tags.get("email") or tags.get("contact:email") or "").strip().lower()
            if not website and not phone and not email:
                continue
            if not is_independent_easy_target(name, tags, website):
                continue
            lat = el.get("lat") or (el.get("center") or {}).get("lat") or 0.0
            lon = el.get("lon") or (el.get("center") or {}).get("lon") or 0.0
            rooms_raw = tags.get("rooms") or ""
            rooms = int(re.sub(r"\D", "", rooms_raw)) if re.sub(r"\D", "", rooms_raw).isdigit() else (28 if tags.get("tourism") in ("motel", "guest_house") else 45)
            rooms = max(6, min(rooms, 250))
            area = classify_local_area(float(lat), float(lon), tags.get("addr:city") or "", fallback_area)
            street = " ".join(p for p in [tags.get("addr:housenumber"), tags.get("addr:street"), tags.get("addr:city")] if p)
            norm_key = re.sub(r"[^a-z0-9]", "", name.lower())
            if norm_key not in found or (website and not found[norm_key]["website"]):
                found[norm_key] = {
                    "name": name,
                    "area": area,
                    "website": website,
                    "phone": phone,
                    "email": email,
                    "address": street,
                    "tourism": tags.get("tourism") or "hotel",
                    "est_rooms": rooms,
                    "latitude": float(lat),
                    "longitude": float(lon),
                }
        time.sleep(1.2)
    return list(found.values())


def is_clean_hotel_email(em: str) -> bool:
    em = (em or "").strip().lower()
    if not em or "@" not in em:
        return False
    if any(p in em for p in NON_MIAMI_NOISE_PATTERNS):
        return False
    local, dom = em.split("@", 1)
    if any(bad in local for bad in ("noreply", "no-reply", "donotreply", "privacy", "dmca", "abuse", "postmaster", "webmaster", "accessibility", "ada@", "careers", "jobs")):
        return False
    if dom in ("gmail.com", "yahoo.com", "aol.com", "hotmail.com", "outlook.com") and len(local) > 35:
        return False
    return verify_email_mx(em)


def score_easy_reach(h: dict, emails: list[str], phones: list[str]) -> int:
    """Rank independent local hotels by how easy it is to reach the owner/GM directly."""
    score = 0
    if emails:
        score += 35
    if phones:
        score += 30
    rooms = int(h.get("est_rooms") or 50)
    if rooms <= 35:
        score += 20  # Owner almost always on-site / answers directly
    elif rooms <= 75:
        score += 12
    area = (h.get("area") or "").lower()
    if any(z in area for z in ("north beach", "sunny isles", "hollywood", "lauderdale-by-the-sea", "mimo", "south beach", "mid-beach")):
        score += 10  # Easy 10-25 min local coffee/drop-in radius
    be = (h.get("booking_engine") or "").lower()
    if any(k in be for k in ("cloudbeds", "little hotelier", "siteminder", "resnexus", "direct", "simplebooking")):
        score += 5  # Independent PMS, zero corporate red tape
    return min(100, score)


def export_call_sheet(conn, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    hotels = [dict(r) for r in conn.execute("SELECT * FROM hotels ORDER BY id ASC").fetchall()]
    rows = []
    for h in hotels:
        cts = conn.execute("SELECT kind, value, department FROM contacts WHERE hotel_id=? ORDER BY id ASC", (h["id"],)).fetchall()
        emails = [c["value"] for c in cts if c["kind"] == "email"]
        phones = [c["value"] for c in cts if c["kind"] == "phone"]
        people = [c["value"] for c in cts if c["kind"] == "person"]
        sent_cnt = conn.execute("SELECT COUNT(*) FROM campaign_sends WHERE hotel_id=? AND status='sent_live'", (h["id"],)).fetchone()[0]
        if not emails and not phones:
            continue
        er_score = score_easy_reach(h, emails, phones)
        rows.append({
            "hotel_id": h["id"],
            "easy_reach_score": er_score,
            "name": h["name"],
            "area": h.get("area") or "",
            "est_rooms": h.get("est_rooms") or "",
            "booking_engine": h.get("booking_engine") or "",
            "primary_phone": phones[0] if phones else "",
            "primary_email": emails[0] if emails else "",
            "all_emails": "; ".join(emails[:3]),
            "decision_maker": people[0] if people else "",
            "website": h.get("website") or "",
            "emails_sent_so_far": sent_cnt,
            "scorecard_url": f"https://hotelrateintel.com/scorecard?hotel={urllib.parse.quote(h['name'])}&area={urllib.parse.quote(h.get('area') or 'South Florida')}",
        })

    rows.sort(key=lambda r: (0 if r["emails_sent_so_far"] == 0 else 1, -r["easy_reach_score"], r["name"]))
    csv_path = out_dir / "easy_reach_local_hotels_call_sheet.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ["name"])
        w.writeheader()
        w.writerows(rows)

    tr_parts = []
    for r in rows:
        phone_cell = (
            f'<a href="tel:{html_lib.escape(r["primary_phone"])}">{html_lib.escape(r["primary_phone"])}</a>'
            if r["primary_phone"]
            else "—"
        )
        email_cell = (
            f'<a href="mailto:{html_lib.escape(r["primary_email"])}">{html_lib.escape(r["primary_email"])}</a>'
            if r["primary_email"]
            else "—"
        )
        outreach_cell = "NEW (0 sent)" if r["emails_sent_so_far"] == 0 else f"{r['emails_sent_so_far']} sent"
        tr_parts.append(
            f"<tr>"
            f"<td><strong>{r['easy_reach_score']}</strong></td>"
            f"<td><strong>{html_lib.escape(r['name'])}</strong><br><small>{html_lib.escape(r['area'])} · ~{r['est_rooms']} rms · {html_lib.escape(r['booking_engine'] or 'Independent')}</small></td>"
            f"<td>{phone_cell}</td>"
            f"<td>{email_cell}</td>"
            f"<td>{outreach_cell}</td>"
            f"<td><a href=\"{html_lib.escape(r['scorecard_url'])}\" target=\"_blank\">Scorecard Link</a></td>"
            f"</tr>"
        )
    tr_html = "\n".join(tr_parts)
    html_path = out_dir / "easy_reach_local_hotels_call_sheet.html"
    html_path.write_text(
        f"""<!doctype html><html><head><meta charset="utf-8"><title>Easy-to-Reach Local Hotels — Call &amp; Coffee Sheet</title>
<style>body{{font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:1180px;margin:24px auto;padding:0 16px;color:#0f172a;}}
.script{{background:#eff6ff;border-left:4px solid #2563eb;padding:14px 18px;border-radius:8px;margin:14px 0 22px;line-height:1.6;}}
table{{width:100%;border-collapse:collapse;font-size:13.5px;}}th,td{{padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top;}}
th{{background:#0d255b;color:#fff;position:sticky;top:0;}}tr:hover{{background:#f8fafc;}}</style></head><body>
<h1>South Florida Easy-to-Reach Local Independent Hotels ({len(rows)} Verified Properties)</h1>
<div class="script">
<strong>Chris Koerner + Daniel Priestley Local Coffee / 45-Second Phone Script:</strong><br>
1. <em>"Hi, I'm Jasmel Acosta — I'm a local Miami Beach hotelier (20 yrs hospitality). I'm 15 minutes down A1A. Is the owner or GM around for 30 seconds?"</em><br>
2. <em>"We built a free 6:00 AM South Florida rate &amp; OTA leak sheet for independent properties — catches Agoda/Vio undercuts and neighbor walk-in rates without paying $500/mo for corporate RMS."</em><br>
3. <em>"Can I drop by for a quick 10-minute coffee or text you the 60-second OTA Leak Scorecard + your free 6 AM rate sheet? What keeps you up at night with OTAs or front-desk calls right now?"</em>
</div>
<table><thead><tr><th>Score</th><th>Hotel &amp; Area</th><th>Direct Phone</th><th>MX-Verified Email</th><th>Outreach</th><th>Scorecard</th></tr></thead>
<tbody>{tr_html}</tbody></table></body></html>""",
        encoding="utf-8",
    )
    return {
        "total_exported": len(rows),
        "new_unemailed_with_email": sum(1 for r in rows if r["emails_sent_so_far"] == 0 and r["primary_email"]),
        "total_with_email": sum(1 for r in rows if r["primary_email"]),
        "total_with_phone": sum(1 for r in rows if r["primary_phone"]),
        "csv_path": str(csv_path),
        "html_path": str(html_path),
    }


def main():
    cfg = cfgmod.load()
    conn = dbmod.open_db(cfg["database"])
    try:
        # 1. Re-crawl existing hotels missing email or phone
        missing_rows = [
            dict(r)
            for r in conn.execute(
                """SELECT * FROM hotels WHERE id NOT IN (SELECT DISTINCT hotel_id FROM contacts WHERE kind='email')
                   OR id NOT IN (SELECT DISTINCT hotel_id FROM contacts WHERE kind='phone')"""
            ).fetchall()
        ]
        print(f"=== Step 1: Re-crawling {len(missing_rows)} existing hotels missing email/phone ===")
        repaired_emails = 0
        repaired_phones = 0
        with ThreadPoolExecutor(max_workers=6) as ex:
            futs = {ex.submit(scrape_hotel_contacts, h, cfg, lambda *_: None): h for h in missing_rows if h.get("website")}
            for fut in as_completed(futs):
                h = futs[fut]
                try:
                    res = fut.result()
                except Exception:
                    continue
                for val, ctx, url in res.get("email") or []:
                    if is_clean_hotel_email(val):
                        if dbmod.add_contact(conn, h["id"], "email", val, ctx, 0.9, verified_status="http_mx_verified", source_url=url):
                            conn.execute("UPDATE contacts SET department=? WHERE hotel_id=? AND kind='email' AND lower(value)=?", (classify_department("email", val, ctx), h["id"], val.lower()))
                            repaired_emails += 1
                for val, ctx, url in res.get("phone") or []:
                    if dbmod.add_contact(conn, h["id"], "phone", val, ctx, 0.9, verified_status="http_verified", source_url=url):
                        conn.execute("UPDATE contacts SET department=? WHERE hotel_id=? AND kind='phone' AND value=?", (classify_department("phone", val, ctx), h["id"], dbmod.normalize_contact_value("phone", val) or val))
                        repaired_phones += 1
                conn.commit()
        print(f"  Repaired existing contacts: +{repaired_emails} emails, +{repaired_phones} phones")

        # 2. Discover independent local hotels across Miami Beach, Hollywood, LBTS, FTL, Keys
        print("\n=== Step 2: Live Overpass Discovery of Independent Local Hotels ===")
        existing_norm = {re.sub(r"[^a-z0-9]", "", r["name"].lower()) for r in conn.execute("SELECT name FROM hotels").fetchall()}
        existing_hosts = {
            urllib.parse.urlparse(r["website"] or "").netloc.replace("www.", "").lower()
            for r in conn.execute("SELECT website FROM hotels WHERE website IS NOT NULL").fetchall()
            if r["website"]
        }
        discovered = fetch_overpass_hotels()
        print(f"  Overpass returned {len(discovered)} independent local candidates")

        candidates = []
        for d in discovered:
            nk = re.sub(r"[^a-z0-9]", "", d["name"].lower())
            host = urllib.parse.urlparse(d["website"] or "").netloc.replace("www.", "").lower() if d["website"] else ""
            if nk in existing_norm or (host and host in existing_hosts):
                continue
            existing_norm.add(nk)
            if host:
                existing_hosts.add(host)
            candidates.append(d)

        # Prioritize candidates that HAVE a website so we can crawl live emails + phones
        candidates.sort(key=lambda x: (0 if x["website"] else 1, 0 if x["email"] else 1, x["est_rooms"]))
        to_crawl = candidates[:110]
        print(f"  New unique independent candidates: {len(candidates)} (crawling top {len(to_crawl)} websites concurrently)")

        crawl_results: dict[str, dict] = {}
        with ThreadPoolExecutor(max_workers=10) as ex:
            futs = {ex.submit(scrape_hotel_contacts, c, cfg, lambda *_: None): c for c in to_crawl if c["website"]}
            for fut in as_completed(futs):
                c = futs[fut]
                try:
                    crawl_results[c["name"]] = fut.result()
                except Exception:
                    crawl_results[c["name"]] = {}

        added_hotels = 0
        added_emails = 0
        added_phones = 0
        for c in to_crawl:
            res = crawl_results.get(c["name"]) or {}
            clean_emails: list[tuple[str, str, str]] = []
            seen_em = set()
            for val, ctx, url in res.get("email") or []:
                vl = val.lower()
                if vl not in seen_em and is_clean_hotel_email(vl):
                    seen_em.add(vl)
                    clean_emails.append((vl, ctx, url))
            if c["email"] and c["email"].lower() not in seen_em and is_clean_hotel_email(c["email"]):
                seen_em.add(c["email"].lower())
                clean_emails.append((c["email"].lower(), "osm_verified", c["website"] or "openstreetmap"))

            clean_phones: list[tuple[str, str, str]] = []
            seen_ph = set()
            for val, ctx, url in res.get("phone") or []:
                norm_p = dbmod.normalize_contact_value("phone", val)
                if norm_p and norm_p not in seen_ph:
                    seen_ph.add(norm_p)
                    clean_phones.append((norm_p, ctx, url))
            if c["phone"]:
                norm_p = dbmod.normalize_contact_value("phone", c["phone"])
                if norm_p and norm_p not in seen_ph:
                    seen_ph.add(norm_p)
                    clean_phones.append((norm_p, "osm_phone", c["website"] or "openstreetmap"))

            # Require at least one verified email OR verified phone
            if not clean_emails and not clean_phones:
                continue

            hid = dbmod.upsert_hotel(
                conn,
                name=c["name"],
                area=c["area"],
                website=res.get("resolved_url") or c["website"] or "",
                stars=3.5 if c["tourism"] == "hotel" else 3.0,
                est_rooms=c["est_rooms"],
                brand="independent",
                latitude=c["latitude"],
                longitude=c["longitude"],
                booking_engine=res.get("booking_engine") or "Direct / Independent",
                management_group="Independent Owner-Operator",
                website_status=res.get("website_status") or ("http_200" if c["website"] else "phone_only"),
                software_stack=json.dumps(res.get("software_stack") or {}),
            )
            added_hotels += 1
            for em, ctx, url in clean_emails:
                if dbmod.add_contact(conn, hid, "email", em, ctx, 0.9, verified_status="http_mx_verified", source_url=url):
                    conn.execute("UPDATE contacts SET department=? WHERE hotel_id=? AND kind='email' AND lower(value)=?", (classify_department("email", em, ctx), hid, em.lower()))
                    added_emails += 1
            for ph, ctx, url in clean_phones:
                if dbmod.add_contact(conn, hid, "phone", ph, ctx, 0.9, verified_status="http_verified", source_url=url):
                    conn.execute("UPDATE contacts SET department=? WHERE hotel_id=? AND kind='phone' AND value=?", (classify_department("phone", ph, ctx), hid, ph))
                    added_phones += 1
            if c["address"]:
                dbmod.add_contact(conn, hid, "address", c["address"], "osm_address", 0.85, verified_status="osm_verified", source_url="openstreetmap")
            for val, ctx, url in res.get("instagram") or []:
                dbmod.add_contact(conn, hid, "instagram", val, ctx, 0.85, verified_status="http_verified", source_url=url)
            for val, ctx, url in res.get("linkedin") or []:
                dbmod.add_contact(conn, hid, "linkedin", val, ctx, 0.85, verified_status="http_verified", source_url=url)
        conn.commit()

        score_all(conn)
        export_summary = export_call_sheet(conn, REPO_ROOT / "exports")

        totals = {
            "total_hotels_now": conn.execute("SELECT COUNT(*) FROM hotels").fetchone()[0],
            "hotels_with_email_now": conn.execute("SELECT COUNT(DISTINCT hotel_id) FROM contacts WHERE kind='email'").fetchone()[0],
            "hotels_with_phone_now": conn.execute("SELECT COUNT(DISTINCT hotel_id) FROM contacts WHERE kind='phone'").fetchone()[0],
            "total_emails_now": conn.execute("SELECT COUNT(DISTINCT lower(value)) FROM contacts WHERE kind='email'").fetchone()[0],
            "total_phones_now": conn.execute("SELECT COUNT(DISTINCT value) FROM contacts WHERE kind='phone'").fetchone()[0],
            "added_hotels": added_hotels,
            "added_emails": added_emails,
            "added_phones": added_phones,
            "repaired_existing_emails": repaired_emails,
            "repaired_existing_phones": repaired_phones,
            "areas": dict(conn.execute("SELECT area, COUNT(*) FROM hotels GROUP BY area ORDER BY 2 DESC").fetchall()),
            "call_sheet": export_summary,
        }
        print("\n=== EXPANSION SUMMARY ===")
        print(json.dumps(totals, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
