import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../api.js';

export default function ProspectModal({ onClose, onSaved, onToast }) {
  const [form, setForm] = useState(null);
  const [currency, setCurrency] = useState('PKR');

  useEffect(() => {
    apiGet('/api/prospect').then((res) => {
      setForm(res.prospect);
      setCurrency(res.currency);
    });
  }, []);

  if (!form) {
    return (
      <div className="modal-backdrop">
        <div className="modal-box">Loading prospect profile...</div>
      </div>
    );
  }

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    await apiPost('/api/prospect', form);
    onToast('Demo rebranded for prospect!');
    onSaved();
  }

  async function handleReset() {
    await apiPost('/api/prospect', { reset: true });
    onToast('Restored default demo brands');
    onSaved();
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: '580px' }}>
        <div className="card-header">
          <div>
            <h3 className="card-title">30-Second Prospect Rebrander</h3>
            <span className="muted">Enter your prospect&apos;s real store or clinic name before your Zoom call</span>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div style={{ background: 'var(--surface-muted)', padding: '0.75rem', borderRadius: '10px', marginBottom: '0.85rem', border: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.5rem' }}>Niche 1 — COD Store Branding</strong>
            <div className="form-grid">
              <div className="form-group">
                <label>Store Name</label>
                <input type="text" value={form.cod_store_name} onChange={(e) => update('cod_store_name', e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Courier Partner</label>
                <input type="text" value={form.cod_courier} onChange={(e) => update('cod_courier', e.target.value)} required />
              </div>
            </div>
            <div className="form-grid">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Flagship Product</label>
                <input type="text" value={form.product_name} onChange={(e) => update('product_name', e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Product Price ({currency})</label>
                <input type="number" min="1" value={form.product_price} onChange={(e) => update('product_price', e.target.value)} required />
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface-muted)', padding: '0.75rem', borderRadius: '10px', marginBottom: '0.85rem', border: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.5rem' }}>Niche 2 — Clinic Branding</strong>
            <div className="form-grid">
              <div className="form-group">
                <label>Clinic Name</label>
                <input type="text" value={form.clinic_name} onChange={(e) => update('clinic_name', e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Timings</label>
                <input type="text" value={form.clinic_hours} onChange={(e) => update('clinic_hours', e.target.value)} required />
              </div>
            </div>
            <div className="form-group">
              <label>Clinic Address</label>
              <input type="text" value={form.clinic_address} onChange={(e) => update('clinic_address', e.target.value)} required />
            </div>
            <div className="form-grid">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Flagship Treatment</label>
                <input type="text" value={form.service_name} onChange={(e) => update('service_name', e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Treatment Fee ({currency})</label>
                <input type="number" min="1" value={form.service_price} onChange={(e) => update('service_price', e.target.value)} required />
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface-muted)', padding: '0.75rem', borderRadius: '10px', marginBottom: '0.85rem', border: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.5rem' }}>Niche 4 — Real Estate Branding</strong>
            <div className="form-grid">
              <div className="form-group">
                <label>Real Estate Agency</label>
                <input type="text" value={form.re_agency_name || ''} onChange={(e) => update('re_agency_name', e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Target City / Areas</label>
                <input type="text" value={form.re_city || ''} onChange={(e) => update('re_city', e.target.value)} required />
              </div>
            </div>
            <div className="form-grid">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Flagship Listing Title</label>
                <input type="text" value={form.re_property_title || ''} onChange={(e) => update('re_property_title', e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Listing Price ({currency})</label>
                <input type="number" min="1" value={form.re_property_price || 1} onChange={(e) => update('re_property_price', e.target.value)} required />
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface-muted)', padding: '0.75rem', borderRadius: '10px', marginBottom: '0.85rem', border: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.5rem' }}>Niches 5–7 — Kitchen, Salon &amp; School Names</strong>
            <div className="form-grid">
              <div className="form-group">
                <label>Restaurant / Kitchen Name</label>
                <input type="text" value={form.rest_name || ''} onChange={(e) => update('rest_name', e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Salon / Spa Name</label>
                <input type="text" value={form.salon_name || ''} onChange={(e) => update('salon_name', e.target.value)} required />
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>School / Academy Name</label>
              <input type="text" value={form.school_name || ''} onChange={(e) => update('school_name', e.target.value)} required />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>
              Restore Default Brands
            </button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Apply to Live Demo
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
