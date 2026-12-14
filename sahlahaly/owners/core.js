/* ==========================================================================
   sahlahaly — owner console core
   Auth, session, the Supabase calls, and the small formatting helpers every
   panel uses. Nothing here draws anything.
   ========================================================================== */

export const U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
export const K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';

const SESSION_KEY = 'sah.owner.session';
const TZ = 'Africa/Cairo';

export const state = {
  session: null,   // { access_token, refresh_token, expires_at }
  user: null,      // { id, email }
  plans: [],
  settings: {},
  owners: false
};

/* ------------------------------------------------------------- session -- */

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.access_token) return null;
    return s;
  } catch (e) { return null; }
}

export function saveSession(s) {
  state.session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* private mode */ }
}

export function clearSession() {
  saveSession(null);
  state.user = null;
  state.owners = false;
}

export function tokensFromUrl() {
  const hash = String(location.hash || '').replace(/^#/, '');
  if (!hash) return null;
  const q = {};
  hash.split('&').forEach(kv => {
    const i = kv.indexOf('=');
    if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
  });
  if (q.error) {
    const out = { error: q.error, description: q.error_description || '' };
    history.replaceState(null, '', location.pathname + location.search);
    return out;
  }
  if (!q.access_token) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return {
    access_token: q.access_token,
    refresh_token: q.refresh_token || '',
    expires_at: q.expires_in ? Date.now() + Number(q.expires_in) * 1000 : Date.now() + 3500 * 1000
  };
}

export async function refreshSession() {
  const s = state.session;
  if (!s || !s.refresh_token) return false;
  const r = await fetch(U + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: s.refresh_token })
  });
  if (!r.ok) return false;
  const j = await r.json().catch(() => null);
  if (!j || !j.access_token) return false;
  saveSession({
    access_token: j.access_token,
    refresh_token: j.refresh_token || s.refresh_token,
    expires_at: Date.now() + (Number(j.expires_in || 3600) * 1000)
  });
  return true;
}

async function token() {
  const s = state.session;
  if (!s) return null;
  if (s.expires_at && s.expires_at - Date.now() < 90000) {
    const ok = await refreshSession();
    if (!ok && s.expires_at < Date.now()) { clearSession(); return null; }
  }
  return state.session ? state.session.access_token : null;
}

/* -------------------------------------------------------------- REST ---- */

async function call(path, opts = {}, retry = true) {
  const t = await token();
  if (!t) throw new Error('no-session');
  const headers = { apikey: K, Authorization: 'Bearer ' + t };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.prefer) headers.Prefer = opts.prefer;
  if (opts.headers) Object.assign(headers, opts.headers);
  let r;
  try {
    r = await fetch(U + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) {
    const err = new Error('network');
    err.offline = true;
    throw err;
  }
  if (r.status === 401 && retry) {
    const ok = await refreshSession();
    if (ok) return call(path, opts, false);
  }
  let body = null;
  const text = await r.text();
  if (text) { try { body = JSON.parse(text); } catch (e) { body = text; } }
  if (!r.ok) {
    const err = new Error((body && (body.message || body.hint)) || ('http-' + r.status));
    err.status = r.status;
    err.body = body;
    throw err;
  }
  const range = r.headers.get('content-range');
  const total = range && range.indexOf('/') > -1 ? Number(range.split('/')[1]) : null;
  return { body, total, status: r.status };
}

export const db = {
  select: (table, query = '') => call(table + (query ? '?' + query : '')).then(r => r.body || []),
  selectCount: (table, query = '') =>
    call(table + (query ? '?' + query : ''), { prefer: 'count=exact' }).then(r => ({ rows: r.body || [], total: r.total })),
  insert: (table, rows) => call(table, { method: 'POST', body: rows, prefer: 'return=representation' }).then(r => r.body),
  update: (table, query, patch) =>
    call(table + '?' + query, { method: 'PATCH', body: patch, prefer: 'return=representation' }).then(r => r.body),
  remove: (table, query) => call(table + '?' + query, { method: 'DELETE', prefer: 'return=minimal' }),
  rpc: (fn, args) => call('rpc/' + fn, { method: 'POST', body: args || {} }).then(r => r.body),
  upsert: (table, rows, conflict) =>
    call(table + (conflict ? '?on_conflict=' + conflict : ''), {
      method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=representation'
    }).then(r => r.body)
};

/* an owner-only table that does not exist yet reads as empty, not as an error */
export async function soft(table, query = '') {
  try { return await db.select(table, query); }
  catch (e) {
    if (e.status === 404 || (e.body && e.body.code === 'PGRST205') || /does not exist|not find the table/i.test(String(e.message))) return [];
    throw e;
  }
}

export async function signProof(path) {
  if (!path) return null;
  const t = await token();
  if (!t) return null;
  const r = await fetch(U + '/storage/v1/object/sign/transfer-proofs/' + encodeURI(path), {
    method: 'POST',
    headers: { apikey: K, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 3600 })
  });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j || !j.signedURL) return null;
  return U + '/storage/v1' + j.signedURL;
}

/* ------------------------------------------------------------ helpers --- */

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/* some old signups stored the contact as "undefined" + the number, so the
   console shows the digits instead of the raw string */
export function cleanPhone(v) {
  var t = String(v == null ? '' : v).trim();
  var m = t.match(/^undefined(.+)$/);
  if (m) { t = m[1]; if (/^1\d{9}$/.test(t)) t = '0' + t; }
  return t;
}

export function num(n) {
  const v = Number(n || 0);
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v);
}

export function egp(n) {
  return num(n) + ' ج.م';
}

export function pct(part, whole) {
  if (!whole) return '—';
  return Math.round((part / whole) * 100) + '%';
}

const dtf = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false
});

export function when(iso, withTime = true) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const parts = {};
  dtf.formatToParts(d).forEach(p => { parts[p.type] = p.value; });
  const date = parts.year + '-' + parts.month + '-' + parts.day;
  return withTime ? date + ' · ' + parts.hour + ':' + parts.minute : date;
}

export function dayKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const parts = {};
  dtf.formatToParts(d).forEach(p => { parts[p.type] = p.value; });
  return parts.year + '-' + parts.month + '-' + parts.day;
}

export function daysBetween(a, b) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

export function isoDaysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

export function todayInput() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function inputDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = x => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* a date input value (local day) to the start of that day in the browser */
export function startOfInput(value) {
  if (!value) return null;
  const d = new Date(value + 'T00:00:00');
  return isNaN(d) ? null : d.toISOString();
}

export function endOfInput(value) {
  if (!value) return null;
  const d = new Date(value + 'T23:59:59.999');
  return isNaN(d) ? null : d.toISOString();
}

export function toast(message, kind) {
  let box = document.getElementById('toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast';
    document.body.appendChild(box);
  }
  box.className = 'toast show' + (kind ? ' ' + kind : '');
  box.textContent = message;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { box.className = 'toast'; }, 4200);
}

export function productLabel(p) {
  return ({
    invites: 'الدعوات',
    teachers: 'مواقع المدرسين',
    menu: 'المنيو',
    bookings: 'الحجوزات',
    bulk: 'دعوات بالجملة'
  })[p] || (p || '—');
}

export function statusPill(status) {
  const map = {
    paid: ['ok', 'مدفوع'],
    pending: ['warn', 'مستني موافقة'],
    rejected: ['bad', 'مرفوض'],
    refunded: ['muted', 'مترجع'],
    awaiting_payment: ['warn', 'مستني الدفع'],
    approved: ['ok', 'مقبول'],
    active: ['ok', 'مفعّل'],
    suspended: ['bad', 'موقوف'],
    trialing: ['info', 'تجربة'],
    trial_ended: ['warn', 'التجربة خلصت'],
    past_due: ['warn', 'متأخر'],
    canceled: ['muted', 'موقوف'],
    sent: ['ok', 'اتبعت'],
    failed: ['bad', 'فشل'],
    not_connected: ['bad', 'مش متوصل'],
    not_connected_short: ['bad', 'مش متوصل']
  };
  const m = map[status] || ['muted', status || '—'];
  return '<span class="pill ' + m[0] + '">' + esc(m[1]) + '</span>';
}

export function csv(rows) {
  return rows.map(r => r.map(cell => {
    const s = String(cell == null ? '' : cell);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
}

export function download(filename, text, type) {
  const blob = new Blob(['\ufeff' + text], { type: type || 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function emptyState(title, note) {
  return '<div class="empty"><b>' + esc(title) + '</b>' + (note ? '<p>' + esc(note) + '</p>' : '') + '</div>';
}

export function loading(label) {
  return '<div class="loading"><span class="spinner"></span>' + esc(label || 'بيحمّل…') + '</div>';
}

export function failNote(e) {
  if (e && e.offline) return 'النت قطع. البيانات اللي على الشاشة مش محدّثة.';
  if (e && (e.status === 401 || e.message === 'no-session')) return 'الجلسة خلصت. سجّل دخول تاني.';
  if (e && (e.status === 404 || (e.body && e.body.code === 'PGRST205'))) return 'الجدول لسه مش موجود على السيرفر.';
  if (e && e.status === 403) return 'مفيش صلاحية قراءة للجدول ده للمالك.';
  return 'مش عارف أجيب البيانات دلوقتي' + (e && e.status ? ' (' + e.status + ')' : '') + '.';
}
