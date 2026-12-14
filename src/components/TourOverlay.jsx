import React, { useEffect, useState } from 'react';

const TOUR_STEPS = [
  {
    route: 'hub',
    selector: '[data-tour="hub-hero"]',
    title: '1. All-in-One SME Automation Hub',
    desc: 'Pitch and demo 7 high-ROI WhatsApp & CRM automation verticals for Pakistan (PKR) or International (USD) businesses from one dashboard.',
  },
  {
    route: 'hub',
    selector: '[data-tour="topbar-controls"]',
    title: '2. Live Rebrander, Market & Urdu RTL Toggle',
    desc: 'Switch instantly between PKR/USD, English / Roman Urdu / اردو (RTL Script), or customize store & clinic branding 30 seconds before a sales call.',
  },
  {
    route: 'cod',
    selector: '[data-tour="cod-simulator"]',
    title: '3. WhatsApp Simulator + Voice & Photo Media',
    desc: 'Send text, interactive button taps, Voice Notes, or Payment / Prescription photos—with typing indicators, rich courier tracking cards, and staff takeover.',
  },
  {
    route: 'tools',
    selector: null,
    title: '4. Offline BM25 Knowledge Base & Follow-Ups',
    desc: 'Upload client FAQ documents with zero API keys required, trigger +1h/+24h/+3d sequences that stop when the lead replies, and track broadcast funnels.',
  },
  {
    route: 'connectors',
    selector: null,
    title: '5. Real-World Connectors, Couriers & CSV',
    desc: 'Test Meta WhatsApp Cloud API webhooks (challenge & HMAC-SHA256), Shopify/Woo/Meta Lead events, PostEx/TCS/Leopards/Aramex tracking, and Google Sheets CSV exports.',
  },
  {
    route: 'analytics',
    selector: '[data-tour="analytics-hero"]',
    title: '6. Executive Analytics, Tiered PDFs & n8n JSON',
    desc: 'Review response speed, RTO savings, conversion charts, tiered quote PDFs, and download importable n8n blueprints pre-wired to real endpoints.',
  },
];

export default function TourOverlay({ active, route, onNavigate, onClose }) {
  const [stepIdx, setStepIdx] = useState(0);

  const step = TOUR_STEPS[stepIdx] || TOUR_STEPS[0];

  useEffect(() => {
    if (!active) return;
    if (step.route && route !== step.route) {
      onNavigate(step.route);
    }
    const timer = setTimeout(() => {
      document.querySelectorAll('.tour-highlight').forEach((el) => el.classList.remove('tour-highlight'));
      if (step.selector) {
        const el = document.querySelector(step.selector);
        if (el) {
          el.classList.add('tour-highlight');
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      document.querySelectorAll('.tour-highlight').forEach((el) => el.classList.remove('tour-highlight'));
    };
  }, [active, stepIdx, step.route, step.selector]);

  if (!active) return null;

  return (
    <div className="tour-floating-card no-print" role="dialog" aria-label="Interactive Product Tour">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
        <span className="badge badge-success">
          GUIDED TOUR · STEP {stepIdx + 1} / {TOUR_STEPS.length}
        </span>
        <button type="button" className="btn btn-outline btn-xs" onClick={onClose}>
          End Tour
        </button>
      </div>
      <h3 style={{ margin: '0.2rem 0 0.35rem', fontSize: '1rem' }}>{step.title}</h3>
      <p className="muted" style={{ margin: '0 0 0.75rem', fontSize: '0.84rem' }}>
        {step.desc}
      </p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={stepIdx === 0}
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
        >
          ← Back
        </button>
        {stepIdx < TOUR_STEPS.length - 1 ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setStepIdx((i) => i + 1)}>
            Next Step →
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              onNavigate('blueprints');
              onClose();
            }}
          >
            Finish on n8n Export ✓
          </button>
        )}
      </div>
    </div>
  );
}
