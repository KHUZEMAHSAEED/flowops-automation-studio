import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, statusBadgeClass } from '../api.js';

export default function InboxPage({ refreshKey, onToast }) {
  const [tab, setTab] = useState('inbox');
  const [filter, setFilter] = useState('all');
  const [threads, setThreads] = useState([]);
  const [escalatedCount, setEscalatedCount] = useState(0);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);

  const [replyText, setReplyText] = useState('');
  const [assignAgent, setAssignAgent] = useState('Ayesha (Senior Support)');
  const [slaPriority, setSlaPriority] = useState('High');
  const [whisperNote, setWhisperNote] = useState('');

  const [scheduler, setScheduler] = useState({ jobs: [], pending_count: 0, worker_interval_sec: 15 });
  const [newJobType, setNewJobType] = useState('appt_reminder_24h');
  const [newJobTitle, setNewJobTitle] = useState('Follow-up 24h Clinic Reminder');

  async function loadAll(nextFilter = filter, pickTarget = selected) {
    const [inboxRes, schedRes] = await Promise.all([
      apiGet('/api/inbox/threads', { filter: nextFilter }),
      apiGet('/api/scheduler/jobs'),
    ]);
    setThreads(inboxRes.threads);
    setEscalatedCount(inboxRes.escalated_count);
    setScheduler(schedRes);

    const target =
      pickTarget && inboxRes.threads.some((t) => t.niche === pickTarget.niche && t.thread_id === pickTarget.thread_id)
        ? pickTarget
        : inboxRes.threads[0] || null;
    setSelected(target);
    if (target) {
      const detRes = await apiGet('/api/inbox/messages', { niche: target.niche, thread_id: target.thread_id });
      setDetail(detRes.thread);
      setAssignAgent(detRes.thread.assigned_agent !== 'Unassigned' ? detRes.thread.assigned_agent : 'Ayesha (Senior Support)');
      setSlaPriority(detRes.thread.sla_priority || 'High');
    } else {
      setDetail(null);
    }
  }

  useEffect(() => {
    loadAll(filter, selected).catch(console.error);
  }, [refreshKey, filter]);

  async function openThread(t) {
    setSelected(t);
    const detRes = await apiGet('/api/inbox/messages', { niche: t.niche, thread_id: t.thread_id });
    setDetail(detRes.thread);
    setAssignAgent(detRes.thread.assigned_agent !== 'Unassigned' ? detRes.thread.assigned_agent : 'Ayesha (Senior Support)');
    setSlaPriority(detRes.thread.sla_priority || 'High');
  }

  async function sendHumanReply(e) {
    e.preventDefault();
    if (!detail || !replyText.trim()) return;
    await apiPost('/api/inbox/reply', { niche: detail.niche, thread_id: detail.thread_id, text: replyText });
    setReplyText('');
    onToast(`Sent human reply to #${detail.thread_id}`);
    await loadAll(filter, { niche: detail.niche, thread_id: detail.thread_id });
  }

  async function saveAssignment(e) {
    e.preventDefault();
    if (!detail) return;
    await apiPost('/api/inbox/assign', {
      niche: detail.niche,
      thread_id: detail.thread_id,
      assigned_agent: assignAgent,
      sla_priority: slaPriority,
      note: whisperNote,
    });
    setWhisperNote('');
    onToast('Assigned thread & logged internal note');
    await loadAll(filter, { niche: detail.niche, thread_id: detail.thread_id });
  }

  async function resolveThread() {
    if (!detail) return;
    await apiPost('/api/inbox/resolve', { niche: detail.niche, thread_id: detail.thread_id });
    onToast(`Resolved #${detail.thread_id} and resumed AI bot`);
    await loadAll(filter, { niche: detail.niche, thread_id: detail.thread_id });
  }

  async function runScheduler(forceAll = false) {
    const res = await apiPost('/api/scheduler/run-due', { force_all: forceAll });
    onToast(`Executed ${res.executed_count} background job(s)`);
    await loadAll(filter, selected);
  }

  async function enqueueDemoJob(e) {
    e.preventDefault();
    await apiPost('/api/scheduler/jobs', {
      job_type: newJobType,
      niche: newJobType === 'followup_nudge' ? 'cod' : 'clinic',
      thread_id: newJobType === 'followup_nudge' ? 'ORD-1044' : 'CLINIC-DEMO',
      ref_code: newJobType === 'followup_nudge' ? 'SEQ-101' : 'APT-201',
      title: newJobTitle,
      delay_minutes: 0,
    });
    onToast('Scheduled immediate background job');
    await loadAll(filter, selected);
  }

  async function cancelJob(jobCode) {
    await apiPost(`/api/scheduler/jobs/${encodeURIComponent(jobCode)}/cancel`, {});
    onToast(`Cancelled ${jobCode}`);
    await loadAll(filter, selected);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Live Agent Inbox &amp; Background Scheduler</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Manage Human Handoff &amp; Medical Guardrail escalations across all 7 bots, plus monitor automatic timed jobs ({scheduler.worker_interval_sec}s worker).
            </p>
          </div>
          <div className="tab-bar">
            <button type="button" className={`btn btn-sm ${tab === 'inbox' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('inbox')}>
              Shared Inbox ({escalatedCount} Escalated)
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'scheduler' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('scheduler')}>
              Scheduler Worker ({scheduler.pending_count} Pending)
            </button>
          </div>
        </div>
      </div>

      {tab === 'inbox' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Omnichannel Queue ({threads.length})</h2>
              <div className="tab-bar">
                <button type="button" className={`btn btn-xs ${filter === 'escalated' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter('escalated')}>
                  Escalated Only ({escalatedCount})
                </button>
                <button type="button" className={`btn btn-xs ${filter === 'all' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter('all')}>
                  All Active
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gap: '0.55rem', maxHeight: 540, overflowY: 'auto' }}>
              {threads.length === 0 ? (
                <div className="muted" style={{ padding: '1rem', textAlign: 'center' }}>
                  No escalated threads right now. Switch to <strong>All Active</strong> or trigger a Human Handoff / Clinic Guardrail inside any niche!
                </div>
              ) : (
                threads.map((t) => {
                  const isSel = selected && selected.niche === t.niche && selected.thread_id === t.thread_id;
                  return (
                    <button
                      key={`${t.niche}:${t.thread_id}`}
                      type="button"
                      onClick={() => openThread(t)}
                      style={{
                        textAlign: 'left',
                        border: isSel ? '2px solid var(--primary)' : '1px solid var(--border)',
                        background: isSel ? '#f0fdfa' : '#fff',
                        borderRadius: 10,
                        padding: '0.65rem 0.75rem',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <strong>{t.customer_name}</strong>
                        <span className={t.is_escalated ? 'badge badge-danger' : 'badge badge-info'}>
                          {t.is_escalated ? 'HUMAN NEEDED' : t.niche_label}
                        </span>
                      </div>
                      <div className="muted" style={{ fontSize: '0.75rem', marginTop: '0.15rem' }}>
                        {t.niche_label} · <code>#{t.thread_id}</code> · Agent: {t.assigned_agent}
                      </div>
                      {t.last_message && (
                        <div style={{ fontSize: '0.78rem', marginTop: '0.25rem', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.last_message}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="stack">
            {detail ? (
              <>
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">{detail.customer_name} · #{detail.thread_id}</h2>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {detail.niche_label} · {detail.phone} · Status: <strong>{detail.status}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span className={detail.bot_paused ? 'badge badge-danger' : 'badge badge-success'}>
                        {detail.bot_paused ? 'AI Paused (Human Mode)' : 'AI Active'}
                      </span>
                      {detail.bot_paused && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={resolveThread}>
                          Resolve &amp; Resume AI
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: '0.45rem', maxHeight: 270, overflowY: 'auto', background: '#efeae2', padding: '0.75rem', borderRadius: 10, marginBottom: '0.75rem' }}>
                    {detail.messages.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: m.sender === 'customer' ? 'flex-start' : 'flex-end',
                          background: m.sender === 'human' ? '#dbeafe' : m.sender === 'customer' ? '#ffffff' : '#d9fdd3',
                          padding: '0.5rem 0.65rem',
                          borderRadius: 8,
                          maxWidth: '88%',
                          fontSize: '0.82rem',
                        }}
                      >
                        <div className="muted" style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase' }}>
                          {m.sender === 'human' ? 'Human Agent' : m.sender === 'bot' ? 'AI Bot' : 'Customer'} · {(m.created_at || '').slice(11, 16)}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={sendHumanReply} style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply directly as human agent (automatically pauses AI)..."
                      style={{ flex: 1, padding: '0.5rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8 }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Send Staff Reply
                    </button>
                  </form>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Agent Assignment &amp; Internal Whisper Notes</h2>
                    <span className="badge badge-warn">Priority: {detail.sla_priority}</span>
                  </div>
                  <form onSubmit={saveAssignment}>
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Assigned Staff Agent</label>
                        <input type="text" value={assignAgent} onChange={(e) => setAssignAgent(e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label>SLA Priority</label>
                        <select value={slaPriority} onChange={(e) => setSlaPriority(e.target.value)}>
                          <option value="Urgent">Urgent</option>
                          <option value="High">High</option>
                          <option value="Normal">Normal</option>
                        </select>
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Add Internal Team Note (hidden from customer)</label>
                      <input type="text" value={whisperNote} onChange={(e) => setWhisperNote(e.target.value)} placeholder="e.g. Verified customer address on call — safe to dispatch" />
                    </div>
                    <button type="submit" className="btn btn-outline btn-sm">
                      Save Assignment &amp; Note
                    </button>
                  </form>
                  {detail.internal_notes.length > 0 && (
                    <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.35rem' }}>
                      {detail.internal_notes.map((n, i) => (
                        <div key={i} style={{ background: '#fef3c7', borderRadius: 6, padding: '0.4rem 0.6rem', fontSize: '0.78rem' }}>
                          <strong>{n.author}:</strong> {n.text} <span className="muted">({n.at})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="card">Select a conversation thread to manage replies and internal notes.</div>
            )}
          </div>
        </div>
      )}

      {tab === 'scheduler' && (
        <div className="workspace-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Schedule Background Task</h2>
              <span className="badge badge-success">Worker Active (15s Loop)</span>
            </div>
            <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
              Background jobs execute automatically once their <code>run_at</code> timestamp becomes due—or click Run Due Now to test immediately.
            </p>
            <form onSubmit={enqueueDemoJob}>
              <div className="form-group">
                <label>Automation Job Type</label>
                <select value={newJobType} onChange={(e) => setNewJobType(e.target.value)}>
                  <option value="appt_reminder_24h">24h Clinic Appointment Reminder</option>
                  <option value="followup_nudge">+1h/+24h/+3d Follow-Up Sequence Step</option>
                </select>
              </div>
              <div className="form-group">
                <label>Job Description</label>
                <input type="text" value={newJobTitle} onChange={(e) => setNewJobTitle(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  Enqueue Immediate Job
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => runScheduler(false)}>
                  Run Due Jobs Now
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => runScheduler(true)}>
                  Force Run All Pending
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Scheduled Job Queue ({scheduler.jobs.length})</h2>
              <span className="badge badge-info">{scheduler.pending_count} Pending</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Target</th>
                    <th>Run At</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {scheduler.jobs.map((j) => (
                    <tr key={j.job_code}>
                      <td>
                        <strong>{j.job_code}</strong>
                        <div className="muted" style={{ fontSize: '0.74rem' }}>{j.title}</div>
                      </td>
                      <td><code>{j.niche}:{j.thread_id}</code></td>
                      <td className="muted">{j.run_at}</td>
                      <td><span className={statusBadgeClass(j.status)}>{j.status}</span></td>
                      <td>
                        {j.status === 'Pending' ? (
                          <button type="button" className="btn btn-outline btn-xs" onClick={() => cancelJob(j.job_code)}>
                            Cancel
                          </button>
                        ) : (
                          <span className="muted">{j.executed_at ? j.executed_at.slice(11, 16) : 'Done'}</span>
                        )}
                      </td>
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
