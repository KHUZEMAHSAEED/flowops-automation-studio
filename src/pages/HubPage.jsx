import React, { useEffect, useState } from 'react';
import { apiGet } from '../api.js';

export default function HubPage({ onNavigate, refreshKey }) {
  const [hub, setHub] = useState(null);

  useEffect(() => {
    apiGet('/api/hub').then(setHub).catch(console.error);
  }, [refreshKey]);

  if (!hub) return <div className="card">Loading Demo Hub...</div>;

  const isPk = hub.market.mode === 'pk';

  return (
    <>
      <section
        className="card"
        style={{
          marginBottom: '1.25rem',
          background: 'linear-gradient(135deg,#0f172a,#134e4a)',
          color: '#fff',
          border: 'none',
        }}
      >
        <div data-tour="hub-hero" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
          <div style={{ maxWidth: '720px' }}>
            <span className="badge" style={{ background: 'rgba(20,184,166,0.22)', color: '#5eead4', marginBottom: '0.5rem' }}>
              LIVE CLIENT DEMO SUITE · {hub.market.label} · {hub.settings.lang_mode === 'ur-script' ? 'اردو (RTL)' : hub.settings.lang_mode === 'ur' ? 'ROMAN URDU' : 'ENGLISH'}
              {hub.market.is_rebranded ? ` · REBRANDED: ${hub.market.cod_store_name}` : ''}
            </span>
            <h1 style={{ margin: '0.25rem 0 0.5rem', fontSize: '1.7rem', lineHeight: 1.25 }}>
              AI &amp; WhatsApp Workflow Prototypes for High-ROI Niches
            </h1>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.95rem' }}>
              Run interactive live demos for prospects in <strong>Pakistan (PKR)</strong> or <strong>International markets (USD)</strong>. Built with React, Node.js, and SQLite persistence.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#14b8a6', color: '#0f172a' }} onClick={() => onNavigate('cod')}>
              Launch COD Demo
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('clinic')}>
              Launch Clinic Demo
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('agency')}>
              Launch Agency Demo
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('realestate')}>
              4. Real Estate
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('restaurant')}>
              5. Kitchen
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('salon')}>
              6. Salon
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('school')}>
              7. School
            </button>
            <button type="button" className="btn btn-dark" onClick={() => onNavigate('tools')}>
              KB &amp; Broadcasts
            </button>
          </div>
        </div>
      </section>

      <div className="card" style={{ marginBottom: '1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <strong>Phase 1 &amp; 2 Connectors Ready:</strong>{' '}
          <span className="muted">
            {hub.counts.knowledge_docs || 0} KB Docs (BM25) · {hub.counts.followup_sequences || 0} +1h/+24h/+3d Sequences ·{' '}
            {hub.counts.broadcast_campaigns || 0} Broadcasts · WhatsApp Cloud API, Shopify/Woo/Meta Webhooks, 4 Couriers &amp; CSV Export
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('tools')}>
            KB &amp; Broadcasts →
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('connectors')}>
            Phase 2 Connectors →
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('analytics')}>
            Analytics &amp; ROI →
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('workspaces')}>
            Workspaces &amp; Share →
          </button>
        </div>
      </div>

      <div className="grid-cards" style={{ marginBottom: '1.25rem' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-success">Niche 1 · E-Commerce</span>
              <span className="muted">{hub.counts.cod_orders} live orders</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>COD Recovery &amp; WhatsApp Sales Bot</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Eliminate fake Cash-on-Delivery returns before courier dispatch, recover abandoned carts, and answer price/tracking questions 24/7.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Simulated Shopify/WooCommerce Checkout + Abandoned Cart</li>
              <li>Interactive WhatsApp Confirm / Edit Address / Cancel buttons</li>
              <li>Live RTO courier savings tracker + Human Takeover</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 35k–75k setup + 15k–25k/mo' : 'USD 600–1,500 setup + 250–500/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('cod')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-info">Niche 2 · Healthcare</span>
              <span className="muted">{hub.counts.clinic_appointments} appointments</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>Clinics 24/7 AI Receptionist</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Capture late-night Instagram/Facebook ad inquiries, verify fees, book conflict-free calendar slots, and send 24h no-show reminders.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Verified fee/doctor lookup + live calendar slot checks</li>
              <li>Built-in Medical Safety Guardrail (escalates symptom queries)</li>
              <li>1-click 24h WhatsApp Reminder &amp; Reschedule simulator</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 45k–100k setup + 15k–30k/mo' : 'USD 800–2,000 setup + 300–700/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('clinic')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-warn">Niche 3 · B2B White-Label</span>
              <span className="muted">
                {hub.counts.agency_clients} clients · {hub.counts.agency_leads} leads
              </span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>Agency Speed-to-Lead &amp; Client Ops</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Help marketing agencies prove ad ROI by replying to every client lead in &lt;10s, scoring intent, routing hot leads, and onboarding clients fast.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Multi-client workspace switcher + 1-click Client Onboarding</li>
              <li>3-step AI Lead Qualification &amp; 0–100 Scoring Engine</li>
              <li>Per-client ROI &amp; Cost-Per-Qualified-Lead Report Card</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 60k–150k setup + 30k–60k/mo' : 'USD 1,000–3,000 setup + 500–1,200/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('agency')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-info">Niche 4 · Property</span>
              <span className="muted">{hub.counts.realestate_leads || 0} inquiries</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>Real Estate Lead Qualifier</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Qualify buyer intent, society/location &amp; budget on WhatsApp, send rich property cards with map pins, and book conflict-free viewings.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Intent, society &amp; budget scoring (0–100 Hot/Warm/Unqualified)</li>
              <li>Rich Property Card with PKR/USD price, area &amp; Google Maps pin</li>
              <li>Live viewing slot booking + advisor handoff</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 75k setup + 30k/mo' : 'USD 1,400 setup + 550/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('realestate')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-warn">Niche 5 · Food &amp; Kitchen</span>
              <span className="muted">{hub.counts.restaurant_orders || 0} orders</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>Restaurant &amp; Cloud Kitchen Orders</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Capture direct WhatsApp menu orders with zero aggregator fees, Delivery/Pickup routing, and live kitchen ticket updates.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Interactive menu browsing, cart items &amp; COD/Online payment</li>
              <li>Live Kitchen Queue (Preparing → Out for Delivery → Delivered)</li>
              <li>Food Order Ticket Cards + 25% aggregator fee savings KPI</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 40k setup + 18k/mo' : 'USD 750 setup + 300/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('restaurant')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-success">Niche 6 · Beauty &amp; Wellness</span>
              <span className="muted">{hub.counts.salon_bookings || 0} bookings</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>Salon &amp; Spa Booking Bot</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Book bridal, keratin &amp; spa sessions directly into open stylist chair slots and reduce no-shows with 24h reminders.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Verified bridal, hair &amp; facial packages with stylist match</li>
              <li>Real-time conflict-free chair slots + Reservation Pass cards</li>
              <li>1-click 24h WhatsApp Reminder (Confirm / Reschedule)</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 45k setup + 15k/mo' : 'USD 850 setup + 320/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('salon')}>
              Open Prototype →
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="card-header">
              <span className="badge badge-info">Niche 7 · Education</span>
              <span className="muted">{hub.counts.school_inquiries || 0} inquiries</span>
            </div>
            <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.15rem' }}>School Admissions Inquiry Bot</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Answer parent tuition, grade-seat &amp; van transport FAQs 24/7, score admission intent, and book campus tours automatically.
            </p>
            <ul style={{ paddingLeft: '1.1rem', fontSize: '0.84rem', color: '#334155', margin: '0.75rem 0' }}>
              <li>Grade-wise monthly/admission fee lookup &amp; live seat count</li>
              <li>Transport need check + priority admission scoring (0–100)</li>
              <li>Conflict-free Campus Tour booking + Tour Pass cards</li>
            </ul>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>
              {isPk ? 'PKR 55k setup + 22k/mo' : 'USD 1,100 setup + 400/mo'}
            </strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('school')}>
              Open Prototype →
            </button>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Sales Call &amp; Demo Cheat Sheet ({hub.market.label})</h3>
            <p className="muted" style={{ margin: '0.2rem 0 0' }}>
              Flip the Market switch in the top navbar anytime to match local PKR vs. international USD calls.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('blueprints')}>
            View Copyable n8n Blueprints
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Niche</th>
                <th>Decision Maker</th>
                <th>Hook Question</th>
                <th>2-Minute Live Demo Move</th>
                <th>Target Offer</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>COD Stores</strong></td>
                <td>Shopify / WooCommerce Store Owner</td>
                <td>&quot;How many unconfirmed COD parcels came back last week?&quot;</td>
                <td>Place test order → tap <strong>Cancel Order</strong> → show instant RTO shipping cost saved.</td>
                <td>{isPk ? 'PKR 45k setup + 20k/mo' : 'USD 900 setup + 350/mo'}</td>
              </tr>
              <tr>
                <td><strong>Clinics</strong></td>
                <td>Clinic Owner / Dental Director</td>
                <td>&quot;Who replies to Instagram ad messages at 10:30 PM?&quot;</td>
                <td>Trigger late-night ad lead → pick slot → show slot removed from open calendar + 24h reminder.</td>
                <td>{isPk ? 'PKR 60k setup + 20k/mo' : 'USD 1,200 setup + 450/mo'}</td>
              </tr>
              <tr>
                <td><strong>Agencies</strong></td>
                <td>Performance Marketing Agency Founder</td>
                <td>&quot;Do clients blame your ads when they take 4 hours to call leads?&quot;</td>
                <td>Submit Meta Lead Ad → score lead 92/100 in 3 clicks → show automated client routing + ROI report.</td>
                <td>{isPk ? 'PKR 85k setup + 40k/mo' : 'USD 1,500 setup + 750/mo'}</td>
              </tr>
              <tr>
                <td><strong>Real Estate</strong></td>
                <td>Agency Principal / Property Developer</td>
                <td>&quot;How many hours do agents waste calling Zameen/portal tire-kickers?&quot;</td>
                <td>Qualify buyer intent + budget → deliver rich property card + map pin → book site viewing slot.</td>
                <td>{isPk ? 'PKR 75k setup + 30k/mo' : 'USD 1,400 setup + 550/mo'}</td>
              </tr>
              <tr>
                <td><strong>Restaurant / Kitchen</strong></td>
                <td>Restaurant / Cloud Kitchen Owner</td>
                <td>&quot;How much margin are you losing to 25–30% delivery app commissions?&quot;</td>
                <td>Browse menu → add dish → pick Delivery/COD → dispatch from Kitchen Queue with live WhatsApp card.</td>
                <td>{isPk ? 'PKR 40k setup + 18k/mo' : 'USD 750 setup + 300/mo'}</td>
              </tr>
              <tr>
                <td><strong>Salon / Spa</strong></td>
                <td>Salon Owner / Studio Manager</td>
                <td>&quot;How many Instagram DMs go unanswered while stylists are with clients?&quot;</td>
                <td>Pick treatment → select open chair slot → show slot removed + send 24h confirmation reminder.</td>
                <td>{isPk ? 'PKR 45k setup + 15k/mo' : 'USD 850 setup + 320/mo'}</td>
              </tr>
              <tr>
                <td><strong>School Admissions</strong></td>
                <td>Principal / Admissions Director</td>
                <td>&quot;Do parents drop off when admission staff miss evening WhatsApp fee inquiries?&quot;</td>
                <td>Share grade tuition &amp; seat availability → capture transport need → book Campus Tour Pass slot.</td>
                <td>{isPk ? 'PKR 55k setup + 22k/mo' : 'USD 1,100 setup + 400/mo'}</td>
              </tr>
              <tr>
                <td><strong>KB &amp; Follow-Ups</strong></td>
                <td>Any Retainer Prospect</td>
                <td>&quot;Do half your ad leads vanish after asking one price question?&quot;</td>
                <td>Upload <code>.txt</code> FAQ for instant BM25 answers, dispatch <code>+1h/+24h/+3d</code> nudges &amp; broadcast funnel.</td>
                <td>{isPk ? '+PKR 10k/mo add-on' : '+USD 200/mo add-on'}</td>
              </tr>
              <tr>
                <td><strong>Real Connectors</strong></td>
                <td>Technical Ops / Founder</td>
                <td>&quot;Does this connect directly to our Shopify, Meta Leads, Slack &amp; courier tracking?&quot;</td>
                <td>Open <strong>Connectors</strong> → fire Shopify/Woo/Meta webhooks, track PostEx/TCS/Leopards/Aramex &amp; export CSV.</td>
                <td>Included in Pro/Enterprise</td>
              </tr>
              <tr>
                <td><strong>Workspaces &amp; Closing</strong></td>
                <td>Agency / Enterprise Buyer</td>
                <td>&quot;Can you show us Urdu RTL, voice/photo receipts, ROI charts &amp; a formal PDF quote?&quot;</td>
                <td>Launch <strong>Guided Tour</strong>, send a Voice/Receipt photo, flip <strong>اردو RTL</strong>, open <strong>Analytics</strong> &amp; print Tiered PDF.</td>
                <td>Enterprise / White-Label</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
