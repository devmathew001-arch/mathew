/* ==========================================================================
   sahlahaly — admin panel
   Sign in, prove you are the owner, then show what the database actually holds.
   Every number on this screen comes from a query. A table that is not there
   shows as not available, and a product this panel cannot reach shows as not
   connected. Nothing here is estimated, and nothing writes to customer data.
   ========================================================================== */

const U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
const GOOGLE_CLIENT_ID = '549502960824-gmcaqmqh65s0h1bp6p6bhm367jkvntc6.apps.googleusercontent.com';
const SKEY = 'sah.admin.session';
const TZ = 'Africa/Cairo';

const root = document.getElementById('app');
const state = { tok: null, ref: null, exp: 0, user: null, me: null, logged: false,
  route: 'home', panel: null, dash: null,
  users: null, usersAt: 0, usersQ: '', usersBusy: false, usersQueue: false };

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

/* -------------------------------------------------------------- format -- */

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const nf = new Intl.NumberFormat('en-US');
const money = n => (n == null ? '—' : nf.format(Number(n)) + ' ج.م');
const num = n => (n == null ? '—' : nf.format(Number(n)));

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
const PRODUCT = { invites: 'الدعوات', menu: 'المنيو', bookings: 'الحجوزات', teachers: 'مواقع المدرسين' };

function pill(kind, label) {
  return '<span class="pill ' + kind + '">' + esc(label) + '</span>';
}

/* ---------------------------------------------------------------- gate -- */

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
  document.getElementById('out').addEventListener('click', signOut);
}

async function signOut() {
  await fetch(U + '/auth/v1/logout', {
    method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + state.tok }
  }).catch(() => {});
  forget(); gateView();
}

/* ----------------------------------------------------------- dashboard -- */

function statTile(label, value, caption, tone) {
  return '<div class="tile' + (tone ? ' ' + tone : '') + '">' +
    '<div class="tile-l">' + esc(label) + '</div>' +
    '<div class="tile-n">' + esc(value) + '</div>' +
    '<div class="tile-c">' + esc(caption) + '</div>' +
  '</div>';
}

function bars(days) {
  const list = Array.isArray(days) ? days : [];
  if (!list.length) return '';
  const max = Math.max(1, ...list.map(d => Number(d.views || 0)));
  const cols = list.map(d => {
    const v = Number(d.views || 0);
    const h = v === 0 ? 2 : Math.max(6, Math.round((v / max) * 100));
    const day = String(d.day || '').slice(8, 10);
    return '<div class="col" title="' + esc(d.day + ': ' + v) + '">' +
      '<div class="colbar" style="height:' + h + '%"><i></i></div>' +
      '<div class="colday">' + esc(day) + '</div>' +
    '</div>';
  }).join('');
  return '<div class="bars">' + cols + '</div>';
}

function dashboardCards(dash) {
  if (!dash) {
    return '<div class="card">' +
      '<h2>الأرقام مش متاحة دلوقتي</h2>' +
      '<p class="cap">دالة الأرقام لسه ماتنشرتش على السيرفر. الصفحة دي هتشتغل لوحدها أول ما تتضاف، ومفيش أرقام وهمية في المكان ده.</p>' +
    '</div>';
  }

  const m = dash.money || {};
  const s = dash.subs || {};
  const o = dash.orders || {};
  const site = dash.site || {};
  const t = dash.teachers || {};

  const ordersRows = (o.last || []).length
    ? (o.last || []).map(r =>
        '<div class="row">' +
          '<div class="main">' +
            '<div class="t">' + esc(PRODUCT[r.system] || r.system) + ' · ' + esc(r.plan || '—') + '</div>' +
            '<div class="d">' + esc(when(r.at)) + ' · ' + esc(num(r.amount)) + ' ج.م</div>' +
          '</div>' +
          '<div class="v">' + orderPill(r.status) + '</div>' +
        '</div>').join('')
    : '<div class="empty">مفيش طلبات لسه.</div>';

  const bpList = Object.keys(s.by_product || {}).map(k => ({ k: k, n: Number(s.by_product[k] || 0) }))
    .sort((a, b) => b.n - a.n);
  const bp = bpList.map(x => esc(PRODUCT[x.k] || x.k) + ' ' + esc(num(x.n))).join(' · ');

  const subsRows = [
    ['نشط', s.active], ['تجربة', s.trialing],
    ['متأخر', s.past_due], ['موقوف', s.canceled]
  ].map(([label, n]) =>
    '<div class="row"><div class="main"><div class="t">' + esc(label) + '</div></div>' +
    '<div class="v mono">' + esc(num(n)) + '</div></div>').join('');

  const prodRows = (dash.products || []).map(p => {
    const live = p.status === 'live';
    return '<div class="row">' +
      '<div class="main">' +
        '<div class="t">' + esc(p.label) + '</div>' +
        '<div class="d">' + esc(p.note || '') + '</div>' +
      '</div>' +
      '<div class="v">' + (live ? pill('ok', 'بيانات حقيقية') : pill('warn', 'Not Connected')) + '</div>' +
    '</div>';
  }).join('');

  return '' +
    '<div class="statgrid">' +
      statTile('المحصّل', money(m.paid_total), num(m.paid_count) + ' دفعة مقبولة', 'hero') +
      statTile('مستني تأكيد', money(m.pending_total), num(m.pending_count) + ' دفعة محتاجة مراجعة') +
      statTile('الشهر ده', money(m.month_total), 'من أول الشهر لحد دلوقتي') +
      statTile('آخر 7 أيام', money(m.week_total), 'اللي دخل في أسبوع') +
    '</div>' +

    '<div class="split">' +
      '<div class="card">' +
        '<h2>الزيارات</h2>' +
        '<p class="cap">من جدول page_views، من غير كوكيز ولا طرف ثالث. آخر 14 يوم.</p>' +
        bars(dash.views_daily) +
        '<div class="mini">' +
          '<div><b>' + esc(num(site.views_today)) + '</b><span>النهارده</span></div>' +
          '<div><b>' + esc(num(site.views_7d)) + '</b><span>7 أيام</span></div>' +
          '<div><b>' + esc(num(site.views_30d)) + '</b><span>30 يوم</span></div>' +
          '<div><b>' + esc(num(site.visitors_7d)) + '</b><span>زائر مختلف</span></div>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>الطلبات</h2>' +
        '<p class="cap">' + esc(num(o.total)) + ' طلب، منهم ' + esc(num(o.awaiting_payment)) +
          ' مستني دفع بقيمة ' + esc(money(o.value_pending)) + '.</p>' +
        '<div class="list">' + ordersRows + '</div>' +
      '</div>' +
    '</div>' +

    '<div class="split">' +
      '<div class="card">' +
        '<h2>الاشتراكات</h2>' +
        '<p class="cap">' + esc(num(s.total)) + ' اشتراك في القاعدة. الحالة زي ما هي متسجلة.' +
          (bp ? ' التقسيم: ' + bp + '.' : '') + '</p>' +
        '<p class="cap">الصفوف دي مش اشتراكات مدفوعة. كل مدرس جديد، وكل منيو أو حجوزات بيتفتح، بيتولّد له صف تجريبي 7 أيام أوتوماتيك من قاعدة البيانات، ومحدش بيبقى مفعّل غير لما تقبل دفعه في الكونسول.</p>' +
        '<div class="list">' + subsRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>المدرسين</h2>' +
        '<p class="cap">أعداد من قاعدة المنصة، مفيش تقديرات.</p>' +
        '<div class="list">' +
          '<div class="row"><div class="main"><div class="t">المدرسين</div></div>' +
            '<div class="v mono">' + (t.count == null ? 'مش متاح' : esc(num(t.count))) + '</div></div>' +
          '<div class="row"><div class="main"><div class="t">الطلاب</div></div>' +
            '<div class="v mono">' + (t.students == null ? 'مش متاح' : esc(num(t.students))) + '</div></div>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<h2>المنتجات</h2>' +
      '<p class="cap">اللي في المشروع التاني بيظهر Not Connected، لأن اللوحة مفيهاش مفتاح ليه ومش هتاخد واحد في المتصفح.</p>' +
      '<div class="list">' + prodRows + '</div>' +
    '</div>';
}

function orderPill(status) {
  const map = {
    awaiting_payment: ['warn', 'مستني دفع'],
    paid: ['ok', 'مدفوع'],
    approved: ['ok', 'مقبول'],
    rejected: ['bad', 'مرفوض']
  };
  const m = map[status] || ['warn', status || '—'];
  return pill(m[0], m[1]);
}

/* --------------------------------------------------------------- panel -- */

function dashboardPage(data, dash) {
  const me = state.me;
  const admins = (data && data.admins) || [];
  const audit = (data && data.audit) || [];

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
    : '<div class="empty">مفيش حركة مسجلة لسه.</div>';

  return '<div class="page">' +
      dashboardCards(dash) +

      '<div class="card">' +
        '<h2>المشرفين</h2>' +
        '<p class="cap">' + admins.length + ' على القائمة. مفيش إضافة من الشاشة في المرحلة دي، وده مقصود.</p>' +
        '<div class="list">' + adminRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>سجل النشاط</h2>' +
        '<p class="cap">آخر 50 حركة. السجل بيتكتب من السيرفر، ومفيش شاشة بتقدر تعدّل فيه.</p>' +
        '<div class="list">' + auditRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>اللي جاي</h2>' +
        '<p class="cap">مفيش حاجة من دول مبنية لسه، ومفيش أرقام وهمية بتتنطق.</p>' +
        '<ul class="soon">' +
          '<li><span>الخدمات والنطاقات والروابط</span><span class="tag">المرحلة 5</span></li>' +
          '<li><span>المالية والطلبات والاشتراكات بإجراءات</span><span class="tag">المرحلة 6</span></li>' +
          '<li><span>إدارة الموقع والتكاملات والصحة والأمان</span><span class="tag">المرحلة 7</span></li>' +
          '<li><span>البحث الموحد وسجل النشاط الكامل</span><span class="tag">المرحلة 8</span></li>' +
        '</ul>' +
      '</div>' +

      '<p class="foot">قراءة فقط على بيانات العملاء · كل إجراء على عميل أو طلب أو سعر بيفضل في لوحة المالك<br />' +
        'آخر تحديث للأرقام: ' + esc(dash ? when(dash.generated_at) : '—') + '</p>' +
    '</div>';
}

/* ---------------------------------------------------------------- shell -- */

const NAV = [
  { id: 'home',  label: 'النظرة العامة' },
  { id: 'users', label: 'المستخدمين' }
];

function shell(panel, dash) {
  state.panel = panel;
  state.dash = dash;
  const me = state.me;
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
      '<nav class="navtabs">' +
        NAV.map(n => '<button class="navtab' + (state.route === n.id ? ' on' : '') +
          '" data-route="' + n.id + '">' + esc(n.label) + '</button>').join('') +
      '</nav>' +
      '<div id="pane"></div>' +
    '</div>';
  document.getElementById('out').addEventListener('click', signOut);
  root.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () => go(b.dataset.route)));
  renderPane();
}

function go(route) {
  if (state.route === route) return;
  state.route = route;
  root.querySelectorAll('[data-route]').forEach(b => b.classList.toggle('on', b.dataset.route === route));
  renderPane();
}

function renderPane() {
  const pane = document.getElementById('pane');
  if (!pane) return;
  if (state.route === 'users') { pane.innerHTML = usersPage(); usersWire(); }
  else pane.innerHTML = dashboardPage(state.panel || {}, state.dash);
}

/* ----------------------------------------------------------------- users -- */

const SYSNAME = { owner: 'مالك', teacher: 'مدرس', student: 'طالب', invites: 'دعوات' };

function sysLabel(list) {
  return (list || []).map(s => SYSNAME[s] || s).join(' · ');
}

function usersPage() {
  return '<div class="card">' +
      '<h2>المستخدمين</h2>' +
      '<p class="cap">كل حساب في الأنظمة اللي اللوحة بتشوفها، ومتجمّع تحت الشخص اللي وراه. قراءة فقط: مفيش تعديل ولا حذف من هنا، ومفيش صف بيتولّد من نفسه.</p>' +
      '<div class="searchbar">' +
        '<input id="uq" type="search" placeholder="دوّر باسم، رقم موبايل، أو إيميل" value="' + esc(state.usersQ) + '" autocomplete="off" spellcheck="false" />' +
      '</div>' +
    '</div>' +
    '<div id="ucounts"></div>' +
    '<div id="plist"></div>';
}

function usersWire() {
  const inp = document.getElementById('uq');
  if (inp) {
    let t = null;
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      clearTimeout(t);
      t = setTimeout(() => {
        if (v === state.usersQ) return;
        state.usersQ = v;
        loadUsers(true);
      }, 350);
    });
  }
  const pl = document.getElementById('plist');
  if (pl && !pl.dataset.wired) {
    pl.dataset.wired = '1';
    pl.addEventListener('click', e => {
      const b = e.target.closest('[data-more]');
      if (b) loadUsers(false);
    });
  }
  const stale = state.usersAt && (Date.now() - state.usersAt > 60000);
  if ((!state.users || stale) && !state.usersBusy) loadUsers(true);
  else renderUsers();
}

async function loadUsers(reset) {
  if (state.usersBusy) { state.usersQueue = true; return; }
  state.usersBusy = true;
  const off = reset ? 0 : ((state.users && state.users.people) ? state.users.people.length : 0);
  try {
    const d = await rpc('admin_users', { p_q: state.usersQ || null, p_limit: 50, p_offset: off });
    if (d && d.ok === false) state.users = { error: d.error || 'error' };
    else if (d) {
      state.users = (reset || !state.users || !state.users.people)
        ? d
        : Object.assign({}, d, { people: state.users.people.concat(d.people || []) });
    }
  } catch (e) {
    state.users = { error: (e && e.message) || 'network' };
  }
  state.usersBusy = false;
  if (state.users && !state.users.error) state.usersAt = Date.now();
  renderUsers();
  if (state.usersQueue) { state.usersQueue = false; loadUsers(true); }
}

function renderUsers() {
  const c = document.getElementById('ucounts');
  const l = document.getElementById('plist');
  if (!c || !l) return;
  const d = state.users;

  if (!d) {
    c.innerHTML = '';
    l.innerHTML = '<div class="card"><div class="empty">بنجيب الحسابات…</div></div>';
    return;
  }
  if (d.error) {
    c.innerHTML = '';
    l.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا الحسابات دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    return;
  }

  const k = d.counts || {};
  c.innerHTML = '<div class="statgrid six">' +
    statTile('أشخاص', num(d.total_people), 'بعد ما اتجمّعوا', '') +
    statTile('حسابات', num(d.total_identities), 'كل دخول لوحده', '') +
    statTile('مدرسين', num(k.teachers), 'لهم صفحة على المنصة', '') +
    statTile('طلبة', num(k.students), 'دخول بالرقم وكلمة سر', '') +
    statTile('دعوات', num(k.invites), 'حساب دعوات', '') +
    statTile('من غير ملف', num(k.unlinked), 'داخل ومفيش له صف', 'warn') +
  '</div>';

  const people = d.people || [];
  const rows = people.map(p => {
    const accts = p.accounts_json || [];
    const name = (accts.map(a => a.name).filter(Boolean)[0]) || p.pkey;
    const chips = [];
    if (p.any_owner) chips.push(pill('accent', 'مالك'));
    if (p.any_teacher) chips.push(pill('ok', 'مدرس'));
    if (p.any_student) chips.push(pill('warn', 'طالب'));
    if (p.any_invites) chips.push(pill('ghost', 'دعوات'));
    if (accts.some(a => a.provider === 'google')) chips.push(pill('ghost', 'جوجل'));

    const bits = [];
    if (p.pkey && p.pkey !== name) bits.push('<span class="mono">' + esc(p.pkey) + '</span>');
    bits.push(p.last_seen ? 'آخر دخول ' + esc(when(p.last_seen)) : 'لسه ما دخلش');
    if (p.accounts > 1) bits.push('<b class="multi">' + p.accounts + ' حسابات</b>');

    const inner = p.accounts > 1
      ? '<div class="accts">' + accts.map(a =>
          '<div class="acct">' +
            '<span class="mono">' + esc(a.email || a.phone || '—') + '</span>' +
            '<span class="tiny">' + esc(sysLabel(a.systems) || '—') +
              (a.confirmed ? '' : ' · مش متأكد') + '</span>' +
          '</div>').join('') + '</div>'
      : '';

    return '<div class="person">' +
      '<div class="prow">' +
        '<div class="pname">' + esc(name) + '</div>' +
        '<div class="chips">' + chips.join('') + '</div>' +
      '</div>' +
      '<div class="pmeta">' + bits.join(' · ') + '</div>' +
      inner +
    '</div>';
  }).join('');

  const nc = (d.not_connected || []).map(x =>
    '<div class="row"><div class="main"><div class="t">' + esc(x.label) + '</div>' +
    '<div class="d">' + esc(x.reason) + '</div></div>' +
    '<div class="v">' + pill('warn', 'Not Connected') + '</div></div>').join('');

  l.innerHTML =
    '<div class="card">' +
      '<h2>الأشخاص</h2>' +
      '<p class="cap">' + num(d.total_people) + ' شخص' +
        (d.query ? ' على «' + esc(d.query) + '»' : '') + '. ' +
        (d.multi ? num(d.multi) + ' منهم لهم أكتر من حساب.' : 'محدش فيهم له أكتر من حساب.') +
      '</p>' +
      '<div class="list people">' +
        (rows || '<div class="empty">مفيش حد على الكلمة دي.</div>') +
      '</div>' +
      (people.length < d.total_people
        ? '<button class="btn ghost more" data-more>هات كمان</button>' : '') +
    '</div>' +
    '<div class="card">' +
      '<h2>الأنظمة اللي مش متوصلة</h2>' +
      '<p class="cap">حساباتها موجودة، بس مش في القاعدة اللي اللوحة بتقرا منها.</p>' +
      '<div class="list">' + (nc || '<div class="empty">كل الأنظمة متوصلة.</div>') + '</div>' +
    '</div>' +
    '<p class="foot">من auth.users وملفات المدرسين والطلبة · اتقرأ ' + esc(when(d.generated_at)) + '</p>';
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

  if (!boot || !boot.ok) { deniedView(boot && boot.reason); return; }
  state.me = boot;

  let panel = null, dash = null;
  try { panel = await rpc('admin_panel'); } catch (e) { deniedView('error'); return; }
  try { dash = await rpc('admin_dashboard'); } catch (e) { dash = null; }

  shell(panel || {}, dash);

  if (!state.logged) {
    state.logged = true;
    rpc('admin_log', { p_action: 'panel.open', p_summary: { panel: 'dashboard' } }).catch(() => {});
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
