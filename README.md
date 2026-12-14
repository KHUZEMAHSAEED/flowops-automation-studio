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

### 2. Knowledge Base, Follow-Ups & Broadcasts
* **Offline Knowledge Base (BM25 RAG):** Upload `.txt`, `.md`, or `.csv` FAQs/price lists (`knowledge_docs`) indexed via pure-JS Okapi BM25 across all 7 bots—with optional LLM grounding when an AI key is configured.
* **Automated Follow-Up Sequences:** Timed `+1h`, `+24h`, and `+3d` WhatsApp reminders (`followup_sequences`) with live timeline status and automatic stop on customer reply.
* **Segmented Broadcast Campaigns:** Customer targeting across SQLite segments with Sent → Delivered → Read → Replied → Converted funnel telemetry.

### 3. Real-World Connectors & Exports
* **Meta WhatsApp Cloud API:** Challenge verification (`GET /api/webhooks/whatsapp`), strict HMAC-SHA256 `X-Hub-Signature-256` verification (`POST /api/webhooks/whatsapp`), interactive/text/media parsing, and Graph API v20.0 outbound messaging with zero-key Mock Mode default.
* **Inbound Store & Lead Webhooks:** Pre-built handlers for Shopify (`orders/create`), WooCommerce (`order.created`), and Meta Lead Ads (`leadgen`).
* **Courier Tracking Adapters:** Unified adapter interface for **PostEx COD**, **TCS Express**, **Leopards Courier**, and **Aramex Express** with hub checkpoints and delivery ETAs.
* **Escalation Alerts & CRM Export:** Forwards Hot leads, Human handoffs, and Medical Guardrail events to **Slack**, **Discord**, **Telegram**, or audit logs, plus RFC-4180 CSV exports for all 7 datasets.

### 4. Client-Readiness, Localization & Security
* **Multi-Tenant Workspaces & JWT Auth:** `scrypt` password hashing and HS256 JWT authentication with public demo workspaces and private owner-isolated workspaces.
* **Prospect Sharing, Guided Tour & Proposals:** Read-only prospect preview links (`/#/share/<token>`), a 6-step interactive **Guided Tour**, a live **30-Second Prospect Rebrander**, SVG ROI Analytics dashboards, and tiered proposals (**Starter / Basic**, **Growth / Pro**, **Scale / Enterprise**) with quote IDs, commercial terms, `.txt` export, and print-to-PDF layout.
* **Trilingual & Rich Media Simulator:** Instant switching between **English**, **Roman Urdu**, and **اردو (Native Urdu RTL)** (`dir="rtl"`), plus simulated WhatsApp voice-note waveforms, payment receipts, prescription photo guardrails, typing indicators, and importable **n8n v1 `.json`** workflows pre-wired to live endpoints.
* **Security Hardening:** AES-256-GCM encryption at rest (`enc:v1:...`) for AI, WhatsApp, Telegram, and JWT secrets (never exposed to clients), schema validation middleware, sliding-window rate limiting (`429`), consistent JSON error envelopes, and container healthchecks.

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
* **Connectors, Webhooks, Couriers & CSV:** `GET/POST /api/connectors/*`, `GET/POST /api/webhooks/whatsapp`, `POST /api/webhooks/shopify-order`, `POST /api/webhooks/woocommerce-order`, `POST /api/webhooks/meta-lead`, `GET /api/couriers/list`, `POST /api/couriers/track`, `GET /api/export/csv?dataset=<table_name>`
* **Auth, Workspaces, Share, Analytics & n8n:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET/POST /api/workspaces/*`, `GET /api/share/:token`, `GET /api/analytics/overview`, `POST /api/media/simulate`, `GET /api/blueprints/export`

---

## Verification & Deployment

### Automated Test Suite
```bash
npm test
```
Runs `server/test.js` against an ephemeral server covering all 7 niche engines, BM25 knowledge base search, `+1h/+24h/+3d` sequences, broadcast conversion funnels, WhatsApp Cloud API verification & HMAC signature checks, Shopify/WooCommerce/Meta webhooks, 4 courier adapters, CSV exports, JWT authentication, private tenant isolation, share links, analytics telemetry, Urdu RTL replies, voice/image media simulation, n8n workflow exports, AES-256-GCM secret encryption, validation rules, and sliding-window rate limiting.

### Production Deployment
Copy [.env.example](.env.example) to `.env` to configure encryption keys, JWT secrets, rate limits, and optional external API keys, then follow [DEPLOY.md](DEPLOY.md) for Render, Railway, or Ubuntu VPS + Nginx SSL deployment.
