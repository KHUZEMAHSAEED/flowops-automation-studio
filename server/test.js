import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from './index.js';
import { getDb, seedDemoData, setSetting } from './db.js';

const server = http.createServer(createApp());
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

async function req(method, path, body = null) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  assert.equal(res.status, 200, `Unexpected status ${res.status} on ${method} ${path}: ${JSON.stringify(data)}`);
  assert.equal(data.ok, true);
  return data;
}

try {
  // 0. Ensure clean PK seed
  setSetting('market_mode', 'pk');
  setSetting('lang_mode', 'en');
  seedDemoData(getDb(), false, true);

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

  // 4. Market toggle intl -> pk & full reset clears overrides
  const t1 = await req('POST', '/api/market/toggle');
  assert.equal(t1.market_mode, 'intl');
  const hubIntl = await req('GET', '/api/hub');
  assert.equal(hubIntl.market.currency, 'USD');
  assert.equal(hubIntl.market.is_rebranded, false);
  assert.ok(hubIntl.counts.realestate_leads >= 3);

  const reIntl = await req('GET', '/api/realestate/state');
  assert.equal(reIntl.market.currency, 'USD');
  assert.ok(reIntl.properties.some((p) => p.location.includes('Dubai')));

  const t2 = await req('POST', '/api/market/toggle');
  assert.equal(t2.market_mode, 'pk');
  setSetting('lang_mode', 'en');
  await req('POST', '/api/reset');
  const reReset = await req('GET', '/api/realestate/state');
  assert.equal(reReset.leads.length, 3);
  assert.equal(reReset.market.is_rebranded, false);

  console.log('ALL_NODE_EXPRESS_API_TESTS_PASSED');
} finally {
  server.close();
}
