import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WhatsAppSimulator from '../components/WhatsAppSimulator.jsx';
import WebhookLog from '../components/WebhookLog.jsx';
import RoiCalculator from '../components/RoiCalculator.jsx';
import ProposalModal from '../components/ProposalModal.jsx';

const ALL_TOUR_SLOTS = ['09:30 AM', '10:30 AM', '12:00 PM', '02:00 PM'];

export default function SchoolPage({ agencyName, refreshKey, onToast }) {
  const [state, setState] = useState(null);
  const [activeThread, setActiveThread] = useState('');
  const [parentName, setParentName] = useState('');
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Meta Admission Ad');
  const [campus, setCampus] = useState('');
  const [humanReply, setHumanReply] = useState('');
  const [proposalMeta, setProposalMeta] = useState(null);

  async function load(threadId = activeThread) {
    const res = await apiGet('/api/school/state', threadId ? { thread_id: threadId } : {});
    setState(res);
    setActiveThread(res.active_thread);
    setParentName((prev) => prev || (res.market.mode === 'pk' ? 'Mrs. Sadia Tariq' : 'Mrs. Rachel Kim'));
    setStudentName((prev) => prev || (res.market.mode === 'pk' ? 'Rayyan Tariq' : 'Ethan Kim'));
    setPhone((prev) => prev || res.market.phone_placeholder);
    setCampus((prev) => (res.market.school_campuses.includes(prev) ? prev : res.market.school_campuses[0]));
  }

  useEffect(() => {
    setParentName('');
    setStudentName('');
    setPhone('');
    setCampus('');
    load('');
  }, [refreshKey]);

  if (!state) return <div className="card">Loading School Admissions Prototype...</div>;

  const cur = state.market.currency;
  const activeInq = state.inquiries.find((i) => i.inquiry_code === activeThread) || state.inquiries[0];
  const paused = activeInq ? Number(activeInq.bot_paused) === 1 : false;

  async function simulateInquiry(e) {
    e.preventDefault();
    const res = await apiPost('/api/school/inquiries', {
      parent_name: parentName,
      student_name: studentName,
      phone,
      source,
      preferred_campus: campus,
    });
    onToast(`Started admissions chat #${res.inquiry_code}`);
    await load(res.inquiry_code);
  }

  async function sendText(input) {
    const payload = typeof input === 'string' ? { thread_id: activeThread, text: input } : { thread_id: activeThread, ...input };
    await apiPost('/api/school/messages', payload);
    await load(activeThread);
  }

  async function clickButton(buttonId, label) {
    await apiPost('/api/school/messages', { thread_id: activeThread, text: label, button_id: buttonId });
    await load(activeThread);
  }

  async function submitHumanReply(e) {
    e.preventDefault();
    if (!humanReply.trim()) return;
    await apiPost('/api/school/human-reply', { thread_id: activeThread, text: humanReply });
    setHumanReply('');
    onToast('Sent as Admissions Counselor (AI Paused)');
    await load(activeThread);
  }

  async function toggleBot() {
    await apiPost('/api/school/toggle-bot', { thread_id: activeThread, paused: paused ? 0 : 1 });
    await load(activeThread);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>
              Niche 7: {state.market.school_name} — Admissions Inquiry Bot
            </h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Answer parent tuition, grade-seat &amp; van transport questions 24/7, qualify admission intent, and book campus tours automatically.
            </p>
          </div>
          <span className="badge badge-info">Campuses: {state.market.school_campuses.join(' · ')}</span>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <RoiCalculator niche="school" market={state.market} onOpenProposal={setProposalMeta} />
      </div>

      <div className="workspace-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Simulate Parent Admission Inquiry</h2>
              <span className="badge badge-neutral">24/7 Admissions</span>
            </div>
            <form onSubmit={simulateInquiry}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Parent Name</label>
                  <input type="text" value={parentName} onChange={(e) => setParentName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Student Name</label>
                  <input type="text" value={studentName} onChange={(e) => setStudentName(e.target.value)} required />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>WhatsApp Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Preferred Campus</label>
                  <select value={campus} onChange={(e) => setCampus(e.target.value)}>
                    {state.market.school_campuses.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Inquiry Source</label>
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="Meta Admission Ad">Meta Admission Ad</option>
                  <option value="Website WhatsApp Button">Website WhatsApp Button</option>
                  <option value="Facebook Form">Facebook Form</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Fire Parent Admissions Chat
              </button>
            </form>
          </div>

          <WhatsAppSimulator
            avatar="E"
            title={state.market.school_name}
            subtitle={activeInq ? `#${activeInq.inquiry_code} · ${activeInq.parent_name} (${activeInq.status})` : 'Admissions AI'}
            badgeText={paused ? 'Counselor Mode' : activeInq?.tier === 'Hot' ? `Hot (${activeInq.score})` : 'Admissions AI'}
            badgeClass={paused ? 'badge badge-warn' : activeInq?.tier === 'Hot' ? 'badge badge-success' : 'badge badge-info'}
            messages={state.messages}
            quickChips={
              state.lang_mode === 'ur'
                ? ['Grade 1 ki monthly fee kya hai?', 'Van transport available hai?', 'Counselor se baat karni hai']
                : ['Grade 1 monthly fee?', 'Van transport & scholarships?', 'Talk to admissions counselor']
            }
            placeholder={state.lang_mode === 'ur' ? 'Fee, grade seats, van ya tour poochein...' : 'Ask tuition fee, grade seats, transport, or tour...'}
            onSendText={sendText}
            onClickButton={clickButton}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Parent Inquiries</div>
              <div className="kpi-val">{state.kpis.total_inquiries}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">High-Intent Parents</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>{state.kpis.hot_inquiries}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Campus Tours Booked</div>
              <div className="kpi-val">{state.kpis.tours_booked}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Total Open Seats</div>
              <div className="kpi-val">{state.kpis.seats_remaining}</div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">2. Campus Tour &amp; Assessment Slots ({state.tomorrow})</h3>
                <span className="muted">Conflict-free admission desk calendar</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {ALL_TOUR_SLOTS.map((slot) => {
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
                <h2 className="card-title">3. Grade Programs &amp; Seat Availability</h2>
                <span className="muted">Verified fee &amp; seat table used by the AI Counselor</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Grade Level</th>
                    <th>Monthly Tuition</th>
                    <th>Admission Fee</th>
                    <th>Seats Left</th>
                  </tr>
                </thead>
                <tbody>
                  {state.programs.map((p) => (
                    <tr key={p.program_code}>
                      <td>
                        <strong>{p.grade_level}</strong>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>Age {p.age_range} · {p.highlights}</div>
                      </td>
                      <td><strong>{formatMoney(state.market.mode === 'pk' ? p.monthly_fee_pk : p.monthly_fee_intl, cur)}</strong></td>
                      <td>{formatMoney(state.market.mode === 'pk' ? p.admission_fee_pk : p.admission_fee_intl, cur)}</td>
                      <td><span className="badge badge-info">{p.seats_left} seats</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">4. Parent Admissions Pipeline</h2>
                <span className="muted">Click any row to inspect or continue the parent&apos;s WhatsApp conversation</span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Inquiry</th>
                    <th>Grade &amp; Campus</th>
                    <th>Transport &amp; Tour</th>
                    <th>Score</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.inquiries.map((inq) => {
                    const isActive = inq.inquiry_code === activeThread;
                    return (
                      <tr key={inq.inquiry_code} className={isActive ? 'active-row' : ''} style={{ cursor: 'pointer' }} onClick={() => load(inq.inquiry_code)}>
                        <td>
                          <strong>#{inq.inquiry_code}</strong> · {inq.parent_name}
                          <div className="muted" style={{ fontSize: '0.75rem' }}>Student: {inq.student_name}</div>
                        </td>
                        <td>
                          <div>{inq.grade_level || 'Pending Grade'}</div>
                          <div className="muted" style={{ fontSize: '0.75rem' }}>{inq.preferred_campus}</div>
                        </td>
                        <td>
                          <div>{inq.transport_needed || 'Pending'}</div>
                          {inq.tour_time && <div className="muted" style={{ fontSize: '0.75rem' }}>{inq.tour_date} · {inq.tour_time}</div>}
                        </td>
                        <td><strong>{inq.score}/100</strong></td>
                        <td><span className={statusBadgeClass(inq.status)}>{inq.status}</span></td>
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
                <h3 className="card-title">5. Admissions Counselor Takeover (#{activeThread})</h3>
                <span className="muted">Message parents directly for scholarship or transfer cases.</span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={toggleBot}>
                {paused ? 'Resume AI Bot' : 'Pause AI Bot'}
              </button>
            </div>
            <form onSubmit={submitHumanReply} style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="text" value={humanReply} onChange={(e) => setHumanReply(e.target.value)} placeholder="Reply as Admissions Counselor..." />
              <button type="submit" className="btn btn-primary">Send as Staff</button>
            </form>
          </div>

          <WebhookLog title="6. Live Admissions & Tour Webhook Trace" subtitle="Parent fee queries, seat checks & campus tour passes" logs={state.logs} />
        </div>
      </div>

      {proposalMeta && (
        <ProposalModal
          agencyName={agencyName}
          prospectName={state.market.school_name}
          nicheTitle="24/7 School Admissions & Campus Tour Assistant"
          marketLabel={state.market.label}
          roiMeta={proposalMeta}
          deliverables={[
            '24/7 WhatsApp Admissions Bot answering grade tuition, seat counts, scholarships & van routes',
            'Parent qualification flow (Grade Level + Transport Need) with automatic priority scoring',
            'Conflict-free Campus Tour & Entry Assessment booking + Campus Tour Pass cards',
            'English & Roman Urdu support + Admissions Counselor takeover console',
          ]}
          onClose={() => setProposalMeta(null)}
          onToast={onToast}
        />
      )}
    </>
  );
}
