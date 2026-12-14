import React, { useEffect, useState } from 'react';
import { apiGet, formatMoney } from '../api.js';

export default function SharePreview({ shareToken, onStartTour, onExitShare }) {
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    apiGet(`/api/share/${encodeURIComponent(shareToken)}`)
      .then(setBundle)
      .catch((err) => setError(err.message));
  }, [shareToken]);

  if (error) {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Share Link Unavailable</h2>
        <p className="muted">{error}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={onExitShare}>
          Return to Studio Hub
        </button>
      </div>
    );
  }

  if (!bundle) {
    return <div className="card">Loading Read-Only Client Showcase...</div>;
  }

  const { workspace, analytics, sample_chats: sampleChats } = bundle;
  const cur = analytics.currency;

  return (
    <div dir={workspace.lang_mode === 'ur-script' ? 'rtl' : 'ltr'}>
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          background: 'linear-gradient(135deg, #0f172a 0%, #0f766e 100%)',
          color: '#fff',
          border: 'none',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', marginBottom: '0.4rem' }}>
              READ-ONLY CLIENT DEMO PREVIEW · {workspace.workspace_code}
            </span>
            <h1 style={{ margin: '0.2rem 0 0.25rem', fontSize: '1.45rem' }}>
              {workspace.brand_preview} — Automation Showcase
            </h1>
            <p style={{ margin: 0, color: '#e2e8f0', fontSize: '0.88rem' }}>
              Prepared by <strong>{workspace.agency_name}</strong> · Market: {workspace.market_mode === 'pk' ? 'Pakistan (PKR)' : 'International (USD)'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" style={{ background: '#25d366', color: '#0f172a' }} onClick={onStartTour}>
              Start Interactive Guided Tour →
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={onExitShare}>
              Exit Read-Only Mode
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Avg Response Speed</div>
          <div className="kpi-val">{analytics.kpis.avg_response_seconds}s</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Conversion Rate</div>
          <div className="kpi-val">{analytics.kpis.conversion_rate_pct}%</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">RTO Savings</div>
          <div className="kpi-val" style={{ color: '#16a34a' }}>{formatMoney(analytics.kpis.rto_saved_amount, cur)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Revenue Recovered</div>
          <div className="kpi-val" style={{ color: 'var(--primary)' }}>{formatMoney(analytics.kpis.recovered_revenue, cur)}</div>
        </div>
      </div>

      <div className="grid-3">
        {sampleChats.map((sample) => (
          <div key={sample.niche} className="card">
            <div className="card-header">
              <h2 className="card-title">{sample.title}</h2>
              <span className="badge badge-info">{sample.niche.toUpperCase()}</span>
            </div>
            <div style={{ display: 'grid', gap: '0.45rem' }}>
              {sample.messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    background: m.sender === 'customer' ? '#dcf8c6' : '#f8fafc',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '0.5rem 0.65rem',
                    fontSize: '0.8rem',
                  }}
                >
                  <div className="muted" style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    {m.sender === 'customer' ? 'Customer' : 'AI Automation Bot'}
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
