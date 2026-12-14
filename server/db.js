import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seedWorkspacesAndUsers } from './auth.js';
import { decryptSecret, encryptSecret, isEncryptedValue } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const APP_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.resolve(process.env.FLOWOPS_DATA_DIR || path.join(APP_ROOT, 'data'));
export const DB_PATH = path.join(DATA_DIR, 'demo.sqlite');

const SECRET_SETTING_KEYS = new Set([
  'ai_api_key',
  'wa_app_secret',
  'wa_access_token',
  'telegram_bot_token',
  'jwt_secret',
  'google_oauth_token',
]);

export const workspaceStorage = new AsyncLocalStorage();

export function currentWorkspaceId() {
  const storeId = workspaceStorage.getStore();
  if (storeId) return Math.max(1, Number(storeId) || 1);
  if (!instance) return 1;
  const row = instance.prepare("SELECT value FROM settings WHERE key = 'active_workspace_id'").get();
  return row ? Math.max(1, Number(row.value) || 1) : 1;
}

export function runWithWorkspace(wsId, fn) {
  return workspaceStorage.run(Math.max(1, Number(wsId) || 1), fn);
}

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
      rest_name: 'Saffron Cloud Kitchen (Dubai Marina)',
      rest_delivery_eta: '25–35 mins',
      salon_name: 'Velvet Rose Spa & Aesthetics (Dubai / London)',
      salon_hours: 'Mon–Sun: 10:00 AM – 8:00 PM',
      school_name: 'Horizon International Academy (Dubai / UK)',
      school_campuses: ['Downtown Campus', 'Marina Campus', 'Canary Campus'],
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
    rest_name: 'Zaiqa Kitchen & Grill (Gulberg Lahore)',
    rest_delivery_eta: '35–45 mins',
    salon_name: 'Luxe Glow Salon & Spa (DHA Lahore)',
    salon_hours: 'Tue–Sun: 11:00 AM – 9:00 PM',
    school_name: 'Beacon Crest Grammar School (Lahore / Islamabad)',
    school_campuses: ['DHA Campus', 'Gulberg Campus', 'Bahria Campus'],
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
  const customRest = (settings.prospect_rest_name || '').trim();
  const customSalon = (settings.prospect_salon_name || '').trim();
  const customSchool = (settings.prospect_school_name || '').trim();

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
    rest_name: customRest || base.rest_name,
    salon_name: customSalon || base.salon_name,
    school_name: customSchool || base.school_name,
    is_rebranded: Boolean(customCod || customClinic || customRe || customRest || customSalon || customSchool),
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

  const prodCount = instance.prepare('SELECT COUNT(*) AS c FROM cod_products').get();
  const ordCount = instance.prepare('SELECT COUNT(*) AS c FROM cod_orders').get();
  if (isNew || !prodCount || prodCount.c === 0 || !ordCount || ordCount.c === 0) {
    seedDemoData(instance, true);
  } else {
    const mkt = effectiveMarketConfig();
    const isUr = getSetting('lang_mode', 'en') === 'ur';
    const migrations = [
      ['realestate_properties', seedRealEstateData],
      ['restaurant_menu', seedRestaurantData],
      ['salon_services', seedSalonData],
      ['school_programs', seedSchoolData],
      ['knowledge_docs', seedKnowledgeDocs],
      ['followup_sequences', seedFollowupSequences],
      ['broadcast_campaigns', seedBroadcastCampaigns],
      ['connector_events', seedConnectorEvents],
    ];
    for (const [table, seeder] of migrations) {
      const row = instance.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get();
      if (!row || row.c === 0) seeder(instance, mkt, isUr);
    }
    const wsCount = instance.prepare('SELECT COUNT(*) AS c FROM workspaces').get();
    if (!wsCount || wsCount.c === 0) {
      seedWorkspacesAndUsers(instance);
    }
    const jobsCount = instance.prepare('SELECT COUNT(*) AS c FROM scheduled_jobs').get();
    if (!jobsCount || jobsCount.c === 0) {
      seedInboxAndSchedulerData(instance, mkt);
    }
    const payCount = instance.prepare('SELECT COUNT(*) AS c FROM buyer_risk_profiles').get();
    if (!payCount || payCount.c === 0) {
      seedPaymentsAndRiskData(instance, mkt);
    }
  }
  migratePlaintextSecrets(instance);
  return instance;
}

function initSchema(db) {
  const existingCod = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cod_orders'").get();
  if (existingCod) {
    const cols = db.prepare("PRAGMA table_info('cod_orders')").all();
    if (!cols.some((c) => c.name === 'workspace_id')) {
      db.exec(`
        DROP TABLE IF EXISTS webhook_logs; DROP TABLE IF EXISTS messages;
        DROP TABLE IF EXISTS cod_orders; DROP TABLE IF EXISTS clinic_appointments;
        DROP TABLE IF EXISTS clinic_threads; DROP TABLE IF EXISTS agency_clients;
        DROP TABLE IF EXISTS agency_leads; DROP TABLE IF EXISTS realestate_leads;
        DROP TABLE IF EXISTS restaurant_orders; DROP TABLE IF EXISTS salon_bookings;
        DROP TABLE IF EXISTS salon_threads; DROP TABLE IF EXISTS school_inquiries;
        DROP TABLE IF EXISTS knowledge_docs; DROP TABLE IF EXISTS followup_sequences;
        DROP TABLE IF EXISTS broadcast_campaigns; DROP TABLE IF EXISTS connector_events;
        DROP TABLE IF EXISTS thread_assignments; DROP TABLE IF EXISTS scheduled_jobs;
        DROP TABLE IF EXISTS buyer_risk_profiles; DROP TABLE IF EXISTS payment_links;
        DROP TABLE IF EXISTS google_sync_events;
      `);
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS webhook_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      niche TEXT NOT NULL,
      event_type TEXT NOT NULL,
      direction TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '200 OK',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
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
      workspace_id INTEGER NOT NULL DEFAULT 1,
      order_code TEXT NOT NULL,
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
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, order_code)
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
      workspace_id INTEGER NOT NULL DEFAULT 1,
      booking_code TEXT NOT NULL,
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
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, booking_code)
    );
    CREATE TABLE IF NOT EXISTS clinic_threads (
      workspace_id INTEGER NOT NULL DEFAULT 1,
      thread_id TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'idle',
      pending_service TEXT NOT NULL DEFAULT '',
      pending_date TEXT NOT NULL DEFAULT '',
      pending_time TEXT NOT NULL DEFAULT '',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (workspace_id, thread_id)
    );
    CREATE TABLE IF NOT EXISTS agency_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      industry TEXT NOT NULL,
      market TEXT NOT NULL,
      monthly_retainer INTEGER NOT NULL,
      currency TEXT NOT NULL,
      ad_spend INTEGER NOT NULL,
      routing_channel TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, slug)
    );
    CREATE TABLE IF NOT EXISTS agency_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      lead_code TEXT NOT NULL,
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
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, lead_code)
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
      workspace_id INTEGER NOT NULL DEFAULT 1,
      lead_code TEXT NOT NULL,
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
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, lead_code)
    );
    CREATE TABLE IF NOT EXISTS restaurant_menu (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_pk INTEGER NOT NULL,
      price_intl INTEGER NOT NULL,
      prep_mins INTEGER NOT NULL DEFAULT 20,
      notes TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS restaurant_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      order_code TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      order_type TEXT NOT NULL DEFAULT 'Delivery',
      items_summary TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
      prep_eta TEXT NOT NULL DEFAULT '35 mins',
      status TEXT NOT NULL DEFAULT 'Selecting Items',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, order_code)
    );
    CREATE TABLE IF NOT EXISTS salon_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      stylist TEXT NOT NULL,
      duration_mins INTEGER NOT NULL,
      price_pk INTEGER NOT NULL,
      price_intl INTEGER NOT NULL,
      category TEXT NOT NULL,
      notes TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS salon_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      booking_code TEXT NOT NULL,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_name TEXT NOT NULL,
      stylist TEXT NOT NULL,
      appt_date TEXT NOT NULL,
      appt_time TEXT NOT NULL,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      reminder_sent INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'Instagram DM',
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, booking_code)
    );
    CREATE TABLE IF NOT EXISTS salon_threads (
      workspace_id INTEGER NOT NULL DEFAULT 1,
      thread_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'idle',
      pending_service TEXT NOT NULL DEFAULT '',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (workspace_id, thread_id)
    );
    CREATE TABLE IF NOT EXISTS school_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      program_code TEXT NOT NULL UNIQUE,
      grade_level TEXT NOT NULL,
      age_range TEXT NOT NULL,
      monthly_fee_pk INTEGER NOT NULL,
      monthly_fee_intl INTEGER NOT NULL,
      admission_fee_pk INTEGER NOT NULL,
      admission_fee_intl INTEGER NOT NULL,
      seats_left INTEGER NOT NULL,
      highlights TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS school_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      inquiry_code TEXT NOT NULL,
      parent_name TEXT NOT NULL,
      student_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      source TEXT NOT NULL,
      grade_level TEXT NOT NULL DEFAULT '',
      preferred_campus TEXT NOT NULL DEFAULT '',
      transport_needed TEXT NOT NULL DEFAULT '',
      tour_date TEXT NOT NULL DEFAULT '',
      tour_time TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'Qualifying',
      status TEXT NOT NULL DEFAULT 'Qualifying',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, inquiry_code)
    );
    CREATE TABLE IF NOT EXISTS knowledge_docs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      doc_code TEXT NOT NULL,
      niche TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, doc_code)
    );
    CREATE TABLE IF NOT EXISTS followup_sequences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      seq_code TEXT NOT NULL,
      niche TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      current_step INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(workspace_id, seq_code)
    );
    CREATE TABLE IF NOT EXISTS broadcast_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      campaign_code TEXT NOT NULL,
      title TEXT NOT NULL,
      segment TEXT NOT NULL,
      niche TEXT NOT NULL,
      template_body TEXT NOT NULL,
      target_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      delivered_count INTEGER NOT NULL DEFAULT 0,
      read_count INTEGER NOT NULL DEFAULT 0,
      replied_count INTEGER NOT NULL DEFAULT 0,
      converted_count INTEGER NOT NULL DEFAULT 0,
      est_revenue INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, campaign_code)
    );
    CREATE TABLE IF NOT EXISTS connector_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      connector_type TEXT NOT NULL,
      event_name TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '',
      delivery_mode TEXT NOT NULL DEFAULT 'mock',
      status TEXT NOT NULL DEFAULT 'Delivered (Mock)',
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'client',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspaces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      owner_id INTEGER NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      market_mode TEXT NOT NULL DEFAULT 'pk',
      lang_mode TEXT NOT NULL DEFAULT 'en',
      agency_name TEXT NOT NULL DEFAULT 'FlowOps Automation Studio',
      prospect_overrides_json TEXT NOT NULL DEFAULT '{}',
      share_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS thread_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      niche TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      assigned_agent TEXT NOT NULL DEFAULT 'Unassigned',
      sla_priority TEXT NOT NULL DEFAULT 'Normal',
      notes_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      UNIQUE(workspace_id, niche, thread_id)
    );
    CREATE TABLE IF NOT EXISTS scheduled_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      job_code TEXT NOT NULL,
      job_type TEXT NOT NULL,
      niche TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      ref_code TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      run_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      result_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      executed_at TEXT NOT NULL DEFAULT '',
      UNIQUE(workspace_id, job_code)
    );
    CREATE TABLE IF NOT EXISTS buyer_risk_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      phone TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      delivered_count INTEGER NOT NULL DEFAULT 0,
      rto_refused_count INTEGER NOT NULL DEFAULT 0,
      risk_score INTEGER NOT NULL DEFAULT 20,
      risk_tier TEXT NOT NULL DEFAULT 'Trusted',
      last_reason TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(workspace_id, phone)
    );
    CREATE TABLE IF NOT EXISTS payment_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      link_code TEXT NOT NULL,
      niche TEXT NOT NULL,
      thread_id TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      total_amount INTEGER NOT NULL DEFAULT 0,
      deposit_amount INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      gateway TEXT NOT NULL,
      pay_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      paid_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, link_code)
    );
    CREATE TABLE IF NOT EXISTS google_sync_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL DEFAULT 1,
      service TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      delivery_mode TEXT NOT NULL DEFAULT 'mock',
      status TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function getMasterEncryptionSeed(db = getDb()) {
  if (process.env.FLOWOPS_ENCRYPTION_KEY && process.env.FLOWOPS_ENCRYPTION_KEY.trim()) {
    return process.env.FLOWOPS_ENCRYPTION_KEY.trim();
  }
  const row = db.prepare("SELECT value FROM settings WHERE key = 'app_crypto_key'").get();
  if (row && String(row.value).trim()) return String(row.value).trim();
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    'app_crypto_key',
    generated
  );
  return generated;
}

function migratePlaintextSecrets(db) {
  const seed = getMasterEncryptionSeed(db);
  for (const key of SECRET_SETTING_KEYS) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (row && String(row.value).trim() && !isEncryptedValue(row.value)) {
      db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(encryptSecret(row.value, seed), key);
    }
  }
}

export function getSetting(key, fallback = '') {
  if (SECRET_SETTING_KEYS.has(key)) {
    return '';
  }
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? String(row.value) : fallback;
}

export function getSecretSetting(key, fallback = '') {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row || !String(row.value).trim()) return fallback;
  const raw = String(row.value);
  return isEncryptedValue(raw) ? decryptSecret(raw, getMasterEncryptionSeed(db)) : raw;
}

export function hasSecretSetting(key) {
  return Boolean(getSecretSetting(key, '').trim());
}

export function setSetting(key, value) {
  const db = getDb();
  const valStr = SECRET_SETTING_KEYS.has(key)
    ? encryptSecret(String(value ?? ''), getMasterEncryptionSeed(db))
    : String(value ?? '');
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, valStr);
}

export function getAllSettings() {
  const defaults = {
    market_mode: 'pk',
    lang_mode: 'en',
    ai_provider: 'demo',
    agency_name: 'FlowOps Automation Studio',
    prospect_cod_name: '',
    prospect_cod_courier: '',
    prospect_clinic_name: '',
    prospect_clinic_address: '',
    prospect_clinic_hours: '',
    prospect_city: '',
    prospect_re_name: '',
    prospect_re_city: '',
    prospect_rest_name: '',
    prospect_salon_name: '',
    prospect_school_name: '',
    wa_mode: 'mock',
    wa_verify_token: 'flowops-verify-token',
    wa_phone_number_id: '',
    wa_default_niche: 'cod',
    alert_provider: 'mock',
    alert_webhook_url: '',
    telegram_chat_id: '',
    courier_provider: 'mock',
    active_workspace_id: '1',
    jwt_secret: '',
    google_sync_mode: 'mock',
    google_sheets_webhook_url: '',
    google_calendar_id: 'primary',
  };
  const rows = getDb().prepare('SELECT key, value FROM settings').all();
  for (const row of rows) {
    if (SECRET_SETTING_KEYS.has(row.key) || row.key === 'app_crypto_key' || row.key === 'jwt_secret') {
      continue;
    }
    defaults[row.key] = row.value;
  }
  return defaults;
}

export function clearProspectOverrides(db = getDb()) {
  db.prepare("DELETE FROM settings WHERE key LIKE 'prospect_%'").run();
}

export function logConnectorEvent(connectorType, eventName, target, deliveryMode, status, payload) {
  getDb()
    .prepare(
      'INSERT INTO connector_events (workspace_id, connector_type, event_name, target, delivery_mode, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(currentWorkspaceId(), connectorType, eventName, target, deliveryMode, status, JSON.stringify(payload, null, 2), nowStamp());
}

export function getConnectorEvents(limit = 20) {
  return plainAll(
    getDb().prepare('SELECT * FROM connector_events WHERE workspace_id = ? ORDER BY id DESC LIMIT ?').all(currentWorkspaceId(), limit)
  );
}

export function logWebhook(niche, eventType, direction, payload, status = '200 OK') {
  getDb()
    .prepare('INSERT INTO webhook_logs (workspace_id, niche, event_type, direction, payload, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(currentWorkspaceId(), niche, eventType, direction, JSON.stringify(payload, null, 2), status, nowStamp());
}

export function stopActiveFollowupOnReply(niche, threadId) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const rows = plainAll(
    db.prepare("SELECT * FROM followup_sequences WHERE workspace_id = ? AND niche = ? AND thread_id = ? AND status = 'Active'").all(wsId, niche, threadId)
  );
  if (rows.length === 0) return;

  const stamp = nowStamp();
  for (const row of rows) {
    const history = safeJson(row.history_json, []);
    history.push({ step: 'Reply Detected', status: 'Stopped Automatically', at: stamp });
    db.prepare("UPDATE followup_sequences SET status = 'Replied (Stopped)', history_json = ?, updated_at = ? WHERE id = ?").run(
      JSON.stringify(history),
      stamp,
      row.id
    );
    logWebhook(niche, 'followup.auto_stopped_on_reply', 'inbound', {
      seq_code: row.seq_code,
      thread_id: threadId,
      reason: 'Customer replied in chat',
    });
  }
}

export function addMessage(niche, threadId, sender, body, buttons = [], meta = {}, timestamp = null) {
  const res = getDb()
    .prepare('INSERT INTO messages (workspace_id, niche, thread_id, sender, body, buttons, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(currentWorkspaceId(), niche, threadId, sender, body, JSON.stringify(buttons), JSON.stringify(meta), timestamp || nowStamp());
  if (sender === 'customer') {
    stopActiveFollowupOnReply(niche, threadId);
  }
  return Number(res.lastInsertRowid);
}

export function getMessages(niche, threadId) {
  const rows = getDb()
    .prepare('SELECT * FROM messages WHERE workspace_id = ? AND niche = ? AND thread_id = ? ORDER BY id ASC')
    .all(currentWorkspaceId(), niche, threadId);
  return rows.map((row) => ({
    ...row,
    buttons: safeJson(row.buttons, []),
    meta: safeJson(row.meta, {}),
  }));
}

export function getWebhookLogs(niche, limit = 12) {
  return plainAll(
    getDb().prepare('SELECT * FROM webhook_logs WHERE workspace_id = ? AND niche = ? ORDER BY id DESC LIMIT ?').all(currentWorkspaceId(), niche, limit)
  );
}

function safeJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function deleteTenantRows(db, wsId) {
  const tables = [
    'webhook_logs', 'messages', 'cod_orders', 'clinic_appointments', 'clinic_threads',
    'agency_clients', 'agency_leads', 'realestate_leads', 'restaurant_orders',
    'salon_bookings', 'salon_threads', 'school_inquiries', 'knowledge_docs',
    'followup_sequences', 'broadcast_campaigns', 'connector_events', 'thread_assignments',
    'scheduled_jobs', 'buyer_risk_profiles', 'payment_links', 'google_sync_events',
  ];
  for (const t of tables) {
    db.prepare(`DELETE FROM ${t} WHERE workspace_id = ?`).run(wsId);
  }
}

export function seedWorkspaceOperationalData(db, wsId, mkt, isUr = false) {
  runWithWorkspace(wsId, () => {
    deleteTenantRows(db, wsId);
    const cur = mkt.currency;
    const isPk = mkt.mode === 'pk';

    const orders = [
      ['ORD-1041', isPk ? 'Hamza Tariq' : 'Omar Al-Mansoor', isPk ? '+92 321 8842109' : '+971 55 312 8821', isPk ? 'Lahore' : 'Dubai', isPk ? 'House 19, Block H, Johar Town' : 'Marina Gate 1, Apt 1404', 'Aura Vitamin C Glow Serum', 1, isPk ? 2450 : 29, cur, mkt.cod_courier, 'PX-984201', 'Dispatched', 0, 0, nowStamp(-10800000)],
      ['ORD-1042', isPk ? 'Ayesha Siddiqui' : 'Sarah Jenkins', isPk ? '+92 333 4419082' : '+44 7700 900412', isPk ? 'Karachi' : 'London', isPk ? 'Flat 4B, Clifton Block 5' : '22 Baker Street, NW1', 'Silk Lawn 3-Piece Summer Set', 1, isPk ? 4950 : 58, cur, mkt.cod_courier, 'PX-984208', 'COD-Confirmed', 0, 0, nowStamp(-5700000)],
      ['ORD-1043', isPk ? 'Bilal Raza' : 'Daniel Carter', isPk ? '+92 345 7710293' : '+971 50 908 1120', isPk ? 'Islamabad' : 'Abu Dhabi', isPk ? 'Street 12, F-10/2' : 'Al Reem Island, Tower B', 'Pulse AMOLED Smart Watch', 1, isPk ? 6800 : 79, cur, mkt.cod_courier, 'PENDING', 'Cancelled (Saved RTO)', 0, mkt.cod_rto_cost, nowStamp(-2700000)],
      ['ORD-1044', isPk ? 'Zainab Khan' : 'Maya Patel', isPk ? '+92 300 9123401' : '+44 7700 900811', isPk ? 'Rawalpindi' : 'Manchester', isPk ? 'Chaklala Scheme 3' : '14 Deansgate', 'Classic Top-Grain Leather Wallet', 1, isPk ? 3200 : 39, cur, mkt.cod_courier, 'CART-DROP', 'Abandoned Cart', 0, 0, nowStamp(-1200000)],
    ];
    const oStmt = db.prepare(
      'INSERT INTO cod_orders (workspace_id, order_code, customer_name, phone, city, address, product_name, qty, amount, currency, courier, tracking_code, status, bot_paused, rto_saved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const o of orders) oStmt.run(wsId, ...o);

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

    const tmr = tomorrowDate();
    const appts = [
      ['APT-301', isPk ? 'Mariam Farooq' : 'Emily Brooks', isPk ? '+92 322 4198201' : '+971 52 881 0291', 'Laser Teeth Whitening', 'Dr. Sana Malik (BDS)', tmr, '12:00 PM', isPk ? 18000 : 240, cur, 'Confirmed (Reminder)', 1, 'Instagram Ad (10:42 PM)'],
      ['APT-302', isPk ? 'Saad Mahmood' : 'James Miller', isPk ? '+92 301 5529104' : '+44 7700 900519', 'HydraFacial Glow Session', 'Dr. Hira Nadeem (Dermatologist)', tmr, '04:00 PM', isPk ? 9500 : 150, cur, 'Booked', 0, 'WhatsApp Direct'],
      ['APT-303', isPk ? 'Nadia Qureshi' : 'Fatima Al-Zahra', isPk ? '+92 334 8901234' : '+971 50 772 3109', 'Dental Scaling & Polishing', 'Dr. Sana Malik (BDS)', tmr, '05:00 PM', isPk ? 5500 : 95, cur, 'Inquiry Only', 0, 'Facebook Ad (11:15 PM)'],
    ];
    const aStmt = db.prepare(
      'INSERT INTO clinic_appointments (workspace_id, booking_code, patient_name, phone, service_name, doctor, appt_date, appt_time, fee, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const a of appts) aStmt.run(wsId, ...a, nowStamp(-7200000));

    db.prepare('INSERT INTO clinic_threads (workspace_id, thread_id, patient_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      wsId,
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

    const clients = [
      ['apex-dental', 'Apex Dental Studio', 'Dental Clinic', isPk ? 'Lahore' : 'London', isPk ? 85000 : 1200, cur, isPk ? 150000 : 3000, 'WhatsApp Group + HubSpot', 'Active'],
      ['nova-realty', 'Nova Prime Properties', 'Real Estate', isPk ? 'Islamabad' : 'Dubai', isPk ? 120000 : 1800, cur, isPk ? 350000 : 6500, 'Slack #hot-leads + CRM', 'Active'],
      ['zayra-skin', 'Zayra Skin & Laser', 'Aesthetics & COD', isPk ? 'Karachi' : 'Abu Dhabi', isPk ? 70000 : 950, cur, isPk ? 110000 : 2200, 'Client Reception WhatsApp', 'Active'],
    ];
    const cStmt = db.prepare(
      'INSERT INTO agency_clients (workspace_id, slug, name, industry, market, monthly_retainer, currency, ad_spend, routing_channel, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const clientIds = clients.map((c) => Number(cStmt.run(wsId, ...c, nowStamp(-14 * 86400000)).lastInsertRowid));

    const leads = [
      ['LD-801', clientIds[0], isPk ? 'Fawad Ali' : 'Oliver Grant', isPk ? '+92 321 5512901' : '+44 7700 900112', 'Meta Lead Ad', 'Clear Aligners Inquiry', isPk ? 'PKR 150k+' : 'USD 2,500+', 'This Week', 'Clear Aligners Consultation', 92, 'Hot', 'Call Booked', 5, 0],
      ['LD-802', clientIds[1], isPk ? 'Kamran Sheikh' : 'Tariq Al-Sayed', isPk ? '+92 300 4419283' : '+971 50 331 9910', 'Instagram Lead Form', '1-Bed Apartment Investment', isPk ? 'PKR 1.5Cr+' : 'USD 250k+', 'This Month', 'Off-Plan Investment Unit', 88, 'Hot', 'Routed to Client', 6, 0],
      ['LD-803', clientIds[1], isPk ? 'Usama Butt' : 'Liam Cole', isPk ? '+92 345 1109283' : '+971 55 882 1002', 'Facebook Lead Ad', 'Just checking installment plans', 'Under budget', 'Just Exploring', 'General Price Check', 32, 'Unqualified', 'Disqualified', 7, 0],
      ['LD-804', clientIds[2], isPk ? 'Mahnoor Raza' : 'Noor Al-Hashimi', isPk ? '+92 331 7721904' : '+971 52 109 4412', 'TikTok Lead Ad', 'Full Body Laser Package', isPk ? 'PKR 40k+' : 'USD 800+', 'This Week', 'Laser Package', 86, 'Hot', 'Routed to Client', 4, 0],
    ];
    const lStmt = db.prepare(
      'INSERT INTO agency_leads (workspace_id, lead_code, client_id, lead_name, phone, source, inquiry_note, budget_answer, timeline_answer, need_answer, score, tier, status, response_seconds, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const l of leads) lStmt.run(wsId, ...l, nowStamp(-3600000));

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

    seedRealEstateData(db, mkt, isUr, false);
    seedRestaurantData(db, mkt, isUr, false);
    seedSalonData(db, mkt, isUr, false);
    seedSchoolData(db, mkt, isUr, false);
    seedKnowledgeDocs(db, mkt);
    seedFollowupSequences(db, mkt);
    seedBroadcastCampaigns(db, mkt);
    seedConnectorEvents(db, mkt);
    seedInboxAndSchedulerData(db, mkt);
    seedPaymentsAndRiskData(db, mkt);
    db.prepare(
      'INSERT INTO google_sync_events (workspace_id, service, action, summary, delivery_mode, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      wsId,
      'sheets',
      'sheets.connected',
      'Ready for Google Sheets & Calendar live sync',
      'mock',
      'Ready (Offline Mock)',
      JSON.stringify({ calendar_id: 'primary', sheets_webhook: 'not configured' }, null, 2),
      nowStamp(-1200000)
    );
  });
}

function seedSharedCatalogs(db, mkt) {
  db.exec(`
    DELETE FROM cod_products;
    DELETE FROM clinic_services;
    DELETE FROM realestate_properties;
    DELETE FROM restaurant_menu;
    DELETE FROM salon_services;
    DELETE FROM school_programs;
    DELETE FROM sqlite_sequence WHERE name IN (
      'cod_products', 'clinic_services', 'realestate_properties',
      'restaurant_menu', 'salon_services', 'school_programs'
    );
  `);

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

  const services = [
    ['Laser Teeth Whitening', 'Dr. Sana Malik (BDS)', 45, 18000, 240, 'In-clinic 45-min whitening session + sensitivity shield'],
    ['Dental Scaling & Polishing', 'Dr. Sana Malik (BDS)', 30, 5500, 95, 'Ultrasonic plaque removal & polish'],
    ['HydraFacial Glow Session', 'Dr. Hira Nadeem (Dermatologist)', 45, 9500, 150, 'Deep pore extraction + hyaluronic serum infusion'],
    ['Hair PRP Therapy', 'Dr. Hira Nadeem (Dermatologist)', 40, 12000, 190, 'Medical hair restoration session; numbing cream included'],
    ['Physiotherapy Assessment', 'Dr. Usman Gill (DPT)', 40, 3500, 85, 'Posture, back/neck/sports injury rehab consultation'],
  ];
  const sStmt = db.prepare('INSERT INTO clinic_services (name, doctor, duration_mins, price_pk, price_intl, notes) VALUES (?, ?, ?, ?, ?, ?)');
  for (const s of services) sStmt.run(...s);

  seedRealEstatePropertiesCatalog(db, mkt);
  seedRestaurantMenuCatalog(db, mkt);
  seedSalonServicesCatalog(db);
  seedSchoolProgramsCatalog(db);
}

export function seedDemoData(db = getDb(), initSettings = false, clearOverrides = false, resetWorkspaces = false) {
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

  const wsId = currentWorkspaceId();
  const modeRow = db.prepare("SELECT value FROM settings WHERE key = 'market_mode'").get();
  const mode = modeRow ? String(modeRow.value) : 'pk';
  const langRow = db.prepare("SELECT value FROM settings WHERE key = 'lang_mode'").get();
  const isUr = langRow && ['ur', 'ur-script'].includes(String(langRow.value));
  const mkt = effectiveMarketConfig();

  seedSharedCatalogs(db, mkt);

  if (initSettings || resetWorkspaces) {
    db.exec(`
      DELETE FROM webhook_logs; DELETE FROM messages; DELETE FROM cod_orders;
      DELETE FROM clinic_appointments; DELETE FROM clinic_threads; DELETE FROM agency_clients;
      DELETE FROM agency_leads; DELETE FROM realestate_leads; DELETE FROM restaurant_orders;
      DELETE FROM salon_bookings; DELETE FROM salon_threads; DELETE FROM school_inquiries;
      DELETE FROM knowledge_docs; DELETE FROM followup_sequences; DELETE FROM broadcast_campaigns;
      DELETE FROM connector_events; DELETE FROM thread_assignments; DELETE FROM scheduled_jobs;
      DELETE FROM buyer_risk_profiles; DELETE FROM payment_links; DELETE FROM google_sync_events;
      DELETE FROM sqlite_sequence WHERE name IN (
        'cod_orders', 'clinic_appointments', 'agency_clients', 'agency_leads',
        'realestate_leads', 'restaurant_orders', 'salon_bookings', 'school_inquiries',
        'knowledge_docs', 'followup_sequences', 'broadcast_campaigns', 'connector_events',
        'messages', 'webhook_logs', 'thread_assignments', 'scheduled_jobs',
        'buyer_risk_profiles', 'payment_links', 'google_sync_events'
      );
    `);
    seedWorkspacesAndUsers(db);
    seedWorkspaceOperationalData(db, 1, marketConfig('pk'), false);
    seedWorkspaceOperationalData(db, 2, { ...marketConfig('pk'), cod_store_name: 'Khaas Studio PK', cod_courier: 'TCS Express', salon_name: 'Khaas Bridal Lounge DHA' }, true);
    seedWorkspaceOperationalData(db, 3, { ...marketConfig('intl'), clinic_name: 'Nexus Aesthetics & Dental', re_agency_name: 'Nexus Prime Properties Dubai', re_city: 'Dubai Marina' }, false);
    return;
  }

  seedWorkspaceOperationalData(db, wsId, mkt, isUr);
}

export function seedPaymentsAndRiskData(db, mkt) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM buyer_risk_profiles WHERE workspace_id = ?').run(wsId);
  db.prepare('DELETE FROM payment_links WHERE workspace_id = ?').run(wsId);

  const riskStmt = db.prepare(
    'INSERT INTO buyer_risk_profiles (workspace_id, phone, customer_name, delivered_count, rto_refused_count, risk_score, risk_tier, last_reason, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  riskStmt.run(
    wsId,
    isPk ? '+92 300 4128954' : '+971 50 482 1930',
    isPk ? 'Hamza Tariq' : 'Liam Carter',
    4,
    0,
    12,
    'Trusted',
    '4 successful pre-confirmed COD deliveries',
    nowStamp(-86400000)
  );
  riskStmt.run(
    wsId,
    isPk ? '+92 321 9981203' : '+44 7700 900412',
    isPk ? 'Sana Mir' : 'Sophia Chen',
    1,
    1,
    50,
    'Medium',
    '1 past missed delivery attempt',
    nowStamp(-43200000)
  );
  riskStmt.run(
    wsId,
    isPk ? '+92 311 0009911' : '+971 50 0009911',
    isPk ? 'Kamran Repeat-RTO' : 'Risky Repeat Buyer',
    0,
    2,
    78,
    'High Risk',
    '2 prior unclaimed COD returns — deposit required before dispatch',
    nowStamp(-7200000)
  );

  const gw = isPk ? 'Easypaisa / JazzCash / Raast' : 'Stripe Checkout Link';
  const payStmt = db.prepare(
    'INSERT INTO payment_links (workspace_id, link_code, niche, thread_id, customer_name, phone, title, total_amount, deposit_amount, currency, gateway, pay_url, status, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  payStmt.run(
    wsId,
    'PAY-301',
    'clinic',
    'CLINIC-DEMO',
    isPk ? 'Fatima Tariq' : 'Emma Wright',
    isPk ? '+92 333 1190221' : '+971 52 881 9012',
    'HydraFacial Slot Booking Advance',
    isPk ? 18000 : 240,
    isPk ? 3000 : 50,
    cur,
    gw,
    'https://pay.flowops.pk/i/PAY-301',
    'Paid',
    nowStamp(-5400000),
    nowStamp(-7200000)
  );
  payStmt.run(
    wsId,
    'PAY-302',
    'salon',
    'SALON-DEMO',
    isPk ? 'Mahnoor Bridal' : 'Chloe Laurent',
    isPk ? '+92 345 2299881' : '+971 55 441 2219',
    'Bridal / Keratin Chair Reservation Deposit',
    isPk ? 14500 : 185,
    isPk ? 2500 : 40,
    cur,
    gw,
    'https://pay.flowops.pk/i/PAY-302',
    'Pending',
    '',
    nowStamp(-1800000)
  );
}

export function seedInboxAndSchedulerData(db, mkt) {
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM thread_assignments WHERE workspace_id = ?').run(wsId);
  db.prepare('DELETE FROM scheduled_jobs WHERE workspace_id = ?').run(wsId);
  db.prepare(
    'INSERT INTO thread_assignments (workspace_id, niche, thread_id, assigned_agent, sla_priority, notes_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    wsId,
    'cod',
    'ORD-1044',
    'Ayesha (Recovery Desk)',
    'High',
    JSON.stringify([{ author: 'Supervisor', text: 'High-value abandoned cart — follow up before 6 PM.', at: nowStamp(-900000) }]),
    nowStamp(-900000)
  );

  const jobStmt = db.prepare(
    'INSERT INTO scheduled_jobs (workspace_id, job_code, job_type, niche, thread_id, ref_code, title, run_at, status, result_json, created_at, executed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  jobStmt.run(
    wsId,
    'JOB-101',
    'followup_nudge',
    'cod',
    'ORD-1044',
    'SEQ-101',
    'Due +24h Abandoned Cart Follow-Up (ORD-1044)',
    nowStamp(-60000),
    'Pending',
    '{}',
    nowStamp(-3600000),
    ''
  );
  jobStmt.run(
    wsId,
    'JOB-102',
    'appt_reminder_24h',
    'clinic',
    'CLINIC-DEMO',
    'APT-201',
    `24h Clinic Appointment Reminder (${mkt.clinic_name})`,
    nowStamp(-30000),
    'Pending',
    '{}',
    nowStamp(-1800000),
    ''
  );
  jobStmt.run(
    wsId,
    'JOB-103',
    'followup_nudge',
    'realestate',
    'RE-502',
    'SEQ-103',
    'Upcoming +24h Property Viewing Reminder (RE-502)',
    nowStamp(3600000),
    'Pending',
    '{}',
    nowStamp(),
    ''
  );
}

function seedRealEstatePropertiesCatalog(db, mkt) {
  const isPk = mkt.mode === 'pk';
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
}

export function seedRealEstateData(db, mkt, isUr = false, resetCatalog = true) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const tmr = tomorrowDate();
  const wsId = currentWorkspaceId();

  db.prepare('DELETE FROM realestate_leads WHERE workspace_id = ?').run(wsId);
  db.prepare("DELETE FROM messages WHERE workspace_id = ? AND niche = 'realestate'").run(wsId);
  db.prepare("DELETE FROM webhook_logs WHERE workspace_id = ? AND niche = 'realestate'").run(wsId);
  if (resetCatalog) {
    db.exec('DELETE FROM realestate_properties;');
    seedRealEstatePropertiesCatalog(db, mkt);
  }
  const properties = plainAll(db.prepare('SELECT * FROM realestate_properties ORDER BY id ASC').all());
  const prop1Row = properties[0];

  const leads = [
    ['RE-501', isPk ? 'Tariq Mehmood' : 'Alexander Reid', isPk ? '+92 321 9948120' : '+971 50 612 8840', 'Zameen / Property Portal', 'PROP-101', 'Buy Family Home', isPk ? 'DHA Phase 6' : 'Dubai Marina', isPk ? 'PKR 8.5Cr (Cash)' : 'USD 500k+ (Cash)', tmr, '12:00 PM', 94, 'Hot', 'Hot - Viewing Booked', 0],
    ['RE-502', isPk ? 'Sanaullah Khan' : 'Nadia Al-Maktoum', isPk ? '+92 300 8412209' : '+44 7700 900321', 'Meta Lead Ad', 'PROP-102', 'Investment / ROI', isPk ? 'Bahria Town' : 'Downtown Dubai', isPk ? 'PKR 2.2Cr (Installments)' : 'USD 350k', '', '', 85, 'Hot', 'Hot - Ready for Agent', 0],
    ['RE-503', isPk ? 'Fahad Iqbal' : 'Owen Brooks', isPk ? '+92 333 1209441' : '+971 55 901 2231', 'Instagram Reel Ad', 'PROP-103', 'Just Exploring', isPk ? 'Any Area' : 'Any Area', 'Under budget', '', '', 34, 'Unqualified', 'Unqualified', 0],
  ];
  const lStmt = db.prepare(
    'INSERT INTO realestate_leads (workspace_id, lead_code, lead_name, phone, source, property_code, intent_answer, location_answer, budget_answer, viewing_date, viewing_time, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const l of leads) lStmt.run(wsId, ...l, nowStamp(-2400000));

  const prop1Price = formatMoney(isPk ? prop1Row.price_pk : prop1Row.price_intl, cur);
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
        prop_code: prop1Row.prop_code,
        title: prop1Row.title,
        property_type: prop1Row.property_type,
        intent: prop1Row.intent,
        location: prop1Row.location,
        area_size: prop1Row.area_size,
        price: prop1Price,
        installments: prop1Row.installments,
        map_url: prop1Row.map_url,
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
        property_title: prop1Row.title,
        location: prop1Row.location,
        date: tmr,
        time: '12:00 PM',
        map_url: prop1Row.map_url,
      },
    }
  );
  logWebhook('realestate', 'realestate.viewing.booked', 'outbound', {
    agency: mkt.re_agency_name,
    lead_code: 'RE-501',
    property: prop1Row.prop_code,
    score: 94,
    viewing_slot: `${tmr} 12:00 PM`,
  });
}

function seedRestaurantMenuCatalog(db, mkt) {
  const isPk = mkt.mode === 'pk';
  const menu = isPk
    ? [
        ['FD-101', 'Loaded Zinger Combo Box', 'Deals', 1150, 14, 20, 'Crispy Zinger Burger + Fries + Coleslaw + 345ml Drink'],
        ['FD-102', 'Shahi Chicken Biryani (Full)', 'Biryani & Karahi', 890, 12, 15, 'Basmati rice + raita + shami kabab'],
        ['FD-103', 'Makhni Handi & 3 Garlic Naan', 'Biryani & Karahi', 2350, 26, 25, 'Boneless chicken handi (serves 2–3)'],
        ['FD-104', 'Smoky Double Smash Burger', 'Burgers & Grill', 1450, 16, 18, 'Double beef patty, cheddar, house sauce & fries'],
      ]
    : [
        ['FD-101', 'Saffron Chicken Shawarma Platter', 'Deals', 1450, 18, 18, 'Chargrilled shawarma + garlic toum + seasoned fries + drink'],
        ['FD-102', 'Hyderabadi Dum Biryani Bowl', 'Biryani & Karahi', 1250, 16, 15, 'Slow-cooked basmati saffron biryani + cucumber raita'],
        ['FD-103', 'Butter Chicken & Garlic Naan Feast', 'Biryani & Karahi', 2600, 28, 22, 'Rich tomato-butter gravy + 2 garlic naan (serves 2)'],
        ['FD-104', 'Truffle Double Smash Burger', 'Burgers & Grill', 1650, 19, 18, 'Aged cheddar, caramelized onions, truffle mayo & fries'],
      ];
  const mStmt = db.prepare(
    'INSERT INTO restaurant_menu (item_code, name, category, price_pk, price_intl, prep_mins, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const item of menu) mStmt.run(...item);
}

export function seedRestaurantData(db, mkt, isUr = false, resetCatalog = true) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM restaurant_orders WHERE workspace_id = ?').run(wsId);
  db.prepare("DELETE FROM messages WHERE workspace_id = ? AND niche = 'restaurant'").run(wsId);
  db.prepare("DELETE FROM webhook_logs WHERE workspace_id = ? AND niche = 'restaurant'").run(wsId);
  if (resetCatalog) {
    db.exec('DELETE FROM restaurant_menu;');
    seedRestaurantMenuCatalog(db, mkt);
  }
  const menuRows = plainAll(db.prepare('SELECT * FROM restaurant_menu ORDER BY id ASC').all());

  const orders = [
    ['KIT-201', isPk ? 'Hamza Naveed' : 'Samir Al-Ali', isPk ? '+92 321 4491201' : '+971 50 412 8821', 'Delivery', menuRows[0].name, isPk ? 'Flat 12, Gulberg III' : 'Marina Sail Apt 904', isPk ? 1150 : 18, cur, 'Cash on Delivery', mkt.rest_delivery_eta, 'Out for Delivery'],
    ['KIT-202', isPk ? 'Sana Tariq' : 'Maya Lin', isPk ? '+92 333 9821012' : '+44 7700 900421', 'Delivery', menuRows[2].name, isPk ? 'House 8, Model Town' : '14 Canary Riverside', isPk ? 2350 : 28, cur, 'Online / Card', mkt.rest_delivery_eta, 'Preparing'],
    ['KIT-203', isPk ? 'Adeel Butt' : 'Lucas Meyer', isPk ? '+92 300 7129044' : '+971 55 812 9044', 'Pickup', menuRows[3].name, 'Self Pickup Counter', isPk ? 1450 : 19, cur, 'Cash on Pickup', '20 mins', 'Delivered'],
  ];
  const oStmt = db.prepare(
    'INSERT INTO restaurant_orders (workspace_id, order_code, customer_name, phone, order_type, items_summary, address, amount, currency, payment_method, prep_eta, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'
  );
  for (const o of orders) oStmt.run(wsId, ...o, nowStamp(-1800000));

  addMessage(
    'restaurant',
    'KIT-202',
    'bot',
    isUr
      ? `Assalam-o-Alaikum ${isPk ? 'Sana' : 'Maya'}! **${mkt.rest_name}** par direct order karne ka shukriya (0% Foodpanda commission!). Aap ka order **#KIT-202** kitchen mein tayyar ho raha hai:`
      : `Assalam-o-Alaikum ${isPk ? 'Sana' : 'Maya'}! Thanks for ordering direct from **${mkt.rest_name}** (zero aggregator commission!). Your order **#KIT-202** is being freshly prepared:`,
    [],
    {
      card: {
        type: 'food_order',
        order_code: 'KIT-202',
        items: menuRows[2].name,
        order_type: 'Delivery',
        total: formatMoney(isPk ? 2350 : 28, cur),
        eta: mkt.rest_delivery_eta,
        status: 'Preparing',
      },
    }
  );
  logWebhook('restaurant', 'restaurant.kitchen_ticket.created', 'outbound', {
    kitchen: mkt.rest_name,
    order_code: 'KIT-202',
    items: menuRows[2].name,
    status: 'Preparing',
  });
}

function seedSalonServicesCatalog(db) {
  const services = [
    ['SL-101', 'Keratin Gloss & Blowdry', 'Hira (Senior Stylist)', 90, 8500, 145, 'Hair', 'Frizz-control keratin infusion + signature blowdry'],
    ['SL-102', 'Signature Bridal / Party Makeup', 'Zoya Khan (Lead MUA)', 120, 18500, 260, 'Makeup', 'HD airbrush finish + lashes + hairstyling'],
    ['SL-103', '24K Gold Glow Spa Facial', 'Anum (Aesthetician)', 60, 6500, 110, 'Skin & Spa', 'Deep cleanse, steam, lymphatic massage & gold mask'],
    ['SL-104', 'Classic Mani-Pedi & Gel Polish', 'Nadia (Nail Specialist)', 55, 3800, 75, 'Nails', 'Cuticle care, scrub, massage & long-wear gel'],
  ];
  const sStmt = db.prepare(
    'INSERT INTO salon_services (service_code, name, stylist, duration_mins, price_pk, price_intl, category, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const s of services) sStmt.run(...s);
}

export function seedSalonData(db, mkt, isUr = false, resetCatalog = true) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const tmr = tomorrowDate();
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM salon_bookings WHERE workspace_id = ?').run(wsId);
  db.prepare('DELETE FROM salon_threads WHERE workspace_id = ?').run(wsId);
  db.prepare("DELETE FROM messages WHERE workspace_id = ? AND niche = 'salon'").run(wsId);
  db.prepare("DELETE FROM webhook_logs WHERE workspace_id = ? AND niche = 'salon'").run(wsId);
  if (resetCatalog) {
    db.exec('DELETE FROM salon_services;');
    seedSalonServicesCatalog(db);
  }
  const svcRows = plainAll(db.prepare('SELECT * FROM salon_services ORDER BY id ASC').all());

  const bookings = [
    ['SAL-401', isPk ? 'Maham Raza' : 'Chloe Sterling', isPk ? '+92 321 8819203' : '+44 7700 900712', svcRows[0].name, svcRows[0].stylist, tmr, '12:00 PM', isPk ? 8500 : 145, cur, 'Confirmed (Reminder)', 1, 'Instagram DM'],
    ['SAL-402', isPk ? 'Anum Shahid' : 'Layla Hassan', isPk ? '+92 334 5510923' : '+971 50 882 1190', svcRows[2].name, svcRows[2].stylist, tmr, '03:30 PM', isPk ? 6500 : 110, cur, 'Booked', 0, 'WhatsApp Ad Lead'],
  ];
  const bStmt = db.prepare(
    'INSERT INTO salon_bookings (workspace_id, booking_code, client_name, phone, service_name, stylist, appt_date, appt_time, amount, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const b of bookings) bStmt.run(wsId, ...b, nowStamp(-3600000));

  db.prepare('INSERT INTO salon_threads (workspace_id, thread_id, client_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    wsId,
    'SALON-DEMO',
    isPk ? 'Fariha Javed' : 'Sophia Grant',
    isPk ? '+92 300 4129801' : '+971 52 901 3340',
    'idle',
    nowStamp()
  );
  addMessage(
    'salon',
    'SALON-DEMO',
    'bot',
    isUr
      ? `Assalam-o-Alaikum! **${mkt.salon_name}** mein khush amdeed.\n\nMain aap ko packages/prices bata sakti hoon ya foran stylist ke sath appointment slot book kar sakti hoon:`
      : `Welcome to **${mkt.salon_name}**! I can share treatment packages or book your preferred stylist in seconds:`,
    [
      { id: 'salon_book', label: 'Book Salon Appointment' },
      { id: 'salon_prices', label: 'View Packages & Prices' },
    ]
  );
  logWebhook('salon', 'salon.calendar.synced', 'inbound', { salon: mkt.salon_name, date: tmr, booked_slots: ['12:00 PM', '03:30 PM'] });
}

function seedSchoolProgramsCatalog(db) {
  const programs = [
    ['GR-MONT', 'Montessori / Early Years', '3 – 5 Years', 18500, 650, 35000, 500, 9, 'Activity-based phonics, sensory lab, 1:10 teacher ratio'],
    ['GR-PRIM', 'Primary (Grades 1 – 5)', '6 – 10 Years', 22000, 790, 40000, 600, 12, 'Cambridge aligned English/Math/Science + coding club'],
    ['GR-MIDD', 'Middle School (Grades 6 – 8)', '11 – 13 Years', 25500, 890, 45000, 650, 7, 'Robotics lab, debate society & pre-O-Level readiness'],
    ['GR-OLEV', 'O-Levels / IGCSE Track', '14 – 16 Years', 32000, 1150, 55000, 800, 5, 'CAIE certified faculty + merit scholarships up to 50%'],
  ];
  const pStmt = db.prepare(
    'INSERT INTO school_programs (program_code, grade_level, age_range, monthly_fee_pk, monthly_fee_intl, admission_fee_pk, admission_fee_intl, seats_left, highlights) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const p of programs) pStmt.run(...p);
}

export function seedSchoolData(db, mkt, isUr = false, resetCatalog = true) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const tmr = tomorrowDate();
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM school_inquiries WHERE workspace_id = ?').run(wsId);
  db.prepare("DELETE FROM messages WHERE workspace_id = ? AND niche = 'school'").run(wsId);
  db.prepare("DELETE FROM webhook_logs WHERE workspace_id = ? AND niche = 'school'").run(wsId);
  if (resetCatalog) {
    db.exec('DELETE FROM school_programs;');
    seedSchoolProgramsCatalog(db);
  }

  const inquiries = [
    ['ADM-601', isPk ? 'Mrs. Ayesha Kamran' : 'Mrs. Hannah Miller', isPk ? 'Zayd Kamran' : 'Leo Miller', isPk ? '+92 321 7741290' : '+971 50 719 2210', 'Meta Admission Ad', 'Primary (Grades 1 – 5)', mkt.school_campuses[0], 'Yes (School Van)', tmr, '10:30 AM', 92, 'Hot', 'Tour Booked'],
    ['ADM-602', isPk ? 'Mr. Salman Raza' : 'Mr. Omar Farooq', isPk ? 'Hania Salman' : 'Zara Omar', isPk ? '+92 333 6610982' : '+44 7700 900899', 'Website WhatsApp Button', 'O-Levels / IGCSE Track', mkt.school_campuses[1], 'No (Self Drop)', '', '', 80, 'Hot', 'Application Started'],
    ['ADM-603', isPk ? 'Mr. Usman Ali' : 'Mr. David Park', isPk ? 'Ayaan Usman' : 'Noah Park', isPk ? '+92 301 9912301' : '+971 55 412 0019', 'Facebook Form', 'Montessori / Early Years', mkt.school_campuses[0], 'Yes (School Van)', '', '', 62, 'Warm', 'Warm - Follow Up'],
  ];
  const iStmt = db.prepare(
    'INSERT INTO school_inquiries (workspace_id, inquiry_code, parent_name, student_name, phone, source, grade_level, preferred_campus, transport_needed, tour_date, tour_time, score, tier, status, bot_paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'
  );
  for (const inq of inquiries) iStmt.run(wsId, ...inq, nowStamp(-5400000));

  addMessage(
    'school',
    'ADM-601',
    'bot',
    isUr
      ? `Assalam-o-Alaikum Mrs. ${isPk ? 'Ayesha' : 'Hannah'}! **${mkt.school_name}** (${mkt.school_campuses[0]}) mein aap ka campus tour & entry assessment book ho gaya hai:`
      : `Assalam-o-Alaikum Mrs. ${isPk ? 'Ayesha' : 'Hannah'}! Your campus tour & student assessment at **${mkt.school_name}** (${mkt.school_campuses[0]}) is confirmed:`,
    [],
    {
      card: {
        type: 'admission',
        inquiry_code: 'ADM-601',
        student_name: isPk ? 'Zayd Kamran' : 'Leo Miller',
        grade_level: 'Primary (Grades 1 – 5)',
        campus: mkt.school_campuses[0],
        monthly_fee: formatMoney(isPk ? 22000 : 790, cur),
        tour_date: tmr,
        tour_time: '10:30 AM',
        transport: 'Yes (School Van)',
      },
    }
  );
  logWebhook('school', 'school.campus_tour.booked', 'outbound', {
    school: mkt.school_name,
    inquiry_code: 'ADM-601',
    grade: 'Primary (Grades 1 – 5)',
    tour_slot: `${tmr} 10:30 AM`,
  });
}

export function seedKnowledgeDocs(db, mkt) {
  const isPk = mkt.mode === 'pk';
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM knowledge_docs WHERE workspace_id = ?').run(wsId);
  const docs = [
    [
      'KB-101',
      'cod',
      'Return, Exchange & Open-Parcel Policy',
      `Exchange & Return Policy: Customers can request a 7-day easy size or item exchange if tags are intact.\n\nOpen Parcel Check: For orders above ${isPk ? 'PKR 4,000' : 'USD 50'}, riders allow open-parcel inspection before paying cash.\n\nDelivery Charges: Standard COD shipping is ${isPk ? 'PKR 250 (free above PKR 3,500)' : 'USD 8 (free above USD 60)'}.`,
    ],
    [
      'KB-102',
      'clinic',
      'Pre-Visit Instructions, Parking & Payment FAQ',
      `Clinic Parking & Entry: Free valet parking is available outside the main clinic entrance; wheelchair ramp at gate.\n\nPayment Options: We accept Cash, Visa/Mastercard, ${isPk ? 'JazzCash, SadaPay & Raast IBFT' : 'Apple Pay & Insurance Reimbursement Receipts'}.\n\nWhitening Prep: Avoid dark coffee or tea for 24 hours after laser teeth whitening for best shade retention.`,
    ],
    [
      'KB-103',
      'realestate',
      'Transfer Fees, Possession & Bank Mortgage Guide',
      `Possession & Allotment: Ready residential plots and villas include verified CDA/DHA/RERA transfer clearance within 5 working days.\n\nOverseas Buyer Power of Attorney: Overseas Pakistanis and international investors can complete biometric verification via embassy or video KYC.\n\nInstallment Discounts: Lump-sum cash buyers receive a 5% rebate on remaining installment balance.`,
    ],
    [
      'KB-104',
      'school',
      'Sibling Discount, Merit Scholarship & Uniform FAQ',
      `Sibling Discount: Families enrolling a second child receive a 15% discount on monthly tuition fees.\n\nMerit Scholarship: Students scoring 85%+ in the entry assessment or O-Level mocks qualify for up to 50% tuition waiver.\n\nSchool Timings: Regular classes run 8:00 AM to 1:45 PM Monday–Friday; optional after-school robotics club until 3:00 PM.`,
    ],
  ];
  const stmt = db.prepare('INSERT INTO knowledge_docs (workspace_id, doc_code, niche, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  for (const d of docs) stmt.run(wsId, ...d, nowStamp(-86400000));
}

export function seedFollowupSequences(db, mkt) {
  const isPk = mkt.mode === 'pk';
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM followup_sequences WHERE workspace_id = ?').run(wsId);
  db.prepare("DELETE FROM webhook_logs WHERE workspace_id = ? AND niche = 'growth'").run(wsId);
  const rows = [
    [
      'SEQ-101',
      'cod',
      'ORD-1044',
      isPk ? 'Zainab Khan' : 'Maya Patel',
      isPk ? '+92 300 9123401' : '+44 7700 900811',
      1,
      'Active',
      JSON.stringify([
        { step: '+1h', label: 'Cart Nudge Sent', status: 'Sent', at: nowStamp(-1200000) },
      ]),
    ],
    [
      'SEQ-102',
      'clinic',
      'CLINIC-DEMO',
      isPk ? 'Hina Javed' : 'Claire Bennett',
      isPk ? '+92 312 6640912' : '+971 58 214 9087',
      0,
      'Active',
      JSON.stringify([]),
    ],
    [
      'SEQ-103',
      'realestate',
      'RE-502',
      isPk ? 'Sanaullah Khan' : 'Nadia Al-Maktoum',
      isPk ? '+92 300 8412209' : '+44 7700 900321',
      1,
      'Active',
      JSON.stringify([
        { step: '+1h', label: 'Brochure & Map Pin Sent', status: 'Sent', at: nowStamp(-2400000) },
      ]),
    ],
    [
      'SEQ-104',
      'school',
      'ADM-603',
      isPk ? 'Mr. Usman Ali' : 'Mr. David Park',
      isPk ? '+92 301 9912301' : '+971 55 412 0019',
      0,
      'Active',
      JSON.stringify([]),
    ],
  ];
  const stmt = db.prepare(
    'INSERT INTO followup_sequences (workspace_id, seq_code, niche, thread_id, recipient_name, phone, current_step, status, history_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const r of rows) stmt.run(wsId, ...r, nowStamp(-3600000), nowStamp(-1200000));
}

export function seedBroadcastCampaigns(db, mkt) {
  const isPk = mkt.mode === 'pk';
  const cur = mkt.currency;
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM broadcast_campaigns WHERE workspace_id = ?').run(wsId);
  const rows = [
    [
      'CMP-301',
      'Weekend COD Cart Recovery — Free Delivery',
      'COD Abandoned Carts',
      'cod',
      isPk
        ? 'Assalam-o-Alaikum {{name}}! Aap ke cart item par aaj FREE COD delivery unlock ho gayi hai. Code `FREECOD` use karein.'
        : 'Hi {{name}}! Unlock FREE Express COD delivery on your saved cart today only. Tap Confirm to dispatch!',
      180,
      180,
      174,
      142,
      48,
      26,
      isPk ? 96200 : 1240,
      cur,
      'Completed',
    ],
    [
      'CMP-302',
      'Bridal & HydraFacial Winter Glow Offer',
      'Salon & Clinic Leads',
      'salon',
      isPk
        ? 'Flat 20% OFF on 24K Gold Facial & HydraFacial slots this week at {{brand}}. Reply BOOK to lock your chair!'
        : 'Enjoy 20% OFF signature facials & keratin sessions this week at {{brand}}. Reply BOOK to reserve!',
      120,
      120,
      116,
      94,
      31,
      17,
      isPk ? 110500 : 1870,
      cur,
      'Completed',
    ],
  ];
  const stmt = db.prepare(
    'INSERT INTO broadcast_campaigns (workspace_id, campaign_code, title, segment, niche, template_body, target_count, sent_count, delivered_count, read_count, replied_count, converted_count, est_revenue, currency, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const r of rows) stmt.run(wsId, ...r, nowStamp(-7200000));
  logWebhook('growth', 'broadcast.funnel_synced', 'outbound', {
    campaigns: 2,
    total_delivered: 290,
    total_converted: 43,
  });
}

export function seedConnectorEvents(db, mkt) {
  const wsId = currentWorkspaceId();
  db.prepare('DELETE FROM connector_events WHERE workspace_id = ?').run(wsId);
  const stmt = db.prepare(
    'INSERT INTO connector_events (workspace_id, connector_type, event_name, target, delivery_mode, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  stmt.run(
    wsId,
    'whatsapp',
    'whatsapp.cloud.ready',
    'Meta Graph v20.0 Sandbox',
    'mock',
    'Ready (Offline Mock)',
    JSON.stringify({ verify_token: 'flowops-verify-token', endpoint: '/api/webhooks/whatsapp' }, null, 2),
    nowStamp(-1800000)
  );
  stmt.run(
    wsId,
    'courier',
    'courier.adapter.initialized',
    mkt.cod_courier,
    'mock',
    'Ready (Mock Adapter)',
    JSON.stringify({ supported: ['PostEx COD', 'TCS Express', 'Leopards Courier', 'Aramex Express'] }, null, 2),
    nowStamp(-1500000)
  );
}
