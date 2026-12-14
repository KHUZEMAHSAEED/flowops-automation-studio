import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

export default function CodPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [proposalMeta, setProposalMeta] = useState(null);
  const [activeThread, setActiveThread] = useState('');
  const [productId, setProductId] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [qty, setQty] = useState(1);
  const [address, setAddress] = useState('');
  const [humanReply, setHumanReply] = useState('');

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/cod/state', threadId ? { thread_id: threadId } : {});
    setState(res);
    setActiveThread(res.active_thread);
    if (res.products.length > 0 && !res.products.some((p) => Number(p.id) === Number(productId))) {
      setProductId(res.products[0].id);
    }
    setCustomerName((prev) => prev || (res.market.mode === 'pk' ? 'Saad Ahmed' : 'Daniel Brooks'));
    setPhone((prev) => prev || res.market.phone_placeholder);
    setCity((prev) => (res.market.cod_cities.includes(prev) ? prev : res.market.cod_cities[0]));
    setAddress((prev) => prev || (res.market.mode === 'pk' ? 'House 14, Street 7, Gulberg II' : 'Apt 902, Downtown Boulevard'));
  }

  useEffect(() => {
    setCustomerName('');
    setPhone('');
    setCity('');
    setAddress('');
    load('');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading COD Prototype...</div>;

  const cur = state.market.currency;
  const activeOrder = state.orders.find((o) => o.order_code === activeThread) || state.orders[0];
  const paused = activeOrder ? Number(activeOrder.bot_paused) === 1 : false;

  async function placeOrder(abandoned) {
    const res = await apiPost('/api/cod/orders', {
      product_id: Number(productId),
      customer_name: customerName,
      phone,
      city,
      qty: Number(qty || 1),
      address,
      abandoned,
    });
    onToast(
      abandoned
        ? `Abandoned cart #${res.order_code} nudged on WhatsApp`
        : `COD Order #${res.order_code} sent for confirmation`
    );
    await load(res.order_code);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/cod/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/cod/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/cod/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Human Staff (AI Paused)');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/cod/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  async function dispatchOrder(orderCode) {
    await apiPost('/api/cod/dispatch', { order_code: orderCode });
    onToast(`Order #${orderCode} dispatched & tracking sent on WhatsApp`);
    await load(orderCode);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 1: {state.market.cod_store_name} — COD Recovery &amp; Sales Bot
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Place a test COD order or abandoned cart on the left, confirm/cancel in WhatsApp, and watch RTO savings &amp; Shopify tags update live.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge badge-info">
              Courier: {state.market.cod_courier} · RTO Fee/Return: {formatMoney(state.market.cod_rto_cost, cur)}
            </span>
            <a
              href="/api/export/csv?dataset=cod_orders"
              download="flowops-cod_orders.csv"
              className="btn btn-outline btn-xs"
            >
              Export Orders CSV
            </a>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="cod" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulated Store Checkout</h2>
              <span className="badge badge-neutral">Shopify / WooCommerce</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                placeOrder(false);
              }}
            >
              <div className="form-group">
                <label>Product</label>
                <select value={productId} onChange={(e) => setProductId(Number(e.target.value))}>
                  {state.products.map((p) => {
                    const price = state.market.mode === 'pk' ? p.price_pk : p.price_intl;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(price, cur)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Customer Name</label>
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WhatsApp Phone</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>City</label>
                  <select value={city} onChange={(e) => setCity(e.target.value)}>
                    {state.market.cod_cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Quantity</label>
                  <input type="number" min="1" max="5" value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label>Delivery Address</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  Place COD Order
                </button>
                <button type="button" className="btn btn-warn" onClick={() => placeOrder(true)}>
                  Simulate Abandoned Cart
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setCustomerName('Kamran Repeat-RTO');
                    setPhone(state.market.mode === 'pk' ? '+92 311 0009911' : '+971 50 0009911');
                    onToast('Loaded flagged repeat-RTO phone (+2 returns) — submit COD Order to test Anti-RTO Deposit Gate');
                  }}
                >
                  Load Risky Buyer
                </button>
              </div>
            </form>
          </div>

          <div data-tour="cod-simulator">
            <WhatsAppSimulator
              avatar="Z"
            title={state.market.cod_store_name}
            subtitle={activeOrder ? `#${activeOrder.order_code} · ${activeOrder.customer_name} (${activeOrder.status})` : 'WhatsApp Cloud API'}
            badgeText={paused ? 'Human Mode' : 'AI Active'}
            badgeClass={paused ? 'badge badge-warn' : 'badge badge-success'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['Glow serum ki price kya hai?', 'Mera parcel kahan hai?', 'Human se baat karni hai']
                : ['Price of Glow Serum?', 'Track my order', 'Talk to human']
            }
            placeholder={
              state.lang_mode === 'ur'
                ? 'Customer ki tarah likhein (price, parcel, address)...'
                : 'Type as customer (e.g. price, track, address)...'
            }
            onSendText={sendText}
            onClickButton={clickButton}
          />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Total Orders</div>
              <div className="kpi-val">{state.kpis.total_orders}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">COD Confirmed</div>
              <div className="kpi-val">
                {state.kpis.confirm_rate}% ({state.kpis.confirmed_count})
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">RTO Shipping Saved</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                {formatMoney(state.kpis.rto_saved, cur)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Recovered Carts</div>
              <div className="kpi-val">{formatMoney(state.kpis.recovered_value, cur)}</div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">2. Store Owner Live COD Queue</h2>
                <span className="muted">Click any order row to inspect or test its WhatsApp conversation</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer &amp; City</th>
                    <th>Item &amp; COD</th>
                    <th>Courier / Track</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {state.orders.map((o) => {
                    const isActive = o.order_code === activeThread;
                    const canDispatch = o.status === 'COD-Confirmed';
                    return (
                      <tr
                        key={o.order_code}
                        className={isActive ? 'active-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => load(o.order_code)}
                      >
                        <td>
                          <strong>#{o.order_code}</strong>
                        </td>
                        <td>
                          <div>{o.customer_name}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            {o.city} · {o.address}
                          </div>
                        </td>
                        <td>
                          <div>{o.product_name}</div>
                          <strong>{formatMoney(o.amount, o.currency)}</strong>
                        </td>
                        <td>
                          <div>{o.courier}</div>
                          <code style={{ fontSize: '0.75rem' }}>{o.tracking_code}</code>
                        </td>
                        <td>
                          <span className={statusBadgeClass(o.status)}>{o.status}</span>
                          {o.risk && (
                            <div style={{ marginTop: '0.2rem' }}>
                              <span
                                className={
                                  o.risk.risk_tier === 'High Risk'
                                    ? 'badge badge-danger'
                                    : o.risk.risk_tier === 'Medium'
                                      ? 'badge badge-warn'
                                      : 'badge badge-success'
                                }
                              >
                                Risk: {o.risk.risk_tier} ({o.risk.risk_score})
                              </span>
                            </div>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {canDispatch ? (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => dispatchOrder(o.order_code)}>
                              Dispatch
                            </button>
                          ) : (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => load(o.order_code)}>
                              Open Chat
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">3. Human Agent Takeover (#{activeThread})</h3>
                <span className="muted">Reply directly into the customer&apos;s WhatsApp chat; pauses AI automation for this order.</span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={toggleBot}>
                {paused ? 'Resume AI Bot' : 'Pause AI Bot'}
              </button>
            </div>
            <form onSubmit={submitHumanReply} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={humanReply}
                onChange={(e) => setHumanReply(e.target.value)}
                placeholder="Type human support message to customer..."
              />
              <button type="submit" className="btn btn-primary">
                Send as Staff
              </button>
            </form>
          </div>

          <WebhookLog
            title="4. Live Webhook & Workflow Execution Trace"
            subtitle="Real inbound/outbound payloads logged by Node API"
            logs={state.logs}
          />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.cod_store_name}
          nicheTitle="COD Recovery & WhatsApp Sales Assistant"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            'Instant WhatsApp COD Confirmation flow (Confirm / Edit Address / Cancel buttons)',
            `Shopify / WooCommerce order tag sync + ${state.market.cod_courier} tracking card lookups`,
            'Automated Abandoned Checkout follow-up sequence (30–45 min delay)',
            '24/7 English & Roman Urdu Catalog FAQ + Human Staff Takeover console',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
