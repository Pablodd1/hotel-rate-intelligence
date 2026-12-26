"""
Cloud PostgreSQL persistence layer for HotelRateIntel (Neon / Supabase / Railway Postgres).

Activates automatically whenever DATABASE_URL, POSTGRES_URL, or SUPABASE_DB_URL is set.
Gracefully returns None / False when running without a cloud database configured so local
dev and demo sandboxes continue working seamlessly.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any, Dict, List, Optional, Tuple

_SCHEMA_INITIALIZED = False


def get_database_url() -> str:
    return (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("SUPABASE_DB_URL")
        or ""
    ).strip()


def is_db_configured() -> bool:
    return bool(get_database_url())


def _connect():
    url = get_database_url()
    if not url:
        return None
    import psycopg
    from psycopg.rows import dict_row

    # Ensure SSL for managed cloud Postgres (Neon / Supabase) if not explicitly specified
    if "localhost" not in url and "127.0.0.1" not in url and "sslmode=" not in url:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}sslmode=require"
    return psycopg.connect(url, row_factory=dict_row, connect_timeout=8)


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return f"pbkdf2_sha256${salt_hex}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, expected_hex = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        candidate = _hash_password(password, salt_hex).split("$", 2)[2]
        return hmac.compare_digest(candidate, expected_hex)
    except Exception:
        return False


def ensure_schema() -> bool:
    global _SCHEMA_INITIALIZED
    if not is_db_configured():
        return False
    if _SCHEMA_INITIALIZED:
        return True
    conn = _connect()
    if conn is None:
        return False
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_accounts (
                        id SERIAL PRIMARY KEY,
                        username TEXT UNIQUE NOT NULL,
                        email TEXT NOT NULL,
                        password_hash TEXT NOT NULL,
                        hotel_name TEXT NOT NULL,
                        area TEXT NOT NULL DEFAULT 'Miami Beach',
                        primary_hotel_id INTEGER NOT NULL DEFAULT 23,
                        tier TEXT NOT NULL DEFAULT 'free',
                        monthly_price INTEGER NOT NULL DEFAULT 0,
                        billing_status TEXT NOT NULL DEFAULT 'free',
                        stripe_customer_id TEXT,
                        stripe_subscription_id TEXT,
                        alert_phone TEXT DEFAULT '',
                        alert_email TEXT DEFAULT '',
                        brief_time TEXT DEFAULT '06:00',
                        created_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_sessions (
                        token TEXT PRIMARY KEY,
                        account_id INTEGER NOT NULL REFERENCES hri_accounts(id) ON DELETE CASCADE,
                        created_at BIGINT NOT NULL,
                        expires_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_room_ops (
                        account_id INTEGER PRIMARY KEY REFERENCES hri_accounts(id) ON DELETE CASCADE,
                        ops_json TEXT NOT NULL,
                        updated_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_competitor_tags (
                        id SERIAL PRIMARY KEY,
                        account_id INTEGER NOT NULL REFERENCES hri_accounts(id) ON DELETE CASCADE,
                        hotel_id INTEGER NOT NULL,
                        tag TEXT NOT NULL,
                        note TEXT DEFAULT '',
                        created_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_daily_snapshots (
                        id SERIAL PRIMARY KEY,
                        snapshot_date TEXT UNIQUE NOT NULL,
                        hotels_json TEXT NOT NULL,
                        created_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_inquiries (
                        id SERIAL PRIMARY KEY,
                        name TEXT,
                        hotel_name TEXT,
                        phone TEXT,
                        email TEXT,
                        role TEXT,
                        preferred_channel TEXT,
                        notes TEXT,
                        hotel_id INTEGER,
                        created_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_email_optouts (
                        email TEXT PRIMARY KEY,
                        reason TEXT NOT NULL DEFAULT 'unsubscribed',
                        detail TEXT NOT NULL DEFAULT '',
                        created_at BIGINT NOT NULL
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hri_usage_events (
                        id SERIAL PRIMARY KEY,
                        account_id INTEGER REFERENCES hri_accounts(id) ON DELETE SET NULL,
                        event_type TEXT NOT NULL,
                        path TEXT NOT NULL DEFAULT '',
                        meta_json TEXT NOT NULL DEFAULT '{}',
                        created_at BIGINT NOT NULL
                    );
                    """
                )
        _SCHEMA_INITIALIZED = True
        return True
    finally:
        conn.close()


def _public_account(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": int(row["id"]),
        "username": row["username"],
        "email": row["email"],
        "display_name": row["hotel_name"],
        "hotel_name": row["hotel_name"],
        "area": row["area"],
        "primary_hotel_id": int(row["primary_hotel_id"]),
        "tier": row["tier"],
        "monthly_price": int(row["monthly_price"]),
        "billing_status": row["billing_status"],
        "alert_phone": row.get("alert_phone") or "",
        "alert_email": row.get("alert_email") or row["email"],
        "brief_time": row.get("brief_time") or "06:00",
    }


def register_account(
    *,
    username: str,
    email: str,
    password: str,
    hotel_name: str,
    area: str,
    primary_hotel_id: int,
    tier: str,
    monthly_price: int,
) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
    """Returns (account_dict, session_token, error_msg)."""
    if not ensure_schema():
        return None, None, "Database not configured"
    now = int(time.time())
    uname = username.strip().lower()
    em = email.strip().lower()
    pw_hash = _hash_password(password)
    tok = f"hri_{secrets.token_urlsafe(32)}"
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM hri_accounts WHERE lower(username) = %s", (uname,))
                if cur.fetchone():
                    return None, None, "That username is already registered. Please sign in or choose another username."
                cur.execute(
                    """
                    INSERT INTO hri_accounts
                      (username, email, password_hash, hotel_name, area, primary_hotel_id,
                       tier, monthly_price, billing_status, alert_email, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (
                        uname,
                        em,
                        pw_hash,
                        hotel_name.strip() or f"Hotel #{primary_hotel_id}",
                        area.strip() or "Miami Beach",
                        int(primary_hotel_id),
                        tier,
                        int(monthly_price),
                        "free" if monthly_price == 0 else "pending_checkout",
                        em,
                        now,
                    ),
                )
                row = cur.fetchone()
                cur.execute(
                    "INSERT INTO hri_sessions (token, account_id, created_at, expires_at) VALUES (%s, %s, %s, %s)",
                    (tok, row["id"], now, now + 30 * 86400),
                )
        return _public_account(row), tok, None
    finally:
        conn.close()


def authenticate_account(username_or_email: str, password: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    if not ensure_schema():
        return None, None
    ident = username_or_email.strip().lower()
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM hri_accounts WHERE lower(username) = %s OR lower(email) = %s LIMIT 1",
                    (ident, ident),
                )
                row = cur.fetchone()
                if not row or not _verify_password(password, row["password_hash"]):
                    return None, None
                tok = f"hri_{secrets.token_urlsafe(32)}"
                cur.execute(
                    "INSERT INTO hri_sessions (token, account_id, created_at, expires_at) VALUES (%s, %s, %s, %s)",
                    (tok, row["id"], now, now + 30 * 86400),
                )
        return _public_account(row), tok
    finally:
        conn.close()


def get_account_by_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or not token.startswith("hri_") or not ensure_schema():
        return None
    now = int(time.time())
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT a.* FROM hri_sessions s
                JOIN hri_accounts a ON a.id = s.account_id
                WHERE s.token = %s AND s.expires_at > %s
                LIMIT 1
                """,
                (token, now),
            )
            row = cur.fetchone()
            return _public_account(row) if row else None
    finally:
        conn.close()


def update_account_billing(
    *,
    account_id: Optional[int] = None,
    email: Optional[str] = None,
    tier: str,
    monthly_price: int,
    billing_status: str,
    stripe_customer_id: Optional[str] = None,
    stripe_subscription_id: Optional[str] = None,
) -> bool:
    if not ensure_schema():
        return False
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                if account_id:
                    cur.execute(
                        """
                        UPDATE hri_accounts
                        SET tier = %s, monthly_price = %s, billing_status = %s,
                            stripe_customer_id = COALESCE(%s, stripe_customer_id),
                            stripe_subscription_id = COALESCE(%s, stripe_subscription_id)
                        WHERE id = %s
                        """,
                        (tier, int(monthly_price), billing_status, stripe_customer_id, stripe_subscription_id, int(account_id)),
                    )
                    return cur.rowcount > 0
                if email:
                    cur.execute(
                        """
                        UPDATE hri_accounts
                        SET tier = %s, monthly_price = %s, billing_status = %s,
                            stripe_customer_id = COALESCE(%s, stripe_customer_id),
                            stripe_subscription_id = COALESCE(%s, stripe_subscription_id)
                        WHERE lower(email) = %s
                        """,
                        (tier, int(monthly_price), billing_status, stripe_customer_id, stripe_subscription_id, email.strip().lower()),
                    )
                    return cur.rowcount > 0
                if stripe_subscription_id:
                    cur.execute(
                        """
                        UPDATE hri_accounts
                        SET tier = %s, monthly_price = %s, billing_status = %s
                        WHERE stripe_subscription_id = %s
                        """,
                        (tier, int(monthly_price), billing_status, stripe_subscription_id),
                    )
                    return cur.rowcount > 0
        return False
    finally:
        conn.close()


def get_room_ops(account_id: int) -> Optional[Dict[str, Any]]:
    if not ensure_schema():
        return None
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT ops_json FROM hri_room_ops WHERE account_id = %s", (int(account_id),))
            row = cur.fetchone()
            return json.loads(row["ops_json"]) if row else None
    finally:
        conn.close()


def save_room_ops(account_id: int, ops_payload: Dict[str, Any]) -> bool:
    if not ensure_schema():
        return False
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_room_ops (account_id, ops_json, updated_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (account_id)
                    DO UPDATE SET ops_json = EXCLUDED.ops_json, updated_at = EXCLUDED.updated_at
                    """,
                    (int(account_id), json.dumps(ops_payload), now),
                )
        return True
    finally:
        conn.close()


def list_tags(account_id: int) -> List[Dict[str, Any]]:
    if not ensure_schema():
        return []
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, hotel_id, tag, note, created_at FROM hri_competitor_tags WHERE account_id = %s ORDER BY created_at DESC LIMIT 100",
                (int(account_id),),
            )
            return [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()


def save_tag(account_id: int, hotel_id: int, tag: str, note: str = "") -> Optional[Dict[str, Any]]:
    if not ensure_schema():
        return None
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_competitor_tags (account_id, hotel_id, tag, note, created_at)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id, hotel_id, tag, note, created_at
                    """,
                    (int(account_id), int(hotel_id), tag.strip(), note.strip(), now),
                )
                return dict(cur.fetchone())
    finally:
        conn.close()


def save_daily_snapshot(snapshot_date: str, hotels: List[Dict[str, Any]]) -> bool:
    if not ensure_schema():
        return False
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_daily_snapshots (snapshot_date, hotels_json, created_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (snapshot_date)
                    DO UPDATE SET hotels_json = EXCLUDED.hotels_json, created_at = EXCLUDED.created_at
                    """,
                    (snapshot_date, json.dumps(hotels), now),
                )
        return True
    finally:
        conn.close()


def get_latest_daily_snapshot() -> Optional[Tuple[str, List[Dict[str, Any]]]]:
    if not ensure_schema():
        return None
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT snapshot_date, hotels_json FROM hri_daily_snapshots ORDER BY snapshot_date DESC LIMIT 1"
            )
            row = cur.fetchone()
            if not row:
                return None
            return str(row["snapshot_date"]), json.loads(row["hotels_json"])
    finally:
        conn.close()


def list_active_brief_accounts() -> List[Dict[str, Any]]:
    if not ensure_schema():
        return []
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM hri_accounts ORDER BY id ASC")
            return [_public_account(r) for r in cur.fetchall()]
    finally:
        conn.close()


def save_inquiry(
    *,
    name: str,
    hotel_name: str,
    phone: str,
    email: str,
    role: str,
    preferred_channel: str,
    notes: str,
    hotel_id: Optional[int],
) -> bool:
    if not ensure_schema():
        return False
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_inquiries
                      (name, hotel_name, phone, email, role, preferred_channel, notes, hotel_id, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (name, hotel_name, phone, email, role, preferred_channel, notes, hotel_id, now),
                )
        return True
    finally:
        conn.close()


def record_email_optout(*, email: str, reason: str = "unsubscribed", detail: str = "") -> bool:
    """Persist 1-click unsubscribes, spam complaints, and bounces to Cloud Postgres."""
    em = (email or "").strip().lower()
    if not em or "@" not in em:
        return False
    if not ensure_schema():
        return False
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_email_optouts (email, reason, detail, created_at)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (email) DO UPDATE
                    SET reason = EXCLUDED.reason,
                        detail = EXCLUDED.detail
                    """,
                    (em, (reason or "unsubscribed")[:64], (detail or "")[:240], now),
                )
        return True
    finally:
        conn.close()


def list_email_optouts(limit: int = 500) -> List[Dict[str, Any]]:
    """Return persisted opt-outs and webhook bounces from Cloud Postgres for local pre-send sync."""
    if not ensure_schema():
        return []
    lim = min(max(1, int(limit)), 2000)
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT email, reason, detail, created_at FROM hri_email_optouts ORDER BY created_at DESC LIMIT %s",
                (lim,),
            )
            return [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()


def record_usage_event(
    *,
    account_id: Optional[int],
    event_type: str,
    path: str = "",
    meta: Optional[Dict[str, Any]] = None,
) -> bool:
    """Persist lightweight portal/account usage events to Cloud Postgres."""
    if not ensure_schema():
        return False
    now = int(time.time())
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hri_usage_events (account_id, event_type, path, meta_json, created_at)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        int(account_id) if account_id is not None else None,
                        (event_type or "portal_view")[:64],
                        (path or "")[:180],
                        json.dumps(meta or {})[:1000],
                        now,
                    ),
                )
        return True
    except Exception:
        return False
    finally:
        conn.close()


def list_accounts_with_usage(limit: int = 100) -> List[Dict[str, Any]]:
    """Return registered accounts with total usage event counts and last activity timestamp."""
    if not ensure_schema():
        return []
    lim = min(max(1, int(limit)), 500)
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT a.*,
                       COUNT(u.id) AS usage_events,
                       MAX(u.created_at) AS last_active_at
                FROM hri_accounts a
                LEFT JOIN hri_usage_events u ON u.account_id = a.id
                GROUP BY a.id
                ORDER BY a.created_at DESC
                LIMIT %s
                """,
                (lim,),
            )
            rows = []
            for r in cur.fetchall():
                pub = _public_account(r)
                pub["created_at"] = int(r["created_at"]) if r.get("created_at") else 0
                pub["usage_events"] = int(r.get("usage_events") or 0)
                pub["last_active_at"] = int(r["last_active_at"]) if r.get("last_active_at") else 0
                rows.append(pub)
            return rows
    except Exception:
        return []
    finally:
        conn.close()


def get_demo_usage_summary() -> Dict[str, Any]:
    """Summarize anonymous free demo portal usage and recent visits from hri_usage_events."""
    if not ensure_schema():
        return {"total_views": 0, "views_24h": 0, "views_7d": 0, "by_hotel": [], "recent": []}
    now = int(time.time())
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT COUNT(*) AS total_views,
                       SUM(CASE WHEN created_at >= %s THEN 1 ELSE 0 END) AS views_24h,
                       SUM(CASE WHEN created_at >= %s THEN 1 ELSE 0 END) AS views_7d
                FROM hri_usage_events
                WHERE event_type = 'demo_portal_view'
                """,
                (now - 86400, now - 7 * 86400),
            )
            agg = cur.fetchone() or {}
            cur.execute(
                """
                SELECT meta_json, created_at
                FROM hri_usage_events
                WHERE event_type = 'demo_portal_view'
                ORDER BY created_at DESC
                LIMIT 100
                """
            )
            rows = cur.fetchall() or []
            by_hotel: Dict[str, int] = {}
            recent = []
            for r in rows:
                try:
                    meta = json.loads(r.get("meta_json") or "{}")
                except Exception:
                    meta = {}
                key = str(meta.get("hotel_name") or f"Hotel #{meta.get('hotel_id') or '?'}")
                by_hotel[key] = by_hotel.get(key, 0) + 1
                if len(recent) < 15:
                    recent.append({
                        "hotel_id": meta.get("hotel_id"),
                        "hotel_name": key,
                        "tier": meta.get("tier") or "pro_199",
                        "created_at": int(r["created_at"]) if r.get("created_at") else 0,
                    })
            top_hotels = sorted(
                [{"hotel_name": k, "views": v} for k, v in by_hotel.items()],
                key=lambda x: -x["views"],
            )[:10]
            return {
                "total_views": int(agg.get("total_views") or 0),
                "views_24h": int(agg.get("views_24h") or 0),
                "views_7d": int(agg.get("views_7d") or 0),
                "by_hotel": top_hotels,
                "recent": recent,
            }
    except Exception:
        return {"total_views": 0, "views_24h": 0, "views_7d": 0, "by_hotel": [], "recent": []}
    finally:
        conn.close()


def delete_test_email_optout(email: str) -> bool:
    """Delete ONLY synthetic @example.com smoke-test opt-out rows; real opt-outs are immutable."""
    em = (email or "").strip().lower()
    if not em.endswith("@example.com"):
        return False
    if not ensure_schema():
        return False
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM hri_email_optouts WHERE email = %s", (em,))
        return True
    finally:
        conn.close()
