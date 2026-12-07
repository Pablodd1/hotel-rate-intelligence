# HotelRateIntel — Independent Marketing & Client Acquisition Execution Spec

> **Handoff Context:** Created so a dedicated agent chat inside `C:\Users\jasme\hotel-rate-intelligence` can execute independently with zero lost context from the cross-portfolio marketing strategy session.

---

## 1. Verified Baseline (Already Built & Live on `https://hotelrateintel.com`)

* **Live Product & Market Dataset:**
  * React frontend (`frontend/` -> `dashboard/app/`) + Python WSGI/HTTP engine (`serverless_app.py`, `hri/`).
  * **49 verified Miami boutique hotels** (`45` Hot, `3` Warm, `30` named leaders, `44` live Xotelo quotes averaging `$307/nt`, `29` active OTA undercuts, `125` MX-verified emails, `49` phones) in `data/hri.db` & `api/snapshot_leads.json`.
  * Interactive `/` site (`WebsitePage.tsx`), live `/audit?hotel_id=N` 1-page printable audit, `VoiceConcierge`, `/portal?demo_hotel=`, Neighbor GM Referral Credit loop (`$99` credit), and subtle 3-way ecosystem links to **AI Dynamic Pro** (`https://www.aidynamic.pro`) and **MBMB** (`https://medicalbillingmb.com`).
* **20-Step Outbound Engine (`hri/campaign_engine.py`) & Multi-Channel Engine (`hri/outreach_engine.py`):**
  * Supports **Resend** primary (`RESEND_API_KEY` verified present in Vercel Production + `config.json`), RFC 8058 unsubscribe, 48h minimum spacing, 3% bounce kill-switch, and local **$0 Ollama fallback (`ollama/qwen2.5:7b` on `localhost:11434`)** in `hri/ai_engine.py`.
* **Vercel Env Vars Verified Present:** `RESEND_API_KEY`, Neon Postgres `DATABASE_URL` / `POSTGRES_*`.
* **Local Gaps / Needed From User:**
  * `config.json` currently has `"physical_address": "North Miami, FL 33161"` (while `campaign_engine.py` uses `"401 69th St, Miami Beach, FL 33141"`) and empty `sender_phone`, `telegram.bot_token`, `telegram.chat_id`, `twilio_*`, and `vapi_*` (`sms`, `whatsapp`, `voice`, and `telegram` report `ready: false`).
  * `scripts/e2e_smoke_test.py` expects `/index.html` to return `200` on local `run.py dashboard`, which currently returns `404` in `hri/server.py` (Vercel production `/` returns `200` cleanly).
  * No dedicated HotelRateIntel Instagram/LinkedIn accounts connected to Buffer/Content360 yet (`GO_TO_MARKET_AND_LAUNCH_PLAN.md` notes 3 launch Ideas staged in Buffer awaiting dedicated HRI channels).
  * No Google Business Profile review link wired into `WebsitePage.tsx` yet.

---

## 2. Target Population, Offers & Psychology

* **Audience:** General Managers, Owners, Reservations Managers, and Night Audit leads at **15–75 room independent Miami boutiques** (MiMo/79th St, North Beach, Mid-Beach, South Beach Art Deco, plus multi-property groups like Yurbban & SBG/Think).
* **Core Anchors:**
  * **Pricing:** `$0/mo` Free Starter (3 comps) · **`$99/mo` Boutique Core** (`$49` Month 1 intro · `$3.30/day`, <1/3 of 1 room night vs. Lighthouse `$400–$700/mo` annual lock-in) · `$199/mo` Pro (+ Overnight Courtesy Desk & instant SMS/WhatsApp alerts) · `$399/mo` Portfolio (up to 5 hotels).
  * **Psychology:** Immediate Competitor Loss Aversion (`Agoda`/`Vio.com` undercutting their Direct BAR by `$18–$55/night`) + Zero-Friction 7-Day Free 6 AM Brief Trial.

---

## 3. Brainstormed Features & Next Execution Specs (Build in This Repo)

### Spec 1: Instant Public `/` "See Tonight's OTA Leaks" -> Zero-Friction 7-Day Trial Hook
* Enhance the `/` hero/auditor flow in `WebsitePage.tsx` so any visiting GM can:
  1. Type or select their hotel -> immediately see tonight's Direct BAR vs. Agoda/Vio/Booking.com undercut `$` gap.
  2. Enter **just Email or WhatsApp** (`"Send Me Tomorrow's 6 AM Sheet Free for 7 Days"`) without filling out a full username/password/tier account registration form first -> logs lead + triggers instant Resend audit email + Telegram alert.

### Spec 2: Config Alignment, Local `$0` Ollama Pitch Polish & Safe Smoke Fix
* Align `config.json` `physical_address` (`"401 69th St, Miami Beach, FL 33141"`) and `sender_phone` (`"+1 (786) 970-8366"`), and wire `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (copyable from `ai-dynamics-v2` Vercel or `@BotFather`).
* Pull local Ollama (`ollama pull qwen2.5:3b` or `qwen2.5:7b`) and verify `hri/ai_engine.py` generates `$0` custom pitches offline.
* Add `"/index.html"` to `hri/server.py` line 321 static route tuple so `python scripts/e2e_smoke_test.py` passes 100% end-to-end against `run.py dashboard`.

### Spec 3: Launch Live Email Outbound (Namecheap Secondary Domain) + 4-Corridor Walk-Ins
* Configure a Namecheap secondary outreach domain (e.g., `tryhotelrateintel.com`) in Resend (`MX send`, `SPF`, `DKIM`, `DMARC`), update `FROM_EMAIL` in `hri/campaign_engine.py` / `config.json` to send from the secondary domain (protecting primary `hotelrateintel.com`), run `python -m hri.campaign_engine clean-contacts`, test with `--test-to jasmelacosta@gmail.com`, then launch Step 1 (`--live --limit 15`) to the MX-verified Miami hotels.
* Print 15 live `/audit?hotel_id=N` 1-pagers for Route 1 (MiMo/79th St) and Route 2 (North Beach) Tue–Thu `10:15–11:45 AM` / `2:00–3:30 PM`.

### Spec 4: Dedicated Social Channels + Twilio SMS/WhatsApp + Google Review Loop
* Connect dedicated HotelRateIntel LinkedIn/Instagram pages to **Buffer** (or Content360) and convert the 3 staged Buffer Ideas into scheduled weekly posts.
* Add HotelRateIntel's verified **Google Business Profile Review link** to `WebsitePage.tsx` footer.
* When ready for automated SMS/WhatsApp/Voice beyond `wa.me`/`sms:`/`tel:`, wire `TWILIO_*` (305/786 + A2P 10DLC) and optional `VAPI_API_KEY`.

---

## 4. Exact Prompt for Jasmel to Use Inside This Repo's Independent Chat

> *"Read `GO_TO_MARKET_AND_LAUNCH_PLAN.md`, `SALES_AND_MARKETING_PLAYBOOK.md`, and `MARKETING_EXECUTION_SPEC.md`. Let's align `config.json` (`401 69th St, Miami Beach, FL 33141` + Telegram keys), fix `/index.html` in `hri/server.py` so `e2e_smoke_test.py` passes 100%, add the 1-field 7-day free trial capture on `/`, configure my Namecheap secondary domain in Resend for `campaign_engine.py`, and launch Step 1 to our verified Miami hotels + prepare today's MiMo/North Beach walk-in sheets."*
