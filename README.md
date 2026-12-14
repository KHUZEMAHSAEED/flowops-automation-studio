# FlowOps Automation Studio — AI & WhatsApp Workflow Demo Suite

A full-stack, interactive client demo platform built with **React 18 + Vite 6 + Node.js (Express + `node:sqlite`)** to showcase, demo, and sell **AI & WhatsApp Workflow Automation** to SMEs in **Pakistan (PKR)** and **International markets (USD)**—100% functional offline with zero API keys required by default.

**Key Highlights:**
* **7 Complete Business Verticals:** COD E-Commerce, Clinics, Digital Marketing Agencies, Real Estate, Restaurant / Cloud Kitchen, Salon & Spa, and School Admissions.
* **AI Growth Tools & Offline RAG:** Pure-JS Okapi BM25 Knowledge Base (`server/kb.js`), `+1h / +24h / +3d` Follow-Up Sequences with auto-stop on reply, and segmented Broadcast Campaigns.
* **Real-World Connectors:** Meta WhatsApp Cloud API (`GET/POST` + HMAC-SHA256 verification), Shopify / WooCommerce / Meta Lead Ads webhooks, PostEx / TCS / Leopards / Aramex courier adapters, Slack/Discord/Telegram alerts, and 7-dataset CSV exports.
* **Product & Client-Readiness:** Multi-tenant JWT Workspaces, read-only shareable prospect links (`#/share/<token>`), 6-step Guided Tour, live SVG Analytics dashboard, Tiered PDF Proposals, Trilingual UX (**English**, **Roman Urdu**, **اردو Native RTL**), Voice/Photo media simulation, and importable n8n v1 `.json` workflows.
* **Production Hardening:** AES-256-GCM encryption at rest for saved secrets, schema validation, sliding-window rate limiting, `/api/health` endpoint, Docker + `.env.example` + Render/Railway/VPS deployment guides.

---

## 1. Background & Business Strategy Covered

We started by identifying high-ROI income models in Pakistan and narrowing down to **AI & Workflow Automation for SMEs**—building automated WhatsApp/CRM responders, booking assistants, lead-qualification flows, and operational dashboards.

Seven high-intent niches were designed with clear offers, pricing tiers, workflows, and outreach scripts:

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

### Niche 5: Restaurant & Cloud Kitchen Direct Orders
* **Problem Solved:** Restaurants and cloud kitchens losing 25–30% margins to food delivery aggregator apps and struggling with manual menu/deal inquiries on WhatsApp.
* **Packaged Offer (*Direct Kitchen Ordering & Status Bot*):**
  * Interactive WhatsApp menu browsing, Delivery vs. Self Pickup selection, and Cash/Online checkout.
  * Kitchen Display queue (`Preparing` → `Out for Delivery` → `Delivered`) with rich `food_order` status cards.
* **Illustrative Pricing:**
  * Pakistan: **PKR 40,000** setup + **PKR 18,000/month**
  * International: **USD 750** setup + **USD 300/month**

### Niche 6: Salon & Spa Booking Bot
* **Problem Solved:** Missed Instagram DM & WhatsApp inquiries while stylists are busy with clients, plus no-shows on high-ticket bridal/keratin/spa appointments.
* **Packaged Offer (*24/7 Salon Booking & No-Show Reducer*):**
  * Verified bridal, keratin, facial & nail package replies with stylist assignment.
  * Real-time conflict-free stylist chair booking (`salon_booking` cards) + 24-hour `Confirm` / `Reschedule` reminders.
* **Illustrative Pricing:**
  * Pakistan: **PKR 45,000** setup + **PKR 15,000/month**
  * International: **USD 850** setup + **USD 320/month**

### Niche 7: School Admissions Inquiry Bot
* **Problem Solved:** Parents dropping off during admission season when schools take hours to answer evening WhatsApp questions about monthly fees, seat availability, and school van routes.
* **Packaged Offer (*24/7 Admissions Counselor & Campus Tour Scheduler*):**
  * Grade-wise monthly/admission fee lookup, remaining seat counts, and transport/scholarship FAQs.
  * Priority parent scoring + conflict-free Campus Tour & Assessment booking (`admission` tour pass cards).
* **Illustrative Pricing:**
  * Pakistan: **PKR 55,000** setup + **PKR 22,000/month**
  * International: **USD 1,100** setup + **USD 400/month**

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
* **Trilingual Mode (`English` / `Roman Urdu` / `اردو RTL`):** Cycle between English, Roman Urdu, and Native Urdu script (`ur-script`) with automatic right-to-left (`dir="rtl"`) layout and localized bot/follow-up/media replies (`POST /api/lang/toggle`).
* **Interactive Niche ROI Calculators:** Live slider calculators on COD, Clinic, Agency, and Real Estate pages computing monthly PKR/USD savings, recovered revenue, and payback multiples (plus ROI pricing pitches across Restaurant, Salon, and School pages).
* **Tiered Client Proposal & PDF Generator:** Generates tiered quotes (**Starter / Basic**, **Growth / Pro**, **Scale / Enterprise**) with auto-numbered Quote IDs (`QT-YYYY-...`), issue/validity dates, commercial terms, `.txt` download, copyable pitch, and one-click PDF print layout.
* **Realistic WhatsApp Simulator UX:**
  * Animated `typing...` indicator, audio waveform voice-note bubbles (`Voice`), photo attachments (`Photo` receipts/prescriptions/complaints), and 13 inline rich cards (`meta.card`):
    * `tracking`: Courier badge, tracking ID, and 3-step progress bar (*Ordered → Confirmed → Dispatched*).
    * `location`: Clinic Google Maps pin banner, address, timings, and directions link.
    * `appointment`: Confirmed visit slip with booking code, specialist, date, time, and fee.
    * `lead_score`: 0–100 score progress bar, tier badge, reply speed, and routing channel.
    * `property`: Real estate listing card with PKR/USD price, area size, installments, and Google Maps pin.
    * `viewing`: Confirmed property site tour card with date, time, and site location link.
    * `food_order`: Direct kitchen order ticket card with items, Delivery/Pickup, ETA, and total.
    * `salon_booking`: Salon reservation pass card with treatment, stylist, date/time, and price.
    * `admission`: School campus tour pass card with student, grade, campus, transport, and fee.
    * `kb_answer`: Matched Knowledge Base FAQ card with doc code and BM25 relevance score.
    * `followup`: Timed follow-up step card (`+1h`, `+24h`, `+3d`) showing progress.
    * `broadcast`: Segmented broadcast offer card with campaign ID and target segment.
    * `media_ack`: Voice-note transcript / photo receipt / medical prescription guardrail confirmation card.

### Phase 4: Extended Niches & Phase 1 Growth Features
* Added **Niche 4: Real Estate Lead Qualifier & Viewing Desk** (`RealEstatePage.jsx`, `realestate_properties` & `realestate_leads`, `/api/realestate/*`).
* Added **Niche 5: Restaurant & Cloud Kitchen Orders** (`RestaurantPage.jsx`, `restaurant_menu` & `restaurant_orders`, `/api/restaurant/*`).
* Added **Niche 6: Salon & Spa Booking Bot** (`SalonPage.jsx`, `salon_services`, `salon_bookings` & `salon_threads`, `/api/salon/*`).
* Added **Niche 7: School Admissions Inquiry Bot** (`SchoolPage.jsx`, `school_programs` & `school_inquiries`, `/api/school/*`).
* **Knowledge Base Upload (BM25 Retrieval):** Pure-JS Okapi BM25 engine (`server/kb.js`) indexes pasted or uploaded `.txt`/`.md`/`.csv` client FAQs (`knowledge_docs`) and grounds all 7 bots offline (or feeds context to Gemini/OpenAI when enabled).
* **Follow-Up Sequences (`+1h / +24h / +3d`):** Enrolls unanswered leads (`followup_sequences`), visualizes the 3-step timeline, dispatches timed WhatsApp nudges, and auto-stops whenever a customer replies.
* **Broadcast Campaigns:** Segments contacts across SQLite (`broadcast_campaigns`), dispatches templated offers, and tracks the Sent → Delivered → Read → Replied → Converted funnel.
* Extended ROI Calculator, 1-Click Proposal Generator, 30-Second Prospect Rebrander, n8n Blueprints, Sales Call Cheat Sheet, and English/Roman Urdu support across all 7 niches.

### Phase 5: Real-World Connectors & Integrations (Phase 2 Build)
* **Meta WhatsApp Cloud API Connector (`server/connectors.js`):** Added `GET /api/webhooks/whatsapp` (challenge verify token handshake) and `POST /api/webhooks/whatsapp` (HMAC-SHA256 `X-Hub-Signature-256` verification via `node:crypto`, parsing text & interactive button payloads into active bot threads) plus outbound `sendWhatsAppOutbound()` supporting zero-key offline Mock Mode and live Graph API v20.0.
* **Inbound E-Commerce & Lead Ad Webhooks:** Added `POST /api/webhooks/shopify-order`, `POST /api/webhooks/woocommerce-order` (both creating live `cod_orders` and firing WhatsApp confirmation prompts), and `POST /api/webhooks/meta-lead` (routing instant form leads to Real Estate or Agency Speed-to-Lead threads).
* **Escalation Alerts (`dispatchAlert`):** Automatically forwards **Hot Leads**, **Human Handoff**, and **Medical Guardrail** events from all 7 bots to **Slack**, **Discord**, **Telegram Bot API**, or offline audit logs.
* **Courier Tracking Adapter Interface (`server/couriers.js`):** Uniform `trackParcel()` interface for **PostEx COD**, **TCS Express**, **Leopards Courier**, and **Aramex Express** wired into COD tracking replies, enriched WhatsApp tracking cards (current hub & ETA), and live API testing.
* **Google Sheets / CRM CSV Exports:** Added `GET /api/export/csv?dataset=...` exporting RFC-4180 CSV across all 7 niche tables (`cod_orders`, `clinic_appointments`, `agency_leads`, `realestate_leads`, `restaurant_orders`, `salon_bookings`, `school_inquiries`), plus `ConnectorsPage.jsx` UI and `Export Orders CSV` button in COD Ops.

### Phase 6: Product & Client-Readiness (Phase 3 Build)
* **Multi-Tenant Workspaces & JWT Auth (`server/auth.js`, `WorkspacesPage.jsx`):** Added `scrypt` password hashing and HS256 JWT tokens (`node:crypto`), registration/login (`/api/auth/*`), workspace switcher (`/api/workspaces/*`) with private tenant isolation, seeded client workspaces (`WS-101`, `WS-102`, `WS-103`), and branded header/market switching.
* **Shareable Read-Only Prospect Link & Guided Tour (`SharePreview.jsx`, `TourOverlay.jsx`):** Generate/rotate prospect-safe links (`#/share/<token>`) rendering read-only metrics and sample conversations without exposing secrets or admin controls, paired with a 6-step cross-route interactive Guided Tour (`?tour=1` or topbar toggle).
* **Live Analytics Dashboard (`server/analytics.js`, `AnalyticsPage.jsx`):** Displays response speed, pipeline conversion %, COD RTO saved, clinic/salon no-shows reduced, and total revenue impact alongside pure-SVG niche bar charts, funnel chart, and automation traffic donut breakdown.
* **Upgraded Proposal & Tiered PDF Quotes (`ProposalModal.jsx`):** Added `Starter / Basic`, `Growth / Pro`, and `Scale / Enterprise` package tiers, auto-generated quote numbers (`QT-YYYY-...`), validity dates, commercial terms, downloadable `.txt` quotes, and one-click PDF print view.
* **Native Urdu (`اردو`) Script & RTL Support (`server/aiEngine.js`, `styles.css`):** Expanded language toggle (`English` → `Roman Urdu` → `اردو RTL`) updating `<html dir="rtl" lang="ur">`, chat bubble alignment, follow-up reminders, KB answers, and bot replies.
* **Voice-Note & Photo Attachment Simulation (`WhatsAppSimulator.jsx`, `handleMediaMessage`):** Simulated WhatsApp audio waveforms (`Voice`) and photo attachments (`Photo` — Easypaisa/payment receipts, clinic prescriptions triggering safety guardrails, damaged item escalation, or local file uploads) with `media_ack` cards.
* **Importable n8n Blueprints (`buildImportableBlueprints`, `BlueprintsPage.jsx`):** Outputs valid n8n v1 workflow JSON (`nodes` + `connections`) pre-wired to real `/api/webhooks/*`, `/api/couriers/track`, and `/api/export/csv` URLs with one-click per-niche or bundle `.json` download.

### Phase 7: Quality, Security & Production Deployment (Phase 4 Build)
* **AES-256-GCM Encryption at Rest (`server/security.js`, `server/db.js`):** Encrypts `ai_api_key`, `wa_app_secret`, `wa_access_token`, `telegram_bot_token`, and `jwt_secret` inside SQLite (`enc:v1:...`), auto-migrates any legacy plaintext secrets on boot, and never exposes raw or encrypted keys back to any client response.
* **Schema Validation, Rate Limiting & Error Standardization:** Built zero-dep request validators (`VALIDATION_ERROR`), sliding-window per-IP rate limiters (`429 RATE_LIMITED` + `X-RateLimit-*` headers), malformed JSON rejection (`INVALID_JSON`), consistent `/api/*` 404/500 JSON formatting, and container healthcheck (`GET /api/health`).
* **Deployment Readiness (`Dockerfile`, `.dockerignore`, `.env.example`, `DEPLOY.md`):** Multi-stage Node 22 Alpine container build with `/app/data` persistent volume support (`FLOWOPS_DATA_DIR`), `0.0.0.0` production binding, and deployment instructions for Render, Railway, and VPS/Nginx.
* **Updated Sales Call Cheat Sheet (`HubPage.jsx`):** Added live 2-minute sales call hooks and demo moves covering all 7 niches plus KB/Follow-Ups, Connectors, and Workspaces/Analytics/Urdu RTL.

---

## 3. Repository Structure

```text
d:\laragon\www\ideas\
├── index.html                        # React SPA entry HTML
├── package.json                      # Scripts: dev, build, start, test
├── vite.config.js                    # Vite config + /api proxy to :3001
├── Dockerfile                        # Multi-stage Node 22 production container
├── .dockerignore                     # Exclude node_modules, sqlite & env files
├── .env.example                      # Documented environment variables template
├── .gitignore                        # Exclude dependencies, build artifacts, .sqlite & .env
├── DEPLOY.md                         # Render, Railway & VPS/Nginx deploy guide
├── README.md                         # Project documentation
├── data/
│   └── demo.sqlite                   # Persistent SQLite database (auto-seeded)
├── dist/                             # Production Vite build served by Express
├── server/
│   ├── index.js                      # Express REST API & static SPA server
│   ├── db.js                         # node:sqlite schema, seeding & prospect overrides
│   ├── aiEngine.js                   # 7 niche bots, follow-up dispatcher & LLM caller
│   ├── kb.js                         # Pure-JS Okapi BM25 retrieval engine
│   ├── connectors.js                 # WhatsApp Cloud API, Slack/Discord/TG alerts & CSV export
│   ├── couriers.js                   # PostEx, TCS, Leopards & Aramex tracking adapter interface
│   ├── auth.js                       # scrypt password hashing, HS256 JWT & workspaces helper
│   ├── analytics.js                  # SQLite ROI analytics & importable n8n blueprint builder
│   ├── security.js                   # AES-256-GCM encryption, input validator & rate limiter
│   └── test.js                       # End-to-end API & workflow integration tests
└── src/
    ├── main.jsx                      # React root mount
    ├── App.jsx                       # Topbar, hash routing, Market/Lang toggles & modals
    ├── api.js                        # Fetch wrappers, money & badge helpers
    ├── styles.css                    # SaaS dashboard, WhatsApp simulator & print CSS
│   ├── components/
│   │   ├── WhatsAppSimulator.jsx     # Interactive chat, typing indicator, voice/image media & cards
│   │   ├── WebhookLog.jsx            # Live inbound/outbound JSON payload viewer
│   │   ├── RoiCalculator.jsx         # Niche-specific ROI slider calculator
│   │   ├── ProposalModal.jsx         # Tiered PDF quote, quote number, terms & copyable pitch
│   │   ├── ProspectModal.jsx         # 30-second prospect rebrander modal
│   │   ├── SharePreview.jsx          # Read-only prospect preview (#/share/<token>)
│   │   ├── TourOverlay.jsx           # 6-step cross-route guided tour highlights
│   │   └── SettingsModal.jsx         # Agency brand, market, EN/Roman/Urdu RTL & optional LLM key
│   └── pages/
│       ├── HubPage.jsx               # Demo Hub & Sales Call Cheat Sheet
│       ├── CodPage.jsx               # Niche 1: COD Store Checkout & WhatsApp Bot
│       ├── ClinicPage.jsx            # Niche 2: Clinic AI Receptionist & Slot Calendar
│       ├── AgencyPage.jsx            # Niche 3: Agency Speed-to-Lead & Multi-Client Ops
│       ├── RealEstatePage.jsx        # Niche 4: Real Estate Qualifier & Viewing Desk
│       ├── RestaurantPage.jsx        # Niche 5: Restaurant & Cloud Kitchen Direct Orders
│       ├── SalonPage.jsx             # Niche 6: Salon & Spa Booking Bot
│       ├── SchoolPage.jsx            # Niche 7: School Admissions Inquiry & Tour Bot
│       ├── ToolsPage.jsx             # Knowledge Base (BM25), Follow-Ups & Broadcasts
│       ├── ConnectorsPage.jsx        # WhatsApp Cloud API, Inbound Webhooks, Couriers, Alerts & CSV
│       ├── AnalyticsPage.jsx         # Live ROI KPIs, SVG bar/funnel/donut analytics dashboard
│       ├── WorkspacesPage.jsx        # Multi-tenant login/signup, workspace switcher & share links
│       └── BlueprintsPage.jsx        # Importable endpoint-matched n8n v1 JSON workflows
```

---

## 4. Database Schema (`data/demo.sqlite`)

| Table | Purpose |
| :--- | :--- |
| `settings` | Stores `market_mode`, `lang_mode`, `agency_name`, `prospect_*`, plus AES-256-GCM encrypted API/connector secrets (`enc:v1:...`). |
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
| `restaurant_menu` | Kitchen menu catalog (`item_code`, `category`, `price_pk`, `price_intl`, `prep_mins`). |
| `restaurant_orders` | Direct food orders (`order_type`, `items_summary`, `payment_method`, `prep_eta`, `status`). |
| `salon_services` | Salon/spa treatments (`service_code`, `stylist`, `duration_mins`, `price_pk`, `price_intl`). |
| `salon_bookings` | Reserved salon chair slots (`appt_date`, `appt_time`, `reminder_sent`, `status`). |
| `salon_threads` | Salon conversation state and desk takeover flags (`bot_paused`). |
| `school_programs` | Grade programs (`program_code`, `monthly_fee_pk`/`intl`, `admission_fee_pk`/`intl`, `seats_left`). |
| `school_inquiries` | Parent admission inquiries, transport need, `tour_date`, `tour_time`, `score`, `status`. |
| `knowledge_docs` | Uploaded/pasted client FAQs & policies (`doc_code`, `niche`, `title`, `content`) indexed by BM25. |
| `followup_sequences` | `+1h`/`+24h`/`+3d` lead sequences (`seq_code`, `niche`, `thread_id`, `current_step`, `status`, `history_json`). |
| `broadcast_campaigns` | Segmented WhatsApp broadcasts and delivery/read/reply/conversion funnel counters. |
| `connector_events` | Audit trail for WhatsApp Cloud API, Shopify/Woo/Meta webhooks, Courier tracking, Alerts & CSV exports. |
| `users` | Multi-tenant accounts with `scrypt` hashed passwords (`demo@flowops.pk`, `client@khaas.pk`, plus registrations). |
| `workspaces` | Isolated client workspaces with `market_mode`, `lang_mode`, prospect overrides JSON, `is_private`, and `share_token`. |

---

## 5. Express API Endpoints (`server/index.js`)

* **Global / Config:**
  * `GET /api/hub` — Hub counts, active settings, and effective market branding.
  * `POST /api/settings` — Update agency brand, market, language, or optional Gemini/OpenAI API key.
  * `POST /api/market/toggle` — Switch between `Pakistan (PKR)` and `International (USD)` and re-seed.
  * `POST /api/lang/toggle` — Cycle between `en`, `ur` (Roman Urdu), and `ur-script` (`اردو RTL`), or pass `{ mode }` explicitly.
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
* **Niche 5 (Restaurant / Cloud Kitchen):**
  * `GET /api/restaurant/state` — Menu catalog, orders, KPIs, messages, and webhook logs.
  * `POST /api/restaurant/orders` — Start direct WhatsApp food order or menu chat.
  * `POST /api/restaurant/messages` — Item selection, Delivery/Pickup, COD/Online checkout, and tracking.
  * `POST /api/restaurant/advance`, `POST /api/restaurant/human-reply`, `POST /api/restaurant/toggle-bot`.
* **Niche 6 (Salon & Spa):**
  * `GET /api/salon/state` — Services, bookings, dynamic chair slots, threads, and KPIs.
  * `POST /api/salon/leads`, `POST /api/salon/messages`, `POST /api/salon/reminder`, `POST /api/salon/human-reply`, `POST /api/salon/toggle-bot`.
* **Niche 7 (School Admissions):**
  * `GET /api/school/state` — Grade programs, inquiries, campus tour slots, KPIs, and logs.
  * `POST /api/school/inquiries`, `POST /api/school/messages`, `POST /api/school/human-reply`, `POST /api/school/toggle-bot`.
* **Growth Tools (KB, Follow-Up Sequences & Broadcasts):**
  * `GET /api/kb/docs`, `POST /api/kb/docs`, `DELETE /api/kb/docs/:id`, `POST /api/kb/search` — Manage FAQs & run offline BM25 retrieval.
  * `GET /api/followups/state`, `POST /api/followups/enroll`, `POST /api/followups/trigger`, `POST /api/followups/simulate-reply` — Manage `+1h / +24h / +3d` sequences with auto-stop on reply.
  * `GET /api/broadcasts/state`, `POST /api/broadcasts`, `POST /api/broadcasts/advance` — Segmented WhatsApp offer broadcasts and conversion funnel.
* **Real-World Connectors & Exports (Phase 2):**
  * `GET /api/connectors/state`, `POST /api/connectors/settings` — Configure WhatsApp Cloud API, Alert provider (Mock/Slack/Discord/Telegram), and Courier adapter mode.
  * `POST /api/connectors/test-alert`, `POST /api/connectors/send-whatsapp` — Trigger escalation test alerts or outbound WhatsApp messages.
  * `GET /api/webhooks/whatsapp`, `POST /api/webhooks/whatsapp` — Meta WhatsApp Cloud API verify handshake & HMAC-SHA256 webhook router.
  * `POST /api/webhooks/shopify-order`, `POST /api/webhooks/woocommerce-order`, `POST /api/webhooks/meta-lead` — Inbound e-commerce order and Meta Lead Ad ingest endpoints.
  * `GET /api/couriers/list`, `POST /api/couriers/track` — Courier adapter discovery & parcel tracking across PostEx, TCS, Leopards, and Aramex.
  * `GET /api/export/csv?dataset=...` — Download CSV for any of the 7 niche datasets.
* **Workspaces, Share Links, Analytics, Media & n8n (Phase 3):**
  * `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` — Password-hashed accounts & HS256 JWT session verification.
  * `GET /api/workspaces`, `POST /api/workspaces`, `POST /api/workspaces/switch`, `POST /api/workspaces/rotate-share` — Multi-tenant workspace creation, private tenant switching, and share-token rotation.
  * `GET /api/share/:token` — Secret-free read-only prospect preview bundle.
  * `GET /api/analytics/overview` — Live response speed, conversion rate, RTO savings, no-shows reduced, revenue impact & funnel metrics.
  * `POST /api/media/simulate` (plus `media_type` on all `/api/*/messages` & `/api/webhooks/whatsapp`) — Audio voice notes & photo attachment handling.
  * `GET /api/blueprints/export` — Importable n8n v1 JSON blueprints pre-wired to real server endpoints.
* **Health & Security (Phase 4):**
  * `GET /api/health` — Database & container healthcheck status.
  * Standardized `400 VALIDATION_ERROR` / `INVALID_JSON`, `404 NOT_FOUND`, `429 RATE_LIMITED`, and `500 INTERNAL_ERROR` JSON envelopes across all `/api/*` endpoints.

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
Runs `server/test.js` against an ephemeral HTTP server, verifying all 7 niches (COD, Clinic, Agency, Real Estate, Restaurant, Salon, School), BM25 Knowledge Base upload/retrieval across bots, `+1h/+24h/+3d` follow-up sequences + auto-stop on reply, segmented Broadcast Campaigns, Meta WhatsApp Cloud API challenge & HMAC-SHA256 webhooks, Shopify/WooCommerce/Meta Lead inbound webhooks, 4 Courier tracking adapters, Escalation Alerts, CSV exports across all 7 tables, multi-tenant JWT auth & workspace isolation, shareable read-only preview links, analytics telemetry, Native Urdu (`اردو`) RTL voice/image media simulation, importable n8n blueprint downloads, AES-256-GCM encrypted API keys (never leaked to client), strict input validation, sliding-window rate limiting (`429`), consistent error envelopes, Prospect Rebranding, rich WhatsApp cards, and full reset/market toggling.

### Run with Docker
```bash
docker build -t flowops-studio .
docker run -d -p 3001:3001 -v flowops_data:/app/data --name flowops-studio flowops-studio
```

### Seeded Demo Accounts & Share Links (`Workspaces`)
| Item | Value | Notes |
| :--- | :--- | :--- |
| **Agency Admin Login** | `demo@flowops.pk` / `flowops123` | Sees `WS-101`, `WS-103`, plus custom created workspaces |
| **Brand Owner Login** | `client@khaas.pk` / `client123` | Branded for `WS-102` (*Khaas Apparel & Bridal Salon*) |
| **Shareable Links** | `/#/share/flowops-demo-share`, `/#/share/khaas-studio-share`, `/#/share/nexus-global-share` | Secret-free read-only prospect preview views |
| **Guided Tour** | Click **Guided Tour** or open `/?tour=1` | Interactive 6-step walkthrough across Hub -> COD -> Tools -> Connectors -> Analytics -> n8n |

### Optional Live AI & Connector Modes
Inside **AI Settings** in the top navigation bar, you can optionally switch from **Smart Demo Engine (Offline / Zero API Key)** to **Google Gemini 2.0 Flash** or **OpenAI GPT-4o-mini** by pasting an API key (stored encrypted via AES-256-GCM in `data/demo.sqlite` and never returned to the client). Inside **Connectors**, you can optionally switch WhatsApp Cloud API, Slack/Discord/Telegram Alerts, or Couriers from offline **Mock Mode** to live API credentials at any time.

---

## 7. Production Deployment
See [DEPLOY.md](DEPLOY.md) for Render, Railway, Docker, and Ubuntu VPS + Nginx SSL guides, or copy [.env.example](.env.example) to `.env` to run with environment secrets.
