"""
Lightweight Stripe Checkout & Webhook verification using Python stdlib only.
Works immediately when STRIPE_SECRET_KEY is configured in environment variables
(supports optional STRIPE_PRICE_CORE_99 / STRIPE_PRICE_PRO_199 / STRIPE_PRICE_PORTFOLIO_399
or automatic inline recurring price_data so zero manual Stripe dashboard setup is needed).
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional, Tuple

TIER_PLANS: Dict[str, Dict[str, Any]] = {
    "core_99": {
        "name": "HotelRateIntel Boutique Core",
        "monthly_price": 99,
        "unit_amount": 9900,
        "price_env": "STRIPE_PRICE_CORE_99",
    },
    "pro_199": {
        "name": "HotelRateIntel Pro Call Desk",
        "monthly_price": 199,
        "unit_amount": 19900,
        "price_env": "STRIPE_PRICE_PRO_199",
    },
    "portfolio_399": {
        "name": "HotelRateIntel Multi-Property Portfolio",
        "monthly_price": 399,
        "unit_amount": 39900,
        "price_env": "STRIPE_PRICE_PORTFOLIO_399",
    },
}


def is_stripe_configured() -> bool:
    return bool((os.environ.get("STRIPE_SECRET_KEY") or "").strip())


def create_checkout_session(
    *,
    tier_id: str,
    customer_email: str = "",
    account_id: Optional[int] = None,
    hotel_name: str = "",
    trial_days: int = 0,
    success_url: str = "https://hotelrateintel.com/portal?billing=success",
    cancel_url: str = "https://hotelrateintel.com/pricing?billing=canceled",
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    secret = (os.environ.get("STRIPE_SECRET_KEY") or "").strip()
    if not secret:
        return None, "Stripe checkout is not yet activated in server environment (STRIPE_SECRET_KEY missing)."
    plan = TIER_PLANS.get(tier_id)
    if not plan:
        return None, f"Unknown paid tier: {tier_id}"

    form: Dict[str, str] = {
        "mode": "subscription",
        "success_url": success_url,
        "cancel_url": cancel_url,
        "allow_promotion_codes": "true",
        "metadata[tier_id]": tier_id,
        "metadata[hotel_name]": hotel_name or "Miami Boutique Hotel",
    }
    if account_id:
        form["metadata[account_id]"] = str(account_id)
        form["client_reference_id"] = str(account_id)
    if customer_email:
        form["customer_email"] = customer_email.strip()
    if trial_days > 0:
        form["subscription_data[trial_period_days]"] = str(int(trial_days))

    price_id = (os.environ.get(plan["price_env"]) or "").strip()
    if price_id:
        form["line_items[0][price]"] = price_id
        form["line_items[0][quantity]"] = "1"
    else:
        form["line_items[0][price_data][currency]"] = "usd"
        form["line_items[0][price_data][unit_amount]"] = str(plan["unit_amount"])
        form["line_items[0][price_data][recurring][interval]"] = "month"
        form["line_items[0][price_data][product_data][name]"] = plan["name"]
        form["line_items[0][quantity]"] = "1"

    encoded = urllib.parse.urlencode(form).encode("utf-8")
    req = urllib.request.Request(
        "https://api.stripe.com/v1/checkout/sessions",
        data=encoded,
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return {"session_id": data.get("id"), "checkout_url": data.get("url")}, None
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:300]
        return None, f"Stripe API error ({exc.code}): {detail}"
    except Exception as exc:
        return None, f"Stripe connection error: {exc}"


def verify_stripe_webhook(raw_body: bytes, sig_header: str, tolerance_seconds: int = 300) -> Tuple[bool, str]:
    secret = (os.environ.get("STRIPE_WEBHOOK_SECRET") or "").strip()
    if not secret:
        return False, "STRIPE_WEBHOOK_SECRET not configured"
    if not sig_header:
        return False, "Missing Stripe-Signature header"
    parts: Dict[str, str] = {}
    for item in sig_header.split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts[k.strip()] = v.strip()
    ts_str = parts.get("t", "")
    v1 = parts.get("v1", "")
    if not ts_str.isdigit() or not v1:
        return False, "Malformed Stripe-Signature header"
    if abs(int(time.time()) - int(ts_str)) > tolerance_seconds:
        return False, "Stripe webhook timestamp outside tolerance"
    signed_payload = f"{ts_str}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, v1):
        return False, "Invalid Stripe webhook signature"
    return True, "ok"
