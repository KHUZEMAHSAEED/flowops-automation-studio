import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createApp } from './index.js';
import { getDb, getSecretSetting, seedDemoData, setSetting } from './db.js';

const server = http.createServer(createApp());
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

async function req(method, path, body = null, extraHeaders = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  assert.equal(res.status, 200, `Unexpected status ${res.status} on ${method} ${path}: ${JSON.stringify(data)}`);
  assert.equal(data.ok, true);
  return data;
}

try {
  // 0. Ensure clean PK seed across all default workspaces
  setSetting('market_mode', 'pk');
  setSetting('lang_mode', 'en');
  seedDemoData(getDb(), false, true, true);

  const hub = await req('GET', '/api/hub');
  assert.equal(hub.market.mode, 'pk');
  assert.equal(hub.settings.lang_mode, 'en');
  assert.equal(hub.counts.cod_orders, 4);

  // 0b. Prospect Rebrander + Roman Urdu toggle + rich cards
  await req('POST', '/api/prospect', {
    cod_store_name: 'Khaas Studio PK',
    cod_courier: 'TCS Express',
    product_name: 'Khaas Bridal Shawl',
    product_price: 8900,
    clinic_name: 'SmileCraft Dental Gulberg',
    clinic_address: 'MM Alam Road, Gulberg III, Lahore',
    clinic_hours: '10 AM – 10 PM',
    service_name: 'Clear Aligners Consult',
    service_price: 4500,
    re_agency_name: 'Apex Homes Lahore',
    re_city: 'Lahore',
    re_property_title: 'DHA Phase 8 Corner 1-Kanal Villa',
    re_property_price: 92000000,
    rest_name: 'Spice Route Kitchen Lahore',
    salon_name: 'GlamAura Studio DHA',
    school_name: 'Oakridge Grammar Lahore',
  });
  const langRes = await req('POST', '/api/lang/toggle');
  assert.equal(langRes.lang_mode, 'ur');

  // 1. COD order + confirm (returns tracking card & Roman Urdu) + FAQ
  const newOrder = await req('POST', '/api/cod/orders', { product_id: 1, customer_name: 'Ali', city: 'Lahore' });
  await req('POST', '/api/cod/messages', {
    thread_id: newOrder.order_code,
    text: 'Confirm Order',
    button_id: `confirm_order:${newOrder.order_code}`,
  });
  await req('POST', '/api/cod/messages', { thread_id: newOrder.order_code, text: 'Shawl ki price kya hai?' });
  const codState = await req('GET', `/api/cod/state?thread_id=${newOrder.order_code}`);
  assert.equal(codState.market.cod_store_name, 'Khaas Studio PK');
  const ordRow = codState.orders.find((o) => o.order_code === newOrder.order_code);
  assert.equal(ordRow.status, 'COD-Confirmed');
  assert.ok(codState.messages.some((m) => m.meta?.card?.type === 'tracking'));
  assert.ok(codState.messages.some((m) => m.body.includes('8,900')));

  // 2. Clinic location card + slot booking (appointment card) + conflict check + medical guardrail
  await req('POST', '/api/clinic/messages', { thread_id: 'CLINIC-DEMO', text: 'Location', button_id: 'clinic_location' });
  const clinicBefore = await req('GET', '/api/clinic/state?thread_id=CLINIC-DEMO');
  assert.equal(clinicBefore.market.clinic_name, 'SmileCraft Dental Gulberg');
  assert.ok(clinicBefore.messages.some((m) => m.meta?.card?.type === 'location'));

  const openCountBefore = clinicBefore.open_slots.length;
  const pickSlot = clinicBefore.open_slots[0];
  await req('POST', '/api/clinic/messages', { thread_id: 'CLINIC-DEMO', text: 'Book', button_id: 'select_service:1' });
  await req('POST', '/api/clinic/messages', {
    thread_id: 'CLINIC-DEMO',
    text: `Tomorrow ${pickSlot}`,
    button_id: `select_slot:${clinicBefore.tomorrow}|${pickSlot}`,
  });
  const clinicAfter = await req('GET', '/api/clinic/state?thread_id=CLINIC-DEMO');
  assert.equal(clinicAfter.open_slots.length, openCountBefore - 1);
  assert.ok(!clinicAfter.open_slots.includes(pickSlot));
  assert.ok(clinicAfter.messages.some((m) => m.meta?.card?.type === 'appointment'));

  const guard = await req('POST', '/api/clinic/messages', {
    thread_id: 'CLINIC-DEMO',
    text: 'Daant mein shadeed dard hai',
  });
  assert.equal(guard.result.status, 'guardrail_handoff');

  // 3. Agency lead creation + 3-step Hot scoring (lead_score card) + client onboarding
  const leadRes = await req('POST', '/api/agency/leads', { client_id: 1, lead_name: 'Sara', source: 'Meta Lead Ad' });
  await req('POST', '/api/agency/messages', { thread_id: leadRes.lead_code, text: 'Clear Aligners' });
  await req('POST', '/api/agency/messages', { thread_id: leadRes.lead_code, text: 'PKR 100k+ (Ready)', button_id: 'budget:high' });
  await req('POST', '/api/agency/messages', { thread_id: leadRes.lead_code, text: 'This Week', button_id: 'timeline:urgent' });
  const agState = await req('GET', `/api/agency/state?thread_id=${leadRes.lead_code}`);
  const scored = agState.leads.find((l) => l.lead_code === leadRes.lead_code);
  assert.equal(scored.tier, 'Hot');
  assert.equal(scored.status, 'Routed to Client');
  assert.ok(scored.score >= 78);
  assert.ok(agState.messages.some((m) => m.meta?.card?.type === 'lead_score'));

  const ob = await req('POST', '/api/agency/clients', { name: 'Emerald MedSpa', industry: 'Dental Clinic' });
  assert.ok(ob.client_id > 3);

  // 3b. Real Estate lead creation, 3-step qualification, property card, viewing booking, human takeover & toggle
  const reLead = await req('POST', '/api/realestate/leads', {
    lead_name: 'Usman Tariq',
    source: 'Zameen / Property Portal',
    property_code: 'PROP-101',
  });
  await req('POST', '/api/realestate/messages', {
    thread_id: reLead.lead_code,
    text: 'Buy Home / Apartment',
    button_id: 're_intent:buy',
  });
  await req('POST', '/api/realestate/messages', {
    thread_id: reLead.lead_code,
    text: 'DHA Phase 6',
    button_id: 're_loc:DHA Phase 6',
  });
  await req('POST', '/api/realestate/messages', {
    thread_id: reLead.lead_code,
    text: 'PKR 2.5Cr+ (Cash Ready)',
    button_id: 're_budget:high',
  });
  const reMid = await req('GET', `/api/realestate/state?thread_id=${reLead.lead_code}`);
  assert.equal(reMid.market.re_agency_name, 'Apex Homes Lahore');
  assert.ok(reMid.properties.some((p) => p.title === 'DHA Phase 8 Corner 1-Kanal Villa'));
  assert.ok(reMid.messages.some((m) => m.meta?.card?.type === 'property'));
  const reScored = reMid.leads.find((l) => l.lead_code === reLead.lead_code);
  assert.equal(reScored.tier, 'Hot');
  assert.ok(reScored.score >= 78);

  const reSlot = reMid.open_slots[0];
  await req('POST', '/api/realestate/messages', {
    thread_id: reLead.lead_code,
    text: `Book Viewing ${reSlot}`,
    button_id: `re_book_slot:${reMid.tomorrow}|${reSlot}`,
  });
  await req('POST', '/api/realestate/human-reply', {
    thread_id: reLead.lead_code,
    text: 'Main 12 baje gate par miloonga.',
  });
  await req('POST', '/api/realestate/toggle-bot', { thread_id: reLead.lead_code, paused: 0 });
  const reFinal = await req('GET', `/api/realestate/state?thread_id=${reLead.lead_code}`);
  const reBooked = reFinal.leads.find((l) => l.lead_code === reLead.lead_code);
  assert.equal(reBooked.status, 'Hot - Viewing Booked');
  assert.equal(reBooked.bot_paused, 0);
  assert.ok(!reFinal.open_slots.includes(reSlot));
  assert.ok(reFinal.messages.some((m) => m.meta?.card?.type === 'viewing'));
  assert.ok(reFinal.messages.some((m) => m.sender === 'human'));

  // 3c. Niche 5: Restaurant direct order -> item -> delivery -> pay -> advance -> takeover
  const restOrder = await req('POST', '/api/restaurant/orders', { customer_name: 'Hamza' });
  await req('POST', '/api/restaurant/messages', { thread_id: restOrder.order_code, text: 'Order Combo', button_id: 'food_add:FD-101' });
  await req('POST', '/api/restaurant/messages', { thread_id: restOrder.order_code, text: 'Delivery', button_id: 'food_type:Delivery' });
  await req('POST', '/api/restaurant/messages', { thread_id: restOrder.order_code, text: 'COD', button_id: 'food_pay:Cash on Delivery' });
  await req('POST', '/api/restaurant/advance', { order_code: restOrder.order_code });
  await req('POST', '/api/restaurant/human-reply', { thread_id: restOrder.order_code, text: 'Rider 10 min mein pohnch raha hai.' });
  await req('POST', '/api/restaurant/toggle-bot', { thread_id: restOrder.order_code, paused: 0 });
  const restState = await req('GET', `/api/restaurant/state?thread_id=${restOrder.order_code}`);
  assert.equal(restState.market.rest_name, 'Spice Route Kitchen Lahore');
  const rOrd = restState.orders.find((o) => o.order_code === restOrder.order_code);
  assert.equal(rOrd.status, 'Out for Delivery');
  assert.ok(restState.messages.some((m) => m.meta?.card?.type === 'food_order'));

  // 3d. Niche 6: Salon lead -> pick service -> book slot -> reminder -> confirm -> takeover
  const salLead = await req('POST', '/api/salon/leads', { client_name: 'Zara' });
  const salBefore = await req('GET', `/api/salon/state?thread_id=${salLead.thread_id}`);
  assert.equal(salBefore.market.salon_name, 'GlamAura Studio DHA');
  const salSlot = salBefore.open_slots[0];
  await req('POST', '/api/salon/messages', { thread_id: salLead.thread_id, text: 'Keratin', button_id: 'salon_svc:1' });
  await req('POST', '/api/salon/messages', {
    thread_id: salLead.thread_id,
    text: `Tomorrow ${salSlot}`,
    button_id: `salon_slot:${salBefore.tomorrow}|${salSlot}`,
  });
  const salMid = await req('GET', `/api/salon/state?thread_id=${salLead.thread_id}`);
  assert.ok(!salMid.open_slots.includes(salSlot));
  assert.ok(salMid.messages.some((m) => m.meta?.card?.type === 'salon_booking'));
  const latestSal = salMid.bookings[0];
  await req('POST', '/api/salon/reminder', { booking_code: latestSal.booking_code, thread_id: salLead.thread_id });
  await req('POST', '/api/salon/messages', { thread_id: salLead.thread_id, text: 'Confirm', button_id: `salon_confirm:${latestSal.booking_code}` });
  await req('POST', '/api/salon/human-reply', { thread_id: salLead.thread_id, text: 'Reception se confirm ho gaya.' });
  await req('POST', '/api/salon/toggle-bot', { thread_id: salLead.thread_id, paused: 0 });
  const salFinal = await req('GET', `/api/salon/state?thread_id=${salLead.thread_id}`);
  assert.equal(salFinal.bookings.find((b) => b.booking_code === latestSal.booking_code).status, 'Confirmed (Reminder)');

  // 3e. Niche 7: School admission inquiry -> grade -> transport -> tour slot -> takeover
  const schLead = await req('POST', '/api/school/inquiries', { parent_name: 'Mrs. Hina', student_name: 'Ayan' });
  const schBefore = await req('GET', `/api/school/state?thread_id=${schLead.inquiry_code}`);
  assert.equal(schBefore.market.school_name, 'Oakridge Grammar Lahore');
  const schSlot = schBefore.open_slots[0];
  await req('POST', '/api/school/messages', { thread_id: schLead.inquiry_code, text: 'Primary', button_id: 'school_grade:GR-PRIM' });
  await req('POST', '/api/school/messages', { thread_id: schLead.inquiry_code, text: 'Yes Van', button_id: 'school_transport:Yes (School Van)' });
  await req('POST', '/api/school/messages', {
    thread_id: schLead.inquiry_code,
    text: `Tour ${schSlot}`,
    button_id: `school_tour:${schBefore.tomorrow}|${schSlot}`,
  });
  await req('POST', '/api/school/human-reply', { thread_id: schLead.inquiry_code, text: 'Admissions desk gate 1 par hai.' });
  await req('POST', '/api/school/toggle-bot', { thread_id: schLead.inquiry_code, paused: 0 });
  const schFinal = await req('GET', `/api/school/state?thread_id=${schLead.inquiry_code}`);
  const sRow = schFinal.inquiries.find((i) => i.inquiry_code === schLead.inquiry_code);
  assert.equal(sRow.status, 'Tour Booked');
  assert.ok(!schFinal.open_slots.includes(schSlot));
  assert.ok(schFinal.messages.some((m) => m.meta?.card?.type === 'admission'));

  // 3f. Knowledge Base BM25 upload, search, delete & live bot retrieval across niches
  const kbDoc = await req('POST', '/api/kb/docs', {
    niche: 'cod',
    title: 'Warranty & Cashback FAQ',
    content: 'Gold Warranty: Every Pulse Smartwatch carries a 12-month official replacement warranty for battery and screen.\n\nCashback Bonus: Prepay via Raast for 5% instant cashback.',
  });
  assert.ok(kbDoc.chunk_count >= 2);
  const kbSearch = await req('POST', '/api/kb/search', { niche: 'cod', query: 'replacement warranty for smartwatch' });
  assert.ok(kbSearch.hits.length > 0 && kbSearch.hits[0].title.includes('Warranty'));

  // Test COD bot answering directly from KB + School bot answering Sibling Discount from seeded KB-104
  await req('POST', '/api/cod/messages', { thread_id: newOrder.order_code, text: 'What is the open parcel exchange policy?' });
  const codKbState = await req('GET', `/api/cod/state?thread_id=${newOrder.order_code}`);
  assert.ok(codKbState.messages.some((m) => m.meta?.card?.type === 'kb_answer'));

  const schKbLead = await req('POST', '/api/school/inquiries', { parent_name: 'Mrs. Zara', student_name: 'Bilal' });
  await req('POST', '/api/school/messages', { thread_id: schKbLead.inquiry_code, text: 'What is the sibling discount?' });
  const schKbState = await req('GET', `/api/school/state?thread_id=${schKbLead.inquiry_code}`);
  assert.ok(schKbState.messages.some((m) => m.meta?.card?.type === 'kb_answer' && m.body.includes('15%')));

  const kbDocsList = await req('GET', '/api/kb/docs');
  assert.ok(kbDocsList.docs.length >= 5);
  await req('DELETE', `/api/kb/docs/${kbDoc.id}`);

  // 3g. Follow-up Sequences (+1h/+24h/+3d) enroll, trigger, and auto-stop on reply
  const seqEnroll = await req('POST', '/api/followups/enroll', {
    niche: 'cod',
    thread_id: newOrder.order_code,
    recipient_name: 'Ali',
    phone: '+92 300 0000000',
  });
  const seqTrig = await req('POST', '/api/followups/trigger', { seq_code: seqEnroll.seq_code });
  assert.equal(seqTrig.result.step, '+1h');
  const codAfterSeq = await req('GET', `/api/cod/state?thread_id=${newOrder.order_code}`);
  assert.ok(codAfterSeq.messages.some((m) => m.meta?.card?.type === 'followup' && m.meta?.card?.step_offset === '+1h'));

  await req('POST', '/api/followups/simulate-reply', { seq_code: seqEnroll.seq_code, text: 'Yes please confirm!' });
  const fupState = await req('GET', '/api/followups/state');
  const seqRow = fupState.sequences.find((s) => s.seq_code === seqEnroll.seq_code);
  assert.equal(seqRow.status, 'Replied (Stopped)');

  // 3h. Broadcast Campaigns create + funnel advance
  const cmpRes = await req('POST', '/api/broadcasts', {
    title: 'Flash Friday Deal',
    segment: 'COD Abandoned Carts',
    template_body: 'Assalam-o-Alaikum! Enjoy free COD delivery today only.',
    send_now: true,
  });
  await req('POST', '/api/broadcasts/advance', { campaign_code: cmpRes.campaign_code });
  const bcState = await req('GET', '/api/broadcasts/state');
  const cmpRow = bcState.campaigns.find((c) => c.campaign_code === cmpRes.campaign_code);
  assert.equal(cmpRow.status, 'Completed');
  assert.ok(cmpRow.converted_count >= 5 && cmpRow.est_revenue > 0);

  // 3i. Phase 2 Real-World Connectors: WhatsApp Cloud API, Inbound Webhooks, Couriers, Alerts, CSV
  const connInit = await req('GET', '/api/connectors/state');
  assert.equal(connInit.settings.wa_mode, 'mock');
  assert.equal(connInit.couriers.length, 4);
  assert.equal(connInit.datasets.length, 7);
  assert.ok(connInit.events.length >= 3);

  await req('POST', '/api/connectors/settings', {
    wa_mode: 'mock',
    wa_verify_token: 'flowops-secret-verify',
    wa_app_secret: 'meta-test-secret-123',
    wa_default_niche: 'cod',
    alert_provider: 'mock',
    courier_provider: 'mock',
  });

  // Challenge verification GET /api/webhooks/whatsapp
  const badVerify = await fetch(
    `${base}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345`
  );
  assert.equal(badVerify.status, 403);
  const goodVerify = await fetch(
    `${base}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=flowops-secret-verify&hub.challenge=CHALLENGE_OK_99`
  );
  assert.equal(goodVerify.status, 200);
  assert.equal(await goodVerify.text(), 'CHALLENGE_OK_99');

  // Inbound Meta Cloud API POST with HMAC-SHA256 verification
  const waPayload = {
    object: 'whatsapp_business_account',
    niche: 'cod',
    thread_id: 'ORD-1042',
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ profile: { name: 'Hamza Cloud' }, wa_id: '923001112233' }],
              messages: [{ from: '923001112233', id: 'wamid.test1', type: 'text', text: { body: 'Where is my parcel?' } }],
            },
          },
        ],
      },
    ],
  };
  const waRaw = JSON.stringify(waPayload);
  const badSigRes = await fetch(`${base}/api/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': 'sha256=000000' },
    body: waRaw,
  });
  assert.equal(badSigRes.status, 401);

  const validSig = `sha256=${crypto.createHmac('sha256', 'meta-test-secret-123').update(waRaw).digest('hex')}`;
  const goodWaRes = await fetch(`${base}/api/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': validSig },
    body: waRaw,
  });
  assert.equal(goodWaRes.status, 200);
  const goodWaJson = await goodWaRes.json();
  assert.equal(goodWaJson.ok, true);
  assert.equal(goodWaJson.signature_verified, true);
  assert.ok(goodWaJson.reply.includes('tracking update') || goodWaJson.reply.includes('Estimated Delivery'));

  // Clear wa_app_secret back to offline default after verifying strict HMAC enforcement
  await req('POST', '/api/connectors/settings', {
    wa_verify_token: 'flowops-verify-token',
    wa_app_secret: '',
  });

  // Outbound sender & test alert endpoints
  const outRes = await req('POST', '/api/connectors/send-whatsapp', {
    to: '+92 300 1234567',
    body: 'Dispatch confirmed via outbound API',
    niche: 'cod',
  });
  assert.equal(outRes.delivery.deliveryMode, 'mock');

  const alertRes = await req('POST', '/api/connectors/test-alert', {
    event_type: 'medical_guardrail',
    niche: 'clinic',
    title: 'Clinic Guardrail Smoke Test',
    message: 'Patient reported post-op fever.',
  });
  assert.equal(alertRes.result.deliveryMode, 'mock');

  // Inbound Shopify, WooCommerce, and Meta Lead webhooks
  const shpRes = await req('POST', '/api/webhooks/shopify-order', {
    order_number: 8821,
    customer: { first_name: 'Salman', last_name: 'Raza', phone: '+92 300 7788990' },
    shipping_address: { city: 'Lahore', address1: 'House 4, Model Town' },
    line_items: [{ title: 'Smart Blender Pro', quantity: 1, price: 7900 }],
    total_price: 7900,
    currency: 'PKR',
  });
  assert.equal(shpRes.source, 'shopify');

  const wooRes = await req('POST', '/api/webhooks/woocommerce-order', {
    id: 9912,
    billing: { first_name: 'Nida', last_name: 'Farooq', phone: '+92 321 5544332', city: 'Karachi', address_1: 'DHA Phase 6' },
    line_items: [{ name: 'LED Ring Light', quantity: 1, total: 3200 }],
    total: 3200,
    currency: 'PKR',
  });
  assert.equal(wooRes.source, 'woocommerce');

  const codAfterHooks = await req('GET', '/api/cod/state');
  assert.ok(codAfterHooks.orders.some((o) => o.order_code === shpRes.order_code));
  assert.ok(codAfterHooks.orders.some((o) => o.order_code === wooRes.order_code));

  const metaAgency = await req('POST', '/api/webhooks/meta-lead', {
    lead_name: 'Fawad Akhtar',
    phone: '+92 333 9988776',
    target_niche: 'agency',
    ad_name: 'Dental Implants Lead Ad',
  });
  assert.equal(metaAgency.target_niche, 'agency');
  const metaRe = await req('POST', '/api/webhooks/meta-lead', {
    lead_name: 'Mehwish Tariq',
    phone: '+92 345 1122334',
    target_niche: 'realestate',
  });
  assert.equal(metaRe.target_niche, 'realestate');

  // Courier adapters & live parcel tracking across 4 providers
  const courierList = await req('GET', '/api/couriers/list');
  assert.equal(courierList.couriers.length, 4);
  for (const name of ['PostEx COD', 'TCS Express', 'Leopards Courier', 'Aramex Express']) {
    const tr = await req('POST', '/api/couriers/track', { courier: name, tracking_code: 'TRK-778899' });
    assert.ok(tr.tracking.current_location);
    assert.ok(tr.tracking.eta);
    assert.equal(tr.tracking.checkpoints.length, 3);
  }

  // Human handoff in COD automatically logs an escalation alert event
  await req('POST', '/api/cod/messages', { thread_id: shpRes.order_code, text: 'Please connect me to human manager' });
  const connAfterAlert = await req('GET', '/api/connectors/state');
  assert.ok(connAfterAlert.events.some((e) => e.connector_type === 'alert' && e.event_name.includes('human_handoff')));

  // CSV Export endpoints for all 7 datasets + invalid dataset 400
  const badCsv = await fetch(`${base}/api/export/csv?dataset=invalid_table`);
  assert.equal(badCsv.status, 400);
  for (const ds of connInit.datasets) {
    const csvRes = await fetch(`${base}/api/export/csv?dataset=${ds}`);
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
    const csvBody = await csvRes.text();
    const lines = csvBody.trim().split('\n');
    assert.ok(lines.length >= 2, `Expected header + data rows for ${ds}`);
  }

  // 3j. Phase 3 Product & Client-Readiness: Auth/Workspaces, Share Link, Analytics, Urdu RTL, Media, n8n Export
  const badLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@flowops.pk', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  const loginRes = await req('POST', '/api/auth/login', { email: 'demo@flowops.pk', password: 'flowops123' });
  assert.ok(loginRes.token);
  assert.equal(loginRes.user.email, 'demo@flowops.pk');
  assert.ok(loginRes.workspaces.length >= 3);

  const meRes = await fetch(`${base}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loginRes.token}` },
  });
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.user.email, 'demo@flowops.pk');

  // Register a second user with a private workspace & assert tenant isolation
  const regUser = await req('POST', '/api/auth/register', {
    email: 'partner@lahore.pk',
    password: 'secret123',
    name: 'Partner User',
    workspace_name: 'Private Lahore Demo',
  });
  assert.ok(regUser.token);
  assert.equal(regUser.workspace.is_private, true);

  // Admin user A (different owner) must be denied switching to User B's private workspace
  const forbiddenSwitch = await fetch(`${base}/api/workspaces/switch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginRes.token}` },
    body: JSON.stringify({ workspace_id: regUser.workspace.id }),
  });
  assert.equal(forbiddenSwitch.status, 403);

  // User B with their own JWT CAN switch to their private workspace
  const ownSwitch = await fetch(`${base}/api/workspaces/switch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regUser.token}` },
    body: JSON.stringify({ workspace_id: regUser.workspace.id }),
  });
  assert.equal(ownSwitch.status, 200);

  // Switch to seeded Khaas workspace & rotate share token
  const swKhaas = await req('POST', '/api/workspaces/switch', { slug: 'khaas-apparel-pk' });
  assert.equal(swKhaas.market.cod_store_name, 'Khaas Studio PK');
  const rotated = await req('POST', '/api/workspaces/rotate-share', { workspace_id: swKhaas.workspace.id });
  assert.ok(rotated.share_token);

  // Shareable read-only prospect preview endpoint
  const badShare = await fetch(`${base}/api/share/does-not-exist-xyz`);
  assert.equal(badShare.status, 404);
  const shareBundle = await req('GET', `/api/share/${rotated.share_token}`);
  assert.equal(shareBundle.read_only, true);
  assert.equal(shareBundle.workspace.name, 'Khaas Apparel & Bridal Salon');
  assert.equal(shareBundle.analytics.niche_breakdown.length, 7);
  assert.ok(shareBundle.sample_chats.length >= 3);

  // Analytics overview endpoint
  const analytics = await req('GET', '/api/analytics/overview');
  assert.ok(analytics.kpis.avg_response_seconds > 0);
  assert.equal(analytics.niche_breakdown.length, 7);
  assert.equal(analytics.funnel.length, 5);

  // Native Urdu script (ur-script) toggle + Voice Note & Image Simulation
  const urScriptToggle = await req('POST', '/api/lang/toggle', { mode: 'ur-script' });
  assert.equal(urScriptToggle.lang_mode, 'ur-script');

  const voiceUnclear = await req('POST', '/api/cod/messages', {
    thread_id: 'ORD-1042',
    media_type: 'audio',
    duration: '0:05',
    transcript: '',
  });
  assert.equal(voiceUnclear.result.media_handled, 'audio_fallback');
  assert.ok(/[\u0600-\u06FF]/.test(voiceUnclear.result.reply), 'Expected native Urdu script reply');

  const payImg = await req('POST', '/api/media/simulate', {
    niche: 'cod',
    thread_id: 'ORD-1042',
    media_type: 'image',
    media_label: 'Easypaisa Payment Receipt.jpg',
    caption: 'Paid via Easypaisa',
  });
  assert.equal(payImg.result.media_handled, 'image');
  assert.ok(/[\u0600-\u06FF]/.test(payImg.result.reply));

  const rxImg = await req('POST', '/api/clinic/messages', {
    thread_id: 'CLINIC-DEMO',
    media_type: 'image',
    media_label: 'Clinic Prescription Photo.jpg',
    caption: 'Doctor prescription',
  });
  assert.equal(rxImg.result.status, 'guardrail_handoff');

  // Cycling from ur-script loops back to en cleanly
  const backEn = await req('POST', '/api/lang/toggle');
  assert.equal(backEn.lang_mode, 'en');

  // Importable n8n blueprints matching live endpoints
  const bpList = await req('GET', '/api/blueprints/export?niche=all');
  assert.equal(bpList.blueprints.length, 8);
  const codDl = await fetch(`${base}/api/blueprints/export?niche=cod&download=1`);
  assert.equal(codDl.status, 200);
  assert.ok((codDl.headers.get('content-disposition') || '').includes('flowops-cod-n8n.json'));
  const parsedWorkflow = JSON.parse(await codDl.text());
  assert.ok(Array.isArray(parsedWorkflow.nodes) && parsedWorkflow.connections);
  assert.ok(JSON.stringify(parsedWorkflow).includes('/api/webhooks/shopify-order'));

  // 3k. Phase 4 Quality & Security: Healthcheck, Encryption at Rest, Validation, Consistent Errors & Rate Limit
  const health = await req('GET', '/api/health');
  assert.equal(health.status, 'healthy');
  assert.equal(health.db, 'connected');

  // Encrypt AI API key & Connector secrets at rest; NEVER expose raw/encrypted secret over HTTP
  const testAiKey = 'AIzaSySecretKeyCheck9988';
  await req('POST', '/api/settings', { ai_provider: 'gemini', ai_api_key: testAiKey });
  const dbSecretRow = getDb().prepare("SELECT value FROM settings WHERE key = 'ai_api_key'").get();
  assert.ok(dbSecretRow.value.startsWith('enc:v1:'), 'AI API key must be encrypted in SQLite');
  assert.ok(!dbSecretRow.value.includes(testAiKey), 'Plaintext API key must never sit in SQLite');
  assert.equal(getSecretSetting('ai_api_key', ''), testAiKey);

  const hubSecretCheck = await fetch(`${base}/api/hub`);
  const hubSecretText = await hubSecretCheck.text();
  assert.ok(!hubSecretText.includes(testAiKey) && !hubSecretText.includes('enc:v1:'), 'Secret leaked in /api/hub');
  assert.equal(JSON.parse(hubSecretText).settings.ai_configured, true);

  await req('POST', '/api/connectors/settings', { wa_access_token: 'EAAGTestSecret77', telegram_bot_token: '9988:TGSecret' });
  const connText = await (await fetch(`${base}/api/connectors/state`)).text();
  assert.ok(!connText.includes('EAAGTestSecret77') && !connText.includes('9988:TGSecret') && !connText.includes('enc:v1:'));

  // Reset AI provider/key back to offline Smart Demo default
  await req('POST', '/api/settings', { ai_provider: 'demo', ai_api_key: '' });
  await req('POST', '/api/connectors/settings', { wa_access_token: '', telegram_bot_token: '' });

  // Input validation & consistent error JSON envelopes
  const invalidEmailRes = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: 'abc' }),
  });
  assert.equal(invalidEmailRes.status, 400);
  const invalidEmailJson = await invalidEmailRes.json();
  assert.equal(invalidEmailJson.ok, false);
  assert.equal(invalidEmailJson.code, 'VALIDATION_ERROR');

  const malformedJsonRes = await fetch(`${base}/api/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ bad-json',
  });
  assert.equal(malformedJsonRes.status, 400);
  assert.equal((await malformedJsonRes.json()).code, 'INVALID_JSON');

  const notFoundApi = await fetch(`${base}/api/non-existent-endpoint`);
  assert.equal(notFoundApi.status, 404);
  assert.equal((await notFoundApi.json()).code, 'NOT_FOUND');

  // Sliding-window rate limiter returns 429 + X-RateLimit-* headers
  const rlServer = http.createServer(createApp({ rateLimitMax: 3 }));
  await new Promise((resolve) => rlServer.listen(0, '127.0.0.1', resolve));
  try {
    const rlBase = `http://127.0.0.1:${rlServer.address().port}`;
    for (let i = 0; i < 3; i++) {
      const okRes = await fetch(`${rlBase}/api/health`);
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get('x-ratelimit-limit'), '3');
    }
    const blockedRes = await fetch(`${rlBase}/api/health`);
    assert.equal(blockedRes.status, 429);
    const blockedJson = await blockedRes.json();
    assert.equal(blockedJson.ok, false);
    assert.equal(blockedJson.code, 'RATE_LIMITED');
  } finally {
    rlServer.close();
  }

  // 3l. Phase 5A: Shared Human Inbox & Automated Background Scheduler
  const inboxEsc = await req('GET', '/api/inbox/threads', null);
  assert.ok(inboxEsc.escalated_count >= 1, 'Expected clinic guardrail escalation in inbox queue');
  const escalatedItem = inboxEsc.threads.find((t) => t.niche === 'clinic' && t.thread_id === 'CLINIC-DEMO');
  assert.ok(escalatedItem);

  await req('POST', '/api/inbox/assign', {
    niche: 'clinic',
    thread_id: 'CLINIC-DEMO',
    assigned_agent: 'Dr. Sara Desk',
    sla_priority: 'Urgent',
    note: 'Called patient and confirmed appointment.',
  });
  await req('POST', '/api/inbox/reply', {
    niche: 'clinic',
    thread_id: 'CLINIC-DEMO',
    text: 'Dr. Sara here — we have scheduled you right away.',
  });
  const inboxDet = await req('GET', '/api/inbox/messages?niche=clinic&thread_id=CLINIC-DEMO');
  assert.equal(inboxDet.thread.assigned_agent, 'Dr. Sara Desk');
  assert.ok(inboxDet.thread.internal_notes.some((n) => n.text.includes('Called patient')));
  assert.ok(inboxDet.thread.messages.some((m) => m.sender === 'human' && m.body.includes('Dr. Sara here')));

  await req('POST', '/api/inbox/resolve', { niche: 'clinic', thread_id: 'CLINIC-DEMO' });
  const afterResolve = await req('GET', '/api/inbox/messages?niche=clinic&thread_id=CLINIC-DEMO');
  assert.equal(afterResolve.thread.bot_paused, false);

  const jobsInit = await req('GET', '/api/scheduler/jobs');
  assert.ok(jobsInit.pending_count >= 2);
  const customJob = await req('POST', '/api/scheduler/jobs', {
    job_type: 'appt_reminder_24h',
    niche: 'clinic',
    thread_id: 'CLINIC-DEMO',
    ref_code: 'APT-201',
    title: 'Manual 24h Reminder Test',
    delay_minutes: 30,
  });
  await req('POST', `/api/scheduler/jobs/${customJob.job_code}/cancel`, {});
  const runSummary = await req('POST', '/api/scheduler/run-due', { force_all: false });
  assert.ok(runSummary.executed_count >= 2, 'Expected due JOB-101 and JOB-102 to execute automatically');

  // 3m. Phase 5B: Payment Links & Anti-RTO Risk Shield
  const payInit = await req('GET', '/api/payments/state');
  assert.ok(payInit.links.length >= 2);
  assert.ok(payInit.kpis.high_risk_buyers >= 1);

  const highRiskCheck = await req('POST', '/api/payments/risk-check', { phone: '+92 311 0009911', amount: 4500 });
  assert.equal(highRiskCheck.risk.risk_tier, 'High Risk');
  assert.equal(highRiskCheck.risk.require_deposit, true);

  // Repeat-RTO buyer places a COD order -> confirming requires Anti-RTO deposit link first
  const riskyOrder = await req('POST', '/api/cod/orders', {
    product_id: 1,
    customer_name: 'Kamran Repeat-RTO',
    phone: '+92 311 0009911',
    city: 'Lahore',
  });
  const confirmGate = await req('POST', '/api/cod/messages', {
    thread_id: riskyOrder.order_code,
    text: 'Confirm',
    button_id: `confirm_order:${riskyOrder.order_code}`,
  });
  assert.equal(confirmGate.result.status, 'awaiting_deposit');
  const gateLinkCode = confirmGate.result.link.link_code;

  // Paying deposit webhook promotes order to COD-Confirmed
  await req('POST', '/api/payments/webhook', { link_code: gateLinkCode });
  const codAfterDeposit = await req('GET', `/api/cod/state?thread_id=${riskyOrder.order_code}`);
  const ordAfterDep = codAfterDeposit.orders.find((o) => o.order_code === riskyOrder.order_code);
  assert.equal(ordAfterDep.status, 'COD-Confirmed');
  assert.ok(ordAfterDep.risk && ordAfterDep.risk.risk_tier);

  // Create direct deposit link on Salon thread & verify
  const salonLink = await req('POST', '/api/payments/create', {
    niche: 'salon',
    thread_id: 'SALON-DEMO',
    customer_name: 'Hina Bridal',
    title: 'Bridal Hold Deposit',
    total_amount: 18500,
    deposit_amount: 3000,
  });
  await req('POST', '/api/payments/risk-flag', { phone: '+92 399 1110002', customer_name: 'Test Buyer', outcome: 'rto' });
  await req('POST', '/api/payments/webhook', { link_code: salonLink.link.link_code });

  // 3n. Phase 5C: Row-Level Tenant Isolation & Live Google Sheets/Calendar Sync
  const regTenantB = await req('POST', '/api/auth/register', {
    email: `tenantb-${Date.now()}@example.com`,
    password: 'password123',
    name: 'Tenant B Owner',
    workspace_name: 'Tenant B Blank Clinic',
    market_mode: 'intl',
    starter_seed: false,
  });
  const tenantBToken = regTenantB.token;
  const tenantBWsId = regTenantB.workspace.id;

  // Tenant B starts blank (0 COD orders) and does NOT see Tenant A orders via X-Workspace-Id
  const codTenantBInit = await req('GET', '/api/cod/state', null, {
    Authorization: `Bearer ${tenantBToken}`,
    'X-Workspace-Id': String(tenantBWsId),
  });
  assert.equal(codTenantBInit.orders.length, 0, 'Private blank Tenant B must have zero Tenant A COD orders');

  // Unauthorized access to Private Tenant B without token returns 403
  const forbiddenWsRes = await fetch(`${base}/api/cod/state`, { headers: { 'X-Workspace-Id': String(tenantBWsId) } });
  assert.equal(forbiddenWsRes.status, 403);

  // Create order inside Tenant B; verify visible in Tenant B and completely invisible in Workspace 1
  const tenantBOrder = await req(
    'POST',
    '/api/cod/orders',
    { product_id: 1, customer_name: 'Isolated Buyer B', phone: '+1 555 0100', city: 'Austin' },
    { Authorization: `Bearer ${tenantBToken}`, 'X-Workspace-Id': String(tenantBWsId) }
  );
  const codTenantBAfter = await req('GET', '/api/cod/state', null, {
    Authorization: `Bearer ${tenantBToken}`,
    'X-Workspace-Id': String(tenantBWsId),
  });
  assert.equal(codTenantBAfter.orders.length, 1);
  assert.equal(codTenantBAfter.orders[0].order_code, tenantBOrder.order_code);

  const codTenantAAfter = await req('GET', '/api/cod/state', null, { 'X-Workspace-Id': '1' });
  assert.ok(!codTenantAAfter.orders.some((o) => o.order_code === tenantBOrder.order_code), 'Tenant B row leaked into Tenant A');

  // Share snapshot dynamically renders Tenant B's own isolated analytics
  const shareTenantB = await req('GET', `/api/share/${regTenantB.workspace.share_token}`);
  assert.equal(shareTenantB.workspace.workspace_code, regTenantB.workspace.workspace_code);

  // Google Sheets & Calendar sync settings (encrypted token never exposed) + test sync
  await req('POST', '/api/integrations/google/settings', {
    mode: 'mock',
    calendar_id: 'clinic-cal@group.calendar.google.com',
    oauth_token: 'ya29.SecretGoogleOAuthCheck',
  });
  const gStateRes = await fetch(`${base}/api/integrations/google/state`);
  const gStateText = await gStateRes.text();
  assert.ok(!gStateText.includes('ya29.SecretGoogleOAuthCheck') && !gStateText.includes('enc:v1:'));
  const gState = JSON.parse(gStateText);
  assert.equal(gState.oauth_token_set, true);

  const gTestSync = await req('POST', '/api/integrations/google/test-sync', {});
  assert.equal(gTestSync.sheet.payload.service, 'google_sheets');
  assert.ok(String(gTestSync.calendar.status).includes('Calendar Event'));
  await req('POST', '/api/integrations/google/settings', { oauth_token: '' });

  // 3o. Phase 5D: Multimodal OCR Auto-Verification, Usage Metering & Retainer ROI
  // First create a pending payment link on ORD-1042, then simulate receipt OCR upload with TID & Amount
  const pendingDeposit = await req('POST', '/api/payments/create', {
    niche: 'cod',
    thread_id: 'ORD-1042',
    customer_name: 'Ayesha Siddiqui',
    title: 'Priority Dispatch Deposit',
    total_amount: 4950,
    deposit_amount: 500,
    send_to_chat: false,
  });
  const ocrReceipt = await req('POST', '/api/media/simulate', {
    niche: 'cod',
    thread_id: 'ORD-1042',
    media_type: 'image',
    media_label: 'Easypaisa Receipt TID-778899.jpg',
    caption: 'Paid Rs 500 transfer TID-778899',
  });
  assert.equal(ocrReceipt.result.media_handled, 'image');
  assert.ok(ocrReceipt.result.reply.includes(pendingDeposit.link.link_code), 'Expected OCR to auto-verify pending payment link');

  const audioUploadOffline = await req('POST', '/api/media/simulate', {
    niche: 'cod',
    thread_id: 'ORD-1042',
    media_type: 'audio',
    duration: '0:06',
    mime_type: 'audio/ogg',
    audio_base64: Buffer.from('mock-audio-bytes').toString('base64'),
    transcript: '',
  });
  assert.equal(audioUploadOffline.result.media_handled, 'audio_fallback');

  const billing = await req('GET', '/api/billing/usage');
  assert.ok(billing.usage.bot_messages_sent >= 1);
  assert.ok(billing.usage.hours_saved > 0);
  assert.ok(billing.usage.roi_multiple >= 0);
  assert.equal(billing.usage.quota_limit, 10000);

  // 4. Market toggle intl -> pk & full reset clears overrides
  const t1 = await req('POST', '/api/market/toggle');
  assert.equal(t1.market_mode, 'intl');
  const hubIntl = await req('GET', '/api/hub');
  assert.equal(hubIntl.market.currency, 'USD');
  assert.equal(hubIntl.market.is_rebranded, false);
  assert.ok(hubIntl.counts.realestate_leads >= 3);
  assert.ok(hubIntl.counts.restaurant_orders >= 3);
  assert.ok(hubIntl.counts.salon_bookings >= 2);
  assert.ok(hubIntl.counts.school_inquiries >= 3);
  assert.ok(hubIntl.counts.knowledge_docs >= 4);
  assert.ok(hubIntl.counts.followup_sequences >= 4);
  assert.ok(hubIntl.counts.broadcast_campaigns >= 2);

  const reIntl = await req('GET', '/api/realestate/state');
  assert.equal(reIntl.market.currency, 'USD');
  assert.ok(reIntl.properties.some((p) => p.location.includes('Dubai')));
  const restIntl = await req('GET', '/api/restaurant/state');
  assert.equal(restIntl.market.currency, 'USD');
  const salIntl = await req('GET', '/api/salon/state');
  assert.equal(salIntl.market.currency, 'USD');
  const schIntl = await req('GET', '/api/school/state');
  assert.equal(schIntl.market.currency, 'USD');

  const t2 = await req('POST', '/api/market/toggle');
  assert.equal(t2.market_mode, 'pk');
  setSetting('lang_mode', 'en');
  await req('POST', '/api/reset');
  const reReset = await req('GET', '/api/realestate/state');
  assert.equal(reReset.leads.length, 3);
  assert.equal(reReset.market.is_rebranded, false);
  const restReset = await req('GET', '/api/restaurant/state');
  assert.equal(restReset.orders.length, 3);
  const salReset = await req('GET', '/api/salon/state');
  assert.equal(salReset.bookings.length, 2);
  const schReset = await req('GET', '/api/school/state');
  assert.equal(schReset.inquiries.length, 3);
  const kbReset = await req('GET', '/api/kb/docs');
  assert.equal(kbReset.docs.length, 4);
  const fupReset = await req('GET', '/api/followups/state');
  assert.equal(fupReset.sequences.length, 4);
  const bcReset = await req('GET', '/api/broadcasts/state');
  assert.equal(bcReset.campaigns.length, 2);
  const connReset = await req('GET', '/api/connectors/state');
  assert.equal(connReset.events.length, 2);
  assert.equal(connReset.settings.wa_app_secret_set, false);
  const wsReset = await req('GET', '/api/workspaces');
  assert.equal(wsReset.workspaces.length, 3);
  assert.equal(wsReset.active_workspace_id, 1);
  const schedReset = await req('GET', '/api/scheduler/jobs');
  assert.equal(schedReset.jobs.length, 3);
  const payReset = await req('GET', '/api/payments/state');
  assert.equal(payReset.links.length, 2);
  const gReset = await req('GET', '/api/integrations/google/state');
  assert.equal(gReset.events.length, 1);

  console.log('ALL_NODE_EXPRESS_API_TESTS_PASSED');
} finally {
  server.close();
}
