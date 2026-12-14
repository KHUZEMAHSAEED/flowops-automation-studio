import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const APP_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(APP_ROOT, 'data');
export const DB_PATH = path.join(DATA_DIR, 'demo.sqlite');

let instance = null;

export function marketConfig(mode) {
  if (mode === 'intl') {
    return {
      mode: 'intl',
      label: 'International (USD)',
      currency: 'USD',
      symbol: '$',
      cod_store_name: 'Velora Essentials Dubai',
      cod_rto_cost: 14,
      cod_courier: 'Aramex Express',
      cod_cities: ['Dubai', 'Abu Dhabi', 'London', 'Manchester', 'Austin'],
      clinic_name: 'Lumina Dental & Aesthetics (Dubai / London)',
      clinic_address: 'Suite 402, Boulevard Plaza, Downtown Dubai',
      clinic_hours: 'Mon–Sat: 9:00 AM – 8:00 PM',
      clinic_map: 'https://maps.google.com/?q=Downtown+Dubai',
      re_agency_name: 'Skyline Prime Estates (Dubai / London)',
      re_city: 'Dubai & London',
      re_locations: ['Downtown Dubai', 'Dubai Marina', 'Canary Wharf', 'Business Bay'],
      re_avg_commission: 6500,
      phone_placeholder: '+971 50 482 1930',
    };
  }

  return {
    mode: 'pk',
    label: 'Pakistan (PKR)',
    currency: 'PKR',
    symbol: 'PKR ',
    cod_store_name: 'Zayra Lifestyle PK',
    cod_rto_cost: 380,
    cod_courier: 'PostEx COD',
    cod_cities: ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad'],
    clinic_name: 'Aura Dental & Skin Studio (DHA Lahore)',
    clinic_address: 'Plot 44-C, Commercial Sector Z, DHA Phase 3, Lahore',
    clinic_hours: 'Mon–Sat: 11:00 AM – 9:30 PM',
    clinic_map: 'https://maps.google.com/?q=DHA+Phase+3+Lahore',
    re_agency_name: 'Capital Crest Realty (DHA / Bahria)',
    re_city: 'Lahore & Islamabad',
    re_locations: ['DHA Phase 6', 'Bahria Town', 'Gulberg III', 'DHA Islamabad'],
    re_avg_commission: 350000,
    phone_placeholder: '+92 300 4128954',
  };
}

export function effectiveMarketConfig() {
  const settings = getAllSettings();
  const base = marketConfig(settings.market_mode);
  const customCod = (settings.prospect_cod_name || '').trim();
  const customCourier = (settings.prospect_cod_courier || '').trim();
  const customClinic = (settings.prospect_clinic_name || '').trim();
  const customAddr = (settings.prospect_clinic_address || '').trim();
  const customHours = (settings.prospect_clinic_hours || '').trim();
  const customCity = (settings.prospect_city || '').trim();
  const customRe = (settings.prospect_re_name || '').trim();
  const customReCity = (settings.prospect_re_city || '').trim();

  return {
    ...base,
    cod_store_name: customCod || base.cod_store_name,
    cod_courier: customCourier || base.cod_courier,
    clinic_name: customClinic || base.clinic_name,
    clinic_address: customAddr || base.clinic_address,
    clinic_hours: customHours || base.clinic_hours,
    cod_cities: customCity ? [customCity, ...base.cod_cities.filter((c) => c !== customCity)] : base.cod_cities,
    re_agency_name: customRe || base.re_agency_name,
    re_city: customReCity || base.re_city,
    is_rebranded: Boolean(customCod || customClinic || customRe),
  };
}

export function formatMoney(amount, currency) {
  const num = Number(amount || 0).toLocaleString('en-US');
  return currency === 'USD' ? `USD ${num}` : `${currency} ${num}`;
}

export function nowStamp(offsetMs = 0) {
  const d = new Date(Date.now() + offsetMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function tomorrowDate() {
  const d = new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function plain(row) {
  return row ? { ...row } : null;
}

export function plainAll(rows) {
  return rows.map((r) => ({ ...r }));
}

export function getDb() {
  if (instance) return instance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const isNew = !fs.existsSync(DB_PATH);
  instance = new DatabaseSync(DB_PATH);
  instance.exec('PRAGMA busy_timeout = 5000;');
  instance.exec('PRAGMA journal_mode = WAL;');
  initSchema(instance);

  const count = instance.prepare('SELECT COUNT(*) AS c FROM cod_products').get();
  if (isNew || !count || count.c === 0) {
    seedDemoData(instance, true);
  } else {
    const reCount = instance.prepare('SELECT COUNT(*) AS c FROM realestate_properties').get();
    if (!reCount || reCount.c === 0) {
      const mkt = effectiveMarketConfig();
      const isUr = getSetting('lang_mode', 'en') === 'ur';
      seedRealEstateData(instance, mkt, isUr);
    }
  }
  return instance;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS webhook_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      niche TEXT NOT NULL,
      event_type TEXT NOT NULL,
      direction TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '200 OK',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      niche TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      body TEXT NOT NULL,
      buttons TEXT NOT NULL DEFAULT '[]',
      meta TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cod_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_pk INTEGER NOT NULL,
      price_intl INTEGER NOT NULL,
      stock INTEGER NOT NULL,
      delivery_pk TEXT NOT NULL,
      delivery_intl TEXT NOT NULL,
      highlights TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cod_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      product_name TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 1,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      courier TEXT NOT NULL,
      tracking_code TEXT NOT NULL,
      status TEXT NOT NULL,
      bot_paused INTEGER NOT NULL DEFAULT 0,
      rto_saved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clinic_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      doctor TEXT NOT NULL,
      duration_mins INTEGER NOT NULL,
      price_pk INTEGER NOT NULL,
      price_intl INTEGER NOT NULL,
      notes TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clinic_appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      patient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_name TEXT NOT NULL,
      doctor TEXT NOT NULL,
      appt_date TEXT NOT NULL,
      appt_time TEXT NOT NULL,
      fee INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      reminder_sent INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'WhatsApp Ad Lead',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clinic_threads (
      thread_id TEXT PRIMARY KEY,
      patient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'idle',
      pending_service TEXT NOT NULL DEFAULT '',
      pending_date TEXT NOT NULL DEFAULT '',
      pending_time TEXT NOT NULL DEFAULT '',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agency_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      industry TEXT NOT NULL,
      market TEXT NOT NULL,
      monthly_retainer INTEGER NOT NULL,
      currency TEXT NOT NULL,
      ad_spend INTEGER NOT NULL,
      routing_channel TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agency_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT NOT NULL UNIQUE,
      client_id INTEGER NOT NULL,
      lead_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      source TEXT NOT NULL,
      inquiry_note TEXT NOT NULL,
      budget_answer TEXT NOT NULL DEFAULT '',
      timeline_answer TEXT NOT NULL DEFAULT '',
      need_answer TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'Qualifying',
      status TEXT NOT NULL DEFAULT 'Qualifying',
      response_seconds INTEGER NOT NULL DEFAULT 6,
      bot_paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS realestate_properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prop_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      property_type TEXT NOT NULL,
      intent TEXT NOT NULL,
      location TEXT NOT NULL,
      area_size TEXT NOT NULL,
      price_pk INTEGER NOT NULL,
      price_intl INTEGER NOT NULL,
      installments TEXT NOT NULL,
      map_url TEXT NOT NULL,
      highlights TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available'
    );
    CREATE TABLE IF NOT EXISTS realestate_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT NOT NULL UNIQUE,
      lead_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      source TEXT NOT NULL,
      property_code TEXT NOT NULL DEFAULT '',
      intent_answer TEXT NOT NULL DEFAULT '',
      location_answer TEXT NOT NULL DEFAULT '',
      budget_answer TEXT NOT NULL DEFAULT '',
      viewing_date TEXT NOT NULL DEFAULT '',
      viewing_time TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'Qualifying',
      status TEXT NOT NULL DEFAULT 'Qualifying',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
}

export function getSetting(key, fallback = '') {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? String(row.value) : fallback;
}

export function setSetting(key, value) {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

export function getAllSettings() {
  const defaults = {
    market_mode: 'pk',
    lang_mode: 'en',
    ai_provider: 'demo',
    ai_api_key: '',
    agency_name: 'FlowOps Automation Studio',
    prospect_cod_name: '',
    prospect_cod_courier: '',
    prospect_clinic_name: '',
    prospect_clinic_address: '',
    prospect_clinic_hours: '',
    prospect_city: '',
    prospect_re_name: '',
    prospect_re_city: '',
  };
  const rows = getDb().prepare('SELECT key, value FROM settings').all();
  for (const row of rows) {
    defaults[row.key] = row.value;
  }
  return defaults;
}

export function clearProspectOverrides(db = getDb()) {
  db.prepare("DELETE FROM settings WHERE key LIKE 'prospect_%'").run();
}

export function logWebhook(niche, eventType, direction, payload, status = '200 OK') {
  getDb()
    .prepare('INSERT INTO webhook_logs (niche, event_type, direction, payload, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(niche, eventType, direction, JSON.stringify(payload, null, 2), status, nowStamp());
}

export function addMessage(niche, threadId, sender, body, buttons = [], meta = {}, timestamp = null) {
  const res = getDb()
    .prepare('INSERT INTO messages (niche, thread_id, sender, body, buttons, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(niche, threadId, sender, body, JSON.stringify(buttons), JSON.stringify(meta), timestamp || nowStamp());
  return Number(res.lastInsertRowid);
}

export function getMessages(niche, threadId) {
  const rows = getDb()
    .prepare('SELECT * FROM messages WHERE niche = ? AND thread_id = ? ORDER BY id ASC')
    .all(niche, threadId);
  return rows.map((row) => ({
    ...row,
    buttons: safeJson(row.buttons, []),
    meta: safeJson(row.meta, {}),
  }));
}

export function getWebhookLogs(niche, limit = 12) {
  return plainAll(
    getDb().prepare('SELECT * FROM webhook_logs WHERE niche = ? ORDER BY id DESC LIMIT ?').all(niche, limit)
  );
}

function safeJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function seedDemoData(db = getDb(), initSettings = false, clearOverrides = false) {
  if (initSettings) {
    const defaults = {
      market_mode: 'pk',
      lang_mode: 'en',
      ai_provider: 'demo',
      ai_api_key: '',
      agency_name: 'FlowOps Automation Studio',
    };
    const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaults)) {
      stmt.run(k, v);
    }
  }
  if (clearOverrides) {
    clearProspectOverrides(db);
  }

  const modeRow = db.prepare("SELECT value FROM settings WHERE key = 'market_mode'").get();
  const mode = modeRow ? String(modeRow.value) : 'pk';
  const langRow = db.prepare("SELECT value FROM settings WHERE key = 'lang_mode'").get();
  const isUr = langRow && String(langRow.value) === 'ur';
  const mkt = effectiveMarketConfig();
  const cur = mkt.currency;
  const isPk = mode === 'pk';

  db.exec(`
    DELETE FROM webhook_logs;
    DELETE FROM messages;
    DELETE FROM cod_products;
    DELETE FROM cod_orders;
    DELETE FROM clinic_services;
    DELETE FROM clinic_appointments;
    DELETE FROM clinic_threads;
    DELETE FROM agency_clients;
    DELETE FROM agency_leads;
    DELETE FROM realestate_properties;
    DELETE FROM realestate_leads;
    DELETE FROM sqlite_sequence WHERE name IN (
      'cod_products', 'cod_orders', 'clinic_services', 'clinic_appointments',
      'agency_clients', 'agency_leads', 'realestate_properties', 'realestate_leads',
      'messages', 'webhook_logs'
    );
  `);

  // --- NICHE 1: COD PRODUCTS & ORDERS ---
  const products = [
    ['SKU-101', 'Aura Vitamin C Glow Serum', 'Skincare', 2450, 29, 64, '2–3 days nationwide', '1–2 days Express', '30ml Glass Dropper | Dermatologist tested | Cash on Delivery available'],
    ['SKU-102', 'Classic Top-Grain Leather Wallet', 'Accessories', 3200, 39, 41, '2–4 days via PostEx', '2 days Express', 'RFID blocking | Gift box included | 7-day easy exchange'],
    ['SKU-103', 'Pulse AMOLED Smart Watch', 'Gadgets', 6800, 79, 19, '2–3 days insured COD', '1–3 days Express', 'Bluetooth calling | 7-day battery | 6-month warranty'],
    ['SKU-104', 'Silk Lawn 3-Piece Summer Set', 'Apparel', 4950, 58, 28, '3–4 days across Pakistan', '2–4 days Express', 'Sizes S, M, L, XL | Unstitched & Stitched available'],
  ];
  const pStmt = db.prepare(
    'INSERT INTO cod_products (sku, name, category, price_pk, price_intl, stock, delivery_pk, delivery_intl, highlights) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const p of products) pStmt.run(...p);

  const orders = [
    ['ORD-1041', isPk ? 'Hamza Tariq' : 'Omar Al-Mansoor', isPk ? '+92 321 8842109' : '+971 55 312 8821', isPk ? 'Lahore' : 'Dubai', isPk ? 'House 19, Block H, Johar Town' : 'Marina Gate 1, Apt 1404', 'Aura Vitamin C Glow Serum', 1, isPk ? 2450 : 29, cur, mkt.cod_courier, 'PX-984201', 'Dispatched', 0, 0, nowStamp(-10800000)],
    ['ORD-1042', isPk ? 'Ayesha Siddiqui' : 'Sarah Jenkins', isPk ? '+92 333 4419082' : '+44 7700 900412', isPk ? 'Karachi' : 'London', isPk ? 'Flat 4B, Clifton Block 5' : '22 Baker Street, NW1', 'Silk Lawn 3-Piece Summer Set', 1, isPk ? 4950 : 58, cur, mkt.cod_courier, 'PX-984208', 'COD-Confirmed', 0, 0, nowStamp(-5700000)],
    ['ORD-1043', isPk ? 'Bilal Raza' : 'Daniel Carter', isPk ? '+92 345 7710293' : '+971 50 908 1120', isPk ? 'Islamabad' : 'Abu Dhabi', isPk ? 'Street 12, F-10/2' : 'Al Reem Island, Tower B', 'Pulse AMOLED Smart Watch', 1, isPk ? 6800 : 79, cur, mkt.cod_courier, 'PENDING', 'Cancelled (Saved RTO)', 0, mkt.cod_rto_cost, nowStamp(-2700000)],
    ['ORD-1044', isPk ? 'Zainab Khan' : 'Maya Patel', isPk ? '+92 300 9123401' : '+44 7700 900811', isPk ? 'Rawalpindi' : 'Manchester', isPk ? 'Chaklala Scheme 3' : '14 Deansgate', 'Classic Top-Grain Leather Wallet', 1, isPk ? 3200 : 39, cur, mkt.cod_courier, 'CART-DROP', 'Abandoned Cart', 0, 0, nowStamp(-1200000)],
  ];
  const oStmt = db.prepare(
    'INSERT INTO cod_orders (order_code, customer_name, phone, city, address, product_name, qty, amount, currency, courier, tracking_code, status, bot_paused, rto_saved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const o of orders) oStmt.run(...o);

  addMessage(
    'cod',
    'ORD-1042',
    'bot',
    isUr
      ? `Assalam-o-Alaikum ${isPk ? 'Ayesha' : 'Sarah'}! ${mkt.cod_store_name} par order karne ka shukriya.\n\nOrder: #ORD-1042\nItem: Silk Lawn 3-Piece Summer Set\nCOD Total: ${formatMoney(isPk ? 4950 : 58, cur)}\n\n${mkt.cod_courier} dispatch confirm karne ke liye neeche button dabain:`
      : `Assalam-o-Alaikum ${isPk ? 'Ayesha' : 'Sarah'}! Thank you for ordering from ${mkt.cod_store_name}.\n\nOrder: #ORD-1042\nItem: Silk Lawn 3-Piece Summer Set\nCOD Total: ${formatMoney(isPk ? 4950 : 58, cur)}\n\nPlease tap below to confirm dispatch via ${mkt.cod_courier}:`,
    [
      { id: 'confirm_order:ORD-1042', label: 'Confirm Order' },
      { id: 'edit_address:ORD-1042', label: 'Edit Address' },
      { id: 'cancel_order:ORD-1042', label: 'Cancel Order' },
    ],
    {},
    nowStamp(-5700000)
  );
  addMessage('cod', 'ORD-1042', 'customer', 'Confirm Order', [], { button: 'confirm_order:ORD-1042' }, nowStamp(-5580000));
  addMessage(
    'cod',
    'ORD-1042',
    'bot',
    isUr
      ? `Order #ORD-1042 confirm ho gaya! Shopify mein \`COD-Confirmed\` tag lag gaya aur ${mkt.cod_courier} dispatch queue mein hai.`
      : `Order #ORD-1042 is confirmed! Tagged \`COD-Confirmed\` in Shopify and queued for ${mkt.cod_courier} dispatch (Tracking: PX-984208). Ask anytime if you need tracking or product info.`,
    [],
    {
      card: {
        type: 'tracking',
        order_code: 'ORD-1042',
        courier: mkt.cod_courier,
        tracking_code: 'PX-984208',
        status: 'COD-Confirmed',
        city: isPk ? 'Karachi' : 'London',
      },
    },
    nowStamp(-5520000)
  );
  logWebhook('cod', 'shopify.order/created', 'inbound', { order_code: 'ORD-1042', total: isPk ? 4950 : 58, currency: cur, payment_method: 'COD' });
  logWebhook('cod', 'whatsapp.order.confirmed', 'outbound', { order_code: 'ORD-1042', shopify_tag: 'COD-Confirmed', courier: mkt.cod_courier });

  // --- NICHE 2: CLINIC SERVICES & APPOINTMENTS ---
  const services = [
    ['Laser Teeth Whitening', 'Dr. Sana Malik (BDS)', 45, 18000, 240, 'In-clinic 45-min whitening session + sensitivity shield'],
    ['Dental Scaling & Polishing', 'Dr. Sana Malik (BDS)', 30, 5500, 95, 'Ultrasonic plaque removal & polish'],
    ['HydraFacial Glow Session', 'Dr. Hira Nadeem (Dermatologist)', 45, 9500, 150, 'Deep pore extraction + hyaluronic serum infusion'],
    ['Hair PRP Therapy', 'Dr. Hira Nadeem (Dermatologist)', 40, 12000, 190, 'Medical hair restoration session; numbing cream included'],
    ['Physiotherapy Assessment', 'Dr. Usman Gill (DPT)', 40, 3500, 85, 'Posture, back/neck/sports injury rehab consultation'],
  ];
  const sStmt = db.prepare('INSERT INTO clinic_services (name, doctor, duration_mins, price_pk, price_intl, notes) VALUES (?, ?, ?, ?, ?, ?)');
  for (const s of services) sStmt.run(...s);

  const tmr = tomorrowDate();
  const appts = [
    ['APT-301', isPk ? 'Mariam Farooq' : 'Emily Brooks', isPk ? '+92 322 4198201' : '+971 52 881 0291', 'Laser Teeth Whitening', 'Dr. Sana Malik (BDS)', tmr, '12:00 PM', isPk ? 18000 : 240, cur, 'Confirmed (Reminder)', 1, 'Instagram Ad (10:42 PM)'],
    ['APT-302', isPk ? 'Saad Mahmood' : 'James Miller', isPk ? '+92 301 5529104' : '+44 7700 900519', 'HydraFacial Glow Session', 'Dr. Hira Nadeem (Dermatologist)', tmr, '04:00 PM', isPk ? 9500 : 150, cur, 'Booked', 0, 'WhatsApp Direct'],
    ['APT-303', isPk ? 'Nadia Qureshi' : 'Fatima Al-Zahra', isPk ? '+92 334 8901234' : '+971 50 772 3109', 'Dental Scaling & Polishing', 'Dr. Sana Malik (BDS)', tmr, '05:00 PM', isPk ? 5500 : 95, cur, 'Inquiry Only', 0, 'Facebook Ad (11:15 PM)'],
  ];
  const aStmt = db.prepare(
    'INSERT INTO clinic_appointments (booking_code, patient_name, phone, service_name, doctor, appt_date, appt_time, fee, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const a of appts) aStmt.run(...a, nowStamp(-7200000));

  db.prepare('INSERT INTO clinic_threads (thread_id, patient_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?)').run(
    'CLINIC-DEMO',
    isPk ? 'Hina Javed' : 'Claire Bennett',
    isPk ? '+92 312 6640912' : '+971 58 214 9087',
    'idle',
    nowStamp()
  );
  addMessage(
    'clinic',
    'CLINIC-DEMO',
    'bot',
    isUr
      ? `Assalam-o-Alaikum! ${mkt.clinic_name} mein khush amdeed.\n\nMain aap ko treatment fees, clinic timings bata sakti hoon ya foran calendar mein appointment book kar sakti hoon. Kaise madad karoon?`
      : `Assalam-o-Alaikum! Welcome to ${mkt.clinic_name}.\n\nI can share treatment fees, clinic timings, or book an appointment into our live calendar in seconds. How can I help you today?`,
    [
      { id: 'clinic_book', label: 'Book Appointment' },
      { id: 'clinic_prices', label: 'View Treatment Fees' },
      { id: 'clinic_location', label: 'Location & Timings' },
    ]
  );
  logWebhook('clinic', 'calendar.slot.synced', 'inbound', { clinic: mkt.clinic_name, date: tmr, booked_slots: ['12:00 PM', '04:00 PM'] });

  // --- NICHE 3: AGENCIES (MULTI-CLIENT OPS) ---
  const clients = [
    ['apex-dental', 'Apex Dental Studio', 'Dental Clinic', isPk ? 'Lahore' : 'London', isPk ? 85000 : 1200, cur, isPk ? 150000 : 3000, 'WhatsApp Group + HubSpot', 'Active'],
    ['nova-realty', 'Nova Prime Properties', 'Real Estate', isPk ? 'Islamabad' : 'Dubai', isPk ? 120000 : 1800, cur, isPk ? 350000 : 6500, 'Slack #hot-leads + CRM', 'Active'],
    ['zayra-skin', 'Zayra Skin & Laser', 'Aesthetics & COD', isPk ? 'Karachi' : 'Abu Dhabi', isPk ? 70000 : 950, cur, isPk ? 110000 : 2200, 'Client Reception WhatsApp', 'Active'],
  ];
  const cStmt = db.prepare(
    'INSERT INTO agency_clients (slug, name, industry, market, monthly_retainer, currency, ad_spend, routing_channel, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const c of clients) cStmt.run(...c, nowStamp(-14 * 86400000));

  const leads = [
    ['LD-801', 1, isPk ? 'Fawad Ali' : 'Oliver Grant', isPk ? '+92 321 5512901' : '+44 7700 900112', 'Meta Lead Ad', 'Clear Aligners Inquiry', isPk ? 'PKR 150k+' : 'USD 2,500+', 'This Week', 'Clear Aligners Consultation', 92, 'Hot', 'Call Booked', 5, 0],
    ['LD-802', 2, isPk ? 'Kamran Sheikh' : 'Tariq Al-Sayed', isPk ? '+92 300 4419283' : '+971 50 331 9910', 'Instagram Lead Form', '1-Bed Apartment Investment', isPk ? 'PKR 1.5Cr+' : 'USD 250k+', 'This Month', 'Off-Plan Investment Unit', 88, 'Hot', 'Routed to Client', 6, 0],
    ['LD-803', 2, isPk ? 'Usama Butt' : 'Liam Cole', isPk ? '+92 345 1109283' : '+971 55 882 1002', 'Facebook Lead Ad', 'Just checking installment plans', 'Under budget', 'Just Exploring', 'General Price Check', 32, 'Unqualified', 'Disqualified', 7, 0],
    ['LD-804', 3, isPk ? 'Mahnoor Raza' : 'Noor Al-Hashimi', isPk ? '+92 331 7721904' : '+971 52 109 4412', 'TikTok Lead Ad', 'Full Body Laser Package', isPk ? 'PKR 40k+' : 'USD 800+', 'This Week', 'Laser Package', 86, 'Hot', 'Routed to Client', 4, 0],
  ];
  const lStmt = db.prepare(
    'INSERT INTO agency_leads (lead_code, client_id, lead_name, phone, source, inquiry_note, budget_answer, timeline_answer, need_answer, score, tier, status, response_seconds, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const l of leads) lStmt.run(...l, nowStamp(-3600000));

  addMessage(
    'agency',
    'LD-801',
    'bot',
    `Hi ${isPk ? 'Fawad' : 'Oliver'}! Thanks for requesting details from Apex Dental Studio via Facebook. Quick 3-question check so our senior orthodontist prepares your exact quote:\n\n1) Which treatment are you mainly looking for?`,
    [],
    { step: 'done' }
  );
  addMessage('agency', 'LD-801', 'customer', 'Clear Aligners Consultation', [], {});
  addMessage(
    'agency',
    'LD-801',
    'bot',
    "Got it! Lead scored **92/100 (HOT)** — instantly routed to Apex Dental Studio's WhatsApp Group + HubSpot and booked for a consultation call.",
    [],
    {
      card: {
        type: 'lead_score',
        lead_code: 'LD-801',
        score: 92,
        tier: 'Hot',
        channel: 'WhatsApp Group + HubSpot',
        speed: 5,
      },
    }
  );
  logWebhook('agency', 'meta.leadgen.qualified', 'outbound', {
    client: 'Apex Dental Studio',
    lead_code: 'LD-801',
    score: 92,
    tier: 'Hot',
    speed_to_lead_sec: 5,
  });

  seedRealEstateData(db, mkt, isUr);
}

export function seedRealEstateData(db, mkt, isUr = false) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const tmr = tomorrowDate();

  db.exec(`
    DELETE FROM realestate_properties;
    DELETE FROM realestate_leads;
    DELETE FROM messages WHERE niche = 'realestate';
    DELETE FROM webhook_logs WHERE niche = 'realestate';
  `);

  const properties = isPk
    ? [
        ['PROP-101', 'DHA Phase 6 Designer 1-Kanal Villa', 'House', 'Buy', 'DHA Phase 6, Lahore', '1 Kanal (4,500 SqFt)', 85000000, 310000, 'Cash / Bank Finance Ready', 'https://maps.google.com/?q=DHA+Phase+6+Lahore', '5 Beds | Swimming Pool | Near Raya Golf Club', 'Available'],
        ['PROP-102', 'Bahria Town Precinct 10-Marla Plot', 'Plot', 'Invest', 'Bahria Town, Islamabad', '10 Marla (2,250 SqFt)', 22500000, 82000, '30% Down + 24-Mo Installments', 'https://maps.google.com/?q=Bahria+Town+Islamabad', 'Possession Ready | Corner Facing Park', 'Available'],
        ['PROP-103', 'Gulberg III Skyview 2-Bed Apartment', 'Apartment', 'Buy', 'Gulberg III, Lahore', '1,450 SqFt', 34000000, 125000, '18-Mo Easy Installments', 'https://maps.google.com/?q=Gulberg+III+Lahore', 'Serviced Lobby | Rooftop Gym | High Rental Yield', 'Available'],
        ['PROP-104', 'DHA Sector Z Commercial Office Floor', 'Commercial', 'Rent', 'DHA Phase 3, Lahore', '2,000 SqFt', 450000, 1650, 'Monthly Lease (1-Yr Contract)', 'https://maps.google.com/?q=DHA+Phase+3+Lahore', 'Main Boulevard Facing | Dedicated Parking', 'Available'],
      ]
    : [
        ['PROP-101', 'Marina Gate 2-Bed Waterfront Residence', 'Apartment', 'Buy', 'Dubai Marina', '1,380 SqFt', 145000000, 520000, 'Cash / UAE Mortgage Eligible', 'https://maps.google.com/?q=Dubai+Marina', 'Full Marina View | 7.8% Net Rental Yield', 'Available'],
        ['PROP-102', 'Downtown Boulevard 1-Bed Investment Suite', 'Apartment', 'Invest', 'Downtown Dubai', '860 SqFt', 98000000, 350000, '60/40 Post-Handover Plan', 'https://maps.google.com/?q=Downtown+Dubai', 'Burj Khalifa Skyline | Ready Q3', 'Available'],
        ['PROP-103', 'Canary Wharf South Quay Luxury Flat', 'Apartment', 'Buy', 'Canary Wharf, London', '1,050 SqFt', 165000000, 590000, 'Cash / UK Buy-to-Let Mortgage', 'https://maps.google.com/?q=Canary+Wharf+London', 'Concierge 24/7 | 4 Min to Elizabeth Line', 'Available'],
        ['PROP-104', 'Business Bay Fitted Executive Office', 'Commercial', 'Rent', 'Business Bay, Dubai', '1,600 SqFt', 1600000, 5800, 'Annual Commercial Lease', 'https://maps.google.com/?q=Business+Bay+Dubai', 'Metro Walk | Turnkey Glass Partitions', 'Available'],
      ];

  const pStmt = db.prepare(
    'INSERT INTO realestate_properties (prop_code, title, property_type, intent, location, area_size, price_pk, price_intl, installments, map_url, highlights, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const p of properties) pStmt.run(...p);

  const leads = [
    ['RE-501', isPk ? 'Tariq Mehmood' : 'Alexander Reid', isPk ? '+92 321 9948120' : '+971 50 612 8840', 'Zameen / Property Portal', 'PROP-101', 'Buy Family Home', isPk ? 'DHA Phase 6' : 'Dubai Marina', isPk ? 'PKR 8.5Cr (Cash)' : 'USD 500k+ (Cash)', tmr, '12:00 PM', 94, 'Hot', 'Hot - Viewing Booked', 0],
    ['RE-502', isPk ? 'Sanaullah Khan' : 'Nadia Al-Maktoum', isPk ? '+92 300 8412209' : '+44 7700 900321', 'Meta Lead Ad', 'PROP-102', 'Investment / ROI', isPk ? 'Bahria Town' : 'Downtown Dubai', isPk ? 'PKR 2.2Cr (Installments)' : 'USD 350k', '', '', 85, 'Hot', 'Hot - Ready for Agent', 0],
    ['RE-503', isPk ? 'Fahad Iqbal' : 'Owen Brooks', isPk ? '+92 333 1209441' : '+971 55 901 2231', 'Instagram Reel Ad', 'PROP-103', 'Just Exploring', isPk ? 'Any Area' : 'Any Area', 'Under budget', '', '', 34, 'Unqualified', 'Unqualified', 0],
  ];
  const lStmt = db.prepare(
    'INSERT INTO realestate_leads (lead_code, lead_name, phone, source, property_code, intent_answer, location_answer, budget_answer, viewing_date, viewing_time, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const l of leads) lStmt.run(...l, nowStamp(-2400000));

  const prop1 = properties[0];
  const prop1Price = formatMoney(isPk ? prop1[6] : prop1[7], cur);
  addMessage(
    'realestate',
    'RE-501',
    'bot',
    isUr
      ? `Assalam-o-Alaikum ${isPk ? 'Tariq' : 'Alexander'}! **${mkt.re_agency_name}** se rabta karne ka shukriya. Aap ki pasandida property card neeche hai aur **${tmr} ko 12:00 PM** ki site visit confirm ho gayi hai:`
      : `Assalam-o-Alaikum ${isPk ? 'Tariq' : 'Alexander'}! Thanks for contacting **${mkt.re_agency_name}**. Here is your matched property and confirmed viewing for **${tmr} at 12:00 PM**:`,
    [],
    {
      card: {
        type: 'property',
        prop_code: prop1[0],
        title: prop1[1],
        property_type: prop1[2],
        intent: prop1[3],
        location: prop1[4],
        area_size: prop1[5],
        price: prop1Price,
        installments: prop1[8],
        map_url: prop1[9],
      },
    }
  );
  addMessage(
    'realestate',
    'RE-501',
    'bot',
    isUr
      ? `Site visit confirm ho gayi (**94/100 HOT LEAD**). Senior advisor aap ko gate par receive kareinge.`
      : `Site viewing locked in (**94/100 HOT LEAD**). Our senior property advisor will meet you on-site.`,
    [],
    {
      card: {
        type: 'viewing',
        lead_code: 'RE-501',
        property_title: prop1[1],
        location: prop1[4],
        date: tmr,
        time: '12:00 PM',
        map_url: prop1[9],
      },
    }
  );
  logWebhook('realestate', 'realestate.viewing.booked', 'outbound', {
    agency: mkt.re_agency_name,
    lead_code: 'RE-501',
    property: prop1[0],
    score: 94,
    viewing_slot: `${tmr} 12:00 PM`,
  });
}
