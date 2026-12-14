import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  APP_ROOT,
  addMessage,
  clearProspectOverrides,
  currentWorkspaceId,
  effectiveMarketConfig,
  formatMoney,
  getAllSettings,
  getConnectorEvents,
  getDb,
  getMessages,
  getSecretSetting,
  getSetting,
  getWebhookLogs,
  hasSecretSetting,
  logConnectorEvent,
  logWebhook,
  marketConfig,
  nowStamp,
  plain,
  plainAll,
  runWithWorkspace,
  seedDemoData,
  seedWorkspaceOperationalData,
  setSetting,
  tomorrowDate,
} from './db.js';
import {
  clinicAvailableSlots,
  dispatchFollowupStep,
  handleAgencyMessage,
  handleClinicMessage,
  handleCodMessage,
  handleMediaMessage,
  handleRealEstateMessage,
  handleRestaurantMessage,
  handleSalonMessage,
  handleSchoolMessage,
  realEstateAvailableSlots,
  salonAvailableSlots,
  schoolAvailableSlots,
} from './aiEngine.js';
import {
  applyWorkspaceSettings,
  extractAuthUser,
  hashPassword,
  listVisibleWorkspaces,
  sanitizeWorkspace,
  signJwt,
  snapshotCurrentOverrides,
  verifyPassword,
} from './auth.js';
import { buildImportableBlueprints, computeAnalyticsOverview, computeBillingUsage } from './analytics.js';
import { createRateLimiter, sendError, validateMiddleware } from './security.js';
import {
  assignInboxThread,
  cancelScheduledJob,
  enqueueScheduledJob,
  getInboxThreadDetail,
  listInboxThreads,
  listScheduledJobs,
  processDueJobs,
  replyInboxThread,
  resolveInboxThread,
  startSchedulerWorker,
} from './inbox.js';
import {
  createPaymentLink,
  evaluateCodOrderRisk,
  markPaymentLinkPaid,
  recordBuyerRiskOutcome,
} from './payments.js';
import {
  createGoogleCalendarEvent,
  listGoogleSyncEvents,
  syncRowToGoogleSheet,
} from './googleSync.js';
import { chunkKnowledgeText, searchKnowledgeBase } from './kb.js';
import {
  dispatchAlert,
  exportDatasetCsv,
  getExportableDatasets,
  sendWhatsAppOutbound,
  verifyMetaSignature,
} from './connectors.js';
import { listCourierAdapters, trackParcel } from './couriers.js';

function registerTakeoverRoutes(app, prefix, niche, table, codeCol, eventPrefix) {
  app.post(`${prefix}/human-reply`, (req, res) => {
    const { thread_id = '', text = '' } = req.body || {};
    if (!thread_id || !String(text).trim()) {
      return res.status(400).json({ ok: false, error: 'Missing thread_id or reply' });
    }
    getDb().prepare(`UPDATE ${table} SET bot_paused = 1 WHERE workspace_id = ? AND ${codeCol} = ?`).run(currentWorkspaceId(), thread_id);
    addMessage(niche, thread_id, 'human', String(text).trim());
    logWebhook(niche, `${eventPrefix}.human_replied`, 'outbound', { thread_id, message: String(text).trim() });
    res.json({ ok: true });
  });

  app.post(`${prefix}/toggle-bot`, (req, res) => {
    const { thread_id = '', paused = 0 } = req.body || {};
    getDb().prepare(`UPDATE ${table} SET bot_paused = ? WHERE workspace_id = ? AND ${codeCol} = ?`).run(paused ? 1 : 0, currentWorkspaceId(), thread_id);
    res.json({ ok: true });
  });
}

function registerMessageRoute(app, prefix, niche, handler, defaultThread = '') {
  app.post(`${prefix}/messages`, async (req, res) => {
    const body = req.body || {};
    const tid = String(body.thread_id || defaultThread || '').trim();
    if (!tid) return res.status(400).json({ ok: false, error: 'Missing thread_id' });

    if (body.media_type) {
      const result = await handleMediaMessage(niche, tid, body);
      return res.json({ ok: true, result });
    }

    const text = String(body.text || '');
    const buttonId = String(body.button_id || '');
    if (!text && !buttonId) {
      return res.status(400).json({ ok: false, error: 'Missing thread_id or message' });
    }
    const result = await handler(tid, text, buttonId);
    res.json({ ok: true, result });
  });
}

export function createApp(options = {}) {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use((err, _req, res, next) => {
    if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
      return sendError(res, 400, 'Invalid JSON request body', 'INVALID_JSON');
    }
    return next(err);
  });

  const apiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: options.rateLimitMax || Number(process.env.RATE_LIMIT_MAX || 300),
    prefix: 'api',
  });
  const authLimiter = createRateLimiter({
    windowMs: 60_000,
    max: options.authRateLimitMax || Number(process.env.RATE_LIMIT_AUTH_MAX || 40),
    prefix: 'auth',
    message: 'Too many authentication attempts — wait a minute and retry.',
  });
  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  // Row-level multi-tenant workspace binding (header X-Workspace-Id or active_workspace_id)
  app.use('/api', (req, res, next) => {
    const db = getDb();
    let wsId = Number(getSetting('active_workspace_id', '1')) || 1;
    const headerWs = req.get('x-workspace-id');
    if (headerWs !== undefined && String(headerWs).trim() !== '') {
      const requestedId = Number(headerWs);
      const ws = Number.isFinite(requestedId) && requestedId > 0
        ? plain(db.prepare('SELECT id, owner_id, is_private FROM workspaces WHERE id = ?').get(requestedId))
        : null;
      if (!ws) {
        return sendError(res, 404, 'Workspace not found', 'NOT_FOUND');
      }
      if (Number(ws.is_private) === 1) {
        const user = extractAuthUser(req);
        if (!user || Number(ws.owner_id) !== Number(user.id)) {
          return sendError(res, 403, 'Access denied to private workspace', 'FORBIDDEN');
        }
      }
      wsId = Number(ws.id);
    }
    return runWithWorkspace(wsId, () => next());
  });

  app.get('/api/health', (_req, res) => {
    const db = getDb();
    const row = db.prepare('SELECT 1 AS alive').get();
    res.json({
      ok: true,
      status: row?.alive === 1 ? 'healthy' : 'degraded',
      uptime_sec: Math.round(process.uptime()),
      db: 'connected',
      version: '1.0.0',
    });
  });

  const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  // Global Hub & Settings
  app.get('/api/hub', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const settings = getAllSettings();
    const mkt = effectiveMarketConfig();
    const activeWs = plain(db.prepare('SELECT * FROM workspaces WHERE id = ?').get(wsId));
    res.json({
      ok: true,
      settings: {
        agency_name: settings.agency_name,
        market_mode: settings.market_mode,
        lang_mode: settings.lang_mode || 'en',
        ai_provider: settings.ai_provider,
        ai_configured: hasSecretSetting('ai_api_key') || Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
        active_workspace_id: wsId,
      },
      active_workspace: sanitizeWorkspace(activeWs),
      market: mkt,
      counts: {
        cod_orders: db.prepare('SELECT COUNT(*) AS c FROM cod_orders WHERE workspace_id = ?').get(wsId).c,
        clinic_appointments: db.prepare('SELECT COUNT(*) AS c FROM clinic_appointments WHERE workspace_id = ?').get(wsId).c,
        agency_clients: db.prepare('SELECT COUNT(*) AS c FROM agency_clients WHERE workspace_id = ?').get(wsId).c,
        agency_leads: db.prepare('SELECT COUNT(*) AS c FROM agency_leads WHERE workspace_id = ?').get(wsId).c,
        realestate_leads: db.prepare('SELECT COUNT(*) AS c FROM realestate_leads WHERE workspace_id = ?').get(wsId).c,
        restaurant_orders: db.prepare('SELECT COUNT(*) AS c FROM restaurant_orders WHERE workspace_id = ?').get(wsId).c,
        salon_bookings: db.prepare('SELECT COUNT(*) AS c FROM salon_bookings WHERE workspace_id = ?').get(wsId).c,
        school_inquiries: db.prepare('SELECT COUNT(*) AS c FROM school_inquiries WHERE workspace_id = ?').get(wsId).c,
        knowledge_docs: db.prepare('SELECT COUNT(*) AS c FROM knowledge_docs WHERE workspace_id = ?').get(wsId).c,
        followup_sequences: db.prepare("SELECT COUNT(*) AS c FROM followup_sequences WHERE workspace_id = ? AND status = 'Active'").get(wsId).c,
        broadcast_campaigns: db.prepare('SELECT COUNT(*) AS c FROM broadcast_campaigns WHERE workspace_id = ?').get(wsId).c,
      },
    });
  });

  app.post(
    '/api/settings',
    validateMiddleware({
      agency_name: { type: 'string', minLen: 2, maxLen: 120 },
      market_mode: { type: 'string', enum: ['pk', 'intl'] },
      lang_mode: { type: 'string', enum: ['en', 'ur', 'ur-script'] },
      ai_provider: { type: 'string', enum: ['demo', 'gemini', 'openai'] },
      ai_api_key: { type: 'string', maxLen: 500 },
    }),
    (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const oldMarket = getSetting('market_mode', 'pk');
    const newMarket = ['pk', 'intl'].includes(body.market_mode) ? body.market_mode : oldMarket;
    setSetting('market_mode', newMarket);

    if (['en', 'ur', 'ur-script'].includes(body.lang_mode)) {
      setSetting('lang_mode', body.lang_mode);
    }
    if (typeof body.agency_name === 'string' && body.agency_name.trim()) {
      setSetting('agency_name', body.agency_name.trim());
    }
    if (['demo', 'gemini', 'openai'].includes(body.ai_provider)) {
      setSetting('ai_provider', body.ai_provider);
    }
    if (typeof body.ai_api_key === 'string' && body.ai_api_key.trim() !== '__KEEP__') {
      setSetting('ai_api_key', body.ai_api_key.trim());
    }
    if (oldMarket !== newMarket || body.reseed) {
      seedDemoData(db, false, false);
    }
    res.json({ ok: true, market_mode: newMarket });
  });

  app.post('/api/market/toggle', (req, res) => {
    const db = getDb();
    const next = getSetting('market_mode', 'pk') === 'pk' ? 'intl' : 'pk';
    setSetting('market_mode', next);
    seedDemoData(db, false, true);
    res.json({ ok: true, market_mode: next });
  });

  app.post('/api/lang/toggle', (req, res) => {
    const requested = req.body?.mode;
    const valid = ['en', 'ur', 'ur-script'];
    if (valid.includes(requested)) {
      setSetting('lang_mode', requested);
      return res.json({ ok: true, lang_mode: requested });
    }
    const cur = getSetting('lang_mode', 'en');
    const idx = valid.indexOf(cur);
    const next = valid[(idx + 1) % valid.length];
    setSetting('lang_mode', next);
    res.json({ ok: true, lang_mode: next });
  });

  app.get('/api/prospect', (req, res) => {
    const db = getDb();
    const settings = getAllSettings();
    const mkt = effectiveMarketConfig();
    const firstProduct = plain(db.prepare('SELECT * FROM cod_products ORDER BY id ASC LIMIT 1').get());
    const firstService = plain(db.prepare('SELECT * FROM clinic_services ORDER BY id ASC LIMIT 1').get());
    const firstProperty = plain(db.prepare('SELECT * FROM realestate_properties ORDER BY id ASC LIMIT 1').get());
    res.json({
      ok: true,
      prospect: {
        cod_store_name: mkt.cod_store_name,
        cod_courier: mkt.cod_courier,
        city: mkt.cod_cities[0] || '',
        product_name: firstProduct?.name || '',
        product_price: mkt.mode === 'pk' ? firstProduct?.price_pk || 2450 : firstProduct?.price_intl || 29,
        clinic_name: mkt.clinic_name,
        clinic_address: mkt.clinic_address,
        clinic_hours: mkt.clinic_hours,
        service_name: firstService?.name || '',
        service_price: mkt.mode === 'pk' ? firstService?.price_pk || 18000 : firstService?.price_intl || 240,
        re_agency_name: mkt.re_agency_name,
        re_city: mkt.re_city,
        re_property_title: firstProperty?.title || '',
        re_property_price: mkt.mode === 'pk' ? firstProperty?.price_pk || 85000000 : firstProperty?.price_intl || 520000,
        rest_name: mkt.rest_name,
        salon_name: mkt.salon_name,
        school_name: mkt.school_name,
      },
      currency: mkt.currency,
      is_rebranded: mkt.is_rebranded,
      lang_mode: settings.lang_mode,
    });
  });

  app.post('/api/prospect', (req, res) => {
    const db = getDb();
    const body = req.body || {};
    if (body.reset) {
      clearProspectOverrides(db);
      seedDemoData(db, false, true);
      return res.json({ ok: true, reset: true });
    }

    const mode = getSetting('market_mode', 'pk');
    const keys = {
      prospect_cod_name: body.cod_store_name,
      prospect_cod_courier: body.cod_courier,
      prospect_city: body.city,
      prospect_clinic_name: body.clinic_name,
      prospect_clinic_address: body.clinic_address,
      prospect_clinic_hours: body.clinic_hours,
      prospect_re_name: body.re_agency_name,
      prospect_re_city: body.re_city,
      prospect_rest_name: body.rest_name,
      prospect_salon_name: body.salon_name,
      prospect_school_name: body.school_name,
    };
    for (const [k, v] of Object.entries(keys)) {
      if (typeof v === 'string') setSetting(k, v.trim());
    }

    const firstProd = plain(db.prepare('SELECT id FROM cod_products ORDER BY id ASC LIMIT 1').get());
    if (firstProd && body.product_name) {
      const priceCol = mode === 'pk' ? 'price_pk' : 'price_intl';
      db.prepare(`UPDATE cod_products SET name = ?, ${priceCol} = ? WHERE id = ?`).run(
        String(body.product_name).trim(),
        Math.max(1, Number(body.product_price || 2450)),
        firstProd.id
      );
    }

    const firstSvc = plain(db.prepare('SELECT id FROM clinic_services ORDER BY id ASC LIMIT 1').get());
    if (firstSvc && body.service_name) {
      const feeCol = mode === 'pk' ? 'price_pk' : 'price_intl';
      db.prepare(`UPDATE clinic_services SET name = ?, ${feeCol} = ? WHERE id = ?`).run(
        String(body.service_name).trim(),
        Math.max(1, Number(body.service_price || 18000)),
        firstSvc.id
      );
    }

    const firstProp = plain(db.prepare('SELECT id FROM realestate_properties ORDER BY id ASC LIMIT 1').get());
    if (firstProp && body.re_property_title) {
      const propCol = mode === 'pk' ? 'price_pk' : 'price_intl';
      db.prepare(`UPDATE realestate_properties SET title = ?, ${propCol} = ? WHERE id = ?`).run(
        String(body.re_property_title).trim(),
        Math.max(1, Number(body.re_property_price || 85000000)),
        firstProp.id
      );
    }

    res.json({ ok: true });
  });

  app.post('/api/reset', (req, res) => {
    setSetting('lang_mode', 'en');
    setSetting('market_mode', 'pk');
    seedDemoData(getDb(), false, true, true);
    res.json({ ok: true });
  });

  // ==================== NICHE 1: COD E-COMMERCE ====================
  app.get('/api/cod/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const orders = plainAll(db.prepare('SELECT * FROM cod_orders WHERE workspace_id = ? ORDER BY id DESC').all(wsId)).map((o) => ({
      ...o,
      risk: evaluateCodOrderRisk({
        phone: o.phone,
        customer_name: o.customer_name,
        city: o.city,
        amount: o.amount,
        currency: o.currency,
      }),
    }));
    const products = plainAll(db.prepare('SELECT * FROM cod_products ORDER BY id ASC').all());
    const threadId = String(req.query.thread_id || orders[0]?.order_code || 'ORD-1042');
    const messages = getMessages('cod', threadId);
    const logs = getWebhookLogs('cod', 12);

    let confirmed = 0;
    let savedRto = 0;
    let recovered = 0;
    for (const o of orders) {
      if (['COD-Confirmed', 'Dispatched'].includes(o.status)) confirmed++;
      savedRto += Number(o.rto_saved || 0);
      if (o.tracking_code === 'CART-DROP' && o.status === 'COD-Confirmed') recovered += Number(o.amount || 0);
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      products,
      orders,
      active_thread: threadId,
      messages,
      logs,
      kpis: {
        total_orders: orders.length,
        confirmed_count: confirmed,
        confirm_rate: orders.length > 0 ? Math.round((confirmed / orders.length) * 100) : 0,
        rto_saved: savedRto,
        recovered_value: recovered,
      },
    });
  });

  app.post('/api/cod/orders', (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const productId = Number(body.product_id || 1);
    const qty = Math.max(1, Number(body.qty || 1));
    const isAbandoned = Boolean(body.abandoned);
    const customerName = String(body.customer_name || (mode === 'pk' ? 'Saad Ahmed' : 'Daniel Brooks')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const city = String(body.city || mkt.cod_cities[0]).trim();
    const address = String(body.address || (mode === 'pk' ? 'House 14, Street 7, Gulberg II' : 'Apt 902, Downtown Boulevard')).trim();

    const product = plain(db.prepare('SELECT * FROM cod_products WHERE id = ?').get(productId));
    if (!product) return res.status(404).json({ ok: false, error: 'Product not found' });

    const unitPrice = mode === 'pk' ? Number(product.price_pk) : Number(product.price_intl);
    const total = unitPrice * qty;
    const orderCode = `ORD-${randomInt(1050, 9999)}`;
    const status = isAbandoned ? 'Abandoned Cart' : 'Pending Confirmation';
    const tracking = isAbandoned ? 'CART-DROP' : 'PENDING';

    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO cod_orders (workspace_id, order_code, customer_name, phone, city, address, product_name, qty, amount, currency, courier, tracking_code, status, bot_paused, rto_saved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)'
    ).run(wsId, orderCode, customerName, phone, city, address, product.name, qty, total, mkt.currency, mkt.cod_courier, tracking, status, nowStamp());

    if (isAbandoned) {
      logWebhook('cod', 'shopify.checkout/abandoned', 'inbound', { order_code: orderCode, customer: customerName, amount: total, currency: mkt.currency });
      addMessage(
        'cod',
        orderCode,
        'bot',
        isUr
          ? `Assalam-o-Alaikum ${customerName}! Aap ne **${mkt.cod_store_name}** par **${product.name}** (${formatMoney(total, mkt.currency)}) cart mein chhor diya tha.\n\n**Priority COD dispatch** ke liye neeche button dabain!`
          : `Hi ${customerName}! You left **${product.name}** (${formatMoney(total, mkt.currency)}) in your cart at ${mkt.cod_store_name}.\n\nTap below to complete your Cash-on-Delivery order with **priority dispatch**!`,
        [
          { id: `confirm_order:${orderCode}`, label: 'Complete COD Order' },
          { id: `cancel_order:${orderCode}`, label: 'No Thanks' },
        ]
      );
      logWebhook('cod', 'whatsapp.abandoned_cart_sent', 'outbound', { order_code: orderCode, phone });
    } else {
      logWebhook('cod', 'shopify.order/created', 'inbound', { order_code: orderCode, customer: customerName, product: product.name, total, currency: mkt.currency });
      addMessage(
        'cod',
        orderCode,
        'bot',
        isUr
          ? `Assalam-o-Alaikum ${customerName}! **${mkt.cod_store_name}** par order karne ka shukriya.\n\n• Order: **#${orderCode}**\n• Item: ${qty}x ${product.name}\n• COD Total: **${formatMoney(total, mkt.currency)}**\n• Shehar: ${city}\n\n${mkt.cod_courier} ke zariye dispatch confirm karne ke liye neeche dabain:`
          : `Assalam-o-Alaikum ${customerName}! Thank you for ordering from **${mkt.cod_store_name}**.\n\n• Order: **#${orderCode}**\n• Item: ${qty}x ${product.name}\n• COD Total: **${formatMoney(total, mkt.currency)}**\n• City: ${city}\n\nPlease tap below to confirm dispatch via ${mkt.cod_courier}:`,
        [
          { id: `confirm_order:${orderCode}`, label: 'Confirm Order' },
          { id: `edit_address:${orderCode}`, label: 'Edit Address' },
          { id: `cancel_order:${orderCode}`, label: 'Cancel Order' },
        ]
      );
      logWebhook('cod', 'whatsapp.cod_confirmation_sent', 'outbound', { order_code: orderCode, phone });
    }

    res.json({ ok: true, order_code: orderCode });
  });

  registerMessageRoute(app, '/api/cod', 'cod', handleCodMessage);

  app.post('/api/cod/human-reply', (req, res) => {
    const { thread_id = '', text = '' } = req.body || {};
    if (!thread_id || !text.trim()) return res.status(400).json({ ok: false, error: 'Missing thread_id or reply' });
    getDb().prepare('UPDATE cod_orders SET bot_paused = 1 WHERE workspace_id = ? AND order_code = ?').run(currentWorkspaceId(), thread_id);
    addMessage('cod', thread_id, 'human', text.trim());
    logWebhook('cod', 'dashboard.human_agent_replied', 'outbound', { order_code: thread_id, message: text.trim() });
    res.json({ ok: true });
  });

  app.post('/api/cod/toggle-bot', (req, res) => {
    const { thread_id = '', paused = 0 } = req.body || {};
    getDb().prepare('UPDATE cod_orders SET bot_paused = ? WHERE workspace_id = ? AND order_code = ?').run(paused ? 1 : 0, currentWorkspaceId(), thread_id);
    res.json({ ok: true });
  });

  app.post('/api/cod/dispatch', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const { order_code = '' } = req.body || {};
    const order = plain(db.prepare('SELECT * FROM cod_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, order_code));
    if (order) {
      const tracking =
        order.tracking_code === 'PENDING' || order.tracking_code === 'CART-DROP'
          ? `PX-${randomInt(100000, 999999)}`
          : order.tracking_code;
      db.prepare("UPDATE cod_orders SET status = 'Dispatched', tracking_code = ? WHERE workspace_id = ? AND order_code = ?").run(tracking, wsId, order_code);
      addMessage(
        'cod',
        order_code,
        'bot',
        `Great news! Your order **#${order_code}** has been handed over to **${order.courier}**.`,
        [],
        {
          card: {
            type: 'tracking',
            order_code,
            courier: order.courier,
            tracking_code: tracking,
            status: 'Dispatched',
            city: order.city,
          },
        }
      );
      logWebhook('cod', 'courier.parcel.dispatched', 'outbound', { order_code, tracking });
    }
    res.json({ ok: true });
  });

  // ==================== NICHE 2: CLINICS ====================
  app.get('/api/clinic/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const tomorrow = tomorrowDate();
    const services = plainAll(db.prepare('SELECT * FROM clinic_services ORDER BY id ASC').all());
    const appointments = plainAll(db.prepare('SELECT * FROM clinic_appointments WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const threads = plainAll(db.prepare('SELECT * FROM clinic_threads WHERE workspace_id = ? ORDER BY updated_at DESC').all(wsId));
    const threadId = String(req.query.thread_id || threads[0]?.thread_id || 'CLINIC-DEMO');
    const activeThread = threads.find((t) => t.thread_id === threadId) || null;
    const messages = getMessages('clinic', threadId);
    const logs = getWebhookLogs('clinic', 12);
    const openSlots = clinicAvailableSlots(tomorrow);

    let bookedCount = 0;
    let confirmedCount = 0;
    let afterHours = 0;
    let bookedRevenue = 0;
    for (const a of appointments) {
      if (['Booked', 'Confirmed (Reminder)'].includes(a.status)) {
        bookedCount++;
        bookedRevenue += Number(a.fee || 0);
      }
      if (a.status === 'Confirmed (Reminder)') confirmedCount++;
      const src = String(a.source || '').toLowerCase();
      if (src.includes('ad') || src.includes('pm')) afterHours++;
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      tomorrow,
      open_slots: openSlots,
      services,
      appointments,
      threads,
      active_thread: activeThread,
      messages,
      logs,
      kpis: {
        booked_count: bookedCount,
        confirmed_count: confirmedCount,
        after_hours: afterHours,
        booked_revenue: bookedRevenue,
      },
    });
  });

  app.post('/api/clinic/ad-lead', async (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const patientName = String(body.patient_name || (mode === 'pk' ? 'Hammad Qureshi' : 'Chloe Bennett')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const inquiry = String(body.inquiry || 'Hi, saw your ad for Laser Teeth Whitening. What are the charges and do you have a slot tomorrow?').trim();
    const threadId = `PT-${randomInt(200, 999)}`;

    const wsId = currentWorkspaceId();
    db.prepare('INSERT INTO clinic_threads (workspace_id, thread_id, patient_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      wsId,
      threadId,
      patientName,
      phone,
      'idle',
      nowStamp()
    );
    logWebhook('clinic', 'meta.ad.whatsapp_click', 'inbound', { thread_id: threadId, patient: patientName, time: '10:48 PM (After Hours)' });
    await handleClinicMessage(threadId, inquiry, '');
    res.json({ ok: true, thread_id: threadId });
  });

  registerMessageRoute(app, '/api/clinic', 'clinic', handleClinicMessage, 'CLINIC-DEMO');

  app.post('/api/clinic/human-reply', (req, res) => {
    const { thread_id = '', text = '' } = req.body || {};
    if (!thread_id || !text.trim()) return res.status(400).json({ ok: false, error: 'Missing thread_id or reply' });
    getDb().prepare('UPDATE clinic_threads SET bot_paused = 1, updated_at = ? WHERE workspace_id = ? AND thread_id = ?').run(nowStamp(), currentWorkspaceId(), thread_id);
    addMessage('clinic', thread_id, 'human', text.trim());
    logWebhook('clinic', 'reception.human_replied', 'outbound', { thread_id, message: text.trim() });
    res.json({ ok: true });
  });

  app.post('/api/clinic/toggle-bot', (req, res) => {
    const { thread_id = '', paused = 0 } = req.body || {};
    getDb().prepare('UPDATE clinic_threads SET bot_paused = ? WHERE workspace_id = ? AND thread_id = ?').run(paused ? 1 : 0, currentWorkspaceId(), thread_id);
    res.json({ ok: true });
  });

  app.post('/api/clinic/reminder', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const { booking_code = '', thread_id = 'CLINIC-DEMO' } = req.body || {};
    const appt = plain(db.prepare('SELECT * FROM clinic_appointments WHERE workspace_id = ? AND booking_code = ?').get(wsId, booking_code));
    if (appt) {
      db.prepare('UPDATE clinic_appointments SET reminder_sent = 1 WHERE workspace_id = ? AND booking_code = ?').run(wsId, booking_code);
      addMessage(
        'clinic',
        thread_id,
        'bot',
        `**24-Hour Appointment Reminder**\nHi ${appt.patient_name}, this is a reminder for your **${appt.service_name}** with ${appt.doctor} on **${appt.appt_date} at ${appt.appt_time}**.\n\nPlease tap below to confirm or reschedule:`,
        [
          { id: `confirm_appt:${booking_code}`, label: 'Confirm Visit' },
          { id: `reschedule_appt:${booking_code}`, label: 'Reschedule' },
        ]
      );
      logWebhook('clinic', 'whatsapp.reminder_24h_sent', 'outbound', { booking_code, patient: appt.patient_name });
    }
    res.json({ ok: true });
  });

  // ==================== NICHE 3: MARKETING AGENCIES ====================
  app.get('/api/agency/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const clients = plainAll(db.prepare('SELECT * FROM agency_clients WHERE workspace_id = ? ORDER BY id ASC').all(wsId));
    const clientId = Number(req.query.client_id || 0);

    const allLeads = plainAll(
      db
        .prepare(
          'SELECT l.*, c.name AS client_name, c.routing_channel, c.currency FROM agency_leads l JOIN agency_clients c ON c.id = l.client_id AND c.workspace_id = l.workspace_id WHERE l.workspace_id = ? ORDER BY l.id DESC'
        )
        .all(wsId)
    );
    const leads = clientId > 0 ? allLeads.filter((l) => Number(l.client_id) === clientId) : allLeads;
    const threadId = String(req.query.thread_id || leads[0]?.lead_code || 'LD-801');
    const messages = getMessages('agency', threadId);
    const logs = getWebhookLogs('agency', 12);

    let hotCount = 0;
    let callsBooked = 0;
    let totalRetainer = 0;
    let speedSum = 0;
    for (const c of clients) totalRetainer += Number(c.monthly_retainer || 0);
    for (const l of leads) {
      if (l.tier === 'Hot') hotCount++;
      if (l.status === 'Call Booked') callsBooked++;
      speedSum += Number(l.response_seconds || 6);
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      clients,
      all_leads: allLeads,
      selected_client_id: clientId,
      leads,
      active_thread: threadId,
      messages,
      logs,
      kpis: {
        active_clients: clients.length,
        total_retainer: totalRetainer,
        hot_leads: hotCount,
        calls_booked: callsBooked,
        avg_speed_sec: leads.length > 0 ? Math.round((speedSum / leads.length) * 10) / 10 : 6,
      },
    });
  });

  app.post('/api/agency/leads', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const firstClient = plain(db.prepare('SELECT id FROM agency_clients WHERE workspace_id = ? ORDER BY id ASC LIMIT 1').get(wsId));
    const clientId = Number(body.client_id || firstClient?.id || 0);
    const leadName = String(body.lead_name || (mode === 'pk' ? 'Zeeshan Haider' : 'Nathaniel Cole')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const source = String(body.source || 'Meta Lead Ad').trim();
    const note = String(body.inquiry_note || 'High-intent offer ad').trim();

    const client = plain(db.prepare('SELECT * FROM agency_clients WHERE id = ? AND workspace_id = ?').get(clientId, wsId));
    if (!client) return res.status(404).json({ ok: false, error: 'Client not found' });

    const leadCode = `LD-${randomInt(810, 999)}`;
    const speed = randomInt(4, 8);
    db.prepare(
      'INSERT INTO agency_leads (workspace_id, lead_code, client_id, lead_name, phone, source, inquiry_note, score, tier, status, response_seconds, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?)'
    ).run(wsId, leadCode, clientId, leadName, phone, source, note, 'Qualifying', 'Qualifying', speed, nowStamp());

    logWebhook('agency', 'meta.leadgen.received', 'inbound', { client: client.name, lead_code: leadCode, lead_name: leadName, source });

    const btnMap = {
      'Real Estate': [
        { id: 'need:investment', label: 'Investment / ROI Unit' },
        { id: 'need:residential', label: 'Family Home / Plot' },
      ],
      'Dental Clinic': [
        { id: 'need:implants', label: 'Implants / Aligners' },
        { id: 'need:whitening', label: 'Whitening / Smile Makeover' },
      ],
    };
    const sampleBtns = btnMap[client.industry] || [
      { id: 'need:full_package', label: 'Full Package' },
      { id: 'need:consultation', label: 'Consultation First' },
    ];

    addMessage(
      'agency',
      leadCode,
      'bot',
      isUr
        ? `Assalam-o-Alaikum ${leadName}! **${client.name}** se ${source} par rabta karne ka shukriya *(${speed}s mein reply)*.\n\n3 chote sawal taake hamari team aap ko sahi guide kare:\n**1) Aap kis service ya package mein dilchaspi rakhte hain?**`
        : `Hi ${leadName}! Thanks for submitting your request to **${client.name}** via ${source} *(replied in ${speed}s)*.\n\nQuick 3-step check so our team routes you right away:\n**1) What specific service or goal are you looking for?**`,
      sampleBtns
    );
    logWebhook('agency', 'whatsapp.speed_to_lead_sent', 'outbound', { lead_code: leadCode, speed_seconds: speed });
    res.json({ ok: true, lead_code: leadCode });
  });

  app.post('/api/agency/clients', (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ ok: false, error: 'Client name is required' });

    const industry = String(body.industry || 'Clinic / Med-Spa').trim();
    const retainer = Math.max(0, Number(body.monthly_retainer || (mode === 'pk' ? 75000 : 1200)));
    const adSpend = Math.max(0, Number(body.ad_spend || (mode === 'pk' ? 150000 : 3000)));
    const routing = String(body.routing_channel || 'Client WhatsApp + Google Sheet').trim();
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${randomInt(10, 99)}`;

    const wsId = currentWorkspaceId();
    const result = db
      .prepare(
        'INSERT INTO agency_clients (workspace_id, slug, name, industry, market, monthly_retainer, currency, ad_spend, routing_channel, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(wsId, slug, name, industry, mkt.cod_cities[0], retainer, mkt.currency, adSpend, routing, 'Active', nowStamp());

    const newId = Number(result.lastInsertRowid);
    logWebhook('agency', 'agency.client.auto_onboarded', 'outbound', {
      client_id: newId,
      client_name: name,
      provisioned: ['CRM Pipeline', 'Meta Lead Webhook', 'WhatsApp Welcome Template', 'Weekly ROI Sheet'],
    });
    res.json({ ok: true, client_id: newId });
  });

  registerMessageRoute(app, '/api/agency', 'agency', handleAgencyMessage);

  app.post('/api/agency/human-reply', (req, res) => {
    const { thread_id = '', text = '' } = req.body || {};
    if (!thread_id || !text.trim()) return res.status(400).json({ ok: false, error: 'Missing thread_id or reply' });
    getDb().prepare('UPDATE agency_leads SET bot_paused = 1 WHERE workspace_id = ? AND lead_code = ?').run(currentWorkspaceId(), thread_id);
    addMessage('agency', thread_id, 'human', text.trim());
    logWebhook('agency', 'agency.account_manager_replied', 'outbound', { lead_code: thread_id, message: text.trim() });
    res.json({ ok: true });
  });

  app.post('/api/agency/toggle-bot', (req, res) => {
    const { thread_id = '', paused = 0 } = req.body || {};
    getDb().prepare('UPDATE agency_leads SET bot_paused = ? WHERE workspace_id = ? AND lead_code = ?').run(paused ? 1 : 0, currentWorkspaceId(), thread_id);
    res.json({ ok: true });
  });

  // ==================== NICHE 4: REAL ESTATE ====================
  app.get('/api/realestate/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const tomorrow = tomorrowDate();
    const properties = plainAll(db.prepare('SELECT * FROM realestate_properties ORDER BY id ASC').all());
    const leads = plainAll(db.prepare('SELECT * FROM realestate_leads WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const threadId = String(req.query.thread_id || leads[0]?.lead_code || 'RE-501');
    const messages = getMessages('realestate', threadId);
    const logs = getWebhookLogs('realestate', 12);
    const openSlots = realEstateAvailableSlots(tomorrow);

    let hotLeads = 0;
    let viewingsBooked = 0;
    let pipelineValue = 0;
    const propPriceMap = new Map(properties.map((p) => [p.prop_code, mkt.mode === 'pk' ? p.price_pk : p.price_intl]));
    for (const l of leads) {
      if (l.tier === 'Hot') {
        hotLeads++;
        pipelineValue += Number(propPriceMap.get(l.property_code) || 0);
      }
      if (l.status === 'Hot - Viewing Booked') viewingsBooked++;
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      tomorrow,
      open_slots: openSlots,
      properties,
      leads,
      active_thread: threadId,
      messages,
      logs,
      kpis: {
        total_leads: leads.length,
        hot_leads: hotLeads,
        viewings_booked: viewingsBooked,
        pipeline_value: pipelineValue,
      },
    });
  });

  app.post('/api/realestate/leads', (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const leadName = String(body.lead_name || (mode === 'pk' ? 'Bilal Humayun' : 'Claire Vance')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const source = String(body.source || (mode === 'pk' ? 'Zameen / Property Portal' : 'Meta Lead Ad')).trim();
    const propertyCode = String(body.property_code || '').trim();
    const leadCode = `RE-${randomInt(510, 999)}`;

    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO realestate_leads (workspace_id, lead_code, lead_name, phone, source, property_code, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?)'
    ).run(wsId, leadCode, leadName, phone, source, propertyCode, 'Qualifying', 'Qualifying', nowStamp());

    logWebhook('realestate', 'realestate.portal_lead_received', 'inbound', {
      agency: mkt.re_agency_name,
      lead_code: leadCode,
      lead_name: leadName,
      source,
      property_code: propertyCode || 'General Inquiry',
    });

    const prop = propertyCode
      ? plain(db.prepare('SELECT * FROM realestate_properties WHERE prop_code = ?').get(propertyCode))
      : null;

    const meta = prop
      ? {
          card: {
            type: 'property',
            prop_code: prop.prop_code,
            title: prop.title,
            property_type: prop.property_type,
            intent: prop.intent,
            location: prop.location,
            area_size: prop.area_size,
            price: formatMoney(mode === 'pk' ? prop.price_pk : prop.price_intl, mkt.currency),
            installments: prop.installments,
            map_url: prop.map_url,
          },
        }
      : {};

    addMessage(
      'realestate',
      leadCode,
      'bot',
      isUr
        ? `Assalam-o-Alaikum ${leadName}! **${mkt.re_agency_name}** se ${source} par rabta karne ka shukriya.\n\nAap ko best listings aur viewing slots bhejne ke liye bas 3 sawal:\n**1) Aap kis maqsad ke liye property dekh rahe hain?**`
        : `Assalam-o-Alaikum ${leadName}! Thanks for inquiring with **${mkt.re_agency_name}** via ${source}.\n\nQuick 3-step check so I match the best options & arrange a tour:\n**1) Are you looking to buy a home, invest, or rent?**`,
      [
        { id: 're_intent:buy', label: 'Buy Home / Apartment' },
        { id: 're_intent:invest', label: 'Investment / Plot' },
        { id: 're_intent:rent', label: 'Commercial / Rental' },
      ],
      meta
    );
    logWebhook('realestate', 'whatsapp.re_qualifier_started', 'outbound', { lead_code: leadCode, phone });
    res.json({ ok: true, lead_code: leadCode });
  });

  registerMessageRoute(app, '/api/realestate', 'realestate', handleRealEstateMessage);

  app.post('/api/realestate/human-reply', (req, res) => {
    const { thread_id = '', text = '' } = req.body || {};
    if (!thread_id || !text.trim()) return res.status(400).json({ ok: false, error: 'Missing thread_id or reply' });
    getDb().prepare('UPDATE realestate_leads SET bot_paused = 1 WHERE workspace_id = ? AND lead_code = ?').run(currentWorkspaceId(), thread_id);
    addMessage('realestate', thread_id, 'human', text.trim());
    logWebhook('realestate', 'realestate.agent_replied', 'outbound', { lead_code: thread_id, message: text.trim() });
    res.json({ ok: true });
  });

  app.post('/api/realestate/toggle-bot', (req, res) => {
    const { thread_id = '', paused = 0 } = req.body || {};
    getDb().prepare('UPDATE realestate_leads SET bot_paused = ? WHERE workspace_id = ? AND lead_code = ?').run(paused ? 1 : 0, currentWorkspaceId(), thread_id);
    res.json({ ok: true });
  });

  // ==================== NICHE 5: RESTAURANT & CLOUD KITCHEN ====================
  app.get('/api/restaurant/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const menu = plainAll(db.prepare('SELECT * FROM restaurant_menu ORDER BY id ASC').all());
    const orders = plainAll(db.prepare('SELECT * FROM restaurant_orders WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const threadId = String(req.query.thread_id || orders[0]?.order_code || 'KIT-202');
    const messages = getMessages('restaurant', threadId);
    const logs = getWebhookLogs('restaurant', 12);

    let directRevenue = 0;
    let activeKitchen = 0;
    for (const o of orders) {
      if (o.status !== 'Cancelled') directRevenue += Number(o.amount || 0);
      if (['Preparing', 'Out for Delivery'].includes(o.status)) activeKitchen++;
    }
    const commissionSaved = Math.round(directRevenue * 0.25);

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      menu,
      orders,
      active_thread: threadId,
      messages,
      logs,
      kpis: {
        total_orders: orders.length,
        active_kitchen: activeKitchen,
        direct_revenue: directRevenue,
        commission_saved: commissionSaved,
      },
    });
  });

  app.post('/api/restaurant/orders', (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const customerName = String(body.customer_name || (mode === 'pk' ? 'Aliya Farooq' : 'Noah Reed')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const address = String(body.address || (mode === 'pk' ? 'House 9, Block C, Gulberg III' : 'Marina Promenade Apt 402')).trim();
    const itemCode = String(body.item_code || '').trim();
    const orderCode = `KIT-${randomInt(210, 999)}`;

    const item = itemCode
      ? plain(db.prepare('SELECT * FROM restaurant_menu WHERE item_code = ?').get(itemCode))
      : null;
    const price = item ? (mode === 'pk' ? item.price_pk : item.price_intl) : 0;
    const initialStatus = item ? 'Choosing Delivery' : 'Selecting Items';

    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO restaurant_orders (workspace_id, order_code, customer_name, phone, order_type, items_summary, address, amount, currency, payment_method, prep_eta, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'
    ).run(wsId, orderCode, customerName, phone, 'Delivery', item?.name || '', address, price, mkt.currency, 'Cash on Delivery', mkt.rest_delivery_eta, initialStatus, nowStamp());

    logWebhook('restaurant', 'restaurant.whatsapp_order_started', 'inbound', {
      kitchen: mkt.rest_name,
      order_code: orderCode,
      customer: customerName,
      item: item?.name || 'Menu Browse',
    });

    const menu = plainAll(db.prepare('SELECT * FROM restaurant_menu ORDER BY id ASC').all());
    if (item) {
      addMessage(
        'restaurant',
        orderCode,
        'bot',
        isUr
          ? `Assalam-o-Alaikum ${customerName}! **${mkt.rest_name}** mein **${item.name}** (${formatMoney(price, mkt.currency)}) select ho gaya.\n\n**Delivery** chahiye ya **Self Pickup**?`
          : `Hi ${customerName}! You selected **${item.name}** (${formatMoney(price, mkt.currency)}) at **${mkt.rest_name}**.\n\nChoose **Delivery** or **Self Pickup**:`,
        [
          { id: 'food_type:Delivery', label: `Delivery (${mkt.rest_delivery_eta})` },
          { id: 'food_type:Pickup', label: 'Self Pickup (20 mins)' },
        ]
      );
    } else {
      addMessage(
        'restaurant',
        orderCode,
        'bot',
        isUr
          ? `Assalam-o-Alaikum ${customerName}! **${mkt.rest_name}** par direct order karein (zero commission!). Kaunsi dish order karni hai?`
          : `Welcome ${customerName} to **${mkt.rest_name}**! Pick a fresh dish below to start your direct order:`,
        menu.slice(0, 3).map((m) => ({ id: `food_add:${m.item_code}`, label: m.name }))
      );
    }
    res.json({ ok: true, order_code: orderCode });
  });

  registerMessageRoute(app, '/api/restaurant', 'restaurant', handleRestaurantMessage);

  app.post('/api/restaurant/advance', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const { order_code = '' } = req.body || {};
    const order = plain(db.prepare('SELECT * FROM restaurant_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, order_code));
    if (!order) return res.status(404).json({ ok: false, error: 'Order not found' });

    const nextStatus = order.status === 'Preparing' ? 'Out for Delivery' : 'Delivered';
    db.prepare('UPDATE restaurant_orders SET status = ? WHERE workspace_id = ? AND order_code = ?').run(nextStatus, wsId, order_code);
    addMessage(
      'restaurant',
      order_code,
      'bot',
      nextStatus === 'Out for Delivery'
        ? `Rider has picked up your order **#${order_code}**! Arriving shortly at ${order.address}.`
        : `Order **#${order_code}** has been **Delivered**! Enjoy your meal from ${effectiveMarketConfig().rest_name}.`,
      [],
      {
        card: {
          type: 'food_order',
          order_code,
          items: order.items_summary,
          order_type: order.order_type,
          total: formatMoney(order.amount, order.currency),
          eta: nextStatus === 'Delivered' ? 'Completed' : order.prep_eta,
          status: nextStatus,
        },
      }
    );
    logWebhook('restaurant', `restaurant.order.${nextStatus.toLowerCase().replace(/\s+/g, '_')}`, 'outbound', { order_code, status: nextStatus });
    res.json({ ok: true, status: nextStatus });
  });

  registerTakeoverRoutes(app, '/api/restaurant', 'restaurant', 'restaurant_orders', 'order_code', 'restaurant');

  // ==================== NICHE 6: SALON & SPA BOOKING ====================
  app.get('/api/salon/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const tomorrow = tomorrowDate();
    const services = plainAll(db.prepare('SELECT * FROM salon_services ORDER BY id ASC').all());
    const bookings = plainAll(db.prepare('SELECT * FROM salon_bookings WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const threads = plainAll(db.prepare('SELECT * FROM salon_threads WHERE workspace_id = ? ORDER BY updated_at DESC').all(wsId));
    const threadId = String(req.query.thread_id || threads[0]?.thread_id || 'SALON-DEMO');
    const activeThread = threads.find((t) => t.thread_id === threadId) || null;
    const messages = getMessages('salon', threadId);
    const logs = getWebhookLogs('salon', 12);
    const openSlots = salonAvailableSlots(tomorrow);

    let bookedCount = 0;
    let confirmedCount = 0;
    let bookedRevenue = 0;
    for (const b of bookings) {
      if (['Booked', 'Confirmed (Reminder)'].includes(b.status)) {
        bookedCount++;
        bookedRevenue += Number(b.amount || 0);
      }
      if (b.status === 'Confirmed (Reminder)') confirmedCount++;
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      tomorrow,
      open_slots: openSlots,
      services,
      bookings,
      threads,
      active_thread: activeThread,
      messages,
      logs,
      kpis: {
        booked_count: bookedCount,
        confirmed_count: confirmedCount,
        open_slots_count: openSlots.length,
        booked_revenue: bookedRevenue,
      },
    });
  });

  app.post('/api/salon/leads', async (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const clientName = String(body.client_name || (mode === 'pk' ? 'Hira Salman' : 'Elena Rossi')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const inquiry = String(body.inquiry || 'Hi, how much is Keratin Gloss and do you have slots tomorrow?').trim();
    const threadId = `SL-${randomInt(200, 999)}`;

    const wsId = currentWorkspaceId();
    db.prepare('INSERT INTO salon_threads (workspace_id, thread_id, client_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      wsId,
      threadId,
      clientName,
      phone,
      'idle',
      nowStamp()
    );
    logWebhook('salon', 'instagram.salon_dm.received', 'inbound', { thread_id: threadId, client: clientName });
    await handleSalonMessage(threadId, inquiry, '');
    res.json({ ok: true, thread_id: threadId });
  });

  registerMessageRoute(app, '/api/salon', 'salon', handleSalonMessage, 'SALON-DEMO');

  app.post('/api/salon/reminder', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const { booking_code = '', thread_id = 'SALON-DEMO' } = req.body || {};
    const booking = plain(db.prepare('SELECT * FROM salon_bookings WHERE workspace_id = ? AND booking_code = ?').get(wsId, booking_code));
    if (booking) {
      db.prepare('UPDATE salon_bookings SET reminder_sent = 1 WHERE workspace_id = ? AND booking_code = ?').run(wsId, booking_code);
      addMessage(
        'salon',
        thread_id,
        'bot',
        `**24-Hour Salon Reminder**\nHi ${booking.client_name}, reminder for your **${booking.service_name}** with ${booking.stylist} on **${booking.appt_date} at ${booking.appt_time}**.\n\nTap below to confirm or reschedule:`,
        [
          { id: `salon_confirm:${booking_code}`, label: 'Confirm Visit' },
          { id: `salon_resched:${booking_code}`, label: 'Reschedule' },
        ]
      );
      logWebhook('salon', 'salon.reminder_24h_sent', 'outbound', { booking_code, client: booking.client_name });
    }
    res.json({ ok: true });
  });

  registerTakeoverRoutes(app, '/api/salon', 'salon', 'salon_threads', 'thread_id', 'salon');

  // ==================== NICHE 7: SCHOOL ADMISSIONS INQUIRY ====================
  app.get('/api/school/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const langMode = getSetting('lang_mode', 'en');
    const tomorrow = tomorrowDate();
    const programs = plainAll(db.prepare('SELECT * FROM school_programs ORDER BY id ASC').all());
    const inquiries = plainAll(db.prepare('SELECT * FROM school_inquiries WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const threadId = String(req.query.thread_id || inquiries[0]?.inquiry_code || 'ADM-601');
    const messages = getMessages('school', threadId);
    const logs = getWebhookLogs('school', 12);
    const openSlots = schoolAvailableSlots(tomorrow);

    let hotCount = 0;
    let toursBooked = 0;
    let seatsRemaining = 0;
    for (const p of programs) seatsRemaining += Number(p.seats_left || 0);
    for (const i of inquiries) {
      if (i.tier === 'Hot') hotCount++;
      if (i.status === 'Tour Booked') toursBooked++;
    }

    res.json({
      ok: true,
      lang_mode: langMode,
      market: mkt,
      tomorrow,
      open_slots: openSlots,
      programs,
      inquiries,
      active_thread: threadId,
      messages,
      logs,
      kpis: {
        total_inquiries: inquiries.length,
        hot_inquiries: hotCount,
        tours_booked: toursBooked,
        seats_remaining: seatsRemaining,
      },
    });
  });

  app.post('/api/school/inquiries', (req, res) => {
    const db = getDb();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const parentName = String(body.parent_name || (mode === 'pk' ? 'Mrs. Sadia Tariq' : 'Mrs. Rachel Kim')).trim();
    const studentName = String(body.student_name || (mode === 'pk' ? 'Rayyan Tariq' : 'Ethan Kim')).trim();
    const phone = String(body.phone || mkt.phone_placeholder).trim();
    const source = String(body.source || 'Meta Admission Ad').trim();
    const campus = String(body.preferred_campus || mkt.school_campuses[0]).trim();
    const inquiryCode = `ADM-${randomInt(610, 999)}`;

    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO school_inquiries (workspace_id, inquiry_code, parent_name, student_name, phone, source, preferred_campus, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?)'
    ).run(wsId, inquiryCode, parentName, studentName, phone, source, campus, 'Qualifying', 'Qualifying', nowStamp());

    logWebhook('school', 'school.admission_lead_received', 'inbound', {
      school: mkt.school_name,
      inquiry_code: inquiryCode,
      parent: parentName,
      student: studentName,
      campus,
    });

    const programs = plainAll(db.prepare('SELECT * FROM school_programs ORDER BY id ASC').all());
    addMessage(
      'school',
      inquiryCode,
      'bot',
      isUr
        ? `Assalam-o-Alaikum ${parentName}! **${mkt.school_name}** (${campus}) mein admission inquiry karne ka shukriya.\n\n**${studentName}** ke liye kaunsi grade/class dekh rahe hain?`
        : `Assalam-o-Alaikum ${parentName}! Thank you for inquiring with **${mkt.school_name}** (${campus}).\n\nWhich grade level are you considering for **${studentName}**?`,
      programs.slice(0, 4).map((p) => ({ id: `school_grade:${p.program_code}`, label: p.grade_level }))
    );
    logWebhook('school', 'whatsapp.admissions_welcome_sent', 'outbound', { inquiry_code: inquiryCode, phone });
    res.json({ ok: true, inquiry_code: inquiryCode });
  });

  registerMessageRoute(app, '/api/school', 'school', handleSchoolMessage);

  registerTakeoverRoutes(app, '/api/school', 'school', 'school_inquiries', 'inquiry_code', 'school');

  // ==================== KNOWLEDGE BASE (BM25) ====================
  app.get('/api/kb/docs', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const niche = String(req.query.niche || '').trim();
    const docs = niche
      ? plainAll(db.prepare('SELECT * FROM knowledge_docs WHERE workspace_id = ? AND niche = ? ORDER BY id DESC').all(wsId, niche))
      : plainAll(db.prepare('SELECT * FROM knowledge_docs WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    res.json({
      ok: true,
      docs: docs.map((d) => ({ ...d, chunk_count: chunkKnowledgeText(d.content).length })),
    });
  });

  app.post(
    '/api/kb/docs',
    validateMiddleware({
      niche: { type: 'string', enum: ['all', 'cod', 'clinic', 'agency', 'realestate', 'restaurant', 'salon', 'school'] },
      title: { type: 'string', required: true, minLen: 2, maxLen: 160 },
      content: { type: 'string', required: true, minLen: 5, maxLen: 50000 },
    }),
    (req, res) => {
    const db = getDb();
    const { niche = 'all', title = '', content = '' } = req.body || {};
    if (!String(title).trim() || !String(content).trim()) {
      return res.status(400).json({ ok: false, error: 'Title and content are required' });
    }
    const docCode = `KB-${randomInt(110, 999)}`;
    const chunks = chunkKnowledgeText(String(content));
    const wsId = currentWorkspaceId();
    const result = db
      .prepare('INSERT INTO knowledge_docs (workspace_id, doc_code, niche, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(wsId, docCode, String(niche).trim(), String(title).trim(), String(content).trim(), nowStamp());
    logWebhook('growth', 'kb.document_uploaded', 'inbound', {
      doc_code: docCode,
      niche,
      title: String(title).trim(),
      chunks: chunks.length,
    });
    res.json({ ok: true, id: Number(result.lastInsertRowid), doc_code: docCode, chunk_count: chunks.length });
  });

  app.delete('/api/kb/docs/:id', (req, res) => {
    getDb().prepare('DELETE FROM knowledge_docs WHERE workspace_id = ? AND id = ?').run(currentWorkspaceId(), Number(req.params.id));
    res.json({ ok: true });
  });

  app.post('/api/kb/search', (req, res) => {
    const { niche = 'cod', query = '' } = req.body || {};
    if (!String(query).trim()) return res.status(400).json({ ok: false, error: 'Query is required' });
    const hits = searchKnowledgeBase(String(niche), String(query), 3);
    res.json({ ok: true, hits });
  });

  // ==================== FOLLOW-UP SEQUENCES (+1H / +24H / +3D) ====================
  app.get('/api/followups/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const rows = plainAll(db.prepare('SELECT * FROM followup_sequences WHERE workspace_id = ? ORDER BY id DESC').all(wsId)).map((r) => {
      let history = [];
      try {
        history = JSON.parse(r.history_json || '[]');
      } catch {
        history = [];
      }
      return { ...r, history };
    });

    const enrollable = [
      ...plainAll(db.prepare("SELECT 'cod' AS niche, order_code AS thread_id, customer_name AS name, phone, status FROM cod_orders WHERE workspace_id = ? ORDER BY id DESC LIMIT 4").all(wsId)),
      ...plainAll(db.prepare("SELECT 'clinic' AS niche, thread_id, patient_name AS name, phone, state AS status FROM clinic_threads WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 3").all(wsId)),
      ...plainAll(db.prepare("SELECT 'realestate' AS niche, lead_code AS thread_id, lead_name AS name, phone, status FROM realestate_leads WHERE workspace_id = ? ORDER BY id DESC LIMIT 3").all(wsId)),
      ...plainAll(db.prepare("SELECT 'salon' AS niche, thread_id, client_name AS name, phone, state AS status FROM salon_threads WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 3").all(wsId)),
      ...plainAll(db.prepare("SELECT 'school' AS niche, inquiry_code AS thread_id, parent_name AS name, phone, status FROM school_inquiries WHERE workspace_id = ? ORDER BY id DESC LIMIT 3").all(wsId)),
    ];

    res.json({
      ok: true,
      sequences: rows,
      enrollable,
      logs: getWebhookLogs('growth', 12),
    });
  });

  app.post('/api/followups/enroll', (req, res) => {
    const db = getDb();
    const { niche = 'cod', thread_id = '', recipient_name = '', phone = '' } = req.body || {};
    if (!thread_id || !recipient_name) {
      return res.status(400).json({ ok: false, error: 'thread_id and recipient_name are required' });
    }
    const seqCode = `SEQ-${randomInt(110, 999)}`;
    const stamp = nowStamp();
    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO followup_sequences (workspace_id, seq_code, niche, thread_id, recipient_name, phone, current_step, status, history_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)'
    ).run(wsId, seqCode, String(niche), String(thread_id), String(recipient_name), String(phone), 'Active', '[]', stamp, stamp);
    logWebhook('growth', 'followup.sequence_enrolled', 'inbound', { seq_code: seqCode, niche, thread_id, recipient_name });
    const jobCode = enqueueScheduledJob({
      job_type: 'followup_nudge',
      niche: String(niche),
      thread_id: String(thread_id),
      ref_code: seqCode,
      title: `Auto +1h Follow-Up Nudge (${recipient_name})`,
      delay_minutes: 60,
    });
    res.json({ ok: true, seq_code: seqCode, job_code: jobCode });
  });

  app.post('/api/followups/trigger', (req, res) => {
    const { seq_code = '' } = req.body || {};
    const result = dispatchFollowupStep(String(seq_code));
    if (result.error) return res.status(400).json({ ok: false, error: result.error });
    res.json({ ok: true, result });
  });

  app.post('/api/followups/simulate-reply', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const { seq_code = '', text = 'Yes, I am interested — please call me.' } = req.body || {};
    const seq = plain(db.prepare('SELECT * FROM followup_sequences WHERE workspace_id = ? AND seq_code = ?').get(wsId, seq_code));
    if (!seq) return res.status(404).json({ ok: false, error: 'Sequence not found' });
    addMessage(seq.niche, seq.thread_id, 'customer', String(text));
    res.json({ ok: true });
  });

  // ==================== BROADCAST CAMPAIGNS ====================
  function computeBroadcastSegments(db, mkt) {
    const wsId = currentWorkspaceId();
    const isPk = mkt.mode === 'pk';
    const codAbandoned = db.prepare("SELECT COUNT(*) AS c FROM cod_orders WHERE workspace_id = ? AND status IN ('Abandoned Cart', 'Pending Confirmation')").get(wsId).c;
    const codAll = db.prepare('SELECT COUNT(*) AS c FROM cod_orders WHERE workspace_id = ?').get(wsId).c;
    const clinicUnbooked = db.prepare("SELECT COUNT(*) AS c FROM clinic_appointments WHERE workspace_id = ? AND status = 'Inquiry Only'").get(wsId).c + db.prepare('SELECT COUNT(*) AS c FROM clinic_threads WHERE workspace_id = ?').get(wsId).c;
    const reWarm = db.prepare("SELECT COUNT(*) AS c FROM realestate_leads WHERE workspace_id = ? AND tier IN ('Hot', 'Warm')").get(wsId).c;
    const restDiners = db.prepare('SELECT COUNT(*) AS c FROM restaurant_orders WHERE workspace_id = ?').get(wsId).c;
    const salonClients = db.prepare('SELECT COUNT(*) AS c FROM salon_bookings WHERE workspace_id = ?').get(wsId).c + db.prepare('SELECT COUNT(*) AS c FROM salon_threads WHERE workspace_id = ?').get(wsId).c;
    const schoolParents = db.prepare('SELECT COUNT(*) AS c FROM school_inquiries WHERE workspace_id = ?').get(wsId).c;

    return [
      { id: 'COD Abandoned Carts', niche: 'cod', live_matches: codAbandoned, sim_audience: 185, avg_order: isPk ? 3400 : 48 },
      { id: 'All COD Repeat Buyers', niche: 'cod', live_matches: codAll, sim_audience: 420, avg_order: isPk ? 3800 : 54 },
      { id: 'Clinic Unbooked Inquiries', niche: 'clinic', live_matches: clinicUnbooked, sim_audience: 140, avg_order: isPk ? 11500 : 165 },
      { id: 'Real Estate Warm Buyers', niche: 'realestate', live_matches: reWarm, sim_audience: 95, avg_order: isPk ? 350000 : 6500 },
      { id: 'Restaurant Direct Diners', niche: 'restaurant', live_matches: restDiners, sim_audience: 310, avg_order: isPk ? 1450 : 24 },
      { id: 'Salon & Spa VIPs', niche: 'salon', live_matches: salonClients, sim_audience: 160, avg_order: isPk ? 7800 : 125 },
      { id: 'School Pending Tours', niche: 'school', live_matches: schoolParents, sim_audience: 210, avg_order: isPk ? 22000 : 790 },
    ];
  }

  app.get('/api/broadcasts/state', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const campaigns = plainAll(db.prepare('SELECT * FROM broadcast_campaigns WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    res.json({
      ok: true,
      market: mkt,
      lang_mode: getSetting('lang_mode', 'en'),
      campaigns,
      segments: computeBroadcastSegments(db, mkt),
      logs: getWebhookLogs('growth', 12),
    });
  });

  app.post(
    '/api/broadcasts',
    validateMiddleware({
      title: { type: 'string', required: true, minLen: 2, maxLen: 140 },
      segment: { type: 'string', maxLen: 120 },
      template_body: { type: 'string', required: true, minLen: 5, maxLen: 2000 },
    }),
    (req, res) => {
    const db = getDb();
    const mkt = effectiveMarketConfig();
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const segment = String(body.segment || 'COD Abandoned Carts').trim();
    const templateBody = String(body.template_body || '').trim();
    const sendNow = body.send_now !== false;
    if (!title || !templateBody) {
      return res.status(400).json({ ok: false, error: 'Campaign title and template body are required' });
    }

    const segments = computeBroadcastSegments(db, mkt);
    const segInfo = segments.find((s) => s.id === segment) || segments[0];
    const targetCount = segInfo.sim_audience;
    const sent = sendNow ? targetCount : 0;
    const delivered = sendNow ? Math.round(targetCount * 0.96) : 0;
    const read = sendNow ? Math.round(delivered * 0.78) : 0;
    const replied = sendNow ? Math.round(read * 0.28) : 0;
    const converted = sendNow ? Math.max(2, Math.round(replied * 0.45)) : 0;
    const estRev = converted * segInfo.avg_order;
    const status = sendNow ? 'Sent' : 'Draft';
    const campaignCode = `CMP-${randomInt(310, 999)}`;

    const wsId = currentWorkspaceId();
    db.prepare(
      'INSERT INTO broadcast_campaigns (workspace_id, campaign_code, title, segment, niche, template_body, target_count, sent_count, delivered_count, read_count, replied_count, converted_count, est_revenue, currency, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(wsId, campaignCode, title, segInfo.id, segInfo.niche, templateBody, targetCount, sent, delivered, read, replied, converted, estRev, mkt.currency, status, nowStamp());

    if (sendNow) {
      const targetThread = resolveDefaultThreadForNiche(segInfo.niche);
      addMessage(segInfo.niche, targetThread, 'bot', templateBody, [{ id: 'broadcast_reply', label: 'Claim Offer' }], {
        card: { type: 'broadcast', campaign_code: campaignCode, title, segment: segInfo.id },
      });
      logWebhook('growth', 'broadcast.campaign.dispatched', 'outbound', {
        campaign_code: campaignCode,
        segment: segInfo.id,
        sent,
        delivered,
        read,
        replied,
        converted,
        est_revenue: estRev,
      });
    }

    res.json({ ok: true, campaign_code: campaignCode });
  });

  app.post('/api/broadcasts/advance', (req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const { campaign_code = '' } = req.body || {};
    const cmp = plain(db.prepare('SELECT * FROM broadcast_campaigns WHERE workspace_id = ? AND campaign_code = ?').get(wsId, campaign_code));
    if (!cmp) return res.status(404).json({ ok: false, error: 'Campaign not found' });

    const segments = computeBroadcastSegments(db, mkt);
    const segInfo = segments.find((s) => s.id === cmp.segment) || segments[0];
    const nextSent = cmp.target_count;
    const nextDeliv = Math.min(nextSent, Math.max(cmp.delivered_count, Math.round(nextSent * 0.97)));
    const nextRead = Math.min(nextDeliv, Math.max(cmp.read_count + 8, Math.round(nextDeliv * 0.84)));
    const nextReplied = Math.min(nextRead, cmp.replied_count + 6);
    const nextConv = Math.min(nextReplied, cmp.converted_count + 3);
    const nextRev = nextConv * segInfo.avg_order;

    db.prepare(
      "UPDATE broadcast_campaigns SET sent_count = ?, delivered_count = ?, read_count = ?, replied_count = ?, converted_count = ?, est_revenue = ?, status = 'Completed' WHERE workspace_id = ? AND campaign_code = ?"
    ).run(nextSent, nextDeliv, nextRead, nextReplied, nextConv, nextRev, wsId, campaign_code);

    logWebhook('growth', 'broadcast.funnel_updated', 'inbound', {
      campaign_code,
      delivered: nextDeliv,
      read: nextRead,
      replied: nextReplied,
      converted: nextConv,
    });
    res.json({ ok: true });
  });

  // ==================== PHASE 2: REAL-WORLD CONNECTORS ====================
  async function ingestEcommerceCodOrder({ source, rawOrderCode, customerName, phone, city, address, productName, qty, total, currency }) {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const mkt = effectiveMarketConfig();
    const cleanCode = String(rawOrderCode || `${source === 'shopify' ? 'SHP' : 'WOO'}-${randomInt(2100, 9999)}`).replace(/[^A-Za-z0-9-_]/g, '');
    const orderCode = db.prepare('SELECT 1 FROM cod_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, cleanCode)
      ? `${cleanCode}-${randomInt(10, 99)}`
      : cleanCode;

    db.prepare(
      'INSERT INTO cod_orders (workspace_id, order_code, customer_name, phone, city, address, product_name, qty, amount, currency, courier, tracking_code, status, bot_paused, rto_saved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)'
    ).run(wsId, orderCode, customerName, phone, city, address, productName, qty, total, currency, mkt.cod_courier, 'PENDING', 'Pending Confirmation', nowStamp());

    const promptText = isUr
      ? `Assalam-o-Alaikum ${customerName}! ${mkt.cod_store_name} par **${qty}x ${productName}** (${formatMoney(total, currency)}) ka naya COD order **#${orderCode}** receive hua hai.\n\nDispatch confirm karne ke liye **YES** ya neeche button press karein:`
      : `Hi ${customerName}! Thanks for your order **#${orderCode}** at ${mkt.cod_store_name} for **${qty}x ${productName}** (${formatMoney(total, currency)}) via Cash on Delivery.\n\nPlease reply **YES** or tap below to confirm dispatch to *${city}*:`;
    const buttons = [
      { id: `confirm_order:${orderCode}`, label: 'YES — Confirm Order' },
      { id: `cancel_order:${orderCode}`, label: 'Cancel Order' },
    ];

    addMessage('cod', orderCode, 'bot', promptText, buttons);
    logWebhook('cod', `${source}.order/created`, 'inbound', {
      order_code: orderCode,
      customer: customerName,
      city,
      total,
      currency,
    });
    logConnectorEvent(source, `${source}.order.ingested`, orderCode, 'webhook', 'Processed (200)', {
      order_code: orderCode,
      product_name: productName,
      total,
      currency,
    });

    const outbound = await sendWhatsAppOutbound({
      to: phone,
      body: promptText,
      buttons,
      niche: 'cod',
      threadId: orderCode,
    });
    return { orderCode, outbound };
  }

  function resolveDefaultThreadForNiche(niche, explicitThreadId = '') {
    if (explicitThreadId) return explicitThreadId;
    const db = getDb();
    const wsId = currentWorkspaceId();
    const queries = {
      cod: 'SELECT order_code AS tid FROM cod_orders WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      clinic: 'SELECT thread_id AS tid FROM clinic_threads WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      agency: 'SELECT lead_code AS tid FROM agency_leads WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      realestate: 'SELECT lead_code AS tid FROM realestate_leads WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      restaurant: 'SELECT order_code AS tid FROM restaurant_orders WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      salon: 'SELECT thread_id AS tid FROM salon_threads WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
      school: 'SELECT inquiry_code AS tid FROM school_inquiries WHERE workspace_id = ? ORDER BY id DESC LIMIT 1',
    };
    const row = queries[niche] ? plain(db.prepare(queries[niche]).get(wsId)) : null;
    const fallbacks = {
      cod: 'ORD-1042',
      clinic: 'CLINIC-DEMO',
      agency: 'LD-801',
      realestate: 'RE-501',
      restaurant: 'KIT-201',
      salon: 'SALON-DEMO',
      school: 'ADM-601',
    };
    return row?.tid || fallbacks[niche] || 'ORD-1042';
  }

  async function dispatchToNicheEngine(niche, threadId, text, buttonId) {
    switch (niche) {
      case 'clinic':
        return handleClinicMessage(threadId, text, buttonId);
      case 'agency':
        return handleAgencyMessage(threadId, text, buttonId);
      case 'realestate':
        return handleRealEstateMessage(threadId, text, buttonId);
      case 'restaurant':
        return handleRestaurantMessage(threadId, text, buttonId);
      case 'salon':
        return handleSalonMessage(threadId, text, buttonId);
      case 'school':
        return handleSchoolMessage(threadId, text, buttonId);
      case 'cod':
      default:
        return handleCodMessage(threadId, text, buttonId);
    }
  }

  app.get('/api/connectors/state', (req, res) => {
    const settings = getAllSettings();
    const mkt = effectiveMarketConfig();
    res.json({
      ok: true,
      market: mkt,
      lang_mode: getSetting('lang_mode', 'en'),
      settings: {
        wa_mode: settings.wa_mode || 'mock',
        wa_verify_token: settings.wa_verify_token || 'flowops-verify-token',
        wa_app_secret_set: hasSecretSetting('wa_app_secret'),
        wa_phone_number_id: settings.wa_phone_number_id || '',
        wa_access_token_set: hasSecretSetting('wa_access_token') || Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
        wa_default_niche: settings.wa_default_niche || 'cod',
        alert_provider: settings.alert_provider || 'mock',
        alert_webhook_url: settings.alert_webhook_url || '',
        telegram_bot_token_set: hasSecretSetting('telegram_bot_token') || Boolean(process.env.TELEGRAM_BOT_TOKEN),
        telegram_chat_id: settings.telegram_chat_id || '',
        courier_provider: settings.courier_provider || 'mock',
      },
      couriers: listCourierAdapters(),
      datasets: getExportableDatasets(),
      events: getConnectorEvents(25),
      webhook_logs: getWebhookLogs('cod', 8),
    });
  });

  app.post('/api/connectors/settings', (req, res) => {
    const body = req.body || {};
    if (['mock', 'live'].includes(body.wa_mode)) setSetting('wa_mode', body.wa_mode);
    if (typeof body.wa_verify_token === 'string' && body.wa_verify_token.trim()) {
      setSetting('wa_verify_token', body.wa_verify_token.trim());
    }
    if (typeof body.wa_app_secret === 'string') setSetting('wa_app_secret', body.wa_app_secret.trim());
    if (typeof body.wa_phone_number_id === 'string') setSetting('wa_phone_number_id', body.wa_phone_number_id.trim());
    if (typeof body.wa_access_token === 'string') setSetting('wa_access_token', body.wa_access_token.trim());
    if (['cod', 'clinic', 'agency', 'realestate', 'restaurant', 'salon', 'school'].includes(body.wa_default_niche)) {
      setSetting('wa_default_niche', body.wa_default_niche);
    }
    if (['mock', 'slack', 'discord', 'telegram'].includes(body.alert_provider)) {
      setSetting('alert_provider', body.alert_provider);
    }
    if (typeof body.alert_webhook_url === 'string') setSetting('alert_webhook_url', body.alert_webhook_url.trim());
    if (typeof body.telegram_bot_token === 'string') setSetting('telegram_bot_token', body.telegram_bot_token.trim());
    if (typeof body.telegram_chat_id === 'string') setSetting('telegram_chat_id', body.telegram_chat_id.trim());
    if (['mock', 'live'].includes(body.courier_provider)) setSetting('courier_provider', body.courier_provider);

    logConnectorEvent('settings', 'connectors.config_updated', body.alert_provider || 'connectors', 'config', 'Saved', {
      wa_mode: getSetting('wa_mode', 'mock'),
      alert_provider: getSetting('alert_provider', 'mock'),
      courier_provider: getSetting('courier_provider', 'mock'),
    });
    res.json({ ok: true });
  });

  app.post('/api/connectors/test-alert', async (req, res) => {
    const body = req.body || {};
    const eventType = String(body.event_type || 'hot_lead');
    const niche = String(body.niche || 'realestate');
    const title = String(body.title || 'Hot High-Value Lead Detected');
    const message = String(body.message || 'Lead qualified via WhatsApp Cloud API webhook and ready for immediate closer callback.');
    const result = await dispatchAlert({
      event_type: eventType,
      niche,
      title,
      message,
      metadata: { simulated: true },
    });
    res.json({ ok: result.ok, result });
  });

  app.post(
    '/api/connectors/send-whatsapp',
    validateMiddleware({
      to: { type: 'string', required: true, minLen: 5, maxLen: 30 },
      body: { type: 'string', required: true, minLen: 1, maxLen: 2000 },
    }),
    async (req, res) => {
    const body = req.body || {};
    const to = String(body.to || '').trim();
    const message = String(body.body || '').trim();
    if (!to || !message) return res.status(400).json({ ok: false, error: 'Recipient "to" and message "body" are required' });
    const delivery = await sendWhatsAppOutbound({
      to,
      body: message,
      buttons: Array.isArray(body.buttons) ? body.buttons : [],
      niche: String(body.niche || 'cod'),
      threadId: String(body.thread_id || 'DIRECT'),
    });
    res.json({ ok: delivery.ok, delivery });
  });

  app.get('/api/couriers/list', (req, res) => {
    res.json({
      ok: true,
      provider_mode: getSetting('courier_provider', 'mock'),
      couriers: listCourierAdapters(),
    });
  });

  app.post(
    '/api/couriers/track',
    validateMiddleware({
      courier: { type: 'string', maxLen: 60 },
      tracking_code: { type: 'string', maxLen: 60 },
      order_code: { type: 'string', maxLen: 40 },
    }),
    async (req, res) => {
    const db = getDb();
    const body = req.body || {};
    let courierName = String(body.courier || '').trim();
    let trackingCode = String(body.tracking_code || '').trim();
    let orderContext = {};

    if (body.order_code) {
      const ord = plain(db.prepare('SELECT * FROM cod_orders WHERE workspace_id = ? AND order_code = ?').get(currentWorkspaceId(), String(body.order_code)));
      if (!ord) return res.status(404).json({ ok: false, error: 'Order not found' });
      courierName = courierName || ord.courier;
      trackingCode = trackingCode || ord.tracking_code;
      orderContext = { status: ord.status, city: ord.city };
    }

    if (!trackingCode) return res.status(400).json({ ok: false, error: 'tracking_code or order_code is required' });
    const tracking = await trackParcel(courierName || 'PostEx COD', trackingCode, orderContext);
    res.json({ ok: true, tracking });
  });

  app.get('/api/export/csv', (req, res) => {
    const dataset = String(req.query.dataset || '').trim();
    const csv = exportDatasetCsv(dataset);
    if (csv === null) {
      return res.status(400).json({ ok: false, error: 'Unsupported dataset', datasets: getExportableDatasets() });
    }
    logConnectorEvent('export', 'csv.downloaded', dataset, 'local', 'Exported (200)', { dataset, bytes: csv.length });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="flowops-${dataset}.csv"`);
    res.status(200).send(csv);
  });

  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const expectedToken = getSetting('wa_verify_token', 'flowops-verify-token');

    if (mode === 'subscribe' && token && token === expectedToken) {
      logConnectorEvent('whatsapp', 'webhook.verified', 'meta-cloud-api', getSetting('wa_mode', 'mock'), 'Verified (200)', {
        mode,
        challenge_length: challenge.length,
      });
      return res.status(200).send(challenge);
    }

    logConnectorEvent('whatsapp', 'webhook.verify_failed', 'meta-cloud-api', getSetting('wa_mode', 'mock'), 'Forbidden (403)', {
      mode,
    });
    return res.status(403).json({ ok: false, error: 'Invalid verify token' });
  });

  app.post('/api/webhooks/whatsapp', async (req, res) => {
    const appSecret = getSecretSetting('wa_app_secret', '');
    const sigCheck = verifyMetaSignature(req.rawBody || Buffer.from(JSON.stringify(req.body || {})), req.get('x-hub-signature-256'), appSecret);
    if (sigCheck.checked && !sigCheck.valid) {
      logConnectorEvent('whatsapp', 'webhook.signature_invalid', 'meta-cloud-api', getSetting('wa_mode', 'mock'), 'Rejected (401)', {});
      return res.status(401).json({ ok: false, error: 'Invalid X-Hub-Signature-256' });
    }

    const body = req.body || {};
    const niche = String(body.niche || req.query.niche || getSetting('wa_default_niche', 'cod'));
    const entryVal = body.entry?.[0]?.changes?.[0]?.value || {};
    const msgObj = entryVal.messages?.[0];
    const contactPhone = msgObj?.from || entryVal.contacts?.[0]?.wa_id || String(body.from || effectiveMarketConfig().phone_placeholder);
    const contactName = entryVal.contacts?.[0]?.profile?.name || String(body.name || 'WhatsApp User');

    let inboundText = '';
    let inboundButton = '';
    let mediaPayload = null;
    if (msgObj?.type === 'interactive') {
      inboundButton = msgObj.interactive?.button_reply?.id || msgObj.interactive?.list_reply?.id || '';
      inboundText = msgObj.interactive?.button_reply?.title || msgObj.interactive?.list_reply?.title || inboundButton;
    } else if (msgObj?.type === 'audio' || msgObj?.type === 'image') {
      mediaPayload = {
        media_type: msgObj.type,
        media_label: msgObj.image?.caption || (msgObj.type === 'audio' ? 'WhatsApp Audio Message' : 'WhatsApp Photo'),
        transcript: msgObj.image?.caption || String(body.transcript || '').trim(),
        duration: String(body.duration || '0:08'),
      };
    } else if (msgObj?.text?.body) {
      inboundText = msgObj.text.body;
    } else if (body.media_type) {
      mediaPayload = body;
    } else {
      inboundText = String(body.text || '').trim();
      inboundButton = String(body.button_id || '').trim();
    }

    if (!inboundText && !inboundButton && !mediaPayload) {
      logConnectorEvent('whatsapp', 'webhook.status_ack', 'meta-cloud-api', getSetting('wa_mode', 'mock'), 'Acknowledged (200)', {
        statuses: entryVal.statuses?.length || 0,
      });
      return res.json({ ok: true, status: 'acknowledged' });
    }

    const threadId = resolveDefaultThreadForNiche(niche, String(body.thread_id || ''));
    const engineResult = mediaPayload
      ? await handleMediaMessage(niche, threadId, mediaPayload)
      : await dispatchToNicheEngine(niche, threadId, inboundText, inboundButton);
    if (engineResult?.error) {
      return res.status(404).json({ ok: false, error: engineResult.error });
    }

    let outbound = null;
    if (engineResult?.reply) {
      outbound = await sendWhatsAppOutbound({
        to: contactPhone,
        body: engineResult.reply,
        niche,
        threadId,
      });
    }

    logConnectorEvent('whatsapp', 'webhook.inbound_processed', contactPhone, getSetting('wa_mode', 'mock'), 'Processed (200)', {
      niche,
      thread_id: threadId,
      contact_name: contactName,
      signature_checked: sigCheck.checked,
      status: engineResult?.status || 'ok',
    });

    res.json({
      ok: true,
      niche,
      thread_id: threadId,
      signature_verified: sigCheck.checked ? sigCheck.valid : 'not_configured',
      engine_status: engineResult?.status || 'ok',
      reply: engineResult?.reply || null,
      outbound,
    });
  });

  app.post('/api/webhooks/shopify-order', async (req, res) => {
    const mkt = effectiveMarketConfig();
    const mode = getSetting('market_mode', 'pk');
    const body = req.body || {};
    const firstItem = Array.isArray(body.line_items) && body.line_items[0] ? body.line_items[0] : {};
    const customerName =
      [body.customer?.first_name, body.customer?.last_name].filter(Boolean).join(' ').trim() ||
      String(body.customer_name || (mode === 'pk' ? 'Usman Tariq' : 'Hannah Brooks')).trim();
    const phone = String(body.phone || body.customer?.phone || body.shipping_address?.phone || mkt.phone_placeholder).trim();
    const city = String(body.shipping_address?.city || body.city || mkt.cod_cities[0]).trim();
    const address = String(body.shipping_address?.address1 || body.address || (mode === 'pk' ? 'Street 12, F-10/3' : '420 Oak Avenue')).trim();
    const productName = String(firstItem.title || body.product_name || 'Wireless Earbuds Pro').trim();
    const qty = Math.max(1, Number(firstItem.quantity || body.qty || 1));
    const total = Math.max(1, Number(body.total_price || firstItem.price || (mode === 'pk' ? 3850 : 64)));
    const currency = String(body.currency || mkt.currency).trim();
    const rawCode = body.name ? String(body.name).replace('#', '') : body.order_number ? `SHP-${body.order_number}` : '';

    const ingested = await ingestEcommerceCodOrder({
      source: 'shopify',
      rawOrderCode: rawCode,
      customerName,
      phone,
      city,
      address,
      productName,
      qty,
      total,
      currency,
    });
    res.json({ ok: true, source: 'shopify', order_code: ingested.orderCode, status: 'Pending Confirmation', outbound: ingested.outbound });
  });

  app.post('/api/webhooks/woocommerce-order', async (req, res) => {
    const mkt = effectiveMarketConfig();
    const mode = getSetting('market_mode', 'pk');
    const body = req.body || {};
    const firstItem = Array.isArray(body.line_items) && body.line_items[0] ? body.line_items[0] : {};
    const customerName =
      [body.billing?.first_name, body.billing?.last_name].filter(Boolean).join(' ').trim() ||
      String(body.customer_name || (mode === 'pk' ? 'Kamran Siddiqui' : 'Rachel Foster')).trim();
    const phone = String(body.billing?.phone || body.phone || mkt.phone_placeholder).trim();
    const city = String(body.billing?.city || body.city || mkt.cod_cities[1] || mkt.cod_cities[0]).trim();
    const address = String(body.billing?.address_1 || body.address || (mode === 'pk' ? 'House 8, DHA Phase 5' : '780 Pine Street')).trim();
    const productName = String(firstItem.name || body.product_name || 'Smartwatch Ultra').trim();
    const qty = Math.max(1, Number(firstItem.quantity || body.qty || 1));
    const total = Math.max(1, Number(body.total || firstItem.total || (mode === 'pk' ? 6200 : 89)));
    const currency = String(body.currency || mkt.currency).trim();
    const rawCode = body.number || body.id ? `WOO-${body.number || body.id}` : '';

    const ingested = await ingestEcommerceCodOrder({
      source: 'woocommerce',
      rawOrderCode: rawCode,
      customerName,
      phone,
      city,
      address,
      productName,
      qty,
      total,
      currency,
    });
    res.json({ ok: true, source: 'woocommerce', order_code: ingested.orderCode, status: 'Pending Confirmation', outbound: ingested.outbound });
  });

  app.post('/api/webhooks/meta-lead', async (req, res) => {
    const db = getDb();
    const mkt = effectiveMarketConfig();
    const mode = getSetting('market_mode', 'pk');
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const body = req.body || {};

    const entryLead = body.entry?.[0]?.changes?.[0]?.value || {};
    const fieldMap = new Map();
    for (const f of entryLead.field_data || []) {
      if (f?.name && Array.isArray(f.values) && f.values[0]) {
        fieldMap.set(f.name, f.values[0]);
      }
    }

    const leadName = String(fieldMap.get('full_name') || body.lead_name || (mode === 'pk' ? 'Zainab Waheed' : 'Lucas Meyer')).trim();
    const phone = String(fieldMap.get('phone_number') || body.phone || mkt.phone_placeholder).trim();
    const source = String(body.form_name || body.ad_name || (entryLead.ad_id ? `Meta Lead Ad (${entryLead.ad_id})` : 'Meta Lead Ad Webhook')).trim();
    const targetNiche = body.target_niche === 'realestate' ? 'realestate' : 'agency';
    const note = String(body.inquiry_note || fieldMap.get('city') || 'Instant Lead Form Submission').trim();

    const wsId = currentWorkspaceId();
    if (targetNiche === 'realestate') {
      const leadCode = `RE-${randomInt(550, 999)}`;
      const firstProp = plain(db.prepare('SELECT prop_code, title FROM realestate_properties ORDER BY id ASC LIMIT 1').get());
      const propCode = String(body.property_code || firstProp?.prop_code || '').trim();
      db.prepare(
        'INSERT INTO realestate_leads (workspace_id, lead_code, lead_name, phone, source, property_code, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?)'
      ).run(wsId, leadCode, leadName, phone, source, propCode, 'Qualifying', 'Qualifying', nowStamp());

      const greeting = isUr
        ? `Assalam-o-Alaikum ${leadName}! **${mkt.re_agency_name}** par Meta Lead Ad form fill karne ka shukriya. Aap ka budget aur preferred area bata dein taake main verified options aur viewing slot bhej sakun.`
        : `Hi ${leadName}! Thanks for submitting your property request to **${mkt.re_agency_name}** via Meta Lead Ads. What target budget and area are you looking for so I can match verified listings?`;
      addMessage('realestate', leadCode, 'bot', greeting);
      logWebhook('realestate', 'meta.leadgen.received', 'inbound', { lead_code: leadCode, lead_name: leadName, source });
      logConnectorEvent('meta_lead', 'meta.lead.ingested', leadCode, 'webhook', 'Routed (Real Estate)', { lead_code: leadCode, lead_name: leadName });
      const outbound = await sendWhatsAppOutbound({ to: phone, body: greeting, niche: 'realestate', threadId: leadCode });
      return res.json({ ok: true, target_niche: 'realestate', lead_code: leadCode, outbound });
    }

    const firstClient = plain(db.prepare('SELECT id, name FROM agency_clients WHERE workspace_id = ? ORDER BY id ASC LIMIT 1').get(wsId));
    const clientId = Number(body.client_id || firstClient?.id || 0);
    const client = plain(db.prepare('SELECT * FROM agency_clients WHERE id = ? AND workspace_id = ?').get(clientId, wsId));
    if (!client) return res.status(404).json({ ok: false, error: 'Agency client not found' });

    const leadCode = `LD-${randomInt(850, 999)}`;
    const speed = randomInt(3, 6);
    db.prepare(
      'INSERT INTO agency_leads (workspace_id, lead_code, client_id, lead_name, phone, source, inquiry_note, score, tier, status, response_seconds, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?)'
    ).run(wsId, leadCode, client.id, leadName, phone, source, note, 'Qualifying', 'Qualifying', speed, nowStamp());

    const greeting = isUr
      ? `Assalam-o-Alaikum ${leadName}! **${client.name}** se ${source} par rabta karne ka shukriya *(${speed}s mein reply)*. Aap kis service aur budget mein interested hain?`
      : `Hi ${leadName}! Thanks for contacting **${client.name}** via ${source} *(replied in ${speed}s)*. What service or timeline are you aiming for?`;
    addMessage('agency', leadCode, 'bot', greeting);
    logWebhook('agency', 'meta.leadgen.received', 'inbound', { client: client.name, lead_code: leadCode, lead_name: leadName, source });
    logConnectorEvent('meta_lead', 'meta.lead.ingested', leadCode, 'webhook', 'Routed (Agency)', { lead_code: leadCode, client: client.name });
    const outbound = await sendWhatsAppOutbound({ to: phone, body: greeting, niche: 'agency', threadId: leadCode });
    return res.json({ ok: true, target_niche: 'agency', lead_code: leadCode, client_id: client.id, outbound });
  });

  // ==================== PHASE 3: WORKSPACES, AUTH, SHARE, ANALYTICS, MEDIA & N8N ====================
  app.post(
    '/api/auth/register',
    validateMiddleware({
      email: { type: 'email', required: true, maxLen: 160 },
      password: { type: 'string', required: true, minLen: 4, maxLen: 128 },
      name: { type: 'string', maxLen: 80 },
      workspace_name: { type: 'string', maxLen: 100 },
      market_mode: { type: 'string', enum: ['pk', 'intl'] },
      lang_mode: { type: 'string', enum: ['en', 'ur', 'ur-script'] },
    }),
    (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '').trim();
    const name = String(body.name || 'Agency User').trim();
    if (!email || !email.includes('@') || password.length < 4) {
      return res.status(400).json({ ok: false, error: 'Valid email and password (min 4 chars) are required' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) return res.status(409).json({ ok: false, error: 'Email already registered' });

    const stamp = nowStamp();
    const hash = hashPassword(password);
    const userRes = db
      .prepare('INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(email, name, hash, 'client', stamp);
    const userId = Number(userRes.lastInsertRowid);

    const wsName = String(body.workspace_name || `${name}'s Workspace`).trim();
    const marketMode = ['pk', 'intl'].includes(body.market_mode) ? body.market_mode : 'pk';
    const langMode = ['en', 'ur', 'ur-script'].includes(body.lang_mode) ? body.lang_mode : 'en';
    const wsCode = `WS-${randomInt(200, 999)}`;
    const slug = `${wsName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${randomInt(100, 999)}`;
    const shareToken = `share-${slug}`;
    const wsRes = db
      .prepare(
        'INSERT INTO workspaces (workspace_code, name, slug, owner_id, is_private, is_default, market_mode, lang_mode, agency_name, prospect_overrides_json, share_token, created_at) VALUES (?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?)'
      )
      .run(wsCode, wsName, slug, userId, marketMode, langMode, wsName, '{}', shareToken, stamp);

    const newWsId = Number(wsRes.lastInsertRowid);
    if (body.starter_seed === true) {
      runWithWorkspace(newWsId, () => seedWorkspaceOperationalData(db, newWsId, marketConfig(marketMode), langMode !== 'en'));
    }

    const user = plain(db.prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?').get(userId));
    const workspace = sanitizeWorkspace(plain(db.prepare('SELECT * FROM workspaces WHERE id = ?').get(newWsId)));
    const token = signJwt({ sub: user.id, email: user.email, role: user.role });
    res.json({ ok: true, token, user, workspace });
  });

  app.post(
    '/api/auth/login',
    validateMiddleware({
      email: { type: 'email', required: true, maxLen: 160 },
      password: { type: 'string', required: true, minLen: 1, maxLen: 128 },
    }),
    (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '').trim();
    const row = plain(db.prepare('SELECT * FROM users WHERE email = ?').get(email));
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }
    const user = { id: row.id, email: row.email, name: row.name, role: row.role, created_at: row.created_at };
    const token = signJwt({ sub: user.id, email: user.email, role: user.role });
    const workspaces = listVisibleWorkspaces(user);
    res.json({ ok: true, token, user, workspaces });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = extractAuthUser(req);
    if (!user) return res.status(401).json({ ok: false, error: 'Not authenticated' });
    res.json({
      ok: true,
      user,
      active_workspace_id: Number(getSetting('active_workspace_id', '1')),
      workspaces: listVisibleWorkspaces(user),
    });
  });

  app.get('/api/workspaces', (req, res) => {
    const user = extractAuthUser(req);
    res.json({
      ok: true,
      active_workspace_id: Number(getSetting('active_workspace_id', '1')),
      workspaces: listVisibleWorkspaces(user),
    });
  });

  app.post(
    '/api/workspaces',
    validateMiddleware({
      name: { type: 'string', required: true, minLen: 2, maxLen: 100 },
      agency_name: { type: 'string', maxLen: 120 },
      market_mode: { type: 'string', enum: ['pk', 'intl'] },
      lang_mode: { type: 'string', enum: ['en', 'ur', 'ur-script'] },
    }),
    (req, res) => {
    const db = getDb();
    const user = extractAuthUser(req);
    const body = req.body || {};
    const isPrivate = Boolean(body.is_private);
    if (isPrivate && !user) {
      return res.status(401).json({ ok: false, error: 'Sign in required to create a private workspace' });
    }
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ ok: false, error: 'Workspace name is required' });

    const ownerId = user ? user.id : 1;
    const marketMode = ['pk', 'intl'].includes(body.market_mode) ? body.market_mode : 'pk';
    const langMode = ['en', 'ur', 'ur-script'].includes(body.lang_mode) ? body.lang_mode : 'en';
    const agencyName = String(body.agency_name || name).trim();
    const overrides = body.prospect_overrides && typeof body.prospect_overrides === 'object' ? body.prospect_overrides : {};
    const wsCode = `WS-${randomInt(200, 999)}`;
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${randomInt(10, 99)}`;
    const shareToken = `share-${slug}-${randomInt(100, 999)}`;

    const result = db
      .prepare(
        'INSERT INTO workspaces (workspace_code, name, slug, owner_id, is_private, is_default, market_mode, lang_mode, agency_name, prospect_overrides_json, share_token, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)'
      )
      .run(wsCode, name, slug, ownerId, isPrivate ? 1 : 0, marketMode, langMode, agencyName, JSON.stringify(overrides), shareToken, nowStamp());

    const newWsId = Number(result.lastInsertRowid);
    if (body.starter_seed === true) {
      runWithWorkspace(newWsId, () => seedWorkspaceOperationalData(db, newWsId, marketConfig(marketMode), langMode !== 'en'));
    }
    const created = sanitizeWorkspace(plain(db.prepare('SELECT * FROM workspaces WHERE id = ?').get(newWsId)));
    res.json({ ok: true, workspace: created });
  });

  app.post('/api/workspaces/switch', (req, res) => {
    const db = getDb();
    const user = extractAuthUser(req);
    const body = req.body || {};
    const wsId = Number(body.workspace_id || 0);
    const slug = String(body.slug || '').trim();
    const ws = wsId
      ? plain(db.prepare('SELECT * FROM workspaces WHERE id = ?').get(wsId))
      : plain(db.prepare('SELECT * FROM workspaces WHERE slug = ?').get(slug));
    if (!ws) return res.status(404).json({ ok: false, error: 'Workspace not found' });

    if (Number(ws.is_private) === 1 && (!user || Number(ws.owner_id) !== Number(user.id))) {
      return res.status(403).json({ ok: false, error: 'Access denied to private workspace' });
    }

    const oldWsId = Number(getSetting('active_workspace_id', '1'));
    const oldMarket = getSetting('market_mode', 'pk');
    if (oldWsId && oldWsId !== Number(ws.id)) {
      db.prepare('UPDATE workspaces SET market_mode = ?, lang_mode = ?, agency_name = ?, prospect_overrides_json = ? WHERE id = ?').run(
        oldMarket,
        getSetting('lang_mode', 'en'),
        getSetting('agency_name', 'FlowOps Automation Studio'),
        JSON.stringify(snapshotCurrentOverrides()),
        oldWsId
      );
    }

    applyWorkspaceSettings(ws);
    logConnectorEvent('workspace', 'workspace.switched', ws.workspace_code, 'local', 'Active', {
      workspace_code: ws.workspace_code,
      name: ws.name,
      market_mode: ws.market_mode,
      lang_mode: ws.lang_mode,
    });
    res.json({ ok: true, workspace: sanitizeWorkspace(ws), market: effectiveMarketConfig() });
  });

  app.post('/api/workspaces/rotate-share', (req, res) => {
    const db = getDb();
    const user = extractAuthUser(req);
    const wsId = Number(req.body?.workspace_id || getSetting('active_workspace_id', '1'));
    const ws = plain(db.prepare('SELECT * FROM workspaces WHERE id = ?').get(wsId));
    if (!ws) return res.status(404).json({ ok: false, error: 'Workspace not found' });
    if (Number(ws.is_private) === 1 && (!user || Number(ws.owner_id) !== Number(user.id))) {
      return res.status(403).json({ ok: false, error: 'Access denied' });
    }
    const nextToken = `share-${ws.slug}-${randomInt(1000, 9999)}`;
    db.prepare('UPDATE workspaces SET share_token = ? WHERE id = ?').run(nextToken, ws.id);
    res.json({ ok: true, share_token: nextToken });
  });

  app.get('/api/share/:token', (req, res) => {
    const db = getDb();
    const token = String(req.params.token || '').trim();
    const ws = plain(db.prepare('SELECT * FROM workspaces WHERE share_token = ?').get(token));
    if (!ws) return res.status(404).json({ ok: false, error: 'Invalid or expired share link' });

    let overrides = {};
    try {
      overrides = JSON.parse(ws.prospect_overrides_json || '{}');
    } catch {
      overrides = {};
    }

    const { overview, sampleChats } = runWithWorkspace(ws.id, () => {
      const codTid = db.prepare('SELECT order_code FROM cod_orders WHERE workspace_id = ? ORDER BY id DESC LIMIT 1').get(ws.id)?.order_code || 'ORD-1042';
      const clinicTid = db.prepare('SELECT thread_id FROM clinic_threads WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 1').get(ws.id)?.thread_id || 'CLINIC-DEMO';
      const reTid = db.prepare('SELECT lead_code FROM realestate_leads WHERE workspace_id = ? ORDER BY id DESC LIMIT 1').get(ws.id)?.lead_code || 'RE-501';
      return {
        overview: computeAnalyticsOverview(),
        sampleChats: [
          { niche: 'cod', title: 'COD Recovery & Dispatch', messages: getMessages('cod', codTid).slice(-3) },
          { niche: 'clinic', title: 'Clinic Guardrail & Booking', messages: getMessages('clinic', clinicTid).slice(-3) },
          { niche: 'realestate', title: 'Real Estate Property Match', messages: getMessages('realestate', reTid).slice(-3) },
        ],
      };
    });

    res.json({
      ok: true,
      read_only: true,
      workspace: {
        workspace_code: ws.workspace_code,
        name: ws.name,
        agency_name: ws.agency_name,
        market_mode: ws.market_mode,
        lang_mode: ws.lang_mode,
        brand_preview: overrides.prospect_cod_name || overrides.prospect_clinic_name || ws.agency_name,
      },
      analytics: overview,
      sample_chats: sampleChats,
    });
  });

  app.get('/api/analytics/overview', (req, res) => {
    res.json({ ok: true, ...computeAnalyticsOverview() });
  });

  app.get('/api/billing/usage', (_req, res) => {
    res.json({ ok: true, usage: computeBillingUsage() });
  });

  app.post('/api/media/simulate', async (req, res) => {
    const body = req.body || {};
    const niche = String(body.niche || 'cod');
    const threadId = resolveDefaultThreadForNiche(niche, String(body.thread_id || ''));
    const result = await handleMediaMessage(niche, threadId, body);
    res.json({ ok: true, niche, thread_id: threadId, result });
  });

  app.get('/api/blueprints/export', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host') || '127.0.0.1:3001'}`;
    const blueprints = buildImportableBlueprints(baseUrl);
    const niche = String(req.query.niche || 'all').trim();
    const download = req.query.download === '1' || req.query.download === 'true';

    if (niche !== 'all') {
      const found = blueprints.find((b) => b.id === niche);
      if (!found) return res.status(404).json({ ok: false, error: 'Blueprint not found' });
      if (download) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="flowops-${found.id}-n8n.json"`);
        return res.status(200).send(JSON.stringify(found.workflow, null, 2));
      }
      return res.json({ ok: true, blueprint: found });
    }

    if (download) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="flowops-all-n8n-workflows.json"');
      return res.status(200).send(
        JSON.stringify(
          {
            exported_at: nowStamp(),
            base_url: baseUrl,
            workflows: blueprints.map((b) => b.workflow),
          },
          null,
          2
        )
      );
    }

    res.json({ ok: true, base_url: baseUrl, blueprints });
  });

  // ==================== PHASE 5A: UNIFIED INBOX & BACKGROUND SCHEDULER ====================
  app.get('/api/inbox/threads', (req, res) => {
    const filter = req.query.filter === 'all' ? 'all' : 'escalated';
    const threads = listInboxThreads(filter);
    const escalatedCount = listInboxThreads('escalated').length;
    res.json({ ok: true, filter, escalated_count: escalatedCount, threads });
  });

  app.get('/api/inbox/messages', (req, res) => {
    const niche = String(req.query.niche || '').trim();
    const threadId = String(req.query.thread_id || '').trim();
    const detail = getInboxThreadDetail(niche, threadId);
    if (detail.error) return sendError(res, 404, detail.error, 'NOT_FOUND');
    res.json({ ok: true, thread: detail });
  });

  app.post(
    '/api/inbox/assign',
    validateMiddleware({
      niche: { type: 'string', required: true },
      thread_id: { type: 'string', required: true },
      assigned_agent: { type: 'string', maxLen: 80 },
      note: { type: 'string', maxLen: 600 },
    }),
    (req, res) => {
      const result = assignInboxThread(req.body || {});
      if (result.error) return sendError(res, 400, result.error, 'VALIDATION_ERROR');
      res.json(result);
    }
  );

  app.post(
    '/api/inbox/reply',
    validateMiddleware({
      niche: { type: 'string', required: true },
      thread_id: { type: 'string', required: true },
      text: { type: 'string', required: true, minLen: 1, maxLen: 2000 },
    }),
    (req, res) => {
      const result = replyInboxThread(req.body || {});
      if (result.error) return sendError(res, 404, result.error, 'NOT_FOUND');
      res.json(result);
    }
  );

  app.post(
    '/api/inbox/resolve',
    validateMiddleware({
      niche: { type: 'string', required: true },
      thread_id: { type: 'string', required: true },
    }),
    (req, res) => {
      const result = resolveInboxThread(req.body || {});
      if (result.error) return sendError(res, 404, result.error, 'NOT_FOUND');
      res.json(result);
    }
  );

  app.get('/api/scheduler/jobs', (_req, res) => {
    const jobs = listScheduledJobs();
    res.json({
      ok: true,
      worker_interval_sec: 15,
      pending_count: jobs.filter((j) => j.status === 'Pending').length,
      jobs,
    });
  });

  app.post(
    '/api/scheduler/jobs',
    validateMiddleware({
      job_type: { type: 'string', required: true, enum: ['followup_nudge', 'appt_reminder_24h', 'broadcast_send'] },
      niche: { type: 'string', required: true },
      thread_id: { type: 'string', required: true },
      ref_code: { type: 'string', maxLen: 60 },
      title: { type: 'string', maxLen: 140 },
    }),
    (req, res) => {
      const body = req.body || {};
      const jobCode = enqueueScheduledJob({
        job_type: body.job_type,
        niche: body.niche,
        thread_id: body.thread_id,
        ref_code: body.ref_code || '',
        title: body.title || '',
        delay_minutes: Number(body.delay_minutes || 0),
      });
      res.json({ ok: true, job_code: jobCode });
    }
  );

  app.post('/api/scheduler/run-due', (req, res) => {
    const forceAll = Boolean(req.body?.force_all);
    const summary = processDueJobs({ forceAll });
    res.json({ ok: true, ...summary });
  });

  app.post('/api/scheduler/jobs/:jobCode/cancel', (req, res) => {
    const result = cancelScheduledJob(String(req.params.jobCode || ''));
    if (!result.ok) return sendError(res, 404, 'Pending job not found', 'NOT_FOUND');
    res.json({ ok: true });
  });

  // ==================== PHASE 5B: PAYMENT LINKS & ANTI-RTO RISK SHIELD ====================
  app.get('/api/payments/state', (_req, res) => {
    const db = getDb();
    const wsId = currentWorkspaceId();
    const mkt = effectiveMarketConfig();
    const links = plainAll(db.prepare('SELECT * FROM payment_links WHERE workspace_id = ? ORDER BY id DESC').all(wsId));
    const riskProfiles = plainAll(db.prepare('SELECT * FROM buyer_risk_profiles WHERE workspace_id = ? ORDER BY risk_score DESC, id DESC').all(wsId));
    const collectedAmount = links.filter((l) => l.status === 'Paid').reduce((s, l) => s + Number(l.deposit_amount || 0), 0);
    const pendingAmount = links.filter((l) => l.status === 'Pending').reduce((s, l) => s + Number(l.deposit_amount || 0), 0);

    res.json({
      ok: true,
      market: mkt,
      links,
      risk_profiles: riskProfiles,
      kpis: {
        collected_amount: collectedAmount,
        pending_amount: pendingAmount,
        high_risk_buyers: riskProfiles.filter((p) => p.risk_tier === 'High Risk').length,
        total_links: links.length,
      },
    });
  });

  app.post(
    '/api/payments/create',
    validateMiddleware({
      niche: { type: 'string', required: true },
      customer_name: { type: 'string', required: true, minLen: 2, maxLen: 100 },
      title: { type: 'string', required: true, minLen: 2, maxLen: 140 },
      total_amount: { type: 'number', min: 1 },
      deposit_amount: { type: 'number', min: 1 },
    }),
    (req, res) => {
      const body = req.body || {};
      const link = createPaymentLink({
        niche: body.niche,
        thread_id: String(body.thread_id || ''),
        customer_name: body.customer_name,
        phone: String(body.phone || effectiveMarketConfig().phone_placeholder),
        title: body.title,
        total_amount: Number(body.total_amount || 5000),
        deposit_amount: Number(body.deposit_amount || 500),
        currency: String(body.currency || ''),
        gateway: String(body.gateway || ''),
        send_to_chat: body.send_to_chat !== false,
      });
      res.json({ ok: true, link });
    }
  );

  app.post(
    '/api/payments/webhook',
    validateMiddleware({
      link_code: { type: 'string', required: true, minLen: 3, maxLen: 40 },
    }),
    (req, res) => {
      const result = markPaymentLinkPaid(String(req.body.link_code || ''), String(req.body.source || 'gateway.webhook'));
      if (result.error) return sendError(res, 404, result.error, 'NOT_FOUND');
      res.json(result);
    }
  );

  app.post(
    '/api/payments/risk-check',
    validateMiddleware({
      phone: { type: 'string', required: true, minLen: 5, maxLen: 30 },
      amount: { type: 'number', min: 0 },
    }),
    (req, res) => {
      const mkt = effectiveMarketConfig();
      const risk = evaluateCodOrderRisk({
        phone: req.body.phone,
        customer_name: String(req.body.customer_name || ''),
        city: String(req.body.city || mkt.cod_cities[0]),
        amount: Number(req.body.amount || 0),
        currency: String(req.body.currency || mkt.currency),
      });
      res.json({ ok: true, risk });
    }
  );

  app.post(
    '/api/payments/risk-flag',
    validateMiddleware({
      phone: { type: 'string', required: true, minLen: 5, maxLen: 30 },
      outcome: { type: 'string', required: true, enum: ['rto', 'delivered', 'trust'] },
    }),
    (req, res) => {
      const updated = recordBuyerRiskOutcome(
        req.body.phone,
        String(req.body.customer_name || 'Buyer'),
        req.body.outcome,
        String(req.body.reason || '')
      );
      res.json({ ok: true, risk: updated });
    }
  );

  // ==================== PHASE 5C: LIVE GOOGLE SHEETS & CALENDAR SYNC ====================
  app.get('/api/integrations/google/state', (_req, res) => {
    const settings = getAllSettings();
    res.json({
      ok: true,
      mode: settings.google_sync_mode || 'mock',
      sheets_webhook_url: settings.google_sheets_webhook_url || '',
      calendar_id: settings.google_calendar_id || 'primary',
      oauth_token_set: hasSecretSetting('google_oauth_token') || Boolean(process.env.GOOGLE_OAUTH_TOKEN),
      events: listGoogleSyncEvents(25),
    });
  });

  app.post(
    '/api/integrations/google/settings',
    validateMiddleware({
      mode: { type: 'string', enum: ['mock', 'live'] },
      sheets_webhook_url: { type: 'string', maxLen: 500 },
      calendar_id: { type: 'string', maxLen: 160 },
      oauth_token: { type: 'string', maxLen: 500 },
    }),
    (req, res) => {
      const body = req.body || {};
      if (['mock', 'webhook', 'oauth'].includes(body.mode)) setSetting('google_sync_mode', body.mode);
      if (typeof body.sheets_webhook_url === 'string') setSetting('google_sheets_webhook_url', body.sheets_webhook_url.trim());
      if (typeof body.calendar_id === 'string' && body.calendar_id.trim()) setSetting('google_calendar_id', body.calendar_id.trim());
      if (typeof body.oauth_token === 'string' && body.oauth_token.trim() !== '__KEEP__') {
        setSetting('google_oauth_token', body.oauth_token.trim());
      }
      logConnectorEvent('google_sync', 'google.config_updated', getSetting('google_sync_mode', 'mock'), 'config', 'Saved', {
        calendar_id: getSetting('google_calendar_id', 'primary'),
      });
      res.json({ ok: true });
    }
  );

  app.post('/api/integrations/google/test-sync', async (_req, res) => {
    const mkt = effectiveMarketConfig();
    const sheetResult = await syncRowToGoogleSheet({
      niche: 'cod',
      record_type: 'order',
      row: {
        order_code: `ORD-TEST-${randomInt(100, 999)}`,
        customer_name: mkt.mode === 'pk' ? 'Salman Tariq' : 'Oliver Grant',
        city: mkt.cod_cities[0],
        amount: mkt.mode === 'pk' ? 3850 : 64,
        currency: mkt.currency,
        status: 'COD-Confirmed',
      },
    });
    const calendarResult = await createGoogleCalendarEvent({
      niche: 'clinic',
      title: `Demo Sync Appointment — ${mkt.clinic_name}`,
      date: tomorrowDate(),
      time: '03:00 PM',
      customer_name: mkt.mode === 'pk' ? 'Sana Mir' : 'Emma Wilson',
      duration_mins: 30,
    });
    res.json({ ok: true, sheet: sheetResult, calendar: calendarResult });
  });

  // Consistent 404 & Error Handling on /api/*
  app.use('/api', (_req, res) => {
    sendError(res, 404, 'API endpoint not found', 'NOT_FOUND');
  });

  app.use((err, _req, res, _next) => {
    const status = Number(err?.status || 500);
    sendError(res, status, err?.message || 'Internal server error', err?.code || 'INTERNAL_ERROR');
  });

  // Serve React production build when present
  const distDir = path.join(APP_ROOT, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(APP_ROOT, 'server/index.js');
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  const app = createApp();
  startSchedulerWorker(15_000);
  app.listen(port, host, () => {
    console.log(`FlowOps Node/Express server running at http://${host}:${port}`);
  });
}
