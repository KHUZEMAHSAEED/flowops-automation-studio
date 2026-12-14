import React, { useMemo, useState } from 'react';

function scaleMoneyString(moneyStr, factor) {
  const str = String(moneyStr || '').trim();
  const match = str.match(/^([A-Za-z$£€]+)?\s*([\d,]+)(.*)$/);
  if (!match) return str;
  const prefix = match[1] ? `${match[1]} ` : '';
  const num = Number(match[2].replace(/,/g, ''));
  const suffix = match[3] || '';
  if (!Number.isFinite(num) || num <= 0) return str;
  const scaled = Math.round((num * factor) / 50) * 50 || Math.round(num * factor);
  return `${prefix}${scaled.toLocaleString('en-US')}${suffix}`;
}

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
  const [tier, setTier] = useState('pro');

  const quoteNumber = useMemo(() => {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const code = Math.abs(
      String(prospectName || 'FLW')
        .split('')
        .reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
    )
      .toString()
      .slice(0, 4)
      .padStart(4, '0');
    return `QT-${ym}-${code}`;
  }, [prospectName]);

  const issueDate = new Date().toISOString().slice(0, 10);
  const validUntil = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const tierDefs = {
    basic: {
      name: 'Starter / Basic',
      badge: 'Core Bot',
      factor: 0.7,
      timeline: '3–4 Days Launch',
      extraDeliverables: ['Single-channel WhatsApp FAQ + order/booking flow', 'Offline Knowledge Base CSV import', 'Standard human handoff alerts'],
    },
    pro: {
      name: 'Growth / Pro (Recommended)',
      badge: 'Best ROI',
      factor: 1.0,
      timeline: '5–7 Days Launch',
      extraDeliverables: [...deliverables, 'Slack / Discord / Telegram real-time escalation alerts', '+1h / +24h / +3d automated follow-up sequences'],
    },
    premium: {
      name: 'Scale / Enterprise',
      badge: 'Full Stack + CRM',
      factor: 1.65,
      timeline: '10–14 Days Launch',
      extraDeliverables: [
        ...deliverables,
        'Live Meta WhatsApp Cloud API + Shopify / WooCommerce / Meta Lead Ads webhooks',
        'Multi-branch / multi-client workspace portal + custom CRM sync + priority SLA',
      ],
    },
  };

  const activeTier = tierDefs[tier] || tierDefs.pro;
  const setupPrice = scaleMoneyString(roiMeta.setup, activeTier.factor);
  const retainerPrice = scaleMoneyString(roiMeta.retainer, activeTier.factor);
  const shownDeliverables = Array.from(new Set(activeTier.extraDeliverables));

  const proposalText = [
    `${agencyName} — Automation Proposal (${activeTier.name})`,
    `Quote #: ${quoteNumber} | Issued: ${issueDate} | Valid Until: ${validUntil}`,
    `Client: ${prospectName}`,
    `Track: ${nicheTitle} (${marketLabel})`,
    '',
    `Projected Impact: ${roiMeta.headline}`,
    `Basis: ${roiMeta.assumptions}`,
    '',
    `Included Deliverables (${activeTier.timeline}):`,
    ...shownDeliverables.map((d) => `- ${d}`),
    '',
    `Investment: ${setupPrice} one-time setup + ${retainerPrice} monthly care & hosting`,
    '',
    'Commercial Terms:',
    '- 50% kickoff deposit upon approval; 50% on live UAT sign-off.',
    '- Client retains 100% ownership of WhatsApp Business Account, Meta Cloud API & LLM usage billing.',
    '- Monthly retainer covers hosting, webhook monitoring, prompt updates & minor workflow tweaks.',
  ].join('\n');

  function copyPitch() {
    navigator.clipboard.writeText(proposalText).then(() => onToast('Tiered proposal copied to clipboard'));
  }

  function downloadTxtQuote() {
    const blob = new Blob([proposalText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quoteNumber}-${tier}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${quoteNumber}-${tier}.txt`);
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: '700px' }}>
        <div className="card-header no-print">
          <h3 className="card-title">Client Proposal, Tiered Quote &amp; PDF</h3>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={copyPitch}>
              Copy Text
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={downloadTxtQuote}>
              Download Quote
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
              One-Click PDF
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="tab-bar no-print" style={{ marginBottom: '0.85rem' }}>
          {Object.entries(tierDefs).map(([key, def]) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${tier === key ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTier(key)}
            >
              {def.name}
            </button>
          ))}
        </div>

        <div className="proposal-sheet">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--border)', paddingBottom: '0.75rem', marginBottom: '0.85rem', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div>
              <div className="muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Prepared By {agencyName} · Quote <strong>{quoteNumber}</strong>
              </div>
              <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.25rem' }}>Proposal for {prospectName}</h2>
              <div className="muted" style={{ fontSize: '0.76rem', marginTop: '0.15rem' }}>
                Issued: {issueDate} · Valid Until: {validUntil} · Package: <strong>{activeTier.name}</strong>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="badge badge-info">{marketLabel}</span>
              <div style={{ marginTop: '0.3rem' }}>
                <span className="badge badge-success">{activeTier.badge}</span>
              </div>
            </div>
          </div>

          <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '0.8rem', marginBottom: '0.9rem' }}>
            <div className="kpi-label" style={{ color: '#0f766e' }}>Projected Monthly Outcome</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>{roiMeta.headline}</div>
            <div className="muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>{roiMeta.assumptions}</div>
          </div>

          <div style={{ marginBottom: '0.9rem' }}>
            <strong style={{ fontSize: '0.88rem' }}>{nicheTitle} — Included Deliverables ({activeTier.timeline})</strong>
            <ul style={{ margin: '0.45rem 0 0', paddingLeft: '1.2rem', fontSize: '0.84rem', color: '#334155' }}>
              {shownDeliverables.map((item) => (
                <li key={item} style={{ marginBottom: '0.25rem' }}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="grid-4" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '0.85rem' }}>
            <div className="kpi-card">
              <div className="kpi-label">One-Time Setup Fee ({activeTier.badge})</div>
              <div className="kpi-val" style={{ fontSize: '1.15rem' }}>{setupPrice}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Monthly Care &amp; Support</div>
              <div className="kpi-val" style={{ fontSize: '1.15rem', color: 'var(--primary)' }}>{retainerPrice}</div>
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: '0.65rem 0.8rem', fontSize: '0.76rem', color: '#475569' }}>
            <strong style={{ display: 'block', marginBottom: '0.2rem', color: '#0f172a' }}>Commercial Terms &amp; SLA:</strong>
            <div>1. Payment Schedule: 50% advance on kickoff, 50% upon live WhatsApp UAT testing &amp; training handover.</div>
            <div>2. Infrastructure Ownership: Client keeps 100% ownership of Meta WhatsApp Cloud API &amp; AI API billing.</div>
            <div>3. Cancellation &amp; Support: 30-day notice period after go-live; minor workflow adjustments included monthly.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
