import React from 'react';

export default function WebhookLog({ title, subtitle, logs = [] }) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
        <span className="muted">{subtitle}</span>
      </div>
      {logs.length === 0 ? (
        <div className="muted">No webhook events logged yet.</div>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="trace-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div>
                <span className={l.direction === 'inbound' ? 'badge badge-info' : 'badge badge-success'}>
                  {l.direction.toUpperCase()}
                </span>{' '}
                <strong style={{ fontSize: '0.82rem' }}>{l.event_type}</strong>
              </div>
              <span className="muted" style={{ fontSize: '0.74rem' }}>
                {(l.created_at || '').slice(11, 19)}
              </span>
            </div>
            <pre>{l.payload}</pre>
          </div>
        ))
      )}
    </div>
  );
}
