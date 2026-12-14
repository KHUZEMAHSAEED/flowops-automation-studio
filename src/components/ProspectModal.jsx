import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../api.js';

export default function ProspectModal({ onClose, onSaved, onToast }) {
  const [form, setForm] = useState(null);
  const [currency, setCurrency] = useState('PKR');
  const [shareToken, setShareToken] = useState('');
  const [pitchNiche, setPitchNiche] = useState('cod');
  const [pitchPack, setPitchPack] = useState(null);

  useEffect(() => {
    Promise.all([apiGet('/api/prospect'), apiGet('/api/hub')]).then(([res, hub]) => {
      setForm(res.prospect);
      setCurrency(res.currency);
      setShareToken(hub.active_workspace?.share_token || '');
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

  function buildOutreachPack() {
    if (!form) return;
    const isPk = currency === 'PKR';
    const demoUrl = shareToken
      ? `${window.location.origin}/?tour=1#/share/${shareToken}`
      : `${window.location.origin}/?tour=1`;
    const brandMap = {
      cod: form.cod_store_name,
      clinic: form.clinic_name,
      agency: `${form.cod_store_name} Growth Agency`,
      realestate: form.re_agency_name,
      restaurant: form.rest_name,
      salon: form.salon_name,
      school: form.school_name,
    };
    const hookMap = {
      cod: isPk
        ? `cut fake COD / RTO parcel returns by 35-50% via instant WhatsApp confirmation & Easypaisa/JazzCash anti-RTO deposit links`
        : `confirm COD orders in <10 seconds and block repeat-RTO buyers with automated Stripe deposit links`,
      clinic: isPk
        ? `capture after-hours WhatsApp & Meta Ad inquiries for ${form.service_name} 24/7 with automatic Google Calendar booking & 24h reminders`
        : `convert after-hours aesthetic & dental inquiries into confirmed calendar bookings while enforcing strict medical safety guardrails`,
      agency: `reply to every client Meta Lead Ad within 5 seconds on WhatsApp, score buyer budget/timeline, and auto-route Hot leads into Slack & Google Sheets`,
      realestate: `pre-qualify buyers in ${form.re_city} on budget & payment plan within seconds and book site viewings for ${form.re_property_title}`,
      restaurant: `shift delivery orders off high-commission food apps straight onto zero-commission WhatsApp ordering`,
      salon: `fill empty weekday stylist chairs on WhatsApp with instant booking cards and 24-hour no-show reminders`,
      school: `automate parent fee structure replies, grade eligibility checks, and campus tour bookings 24/7`,
    };
    const targetBrand = brandMap[pitchNiche] || form.cod_store_name;
    const valueHook = hookMap[pitchNiche] || hookMap.cod;
    const waPitch = `Assalam-o-Alaikum ${targetBrand} team! Quick demo built specifically for **${targetBrand}** — showing how AI WhatsApp workflows ${valueHook}.\n\nPreview your interactive guided demo here:\n${demoUrl}\n\nOpen for a 10-min walkthrough this week?`;
    const emailSubject = `Custom WhatsApp Automation Demo for ${targetBrand} (${currency} ROI)`;
    const emailBody = `Hi ${targetBrand} Team,\n\nI built a live clickable automation demo tailored to ${targetBrand} (${form.city || form.re_city}). It shows how your team can ${valueHook}.\n\nLive Interactive Demo (with Guided Tour): ${demoUrl}\n\nHappy to walk you through the numbers and setup on a brief 10-minute call.\n\nBest regards,\nFlowOps Automation Studio`;
    setPitchPack({ targetBrand, demoUrl, waPitch, emailSubject, emailBody });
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

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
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

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.55rem' }}>
            <div>
              <strong style={{ fontSize: '0.86rem' }}>Cold Outreach Pitch Generator</strong>
              <div className="muted" style={{ fontSize: '0.75rem' }}>
                Generate a personalized WhatsApp DM &amp; Cold Email with guided tour link
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <select value={pitchNiche} onChange={(e) => setPitchNiche(e.target.value)} style={{ fontSize: '0.78rem', padding: '0.28rem 0.45rem' }}>
                <option value="cod">1. COD Store</option>
                <option value="clinic">2. Clinic</option>
                <option value="agency">3. Agency</option>
                <option value="realestate">4. Real Estate</option>
                <option value="restaurant">5. Kitchen</option>
                <option value="salon">6. Salon</option>
                <option value="school">7. School</option>
              </select>
              <button type="button" className="btn btn-primary btn-xs" onClick={buildOutreachPack}>
                Generate Pitch Pack
              </button>
            </div>
          </div>

          {pitchPack && (
            <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: '0.7rem', fontSize: '0.78rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <strong>WhatsApp DM for {pitchPack.targetBrand}</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => navigator.clipboard.writeText(pitchPack.waPitch).then(() => onToast('WhatsApp pitch copied!'))}
                >
                  Copy WhatsApp DM
                </button>
              </div>
              <pre style={{ margin: '0 0 0.65rem', whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: 'var(--text)' }}>
                {pitchPack.waPitch}
              </pre>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <strong>Cold Email · Subject: {pitchPack.emailSubject}</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(`Subject: ${pitchPack.emailSubject}\n\n${pitchPack.emailBody}`)
                      .then(() => onToast('Cold email copied!'))
                  }
                >
                  Copy Cold Email
                </button>
              </div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: 'var(--muted)' }}>
                {pitchPack.emailBody}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
