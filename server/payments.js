import { addMessage, currentWorkspaceId, effectiveMarketConfig, formatMoney, getDb, getSetting, logConnectorEvent, logWebhook, nowStamp, plain, plainAll } from './db.js';

function normalizePhoneKey(phone) {
  const digits = String(phone || '').replace(/\D+/g, '');
  return digits.length >= 7 ? digits.slice(-10) : String(phone || '').trim();
}

export function evaluateCodOrderRisk({ phone = '', customer_name = '', city = '', amount = 0, currency = 'PKR' }) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const norm = normalizePhoneKey(phone);
  const profiles = plainAll(db.prepare('SELECT * FROM buyer_risk_profiles WHERE workspace_id = ?').all(wsId));
  const match = profiles.find((p) => normalizePhoneKey(p.phone) === norm || p.phone === phone);

  let score = 20;
  const reasons = [];

  if (match) {
    const rto = Number(match.rto_refused_count || 0);
    const deliv = Number(match.delivered_count || 0);
    if (rto >= 2) {
      score += 58;
      reasons.push(`${rto} prior COD parcel refusals`);
    } else if (rto === 1) {
      score += 30;
      reasons.push('1 prior COD refusal on file');
    }
    if (deliv >= 2) {
      score -= 20;
      reasons.push(`${deliv} verified completed deliveries`);
    }
  }

  const amt = Number(amount || 0);
  const highTicketLimit = currency === 'USD' ? 140 : 12000;
  if (amt >= highTicketLimit) {
    score += 32;
    reasons.push(`High-value COD ticket (>= ${formatMoney(highTicketLimit, currency)})`);
  }

  const clamped = Math.max(5, Math.min(98, score));
  const risk_tier = clamped >= 65 ? 'High Risk' : clamped >= 35 ? 'Medium' : 'Trusted';
  const require_deposit = risk_tier === 'High Risk';
  const deposit_amount = currency === 'USD' ? Math.max(10, Math.round(amt * 0.12)) : Math.max(400, Math.round((amt * 0.1) / 50) * 50);

  return {
    phone: phone || 'Unknown',
    customer_name: customer_name || match?.customer_name || 'Buyer',
    city,
    risk_score: clamped,
    risk_tier,
    require_deposit,
    deposit_amount,
    currency,
    reason: reasons.join(' · ') || 'Standard first-time COD profile',
  };
}

export function recordBuyerRiskOutcome(phone, customer_name = 'Customer', outcome = 'rto', reason = '') {
  if (!phone) return null;
  const db = getDb();
  const wsId = currentWorkspaceId();
  const profiles = plainAll(db.prepare('SELECT * FROM buyer_risk_profiles WHERE workspace_id = ?').all(wsId));
  const norm = normalizePhoneKey(phone);
  const existing = profiles.find((p) => normalizePhoneKey(p.phone) === norm || p.phone === phone);

  let deliv = Number(existing?.delivered_count || 0);
  let rto = Number(existing?.rto_refused_count || 0);
  if (outcome === 'rto') rto += 1;
  else if (outcome === 'delivered') deliv += 1;
  else if (outcome === 'trust') rto = 0;

  const evalRes = (() => {
    let s = 20 + (rto >= 2 ? 58 : rto === 1 ? 30 : 0) - (deliv >= 2 ? 20 : 0);
    s = Math.max(5, Math.min(98, s));
    return { score: s, tier: s >= 65 ? 'High Risk' : s >= 35 ? 'Medium' : 'Trusted' };
  })();

  const stamp = nowStamp();
  if (existing) {
    db.prepare(
      'UPDATE buyer_risk_profiles SET customer_name = ?, delivered_count = ?, rto_refused_count = ?, risk_score = ?, risk_tier = ?, last_reason = ?, updated_at = ? WHERE id = ? AND workspace_id = ?'
    ).run(customer_name || existing.customer_name, deliv, rto, evalRes.score, evalRes.tier, reason || existing.last_reason, stamp, existing.id, wsId);
  } else {
    db.prepare(
      'INSERT INTO buyer_risk_profiles (workspace_id, phone, customer_name, delivered_count, rto_refused_count, risk_score, risk_tier, last_reason, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(wsId, phone, customer_name, deliv, rto, evalRes.score, evalRes.tier, reason || (outcome === 'rto' ? 'COD cancellation logged' : 'Trusted buyer'), stamp);
  }
  return evalRes;
}

export function createPaymentLink({
  niche = 'cod',
  thread_id = '',
  customer_name = 'Valued Customer',
  phone = '',
  title = 'Order Advance Deposit',
  total_amount = 0,
  deposit_amount = 0,
  currency = '',
  gateway = '',
  send_to_chat = true,
}) {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const mkt = effectiveMarketConfig();
  const langMode = getSetting('lang_mode', 'en');
  const cur = currency || mkt.currency;
  const total = Math.max(1, Number(total_amount || 0));
  const deposit = Math.max(1, Number(deposit_amount || Math.round(total * 0.2)));
  const gw = gateway || (cur === 'USD' ? 'Stripe Checkout Link' : 'Easypaisa / JazzCash / Raast');
  const linkCode = `PAY-${Math.floor(4000 + Math.random() * 5999)}`;
  const payUrl = `https://pay.flowops.pk/i/${linkCode}`;
  const stamp = nowStamp();

  db.prepare(
    'INSERT INTO payment_links (workspace_id, link_code, niche, thread_id, customer_name, phone, title, total_amount, deposit_amount, currency, gateway, pay_url, status, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(wsId, linkCode, niche, thread_id, customer_name, phone, title, total, deposit, cur, gw, payUrl, 'Pending', '', stamp);

  logWebhook(niche, 'payment.link_created', 'outbound', {
    link_code: linkCode,
    thread_id,
    deposit_amount: deposit,
    currency: cur,
    gateway: gw,
  });
  logConnectorEvent('payments', 'payment.link.created', linkCode, 'mock', 'Pending Payment', {
    niche,
    thread_id,
    deposit_amount: deposit,
    currency: cur,
    pay_url: payUrl,
  });

  if (send_to_chat && thread_id) {
    const depFormatted = formatMoney(deposit, cur);
    const totalFormatted = formatMoney(total, cur);
    const body =
      langMode === 'ur-script'
        ? `محترم ${customer_name}، **${title}** کی تصدیق کے لیے براہ کرم **${depFormatted}** ایڈوانس جمع کروائیں (کل رقم: ${totalFormatted})۔\nنیچے بٹن سے فوری ادائیگی مکمل کریں:`
        : langMode === 'ur'
          ? `Assalam-o-Alaikum ${customer_name}! **${title}** lock karne ke liye **${depFormatted}** deposit (${totalFormatted} total mein se) **${gw}** ke zariye pay karein:`
          : `Hi ${customer_name}! To confirm **${title}**, please complete a **${depFormatted}** advance deposit *(of ${totalFormatted} total)* via **${gw}**:`;

    addMessage(
      niche,
      thread_id,
      'bot',
      body,
      [{ id: `pay_link:${linkCode}`, label: `Pay ${depFormatted} Now` }],
      {
        card: {
          type: 'payment_link',
          link_code: linkCode,
          title,
          deposit_amount: depFormatted,
          total_amount: totalFormatted,
          gateway: gw,
          pay_url: payUrl,
          status: 'Pending',
        },
      }
    );
  }

  return plain(db.prepare('SELECT * FROM payment_links WHERE workspace_id = ? AND link_code = ?').get(wsId, linkCode));
}

export function markPaymentLinkPaid(linkCode, source = 'gateway.webhook') {
  const db = getDb();
  const wsId = currentWorkspaceId();
  const link = plain(db.prepare('SELECT * FROM payment_links WHERE workspace_id = ? AND link_code = ?').get(wsId, linkCode));
  if (!link) return { error: 'Payment link not found' };
  if (link.status === 'Paid') return { ok: true, link, already_paid: true };

  const stamp = nowStamp();
  db.prepare("UPDATE payment_links SET status = 'Paid', paid_at = ? WHERE workspace_id = ? AND link_code = ?").run(stamp, wsId, linkCode);

  if (link.niche === 'cod' && link.thread_id) {
    db.prepare(
      "UPDATE cod_orders SET status = 'COD-Confirmed' WHERE workspace_id = ? AND order_code = ? AND status IN ('Pending Confirmation', 'Awaiting Deposit', 'Abandoned Cart')"
    ).run(wsId, link.thread_id);
  }
  if (link.phone) {
    recordBuyerRiskOutcome(link.phone, link.customer_name, 'delivered', `Verified advance deposit via ${link.gateway}`);
  }

  const updated = plain(db.prepare('SELECT * FROM payment_links WHERE workspace_id = ? AND link_code = ?').get(wsId, linkCode));
  const amountFormatted = formatMoney(link.deposit_amount, link.currency);
  const langMode = getSetting('lang_mode', 'en');

  if (link.thread_id) {
    const confirmText =
      langMode === 'ur-script'
        ? `ادائیگی موصول ہو گئی ہے! **#${linkCode}** (${amountFormatted}) کی تصدیق مکمل ہو گئی اور آپ کی درخواست کنفرم کر دی گئی ہے۔`
        : langMode === 'ur'
          ? `Payment receive ho gayi hai! **#${linkCode}** (${amountFormatted}) verify ho kar aap ki booking/order confirm ho gaya hai.`
          : `Payment **VERIFIED** for **#${linkCode}** (${amountFormatted} via ${link.gateway})! Your order/booking is now confirmed for priority processing.`;
    addMessage(link.niche, link.thread_id, 'bot', confirmText, [], {
      card: {
        type: 'payment_link',
        link_code: linkCode,
        title: link.title,
        deposit_amount: amountFormatted,
        total_amount: formatMoney(link.total_amount, link.currency),
        gateway: link.gateway,
        pay_url: link.pay_url,
        status: 'Paid',
      },
    });
  }

  logWebhook(link.niche, 'payment.link_paid', 'inbound', {
    link_code: linkCode,
    source,
    deposit_amount: link.deposit_amount,
    currency: link.currency,
  });
  logConnectorEvent('payments', 'payment.webhook.paid', linkCode, 'webhook', 'Paid (200)', {
    link_code: linkCode,
    niche: link.niche,
    amount: link.deposit_amount,
  });
  return { ok: true, link: updated };
}
