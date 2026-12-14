import React, { useEffect, useState } from 'react';
import { apiGet } from '../api.js';

export default function BlueprintsPage({ onNavigate, onToast }) {
  const [bundle, setBundle] = useState(null);

  useEffect(() => {
    apiGet('/api/blueprints/export', { niche: 'all' }).then(setBundle).catch(console.error);
  }, []);

  function copyJson(workflowObj) {
    navigator.clipboard.writeText(JSON.stringify(workflowObj, null, 2)).then(() => onToast('Importable n8n JSON copied'));
  }

  function downloadBlueprint(nicheId) {
    window.location.href = `/api/blueprints/export?niche=${encodeURIComponent(nicheId)}&download=1`;
    onToast(`Downloading flowops-${nicheId}-n8n.json`);
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1.1rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Importable n8n Workflow Blueprints (Real Live Endpoints)</h2>
            <p className="muted" style={{ margin: '0.2rem 0 0' }}>
              Each JSON uses valid n8n v1 workflow schema (<code>nodes</code> + <code>connections</code>) pre-wired to{' '}
              <code>{bundle?.base_url || window.location.origin}/api/webhooks/*</code> and <code>/api/export/csv</code>.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <a href="/api/blueprints/export?niche=all&download=1" className="btn btn-primary btn-sm">
              Download All 8 Bundle (.json)
            </a>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('hub')}>
              ← Back to Hub
            </button>
          </div>
        </div>
      </div>

      {!bundle ? (
        <div className="card">Loading endpoint-matched n8n blueprints...</div>
      ) : (
        <div className="grid-2">
          {bundle.blueprints.map((bp) => {
            const jsonStr = JSON.stringify(bp.workflow, null, 2);
            return (
              <div key={bp.id} className="card">
                <div className="card-header">
                  <h3 className="card-title">{bp.title}</h3>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => copyJson(bp.workflow)}>
                      Copy JSON
                    </button>
                    <button type="button" className="btn btn-primary btn-xs" onClick={() => downloadBlueprint(bp.id)}>
                      Download .json
                    </button>
                  </div>
                </div>
                <p className="muted" style={{ fontSize: '0.84rem' }}>{bp.summary}</p>
                <pre
                  style={{
                    background: '#0f172a',
                    color: '#e2e8f0',
                    padding: '0.75rem',
                    borderRadius: '10px',
                    fontSize: '0.73rem',
                    overflowX: 'auto',
                    maxHeight: '360px',
                  }}
                >
                  {jsonStr}
                </pre>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
