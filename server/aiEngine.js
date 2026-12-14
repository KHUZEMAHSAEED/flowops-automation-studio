import {
  addMessage,
  effectiveMarketConfig,
  formatMoney,
  getDb,
  getSetting,
  logWebhook,
  nowStamp,
  plain,
  plainAll,
  tomorrowDate,
} from './db.js';

function containsAny(haystack, needles) {
  const lower = String(haystack || '').toLowerCase();
  return needles.some((needle) => lower.includes(needle.toLowerCase()));
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function callLiveLlm(systemPrompt, userPrompt) {
  const provider = getSetting('ai_provider', 'demo');
  const apiKey = getSetting('ai_api_key', '').trim();
  if (provider === 'demo' || !apiKey) return null;

  try {
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 280 },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
    }

    if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
          max_tokens: 280,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || null;
    }
  } catch {
    return null;
  }
  return null;
}

/* =========================================================================
   NICHE 1: COD E-COMMERCE ENGINE
   ========================================================================= */

export async function handleCodMessage(orderCode, text = '', buttonId = '') {
  const db = getDb();
  const mode = getSetting('market_mode', 'pk');
  const isUr = getSetting('lang_mode', 'en') === 'ur';
  const mkt = effectiveMarketConfig();

  const order = plain(db.prepare('SELECT * FROM cod_orders WHERE order_code = ?').get(orderCode));
  if (!order) return { error: 'Order thread not found' };

  const displayText = text.trim() || buttonId;
  addMessage('cod', orderCode, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(order.bot_paused) === 1 && !buttonId) {
    logWebhook('cod', 'whatsapp.message.human_queue', 'inbound', { order_code: orderCode, message: displayText });
    return { status: 'queued_for_human' };
  }

  let reply = '';
  let buttons = [];
  let meta = {};

  const lastBot = db
    .prepare("SELECT meta FROM messages WHERE niche = 'cod' AND thread_id = ? AND sender = 'bot' ORDER BY id DESC LIMIT 1")
    .get(orderCode);
  let lastMeta = {};
  try {
    lastMeta = lastBot?.meta ? JSON.parse(lastBot.meta) : {};
  } catch {
    lastMeta = {};
  }

  if (buttonId.startsWith('confirm_order:')) {
    const tracking =
      order.tracking_code === 'PENDING' || order.tracking_code === 'CART-DROP'
        ? (mode === 'pk' ? 'PX-' : 'AX-') + randomInt(100000, 999999)
        : order.tracking_code;
    db.prepare("UPDATE cod_orders SET status = 'COD-Confirmed', tracking_code = ?, rto_saved = 0 WHERE order_code = ?").run(
      tracking,
      orderCode
    );
    reply = isUr
      ? `Order **#${orderCode} CONFIRM** ho gaya! Shopify mein \`COD-Confirmed\` tag lag gaya aur ${order.courier} ke zariye 2–3 working days mein deliver ho jayega.`
      : `Order #${orderCode} is **CONFIRMED**! Tagged \`COD-Confirmed\` in Shopify and queued for ${order.courier} dispatch (Tracking: \`${tracking}\`).\n\nEstimated delivery: ${mode === 'pk' ? '2–3 working days' : '1–2 working days'}. Reply anytime to track your parcel!`;
    meta = {
      card: {
        type: 'tracking',
        order_code: orderCode,
        courier: order.courier,
        tracking_code: tracking,
        status: 'COD-Confirmed',
        city: order.city,
      },
    };
    logWebhook('cod', 'whatsapp.order.confirmed', 'outbound', {
      order_code: orderCode,
      shopify_tag: 'COD-Confirmed',
      tracking_code: tracking,
    });
  } else if (buttonId.startsWith('cancel_order:')) {
    const saved = mkt.cod_rto_cost;
    db.prepare("UPDATE cod_orders SET status = 'Cancelled (Saved RTO)', rto_saved = ? WHERE order_code = ?").run(saved, orderCode);
    reply = isUr
      ? `Order **#${orderCode}** dispatch se pehle hi **cancel** kar diya gaya hai — parcel nahi bheja jayega.\n\n(Store Fayda: ${formatMoney(saved, order.currency)} return courier charges bach gaye!) Wajah bata sakte hain?`
      : `Order #${orderCode} has been **cancelled before dispatch** — no parcel will be shipped.\n\n(Store Owner Impact: Saved ${formatMoney(saved, order.currency)} in two-way return courier fees!) Could you share why you cancelled so we can improve?`;
    buttons = [
      { id: `cancel_reason:mistake:${orderCode}`, label: isUr ? 'Ghalti se order hua' : 'Ordered by mistake' },
      { id: `cancel_reason:delivery:${orderCode}`, label: isUr ? 'Delivery late hai' : 'Delivery too slow' },
      { id: `confirm_order:${orderCode}`, label: isUr ? 'Nahi — Dobara Confirm Karein' : 'Wait — Re-confirm Order' },
    ];
    logWebhook('cod', 'whatsapp.order.cancelled_pre_dispatch', 'outbound', {
      order_code: orderCode,
      rto_cost_saved: saved,
      currency: order.currency,
    });
  } else if (buttonId.startsWith('edit_address:')) {
    reply = isUr
      ? `Zaroor! Order **#${orderCode}** ke liye apna **mukammal naya address** (House/Street/Area/City) reply mein likh dein.`
      : `Sure! Please reply with your **complete updated delivery address** (House/Flat, Street, Area, City) for Order #${orderCode}.`;
    addMessage('cod', orderCode, 'bot', reply, [], { awaiting_address: true });
    logWebhook('cod', 'whatsapp.address_edit_requested', 'outbound', { order_code: orderCode });
    return { status: 'ok', reply };
  } else if (buttonId.startsWith('cancel_reason:')) {
    reply = isUr
      ? 'Feedback ka shukriya! Jab bhi dobara order karna ho, yahan message kar dein.'
      : "Thank you for the feedback! If you'd like to reorder anytime, just message us here.";
    logWebhook('cod', 'whatsapp.cancel_feedback', 'inbound', { order_code: orderCode, reason: displayText });
  } else if (lastMeta.awaiting_address) {
    db.prepare('UPDATE cod_orders SET address = ? WHERE order_code = ?').run(displayText, orderCode);
    reply = isUr
      ? `Order **#${orderCode}** ka address update ho gaya:\n\`${displayText}\`\n\nKya ab dispatch confirm karein?`
      : `Address updated for **#${orderCode}** to:\n\`${displayText}\`\n\nWould you like to confirm dispatch now?`;
    buttons = [
      { id: `confirm_order:${orderCode}`, label: 'Confirm Order Now' },
      { id: `cancel_order:${orderCode}`, label: 'Cancel Order' },
    ];
    logWebhook('cod', 'shopify.order.address_updated', 'outbound', { order_code: orderCode, new_address: displayText });
  } else if (containsAny(displayText, ['human', 'agent', 'manager', 'staff', 'complaint', 'angry', 'bad', 'scam', 'fake', 'baat', 'insan'])) {
    db.prepare(
      "UPDATE cod_orders SET bot_paused = 1, status = CASE WHEN status = 'Pending Confirmation' THEN 'Human Handoff' ELSE status END WHERE order_code = ?"
    ).run(orderCode);
    reply = isUr
      ? `Maine automated bot pause kar diya hai aur **#${orderCode}** ko seedha hamare senior support agent ko forward kar diya hai. ${mkt.cod_store_name} se abhi team member rabta karega.`
      : `I've paused the automated assistant and routed **#${orderCode}** directly to a senior human support agent. Someone from ${mkt.cod_store_name} will reply right here shortly.`;
    logWebhook('cod', 'whatsapp.human_handoff_triggered', 'outbound', {
      order_code: orderCode,
      reason: 'Customer requested human / escalated',
    });
  } else if (containsAny(displayText, ['track', 'where', 'parcel', 'status', 'kahan', 'dispatch', 'courier'])) {
    reply = isUr
      ? `Order **#${orderCode}** ki live tracking detail:\n• Item: ${order.product_name}\n• Status: **${order.status}**`
      : `Here is your live tracking update for **#${orderCode}**:\n• Item: ${order.product_name}\n• Status: **${order.status}**\n• Destination: ${order.city}`;
    meta = {
      card: {
        type: 'tracking',
        order_code: orderCode,
        courier: order.courier,
        tracking_code: order.tracking_code,
        status: order.status,
        city: order.city,
      },
    };
    if (order.status === 'Pending Confirmation' || order.status === 'Abandoned Cart') {
      buttons = [{ id: `confirm_order:${orderCode}`, label: 'Confirm Order Now' }];
    }
    logWebhook('cod', 'courier.tracking.lookup', 'inbound', { order_code: orderCode, tracking: order.tracking_code });
  } else if (
    containsAny(displayText, [
      'price',
      'cost',
      'kitne',
      'kya hai',
      'rate',
      'serum',
      'wallet',
      'watch',
      'lawn',
      'suit',
      'catalog',
      'product',
      'size',
      'delivery',
      'charges',
      'return',
    ])
  ) {
    const products = plainAll(db.prepare('SELECT * FROM cod_products').all());
    const lowerText = displayText.toLowerCase();
    let matched = null;
    for (const p of products) {
      const words = p.name.toLowerCase().split(' ');
      if (words.some((w) => w.length >= 4 && lowerText.includes(w))) {
        matched = p;
        break;
      }
    }
    if (matched) {
      const price = mode === 'pk' ? matched.price_pk : matched.price_intl;
      const deliv = mode === 'pk' ? matched.delivery_pk : matched.delivery_intl;
      reply = isUr
        ? `**${matched.name}**\n• Qeemat: **${formatMoney(price, mkt.currency)}** (Cash on Delivery available)\n• Delivery: ${deliv}\n• Tafseel: ${matched.highlights}\n• Stock: ${matched.stock} pieces ready`
        : `**${matched.name}**\n• Price: **${formatMoney(price, mkt.currency)}** (Cash on Delivery available)\n• Delivery: ${deliv}\n• Highlights: ${matched.highlights}\n• Stock: ${matched.stock} units ready`;
    } else {
      const lines = [isUr ? `**${mkt.cod_store_name}** ke verified products aur prices:` : `Here is our current catalog at **${mkt.cod_store_name}**:`];
      for (const p of products) {
        const price = mode === 'pk' ? p.price_pk : p.price_intl;
        lines.push(`• **${p.name}** — ${formatMoney(price, mkt.currency)}`);
      }
      lines.push(isUr ? '\nPoore Pakistan mein COD aur 7-day easy exchange available hai.' : '\nCOD is available with 7-day easy exchange.');
      reply = lines.join('\n');
    }
    logWebhook('cod', 'catalog.ai_faq_answered', 'outbound', {
      order_code: orderCode,
      matched_product: matched?.name || 'All Catalog',
    });
  } else {
    const products = plainAll(db.prepare('SELECT name, price_pk, price_intl, highlights FROM cod_products').all());
    const sys = `You are a concise WhatsApp e-commerce assistant for ${mkt.cod_store_name} (Currency: ${mkt.currency}, Language style: ${isUr ? 'Roman Urdu' : 'English'}). Only quote prices from: ${JSON.stringify(products)}. Order: #${orderCode} (${order.product_name}, status: ${order.status}). Under 70 words.`;
    const llmReply = await callLiveLlm(sys, displayText);
    reply =
      llmReply ||
      (isUr
        ? `**${mkt.cod_store_name}** par message karne ka shukriya! Order **#${orderCode}** (${order.status}) ke liye aap **price**, **delivery charges**, **parcel tracking** pooch sakte hain ya **Talk to Human** likh sakte hain.`
        : `Thanks for messaging **${mkt.cod_store_name}**! For order **#${orderCode}** (${order.status}), you can ask me about **product prices**, **delivery times**, **parcel tracking**, or tap **Talk to Human** if you need support.`);
    if (order.status === 'Pending Confirmation') {
      buttons = [
        { id: `confirm_order:${orderCode}`, label: 'Confirm Order' },
        { id: `cancel_order:${orderCode}`, label: 'Cancel Order' },
      ];
    }
  }

  addMessage('cod', orderCode, 'bot', reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 2: CLINIC AI RECEPTIONIST ENGINE
   ========================================================================= */

export function clinicAvailableSlots(date) {
  const allSlots = ['11:30 AM', '12:00 PM', '02:30 PM', '04:00 PM', '06:00 PM', '07:30 PM'];
  const takenRows = getDb()
    .prepare("SELECT appt_time FROM clinic_appointments WHERE appt_date = ? AND status NOT IN ('Cancelled', 'Inquiry Only')")
    .all(date);
  const taken = new Set(takenRows.map((r) => r.appt_time));
  return allSlots.filter((s) => !taken.has(s));
}

function matchClinicService(text, services) {
  const lower = String(text || '').toLowerCase();
  const keywords = {
    whitening: 'Laser Teeth Whitening',
    scaling: 'Dental Scaling & Polishing',
    clean: 'Dental Scaling & Polishing',
    hydra: 'HydraFacial Glow Session',
    facial: 'HydraFacial Glow Session',
    prp: 'Hair PRP Therapy',
    hair: 'Hair PRP Therapy',
    physio: 'Physiotherapy Assessment',
    back: 'Physiotherapy Assessment',
  };
  for (const [kw, name] of Object.entries(keywords)) {
    if (lower.includes(kw)) {
      const found = services.find((s) => s.name === name);
      if (found) return found;
    }
  }
  return services.find((s) => lower.includes(s.name.toLowerCase())) || null;
}

export async function handleClinicMessage(threadId, text = '', buttonId = '') {
  const db = getDb();
  const mode = getSetting('market_mode', 'pk');
  const isUr = getSetting('lang_mode', 'en') === 'ur';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  let thread = plain(db.prepare('SELECT * FROM clinic_threads WHERE thread_id = ?').get(threadId));
  if (!thread) {
    db.prepare('INSERT INTO clinic_threads (thread_id, patient_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      threadId,
      'Walk-In Lead',
      mkt.phone_placeholder,
      'idle',
      nowStamp()
    );
    thread = plain(db.prepare('SELECT * FROM clinic_threads WHERE thread_id = ?').get(threadId));
  }

  const displayText = text.trim() || buttonId;
  addMessage('clinic', threadId, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(thread.bot_paused) === 1 && !buttonId) {
    logWebhook('clinic', 'whatsapp.patient.human_queue', 'inbound', { thread_id: threadId, message: displayText });
    return { status: 'queued_for_human' };
  }

  // Medical safety guardrail first
  if (
    containsAny(displayText, [
      'pain',
      'bleed',
      'swell',
      'infection',
      'antibiotic',
      'medicine',
      'tablet',
      'pill',
      'diagnose',
      'pregnant',
      'fever',
      'rash',
      'emergency',
      'hurt',
      'dard',
      'dawai',
      'soojan',
      'daant',
    ])
  ) {
    db.prepare('UPDATE clinic_threads SET bot_paused = 1, updated_at = ? WHERE thread_id = ?').run(nowStamp(), threadId);
    const reply = isUr
      ? "**Medical Safety Notice:** Maaf kijiye, main aik automated appointment assistant hoon aur medical mashwara, diagnosis, ya dawai prescribe nahi kar sakti.\n\nAgar shadeed dard ya emergency hai to foran qareebi hospital jayein. Warna maine **hamare doctor aur reception desk ko alert** bhej diya hai — woh aap ko abhi call kar rahe hain."
      : "**Medical Safety Notice:** I'm an automated scheduling assistant and cannot provide medical advice, diagnoses, or prescriptions.\n\nIf you are experiencing severe pain or an emergency, please visit the nearest hospital immediately. Otherwise, I have **alerted our doctor & reception desk** to call you right away.";
    addMessage('clinic', threadId, 'bot', reply, [], { guardrail: true });
    logWebhook('clinic', 'clinic.medical_guardrail_handoff', 'outbound', {
      thread_id: threadId,
      trigger_text: displayText,
      action: 'Paused AI + Escalated to Reception',
    });
    return { status: 'guardrail_handoff', reply };
  }

  const services = plainAll(db.prepare('SELECT * FROM clinic_services ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (buttonId.startsWith('confirm_appt:')) {
    const code = buttonId.slice('confirm_appt:'.length);
    db.prepare("UPDATE clinic_appointments SET status = 'Confirmed (Reminder)' WHERE booking_code = ?").run(code);
    reply = isUr
      ? `Shukriya! Aap ki appointment **#${code}** confirm ho gayi hai. Hum aap ka ${mkt.clinic_name} par intezar kareinge.`
      : `Thank you! Your appointment **#${code}** is confirmed. We'll see you at ${mkt.clinic_name}.`;
    meta = {
      card: {
        type: 'location',
        clinic_name: mkt.clinic_name,
        address: mkt.clinic_address,
        hours: mkt.clinic_hours,
        map_url: mkt.clinic_map,
      },
    };
    logWebhook('clinic', 'clinic.appointment.confirmed', 'outbound', { booking_code: code });
  } else if (buttonId.startsWith('reschedule_appt:')) {
    const code = buttonId.slice('reschedule_appt:'.length);
    const slots = clinicAvailableSlots(tomorrow);
    db.prepare(
      "UPDATE clinic_threads SET state = 'pick_slot', pending_service = COALESCE((SELECT service_name FROM clinic_appointments WHERE booking_code = ?), ''), pending_date = ?, updated_at = ? WHERE thread_id = ?"
    ).run(code, tomorrow, nowStamp(), threadId);
    db.prepare("UPDATE clinic_appointments SET status = 'Rescheduled' WHERE booking_code = ?").run(code);
    reply = isUr
      ? `Koi masla nahi! **${tomorrow}** ke liye naya available slot select karein (#${code} update karne ke liye):`
      : `No problem! Let's pick a fresh time slot for **${tomorrow}** (replacing #${code}):`;
    buttons = slots.slice(0, 4).map((slot) => ({ id: `select_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
    logWebhook('clinic', 'clinic.appointment.reschedule_started', 'inbound', { booking_code: code });
  } else if (buttonId === 'clinic_location' || containsAny(displayText, ['location', 'address', 'map', 'timing', 'hours', 'open', 'kahan', 'kidhar'])) {
    reply = isUr
      ? `**${mkt.clinic_name}** ki location aur timings neeche card mein dekhein. Kya aap slot book karna chahenge?`
      : `Here are the clinic details and directions for **${mkt.clinic_name}**. Would you like to book a visit?`;
    meta = {
      card: {
        type: 'location',
        clinic_name: mkt.clinic_name,
        address: mkt.clinic_address,
        hours: mkt.clinic_hours,
        map_url: mkt.clinic_map,
      },
    };
    buttons = [
      { id: 'clinic_book', label: 'Book Appointment' },
      { id: 'clinic_prices', label: 'View Treatment Fees' },
    ];
  } else if (
    buttonId === 'clinic_prices' ||
    (containsAny(displayText, ['price', 'fee', 'charges', 'cost', 'rate', 'kitne', 'kya hai']) &&
      !containsAny(displayText, ['book', 'slot', 'appointment', 'tomorrow', 'kal']))
  ) {
    const matched = matchClinicService(displayText, services);
    if (matched) {
      const fee = mode === 'pk' ? matched.price_pk : matched.price_intl;
      reply = isUr
        ? `**${matched.name}**\n• Specialist: ${matched.doctor}\n• Waqt: ${matched.duration_mins} mins\n• Fee: **${formatMoney(fee, mkt.currency)}**\n• Details: ${matched.notes}\n\nKya kal ke khali slots check karoon?`
        : `**${matched.name}**\n• Specialist: ${matched.doctor}\n• Duration: ${matched.duration_mins} mins\n• Fee: **${formatMoney(fee, mkt.currency)}**\n• Details: ${matched.notes}\n\nWould you like me to check open slots for tomorrow?`;
      buttons = [{ id: `select_service:${matched.id}`, label: `Book ${matched.name}` }];
    } else {
      const lines = [isUr ? `**${mkt.clinic_name}** ke verified treatment charges:` : `Here are our verified clinic fees at **${mkt.clinic_name}**:`];
      for (const s of services) {
        const fee = mode === 'pk' ? s.price_pk : s.price_intl;
        lines.push(`• **${s.name}** — ${formatMoney(fee, mkt.currency)} (${s.doctor})`);
      }
      reply = lines.join('\n');
      buttons = services.slice(0, 3).map((s) => ({ id: `select_service:${s.id}`, label: s.name }));
    }
    logWebhook('clinic', 'clinic.fees.answered', 'outbound', { service: matched?.name || 'All Services' });
  } else if (buttonId.startsWith('select_service:')) {
    const svcId = Number(buttonId.slice('select_service:'.length));
    const svc = services.find((s) => Number(s.id) === svcId);
    if (svc) {
      const slots = clinicAvailableSlots(tomorrow);
      db.prepare("UPDATE clinic_threads SET state = 'pick_slot', pending_service = ?, pending_date = ?, updated_at = ? WHERE thread_id = ?").run(
        svc.name,
        tomorrow,
        nowStamp(),
        threadId
      );
      const fee = mode === 'pk' ? svc.price_pk : svc.price_intl;
      reply = isUr
        ? `Zabardast! **${svc.name}** (${svc.doctor} — ${formatMoney(fee, mkt.currency)}).\n\n**${tomorrow}** ke live khali calendar slots:`
        : `Great choice! **${svc.name}** with **${svc.doctor}** (${formatMoney(fee, mkt.currency)}).\n\nLive open slots checked in Google Calendar for **${tomorrow}**:`;
      buttons = slots.slice(0, 4).map((slot) => ({ id: `select_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
      logWebhook('clinic', 'calendar.availability_checked', 'inbound', { service: svc.name, date: tomorrow, open_slots: slots });
    }
  } else if (buttonId.startsWith('select_slot:')) {
    const [date = tomorrow, time = '06:00 PM'] = buttonId.slice('select_slot:'.length).split('|');
    const svcName = thread.pending_service || services[0].name;
    const svc = matchClinicService(svcName, services) || services[0];
    const fee = mode === 'pk' ? svc.price_pk : svc.price_intl;
    const bookingCode = `APT-${randomInt(400, 999)}`;

    db.prepare(
      'INSERT INTO clinic_appointments (booking_code, patient_name, phone, service_name, doctor, appt_date, appt_time, fee, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).run(bookingCode, thread.patient_name, thread.phone, svc.name, svc.doctor, date, time, fee, mkt.currency, 'Booked', 'WhatsApp AI Receptionist', nowStamp());
    db.prepare("UPDATE clinic_threads SET state = 'idle', pending_service = '', updated_at = ? WHERE thread_id = ?").run(nowStamp(), threadId);

    reply = isUr
      ? `Appointment **#${bookingCode} BOOK** ho gayi hai! Clinic calendar mein slot lock kar diya gaya hai aur visit se 24 ghante pehle reminder message aa jayega.`
      : `Appointment **#${bookingCode} BOOKED**! We've added this to the clinic calendar and will send an automatic WhatsApp reminder 24h before your visit.`;
    meta = {
      card: {
        type: 'appointment',
        booking_code: bookingCode,
        patient: thread.patient_name,
        service: svc.name,
        doctor: svc.doctor,
        date,
        time,
        fee: formatMoney(fee, mkt.currency),
      },
    };
    buttons = [
      { id: `confirm_appt:${bookingCode}`, label: 'Confirm Visit' },
      { id: `reschedule_appt:${bookingCode}`, label: 'Reschedule' },
    ];
    logWebhook('clinic', 'calendar.event.created', 'outbound', { booking_code: bookingCode, service: svc.name, date, time });
  } else if (buttonId === 'clinic_book' || containsAny(displayText, ['book', 'appointment', 'slot', 'tomorrow', 'kal', 'sham', 'milega', 'visit', 'schedule'])) {
    const matched = matchClinicService(displayText, services);
    if (matched) {
      const slots = clinicAvailableSlots(tomorrow);
      db.prepare("UPDATE clinic_threads SET state = 'pick_slot', pending_service = ?, pending_date = ?, updated_at = ? WHERE thread_id = ?").run(
        matched.name,
        tomorrow,
        nowStamp(),
        threadId
      );
      const fee = mode === 'pk' ? matched.price_pk : matched.price_intl;
      reply = isUr
        ? `Main **${matched.name}** (${formatMoney(fee, mkt.currency)}) ${matched.doctor} ke sath book kar sakti hoon.\n\n**${tomorrow}** ke available slots:`
        : `I can book **${matched.name}** (${formatMoney(fee, mkt.currency)}) with **${matched.doctor}**.\n\nHere are the live available slots for **${tomorrow}**:`;
      buttons = slots.slice(0, 4).map((slot) => ({ id: `select_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
      logWebhook('clinic', 'calendar.availability_checked', 'inbound', { service: matched.name, open_slots: slots });
    } else {
      reply = isUr
        ? 'Zaroor! Aap kis treatment ke liye appointment book karna chahte hain?'
        : "I'd love to book your visit! Which treatment would you like to schedule?";
      buttons = services.slice(0, 4).map((s) => ({ id: `select_service:${s.id}`, label: s.name }));
    }
  } else {
    const sys = `You are a polite WhatsApp clinic receptionist for ${mkt.clinic_name} (${mkt.clinic_hours}, ${mkt.clinic_address}). Language style: ${isUr ? 'Roman Urdu' : 'English'}. Verified treatments: ${JSON.stringify(services)}. Currency: ${mkt.currency}. Never give medical advice. Under 65 words.`;
    const llmReply = await callLiveLlm(sys, displayText);
    reply =
      llmReply ||
      (isUr
        ? `**${mkt.clinic_name}** par message karne ka shukriya! Main aap ko treatment fees, kal ke available slots, ya clinic ki location share kar sakti hoon.`
        : `Thanks for reaching out to **${mkt.clinic_name}**! I can help you check treatment fees, view open slots for tomorrow, or share our Google Maps location.`);
    buttons = [
      { id: 'clinic_book', label: 'Book Appointment' },
      { id: 'clinic_prices', label: 'View Treatment Fees' },
      { id: 'clinic_location', label: 'Location & Timings' },
    ];
  }

  addMessage('clinic', threadId, 'bot', reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 3: MARKETING AGENCY MULTI-CLIENT LEAD QUALIFIER ENGINE
   ========================================================================= */

export async function handleAgencyMessage(leadCode, text = '', buttonId = '') {
  const db = getDb();
  const isUr = getSetting('lang_mode', 'en') === 'ur';
  const lead = plain(
    db
      .prepare(
        'SELECT l.*, c.name AS client_name, c.industry, c.routing_channel, c.currency FROM agency_leads l JOIN agency_clients c ON c.id = l.client_id WHERE l.lead_code = ?'
      )
      .get(leadCode)
  );
  if (!lead) return { error: 'Agency lead thread not found' };

  const displayText = text.trim() || buttonId;
  addMessage('agency', leadCode, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(lead.bot_paused) === 1 && !buttonId) {
    return { status: 'queued_for_human' };
  }

  let reply = '';
  let buttons = [];
  let meta = {};

  if (buttonId === `book_call:${leadCode}`) {
    db.prepare("UPDATE agency_leads SET status = 'Call Booked' WHERE lead_code = ?").run(leadCode);
    reply = isUr
      ? `**${lead.client_name}** ke sath aap ki discovery call confirm ho gayi hai! Calendar invite aur WhatsApp link bhej diya gaya hai.`
      : `Discovery call confirmed for **${lead.client_name}**! Calendar invite & WhatsApp link sent. Your assigned specialist has your full qualification summary ready.`;
    logWebhook('agency', 'agency.client_call.booked', 'outbound', { client: lead.client_name, lead_code: leadCode });
  } else if (!lead.need_answer) {
    db.prepare('UPDATE agency_leads SET need_answer = ? WHERE lead_code = ?').run(displayText, leadCode);
    reply = isUr
      ? 'Samajh gaya! Is ke liye aap ka approximate **budget range** kya hai?'
      : 'Got it! What approximate **budget range** are you allocating for this?';
    buttons =
      lead.currency === 'USD'
        ? [
            { id: 'budget:high', label: 'USD 2,000+ (Ready)' },
            { id: 'budget:mid', label: 'USD 500 – 2,000' },
            { id: 'budget:low', label: 'Under USD 500 / Just checking' },
          ]
        : [
            { id: 'budget:high', label: 'PKR 100k+ (Ready)' },
            { id: 'budget:mid', label: 'PKR 25k – 100k' },
            { id: 'budget:low', label: 'Under PKR 25k / Just checking' },
          ];
    logWebhook('agency', 'agency.lead.step1_need_captured', 'inbound', { lead_code: leadCode, need: displayText });
  } else if (!lead.budget_answer) {
    const budgetMap = {
      'budget:high': lead.currency === 'USD' ? 'USD 2,000+' : 'PKR 100k+',
      'budget:mid': lead.currency === 'USD' ? 'USD 500–2,000' : 'PKR 25k–100k',
      'budget:low': 'Under budget',
    };
    const budgetLabel = budgetMap[buttonId] || displayText;
    db.prepare('UPDATE agency_leads SET budget_answer = ? WHERE lead_code = ?').run(budgetLabel, leadCode);
    reply = isUr
      ? 'Shukriya! Akhri chota sa sawal: **aap kab tak start karne ka irada rakhte hain?**'
      : 'Thanks! Last quick question: **when are you looking to get started?**';
    buttons = [
      { id: 'timeline:urgent', label: 'This Week' },
      { id: 'timeline:month', label: 'This Month' },
      { id: 'timeline:later', label: 'Just Exploring' },
    ];
    logWebhook('agency', 'agency.lead.step2_budget_captured', 'inbound', { lead_code: leadCode, budget: budgetLabel });
  } else if (!lead.timeline_answer) {
    const timelineMap = {
      'timeline:urgent': 'This Week',
      'timeline:month': 'This Month',
      'timeline:later': 'Just Exploring',
    };
    const timelineLabel = timelineMap[buttonId] || displayText;

    let score = 45;
    const bLow = lead.budget_answer.toLowerCase();
    if (bLow.includes('100k+') || bLow.includes('2,000+') || bLow.includes('ready')) score += 35;
    else if (bLow.includes('25k') || bLow.includes('500')) score += 20;
    else score -= 15;

    if (buttonId === 'timeline:urgent' || containsAny(timelineLabel, ['week', 'now', 'urgent', 'today', 'asap'])) score += 18;
    else if (buttonId === 'timeline:month' || containsAny(timelineLabel, ['month', 'soon'])) score += 8;
    else score -= 8;

    score = Math.max(15, Math.min(98, score));
    let tier = 'Unqualified';
    let status = 'Disqualified';

    if (score >= 78) {
      tier = 'Hot';
      status = 'Routed to Client';
      reply = isUr
        ? `Zabardast, ${lead.lead_name}! Aap **${lead.client_name}** ke liye perfect match hain. Senior team ko foran alert bhej diya gaya hai — priority call book karne ke liye button dabain:`
        : `Perfect, ${lead.lead_name}! You're a great fit for **${lead.client_name}**. Tap below to lock in a priority 15-min call:`;
      buttons = [{ id: `book_call:${leadCode}`, label: 'Book Strategy Call' }];
    } else if (score >= 55) {
      tier = 'Warm';
      status = 'Nurture';
      reply = isUr
        ? `Shukriya ${lead.lead_name}! Score: **${score}/100 (WARM)**. Hum ne brochure bhej diya hai aur aap ko is haftay ke follow-up mein add kar diya hai.`
        : `Thanks ${lead.lead_name}! Score: **${score}/100 (WARM)**. We've shared our brochure and placed you in **${lead.client_name}**'s follow-up sequence for this week.`;
    } else {
      reply = isUr
        ? `Rabta karne ka shukriya, ${lead.lead_name}! Abhi **${lead.client_name}** ke packages aap ke budget se zyada hain, is liye hum ne aap ko free guide bhej di hai.`
        : `Thanks for checking in, ${lead.lead_name}! Right now **${lead.client_name}**'s minimum packages start higher than your current budget, so we've sent you our free guide instead—saving both sides time. Reach out anytime when ready!`;
    }

    meta = {
      card: {
        type: 'lead_score',
        lead_code: leadCode,
        score,
        tier,
        channel: tier === 'Hot' ? lead.routing_channel : 'Automated Nurture',
        speed: lead.response_seconds,
      },
    };

    db.prepare('UPDATE agency_leads SET timeline_answer = ?, score = ?, tier = ?, status = ? WHERE lead_code = ?').run(
      timelineLabel,
      score,
      tier,
      status,
      leadCode
    );
    logWebhook('agency', 'agency.lead.scored_and_routed', 'outbound', {
      client: lead.client_name,
      lead_code: leadCode,
      score,
      tier,
      routed_to: tier === 'Hot' ? lead.routing_channel : 'Automated Nurture',
    });
  } else {
    reply = `Lead **#${leadCode}** is already scored (**${lead.score}/100 — ${lead.tier}**) and currently marked **${lead.status}** for ${lead.client_name}.`;
  }

  addMessage('agency', leadCode, 'bot', reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 4: REAL ESTATE LEAD QUALIFIER & VIEWING ENGINE
   ========================================================================= */

export function realEstateAvailableSlots(date) {
  const allSlots = ['11:00 AM', '12:00 PM', '03:00 PM', '05:30 PM', '07:00 PM'];
  const takenRows = getDb()
    .prepare("SELECT viewing_time FROM realestate_leads WHERE viewing_date = ? AND status = 'Hot - Viewing Booked'")
    .all(date);
  const taken = new Set(takenRows.map((r) => r.viewing_time));
  return allSlots.filter((s) => !taken.has(s));
}

function matchRealEstateProperty(queryText, properties, preferredCode = '') {
  const lower = String(queryText || '').toLowerCase();
  if (lower) {
    const byKeyword = properties.find((p) => {
      const hay = `${p.prop_code} ${p.title} ${p.location} ${p.property_type} ${p.intent}`.toLowerCase();
      return lower
        .split(/\s+/)
        .some((w) => w.length >= 3 && hay.includes(w));
    });
    if (byKeyword) return byKeyword;
  }
  if (preferredCode) {
    const byCode = properties.find((p) => p.prop_code === preferredCode);
    if (byCode) return byCode;
  }
  return properties[0] || null;
}

function buildPropertyCard(prop, mode, currency) {
  const price = formatMoney(mode === 'pk' ? prop.price_pk : prop.price_intl, currency);
  return {
    type: 'property',
    prop_code: prop.prop_code,
    title: prop.title,
    property_type: prop.property_type,
    intent: prop.intent,
    location: prop.location,
    area_size: prop.area_size,
    price,
    installments: prop.installments,
    map_url: prop.map_url,
  };
}

export async function handleRealEstateMessage(leadCode, text = '', buttonId = '') {
  const db = getDb();
  const mode = getSetting('market_mode', 'pk');
  const isUr = getSetting('lang_mode', 'en') === 'ur';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  const lead = plain(db.prepare('SELECT * FROM realestate_leads WHERE lead_code = ?').get(leadCode));
  if (!lead) return { error: 'Real estate lead thread not found' };

  const displayText = text.trim() || buttonId;
  addMessage('realestate', leadCode, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(lead.bot_paused) === 1 && !buttonId) {
    logWebhook('realestate', 'whatsapp.lead.human_queue', 'inbound', { lead_code: leadCode, message: displayText });
    return { status: 'queued_for_human' };
  }

  const properties = plainAll(db.prepare('SELECT * FROM realestate_properties ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (containsAny(displayText, ['human', 'agent', 'dealer', 'call', 'manager', 'baat']) && !buttonId) {
    db.prepare("UPDATE realestate_leads SET bot_paused = 1, status = 'Human Handoff' WHERE lead_code = ?").run(leadCode);
    reply = isUr
      ? `Maine automated assistant pause kar diya hai aur **#${leadCode}** ko hamare senior property advisor ko transfer kar diya hai. **${mkt.re_agency_name}** se abhi aap ko call/WhatsApp aayegi.`
      : `I've paused automation and routed **#${leadCode}** straight to a senior property advisor at **${mkt.re_agency_name}**. An agent will follow up with you right away.`;
    logWebhook('realestate', 'realestate.human_handoff_triggered', 'outbound', { lead_code: leadCode });
    addMessage('realestate', leadCode, 'bot', reply, [], {});
    return { status: 'ok', reply };
  }

  if (buttonId.startsWith('re_book_slot:')) {
    const [date = tomorrow, time = '03:00 PM'] = buttonId.slice('re_book_slot:'.length).split('|');
    const prop = matchRealEstateProperty('', properties, lead.property_code);
    const nextScore = Math.max(Number(lead.score || 0), 90);
    db.prepare(
      "UPDATE realestate_leads SET viewing_date = ?, viewing_time = ?, score = ?, tier = 'Hot', status = 'Hot - Viewing Booked', property_code = ? WHERE lead_code = ?"
    ).run(date, time, nextScore, prop?.prop_code || lead.property_code, leadCode);

    reply = isUr
      ? `Site visit **BOOK** ho gayi hai! Aap ki property viewing **${date} ko ${time}** ke liye lock kar di gayi hai.`
      : `Property viewing **BOOKED**! Your private tour is confirmed for **${date} at ${time}**.`;
    if (prop) {
      meta = {
        card: {
          type: 'viewing',
          lead_code: leadCode,
          property_title: prop.title,
          location: prop.location,
          date,
          time,
          map_url: prop.map_url,
        },
      };
    }
    logWebhook('realestate', 'realestate.viewing.booked', 'outbound', {
      lead_code: leadCode,
      property_code: prop?.prop_code,
      date,
      time,
      score: nextScore,
    });
  } else if (buttonId.startsWith('re_book_viewing:')) {
    const propCode = buttonId.slice('re_book_viewing:'.length);
    const prop = matchRealEstateProperty('', properties, propCode);
    if (prop) {
      db.prepare('UPDATE realestate_leads SET property_code = ? WHERE lead_code = ?').run(prop.prop_code, leadCode);
    }
    const slots = realEstateAvailableSlots(tomorrow);
    reply = isUr
      ? `Zaroor! **${prop?.title || 'Property'}** visit ke liye **${tomorrow}** ke available viewing slots select karein:`
      : `Great! Here are the available site-viewing slots for **${prop?.title || 'this property'}** on **${tomorrow}**:`;
    buttons = slots.slice(0, 4).map((slot) => ({ id: `re_book_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
    logWebhook('realestate', 'realestate.viewing_slots_checked', 'inbound', { prop_code: prop?.prop_code, open_slots: slots });
  } else if (buttonId.startsWith('re_show_prop:')) {
    const propCode = buttonId.slice('re_show_prop:'.length);
    const prop = matchRealEstateProperty('', properties, propCode);
    if (prop) {
      db.prepare('UPDATE realestate_leads SET property_code = ? WHERE lead_code = ?').run(prop.prop_code, leadCode);
      meta = { card: buildPropertyCard(prop, mode, mkt.currency) };
      reply = isUr
        ? `Yeh rahi **${prop.title}** ki mukammal detail, qeemat, aur Google Maps location:`
        : `Here are the verified specs, pricing, and map pin for **${prop.title}**:`;
      buttons = [{ id: `re_book_viewing:${prop.prop_code}`, label: 'Book Property Viewing' }];
      logWebhook('realestate', 'realestate.property_card_sent', 'outbound', { lead_code: leadCode, prop_code: prop.prop_code });
    }
  } else if (
    containsAny(displayText, [
      'price',
      'qeemat',
      'kitne',
      'villa',
      'plot',
      'apartment',
      'commercial',
      'office',
      'marla',
      'kanal',
      'sqft',
      'dha',
      'bahria',
      'gulberg',
      'marina',
      'downtown',
      'canary',
      'map',
      'installment',
    ]) &&
    !lead.location_answer &&
    !buttonId
  ) {
    const prop = matchRealEstateProperty(displayText, properties, lead.property_code);
    if (prop) {
      db.prepare("UPDATE realestate_leads SET property_code = ?, intent_answer = CASE WHEN intent_answer = '' THEN ? ELSE intent_answer END WHERE lead_code = ?").run(
        prop.prop_code,
        prop.intent,
        leadCode
      );
      meta = { card: buildPropertyCard(prop, mode, mkt.currency) };
      reply = isUr
        ? `Yeh rahi **${prop.title}** ki tafseel (${prop.highlights}). Kya aap is property ki **site visit book** karna chahenge ya budget share kareinge?`
        : `Here is our matching listing: **${prop.title}** (${prop.highlights}). Would you like to book a viewing or share your preferred location/budget?`;
      buttons = [
        { id: `re_book_viewing:${prop.prop_code}`, label: 'Book Property Viewing' },
        { id: 're_loc:custom', label: `Other Areas in ${mkt.re_city}` },
      ];
      logWebhook('realestate', 'realestate.property_matched', 'outbound', { lead_code: leadCode, prop_code: prop.prop_code });
    }
  } else if (!lead.intent_answer) {
    const intentMap = {
      're_intent:buy': 'Buy Home / Apartment',
      're_intent:invest': 'Investment / Plot',
      're_intent:rent': 'Commercial / Rental',
    };
    const intentLabel = intentMap[buttonId] || displayText;
    db.prepare('UPDATE realestate_leads SET intent_answer = ? WHERE lead_code = ?').run(intentLabel, leadCode);
    reply = isUr
      ? `Samajh gaya (**${intentLabel}**)! Aap kis **area / society** mein property dekh rahe hain?`
      : `Got it (**${intentLabel}**)! Which **location or community** do you prefer?`;
    buttons = mkt.re_locations.slice(0, 3).map((loc) => ({ id: `re_loc:${loc}`, label: loc }));
    logWebhook('realestate', 'realestate.step1_intent_captured', 'inbound', { lead_code: leadCode, intent: intentLabel });
  } else if (!lead.location_answer) {
    const locLabel = buttonId.startsWith('re_loc:') ? (buttonId === 're_loc:custom' ? mkt.re_locations[0] : buttonId.slice('re_loc:'.length)) : displayText;
    db.prepare('UPDATE realestate_leads SET location_answer = ? WHERE lead_code = ?').run(locLabel, leadCode);
    reply = isUr
      ? `**${locLabel}** behtareen choice hai! Aap ka approximate **budget range** kya hai?`
      : `**${locLabel}** is a strong area! What is your approximate **budget range**?`;
    buttons =
      mode === 'intl'
        ? [
            { id: 're_budget:high', label: 'USD 400k+ (Cash / Pre-Approved)' },
            { id: 're_budget:mid', label: 'USD 150k – 400k' },
            { id: 're_budget:low', label: 'Under USD 150k / Exploring' },
          ]
        : [
            { id: 're_budget:high', label: 'PKR 2.5Cr+ (Cash Ready)' },
            { id: 're_budget:mid', label: 'PKR 1Cr – 2.5Cr (Installments)' },
            { id: 're_budget:low', label: 'Under PKR 80 Lac / Exploring' },
          ];
    logWebhook('realestate', 'realestate.step2_location_captured', 'inbound', { lead_code: leadCode, location: locLabel });
  } else if (!lead.budget_answer) {
    const budgetMap = {
      're_budget:high': mode === 'intl' ? 'USD 400k+ (Cash)' : 'PKR 2.5Cr+ (Cash Ready)',
      're_budget:mid': mode === 'intl' ? 'USD 150k–400k' : 'PKR 1Cr–2.5Cr (Installments)',
      're_budget:low': 'Under budget / Exploring',
    };
    const budgetLabel = budgetMap[buttonId] || displayText;
    const bLow = budgetLabel.toLowerCase();

    let score = 50;
    if (buttonId === 're_budget:high' || containsAny(bLow, ['2.5cr', '400k', '500k', 'cash', 'ready', 'crore'])) score += 38;
    else if (buttonId === 're_budget:mid' || containsAny(bLow, ['1cr', '150k', 'installment', 'mortgage'])) score += 20;
    else score -= 18;

    if (containsAny(lead.intent_answer, ['buy', 'invest', 'home', 'plot', 'villa', 'apartment'])) score += 6;
    score = Math.max(20, Math.min(96, score));

    const matchedProp = matchRealEstateProperty(`${lead.location_answer} ${lead.intent_answer}`, properties, lead.property_code);
    let tier = 'Unqualified';
    let status = 'Unqualified';

    if (score >= 78) {
      tier = 'Hot';
      status = 'Hot - Ready for Agent';
      const slots = realEstateAvailableSlots(tomorrow);
      reply = isUr
        ? `Zabardast, ${lead.lead_name}! Score: **${score}/100 (HOT BUYER)**.\n\nAap ke budget aur area (**${lead.location_answer}**) ke mutabiq best option neeche hai. Site visit book karne ke liye slot select karein:`
        : `Great news, ${lead.lead_name}! Lead Score: **${score}/100 (HOT BUYER)**.\n\nBased on **${lead.location_answer}** and your budget, here is our top match. Pick a time to tour it tomorrow:`;
      if (matchedProp) meta = { card: buildPropertyCard(matchedProp, mode, mkt.currency) };
      buttons = slots.slice(0, 3).map((slot) => ({ id: `re_book_slot:${tomorrow}|${slot}`, label: `Book Viewing ${slot}` }));
    } else if (score >= 55) {
      tier = 'Warm';
      status = 'Warm - Nurture';
      reply = isUr
        ? `Shukriya ${lead.lead_name}! Score: **${score}/100 (WARM)**. Yeh rahi installment plan ke sath matching property — agar visit karna ho to neeche button dabain:`
        : `Thanks ${lead.lead_name}! Lead Score: **${score}/100 (WARM)**. Here is an installment-friendly option matching **${lead.location_answer}**:`;
      if (matchedProp) {
        meta = { card: buildPropertyCard(matchedProp, mode, mkt.currency) };
        buttons = [{ id: `re_book_viewing:${matchedProp.prop_code}`, label: 'Book Property Viewing' }];
      }
    } else {
      reply = isUr
        ? `Rabta karne ka shukriya, ${lead.lead_name}! Score: **${score}/100**. Abhi hamari prime listings aap ke budget se zyada hain — hum ne aap ko quarterly market guide mein add kar diya hai.`
        : `Thanks for inquiring, ${lead.lead_name}! Score: **${score}/100**. Our active listings in **${lead.location_answer}** start above your target budget, so we've sent our installment starter guide without booking an advisor call.`;
    }

    db.prepare('UPDATE realestate_leads SET budget_answer = ?, property_code = ?, score = ?, tier = ?, status = ? WHERE lead_code = ?').run(
      budgetLabel,
      matchedProp?.prop_code || lead.property_code,
      score,
      tier,
      status,
      leadCode
    );
    logWebhook('realestate', 'realestate.lead.scored', 'outbound', {
      lead_code: leadCode,
      score,
      tier,
      matched_property: matchedProp?.prop_code || null,
      status,
    });
  } else {
    const prop = matchRealEstateProperty(displayText, properties, lead.property_code);
    const sys = `You are a concise WhatsApp real estate assistant for ${mkt.re_agency_name} (Currency: ${mkt.currency}, Language: ${isUr ? 'Roman Urdu' : 'English'}). Top listings: ${JSON.stringify(properties)}. Lead status: ${lead.status}. Under 65 words.`;
    const llmReply = await callLiveLlm(sys, displayText);
    reply =
      llmReply ||
      (isUr
        ? `Lead **#${leadCode}** (${lead.score}/100 — ${lead.tier}) abhi **${lead.status}** par hai. Kya aap koi aur property dekhna ya viewing book karna chahte hain?`
        : `Lead **#${leadCode}** (${lead.score}/100 — ${lead.tier}) is currently **${lead.status}**. Would you like to tour ${prop?.title || 'this property'}?`);
    if (prop && lead.status !== 'Hot - Viewing Booked') {
      buttons = [{ id: `re_book_viewing:${prop.prop_code}`, label: 'Book Property Viewing' }];
    }
  }

  addMessage('realestate', leadCode, 'bot', reply, buttons, meta);
  return { status: 'ok', reply };
}
