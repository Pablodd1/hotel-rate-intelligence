# HotelRateIntel — Marketing Director Launch & Advertising Readiness Status

**Last Audited:** December 8, 2026 (`hotelrateintel.com`)

## 1. Mission, Target Population & Monetization Funnel
- **Mission:** Give independent 15–75 room boutique hotels automated 6:00 AM multi-OTA parity protection, Suite-vs-Suite equivalency, and OOO/OOS AI auto-pricing at `$99/mo` flat (vs. `$400–$700/mo` annual enterprise suites).
- **Target Population:** General Managers, Owners, Reservations Managers, and Night Audit leads in MiMo/79th St, North Beach, Mid-Beach, South Beach, and Wynwood/Downtown Miami (plus multi-property groups).
- **Verified Live Funnel:**
  1. **Zero-Friction Lead/Demo:** 1-field **7-Day Free 6 AM Sheet Trial** (`#free-trial`), interactive **Live Hotel Auditor** (`/api/audit/run`), **Voice Concierge**, and `/portal?demo_hotel=23` live workspace.
  2. **Direct Contact:** 15-min walkthrough scheduler, Miami desk callback (`/api/public/callback`), WhatsApp/SMS/Call (`+1 (786) 970-8366`), Telegram `@OKjasbot`.
  3. **Paid Tiers (`hri/billing.py`):** `$0/mo` Free Starter (3 comps) · **`$99/mo` Core** (`$49` Month 1 intro) · `$199/mo` Pro (+ Overnight Call Desk & instant alerts) · `$399/mo` Portfolio (up to 5 properties).

## 2. Verified Live Readiness (Technical & Marketing Assets)
- **Live Market Proof:** **49 Miami hotels**, **44 live quotes** (`$326/nt` avg BAR), **29 active OTA undercuts** (`65.9%`), **25–30 named decision-makers**, **39 MX-verified emails**, **47–49 verified phones** (`api/snapshot_market_research.json`, `data/hri.db`).
- **DNS & Email Deliverability:** `hotelrateintel.com` has live MX, SPF, DMARC, `send.hotelrateintel.com` MX/SPF, and `resend._domainkey` DKIM verified. `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and Neon `DATABASE_URL` are live in Vercel Production.
- **`/api/public/landing` Fixed:** Patched `serverless_app.py` to return live `market_summary` (`metrics`) and `corridors` instead of `{}`/`[]`.
- **Ad & Conversion Attribution Ready:** `frontend/src/lib/analytics.ts` captures `utm_*`, `gclid`, and `fbclid`, dynamically loads GA4 (`VITE_GA4_MEASUREMENT_ID`) + Meta Pixel (`VITE_META_PIXEL_ID`), and fires `ViewContent`, `StartTrial`, `Schedule`, `Lead`, and `InitiateCheckout` strictly on confirmed HTTP 2xx API success.
- **Media & Local AI:** Stitched 30s presenter reel + email poster live; `ollama` (`qwen2.5:3b`) installed locally for `$0` pitch polish.

## 3. Remaining User-Only Actions Before Paid Ads & Full Automation
1. **Stripe Paid Checkout Keys (Vercel Env):** Add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_PRICE_CORE_99` / `STRIPE_PRICE_PRO_199` / `STRIPE_PRICE_PORTFOLIO_399` in Vercel (`https://vercel.com/pablos-projects-0f79dff2/hotel-rate-intelligence/settings/environment-variables`) from `https://dashboard.stripe.com/apikeys`.
2. **Ad Pixels (Vercel Env):** Add `VITE_GA4_MEASUREMENT_ID` (from `https://analytics.google.com/`) and `VITE_META_PIXEL_ID` (from `https://business.facebook.com/events_manager2`) in Vercel and redeploy so Vite bakes them into the bundle.
3. **Secondary Cold Outreach Domain (Namecheap -> Resend):** Register a lookalike outreach domain (e.g., `tryhotelrateintel.com`) at `https://www.namecheap.com/domains/registration/` and verify it at `https://resend.com/domains` before high-volume cold blasts.
4. **Dedicated Social Profiles + Google Business Review URL:** Create HotelRateIntel LinkedIn Page & Instagram handle, connect to Buffer (`https://publish.buffer.com/`) to schedule the 3 staged Ideas, and share the Google Business Profile Review link (`https://business.google.com/`).
5. **Optional Automated SMS/Voice:** Add `TELNYX_API_KEY` or `TWILIO_*` + `VAPI_API_KEY` (`https://console.twilio.com/` / `https://dashboard.vapi.ai/`) if scaling automated SMS/voice beyond `mailto:`/`wa.me`.
