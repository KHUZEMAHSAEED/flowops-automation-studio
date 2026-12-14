import React, { useEffect, useState } from 'react';
import { apiGet, formatMoney } from '../api.js';

export default function AnalyticsPage({ refreshKey, onNavigate, onToast }) {
  const [data, setData] = useState(null);
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    Promise.all([apiGet('/api/analytics/overview'), apiGet('/api/billing/usage')])
      .then(([ov, usg]) => {
        setData(ov);
        setUsage(usg.usage);
      })
      .catch(console.error);
  }, [refreshKey]);

  if (!data) {
    return <div className="card">Loading live analytics &amp; ROI telemetry...</div>;
  }

  const { kpis, niche_breakdown: niches, funnel, activity_counts: activity, currency } = data;
  const maxRev = Math.max(1, ...niches.map((n) => Number(n.revenue || 0)));
  const maxFunnel = Math.max(1, ...funnel.map((f) => Number(f.count || 0)));

  const totalAct = Math.max(1, activity.inbound_webhooks + activity.outbound_messages + activity.connector_events);
  const inPct = Math.round((activity.inbound_webhooks / totalAct) * 100);
  const outPct = Math.round((activity.outbound_messages / totalAct) * 100);
  const connPct = Math.max(0, 100 - inPct - outPct);

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.9rem 1.15rem' }} data-tour="analytics-hero">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.22rem' }}>Live Automation Analytics &amp; ROI Dashboard</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Real-time metrics computed directly from SQLite conversations, orders, bookings, and broadcast campaigns ({currency}).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('connectors')}>
              Export CSV Reports
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('workspaces')}>
              Share Client Link →
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Avg Bot Response Time</div>
          <div className="kpi-val" style={{ color: 'var(--primary)' }}>{kpis.avg_response_seconds}s</div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>vs 2–6 hours manual staff reply</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pipeline Conversion Rate</div>
          <div className="kpi-val">{kpis.conversion_rate_pct}%</div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>Across {kpis.total_conversations} live threads</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">COD RTO Saved</div>
          <div className="kpi-val" style={{ color: '#16a34a' }}>{formatMoney(kpis.rto_saved_amount, currency)}</div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>{kpis.rto_orders_prevented} risky parcels blocked</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">No-Shows Reduced</div>
          <div className="kpi-val">{kpis.no_shows_reduced}</div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>{formatMoney(kpis.no_show_saved_amount, currency)} slot value protected</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Revenue Impact</div>
          <div className="kpi-val" style={{ color: '#0f766e' }}>{formatMoney(kpis.recovered_revenue, currency)}</div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>Booked + Recovered + Broadcasts</div>
        </div>
      </div>

      <div className="workspace-grid" style={{ marginBottom: '1rem' }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Revenue &amp; Savings Impact by Niche</h2>
            <span className="badge badge-info">{currency}</span>
          </div>
          <svg viewBox="0 0 640 280" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Niche revenue bar chart">
            {niches.map((n, idx) => {
              const barW = Math.max(12, Math.round((Number(n.revenue || 0) / maxRev) * 330));
              const y = 16 + idx * 37;
              return (
                <g key={n.key}>
                  <text x="4" y={y + 16} fontSize="12" fontWeight="600" fill="#334155">
                    {n.label}
                  </text>
                  <rect x="145" y={y + 2} width="335" height="22" rx="6" fill="#f1f5f9" />
                  <rect x="145" y={y + 2} width={barW} height="22" rx="6" fill={idx % 2 === 0 ? '#0f766e' : '#14b8a6'} />
                  <text x="492" y={y + 17} fontSize="11.5" fontWeight="700" fill="#0f172a">
                    {formatMoney(n.revenue, currency)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">WhatsApp Conversion Funnel</h2>
              <span className="badge badge-success">End-to-End</span>
            </div>
            <svg viewBox="0 0 500 200" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Conversion funnel chart">
              {funnel.map((step, i) => {
                const ratio = Number(step.count || 0) / maxFunnel;
                const w = Math.max(60, Math.round(ratio * 420));
                const x = (460 - w) / 2;
                const y = 12 + i * 37;
                const fills = ['#0f172a', '#0f766e', '#0d9488', '#14b8a6', '#22c55e'];
                return (
                  <g key={step.label}>
                    <rect x={x} y={y} width={w} height="28" rx="7" fill={fills[i % fills.length]} />
                    <text x="230" y={y + 18} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">
                      {step.label}: {step.count}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Automation Traffic Split</h2>
              <span className="badge badge-neutral">{kpis.webhook_events_count} Events</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
              <svg viewBox="0 0 120 120" width="110" height="110" role="img" aria-label="Traffic donut chart">
                <circle cx="60" cy="60" r="44" fill="none" stroke="#e2e8f0" strokeWidth="16" />
                <circle
                  cx="60"
                  cy="60"
                  r="44"
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="16"
                  strokeDasharray={`${(inPct / 100) * 276} 276`}
                  transform="rotate(-90 60 60)"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="44"
                  fill="none"
                  stroke="#25d366"
                  strokeWidth="16"
                  strokeDasharray={`${(outPct / 100) * 276} 276`}
                  strokeDashoffset={`${-((inPct / 100) * 276)}`}
                  transform="rotate(-90 60 60)"
                />
                <text x="60" y="64" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
                  {totalAct}
                </text>
              </svg>
              <div style={{ display: 'grid', gap: '0.35rem', fontSize: '0.84rem' }}>
                <div>
                  <strong style={{ color: '#0f766e' }}>Inbound Webhooks:</strong> {activity.inbound_webhooks} ({inPct}%)
                </div>
                <div>
                  <strong style={{ color: '#16a34a' }}>Outbound Bot Messages:</strong> {activity.outbound_messages} ({outPct}%)
                </div>
                <div>
                  <strong style={{ color: '#475569' }}>Phase 2 Connectors:</strong> {activity.connector_events} ({connPct}%)
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="card-header">
          <h2 className="card-title">Per-Niche Performance Breakdown</h2>
          <span className="badge badge-info">Live SQLite Metrics</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Niche Vertical</th>
                <th>Threads / Volume</th>
                <th>Confirmed / Qualified</th>
                <th>Key Operational Metric</th>
                <th>Est. Impact</th>
              </tr>
            </thead>
            <tbody>
              {niches.map((n) => (
                <tr key={n.key} style={{ cursor: 'pointer' }} onClick={() => onNavigate(n.key)}>
                  <td><strong>{n.label}</strong></td>
                  <td>{n.volume}</td>
                  <td>{n.conversions}</td>
                  <td><span className="badge badge-success">{n.metric}</span></td>
                  <td><strong>{formatMoney(n.revenue, currency)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {usage && (
        <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Client Usage Metering &amp; Monthly Retainer Value Report</h2>
              <span className="muted" style={{ fontSize: '0.8rem' }}>
                {usage.plan_name} · Automated consumption &amp; ROI proof to retain monthly agency clients
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span className="badge badge-success">{usage.roi_multiple}x Retainer ROI</span>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => {
                  const summary = [
                    `FlowOps Monthly Client Value Report (${usage.currency})`,
                    `Plan: ${usage.plan_name} (${usage.quota_used_pct}% of ${usage.quota_limit} msg quota used)`,
                    `Automated Bot Replies: ${usage.bot_messages_sent} (${usage.inbound_webhooks} inbound webhooks)`,
                    `KB Lookups: ${usage.kb_hits} | Google Syncs: ${usage.google_syncs} | Payment Links: ${usage.payment_links_created}`,
                    `Team Hours Saved: ${usage.hours_saved} hrs/mo`,
                    `Monthly Retainer: ${formatMoney(usage.monthly_retainer, usage.currency)}`,
                    `Total Measurable Value Delivered: ${formatMoney(usage.total_roi_value, usage.currency)} (${usage.roi_multiple}x ROI)`,
                  ].join('\n');
                  navigator.clipboard.writeText(summary).then(() => {
                    if (onToast) onToast('Monthly retainer value report copied!');
                  });
                }}
              >
                Copy Value Report
              </button>
              <button type="button" className="btn btn-primary btn-xs" onClick={() => window.print()}>
                Print / Save PDF
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
            <div className="kpi-card">
              <div className="kpi-label">Automated Bot Replies</div>
              <div className="kpi-val">{usage.bot_messages_sent}</div>
              <div className="muted" style={{ fontSize: '0.73rem' }}>
                {usage.quota_used_pct}% of {usage.quota_limit.toLocaleString()} quota
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Webhook &amp; Sync Runs</div>
              <div className="kpi-val">{usage.inbound_webhooks + usage.google_syncs}</div>
              <div className="muted" style={{ fontSize: '0.73rem' }}>
                {usage.google_syncs} Google Sheet/Cal · {usage.kb_hits} KB hits
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Manual Staff Hours Saved</div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>{usage.hours_saved}h</div>
              <div className="muted" style={{ fontSize: '0.73rem' }}>~4 mins saved per automation</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Value vs {formatMoney(usage.monthly_retainer, usage.currency)} Fee</div>
              <div className="kpi-val" style={{ color: '#16a34a' }}>{formatMoney(usage.total_roi_value, usage.currency)}</div>
              <div className="muted" style={{ fontSize: '0.73rem' }}>{usage.roi_multiple}x return on retainer</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
