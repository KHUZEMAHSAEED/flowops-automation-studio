import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

const ALL_SALON_SLOTS = ['11:00 AM', '12:00 PM', '02:00 PM', '03:30 PM', '05:00 PM', '07:00 PM'];

export default function SalonPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [activeThread, setActiveThread] = useState('SALON-DEMO');
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [inquiry, setInquiry] = useState('Hi, how much is Keratin Gloss and do you have slots tomorrow?');
  const [humanReply, setHumanReply] = useState('');
  const [proposalMeta, setProposalMeta] = useState(null);

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/salon/state', { thread_id: threadId || 'SALON-DEMO' });
    setState(res);
    setActiveThread(res.active_thread?.thread_id || threadId);
    setClientName((prev) => prev || (res.market.mode === 'pk' ? 'Hira Salman' : 'Elena Rossi'));
    setPhone((prev) => prev || res.market.phone_placeholder);
  }

  useEffect(() => {
    setClientName('');
    setPhone('');
    load('SALON-DEMO');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading Salon Prototype...</div>;

  const cur = state.market.currency;
  const paused = state.active_thread ? Number(state.active_thread.bot_paused) === 1 : false;

  async function simulateLead(e) {
    e.preventDefault();
    const res = await apiPost('/api/salon/leads', { client_name: clientName, phone, inquiry });
    onToast(`Started salon booking chat (${res.thread_id})`);
    await load(res.thread_id);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/salon/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/salon/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function sendReminder(bookingCode) {
    await apiPost('/api/salon/reminder', { booking_code: bookingCode, thread_id: activeThread });
    onToast(`24h salon reminder sent for #${bookingCode}`);
    await load(activeThread);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/salon/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Salon Desk (AI Paused)');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/salon/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 6: {state.market.salon_name} — Salon &amp; Spa Booking Bot
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Share bridal/facial/keratin packages, match preferred stylists against live chair availability, and cut no-shows with automated reminders.
            </p>
          </div>
          <span className="badge badge-info">{state.market.salon_hours}</span>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="salon" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulate Instagram DM / Salon Inquiry</h2>
              <span className="badge badge-neutral">24/7 Booking</span>
            </div>
            <form onSubmit={simulateLead}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Client Name</label>
                  <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WhatsApp Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-group">
                <label>Message</label>
                <input type="text" value={inquiry} onChange={(e) => setInquiry(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Simulate Client Salon Inquiry
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="S"
            title={state.market.salon_name}
            subtitle={state.active_thread ? `${state.active_thread.client_name} · ${state.active_thread.phone}` : activeThread}
            badgeText={paused ? 'Desk Mode' : 'Booking AI'}
            badgeClass={paused ? 'badge badge-warn' : 'badge badge-success'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['Keratin treatment ki fee?', 'Kal salon slot chahiye', 'Staff se baat karni hai']
                : ['Keratin Gloss price?', 'Book bridal makeup tomorrow', 'Talk to salon desk']
            }
            placeholder={state.lang_mode === 'ur' ? 'Package, stylist, ya slot ke baare mein likhein...' : 'Ask package prices or book a stylist slot...'}
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Booked Sessions</div>
              <div className="kpi-val">{state.kpis.booked_count}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Reminder Confirmed</div>
              <div className="kpi-val">{state.kpis.confirmed_count}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Open Slots Tomorrow</div>
              <div className="kpi-val">{state.kpis.open_slots_count}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Booked Revenue</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                {formatMoney(state.kpis.booked_revenue, cur)}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">2. Live Stylist Chair Slots ({state.tomorrow})</h3>
                <span className="muted">Conflict-free salon calendar — reserved slots vanish from the bot</span>
              </div>
              <select value={activeThread} onChange={(e) => load(e.target.value)} style={{ width: 'auto', minWidth: '185px' }}>
                {state.threads.map((t) => (
                  <option key={t.thread_id} value={t.thread_id}>
                    {t.client_name} ({t.thread_id})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {ALL_SALON_SLOTS.map((slot) => {
                const open = state.open_slots.includes(slot);
                return (
                  <span key={slot} className={open ? 'badge badge-success' : 'badge badge-danger'} style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem' }}>
                    {slot} · {open ? 'Open' : 'Booked'}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">3. Salon &amp; Spa Appointments</h2>
                <span className="muted">Send a 24h reminder to test one-tap confirmation &amp; rescheduling</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Client</th>
                    <th>Treatment &amp; Stylist</th>
                    <th>Slot &amp; Price</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.bookings.map((b) => (
                    <tr key={b.booking_code}>
                      <td><strong>#{b.booking_code}</strong></td>
                      <td>
                        <div>{b.client_name}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>{b.phone}</div>
                      </td>
                      <td>
                        <div>{b.service_name}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>{b.stylist}</div>
                      </td>
                      <td>
                        <div><strong>{b.appt_date}</strong> · {b.appt_time}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>{formatMoney(b.amount, b.currency)}</div>
                      </td>
                      <td><span className={statusBadgeClass(b.status)}>{b.status}</span></td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => sendReminder(b.booking_code)}>
                          Send 24h Reminder
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">4. Front Desk Takeover ({activeThread})</h3>
                <span className="muted">Take over bridal/custom package questions directly.</span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={toggleBot}>
                {paused ? 'Resume AI Bot' : 'Pause AI Bot'}
              </button>
            </div>
            <form onSubmit={submitHumanReply} style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="text" value={humanReply} onChange={(e) => setHumanReply(e.target.value)} placeholder="Reply as Salon Receptionist..." />
              <button type="submit" className="btn btn-primary">Send as Staff</button>
            </form>
          </div>

          <WebhookLog title="5. Live Salon Calendar & Reminder Trace" subtitle="Booking confirmations, reschedules & 24h reminders" logs={state.logs} />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.salon_name}
          nicheTitle="24/7 Salon & Spa WhatsApp Booking Assistant"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            '24/7 WhatsApp & Instagram DM assistant for bridal, hair, skin & nail packages',
            'Real-time stylist chair slot booking with rich Salon Reservation passes',
            'Automated 24-hour WhatsApp reminders (Confirm / Reschedule) to fill empty chairs',
            'English & Roman Urdu support + one-click Front Desk takeover',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
