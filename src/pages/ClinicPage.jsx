import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

const ALL_SLOTS = ['11:30 AM', '12:00 PM', '02:30 PM', '04:00 PM', '06:00 PM', '07:30 PM'];

export default function ClinicPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [proposalMeta, setProposalMeta] = useState(null);
  const [activeThread, setActiveThread] = useState('CLINIC-DEMO');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [inquiry, setInquiry] = useState(
    'Hi, saw your ad for Laser Teeth Whitening. What are the charges and do you have a slot tomorrow?'
  );
  const [humanReply, setHumanReply] = useState('');

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/clinic/state', { thread_id: threadId || 'CLINIC-DEMO' });
    setState(res);
    setActiveThread(res.active_thread?.thread_id || threadId);
    setPatientName((prev) => prev || (res.market.mode === 'pk' ? 'Hammad Qureshi' : 'Chloe Bennett'));
    setPhone((prev) => prev || res.market.phone_placeholder);
  }

  useEffect(() => {
    setPatientName('');
    setPhone('');
    load('CLINIC-DEMO');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading Clinic Prototype...</div>;

  const cur = state.market.currency;
  const paused = state.active_thread ? Number(state.active_thread.bot_paused) === 1 : false;

  async function simulateAdLead(e) {
    e.preventDefault();
    const res = await apiPost('/api/clinic/ad-lead', { patient_name: patientName, phone, inquiry });
    onToast(`Captured after-hours ad lead (${res.thread_id})`);
    await load(res.thread_id);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/clinic/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/clinic/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function sendReminder(bookingCode) {
    await apiPost('/api/clinic/reminder', { booking_code: bookingCode, thread_id: activeThread });
    onToast(`24h WhatsApp reminder sent for #${bookingCode}`);
    await load(activeThread);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/clinic/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Reception Staff');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/clinic/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 2: {state.market.clinic_name} — 24/7 AI Receptionist
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Test after-hours Meta ad lead capture, live calendar slot booking, medical safety guardrails, and 24h no-show reminders.
            </p>
          </div>
          <span className="badge badge-info">{state.market.clinic_hours}</span>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="clinic" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulate Instagram / Facebook Ad Lead</h2>
              <span className="badge badge-neutral">10:48 PM (After Hours)</span>
            </div>
            <form onSubmit={simulateAdLead}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Patient Name</label>
                  <input type="text" value={patientName} onChange={(e) => setPatientName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WhatsApp Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="form-group">
                <label>Initial Ad Message</label>
                <input type="text" value={inquiry} onChange={(e) => setInquiry(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Simulate Late-Night WhatsApp Ad Lead
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="+"
            title={state.market.clinic_name}
            subtitle={state.active_thread ? `${state.active_thread.patient_name} · ${state.active_thread.phone}` : `Thread: ${activeThread}`}
            badgeText={paused ? 'Human Escalated' : 'AI Active'}
            badgeClass={paused ? 'badge badge-danger' : 'badge badge-success'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['HydraFacial ki fee kya hai?', 'Kal sham whitening slot milega?', 'Daant mein shadeed dard hai']
                : ['How much is HydraFacial?', 'Book teeth whitening tomorrow', 'I have severe tooth pain and swelling']
            }
            placeholder={
              state.lang_mode === 'ur'
                ? 'Fee, timings, slot booking ya medical guardrail check karein...'
                : 'Ask fee, timings, book slot, or test medical guardrail...'
            }
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Booked Visits</div>
              <div className="kpi-val">{state.kpis.booked_count}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Reminder Confirmed</div>
              <div className="kpi-val">{state.kpis.confirmed_count}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">After-Hours Ad Leads</div>
              <div className="kpi-val">{state.kpis.after_hours}</div>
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
                <h3 className="card-title">2. Live Clinic Calendar Slots ({state.tomorrow})</h3>
                <span className="muted">Conflict-free slot check — booked slots disappear from the AI bot automatically</span>
              </div>
              <select value={activeThread} onChange={(e) => load(e.target.value)} style={{ width: 'auto', minWidth: '190px' }}>
                {state.threads.map((t) => (
                  <option key={t.thread_id} value={t.thread_id}>
                    {t.patient_name} ({t.thread_id})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {ALL_SLOTS.map((slot) => {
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
                <h2 className="card-title">3. Appointments &amp; Patient Inquiry Pipeline</h2>
                <span className="muted">Click &quot;Send 24h Reminder&quot; to test automated no-show reduction on WhatsApp</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Patient</th>
                    <th>Treatment &amp; Doctor</th>
                    <th>Slot &amp; Fee</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.appointments.map((a) => (
                    <tr key={a.booking_code}>
                      <td>
                        <strong>#{a.booking_code}</strong>
                      </td>
                      <td>
                        <div>{a.patient_name}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>
                          {a.phone}
                        </div>
                      </td>
                      <td>
                        <div>{a.service_name}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>
                          {a.doctor}
                        </div>
                      </td>
                      <td>
                        <div>
                          <strong>{a.appt_date}</strong> · {a.appt_time}
                        </div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>
                          {formatMoney(a.fee, a.currency)}
                        </div>
                      </td>
                      <td>
                        <span className="muted">{a.source}</span>
                      </td>
                      <td>
                        <span className={statusBadgeClass(a.status)}>{a.status}</span>
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => sendReminder(a.booking_code)}>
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
                <h3 className="card-title">4. Reception Desk Takeover ({activeThread})</h3>
                <span className="muted">Used when a patient triggers the Medical Safety Guardrail or requests reception staff.</span>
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
                placeholder="Reply as Clinic Receptionist / Doctor Coordinator..."
              />
              <button type="submit" className="btn btn-primary">
                Send as Staff
              </button>
            </form>
          </div>

          <WebhookLog
            title="5. Live Webhook & Calendar Sync Log"
            subtitle="Guardrails, slot queries, and reminder dispatches"
            logs={state.logs}
          />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.clinic_name}
          nicheTitle="24/7 Clinic AI Receptionist & No-Show Reducer"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            '24/7 WhatsApp Patient Assistant for verified fees, doctors, timings & Google Maps pin',
            'Real-time Google Calendar conflict-free slot booking & visit confirmation slips',
            'Automated 24-hour & 2-hour WhatsApp reminders (Confirm / Reschedule buttons)',
            'Built-in Medical Safety Guardrail (escalates symptom/pain queries to clinic staff)',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
