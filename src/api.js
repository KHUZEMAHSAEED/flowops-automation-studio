const AUTH_KEY = 'flowops_jwt_token';

export function getAuthToken() {
  try {
    return window.localStorage.getItem(AUTH_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) window.localStorage.setItem(AUTH_KEY, token);
    else window.localStorage.removeItem(AUTH_KEY);
  } catch {
    // ignore storage errors
  }
}

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

export async function apiGet(path, params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${path}${suffix}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export async function apiDelete(path) {
  const res = await fetch(path, { method: 'DELETE', headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Delete failed');
  }
  return data;
}

export function formatMoney(amount, currency) {
  const num = Number(amount || 0).toLocaleString('en-US');
  return currency === 'USD' ? `USD ${num}` : `${currency} ${num}`;
}

export function statusBadgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('confirmed') || s.includes('booked') || s.includes('hot') || s.includes('dispatched')) {
    return 'badge badge-success';
  }
  if (s.includes('cancel') || s.includes('disqualif') || s.includes('unqualif') || s.includes('handoff')) {
    return 'badge badge-danger';
  }
  if (s.includes('pending') || s.includes('abandoned') || s.includes('qualif') || s.includes('warm') || s.includes('inquiry')) {
    return 'badge badge-warn';
  }
  return 'badge badge-info';
}
