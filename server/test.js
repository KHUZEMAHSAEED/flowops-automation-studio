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

  console.log('ALL_NODE_EXPRESS_API_TESTS_PASSED');
} finally {
  server.close();
}
