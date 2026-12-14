import {
  currentWorkspaceId,
  getAllSettings,
  getDb,
  getSecretSetting,
  logConnectorEvent,
  logWebhook,
  nowStamp,
  plainAll,
} from './db.js';

export function listGoogleSyncEvents(limit = 20) {
  return plainAll(
    getDb()
      .prepare('SELECT * FROM google_sync_events WHERE workspace_id = ? ORDER BY id DESC LIMIT ?')
      .all(currentWorkspaceId(), limit)
  );
}

export async function syncRowToGoogleSheet({ niche = 'cod', record_type = 'order', row = {} }) {
  const settings = getAllSettings();
  const mode = settings.google_sync_mode === 'live' ? 'live' : 'mock';
  const webhookUrl = String(settings.google_sheets_webhook_url || '').trim();
  const wsId = currentWorkspaceId();

  let deliveryMode = 'mock';
  let status = 'Synced to Google Sheet (Mock)';

  const payload = {
    workspace_id: wsId,
    service: 'google_sheets',
    niche,
    record_type,
    row,
    synced_at: nowStamp(),
  };

  if (mode === 'live' && webhookUrl) {
    deliveryMode = 'live';
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? 'Synced to Google Sheet (Live)' : `Sheets Webhook Error (${res.status})`;
    } catch (err) {
      status = `Sheets Fallback (${err.message})`;
    }
  }

  getDb()
    .prepare(
      'INSERT INTO google_sync_events (workspace_id, service, action, summary, delivery_mode, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(wsId, 'sheets', `${record_type}.append_row`, `${niche}: ${row.order_code || row.lead_code || row.booking_code || 'Record'}`, deliveryMode, status, JSON.stringify(payload, null, 2), nowStamp());

  logConnectorEvent('google_sheets', `sheets.append.${record_type}`, webhookUrl || 'mock://sheets', deliveryMode, status, payload);
  logWebhook(niche, `google_sheets.row_synced`, 'outbound', { delivery_mode: deliveryMode, status, record_type });
  return { ok: true, deliveryMode, status, payload };
}

export async function createGoogleCalendarEvent({ niche = 'clinic', title, date, time, customer_name, duration_mins = 30 }) {
  const settings = getAllSettings();
  const mode = settings.google_sync_mode === 'live' ? 'live' : 'mock';
  const calId = String(settings.google_calendar_id || 'primary').trim();
  const oauthToken = String(getSecretSetting('google_oauth_token', '') || '').trim();
  const wsId = currentWorkspaceId();

  let deliveryMode = 'mock';
  let status = 'Calendar Event Created (Mock)';
  const eventBody = {
    summary: title,
    description: `Booked via FlowOps AI WhatsApp Assistant for ${customer_name}`,
    start: { dateTime: `${date}T09:00:00Z`, timeZone: 'Asia/Karachi' },
    end: { dateTime: `${date}T09:${String(duration_mins).padStart(2, '0')}:00Z`, timeZone: 'Asia/Karachi' },
    slot_label: `${date} ${time}`,
  };

  if (mode === 'live' && oauthToken) {
    deliveryMode = 'live';
    try {
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${oauthToken}`,
        },
        body: JSON.stringify(eventBody),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? 'Calendar Event Created (Live)' : `Calendar API Error (${res.status})`;
    } catch (err) {
      status = `Calendar Fallback (${err.message})`;
    }
  }

  getDb()
    .prepare(
      'INSERT INTO google_sync_events (workspace_id, service, action, summary, delivery_mode, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(wsId, 'calendar', 'events.insert', `${title} (${date} ${time})`, deliveryMode, status, JSON.stringify(eventBody, null, 2), nowStamp());

  logConnectorEvent('google_calendar', 'calendar.event.created', calId, deliveryMode, status, eventBody);
  logWebhook(niche, 'google_calendar.event_created', 'outbound', { calendar_id: calId, title, date, time, delivery_mode: deliveryMode });
  return { ok: true, deliveryMode, status, event: eventBody };
}
