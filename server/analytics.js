import { currentWorkspaceId, effectiveMarketConfig, getDb, getSetting, plainAll } from './db.js';

/**
 * Compute live KPIs and chart data across all 7 niches from SQLite tables (scoped to active workspace).
 */
export function computeAnalyticsOverview() {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mkt = effectiveMarketConfig();
  const cur = mkt.currency;

  const codOrders = plainAll(db.prepare('SELECT * FROM cod_orders WHERE workspace_id = ?').all(wsId));
  const clinicAppts = plainAll(db.prepare('SELECT * FROM clinic_appointments WHERE workspace_id = ?').all(wsId));
  const agencyLeads = plainAll(db.prepare('SELECT * FROM agency_leads WHERE workspace_id = ?').all(wsId));
  const reLeads = plainAll(db.prepare('SELECT * FROM realestate_leads WHERE workspace_id = ?').all(wsId));
  const reProps = plainAll(db.prepare('SELECT * FROM realestate_properties').all());
  const restOrders = plainAll(db.prepare('SELECT * FROM restaurant_orders WHERE workspace_id = ?').all(wsId));
  const salonBookings = plainAll(db.prepare('SELECT * FROM salon_bookings WHERE workspace_id = ?').all(wsId));
  const schoolInqs = plainAll(db.prepare('SELECT * FROM school_inquiries WHERE workspace_id = ?').all(wsId));
  const broadcasts = plainAll(db.prepare('SELECT * FROM broadcast_campaigns WHERE workspace_id = ?').all(wsId));
  const followups = plainAll(db.prepare('SELECT * FROM followup_sequences WHERE workspace_id = ?').all(wsId));
  const logs = plainAll(db.prepare('SELECT direction, niche, event_type FROM webhook_logs WHERE workspace_id = ?').all(wsId));
  const connectorEvents = plainAll(db.prepare('SELECT connector_type, status FROM connector_events WHERE workspace_id = ?').all(wsId));

  // 1. Average Speed-to-Lead
  const speedRows = agencyLeads.map((l) => Number(l.response_seconds || 0)).filter((n) => n > 0);
  const avgResponseSec = speedRows.length > 0 ? +(speedRows.reduce((a, b) => a + b, 0) / speedRows.length).toFixed(1) : 5.2;

  // 2. COD RTO Saved & Cart Recovery
  let codConfirmed = 0;
  let rtoSavedAmount = 0;
  let rtoOrdersPrevented = 0;
  let codRecoveredRevenue = 0;
  let codRevenue = 0;
  for (const o of codOrders) {
    if (['COD-Confirmed', 'Dispatched'].includes(o.status)) {
      codConfirmed++;
      codRevenue += Number(o.amount || 0);
    }
    if (Number(o.rto_saved || 0) > 0) {
      rtoSavedAmount += Number(o.rto_saved);
      rtoOrdersPrevented++;
    }
    if (o.tracking_code === 'CART-DROP' && o.status === 'COD-Confirmed') {
      codRecoveredRevenue += Number(o.amount || 0);
    }
  }

  // 3. Clinics & Salon No-Shows Reduced (confirmed / reminder_sent / booked)
  let clinicBookedRev = 0;
  let noShowsReduced = 0;
  let noShowSavedAmount = 0;
  for (const a of clinicAppts) {
    if (['Booked', 'Confirmed (Reminder)'].includes(a.status)) {
      clinicBookedRev += Number(a.fee || 0);
    }
    if (a.status === 'Confirmed (Reminder)' || Number(a.reminder_sent || 0) === 1) {
      noShowsReduced++;
      noShowSavedAmount += Number(a.fee || 0);
    }
  }
  let salonBookedRev = 0;
  for (const b of salonBookings) {
    if (['Booked', 'Confirmed (Reminder)'].includes(b.status)) {
      salonBookedRev += Number(b.amount || 0);
    }
    if (b.status === 'Confirmed (Reminder)' || Number(b.reminder_sent || 0) === 1) {
      noShowsReduced++;
      noShowSavedAmount += Number(b.amount || 0);
    }
  }

  // 4. Restaurant Direct Revenue
  let restRevenue = 0;
  for (const r of restOrders) {
    if (!String(r.status || '').includes('Cancelled') && Number(r.amount || 0) > 0) {
      restRevenue += Number(r.amount || 0);
    }
  }

  // 5. Real Estate & School Pipeline
  const propPriceMap = new Map(reProps.map((p) => [p.prop_code, mkt.mode === 'pk' ? p.price_pk : p.price_intl]));
  let reHot = 0;
  let rePipelineVal = 0;
  for (const l of reLeads) {
    if (l.tier === 'Hot') {
      reHot++;
      rePipelineVal += Number(propPriceMap.get(l.property_code) || 0);
    }
  }

  let schoolTours = 0;
  for (const s of schoolInqs) {
    if (s.status === 'Tour Booked') schoolTours++;
  }

  const agencyHot = agencyLeads.filter((l) => l.tier === 'Hot').length;
  const broadcastRevenue = broadcasts.reduce((sum, c) => sum + Number(c.est_revenue || 0), 0);
  const recoveredRevenue = codRecoveredRevenue + restRevenue + clinicBookedRev + salonBookedRev + broadcastRevenue;

  const totalConversations =
    codOrders.length + clinicAppts.length + agencyLeads.length + reLeads.length + restOrders.length + salonBookings.length + schoolInqs.length;
  const totalConversions = codConfirmed + clinicAppts.filter((a) => a.status !== 'Inquiry Only').length + agencyHot + reHot + restOrders.length + salonBookings.length + schoolTours;
  const conversionPct = totalConversations > 0 ? Math.min(100, Math.round((totalConversions / totalConversations) * 100)) : 0;

  const nicheBreakdown = [
    { key: 'cod', label: '1. COD Stores', volume: codOrders.length, conversions: codConfirmed, revenue: codRevenue + rtoSavedAmount, metric: `${rtoOrdersPrevented} RTO Prevented` },
    { key: 'clinic', label: '2. Clinics', volume: clinicAppts.length, conversions: clinicAppts.filter((a) => a.status !== 'Inquiry Only').length, revenue: clinicBookedRev, metric: `${clinicAppts.filter((a) => a.status === 'Confirmed (Reminder)').length} Reminders Confirmed` },
    { key: 'agency', label: '3. Agencies', volume: agencyLeads.length, conversions: agencyHot, revenue: agencyHot * (mkt.mode === 'pk' ? 85000 : 1200), metric: `${avgResponseSec}s Avg Speed` },
    { key: 'realestate', label: '4. Real Estate', volume: reLeads.length, conversions: reHot, revenue: Math.round(rePipelineVal * 0.02), metric: `${reHot} Hot Buyers (2% Comm)` },
    { key: 'restaurant', label: '5. Kitchen', volume: restOrders.length, conversions: restOrders.length, revenue: restRevenue, metric: `Zero App Commission` },
    { key: 'salon', label: '6. Salon & Spa', volume: salonBookings.length, conversions: salonBookings.length, revenue: salonBookedRev, metric: `Chair Fill Rate High` },
    { key: 'school', label: '7. School Adm.', volume: schoolInqs.length, conversions: schoolTours, revenue: schoolTours * (mkt.mode === 'pk' ? 45000 : 1100), metric: `${schoolTours} Tours Booked` },
  ];

  const bcSent = broadcasts.reduce((s, c) => s + Number(c.sent_count || 0), 0);
  const bcDelivered = broadcasts.reduce((s, c) => s + Number(c.delivered_count || 0), 0);
  const bcRead = broadcasts.reduce((s, c) => s + Number(c.read_count || 0), 0);
  const bcReplied = broadcasts.reduce((s, c) => s + Number(c.replied_count || 0), 0);
  const bcConverted = broadcasts.reduce((s, c) => s + Number(c.converted_count || 0), 0);

  const funnel = [
    { label: 'Total Leads & Orders Touched', count: totalConversations + bcSent },
    { label: 'WhatsApp Delivered', count: totalConversations + bcDelivered },
    { label: 'Engaged / Read', count: totalConversations + bcRead },
    { label: 'Qualified / Confirmed / Replied', count: totalConversions + bcReplied },
    { label: 'Completed / Converted', count: totalConversions + bcConverted },
  ];

  return {
    currency: cur,
    market_mode: mkt.mode,
    lang_mode: getSetting('lang_mode', 'en'),
    kpis: {
      avg_response_seconds: avgResponseSec,
      conversion_rate_pct: conversionPct,
      rto_saved_amount: rtoSavedAmount,
      rto_orders_prevented: rtoOrdersPrevented,
      no_shows_reduced: noShowsReduced,
      no_show_saved_amount: noShowSavedAmount,
      recovered_revenue: recoveredRevenue,
      active_followups: followups.filter((f) => f.status === 'Active').length,
      total_conversations: totalConversations,
      webhook_events_count: logs.length + connectorEvents.length,
    },
    niche_breakdown: nicheBreakdown,
    funnel,
    activity_counts: {
      inbound_webhooks: logs.filter((l) => l.direction === 'inbound').length,
      outbound_messages: logs.filter((l) => l.direction === 'outbound').length,
      connector_events: connectorEvents.length,
    },
  };
}

/**
 * Compute per-workspace SaaS usage metering & monthly retainer ROI report.
 */
export function computeBillingUsage() {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mkt = effectiveMarketConfig();
  const overview = computeAnalyticsOverview();

  const botMessages = db.prepare("SELECT COUNT(*) AS c FROM messages WHERE workspace_id = ? AND sender = 'bot'").get(wsId).c;
  const totalMessages = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE workspace_id = ?').get(wsId).c;
  const inboundWebhooks = db.prepare("SELECT COUNT(*) AS c FROM webhook_logs WHERE workspace_id = ? AND direction = 'inbound'").get(wsId).c;
  const kbHits = db.prepare("SELECT COUNT(*) AS c FROM webhook_logs WHERE workspace_id = ? AND event_type LIKE 'kb.%'").get(wsId).c;
  const googleSyncs = db.prepare('SELECT COUNT(*) AS c FROM google_sync_events WHERE workspace_id = ?').get(wsId).c;
  const paymentLinks = db.prepare('SELECT COUNT(*) AS c FROM payment_links WHERE workspace_id = ?').get(wsId).c;
  const scheduledJobs = db.prepare('SELECT COUNT(*) AS c FROM scheduled_jobs WHERE workspace_id = ?').get(wsId).c;

  const hoursSaved = Math.round(((botMessages * 4 + inboundWebhooks * 3 + googleSyncs * 2) / 60) * 10) / 10;
  const monthlyRetainer = mkt.mode === 'pk' ? 75000 : 1200;
  const totalRoiValue =
    Number(overview.kpis.rto_saved_amount || 0) +
    Number(overview.kpis.recovered_revenue || 0) +
    Number(overview.kpis.no_show_saved_amount || 0);
  const roiMultiple = monthlyRetainer > 0 ? +(totalRoiValue / monthlyRetainer).toFixed(1) : 0;
  const quotaLimit = 10000;

  return {
    workspace_id: wsId,
    currency: mkt.currency,
    market_mode: mkt.mode,
    plan_name: 'FlowOps Agency Pro',
    quota_limit: quotaLimit,
    quota_used_pct: Math.min(100, +((botMessages / quotaLimit) * 100).toFixed(2)),
    bot_messages_sent: botMessages,
    total_messages: totalMessages,
    inbound_webhooks: inboundWebhooks,
    kb_hits: kbHits,
    google_syncs: googleSyncs,
    payment_links_created: paymentLinks,
    scheduled_jobs: scheduledJobs,
    hours_saved: hoursSaved,
    monthly_retainer: monthlyRetainer,
    total_roi_value: totalRoiValue,
    roi_multiple: roiMultiple,
  };
}

/**
 * Generate full n8n-importable v1 JSON blueprints wired directly to real FlowOps REST/Webhook URLs.
 */
export function buildImportableBlueprints(baseUrl = 'http://127.0.0.1:3001') {
  const cleanBase = String(baseUrl || 'http://127.0.0.1:3001').replace(/\/+$/, '');

  function wrapWorkflow(id, title, summary, nodes, connections) {
    return {
      id,
      title,
      summary,
      workflow: {
        name: title,
        nodes,
        connections,
        active: false,
        settings: { executionOrder: 'v1' },
        versionId: 'flowops-v3.0',
        meta: {
          templateCredsSetupCompleted: false,
          instanceId: 'flowops-automation-studio',
        },
        tags: [{ name: 'FlowOps' }, { name: id }],
      },
    };
  }

  return [
    wrapWorkflow(
      'cod',
      '1. COD Order Confirmation & Courier Recovery (FlowOps)',
      'Shopify/WooCommerce Webhook -> FlowOps Ingest -> WhatsApp Confirm -> Courier Adapter Track -> CSV Sync',
      [
        {
          id: 'n1',
          name: 'Shopify Order Created Webhook',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'shopify-order', httpMethod: 'POST', responseMode: 'onReceived' },
        },
        {
          id: 'n2',
          name: 'Ingest Into FlowOps COD Engine',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [460, 260],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/webhooks/shopify-order`,
            sendBody: true,
            specifyBody: 'json',
            jsonBody: '={{ $json }}',
          },
        },
        {
          id: 'n3',
          name: 'Check Live Courier Tracking',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [700, 260],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/couriers/track`,
            sendBody: true,
            jsonBody: '={{ { "courier": "PostEx COD", "order_code": $json.order_code } }}',
          },
        },
        {
          id: 'n4',
          name: 'Export Daily Confirmed CSV',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [940, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=cod_orders` },
        },
      ],
      {
        'Shopify Order Created Webhook': { main: [[{ node: 'Ingest Into FlowOps COD Engine', type: 'main', index: 0 }]] },
        'Ingest Into FlowOps COD Engine': { main: [[{ node: 'Check Live Courier Tracking', type: 'main', index: 0 }]] },
        'Check Live Courier Tracking': { main: [[{ node: 'Export Daily Confirmed CSV', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'clinic',
      '2. Clinic 24/7 Receptionist & Safety Guardrail (FlowOps)',
      'WhatsApp Inbound -> FlowOps Clinic Engine -> Guardrail Escalation Alert -> Daily Appointments CSV',
      [
        {
          id: 'n1',
          name: 'Meta WhatsApp Inbound Webhook',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'whatsapp', httpMethod: 'POST' },
        },
        {
          id: 'n2',
          name: 'Route To FlowOps Clinic Engine',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [460, 260],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/webhooks/whatsapp?niche=clinic`,
            sendBody: true,
            jsonBody: '={{ $json }}',
          },
        },
        {
          id: 'n3',
          name: 'If Guardrail Handoff Triggered',
          type: 'n8n-nodes-base.if',
          typeVersion: 2,
          position: [700, 260],
          parameters: { conditions: { string: [{ value1: '={{ $json.engine_status }}', value2: 'guardrail_handoff' }] } },
        },
        {
          id: 'n4',
          name: 'Dispatch Slack/Discord/TG Reception Alert',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [940, 220],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/connectors/test-alert`,
            sendBody: true,
            jsonBody: '={{ { "event_type": "medical_guardrail", "niche": "clinic", "title": "Doctor Escalation Required", "message": $json.reply } }}',
          },
        },
      ],
      {
        'Meta WhatsApp Inbound Webhook': { main: [[{ node: 'Route To FlowOps Clinic Engine', type: 'main', index: 0 }]] },
        'Route To FlowOps Clinic Engine': { main: [[{ node: 'If Guardrail Handoff Triggered', type: 'main', index: 0 }]] },
        'If Guardrail Handoff Triggered': { main: [[{ node: 'Dispatch Slack/Discord/TG Reception Alert', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'agency',
      '3. Agency Speed-to-Lead & Hot Alert Router (FlowOps)',
      'Meta Lead Ads -> FlowOps Lead Webhook -> WhatsApp Outbound <10s -> CRM CSV Export',
      [
        {
          id: 'n1',
          name: 'Meta Instant Form Trigger',
          type: 'n8n-nodes-base.facebookLeadAdsTrigger',
          typeVersion: 1,
          position: [220, 260],
          parameters: { event: 'leadgen' },
        },
        {
          id: 'n2',
          name: 'Ingest Meta Lead (<10s Bot Reply)',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [480, 260],
          parameters: { method: 'POST', url: `${cleanBase}/api/webhooks/meta-lead`, sendBody: true, jsonBody: '={{ $json }}' },
        },
        {
          id: 'n3',
          name: 'Export Qualified Agency Leads',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [740, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=agency_leads` },
        },
      ],
      {
        'Meta Instant Form Trigger': { main: [[{ node: 'Ingest Meta Lead (<10s Bot Reply)', type: 'main', index: 0 }]] },
        'Ingest Meta Lead (<10s Bot Reply)': { main: [[{ node: 'Export Qualified Agency Leads', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'realestate',
      '4. Real Estate Lead Qualifier & Site Viewing Sync (FlowOps)',
      'Portal / Meta Lead -> Property Match & Viewing -> Hot Closer Alert -> Real Estate CSV',
      [
        {
          id: 'n1',
          name: 'Real Estate Portal / Meta Lead Hook',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'meta-lead-realestate', httpMethod: 'POST' },
        },
        {
          id: 'n2',
          name: 'Qualify & Match Property Inventory',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [480, 260],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/webhooks/meta-lead`,
            sendBody: true,
            jsonBody: '={{ Object.assign({}, $json, { target_niche: "realestate" }) }}',
          },
        },
        {
          id: 'n3',
          name: 'Sync Hot Leads Sheet CSV',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [740, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=realestate_leads` },
        },
      ],
      {
        'Real Estate Portal / Meta Lead Hook': { main: [[{ node: 'Qualify & Match Property Inventory', type: 'main', index: 0 }]] },
        'Qualify & Match Property Inventory': { main: [[{ node: 'Sync Hot Leads Sheet CSV', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'restaurant',
      '5. Restaurant Direct Ordering & Kitchen Status Flow (FlowOps)',
      'WhatsApp Menu Webhook -> FlowOps Kitchen Bot -> Advance Preparing/Dispatch -> Direct Orders CSV',
      [
        {
          id: 'n1',
          name: 'WhatsApp Food Order Webhook',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'wa-kitchen-order', httpMethod: 'POST' },
        },
        {
          id: 'n2',
          name: 'Process Order In Kitchen Engine',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [480, 260],
          parameters: { method: 'POST', url: `${cleanBase}/api/webhooks/whatsapp?niche=restaurant`, sendBody: true, jsonBody: '={{ $json }}' },
        },
        {
          id: 'n3',
          name: 'Export Daily Kitchen Orders',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [740, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=restaurant_orders` },
        },
      ],
      {
        'WhatsApp Food Order Webhook': { main: [[{ node: 'Process Order In Kitchen Engine', type: 'main', index: 0 }]] },
        'Process Order In Kitchen Engine': { main: [[{ node: 'Export Daily Kitchen Orders', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'salon',
      '6. Salon & Spa Booking + 24h Reminder Cron (FlowOps)',
      'Instagram/WhatsApp Booking -> Chair Slot Lock -> 24h Reminder Dispatch -> Salon Bookings CSV',
      [
        {
          id: 'n1',
          name: 'WhatsApp Salon Inquiry',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'wa-salon-inbound', httpMethod: 'POST' },
        },
        {
          id: 'n2',
          name: 'Route To Salon Booking Bot',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [480, 260],
          parameters: { method: 'POST', url: `${cleanBase}/api/webhooks/whatsapp?niche=salon`, sendBody: true, jsonBody: '={{ $json }}' },
        },
        {
          id: 'n3',
          name: 'Sync Stylist Schedule CSV',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [740, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=salon_bookings` },
        },
      ],
      {
        'WhatsApp Salon Inquiry': { main: [[{ node: 'Route To Salon Booking Bot', type: 'main', index: 0 }]] },
        'Route To Salon Booking Bot': { main: [[{ node: 'Sync Stylist Schedule CSV', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'school',
      '7. School Admissions Inquiry & Campus Tour Bot (FlowOps)',
      'Parent WhatsApp -> Tuition/Transport Qualifier -> Tour Booking -> Admissions CSV',
      [
        {
          id: 'n1',
          name: 'Parent Admissions Message',
          type: 'n8n-nodes-base.webhook',
          typeVersion: 2,
          position: [220, 260],
          parameters: { path: 'wa-school-admissions', httpMethod: 'POST' },
        },
        {
          id: 'n2',
          name: 'Qualify Grade & Tour Slot',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [480, 260],
          parameters: { method: 'POST', url: `${cleanBase}/api/webhooks/whatsapp?niche=school`, sendBody: true, jsonBody: '={{ $json }}' },
        },
        {
          id: 'n3',
          name: 'Export Admissions Pipeline',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [740, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/export/csv?dataset=school_inquiries` },
        },
      ],
      {
        'Parent Admissions Message': { main: [[{ node: 'Qualify Grade & Tour Slot', type: 'main', index: 0 }]] },
        'Qualify Grade & Tour Slot': { main: [[{ node: 'Export Admissions Pipeline', type: 'main', index: 0 }]] },
      }
    ),
    wrapWorkflow(
      'growth',
      '8. Automated +1h/+24h/+3d Follow-Up & Broadcast Scheduler (FlowOps)',
      'Hourly Cron -> Fetch Active Follow-Ups -> Dispatch WhatsApp Nudge -> Outbound Cloud API Sender',
      [
        {
          id: 'n1',
          name: 'Hourly Follow-Up Cron',
          type: 'n8n-nodes-base.scheduleTrigger',
          typeVersion: 1,
          position: [220, 260],
          parameters: { rule: { interval: [{ field: 'hours', hoursInterval: 1 }] } },
        },
        {
          id: 'n2',
          name: 'Read Enrolled Sequences',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [460, 260],
          parameters: { method: 'GET', url: `${cleanBase}/api/followups/state` },
        },
        {
          id: 'n3',
          name: 'Dispatch Outbound WhatsApp Nudge',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4,
          position: [720, 260],
          parameters: {
            method: 'POST',
            url: `${cleanBase}/api/connectors/send-whatsapp`,
            sendBody: true,
            jsonBody: '={{ { "to": $json.phone, "body": $json.next_message, "niche": $json.niche } }}',
          },
        },
      ],
      {
        'Hourly Follow-Up Cron': { main: [[{ node: 'Read Enrolled Sequences', type: 'main', index: 0 }]] },
        'Read Enrolled Sequences': { main: [[{ node: 'Dispatch Outbound WhatsApp Nudge', type: 'main', index: 0 }]] },
      }
    ),
  ];
}
