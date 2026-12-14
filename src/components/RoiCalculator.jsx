import React, { useMemo, useState } from 'react';
import { formatMoney } from '../api.js';

export default function RoiCalculator({ niche, market, onOpenProposal }) {
  const isPk = market.mode === 'pk';
  const cur = market.currency;

  const [codOrders, setCodOrders] = useState(600);
  const [rtoPct, setRtoPct] = useState(25);
  const [rtoDropPct, setRtoDropPct] = useState(45);

  const [adInquiries, setAdInquiries] = useState(180);
  const [afterHoursPct, setAfterHoursPct] = useState(35);
  const [avgTreatment, setAvgTreatment] = useState(isPk ? 12000 : 180);

  const [agencyClients, setAgencyClients] = useState(6);
  const [leadsPerClient, setLeadsPerClient] = useState(90);
  const [closeLiftPct, setCloseLiftPct] = useState(25);

  const [reInquiries, setReInquiries] = useState(140);
  const [reUnqualPct, setReUnqualPct] = useState(55);
  const [reCommission, setReCommission] = useState(isPk ? 350000 : 6500);

  const [restOrders, setRestOrders] = useState(450);
  const [restAvgOrder, setRestAvgOrder] = useState(isPk ? 1500 : 22);
  const [restShiftPct, setRestShiftPct] = useState(35);

  const [salonBookings, setSalonBookings] = useState(160);
  const [salonNoShowDrop, setSalonNoShowDrop] = useState(45);
  const [salonTicket, setSalonTicket] = useState(isPk ? 7500 : 120);

  const [schoolLeads, setSchoolLeads] = useState(220);
  const [schoolEnrollLift, setSchoolEnrollLift] = useState(18);
  const [schoolAnnualFee, setSchoolAnnualFee] = useState(isPk ? 260000 : 9000);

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

    if (niche === 'restaurant') {
      const directOrders = Math.round(restOrders * (restShiftPct / 100));
      const directSales = directOrders * restAvgOrder;
      const savedComm = Math.round(directSales * 0.25);
      return {
        headlineLabel: 'Monthly Aggregator Commission Saved',
        headlineValue: formatMoney(savedComm, cur),
        metrics: [
          { label: 'Direct WhatsApp Orders', value: `${directOrders} / mo` },
          { label: 'Direct Sales Volume', value: formatMoney(directSales, cur) },
          { label: '25% Fee Saved', value: formatMoney(savedComm, cur) },
          { label: 'Repeat Broadcast Lift', value: '+15% reorders' },
        ],
        proposalMeta: {
          headline: `${formatMoney(savedComm, cur)}/mo saved in Foodpanda/delivery app commissions via ${directOrders} direct WhatsApp orders`,
          setup: isPk ? 'PKR 40,000' : 'USD 750',
          retainer: isPk ? 'PKR 18,000 / month' : 'USD 300 / month',
          assumptions: `${restOrders} monthly orders, ${restShiftPct}% shifted to direct WhatsApp, ${formatMoney(restAvgOrder, cur)} avg ticket.`,
        },
      };
    }

    if (niche === 'salon') {
      const preventedNoShows = Math.max(2, Math.round(salonBookings * 0.18 * (salonNoShowDrop / 100)));
      const extraBooked = Math.max(3, Math.round(salonBookings * 0.1));
      const totalGain = (preventedNoShows + extraBooked) * salonTicket;
      return {
        headlineLabel: 'Monthly Recovered Chair Revenue',
        headlineValue: formatMoney(totalGain, cur),
        metrics: [
          { label: 'No-Shows Prevented', value: `${preventedNoShows} visits` },
          { label: 'After-Hours Bookings', value: `+${extraBooked} clients` },
          { label: 'Avg Service Ticket', value: formatMoney(salonTicket, cur) },
          { label: 'Front Desk Time Saved', value: '35+ hrs/mo' },
        ],
        proposalMeta: {
          headline: `+${preventedNoShows + extraBooked} filled appointments (${formatMoney(totalGain, cur)}/mo) via 24/7 booking & reminders`,
          setup: isPk ? 'PKR 45,000' : 'USD 850',
          retainer: isPk ? 'PKR 15,000 / month' : 'USD 320 / month',
          assumptions: `${salonBookings} monthly bookings, ${salonNoShowDrop}% no-show drop, ${formatMoney(salonTicket, cur)} avg ticket.`,
        },
      };
    }

    if (niche === 'school') {
      const extraTours = Math.max(4, Math.round(schoolLeads * (schoolEnrollLift / 100)));
      const extraEnrollments = Math.max(2, Math.round(extraTours * 0.35));
      const annualImpact = extraEnrollments * schoolAnnualFee;
      return {
        headlineLabel: 'Annual Tuition Revenue Captured',
        headlineValue: formatMoney(annualImpact, cur),
        metrics: [
          { label: 'Extra Campus Tours', value: `+${extraTours} parents` },
          { label: 'Extra Admissions', value: `+${extraEnrollments} students` },
          { label: 'Annual Tuition / Seat', value: formatMoney(schoolAnnualFee, cur) },
          { label: 'Instant Parent Replies', value: '24/7 (<10s)' },
        ],
        proposalMeta: {
          headline: `+${extraEnrollments} enrolled students (${formatMoney(annualImpact, cur)} annual tuition value) from automated campus tour booking`,
          setup: isPk ? 'PKR 55,000' : 'USD 1,100',
          retainer: isPk ? 'PKR 22,000 / month' : 'USD 400 / month',
          assumptions: `${schoolLeads} admission inquiries, ${schoolEnrollLift}% tour conversion lift, ${formatMoney(schoolAnnualFee, cur)} annual tuition.`,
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
  }, [
    niche, market, cur, isPk, codOrders, rtoPct, rtoDropPct, adInquiries, afterHoursPct, avgTreatment,
    agencyClients, leadsPerClient, closeLiftPct, reInquiries, reUnqualPct, reCommission,
    restOrders, restAvgOrder, restShiftPct, salonBookings, salonNoShowDrop, salonTicket,
    schoolLeads, schoolEnrollLift, schoolAnnualFee,
  ]);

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
                <input type="range" min={isPk ? 3000 : 60} max={isPk ? 35000 : 500} step={isPk ? 1000 : 10} value={avgTreatment} onChange={(e) => setAvgTreatment(Number(e.target.value))} />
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
                <input type="range" min={isPk ? 150000 : 2000} max={isPk ? 1000000 : 15000} step={isPk ? 50000 : 500} value={reCommission} onChange={(e) => setReCommission(Number(e.target.value))} />
              </label>
            </>
          )}

          {niche === 'restaurant' && (
            <>
              <label className="slider-row">
                <span>Monthly Total Orders: <strong>{restOrders}</strong></span>
                <input type="range" min="100" max="2000" step="50" value={restOrders} onChange={(e) => setRestOrders(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Shifted to Direct WhatsApp: <strong>{restShiftPct}%</strong></span>
                <input type="range" min="15" max="75" step="5" value={restShiftPct} onChange={(e) => setRestShiftPct(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Avg Order Value: <strong>{formatMoney(restAvgOrder, cur)}</strong></span>
                <input type="range" min={isPk ? 600 : 12} max={isPk ? 5000 : 80} step={isPk ? 100 : 2} value={restAvgOrder} onChange={(e) => setRestAvgOrder(Number(e.target.value))} />
              </label>
            </>
          )}

          {niche === 'salon' && (
            <>
              <label className="slider-row">
                <span>Monthly Salon Bookings: <strong>{salonBookings}</strong></span>
                <input type="range" min="40" max="600" step="10" value={salonBookings} onChange={(e) => setSalonBookings(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>No-Show Drop via Reminders: <strong>{salonNoShowDrop}%</strong></span>
                <input type="range" min="20" max="70" step="5" value={salonNoShowDrop} onChange={(e) => setSalonNoShowDrop(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Avg Service Ticket: <strong>{formatMoney(salonTicket, cur)}</strong></span>
                <input type="range" min={isPk ? 2500 : 40} max={isPk ? 25000 : 350} step={isPk ? 500 : 10} value={salonTicket} onChange={(e) => setSalonTicket(Number(e.target.value))} />
              </label>
            </>
          )}

          {niche === 'school' && (
            <>
              <label className="slider-row">
                <span>Season Admission Inquiries: <strong>{schoolLeads}</strong></span>
                <input type="range" min="50" max="1000" step="10" value={schoolLeads} onChange={(e) => setSchoolLeads(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Campus Tour Conversion Lift: <strong>+{schoolEnrollLift}%</strong></span>
                <input type="range" min="10" max="40" step="2" value={schoolEnrollLift} onChange={(e) => setSchoolEnrollLift(Number(e.target.value))} />
              </label>
              <label className="slider-row">
                <span>Annual Tuition / Student: <strong>{formatMoney(schoolAnnualFee, cur)}</strong></span>
                <input type="range" min={isPk ? 120000 : 3000} max={isPk ? 700000 : 20000} step={isPk ? 20000 : 500} value={schoolAnnualFee} onChange={(e) => setSchoolAnnualFee(Number(e.target.value))} />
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
