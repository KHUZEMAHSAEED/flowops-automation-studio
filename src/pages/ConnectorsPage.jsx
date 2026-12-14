import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, statusBadgeClass } from '../api.js';

const DATASET_LABELS = {
  cod_orders: { label: '1. COD Orders & Recovery', desc: 'Customer phone, city, SKU, COD value, courier, status, RTO saved' },
  clinic_appointments: { label: '2. Clinic Appointments', desc: 'Patient phone, treatment, doctor, slot time, status, reminders' },
  agency_leads: { label: '3. Agency Client Leads', desc: 'Client campaign, source, qualification score, tier, speed-to-lead (s)' },
  realestate_leads: { label: '4. Real Estate Property Leads', desc: 'Buyer budget, preferred area, property code, score, viewing slot' },
  restaurant_orders: { label: '5. Restaurant / Cloud Kitchen Orders', desc: 'Items ordered, delivery/pickup type, rider ETA, bill amount' },
  salon_bookings: { label: '6. Salon & Spa Bookings', desc: 'Treatment, stylist preference, slot date/time, package fee' },
  school_inquiries: { label: '7. School Admissions Inquiries', desc: 'Parent & student name, grade level, campus, fee inquiry, tour date' },
};

const NICHE_OPTIONS = [
  { id: 'cod', label: '1. COD E-Commerce' },
  { id: 'clinic', label: '2. Clinics' },
  { id: 'agency', label: '3. Agencies' },
  { id: 'realestate', label: '4. Real Estate' },
  { id: 'restaurant', label: '5. Kitchen / Restaurant' },
  { id: 'salon', label: '6. Salon / Spa' },
  { id: 'school', label: '7. School Admissions' },
];

export default function ConnectorsPage({ refreshKey, onNavigate, onToast }) {
  const [tab, setTab] = useState('whatsapp');
  const [state, setState] = useState(null);

  // Settings form state
  const [waMode, setWaMode] = useState('mock');
  const [waVerifyToken, setWaVerifyToken] = useState('flowops-verify-token');
  const [waAppSecret, setWaAppSecret] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waAccessToken, setWaAccessToken] = useState('');
  const [waDefaultNiche, setWaDefaultNiche] = useState('cod');

  const [alertProvider, setAlertProvider] = useState('mock');
  const [alertWebhookUrl, setAlertWebhookUrl] = useState('');
  const [telegramToken, setTelegramToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [courierProvider, setCourierProvider] = useState('mock');

  // Testers state
  const [waSimNiche, setWaSimNiche] = useState('cod');
  const [waSimFrom, setWaSimFrom] = useState('+92 300 5550199');
  const [waSimText, setWaSimText] = useState('Where is my parcel?');
  const [waResult, setWaResult] = useState(null);

  const [outboundTo, setOutboundTo] = useState('+92 300 5550199');
  const [outboundBody, setOutboundBody] = useState('Hi! Your COD order is confirmed and queued for dispatch.');

  const [inboundResp, setInboundResp] = useState(null);
  const [shopifyCustomer, setShopifyCustomer] = useState('Hamza Tariq');
  const [shopifyProduct, setShopifyProduct] = useState('Ceramic Beard Trimmer');
  const [shopifyTotal, setShopifyTotal] = useState('4250');

  const [wooCustomer, setWooCustomer] = useState('Sanaullah Khan');
  const [wooProduct, setWooProduct] = useState('Smart Posture Corrector');
  const [wooTotal, setWooTotal] = useState('2950');

  const [metaLeadName, setMetaLeadName] = useState('Bilal Qureshi');
  const [metaTargetNiche, setMetaTargetNiche] = useState('realestate');

  const [trackCourier, setTrackCourier] = useState('PostEx COD');
  const [trackCode, setTrackCode] = useState('PX-889120');
  const [trackResult, setTrackResult] = useState(null);

  const [csvPreview, setCsvPreview] = useState({ dataset: '', rows: '' });

  // Google Sheets & Calendar Sync state
  const [googleState, setGoogleState] = useState(null);
  const [googleMode, setGoogleMode] = useState('mock');
  const [googleWebhookUrl, setGoogleWebhookUrl] = useState('');
  const [googleCalendarId, setGoogleCalendarId] = useState('primary');
  const [googleOauthToken, setGoogleOauthToken] = useState('');

  async function loadState() {
    const [res, gRes] = await Promise.all([apiGet('/api/connectors/state'), apiGet('/api/integrations/google/state')]);
    setState(res);
    setGoogleState(gRes);
    setGoogleMode(gRes.mode || 'mock');
    setGoogleWebhookUrl(gRes.sheets_webhook_url || '');
    setGoogleCalendarId(gRes.calendar_id || 'primary');
    const s = res.settings;
    setWaMode(s.wa_mode);
    setWaVerifyToken(s.wa_verify_token);
    setWaPhoneId(s.wa_phone_number_id);
    setWaDefaultNiche(s.wa_default_niche);
    setAlertProvider(s.alert_provider);
    setAlertWebhookUrl(s.alert_webhook_url);
    setTelegramChatId(s.telegram_chat_id);
    setCourierProvider(s.courier_provider);
    setWaSimFrom(res.market.phone_placeholder);
    setOutboundTo(res.market.phone_placeholder);
  }

  useEffect(() => {
    loadState().catch(console.error);
  }, [refreshKey]);

  async function saveConnectorConfig(e) {
    if (e) e.preventDefault();
    const payload = {
      wa_mode: waMode,
      wa_verify_token: waVerifyToken,
      wa_phone_number_id: waPhoneId,
      wa_default_niche: waDefaultNiche,
      alert_provider: alertProvider,
      alert_webhook_url: alertWebhookUrl,
      telegram_chat_id: telegramChatId,
      courier_provider: courierProvider,
    };
    if (waAppSecret.trim()) payload.wa_app_secret = waAppSecret.trim();
    if (waAccessToken.trim()) payload.wa_access_token = waAccessToken.trim();
    if (telegramToken.trim()) payload.telegram_bot_token = telegramToken.trim();

    await apiPost('/api/connectors/settings', payload);
    setWaAppSecret('');
    setWaAccessToken('');
    setTelegramToken('');
    onToast('Connector configuration saved');
    await loadState();
  }

  async function verifyChallengeTest() {
    const challenge = `CHALLENGE-${Math.floor(1000 + Math.random() * 9000)}`;
    const url = `/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(waVerifyToken)}&hub.challenge=${challenge}`;
    const res = await fetch(url);
    const body = await res.text();
    if (res.ok && body === challenge) {
      onToast(`GET /api/webhooks/whatsapp verified (${challenge})`);
    } else {
      onToast(`Verification failed (${res.status})`, 'error');
    }
    await loadState();
  }

  async function simulateWhatsAppWebhook(e) {
    e.preventDefault();
    const payload = {
      object: 'whatsapp_business_account',
      niche: waSimNiche,
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: 'Webhook Prospect' }, wa_id: waSimFrom }],
                messages: [{ from: waSimFrom, id: `wamid.${Date.now()}`, type: 'text', text: { body: waSimText } }],
              },
            },
          ],
        },
      ],
    };
    const res = await apiPost('/api/webhooks/whatsapp', payload);
    setWaResult(res);
    onToast(`WhatsApp webhook routed to ${res.niche} (#${res.thread_id})`);
    await loadState();
  }

  async function sendManualOutbound(e) {
    e.preventDefault();
    const res = await apiPost('/api/connectors/send-whatsapp', {
      to: outboundTo,
      body: outboundBody,
      niche: waSimNiche,
    });
    setWaResult(res);
    onToast(`Outbound message logged (${res.delivery?.deliveryMode || 'mock'})`);
    await loadState();
  }

  async function triggerShopify() {
    const res = await apiPost('/api/webhooks/shopify-order', {
      order_number: Math.floor(3000 + Math.random() * 6000),
      customer: { first_name: shopifyCustomer, phone: state?.market?.phone_placeholder || '+92 300 4445566' },
      shipping_address: { city: state?.market?.cod_cities?.[0] || 'Lahore', address1: 'Street 9, Cavalry Ground' },
      line_items: [{ title: shopifyProduct, quantity: 1, price: Number(shopifyTotal || 3500) }],
      total_price: Number(shopifyTotal || 3500),
      currency: state?.market?.currency || 'PKR',
    });
    setInboundResp(res);
    onToast(`Shopify order #${res.order_code} created + COD bot started`);
    await loadState();
  }

  async function triggerWooCommerce() {
    const res = await apiPost('/api/webhooks/woocommerce-order', {
      id: Math.floor(4000 + Math.random() * 5000),
      billing: {
        first_name: wooCustomer,
        phone: state?.market?.phone_placeholder || '+92 321 7778899',
        city: state?.market?.cod_cities?.[1] || 'Karachi',
        address_1: 'Block 4, Clifton',
      },
      line_items: [{ name: wooProduct, quantity: 1, total: Number(wooTotal || 2950) }],
      total: Number(wooTotal || 2950),
      currency: state?.market?.currency || 'PKR',
    });
    setInboundResp(res);
    onToast(`WooCommerce order #${res.order_code} created + COD bot started`);
    await loadState();
  }

  async function triggerMetaLead() {
    const res = await apiPost('/api/webhooks/meta-lead', {
      lead_name: metaLeadName,
      phone: state?.market?.phone_placeholder || '+92 333 1122334',
      target_niche: metaTargetNiche,
      ad_name: 'Meta Instant Form — Phase 2 Live Webhook',
    });
    setInboundResp(res);
    onToast(`Meta Lead #${res.lead_code} routed to ${res.target_niche}`);
    await loadState();
  }

  async function testCourierTrack(e) {
    e.preventDefault();
    const res = await apiPost('/api/couriers/track', { courier: trackCourier, tracking_code: trackCode });
    setTrackResult(res.tracking);
    onToast(`Tracked ${res.tracking.courier} (${res.tracking.status})`);
    await loadState();
  }

  async function sendTestAlert(eventType) {
    const labels = {
      hot_lead: ['Hot Lead Ready for Closer', 'High-intent buyer budget verified via WhatsApp automation. Call within 5 minutes!'],
      human_handoff: ['Human Takeover Requested', 'Customer typed "agent please" — AI bot paused on active thread.'],
      medical_guardrail: ['Clinic Safety Guardrail Alert', 'Patient mentioned clinical symptoms — doctor / nurse review required immediately.'],
    };
    const [title, message] = labels[eventType] || labels.hot_lead;
    const res = await apiPost('/api/connectors/test-alert', { event_type: eventType, title, message });
    onToast(`Alert dispatched (${res.result.deliveryMode} / ${res.result.status})`);
    await loadState();
  }

  async function previewCsvDataset(dataset) {
    const res = await fetch(`/api/export/csv?dataset=${encodeURIComponent(dataset)}`);
    const text = await res.text();
    const firstLines = text.split(/\r?\n/).slice(0, 6).join('\n');
    setCsvPreview({ dataset, rows: firstLines });
    await loadState();
  }

  async function saveGoogleSyncConfig(e) {
    e.preventDefault();
    const payload = {
      mode: googleMode,
      sheets_webhook_url: googleWebhookUrl,
      calendar_id: googleCalendarId || 'primary',
    };
    if (googleOauthToken.trim()) payload.oauth_token = googleOauthToken.trim();
    await apiPost('/api/integrations/google/settings', payload);
    setGoogleOauthToken('');
    onToast('Google Sheets & Calendar sync config saved');
    await loadState();
  }

  async function runGoogleTestSync() {
    const res = await apiPost('/api/integrations/google/test-sync', {});
    onToast(`Google Sync OK: ${res.sheet?.status || 'Sheet synced'} & ${res.calendar?.status || 'Calendar synced'}`);
    await loadState();
  }

  if (!state) {
    return <div className="card">Loading Phase 2 Real-World Connectors...</div>;
  }

  const webhookUrl = `${window.location.origin}/api/webhooks/whatsapp`;

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Real-World Connectors &amp; Webhooks</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              WhatsApp Cloud API ({state.settings.wa_mode}), Shopify / WooCommerce / Meta Lead webhooks, Courier tracking adapters, Slack/Discord/Telegram alerts &amp; CSV exports.
            </p>
          </div>
          <div className="tab-bar">
            <button type="button" className={`btn btn-sm ${tab === 'whatsapp' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('whatsapp')}>
              WhatsApp Cloud API
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'inbound' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('inbound')}>
              Shopify / Woo / Meta
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'couriers' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('couriers')}>
              Couriers &amp; Alerts
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'google' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('google')}>
              Google Sheets &amp; Calendar
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'exports' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('exports')}>
              CSV Export &amp; Logs ({state.events.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'whatsapp' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Meta WhatsApp Cloud API Config</h2>
              <span className="badge badge-info">{waMode === 'live' ? 'Live Graph API' : 'Offline Mock Mode'}</span>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: '0.65rem 0.8rem', marginBottom: '0.85rem', fontSize: '0.8rem' }}>
              <div>
                <strong>Callback URL:</strong> <code>{webhookUrl}</code>
              </div>
              <div className="muted" style={{ marginTop: '0.2rem' }}>
                Supports <code>GET /api/webhooks/whatsapp</code> challenge verification and HMAC-SHA256 <code>X-Hub-Signature-256</code> verification when App Secret is saved.
              </div>
              <button type="button" className="btn btn-outline btn-xs" style={{ marginTop: '0.45rem' }} onClick={verifyChallengeTest}>
                Test Meta GET Challenge Verification
              </button>
            </div>
            <form onSubmit={saveConnectorConfig}>
              <div className="form-group">
                <label>Delivery Mode</label>
                <select value={waMode} onChange={(e) => setWaMode(e.target.value)}>
                  <option value="mock">Mock Mode (100% Offline, No Meta Token Needed)</option>
                  <option value="live">Live Meta Graph API v20.0 (Requires Token + Phone ID)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Default Inbound Niche Router</label>
                <select value={waDefaultNiche} onChange={(e) => setWaDefaultNiche(e.target.value)}>
                  {NICHE_OPTIONS.map((n) => (
                    <option key={n.id} value={n.id}>{n.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Verify Token (hub.verify_token)</label>
                <input type="text" value={waVerifyToken} onChange={(e) => setWaVerifyToken(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Meta App Secret {state.settings.wa_app_secret_set ? '(Configured)' : '(Optional offline)'}</label>
                <input type="password" value={waAppSecret} onChange={(e) => setWaAppSecret(e.target.value)} placeholder="Leave blank offline or enter App Secret to enforce HMAC" />
              </div>
              <div className="form-group">
                <label>Phone Number ID</label>
                <input type="text" value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} placeholder="e.g. 381920148302910" />
              </div>
              <div className="form-group">
                <label>Permanent System User Token {state.settings.wa_access_token_set ? '(Saved)' : '(Optional offline)'}</label>
                <input type="password" value={waAccessToken} onChange={(e) => setWaAccessToken(e.target.value)} placeholder="EAAG..." />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Save WhatsApp Connector Settings
              </button>
            </form>
          </div>

          <div className="stack">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Simulate Incoming Cloud API Webhook</h2>
                <span className="badge badge-success">POST /api/webhooks/whatsapp</span>
              </div>
              <form onSubmit={simulateWhatsAppWebhook}>
                <div className="form-group">
                  <label>Target Bot Engine</label>
                  <select value={waSimNiche} onChange={(e) => setWaSimNiche(e.target.value)}>
                    {NICHE_OPTIONS.map((n) => (
                      <option key={n.id} value={n.id}>{n.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Sender WhatsApp Number</label>
                  <input type="text" value={waSimFrom} onChange={(e) => setWaSimFrom(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Customer Text Message</label>
                  <input type="text" value={waSimText} onChange={(e) => setWaSimText(e.target.value)} placeholder="YES / Where is my parcel? / I have fever" />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Send Inbound Webhook Event
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(waSimNiche)}>
                    Open Target Niche Chat
                  </button>
                </div>
              </form>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Outbound Sender Tester</h2>
                <span className="badge badge-info">POST /api/connectors/send-whatsapp</span>
              </div>
              <form onSubmit={sendManualOutbound}>
                <div className="form-group">
                  <label>Recipient Phone</label>
                  <input type="text" value={outboundTo} onChange={(e) => setOutboundTo(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Message Body</label>
                  <textarea rows="2" value={outboundBody} onChange={(e) => setOutboundBody(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-outline btn-sm">
                  Dispatch Outbound Message
                </button>
              </form>
              {waResult && (
                <pre style={{ marginTop: '0.75rem', background: '#0f172a', color: '#e2e8f0', padding: '0.65rem', borderRadius: 8, fontSize: '0.72rem', overflowX: 'auto' }}>
                  {JSON.stringify(waResult, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'inbound' && (
        <div className="grid-3">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Shopify Order Webhook</h2>
              <span className="badge badge-info">POST /api/webhooks/shopify-order</span>
            </div>
            <p className="muted" style={{ fontSize: '0.8rem' }}>
              Parses Shopify <code>orders/create</code> payload, saves a COD order, and immediately dispatches a WhatsApp confirmation prompt.
            </p>
            <div className="form-group">
              <label>Customer Name</label>
              <input type="text" value={shopifyCustomer} onChange={(e) => setShopifyCustomer(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Product</label>
              <input type="text" value={shopifyProduct} onChange={(e) => setShopifyProduct(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Order Total ({state.market.currency})</label>
              <input type="number" value={shopifyTotal} onChange={(e) => setShopifyTotal(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={triggerShopify}>
                Fire Shopify Order Webhook
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('cod')}>
                View in COD
              </button>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">WooCommerce Order Webhook</h2>
              <span className="badge badge-info">POST /api/webhooks/woocommerce-order</span>
            </div>
            <p className="muted" style={{ fontSize: '0.8rem' }}>
              Parses WordPress WooCommerce <code>order.created</code> payload into the COD queue and triggers WhatsApp verification.
            </p>
            <div className="form-group">
              <label>Billing Customer</label>
              <input type="text" value={wooCustomer} onChange={(e) => setWooCustomer(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Product</label>
              <input type="text" value={wooProduct} onChange={(e) => setWooProduct(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Total ({state.market.currency})</label>
              <input type="number" value={wooTotal} onChange={(e) => setWooTotal(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={triggerWooCommerce}>
                Fire WooCommerce Webhook
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('cod')}>
                View in COD
              </button>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Meta Lead Ads Webhook</h2>
              <span className="badge badge-info">POST /api/webhooks/meta-lead</span>
            </div>
            <p className="muted" style={{ fontSize: '0.8rem' }}>
              Ingests Facebook/Instagram Instant Form <code>leadgen</code> events into Agency or Real Estate pipelines with Speed-to-Lead WhatsApp greeting.
            </p>
            <div className="form-group">
              <label>Target Pipeline</label>
              <select value={metaTargetNiche} onChange={(e) => setMetaTargetNiche(e.target.value)}>
                <option value="realestate">4. Real Estate Lead Qualifier</option>
                <option value="agency">3. Agency Speed-to-Lead</option>
              </select>
            </div>
            <div className="form-group">
              <label>Lead Full Name</label>
              <input type="text" value={metaLeadName} onChange={(e) => setMetaLeadName(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={triggerMetaLead}>
                Fire Meta Lead Ad Webhook
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(metaTargetNiche)}>
                Open Pipeline
              </button>
            </div>
          </div>

          {inboundResp && (
            <div className="card" style={{ gridColumn: '1 / -1' }}>
              <div className="card-header">
                <h2 className="card-title">Last Inbound Webhook Response</h2>
                <span className="badge badge-success">200 OK</span>
              </div>
              <pre style={{ margin: 0, background: '#0f172a', color: '#e2e8f0', padding: '0.75rem', borderRadius: 8, fontSize: '0.75rem', overflowX: 'auto' }}>
                {JSON.stringify(inboundResp, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {tab === 'couriers' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Courier Tracking Adapters ({state.settings.courier_provider} mode)</h2>
              <span className="badge badge-info">PostEx · TCS · Leopards · Aramex</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.55rem', marginBottom: '0.85rem' }}>
              {state.couriers.map((c) => (
                <div key={c.key} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.7rem', background: '#f8fafc' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{c.name}</div>
                  <div className="muted" style={{ fontSize: '0.74rem' }}>{c.region} · ETA: {c.eta_default}</div>
                </div>
              ))}
            </div>
            <form onSubmit={testCourierTrack}>
              <div className="form-group">
                <label>Courier Provider</label>
                <select value={trackCourier} onChange={(e) => setTrackCourier(e.target.value)}>
                  {state.couriers.map((c) => (
                    <option key={c.key} value={c.name}>{c.name} ({c.region})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Tracking Number (or try LPR-90211 / TCS-55401 / ARX-44109)</label>
                <input type="text" value={trackCode} onChange={(e) => setTrackCode(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Fetch Live Adapter Status
              </button>
            </form>

            {trackResult && (
              <div style={{ marginTop: '0.85rem', border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{trackResult.courier} · <code>{trackResult.tracking_code}</code></strong>
                  <span className="badge badge-success">{trackResult.status}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                  Location: <strong>{trackResult.current_location}</strong> · ETA: <strong>{trackResult.eta}</strong>
                </div>
                <div style={{ display: 'grid', gap: '0.3rem', marginTop: '0.55rem' }}>
                  {trackResult.checkpoints.map((cp, idx) => (
                    <div key={idx} style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', color: cp.done ? 'inherit' : 'var(--muted)' }}>
                      <span>{cp.done ? '[Done]' : '[Next]'} {cp.label}</span>
                      <span>{cp.hub}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Escalation Alert Forwarder</h2>
              <span className="badge badge-warn">{alertProvider.toUpperCase()}</span>
            </div>
            <form onSubmit={saveConnectorConfig}>
              <div className="form-group">
                <label>Alert Channel</label>
                <select value={alertProvider} onChange={(e) => setAlertProvider(e.target.value)}>
                  <option value="mock">Offline Audit Log (Default Zero-Config)</option>
                  <option value="slack">Slack Incoming Webhook</option>
                  <option value="discord">Discord Channel Webhook</option>
                  <option value="telegram">Telegram Bot API</option>
                </select>
              </div>
              {(alertProvider === 'slack' || alertProvider === 'discord') && (
                <div className="form-group">
                  <label>{alertProvider === 'slack' ? 'Slack' : 'Discord'} Webhook URL</label>
                  <input
                    type="text"
                    value={alertWebhookUrl}
                    onChange={(e) => setAlertWebhookUrl(e.target.value)}
                    placeholder="https://hooks.slack.com/services/... or https://discord.com/api/webhooks/..."
                  />
                </div>
              )}
              {alertProvider === 'telegram' && (
                <>
                  <div className="form-group">
                    <label>Telegram Bot Token {state.settings.telegram_bot_token_set ? '(Saved)' : ''}</label>
                    <input type="password" value={telegramToken} onChange={(e) => setTelegramToken(e.target.value)} placeholder="123456:ABC..." />
                  </div>
                  <div className="form-group">
                    <label>Telegram Chat ID</label>
                    <input type="text" value={telegramChatId} onChange={(e) => setTelegramChatId(e.target.value)} placeholder="-1001234567890" />
                  </div>
                </>
              )}
              <div className="form-group">
                <label>Courier Adapter Provider Mode</label>
                <select value={courierProvider} onChange={(e) => setCourierProvider(e.target.value)}>
                  <option value="mock">Mock Adapter (Realistic Offline Checkpoints)</option>
                  <option value="live">Live API Interface (Fallback to Mock if Key Unset)</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Alert &amp; Courier Config
              </button>
            </form>

            <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.45rem' }}>
                Trigger Live Alert Events (also fires automatically inside all 7 bots)
              </div>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-xs" onClick={() => sendTestAlert('hot_lead')}>
                  Test Hot Lead Alert
                </button>
                <button type="button" className="btn btn-outline btn-xs" onClick={() => sendTestAlert('human_handoff')}>
                  Test Human Handoff Alert
                </button>
                <button type="button" className="btn btn-outline btn-xs" onClick={() => sendTestAlert('medical_guardrail')}>
                  Test Medical Guardrail Alert
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'google' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Live Google Sheets &amp; Calendar Sync</h2>
              <span className="badge badge-info">{googleMode === 'mock' ? 'Offline Simulated Sync' : googleMode.toUpperCase()}</span>
            </div>
            <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
              Automatically appends rows to Google Sheets on COD confirmations &amp; Hot leads, and creates Calendar events for Clinic, Salon, Real Estate &amp; School bookings inside this workspace.
            </p>
            <form onSubmit={saveGoogleSyncConfig}>
              <div className="form-group">
                <label>Sync Delivery Mode</label>
                <select value={googleMode} onChange={(e) => setGoogleMode(e.target.value)}>
                  <option value="mock">Mock Mode (100% Offline SQLite Sync Feed)</option>
                  <option value="live">Live Google Webhook &amp; Calendar OAuth API</option>
                </select>
              </div>
              <div className="form-group">
                <label>Google Sheets / Apps Script Webhook URL</label>
                <input
                  type="text"
                  value={googleWebhookUrl}
                  onChange={(e) => setGoogleWebhookUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                />
              </div>
              <div className="form-group">
                <label>Google Calendar ID</label>
                <input
                  type="text"
                  value={googleCalendarId}
                  onChange={(e) => setGoogleCalendarId(e.target.value)}
                  placeholder="primary"
                />
              </div>
              <div className="form-group">
                <label>
                  Google OAuth Token {googleState?.oauth_token_set ? '(Encrypted on server)' : '(Optional offline)'}
                </label>
                <input
                  type="password"
                  value={googleOauthToken}
                  onChange={(e) => setGoogleOauthToken(e.target.value)}
                  placeholder="Leave blank offline or paste Bearer OAuth token"
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Google Sync Config
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={runGoogleTestSync}>
                  Run Live Sheet + Calendar Test Sync
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Workspace Google Sync Log ({googleState?.events?.length || 0})</h2>
              <span className="badge badge-success">Tenant Scoped</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Service</th>
                    <th>Action</th>
                    <th>Summary</th>
                    <th>Mode</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(googleState?.events || []).map((ev) => (
                    <tr key={ev.id}>
                      <td className="muted">{ev.created_at}</td>
                      <td><strong>{ev.service}</strong></td>
                      <td><code>{ev.action}</code></td>
                      <td>{ev.summary}</td>
                      <td><span className="badge badge-info">{ev.delivery_mode}</span></td>
                      <td><span className={statusBadgeClass(ev.status)}>{ev.status}</span></td>
                    </tr>
                  ))}
                  {(!googleState?.events || googleState.events.length === 0) && (
                    <tr>
                      <td colSpan="6" className="muted" style={{ textAlign: 'center', padding: '1rem' }}>
                        No sync events yet in this workspace. Confirm a COD order, book a Clinic slot, or click Test Sync.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'exports' && (
        <div className="stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Google Sheets / CRM One-Click CSV Exports</h2>
              <span className="badge badge-info">GET /api/export/csv?dataset=...</span>
            </div>
            <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
              Download RFC-4180 compliant CSV files ready for Google Sheets (<code>=IMPORTDATA</code> or File -&gt; Import), HubSpot, or Pipedrive.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.75rem' }}>
              {state.datasets.map((ds) => {
                const info = DATASET_LABELS[ds] || { label: ds, desc: 'Export table rows as CSV' };
                return (
                  <div key={ds} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.75rem', background: '#fff' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{info.label}</div>
                    <div className="muted" style={{ fontSize: '0.76rem', margin: '0.25rem 0 0.6rem' }}>{info.desc}</div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <a
                        href={`/api/export/csv?dataset=${encodeURIComponent(ds)}`}
                        download={`flowops-${ds}.csv`}
                        className="btn btn-primary btn-xs"
                        onClick={() => onToast(`Exporting flowops-${ds}.csv`)}
                      >
                        Download CSV
                      </a>
                      <button type="button" className="btn btn-outline btn-xs" onClick={() => previewCsvDataset(ds)}>
                        Preview Rows
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {csvPreview.rows && (
              <div style={{ marginTop: '0.85rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  CSV Preview: <code>flowops-{csvPreview.dataset}.csv</code>
                </div>
                <pre style={{ margin: 0, background: '#0f172a', color: '#e2e8f0', padding: '0.65rem', borderRadius: 8, fontSize: '0.72rem', overflowX: 'auto' }}>
                  {csvPreview.rows}
                </pre>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Connector &amp; Integration Audit Log</h2>
              <span className="badge badge-success">Live SQLite Log</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Connector</th>
                    <th>Event</th>
                    <th>Target</th>
                    <th>Mode</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="muted">{ev.created_at}</td>
                      <td><strong>{ev.connector_type}</strong></td>
                      <td><code>{ev.event_name}</code></td>
                      <td>{ev.target}</td>
                      <td><span className="badge badge-info">{ev.delivery_mode}</span></td>
                      <td><span className={statusBadgeClass(ev.status)}>{ev.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
