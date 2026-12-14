import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

export default function RestaurantPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [activeThread, setActiveThread] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [humanReply, setHumanReply] = useState('');
  const [proposalMeta, setProposalMeta] = useState(null);

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/restaurant/state', threadId ? { thread_id: threadId } : {});
    setState(res);
    setActiveThread(res.active_thread);
    setCustomerName((prev) => prev || (res.market.mode === 'pk' ? 'Aliya Farooq' : 'Noah Reed'));
    setPhone((prev) => prev || res.market.phone_placeholder);
    setAddress((prev) => prev || (res.market.mode === 'pk' ? 'House 9, Block C, Gulberg III' : 'Marina Promenade Apt 402'));
  }

  useEffect(() => {
    setCustomerName('');
    setPhone('');
    setAddress('');
    load('');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading Restaurant Prototype...</div>;

  const cur = state.market.currency;
  const activeOrder = state.orders.find((o) => o.order_code === activeThread) || state.orders[0];
  const paused = activeOrder ? Number(activeOrder.bot_paused) === 1 : false;

  async function startOrder(e) {
    e.preventDefault();
    const res = await apiPost('/api/restaurant/orders', {
      customer_name: customerName,
      phone,
      address,
      item_code: itemCode,
    });
    onToast(`Started direct WhatsApp order #${res.order_code}`);
    await load(res.order_code);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/restaurant/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/restaurant/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function advanceOrder(orderCode) {
    const res = await apiPost('/api/restaurant/advance', { order_code: orderCode });
    onToast(`Order #${orderCode} updated to ${res.status}`);
    await load(orderCode);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/restaurant/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Shift Manager (AI Paused)');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/restaurant/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 5: {state.market.rest_name} — Direct Kitchen Orders Bot
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Convert Instagram/WhatsApp food inquiries into direct orders with zero aggregator commission, Delivery/Pickup routing, and live kitchen updates.
            </p>
          </div>
          <span className="badge badge-info">Delivery ETA: {state.market.rest_delivery_eta}</span>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="restaurant" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Start Direct WhatsApp Order</h2>
              <span className="badge badge-neutral">0% Commission</span>
            </div>
            <form onSubmit={startOrder}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Customer Name</label>
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WhatsApp Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-group">
                <label>Pre-selected Dish (Optional)</label>
                <select value={itemCode} onChange={(e) => setItemCode(e.target.value)}>
                  <option value="">Browse Full Menu on WhatsApp</option>
                  {state.menu.map((m) => (
                    <option key={m.item_code} value={m.item_code}>
                      {m.name} — {formatMoney(state.market.mode === 'pk' ? m.price_pk : m.price_intl, cur)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Delivery Address</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Launch Direct Food Order Chat
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="K"
            title={state.market.rest_name}
            subtitle={activeOrder ? `#${activeOrder.order_code} · ${activeOrder.customer_name} (${activeOrder.status})` : 'Kitchen Bot'}
            badgeText={paused ? 'Manager Mode' : 'Kitchen AI'}
            badgeClass={paused ? 'badge badge-warn' : 'badge badge-success'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['Menu bhejein', 'Mera order kahan hai?', 'Manager se baat karni hai']
                : ['Show full menu', 'Track my order', 'Talk to manager']
            }
            placeholder={state.lang_mode === 'ur' ? 'Menu, deal, ya order status poochein...' : 'Ask for menu, deal price, or order status...'}
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Direct Orders</div>
              <div className="kpi-val">{state.kpis.total_orders}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Kitchen Active</div>
              <div className="kpi-val">{state.kpis.active_kitchen}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Direct Sales</div>
              <div className="kpi-val">{formatMoney(state.kpis.direct_revenue, cur)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">25% App Fee Saved</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                {formatMoney(state.kpis.commission_saved, cur)}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">2. Kitchen Display &amp; Direct Order Queue</h2>
                <span className="muted">Click any order to view chat, or advance status to notify the customer on WhatsApp</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer &amp; Type</th>
                    <th>Items &amp; Total</th>
                    <th>Status</th>
                    <th>Kitchen Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.orders.map((o) => {
                    const isActive = o.order_code === activeThread;
                    const canAdvance = ['Preparing', 'Out for Delivery'].includes(o.status);
                    return (
                      <tr
                        key={o.order_code}
                        className={isActive ? 'active-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => load(o.order_code)}
                      >
                        <td><strong>#{o.order_code}</strong></td>
                        <td>
                          <div>{o.customer_name}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>{o.order_type} · {o.address}</div>
                        </td>
                        <td>
                          <div>{o.items_summary || 'Selecting items'}</div>
                          <strong>{formatMoney(o.amount, o.currency)}</strong>
                        </td>
                        <td><span className={statusBadgeClass(o.status)}>{o.status}</span></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {canAdvance ? (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => advanceOrder(o.order_code)}>
                              {o.status === 'Preparing' ? 'Dispatch Rider' : 'Mark Delivered'}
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
                <h3 className="card-title">3. Shift Manager Takeover (#{activeThread})</h3>
                <span className="muted">Send a direct kitchen note into the customer&apos;s WhatsApp chat.</span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={toggleBot}>
                {paused ? 'Resume AI Bot' : 'Pause AI Bot'}
              </button>
            </div>
            <form onSubmit={submitHumanReply} style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="text" value={humanReply} onChange={(e) => setHumanReply(e.target.value)} placeholder="Reply as Kitchen Manager..." />
              <button type="submit" className="btn btn-primary">Send as Staff</button>
            </form>
          </div>

          <WebhookLog title="4. Live Kitchen & Order Webhook Trace" subtitle="Menu selections, kitchen tickets & rider status updates" logs={state.logs} />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.rest_name}
          nicheTitle="Restaurant & Cloud Kitchen Direct WhatsApp Ordering"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            'Interactive WhatsApp Menu & Deal Ordering flow with Delivery/Pickup selection',
            'Instant Kitchen Display order tickets + live Preparing / Out for Delivery WhatsApp cards',
            'English & Roman Urdu support for menu, deal prices & rider ETA queries',
            'Zero aggregator commission direct repeat-order customer database',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
