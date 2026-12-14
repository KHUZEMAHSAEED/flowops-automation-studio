import React, { useEffect, useState } from 'react';
import { apiDelete, apiGet, apiPost, formatMoney, statusBadgeClass } from '../api.js';
import WebhookLog from '../components/WebhookLog.jsx';

const NICHES = [
  { id: 'all', label: 'All Niches (Global)' },
  { id: 'cod', label: '1. COD Stores' },
  { id: 'clinic', label: '2. Clinics' },
  { id: 'realestate', label: '4. Real Estate' },
  { id: 'restaurant', label: '5. Restaurant / Kitchen' },
  { id: 'salon', label: '6. Salon / Spa' },
  { id: 'school', label: '7. School Admissions' },
];

export default function ToolsPage({ refreshKey, onNavigate, onToast }) {
  const [tab, setTab] = useState('kb');

  // KB state
  const [docs, setDocs] = useState([]);
  const [kbNiche, setKbNiche] = useState('cod');
  const [kbTitle, setKbTitle] = useState('');
  const [kbContent, setKbContent] = useState('');
  const [testNiche, setTestNiche] = useState('cod');
  const [testQuery, setTestQuery] = useState('What is the open parcel exchange policy?');
  const [testHits, setTestHits] = useState([]);

  // Follow-ups state
  const [fupState, setFupState] = useState({ sequences: [], enrollable: [], logs: [] });
  const [selectedEnroll, setSelectedEnroll] = useState('');

  // Broadcasts state
  const [bcState, setBcState] = useState(null);
  const [bcTitle, setBcTitle] = useState('');
  const [bcSegment, setBcSegment] = useState('COD Abandoned Carts');
  const [bcTemplate, setBcTemplate] = useState('');

  async function loadAll() {
    const [kbRes, fupRes, bcRes] = await Promise.all([
      apiGet('/api/kb/docs'),
      apiGet('/api/followups/state'),
      apiGet('/api/broadcasts/state'),
    ]);
    setDocs(kbRes.docs);
    setFupState(fupRes);
    setBcState(bcRes);
    if (!selectedEnroll && fupRes.enrollable.length > 0) {
      const first = fupRes.enrollable[0];
      setSelectedEnroll(`${first.niche}|${first.thread_id}`);
    }
    if (!bcTitle) {
      setBcTitle(bcRes.lang_mode === 'ur' ? 'Weekend Flash COD Offer' : 'Flash 24-Hour VIP Offer');
      setBcTemplate(
        bcRes.lang_mode === 'ur'
          ? 'Assalam-o-Alaikum! Aaj raat 12 baje tak FREE express delivery + priority slot available hai. Book karne ke liye reply karein!'
          : 'Hi! Unlock priority booking & free express delivery for the next 24 hours. Reply CLAIM to lock in your offer!'
      );
    }
  }

  useEffect(() => {
    setBcTitle('');
    setBcTemplate('');
    loadAll().catch(console.error);
  }, [refreshKey]);

  // KB Handlers
  function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (!kbTitle) setKbTitle(file.name.replace(/\.[^.]+$/, ''));
      setKbContent(String(reader.result || ''));
      onToast(`Loaded ${file.name} into editor`);
    };
    reader.readAsText(file);
  }

  async function saveKbDoc(e) {
    e.preventDefault();
    const res = await apiPost('/api/kb/docs', { niche: kbNiche, title: kbTitle, content: kbContent });
    onToast(`Indexed #${res.doc_code} (${res.chunk_count} BM25 chunks)`);
    setKbTitle('');
    setKbContent('');
    await loadAll();
  }

  async function deleteKbDoc(id) {
    await apiDelete(`/api/kb/docs/${id}`);
    onToast('Removed KB document');
    await loadAll();
  }

  async function runKbSearch(e) {
    e.preventDefault();
    const res = await apiPost('/api/kb/search', { niche: testNiche, query: testQuery });
    setTestHits(res.hits);
  }

  // Follow-Up Handlers
  async function enrollSequence(e) {
    e.preventDefault();
    const [niche, threadId] = selectedEnroll.split('|');
    const item = fupState.enrollable.find((x) => x.niche === niche && x.thread_id === threadId);
    if (!item) return;
    const res = await apiPost('/api/followups/enroll', {
      niche: item.niche,
      thread_id: item.thread_id,
      recipient_name: item.name,
      phone: item.phone,
    });
    onToast(`Enrolled #${item.thread_id} into ${res.seq_code}`);
    await loadAll();
  }

  async function triggerStep(seqCode) {
    const res = await apiPost('/api/followups/trigger', { seq_code: seqCode });
    onToast(`Dispatched ${res.result.step} follow-up into WhatsApp chat`);
    await loadAll();
  }

  async function simulateReply(seqCode) {
    await apiPost('/api/followups/simulate-reply', { seq_code: seqCode });
    onToast('Lead replied — sequence stopped automatically!');
    await loadAll();
  }

  // Broadcast Handlers
  async function sendBroadcast(e) {
    e.preventDefault();
    const res = await apiPost('/api/broadcasts', {
      title: bcTitle,
      segment: bcSegment,
      template_body: bcTemplate,
      send_now: true,
    });
    onToast(`Dispatched campaign #${res.campaign_code}`);
    await loadAll();
  }

  async function advanceFunnel(campaignCode) {
    await apiPost('/api/broadcasts/advance', { campaign_code: campaignCode });
    onToast(`Updated funnel conversion metrics for #${campaignCode}`);
    await loadAll();
  }

  const stageNames = ['+1h', '+24h', '+3d'];

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Growth &amp; AI Knowledge Tools</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Upload client FAQs for offline BM25 retrieval across all 7 bots, automate +1h/+24h/+3d follow-up sequences, and run segmented WhatsApp broadcasts.
            </p>
          </div>
          <div className="tab-bar">
            <button type="button" className={`btn btn-sm ${tab === 'kb' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('kb')}>
              Knowledge Base ({docs.length})
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'followups' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('followups')}>
              Follow-Up Sequences ({fupState.sequences.length})
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'broadcasts' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('broadcasts')}>
              Broadcast Campaigns ({bcState?.campaigns?.length || 0})
            </button>
          </div>
        </div>
      </div>

      {tab === 'kb' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Upload / Paste Client FAQs &amp; Policies</h2>
              <span className="badge badge-info">Offline BM25</span>
            </div>
            <form onSubmit={saveKbDoc}>
              <div className="form-group">
                <label>Target Bot Niche</label>
                <select value={kbNiche} onChange={(e) => setKbNiche(e.target.value)}>
                  {NICHES.map((n) => (
                    <option key={n.id} value={n.id}>{n.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Document Title</label>
                <input
                  type="text"
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="e.g. Warranty & Return Policy or Clinic Pre-Care FAQ"
                  required
                />
              </div>
              <div className="form-group">
                <label>Load .txt / .md / .csv File (Optional)</label>
                <input type="file" accept=".txt,.md,.csv" onChange={handleFileUpload} />
              </div>
              <div className="form-group">
                <label>FAQ / Price List Text (blank lines split into BM25 chunks)</label>
                <textarea
                  rows="7"
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="Paste FAQs, fee policies, shipping rules, or school rules..."
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Index into Bot Knowledge Base
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">2. Test Live BM25 Retrieval</h2>
                  <span className="muted">Verify how bots retrieve client documents offline (or ground optional LLM replies)</span>
                </div>
              </div>
              <form onSubmit={runKbSearch} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <select value={testNiche} onChange={(e) => setTestNiche(e.target.value)} style={{ width: '175px' }}>
                  {NICHES.filter((n) => n.id !== 'all').map((n) => (
                    <option key={n.id} value={n.id}>{n.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={testQuery}
                  onChange={(e) => setTestQuery(e.target.value)}
                  style={{ flex: 1, minWidth: '220px' }}
                  placeholder="Ask a policy or FAQ question..."
                />
                <button type="submit" className="btn btn-primary">Search KB</button>
              </form>

              {testHits.length > 0 && (
                <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {testHits.map((h, i) => (
                    <div key={`${h.doc_code}-${i}`} className="trace-item" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>#{h.doc_code} · {h.title}</strong>
                        <span className="badge badge-success">BM25 Score: {h.score}</span>
                      </div>
                      <div style={{ fontSize: '0.83rem', marginTop: '0.35rem', whiteSpace: 'pre-line' }}>{h.snippet}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">3. Active Client Knowledge Documents</h2>
                <span className="muted">Automatically active in every matching WhatsApp bot</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Niche</th>
                      <th>Title &amp; Snippet</th>
                      <th>Chunks</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.id}>
                        <td><code>{d.doc_code}</code></td>
                        <td><span className="badge badge-neutral">{d.niche}</span></td>
                        <td>
                          <strong>{d.title}</strong>
                          <div className="muted" style={{ fontSize: '0.75rem', maxWidth: '380px' }}>
                            {d.content.slice(0, 110)}...
                          </div>
                        </td>
                        <td><strong>{d.chunk_count}</strong></td>
                        <td>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => deleteKbDoc(d.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'followups' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Enroll Unanswered Lead into +1h / +24h / +3d Sequence</h2>
                <span className="muted">Pushes timed follow-up messages into the lead&apos;s WhatsApp thread and auto-stops when they reply</span>
              </div>
            </div>
            <form onSubmit={enrollSequence} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <select value={selectedEnroll} onChange={(e) => setSelectedEnroll(e.target.value)} style={{ flex: 1, minWidth: '260px' }}>
                {fupState.enrollable.map((item) => (
                  <option key={`${item.niche}-${item.thread_id}`} value={`${item.niche}|${item.thread_id}`}>
                    [{item.niche.toUpperCase()}] #{item.thread_id} — {item.name} ({item.status})
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary">Enroll Lead in Sequence</button>
            </form>
          </div>

          <div className="grid-2">
            {fupState.sequences.map((seq) => {
              const isStopped = seq.status === 'Replied (Stopped)';
              return (
                <div key={seq.seq_code} className="card">
                  <div className="card-header">
                    <div>
                      <strong>#{seq.seq_code} · {seq.recipient_name}</strong>
                      <div className="muted" style={{ fontSize: '0.76rem' }}>
                        Niche: <strong>{seq.niche}</strong> · Thread <code>#{seq.thread_id}</code> · {seq.phone}
                      </div>
                    </div>
                    <span className={statusBadgeClass(seq.status === 'Active' ? 'Pending' : seq.status === 'Completed' ? 'Confirmed' : 'Booked')}>
                      {seq.status}
                    </span>
                  </div>

                  <div className="timeline-track">
                    {stageNames.map((label, idx) => {
                      const hist = seq.history.find((h) => h.step === label);
                      const cls = hist ? 'timeline-step sent' : isStopped && idx === seq.current_step ? 'timeline-step stopped' : 'timeline-step';
                      return (
                        <div key={label} className={cls}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>{label}</span>
                            <span>{hist ? 'Sent' : isStopped ? 'Stopped' : 'Queued'}</span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.7rem', marginTop: '0.15rem' }}>
                            {hist ? hist.at.slice(11, 16) : idx === 0 ? '1h Nudge' : idx === 1 ? '24h Reminder' : '3d Final VIP'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    {seq.status === 'Active' && (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => triggerStep(seq.seq_code)}>
                          Trigger {stageNames[seq.current_step] || 'Next'} Step Now
                        </button>
                        <button type="button" className="btn btn-warn btn-sm" onClick={() => simulateReply(seq.seq_code)}>
                          Simulate Lead Replied
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(seq.niche)}>
                      Open {seq.niche.toUpperCase()} Chat →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <WebhookLog title="Follow-Up Execution & Auto-Stop Log" subtitle="Timed dispatches & reply-detection stops" logs={fupState.logs} />
        </div>
      )}

      {tab === 'broadcasts' && bcState && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">1. Launch Segmented WhatsApp Offer</h2>
              <span className="badge badge-neutral">Template Broadcast</span>
            </div>
            <form onSubmit={sendBroadcast}>
              <div className="form-group">
                <label>Campaign Title</label>
                <input type="text" value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Target Customer Segment</label>
                <select value={bcSegment} onChange={(e) => setBcSegment(e.target.value)}>
                  {bcState.segments.map((seg) => (
                    <option key={seg.id} value={seg.id}>
                      {seg.id} ({seg.live_matches} active in DB · ~{seg.sim_audience} reachable)
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>WhatsApp Template Message</label>
                <textarea rows="5" value={bcTemplate} onChange={(e) => setBcTemplate(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Send Segmented Broadcast Now
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {bcState.campaigns.map((cmp) => {
              const delivRate = cmp.sent_count > 0 ? Math.round((cmp.delivered_count / cmp.sent_count) * 100) : 0;
              const readRate = cmp.delivered_count > 0 ? Math.round((cmp.read_count / cmp.delivered_count) * 100) : 0;
              const replyRate = cmp.read_count > 0 ? Math.round((cmp.replied_count / cmp.read_count) * 100) : 0;
              return (
                <div key={cmp.campaign_code} className="card">
                  <div className="card-header">
                    <div>
                      <strong>#{cmp.campaign_code} · {cmp.title}</strong>
                      <div className="muted" style={{ fontSize: '0.76rem' }}>
                        Segment: <strong>{cmp.segment}</strong> · Estimated Revenue:{' '}
                        <strong style={{ color: 'var(--primary)' }}>{formatMoney(cmp.est_revenue, cmp.currency)}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <span className={statusBadgeClass(cmp.status === 'Completed' ? 'Confirmed' : 'Pending')}>{cmp.status}</span>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => advanceFunnel(cmp.campaign_code)}>
                        Simulate Reads &amp; Replies
                      </button>
                    </div>
                  </div>

                  <div className="funnel-grid">
                    <div className="funnel-step">
                      <div className="muted" style={{ fontSize: '0.7rem' }}>Sent</div>
                      <strong>{cmp.sent_count}</strong>
                    </div>
                    <div className="funnel-step">
                      <div className="muted" style={{ fontSize: '0.7rem' }}>Delivered ({delivRate}%)</div>
                      <strong>{cmp.delivered_count}</strong>
                    </div>
                    <div className="funnel-step">
                      <div className="muted" style={{ fontSize: '0.7rem' }}>Read ({readRate}%)</div>
                      <strong>{cmp.read_count}</strong>
                    </div>
                    <div className="funnel-step">
                      <div className="muted" style={{ fontSize: '0.7rem' }}>Replied ({replyRate}%)</div>
                      <strong>{cmp.replied_count}</strong>
                    </div>
                    <div className="funnel-step" style={{ background: '#f0fdf4', borderColor: '#86efac' }}>
                      <div className="muted" style={{ fontSize: '0.7rem' }}>Converted</div>
                      <strong style={{ color: 'var(--primary)' }}>{cmp.converted_count}</strong>
                    </div>
                  </div>
                </div>
              );
            })}

            <WebhookLog title="Broadcast Funnel Webhook Log" subtitle="Delivery, read & reply campaign events" logs={bcState.logs} />
          </div>
        </div>
      )}
    </>
  );
}
