import React from 'react';

const BLUEPRINTS = [
  {
    id: 'cod',
    title: '1. COD Recovery Flow',
    summary: 'Shopify Webhook → COD Filter → WhatsApp Template → Tag Update + Courier Queue',
    json: JSON.stringify(
      {
        name: 'COD Order Confirmation & WhatsApp Recovery',
        nodes: [
          { id: '1', name: 'Shopify Order Created Webhook', type: 'n8n-nodes-base.webhook', parameters: { path: 'shopify-cod-order', httpMethod: 'POST' } },
          { id: '2', name: 'Filter COD Orders Only', type: 'n8n-nodes-base.if', parameters: { conditions: { payment_gateway: 'Cash on Delivery' } } },
          { id: '3', name: 'WhatsApp Cloud API Template', type: 'n8n-nodes-base.httpRequest', parameters: { url: 'https://graph.facebook.com/v20.0/{{PHONE_ID}}/messages', method: 'POST' } },
          { id: '4', name: 'WhatsApp Button Reply Webhook', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-cod-reply', httpMethod: 'POST' } },
          { id: '5', name: 'Update Shopify Tag + Google Sheet', type: 'n8n-nodes-base.shopify', parameters: { operation: 'update', tags: 'COD-Confirmed' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'clinic',
    title: '2. Clinic Receptionist Flow',
    summary: 'WhatsApp Inbound → Safety Guardrail → Google Calendar Slots → 24h Reminder Cron',
    json: JSON.stringify(
      {
        name: 'Clinic 24/7 WhatsApp Receptionist & 24h Reminder',
        nodes: [
          { id: '1', name: 'WhatsApp Inbound Message', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-clinic-inbound', httpMethod: 'POST' } },
          { id: '2', name: 'Medical Symptom Guardrail Check', type: 'n8n-nodes-base.if', parameters: { keywords: ['pain', 'bleeding', 'medicine', 'emergency'] } },
          { id: '3', name: 'Google Calendar FreeBusy Lookup', type: 'n8n-nodes-base.googleCalendar', parameters: { operation: 'getAll' } },
          { id: '4', name: 'AI Agent (Verified Fees + Slots)', type: '@n8n/n8n-nodes-langchain.agent', parameters: { systemMessage: 'Answer strictly from clinic fee table and available slots. Never diagnose.' } },
          { id: '5', name: 'Hourly 24h Reminder Cron', type: 'n8n-nodes-base.scheduleTrigger', parameters: { interval: '1 hour' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'agency',
    title: '3. Agency Lead Router Flow',
    summary: 'Meta Lead Ads → Client Lookup → <10s WhatsApp Qualifier → Score & Client Routing',
    json: JSON.stringify(
      {
        name: 'Agency Multi-Client Speed-to-Lead & Scoring Router',
        nodes: [
          { id: '1', name: 'Meta Lead Ads Webhook', type: 'n8n-nodes-base.facebookLeadAdsTrigger', parameters: { event: 'leadgen' } },
          { id: '2', name: 'Lookup Client Routing Table', type: 'n8n-nodes-base.googleSheets', parameters: { operation: 'lookup', key: 'page_id' } },
          { id: '3', name: 'Instant WhatsApp Qualifier (<10s)', type: 'n8n-nodes-base.httpRequest', parameters: { url: 'https://graph.facebook.com/v20.0/{{PHONE_ID}}/messages' } },
          { id: '4', name: 'Score Lead (Need + Budget + Timeline)', type: 'n8n-nodes-base.code', parameters: { jsCode: '// Score 0-100 and classify Hot / Warm / Unqualified' } },
          { id: '5', name: 'Route Hot Leads to Client Slack/CRM', type: 'n8n-nodes-base.switch', parameters: { rules: { Hot: 'Client WhatsApp + CRM', Warm: 'Nurture Sequence' } } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'realestate',
    title: '4. Real Estate Lead & Viewing Flow',
    summary: 'Portal/Meta Lead → 3-Step Buyer Qualification → Property Card + Map Pin → Viewing Booking',
    json: JSON.stringify(
      {
        name: 'Real Estate WhatsApp Lead Qualifier & Viewing Scheduler',
        nodes: [
          { id: '1', name: 'Portal / Meta Property Lead Webhook', type: 'n8n-nodes-base.webhook', parameters: { path: 'realestate-lead-inbound', httpMethod: 'POST' } },
          { id: '2', name: 'Qualify Intent, Location & Budget', type: '@n8n/n8n-nodes-langchain.agent', parameters: { systemMessage: 'Collect buy/invest/rent intent, community/society, and budget range.' } },
          { id: '3', name: 'Match Inventory & Score (0-100)', type: 'n8n-nodes-base.code', parameters: { jsCode: '// Match property row & classify Hot / Warm / Unqualified' } },
          { id: '4', name: 'Send Property Card + Map Pin', type: 'n8n-nodes-base.httpRequest', parameters: { url: 'https://graph.facebook.com/v20.0/{{PHONE_ID}}/messages' } },
          { id: '5', name: 'Book Viewing in Calendar', type: 'n8n-nodes-base.googleCalendar', parameters: { operation: 'create' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'restaurant',
    title: '5. Restaurant Direct Ordering Flow',
    summary: 'WhatsApp Menu Request → Item & Delivery/Pickup → Kitchen Ticket + Live Rider Status Updates',
    json: JSON.stringify(
      {
        name: 'Restaurant Direct WhatsApp Ordering & Kitchen Queue',
        nodes: [
          { id: '1', name: 'WhatsApp Menu / Order Webhook', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-kitchen-order', httpMethod: 'POST' } },
          { id: '2', name: 'Menu Catalog & Deal Lookup', type: 'n8n-nodes-base.googleSheets', parameters: { operation: 'read', sheetName: 'Menu' } },
          { id: '3', name: 'Collect Delivery Type & Payment', type: 'n8n-nodes-base.switch', parameters: { rules: ['Delivery', 'Pickup'] } },
          { id: '4', name: 'Push Ticket to Kitchen Display', type: 'n8n-nodes-base.httpRequest', parameters: { method: 'POST', url: 'https://pos.example.com/tickets' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'salon',
    title: '6. Salon Booking & Reminder Flow',
    summary: 'Instagram DM / WhatsApp → Service & Stylist Match → Chair Slot Calendar → 24h Reminder',
    json: JSON.stringify(
      {
        name: 'Salon & Spa 24/7 Booking & No-Show Reducer',
        nodes: [
          { id: '1', name: 'Instagram / WhatsApp Inbound', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-salon-inbound', httpMethod: 'POST' } },
          { id: '2', name: 'Check Stylist Chair Availability', type: 'n8n-nodes-base.googleCalendar', parameters: { operation: 'getAll' } },
          { id: '3', name: 'Book Slot & Send Pass', type: 'n8n-nodes-base.httpRequest', parameters: { url: 'https://graph.facebook.com/v20.0/{{PHONE_ID}}/messages' } },
          { id: '4', name: '24h Reminder Cron (Confirm/Reschedule)', type: 'n8n-nodes-base.scheduleTrigger', parameters: { interval: '1 hour' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'school',
    title: '7. School Admissions & Tour Flow',
    summary: 'Parent Inquiry → Grade Fee & Seat Check → Van Transport Qualifier → Campus Tour Pass',
    json: JSON.stringify(
      {
        name: 'School Admissions Inquiry & Campus Tour Scheduler',
        nodes: [
          { id: '1', name: 'Meta Admission Ad / Web WhatsApp', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-school-admissions', httpMethod: 'POST' } },
          { id: '2', name: 'Lookup Grade Fee & Open Seats', type: 'n8n-nodes-base.googleSheets', parameters: { operation: 'lookup', sheetName: 'Programs' } },
          { id: '3', name: 'Qualify Transport & Priority Score', type: 'n8n-nodes-base.code', parameters: { jsCode: '// Score intent and match campus' } },
          { id: '4', name: 'Book Campus Tour Slot', type: 'n8n-nodes-base.googleCalendar', parameters: { operation: 'create' } },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'growth',
    title: '8. KB RAG + Follow-Up Sequence & Broadcast Cron',
    summary: 'Uploaded FAQs (BM25) + Scheduled +1h/+24h/+3d Reminders + Segmented WhatsApp Offer Funnel',
    json: JSON.stringify(
      {
        name: 'Automated Follow-Up Sequences & Broadcast Dispatcher',
        nodes: [
          { id: '1', name: 'Hourly Sequence Trigger (+1h / +24h / +3d)', type: 'n8n-nodes-base.scheduleTrigger', parameters: { interval: '1 hour' } },
          { id: '2', name: 'Filter Leads With No Reply', type: 'n8n-nodes-base.if', parameters: { conditions: { replied: false } } },
          { id: '3', name: 'Send WhatsApp Cloud API Template', type: 'n8n-nodes-base.httpRequest', parameters: { url: 'https://graph.facebook.com/v20.0/{{PHONE_ID}}/messages', method: 'POST' } },
          { id: '4', name: 'Stop Sequence On Customer Reply', type: 'n8n-nodes-base.webhook', parameters: { path: 'wa-reply-stop-sequence', httpMethod: 'POST' } },
        ],
      },
      null,
      2
    ),
  },
];

export default function BlueprintsPage({ onNavigate, onToast }) {
  function copy(text) {
    navigator.clipboard.writeText(text).then(() => onToast('Workflow JSON copied to clipboard'));
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1.1rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Production Architecture &amp; n8n Workflow Skeletons</h2>
            <p className="muted" style={{ margin: '0.2rem 0 0' }}>
              Once a client approves the interactive demo, map their live Meta WhatsApp Cloud API, Shopify/Calendar, POS, or CRM using these 8 workflow structures.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('hub')}>
            ← Back to Hub
          </button>
        </div>
      </div>

      <div className="grid-2">
        {BLUEPRINTS.map((bp) => (
          <div key={bp.id} className="card">
            <div className="card-header">
              <h3 className="card-title">{bp.title}</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => copy(bp.json)}>
                Copy JSON
              </button>
            </div>
            <p className="muted">{bp.summary}</p>
            <pre
              style={{
                background: '#0f172a',
                color: '#e2e8f0',
                padding: '0.75rem',
                borderRadius: '10px',
                fontSize: '0.74rem',
                overflowX: 'auto',
                maxHeight: '380px',
              }}
            >
              {bp.json}
            </pre>
          </div>
        ))}
      </div>
    </>
  );
}
