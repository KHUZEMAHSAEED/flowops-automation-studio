import React, { useMemo, useState } from 'react';
import { formatMoney } from '../api.js';

export default function RoiCalculator({ niche, market, onOpenProposal }) {
  const isPk = market.mode === 'pk';
  const cur = market.currency;

  // COD state
  const [codOrders, setCodOrders] = useState(600);
  const [rtoPct, setRtoPct] = useState(25);
  const [rtoDropPct, setRtoDropPct] = useState(45);

  // Clinic state
  const [adInquiries, setAdInquiries] = useState(180);
  const [afterHoursPct, setAfterHoursPct] = useState(35);
  const [avgTreatment, setAvgTreatment] = useState(isPk ? 12000 : 180);

  // Agency state
  const [agencyClients, setAgencyClients] = useState(6);
  const [leadsPerClient, setLeadsPerClient] = useState(90);
  const [closeLiftPct, setCloseLiftPct] = useState(25);

  // Real Estate state
  const [reInquiries, setReInquiries] = useState(140);
  const [reUnqualPct, setReUnqualPct] = useState(55);
  const [reCommission, setReCommission] = useState(isPk ? 350000 : 6500);

  const calc = useMemo(() => {
    if (niche === 'cod') {
      const rtoFee = market.cod_rto_cost;
      const failedParcels = Math.round(codOrders * (rtoPct / 100));
      const preventedReturns = Math.round(failedParcels * (rtoDropPct / 100));
      const shippingSaved = preventedReturns * rtoFee;
      const recoveredCarts = Math.round(codOrders * 0.04) * (isPk ? 3200 : 42);
      const totalMonthlyImpact = shippingSaved + recoveredCarts;
      const retainer = isPk ? 20000 : 350;
      const multiple = Math.max(1, Math.round((totalMonthlyImpact / retainer) * 10) / 10);
      return {
        headlineLabel: 'Estimated Monthly Savings + Recovered Sales',
        headlineValue: formatMoney(totalMonthlyImpact, cur),
        metrics: [
          { label: 'Returns Prevented / Mo', value: `${preventedReturns} parcels` },
          { label: 'Courier Fees Saved', value: formatMoney(shippingSaved, cur) },
          { label: 'Recovered Carts Value', value: formatMoney(recoveredCarts, cur) },
          { label: 'Est. ROI Multiple', value: `${multiple}x vs. retainer` },
        ],
        proposalMeta: {
          headline: `${formatMoney(totalMonthlyImpact, cur)} / month in saved RTO fees & recovered COD revenue`,
          setup: isPk ? 'PKR 45,000' : 'USD 900',
          retainer: isPk ? 'PKR 20,000 / month' : 'USD 350 / month',
          assumptions: `${codOrders} monthly COD orders, ${rtoPct}% current return rate, ${rtoDropPct}% pre-dispatch cancellation capture.`,
        },
      };
    }

    if (niche === 'clinic') {
      const missedLeads = Math.round(adInquiries * (afterHoursPct / 100));
      const extraBooked = Math.max(2, Math.round(missedLeads * 0.35));
      const recoveredRev = extraBooked * avgTreatment;
      const retainer = isPk ? 20000 : 450;
      const paybackPatients = Math.max(1, Math.ceil(retainer / Math.max(1, avgTreatment)));
      return {
        headlineLabel: 'Monthly Recovered Patient Revenue',
        headlineValue: formatMoney(recoveredRev, cur),
        metrics: [
          { label: 'After-Hours Leads Saved', value: `${missedLeads} / mo` },
          { label: 'Extra Booked Visits', value: `+${extraBooked} patients` },
          { label: 'Avg Visit Value', value: formatMoney(avgTreatment, cur) },
          { label: 'Retainer Payback', value: `${paybackPatients} patient(s)` },
        ],
        proposalMeta: {
          headline: `+${extraBooked} booked visits (${formatMoney(recoveredRev, cur)}/mo) from automated 24/7 reception`,
          setup: isPk ? 'PKR 60,000' : 'USD 1,200',
          retainer: isPk ? 'PKR 20,000 / month' : 'USD 450 / month',
          assumptions: `${adInquiries} monthly inquiries, ${afterHoursPct}% after-hours/missed, ${formatMoney(avgTreatment, cur)} avg treatment value.`,
        },
      };
    }

    if (niche === 'realestate') {
      const filteredJunk = Math.round(reInquiries * (reUnqualPct / 100));
      const hoursSaved = Math.round((filteredJunk * 12) / 60);
      const hotViewings = Math.max(4, Math.round((reInquiries - filteredJunk) * 0.35));
      const extraDeals = Math.max(1, Math.round(hotViewings * 0.12));
      const commissionImpact = extraDeals * reCommission;
      return {
        headlineLabel: 'Estimated Monthly Commission Uplift',
        headlineValue: formatMoney(commissionImpact, cur),
        metrics: [
          { label: 'Tire-Kickers Filtered', value: `${filteredJunk} leads` },
          { label: 'Agent Time Saved', value: `${hoursSaved} hrs/mo` },
          { label: 'Qualified Viewings', value: `${hotViewings} tours/mo` },
          { label: 'Est. Extra Closings', value: `+${extraDeals} deal(s)` },
        ],
        proposalMeta: {
          headline: `+${extraDeals} extra closed deal(s) (${formatMoney(commissionImpact, cur)}/mo) + ${hoursSaved} agent hours saved`,
          setup: isPk ? 'PKR 75,000' : 'USD 1,400',
          retainer: isPk ? 'PKR 30,000 / month' : 'USD 550 / month',
          assumptions: `${reInquiries} monthly property inquiries, ${reUnqualPct}% unfiltered low-intent leads, ${formatMoney(reCommission, cur)} avg commission.`,
        },
      };
    }

    const totalLeads = agencyClients * leadsPerClient;
    const extraHotLeads = Math.round(totalLeads * (closeLiftPct / 100) * 0.3);
    const clientValueSaved = agencyClients * (isPk ? 45000 : 750);
    return {
      headlineLabel: 'Retained Agency Value + Pipeline Lift',
      headlineValue: formatMoney(clientValueSaved, cur),
      metrics: [
        { label: 'Leads Answered in <10s', value: `${totalLeads} / mo` },
        { label: 'Extra Qualified Leads', value: `+${extraHotLeads} / mo` },
        { label: 'Active Client Accounts', value: `${agencyClients} clients` },
        { label: 'Client Churn Risk', value: 'Reduced via live ROI' },
      ],
      proposalMeta: {
        headline: `<10s Speed-to-Lead across ${totalLeads} monthly leads (+${extraHotLeads} qualified opportunities)`,
        setup: isPk ? 'PKR 85,000' : 'USD 1,500',
        retainer: isPk ? 'PKR 40,000 / month' : 'USD 750 / month',
        assumptions: `${agencyClients} active retainer clients averaging ${leadsPerClient} leads/mo with ${closeLiftPct}% speed-to-lead conversion lift.`,
      },
    };
  }, [niche, market, cur, isPk, codOrders, rtoPct, rtoDropPct, adInquiries, afterHoursPct, avgTreatment, agencyClients, leadsPerClient, closeLiftPct, reInquiries, reUnqualPct, reCommission]);

  return (
    <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
      <div className="card-header">
        <div>
          <h3 className="card-title">Live Prospect ROI Calculator</h3>
          <span className="muted">Adjust sliders on your sales call to calculate payback before pitching price</span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenProposal(calc.proposalMeta)}>
          Generate Client Proposal
        </button>
      </div>

      <div className="roi-layout">
        <div className="roi-sliders">
          {niche === 'cod' && (
            <>
              <label className="slider-row">
                <span>Monthly COD Orders: <strong>{codOrders}</strong></span>
                <input type="range" min="100" max="3000" step="50" value={codOrders} onChange={(e) => setCodOrders(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Current Return / RTO Rate: <strong>{rtoPct}%</strong></span>
                <input type="range" min="10" max="45" step="1" value={rtoPct} onChange={(e) => setRtoPct(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Pre-Dispatch Cancel Capture: <strong>{rtoDropPct}%</strong></span>
                <input type="range" min="20" max="70" step="5" value={rtoDropPct} onChange={(e) => setRtoDropPct(Number(e.target.value))} />
              </label>
            </>
          )}

          {niche === 'clinic' && (
            <>
              <label className="slider-row">
                <span>Monthly Ad &amp; WhatsApp Inquiries: <strong>{adInquiries}</strong></span>
                <input type="range" min="40" max="800" step="10" value={adInquiries} onChange={(e) => setAdInquiries(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Missed / After-Hours Share: <strong>{afterHoursPct}%</strong></span>
                <input type="range" min="15" max="60" step="5" value={afterHoursPct} onChange={(e) => setAfterHoursPct(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Avg Treatment Value: <strong>{formatMoney(avgTreatment, cur)}</strong></span>
                <input
                  type="range"
                  min={isPk ? 3000 : 60}
                  max={isPk ? 35000 : 500}
                  step={isPk ? 1000 : 10}
                  value={avgTreatment}
                  onChange={(e) => setAvgTreatment(Number(e.target.value))}
                />
              </label>
            </>
          )}

          {niche === 'agency' && (
            <>
              <label className="slider-row">
                <span>Active Client Accounts: <strong>{agencyClients}</strong></span>
                <input type="range" min="2" max="25" step="1" value={agencyClients} onChange={(e) => setAgencyClients(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Avg Leads / Client / Month: <strong>{leadsPerClient}</strong></span>
                <input type="range" min="30" max="300" step="10" value={leadsPerClient} onChange={(e) => setLeadsPerClient(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Qualification Lift (&lt;10s Reply): <strong>+{closeLiftPct}%</strong></span>
                <input type="range" min="10" max="50" step="5" value={closeLiftPct} onChange={(e) => setCloseLiftPct(Number(e.target.value))} />
              </label>
            </>
          )}

          {niche === 'realestate' && (
            <>
              <label className="slider-row">
                <span>Monthly Property Inquiries: <strong>{reInquiries}</strong></span>
                <input type="range" min="40" max="600" step="10" value={reInquiries} onChange={(e) => setReInquiries(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Low-Intent / Unqualified Share: <strong>{reUnqualPct}%</strong></span>
                <input type="range" min="25" max="75" step="5" value={reUnqualPct} onChange={(e) => setReUnqualPct(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Avg Commission / Deal: <strong>{formatMoney(reCommission, cur)}</strong></span>
                <input
                  type="range"
                  min={isPk ? 150000 : 2000}
                  max={isPk ? 1000000 : 15000}
                  step={isPk ? 50000 : 500}
                  value={reCommission}
                  onChange={(e) => setReCommission(Number(e.target.value))}
                />
              </label>
            </>
          )}
        </div>

        <div className="roi-summary">
          <div className="kpi-label">{calc.headlineLabel}</div>
          <div className="kpi-val" style={{ fontSize: '1.55rem', color: 'var(--primary)', marginBottom: '0.65rem' }}>
            {calc.headlineValue}
          </div>
          <div className="roi-mini-grid">
            {calc.metrics.map((m) => (
              <div key={m.label} className="roi-mini-item">
                <div className="muted" style={{ fontSize: '0.72rem' }}>{m.label}</div>
                <strong style={{ fontSize: '0.86rem' }}>{m.value}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
