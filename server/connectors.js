import crypto from 'node:crypto';
import { currentWorkspaceId, getAllSettings, getDb, getSecretSetting, logConnectorEvent, logWebhook, plainAll } from './db.js';

/**
 * Verify Meta X-Hub-Signature-256 HMAC header when app secret is configured.
 */
export function verifyMetaSignature(rawBody, signatureHeader, appSecret) {
  const secret = String(appSecret || '').trim();
  if (!secret) return { checked: false, valid: true };
  if (!signatureHeader || !rawBody) return { checked: true, valid: false };

  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(String(signatureHeader));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return { checked: true, valid: false };
  return { checked: true, valid: crypto.timingSafeEqual(sigBuf, expBuf) };
}

/**
 * Send outbound WhatsApp Cloud API message (Live Graph API when configured, offline mock otherwise).
 */
export async function sendWhatsAppOutbound({ to, body, buttons = [], niche = 'cod', threadId = '' }) {
  const settings = getAllSettings();
  const mode = settings.wa_mode === 'live' ? 'live' : 'mock';
  const phoneId = String(settings.wa_phone_number_id || '').trim();
  const token = String(getSecretSetting('wa_access_token', '') || process.env.WHATSAPP_ACCESS_TOKEN || '').trim();

  const cleanTo = String(to || '').replace(/[^\d+]/g, '') || '+923000000000';
  const payload =
    buttons.length > 0
      ? {
          messaging_product: 'whatsapp',
          to: cleanTo,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: body.slice(0, 1024) },
            action: {
              buttons: buttons.slice(0, 3).map((b) => ({
                type: 'reply',
                reply: { id: String(b.id).slice(0, 256), title: String(b.label).slice(0, 20) },
              })),
            },
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: cleanTo,
          type: 'text',
          text: { body },
        };

  let status = 'Delivered (Offline Mock)';
  let responseMeta = { mode: 'mock', thread_id: threadId, niche };

  if (mode === 'live' && phoneId && token) {
    try {
      const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json().catch(() => ({}));
      status = res.ok ? 'Delivered (Meta Cloud API)' : `Error (${res.status})`;
      responseMeta = { mode: 'live', http_status: res.status, meta_response: json };
    } catch (err) {
      status = `Fallback Mock (${err.message})`;
    }
  }

  logConnectorEvent('whatsapp', 'whatsapp.outbound.message', cleanTo, mode, status, { payload, response: responseMeta });
  return { ok: true, deliveryMode: mode, status, payload };
}

/**
 * Forward Hot Leads, Human Handoffs, and Medical Guardrail alerts to Slack, Discord, Telegram, or Mock Log.
 */
export async function dispatchAlert({ event_type, niche, title, message, metadata = {} }) {
  const settings = getAllSettings();
  const provider = settings.alert_provider || 'mock';
  const webhookUrl = String(settings.alert_webhook_url || '').trim();
  const tgToken = String(getSecretSetting('telegram_bot_token', '') || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChat = String(settings.telegram_chat_id || '').trim();

  const textSummary = `[${event_type.toUpperCase()} | ${niche}] ${title}\n${message}`;
  let deliveryMode = 'mock';
  let status = 'Delivered (Offline Mock)';

  if (provider === 'slack' && webhookUrl) {
    deliveryMode = 'live';
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `*${title}*\n${message}\n\`${JSON.stringify(metadata)}\`` }),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? 'Delivered (Slack)' : `Slack Error (${res.status})`;
    } catch (err) {
      status = `Slack Failed (${err.message})`;
    }
  } else if (provider === 'discord' && webhookUrl) {
    deliveryMode = 'live';
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `**${title}**`,
          embeds: [{ title: event_type, description: message, color: 10181046 }],
        }),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? 'Delivered (Discord)' : `Discord Error (${res.status})`;
    } catch (err) {
      status = `Discord Failed (${err.message})`;
    }
  } else if (provider === 'telegram' && tgToken && tgChat) {
    deliveryMode = 'live';
    try {
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChat, text: textSummary }),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? 'Delivered (Telegram)' : `Telegram Error (${res.status})`;
    } catch (err) {
      status = `Telegram Failed (${err.message})`;
    }
  }

  const payload = { event_type, niche, title, message, metadata };
  logConnectorEvent('alert', event_type, provider, deliveryMode, status, payload);
  logWebhook(niche, `alert.${event_type}`, 'outbound', { provider, status, title, ...metadata });
  return { ok: true, provider, deliveryMode, status };
}

const EXPORT_QUERIES = {
  cod_orders: 'SELECT order_code, customer_name, phone, city, address, product_name, qty, amount, currency, courier, tracking_code, status, rto_saved, created_at FROM cod_orders WHERE workspace_id = ? ORDER BY id DESC',
  clinic_appointments: 'SELECT booking_code, patient_name, phone, service_name, doctor, appt_date, appt_time, fee, currency, status, reminder_sent, source, created_at FROM clinic_appointments WHERE workspace_id = ? ORDER BY id DESC',
  agency_leads: 'SELECT l.lead_code, c.name AS client_name, l.lead_name, l.phone, l.source, l.need_answer, l.budget_answer, l.timeline_answer, l.score, l.tier, l.status, l.response_seconds, l.created_at FROM agency_leads l JOIN agency_clients c ON c.id = l.client_id WHERE l.workspace_id = ? ORDER BY l.id DESC',
  realestate_leads: 'SELECT lead_code, lead_name, phone, source, property_code, intent_answer, location_answer, budget_answer, viewing_date, viewing_time, score, tier, status, created_at FROM realestate_leads WHERE workspace_id = ? ORDER BY id DESC',
  restaurant_orders: 'SELECT order_code, customer_name, phone, order_type, items_summary, address, amount, currency, payment_method, prep_eta, status, created_at FROM restaurant_orders WHERE workspace_id = ? ORDER BY id DESC',
  salon_bookings: 'SELECT booking_code, client_name, phone, service_name, stylist, appt_date, appt_time, amount, currency, status, reminder_sent, source, created_at FROM salon_bookings WHERE workspace_id = ? ORDER BY id DESC',
  school_inquiries: 'SELECT inquiry_code, parent_name, student_name, phone, source, grade_level, preferred_campus, transport_needed, tour_date, tour_time, score, tier, status, created_at FROM school_inquiries WHERE workspace_id = ? ORDER BY id DESC',
};

export function getExportableDatasets() {
  return Object.keys(EXPORT_QUERIES);
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportDatasetCsv(dataset) {
  const sql = EXPORT_QUERIES[dataset];
  if (!sql) return null;
  const rows = plainAll(getDb().prepare(sql).all(currentWorkspaceId()));
  if (rows.length === 0) {
    return '';
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(',')),
  ];
  return lines.join('\r\n');
}
