/* ==========================================================================
   sahlahaly — admin panel · foundation
   Sign in, prove you are the owner, then show what the database actually holds.
   No invented numbers: every figure on this screen comes from a query, and
   everything not built yet is written as not built yet.
   ========================================================================== */

const U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
const GOOGLE_CLIENT_ID = '549502960824-gmcaqmqh65s0h1bp6p6bhm367jkvntc6.apps.googleusercontent.com';
const SKEY = 'sah.admin.session';
const TZ = 'Africa/Cairo';

const root = document.getElementById('app');
const state = { tok: null, ref: null, exp: 0, user: null, me: null, logged: false };

/* ------------------------------------------------------------- session -- */

function load() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.tok ? s : null;
  } catch (e) { return null; }
}

function save(tok, ref, exp) {
  state.tok = tok || null;
  state.ref = ref || state.ref || null;
  state.exp = exp || 0;
  try {
    if (tok) localStorage.setItem(SKEY, JSON.stringify({ tok, ref: state.ref, exp: state.exp }));
    else localStorage.removeItem(SKEY);
  } catch (e) { /* private mode */ }
}

function forget() {
  state.tok = null; state.ref = null; state.exp = 0; state.user = null; state.me = null;
  try { localStorage.removeItem(SKEY); } catch (e) {}
}

function adoptHash() {
  const h = String(location.hash || '').replace(/^#/, '');
  if (!h) return null;
  const q = {};
  h.split('&').forEach(kv => {
    const i = kv.indexOf('=');
    if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
  });
  if (q.error) {
    history.replaceState(null, '', location.pathname);
    return { error: q.error_description || q.error };
  }
  if (!q.access_token) return null;
  history.replaceState(null, '', location.pathname);
  save(q.access_token, q.refresh_token,
       Date.now() + (Number(q.expires_in || 3600) * 1000));
  return { token: q.access_token };
}

async function refresh() {
  if (!state.ref) return false;
  try {
    const r = await fetch(U + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: K, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: state.ref })
    });
    if (!r.ok) return false;
    const j = await r.json();
    if (!j || !j.access_token) return false;
    save(j.access_token, j.refresh_token || state.ref,
         Date.now() + (Number(j.expires_in || 3600) * 1000));
    return true;
  } catch (e) { return false; }
}

/* ----------------------------------------------------------------- api -- */

async function api(path, opts = {}, retry = true) {
  if (!state.tok) throw Object.assign(new Error('no-session'), { code: 'no-session' });
  const headers = { apikey: K, Authorization: 'Bearer ' + state.tok };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let r;
  try {
    r = await fetch(U + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) {
    throw Object.assign(new Error('network'), { code: 'network' });
  }

  if (r.status === 401 && retry && await refresh()) return api(path, opts, false);

  const text = await r.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch (e) { body = text; } }
  if (!r.ok) {
    throw Object.assign(new Error((body && (body.message || body.hint)) || ('http-' + r.status)),
      { status: r.status, body });
  }
  return body;
}

const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} });

/* ---------------------------------------------------------------- auth -- */

async function signInWithGoogle(credential) {
  const r = await fetch(U + '/auth/v1/token?grant_type=id_token', {
    method: 'POST',
    headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'google', id_token: credential })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return false;
  save(j.access_token, j.refresh_token, Date.now() + (Number(j.expires_in || 3600) * 1000));
  return true;
}

async function sendLink(email) {
  const r = await fetch(U + '/auth/v1/otp?redirect_to=' + encodeURIComponent(location.href.split('#')[0]), {
    method: 'POST',
    headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, create_user: false })
  });
  return r.ok;
}

let gisLoading = false;
function loadGis(cb) {
  if (window.google && google.accounts && google.accounts.id) return cb();
  if (gisLoading) return;
  gisLoading = true;
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true; s.defer = true;
  s.onload = cb;
  s.onerror = () => { gisLoading = false; };
  document.head.appendChild(s);
}

/* --------------------------------------------------------------- views -- */

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const dtf = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false
});
function when(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const p = {};
  dtf.formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day + ' · ' + p.hour + ':' + p.minute;
}

const ROLE = { owner: 'مالك', admin: 'أدمن', support: 'دعم', analyst: 'قراءة فقط' };
const STATUS = { invited: ['warn', 'مدعو'], active: ['ok', 'مفعّل'], suspended: ['bad', 'موقوف'] };

function pill(kind, label) {
  return '<span class="pill ' + kind + '">' + esc(label) + '</span>';
}

function gateView(message, tone) {
  root.innerHTML =
    '<div class="gate">' +
      '<div class="gate-card">' +
        '<div class="gate-mark"><img src="../assets/logo-256.png" alt="" />سهلها لي</div>' +
        '<h1>لوحة الإدارة</h1>' +
        '<p class="sub">دخول المالك. جوجل أو لينك على الإيميل، مفيش كلمة سر بتتكتب هنا.</p>' +
        '<div class="gsi-host" id="gsi"></div>' +
        '<p class="gsi-hint" id="gsi-hint">لو زرار جوجل مش ظاهر، استخدم اللينك تحت.</p>' +
        '<div class="or">أو</div>' +
        '<label for="em">إيميل المالك</label>' +
        '<input id="em" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" />' +
        '<button class="btn" id="go">ابعتلي لينك الدخول</button>' +
        '<p class="note ' + (tone || '') + '" id="note"' + (message ? '' : ' hidden') + '>' + esc(message || '') + '</p>' +
      '</div>' +
      '<p class="gate-foot">سهلها لي · لوحة الإدارة</p>' +
    '</div>';

  const input = document.getElementById('em');
  const btn = document.getElementById('go');
  const note = document.getElementById('note');

  async function send() {
    const email = (input.value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      note.hidden = false; note.className = 'note bad'; note.textContent = 'اكتب إيميل صح.';
      return;
    }
    btn.disabled = true; btn.textContent = 'بيبعت…';
    const ok = await sendLink(email).catch(() => false);
    btn.disabled = false; btn.textContent = 'ابعتلي لينك الدخول';
    note.hidden = false;
    if (ok) {
      note.className = 'note ok';
      note.textContent = 'بعتنا لينك على ' + email + '. افتحه من نفس المتصفح.';
    } else {
      note.className = 'note bad';
      note.textContent = 'اللينك مامشيش. جرّب تاني.';
    }
  }

  btn.addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });

  loadGis(() => {
    const host = document.getElementById('gsi');
    if (!host || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: async res => {
        const ok = res && res.credential && await signInWithGoogle(res.credential).catch(() => false);
        if (ok) { enter(); return; }
        note.hidden = false; note.className = 'note bad';
        note.textContent = 'الدخول بجوجل مامشيش. جرّب اللينك.';
      },
      ux_mode: 'popup', auto_select: false, prompt: 'select_account'
    });
    host.innerHTML = '';
    google.accounts.id.renderButton(host, {
      theme: 'outline', size: 'large', shape: 'pill',
      text: 'continue_with', locale: 'ar', width: 320
    });
    if (host.querySelector('iframe, div[role=button]')) {
      const hint = document.getElementById('gsi-hint');
      if (hint) hint.hidden = true;
    }
  });
}

function deniedView(reason) {
  const text = reason === 'not_admin'
    ? 'الحساب ده مش على قائمة الإدارة.'
    : 'مش عارف أتحقق من صلاحيتك دلوقتي.';
  root.innerHTML =
    '<div class="gate">' +
      '<div class="gate-card">' +
        '<div class="gate-mark"><img src="../assets/logo-256.png" alt="" />سهلها لي</div>' +
        '<h1>مش مسموح</h1>' +
        '<p class="sub">' + esc(text) + '</p>' +
        '<button class="btn ghost" id="out">تسجيل خروج</button>' +
      '</div>' +
    '</div>';
  document.getElementById('out').addEventListener('click', async () => {
    await fetch(U + '/auth/v1/logout', {
      method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + state.tok }
    }).catch(() => {});
    forget(); gateView();
  });
}

function panelView(data) {
  const me = state.me;
  const admins = data.admins || [];
  const audit = data.audit || [];

  const adminRows = admins.map(a => {
    const st = STATUS[a.status] || ['warn', a.status];
    return '<div class="row">' +
      '<div class="main">' +
        '<div class="t">' + esc(a.name || a.email) + '</div>' +
        '<div class="d mono">' + esc(a.email) + '</div>' +
      '</div>' +
      '<div class="v">' + pill(st[0], st[1]) + '</div>' +
    '</div>';
  }).join('');

  const auditRows = audit.length
    ? audit.map(e => {
        const st = e.outcome === 'ok' ? ['ok', 'تمام'] : (e.outcome === 'denied' ? ['bad', 'مرفوض'] : ['warn', 'خطأ']);
        const extra = e.summary && Object.keys(e.summary).length
          ? ' · <span class="mono">' + esc(JSON.stringify(e.summary)) + '</span>' : '';
        return '<div class="row">' +
          '<div class="main">' +
            '<div class="t">' + esc(e.action) + '</div>' +
            '<div class="d">' + esc(when(e.at)) + ' · ' + esc(e.actor || '—') + extra + '</div>' +
          '</div>' +
          '<div class="v">' + pill(st[0], st[1]) + '</div>' +
        '</div>';
      }).join('')
    : '<div class="empty">مفيش حركة مسجلة لسه. أي حاجة تتعمل من هنا هتتكتب في السجل ده.</div>';

  root.innerHTML =
    '<div class="shell">' +
      '<div class="top">' +
        '<div class="brand"><img src="../assets/logo-256.png" alt="" />لوحة الإدارة</div>' +
        '<div class="who">' +
          '<span class="name">' + esc(me.name || me.email) + '</span>' +
          '<span class="mail">' + esc(me.email) + '</span>' +
          pill('ok', ROLE[me.role] || me.role) +
          '<button class="btn ghost" id="out">خروج</button>' +
        '</div>' +
      '</div>' +

      '<div class="card flash">' +
        '<h2>الأساس شغال</h2>' +
        '<p class="cap">سكيما الإدارة، وقائمة المشرفين، وسجل النشاط. اللوحة دي بتفتح ليك لوحدك، وقراءة فقط على بيانات العملاء.</p>' +
        '<div class="list">' +
          '<div class="row"><div class="main"><div class="t">المشرفين</div>' +
            '<div class="d">' + admins.length + ' على القائمة</div></div>' +
            '<div class="v">' + pill('ok', 'مقفول عليك') + '</div></div>' +
          '<div class="row"><div class="main"><div class="t">سجل النشاط</div>' +
            '<div class="d">' + (data.audit_count || 0) + ' حركة مسجلة</div></div>' +
            '<div class="v">' + pill('ok', 'شغال') + '</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>المشرفين</h2>' +
        '<p class="cap">مفيش إضافة من الشاشة دي في المرحلة الحالية. أي حد جديد بيتضاف بأمر واحد على الداتابيز، وده مقصود.</p>' +
        '<div class="list">' + adminRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>سجل النشاط</h2>' +
        '<p class="cap">آخر 50 حركة. السجل ده بيتكتب من السيرفر، ومفيش شاشة بتقدر تعدّل فيه.</p>' +
        '<div class="list">' + auditRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>اللي جاي</h2>' +
        '<p class="cap">مفيش حاجة من دول مبنية لسه، ومفيش أرقام وهمية بتتنطق.</p>' +
        '<ul class="soon">' +
          '<li><span>النظرة العامة بأرقام حقيقية لكل المنتجات</span><span class="tag">المرحلة 3</span></li>' +
          '<li><span>المستخدمين، عرض موحد للهويات الخمسة</span><span class="tag">المرحلة 4</span></li>' +
          '<li><span>الخدمات والنطاقات والروابط</span><span class="tag">المرحلة 5</span></li>' +
          '<li><span>المالية والطلبات والاشتراكات</span><span class="tag">المرحلة 6</span></li>' +
          '<li><span>إدارة الموقع والتكاملات والصحة والأمان</span><span class="tag">المرحلة 7</span></li>' +
          '<li><span>البحث الموحد وسجل النشاط الكامل</span><span class="tag">المرحلة 8</span></li>' +
        '</ul>' +
      '</div>' +

      '<p class="foot">قراءة فقط على بيانات العملاء · كل إجراء على عميل أو طلب أو سعر بيفضل في لوحة المالك<br />' +
        'سهلها لي · ' + esc(when(new Date().toISOString())) + '</p>' +
    '</div>';

  document.getElementById('out').addEventListener('click', async () => {
    await fetch(U + '/auth/v1/logout', {
      method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + state.tok }
    }).catch(() => {});
    forget(); gateView();
  });
}

/* ---------------------------------------------------------------- boot -- */

async function enter() {
  if (!state.tok) { gateView(); return; }

  let user = null;
  try {
    user = await api('/auth/v1/user');
  } catch (e) {
    if (e.code === 'network') { gateView('النت قطع. جرّب تاني.', 'bad'); return; }
    forget(); gateView(); return;
  }
  if (!user || !user.id) { forget(); gateView(); return; }
  state.user = { id: user.id, email: user.email };

  let boot;
  try {
    boot = await rpc('admin_boot');
  } catch (e) {
    if (e.status === 401 || e.message === 'no-session') { forget(); gateView('الجلسة خلصت. سجّل دخول تاني.'); return; }
    deniedView('error');
    return;
  }

  if (!boot || !boot.ok) {
    deniedView(boot && boot.reason);
    return;
  }
  state.me = boot;

  let data;
  try {
    data = await rpc('admin_panel');
  } catch (e) {
    deniedView('error');
    return;
  }

  panelView(data || {});

  if (!state.logged) {
    state.logged = true;
    rpc('admin_log', { p_action: 'panel.open', p_summary: { panel: 'foundation' } }).catch(() => {});
  }
}

function start() {
  const fromHash = adoptHash();
  if (fromHash && fromHash.error) { gateView(fromHash.error, 'bad'); return; }

  const saved = load();
  if (saved) {
    state.tok = saved.tok; state.ref = saved.ref; state.exp = saved.exp || 0;
    enter();
    return;
  }
  gateView();
}

start();
