import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';

export default function PaymentsPage({ refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [niche, setNiche] = useState('salon');
  const [threadId, setThreadId] = useState('SALON-DEMO');
  const [customerName, setCustomerName] = useState('Hina Bridal Client');
  const [title, setTitle] = useState('Bridal Hair & Makeup Slot Hold Deposit');
  const [totalAmount, setTotalAmount] = useState('18500');
  const [depositAmount, setDepositAmount] = useState('3500');

  const [riskPhone, setRiskPhone] = useState('+92 311 0009911');
  const [riskAmount, setRiskAmount] = useState('6500');
  const [riskResult, setRiskResult] = useState(null);

  async function load() {
    const res = await apiGet('/api/payments/state');
    setState(res);
  }

  useEffect(() => {
    load().catch(console.error);
  }, [refreshKey]);

  async function createLink(e) {
    e.preventDefault();
    const res = await apiPost('/api/payments/create', {
      niche,
      thread_id: threadId,
      customer_name: customerName,
      title,
      total_amount: Number(totalAmount || 5000),
      deposit_amount: Number(depositAmount || 500),
      send_to_chat: true,
    });
    onToast(`Payment link #${res.link.link_code} sent into ${niche} WhatsApp chat`);
    await load();
  }

  async function simulatePaid(linkCode) {
    await apiPost('/api/payments/webhook', { link_code: linkCode, source: 'easypaisa.instant.webhook' });
    onToast(`Payment verified (#${linkCode}) — chat updated`);
    await load();
  }

  async function checkRisk(e) {
    e.preventDefault();
    const res = await apiPost('/api/payments/risk-check', {
      phone: riskPhone,
      amount: Number(riskAmount || 0),
    });
    setRiskResult(res.risk);
  }

  async function flagRisk(phone, name, outcome) {
    await apiPost('/api/payments/risk-flag', {
      phone,
      customer_name: name,
      outcome,
      reason: outcome === 'rto' ? 'Marked RTO by operations' : 'Cleared & trusted by staff',
    });
    onToast(`Updated risk score for ${phone}`);
    await load();
  }

  if (!state) return <div className="card">Loading Payment Links &amp; Anti-RTO Shield...</div>;

  const cur = state.market.currency;

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>WhatsApp Payment Links &amp; Anti-RTO Risk Shield</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Collect Easypaisa / JazzCash / Raast ({cur === 'PKR' ? 'PKR' : 'USD'}) &amp; Stripe deposits inside WhatsApp and automatically require partial shipping advances for flagged repeat-return COD buyers.
            </p>
          </div>
          <span className="badge badge-info">
            Gateway: {cur === 'USD' ? 'Stripe Checkout Link' : 'Easypaisa / JazzCash / Raast IBFT'}
          </span>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: '1rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Deposits Collected</div>
          <div className="kpi-val" style={{ color: '#16a34a' }}>{formatMoney(state.kpis.collected_amount, cur)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Payment Links</div>
          <div className="kpi-val">{formatMoney(state.kpis.pending_amount, cur)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Flagged High-Risk Buyers</div>
          <div className="kpi-val" style={{ color: '#dc2626' }}>{state.kpis.high_risk_buyers}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Links Generated</div>
          <div className="kpi-val">{state.kpis.total_links}</div>
        </div>
      </div>

      <div className="workspace-grid" style={{ marginBottom: '1rem' }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Send WhatsApp Advance Payment Link</h2>
            <span className="badge badge-success">Instant Card + Button</span>
          </div>
          <form onSubmit={createLink}>
            <div className="form-grid">
              <div className="form-group">
                <label>Target Niche</label>
                <select
                  value={niche}
                  onChange={(e) => {
                    const n = e.target.value;
                    setNiche(n);
                    const map = { cod: 'ORD-1042', clinic: 'CLINIC-DEMO', salon: 'SALON-DEMO', school: 'ADM-601', restaurant: 'KIT-201' };
                    setThreadId(map[n] || 'ORD-1042');
                  }}
                >
                  <option value="cod">1. COD E-Commerce</option>
                  <option value="clinic">2. Clinics</option>
                  <option value="salon">6. Salon &amp; Spa</option>
                  <option value="school">7. School Admissions</option>
                  <option value="restaurant">5. Kitchen Catering</option>
                </select>
              </div>
              <div className="form-group">
                <label>Thread / Order Code</label>
                <input type="text" value={threadId} onChange={(e) => setThreadId(e.target.value)} required />
              </div>
            </div>
            <div className="form-group">
              <label>Customer Name</label>
              <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Invoice / Booking Title</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label>Total Amount ({cur})</label>
                <input type="number" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} min="1" required />
              </div>
              <div className="form-group">
                <label>Advance Deposit ({cur})</label>
                <input type="number" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} min="1" required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              Generate &amp; Send on WhatsApp
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">COD Buyer Anti-RTO Risk Scorer</h2>
            <span className="badge badge-warn">Pre-Dispatch Guard</span>
          </div>
          <form onSubmit={checkRisk} style={{ marginBottom: '0.85rem' }}>
            <div className="form-grid">
              <div className="form-group">
                <label>Check Phone Number</label>
                <input type="text" value={riskPhone} onChange={(e) => setRiskPhone(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>COD Order Value ({cur})</label>
                <input type="number" value={riskAmount} onChange={(e) => setRiskAmount(e.target.value)} min="0" />
              </div>
            </div>
            <button type="submit" className="btn btn-outline btn-sm">
              Evaluate COD Risk Score
            </button>
          </form>

          {riskResult && (
            <div style={{ background: riskResult.require_deposit ? '#fef2f2' : '#f0fdf4', border: '1px solid var(--border)', borderRadius: 8, padding: '0.7rem', marginBottom: '0.85rem', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Risk Score: {riskResult.risk_score}/100 ({riskResult.risk_tier})</strong>
                <span className={riskResult.require_deposit ? 'badge badge-danger' : 'badge badge-success'}>
                  {riskResult.require_deposit ? `Require ${formatMoney(riskResult.deposit_amount, riskResult.currency)} Deposit` : 'Auto-Approve COD'}
                </span>
              </div>
              <div className="muted" style={{ marginTop: '0.2rem' }}>{riskResult.reason}</div>
            </div>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Buyer &amp; Phone</th>
                  <th>History (Del / RTO)</th>
                  <th>Risk</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {state.risk_profiles.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.customer_name}</strong>
                      <div className="muted" style={{ fontSize: '0.74rem' }}>{p.phone}</div>
                    </td>
                    <td>{p.delivered_count} / {p.rto_refused_count}</td>
                    <td>
                      <span className={p.risk_tier === 'High Risk' ? 'badge badge-danger' : p.risk_tier === 'Medium' ? 'badge badge-warn' : 'badge badge-success'}>
                        {p.risk_tier} ({p.risk_score})
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.3rem' }}>
                        <button type="button" className="btn btn-outline btn-xs" onClick={() => flagRisk(p.phone, p.customer_name, 'rto')}>
                          +RTO
                        </button>
                        <button type="button" className="btn btn-outline btn-xs" onClick={() => flagRisk(p.phone, p.customer_name, 'trust')}>
                          Trust
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Payment Links &amp; Webhook Status ({state.links.length})</h2>
          <span className="badge badge-info">POST /api/payments/webhook</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Customer &amp; Thread</th>
                <th>Title &amp; Gateway</th>
                <th>Deposit</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {state.links.map((l) => (
                <tr key={l.link_code}>
                  <td><code>{l.link_code}</code></td>
                  <td>
                    <strong>{l.customer_name}</strong>
                    <div className="muted" style={{ fontSize: '0.74rem' }}>{l.niche} · #{l.thread_id || 'Direct'}</div>
                  </td>
                  <td>
                    <div>{l.title}</div>
                    <div className="muted" style={{ fontSize: '0.74rem' }}>{l.gateway}</div>
                  </td>
                  <td><strong>{formatMoney(l.deposit_amount, l.currency)}</strong></td>
                  <td><span className={statusBadgeClass(l.status === 'Paid' ? 'confirmed' : 'pending')}>{l.status}</span></td>
                  <td>
                    {l.status !== 'Paid' ? (
                      <button type="button" className="btn btn-primary btn-xs" onClick={() => simulatePaid(l.link_code)}>
                        Simulate Paid Webhook
                      </button>
                    ) : (
                      <span className="muted" style={{ fontSize: '0.76rem' }}>Paid {l.paid_at.slice(11, 16)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
