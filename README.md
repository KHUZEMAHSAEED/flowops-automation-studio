# FlowOps Automation Studio

A full-stack **AI & WhatsApp Workflow Automation Platform** built with **React 18**, **Vite 6**, **Node.js (Express)**, and built-in **`node:sqlite`**—engineered for agencies serving high-ROI SMBs across **Pakistan (PKR)** and **International markets (USD)**.

Runs **100% offline out of the box** using a deterministic Smart Demo Engine and local BM25 knowledge retrieval, with optional drop-in support for **Google Gemini 2.0 Flash**, **OpenAI GPT-4o-mini**, and live **Meta WhatsApp Cloud API** credentials.

---

## Core Capabilities

### 1. Seven Industry Automation Verticals
* **COD E-Commerce Recovery:** Automated Cash-on-Delivery WhatsApp order confirmation (`Confirm` / `Edit Address` / `Cancel`), abandoned-cart recovery, RTO cost savings tracking, and live courier dispatch cards.
* **Clinics (Dental, Dermatology & Physiotherapy):** 24/7 WhatsApp patient receptionist answering treatment fees and clinic directions, conflict-free calendar booking, 24-hour appointment reminders, and a strict **Medical Safety Guardrail** that escalates clinical symptoms or prescriptions to human staff.
* **Digital Marketing Agencies:** Multi-client `<10s` Speed-to-Lead responder, automated 3-step qualification (*Need → Budget → Timeline*), 0–100 lead scoring (`Hot` / `Warm` / `Unqualified`), and instant client workspace onboarding.
* **Real Estate Agencies & Developers:** Buyer/investor qualification, inventory matching with rich Property Cards (PKR/USD price, area size, installments, Google Maps pin), and conflict-free viewing slot scheduling.
* **Restaurant & Cloud Kitchen Ordering:** Interactive WhatsApp menu selection, Delivery vs. Self Pickup flows, Cash/Online checkout, and Kitchen Queue ticket progression.
* **Salon & Spa Booking:** Treatment catalog replies, stylist chair slot reservation preventing double-bookings, and 24-hour confirmation/reschedule reminders.
* **School Admissions Inquiry:** Grade-wise tuition and seat-availability lookup, van transport qualification, parent scoring, and Campus Tour booking passes.

### 2. Knowledge Base, Follow-Ups, Broadcasts & Shared Ops
* **Offline Knowledge Base (BM25 RAG):** Upload `.txt`, `.md`, or `.csv` FAQs/price lists (`knowledge_docs`) indexed via pure-JS Okapi BM25 across all 7 bots—with optional LLM grounding when an AI key is configured.
* **Unified Shared Human Inbox & SLA Queue (`#/inbox`):** Aggregates all 7 vertical threads in one agent queue with automatic Medical Guardrail & Complaint surfacing, agent assignment, internal notes, direct replies, and one-click AI bot resume.
* **Automated Follow-Up Sequences & 15s Background Scheduler:** Timed `+1h`, `+24h`, and `+3d` WhatsApp reminders (`followup_sequences`) backed by a persistent SQLite `scheduled_jobs` worker (`15s` polling loop) with queue controls and instant manual runner.
* **Segmented Broadcast Campaigns:** Customer targeting across SQLite segments with Sent → Delivered → Read → Replied → Converted funnel telemetry.
* **WhatsApp Payment Links & COD Anti-RTO Risk Shield (`#/payments`):** One-click **Easypaisa / JazzCash / Raast** (PKR) and **Stripe** (USD) advance deposit links inside WhatsApp plus an automated COD buyer risk scorer (`Low` / `Medium` / `High Risk`) that gates repeat-RTO buyers behind a required deposit link before dispatch confirmation.

### 3. Real-World Connectors, Live Google Sync & Exports
* **Meta WhatsApp Cloud API:** Challenge verification (`GET /api/webhooks/whatsapp`), strict HMAC-SHA256 `X-Hub-Signature-256` verification (`POST /api/webhooks/whatsapp`), interactive/text/media parsing, and Graph API v20.0 outbound messaging with zero-key Mock Mode default.
* **Live Google Sheets & Calendar Sync:** Automatically appends rows to Google Sheets on COD confirmations & Hot leads and creates Google Calendar events for Clinic, Real Estate, Salon, and School bookings (offline simulated sync log or live Apps Script Webhook / Google OAuth API).
* **Inbound Store & Lead Webhooks:** Pre-built handlers for Shopify (`orders/create`), WooCommerce (`order.created`), and Meta Lead Ads (`leadgen`).
* **Courier Tracking Adapters:** Unified adapter interface for **PostEx COD**, **TCS Express**, **Leopards Courier**, and **Aramex Express** with hub checkpoints and delivery ETAs.
* **Escalation Alerts & CRM Export:** Forwards Hot leads, Human handoffs, and Medical Guardrail events to **Slack**, **Discord**, **Telegram**, or audit logs, plus RFC-4180 CSV exports for all 7 datasets.

### 4. Client-Readiness, Localization, Multimodal AI & Security
* **Row-Level Multi-Tenant Workspaces & JWT Auth:** `scrypt` password hashing and HS256 JWT authentication with `AsyncLocalStorage` `workspace_id` isolation across all 20 operational SQLite tables, optional clean vs. seeded workspace creation, and owner-isolated private workspaces.
* **Prospect Sharing, Guided Tour, Usage Metering & Proposals:** Read-only prospect preview links (`/#/share/<token>`), a 6-step interactive **Guided Tour**, a live **30-Second Prospect Rebrander** with a **Cold Outreach Pitch Generator** (customized WhatsApp DM + Cold Email), SVG ROI Analytics dashboards with **Client Usage Metering & Retainer Value Report** (`/api/billing/usage`), and tiered proposals (**Starter / Basic**, **Growth / Pro**, **Scale / Enterprise**) with quote IDs, commercial terms, `.txt` export, and print-to-PDF layout.
* **Trilingual & Multimodal Media OCR:** Instant switching between **English**, **Roman Urdu**, and **اردو (Native Urdu RTL)** (`dir="rtl"`), plus voice-note transcription (`.ogg`/`.mp3`/`.wav` via OpenAI Whisper / Gemini Audio or offline demo fallback), payment screenshot OCR with TID/amount extraction and pending deposit auto-verification, prescription guardrails, and importable **n8n v1 `.json`** workflows pre-wired to live endpoints.
* **Security & CI Hardening:** AES-256-GCM encryption at rest (`enc:v1:...`) for AI, WhatsApp, Telegram, Google OAuth, and JWT secrets (never exposed to clients), schema validation middleware, sliding-window rate limiting (`429`), consistent JSON error envelopes, container healthchecks, and automated GitHub Actions CI.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, SVG Analytics Charts, Print-Ready PDF CSS |
| **Backend** | Node.js 22+, Express 4, Built-in `node:crypto` & `node:sqlite` |
| **Database** | SQLite via `node:sqlite` (`WAL` mode, auto-seeded & auto-migrated) |
| **Deployment** | Multi-stage Alpine `Dockerfile`, Render / Railway / VPS ready |

---

## Quick Start

### 1. Run Locally (Development)
```bash
npm install
npm run dev
```
* Frontend (Vite HMR): `http://127.0.0.1:5173/` (proxies `/api/*` to `:3001`)
* Backend API: `http://127.0.0.1:3001/`

### 2. Run Locally (Production Single Server)
```bash
npm install
npm run build
npm start
```
Open `http://127.0.0.1:3001/`. Check service health at `http://127.0.0.1:3001/api/health`.

### 3. Run with Docker
```bash
cp .env.example .env
# Generate strong FLOWOPS_ENCRYPTION_KEY and JWT_SECRET in .env
docker build -t flowops-studio .
docker run -d -p 3001:3001 --env-file .env -v flowops_data:/app/data --name flowops-studio flowops-studio
```

---

## Demo Accounts & Interactive Links

| Feature | Credentials / Path | Purpose |
| :--- | :--- | :--- |
| **Agency Admin Login** | `demo@flowops.pk` / `flowops123` | Manage `WS-101`, `WS-103`, and private workspaces |
| **Brand Owner Login** | `client@khaas.pk` / `client123` | Branded workspace (`WS-102` — *Khaas Studio PK*) |
| **Read-Only Share Links** | `/#/share/flowops-demo-share`, `/#/share/khaas-studio-share`, `/#/share/nexus-global-share` | Prospect-safe preview with metrics and sample chats |
| **Guided Tour** | `/?tour=1` or **Guided Tour** button | Interactive 6-step product walkthrough |

---

## API Overview

* **System & Config:** `GET /api/health`, `GET /api/hub`, `POST /api/settings`, `POST /api/market/toggle`, `POST /api/lang/toggle`, `GET/POST /api/prospect`, `POST /api/reset`
* **Vertical Engines:** `/api/cod/*`, `/api/clinic/*`, `/api/agency/*`, `/api/realestate/*`, `/api/restaurant/*`, `/api/salon/*`, `/api/school/*`
* **KB, Sequences & Broadcasts:** `/api/kb/*`, `/api/followups/*`, `/api/broadcasts/*`
* **Connectors, Webhooks, Google Sync, Couriers & CSV:** `GET/POST /api/connectors/*`, `GET/POST /api/integrations/google/*`, `GET/POST /api/webhooks/whatsapp`, `POST /api/webhooks/shopify-order`, `POST /api/webhooks/woocommerce-order`, `POST /api/webhooks/meta-lead`, `GET /api/couriers/list`, `POST /api/couriers/track`, `GET /api/export/csv?dataset=<table_name>`
* **Inbox, Scheduler & Payments:** `GET/POST /api/inbox/*`, `GET/POST /api/scheduler/*`, `GET/POST /api/payments/*`
* **Auth, Workspaces, Share, Analytics, Metering & n8n:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET/POST /api/workspaces/*`, `GET /api/share/:token`, `GET /api/analytics/overview`, `GET /api/billing/usage`, `POST /api/media/simulate`, `GET /api/blueprints/export`

---

## Verification & Deployment

### Automated Test Suite
```bash
npm test
```
Runs `server/test.js` against an ephemeral server covering all 7 niche engines, BM25 knowledge base search, Unified Shared Inbox & 15s background scheduler jobs, payment links & Anti-RTO buyer risk shield, `+1h/+24h/+3d` sequences, broadcast conversion funnels, WhatsApp Cloud API verification & HMAC signature checks, Shopify/WooCommerce/Meta webhooks, live Google Sheets & Calendar sync, 4 courier adapters, CSV exports, JWT authentication, row-level `workspace_id` tenant isolation, share links, analytics & usage metering, Urdu RTL replies, multimodal voice/receipt OCR verification, n8n workflow exports, AES-256-GCM secret encryption, validation rules, and sliding-window rate limiting.

### Production Deployment
Copy [.env.example](.env.example) to `.env` to configure encryption keys, JWT secrets, rate limits, and optional external API keys, then follow [DEPLOY.md](DEPLOY.md) for Render, Railway, or Ubuntu VPS + Nginx SSL deployment.
