import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

export default function AgencyPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [proposalMeta, setProposalMeta] = useState(null);
  const [selectedClientId, setSelectedClientId] = useState(0);
  const [activeThread, setActiveThread] = useState('');
  const [leadClientId, setLeadClientId] = useState(1);
  const [leadName, setLeadName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Meta Lead Ad');
  const [inquiryNote, setInquiryNote] = useState('High-intent offer ad');
  const [humanReply, setHumanReply] = useState('');
  const [showOnboard, setShowOnboard] = useState(false);
  const [roiClient, setRoiClient] = useState(null);

  // Onboarding form state
  const [obName, setObName] = useState('');
  const [obIndustry, setObIndustry] = useState('Dental Clinic');
  const [obRouting, setObRouting] = useState('Client WhatsApp + Slack #leads');
  const [obRetainer, setObRetainer] = useState(85000);
  const [obSpend, setObSpend] = useState(200000);

  async function load(threadId = activeThread, clientId = selectedClientId) {
    const params = {};
    if (clientId > 0) params.client_id = clientId;
    if (threadId) params.thread_id = threadId;
    const res = await apiGet('/api/agency/state', params);
    setState(res);
    setSelectedClientId(clientId);
    setActiveThread(res.active_thread);
    setLeadName((prev) => prev || (res.market.mode === 'pk' ? 'Zeeshan Haider' : 'Nathaniel Cole'));
    setPhone((prev) => prev || res.market.phone_placeholder);
    if (res.clients.length > 0 && !res.clients.some((c) => Number(c.id) === Number(leadClientId))) {
      setLeadClientId(res.clients[0].id);
    }
  }

  useEffect(() => {
    setLeadName('');
    setPhone('');
    load('', 0);
  }, [refreshKey]);

  if (!state) return <div className="card">Loading Agency Prototype...</div>;

  const activeLead = state.leads.find((l) => l.lead_code === activeThread) || state.leads[0];
  const paused = activeLead ? Number(activeLead.bot_paused) === 1 : false;

  async function simulateLead(e) {
    e.preventDefault();
    const res = await apiPost('/api/agency/leads', {
      client_id: Number(leadClientId),
      lead_name: leadName,
      phone,
      source,
      inquiry_note: inquiryNote,
    });
    onToast(`Instant WhatsApp qualifier sent to #${res.lead_code}`);
    await load(res.lead_code, 0);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/agency/messages', payload);
    await load(activeThread, selectedClientId);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/agency/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread, selectedClientId);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/agency/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Account Manager');
    await load(activeThread, selectedClientId);
  }

  async function toggleBot() {
    await apiPost('/api/agency/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread, selectedClientId);
  }

  async function submitOnboard(e) {
    e.preventDefault();
    await apiPost('/api/agency/clients', {
      name: obName,
      industry: obIndustry,
      routing_channel: obRouting,
      monthly_retainer: Number(obRetainer),
      ad_spend: Number(obSpend),
    });
    setObName('');
    setShowOnboard(false);
    onToast('New client workspace auto-provisioned!');
    await load(activeThread, 0);
  }

  function openOnboardModal() {
    setObRetainer(state.market.mode === 'pk' ? 85000 : 1500);
    setObSpend(state.market.mode === 'pk' ? 200000 : 4000);
    setShowOnboard(true);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Niche 3: White-Label Agency Speed-to-Lead &amp; Client Ops Hub</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Simulate Meta/TikTok leads for multiple agency clients, qualify them in under 10 seconds on WhatsApp, score intent (0–100), and prove ad ROI.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openOnboardModal}>
            + 1-Click Onboard New Client
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="agency" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulate Client Ad Lead</h2>
              <span className="badge badge-neutral">Meta / TikTok Leadgen</span>
            </div>
            <form onSubmit={simulateLead}>
              <div className="form-group">
                <label>Client Ad Account</label>
                <select value={leadClientId} onChange={(e) => setLeadClientId(Number(e.target.value))}>
                  {state.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.industry})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Lead Name</label>
                  <input type="text" value={leadName} onChange={(e) => setLeadName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Phone / WhatsApp</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Ad Channel</label>
                  <select value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="Meta Lead Ad">Meta Lead Ad</option>
                    <option value="Instagram Lead Form">Instagram Lead Form</option>
                    <option value="TikTok Lead Ad">TikTok Lead Ad</option>
                    <option value="Google Search Form">Google Search Form</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Campaign Note</label>
                  <input type="text" value={inquiryNote} onChange={(e) => setInquiryNote(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Fire Instant Lead (&lt;10s WhatsApp Bot)
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="A"
            title={activeLead ? `${activeLead.client_name} · Qualifier` : 'AI Lead Qualifier'}
            subtitle={activeLead ? `#${activeLead.lead_code} · ${activeLead.lead_name} (${activeLead.response_seconds}s reply)` : 'Speed-to-Lead'}
            badgeText={
              paused
                ? 'Rep Override'
                : activeLead?.tier === 'Qualifying'
                ? 'Qualifying AI'
                : `${activeLead?.tier || 'Ready'} (${activeLead?.score || 0})`
            }
            badgeClass={paused ? 'badge badge-warn' : activeLead?.tier === 'Hot' ? 'badge badge-success' : 'badge badge-info'}
            messages={state.messages}
            placeholder="Reply as prospect or tap quick-reply options..."
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Active Clients</div>
              <div className="kpi-val">{state.kpis.active_clients}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Hot Leads Qualified</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                {state.kpis.hot_leads}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Calls Booked</div>
              <div className="kpi-val">{state.kpis.calls_booked}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Avg Speed-to-Lead</div>
              <div className="kpi-val">{state.kpis.avg_speed_sec}s</div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">2. Multi-Client Retainer &amp; ROI Workspaces</h2>
                <span className="muted">Click a client to filter leads or generate their white-label weekly ROI report</span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => load('', 0)}>
                Show All Clients
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Client &amp; Industry</th>
                    <th>Ad Spend / Retainer</th>
                    <th>Routing Channel</th>
                    <th>Performance</th>
                    <th>Report</th>
                  </tr>
                </thead>
                <tbody>
                  {state.clients.map((c) => {
                    const cLeads = state.all_leads.filter((l) => Number(l.client_id) === Number(c.id));
                    const hot = cLeads.filter((l) => l.tier === 'Hot').length;
                    const booked = cLeads.filter((l) => l.status === 'Call Booked').length;
                    const selected = Number(c.id) === Number(selectedClientId);
                    return (
                      <tr
                        key={c.id}
                        className={selected ? 'active-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => load('', c.id)}
                      >
                        <td>
                          <strong>{c.name}</strong>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            {c.industry} · {c.market}
                          </div>
                        </td>
                        <td>
                          <div>Spend: {formatMoney(c.ad_spend, c.currency)}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            Retainer: {formatMoney(c.monthly_retainer, c.currency)}
                          </div>
                        </td>
                        <td>
                          <code style={{ fontSize: '0.75rem' }}>{c.routing_channel}</code>
                        </td>
                        <td>
                          <span className="badge badge-success">{hot} Hot</span>{' '}
                          <span className="badge badge-info">{booked} Booked</span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setRoiClient(c)}>
                            ROI Report
                          </button>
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
                <h2 className="card-title">3. Scored Lead Routing Pipeline</h2>
                <span className="muted">Click any lead row to step through or inspect its 3-question WhatsApp qualification</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Client &amp; Source</th>
                    <th>Qualification Data</th>
                    <th>Score / Tier</th>
                    <th>Speed</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.leads.map((l) => {
                    const isActive = l.lead_code === activeThread;
                    const summary = [l.need_answer, l.budget_answer, l.timeline_answer].filter(Boolean).join(' · ') || l.inquiry_note;
                    return (
                      <tr
                        key={l.lead_code}
                        className={isActive ? 'active-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => load(l.lead_code, selectedClientId)}
                      >
                        <td>
                          <strong>#{l.lead_code}</strong>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            {l.lead_name}
                          </div>
                        </td>
                        <td>
                          <div>{l.client_name}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            {l.source}
                          </div>
                        </td>
                        <td style={{ maxWidth: '220px' }}>
                          <span className="muted">{summary}</span>
                        </td>
                        <td>
                          <strong>{l.score}/100</strong> <span className={statusBadgeClass(l.tier)}>{l.tier}</span>
                        </td>
                        <td>
                          <strong>{l.response_seconds}s</strong>
                        </td>
                        <td>
                          <span className={statusBadgeClass(l.status)}>{l.status}</span>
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
                <h3 className="card-title">
                  4. Account Manager Override ({activeLead ? `#${activeLead.lead_code} · ${activeLead.lead_name}` : ''})
                </h3>
                <span className="muted">Intervene directly on a lead or pause automated follow-ups.</span>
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
                placeholder="Message prospect directly as agency/client rep..."
              />
              <button type="submit" className="btn btn-primary">
                Send as Rep
              </button>
            </form>
          </div>

          <WebhookLog
            title="5. Live Multi-Client Routing & Webhook Log"
            subtitle="Lead scoring, client Slack/WhatsApp routing, and onboarding events"
            logs={state.logs}
          />
        </div>
      </div>

      {showOnboard && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <div className="card-header">
              <h3 className="card-title">1-Click Client Workspace Onboarding</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowOnboard(false)}>
                Close
              </button>
            </div>
            <form onSubmit={submitOnboard}>
              <div className="form-group">
                <label>Client Business Name</label>
                <input
                  type="text"
                  value={obName}
                  onChange={(e) => setObName(e.target.value)}
                  placeholder="e.g. Emerald MedSpa or Skyline Builders"
                  required
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Industry</label>
                  <select value={obIndustry} onChange={(e) => setObIndustry(e.target.value)}>
                    <option value="Dental Clinic">Dental Clinic</option>
                    <option value="Real Estate">Real Estate</option>
                    <option value="Aesthetics & COD">Aesthetics &amp; COD</option>
                    <option value="Home Services">Home Services</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Routing Channel</label>
                  <input type="text" value={obRouting} onChange={(e) => setObRouting(e.target.value)} required />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Monthly Agency Retainer ({state.market.currency})</label>
                  <input type="number" value={obRetainer} onChange={(e) => setObRetainer(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Client Monthly Ad Spend ({state.market.currency})</label>
                  <input type="number" value={obSpend} onChange={(e) => setObSpend(e.target.value)} required />
                </div>
              </div>
              <p className="muted">
                Automatically provisions: Lead Webhook, WhatsApp Qualifier Template, CRM Pipeline, and Weekly ROI Report.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowOnboard(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Provision Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {roiClient && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: '560px' }}>
            <div className="card-header">
              <h3 className="card-title">Weekly ROI Report — {roiClient.name}</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRoiClient(null)}>
                Close
              </button>
            </div>
            {(() => {
              const cLeads = state.all_leads.filter((l) => Number(l.client_id) === Number(roiClient.id));
              const hot = cLeads.filter((l) => l.tier === 'Hot').length;
              const booked = cLeads.filter((l) => l.status === 'Call Booked').length;
              const cpql = hot > 0 ? Math.round(roiClient.ad_spend / hot) : roiClient.ad_spend;
              return (
                <>
                  <div className="grid-4" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: '1rem' }}>
                    <div className="kpi-card">
                      <div className="kpi-label">Ad Spend Managed</div>
                      <div className="kpi-val">{formatMoney(roiClient.ad_spend, roiClient.currency)}</div>
                    </div>
                    <div className="kpi-card">
                      <div className="kpi-label">Cost / Hot Lead</div>
                      <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                        {formatMoney(cpql, roiClient.currency)}
                      </div>
                    </div>
                    <div className="kpi-card">
                      <div className="kpi-label">Total / Hot Leads</div>
                      <div className="kpi-val">
                        {cLeads.length} / {hot}
                      </div>
                    </div>
                    <div className="kpi-card">
                      <div className="kpi-label">Booked Calls</div>
                      <div className="kpi-val">{booked}</div>
                    </div>
                  </div>
                  <div
                    style={{
                      background: 'var(--surface-muted)',
                      padding: '0.85rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border)',
                      fontSize: '0.85rem',
                    }}
                  >
                    <strong>Automated Proof of ROI Summary:</strong>
                    <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                      <li>
                        Every Meta/TikTok ad lead was contacted on WhatsApp in under <strong>8 seconds</strong>.
                      </li>
                      <li>Unqualified leads were filtered automatically before reaching your sales team.</li>
                      <li>
                        Hot leads routed immediately to: <code>{roiClient.routing_channel}</code>.
                      </li>
                    </ul>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName="Partner Marketing Agency"
          nicheTitle="White-Label Speed-to-Lead & Multi-Client Ops Engine"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            'Meta / Instagram / TikTok Lead Ad webhook triggering WhatsApp reply in <10 seconds',
            'Automated 3-step Need, Budget & Timeline scoring (0–100 Hot/Warm/Unqualified)',
            'Multi-client workspace routing to each client’s WhatsApp, Slack, or CRM pipeline',
            '1-click client onboarding workflow + automated weekly white-label ROI report cards',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
