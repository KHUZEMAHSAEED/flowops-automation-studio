# FlowOps Automation Studio — Production Deployment Guide

Deploy the full-stack React + Node.js (`node:sqlite`) platform cleanly on **Render**, **Railway**, or an **Ubuntu VPS**. By default, the app starts offline in Smart Demo Engine mode and requires zero paid API keys.

---

## 1. Pre-Deploy Security Checklist

Generate two strong 64-character random hex secrets (never commit `.env` to Git):

```bash
node -e "console.log('FLOWOPS_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Refer to [.env.example](.env.example) for all supported environment variables:
- `NODE_ENV=production`
- `HOST=0.0.0.0`
- `PORT=3001` (or platform-assigned `$PORT`)
- `FLOWOPS_DATA_DIR=/app/data`
- `FLOWOPS_ENCRYPTION_KEY` (encrypts saved Gemini/OpenAI/WhatsApp/Telegram tokens via AES-256-GCM at rest)
- `JWT_SECRET` (signs multi-tenant workspace HS256 JWT tokens)
- `RATE_LIMIT_MAX=300` and `RATE_LIMIT_AUTH_MAX=40`

---

## 2. Option A: Deploy on Render (Docker or Native Node)

1. Push your repository to GitHub/GitLab.
2. On Render, create **New -> Web Service** and connect the repository.
3. Choose **Environment: Docker** (automatically uses the root `Dockerfile`) or **Node** with Node 22+:
   - Build command (if Node runtime): `npm ci && npm run build`
   - Start command (if Node runtime): `npm start`
4. Add a **Persistent Disk**:
   - Mount Path: `/app/data`
   - Size: `1 GB`
5. Set Environment Variables (`NODE_ENV=production`, `FLOWOPS_DATA_DIR=/app/data`, `FLOWOPS_ENCRYPTION_KEY`, `JWT_SECRET`).
6. Health Check Path: `/api/health`.

---

## 3. Option B: Deploy on Railway

1. Create a new Railway project -> **Deploy from GitHub repo** (Railway detects `Dockerfile` automatically).
2. Open **Volumes** -> **Add Volume** -> Mount Path: `/app/data`.
3. Under **Variables**, add:
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`
   - `FLOWOPS_DATA_DIR=/app/data`
   - `FLOWOPS_ENCRYPTION_KEY=<64-hex-chars>`
   - `JWT_SECRET=<64-hex-chars>`
4. Under **Settings -> Healthcheck Path**, set `/api/health`.
5. Generate your Railway public HTTPS domain (`https://your-app.up.railway.app`).

---

## 4. Option C: Self-Hosted Ubuntu VPS (Docker + Nginx HTTPS)

### Step 1: Build & Run Container
```bash
git clone <your-repo-url> flowops
cd flowops
cp .env.example .env
# Edit .env and paste generated FLOWOPS_ENCRYPTION_KEY & JWT_SECRET

docker build -t flowops-studio .
docker run -d \
  --name flowops-studio \
  --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:3001:3001 \
  -v flowops_data:/app/data \
  flowops-studio
```

Verify healthcheck locally:
```bash
curl http://127.0.0.1:3001/api/health
```

### Step 2: Nginx Reverse Proxy + Certbot SSL
Meta WhatsApp Cloud API, Shopify, and WooCommerce require HTTPS callbacks:

```nginx
server {
    listen 80;
    server_name demo.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable HTTPS with Let's Encrypt:
```bash
sudo certbot --nginx -d demo.yourdomain.com
```

---

## 5. Connecting Real Webhooks After Deploy

Once deployed over HTTPS (`https://demo.yourdomain.com`):
1. Open **Connectors -> WhatsApp Cloud API** in the web UI.
2. Register your Meta Webhook Callback URL: `https://demo.yourdomain.com/api/webhooks/whatsapp` with your Verify Token and App Secret (strict HMAC `X-Hub-Signature-256` verification activates automatically).
3. Point Shopify **Order Creation** webhooks to `https://demo.yourdomain.com/api/webhooks/shopify-order`.
4. Point WooCommerce **Order Created** webhooks to `https://demo.yourdomain.com/api/webhooks/woocommerce-order`.
5. Point Meta Instant Forms / CRM / n8n nodes to `https://demo.yourdomain.com/api/webhooks/meta-lead` or download pre-wired workflows directly from the **n8n** tab.
