import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

const ALL_VIEWING_SLOTS = ['11:00 AM', '12:00 PM', '03:00 PM', '05:30 PM', '07:00 PM'];

export default function RealEstatePage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [activeThread, setActiveThread] = useState('');
  const [leadName, setLeadName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('');
  const [propertyCode, setPropertyCode] = useState('');
  const [humanReply, setHumanReply] = useState('');
  const [proposalMeta, setProposalMeta] = useState(null);

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/realestate/state', threadId ? { thread_id: threadId } : {});
    setState(res);
    setActiveThread(res.active_thread);
    setLeadName((prev) => prev || (res.market.mode === 'pk' ? 'Bilal Humayun' : 'Claire Vance'));
    setPhone((prev) => prev || res.market.phone_placeholder);
    setSource((prev) => prev || (res.market.mode === 'pk' ? 'Zameen / Property Portal' : 'Meta Lead Ad'));
  }

  useEffect(() => {
    setLeadName('');
    setPhone('');
    setSource('');
    load('');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading Real Estate Prototype...</div>;

  const cur = state.market.currency;
  const activeLead = state.leads.find((l) => l.lead_code === activeThread) || state.leads[0];
  const paused = activeLead ? Number(activeLead.bot_paused) === 1 : false;

  async function simulateLead(e) {
    e.preventDefault();
    const res = await apiPost('/api/realestate/leads', {
      lead_name: leadName,
      phone,
      source,
      property_code: propertyCode,
    });
    onToast(`Started WhatsApp qualifier for #${res.lead_code}`);
    await load(res.lead_code);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/realestate/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/realestate/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function sendPropertyCard(propCode, title) {
    await apiPost('/api/realestate/messages', {
      thread_id: activeThread,
      text: `Show details for ${title}`,
      button_id: `re_show_prop:${propCode}`,
    });
    onToast(`Sent #${propCode} card into WhatsApp chat`);
    await load(activeThread);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/realestate/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Property Advisor (AI Paused)');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/realestate/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 4: {state.market.re_agency_name} — Real Estate Lead Qualifier &amp; Viewing Desk
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Qualify buyer intent, location &amp; budget in under 30 seconds, match verified listings with map pins, and book site viewings into live calendar slots.
            </p>
          </div>
          <span className="badge badge-info">Focus Market: {state.market.re_city}</span>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="realestate" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulate Property Portal / Ad Lead</h2>
              <span className="badge badge-neutral">Instant WhatsApp Reply</span>
            </div>
            <form onSubmit={simulateLead}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Prospect Name</label>
                  <input type="text" value={leadName} onChange={(e) => setLeadName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WhatsApp Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Lead Source</label>
                  <select value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="Zameen / Property Portal">Zameen / Property Portal</option>
                    <option value="Meta Lead Ad">Meta Lead Ad</option>
                    <option value="Instagram Reel Ad">Instagram Reel Ad</option>
                    <option value="Google Search">Google Search</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Clicked Listing (Optional)</label>
                  <select value={propertyCode} onChange={(e) => setPropertyCode(e.target.value)}>
                    <option value="">General Area Inquiry</option>
                    {state.properties.map((p) => (
                      <option key={p.prop_code} value={p.prop_code}>
                        {p.prop_code} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Fire Instant WhatsApp Property Qualifier
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="R"
            title={state.market.re_agency_name}
            subtitle={
              activeLead
                ? `#${activeLead.lead_code} · ${activeLead.lead_name} (${activeLead.status})`
                : 'Property Qualifier Bot'
            }
            badgeText={
              paused
                ? 'Advisor Mode'
                : activeLead?.tier === 'Qualifying'
                ? 'AI Qualifying'
                : `${activeLead?.tier || 'Active'} (${activeLead?.score || 0})`
            }
            badgeClass={paused ? 'badge badge-warn' : activeLead?.tier === 'Hot' ? 'badge badge-success' : 'badge badge-info'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['DHA villa ki qeemat kya hai?', 'Bahria plot installment detail?', 'Agent se baat karni hai']
                : ['DHA villa price & map?', 'Bahria plot installment plan?', 'Talk to property agent']
            }
            placeholder={
              state.lang_mode === 'ur'
                ? 'Location, budget, ya property info poochein...'
                : 'Ask about area, price, map pin, or book viewing...'
            }
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Total Inquiries</div>
              <div className="kpi-val">{state.kpis.total_leads}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Hot Buyers</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                {state.kpis.hot_leads}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Viewings Booked</div>
              <div className="kpi-val">{state.kpis.viewings_booked}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Hot Pipeline Value</div>
              <div className="kpi-val" style={{ fontSize: '1.15rem' }}>
                {formatMoney(state.kpis.pipeline_value, cur)}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">2. Live Site Viewing Slots ({state.tomorrow})</h3>
                <span className="muted">Conflict-free tour schedule — booked slots automatically hide from the bot</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {ALL_VIEWING_SLOTS.map((slot) => {
                const open = state.open_slots.includes(slot);
                return (
                  <span
                    key={slot}
                    className={open ? 'badge badge-success' : 'badge badge-danger'}
                    style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem' }}
                  >
                    {slot} · {open ? 'Open' : 'Booked'}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">3. Active Property Inventory</h2>
                <span className="muted">Click &quot;Send Card&quot; to push a rich property card + map pin into the active chat</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Listing</th>
                    <th>Location &amp; Area</th>
                    <th>Price &amp; Plan</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.properties.map((p) => {
                    const price = state.market.mode === 'pk' ? p.price_pk : p.price_intl;
                    return (
                      <tr key={p.prop_code}>
                        <td>
                          <strong>{p.title}</strong>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            #{p.prop_code} · {p.property_type} ({p.intent})
                          </div>
                        </td>
                        <td>
                          <div>{p.location}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>{p.area_size}</div>
                        </td>
                        <td>
                          <strong>{formatMoney(price, cur)}</strong>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>{p.installments}</div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => sendPropertyCard(p.prop_code, p.title)}
                          >
                            Send Card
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
                <h2 className="card-title">4. Qualified Lead &amp; Viewing Pipeline</h2>
                <span className="muted">Click any lead row to inspect or continue its WhatsApp qualification thread</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Qualification Data</th>
                    <th>Score / Tier</th>
                    <th>Viewing Slot</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.leads.map((l) => {
                    const isActive = l.lead_code === activeThread;
                    const summary = [l.intent_answer, l.location_answer, l.budget_answer].filter(Boolean).join(' · ') || l.source;
                    return (
                      <tr
                        key={l.lead_code}
                        className={isActive ? 'active-row' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => load(l.lead_code)}
                      >
                        <td>
                          <strong>#{l.lead_code}</strong> · {l.lead_name}
                          <div className="muted" style={{ fontSize: '0.75rem' }}>{l.source}</div>
                        </td>
                        <td style={{ maxWidth: '220px' }}>
                          <span className="muted">{summary}</span>
                        </td>
                        <td>
                          <strong>{l.score}/100</strong> <span className={statusBadgeClass(l.tier)}>{l.tier}</span>
                        </td>
                        <td>
                          {l.viewing_time ? (
                            <strong>
                              {l.viewing_date} · {l.viewing_time}
                            </strong>
                          ) : (
                            <span className="muted">Not booked</span>
                          )}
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
                <h3 className="card-title">5. Property Advisor Takeover (#{activeThread})</h3>
                <span className="muted">Send a direct advisor message into the prospect&apos;s WhatsApp thread.</span>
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
                placeholder="Reply as Senior Property Advisor..."
              />
              <button type="submit" className="btn btn-primary">
                Send as Advisor
              </button>
            </form>
          </div>

          <WebhookLog
            title="6. Live Real Estate CRM &amp; Viewing Webhook Trace"
            subtitle="Portal lead capture, property matching, scoring & viewing confirmations"
            logs={state.logs}
          />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.re_agency_name}
          nicheTitle="Real Estate Lead Qualifier & Viewing Scheduler"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            '24/7 WhatsApp property qualifier for Portal (Zameen/Bayut) & Meta Lead Ads',
            'Automated Intent, Society/Location & Budget scoring (0–100 Hot/Warm/Unqualified)',
            'Rich WhatsApp Property Cards with verified price, Marla/SqFt area & Google Maps pin',
            'Live conflict-free site viewing booking + Senior Advisor instant escalation',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
