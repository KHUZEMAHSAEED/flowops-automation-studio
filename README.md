# FlowOps Automation Studio — AI & WhatsApp Workflow Demo Suite

A full-stack, interactive client demo platform built with **React + Vite + Node.js (Express + `node:sqlite`)** to showcase and sell **AI & WhatsApp Workflow Automation** to SMEs in **Pakistan (PKR)** and **International markets (USD)**.

---

## 1. Background & Business Strategy Covered

We started by identifying high-ROI income models in Pakistan and narrowing down to **AI & Workflow Automation for SMEs**—building automated WhatsApp/CRM responders, booking assistants, lead-qualification flows, and operational dashboards.

Four high-intent niches were designed with clear offers, pricing tiers, workflows, and outreach scripts:

### Niche 1: Pakistani & International COD E-Commerce Stores
* **Problem Solved:** High Return-to-Origin (RTO) losses from fake/impulse Cash-on-Delivery orders, slow ad replies, and repetitive parcel-tracking questions.
* **Packaged Offer (*COD Recovery & WhatsApp Sales Assistant*):**
  * Instant WhatsApp COD order confirmation (`Confirm Order`, `Edit Address`, `Cancel Order`) before courier dispatch.
  * 24/7 catalog price/delivery FAQ & courier tracking lookup (`PostEx COD` locally, `Aramex Express` internationally).
  * Abandoned checkout recovery messages + human staff takeover.
* **Illustrative Pricing:**
  * Pakistan: **PKR 35,000–75,000** setup + **PKR 15,000–25,000/month**
  * International: **USD 600–1,500** setup + **USD 250–500/month**

### Niche 2: Clinics (Dental, Dermatology/Aesthetics, Physiotherapy)
* **Problem Solved:** Missed evening/weekend Instagram & Facebook ad inquiries, repetitive fee/timing calls, and appointment no-shows.
* **Packaged Offer (*24/7 Patient Reception & No-Show Reducer*):**
  * Instant WhatsApp receptionist answering verified treatment fees, doctor names, timings, and Google Maps directions.
  * Conflict-free appointment booking against live open calendar slots.
  * Built-in **Medical Safety Guardrail** (refuses medical diagnosis/prescriptions and immediately escalates pain/symptom queries to reception).
  * 1-click 24-hour appointment reminder (`Confirm Visit` / `Reschedule`).
* **Illustrative Pricing:**
  * Pakistan: **PKR 45,000–100,000** setup + **PKR 15,000–30,000/month**
  * International: **USD 800–2,000+** setup + **USD 300–700/month**

### Niche 3: Digital Marketing Agencies (B2B White-Label)
* **Problem Solved:** Clients blaming agency ad quality when their own staff take hours to call leads, manual sub-client onboarding, and client churn from unclear ad ROI.
* **Packaged Offer (*White-Label Speed-to-Lead & Client Ops Engine*):**
  * Multi-client ad lead router replying on WhatsApp in under 10 seconds.
  * 3-step automated qualification (*Need → Budget → Timeline*) with 0–100 lead scoring (`Hot` / `Warm` / `Unqualified`).
  * 1-click new client workspace onboarding + weekly white-label ROI report cards.
* **Illustrative Pricing:**
  * Pakistan: **PKR 60,000–150,000** setup + **PKR 30,000–60,000/month**
  * International: **USD 1,000–3,000** setup + **USD 500–1,200/month**

### Niche 4: Real Estate Agencies & Developers
* **Problem Solved:** Agents wasting hours calling unqualified property portal (Zameen/Bayut) and Meta ad leads without knowing budget, preferred society, or timeline.
* **Packaged Offer (*Real Estate Lead Qualifier & Viewing Desk*):**
  * 3-step automated WhatsApp qualification (*Buy/Invest/Rent Intent → Preferred Community/Society → Budget Range*) with 0–100 lead scoring (`Hot` / `Warm` / `Unqualified`).
  * Automated inventory matching sending rich WhatsApp **Property Cards** (PKR/USD price, Marla/Kanal/SqFt area, installment terms, and Google Maps pin).
  * Conflict-free property site-viewing booking (`viewing` confirmation card) + instant Senior Advisor handoff.
* **Illustrative Pricing:**
  * Pakistan: **PKR 75,000** setup + **PKR 30,000/month**
  * International: **USD 1,400** setup + **USD 550/month**

---

## 2. Project Evolution & Everything Built So Far

### Phase 1: Initial PHP + SQLite Prototype
* Built the original working prototypes across all three niches in PHP 8.1 + SQLite (`index.php`, `cod.php`, `clinic.php`, `agency.php`, `api.php`, `n8n-blueprints.php`, `includes/`, `assets/`).
* Implemented persistent SQLite tables, multi-turn AI/rule engines, and webhook trace logging.

### Phase 2: Full Migration to React + Node.js / Express
* Converted the entire codebase from PHP to **React 18 + Vite 6 + Node.js (Express + `node:sqlite`)** with zero external native database build dependencies.
* Removed all legacy `.php` files and `includes/` / `assets/` directories (`PHP_FILE_COUNT=0`).
* Added `server/test.js` for automated end-to-end HTTP + SQLite integration testing and fixed `sqlite_sequence` reset handling so demo resets always preserve deterministic IDs.

### Phase 3: Sales-Closing Pack (Out-of-the-Box Realism, No External APIs Required)
* **30-Second Prospect Rebrander:** Customize COD store name, courier, flagship product/price, clinic name, address, timings, flagship treatment/fee, and real estate agency/listing live before a client call (`GET/POST /api/prospect`).
* **English + Roman Urdu Bilingual Mode:** Toggle between English and natural Pakistani Roman Urdu across bot replies, quick-test chips, and safety guardrails (`POST /api/lang/toggle`).
* **Interactive Niche ROI Calculators:** Live slider calculators on COD, Clinic, Agency, and Real Estate pages computing monthly PKR/USD savings, recovered revenue, and payback multiples.
* **1-Click Client Proposal Generator:** Generates a scope & ROI proposal modal populated from the live ROI calculator with **Copy Pitch Text** and **Print / Save PDF** (`@media print` layout).
* **Realistic WhatsApp Simulator UX:**
  * Animated `typing...` indicator and 3-dot typing bubble before bot replies.
  * Rich message cards rendered inline (`meta.card`):
    * `tracking`: Courier badge, tracking ID, and 3-step progress bar (*Ordered → Confirmed → Dispatched*).
    * `location`: Clinic Google Maps pin banner, address, timings, and directions link.
    * `appointment`: Confirmed visit slip with booking code, specialist, date, time, and fee.
    * `lead_score`: 0–100 score progress bar, tier badge, reply speed, and routing channel.
    * `property`: Real estate listing card with PKR/USD price, area size, installments, and Google Maps pin.
    * `viewing`: Confirmed property site tour card with date, time, and site location link.

### Phase 4: Extended Niches (Real Estate Lead Qualifier)
* Added **Niche 4: Real Estate Lead Qualifier & Viewing Desk** (`RealEstatePage.jsx`, `realestate_properties` & `realestate_leads` SQLite tables, `/api/realestate/*` endpoints, and `handleRealEstateMessage` / `realEstateAvailableSlots` in `server/aiEngine.js`).
* Extended ROI Calculator, 1-Click Proposal Generator, 30-Second Prospect Rebrander, n8n Blueprints, Sales Call Cheat Sheet, and English/Roman Urdu support for Real Estate.

---

## 3. Repository Structure

```text
d:\laragon\www\ideas\
├── index.html                        # React SPA entry HTML
├── package.json                      # Scripts: dev, build, start, test
├── vite.config.js                    # Vite config + /api proxy to :3001
├── README.md                         # Project documentation
├── data/
│   └── demo.sqlite                   # Persistent SQLite database (auto-seeded)
├── dist/                             # Production Vite build served by Express
├── server/
│   ├── index.js                      # Express REST API & static SPA server
│   ├── db.js                         # node:sqlite schema, seeding & prospect overrides
│   ├── aiEngine.js                   # COD, Clinic & Agency engines + optional LLM caller
│   └── test.js                       # End-to-end API & workflow integration tests
└── src/
    ├── main.jsx                      # React root mount
    ├── App.jsx                       # Topbar, hash routing, Market/Lang toggles & modals
    ├── api.js                        # Fetch wrappers, money & badge helpers
    ├── styles.css                    # SaaS dashboard, WhatsApp simulator & print CSS
    ├── components/
    │   ├── WhatsAppSimulator.jsx     # Interactive chat, typing indicator & rich cards
    │   ├── WebhookLog.jsx            # Live inbound/outbound JSON payload viewer
    │   ├── RoiCalculator.jsx         # Niche-specific ROI slider calculator
    │   ├── ProposalModal.jsx         # Printable & copyable client proposal sheet
    │   ├── ProspectModal.jsx         # 30-second prospect rebrander modal
    │   └── SettingsModal.jsx         # Agency brand, market, language & optional LLM key
    └── pages/
        ├── HubPage.jsx               # Demo Hub & Sales Call Cheat Sheet
        ├── CodPage.jsx               # Niche 1: COD Store Checkout & WhatsApp Bot
        ├── ClinicPage.jsx            # Niche 2: Clinic AI Receptionist & Slot Calendar
        ├── AgencyPage.jsx            # Niche 3: Agency Speed-to-Lead & Multi-Client Ops
        ├── RealEstatePage.jsx        # Niche 4: Real Estate Qualifier & Viewing Desk
        └── BlueprintsPage.jsx        # Copyable n8n workflow JSON skeletons
```

---

## 4. Database Schema (`data/demo.sqlite`)

| Table | Purpose |
| :--- | :--- |
| `settings` | Stores `market_mode` (`pk`/`intl`), `lang_mode` (`en`/`ur`), `agency_name`, `ai_provider`, `ai_api_key`, and `prospect_*` branding overrides. |
| `webhook_logs` | Inbound/outbound JSON execution trace displayed on each niche dashboard. |
| `messages` | Persistent WhatsApp chat threads (`sender`, `body`, interactive `buttons`, `meta` cards/flags). |
| `cod_products` | Store product catalog with `price_pk`, `price_intl`, stock, and delivery timelines. |
| `cod_orders` | COD checkout & abandoned-cart orders (`status`, `tracking_code`, `rto_saved`, `bot_paused`). |
| `clinic_services` | Clinic treatments, doctors, durations, and verified `price_pk` / `price_intl` fees. |
| `clinic_appointments` | Booked/confirmed/rescheduled visits (`appt_date`, `appt_time`, `reminder_sent`, `source`). |
| `clinic_threads` | Patient conversation state and human escalation flags (`bot_paused`). |
| `agency_clients` | Agency sub-client accounts (`industry`, `ad_spend`, `monthly_retainer`, `routing_channel`). |
| `agency_leads` | Incoming ad leads (`need_answer`, `budget_answer`, `timeline_answer`, `score`, `tier`, `status`). |
| `realestate_properties` | Property inventory (`prop_code`, `property_type`, `intent`, `location`, `area_size`, `price_pk`, `price_intl`, `map_url`). |
| `realestate_leads` | Real estate inquiries, 3-step answers, `viewing_date`, `viewing_time`, `score`, `tier`, `status`. |

---

## 5. Express API Endpoints (`server/index.js`)

* **Global / Config:**
  * `GET /api/hub` — Hub counts, active settings, and effective market branding.
  * `POST /api/settings` — Update agency brand, market, language, or optional Gemini/OpenAI API key.
  * `POST /api/market/toggle` — Switch between `Pakistan (PKR)` and `International (USD)` and re-seed.
  * `POST /api/lang/toggle` — Switch between `English` and `Roman Urdu / Bilingual`.
  * `GET /api/prospect` & `POST /api/prospect` — Read, apply, or reset prospect rebranding overrides.
  * `POST /api/reset` — Reset all tables, sequence counters, and prospect overrides to clean seed state.
* **Niche 1 (COD Stores):**
  * `GET /api/cod/state` — Orders, products, KPIs, messages, and webhook logs.
  * `POST /api/cod/orders` — Create test COD order or simulate abandoned cart.
  * `POST /api/cod/messages` — Handle customer text or WhatsApp button clicks (`confirm_order`, `edit_address`, `cancel_order`).
  * `POST /api/cod/human-reply` & `POST /api/cod/toggle-bot` — Staff takeover and bot pause/resume.
  * `POST /api/cod/dispatch` — Dispatch confirmed order and send tracking card.
* **Niche 2 (Clinics):**
  * `GET /api/clinic/state` — Services, appointments, dynamic open calendar slots, threads, and KPIs.
  * `POST /api/clinic/ad-lead` — Simulate after-hours Meta ad WhatsApp lead.
  * `POST /api/clinic/messages` — Handle fee queries, calendar booking, medical safety guardrail, and reminders.
  * `POST /api/clinic/human-reply` & `POST /api/clinic/toggle-bot` — Reception takeover.
  * `POST /api/clinic/reminder` — Send 24-hour WhatsApp reminder with Confirm/Reschedule buttons.
* **Niche 3 (Agencies):**
  * `GET /api/agency/state` — Sub-clients, filtered leads, KPIs, messages, and logs.
  * `POST /api/agency/leads` — Simulate Meta/TikTok/Google Lead Ad with `<10s` speed-to-lead reply.
  * `POST /api/agency/clients` — 1-click new client workspace onboarding.
  * `POST /api/agency/messages`, `POST /api/agency/human-reply`, `POST /api/agency/toggle-bot`.
* **Niche 4 (Real Estate):**
  * `GET /api/realestate/state` — Properties, leads, open viewing slots, KPIs, messages, and logs.
  * `POST /api/realestate/leads` — Simulate Zameen/Property Portal or Meta ad property inquiry.
  * `POST /api/realestate/messages` — Qualify intent/location/budget, match property cards, and book viewing slots.
  * `POST /api/realestate/human-reply` & `POST /api/realestate/toggle-bot` — Advisor takeover.

---

## 6. How to Run, Build & Test

### Install Dependencies
```bash
npm install
```

### Run Production Server (Single Port)
```bash
npm run build
npm start
```
Open `http://127.0.0.1:3001/` in your browser.

### Run Development Mode (Vite HMR + Express API)
```bash
npm run dev
```
* React Vite dev server: `http://127.0.0.1:5173/` (proxies `/api/*` to `:3001`)
* Express API server: `http://127.0.0.1:3001/`

### Run Automated Integration Tests
```bash
npm test
```
Runs `server/test.js` against an ephemeral HTTP server, verifying Hub state, Prospect Rebranding, Roman Urdu replies, rich WhatsApp cards, COD order flows, Clinic slot conflict locking + medical guardrail, Agency 3-step scoring + client onboarding, Real Estate qualification + property card + viewing slot booking, and full reset/market toggling.

### Optional Live AI Mode
Inside **AI Settings** in the top navigation bar, you can optionally switch from **Smart Demo Engine (Offline / Zero API Key)** to **Google Gemini 2.0 Flash** or **OpenAI GPT-4o-mini** by pasting an API key (stored locally in `data/demo.sqlite`).

---

## 7. Future Roadmap (When Live API Access Is Ready)
* **Meta WhatsApp Cloud API Connector:** Add `GET/POST /api/webhooks/whatsapp` so test orders and clinic bookings message real phones and sync button taps back live.
* **External Inbound Webhooks:** Add `/api/webhooks/shopify-order` and `/api/webhooks/meta-lead` (exposed via `ngrok` or Cloudflare Tunnel) to connect real client stores and ad accounts.
* **Live Team Alerts:** Forward `Hot` agency leads, `Human Handoff`, and `Medical Guardrail` alerts to Slack, Discord, or Telegram webhooks.
