import { getSetting, logConnectorEvent } from './db.js';

function normalizeCourierKey(nameOrKey) {
  const lower = String(nameOrKey || '').toLowerCase();
  if (lower.includes('tcs')) return 'tcs';
  if (lower.includes('leopard')) return 'leopards';
  if (lower.includes('aramex')) return 'aramex';
  return 'postex';
}

const ADAPTERS = {
  postex: {
    key: 'postex',
    name: 'PostEx COD',
    region: 'Pakistan',
    supports_cod: true,
    hub_origin: 'Lahore Sorting Facility',
    eta_default: '2–3 Working Days',
  },
  tcs: {
    key: 'tcs',
    name: 'TCS Express',
    region: 'Pakistan',
    supports_cod: true,
    hub_origin: 'Karachi Air Cargo Hub',
    eta_default: '1–2 Working Days',
  },
  leopards: {
    key: 'leopards',
    name: 'Leopards Courier',
    region: 'Pakistan',
    supports_cod: true,
    hub_origin: 'Islamabad Regional Hub',
    eta_default: '2–3 Working Days',
  },
  aramex: {
    key: 'aramex',
    name: 'Aramex Express',
    region: 'UAE / UK / Global',
    supports_cod: true,
    hub_origin: 'Dubai Logistics Gateway',
    eta_default: '1–2 Working Days',
  },
};

export function listCourierAdapters() {
  return Object.values(ADAPTERS);
}

/**
 * Uniform Courier Tracking Adapter Interface.
 * Defaults to realistic deterministic mock tracking offline; ready to swap in live carrier API calls.
 */
export async function trackParcel(courierName, trackingCode, orderContext = {}) {
  const key = normalizeCourierKey(courierName);
  const adapter = ADAPTERS[key] || ADAPTERS.postex;
  const providerMode = getSetting('courier_provider', 'mock');
  const statusRaw = String(orderContext.status || 'Dispatched');
  const destCity = String(orderContext.city || (adapter.region.includes('Pakistan') ? 'Lahore' : 'Dubai'));
  const code = String(trackingCode || 'PENDING');

  let normalizedStatus = statusRaw;
  let currentLocation = adapter.hub_origin;
  let eta = adapter.eta_default;
  let stepIndex = 2;

  if (statusRaw === 'Pending Confirmation' || statusRaw === 'Abandoned Cart' || code === 'PENDING' || code === 'CART-DROP') {
    normalizedStatus = 'Awaiting COD Confirmation';
    currentLocation = 'Merchant Warehouse (Not Dispatched)';
    eta = 'Dispatches upon WhatsApp confirm';
    stepIndex = 1;
  } else if (statusRaw.includes('Cancelled')) {
    normalizedStatus = 'Cancelled Pre-Dispatch';
    currentLocation = 'Held at Merchant Warehouse (RTO Saved)';
    eta = 'N/A';
    stepIndex = 1;
  } else if (statusRaw === 'COD-Confirmed') {
    normalizedStatus = 'Booked / Ready for Pickup';
    currentLocation = `${adapter.hub_origin} — Manifested`;
    eta = adapter.eta_default;
    stepIndex = 2;
  } else if (statusRaw === 'Dispatched') {
    normalizedStatus = 'In Transit / Out for Delivery';
    currentLocation = `${destCity} Last-Mile Hub`;
    eta = 'Arriving Today by 6:00 PM';
    stepIndex = 3;
  }

  const result = {
    courier: adapter.name,
    courier_key: adapter.key,
    tracking_code: code,
    status: normalizedStatus,
    current_location: currentLocation,
    destination: destCity,
    eta,
    step_index: stepIndex,
    provider_mode: providerMode,
    checkpoints: [
      { label: 'Order Booked', hub: 'Merchant Warehouse', done: stepIndex >= 1 },
      { label: 'Hub Manifested', hub: adapter.hub_origin, done: stepIndex >= 2 },
      { label: 'Out for Delivery', hub: `${destCity} Last-Mile Hub`, done: stepIndex >= 3 },
    ],
  };

  logConnectorEvent('courier', `courier.track.${adapter.key}`, code, providerMode, `Tracked (${normalizedStatus})`, result);
  return result;
}
