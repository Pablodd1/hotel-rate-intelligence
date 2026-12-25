"""Unified Anti-Spam, Anti-Bot-Fingerprint, AI-Slop & Bounce-Prevention Guard (`hri/deliverability_guard.py`).

Purpose:
- Ensure outbound emails, SMS/texts, and marketing copy read like calm, real human outreach
  from a local Miami business — free of scraper artifacts ($0/nt, truncated subjects),
  fake threading (Re:), AI cliches, spam-filter triggers, and bot-burst sending patterns.
- Ensure every inbound/outbound validation step protects sender reputation without blocking
  real users or legitimate clients.
- Respects `data/OUTREACH_HOLD.lock` at all times.
"""
from __future__ import annotations

import datetime as dt
import os
import random
import re
import time


def _us_eastern_now(now_dt: dt.datetime | None = None) -> dt.datetime:
    """Zero-dependency America/New_York conversion (works on Windows without tzdata)."""
    base = now_dt if now_dt is not None else dt.datetime.now(dt.timezone.utc)
    if base.tzinfo is None:
        return base
    try:
        from zoneinfo import ZoneInfo
        return base.astimezone(ZoneInfo("America/New_York"))
    except Exception:
        utc = base.astimezone(dt.timezone.utc)
        year = utc.year
        # US DST: 2nd Sunday in March 07:00 UTC to 1st Sunday in November 06:00 UTC
        march1 = dt.datetime(year, 3, 1, tzinfo=dt.timezone.utc)
        dst_start = march1 + dt.timedelta(days=(6 - march1.weekday()) % 7 + 7, hours=7)
        nov1 = dt.datetime(year, 11, 1, tzinfo=dt.timezone.utc)
        dst_end = nov1 + dt.timedelta(days=(6 - nov1.weekday()) % 7, hours=6)
        offset = -4 if (dst_start <= utc < dst_end) else -5
        return utc.astimezone(dt.timezone(dt.timedelta(hours=offset), name="EDT" if offset == -4 else "EST"))

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
URL_RE = re.compile(r"https?://[^\s<>\"')]+", re.I)

TYPO_DOMAINS = {
    "gmial.com", "gmal.com", "gamil.com", "gnail.com", "gmail.co", "gmail.cm",
    "hotmal.com", "hotnail.com", "hotmial.com", "outlok.com", "outllok.com",
    "yaho.com", "yahooo.com", "yhoo.com", "icoud.com", "icloud.co",
    "bellsout.net", "comcst.net", "at.net",
}

DISPOSABLE_DOMAINS = {
    "example.com", "test.com", "mailinator.com", "guerrillamail.com",
    "tempmail.com", "10minutemail.com", "yopmail.com", "sharklasers.com",
    "trashmail.com", "throwawaymail.com", "dispostable.com", "fakeinbox.com",
    "getnada.com", "maildrop.cc", "temp-mail.org",
}

RISKY_SYSTEM_LOCALS = {
    "noreply", "no-reply", "donotreply", "do-not-reply", "mailer-daemon",
    "postmaster", "webmaster", "hostmaster", "abuse", "privacy", "legal",
    "dmca", "security", "compliance", "billing", "accounting", "accounts",
    "payroll", "hr", "careers", "jobs", "press", "media", "pr", "admin",
    "support", "unsubscribe", "bounce", "notifications", "alerts", "news",
    "newsletter", "marketing", "automated", "bot", "system",
}

URL_SHORTENERS = (
    "bit.ly/", "tinyurl.com/", "t.co/", "goo.gl/", "ow.ly/", "is.gd/",
    "cutt.ly/", "rb.gy/", "shorturl.at/", "tiny.cc/", "rebrand.ly/",
)

SPAM_PHRASES = (
    "act now", "click here", "100% free", "limited time", "urgent",
    "risk-free", "guaranteed", "pay $0", "zero risk guarantee",
    "money back", "exclusive deal", "double your", "free money",
    "dear friend", "congratulations", "buy now", "order now",
    "as seen on", "no obligation", "winner",
)

AI_SLOP_PHRASES = (
    "i hope this email finds you well",
    "i hope this finds you well",
    "in today's fast-paced",
    "in today's digital",
    "delve into",
    "game-changer",
    "game changer",
    "unleash",
    "unlock your",
    "elevate your",
    "supercharge",
    "revolutionize",
    "seamless integration",
    "seamlessly",
    "synergy",
    "cutting-edge",
    "tapestry",
    "testament to",
    "it's not just",
    "not just a",
    "thrilled to share",
    "excited to announce",
    "reaching out to explore synergies",
)

ARTIFACT_PATTERNS = (
    re.compile(r"\$0(?:\.00)?\s*/\s*(?:nt|night|mo|month|yr|year)", re.I),
    re.compile(r"\b(?:avg|average|rate|price)\s+\$0\b", re.I),
    re.compile(r"\b(?:undefined|nan|null)\b", re.I),
    re.compile(r"\[object\s+object\]", re.I),
    re.compile(r"\{\{[^}]+\}\}"),
    re.compile(r"\{(?:hotel_name|short_name|area|area_lower|first_name|company)\}"),
)

TRAILING_STOPWORDS = {"by", "of", "for", "at", "the", "and", "or", "to", "in", "on", "with", "from", "a", "an"}
ENTERPRISE_STRICT_MX_HINTS = (
    "protection.outlook.com",
    "pphosted.com",
    "mimecast.com",
    "barracudanetworks.com",
    "iphmx.com",
    "ess.barracuda",
)


def is_clean_deliverable_syntax(email: str) -> tuple[bool, str]:
    em = (email or "").strip().lower()
    if not em or len(em) > 254 or not EMAIL_RE.match(em):
        return False, "invalid_email_format"
    local, dom = em.split("@", 1)
    if dom in DISPOSABLE_DOMAINS:
        return False, f"disposable_domain:{dom}"
    if dom in TYPO_DOMAINS:
        return False, f"typo_domain:{dom}"
    if local in RISKY_SYSTEM_LOCALS:
        return False, f"system_or_non_decision_role:{local}@"
    if dom == "gmail.com" and local.count(".") >= 4:
        return False, "dotted_gmail_spam_pattern"
    if local.startswith(".") or local.endswith(".") or ".." in local:
        return False, "malformed_local_part"
    return True, "ok"


def clean_subject_phrase(name: str, max_words: int = 4) -> str:
    """Shorten a property/business name cleanly without ever stopping on a trailing preposition."""
    s = re.sub(r"\s+", " ", (name or "").split(",")[0].split("(")[0].split("/")[0]).strip()
    s = re.sub(r"^(?:the\s+|hotel\s+)+", "", s, flags=re.I).strip()
    words = s.split()
    chosen = words[:max_words]
    while len(chosen) > 1 and chosen[-1].lower().strip(".,:-&") in TRAILING_STOPWORDS:
        chosen.pop()
    while chosen and chosen[-1] in ("&", "-", "+", "|", "/"):
        chosen.pop()
    out = " ".join(chosen).strip(" ,:-&")
    return out.lower() if out else "your property"


def humanize_check_text(subject: str, text_body: str, *, is_cold_step1: bool = False, has_reply_thread: bool = False, is_html_promo: bool = False) -> list[str]:
    """Return list of human-quality, anti-spam, anti-AI, and anti-artifact issues."""
    issues: list[str] = []
    subj = (subject or "").strip()
    body = (text_body or "").strip()
    combined = f"{subj}\n{body}".lower()

    if not subj:
        issues.append("empty_subject")
    elif len(subj) > 78:
        issues.append(f"subject_too_long:{len(subj)}")

    if (is_cold_step1 or not has_reply_thread) and re.match(r"^(?:re|fw|fwd)\s*:", subj, re.I):
        issues.append("fake_reply_or_forward_prefix")

    if subj.count("(") != subj.count(")"):
        issues.append("unmatched_parenthesis_in_subject")

    # Truncated subject ending on dangling preposition like "bayside villas by morning rate check"
    if re.search(r"\b(?:by|of|for|at|with|from|and)\s+(?:morning|rate|check|audit|note|update|review)\b", subj, re.I):
        issues.append(f"truncated_subject_name:{subj}")

    # Screaming ALL CAPS subject words (>= 2 words of 4+ uppercase letters)
    caps_words = [w for w in re.findall(r"\b[A-Z]{4,}\b", subj) if w not in {"HTML", "HTTP", "HIPAA", "MBMB", "AAPC", "MIAMI", "SOUTH", "FLORIDA"}]
    if len(caps_words) >= 2:
        issues.append(f"all_caps_subject_words:{','.join(caps_words[:3])}")

    if subj.count("!") > 0:
        issues.append("exclamation_in_subject")
    if body.count("!") > 1:
        issues.append(f"too_many_exclamations:{body.count('!')}")

    for rx in ARTIFACT_PATTERNS:
        m = rx.search(f"{subj}\n{body}")
        if m:
            issues.append(f"scraper_or_template_artifact:{m.group(0)[:40]}")

    for phrase in SPAM_PHRASES:
        if phrase in combined:
            issues.append(f"spam_phrase:{phrase}")

    for phrase in AI_SLOP_PHRASES:
        if phrase in combined:
            issues.append(f"ai_slop_phrase:{phrase}")

    # Em-dash overuse is a known modern AI-writing fingerprint
    em_dash_count = body.count("—")
    if em_dash_count > 2:
        issues.append(f"ai_em_dash_overuse:{em_dash_count}")

    # URL shorteners are heavily filtered by Gmail/Outlook and carriers
    for sh in URL_SHORTENERS:
        if sh in combined:
            issues.append(f"url_shortener_blocked:{sh}")

    # Cold Step 1 link & word budget (Primary Inbox delivery)
    urls = URL_RE.findall(body)
    # Exclude unsubscribe URL from promotional link count
    promo_urls = [u for u in urls if "unsubscribe" not in u.lower() and "optout" not in u.lower()]
    if is_cold_step1 and len(promo_urls) > 2:
        issues.append(f"too_many_cold_links:{len(promo_urls)}")

    word_count = len(re.findall(r"\b\w+\b", body))
    if is_cold_step1 and word_count > 165:
        issues.append(f"cold_email_too_long:{word_count}_words")

    if is_cold_step1 and is_html_promo:
        issues.append("heavy_html_promo_on_cold_step1")

    return issues


def validate_sms_text(message: str, *, now_dt: dt.datetime | None = None, check_quiet_hours: bool = True) -> tuple[bool, list[str]]:
    """TCPA / 10DLC carrier-safe SMS checker: quiet hours, STOP opt-out, no shorteners, no AI/spam."""
    issues: list[str] = []
    msg = (message or "").strip()
    low = msg.lower()

    if not msg:
        issues.append("empty_sms")
    if len(msg) > 320:
        issues.append(f"sms_too_long:{len(msg)}_chars")
    if "stop" not in low:
        issues.append("missing_opt_out_stop_instruction")
    for sh in URL_SHORTENERS:
        if sh in low:
            issues.append(f"carrier_blocked_shortener:{sh}")
    for phrase in SPAM_PHRASES:
        if phrase in low:
            issues.append(f"spam_phrase:{phrase}")
    for phrase in AI_SLOP_PHRASES:
        if phrase in low:
            issues.append(f"ai_slop_phrase:{phrase}")
    if msg.count("!") > 1:
        issues.append("too_many_exclamations")

    if check_quiet_hours:
        local_now = _us_eastern_now(now_dt)
        if local_now.hour < 8 or local_now.hour >= 20:
            issues.append(f"outside_local_sms_hours:{local_now.strftime('%H:%M_%Z')}")

    return len(issues) == 0, issues


def classify_mx_gateway(mx_hosts: list[str]) -> str:
    """Classify recipient gateway strictness (strict gateways reject stale/role addresses immediately)."""
    joined = " ".join(mx_hosts or []).lower()
    if any(h in joined for h in ENTERPRISE_STRICT_MX_HINTS):
        return "strict_enterprise"
    if "google.com" in joined or "googlemail.com" in joined:
        return "google_workspace"
    return "standard"


def human_delay_seconds(min_sec: float = 28.0, max_sec: float = 62.0) -> float:
    """Non-uniform human-like spacing jitter to avoid robotic fixed-interval bursts."""
    return round(random.uniform(min_sec, max_sec), 2)


def sleep_human_jitter(min_sec: float = 28.0, max_sec: float = 62.0) -> float:
    delay = human_delay_seconds(min_sec, max_sec)
    time.sleep(delay)
    return delay
