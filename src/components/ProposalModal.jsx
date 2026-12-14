import React from 'react';

export default function ProposalModal({
  agencyName,
  prospectName,
  nicheTitle,
  marketLabel,
  roiMeta,
  deliverables = [],
  onClose,
  onToast,
}) {
  const proposalText = [
    `${agencyName} — Automation Proposal for ${prospectName}`,
    `Track: ${nicheTitle} (${marketLabel})`,
    '',
    `Projected Impact: ${roiMeta.headline}`,
    `Basis: ${roiMeta.assumptions}`,
    '',
    'Included Deliverables:',
    ...deliverables.map((d) => `- ${d}`),
    '',
    `Investment: ${roiMeta.setup} one-time setup + ${roiMeta.retainer} ongoing care & hosting`,
    '(Client pays own official Meta WhatsApp Cloud API / AI usage directly)',
  ].join('\n');

  function copyPitch() {
    navigator.clipboard.writeText(proposalText).then(() => onToast('Client proposal copied to clipboard'));
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: '620px' }}>
        <div className="card-header no-print">
          <h3 className="card-title">Client Proposal &amp; ROI Scope</h3>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={copyPitch}>
              Copy Pitch Text
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
              Print / Save PDF
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="proposal-sheet">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--border)', paddingBottom: '0.75rem', marginBottom: '0.85rem' }}>
            <div>
              <div className="muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Prepared By {agencyName}
              </div>
              <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.25rem' }}>Proposal for {prospectName}</h2>
            </div>
            <span className="badge badge-info">{marketLabel}</span>
          </div>

          <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '0.8rem', marginBottom: '0.9rem' }}>
            <div className="kpi-label" style={{ color: '#0f766e' }}>Projected Monthly Outcome</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>{roiMeta.headline}</div>
            <div className="muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>{roiMeta.assumptions}</div>
          </div>

          <div style={{ marginBottom: '0.9rem' }}>
            <strong style={{ fontSize: '0.88rem' }}>{nicheTitle} — Deliverables (5–7 Day Launch)</strong>
            <ul style={{ margin: '0.45rem 0 0', paddingLeft: '1.2rem', fontSize: '0.85rem', color: '#334155' }}>
              {deliverables.map((item) => (
                <li key={item} style={{ marginBottom: '0.25rem' }}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="grid-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="kpi-card">
              <div className="kpi-label">One-Time Setup Fee</div>
              <div className="kpi-val" style={{ fontSize: '1.15rem' }}>{roiMeta.setup}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Monthly Care &amp; Support</div>
              <div className="kpi-val" style={{ fontSize: '1.15rem', color: 'var(--primary)' }}>{roiMeta.retainer}</div>
            </div>
          </div>
          <p className="muted" style={{ marginTop: '0.65rem', marginBottom: 0, fontSize: '0.76rem' }}>
            Note: Client connects their own verified Meta WhatsApp Cloud API &amp; AI API billing directly for full data ownership.
          </p>
        </div>
      </div>
    </div>
  );
}
