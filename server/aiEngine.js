import {
  addMessage,
  currentWorkspaceId,
  effectiveMarketConfig,
  formatMoney,
  getDb,
  getSecretSetting,
  getSetting,
  logWebhook,
  nowStamp,
  plain,
  plainAll,
  tomorrowDate,
} from './db.js';
import { searchKnowledgeBase } from './kb.js';
import { trackParcel } from './couriers.js';
import { dispatchAlert } from './connectors.js';
import { createPaymentLink, evaluateCodOrderRisk, markPaymentLinkPaid, recordBuyerRiskOutcome } from './payments.js';
import { createGoogleCalendarEvent, syncRowToGoogleSheet } from './googleSync.js';

async function answerFromKnowledgeBase(niche, queryText, isUr, baseSystemPrompt) {
  const hits = searchKnowledgeBase(niche, queryText, 2);
  const isUrduScript = getSetting('lang_mode', 'en') === 'ur-script';
  if (hits.length > 0 && hits[0].score >= 0.45) {
    const context = hits.map((h) => `[${h.title}]\n${h.snippet}`).join('\n\n');
    const llmReply = await callLiveLlm(
      `${baseSystemPrompt}\nUse ONLY the verified Knowledge Base context below:\n${context}`,
      queryText
    );
    const reply =
      llmReply ||
      (isUrduScript
        ? `مصدقہ معلومات (**${hits[0].title}**):\n${hits[0].snippet}`
        : isUr
          ? `**${hits[0].title}** ke mutabiq:\n${hits[0].snippet}`
          : `From **${hits[0].title}**:\n${hits[0].snippet}`);
    logWebhook(niche, 'kb.bm25_retrieved', 'outbound', {
      query: queryText,
      doc_code: hits[0].doc_code,
      title: hits[0].title,
      bm25_score: hits[0].score,
    });
    return {
      reply,
      meta: {
        card: {
          type: 'kb_answer',
          doc_code: hits[0].doc_code,
          title: hits[0].title,
          score: hits[0].score,
          snippet: hits[0].snippet,
        },
      },
    };
  }
  const llmReply = await callLiveLlm(baseSystemPrompt, queryText);
  return llmReply ? { reply: llmReply, meta: {} } : null;
}

function localizeUrduPhrases(text) {
  let out = String(text || '');
  const map = [
    ['Assalam-o-Alaikum', 'وعلیکم السلام'],
    ['Zaroor!', 'جی بالکل!'],
    ['Shukriya', 'شکریہ'],
    ['shukriya', 'شکریہ'],
    ['confirm ho gaya hai', 'کنفرم ہو گیا ہے'],
    ['confirm karne ke liye', 'کنفرم کرنے کے لیے'],
    ['aap ka order', 'آپ کا آرڈر'],
    ['Aap ka order', 'آپ کا آرڈر'],
    ['Order', 'آرڈر'],
    ['Maine automated bot pause kar diya hai', 'خودکار بوٹ عارضی طور پر روک دیا گیا ہے'],
    ['Maine automated assistant pause kar diya hai', 'خودکار اسسٹنٹ عارضی طور پر روک دیا گیا ہے'],
    ['abhi aap se rabta', 'جلد آپ سے رابطہ'],
    ['team member rabta karega', 'ٹیم ممبر جلد رابطہ کرے گا'],
    ['Medical Advisory:', 'طبی انتباہ:'],
    ['khush amdeed', 'خوش آمدید'],
    ['Book ho gayi hai', 'بک ہو گئی ہے'],
    ['BOOK ho gaya hai', 'بک ہو گیا ہے'],
    ['confirm ho gayi hai', 'کنفرم ہو گئی ہے'],
    ['Hum aap ka intezar kareinge!', 'ہم آپ کے منتظر رہیں گے!'],
    ['live courier tracking', 'لائیو کوریئر ٹریکنگ'],
    ['Current Hub:', 'موجودہ ہب:'],
    ['Estimated Delivery:', 'متوقع ترسیل:'],
    ['available hain', 'دستیاب ہیں'],
    ['select karein', 'منتخب کریں'],
    ['neeche option chunein', 'نیچے آپشن منتخب کریں'],
  ];
  for (const [src, dest] of map) {
    out = out.split(src).join(dest);
  }
  return out;
}

function addLocalizedBotMessage(niche, threadId, reply, buttons = [], meta = {}) {
  const langMode = getSetting('lang_mode', 'en');
  const finalReply = langMode === 'ur-script' && !/[\u0600-\u06FF]/.test(reply) ? localizeUrduPhrases(reply) : reply;
  addMessage(niche, threadId, 'bot', finalReply, buttons, meta);
  return finalReply;
}

function containsAny(haystack, needles) {
  const lower = String(haystack || '').toLowerCase();
  return needles.some((needle) => lower.includes(needle.toLowerCase()));
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getActiveAiCredentials() {
  const provider = getSetting('ai_provider', 'demo');
  const envKey = provider === 'gemini' ? process.env.GEMINI_API_KEY : provider === 'openai' ? process.env.OPENAI_API_KEY : '';
  const apiKey = (getSecretSetting('ai_api_key', '') || envKey || '').trim();
  if (provider === 'demo' || !apiKey) return null;
  return { provider, apiKey };
}

export async function callLiveLlm(systemPrompt, userPrompt) {
  const creds = getActiveAiCredentials();
  if (!creds) return null;
  const { provider, apiKey } = creds;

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
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();

  const order = plain(db.prepare('SELECT * FROM cod_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, orderCode));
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
    .prepare("SELECT meta FROM messages WHERE workspace_id = ? AND niche = 'cod' AND thread_id = ? AND sender = 'bot' ORDER BY id DESC LIMIT 1")
    .get(wsId, orderCode);
  let lastMeta = {};
  try {
    lastMeta = lastBot?.meta ? JSON.parse(lastBot.meta) : {};
  } catch {
    lastMeta = {};
  }

  if (buttonId.startsWith('pay_link:')) {
    const linkCode = buttonId.slice('pay_link:'.length);
    const payRes = markPaymentLinkPaid(linkCode, 'whatsapp.button_click');
    if (payRes.error) return { error: payRes.error };
    return { status: 'paid', link: payRes.link, reply: 'Payment verified!' };
  }

  if (buttonId.startsWith('confirm_order:')) {
    const paidDeposit = db
      .prepare("SELECT * FROM payment_links WHERE workspace_id = ? AND niche = 'cod' AND thread_id = ? AND status = 'Paid'")
      .get(wsId, orderCode);
    const risk = evaluateCodOrderRisk({
      phone: order.phone,
      customer_name: order.customer_name,
      city: order.city,
      amount: order.amount,
      currency: order.currency,
    });

    if (risk.require_deposit && !paidDeposit) {
      db.prepare("UPDATE cod_orders SET status = 'Awaiting Deposit' WHERE workspace_id = ? AND order_code = ?").run(wsId, orderCode);
      const link = createPaymentLink({
        niche: 'cod',
        thread_id: orderCode,
        customer_name: order.customer_name,
        phone: order.phone,
        title: `COD Anti-RTO Shipping Deposit (#${orderCode})`,
        total_amount: order.amount,
        deposit_amount: risk.deposit_amount,
        currency: order.currency,
        send_to_chat: false,
      });
      const depFmt = formatMoney(link.deposit_amount, link.currency);
      const totFmt = formatMoney(link.total_amount, link.currency);
      reply =
        langMode === 'ur-script'
          ? `آرڈر **#${orderCode}** کی حتمی روانگی سے قبل **Anti-RTO تحفظ** کے تحت صرف **${depFmt}** شپنگ ایڈوانس درکار ہے (باقی رقم کیش آن ڈیلیوری ہوگی)۔ وجہ: ${risk.reason}`
          : isUr
            ? `Order **#${orderCode}** ko dispatch karne se pehle **Anti-RTO Verification** ke liye sirf **${depFmt}** advance deposit required hai (${risk.reason}). Baqi cash par deliver hoga:`
            : `To protect against repeat COD returns (*${risk.reason}*), Order **#${orderCode}** requires a quick **${depFmt}** shipping deposit *(balance Cash on Delivery of ${totFmt})*. Complete below to dispatch immediately:`;
      buttons = [{ id: `pay_link:${link.link_code}`, label: `Pay ${depFmt} Deposit (${link.gateway.split(' ')[0]})` }];
      meta = {
        card: {
          type: 'payment_link',
          link_code: link.link_code,
          title: link.title,
          deposit_amount: depFmt,
          total_amount: totFmt,
          gateway: link.gateway,
          pay_url: link.pay_url,
          status: 'Pending',
        },
      };
      logWebhook('cod', 'cod.anti_rto_deposit_requested', 'outbound', {
        order_code: orderCode,
        risk_score: risk.risk_score,
        risk_tier: risk.risk_tier,
        deposit_amount: link.deposit_amount,
        link_code: link.link_code,
      });
      reply = addLocalizedBotMessage('cod', orderCode, reply, buttons, meta);
      return { status: 'awaiting_deposit', risk, link, reply };
    }

    const tracking =
      order.tracking_code === 'PENDING' || order.tracking_code === 'CART-DROP'
        ? (mode === 'pk' ? 'PX-' : 'AX-') + randomInt(100000, 999999)
        : order.tracking_code;
    db.prepare("UPDATE cod_orders SET status = 'COD-Confirmed', tracking_code = ?, rto_saved = 0 WHERE workspace_id = ? AND order_code = ?").run(
      tracking,
      wsId,
      orderCode
    );
    await syncRowToGoogleSheet({
      niche: 'cod',
      record_type: 'cod_order_confirmed',
      row: { order_code: orderCode, customer: order.customer_name, city: order.city, amount: order.amount, tracking_code: tracking },
    });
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
    db.prepare("UPDATE cod_orders SET status = 'Cancelled (Saved RTO)', rto_saved = ? WHERE workspace_id = ? AND order_code = ?").run(saved, wsId, orderCode);
    recordBuyerRiskOutcome(order.phone, order.customer_name, 'rto', `Cancelled COD order #${orderCode}`);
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
    addLocalizedBotMessage('cod', orderCode, reply, [], { awaiting_address: true });
    logWebhook('cod', 'whatsapp.address_edit_requested', 'outbound', { order_code: orderCode });
    return { status: 'ok', reply };
  } else if (buttonId.startsWith('cancel_reason:')) {
    reply = isUr
      ? 'Feedback ka shukriya! Jab bhi dobara order karna ho, yahan message kar dein.'
      : "Thank you for the feedback! If you'd like to reorder anytime, just message us here.";
    logWebhook('cod', 'whatsapp.cancel_feedback', 'inbound', { order_code: orderCode, reason: displayText });
  } else if (lastMeta.awaiting_address) {
    db.prepare('UPDATE cod_orders SET address = ? WHERE workspace_id = ? AND order_code = ?').run(displayText, wsId, orderCode);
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
      "UPDATE cod_orders SET bot_paused = 1, status = CASE WHEN status = 'Pending Confirmation' THEN 'Human Handoff' ELSE status END WHERE workspace_id = ? AND order_code = ?"
    ).run(wsId, orderCode);
    reply = isUr
      ? `Maine automated bot pause kar diya hai aur **#${orderCode}** ko seedha hamare senior support agent ko forward kar diya hai. ${mkt.cod_store_name} se abhi team member rabta karega.`
      : `I've paused the automated assistant and routed **#${orderCode}** directly to a senior human support agent. Someone from ${mkt.cod_store_name} will reply right here shortly.`;
    logWebhook('cod', 'whatsapp.human_handoff_triggered', 'outbound', {
      order_code: orderCode,
      reason: 'Customer requested human / escalated',
    });
    await dispatchAlert({
      event_type: 'human_handoff',
      niche: 'cod',
      title: `COD Human Handoff — #${orderCode}`,
      message: `${order.customer_name} (${order.city}) escalated order #${orderCode}: "${displayText}"`,
      metadata: { order_code: orderCode, customer: order.customer_name, city: order.city },
    });
  } else if (
    containsAny(displayText, ['track', 'where', 'parcel', 'status', 'kahan', 'dispatch', 'courier']) &&
    !containsAny(displayText, ['open parcel', 'exchange', 'policy', 'refund'])
  ) {
    const trackInfo = await trackParcel(order.courier, order.tracking_code, {
      status: order.status,
      city: order.city,
    });
    reply = isUr
      ? `Order **#${orderCode}** ki live courier tracking (${trackInfo.courier}):\n• Item: ${order.product_name}\n• Status: **${trackInfo.status}**\n• Hub / Location: ${trackInfo.current_location}\n• Estimated Delivery: **${trackInfo.eta}**`
      : `Here is your live **${trackInfo.courier}** tracking update for **#${orderCode}**:\n• Item: ${order.product_name}\n• Status: **${trackInfo.status}**\n• Current Hub: ${trackInfo.current_location}\n• Estimated Delivery: **${trackInfo.eta}**`;
    meta = {
      card: {
        type: 'tracking',
        order_code: orderCode,
        courier: trackInfo.courier,
        tracking_code: trackInfo.tracking_code,
        status: trackInfo.status,
        city: order.city,
        current_location: trackInfo.current_location,
        eta: trackInfo.eta,
        provider_mode: trackInfo.provider_mode,
      },
    };
    if (order.status === 'Pending Confirmation' || order.status === 'Abandoned Cart') {
      buttons = [{ id: `confirm_order:${orderCode}`, label: 'Confirm Order Now' }];
    }
    logWebhook('cod', 'courier.tracking.lookup', 'inbound', {
      order_code: orderCode,
      courier: trackInfo.courier,
      tracking: trackInfo.tracking_code,
      location: trackInfo.current_location,
    });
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
    ]) &&
    !containsAny(displayText, ['open parcel', 'exchange', 'policy', 'refund'])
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
    const kb = await answerFromKnowledgeBase('cod', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `**${mkt.cod_store_name}** par message karne ka shukriya! Order **#${orderCode}** (${order.status}) ke liye aap **price**, **delivery charges**, **parcel tracking** pooch sakte hain ya **Talk to Human** likh sakte hain.`
        : `Thanks for messaging **${mkt.cod_store_name}**! For order **#${orderCode}** (${order.status}), you can ask me about **product prices**, **delivery times**, **parcel tracking**, or tap **Talk to Human** if you need support.`;
    }
    if (order.status === 'Pending Confirmation') {
      buttons = [
        { id: `confirm_order:${orderCode}`, label: 'Confirm Order' },
        { id: `cancel_order:${orderCode}`, label: 'Cancel Order' },
      ];
    }
  }

  reply = addLocalizedBotMessage('cod', orderCode, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 2: CLINIC AI RECEPTIONIST ENGINE
   ========================================================================= */

export function clinicAvailableSlots(date) {
  const allSlots = ['11:30 AM', '12:00 PM', '02:30 PM', '04:00 PM', '06:00 PM', '07:30 PM'];
  const takenRows = getDb()
    .prepare("SELECT appt_time FROM clinic_appointments WHERE workspace_id = ? AND appt_date = ? AND status NOT IN ('Cancelled', 'Inquiry Only')")
    .all(currentWorkspaceId(), date);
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
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  let thread = plain(db.prepare('SELECT * FROM clinic_threads WHERE workspace_id = ? AND thread_id = ?').get(wsId, threadId));
  if (!thread) {
    db.prepare('INSERT INTO clinic_threads (workspace_id, thread_id, patient_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      wsId,
      threadId,
      'Walk-In Lead',
      mkt.phone_placeholder,
      'idle',
      nowStamp()
    );
    thread = plain(db.prepare('SELECT * FROM clinic_threads WHERE workspace_id = ? AND thread_id = ?').get(wsId, threadId));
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
    db.prepare('UPDATE clinic_threads SET bot_paused = 1, updated_at = ? WHERE workspace_id = ? AND thread_id = ?').run(nowStamp(), wsId, threadId);
    const reply = isUr
      ? "**Medical Safety Notice:** Maaf kijiye, main aik automated appointment assistant hoon aur medical mashwara, diagnosis, ya dawai prescribe nahi kar sakti.\n\nAgar shadeed dard ya emergency hai to foran qareebi hospital jayein. Warna maine **hamare doctor aur reception desk ko alert** bhej diya hai — woh aap ko abhi call kar rahe hain."
      : "**Medical Safety Notice:** I'm an automated scheduling assistant and cannot provide medical advice, diagnoses, or prescriptions.\n\nIf you are experiencing severe pain or an emergency, please visit the nearest hospital immediately. Otherwise, I have **alerted our doctor & reception desk** to call you right away.";
    addLocalizedBotMessage('clinic', threadId, reply, [], { guardrail: true });
    logWebhook('clinic', 'clinic.medical_guardrail_handoff', 'outbound', {
      thread_id: threadId,
      trigger_text: displayText,
      action: 'Paused AI + Escalated to Reception',
    });
    await dispatchAlert({
      event_type: 'medical_guardrail',
      niche: 'clinic',
      title: `Medical Guardrail Triggered — Thread ${threadId}`,
      message: `Patient ${thread.patient_name} mentioned clinical keywords ("${displayText}"). AI paused and escalated to front-desk doctor review.`,
      metadata: { thread_id: threadId, trigger_text: displayText },
    });
    return { status: 'guardrail_handoff', reply };
  }

  const services = plainAll(db.prepare('SELECT * FROM clinic_services ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (buttonId.startsWith('confirm_appt:')) {
    const code = buttonId.slice('confirm_appt:'.length);
    db.prepare("UPDATE clinic_appointments SET status = 'Confirmed (Reminder)' WHERE workspace_id = ? AND booking_code = ?").run(wsId, code);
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
      "UPDATE clinic_threads SET state = 'pick_slot', pending_service = COALESCE((SELECT service_name FROM clinic_appointments WHERE workspace_id = ? AND booking_code = ?), ''), pending_date = ?, updated_at = ? WHERE workspace_id = ? AND thread_id = ?"
    ).run(wsId, code, tomorrow, nowStamp(), wsId, threadId);
    db.prepare("UPDATE clinic_appointments SET status = 'Rescheduled' WHERE workspace_id = ? AND booking_code = ?").run(wsId, code);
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
      db.prepare("UPDATE clinic_threads SET state = 'pick_slot', pending_service = ?, pending_date = ?, updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(
        svc.name,
        tomorrow,
        nowStamp(),
        wsId,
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
      'INSERT INTO clinic_appointments (workspace_id, booking_code, patient_name, phone, service_name, doctor, appt_date, appt_time, fee, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).run(wsId, bookingCode, thread.patient_name, thread.phone, svc.name, svc.doctor, date, time, fee, mkt.currency, 'Booked', 'WhatsApp AI Receptionist', nowStamp());
    db.prepare("UPDATE clinic_threads SET state = 'idle', pending_service = '', updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(nowStamp(), wsId, threadId);
    await createGoogleCalendarEvent({
      niche: 'clinic',
      title: `${svc.name} (${svc.doctor})`,
      date,
      time,
      customer_name: thread.patient_name,
      duration_mins: svc.duration_mins,
    });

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
      db.prepare("UPDATE clinic_threads SET state = 'pick_slot', pending_service = ?, pending_date = ?, updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(
        matched.name,
        tomorrow,
        nowStamp(),
        wsId,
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
    const kb = await answerFromKnowledgeBase('clinic', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `**${mkt.clinic_name}** par message karne ka shukriya! Main aap ko treatment fees, kal ke available slots, ya clinic ki location share kar sakti hoon.`
        : `Thanks for reaching out to **${mkt.clinic_name}**! I can help you check treatment fees, view open slots for tomorrow, or share our Google Maps location.`;
    }
    buttons = [
      { id: 'clinic_book', label: 'Book Appointment' },
      { id: 'clinic_prices', label: 'View Treatment Fees' },
      { id: 'clinic_location', label: 'Location & Timings' },
    ];
  }

  reply = addLocalizedBotMessage('clinic', threadId, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 3: MARKETING AGENCY MULTI-CLIENT LEAD QUALIFIER ENGINE
   ========================================================================= */

export async function handleAgencyMessage(leadCode, text = '', buttonId = '') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const lead = plain(
    db
      .prepare(
        'SELECT l.*, c.name AS client_name, c.industry, c.routing_channel, c.currency FROM agency_leads l JOIN agency_clients c ON c.id = l.client_id WHERE l.workspace_id = ? AND l.lead_code = ?'
      )
      .get(wsId, leadCode)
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
    db.prepare("UPDATE agency_leads SET status = 'Call Booked' WHERE workspace_id = ? AND lead_code = ?").run(wsId, leadCode);
    reply = isUr
      ? `**${lead.client_name}** ke sath aap ki discovery call confirm ho gayi hai! Calendar invite aur WhatsApp link bhej diya gaya hai.`
      : `Discovery call confirmed for **${lead.client_name}**! Calendar invite & WhatsApp link sent. Your assigned specialist has your full qualification summary ready.`;
    logWebhook('agency', 'agency.client_call.booked', 'outbound', { client: lead.client_name, lead_code: leadCode });
  } else if (!lead.need_answer) {
    db.prepare('UPDATE agency_leads SET need_answer = ? WHERE workspace_id = ? AND lead_code = ?').run(displayText, wsId, leadCode);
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
    db.prepare('UPDATE agency_leads SET budget_answer = ? WHERE workspace_id = ? AND lead_code = ?').run(budgetLabel, wsId, leadCode);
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

    db.prepare('UPDATE agency_leads SET timeline_answer = ?, score = ?, tier = ?, status = ? WHERE workspace_id = ? AND lead_code = ?').run(
      timelineLabel,
      score,
      tier,
      status,
      wsId,
      leadCode
    );
    if (tier === 'Hot') {
      await syncRowToGoogleSheet({
        niche: 'agency',
        record_type: 'hot_agency_lead',
        row: { lead_code: leadCode, client: lead.client_name, lead_name: lead.lead_name, score, status },
      });
    }
    logWebhook('agency', 'agency.lead.scored_and_routed', 'outbound', {
      client: lead.client_name,
      lead_code: leadCode,
      score,
      tier,
      routed_to: tier === 'Hot' ? lead.routing_channel : 'Automated Nurture',
    });
    if (tier === 'Hot') {
      await dispatchAlert({
        event_type: 'hot_lead',
        niche: 'agency',
        title: `Hot Agency Lead — ${lead.client_name} (${score}/100)`,
        message: `${lead.business_name} scored ${score}/100 and is ready for a strategy call via ${lead.routing_channel}.`,
        metadata: { lead_code: leadCode, score, tier },
      });
    }
  } else {
    reply = `Lead **#${leadCode}** is already scored (**${lead.score}/100 — ${lead.tier}**) and currently marked **${lead.status}** for ${lead.client_name}.`;
  }

  reply = addLocalizedBotMessage('agency', leadCode, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 4: REAL ESTATE LEAD QUALIFIER & VIEWING ENGINE
   ========================================================================= */

export function realEstateAvailableSlots(date) {
  const allSlots = ['11:00 AM', '12:00 PM', '03:00 PM', '05:30 PM', '07:00 PM'];
  const takenRows = getDb()
    .prepare("SELECT viewing_time FROM realestate_leads WHERE workspace_id = ? AND viewing_date = ? AND status = 'Hot - Viewing Booked'")
    .all(currentWorkspaceId(), date);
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
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  const lead = plain(db.prepare('SELECT * FROM realestate_leads WHERE workspace_id = ? AND lead_code = ?').get(wsId, leadCode));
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
    db.prepare("UPDATE realestate_leads SET bot_paused = 1, status = 'Human Handoff' WHERE workspace_id = ? AND lead_code = ?").run(wsId, leadCode);
    reply = isUr
      ? `Maine automated assistant pause kar diya hai aur **#${leadCode}** ko hamare senior property advisor ko transfer kar diya hai. **${mkt.re_agency_name}** se abhi aap ko call/WhatsApp aayegi.`
      : `I've paused automation and routed **#${leadCode}** straight to a senior property advisor at **${mkt.re_agency_name}**. An agent will follow up with you right away.`;
    logWebhook('realestate', 'realestate.human_handoff_triggered', 'outbound', { lead_code: leadCode });
    await dispatchAlert({
      event_type: 'human_handoff',
      niche: 'realestate',
      title: `Real Estate Advisor Handoff — #${leadCode}`,
      message: `${lead.lead_name} requested a property advisor on #${leadCode}: "${displayText}"`,
      metadata: { lead_code: leadCode },
    });
    addLocalizedBotMessage('realestate', leadCode, reply, [], {});
    return { status: 'ok', reply };
  }

  if (buttonId.startsWith('re_book_slot:')) {
    const [date = tomorrow, time = '03:00 PM'] = buttonId.slice('re_book_slot:'.length).split('|');
    const prop = matchRealEstateProperty('', properties, lead.property_code);
    const nextScore = Math.max(Number(lead.score || 0), 90);
    db.prepare(
      "UPDATE realestate_leads SET viewing_date = ?, viewing_time = ?, score = ?, tier = 'Hot', status = 'Hot - Viewing Booked', property_code = ? WHERE workspace_id = ? AND lead_code = ?"
    ).run(date, time, nextScore, prop?.prop_code || lead.property_code, wsId, leadCode);
    await createGoogleCalendarEvent({
      niche: 'realestate',
      title: `Site Viewing: ${prop?.title || 'Property'}`,
      date,
      time,
      customer_name: lead.lead_name,
      duration_mins: 45,
    });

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
    await dispatchAlert({
      event_type: 'hot_lead',
      niche: 'realestate',
      title: `Hot Property Viewing Booked — ${lead.lead_name}`,
      message: `Viewing confirmed for ${prop?.title || 'Property'} on ${date} at ${time} (Score ${nextScore}/100).`,
      metadata: { lead_code: leadCode, prop_code: prop?.prop_code, date, time },
    });
  } else if (buttonId.startsWith('re_book_viewing:')) {
    const propCode = buttonId.slice('re_book_viewing:'.length);
    const prop = matchRealEstateProperty('', properties, propCode);
    if (prop) {
      db.prepare('UPDATE realestate_leads SET property_code = ? WHERE workspace_id = ? AND lead_code = ?').run(prop.prop_code, wsId, leadCode);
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
      db.prepare('UPDATE realestate_leads SET property_code = ? WHERE workspace_id = ? AND lead_code = ?').run(prop.prop_code, wsId, leadCode);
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
      db.prepare("UPDATE realestate_leads SET property_code = ?, intent_answer = CASE WHEN intent_answer = '' THEN ? ELSE intent_answer END WHERE workspace_id = ? AND lead_code = ?").run(
        prop.prop_code,
        prop.intent,
        wsId,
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
  } else if (!buttonId && (searchKnowledgeBase('realestate', displayText, 1)[0]?.score || 0) >= 0.45) {
    const sys = `You are a concise WhatsApp real estate assistant for ${mkt.re_agency_name} (Currency: ${mkt.currency}, Language: ${isUr ? 'Roman Urdu' : 'English'}).`;
    const kb = await answerFromKnowledgeBase('realestate', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    }
  } else if (!lead.intent_answer) {
    const intentMap = {
      're_intent:buy': 'Buy Home / Apartment',
      're_intent:invest': 'Investment / Plot',
      're_intent:rent': 'Commercial / Rental',
    };
    const intentLabel = intentMap[buttonId] || displayText;
    db.prepare('UPDATE realestate_leads SET intent_answer = ? WHERE workspace_id = ? AND lead_code = ?').run(intentLabel, wsId, leadCode);
    reply = isUr
      ? `Samajh gaya (**${intentLabel}**)! Aap kis **area / society** mein property dekh rahe hain?`
      : `Got it (**${intentLabel}**)! Which **location or community** do you prefer?`;
    buttons = mkt.re_locations.slice(0, 3).map((loc) => ({ id: `re_loc:${loc}`, label: loc }));
    logWebhook('realestate', 'realestate.step1_intent_captured', 'inbound', { lead_code: leadCode, intent: intentLabel });
  } else if (!lead.location_answer) {
    const locLabel = buttonId.startsWith('re_loc:') ? (buttonId === 're_loc:custom' ? mkt.re_locations[0] : buttonId.slice('re_loc:'.length)) : displayText;
    db.prepare('UPDATE realestate_leads SET location_answer = ? WHERE workspace_id = ? AND lead_code = ?').run(locLabel, wsId, leadCode);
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

    db.prepare('UPDATE realestate_leads SET budget_answer = ?, property_code = ?, score = ?, tier = ?, status = ? WHERE workspace_id = ? AND lead_code = ?').run(
      budgetLabel,
      matchedProp?.prop_code || lead.property_code,
      score,
      tier,
      status,
      wsId,
      leadCode
    );
    if (tier === 'Hot') {
      await syncRowToGoogleSheet({
        niche: 'realestate',
        record_type: 'hot_property_buyer',
        row: { lead_code: leadCode, lead_name: lead.lead_name, location: lead.location_answer, budget: budgetLabel, score },
      });
    }
    logWebhook('realestate', 'realestate.lead.scored', 'outbound', {
      lead_code: leadCode,
      score,
      tier,
      matched_property: matchedProp?.prop_code || null,
      status,
    });
    if (tier === 'Hot') {
      await dispatchAlert({
        event_type: 'hot_lead',
        niche: 'realestate',
        title: `Hot Real Estate Buyer — ${lead.lead_name} (${score}/100)`,
        message: `Budget: ${budgetLabel}, Area: ${lead.location_answer || 'Preferred Area'}. Matched ${matchedProp?.title || 'top listing'}.`,
        metadata: { lead_code: leadCode, score, tier, matched_property: matchedProp?.prop_code || null },
      });
    }
  } else {
    const prop = matchRealEstateProperty(displayText, properties, lead.property_code);
    const sys = `You are a concise WhatsApp real estate assistant for ${mkt.re_agency_name} (Currency: ${mkt.currency}, Language: ${isUr ? 'Roman Urdu' : 'English'}). Top listings: ${JSON.stringify(properties)}. Lead status: ${lead.status}. Under 65 words.`;
    const kb = await answerFromKnowledgeBase('realestate', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `Lead **#${leadCode}** (${lead.score}/100 — ${lead.tier}) abhi **${lead.status}** par hai. Kya aap koi aur property dekhna ya viewing book karna chahte hain?`
        : `Lead **#${leadCode}** (${lead.score}/100 — ${lead.tier}) is currently **${lead.status}**. Would you like to tour ${prop?.title || 'this property'}?`;
    }
    if (prop && lead.status !== 'Hot - Viewing Booked') {
      buttons = [{ id: `re_book_viewing:${prop.prop_code}`, label: 'Book Property Viewing' }];
    }
  }

  reply = addLocalizedBotMessage('realestate', leadCode, reply, buttons, meta);
  return { status: 'ok', reply };
}

function filterOpenSlots(allSlots, takenValues) {
  const taken = new Set(takenValues);
  return allSlots.filter((s) => !taken.has(s));
}

/* =========================================================================
   NICHE 5: RESTAURANT & CLOUD KITCHEN ORDERS ENGINE
   ========================================================================= */

export async function handleRestaurantMessage(orderCode, text = '', buttonId = '') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();

  const order = plain(db.prepare('SELECT * FROM restaurant_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, orderCode));
  if (!order) return { error: 'Restaurant order thread not found' };

  const displayText = text.trim() || buttonId;
  addMessage('restaurant', orderCode, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(order.bot_paused) === 1 && !buttonId) {
    logWebhook('restaurant', 'whatsapp.kitchen.human_queue', 'inbound', { order_code: orderCode, message: displayText });
    return { status: 'queued_for_human' };
  }

  const menu = plainAll(db.prepare('SELECT * FROM restaurant_menu ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (containsAny(displayText, ['human', 'manager', 'staff', 'complain', 'baat']) && !buttonId) {
    db.prepare("UPDATE restaurant_orders SET bot_paused = 1, status = 'Human Handoff' WHERE workspace_id = ? AND order_code = ?").run(wsId, orderCode);
    reply = isUr
      ? `Maine automated bot pause kar diya hai. **${mkt.rest_name}** ke shift manager **#${orderCode}** par abhi aap se rabta kar rahe hain.`
      : `I've paused automation and alerted the shift manager at **${mkt.rest_name}** to handle **#${orderCode}** directly.`;
    logWebhook('restaurant', 'restaurant.human_handoff', 'outbound', { order_code: orderCode });
    await dispatchAlert({
      event_type: 'human_handoff',
      niche: 'restaurant',
      title: `Kitchen Shift Manager Alert — #${orderCode}`,
      message: `${order.customer_name} requested manager attention on order #${orderCode}: "${displayText}"`,
      metadata: { order_code: orderCode },
    });
  } else if (buttonId.startsWith('food_add:')) {
    const itemCode = buttonId.slice('food_add:'.length);
    const item = menu.find((m) => m.item_code === itemCode) || menu[0];
    const price = mode === 'pk' ? item.price_pk : item.price_intl;
    db.prepare("UPDATE restaurant_orders SET items_summary = ?, amount = ?, status = 'Choosing Delivery' WHERE workspace_id = ? AND order_code = ?").run(
      item.name,
      price,
      wsId,
      orderCode
    );
    reply = isUr
      ? `**${item.name}** (${formatMoney(price, mkt.currency)}) add ho gaya! Kya aap **Delivery** chahte hain ya **Self Pickup**?`
      : `Added **${item.name}** (${formatMoney(price, mkt.currency)})! Would you like **Delivery** or **Self Pickup**?`;
    buttons = [
      { id: 'food_type:Delivery', label: `Delivery (${mkt.rest_delivery_eta})` },
      { id: 'food_type:Pickup', label: 'Self Pickup (20 mins)' },
    ];
    logWebhook('restaurant', 'restaurant.item_selected', 'inbound', { order_code: orderCode, item: item.name, price });
  } else if (buttonId.startsWith('food_type:')) {
    const orderType = buttonId.slice('food_type:'.length);
    const eta = orderType === 'Pickup' ? '20 mins' : mkt.rest_delivery_eta;
    db.prepare('UPDATE restaurant_orders SET order_type = ?, prep_eta = ? WHERE workspace_id = ? AND order_code = ?').run(orderType, eta, wsId, orderCode);
    reply = isUr
      ? `Great (**${orderType}** — ${eta})! Payment kaise kareinge?`
      : `Great (**${orderType}** — ${eta})! How would you like to pay?`;
    buttons = [
      { id: 'food_pay:Cash on Delivery', label: orderType === 'Pickup' ? 'Cash on Pickup' : 'Cash on Delivery' },
      { id: 'food_pay:Online / Card', label: mode === 'pk' ? 'JazzCash / Card' : 'Apple Pay / Card' },
    ];
  } else if (buttonId.startsWith('food_pay:')) {
    const payMethod = buttonId.slice('food_pay:'.length);
    db.prepare("UPDATE restaurant_orders SET payment_method = ?, status = 'Preparing' WHERE workspace_id = ? AND order_code = ?").run(payMethod, wsId, orderCode);
    const fresh = plain(db.prepare('SELECT * FROM restaurant_orders WHERE workspace_id = ? AND order_code = ?').get(wsId, orderCode));
    reply = isUr
      ? `Order **#${orderCode}** kitchen mein bhej diya gaya hai (${payMethod})! Zero aggregator commission — seedha fresh tayyari shuru.`
      : `Order **#${orderCode}** sent straight to the kitchen (${payMethod})! Fresh preparation has started.`;
    meta = {
      card: {
        type: 'food_order',
        order_code: orderCode,
        items: fresh.items_summary,
        order_type: fresh.order_type,
        total: formatMoney(fresh.amount, fresh.currency),
        eta: fresh.prep_eta,
        status: 'Preparing',
      },
    };
    logWebhook('restaurant', 'restaurant.kitchen_ticket.created', 'outbound', {
      order_code: orderCode,
      items: fresh.items_summary,
      payment_method: payMethod,
      amount: fresh.amount,
    });
  } else if (containsAny(displayText, ['track', 'status', 'kahan', 'rider', 'ready', 'eta'])) {
    reply = isUr
      ? `Order **#${orderCode}** ka live kitchen status: **${order.status}** (ETA: ${order.prep_eta}).`
      : `Live status for **#${orderCode}**: **${order.status}** (ETA: ${order.prep_eta}).`;
    meta = {
      card: {
        type: 'food_order',
        order_code: orderCode,
        items: order.items_summary || menu[0].name,
        order_type: order.order_type,
        total: formatMoney(order.amount || (mode === 'pk' ? menu[0].price_pk : menu[0].price_intl), order.currency),
        eta: order.prep_eta,
        status: order.status,
      },
    };
  } else if (containsAny(displayText, ['menu', 'deal', 'biryani', 'burger', 'handi', 'shawarma', 'price', 'kitne', 'kya hai', 'order', 'food'])) {
    const lower = displayText.toLowerCase();
    const matched = menu.find((m) => m.name.toLowerCase().split(' ').some((w) => w.length >= 4 && lower.includes(w)));
    if (matched) {
      const price = mode === 'pk' ? matched.price_pk : matched.price_intl;
      reply = isUr
        ? `**${matched.name}** — **${formatMoney(price, mkt.currency)}**\n• Tafseel: ${matched.notes}\n• Prep time: ${matched.prep_mins} mins\n\nOrder karne ke liye button dabain:`
        : `**${matched.name}** — **${formatMoney(price, mkt.currency)}**\n• Includes: ${matched.notes}\n• Prep time: ${matched.prep_mins} mins\n\nTap below to add to your direct order:`;
      buttons = [{ id: `food_add:${matched.item_code}`, label: `Order ${matched.name}` }];
    } else {
      const lines = [isUr ? `**${mkt.rest_name}** ka aaj ka direct-order menu:` : `Today's direct-order menu at **${mkt.rest_name}**:`];
      for (const m of menu) {
        const price = mode === 'pk' ? m.price_pk : m.price_intl;
        lines.push(`• **${m.name}** — ${formatMoney(price, mkt.currency)} (${m.notes})`);
      }
      reply = lines.join('\n');
      buttons = menu.slice(0, 3).map((m) => ({ id: `food_add:${m.item_code}`, label: m.name }));
    }
    logWebhook('restaurant', 'restaurant.menu_shared', 'outbound', { order_code: orderCode, item: matched?.name || 'Full Menu' });
  } else {
    const sys = `You are a friendly WhatsApp food-ordering assistant for ${mkt.rest_name} (Currency: ${mkt.currency}, Language: ${isUr ? 'Roman Urdu' : 'English'}). Menu: ${JSON.stringify(menu)}. Under 65 words.`;
    const kb = await answerFromKnowledgeBase('restaurant', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `**${mkt.rest_name}** par message ka shukriya! Menu dekhne ya order place karne ke liye neeche items select karein:`
        : `Thanks for messaging **${mkt.rest_name}**! Pick a dish below to place a direct order with zero platform fees:`;
    }
    buttons = menu.slice(0, 3).map((m) => ({ id: `food_add:${m.item_code}`, label: m.name }));
  }

  reply = addLocalizedBotMessage('restaurant', orderCode, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 6: SALON & SPA BOOKING ENGINE
   ========================================================================= */

export function salonAvailableSlots(date) {
  const allSlots = ['11:00 AM', '12:00 PM', '02:00 PM', '03:30 PM', '05:00 PM', '07:00 PM'];
  const taken = getDb()
    .prepare("SELECT appt_time FROM salon_bookings WHERE workspace_id = ? AND appt_date = ? AND status NOT IN ('Cancelled', 'Rescheduled')")
    .all(currentWorkspaceId(), date)
    .map((r) => r.appt_time);
  return filterOpenSlots(allSlots, taken);
}

export async function handleSalonMessage(threadId, text = '', buttonId = '') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  let thread = plain(db.prepare('SELECT * FROM salon_threads WHERE workspace_id = ? AND thread_id = ?').get(wsId, threadId));
  if (!thread) {
    db.prepare('INSERT INTO salon_threads (workspace_id, thread_id, client_name, phone, state, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      wsId,
      threadId,
      'Walk-In Client',
      mkt.phone_placeholder,
      'idle',
      nowStamp()
    );
    thread = plain(db.prepare('SELECT * FROM salon_threads WHERE workspace_id = ? AND thread_id = ?').get(wsId, threadId));
  }

  const displayText = text.trim() || buttonId;
  addMessage('salon', threadId, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(thread.bot_paused) === 1 && !buttonId) {
    logWebhook('salon', 'whatsapp.salon.human_queue', 'inbound', { thread_id: threadId, message: displayText });
    return { status: 'queued_for_human' };
  }

  const services = plainAll(db.prepare('SELECT * FROM salon_services ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (containsAny(displayText, ['human', 'staff', 'stylist', 'reception', 'baat', 'manager']) && !buttonId) {
    db.prepare('UPDATE salon_threads SET bot_paused = 1, updated_at = ? WHERE workspace_id = ? AND thread_id = ?').run(nowStamp(), wsId, threadId);
    reply = isUr
      ? `Maine automated assistant pause kar diya hai. **${mkt.salon_name}** ki front desk coordinator abhi aap ko reply kareingi.`
      : `I've paused automation and notified the front desk at **${mkt.salon_name}** to assist you directly.`;
    logWebhook('salon', 'salon.human_handoff', 'outbound', { thread_id: threadId });
    await dispatchAlert({
      event_type: 'human_handoff',
      niche: 'salon',
      title: `Salon Front-Desk Handoff — ${thread.client_name}`,
      message: `${thread.client_name} asked for human coordinator in thread ${threadId}: "${displayText}"`,
      metadata: { thread_id: threadId },
    });
  } else if (buttonId.startsWith('salon_confirm:')) {
    const code = buttonId.slice('salon_confirm:'.length);
    db.prepare("UPDATE salon_bookings SET status = 'Confirmed (Reminder)' WHERE workspace_id = ? AND booking_code = ?").run(wsId, code);
    reply = isUr
      ? `Shukriya! Aap ki salon appointment **#${code}** confirm ho gayi hai. Hum aap ka intezar kareinge!`
      : `Confirmed! We look forward to welcoming you for appointment **#${code}** at ${mkt.salon_name}.`;
    logWebhook('salon', 'salon.booking.confirmed', 'outbound', { booking_code: code });
  } else if (buttonId.startsWith('salon_resched:')) {
    const code = buttonId.slice('salon_resched:'.length);
    const oldBooking = plain(db.prepare('SELECT * FROM salon_bookings WHERE workspace_id = ? AND booking_code = ?').get(wsId, code));
    db.prepare("UPDATE salon_bookings SET status = 'Rescheduled' WHERE workspace_id = ? AND booking_code = ?").run(wsId, code);
    if (oldBooking) {
      db.prepare("UPDATE salon_threads SET pending_service = ?, state = 'pick_slot', updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(
        oldBooking.service_name,
        nowStamp(),
        wsId,
        threadId
      );
    }
    const slots = salonAvailableSlots(tomorrow);
    reply = isUr
      ? `Koi masla nahi! **${tomorrow}** ke liye naya available stylist slot chunein:`
      : `No problem! Pick a new open slot for **${tomorrow}** (updating #${code}):`;
    buttons = slots.slice(0, 4).map((slot) => ({ id: `salon_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
    logWebhook('salon', 'salon.reschedule_started', 'inbound', { booking_code: code });
  } else if (buttonId.startsWith('salon_svc:')) {
    const svcId = Number(buttonId.slice('salon_svc:'.length));
    const svc = services.find((s) => Number(s.id) === svcId) || services[0];
    const slots = salonAvailableSlots(tomorrow);
    db.prepare("UPDATE salon_threads SET pending_service = ?, state = 'pick_slot', updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(
      svc.name,
      nowStamp(),
      wsId,
      threadId
    );
    const price = mode === 'pk' ? svc.price_pk : svc.price_intl;
    reply = isUr
      ? `**${svc.name}** (${svc.stylist} — ${formatMoney(price, mkt.currency)}) ke liye **${tomorrow}** ke available slots:`
      : `Available slots for **${svc.name}** with **${svc.stylist}** (${formatMoney(price, mkt.currency)}) on **${tomorrow}**:`;
    buttons = slots.slice(0, 4).map((slot) => ({ id: `salon_slot:${tomorrow}|${slot}`, label: `Tomorrow ${slot}` }));
    logWebhook('salon', 'salon.slots_checked', 'inbound', { service: svc.name, open_slots: slots });
  } else if (buttonId.startsWith('salon_slot:')) {
    const [date = tomorrow, time = '05:00 PM'] = buttonId.slice('salon_slot:'.length).split('|');
    const svc = services.find((s) => s.name === thread.pending_service) || services[0];
    const price = mode === 'pk' ? svc.price_pk : svc.price_intl;
    const bookingCode = `SAL-${randomInt(410, 999)}`;

    db.prepare(
      'INSERT INTO salon_bookings (workspace_id, booking_code, client_name, phone, service_name, stylist, appt_date, appt_time, amount, currency, status, reminder_sent, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).run(wsId, bookingCode, thread.client_name, thread.phone, svc.name, svc.stylist, date, time, price, mkt.currency, 'Booked', 'WhatsApp Booking Bot', nowStamp());
    db.prepare("UPDATE salon_threads SET state = 'idle', pending_service = '', updated_at = ? WHERE workspace_id = ? AND thread_id = ?").run(nowStamp(), wsId, threadId);
    await createGoogleCalendarEvent({
      niche: 'salon',
      title: `${svc.name} (${svc.stylist})`,
      date,
      time,
      customer_name: thread.client_name,
      duration_mins: svc.duration_mins,
    });

    reply = isUr
      ? `Salon appointment **#${bookingCode} BOOK** ho gayi hai! 24 ghante pehle automatic reminder aa jayega.`
      : `Your salon session **#${bookingCode}** is **BOOKED**! We'll send an automatic reminder 24h before your visit.`;
    meta = {
      card: {
        type: 'salon_booking',
        booking_code: bookingCode,
        service: svc.name,
        stylist: svc.stylist,
        date,
        time,
        price: formatMoney(price, mkt.currency),
      },
    };
    buttons = [
      { id: `salon_confirm:${bookingCode}`, label: 'Confirm Visit' },
      { id: `salon_resched:${bookingCode}`, label: 'Reschedule' },
    ];
    logWebhook('salon', 'salon.booking.created', 'outbound', { booking_code: bookingCode, service: svc.name, date, time });
  } else if (
    buttonId === 'salon_prices' ||
    containsAny(displayText, ['price', 'fee', 'package', 'keratin', 'bridal', 'makeup', 'facial', 'mani', 'pedi', 'kitne', 'kya hai'])
  ) {
    const lower = displayText.toLowerCase();
    const matched = services.find((s) => s.name.toLowerCase().split(' ').some((w) => w.length >= 4 && lower.includes(w)));
    if (matched) {
      const price = mode === 'pk' ? matched.price_pk : matched.price_intl;
      reply = isUr
        ? `**${matched.name}**\n• Stylist: ${matched.stylist}\n• Duration: ${matched.duration_mins} mins\n• Charges: **${formatMoney(price, mkt.currency)}**\n• Notes: ${matched.notes}`
        : `**${matched.name}**\n• Stylist: ${matched.stylist}\n• Duration: ${matched.duration_mins} mins\n• Price: **${formatMoney(price, mkt.currency)}**\n• Includes: ${matched.notes}`;
      buttons = [{ id: `salon_svc:${matched.id}`, label: `Book ${matched.name}` }];
    } else {
      const lines = [isUr ? `**${mkt.salon_name}** ke verified packages:` : `Popular services at **${mkt.salon_name}**:`];
      for (const s of services) {
        const price = mode === 'pk' ? s.price_pk : s.price_intl;
        lines.push(`• **${s.name}** — ${formatMoney(price, mkt.currency)} (${s.stylist})`);
      }
      reply = lines.join('\n');
      buttons = services.slice(0, 3).map((s) => ({ id: `salon_svc:${s.id}`, label: s.name }));
    }
    logWebhook('salon', 'salon.packages_shared', 'outbound', { service: matched?.name || 'All Packages' });
  } else if (buttonId === 'salon_book' || containsAny(displayText, ['book', 'appointment', 'slot', 'tomorrow', 'kal', 'chahiye'])) {
    reply = isUr ? 'Aap kis service ke liye slot book karna chahti hain?' : 'Which salon treatment would you like to book?';
    buttons = services.slice(0, 4).map((s) => ({ id: `salon_svc:${s.id}`, label: s.name }));
  } else {
    const sys = `You are a polite WhatsApp booking assistant for ${mkt.salon_name} (${mkt.salon_hours}). Services: ${JSON.stringify(services)}. Currency: ${mkt.currency}. Language: ${isUr ? 'Roman Urdu' : 'English'}. Under 65 words.`;
    const kb = await answerFromKnowledgeBase('salon', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `**${mkt.salon_name}** (${mkt.salon_hours}) mein khush amdeed! Packages dekhne ya slot book karne ke liye neeche option chunein:`
        : `Welcome to **${mkt.salon_name}** (${mkt.salon_hours})! Choose an option below to check packages or reserve a slot:`;
    }
    buttons = [
      { id: 'salon_book', label: 'Book Salon Appointment' },
      { id: 'salon_prices', label: 'View Packages & Prices' },
    ];
  }

  reply = addLocalizedBotMessage('salon', threadId, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   NICHE 7: SCHOOL ADMISSIONS INQUIRY ENGINE
   ========================================================================= */

export function schoolAvailableSlots(date) {
  const allSlots = ['09:30 AM', '10:30 AM', '12:00 PM', '02:00 PM'];
  const taken = getDb()
    .prepare("SELECT tour_time FROM school_inquiries WHERE workspace_id = ? AND tour_date = ? AND status = 'Tour Booked'")
    .all(currentWorkspaceId(), date)
    .map((r) => r.tour_time);
  return filterOpenSlots(allSlots, taken);
}

export async function handleSchoolMessage(inquiryCode, text = '', buttonId = '') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mode = getSetting('market_mode', 'pk');
  const langMode = getSetting('lang_mode', 'en');
  const isUr = langMode === 'ur' || langMode === 'ur-script';
  const mkt = effectiveMarketConfig();
  const tomorrow = tomorrowDate();

  const inq = plain(db.prepare('SELECT * FROM school_inquiries WHERE workspace_id = ? AND inquiry_code = ?').get(wsId, inquiryCode));
  if (!inq) return { error: 'School inquiry thread not found' };

  const displayText = text.trim() || buttonId;
  addMessage('school', inquiryCode, 'customer', displayText, [], buttonId ? { button: buttonId } : {});

  if (Number(inq.bot_paused) === 1 && !buttonId) {
    logWebhook('school', 'whatsapp.admissions.human_queue', 'inbound', { inquiry_code: inquiryCode, message: displayText });
    return { status: 'queued_for_human' };
  }

  const programs = plainAll(db.prepare('SELECT * FROM school_programs ORDER BY id ASC').all());
  let reply = '';
  let buttons = [];
  let meta = {};

  if (containsAny(displayText, ['principal', 'counselor', 'human', 'staff', 'call', 'baat']) && !buttonId) {
    db.prepare("UPDATE school_inquiries SET bot_paused = 1, status = 'Human Handoff' WHERE workspace_id = ? AND inquiry_code = ?").run(wsId, inquiryCode);
    reply = isUr
      ? `Maine automated assistant pause kar diya hai. **${mkt.school_name}** ki Admissions Coordinator abhi aap ko call/WhatsApp kar rahi hain.`
      : `I've paused automation and routed **#${inquiryCode}** to our Admissions Coordinator at **${mkt.school_name}** to call you shortly.`;
    logWebhook('school', 'school.counselor_handoff', 'outbound', { inquiry_code: inquiryCode });
    await dispatchAlert({
      event_type: 'human_handoff',
      niche: 'school',
      title: `School Admissions Counselor Handoff — #${inquiryCode}`,
      message: `Parent ${inq.parent_name} requested counselor callback for ${inq.student_name}: "${displayText}"`,
      metadata: { inquiry_code: inquiryCode },
    });
  } else if (buttonId.startsWith('school_tour:')) {
    const [date = tomorrow, time = '10:30 AM'] = buttonId.slice('school_tour:'.length).split('|');
    const prog = programs.find((p) => p.grade_level === inq.grade_level) || programs[0];
    const monthlyFee = formatMoney(mode === 'pk' ? prog.monthly_fee_pk : prog.monthly_fee_intl, mkt.currency);
    const nextScore = Math.max(Number(inq.score || 0), 92);

    db.prepare(
      "UPDATE school_inquiries SET tour_date = ?, tour_time = ?, grade_level = ?, score = ?, tier = 'Hot', status = 'Tour Booked' WHERE workspace_id = ? AND inquiry_code = ?"
    ).run(date, time, prog.grade_level, nextScore, wsId, inquiryCode);
    await createGoogleCalendarEvent({
      niche: 'school',
      title: `Campus Tour: ${inq.student_name} (${prog.grade_level})`,
      date,
      time,
      customer_name: inq.parent_name,
      duration_mins: 45,
    });

    reply = isUr
      ? `Campus Tour & Assessment **BOOK** ho gaya hai! Please student ka birth certificate / last report card saath le aayein.`
      : `Campus Tour & Entry Assessment **BOOKED**! Please bring the student's recent report card for our quick placement chat.`;
    meta = {
      card: {
        type: 'admission',
        inquiry_code: inquiryCode,
        student_name: inq.student_name,
        grade_level: prog.grade_level,
        campus: inq.preferred_campus || mkt.school_campuses[0],
        monthly_fee: monthlyFee,
        tour_date: date,
        tour_time: time,
        transport: inq.transport_needed || 'Self Drop',
      },
    };
    logWebhook('school', 'school.campus_tour.booked', 'outbound', {
      inquiry_code: inquiryCode,
      grade: prog.grade_level,
      date,
      time,
    });
    await dispatchAlert({
      event_type: 'hot_lead',
      niche: 'school',
      title: `Hot School Tour Booked — ${inq.student_name} (${prog.grade_level})`,
      message: `Parent ${inq.parent_name} booked ${prog.grade_level} campus tour on ${date} at ${time}.`,
      metadata: { inquiry_code: inquiryCode, grade: prog.grade_level, date, time },
    });
  } else if (
    containsAny(displayText, ['fee', 'tuition', 'transport', 'van', 'scholarship', 'seat', 'montessori', 'grade', 'o level', 'igcse', 'kitni']) &&
    !buttonId
  ) {
    const lower = displayText.toLowerCase();
    const matched = programs.find((p) => {
      if (lower.includes('mont') && p.program_code === 'GR-MONT') return true;
      if ((lower.includes('grade 1') || lower.includes('primary')) && p.program_code === 'GR-PRIM') return true;
      if ((lower.includes('middle') || lower.includes('grade 6') || lower.includes('grade 7')) && p.program_code === 'GR-MIDD') return true;
      if ((lower.includes('o level') || lower.includes('o-level') || lower.includes('igcse')) && p.program_code === 'GR-OLEV') return true;
      return false;
    });

    if (matched) {
      const mFee = formatMoney(mode === 'pk' ? matched.monthly_fee_pk : matched.monthly_fee_intl, mkt.currency);
      const aFee = formatMoney(mode === 'pk' ? matched.admission_fee_pk : matched.admission_fee_intl, mkt.currency);
      db.prepare("UPDATE school_inquiries SET grade_level = CASE WHEN grade_level = '' THEN ? ELSE grade_level END WHERE workspace_id = ? AND inquiry_code = ?").run(
        matched.grade_level,
        wsId,
        inquiryCode
      );
      reply = isUr
        ? `**${matched.grade_level}** (${matched.age_range}):\n• Monthly Tuition: **${mFee}**\n• One-Time Admission: **${aFee}**\n• Khali Seats: **${matched.seats_left} seats remaining**\n• Van Transport: Available (${mkt.school_campuses[0]})\n\nCampus tour book karne ke liye neeche slot select karein:`
        : `**${matched.grade_level}** (${matched.age_range}):\n• Monthly Tuition: **${mFee}**\n• Admission Fee: **${aFee}**\n• Availability: **${matched.seats_left} seats left**\n• Highlights: ${matched.highlights}\n\nWould you like to book a campus tour?`;
      const slots = schoolAvailableSlots(tomorrow);
      buttons = slots.slice(0, 3).map((slot) => ({ id: `school_tour:${tomorrow}|${slot}`, label: `Book Tour ${slot}` }));
    } else {
      const lines = [isUr ? `**${mkt.school_name}** ki fee structure:` : `Verified tuition schedule at **${mkt.school_name}**:`];
      for (const p of programs) {
        const mFee = formatMoney(mode === 'pk' ? p.monthly_fee_pk : p.monthly_fee_intl, mkt.currency);
        lines.push(`• **${p.grade_level}** — ${mFee}/mo (${p.seats_left} seats left)`);
      }
      lines.push(isUr ? '\nSchool van transport aur merit scholarships (50% tak) available hain.' : '\nSchool van transport and merit scholarships (up to 50%) are available.');
      reply = lines.join('\n');
      buttons = programs.slice(0, 3).map((p) => ({ id: `school_grade:${p.program_code}`, label: p.grade_level }));
    }
    logWebhook('school', 'school.fee_faq_answered', 'outbound', { inquiry_code: inquiryCode, grade: matched?.grade_level || 'All Grades' });
  } else if (!buttonId && (searchKnowledgeBase('school', displayText, 1)[0]?.score || 0) >= 0.45) {
    const sys = `You are a polite school admissions counselor for ${mkt.school_name}. Programs: ${JSON.stringify(programs)}. Currency: ${mkt.currency}. Language: ${isUr ? 'Roman Urdu' : 'English'}.`;
    const kb = await answerFromKnowledgeBase('school', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    }
    if (!inq.grade_level) {
      buttons = programs.slice(0, 3).map((p) => ({ id: `school_grade:${p.program_code}`, label: p.grade_level }));
    }
  } else if (!inq.grade_level || buttonId.startsWith('school_grade:')) {
    const code = buttonId.startsWith('school_grade:') ? buttonId.slice('school_grade:'.length) : '';
    const prog = programs.find((p) => p.program_code === code) || programs.find((p) => displayText.toLowerCase().includes(p.grade_level.toLowerCase().split(' ')[0])) || programs[0];
    const mFee = formatMoney(mode === 'pk' ? prog.monthly_fee_pk : prog.monthly_fee_intl, mkt.currency);
    const aFee = formatMoney(mode === 'pk' ? prog.admission_fee_pk : prog.admission_fee_intl, mkt.currency);

    db.prepare('UPDATE school_inquiries SET grade_level = ? WHERE workspace_id = ? AND inquiry_code = ?').run(prog.grade_level, wsId, inquiryCode);
    reply = isUr
      ? `**${prog.grade_level}** (${prog.age_range}) — Monthly Fee: **${mFee}**, Admission: **${aFee}** (${prog.seats_left} seats baaqi hain).\n\nKya aap ko **School Van Transport** ki zaroorat hogi?`
      : `**${prog.grade_level}** (${prog.age_range}) — Monthly Fee: **${mFee}**, Admission: **${aFee}** (${prog.seats_left} seats open).\n\nWill your child need **School Van Transport**?`;
    buttons = [
      { id: 'school_transport:Yes (School Van)', label: 'Yes — Need School Van' },
      { id: 'school_transport:No (Self Drop)', label: 'No — Self Drop' },
    ];
    logWebhook('school', 'school.step1_grade_captured', 'inbound', { inquiry_code: inquiryCode, grade: prog.grade_level });
  } else if (!inq.transport_needed || buttonId.startsWith('school_transport:')) {
    const transport = buttonId.startsWith('school_transport:') ? buttonId.slice('school_transport:'.length) : displayText;
    const score = 84;
    const slots = schoolAvailableSlots(tomorrow);
    db.prepare("UPDATE school_inquiries SET transport_needed = ?, score = ?, tier = 'Hot', status = 'Application Started' WHERE workspace_id = ? AND inquiry_code = ?").run(
      transport,
      score,
      wsId,
      inquiryCode
    );
    reply = isUr
      ? `Shukriya! Admission Priority Score: **${score}/100 (HIGH INTENT)**.\n\n**${tomorrow}** ke Campus Tour & Principal/Coordinator meeting slots:`
      : `Thank you! Admission Priority Score: **${score}/100 (HIGH INTENT)**.\n\nPick an open **Campus Tour & Assessment** slot for **${tomorrow}**:`;
    buttons = slots.slice(0, 3).map((slot) => ({ id: `school_tour:${tomorrow}|${slot}`, label: `Book Tour ${slot}` }));
    logWebhook('school', 'school.step2_scored', 'outbound', { inquiry_code: inquiryCode, transport, score });
  } else {
    const sys = `You are a polite school admissions counselor for ${mkt.school_name}. Programs: ${JSON.stringify(programs)}. Currency: ${mkt.currency}. Language: ${isUr ? 'Roman Urdu' : 'English'}. Under 65 words.`;
    const kb = await answerFromKnowledgeBase('school', displayText, isUr, sys);
    if (kb) {
      reply = kb.reply;
      meta = kb.meta;
    } else {
      reply = isUr
        ? `Inquiry **#${inquiryCode}** (${inq.status}) — aap **fee structure**, **van transport**, ya **campus tour** ke baare mein pooch sakte hain.`
        : `Inquiry **#${inquiryCode}** is currently **${inq.status}**. Ask anytime about fees, transport, or book a campus visit.`;
    }
    if (inq.status !== 'Tour Booked') {
      const slots = schoolAvailableSlots(tomorrow);
      buttons = slots.slice(0, 2).map((slot) => ({ id: `school_tour:${tomorrow}|${slot}`, label: `Book Tour ${slot}` }));
    }
  }

  reply = addLocalizedBotMessage('school', inquiryCode, reply, buttons, meta);
  return { status: 'ok', reply };
}

/* =========================================================================
   AUTOMATED FOLLOW-UP SEQUENCES (+1H / +24H / +3D)
   ========================================================================= */

const FOLLOWUP_STAGES = [
  {
    offset: '+1h',
    title: 'Friendly 1-Hour Nudge',
    en: (name) => `Hi ${name}! Just checking in — let us know if you had any quick questions so we can hold your priority spot.`,
    ur: (name) => `Assalam-o-Alaikum ${name}! Bas check karna tha — agar koi sawal ho to bata dein taake hum aap ka priority slot reserve rakh sakein.`,
    urScript: (name) => `السلام علیکم ${name}! صرف یاد دہانی کے لیے پیغام ہے — اگر کوئی سوال ہو تو بتائیں تاکہ ہم آپ کا ترجیحی سلاٹ محفوظ رکھ سکیں۔`,
  },
  {
    offset: '+24h',
    title: '24-Hour Reminder & Social Proof',
    en: (name) => `Hello ${name}, quick 24h reminder! Slots & stock for this week are filling fast — reply anytime to lock yours in.`,
    ur: (name) => `Assalam-o-Alaikum ${name}, 24 ghante ka reminder! Is haftay ke slots aur stock tezi se book ho rahe hain — confirm karne ke liye reply karein.`,
    urScript: (name) => `السلام علیکم ${name}، 24 گھنٹے کی یاد دہانی! اس ہفتے کے سلاٹس اور اسٹاک تیزی سے بک ہو رہے ہیں — تصدیق کے لیے جواب دیں۔`,
  },
  {
    offset: '+3d',
    title: '3-Day Final VIP Incentive',
    en: (name) => `Final check-in ${name}! Reply today and mention VIP priority for a special bonus / complimentary checkup before we close this inquiry.`,
    ur: (name) => `Akhri reminder ${name}! Aaj reply karein aur priority VIP bonus hasil karein is se pehle ke hum request close karein.`,
    urScript: (name) => `آخری یاد دہانی ${name}! آج ہی جواب دیں اور خصوصی ترجیحی فائدہ حاصل کریں اس سے پہلے کہ ہم یہ درخواست بند کر دیں۔`,
  },
];

export function dispatchFollowupStep(seqCode) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const langMode = getSetting('lang_mode', 'en');
  const seq = plain(db.prepare('SELECT * FROM followup_sequences WHERE workspace_id = ? AND seq_code = ?').get(wsId, seqCode));
  if (!seq) return { error: 'Follow-up sequence not found' };
  if (seq.status !== 'Active') return { error: `Sequence is ${seq.status}` };

  const stepIdx = Number(seq.current_step || 0);
  if (stepIdx >= FOLLOWUP_STAGES.length) {
    db.prepare("UPDATE followup_sequences SET status = 'Completed', updated_at = ? WHERE workspace_id = ? AND seq_code = ?").run(nowStamp(), wsId, seqCode);
    return { status: 'already_completed' };
  }

  const stage = FOLLOWUP_STAGES[stepIdx];
  const body =
    langMode === 'ur-script'
      ? stage.urScript(seq.recipient_name)
      : langMode === 'ur'
        ? stage.ur(seq.recipient_name)
        : stage.en(seq.recipient_name);
  const stamp = nowStamp();
  let history = [];
  try {
    history = JSON.parse(seq.history_json || '[]');
  } catch {
    history = [];
  }
  history.push({ step: stage.offset, label: stage.title, status: 'Sent', at: stamp });

  const nextStep = stepIdx + 1;
  const nextStatus = nextStep >= FOLLOWUP_STAGES.length ? 'Completed' : 'Active';
  db.prepare('UPDATE followup_sequences SET current_step = ?, status = ?, history_json = ?, updated_at = ? WHERE workspace_id = ? AND seq_code = ?').run(
    nextStep,
    nextStatus,
    JSON.stringify(history),
    stamp,
    wsId,
    seqCode
  );

  addMessage(seq.niche, seq.thread_id, 'bot', body, [], {
    card: {
      type: 'followup',
      seq_code: seq.seq_code,
      step_offset: stage.offset,
      step_title: stage.title,
      progress: `${nextStep}/3`,
    },
  });

  const logPayload = {
    seq_code: seq.seq_code,
    niche: seq.niche,
    thread_id: seq.thread_id,
    step: stage.offset,
    status: nextStatus,
  };
  logWebhook('growth', 'followup.step_dispatched', 'outbound', logPayload);
  logWebhook(seq.niche, 'followup.step_dispatched', 'outbound', logPayload);

  return { ok: true, step: stage.offset, status: nextStatus };
}

/* =========================================================================
   VOICE NOTE & IMAGE ATTACHMENT SIMULATOR ENGINE (LIVE VISION/WHISPER + OFFLINE OCR)
   ========================================================================= */

async function transcribeLiveAudio(audioBase64, mimeType = 'audio/ogg') {
  const creds = getActiveAiCredentials();
  const cleanB64 = String(audioBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!creds || !cleanB64) return null;

  try {
    if (creds.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(creds.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: mimeType || 'audio/ogg', data: cleanB64 } },
                { text: 'Transcribe this WhatsApp voice note concisely in English or Roman Urdu. Output only the spoken transcript.' },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, maxOutputTokens: 200 },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    if (creds.provider === 'openai') {
      const buf = Buffer.from(cleanB64, 'base64');
      const ext = mimeType.includes('mpeg') || mimeType.includes('mp3') ? 'mp3' : mimeType.includes('wav') ? 'wav' : 'ogg';
      const fd = new FormData();
      fd.append('file', new Blob([buf], { type: mimeType || 'audio/ogg' }), `voice.${ext}`);
      fd.append('model', 'whisper-1');
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.apiKey}` },
        body: fd,
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.text?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

async function analyzeLiveImageOcr(imageBase64, mimeType = 'image/jpeg') {
  const creds = getActiveAiCredentials();
  const cleanB64 = String(imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!creds || !cleanB64) return null;

  const instruction =
    'Inspect this WhatsApp image and return ONLY strict JSON with keys: {"category":"payment_receipt"|"medical_prescription"|"complaint"|"general","extracted_amount":number|null,"reference_id":string|null,"summary":string}.';

  try {
    let raw = null;
    if (creds.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(creds.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: mimeType || 'image/jpeg', data: cleanB64 } },
                { text: instruction },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, maxOutputTokens: 220 },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
      }
    } else if (creds.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${creds.apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: instruction },
                { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${cleanB64}` } },
              ],
            },
          ],
          temperature: 0.1,
          max_tokens: 220,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        raw = data?.choices?.[0]?.message?.content || null;
      }
    }

    if (!raw) return null;
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function extractReceiptMetadata(text) {
  const raw = String(text || '');
  const tidMatch = raw.match(/\b(?:tid|trx|ref|tx)[-:#\s]*([a-z0-9-]{4,20})/i);
  const amtMatch = raw.match(/(?:rs\.?|pkr|usd|\$|amount[:\s]*)\s*(\d{2,7}(?:,\d{3})*)/i);
  const tid = tidMatch ? tidMatch[0].replace(/^[^A-Za-z0-9]+/, '').trim().toUpperCase() : '';
  const parsedAmount = amtMatch ? Number(String(amtMatch[1]).replace(/,/g, '')) : null;
  return { tid, parsed_amount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : null };
}

export async function handleMediaMessage(niche, threadId, mediaPayload = {}) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const langMode = getSetting('lang_mode', 'en');
  const mkt = effectiveMarketConfig();
  const mediaType = mediaPayload.media_type === 'image' ? 'image' : 'audio';
  const duration = String(mediaPayload.duration || '0:09').trim();
  const label = String(
    mediaPayload.media_label || (mediaType === 'audio' ? `WhatsApp Voice Note (${duration})` : 'Uploaded Photo')
  ).trim();
  const audioBase64 = String(mediaPayload.audio_base64 || '').trim();
  const imageBase64 = String(mediaPayload.image_base64 || '').trim();
  const mimeType = String(mediaPayload.mime_type || '').trim();
  let transcript = String(mediaPayload.transcript || mediaPayload.caption || '').trim();
  const previewUrl = String(mediaPayload.preview_url || '').trim();

  if (mediaType === 'audio' && !transcript && audioBase64) {
    const aiTranscript = await transcribeLiveAudio(audioBase64, mimeType || 'audio/ogg');
    if (aiTranscript) transcript = aiTranscript;
  }

  let liveOcr = null;
  if (mediaType === 'image' && imageBase64) {
    liveOcr = await analyzeLiveImageOcr(imageBase64, mimeType || 'image/jpeg');
  }

  const pick = (en, ur, urScript) => (langMode === 'ur-script' ? urScript : langMode === 'ur' ? ur : en);

  const customerBody =
    mediaType === 'audio'
      ? transcript
        ? `Voice Note (${duration}): "${transcript}"`
        : `Voice Note (${duration})`
      : `${label}${transcript ? `\n${transcript}` : ''}`;

  addMessage(niche, threadId, 'customer', customerBody, [], {
    media: {
      type: mediaType,
      label,
      duration: mediaType === 'audio' ? duration : undefined,
      transcript,
      preview_url: previewUrl,
    },
  });

  logWebhook(niche, `whatsapp.media.${mediaType}_received`, 'inbound', {
    thread_id: threadId,
    media_type: mediaType,
    label,
    has_transcript: Boolean(transcript),
  });

  let reply = '';
  let buttons = [];
  let meta = {};
  let status = 'ok';

  if (mediaType === 'audio') {
    if (!transcript || containsAny(transcript, ['inaudible', 'unclear', 'noise'])) {
      reply = pick(
        `I received your **${duration} voice note**, but the audio was a bit unclear in offline demo mode. Could you type a quick word or tap an option below?`,
        `Aap ka **${duration} voice note** mil gaya hai, magar shor ki wajah se clear samajh nahi aaya. Please chota sa text likh dein ya neeche button press karein:`,
        `آپ کا **${duration} کا وائس میسج** موصول ہو گیا ہے، لیکن آف لائن ڈیمو میں آواز واضح نہیں تھی۔ براہ کرم مختصر پیغام لکھیں یا نیچے دیا گیا بٹن دبائیں:`
      );
      meta = {
        card: {
          type: 'media_ack',
          media_type: 'audio',
          status: 'Audio Unclear — Quick Options Offered',
          label: `Voice Note (${duration})`,
        },
      };
      if (niche === 'cod') {
        buttons = [
          { id: `confirm_order:${threadId}`, label: 'Confirm COD Order' },
          { id: `edit_address:${threadId}`, label: 'Update Address' },
        ];
      } else if (niche === 'clinic') {
        buttons = [{ id: 'clinic_location', label: 'Location & Timings' }];
      }
      addMessage(niche, threadId, 'bot', reply, buttons, meta);
      return { status, reply, media_handled: 'audio_fallback' };
    }

    // Voice note has clear speech transcript -> handle guardrail or acknowledge & guide
    if (niche === 'clinic' && containsAny(transcript, ['pain', 'dard', 'bleed', 'fever', 'swelling', 'medicine'])) {
      db.prepare('UPDATE clinic_threads SET bot_paused = 1, updated_at = ? WHERE workspace_id = ? AND thread_id = ?').run(nowStamp(), currentWorkspaceId(), threadId);
      reply = pick(
        `I transcribed your **${duration} voice note** (*"${transcript}"*). Because you mentioned clinical symptoms, I've paused automated booking and escalated this immediately to our doctor's reception desk at **${mkt.clinic_name}**.`,
        `Aap ka **${duration} voice note** (*"${transcript}"*) sun liya hai. Kyunki is mein pain/symptoms ka zikar hai, maine AI pause kar ke reception & doctor desk ko alert bhej diya hai.`,
        `آپ کا **${duration} کا وائس میسج** (*"${transcript}"*) سن لیا گیا ہے۔ علامات کی وجہ سے خودکار بوٹ روک کر فوری طور پر کلینک کے ڈاکٹر ڈیسک کو مطلع کر دیا گیا ہے۔`
      );
      status = 'guardrail_handoff';
      await dispatchAlert({
        event_type: 'medical_guardrail',
        niche: 'clinic',
        title: `Voice Note Medical Guardrail — ${threadId}`,
        message: `Audio transcript ("${transcript}") paused bot for doctor review.`,
        metadata: { thread_id: threadId, media_type: 'audio' },
      });
    } else {
      reply = pick(
        `Got your **${duration} voice note**! Transcript detected: *"${transcript}"*.\n\nWe've logged your request cleanly on thread **#${threadId}** — tap below or reply to proceed:`,
        `Shukriya! Aap ka **${duration} voice note** sun liya hai (*"${transcript}"*). Hum ne thread **#${threadId}** par request note kar li hai:`,
        `شکریہ! آپ کا **${duration} کا وائس نوٹ** موصول اور ٹرانسکرائب ہو گیا ہے (*"${transcript}"*)۔ ہم نے **#${threadId}** پر تفصیل محفوظ کر لی ہے:`
      );
      if (niche === 'cod') {
        buttons = [{ id: `confirm_order:${threadId}`, label: 'Confirm Order' }];
      }
    }
    meta = {
      card: {
        type: 'media_ack',
        media_type: 'audio',
        status: status === 'guardrail_handoff' ? 'Voice Guardrail Escalated' : 'Voice Note Transcribed',
        label: `Voice Note (${duration})`,
        detail: transcript,
      },
    };
    addMessage(niche, threadId, 'bot', reply, buttons, meta);
    return { status, reply, media_handled: 'audio_transcribed' };
  }

  // Image attachment handling (Live Vision AI OCR + Deterministic Receipt Parser)
  const combined = `${label} ${transcript} ${liveOcr?.summary || ''}`.toLowerCase();
  const receiptMeta = extractReceiptMetadata(`${label} ${transcript} ${liveOcr?.summary || ''} ${liveOcr?.reference_id || ''}`);
  const tid = liveOcr?.reference_id || receiptMeta.tid;
  const parsedAmount = Number(liveOcr?.extracted_amount || receiptMeta.parsed_amount || 0) || null;
  const ocrMode = liveOcr ? 'live_vision' : 'offline_ocr';

  if (liveOcr?.category === 'medical_prescription' || containsAny(combined, ['prescription', 'dawai', 'medicine', 'x-ray', 'xray', 'lab report', 'injury', 'rash', 'wound'])) {
    if (niche === 'clinic') {
      db.prepare('UPDATE clinic_threads SET bot_paused = 1, updated_at = ? WHERE workspace_id = ? AND thread_id = ?').run(nowStamp(), currentWorkspaceId(), threadId);
    }
    status = 'guardrail_handoff';
    reply = pick(
      `Medical Safety Policy: I've received your **${label}**, but I cannot interpret prescriptions, X-rays, or medical photos. I've paused automation and forwarded this image straight to our qualified doctor & reception team.`,
      `Medical Advisory: Aap ki **${label}** receive ho gayi hai, lekin AI doctor prescription ya lab report read nahi kar sakta. Maine chat senior medical team ko forward kar di hai.`,
      `طبی حفاظتی پالیسی: آپ کی تصویر (**${label}**) موصول ہو گئی ہے، لیکن بوٹ طبی نسخے یا رپورٹس کی تشخیص نہیں کر سکتا۔ خودکار نظام روک کر یہ تصویر ڈاکٹر اور ریسپشن ٹیم کو بھیج دی گئی ہے۔`
    );
    meta = {
      card: {
        type: 'media_ack',
        media_type: 'image',
        status: 'Medical Guardrail — Sent to Doctor',
        label,
      },
    };
    await dispatchAlert({
      event_type: 'medical_guardrail',
      niche,
      title: `Medical Photo Guardrail — #${threadId}`,
      message: `Customer sent medical image (${label}). Escalated for clinical review.`,
      metadata: { thread_id: threadId, label },
    });
  } else if (liveOcr?.category === 'payment_receipt' || containsAny(combined, ['payment', 'easypaisa', 'jazzcash', 'sadapay', 'raast', 'receipt', 'slip', 'bank', 'transfer', 'paid'])) {
    const pendingLink = plain(
      db
        .prepare("SELECT * FROM payment_links WHERE workspace_id = ? AND status = 'Pending' AND (thread_id = ? OR niche = ?) ORDER BY (thread_id = ?) DESC, id DESC LIMIT 1")
        .get(wsId, threadId, niche, threadId)
    );
    let matchedLinkCode = '';
    if (pendingLink && (tid || parsedAmount || liveOcr?.category === 'payment_receipt')) {
      markPaymentLinkPaid(pendingLink.link_code, 'receipt_ocr');
      matchedLinkCode = pendingLink.link_code;
    }

    const ocrBits = [
      tid ? `TID: **${tid}**` : null,
      parsedAmount ? `Amount: **${formatMoney(parsedAmount, mkt.currency)}**` : null,
      matchedLinkCode ? `Auto-Verified Link **#${matchedLinkCode}**` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    reply = pick(
      `Payment proof parsed (**${label}**)! ${ocrBits ? `OCR extracted: ${ocrBits}. ` : ''}Attached to **#${threadId}**${matchedLinkCode ? ' and marked deposit as Paid automatically!' : ' and queued for instant accounts verification.'}`,
      `Shukriya! Aap ki payment slip (**${label}**) parse ho gayi hai${ocrBits ? ` (${ocrBits})` : ''}. **#${threadId}** ke sath attach${matchedLinkCode ? ' aur auto-verify' : ''} ho gayi hai!`,
      `شکریہ! آپ کی ادائیگی کی رسید (**${label}**) اسکین اور **#${threadId}** کے ساتھ منسلک کر دی گئی ہے${matchedLinkCode ? ' اور ڈپازٹ خودکار طور پر کنفرم ہو گیا ہے' : ''}۔`
    );
    meta = {
      card: {
        type: 'media_ack',
        media_type: 'image',
        status: matchedLinkCode ? `Receipt Verified · #${matchedLinkCode} Paid` : 'Payment Receipt OCR Parsed',
        label,
        detail: [tid ? `Ref: ${tid}` : null, parsedAmount ? `Amt: ${formatMoney(parsedAmount, mkt.currency)}` : null, ocrMode === 'live_vision' ? 'Live Vision AI' : 'Offline OCR']
          .filter(Boolean)
          .join(' · '),
        tid,
        parsed_amount: parsedAmount,
        matched_link_code: matchedLinkCode,
        ocr_mode: ocrMode,
      },
    };
    logWebhook(niche, 'payment.screenshot_ocr_parsed', 'inbound', {
      thread_id: threadId,
      label,
      tid,
      parsed_amount: parsedAmount,
      matched_link_code: matchedLinkCode,
      ocr_mode: ocrMode,
    });
  } else if (liveOcr?.category === 'complaint' || containsAny(combined, ['damaged', 'broken', 'wrong', 'defect', 'complaint'])) {
    status = 'human_handoff';
    reply = pick(
      `I'm really sorry to see this issue in your photo (**${label}**)! I've escalated **#${threadId}** straight to a senior support manager for priority exchange/resolution.`,
      `Maazrat! Aap ki photo (**${label}**) dekh kar maine **#${threadId}** foran senior support manager ko transfer kar diya hai — abhi replace/resolve karte hain.`,
      `معذرت! آپ کی بھیجی گئی تصویر (**${label}**) کی بنیاد پر **#${threadId}** فوری طور پر سینیئر سپورٹ مینیجر کو منتقل کر دیا گیا ہے۔`
    );
    meta = {
      card: {
        type: 'media_ack',
        media_type: 'image',
        status: 'Priority Escalation — Manager Alerted',
        label,
      },
    };
    await dispatchAlert({
      event_type: 'human_handoff',
      niche,
      title: `Complaint Photo Escalation — #${threadId}`,
      message: `Customer uploaded issue image (${label}) on #${threadId}.`,
      metadata: { thread_id: threadId, label },
    });
  } else {
    reply = pick(
      `Image attachment received (**${label}**) and saved to **#${threadId}**! Our team can see this photo right inside your conversation.`,
      `Shukriya! Aap ki image (**${label}**) **#${threadId}** mein save ho gayi hai.`,
      `شکریہ! آپ کی تصویر (**${label}**) **#${threadId}** میں محفوظ کر لی گئی ہے۔`
    );
    meta = {
      card: {
        type: 'media_ack',
        media_type: 'image',
        status: 'Attachment Saved to Thread',
        label,
      },
    };
  }

  addMessage(niche, threadId, 'bot', reply, buttons, meta);
  return { status, reply, media_handled: 'image' };
}
