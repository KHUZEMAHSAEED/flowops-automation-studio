import { addMessage, currentWorkspaceId, getDb, getMessages, getSetting, logConnectorEvent, logWebhook, nowStamp, plain, plainAll, runWithWorkspace } from './db.js';
import { dispatchFollowupStep } from './aiEngine.js';

const NICHE_TABLES = {
  cod: { label: '1. COD Stores', table: 'cod_orders', codeCol: 'order_code', nameCol: 'customer_name', statusCol: 'status' },
  clinic: { label: '2. Clinics', table: 'clinic_threads', codeCol: 'thread_id', nameCol: 'patient_name', statusCol: 'state' },
  agency: { label: '3. Agencies', table: 'agency_leads', codeCol: 'lead_code', nameCol: 'lead_name', statusCol: 'status' },
  realestate: { label: '4. Real Estate', table: 'realestate_leads', codeCol: 'lead_code', nameCol: 'lead_name', statusCol: 'status' },
  restaurant: { label: '5. Kitchen', table: 'restaurant_orders', codeCol: 'order_code', nameCol: 'customer_name', statusCol: 'status' },
  salon: { label: '6. Salon & Spa', table: 'salon_threads', codeCol: 'thread_id', nameCol: 'client_name', statusCol: 'state' },
  school: { label: '7. School Adm.', table: 'school_inquiries', codeCol: 'inquiry_code', nameCol: 'parent_name', statusCol: 'status' },
};

function safeJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function listInboxThreads(filter = 'escalated') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const assignments = plainAll(db.prepare('SELECT * FROM thread_assignments WHERE workspace_id = ?').all(wsId));
  const assignMap = new Map(assignments.map((a) => [`${a.niche}:${a.thread_id}`, a]));
  const items = [];

  for (const [niche, meta] of Object.entries(NICHE_TABLES)) {
    const whereClause =
      filter === 'escalated'
        ? `WHERE workspace_id = ? AND (bot_paused = 1 OR LOWER(${meta.statusCol}) LIKE '%handoff%')`
        : 'WHERE workspace_id = ?';
    const rows = plainAll(
      db.prepare(`SELECT ${meta.codeCol} AS tid, ${meta.nameCol} AS customer_name, phone, ${meta.statusCol} AS status, bot_paused FROM ${meta.table} ${whereClause}`).all(wsId)
    );

    for (const row of rows) {
      const msgs = getMessages(niche, row.tid);
      const lastMsg = msgs[msgs.length - 1] || null;
      const metaRow = assignMap.get(`${niche}:${row.tid}`) || null;
      const isEscalated = Number(row.bot_paused) === 1 || String(row.status || '').toLowerCase().includes('handoff');

      items.push({
        niche,
        niche_label: meta.label,
        thread_id: row.tid,
        customer_name: row.customer_name,
        phone: row.phone,
        status: row.status,
        bot_paused: Number(row.bot_paused) === 1,
        is_escalated: isEscalated,
        assigned_agent: metaRow?.assigned_agent || 'Unassigned',
        sla_priority: metaRow?.sla_priority || (isEscalated ? 'High' : 'Normal'),
        internal_notes: safeJson(metaRow?.notes_json || '[]', []),
        last_message: lastMsg?.body || '',
        last_sender: lastMsg?.sender || '',
        last_at: lastMsg?.created_at || metaRow?.updated_at || '',
        message_count: msgs.length,
      });
    }
  }

  items.sort((a, b) => Number(b.is_escalated) - Number(a.is_escalated) || String(b.last_at).localeCompare(String(a.last_at)));
  return items;
}

export function getInboxThreadDetail(niche, threadId) {
  const meta = NICHE_TABLES[niche];
  if (!meta) return { error: 'Unsupported niche' };
  const db = getDb();
  const wsId = currentWorkspaceId();
  const row = plain(
    db
      .prepare(`SELECT ${meta.codeCol} AS tid, ${meta.nameCol} AS customer_name, phone, ${meta.statusCol} AS status, bot_paused FROM ${meta.table} WHERE workspace_id = ? AND ${meta.codeCol} = ?`)
      .get(wsId, threadId)
  );
  if (!row) return { error: 'Thread not found' };

  const assignRow = plain(db.prepare('SELECT * FROM thread_assignments WHERE workspace_id = ? AND niche = ? AND thread_id = ?').get(wsId, niche, threadId));
  return {
    niche,
    niche_label: meta.label,
    thread_id: row.tid,
    customer_name: row.customer_name,
    phone: row.phone,
    status: row.status,
    bot_paused: Number(row.bot_paused) === 1,
    assigned_agent: assignRow?.assigned_agent || 'Unassigned',
    sla_priority: assignRow?.sla_priority || 'Normal',
    internal_notes: safeJson(assignRow?.notes_json || '[]', []),
    messages: getMessages(niche, threadId),
  };
}

export function assignInboxThread({ niche, thread_id, assigned_agent, note, sla_priority }) {
  const meta = NICHE_TABLES[niche];
  if (!meta) return { error: 'Unsupported niche' };
  const db = getDb();
  const wsId = currentWorkspaceId();
  const existing = plain(db.prepare('SELECT * FROM thread_assignments WHERE workspace_id = ? AND niche = ? AND thread_id = ?').get(wsId, niche, thread_id));
  const notes = safeJson(existing?.notes_json || '[]', []);
  if (note && String(note).trim()) {
    notes.push({
      author: assigned_agent || existing?.assigned_agent || 'Supervisor',
      text: String(note).trim(),
      at: nowStamp(),
    });
  }
  const nextAgent = String(assigned_agent || existing?.assigned_agent || 'Unassigned').trim();
  const nextPriority = ['High', 'Urgent', 'Normal'].includes(sla_priority) ? sla_priority : existing?.sla_priority || 'High';

  db.prepare(
    `INSERT INTO thread_assignments (workspace_id, niche, thread_id, assigned_agent, sla_priority, notes_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspace_id, niche, thread_id) DO UPDATE SET assigned_agent = excluded.assigned_agent, sla_priority = excluded.sla_priority, notes_json = excluded.notes_json, updated_at = excluded.updated_at`
  ).run(wsId, niche, thread_id, nextAgent, nextPriority, JSON.stringify(notes), nowStamp());

  logWebhook(niche, 'inbox.thread_assigned', 'outbound', { thread_id, assigned_agent: nextAgent, sla_priority: nextPriority });
  return { ok: true, assigned_agent: nextAgent, sla_priority: nextPriority, internal_notes: notes };
}

export function replyInboxThread({ niche, thread_id, text }) {
  const meta = NICHE_TABLES[niche];
  if (!meta) return { error: 'Unsupported niche' };
  const db = getDb();
  const wsId = currentWorkspaceId();
  const exists = db.prepare(`SELECT 1 FROM ${meta.table} WHERE workspace_id = ? AND ${meta.codeCol} = ?`).get(wsId, thread_id);
  if (!exists) return { error: 'Thread not found' };

  db.prepare(`UPDATE ${meta.table} SET bot_paused = 1 WHERE workspace_id = ? AND ${meta.codeCol} = ?`).run(wsId, thread_id);
  addMessage(niche, thread_id, 'human', String(text).trim());
  logWebhook(niche, 'inbox.human_replied', 'outbound', { thread_id, message: String(text).trim() });
  logConnectorEvent('inbox', 'inbox.agent.replied', thread_id, 'local', 'Sent (Bot Paused)', { niche, thread_id });
  return { ok: true };
}

export function resolveInboxThread({ niche, thread_id }) {
  const meta = NICHE_TABLES[niche];
  if (!meta) return { error: 'Unsupported niche' };
  const db = getDb();
  const wsId = currentWorkspaceId();
  const row = plain(db.prepare(`SELECT ${meta.statusCol} AS status FROM ${meta.table} WHERE workspace_id = ? AND ${meta.codeCol} = ?`).get(wsId, thread_id));
  if (!row) return { error: 'Thread not found' };

  const currentStatus = String(row.status || '');
  if (meta.statusCol === 'status' && currentStatus.toLowerCase().includes('handoff')) {
    db.prepare(`UPDATE ${meta.table} SET bot_paused = 0, status = 'Resolved (AI Active)' WHERE workspace_id = ? AND ${meta.codeCol} = ?`).run(wsId, thread_id);
  } else {
    db.prepare(`UPDATE ${meta.table} SET bot_paused = 0 WHERE workspace_id = ? AND ${meta.codeCol} = ?`).run(wsId, thread_id);
  }

  assignInboxThread({ niche, thread_id, sla_priority: 'Normal', note: 'Issue resolved — automated assistant resumed.' });
  logWebhook(niche, 'inbox.resolved_and_resumed', 'outbound', { thread_id });
  logConnectorEvent('inbox', 'inbox.thread.resolved', thread_id, 'local', 'Resolved (AI Active)', { niche, thread_id });
  return { ok: true };
}

/* =========================================================================
   AUTOMATED BACKGROUND SCHEDULER WORKER
   ========================================================================= */

let schedulerTimer = null;

export function enqueueScheduledJob({ job_type, niche, thread_id, ref_code = '', title = '', run_at = null, delay_minutes = 0 }) {
  const db = getDb();
  const jobCode = `JOB-${Math.floor(1000 + Math.random() * 8999)}`;
  const targetAt = run_at || nowStamp(Number(delay_minutes || 0) * 60_000);
  db.prepare(
    'INSERT INTO scheduled_jobs (workspace_id, job_code, job_type, niche, thread_id, ref_code, title, run_at, status, result_json, created_at, executed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(currentWorkspaceId(), jobCode, job_type, niche, thread_id, ref_code, title || `${job_type} (${thread_id})`, targetAt, 'Pending', '{}', nowStamp(), '');
  return jobCode;
}

export function listScheduledJobs() {
  return plainAll(getDb().prepare('SELECT * FROM scheduled_jobs WHERE workspace_id = ? ORDER BY id DESC LIMIT 40').all(currentWorkspaceId()));
}

export function cancelScheduledJob(jobCode) {
  const db = getDb();
  const res = db
    .prepare("UPDATE scheduled_jobs SET status = 'Cancelled', executed_at = ? WHERE workspace_id = ? AND job_code = ? AND status = 'Pending'")
    .run(nowStamp(), currentWorkspaceId(), jobCode);
  return { ok: res.changes > 0 };
}

export function processDueJobs({ forceAll = false, allWorkspaces = false } = {}) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const nowStr = nowStamp();
  const langMode = getSetting('lang_mode', 'en');
  const pending = allWorkspaces
    ? plainAll(db.prepare("SELECT * FROM scheduled_jobs WHERE status = 'Pending' ORDER BY id ASC").all())
    : plainAll(db.prepare("SELECT * FROM scheduled_jobs WHERE workspace_id = ? AND status = 'Pending' ORDER BY id ASC").all(wsId));
  const executed = [];

  for (const job of pending) {
    const isDue = forceAll || String(job.run_at) <= nowStr;
    if (!isDue) continue;

    runWithWorkspace(job.workspace_id || 1, () => {
      const jobWs = Number(job.workspace_id || 1);
      let nextStatus = 'Completed';
      let result = { ok: true };

      if (job.job_type === 'followup_nudge') {
        const res = dispatchFollowupStep(job.ref_code);
        if (res?.error && String(res.error).includes('Replied')) {
          nextStatus = 'Skipped (Replied)';
        } else if (res?.error) {
          nextStatus = 'Completed';
        }
        result = res;
      } else if (job.job_type === 'appt_reminder_24h') {
        const table = job.niche === 'salon' ? 'salon_bookings' : 'clinic_appointments';
        const appt = plain(db.prepare(`SELECT * FROM ${table} WHERE workspace_id = ? AND booking_code = ?`).get(jobWs, job.ref_code));
        if (appt) {
          db.prepare(`UPDATE ${table} SET reminder_sent = 1 WHERE workspace_id = ? AND booking_code = ?`).run(jobWs, job.ref_code);
          const name = appt.patient_name || appt.client_name || 'Guest';
          const btnPrefix = job.niche === 'salon' ? 'salon_confirm' : 'confirm_appt';
          const reschedPrefix = job.niche === 'salon' ? 'salon_resched' : 'reschedule_appt';
          const msgText =
            langMode === 'ur-script'
              ? `خودکار 24 گھنٹے کی یاد دہانی: محترم ${name}، کل ${appt.appt_time} بجے آپ کی ${appt.service_name} اپائنٹمنٹ طے ہے۔ براہ کرم تصدیق کریں:`
              : langMode === 'ur'
                ? `24h Reminder: Assalam-o-Alaikum ${name}! Kal ${appt.appt_time} par aap ki **${appt.service_name}** appointment confirm karne ke liye button dabain:`
                : `**Automated 24h Reminder:** Hi ${name}, confirming your **${appt.service_name}** slot tomorrow at **${appt.appt_time}**. Tap below:`;
          addMessage(job.niche, job.thread_id, 'bot', msgText, [
            { id: `${btnPrefix}:${job.ref_code}`, label: 'Confirm Slot' },
            { id: `${reschedPrefix}:${job.ref_code}`, label: 'Reschedule' },
          ]);
          logWebhook(job.niche, 'scheduler.reminder_24h_sent', 'outbound', { booking_code: job.ref_code });
        }
      } else if (job.job_type === 'broadcast_send') {
        db.prepare("UPDATE broadcast_campaigns SET status = 'Completed' WHERE workspace_id = ? AND campaign_code = ?").run(jobWs, job.ref_code);
        logWebhook('growth', 'scheduler.broadcast_executed', 'outbound', { campaign_code: job.ref_code });
      }

      db.prepare('UPDATE scheduled_jobs SET status = ?, result_json = ?, executed_at = ? WHERE id = ?').run(
        nextStatus,
        JSON.stringify(result),
        nowStr,
        job.id
      );
      logConnectorEvent('scheduler', `scheduler.${job.job_type}`, job.job_code, 'worker', nextStatus, result);
      executed.push({ job_code: job.job_code, job_type: job.job_type, status: nextStatus, result });
    });
  }

  return { checked_at: nowStr, executed_count: executed.length, executed };
}

export function startSchedulerWorker(intervalMs = 15_000) {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    try {
      processDueJobs({ forceAll: false, allWorkspaces: true });
    } catch {
      // Keep worker alive on transient DB locks
    }
  }, intervalMs);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
}

export function stopSchedulerWorker() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
