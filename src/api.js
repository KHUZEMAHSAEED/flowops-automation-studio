export async function apiGet(path, params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${path}${suffix}`);
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export async function apiDelete(path) {
  const res = await fetch(path, { method: 'DELETE' });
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
