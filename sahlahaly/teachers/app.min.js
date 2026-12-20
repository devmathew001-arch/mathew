/* ==========================================================================
   سهلها لي · نظام المدرسين — app.js
   Stage 1: everything runs in the browser and is saved on this device.
   No server, no network calls, no fake data behind a button.
   ========================================================================== */
'use strict';

var DBKEY = 'sahlahaly.teachers.db.v1';
var SKEY  = 'sahlahaly.teachers.sess.v1';
var AR    = 'ar-EG-u-nu-latn';

/* ---------- helpers ---------- */

function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(v) {
  return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function uid(p) {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return p + Math.random().toString(36).slice(2, 9);
}
function nowISO() { return new Date().toISOString(); }
function pad(n) { return n < 10 ? '0' + n : '' + n; }

/* one parser for every timestamp: a value without a timezone designator is
   UTC from the database, never local, so nothing is shown two hours off */
function parseTS(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  var s2 = String(v == null ? '' : v).trim();
  if (!s2) return new Date(NaN);
  if (/[zZ]$/.test(s2) || /[+-]\d{2}:?\d{2}$/.test(s2)) return new Date(s2);
  return new Date(s2.replace(' ', 'T') + 'Z');
}
function fmtDT(iso) {
  if (!iso) return '—';
  var d = parseTS(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleString(AR, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function fmtDate(iso) {
  if (!iso) return '—';
  var d = parseTS(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString(AR, { weekday: 'long', day: 'numeric', month: 'long' });
}
function fmtShort(iso) {
  if (!iso) return '—';
  var d = parseTS(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString(AR, { day: 'numeric', month: 'short' });
}
function fmtTime(iso) {
  if (!iso) return '—';
  var d = parseTS(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleTimeString(AR, { hour: 'numeric', minute: '2-digit' });
}
function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

function when(iso) {
  if (!iso) return '—';
  var d = parseTS(iso); if (isNaN(d)) return '—';
  var today = dayKey(), that = dayKey(d);
  var y = new Date(); y.setDate(y.getDate() - 1);
  if (that === today) return 'النهاردة ' + fmtTime(iso);
  if (that === dayKey(y)) return 'امبارح ' + fmtTime(iso);
  var t = new Date(); t.setDate(t.getDate() + 1);
  if (that === dayKey(t)) return 'بكرة ' + fmtTime(iso);
  return fmtDT(iso);
}
function until(iso) {
  if (!iso) return '';
  var ms = parseTS(iso).getTime() - Date.now();
  if (isNaN(ms)) return '';
  var abs = Math.abs(ms), h = Math.round(abs / 36e5);
  /* the app counts and dates in latin digits everywhere: the countdown follows
     the same system so one card never mixes two */
  var body = h < 1 ? Math.max(1, Math.round(abs / 6e4)) + ' دقيقة'
           : h < 48 ? h + ' ساعة'
           : Math.round(h / 24) + ' يوم';
  return ms >= 0 ? 'باقي ' + body : 'فاته ' + body;
}
function fmtSize(n) {
  n = n || 0;
  if (n < 1024) return n + ' بايت';
  if (n < 1048576) return Math.round(n / 1024) + ' ك.ب';
  return (n / 1048576).toFixed(1) + ' م.ب';
}
function dtLocal(iso) {
  if (!iso) return '';
  var d = parseTS(iso); if (isNaN(d)) return '';
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function fromDTLocal(v) { return v ? parseTS(v).toISOString() : ''; }
function byDate(a, b) { return parseTS(a) - parseTS(b); }

/* ---------- storage ---------- */

var db = null;
var sess = null;
var ui = { tab: 'overview', compose: null, editId: null, err: {}, flash: '', step: 1, draft: null };

function blankDB() {
  return { v: 1, seeded: false, teachers: [], groups: [], students: [], lessons: [], files: {},
           exams: [], homeworks: [], subs: [], attendance: [], announcements: [], messages: [], fired: {},
           requests: [], watch: {}, payReqs: [], planReqs: [], comments: [], handouts: [] };
}
function loadDB() {
  try { db = JSON.parse(localStorage.getItem(DBKEY) || 'null'); } catch (e) { db = null; }
  if (!db || !db.v) { db = blankDB(); db.seeded = true; migrateDB(); saveDB(); }
  else migrateDB();
}
function migrateDB() {
  var changed = false;
  (function () {
    db.students.forEach(function (st) {
      if ((!st.grade || !st.grade) && st.groupIds && st.groupIds.length) {
        var tt = getTeacher(st.teacherId);
        st.grade = stageList(tt)[0] || '';
        changed = true;
      }
    });
    function fixStage(item) {
      if (!item.groupId) return;
      var tt = getTeacher(item.teacherId);
      if (stageList(tt).indexOf(item.groupId) > -1) return;
      item.groupId = stageList(tt)[0] || '';
      changed = true;
    }
    db.lessons.forEach(fixStage); db.exams.forEach(fixStage); db.homeworks.forEach(fixStage);
    db.handouts.forEach(fixStage); db.announcements.forEach(fixStage);
  })();
  db.groups.forEach(function (g) {
    if (!g.days) { g.days = []; g.time = ''; g.duration = 90; g.place = ''; changed = true; }
  });
  db.students.forEach(function (s) {
    if (s.guardian === undefined) { s.guardian = ''; s.guardianPhone = ''; changed = true; }
  });
  db.teachers.forEach(function (t) {
    if (t.years === undefined) { t.years = ''; changed = true; }
  });
  if (!db.requests) { db.requests = []; changed = true; }
  if (!db.watch) { db.watch = {}; changed = true; }
  if (!db.payReqs) { db.payReqs = []; changed = true; }
  if (!db.planReqs) { db.planReqs = []; changed = true; }
  db.teachers.forEach(function (t) {
    if (!t.plan) { t.plan = { key: 'p30', active: false, period: 'monthly', founding30: false, expiresAt: '' }; changed = true; }
  });
  if (!db.handouts) { db.handouts = []; changed = true; }
  if (!db.comments) { db.comments = []; changed = true; }
  db.teachers.forEach(function (t) {
    if (!t.stages) { t.stages = t.stage ? [t.stage] : []; changed = true; }
    if (!t.pay) { t.pay = { model: 'perLesson', perLesson: 0, monthly: 0, term: { from: '', to: '', price: 0 } }; changed = true; }
    if (!t.collect) { t.collect = { bank: { v: '', holder: '', bank_name: '' }, instapay: { v: '', holder: '' }, wallet: { v: '', holder: '' }, fawry: { code: '', holder: '' } }; changed = true; }
  });
  db.groups.forEach(function (g) {
    if (g.from === undefined) { g.from = g.time || ''; g.to = ''; g.capacity = 0; g.mapUrl = ''; changed = true; }
  });
  db.lessons.forEach(function (l) {
    if (l.trial === undefined) { l.trial = false; changed = true; }
    if (l.mapUrl === undefined) { l.mapUrl = ''; changed = true; }
  });
  (function () {
    var demoR = null;
    db.teachers.forEach(function (t) { if (t.demo) demoR = t; });
    if (demoR) {
      var demoRatings = { cm1: 5, cm2: 4, cm3: 5 };
      (db.comments || []).forEach(function (c) {
        if (demoRatings[c.id] && !c.rating) { c.rating = demoRatings[c.id]; changed = true; }
      });
    }
  })();
  (function () {
    var demo = null;
    db.teachers.forEach(function (t) { if (t.demo) demo = t; });
    if (!demo) return;
    var stages = stageList(demo);
    if (!stages.length) return;
    var mine = (db.groups || []).filter(function (g) { return g.teacherId === demo.id; });
    var times = [['18:00', '20:00', ['السبت', 'الثلاثاء']], ['16:00', '17:30', ['الأحد', 'الأربعاء']]];
    stages.forEach(function (name, i) {
      var has = false;
      mine.forEach(function (g) { if (g.name === name) has = true; });
      if (has) return;
      var tt = times[i % times.length];
      if (!db.groups) db.groups = [];
      db.groups.push({ id: 'g-demo-' + (i + 1), teacherId: demo.id, name: name, days: tt[2], from: tt[0], to: tt[1], duration: 90, place: 'مركز النور', capacity: 30, mapUrl: '', createdAt: demo.createdAt || nowISO() });
      changed = true;
    });
  })();
  if (changed) saveDB();
}

function saveDB() {
  try {
    localStorage.setItem(DBKEY, JSON.stringify(db));
    if (typeof sbPush === 'function' && sess && sess.tok) {
      if (sess.role === 'teacher') sbPush();
      else if (sess.role === 'student' && typeof sbPushStudent === 'function') sbPushStudent(getStudent(sess.id));
    }
    return true;
  } catch (e) {
    toast('مساحة التخزين على الجهاز امتلت. امسح ملف كبير من الإعدادات وجرب تاني.');
    return false;
  }
}
function dbSize() { try { return JSON.stringify(db).length; } catch (e) { return 0; } }

/* ---------- cloud (Supabase) ---------- */
var SB = { url: 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co', key: 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB', tok: null, ref: null, uid: null };
function sbEmail(role, phone) { return (role === 't' ? 't.' : 's.') + String(phone || '').replace(/\D/g, '') + '@example.com'; }
function sbHdr(extra) {
  var h = { apikey: SB.key, 'Content-Type': 'application/json' };
  if (SB.tok) h.Authorization = 'Bearer ' + SB.tok;
  if (extra) for (var k in extra) h[k] = extra[k];
  return h;
}
/* ---------- sign in: Google only, with an email code behind a flag ---------- */

var GOOGLE_CLIENT_ID = '549502960824-gmcaqmqh65s0h1bp6p6bhm367jkvntc6.apps.googleusercontent.com';
var EMAIL_CODE_READY = true;   /* any normal email works: Google, or a link/code to that inbox */
var gisLoading = false;
var PENDKEY = 'sahlahaly.pending.v1';

function loadGis(cb) {
  if (window.google && google.accounts && google.accounts.id) { cb(); return; }
  if (gisLoading) return;
  gisLoading = true;
  var s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true; s.defer = true;
  s.onload = cb;
  document.head.appendChild(s);
}

/* a sign-in link that lands back on the app carries the session in the hash */
function adoptHashSession() {
  var h = location.hash || '';
  if (h.indexOf('access_token=') < 0) return false;
  var q = {};
  h.replace(/^#/, '').split('&').forEach(function (kv) {
    var p = kv.split('=');
    if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
  });
  if (!q.access_token) return false;
  keepSession({ access_token: q.access_token, refresh_token: q.refresh_token || '', user: { id: q.user_id || '', email: '', user_metadata: {} } });
  history.replaceState(null, '', location.pathname + '#/');
  return true;
}

function keepSession(j) {
  if (!j || !j.access_token) return false;
  SB.tok = j.access_token;
  SB.ref = j.refresh_token || SB.ref;
  SB.uid = (j.user && j.user.id) || SB.uid;
  var u = (j.user && j.user.user_metadata) || {};
  SB.email = (j.user && j.user.email) || u.email || '';
  SB.gname = u.full_name || u.name || '';
  return true;
}

function sbSignInGoogle(credential) {
  return fetch(SB.url + '/auth/v1/token?grant_type=id_token', { method: 'POST', headers: sbHdr(),
    body: JSON.stringify({ provider: 'google', id_token: credential }) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
    .catch(function () { return { ok: false, body: {} }; });
}

function sbSendCode(email) {
  return fetch(SB.url + '/auth/v1/otp', { method: 'POST', headers: sbHdr(),
    body: JSON.stringify({ email: email, create_user: true }) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
    .catch(function () { return { ok: false, body: {} }; });
}

function sbChangeEmail(newEmail) {
  return fetch(SB.url + '/auth/v1/user', { method: 'PUT', headers: sbHdr(), body: JSON.stringify({ email: newEmail }) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); })
    .catch(function () { return { ok: false, status: 0, body: {} }; });
}

function sbCheckCode(email, token) {
  return fetch(SB.url + '/auth/v1/verify', { method: 'POST', headers: sbHdr(),
    body: JSON.stringify({ type: 'email', email: email, token: token }) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
    .catch(function () { return { ok: false, body: {} }; });
}

/* ---------- staff: a manager, an assistant or an accountant the teacher added ---------- */
var STAFF_PERM = {
  overview: null, help: null,
  students: 'students', reviews: 'students', requests: 'students', classrooms: 'students', attendance: 'students',
  lessons: 'exams', live: 'exams', handouts: 'exams', exams: 'exams', homework: 'exams', grades: 'exams',
  pay: 'payments', subs: 'payments',
  chat: 'messages', announcements: 'messages',
  reports: 'reports'
};
function staffRoleLabel(r) {
  return r === 'manager' ? 'مدير' : (r === 'accountant' ? 'محاسب' : 'مساعد');
}
function staffAllowed(k) {
  if (!sess || sess.role !== 'staff') return true;
  if (!Object.prototype.hasOwnProperty.call(STAFF_PERM, k)) return false;
  var need = STAFF_PERM[k];
  return !need || !!(sess.perms && sess.perms[need]);
}
function staffHome() {
  var order = ['overview', 'students', 'exams', 'grades', 'pay', 'reports', 'announcements', 'help'];
  for (var i = 0; i < order.length; i += 1) if (staffAllowed(order[i])) return order[i];
  return 'overview';
}
/* the row the teacher created for this email, read with this account's own token */
function sbHydrateStaff() {
  var mail = String(SB.email || '').toLowerCase();
  if (!mail) return Promise.resolve(null);
  return sbRest('staff_members?select=*&email=ilike.' + encodeURIComponent(mail)).then(function (r) {
    var row = (r.body && r.body[0]) || null;
    return row || null;
  }).catch(function () { return null; });
}
function loginStaff(row) {
  sess = { role: 'staff', id: row.teacher_id, staffId: row.id, staffName: row.name || '',
    staffRole: row.role || 'assistant', perms: row.perms || {}, staffStatus: row.status || 'active' };
  ui.expired = false;
  if (SB.tok) { SB.tok = SB.tok; sess.tok = SB.tok; sess.uid = SB.uid || null; }
  if (SB.ref) sess.ref = SB.ref;
  localStorage.setItem(SKEY, JSON.stringify(sess));
  sbHydrateTeacher(row.teacher_id).then(function (t) {
    if (!t) { render(); return; }
    sbPullModules(t).then(function () { saveLocalOnly(); render(); });
  });
  go('#/teacher/' + staffHome());
}

/* after any way in: land the teacher on the dashboard, or a staff account on
   his workspace, or send a brand-new account to the onboarding page */
function signedIn() {
  return sbHydrateTeacher().then(function (t) {
    if (t) {
      login('teacher', t.id, SB.tok, SB.uid, SB.ref);
      go('#/teacher/overview');
      return;
    }
    return sbHydrateStaff().then(function (row) {
      if (row && row.status !== 'active') {
        ui.err.login = 'الحساب ده موقوف. كلّم المدرس اللي ضافك.';
        render();
        return;
      }
      if (row) { loginStaff(row); return; }
      try { localStorage.setItem(PENDKEY, JSON.stringify({ tok: SB.tok, ref: SB.ref, uid: SB.uid,
        email: SB.email || '', name: SB.gname || '' })); } catch (e) {}
      location.href = '/teacher-join#signin';
    });
  });
}

function onGoogleCredential(res) {
  if (!res || !res.credential) {
    ui.err.login = 'جوجل ما رجّعش بيانات. جرّب تاني.';
    render(); return;
  }
  sbSignInGoogle(res.credential).then(function (r) {
    if (!r.ok || !keepSession(r.body)) {
      ui.err.login = 'الدخول بجوجل ما نجحش. جرّب تاني، ولو حصل تاني كلّمنا على واتساب.';
      render(); return;
    }
    signedIn();
  });
}

function mountGoogleButton() {
  if (!GOOGLE_CLIENT_ID) return;
  loadGis(function () {
    var host = document.getElementById('gsi-btn');
    if (!host || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential, ux_mode: 'popup', auto_select: false, prompt: 'select_account' });
    host.innerHTML = '';
    google.accounts.id.renderButton(host, { theme: 'outline', size: 'large', shape: 'pill',
      text: 'continue_with', locale: 'ar', width: 320 });
    var hint = document.getElementById('gsi-hint');
    if (hint && host.querySelector('iframe, div[role=button]')) hint.hidden = true;
  });
}

/* ---------- passkeys: Face ID or fingerprint on the way back in ---------- */

var PK_FLAG = 'sahlahaly.passkey.';
var sbJsPromise = null;

function loadSupabaseJs() {
  if (sbJsPromise) return sbJsPromise;
  sbJsPromise = import('https://esm.sh/@supabase/supabase-js@2').then(function (m) {
    return m.createClient(SB.url, SB.key, {
      auth: { experimental: { passkey: true }, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  });
  return sbJsPromise;
}

function passkeyReady() {
  if (!(window.PublicKeyCredential && navigator.credentials)) return Promise.resolve(false);
  if (!PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
}

function passkeyEnrolled(uid) { try { return localStorage.getItem(PK_FLAG + (uid || 'me')) === '1'; } catch (e) { return false; } }
function passkeyOnThisDevice() { try { return localStorage.getItem('sahlahaly.passkey.any') === '1'; } catch (e) { return false; } }
function markPasskey(uid) {
  try { localStorage.setItem(PK_FLAG + (uid || 'me'), '1'); localStorage.setItem('sahlahaly.passkey.any', '1'); } catch (e) {}
}

function adoptSession(sess) {
  if (!sess || !sess.access_token) return false;
  return keepSession({ access_token: sess.access_token, refresh_token: sess.refresh_token, user: sess.user });
}

function passkeySignIn() {
  loadSupabaseJs().then(function (c) {
    return c.auth.signInWithPasskey().then(function (r) {
      if (r.error || !r.data || !r.data.session) {
        ui.err.login = 'الدخول بالبصمة ما نجحش على الجهاز ده. ادخل بجوجل، وبعدها فعّل البصمة تاني.';
        render(); return;
      }
      adoptSession(r.data.session);
      signedIn();
    });
  }).catch(function () {
    ui.err.login = 'الدخول بالبصمة مش متاح دلوقتي. ادخل بجوجل.';
    render();
  });
}

function passkeyRegister() {
  loadSupabaseJs().then(function (c) {
    /* the ceremony needs the signed-in session in this client */
    return c.auth.setSession({ access_token: SB.tok, refresh_token: SB.ref || '' }).then(function () {
      return c.auth.registerPasskey();
    }).then(function (r) {
      if (r.error) { toast('مقدرناش نفعّل البصمة. جرّب تاني من إعدادات الجهاز.'); return; }
      markPasskey(SB.uid);
      toast('تم. المرة الجاية تقدر تدخل ببصمة أو وش من غير جوجل.');
      render();
    });
  }).catch(function () { toast('الجهاز ده مش بيدعم البصمة.'); });
}

/* one-time nudge to make the way back in a fingerprint instead of a Google redirect */
function passkeyCard() {
  if (!sess || sess.role !== 'teacher' || passkeyEnrolled(SB.uid)) return '';
  if (ui.passkeyAsked === false) return '';
  return '<section class="t-card" id="passkey-card" style="display:none">' +
    '<div class="card-head"><h3>خلي الدخول أسرع</h3></div>' +
    '<p class="muted-line">تقدر تدخل بعد كده ببصمة أو وش من الجهاز ده، من غير ما تفتح جوجل.</p>' +
    '<div class="form-actions"><button type="button" class="btn btn-solid btn-sm" data-act="passkey-add">فعّل البصمة أو الوجه</button>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="passkey-later">مش دلوقتي</button></div>' +
  '</section>';
}

function maybeShowPasskey() {
  var btn = document.getElementById('passkey-btn');
  if (!btn || !passkeyOnThisDevice()) return;
  passkeyReady().then(function (ok) { if (ok) btn.hidden = false; });
}

function sbAuth(path, body) {
  return fetch(SB.url + '/auth/v1/' + path, { method: 'POST', headers: sbHdr(), body: JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
      if (j && j.access_token) {
        SB.tok = j.access_token;
        SB.ref = j.refresh_token || SB.ref;
        SB.uid = (j.user && j.user.id) || SB.uid;
      }
      return { ok: r.ok, status: r.status, body: j };
    }); })
    .catch(function () { return { ok: false, status: 0, body: {} }; });
}
/* The login token lives an hour. Without this, every save after that fails
   silently and a teacher's work never reaches the server. */
function sbRefresh() {
  if (!SB.ref) return Promise.resolve(false);
  return fetch(SB.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST',
    headers: { apikey: SB.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: SB.ref }) })
    .then(function (r) { return r.json().catch(function () { return null; }); })
    .then(function (j) {
      if (!j || !j.access_token) return false;
      SB.tok = j.access_token; SB.ref = j.refresh_token || SB.ref;
      SB.uid = (j.user && j.user.id) || SB.uid;
      if (sess) {
        sess.tok = SB.tok; sess.ref = SB.ref; sess.uid = SB.uid;
        try { localStorage.setItem(SKEY, JSON.stringify(sess)); } catch (e) {}
      }
      return true;
    })
    .catch(function () { return false; });
}
function sbExpired(r) {
  var b = r && r.body;
  return r && r.status === 401 && !!b && (b.code === 'PGRST303' || /jwt/i.test(String(b.message || '')));
}
function sbSessionGone() {
  SB.tok = null; SB.ref = null; SB.uid = null;
  if (!sess) return;
  sess = null;
  try { localStorage.removeItem(SKEY); } catch (e) {}
  ui.expired = true;
  try { if (location.hash.indexOf('#/teacher/') === 0 && location.hash.indexOf('login') < 0) { location.hash = '#/teacher/login'; } render(); } catch (e) {}
}
function sbOnce(path, method, body, extra) {
  var o = { method: method || 'GET', headers: sbHdr(extra) };
  if (body) o.body = JSON.stringify(body);
  return fetch(SB.url + '/rest/v1/' + path, o)
    .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); })
    .catch(function () { return { ok: false, status: 0, body: null }; });
}
/* a table that is not readable yet must never blank the dashboard */
function arr(v) { return Array.isArray(v) ? v : []; }
/* real ids for rows that live in the database; the prefixed local ids stay for
   the demo data that never leaves the device */
function isUuid(v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || '')); }
function uuidv4() {
  try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  var b = new Uint8Array(16);
  try { crypto.getRandomValues(b); } catch (e) { for (var k = 0; k < 16; k++) b[k] = Math.floor(Math.random() * 256); }
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  var h = []; for (var i = 0; i < 16; i++) h.push((b[i] + 256).toString(16).slice(1));
  return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10, 16).join('');
}
function sbRest(path, method, body, extra) {
  return sbOnce(path, method, body, extra).then(function (r) {
    if (!sbExpired(r)) return r;
    return sbRefresh().then(function (ok) {
      if (ok) {
        return sbOnce(path, method, body, extra).then(function (r2) {
          if (sbExpired(r2)) sbSessionGone();
          return r2;
        });
      }
      /* no usable session left: retry as a visitor, so a public teacher page
         still opens on a phone whose old login has gone stale */
      sbSessionGone();
      return sbOnce(path, method, body, extra);
    });
  });
}
window.waShare = function (text, url) {
  url = url || location.href;
  var full = text ? (text + '\n' + url) : url;
  try { if (navigator.share) { navigator.share({ title: document.title, text: text || '', url: url })['catch'](function () {}); return false; } } catch (e) {}
  window.open('https://wa.me/?text=' + encodeURIComponent(full), 'wa', 'width=640,height=680,noopener');
  return false;
};
/* The subscription state comes from the database, not from the row this device
   holds: rpc teacher_entitlement reads the subscriptions table the owner
   console writes, so a teacher cannot set or extend his own access. */
var ENT = null;
function sbEntitlement() {
  if (!SB.tok) return Promise.resolve(null);
  return sbRest('rpc/teacher_entitlement', 'POST', {}).then(function (r) {
    if (r.ok && r.body && r.body.status) ENT = r.body;
    return ENT;
  }).catch(function () { return ENT; });
}

function sbPlan(v) { var n = String(v || '').replace(/[^0-9]/g, ''); return ['149', '249', '449', '699'].indexOf(n) > -1 ? n : '149'; }
function saveLocalOnly() { try { localStorage.setItem(DBKEY, JSON.stringify(db)); } catch (e) {} }

/* a failed write must not look saved: mark it on the teacher and tell him once */
function markPushError(what) {
  var t = (sess && sess.role === 'teacher') ? getTeacher(sess.id) : null;
  if (!t) return;
  t.serverWarn = true;
  db.pushFailed = what || 'sync';
  saveLocalOnly();
  ui.pushToastShown = true;
  toast('فيه تغييرات مش اتحفظت على السيرفر. البيانات على الجهاز ده بس لحد ما تتحل.');
  try { render(); } catch (e) {}
}

/* deleting on one device has to delete on the server too */
function sbRemove(table, id) {
  if (!(sess && sess.tok && SB.tok)) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(id || ''))) return;
  sbRest(table + '?id=eq.' + encodeURIComponent(id), 'DELETE', null, { Prefer: 'return=minimal' })
    .then(function (r) { if (!(r && r.ok)) markPushError(table); })
    .catch(function () { markPushError(table); });
}

function sbPublicTeacher(slug) {
  return sbRest('public_teachers?select=*&slug=eq.' + encodeURIComponent(slug)).then(function (r) {
    var row = (r.body && r.body[0]) || null;
    if (!row) return null;
    return Promise.all([
      sbRest('public_stages?select=*&teacher_id=eq.' + row.id + '&order=sort_order'),
      sbRest('public_teacher_contact?select=contact_phone&id=eq.' + row.id),
      /* the public-safe extras the onboarding writes: colours, socials, payments,
         address, hours, description, subjects, grades */
      sbRest('public_teacher_page?select=pub&id=eq.' + row.id).catch(function () { return { body: [] }; }),
      sbRest('public_lesson_showcase?select=id,title,kind,stage_name,starts_at,price,capacity,taken&teacher_id=eq.' + row.id + '&order=starts_at.desc&limit=6').catch(function () { return { body: [] }; }),
      sbRest('public_top_students?select=stage_name,pct,n&teacher_id=eq.' + row.id + '&order=pct.desc&limit=5').catch(function () { return { body: [] }; }),
      sbRest('rpc/public_reg_form', 'POST', { p_slug: slug }).catch(function () { return { body: null }; })
    ]).then(function (a) {
      var sr = a[0], cr = a[1], pr = a[2];
      var st = sr.body || [];
      var names = st.map(function (x) { return x.name; });
      var pub = (pr && pr.body && pr.body[0] && pr.body[0].pub) || {};
      var t = { id: row.id, slug: row.slug, name: row.name, subject: row.subject || '', bio: row.bio || '', packages: (pub.packages || []), faq: Array.isArray(pub.faq) ? pub.faq : undefined,
        years: row.years || '', stage: names[0] || row.stage_label || '',
        stages: names.length ? names : (row.stage_label ? [row.stage_label] : []),
        photo: row.photo_url || '', cover: row.cover_url || '', logo: row.logo_url || '', whatsapp: row.whatsapp || '', demo: false, email: '', phone: '',
        pubPhone: (cr && cr.body && cr.body[0] && cr.body[0].contact_phone) || '',
        showLessons: (a[3] && Array.isArray(a[3].body)) ? a[3].body : [], topStudents: (a[4] && Array.isArray(a[4].body)) ? a[4].body : [],
        desc: pub.desc || '', subjects: pub.subjects || [], grades: pub.grades || [],
        address: pub.address || '', hours: pub.hours || '', mapUrl: pub.mapUrl || '', hoursGrid: pub.hoursGrid || [],
        colors: pub.colors || {}, social: pub.social || {},
        regForm: (a[5] && a[5].body) || {},
        collect: pub.collect || { bank: {}, instapay: {}, wallet: {}, fawry: {} },
        pay: pub.pay || { model: 'monthly', perLesson: 0, monthly: 0, term: { from: '', to: '', price: 0 } } };
      if (t.faq === undefined) delete t.faq;
      var have = teacherBySlug(slug);
      if (have) { Object.assign(have, t); } else { db.teachers.push(t); saveLocalOnly(); }
      return t;
    });
  }).catch(function () { return null; });
}

function sbHydrateTeacher(forcedId) {
  /* what this device already holds, so a first sync never wipes it */
  /* only this device's own real rows survive a pull; the demo workspace never
     leaks into a signed-in teacher's account */
  var isUuidRow = function (r) { return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String((r && r.id) || '')); };
  var keep = { exams: (db.exams || []).filter(isUuidRow), homeworks: (db.homeworks || []).filter(isUuidRow),
    subs: (db.subs || []).filter(isUuidRow), attendance: (db.attendance || []).filter(isUuidRow),
    handouts: (db.handouts || []).filter(isUuidRow), files: Object.assign({}, db.files || {}) };
  return sbRest('teachers?select=*&' + (forcedId ? 'id=eq.' + encodeURIComponent(forcedId) : 'user_id=eq.' + SB.uid)).then(function (r) {
    var row = (r.body && r.body[0]) || null;
    if (!row) return null;
    return Promise.all([
      sbRest('stages?select=*&teacher_id=eq.' + row.id + '&order=sort_order'),
      sbRest('students?select=*&teacher_id=eq.' + row.id),
      sbRest('lessons?select=*&teacher_id=eq.' + row.id + '&order=publish_at')
    ]).then(function (a) {
      var st = a[0].body || [], stu = a[1].body || [], ls = a[2].body || [];
      var names = st.map(function (x) { return x.name; });
      var byId = {}; st.forEach(function (x) { byId[x.id] = x.name; });
      var t = Object.assign({}, row.data || {}, {
        id: row.id, name: row.name, phone: row.phone, showPhone: !!row.contact_phone, hidePowered: !!row.powered_by_hidden, subject: row.subject,
        slug: row.slug || autoSlug(row.name || ''), bio: row.bio || '', years: row.years || '',
        stage: names[0] || row.stage_label || '', stages: names.length ? names : (row.stage_label ? [row.stage_label] : []),
        email: row.email || '', demo: false, accountStatus: row.status || 'active'
      });
      if (!t.plan) t.plan = { key: 'p' + sbPlan(row.plan), active: true, period: 'monthly', founding30: false, expiresAt: '' };
      db = blankDB(); db.seeded = true; db.teachers = [t];
      db.students = stu.map(function (s) {
        return Object.assign({}, s.data || {}, { id: s.id, teacherId: row.id, name: s.name, phone: s.phone,
          guardianPhone: s.guardian_phone || '', grade: byId[s.stage_id] || '', pass: '', state: s.subscription_state, plan: s.plan || '' });
      });
      db.lessons = ls.map(function (l) {
        return Object.assign({}, l.data || {}, { id: l.id, teacherId: row.id, groupId: byId[l.stage_id] || '',
          title: l.title, kind: l.kind, startsAt: (l.data && l.data.startsAt) || l.publish_at, duration: Math.max(1, Math.round((Number(l.duration_s) || 3600) / 60)) });
      });
      db.stageIds = {}; st.forEach(function (x) { db.stageIds[x.name] = x.id; });
      var byStage = {}; st.forEach(function (x) { byStage[x.id] = x.name; });

      /* the work and the records that used to live only on this device */
      return Promise.all([
        sbRest('exams?select=*&teacher_id=eq.' + row.id),
        sbRest('homework?select=*&teacher_id=eq.' + row.id),
        sbRest('exam_submissions?select=*'),
        sbRest('homework_submissions?select=*'),
        sbRest('attendance?select=*'),
        sbRest('teacher_files?select=*'),
        sbRest('handouts?select=*')
      ]).then(function (w) {
        var ex = arr(w[0].body), hw = arr(w[1].body), sx = arr(w[2].body), sh = arr(w[3].body), at = arr(w[4].body);
        var fl = arr(w[5].body), hd = arr(w[6].body);
        db.files = Object.assign({}, keep.files);
        fl.forEach(function (r) {
          db.files[r.id] = Object.assign({}, r.data || {}, { id: r.id, name: r.name, size: r.bytes,
            type: r.mime, url: r.url, path: r.path, at: r.created_at });
        });
        if (hd.length) {
          db.handouts = hd.map(function (r) {
            return Object.assign({}, r.data || {}, { id: r.id, teacherId: row.id, title: r.title,
              groupId: byStage[r.stage_id] || ((r.data && r.data.groupId) || ''),
              fileId: r.file_id || ((r.data && r.data.fileId) || ''), at: r.created_at });
          });
        } else { db.handouts = keep.handouts; }
        if (ex.length) {
          db.exams = ex.map(function (r) {
            return Object.assign({}, r.data || {}, { id: r.id, teacherId: row.id, title: r.title,
              groupId: byStage[r.stage_id] || ((r.data && r.data.groupId) || '') });
          });
        } else { db.exams = keep.exams; }
        if (hw.length) {
          db.homeworks = hw.map(function (r) {
            return Object.assign({}, r.data || {}, { id: r.id, teacherId: row.id, title: r.title,
              groupId: byStage[r.stage_id] || ((r.data && r.data.groupId) || '') });
          });
        } else { db.homeworks = keep.homeworks; }
        var subs = sx.map(function (r) {
          return Object.assign({}, r.data || {}, { id: r.id, kind: 'exam', refId: r.exam_id,
            studentId: r.student_id, submittedAt: r.submitted_at, releasedAt: r.released_at,
            fileUrl: r.file_url || '' });
        }).concat(sh.map(function (r) {
          return Object.assign({}, r.data || {}, { id: r.id, kind: 'homework', refId: r.homework_id,
            studentId: r.student_id, submittedAt: r.submitted_at, releasedAt: r.released_at || null,
            fileUrl: r.file_url || '' });
        }));
        db.subs = subs.length ? subs : keep.subs;
        var att = at.map(function (r) {
          return Object.assign({}, r.data || {}, { id: r.id, lessonId: r.lesson_id, studentId: r.student_id,
            status: r.state, at: r.marked_at });
        });
        db.attendance = att.length ? att : keep.attendance;
        return sbPullModules(row.id).then(function () {
          saveLocalOnly();
          return sbEntitlement().then(function () { return t; });
        });
      });
    });
  });
}

function sbHydrateStudent() {
  return sbRest('students?select=*&user_id=eq.' + SB.uid).then(function (r) {
    var srow = (r.body && r.body[0]) || null;
    if (!srow) return null;
    return Promise.all([
      /* the public card by id: public-safe columns only. the teacher's
         collection details and prices are personal, so they come from the
         gated rpc below, never from a world-readable view */
      sbRest('public_teacher_card?select=*&id=eq.' + srow.teacher_id),
      sbRest('public_stage_card?select=*&teacher_id=eq.' + srow.teacher_id + '&order=sort_order'),
      sbRest('lessons?select=*&teacher_id=eq.' + srow.teacher_id + '&order=publish_at'),
      sbRest('exams?select=*&teacher_id=eq.' + srow.teacher_id),
      sbRest('homework?select=*&teacher_id=eq.' + srow.teacher_id),
      sbRest('handouts?select=*&teacher_id=eq.' + srow.teacher_id),
      /* the file records themselves: without them the student saw a name and
         had nothing to open or download */
      sbRest('teacher_files?select=*&teacher_id=eq.' + srow.teacher_id).catch(function () { return { body: [] }; }),
      /* the student's own attendance: without this every lesson looked missed,
         on the student portal and on the parent's view alike */
      sbRest('attendance?select=*').catch(function () { return { body: [] }; }),
      sbRest('certificates?select=*&student_id=eq.' + srow.id + '&order=created_at').catch(function () { return { body: [] }; }),
      sbRest('announcements?select=*&teacher_id=eq.' + srow.teacher_id + '&order=created_at').catch(function () { return { body: [] }; }),
      /* gated server-side to this teacher's own students */
      sbRest('rpc/teacher_pay_info', 'POST', { p_teacher: srow.teacher_id }).catch(function () { return { body: null }; })
    ]).then(function (a) {
      var trow = (a[0].body && a[0].body[0]) || null; if (!trow) return null;
      var payInfo = (a[10] && a[10].body && typeof a[10].body === 'object') ? a[10].body : {};
      var st = a[1].body || [], ls = a[2].body || [];
      var exRows = arr(a[3] && a[3].body), hwRows = arr(a[4] && a[4].body), hdRows = arr(a[5] && a[5].body);
      var flRows = arr(a[6] && a[6].body);
      var names = st.map(function (x) { return x.name; });
      var byId = {}; st.forEach(function (x) { byId[x.id] = x.name; });
      var t = Object.assign({}, trow.data || {}, { id: trow.id, name: trow.name, phone: trow.phone || '', subject: trow.subject,
        slug: trow.slug || '', bio: trow.bio || '', years: trow.years || '', stage: names[0] || trow.stage_label || '',
        stages: names.length ? names : [], email: trow.email || '', demo: false,
        photo: trow.photo_url || (trow.data && trow.data.photo) || '', cover: trow.cover_url || '', logo: trow.logo_url || (trow.data && trow.data.logo) || '',
        /* the teacher's own collection details and prices: the student pays the
           teacher, so these come from that teacher's record, never from a
           platform-wide value */
        collect: payInfo.collect || { bank: {}, instapay: {}, wallet: {}, fawry: {} },
        pay: payInfo.pay || { model: 'monthly', perLesson: 0, monthly: 0, term: { from: '', to: '', price: 0 } },
        packages: Array.isArray(payInfo.packages) ? payInfo.packages : [] });
      db = blankDB(); db.seeded = true; db.teachers = [t];
      db.students = [Object.assign({}, srow.data || {}, { id: srow.id, teacherId: trow.id, name: srow.name, phone: srow.phone,
        guardianPhone: srow.guardian_phone || '', grade: byId[srow.stage_id] || '', pass: '', state: srow.subscription_state })];
      db.lessons = ls.map(function (l) {
        return Object.assign({}, l.data || {}, { id: l.id, teacherId: trow.id, groupId: byId[l.stage_id] || '',
          title: l.title, kind: l.kind, startsAt: (l.data && l.data.startsAt) || l.publish_at, duration: Math.max(1, Math.round((Number(l.duration_s) || 3600) / 60)) });
      });
      /* the work itself has to come down too, not just the submissions */
      db.exams = exRows.map(function (r) {
        return Object.assign({}, r.data || {}, { id: r.id, teacherId: trow.id, title: r.title,
          groupId: byId[r.stage_id] || ((r.data && (r.data.groupId || (r.data.target && r.data.target.stage))) || '') });
      });
      db.homeworks = hwRows.map(function (r) {
        return Object.assign({}, r.data || {}, { id: r.id, teacherId: trow.id, title: r.title,
          groupId: byId[r.stage_id] || ((r.data && (r.data.groupId || (r.data.target && r.data.target.stage))) || '') });
      });
      db.announcements = arr(a[9] && a[9].body).map(annFromRow);
      db.certs = arr(a[8] && a[8].body).map(function (c) {
        return Object.assign({}, c.data || {}, { id: c.id, teacherId: c.teacher_id, studentId: c.student_id,
          title: c.title || '', url: c.file_url || '', at: c.created_at });
      });
      db.attendance = arr(a[7] && a[7].body).filter(function (r) { return r && r.lesson_id; }).map(function (r) {
        return Object.assign({}, r.data || {}, { id: r.id, lessonId: r.lesson_id, studentId: r.student_id,
          status: r.state || (r.data && r.data.status) || 'present', at: r.marked_at });
      });
      flRows.forEach(function (r) {
        db.files[r.id] = Object.assign({}, r.data || {}, { id: r.id, name: r.name, size: r.bytes,
          type: r.mime, url: r.url, path: r.path, at: r.created_at });
      });
      db.handouts = hdRows.map(function (r) {
        return Object.assign({}, r.data || {}, { id: r.id, teacherId: trow.id, title: r.title,
          groupId: byId[r.stage_id] || ((r.data && r.data.groupId) || ''), fileId: r.file_id || '', at: r.created_at });
      });
      return sbPullStudentWork(trow.id, srow.id).then(function () { saveLocalOnly(); return db.students[0]; });
    });
  });
}

function sbEnsureStages(t) {
  var names = (t.stages || []).filter(Boolean);
  if (!names.length) return Promise.resolve({});
  db.stageIds = db.stageIds || {};
  var missing = names.filter(function (n) { return !db.stageIds[n]; });
  if (!missing.length) return Promise.resolve(db.stageIds);
  return sbRest('stages', 'POST', missing.map(function (n, i) { return { teacher_id: t.id, name: n, sort_order: names.indexOf(n) }; }), { Prefer: 'return=representation' })
    .then(function (r) {
      (window.__sbLog = window.__sbLog || []).push(['stages', r.status, JSON.stringify(r.body).slice(0, 200)]);
      (r.body || []).forEach(function (row) { db.stageIds[row.name] = row.id; });
      saveLocalOnly();
      return db.stageIds;
    });
}

var _pushBusy = false;
function sbPush() {
  if (_pushBusy) return;
  var asStaff = !!(sess && sess.role === 'staff');
  if (!(sess && (sess.role === 'teacher' || asStaff) && SB.tok)) return;
  var t = getTeacher(sess.id); if (!t) return;
  _pushBusy = true;
  setTimeout(function () { _pushBusy = false; }, 4000);
  sbPushModules(t);
  (asStaff ? Promise.resolve({ ok: true }) : sbRest('teachers?on_conflict=id', 'POST', [{ id: t.id, user_id: SB.uid, name: t.name, phone: t.phone, subject: t.subject,
      slug: t.slug, bio: t.bio || '', years: t.years || '', stage_label: t.stage || '', email: t.email || '',
      hours: t.hoursGrid || null,
      photo_url: t.photo || null, cover_url: t.cover || null, logo_url: t.logo || null,
      whatsapp: t.whatsapp || null,
      contact_phone: (t.showPhone && phoneOk(t.phone)) ? t.phone : null,
      powered_by_hidden: (planOf(t).key === 'p1000' && !!(t.plan && t.plan.active)),
      plan: sbPlan(t.plan && t.plan.key), data: t }], { Prefer: 'resolution=merge-duplicates' }))
    .then(function (r) { t.serverWarn = !(r && r.ok); saveLocalOnly(); return sbEnsureStages(t); })
    .then(function (ids) {
      var st = db.students.filter(function (s) { return s.teacherId === t.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(String(s.id)); }).map(function (s) {
        return { id: s.id, teacher_id: t.id, name: s.name, phone: s.phone, guardian_phone: s.guardianPhone || '',
          stage_id: ids[s.grade] || null, plan: s.plan || '', subscription_state: s.state || 'active', data: s };
      });
      var ls = db.lessons.filter(function (l) { return l.teacherId === t.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(String(l.id)); }).map(function (l) {
        return { id: l.id, teacher_id: t.id, stage_id: ids[l.groupId] || null, title: l.title, kind: l.kind || 'live',
          is_trial: !!l.trial, publish_at: l.createdAt || l.startsAt || nowISO(), duration_s: Math.round((Number(l.duration) || 60) * 60),
          video_url: l.streamUrl || '', data: l };
      });
      var isUuid = function (v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(String(v || '')); };
      var mine = function (row) { return row.teacherId === t.id && isUuid(row.id); };
      var stageOf = function (w) { return ids[(w.target && w.target.stage) || w.groupId || ''] || null; };
      var marksOf = function (w) { return (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0); };

      /* the work the teacher authors and the work his students hand in */
      var ex = db.exams.filter(mine).map(function (e) {
        return { id: e.id, teacher_id: t.id, stage_id: stageOf(e), title: e.title,
          mode: e.type || 'electronic', marking: e.release || 'review', total_marks: marksOf(e),
          publish_at: e.opensAt || e.createdAt || nowISO(), due_at: e.dueAt || null, data: e };
      });
      var hw = db.homeworks.filter(mine).map(function (h) {
        return { id: h.id, teacher_id: t.id, stage_id: stageOf(h), title: h.title, body: h.desc || '',
          due_at: h.dueAt || null, data: h };
      });
      var myStudents = {};
      db.students.forEach(function (x) { if (x.teacherId === t.id && isUuid(x.id)) myStudents[x.id] = true; });
      var subEx = [], subHw = [];
      db.subs.forEach(function (sb) {
        if (!isUuid(sb.id) || !myStudents[sb.studentId] || !isUuid(sb.refId)) return;
        var score = (Number(sb.autoScore) || 0) + (Number(sb.teacherScore) || 0);
        if (sb.kind === 'exam') {
          subEx.push({ id: sb.id, exam_id: sb.refId, student_id: sb.studentId, answers: sb.answers || {},
            file_url: answerUrl(sb.fileId), score: score, state: sb.releasedAt ? 'released' : 'submitted',
            submitted_at: sb.submittedAt || nowISO(), released_at: sb.releasedAt || null, data: sb });
        } else {
          subHw.push({ id: sb.id, homework_id: sb.refId, student_id: sb.studentId, answer_text: sb.textAnswer || '',
            file_url: answerUrl(sb.fileId), score: score, state: sb.releasedAt ? 'released' : 'submitted',
            submitted_at: sb.submittedAt || nowISO(), released_at: sb.releasedAt || null, data: sb });
        }
      });
      var att = db.attendance.filter(function (a) {
        return isUuid(a.id) && isUuid(a.lessonId) && myStudents[a.studentId];
      }).map(function (a) {
        return { id: a.id, lesson_id: a.lessonId, student_id: a.studentId, state: a.status || 'present',
          marked_at: a.at || nowISO(), data: a };
      });

      var jobs = [];
      if (st.length) jobs.push(sbRest('students?on_conflict=id', 'POST', st, { Prefer: 'resolution=merge-duplicates' }));
      if (ls.length) jobs.push(sbRest('lessons?on_conflict=id', 'POST', ls, { Prefer: 'resolution=merge-duplicates' }));
      if (ex.length) jobs.push(sbRest('exams?on_conflict=id', 'POST', ex, { Prefer: 'resolution=merge-duplicates' }));
      if (hw.length) jobs.push(sbRest('homework?on_conflict=id', 'POST', hw, { Prefer: 'resolution=merge-duplicates' }));
      if (subEx.length) jobs.push(sbRest('exam_submissions?on_conflict=id', 'POST', subEx, { Prefer: 'resolution=merge-duplicates' }));
      if (subHw.length) jobs.push(sbRest('homework_submissions?on_conflict=id', 'POST', subHw, { Prefer: 'resolution=merge-duplicates' }));
      if (att.length) jobs.push(sbRest('attendance?on_conflict=id', 'POST', att, { Prefer: 'resolution=merge-duplicates' }));
      var hd = db.handouts.filter(mine).map(function (h) {
        return { id: h.id, teacher_id: t.id, stage_id: ids[h.groupId] || null, title: h.title,
          file_id: isUuid(h.fileId) ? h.fileId : null, data: h };
      });
      if (hd.length) jobs.push(sbRest('handouts?on_conflict=id', 'POST', hd, { Prefer: 'resolution=merge-duplicates' }));
      return Promise.all(jobs).then(function (rs) {
        rs.forEach(function (r, i) { (window.__sbLog = window.__sbLog || []).push([i ? 'lessons' : 'students', r.status, JSON.stringify(r.body).slice(0, 200)]); });
      });
    })
    .catch(function (e) { (window.__sbLog = window.__sbLog || []).push(['catch', String(e).slice(0, 200)]); });
}

/* ---------- the six modules: real tables instead of this device ---------- */
function grpStage(tid) { return String(tid || '').indexOf('grp:') === 0 ? String(tid).slice(4) : ''; }
function dmStudent(tid) { var p = String(tid || '').split(':'); return (p[0] === 'dm' && p.length > 2) ? p[2] : ''; }
function sbStageId(t, name) { db.stageIds = db.stageIds || {}; return db.stageIds[name] || null; }
function proofOf(fileId) {
  var f = getFile(fileId); if (!f) return '';
  var u = f.url || f.dataUrl || '';
  return u.length < 900000 ? u : '';
}
function annFromRow(r) {
  return Object.assign({}, r.data || {}, { id: r.id, teacherId: r.teacher_id, groupId: r.stage_name || '',
    title: r.title, body: r.body, at: r.created_at });
}
function msgFromRow(m) {
  return Object.assign({}, m.data || {}, { id: m.id, teacherId: m.teacher_id, studentId: m.student_id || '',
    threadId: m.thread_id, fromRole: m.from_role, fromId: m.from_id || '', body: m.body, at: m.created_at });
}
function payFromRow(r) {
  var d = r.data || {};
  return { id: r.id, teacherId: r.teacher_id, studentId: r.student_id, model: r.method || d.model || 'perLesson',
    lessonId: d.lessonId || '', amount: Number(r.amount_egp || 0), fileId: r.file_id || '', at: r.created_at,
    status: r.status || r.state || 'pending', decidedAt: r.decided_at || null, proof: d.proof || '',
    manual: !!d.manual, method: d.method || '', period: d.period || '', note: d.note || '' };
}

/* one payment row, exactly as the database wants it */
function payRowOf(t, r) {
  if (!isUuid(r.id)) r.id = uuidv4();
  return { id: r.id, teacher_id: t.id, student_id: r.studentId, amount_egp: Number(r.amount || 0),
    method: r.model || 'perLesson', state: r.status || 'pending', status: r.status || 'pending',
    decided_at: r.decidedAt || null, created_at: r.at || nowISO(), file_id: isUuid(r.fileId) ? r.fileId : null,
    data: { model: r.model || 'perLesson', proof: r.proof || proofOf(r.fileId), method: r.method || '',
      period: r.period || '', note: r.note || '', manual: r.manual ? true : false,
      lessonId: isUuid(r.lessonId) ? r.lessonId : '' } };
}

/* teacher side: classrooms, announcements, the registration list, chat, payments */
function sbPushModules(t) {
  if (!(sess && sess.tok && t)) return Promise.resolve();
  var jobs = [], jobNames = [];
  function push(name, p) { jobs.push(p); jobNames.push(name); }
  var cls = (db.groups || []).map(function (g) {
    if (!isUuid(g.id)) g.id = uuidv4();
    g.teacherId = t.id;
    return { id: g.id, teacher_id: t.id, name: g.name || '', stage_name: g.name || '', days: g.days || [],
      from_time: g.from || g.time || '', to_time: g.to || '', duration_min: Number(g.duration || 90),
      place: g.place || '', capacity: Number(g.capacity || 0), map_url: g.mapUrl || '', data: g };
  });
  if (cls.length) push('classrooms', sbRest('classrooms?on_conflict=id', 'POST', cls, { Prefer: 'resolution=merge-duplicates' }));

  var anns = (db.announcements || []).filter(function (a) { return a.teacherId === t.id; }).map(function (a) {
    if (!isUuid(a.id)) a.id = uuidv4();
    return { id: a.id, teacher_id: t.id, stage_id: sbStageId(t, a.groupId), stage_name: a.groupId || '',
      title: a.title || '', body: a.body || '', created_at: a.at || nowISO(), data: a };
  });
  if (anns.length) push('announcements', sbRest('announcements?on_conflict=id', 'POST', anns, { Prefer: 'resolution=merge-duplicates' }));

  var regs = (db.requests || []).filter(function (r) { return r.teacherId === t.id; }).map(function (r) {
    if (!isUuid(r.id)) r.id = uuidv4();
    return { id: r.id, teacher_id: t.id, name: r.name || '', phone: r.phone || '', guardian: r.guardian || '',
      guardian_phone: r.guardianPhone || '', grade: r.grade || '', photo_url: r.photo || '',
      status: r.status || 'pending', decided_at: r.decidedAt || null, created_at: r.at || nowISO(),
      data: { payFrom: r.payFrom || '', payPhone: r.payPhone || '', payTime: r.payTime || '', pkg: r.pkg || '', proof: r.proof || proofOf(r.payShot) } };
  });
  if (regs.length) push('teacher_registrations', sbRest('teacher_registrations?on_conflict=id', 'POST', regs, { Prefer: 'resolution=merge-duplicates' }));

  var msgs = (db.messages || []).filter(function (m) { return m.teacherId === t.id || !m.teacherId; }).map(function (m) {
    m.teacherId = t.id;
    if (!isUuid(m.id)) m.id = uuidv4();
    var sid = isUuid(m.studentId) ? m.studentId : dmStudent(m.threadId);
    return { id: m.id, teacher_id: t.id, student_id: isUuid(sid) ? sid : null,
      stage_name: m.stage || grpStage(m.threadId) || '', thread_id: m.threadId || '',
      from_role: m.fromRole === 'teacher' ? 'teacher' : 'student',
      from_id: isUuid(m.fromId) ? m.fromId : null, body: m.body || '', created_at: m.at || nowISO(), data: m };
  });
  if (msgs.length) push('chat_messages', sbRest('chat_messages?on_conflict=id', 'POST', msgs, { Prefer: 'resolution=merge-duplicates' }));

  var prs = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id && isUuid(r.studentId); }).map(function (r) {
    return payRowOf(t, r);
  });
  if (prs.length) push('payment_requests', sbRest('payment_requests?on_conflict=id', 'POST', prs, { Prefer: 'resolution=merge-duplicates' }));

  var revs = (db.comments || []).filter(function (c) { return c.teacherId === t.id && isUuid(c.studentId); }).map(function (c) {
    if (!isUuid(c.id)) c.id = uuidv4();
    return { id: c.id, teacher_id: t.id, student_id: c.studentId, rating: Number(c.rating) || null,
      body: c.body || '', created_at: c.at || nowISO(), data: c };
  });
  if (revs.length) push('reviews', sbRest('reviews?on_conflict=id', 'POST', revs, { Prefer: 'resolution=merge-duplicates' }));

  return Promise.all(jobs).then(function (rs) {
    var bad = [];
    rs.forEach(function (r, i) { if (!(r && r.ok)) bad.push(jobNames[i] + ' ' + ((r && r.status) || '')); });
    if (bad.length) { markPushError(bad.join(', ')); return; }
    /* a warning that sticks after a good save is as bad as no warning */
    if (t.serverWarn || db.pushFailed) {
      t.serverWarn = false; db.pushFailed = ''; ui.pushToastShown = false;
      saveLocalOnly();
      try { render(); } catch (e) {}
    }
  }).catch(function () { markPushError('network'); });
}

/* student side: what he hands in, what he says, what he pays */
/* the balance lives on the student's own row; write it straight away so the
   teacher's other devices and the student see the same number */
function sbSaveStudentRow(st) {
  if (!(sess && sess.tok && st && isUuid(st.id))) return;
  var ids = db.stageIds || {};
  sbRest('students?on_conflict=id', 'POST', [{ id: st.id, teacher_id: st.teacherId, name: st.name, phone: st.phone,
    guardian_phone: st.guardianPhone || '', stage_id: ids[st.grade] || null, plan: st.plan || '',
    subscription_state: st.state || 'active', data: st }], { Prefer: 'resolution=merge-duplicates' })
    .then(function (r) { if (!(r && r.ok)) toast('رصيد الباقة مش اتحفظ على السيرفر — جرب تاني'); });
}
function sbPushStudent(st) {
  if (!(sess && sess.tok && st && isUuid(st.id))) return Promise.resolve();
  var jobs = [], ex = [], hw = [];
  (db.subs || []).filter(function (s) { return s.studentId === st.id; }).forEach(function (s) {
    if (!isUuid(s.id)) s.id = uuidv4();
    var score = (Number(s.autoScore) || 0) + (Number(s.teacherScore) || 0);
    if (s.kind === 'exam' && isUuid(s.refId)) {
      ex.push({ id: s.id, exam_id: s.refId, student_id: st.id, answers: s.answers || {}, file_url: '',
        score: score, state: s.releasedAt ? 'released' : 'submitted', submitted_at: s.submittedAt || nowISO(),
        released_at: s.releasedAt || null, data: s });
    } else if (s.kind === 'homework' && isUuid(s.refId)) {
      hw.push({ id: s.id, homework_id: s.refId, student_id: st.id, answer_text: s.textAnswer || '', file_url: '',
        score: score, state: s.releasedAt ? 'released' : 'submitted', submitted_at: s.submittedAt || nowISO(),
        released_at: s.releasedAt || null, data: s });
    }
  });
  if (ex.length) jobs.push(sbRest('exam_submissions?on_conflict=id', 'POST', ex, { Prefer: 'resolution=ignore-duplicates' }));
  if (hw.length) jobs.push(sbRest('homework_submissions?on_conflict=id', 'POST', hw, { Prefer: 'resolution=ignore-duplicates' }));

  var msgs = (db.messages || []).filter(function (m) { return m.fromRole === 'student' && m.fromId === st.id; }).map(function (m) {
    if (!isUuid(m.id)) m.id = uuidv4();
    return { id: m.id, teacher_id: st.teacherId, student_id: st.id, stage_name: grpStage(m.threadId),
      thread_id: m.threadId || '', from_role: 'student', from_id: st.id, body: m.body || '',
      created_at: m.at || nowISO(), data: m };
  });
  if (msgs.length) jobs.push( sbRest('chat_messages?on_conflict=id', 'POST', msgs, { Prefer: 'resolution=ignore-duplicates' }));

  var prs = (db.payReqs || []).filter(function (r) { return r.studentId === st.id; }).map(function (r) {
    if (!isUuid(r.id)) r.id = uuidv4();
    return { id: r.id, teacher_id: st.teacherId, student_id: st.id, amount_egp: Number(r.amount || 0),
      method: r.model || 'perLesson', state: 'pending', status: 'pending', created_at: r.at || nowISO(),
      data: { model: r.model || 'perLesson', proof: r.proof || proofOf(r.fileId),
        lessonId: isUuid(r.lessonId) ? r.lessonId : '' } };
  });
  if (prs.length) jobs.push( sbRest('payment_requests?on_conflict=id', 'POST', prs, { Prefer: 'resolution=ignore-duplicates' }));

  var myRevs = (db.comments || []).filter(function (c) { return c.studentId === st.id; }).map(function (c) {
    if (!isUuid(c.id)) c.id = uuidv4();
    return { id: c.id, teacher_id: st.teacherId, student_id: st.id, rating: Number(c.rating) || null,
      body: c.body || '', created_at: c.at || nowISO(),
      data: Object.assign({}, c, { studentName: ((getStudent(c.studentId) || {}).name || '') }) };
  });
  if (myRevs.length) jobs.push( sbRest('reviews?on_conflict=id', 'POST', myRevs, { Prefer: 'resolution=ignore-duplicates' }));

  return Promise.all(jobs).then(function (rs) {
    var bad = rs.filter(function (r) { return !(r && r.ok); }).length;
    if (bad && !ui.pushToastShown) { ui.pushToastShown = true; toast('تسليمك مش اتحفظ على السيرفر. جرّب تاني.'); }
  }).catch(function () { if (!ui.pushToastShown) { ui.pushToastShown = true; toast('مفيش نت، تسليمك محفوظ على الجهاز بس.'); } });
}

function sbPullModules(t) {
  /* callers pass either a teacher object or just its id; never fire a query with "undefined" */
  var tid = (t && typeof t === 'object') ? t.id : t;
  if (!tid || tid === 'undefined') return Promise.resolve();
  return Promise.all([
    sbRest('classrooms?select=*&teacher_id=eq.' + tid),
    sbRest('announcements?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('teacher_registrations?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('chat_messages?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('payment_requests?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('reviews?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('lesson_views?select=*').catch(function () { return { body: [] }; }),
    sbRest('certificates?select=*&teacher_id=eq.' + tid + '&order=created_at').catch(function () { return { body: [] }; })
  ]).then(function (a) {
    var cls = arr(a[0].body), anns = arr(a[1].body), regs = arr(a[2].body), msgs = arr(a[3].body), prs = arr(a[4].body), revs = arr(a[5] && a[5].body);
    if (cls.length) db.groups = cls.map(function (g) {
      return Object.assign({}, g.data || {}, { id: g.id, teacherId: g.teacher_id, name: g.name, days: g.days || [],
        from: g.from_time || '', to: g.to_time || '', time: g.from_time || '', duration: g.duration_min || 90,
        place: g.place || '', capacity: g.capacity || 0, mapUrl: g.map_url || '' });
    });
    if (anns.length) db.announcements = anns.map(annFromRow);
    if (regs.length) db.requests = regs.map(function (r) {
      var d = r.data || {};
      return { id: r.id, teacherId: r.teacher_id, name: r.name, phone: r.phone, photo: r.photo_url || '',
        grade: r.grade || '', guardian: r.guardian || '', guardianPhone: r.guardian_phone || '',
        at: r.created_at, status: r.status || 'pending', decidedAt: r.decided_at || null,
        payFrom: d.payFrom || '', payPhone: d.payPhone || '', payTime: d.payTime || '', pkg: d.pkg || '',
        proof: d.proof || '' };
    });
    if (msgs.length) db.messages = msgs.map(msgFromRow);
    if (prs.length) db.payReqs = prs.map(payFromRow);
    var crows = arr(a[7] && a[7].body);
    if (crows.length) db.certs = crows.map(function (c) {
      return Object.assign({}, c.data || {}, { id: c.id, teacherId: c.teacher_id, studentId: c.student_id,
        title: c.title || '', url: c.file_url || '', at: c.created_at });
    });
    var vws = arr(a[6] && a[6].body);
    db.views = {};
    vws.forEach(function (v) { if (v && v.lesson_id && v.student_id) db.views[v.lesson_id + '|' + v.student_id] = { s: Number(v.watched_s) || 0, at: v.last_opened_at }; });
    if (revs.length) db.comments = revs.map(function (r) {
      return Object.assign({}, r.data || {}, { id: r.id, teacherId: r.teacher_id, studentId: r.student_id,
        rating: r.rating || 0, body: r.body, at: r.created_at });
    });
  }).catch(function () {});
}

function sbPullStudentWork(tid, sid) {
  return Promise.all([
    sbRest('announcements?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('chat_messages?select=*&teacher_id=eq.' + tid + '&order=created_at'),
    sbRest('payment_requests?select=*&student_id=eq.' + sid + '&order=created_at'),
    sbRest('exam_submissions?select=*&student_id=eq.' + sid),
    sbRest('homework_submissions?select=*&student_id=eq.' + sid),
    sbRest('reviews?select=*&student_id=eq.' + sid)
  ]).then(function (a) {
    var anns = arr(a[0].body), msgs = arr(a[1].body), prs = arr(a[2].body);
    var subs = arr(a[3].body).map(function (r) {
      return Object.assign({}, r.data || {}, { id: r.id, kind: 'exam', refId: r.exam_id, studentId: r.student_id,
        submittedAt: r.submitted_at, releasedAt: r.released_at });
    }).concat(arr(a[4].body).map(function (r) {
      return Object.assign({}, r.data || {}, { id: r.id, kind: 'homework', refId: r.homework_id, studentId: r.student_id,
        submittedAt: r.submitted_at, releasedAt: r.released_at || null });
    }));
    if (anns.length) db.announcements = anns.map(annFromRow);
    if (msgs.length) db.messages = msgs.map(msgFromRow);
    if (prs.length) db.payReqs = prs.map(payFromRow);
    if (subs.length) db.subs = subs;
    var myRevs = arr(a[5] && a[5].body);
    if (myRevs.length) db.comments = myRevs.map(function (r) {
      return Object.assign({}, r.data || {}, { id: r.id, teacherId: r.teacher_id, studentId: r.student_id,
        rating: r.rating || 0, body: r.body, at: r.created_at });
    });
  }).catch(function () {});
}

/* ---------- session ---------- */

function loadSession() {
  try { sess = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { sess = null; }
  if (sess && sess.tok) { SB.tok = sess.tok; SB.ref = sess.ref || null; SB.uid = sess.uid || null; }
  /* A session that carries a server token is real even when this device never
     held the row: the teacher onboarding on the main site signs him in there.
     Keep it, and boot pulls the row from the server before the dashboard draws. */
  if (sess && sess.role === 'teacher' && !getTeacher(sess.id) && !sess.tok) sess = null;
  if (sess && sess.role === 'student' && !getStudent(sess.id) && !sess.tok) sess = null;
  if (sess && sess.role === 'staff' && !sess.tok) sess = null;
}
function login(role, id, tok, uid, ref) {
  if (role === 'teacher') setTimeout(liveStart, 3000);
  sess = { role: role, id: id };
  ui.expired = false;
  if (tok) { SB.tok = tok; SB.uid = uid || null; sess.tok = tok; sess.uid = uid || null; }
  if (ref || SB.ref) { sess.ref = ref || SB.ref; SB.ref = sess.ref; }
  localStorage.setItem(SKEY, JSON.stringify(sess));
}
function logout(target) {
  var wasStudent = !!(sess && sess.role === 'student');
  SB.tok = null; SB.uid = null; SB.ref = null; SB.email = ''; SB.gname = '';
  sess = null; localStorage.removeItem(SKEY);
  /* a half-finished sign-in must not bring the old account back */
  try { localStorage.removeItem(PENDKEY); } catch (e) {}
  ui = { tab: 'overview', compose: null, editId: null, err: {}, flash: '', step: 1, draft: null };
  /* the next Google sign-in has to ask which account, not reuse the one he just left */
  try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) {}
  location.hash = target || (wasStudent ? backHref() : '#/teacher/login');
  render();
}

/* "change account": sign out completely and land on the login screen, so the next
   Google sign-in asks which account instead of reusing the one he just left */
function switchAccount() {
  var wasStudent = !!(sess && sess.role === 'student');
  logout(wasStudent ? '#/student/login' : '#/teacher/login');
}

/* the signed-in email plus the change-account button, at the far edge of the header */
function accountChip(t) {
  if (sess && sess.role === 'staff') {
    return '<div class="acct">' +
      '<span class="acct-who" title="' + esc((SB && SB.email) || '') + '">' + esc(sess.staffName || '') + ' · ' + esc(staffRoleLabel(sess.staffRole)) + '</span>' +
      '<button type="button" class="btn btn-glass btn-sm acct-btn" data-act="switch-account"><span class="acct-lbl">خروج</span></button>' +
    '</div>';
  }
  var mail = (SB && SB.email) || (t && t.email) || '';
  return '<div class="acct">' +
    '<button type="button" class="btn btn-glass btn-sm acct-btn" data-act="switch-account" title="تغيير الحساب">' +
      '<svg class="acct-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 7h4v4"/><path d="M19 7l-6 6"/><path d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5"/></svg>' +
      '<span class="acct-lbl">تغيير الحساب</span></button>' +
  '</div>';
}

/* ---------- lookups ---------- */

function getTeacher(id) { for (var i = 0; i < db.teachers.length; i++) if (db.teachers[i] && db.teachers[i].id === id) return db.teachers[i]; return null; }
function getStudent(id) { for (var i = 0; i < db.students.length; i++) if (db.students[i] && db.students[i].id === id) return db.students[i]; return null; }
function getGroup(id) { return id ? { id: id, name: id } : null; }
function getLesson(id) { for (var i = 0; i < db.lessons.length; i++) if (db.lessons[i] && db.lessons[i].id === id) return db.lessons[i]; return null; }
function getExam(id) { for (var i = 0; i < db.exams.length; i++) if (db.exams[i] && db.exams[i].id === id) return db.exams[i]; return null; }
function getHw(id) { for (var i = 0; i < db.homeworks.length; i++) if (db.homeworks[i] && db.homeworks[i].id === id) return db.homeworks[i]; return null; }
function getFile(id) { return id ? db.files[id] || null : null; }
function teacherBySlug(slug) { for (var i = 0; i < db.teachers.length; i++) if (db.teachers[i].slug === slug) return db.teachers[i]; return null; }

function myStudents(tid) { return db.students.filter(function (s) { return s.teacherId === tid; }); }
function myGroups(tid) { var t = getTeacher(tid); return stageList(t).map(function (x) { return { id: x, name: x }; }); }
function myLessons(tid) { return db.lessons.filter(function (l) { return l.teacherId === tid; }).sort(function (a, b) { return byDate(b.startsAt, a.startsAt); }); }
function myExams(tid) { return db.exams.filter(function (e) { return e.teacherId === tid; }); }
function myHws(tid) { return db.homeworks.filter(function (h) { return h.teacherId === tid; }); }
function myAnns(tid) { return db.announcements.filter(function (a) { return a.teacherId === tid; }).sort(function (a, b) { return byDate(b.at, a.at); }); }
function groupStudents(gid) {
  var g = getGroup(gid);
  var nm = g ? String(g.name || '') : '';
  return db.students.filter(function (s) { return s.grade === gid || (nm && s.grade === nm); });
}
function studentGroupIds(st) { return st.grade ? [st.grade] : []; }
function subFor(kind, refId, sid) {
  for (var i = 0; i < db.subs.length; i++) {
    var s = db.subs[i];
    if (s.kind === kind && s.refId === refId && s.studentId === sid) return s;
  }
  return null;
}
function subsFor(kind, refId) { return db.subs.filter(function (s) { return s.kind === kind && s.refId === refId; }); }
function attendanceFor(lessonId, sid) {
  for (var i = 0; i < db.attendance.length; i++) {
    var a = db.attendance[i];
    if (a.lessonId === lessonId && a.studentId === sid) return a;
  }
  return null;
}
function lessonVisibleTo(lesson, st) {
  /* a live lesson appears to students before it starts, not the moment it is
     created: the teacher sets the time, and the rule is 15 minutes before it */
  /* what the form promises: leave the publish time empty and the lesson shows at once.
     A teacher who wants it held back sets the publish time explicitly. */
  var pub = lesson.publishAt || '';
  if (lesson.hidden) return false;
  if (pub && parseTS(pub) > new Date()) return false;
  var myStages = studentGroupIds(st);
  /* a student whose record has no stage yet is not a student with no lessons:
     hiding everything from him is how the list looked empty and broken */
  if (!myStages.length) return true;
  if (lesson.audience && lesson.audience !== 'all' && myStages.indexOf(String(lesson.audience)) === -1) return false;
  if (!lesson.groupId) return true;
  return myStages.indexOf(lesson.groupId) > -1;
}
/* the seats a lesson already has, counted by the server: a student's browser
   only ever sees their own rows, so the real number has to come from there */
function sbLoadSeats(ids) {
  var list = (ids || []).filter(function (x) { return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(x || '')); });
  if (!list.length) return Promise.resolve(false);
  return sbRest('lesson_seats?select=lesson_id,capacity,taken&lesson_id=in.(' + list.join(',') + ')').then(function (r) {
    var rows = (r && r.body) || [];
    if (!db.seats) db.seats = {};
    var changed = false;
    rows.forEach(function (x) {
      var was = db.seats[x.lesson_id] || {};
      var now = { capacity: Number(x.capacity) || 0, taken: Number(x.taken) || 0 };
      if (was.taken !== now.taken || was.capacity !== now.capacity) changed = true;
      db.seats[x.lesson_id] = now;
    });
    return changed;
  }).catch(function () { return false; });
}
function seatRow(l) { return (l && (db.seats || {})[l.id]) || null; }
/* how many students already hold a seat: paid for it, or attended it */
function lessonSeatsTaken(l) {
  var paid = (db.payReqs || []).filter(function (r) { return r.lessonId === l.id && r.status === 'confirmed'; }).length;
  var att = (db.attendance || []).filter(function (a) { return a.lessonId === l.id; }).length;
  var local = Math.max(paid, att);
  var srv = seatRow(l);
  return srv ? Math.max(local, srv.taken) : local;
}
function lessonCapacity(l) {
  var own = Number(l && l.capacity) || 0;
  if (own > 0) return own;
  var srv = seatRow(l);
  return srv ? srv.capacity : 0;
}
function lessonFull(l) {
  var cap = lessonCapacity(l);
  return cap > 0 && lessonSeatsTaken(l) >= cap;
}
function videoSrc(l) {
  if (!l) return '';
  if (l.videoSource === 'upload') { var f = getFile(l.videoFileId); return f ? (f.url || f.dataUrl) : ''; }
  return l.videoUrl || '';
}
function workVisibleTo(work, st) {
  var tg = work.target;
  if (tg && tg.mode === 'stage') return !!tg.stage && String(st.grade || '') === String(tg.stage);
  if (tg && tg.mode === 'students') return (tg.studentIds || []).indexOf(st.id) > -1;
  var gid = (tg && tg.mode === 'group' && tg.groupId) || work.groupId;
  if (!gid) return true;
  return studentGroupIds(st).indexOf(gid) > -1;
}
function workTargetLabel(work) {
  var tg = work.target;
  if (!tg) { var g0 = work.groupId ? getGroup(work.groupId) : null; return g0 ? g0.name : 'كل الطلبة'; }
  if (tg.mode === 'stage') return 'مرحلة ' + (tg.stage || '—');
  if (tg.mode === 'students') return (tg.studentIds || []).length + ' طالب بالأسماء';
  var g = tg.groupId ? getGroup(tg.groupId) : null;
  return g ? g.name : 'كل الطلبة';
}
function workMax(w) {
  if (!(w.questions || []).length) return Number(w.paperMax || 0);
  return (w.questions || []).reduce(function (a, q) { return a + (q.points || 1); }, 0);
}
function subTotal(sub) { return (sub.autoScore || 0) + (sub.shortScore || 0) + (sub.teacherScore || 0); }
function subFile(sub) {
  var f = sub.fileId ? getFile(sub.fileId) : null;
  if (f) return f;
  /* the file itself lives on the student's device; what travelled with the
     hand-in is its address */
  if (sub.fileUrl) return { name: 'الورقة اللي سلّمها', url: sub.fileUrl };
  return null;
}
/* the teacher's paper can be in storage, on this device, or carried inside
   the work itself when storage is not available */
function paperSrc(w) {
  var f = w && w.paperFileId ? getFile(w.paperFileId) : null;
  if (f && (f.url || f.dataUrl)) return { url: f.url || f.dataUrl, name: f.name || 'ورقة' };
  if (w && w.paperUrl) return { url: w.paperUrl, name: 'ورقة ' + (w.title || '') };
  return null;
}
function paperHtml(p, label) {
  var u = String(p.url || '');
  var isImg = /^data:image/i.test(u) || /\.(jpg|jpeg|png|webp|heic)$/i.test(u.split('?')[0]);
  if (isImg) {
    return '<div class="paper-wrap"><img src="' + esc(u) + '" alt="' + esc(label) + '" /></div>' +
      '<div class="paper-act"><a class="btn btn-glass btn-sm" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + ' بالحجم الكامل</a></div>';
  }
  return '<div class="paper-act"><a class="btn btn-glass btn-sm" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + '</a></div>';
}
function answerUrl(fileId) {
  var f = fileId ? getFile(fileId) : null;
  if (!f) return '';
  if (f.url) return f.url;
  var d = f.dataUrl || '';
  return d.length < 340000 ? d : '';
}
function threadLabel(threadId, viewerRole) {
  var p = threadId.split(':');
  if (p[0] === 'grp') {
    var g = getGroup(p[1]);
    return g ? ('جروب ' + g.name) : 'جروب';
  }
  var tid = p[1], sid = p[2];
  if (viewerRole === 'teacher') {
    var st = getStudent(sid);
    return st ? st.name : 'طالب';
  }
  var t = getTeacher(tid);
  return t ? t.name : 'المدرس';
}
function threadPhoto(threadId, viewerRole) {
  var p = threadId.split(':');
  if (p[0] === 'grp') return '';
  if (viewerRole === 'teacher') { var st = getStudent(p[2]); return st ? st.photo : ''; }
  var t = getTeacher(p[1]); return t ? t.photo : '';
}

/* ---------- password hashing ---------- */

function hashPass(pw) {
  var salted = 'st::' + pw;
  if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
    return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted)).then(function (buf) {
      var arr = Array.prototype.slice.call(new Uint8Array(buf));
      return 'sha256:' + arr.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  // http / file:// fallback: still not the plain password, and only local anyway
  var h = 5381;
  for (var i = 0; i < salted.length; i++) h = ((h << 5) + h + salted.charCodeAt(i)) >>> 0;
  return Promise.resolve('djb2:' + h.toString(16));
}

/* ---------- ui bits ---------- */

var toastTimer = null;
/* one toast for the whole app: a small card, an icon, and a line of text.
   the kind is passed explicitly where it matters, otherwise it is read off the
   wording so an existing failure message never shows a tick */
function toast(msg, kind) {
  var box = $('#toast'), body = $('#toast-body'), card = $('#toast-card'), ic = $('#toast-ic');
  if (!box || !body) return;
  var m = String(msg == null ? '' : msg);
  var k = kind || (/مش |مش$|مقدرناش|جرّب تاني|جرب تاني|خطأ|مفيش|ناقص|لازم|مرفوض|غلط|فاضي|مقفول|راجع|اختار|ارفع|اكتب/.test(m) ? 'err' : 'ok');
  body.textContent = m;
  if (card) card.setAttribute('data-kind', k);
  if (ic) ic.innerHTML = (k === 'err'
    ? '<path d="M12 4.6 21 20H3z"/><path d="M12 10.2v4"/><path d="M12 17.1h.01"/>'
    : '<path d="M20 6.6 9.3 17.3 4 12"/>');
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { box.classList.remove('on'); }, 3200);
}
/* 1 طالب, 2 طالبين, 3 طلاب, 11 طالب */
function arCount(n, one, two, few, many) {
  n = Number(n) || 0;
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return few;
  return many;
}

function setTop(html) {
  var top = $('#app-top'), inn = $('#app-top-in');
  if (!html) { top.hidden = true; inn.innerHTML = ''; return; }
  top.hidden = false;
  inn.innerHTML = html;
}

function setTabs(items) {
  var nav = $('#app-tabs');
  if (!items || !items.length) { nav.hidden = true; nav.innerHTML = ''; return; }
  nav.hidden = false;
  nav.style.justifyContent = window.innerWidth <= 560 ? 'space-between' : '';
  nav.style.overflow = window.innerWidth <= 560 ? 'hidden' : '';
  nav.innerHTML = items.map(function (t) {
    var ic = t.icon ? '<svg class="tab-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + t.icon + '"/></svg>' : '';
    var compact = window.innerWidth <= 560;
    return '<button type="button" class="tab' + (t.on ? ' on' : '') + (t.icon ? ' has-ic' : '') + '" data-go="' + esc(t.href) + '" aria-label="' + esc(t.label) + '">' + ic + (compact ? '' : '<span>' + esc(t.label) + '</span>') +
      (t.n ? '<i class="tab-badge">' + t.n + '</i>' : '') + '</button>';
  }).join('');
  var onTab = nav.querySelector('.tab.on');
  if (onTab && window.innerWidth > 560 && nav.scrollWidth > nav.clientWidth + 4) {
    try { onTab.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
  }
}

/* one stream for everything a student should hear about. Each item is derived
   from the row it announces, so the notice and the thing always agree.
   Add a new kind by adding one push below; nothing else changes. */
function notifSeenKey(s) { return 'sahlahaly.notif.seen.' + s.id; }
function notifSeen(s) {
  try { return localStorage.getItem(notifSeenKey(s)) || ''; } catch (e) { return ''; }
}
function notifMarkSeen(s) {
  try { localStorage.setItem(notifSeenKey(s), nowISO()); } catch (e) {}
}
function stuNotifs(s) {
  if (!s) return [];
  var out = [];
  (db.subs || []).forEach(function (x) {
    if (x.studentId !== s.id || !x.releasedAt) return;
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    if (!w) return;
    var sc = (Number(x.autoScore) || 0) + (Number(x.shortScore) || 0) + (Number(x.teacherScore) || 0);
    out.push({ kind: 'grade', at: x.releasedAt, title: 'درجتك في ' + w.title,
      sub: sc + ' من ' + workMax(w), href: '#/student/' + (x.kind === 'exam' ? 'exam' : 'hw') + '/' + w.id });
  });
  (db.handouts || []).forEach(function (h) {
    if (h.teacherId !== s.teacherId) return;
    if (h.groupId && studentGroupIds(s).indexOf(h.groupId) < 0) return;
    out.push({ kind: 'handout', at: h.at, title: 'ملزمة جديدة: ' + (h.title || ''), sub: 'افتحها من الملازم', href: '#/student/handouts' });
  });
  (db.exams || []).forEach(function (e) {
    if (e.teacherId !== s.teacherId || !e.published || !workVisibleTo(e, s)) return;
    out.push({ kind: 'exam', at: e.createdAt || e.opensAt, title: 'امتحان: ' + e.title,
      sub: parseTS(e.opensAt) > new Date() ? 'يفتح ' + fmtShort(e.opensAt) : 'مفتوح دلوقتي', href: '#/student/exam/' + e.id });
  });
  (db.homeworks || []).forEach(function (h) {
    if (h.teacherId !== s.teacherId || !h.published || !workVisibleTo(h, s)) return;
    out.push({ kind: 'homework', at: h.createdAt || h.opensAt, title: 'واجب: ' + h.title,
      sub: parseTS(h.opensAt) > new Date() ? 'يفتح ' + fmtShort(h.opensAt) : 'مفتوح دلوقتي', href: '#/student/hw/' + h.id });
  });
  (db.announcements || []).forEach(function (a) {
    if (a.teacherId !== s.teacherId) return;
    if (a.groupId && studentGroupIds(s).indexOf(a.groupId) < 0) return;
    out.push({ kind: 'notice', at: a.at || a.createdAt, title: a.title || 'إعلان من المدرس', sub: a.body || '', href: '#/student/home' });
  });
  return out.filter(function (x) { return x.at; })
    .sort(function (a, b) { return byDate(b.at, a.at); }).slice(0, 40);
}
function notifUnread(s) {
  var seen = notifSeen(s);
  return stuNotifs(s).filter(function (x) { return !seen || String(x.at) > seen; }).length;
}
function notifIcon(kind) {
  return kind === 'grade' ? 'M9 12l2 2 4-4M4 4h16v16H4z'
    : kind === 'handout' ? 'M6 3h9l3 3v15H6zM9 9h6M9 13h6'
    : kind === 'exam' ? 'M7 3h10v18H7zM10 8h4M10 12h4'
    : kind === 'homework' ? 'M12 3v12M8 11l4 4 4-4M4 20h16'
    : 'M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6z';
}
function notifSheet() {
  var old = document.querySelector('.more-sheet');
  if (old) { old.parentNode.removeChild(old); return; }
  var s = getStudent(sess.id);
  var list = stuNotifs(s);
  var rows = list.length ? list.map(function (x) {
    return '<a class="ntf-row" href="' + esc(x.href) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + notifIcon(x.kind) + '"/></svg>' +
      '<span class="ntf-txt"><b>' + esc(x.title) + '</b>' + (x.sub ? '<i>' + esc(x.sub) + '</i>' : '') + '</span>' +
      '<span class="ntf-when">' + esc(fmtShort(x.at)) + '</span></a>';
  }).join('') : '<p class="muted-line" style="padding:14px">مفيش إشعارات لسه. أول ما المدرس ينزّل ملزمة أو يعتمد درجة، هتلاقيها هنا.</p>';
  var box = document.createElement('div');
  box.className = 'more-sheet';
  box.innerHTML = '<div class="ms-card" role="dialog" aria-label="الإشعارات">' +
    '<div class="ms-head"><b>الإشعارات</b><button type="button" class="ms-x" aria-label="اقفل">×</button></div>' +
    '<div class="ntf-list">' + rows + '</div></div>';
  box.addEventListener('click', function (e) {
    if (e.target === box || e.target.classList.contains('ms-x') || e.target.closest('.ms-x')) box.parentNode.removeChild(box);
  });
  document.body.appendChild(box);
  notifMarkSeen(s);
}

function studentMoreSheet() {
  var old = document.querySelector('.more-sheet');
  if (old) { old.parentNode.removeChild(old); return; }
  var items = (ui.sRest || []).map(function (x) {
    return '<a href="#/student/' + x[0] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="' + x[2] + '"/></svg><span>' + esc(x[1]) + '</span></a>';
  }).join('');
  var box = document.createElement('div');
  box.className = 'more-sheet';
  box.innerHTML = '<div class="ms-card" role="dialog" aria-label="المزيد">' +
    '<div class="ms-head"><b>المزيد</b><button type="button" class="ms-x" aria-label="اقفل">×</button></div>' +
    '<div class="ms-grid">' + items + '</div></div>';
  box.addEventListener('click', function (e) {
    if (e.target === box || e.target.classList.contains('ms-x') || e.target.closest('.ms-x')) box.parentNode.removeChild(box);
  });
  document.body.appendChild(box);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { toast('اتنسخ اللينك'); }, function () { toast(text); });
  } else {
    toast(text);
  }
}

function linkFor(teacher) {
  /* the short link a teacher puts on a card or sends a parent: /t/<slug>.
     The 404 handler on the host turns it into the app's teacher page. */
  return location.origin + '/t/' + encodeURIComponent(teacher.slug);
}

/* ---------- link code: generated from the name, editable ---------- */

var AR_WORDS = {
  'محمود':'mahmoud','محمد':'mohamed','احمد':'ahmed','أحمد':'ahmed','مصطفى':'mostafa','ابراهيم':'ibrahim','إبراهيم':'ibrahim',
  'عبد':'abd','الرحمن':'elrahman','الرحيم':'elrahim','الله':'allah','حسن':'hassan','حسين':'hussein','علي':'ali','عمر':'omar',
  'خالد':'khaled','كريم':'karim','سارة':'sara','ساره':'sara','فاطمة':'fatma','فاطمه':'fatma','نور':'nour','هبة':'heba','منى':'mona',
  'ياسمين':'yasmin','داليا':'dalia','مي':'mai','مريم':'mariam','سلمى':'salma','يوسف':'yousef','طارق':'tarek','هشام':'hisham',
  'شريف':'sherif','عمرو':'amr','هاني':'hany','رمضان':'ramadan','سعيد':'saeed','عاطف':'atef','سامي':'samy','تامر':'tamer',
  'وائل':'wael','نادر':'nader','مجدي':'magdy','صلاح':'salah','فتحي':'fathy','عادل':'adel','اشرف':'ashraf','أشرف':'ashraf',
  'عصام':'essam','حسام':'hossam','ضياء':'diaa','بلال':'belal','ايمن':'ayman','أيمن':'ayman','ياسر':'yasser','شعبان':'shaban',
  'مينا':'mina','بيشوي':'bishoy','كيرلس':'kerolos','ماري':'mary','مارينا':'marina','جورج':'george','جرجس':'girgis',
  'فيزياء':'physics','كيمياء':'chemistry','احياء':'biology','أحياء':'biology','رياضيات':'math','علوم':'science',
  'عربي':'arabic','عربية':'arabic','انجليزي':'english','إنجليزي':'english','انجليزى':'english','فرنساوي':'french',
  'فرنسية':'french','تاريخ':'history','جغرافيا':'geography','فلسفة':'philosophy','دراسات':'social','جيولوجيا':'geology',
  'نفس':'psychology','احصاء':'statistics','اقتصاد':'economics','الماني':'german','ألماني':'german','اسباني':'spanish',
  'ايطالي':'italian','حاسب':'it','ماث':'math'
};
var AR_MAP = { 'ا':'a','أ':'a','إ':'e','آ':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh','د':'d','ذ':'z','ر':'r',
  'ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n',
  'ه':'h','و':'w','ي':'y','ى':'a','ة':'a','ء':'','ئ':'e','ؤ':'o' };
var AR_SKIP = { 'أ.':1,'ا.':1,'د.':1,'م.':1,'أ':1,'ا':1,'د':1,'م':1,'و':1 };

function arWord(w) {
  var clean = w.replace(/[\u064B-\u0652\u0640]/g, '');
  if (AR_WORDS[clean]) return AR_WORDS[clean];
  var bare = clean.replace(/^ال/, '');
  if (AR_WORDS[bare]) return AR_WORDS[bare];
  var out = '';
  for (var i = 0; i < bare.length; i++) out += (AR_MAP[bare.charAt(i)] !== undefined ? AR_MAP[bare.charAt(i)] : '');
  return out.replace(/(.)\1+/g, '$1');
}

function slugify(name) {
  if (!name) return '';
  var parts = String(name).trim().split(/[\s,،\/\\|_\.]+/);
  var words = [];
  for (var i = 0; i < parts.length; i++) {
    var w = parts[i].trim();
    if (!w || AR_SKIP[w] === 1) continue;
    var latin = /^[A-Za-z0-9-]+$/.test(w) ? w.toLowerCase() : arWord(w);
    if (latin) words.push(latin);
    if (words.length >= 4) break;
  }
  var slug = words.join('-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return slug.slice(0, 30).replace(/-$/, '');
}

function codeBase() {
  return location.href.split('#')[0].split('?')[0].replace(/app\.html$/, '');
}

function previewHTML(code, auto) {
  code = String(code || '').trim().toLowerCase();
  if (!code) return '<span style="color:var(--muted)">لينك صفحتك هيظهر هنا أول ما تكتب الكود.</span>';
  if (!/^[a-z0-9-]{3,30}$/.test(code)) return '<span style="color:#f0a6d0">الكود بحروف إنجليزي صغيرة أو أرقام أو شرطة، من 3 لـ 30.</span>';
  return 'لينك صفحتك:<br>' +
    '<b dir="ltr" style="display:block;text-align:left;color:var(--text);font-weight:600;margin:2px 0 0;word-break:break-all">' + esc(codeBase() + '#/t/' + code) + '</b>' +
    (auto ? '<span style="color:var(--muted)">الكود اتولد من اسمك، وتقدر تغيره.</span>' : '');
}

function onInput(e) {
  var el = e.target;
  if (el && el.getAttribute && el.getAttribute('data-search')) {
    var box = document.querySelector(el.getAttribute('data-search'));
    if (box) {
      var q = (el.value || '').trim().toLowerCase();
      Array.prototype.forEach.call(box.querySelectorAll('[data-row]'), function (row) {
        var txt = (row.getAttribute('data-text') || '').toLowerCase();
        row.style.display = (!q || txt.indexOf(q) > -1) ? '' : 'none';
      });
    }
    return;
  }
  if (el && el.name === 'qcount' && el.form && el.form.getAttribute('data-form') === 'work-new') {
    var nQ = Math.floor(Number(el.value));
    if (isFinite(nQ) && nQ >= 1) syncQCards(el.form, Math.min(nQ, 100));
    return;
  }
  if (!el || !el.id) return;
  var form = el.form;
  if (!form || form.getAttribute('data-form') !== 'teacher-signup') return;
  var codeEl = form.querySelector('#code');
  var nameEl = form.querySelector('#name');
  if (!codeEl) return;
  if (el.id === 'name' && (codeEl.getAttribute('data-auto') === '1' || !codeEl.value.trim())) {
    codeEl.value = slugify(nameEl ? nameEl.value : '');
    ui.codeAuto = true;
    codeEl.setAttribute('data-auto', '1');
  } else if (el.id === 'code') {
    ui.codeAuto = codeEl.value.trim().toLowerCase() === slugify(nameEl ? nameEl.value : '');
    codeEl.setAttribute('data-auto', ui.codeAuto ? '1' : '0');
  } else {
    return;
  }
  var pv = document.getElementById('code-preview');
  if (pv) pv.innerHTML = previewHTML(codeEl.value, ui.codeAuto !== false);
}

/* ---------- router ---------- */

function routeParts() {
  var raw = (location.hash || '').replace(/^#\/?/, '');
  raw = raw.split('?')[0];
  return raw.split('/').filter(Boolean);
}

/* back from the gateway: the session in the URL says whether it landed */
function payReturnCheck() {
  var sid = '';
  try { sid = window.SZPay ? SZPay.returnedSession() : ''; } catch (e) { sid = ''; }
  if (!sid) return;
  try { history.replaceState(null, '', location.pathname + (location.hash || '')); } catch (e) {}
  SZPay.status(sid).then(function (s) {
    if (!s || s.error) return;
    if (s.status === 'paid') {
      toast('الدفع تم ✓ ' + Number(s.amount || 0).toFixed(0) + ' ج.م');
      if (sess && sess.role === 'student') {
        var st = getStudent(sess.id);
        if (st && typeof sbPullStudent === 'function') sbPullStudent(st).then(function () { render(); });
      }
      render();
    }
  });
}

function go(hash) {
  if (location.hash === hash) { render(); return; }
  location.hash = hash;
}

function applyPoweredBy() {
  if (!(window.szHidePowered)) return;
  var hide = false;
  if (sess && sess.role === 'teacher') {
    var t = getTeacher(sess.id);
    hide = !!(t && t.hidePowered);
  }
  if (hide) window.szHidePowered();
}

function render() {
  document.documentElement.classList.remove('pub-page');
  if (!/^#\/parent\/(home|login)/.test(location.hash || '')) document.body.classList.remove('p-shell');
  /* an old link or a missed tap that lands on #pv-reg means: open the form on the teacher page, never the dashboard */
  if (/^#\/?pv-reg\/?$/.test(location.hash)) {
    var lastT = '';
    try { lastT = sessionStorage.getItem('sahlahaly.lastT') || ''; } catch (e) {}
    if (lastT && teacherBySlug(lastT)) { ui.regOpen = true; document.documentElement.classList.add('reg-lock'); location.replace('#/t/' + lastT); return; }
  }
  var p = routeParts();
  var app = $('#app');
  /* a student on the pay page: is his teacher taking cards? */
  if (p[0] === 'student' && p[1] === 'pay' && sess && sess.role === 'student' && ui.payGwCfg === undefined) {
    var _gs = getStudent(sess.id);
    var _gt = _gs ? getTeacher(_gs.teacherId) : null;
    ui.payGwCfg = null;
    if (_gt && window.SZPay) {
      SZPay.config('teacher', _gt.id).then(function (c) { ui.payGwCfg = c || { enabled: false }; render(); });
    } else { ui.payGwCfg = { enabled: false }; }
  }
  ui.sticky = null;
  if (ui.statRoute !== location.hash) { ui.statRoute = location.hash; ui.statFilter = ''; }

  /* the lesson a student opened: get its real seat count, then draw again */
  if (p[0] === 'student' && p[1] === 'watch' && p[2] && !(db.seats || {})[p[2]]) {
    ui.seatTries = ui.seatTries || {};
    var _tries = ui.seatTries[p[2]] || 0;
    if (_tries < 4) {
      ui.seatTries[p[2]] = _tries + 1;
      sbLoadSeats([p[2]]).then(function (changed) {
        if (changed) render(); else setTimeout(function () { render(); }, 1200);
      });
    }
  }
  /* the lesson list shows the seat state too, so its seats come from the server as well */
  if (p[0] === 'student' && (p[1] === 'lessons' || p[1] === 'home') && sess && sess.role === 'student' && (ui.seatsAllTries || 0) < 4) {
    var _ids = (db.lessons || []).map(function (l) { return l.id; }).slice(0, 80);
    if (_ids.length) {
      ui.seatsAllTries = (ui.seatsAllTries || 0) + 1;
      sbLoadSeats(_ids).then(function (changed) { if (changed) render(); });
    }
  }

  // no session yet
  if (!p.length) {
    if (sess && sess.role === 'teacher') { location.replace('#/teacher/overview'); return; }
    if (sess && sess.role === 'student') { location.replace('#/student/home'); return; }
    location.href = '/teacher-join'; return;
  }

  // public page layout previews
  if (p[0] === 'tv') {
    setTop(''); setTabs(null);
    var vSlug = p[2] || '';
    if (!teacherBySlug(vSlug) && ui.pubTry !== vSlug) {
      ui.pubTry = vSlug;
      app.innerHTML = '<section class="t-card" style="margin:16px"><p class="muted-line" style="margin:0">بنجيب صفحة المدرس…</p></section>';
      sbPublicTeacher(vSlug).then(function () { render(); });
      return;
    }
    app.innerHTML = viewPublicVariant(vSlug, p[1] || 'a'); afterRender(); return;
  }

  // public teacher page
  if (p[0] === 't') {
    setTop(''); setTabs(null);
    var pubSlug = p[1] || '';
    if (!teacherBySlug(pubSlug) && ui.pubTry !== pubSlug) {
      ui.pubTry = pubSlug;
      app.innerHTML = '<section class="t-card" style="margin:16px"><p class="muted-line" style="margin:0">بنجيب صفحة المدرس…</p></section>';
      sbPublicTeacher(pubSlug).then(function () { render(); });
      return;
    }
    app.innerHTML = viewPublicTeacher(pubSlug); afterRender(); return;
  }

  /* the demo shortcuts are gone: an old link lands on a real login */
  if (p[0] === 'demo') { location.replace('#/teacher/login'); return; }
  if (p[0] === 'demo-student') { location.replace('#/student/login'); return; }

  if (p[0] === 'student' && sess && sess.role === 'student' && !getStudent(sess.id)) {
    /* first paint before the account is on this device: show progress once,
       and if the row really is gone say so instead of spinning forever */
    app.innerHTML = '<section class="t-card"><p class="muted-line" style="margin:0">' +
      (ui.stuMissing ? 'حسابك مش موجود على النظام دلوقتي. لو المدرس شالك، كلّمه. ولو ده غلط، سجّل خروج وجرّب تدخل تاني.' : 'بنجهّز حسابك…') +
      '</p>' + (ui.stuMissing ? '<div class="form-actions" style="margin-top:14px"><button type="button" class="btn btn-glass" data-act="logout">تسجيل خروج</button></div>' : '') + '</section>';
    if (sess.tok && !ui.stuMissing) {
      sbHydrateStudent().then(function (st) {
        if (st) { saveLocalOnly(); }
        else { ui.stuMissing = true; }
        render();
      }).catch(function () { ui.stuMissing = true; render(); });
    }
    return;
  }

  if (p[0] === 'teacher' && p[1] === 'signup') {
    /* one onboarding: the Google-gated page on the main site */
    location.replace('/teacher-join');
    return;
  }
  if (p[0] === 'teacher' && p[1] === 'login') {
    /* a device that already signed in goes straight in, no login screen */
    if (sess && sess.role === 'teacher' && sess.tok) { location.replace('#/teacher/overview'); return; }
    if (sess && sess.role === 'staff' && sess.tok) { location.replace('#/teacher/' + staffHome()); return; }
    setTop(''); setTabs(null);
    app.innerHTML = (p[1] === 'signup' ? viewTeacherSignup() : viewTeacherLogin()) + authNote();
    afterRender(); return;
  }
  if (p[0] === 'student' && p[1] === 'requested') {
    setTop(''); setTabs(null); app.innerHTML = viewRequested(); afterRender(); return;
  }
  if (p[0] === 'student' && (p[1] === 'signup' || p[1] === 'login' || p[1] === 'set-pass')) {
    setTop(''); setTabs(null);
    /* the teacher note under this says sign-in is Google-only with no password:
       on a student screen that reads as a contradiction, so it stays off */
    app.innerHTML = (p[1] === 'signup' ? viewStudentSignup() : p[1] === 'set-pass' ? viewStudentSetPass() : viewStudentLogin()) +
      '<section class="auth-note"><p>دخولك برقم موبايلك وكلمة السر اللي انت كتبتها. لو نسيتها، كلّم المدرس.</p></section>';
    afterRender(); return;
  }

  // teacher area
  if (p[0] === 'teacher') {
    if (!sess || (sess.role !== 'teacher' && sess.role !== 'staff')) { location.replace('#/teacher/login'); return; }
    var meT = getTeacher(sess.id);
    if (meT && !meT.demo && meT.accountStatus && meT.accountStatus !== 'active') {
      setTop(''); setTabs(null);
      app.innerHTML = viewAccountBlocked(meT);
      afterRender();
      return;
    }
    /* With a server answer, an ended subscription still opens the dashboard:
       his students and lessons keep working, publishing is what closes, and the
       banner explains it. Only when the server has not answered yet do we hold
       him on the waiting screen. */
    if (meT && !meT.demo && !planOf(meT).active && !(ENT && ENT.status)) {
      setTop(''); setTabs(null);
      app.innerHTML = viewTeacherPending(meT);
      afterRender();
      return;
    }
    var tab = p[1] || 'overview';
    if (sess.role === 'staff' && !staffAllowed(tab)) { location.replace('#/teacher/' + staffHome()); return; }
    ui.tab = tab;
    if (tab === 'staff' && SB.tok && Date.now() - (ui.staffPullAt || 0) > 5000) {
      ui.staffPullAt = Date.now();
      loadStaff(sess.id);
    }
    if (tab === 'requests' && SB.tok && Date.now() - (ui.reqPullAt || 0) > 5000) {
      ui.reqPullAt = Date.now();
      sbRest('students?select=*&teacher_id=eq.' + sess.id + '&subscription_state=eq.pending').then(function (r) {
        var rows = r.body || [], changed = false;
        rows.forEach(function (s) {
          var gname = ''; Object.keys(db.stageIds || {}).forEach(function (k) { if (db.stageIds[k] === s.stage_id) gname = k; });
          var hit = null; db.students.forEach(function (x) { if (x.id === s.id) hit = x; });
          if (hit) { if (hit.state !== s.subscription_state) { hit.state = s.subscription_state; changed = true; } }
          else {
            db.students.push(Object.assign({}, s.data || {}, { id: s.id, teacherId: s.teacher_id, name: s.name, phone: s.phone,
              guardianPhone: s.guardian_phone || '', grade: gname, pass: '', state: s.subscription_state }));
            changed = true;
          }
        });
        if (changed) { saveLocalOnly(); render(); }
      });
    }
    if (tab === 'student' && p[2]) { drawTeacherShell('students'); app.innerHTML = viewStudentFile(p[2]); afterRender(); return; }
    drawTeacherShell(tab);
    app.innerHTML = viewTeacher(tab) + (tab === 'overview' ? passkeyCard() : '');
    afterRender(); return;
  }

  // parent area: the same account as the student, a read-only door
  if (p[0] === 'parent') {
    if (p[1] === 'login') {
      document.body.classList.remove('s-shell'); document.body.classList.remove('p-shell');
      setTop(''); setTabs(null);
      app.innerHTML = viewParentLogin() + '<section class="auth-note"><p>ولي الأمر بيدخل برقم الطالب وكلمة السر بتاعته. الشاشة دي للعرض بس — مفيش حاجة بتتعدل منها.</p></section>';
      afterRender(); return;
    }
    if (!sess || sess.role !== 'parent') { location.replace('#/parent/login'); return; }
    if (!getStudent(sess.id)) { location.replace('#/parent/login'); return; }
    drawParentShell();
    app.innerHTML = viewParentHome();
    afterRender(); return;
  }

  // student area
  if (p[0] === 'student') {
    /* one account, one identity at a time: a parent session never renders the student shell */
    if (sess && sess.role === 'parent') { location.replace('#/parent/home'); return; }
    if (!sess || sess.role !== 'student') { location.replace('#/student/login'); return; }
    var stab = p[1] || 'home';
    ui.tab = stab;
    if (stab === 'exam' && p[2]) { drawStudentShell('work'); app.innerHTML = viewTakeExam(p[2]); afterRender(); return; }
    if (stab === 'hw' && p[2]) { drawStudentShell('work'); app.innerHTML = viewTakeHw(p[2]); afterRender(); return; }
    if (stab === 'watch' && p[2]) { drawStudentShell('lessons'); app.innerHTML = sWatch(p[2]); afterRender(); return; }
    drawStudentShell(stab);
    app.innerHTML = viewStudent(stab);
    afterRender(); return;
  }

  // chat (both roles)
  if (p[0] === 'chat' && p[1]) { location.replace(sess && sess.role === 'student' ? '#/student/home' : '#/teacher/announcements'); return; }
  if (false && p[0] === 'chat' && p[1]) {
    var threadId = decodeURIComponent(p.slice(1).join('/'));
    if (!sess) { location.replace('#/'); return; }
    if (sess.role === 'teacher' || sess.role === 'staff') {
      if (sess.role === 'staff' && !staffAllowed('chat')) { location.replace('#/teacher/' + staffHome()); return; }
      drawTeacherShell('chat'); app.innerHTML = viewThread(threadId, 'teacher');
    }
    else { drawStudentShell('chat'); app.innerHTML = viewThread(threadId, 'student'); }
    afterRender(); scrollThread(); return;
  }

  location.replace('#/');
}

/* ---------- schedule + calendar ---------- */

var DAY_NAMES = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function hhmm(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function dmy(d) { return d.getDate() + '/' + (d.getMonth() + 1); }

function groupSchedule(g) {
  if (!g) return null;
  var days = (g.days || []).slice().sort(function (a, b) { return a - b; });
  if (!days.length || !g.time) return null;
  return { days: days, time: g.time, duration: Number(g.duration || 90), place: g.place || '' };
}

function nextMeeting(g) {
  var sch = groupSchedule(g);
  if (!sch) return null;
  var now = new Date();
  var hm = sch.time.split(':');
  for (var i = 0; i < 15; i++) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, Number(hm[0] || 0), Number(hm[1] || 0), 0, 0);
    if (sch.days.indexOf(d.getDay()) < 0) continue;
    if (d.getTime() <= now.getTime()) continue;
    return d;
  }
  return null;
}

function scheduleText(g) {
  var sch = groupSchedule(g);
  if (!sch) return 'مفيش مواعيد';
  return sch.days.map(function (x) { return DAY_NAMES[x]; }).join(' و ') + ' · ' + sch.time;
}

function meetingText(g) {
  var n = nextMeeting(g);
  if (!n) return '';
  return DAY_NAMES[n.getDay()] + ' ' + dmy(n) + ' · ' + hhmm(n);
}

function icsStamp(d) {
  return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + '00Z';
}
function icsEsc(v) {
  return String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function icsFor(lesson, teacher) {
  var start = parseTS(lesson.startsAt);
  var end = new Date(start.getTime() + Number(lesson.duration || 60) * 60000);
  var loc = lesson.kind === 'centre' ? (lesson.location || '') : (lesson.streamUrl || '');
  var desc = lesson.desc || '';
  if (lesson.kind === 'live' && lesson.streamUrl) desc += (desc ? '\n' : '') + 'لينك البث: ' + lesson.streamUrl;
  if (lesson.kind === 'centre' && lesson.location) desc += (desc ? '\n' : '') + 'المكان: ' + lesson.location;
  var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sahlahaly//Teachers//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:' + lesson.id + '@sahlahaly', 'DTSTAMP:' + icsStamp(new Date()),
    'DTSTART:' + icsStamp(start), 'DTEND:' + icsStamp(end),
    'SUMMARY:' + icsEsc(lesson.title + (teacher ? ' — ' + teacher.name : '')),
    'LOCATION:' + icsEsc(loc), 'DESCRIPTION:' + icsEsc(desc),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(lesson.title), 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'];
  return lines.join('\r\n') + '\r\n';
}
function downloadIcs(lessonId) {
  var lesson = getLesson(lessonId);
  if (!lesson) return;
  var teacher = getTeacher(lesson.teacherId);
  var blob = new Blob([icsFor(lesson, teacher)], { type: 'text/calendar;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'sahlahaly-lesson.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  toast('نزل ملف الحصة، افتحه يضيفها للتقويم');
}

/* ---------- shared bits ---------- */

var PACKS = [
  { id: 'basic', name: 'أساسي', tag: 'للبداية', items: ['صفحة المدرس بلينك خاص', 'الحصص والملفات والكتب', 'الطلبة والحضور', 'شات مباشر مع الطالب'] },
  { id: 'pro', name: 'كامل', tag: 'حصص وامتحانات', items: ['كل اللي في الأساسي', 'الامتحانات والواجبات', 'تصحيح الأسئلة الموضوعية تلقائي', 'الدرجات والتقارير'] },
  { id: 'premium', name: 'بريميوم', tag: 'لمراحل كبيرة', items: ['كل اللي في الكامل', 'شات لكل مرحلة', 'الإعلانات', 'إشعارات الحصص والامتحانات'] }
];
function packName(id) { for (var i = 0; i < PACKS.length; i++) if (PACKS[i].id === id) return PACKS[i].name; return 'أساسي'; }

function errFor(name) {
  return ui.err[name] ? '<p class="err">' + esc(ui.err[name]) + '</p>' : '';
}
function field(opts) {
  var type = opts.type || 'text';
  var attrs = ' id="' + opts.name + '" name="' + opts.name + '"';
  if (opts.placeholder) attrs += ' placeholder="' + esc(opts.placeholder) + '"';
  if (opts.value !== undefined && opts.value !== null) attrs += ' value="' + esc(opts.value) + '"';
  if (opts.required) attrs += ' required';
  if (opts.min) attrs += ' minlength="' + opts.min + '"';
  if (opts.attrs) attrs += ' ' + opts.attrs;
  if (opts.type === 'datetime-local' || opts.type === 'date' || opts.type === 'number') attrs += '';
  var input = opts.textarea
    ? '<textarea' + attrs + '>' + esc(opts.value || '') + '</textarea>'
    : '<input type="' + type + '"' + attrs + ' />';
  return '<div class="field-block"><label for="' + opts.name + '">' + esc(opts.label) + (opts.required ? ' *' : '') + '</label>' + input + errFor(opts.name) + (opts.hint ? '<p class="fhint" style="font-size:.74rem;color:var(--muted);margin:0">' + esc(opts.hint) + '</p>' : '') + '</div>';
}
function selectField(opts) {
  var html = '<div class="field-block"><label for="' + opts.name + '">' + esc(opts.label) + (opts.required ? ' *' : '') + '</label><select class="inp" id="' + opts.name + '" name="' + opts.name + '"' + (opts.required ? ' required' : '') + '>';
  html += '<option value="">' + esc(opts.empty || 'اختار') + '</option>';
  opts.options.forEach(function (o) {
    html += '<option value="' + esc(o.value) + '"' + (o.value === opts.value ? ' selected' : '') + '>' + esc(o.label) + '</option>';
  });
  html += '</select>' + errFor(opts.name) + '</div>';
  return html;
}
function photoPicker(id, current, label, optional) {
  return '<div class="field-block"><label>' + esc(label) + (optional ? '' : ' *') + '</label>' +
    '<div class="thumb-upload">' +
      '<img id="' + id + '-preview" src="' + esc(current || '') + '" alt="" style="' + (current ? '' : 'display:none') + '" />' +
      '<label class="btn btn-glass btn-sm" for="' + id + '">' + (current ? 'غيّر الصورة' : 'ارفع صورتك') + '</label>' +
      '<input type="file" id="' + id + '" accept="image/*" data-img="' + id + '" />' +
    '</div>' +
    '<input type="hidden" name="' + id + '" id="' + id + '-val" value="' + esc(current || '') + '" />' +
    '<p style="font-size:.74rem;color:var(--muted);margin:2px 0 0">صورة واضحة، بتتصغّر تلقائي عشان النظام يفضل سريع.</p>' +
    errFor(id) +
  '</div>';
}
function mediaSlot(id, current, label, kind) {
  var cls = kind === 'photo' ? 'mb-photo' : kind === 'logo' ? 'mb-logo' : 'mb-cover';
  return '<div class="media-slot' + (kind === 'cover' ? ' mr-cover' : '') + '">' +
    '<div class="media-box ' + cls + '">' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M4 16l4.5-5 3.5 4 2.5-3 5 4"/></svg>' +
      '<img id="' + id + '-preview" src="' + esc(current || '') + '" alt="" style="' + (current ? '' : 'display:none') + '" />' +
    '</div>' +
    '<span class="mr-label">' + esc(label) + '</span>' +
    '<label class="btn btn-glass btn-sm" for="' + id + '">' + (current ? 'غيّر الصورة' : 'ارفع صورة') + '</label>' +
    '<input type="file" id="' + id + '" accept="image/*" data-img="' + id + '" style="display:none" />' +
    '<input type="hidden" name="' + id + '" id="' + id + '-val" value="' + esc(current || '') + '" />' +
  '</div>';
}
function fileSlot(id, label, hint, currentId, extraAttr) {
  var f = currentId === 'proof' ? { name: 'صورة التحويل جاهزة', size: 0 } : getFile(currentId);
  return '<div class="field-block"><label>' + esc(label) + '</label>' +
    '<div class="upload">' +
      '<label class="btn btn-glass btn-sm" for="' + id + '">ارفع ملف</label>' +
      '<input type="file" id="' + id + '" data-file="' + id + '"' + (extraAttr ? ' ' + extraAttr : '') + ' accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.txt" />' +
      '<span class="fname" id="' + id + '-name">' + (f ? esc(f.name) + (f.size ? ' · ' + fmtSize(f.size) : '') : 'مفيش ملف') + '</span>' +
    '</div>' +
    '<input type="hidden" name="' + id + '" id="' + id + '-val" value="' + esc(currentId || '') + '" />' +
    '<p style="font-size:.74rem;color:var(--muted);margin:2px 0 0">' + esc(hint || 'PDF أو صورة، لحد 1.5 ميجا') + '</p>' +
  '</div>';
}
/* paper answers arrive as a photo of the sheet: one button opens the camera
   straight away, the other picks a file that is already on the phone */
function answerSlot(label, hint) {
  return '<div class="field-block">' + (label ? '<label>' + esc(label) + '</label>' : '') +
    '<div class="upload upload-answer">' +
      '<label class="btn btn-solid btn-sm" for="answerCam">صوّر الورقة</label>' +
      '<input type="file" id="answerCam" data-file="answerFile" accept="image/*" capture="environment" style="display:none" />' +
      '<label class="btn btn-glass btn-sm" for="answerFile">ارفع ملف</label>' +
      '<input type="file" id="answerFile" data-file="answerFile" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" />' +
      '<span class="fname" id="answerFile-name">مفيش ملف</span>' +
    '</div>' +
    '<input type="hidden" name="answerFile" id="answerFile-val" value="" />' +
    (hint ? '<p style="font-size:.74rem;color:var(--muted);margin:2px 0 0">' + esc(hint) + '</p>' : '') +
  '</div>';
}
function noteBox(text, warn) {
  return '<div class="note' + (warn ? ' warn' : '') + '"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16.4" r=".9" fill="currentColor"/></svg><span>' + text + '</span></div>';
}
function emptyBox(title, body) {
  return '<div class="empty"><b>' + esc(title) + '</b>' + esc(body || '') + '</div>';
}

/* ---------- gate ---------- */

function viewGate() {
  var t = teacherBySlug('mahmoud-physics');
  return '' +
  '<section class="t-card" style="text-align:center;padding:26px 18px">' +
    '<p class="kicker" style="justify-content:center">سهلها لي · نظام المدرسين</p>' +
    '<h2 style="font-size:clamp(1.5rem,5vw,2rem);margin:10px 0 8px;line-height:1.35">نظامك كمدرس، <span style="background:linear-gradient(100deg,#6ea8ff,#a78bfa 50%,#f0a6d0);-webkit-background-clip:text;background-clip:text;color:transparent">جاهز من أول حصة</span></h2>' +
    '<p style="color:var(--muted);font-size:.92rem;max-width:44ch;margin:0 auto 18px">صفحة باسمك، حصص وملفات، امتحانات وواجبات، طلبة وحضور ودرجات، وشات. كله من الموبايل.</p>' +
    '<div class="hero-cta" style="justify-content:center">' +
      '<a class="btn btn-solid" href="#/teacher/signup">سجّل كمدرس</a>' +
      '<a class="btn btn-glass" href="#/student/login">أنا طالب</a>' +
      '<a class="btn btn-glass" href="#/parent/login">دخول ولي الأمر</a>' +
    '</div>' +
  '</section>' +
  noteBox('البيانات بتتحفظ على السيرفر: صفحة المدرس وحصصه وطلبه بيتفتحوا من أي جهاز.');
}

/* ---------- teacher signup / login ---------- */

var WIZ_ORDER = [5, 1, 2, 3, 4, 6];

function viewTeacherSignup() {
  var d = ui.draft || {};
  var dstep = ui.wizStep || 1;
  var step = WIZ_ORDER[dstep - 1] || 1;
  var stages = ui.wizStages || (d.stages ? String(d.stages).split('|').filter(Boolean) : []);
  var steps = ['الباقة', 'بياناتك', 'المراحل', 'صورتك والكفر', 'بيانات الدفع', 'دفع الاشتراك'];
  var dots = '<div class="wiz-dots">' + steps.map(function (x, n) {
    var k = n + 1;
    return '<span class="wiz-dot' + (k === dstep ? ' on' : k < dstep ? ' done' : '') + '"><i>' + k + '</i><b>' + esc(x) + '</b></span>';
  }).join('') + '</div>';
  var code = d.code || autoSlug(d.name || '');

  var body = '';
  if (step === 6) {
    var chosen = PLANS.filter(function (x) { return x.key === (d.planKey || 'p30'); })[0] || PLANS[0];
    var tr6 = (window.SAH && window.SAH.settings && window.SAH.settings.transfer) || {};
    body += '<div data-step="6">' +
      '<p class="muted-line" style="margin:0 0 12px">حوّل ' + chosen.monthly + ' ج.م لباقة ' + chosen.cap + ' طالب، وارفع صورة التحويل. أول ما نتأكد منه نظامك بيفتح.</p>' +
      transferBox(tr6) +
      '<div class="field-block" style="margin-top:12px"><label for="wiz-receipt">صورة التحويل</label>' +
        '<input type="file" id="wiz-receipt" accept="image/*,application/pdf" data-receipt="1" />' +
        '<p class="muted-line" id="wiz-receipt-name" style="margin:6px 0 0">' +
          (ui.receiptFile ? 'الملف جاهز: ' + esc(ui.receiptFile.name) : 'صورة من التحويل أو إشعار إنستاباي.') + '</p>' +
      '</div>' +
    '</div>';
  }
  if (step === 1) {
    body += '<div data-step="1">' +
      '<div class="form-grid2">' +
        field({ name: 'name', label: 'الاسم زي ما الطلبة تعرفه', placeholder: 'أ. محمود عبد الرحمن', value: d.name || '', required: true, min: 3 }) +
        field({ name: 'subject', label: 'المادة', placeholder: 'فيزياء', value: d.subject || '', required: true }) +
        field({ name: 'phone', label: 'رقم الموبايل', placeholder: '01xxxxxxxxx', value: d.phone || '', required: true, hint: 'الطالب بيتواصل عليه، وهو رقم حسابك.' }) +
        field({ name: 'email', label: 'الإيميل', type: 'email', placeholder: 'you@mail.com', value: d.email || '', required: true, hint: 'بيتسجل معاك، ومفيش رسايل بتتبعت منه في النسخة دي.' }) +
      '</div>' +
      '<div class="form-grid2">' +
        field({ name: 'password', label: 'كلمة السر', type: 'password', required: true, min: 6, hint: '6 حروف أو أرقام على الأقل.' }) +
        field({ name: 'password2', label: 'كلمة السر تاني', type: 'password', required: true }) +
      '</div>' +
    '</div>';
  }
  if (step === 2) {
    body += '<div data-step="2">' +
      '<p class="muted-line" style="margin:0 0 12px">اكتب المرحلة اللي بتدرّسها (زي «تالتة ثانوي»)، واضغط + لو بتدرّس أكتر من مرحلة.</p>' +
      '<div class="stage-add-row">' +
        '<input type="text" id="wiz-stage-input" placeholder="تالتة ثانوي" />' +
        '<button type="button" class="btn btn-solid btn-sm" data-act="wiz-stage-add">+</button>' +
      '</div>' +
      '<div class="stage-chips">' + (stages.length ? stages.map(function (x, k) {
        return '<span class="pill">' + esc(x) + ' <button type="button" class="chip-x" data-act="wiz-stage-del" data-i="' + k + '">×</button></span>';
      }).join(' ') : '<p class="fhint" style="margin:0">لسه مفيش مراحل.</p>') + '</div>' +
      '<input type="hidden" name="stages" value="' + esc(stages.join('|')) + '" />' +
    '</div>';
  }
  if (step === 3) {
    body += '<div data-step="3">' +
      photoPicker('t-photo', d['t-photo'] || '', 'صورتك') +
      photoPicker('t-cover', d['t-cover'] || '', 'صورة الكفر') +
    '</div>';
  }
  if (step === 4) {
    body += '<div data-step="4">' +
      '<p class="muted-line" style="margin:0 0 12px">الطرق اللي الطلبة بيحولوا عليها. اكتب اللي بتستخدمه، وسيبه فاضي لو مش عايزه.</p>' +
      '<div class="form-grid2">' +
        field({ name: 'bank', label: 'تحويل بنكي', placeholder: 'البنك الأهلي — 1234567890', value: d.bank || '' }) +
        field({ name: 'instapay', label: 'إنستا باي', placeholder: 'name@instapay', value: d.instapay || '' }) +
        field({ name: 'wallet', label: 'محفظة إلكترونية', placeholder: '01xxxxxxxxx', value: d.wallet || '' }) +
        field({ name: 'fawry', label: 'كود فوري', placeholder: '778899', value: d.fawry || '' }) +
      '</div>' +
      '<p class="fhint">الطالب بيشوف الطرق دي في تاب الدفع، وبيبعت صورة التحويل، وإنت بتأكدها.</p>' +
    '</div>';
  }
  if (step === 5) {
    /* per-lesson basis: registering is free, the money is per lesson after that */
    if (String(d.pkg || '') === 'perLesson') {
      body += '<div data-step="5">' +
        '<div class="note"><span>التسجيل مجاني على نظام الحصة. سعر كل حصة بيتدفع لوحده، والمدرس بيفتح الحصة أول ما يأكد التحويل.</span></div>' +
        '<p class="fhint">مفيش تحويل مطلوب دلوقتي. أول ما تختار حصة هتلاقي سعرها وزرار الدفع في صفحة الحصص.</p>' +
      '</div>';
      return body;
    }
    body += '<div data-step="5">' +
      '<p class="muted-line" style="margin:0 0 12px">اختار الباقة، والحساب بيفتح بعدها. الفرق الوحيد بين الباقات عدد الطلاب.</p>' +
      '<div class="plan-rail">' + PLANS.map(function (x) {
        return '<label class="plan-card' + ((d.planKey || 'p30') === x.key ? ' on' : '') + '">' +
          '<input type="radio" name="planKey" value="' + x.key + '"' + ((d.planKey || 'p30') === x.key ? ' checked' : '') + ' style="position:absolute;opacity:0" />' +
          '<b>' + x.cap + ' طالب</b>' + (x.sub ? '<span class="plan-sub">' + x.sub + '</span>' : '') +
          '<div class="plan-price"><b>' + x.monthly + '</b><span>ج.م / شهر</span></div>' +
          '<div class="plan-year">أو ' + x.yearly + ' ج.م في السنة (عشر شهور)</div>' +
        '</label>';
      }).join('') + '</div>' +
      '<p class="fhint">الدفع بيتحول لصاحب النظام، والتفعيل يدوي بعد ما التحويل يتشاف.</p>' +
      '<div class="note" style="margin-top:14px"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16.4" r=".9" fill="currentColor"/></svg><span>حسابك هيتفتح على السيرفر، وتقدر تدخل من أي جهاز. صفحتك للطلبة بتتقري من نفس المكان.</span></div>' +
    '</div>';
  }

  return '' +
  '<section class="t-card">' +
    '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:.86rem"><a href="#/teacher/login" style="color:var(--text)">عندي حساب، ادخل</a></div>' +
    '<h2 style="font-size:1.35rem;margin:10px 0 4px">سجّل كمدرس</h2>' +
    '<p style="color:var(--muted);font-size:.86rem;margin:0 0 10px">خمس خطوات، والحساب بيفتح في الآخر.</p>' +
    '<p class="warn-line" style="margin:0 0 12px">حسابك وبياناتك بيتحفظوا على السيرفر، فتقدر تدخل من أي جهاز. جرّب ببيانات تجريبية لحد ما تبدأ بطلبتك الحقيقيين.</p>' +
    dots +
    '<form data-form="teacher-signup" novalidate>' +
      body +
      errFor('signup') +
      '<div class="form-actions wiz-actions">' +
        (dstep > 1 ? '<button type="button" class="btn btn-glass" data-act="wiz-back">السابق</button>' : '') +
        (dstep < WIZ_ORDER.length ? '<button type="button" class="btn btn-solid" data-act="wiz-next">التالي</button>'
                  : '<button class="btn btn-solid" type="submit">افتح نظامي</button>') +
      '</div>' +
    '</form>' +
  '</section>' +
  noteBox('حسابك محفوظ على السيرفر. ادخل من أي جهاز برقم موبايلك وكلمة السر.');
}

function autoSlug(name) {
  var base = slugify(name) || String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
  if (!base || base.length < 3) base = 'teacher';
  var code = base, n = 1;
  while (teacherBySlug(code)) { code = base + '-' + (++n); }
  return code;
}

function viewTeacherLogin() {
  var body = '';
  if (ui.emailCode) {
    body = EMAIL_CODE_READY
      ? '<div class="email-code">' +
          '<div class="field-block"><label for="ec-email">الإيميل</label>' +
            '<input type="email" id="ec-email" placeholder="you@mail.com" value="' + esc(ui.emailTo || '') + '" />' +
          '</div>' +
          (ui.codeSent
            ? '<div class="field-block"><label for="ec-code">الكود اللي وصلك</label>' +
                '<input type="text" id="ec-code" inputmode="numeric" placeholder="123456" /></div>' +
              '<div class="form-actions"><button type="button" class="btn btn-solid" data-act="email-code-check">دخول</button></div>'
            : '<div class="form-actions"><button type="button" class="btn btn-solid" data-act="email-code-send">ابعتلي لينك الدخول</button></div>' +
              '<p class="fhint">هيوصلك على الإيميل لينك، تدوس عليه ويدخلك على طول. ولو الرسالة فيها كود ٦ أرقام، اكتبه في الخانة اللي بعدها.</p>') +
          errFor('emailcode') +
        '</div>'
      : '<div class="email-code"><p class="muted-line" style="margin:0">الوصول بالإيميل لسه مش متفعّل. استخدم جوجل دلوقتي، وهنفتح الوصول بالإيميل قريب.</p></div>';
  }
  return '' +
  (ui.expired ? '<div class="note"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg><span>انتهت الجلسة، فسجّل الدخول تاني عشان شغلك يتحفظ على السيرفر. اللي على الجهاز ده لسه زي ما هو.</span></div>' : '') +
  '<section class="t-card">' +
    '<a href="#/" style="font-size:.8rem;color:var(--muted)">→ رجوع</a>' +
    '<h2 style="font-size:1.35rem;margin:10px 0 4px">دخول المدرس</h2>' +
    '<p style="color:var(--muted);font-size:.86rem;margin:0 0 16px">بجوجل، أو بإيميلك العادي — مفيش كلمة سر ومفيش إيميل إجباري.</p>' +
    '<div id="gsi-btn" class="gsi-wrap"></div>' +
    '<p class="muted-line" id="gsi-hint" style="margin:10px 0 0">الدخول بجوجل بيتظبط دلوقتي. جرّب بعد شوية.</p>' +
    '<p style="margin:12px 0 0"><button type="button" data-act="email-code-toggle" style="background:none;border:0;padding:0;font:inherit;font-size:.84rem;color:#9fb2d6;text-decoration:underline;text-underline-offset:3px;cursor:pointer">استخدام إيميل تاني</button></p>' +
    '<button type="button" class="btn btn-glass" id="passkey-btn" data-act="passkey-signin" hidden style="margin-top:10px">ادخل بالبصمة أو الوجه</button>' +
    errFor('login') +
    (ui.emailCode ? body : '') +
  '</section>' +
  '<section class="t-card"><p style="margin:0;font-size:.86rem;color:var(--muted)">لو عندك حساب قديم على النظام ده، ادخل بنفس حساب جوجل اللي هتستخدمه وهنربطه بشغلك.</p></section>';
}

/* ---------- student signup / login ---------- */

function hashQuery() {
  var h = location.hash || '';
  var i = h.indexOf('?');
  if (i < 0) return {};
  var out = {};
  h.slice(i + 1).split('&').forEach(function (kv) {
    if (!kv) return;
    var p = kv.split('=');
    out[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
  });
  return out;
}

function viewStudentSignup() {
  var q = hashQuery();
  var code = q.t || (ui.draft && ui.draft.code) || '';
  var teacher = code ? teacherBySlug(code) : null;

  if (!teacher) {
    return '<section class="t-card">' +
      '<a href="' + backHref() + '" class="back-link">→ رجوع</a>' +
      '<h2 class="view-title">سجّل كطالب</h2>' +
      '<p class="muted-line">المدرس بيبعتلك لينك صفحته، والكود هو الجزء اللي بعد #/t/ في اللينك.</p>' +
      '<form data-form="find-teacher" novalidate style="margin-top:12px">' +
        field({ name: 'code', label: 'كود المدرس', placeholder: 'mahmoud-physics', value: code, required: true }) +
        errFor('code') +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">كمّل التسجيل</button></div>' +
      '</form>' +
    '</section>';
  }

  return '<section class="t-card teacher-strip">' +
      '<img class="avatar lg" src="' + esc(teacher.photo || 'img/avatar-blank.svg') + '" alt="" />' +
      '<div class="grow"><b>' + esc(teacher.name) + '</b><p>' + esc(teacher.subject) + ' · ' + esc(teacher.stage) + '</p></div>' +
      '<a class="btn btn-glass btn-sm" href="#/t/' + esc(teacher.slug) + '">صفحته</a>' +
    '</section>' +
    '<section class="t-card">' +
      '<h2 class="view-title">سجّل مع ' + esc(teacher.name) + '</h2>' +
      noteBox('طلبك بيروح للمدرس على السيرفر وهو بيقبله من عنده. الامتحانات والواجبات والدرجات والشات لسه بتشتغل على الجهاز في النسخة دي.') +
      '<div style="margin-top:14px">' + studentRegisterForm(teacher, ui.draft || {}) + '</div>' +
    '</section>';
}
function authNote() {
  return '<section class="auth-note"><p>الدخول بجوجل بس، ومفيش كلمة سر تتحفظ أو تتنسي. نفس حساب جوجل بيفتح نظامك من أي جهاز، ولو حصلت مشكلة كلّمنا على واتساب.</p></section>';
}

function viewRequested() {
  return '<section class="t-card req-done">' +
    '<div class="req-tick">✓</div>' +
    '<h2 class="view-title" style="text-align:center">طلبك اتبعت للمدرس</h2>' +
    '<p class="muted-line" style="text-align:center">المدرس هيراجع طلبك، ولما يقبله هتقدر تدخل برقمك وكلمة السر اللي كتبتها.</p>' +
    noteBox('الطلب اترفع على السيرفر، فالمدرس هيشوفه من أي جهاز.') +
    '<div class="form-actions" style="justify-content:center">' +
      '<a class="btn btn-solid btn-sm" href="#/student/login">تسجيل الدخول</a>' +
      '<a class="btn btn-glass btn-sm" href="' + backHref() + '">رجوع لصفحة المدرس</a></div>' +
  '</section>';
}

function viewParentLogin() {
  return '<section class="t-card">' +
    '<a href="' + backHref() + '" style="font-size:.8rem;color:var(--muted)">→ رجوع</a>' +
    '<h2 style="font-size:1.35rem;margin:10px 0 4px">دخول ولي الأمر</h2>' +
    '<p style="color:var(--muted);font-size:.86rem;margin:0 0 16px">برقم ابنك اللي سجل بيه وكلمة السر بتاعته. بتشوف تقدمه وحضوره ودرجاته وإجاباته، ومش بتعدّل حاجة.</p>' +
    '<form data-form="parent-login" novalidate>' +
      field({ name: 'phone', label: 'رقم موبايل الطالب', placeholder: '01xxxxxxxxx', required: true }) +
      field({ name: 'password', label: 'كلمة السر بتاعته', type: 'password', required: true }) +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">دخول</button>' +
      '<a class="btn btn-glass" href="#/student/login">أنا الطالب نفسه</a></div>' +
    '</form>' +
  '</section>';
}

function drawParentShell() {
  var s = getStudent(sess.id);
  var t = getTeacher(s.teacherId);
  document.body.classList.remove('s-shell');
  document.body.classList.add('p-shell');
  setTop(
    '<a class="brand" href="#/parent/home" aria-label="سهلها لي"><img class="brand-mark" src="../assets/logo-256.png" alt="" /></a>' +
    '<div class="who">' + avatarInitials(s.name) + (s.photo ? '<img class="who-img" src="' + esc(s.photo) + '" alt="" onerror="this.remove()" />' : '') +
      '<div class="txt"><b>' + esc(s.name) + '</b><span>ولي أمر' + (t ? ' · ' + esc(t.subject || '') : '') + '</span></div></div>' +
    '<div class="spacer"></div>' +
    '<span class="pill ok" style="margin-inline-end:8px">عرض فقط</span>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="parent-logout">خروج</button>'
  );
  setTabs(null);
}

function pRing(pct, label, note, tone, unit, fillPct) {
  var p = Math.max(0, Math.min(100, Number(pct) || 0));
  var fill = (fillPct === undefined || fillPct === null) ? p : Math.max(0, Math.min(100, Number(fillPct) || 0));
  var u = unit === undefined ? '%' : unit;
  return '<div class="p-ring tone-' + esc(tone || 'blue') + '" data-pct="' + p + '" data-fill="' + fill + '">' +
    '<svg viewBox="0 0 76 76" aria-hidden="true"><circle class="p-rbg" cx="38" cy="38" r="32"/>' +
    '<circle class="p-rfg" cx="38" cy="38" r="32"/></svg>' +
    '<div class="p-rval"><b>' + (pct === null || pct === undefined ? '—' : p) + '<i>' + esc(u) + '</i></b></div>' +
    '<span class="p-rlbl">' + esc(label) + '</span>' +
    (note ? '<i class="p-rnote">' + esc(note) + '</i>' : '') +
  '</div>';
}

/* the rings fill and their numbers count up once, on entry */
function pAnimate() {
  var rings = document.querySelectorAll('.p-shell .p-ring[data-pct]');
  if (!rings.length) return;
  var C = 2 * Math.PI * 32;
  Array.prototype.forEach.call(rings, function (el, i) {
    var pct = Number(el.getAttribute('data-pct')) || 0;
    var fillP = Number(el.getAttribute('data-fill'));
    if (isNaN(fillP)) fillP = pct;
    var fg = el.querySelector('.p-rfg');
    if (fg) {
      fg.style.strokeDasharray = C;
      fg.style.strokeDashoffset = C;
      setTimeout(function () { fg.style.strokeDashoffset = C * (1 - fillP / 100); }, 60 + i * 90);
    }
    var num = el.querySelector('.p-rval b');
    if (!num) return;
    var suffix = num.querySelector('i');
    var start = null;
    var step = function (ts) {
      if (!start) start = ts;
      var k = Math.min(1, (ts - start) / 900);
      var eased = 1 - Math.pow(1 - k, 3);
      num.firstChild.nodeValue = String(Math.round(pct * eased));
      if (k < 1) requestAnimationFrame(step);
    };
    num.firstChild.nodeValue = '0';
    if (suffix && !suffix.textContent) suffix.textContent = '%';
    setTimeout(function () { requestAnimationFrame(step); }, 60 + i * 90);
  });
}

/* one row that reads at 390 and at 1440: nothing to scroll sideways */
function pRow(title, sub, right, lines) {
  return '<div class="p-row"><div class="p-main"><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' +
    (right || '') + '</div>' +
    (lines && lines.length ? '<div class="p-lines">' + lines.map(function (l) {
      return '<div><span>' + esc(l[0]) + '</span><b>' + l[1] + '</b></div>';
    }).join('') + '</div>' : '');
}

/* what a parent came to see, from the same records the student portal reads */
function viewParentHome() {
  var s = getStudent(sess.id);
  if (!s) return emptyBox('مفيش حساب', '');
  var t = getTeacher(s.teacherId);
  var lessons = sLessonsVisible(s);
  var past = lessons.filter(function (l) { return parseTS(l.startsAt) < new Date(); })
    .sort(function (a, b) { return byDate(b.startsAt, a.startsAt); });
  var upcoming = lessons.filter(function (l) { return parseTS(l.startsAt) > new Date(); })
    .sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var attended = past.filter(function (l) { return !!attendanceFor(l.id, s.id); }).length;
  var attPct = past.length ? Math.round(attended / past.length * 100) : 0;
  var last = past[0];
  var lastAtt = last ? attendanceFor(last.id, s.id) : null;
  var missed = past.filter(function (l) { return !attendanceFor(l.id, s.id); }).length;
  var subs = db.subs.filter(function (x) { return x.studentId === s.id; });
  var got = 0, max = 0;
  subs.forEach(function (x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    if (!w) return;
    got += Number(x.autoScore || 0) + Number(x.teacherScore || 0);
    max += (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
  });
  var avgPct = max ? Math.round(got / max * 100) : null;

  var hero = '<section class="p-hero">' +
    '<div class="p-glow"></div>' +
    '<div class="p-ava">' + (s.photo ? '<img src="' + esc(s.photo) + '" alt="" />' : avatarInitials(s.name)) + '</div>' +
    '<div class="p-hero-txt"><h2>' + esc(s.name) + '</h2>' +
      '<p>' + esc(s.grade || '') + (t ? ' · ' + esc(t.name) + ' · ' + esc(t.subject || '') : '') + '</p>' +
      '<span class="p-chip">عرض فقط</span></div>' +
  '</section>';

  var rings = '<section class="p-rings">' +
    pRing(attPct, 'نسبة الحضور', attended + ' من ' + past.length + ' حصة', 'blue') +
    pRing(missed, 'حصص غاب عنها', past.length ? 'من ' + past.length + ' حصة' : 'لسه مفيش حصص', 'amber', 'حصة', past.length ? Math.round(missed / past.length * 100) : 0) +
    pRing(avgPct === null ? 0 : avgPct, 'متوسط الدرجات', max ? got + ' من ' + max : 'لسه مفيش درجات', 'violet') +
    pRing(upcoming.length, 'حصص جاية', upcoming[0] ? fmtShort(upcoming[0].startsAt) : 'مفيش في الجدول', 'green', 'حصة', Math.min(100, upcoming.length * 25)) +
  '</section>';

  var lastCard = '<section class="p-card p-last ' + (lastAtt ? 'is-good' : 'is-warn') + '">' +
    '<div class="p-last-top"><span class="p-state">' + (last ? (lastAtt ? 'حضر' : 'غاب') : '—') + '</span>' +
      '<span class="p-last-lbl">آخر حصة</span></div>' +
    (last ? '<h3>' + esc(last.title) + '</h3><p>' + esc(fmtShort(last.startsAt)) + '</p>'
          : '<h3>لسه محصلش حصة</h3><p>أول ما تبدأ الحصص، هتلاقي هنا آخر حصة وحالته فيها.</p>') +
    (upcoming[0] ? '<div class="p-next"><span>الحصة الجاية</span><b>' + esc(upcoming[0].title) + '</b><i>' + esc(fmtShort(upcoming[0].startsAt)) + '</i></div>' : '') +
  '</section>';

  var attRows = past.slice(0, 12).map(function (l) {
    var a = attendanceFor(l.id, s.id);
    return pRow(l.title, fmtShort(l.startsAt), '<span class="p-pill ' + (a ? 'ok' : 'warn') + '">' + (a ? (a.status === 'late' ? 'متأخر' : 'حضر') : 'غاب') + '</span>');
  }).join('');
  var attCard = '<section class="p-card"><h3 class="p-h">الحضور والغياب</h3>' +
    (past.length ? attRows : '<p class="p-empty">أول ما تبدأ الحصص، الحضور هيظهر هنا.</p>') +
  '</section>';

  var gradeRows = subs.map(function (x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    if (!w) return '';
    var auto = Number(x.autoScore) || 0;
    var teach = (x.teacherScore === null || x.teacherScore === undefined || x.teacherScore === '') ? null : (Number(x.teacherScore) || 0);
    var maxAuto = Number(x.maxAuto);
    var total = (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
    var essayPoints = (w.questions || []).filter(function (q) { return q.type === 'essay'; }).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
    return pRow(w.title, (x.kind === 'exam' ? 'امتحان' : 'واجب') + ' · ' + fmtShort(x.submittedAt),
      '<b class="p-score">' + (auto + (teach || 0)) + '<i>/' + total + '</i></b>', [
        ['موضوعي', auto + ' / ' + (isNaN(maxAuto) || !maxAuto ? '—' : maxAuto)],
        ['مقالي', essayPoints ? (teach === null ? '<span class="p-pill warn">مستني</span>' : teach + ' / ' + essayPoints) : '—']
      ]);
  }).join('');
  var gradesCard = '<section class="p-card"><h3 class="p-h">الدرجات</h3>' +
    (gradeRows || '<p class="p-empty">لما يسلّم امتحان أو واجب، درجته تظهر هنا.</p>') +
    (max ? '<p class="p-total">إجمالي درجاته <b>' + got + ' من ' + max + '</b></p>' : '') +
  '</section>';

  var examBlocks = db.exams.filter(function (e) {
    return e.teacherId === s.teacherId && workVisibleTo(e, s) && subFor('exam', e.id, s.id);
  }).map(function (e) {
    var sb = subFor('exam', e.id, s.id);
    var total = (e.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
    var score = Number(sb.autoScore || 0) + Number(sb.teacherScore || 0);
    var qs = (e.questions || []).map(function (q, i) {
      var ans = (sb.answers || {})[q.id];
      var shown = Array.isArray(ans) ? ans.join('، ') : (ans === undefined || ans === null || ans === '' ? 'مفيش إجابة' : String(ans));
      var right = q.correct !== undefined && q.correct !== null && String(ans) === String(q.correct);
      return '<div class="p-ans"><b>' + (i + 1) + '. ' + esc(q.q || q.text || '') + '</b>' +
        '<p>إجابته: <span class="' + (right ? 'ok' : '') + '">' + esc(shown) + '</span>' + (q.points ? ' · ' + (Number(q.points) || 1) + ' درجة' : '') + '</p></div>';
    }).join('');
    return '<details class="p-acc"><summary><span>' + esc(e.title) + '</span>' +
      '<b>' + score + '<i>/' + total + '</i></b></summary>' +
      '<div class="p-acc-body">' + (qs || '<p class="p-empty">مفيش أسئلة.</p>') + '</div></details>';
  }).join('');
  var examCard = '<section class="p-card"><h3 class="p-h">الامتحانات وإجاباته</h3>' +
    (examBlocks || '<p class="p-empty">لما يسلّم امتحان، إجاباته ودرجته هيظهروا هنا.</p>') + '</section>';

  return '<div class="p-wrap">' + hero + rings + lastCard + attCard + gradesCard + examCard +
    '<p class="p-foot">دي شاشة عرض لولي الأمر: بتشوف كل حاجة عن ابنك، ومفيش أي تعديل من هنا. لو في حاجة غلط، كلّم المدرس.</p>' +
  '</div>';
}

function viewStudentSetPass() {
  return '<section class="t-card">' +
    '<a href="#/student/login" style="font-size:.8rem;color:var(--muted)">→ دخول الطالب</a>' +
    '<h2 style="font-size:1.35rem;margin:10px 0 4px">اختار كلمة السر بتاعتك</h2>' +
    '<p style="color:var(--muted);font-size:.86rem;margin:0 0 16px">لو المدرس ضافك بنفسه، اكتب رقمك اللي عنده وحدد كلمة سر من عندك. مش بنبعت باسورد جاهز، انت اللي بتختارها.</p>' +
    '<form data-form="student-setpass" novalidate>' +
      field({ name: 'sp_phone', label: 'رقم الموبايل اللي سجلت بيه', placeholder: '01xxxxxxxxx', required: true }) +
      field({ name: 'sp_pass', label: 'كلمة السر اللي عايزها', type: 'password', required: true, min: 6, hint: '6 حروف أو أرقام على الأقل.' }) +
      field({ name: 'sp_pass2', label: 'تأكيد كلمة السر', type: 'password', required: true, min: 6 }) +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ وادخل</button></div>' +
    '</form>' +
  '</section>';
}

function viewStudentLogin() {
  return '' +
  '<section class="t-card">' +
    '<a href="' + backHref() + '" style="font-size:.8rem;color:var(--muted)">→ رجوع</a>' +
    '<h2 style="font-size:1.35rem;margin:10px 0 4px">دخول الطالب</h2>' +
    '<p style="color:var(--muted);font-size:.86rem;margin:0 0 16px">برقم الموبايل، وكلمة السر اللي كتبتها وقت التسجيل.</p>' +
    '<form data-form="student-login" novalidate>' +
      field({ name: 'phone', label: 'رقم الموبايل', placeholder: '01xxxxxxxxx', required: true }) +
      field({ name: 'password', label: 'كلمة السر', type: 'password', required: true }) +
      errFor('login') +
      '<p class="fhint">لو المدرس ضافك بنفسه ومفيش عندك كلمة سر، <a href="#/student/set-pass" style="font-weight:700">اختار كلمة السر بتاعتك من هنا</a>. ولو انت ولي أمر، <a href="#/parent/login" style="font-weight:700">ادخل من هنا</a>.</p>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">دخول</button><a class="btn btn-glass" href="' + (backHref() === '#/' ? '#/student/signup' : backHref() + '" data-go-reg="1') + '">حساب جديد</a></div>' +
    '</form>' +
  '</section>';
}

/* ---------- public teacher page ---------- */

/* ---------- the «سجّل معايا» form, as the teacher sets it up ---------- */
/* phone and the password stay: the phone is the login itself, so switching it
   off would lock every student out. Everything else is his to show or hide. */
var REG_FIELDS = [
  { k: 'name', label: 'اسم الطالب', hint: '', req: true },
  { k: 'phone', label: 'رقم الموبايل', hint: '', req: true, locked: true },
  { k: 'email', label: 'الإيميل', hint: 'لو ضفت إيميلك، أي تأكيد أو إشعار بعد الاشتراك هيوصلك عليه.' },
  { k: 'guardian', label: 'اسم ولي الأمر', hint: '' },
  { k: 'guardianPhone', label: 'رقم ولي الأمر', hint: 'المدرس بيكلم ولي الأمر على الرقم ده.' },
  { k: 'grade', label: 'المرحلة', hint: '' }
];
function regFormOf(t) {
  var raw = (t && t.regForm) || {};
  var out = {};
  REG_FIELDS.forEach(function (f) {
    var r = raw[f.k] || {};
    out[f.k] = { on: f.locked ? true : (r.on === undefined ? true : !!r.on),
      hint: r.hint === undefined ? f.hint : String(r.hint || '') };
  });
  return out;
}
function regSeq(t) {
  var c = (t && t.collect) || {};
  var hasWays = !!(c.bank && c.bank.v || c.instapay && c.instapay.v || c.wallet && c.wallet.v || c.fawry && c.fawry.code);
  var askPay = !!(c.proof || hasWays || (t && t.demo));
  var base = regFormOf(t).grade.on ? [1, 2, 3, 4, 5] : [1, 3, 4, 5];
  return askPay ? base : base.filter(function (x) { return x !== 5; });
}

function regFormCard(t) {
  var rf = regFormOf(t);
  var rows = REG_FIELDS.map(function (f) {
    var x = rf[f.k];
    return '<div class="att-row" style="display:block;align-items:stretch">' +
      '<label class="check-row"><input type="checkbox" name="rf_on_' + f.k + '"' + (x.on ? ' checked' : '') + (f.locked ? ' disabled' : '') + ' /> ' +
        '<b>' + esc(f.label) + '</b>' + (f.locked ? ' <span class="muted-line" style="font-size:.74rem">(ده رقم الدخول، مش بيتقفل)</span>' : '') + '</label>' +
      '<div class="field-block" style="margin-top:6px"><label for="rf_hint_' + f.k + '">السطر اللي تحت الحقل</label>' +
        '<input type="text" id="rf_hint_' + f.k + '" name="rf_hint_' + f.k + '" maxlength="140" value="' + esc(x.hint) + '" placeholder="' + esc(f.hint || 'سطر توضيحي تحت الحقل') + '" /></div>' +
    '</div>';
  }).join('');
  return '<section class="t-card"><div class="card-head"><h3>حقول «سجّل معايا»</h3></div>' +
    '<p class="muted-line">اختار الحقول اللي تظهر للطالب في فورم التسجيل، واكتب السطر اللي تحت كل حقل. اللي تقفله مش هيظهر له.</p>' +
    '<form data-form="regform-save" novalidate>' + rows +
    '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">احفظ الحقول</button></div></form></section>';
}

function studentRegisterForm(teacher, d) {
  d = d || {};
  var rf = regFormOf(teacher);
  var needProof = !!((teacher.collect || {}).proof);
  var seq = regSeq(teacher);
  var step = seq.indexOf(ui.swStep || 1) > -1 ? (ui.swStep || 1) : seq[0];
  var labels = { 1: 'بياناتك', 2: 'مرحلتك', 3: 'صورتك', 4: 'الباقة', 5: 'الدفع' };
  var at = seq.indexOf(step);
  var dots = '<div class="wiz-dots">' + seq.map(function (k, n) {
    return '<span class="wiz-dot' + (k === step ? ' on' : n < at ? ' done' : '') + '"><i>' + (n + 1) + '</i><b>' + esc(labels[k]) + '</b></span>';
  }).join('') + '</div>';
  var pay = teacher.pay || {};
  var models = [
    { id: 'perLesson', label: 'بالحصة', amount: Number(pay.perLesson || 0) },
    { id: 'monthly', label: 'شهري', amount: Number(pay.monthly || 0) },
    { id: 'term', label: 'بالترم', amount: Number((pay.term || {}).price || 0) }
  ].filter(function (m) { return m.amount > 0 || (pay.model || 'monthly') === m.id; });
  if (!models.length) models = [{ id: 'monthly', label: 'شهري', amount: 0 }];
  var demo = !!teacher.demo;
  var col = teacher.collect || {};
  var methods = [
    { k: 'bank', label: 'تحويل بنكي', v: (col.bank || {}).v || '' },
    { k: 'instapay', label: 'إنستا باي', v: (col.instapay || {}).v || '' },
    { k: 'wallet', label: 'محفظة إلكترونية', v: (col.wallet || {}).v || '' },
    { k: 'fawry', label: 'كود فوري', v: (col.fawry || {}).code || '' }
  ].filter(function (m) { return m.v; });

  var body = '';
  if (step === 1) {
    var f1 = '';
    if (rf.name.on) f1 += field({ name: 'name', label: 'اسمك', placeholder: 'يوسف شريف', value: d.name || '', required: true, min: 3, hint: rf.name.hint });
    f1 += field({ name: 'phone', label: 'رقم موبايلك', placeholder: '01xxxxxxxxx', value: d.phone || '', required: true, hint: rf.phone.hint });
    if (rf.email.on) f1 += field({ name: 'email', type: 'email', label: 'إيميلك (اختياري)', placeholder: 'you@example.com', value: d.email || '', hint: rf.email.hint });
    if (rf.guardian.on) f1 += field({ name: 'guardian', label: 'اسم ولي الأمر', placeholder: 'شريف محمود', value: d.guardian || '', required: true, hint: rf.guardian.hint });
    if (rf.guardianPhone.on) f1 += field({ name: 'guardianPhone', label: 'رقم ولي الأمر', placeholder: '01xxxxxxxxx', value: d.guardianPhone || '', required: true, hint: rf.guardianPhone.hint });
    f1 += field({ name: 'password', type: 'password', label: 'كلمة السر بتاعتك', required: true, min: 6, hint: '6 حروف أو أرقام على الأقل. هتستخدمها مع رقمك للدخول.' }) +
      field({ name: 'password2', type: 'password', label: 'تأكيد كلمة السر', required: true, min: 6 });
    body += '<div data-step="1"><div class="form-grid2">' + f1 + '</div></div>';
  }
  if (step === 2) {
    body += '<div data-step="2">' +
      selectField({ name: 'grade', label: 'مرحلتك', required: true, value: d.grade || '', empty: 'اختار المرحلة',
        options: stageList(teacher).map(function (x) { return { value: x, label: x }; }) }) +
      '<p class="fhint">' + (rf.grade.hint ? esc(rf.grade.hint) : 'دي المراحل اللي ' + esc(teacher.name) + ' بيدرّسها. هتشوف حصص ومهام ومذكرات مرحلتك بس.') + '</p>' +
    '</div>';
  }
  if (step === 3) {
    body += '<div data-step="3">' + photoPicker('s-photo', d['s-photo'] || '', 'صورتك', true) +
      '<p class="fhint">مش إجباري. تقدر تضيفها بعدين من بياناتك.</p></div>';
  }
  if (step === 4) {
    var tpk = myPackages(teacher).filter(function (p) { return !p.stage || !d.grade || p.stage === d.grade; });
    if (tpk.length) {
      body += '<div data-step="4"><p class="muted-line" style="margin:0 0 12px">باقات ' + esc(teacher.name) + (d.grade ? ' لـ ' + esc(d.grade) : '') + '.</p>' +
        '<div class="pick-grid">' + tpk.map(function (p, i) {
          return '<label class="pick-card"><input type="radio" name="pkg" value="' + esc(p.name) + '"' + (i === 0 ? ' checked' : '') + ' />' +
            '<b>' + esc(p.name) + '</b><span>' + (Number(p.price) || 0) + ' ج.م · ' + esc(pkgPeriodText(p.period)) + '</span>' +
            (p.note ? '<span style="font-size:.76rem;opacity:.8">' + esc(p.note) + '</span>' : '') + '</label>';
        }).join('') + '</div></div>';
    } else {
    body += '<div data-step="4"><p class="muted-line" style="margin:0 0 12px">الباقات اللي ' + esc(teacher.name) + ' بياخد عليها.</p>' +
      '<div class="pick-grid">' + models.map(function (m) {
        return '<label class="pick-card"><input type="radio" name="pkg" value="' + m.id + '"' + ((d.pkg || models[0].id) === m.id ? ' checked' : '') + ' />' +
          '<b>' + esc(m.label) + '</b><span>' + (m.amount ? esc(String(m.amount)) + ' ج.م' : 'السعر بيتفق عليه مع المدرس') + '</span></label>';
      }).join('') + '</div></div>';
    }
  }
  if (step === 5 && (needProof || methods.length || demo)) {
    body += '<div data-step="5">' +
      (demo ? '<p class="fhint">الدفع مقفول في النسخة التجريبية. صفحة المدرس الحقيقية هي اللي بتعرض طرق الدفع بتاعته.</p>'
        : (methods.length ? '<div class="pay-methods">' + methods.map(function (m) {
            return '<div class="pay-method"><span>' + esc(m.label) + '</span><b>' + esc(m.v) + '</b></div>';
          }).join('') + '</div>' : '<p class="warn-line">المدرس لسه ماحطش طرق دفع. كلّمه على واتساب وابعتله التحويل، وارفع صورة التحويل هنا.</p>')) +
      '<div class="form-grid2" style="margin-top:12px">' +
        field({ name: 'payFrom', label: 'الاسم اللي بتحوّل منه', placeholder: 'اسم صاحب الحساب', value: d.payFrom || '', required: needProof }) +
        field({ name: 'payPhone', label: 'رقم الموبايل اللي حوّلت منه', placeholder: '01xxxxxxxxx', value: d.payPhone || '', required: needProof }) +
        field({ name: 'payTime', label: 'وقت التحويل (اختياري)', type: 'datetime-local', value: d.payTime || '', required: false }) +
      '</div>' +
      (needProof ? fileSlot('payShot', 'صورة التحويل', 'سكرين شوت التحويل', d.payShot || '', 'data-proof="1"')
                 : '<p class="fhint">مش مطلوب منك صورة تحويل هنا. المدرس بيسجّل الدفع في ملفك لما يوصله.</p>') +
      '<p class="fhint">الطلب بيوصل للمدرس، وهو اللي بيقبله. حسابك بيفتح بعد موافقته، ومش هتقدر تدخل قبل كده.</p>' +
    '</div>';
  }

  return '<form data-form="student-signup" novalidate>' +
    '<input type="hidden" name="teacherId" value="' + esc(teacher.id) + '" />' +
    (demo ? '<p class="warn-line" style="margin:0 0 12px">دي صفحة تجريبية. اللي بتكتبه بيتحوّل لبيانات عرض، ومفيش دفع ولا بيانات حقيقية بتتحفظ.</p>' : '') +
    dots + body +
    errFor('signup') +
    '<div class="form-actions wiz-actions">' +
      (step > 1 ? '<button type="button" class="btn btn-glass" data-act="sw-back">السابق</button>' : '') +
      (at < seq.length - 1 ? '<button type="button" class="btn btn-solid" data-act="sw-next">التالي</button>'
                : '<button class="btn btn-solid" type="submit">ابعت طلبك للمدرس</button>') +
    '</div>' +
    '<p class="req-line">الزرار ده بيبعت طلبك للمدرس، وهو اللي بيقبله. مش بيتعمل حساب غير لما يقبله.</p>' +
  '</form>';
}

function backHref() {
  var sl = '';
  try { sl = sessionStorage.getItem('sahlahaly.lastT') || ''; } catch (e) {}
  return sl && teacherBySlug(sl) ? '#/t/' + sl : '#/';
}

/* what the main-site onboarding collects, shown on the teacher's own page */
/* small drawn marks for the payment methods: shape and brand colour, not copied artwork */
/* his own logo wins; otherwise a mark that belongs to the method, not a letter in a box */
/* a payment detail is printed only when it is a real one: a placeholder like
   01000000000 would send a student's money nowhere, so it is treated as missing */
function payValueReal(v) {
  var s = String(v == null ? '' : v).trim();
  if (s.length < 5) return false;
  var digits = s.replace(/\D/g, '');
  if (digits && /^(\d)\1+$/.test(digits)) return false;
  if (digits && /^0+$/.test(digits)) return false;
  if (/0{4,}/.test(s)) return false;
  if (/^(0123456789|1234567890|01000000000)$/.test(digits)) return false;
  if (/(test|example|xxxx|placeholder|none|null)/i.test(s)) return false;
  return true;
}
function payMark(kind, logo) {
  var src = logo || ('/assets/paylogos/' + (/^(instapay|wallet|fawry)$/.test(kind) ? kind : 'bank') + '.png?v=1');
  return '<img src="' + esc(src) + '" alt="" loading="lazy" style="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain" />';
}
function payLogoOf(t, kind) {
  var c = (t && t.collect) || {};
  return (c[kind] && c[kind].logo) || '';
}

/* his colours, actually applied to his page */
function pubTheme(t) {
  var c = t.colors || {};
  var primary = c.primary || '';
  var accent = c.accent || '';
  if (!primary && !accent) return '';
  var p = primary || '#6ea8ff';
  var a = accent || '#a78bfa';
  return '<style>' +
    '.pub-hero{background:linear-gradient(135deg,' + esc(p) + '26,' + esc(a) + '1f);border:1px solid ' + esc(p) + '33}' +
    '.pub-kicker{color:' + esc(a) + '}' +
    '.pub-hero .btn-solid,.pub-block .btn-solid,.pub-reg .btn-solid{background:' + esc(p) + ';border-color:' + esc(p) + ';color:#07101f}' +
    '.pub-block h2{color:' + esc(p) + '}' +
    '.pub-block{border-color:' + esc(p) + '26}' +
  '</style>';
}

function pubProfileBlock(t) {
  var colors = t.colors || {};
  var social = t.social || {};
  var pay = t.pay || {};
  var out = '';

  if (t.logo || t.desc) {
    out += '<section class="pub-block pub-side pub-brandline">' +
      (t.logo ? '<img class="pub-logo" src="' + esc(t.logo) + '" alt="' + esc(t.name) + '" />' : '') +
      '<div><b>بصمة ' + esc(t.name || '') + '</b>' +
      (t.desc ? '<p>' + esc(t.desc) + '</p>' : '') +
      (t.educationType ? '<span class="pill ghost">' + esc(t.educationType) + '</span>' : '') +
      (t.teamRole ? '<span class="pill ghost">' + esc(t.teamRole) + '</span>' : '') +
      '</div></section>';
  }

  var chips = (t.subjects && t.subjects.length) ? t.subjects : [];
  if (chips.length) {
    out += '<section class="pub-block pub-side"><h2>المواد</h2><div class="chip-wrap">' +
      chips.map(function (x) { return '<span class="pill">' + esc(x) + '</span>'; }).join('') +
    '</div></section>';
  }

  var prices = [];
  if (pay.perLesson) prices.push(['الحصة الواحدة', pay.perLesson + ' ج.م']);
  if (pay.monthly) prices.push(['الاشتراك الشهري', pay.monthly + ' ج.م']);
  if (pay.term && pay.term.price) prices.push(['الترم', pay.term.price + ' ج.م']);
  if (prices.length) {
    out += '<section class="pub-block pub-side"><h2>الأسعار</h2>' + prices.map(function (row) {
      return '<div class="pub-group"><div class="pg-head"><b>' + esc(row[0]) + '</b><span class="pill">' + esc(row[1]) + '</span></div></div>';
    }).join('') + '</section>';
  }

  var collect = t.collect || {};
  var ways = [];
  if (payValueReal(collect.bank && collect.bank.v)) ways.push(['bank', 'تحويل بنكي', collect.bank.v]);
  if (payValueReal(collect.instapay && collect.instapay.v)) ways.push(['instapay', 'إنستا باي', collect.instapay.v]);
  if (payValueReal(collect.wallet && collect.wallet.v)) ways.push(['wallet', 'محفظة إلكترونية', collect.wallet.v]);
  if (payValueReal(collect.fawry && collect.fawry.code)) ways.push(['fawry', 'فوري', collect.fawry.code]);
  if (ways.length) {
    out += '<section class="pub-block pub-side"><h2>الدفع</h2><p class="pub-sub">الدفع بيتم مع المدرس مباشرة، وهو بيأكد التحويل من نظامه.</p>' +
      '<div class="pay-list">' + ways.map(function (w) {
        return '<div class="pay-card"><span class="pay-logo">' + payMark(w[0], payLogoOf(t, w[0])) + '</span>' +
          '<div class="pay-txt"><b>' + esc(w[1]) + '</b><span dir="ltr">' + esc(String(w[2])) + '</span></div></div>';
      }).join('') + '</div></section>';
  } else {
    out += '<section class="pub-block pub-side"><h2>الدفع</h2><p class="pub-sub">الدفع بالاتفاق مع المدرس — كلّمه على واتساب.</p></section>';
  }

  /* when he works */
  if (t.hours) {
    out += '<section class="pub-block pub-side"><h2>المواعيد</h2>';
    var DAY_AR = { sat: 'السبت', sun: 'الأحد', mon: 'الاثنين', tue: 'الثلاثاء', wed: 'الأربعاء', thu: 'الخميس', fri: 'الجمعة' };
    var openDays = (t.hoursGrid || []).filter(function (d) { return d && d.on && d.from && d.to; });
    if (openDays.length) {
      out += '<div class="pub-line"><b>مواعيد العمل</b><span>' + openDays.map(function (d) {
        var br = (d.breakFrom && d.breakTo) ? ' · بريك ' + esc(d.breakFrom) + ' - ' + esc(d.breakTo) : '';
        return esc(DAY_AR[d.day] || d.day) + ': ' + esc(d.from) + ' - ' + esc(d.to) + br;
      }).join('<br>') + '</span></div>';
    } else if (t.hours) {
      out += '<div class="pub-line"><b>مواعيد العمل</b><span>' + esc(t.hours) + '</span></div>';
    }
    out += '</section>';
  }

  var links = [];
  if (social.facebook) links.push(['Facebook', social.facebook]);
  if (social.instagram) links.push(['Instagram', social.instagram]);
  if (social.tiktok) links.push(['TikTok', social.tiktok]);
  if (social.whatsapp) links.push(['واتساب', 'https://wa.me/20' + String(social.whatsapp).replace(/^0+/, '')]);
  if (links.length) {
    out += '<section class="pub-block pub-side"><h2>تابع المدرس</h2><div class="form-actions">' +
      links.map(function (l) { return '<a class="btn btn-glass btn-sm" href="' + esc(l[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(l[0]) + '</a>'; }).join('') +
    '</div></section>';
  }

  return out;
}

function osmEmbedUrl(lat, lon) {
  var dLat = 0.004, dLon = 0.006;
  var bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map(function (n) { return n.toFixed(5); }).join(',');
  return 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&layer=mapnik&marker=' + lat + ',' + lon;
}

/* turn every [data-pub-map] address into a real map, once */
function hydratePubMaps() {
  var boxes = document.querySelectorAll('[data-pub-map]');
  Array.prototype.forEach.call(boxes, function (box) {
    if (box.getAttribute('data-map-done')) return;
    box.setAttribute('data-map-done', '1');
    var addr = box.getAttribute('data-pub-map') || '';
    if (!addr) return;
    var key = 'sahlahaly.geo.' + addr;
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    function paint(lat, lon) {
      box.innerHTML = '<iframe title="خريطة العنوان" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="' +
        osmEmbedUrl(lat, lon) + '"></iframe>' +
        '<a class="pub-map-link" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=' +
        lat + '&mlon=' + lon + '#map=16/' + lat + '/' + lon + '">افتح الخريطة أكبر</a>';
    }
    if (cached && cached.lat) { paint(cached.lat, cached.lon); return; }
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(addr))
      .then(function (r) { return r.json(); })
      .then(function (list) {
        var hit = list && list[0];
        if (!hit) return;
        var lat = parseFloat(hit.lat), lon = parseFloat(hit.lon);
        if (!isFinite(lat) || !isFinite(lon)) return;
        try { localStorage.setItem(key, JSON.stringify({ lat: lat, lon: lon })); } catch (e) {}
        paint(lat, lon);
      })
      .catch(function () {});
  });
}

function pubShared(t) {
  var groups = myGroups(t.id);
  /* only what the teacher actually shows to students: a hidden lesson or one
     whose appear-time has not come never reaches a public section */
  var lessons = myLessons(t.id).filter(function (l) { return !l.hidden && !(l.publishAt && parseTS(l.publishAt) > new Date()); })
    .slice().sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var upcoming = lessons.filter(function (l) { return parseTS(l.startsAt) > new Date(); }).slice(0, 4);
  var c = t.collect || {};
  var ways = [];
  if (payValueReal(c.bank && c.bank.v)) ways.push(['bank', 'تحويل بنكي', c.bank.v]);
  if (payValueReal(c.instapay && c.instapay.v)) ways.push(['instapay', 'إنستا باي', c.instapay.v]);
  if (payValueReal(c.wallet && c.wallet.v)) ways.push(['wallet', 'محفظة إلكترونية', c.wallet.v]);
  if (payValueReal(c.fawry && c.fawry.code)) ways.push(['fawry', 'فوري', c.fawry.code]);
  return { groups: groups, upcoming: upcoming, ways: ways, pkgs: myPackages(t) };
}

function pubHeadBits(t) {
  var photo = t.photo || '';
  var subject = t.subject || '';
  var stage = (stageList(t)[0] || '');
  return { photo: photo, subject: subject, stage: stage };
}

function pubPriceLine(t, d) {
  if (d.pkgs.length) return Number(d.pkgs[0].price || 0) + ' ج.م';
  var p = t.pay || {};
  var v = Number(p.monthly || 0) || Number(p.perLesson || 0) || Number((p.term || {}).price || 0) || 0;
  return v ? v + ' ج.م' : '';
}

/* A — editorial: full-bleed cover, huge type, big photo, numbered stages */
function pubLayoutA(t, d, extra) {
  document.documentElement.classList.add('pub-page');
  extra = extra || {};
  var revsHtml = extra.reviews || '';
  var h = pubHeadBits(t);
  var cover = t.cover || '';
  var html = '<div class="pv pv-a">' +
    '<header class="pv-a-hero" style="' + (cover ? 'background-image:linear-gradient(180deg,rgba(6,10,24,.35),rgba(6,10,24,.92)),url(' + esc(cover) + ');' : 'background:linear-gradient(150deg,#0b1e46,#123a63 60%,#1b5f8a);') + '">' +
      '<div class="pv-a-in">' +
        '<span class="pv-kicker">' + esc(h.stage || 'مدرس') + '</span>' +
        '<h1>' + esc(t.name || '') + '</h1>' +
        '<p class="pv-a-sub">' + esc(h.subject || '') + (t.years ? ' · ' + esc(String(t.years)) + ' سنة خبرة' : '') + '</p>' +
        '<div class="pv-a-cta"><a class="pv-btn" href="#pv-reg" data-goreg="1">سجّل معايا</a>' +
        '<a class="pv-btn pv-btn-ghost" href="#/student/login">تسجيل دخول</a>' +
          (pubPriceLine(t, d) ? '<span class="pv-a-price">من ' + esc(pubPriceLine(t, d)) + '</span>' : '') + '</div>' +
      '</div>' +
      (h.photo ? '<img class="pv-a-photo" src="' + esc(h.photo) + '" alt="' + esc(t.name || '') + '" />' : '') +
    '</header>' +
    '<section class="pv-a-strip">' +
      '<div><b>' + d.groups.length + '</b><span>مرحلة</span></div>' +
      '<div><b>' + (d.pkgs.length || d.ways.length) + '</b><span>' + (d.pkgs.length ? 'باقة' : 'طريقة دفع') + '</span></div>' +
      '<div><b>' + d.upcoming.length + '</b><span>حصة قادمة</span></div>' +
    '</section>' + (extra.top || '');

  /* an unbroken run of letters with no spaces is not a description; it stays in his record but is not printed on the page */
  if (t.desc && /\s/.test(String(t.desc).trim()) && !/[^\s]{28,}/.test(String(t.desc))) html += '<section class="pv-a-desc"><p>' + esc(String(t.desc).slice(0, 220)) + '</p></section>';

  if (d.groups.length) {
    html += '<section class="pv-a-sec"><h2>المراحل اللي بدرّسها</h2><div class="pv-a-stages">' +
      d.groups.map(function (g, i) {
        var n = groupStudents(g.id).length;
        var nextL = d.upcoming.filter(function (l) { return l.groupId === g.id; })[0];
        var pkg = d.pkgs.filter(function (p) { return p.stage === g.name; })[0];
        var bits = [];
        bits.push(n > 0 ? n + ' طالب معايا' : 'مفتوح للتسجيل');
        if (nextL) bits.push('أقرب حصة ' + when(nextL.startsAt));
        if (pkg) bits.push(pkg.name + ' · ' + Number(pkg.price || 0) + ' ج.م');
        else if (pubPriceLine(t, d)) bits.push('من ' + pubPriceLine(t, d));
        if (g.days && g.days.length) bits.push(g.days.join(' · '));
        if (g.from || g.time) bits.push('الساعة ' + (g.from || g.time));
        if (g.place) bits.push(g.place);
        return '<a class="pv-a-stage" href="#pv-reg"><i>' + (i + 1) + '</i><div><b>' + esc(g.name) + '</b>' +
          '<span>' + esc(bits.join(' · ')) + '</span></div><em>سجّل ←</em></a>';
      }).join('') + '</div></section>';
  }

  if (d.pkgs.length) {
    html += '<section class="pv-a-sec pv-a-sec-dark"><h2>الباقات</h2><div class="pv-a-pkgs">' +
      d.pkgs.map(function (p) {
        return '<div class="pv-a-pkg"><b>' + esc(p.name) + '</b><span class="pv-a-num">' + Number(p.price || 0) + ' <small>ج.م</small></span>' +
          '<span class="pv-a-per">' + esc(pkgPeriodText(p.period)) + '</span>' +
          (p.note ? '<span class="pv-a-note">' + esc(p.note) + '</span>' : '') + '</div>';
      }).join('') + '</div></section>';
  }

  if (d.ways.length) {
    html += '<section class="pv-a-sec"><h2>الدفع</h2><div class="pv-a-ways">' +
      d.ways.map(function (w) {
        return '<div class="pv-a-way"><span class="pv-a-logo">' + payMark(w[0], payLogoOf(t, w[0])) + '</span>' +
          '<div><b>' + esc(w[1]) + '</b><span dir="ltr">' + esc(w[2]) + '</span></div></div>';
      }).join('') + '</div></section>';
  } else {
    html += '<section class="pv-a-sec"><h2>الدفع</h2><p class="pv-a-paynote">الدفع بالاتفاق مع المدرس — كلّمه على واتساب.</p></section>';
  }

  if (d.upcoming.length) {
    html += '<section class="pv-a-sec"><h2>حصص جاية</h2>' + d.upcoming.map(function (l) {
      return '<div class="pv-a-lesson"><b>' + esc(l.title) + '</b><span>' + esc(when(l.startsAt)) + ' · ' + esc(lessonKindLabel(l.kind)) + (Number(l.price) > 0 ? ' · ' + Number(l.price) + ' ج.م' : '') + '</span></div>';
    }).join('') + '</section>';
  }

  /* display only: what the lessons are, nothing to open */
  var shown = (t.showLessons || []).filter(function (l) { return l && l.title; });
  if (shown.length) {
    html += '<section class="pv-a-sec"><h2>شوف الحصص عاملة إزاي</h2><div class="pv-a-show">' + shown.map(function (l) {
      return '<div class="pv-a-showcard"><span class="pv-a-showkind">' + esc(lessonKindLabel(l.kind)) + '</span><b>' + esc(l.title) + '</b>' +
        '<span>' + (l.stage_name ? esc(l.stage_name) : '') + '</span>' + (Number(l.capacity) > 0 ? '<span class="pv-a-showseats">' + (Number(l.taken) || 0) + ' / ' + Number(l.capacity) + ' طالب</span>' : '') + (Number(l.price) > 0 ? '<span class="pv-a-showprice">' + Number(l.price) + ' ج.م</span>' : '') + '</div>';
    }).join('') + '</div></section>';
  }
  /* no student name ever leaves the database for a public page: the ranking
     shows the place, the stage and the average, never who it is */
  var tops = (t.topStudents || []).filter(function (x) { return x && Number(x.pct) > 0; });
  if (tops.length) {
    html += '<section class="pv-a-sec"><h2>الطلاب المتفوقين</h2><div class="pv-a-tops">' + tops.map(function (x, i) {
      return '<div class="pv-a-top"><i>' + (i + 1) + '</i><div><b>طالب متفوق</b><span>' + esc(x.stage_name || '') + '</span></div><em>' + Number(x.pct) + '%</em></div>';
    }).join('') + '</div></section>';
  }
  if (extra.share) html += '<section class="pv-a-sec pv-a-share-wrap">' + extra.share + '</section>';
  if (revsHtml) html += revsHtml;
  if (extra.faq) html += extra.faq;
  /* the form lives in the blurred overlay, opened by the سجّل معايا button */
  if (ui.regOpen) {
    html += '<div class="reg-ov" id="pv-reg" data-regbg="1"><div class="reg-card" role="dialog" aria-modal="true" aria-label="سجّل معايا">' +
      '<button type="button" class="reg-x" data-regclose="1" aria-label="اقفل">×</button>' +
      '<h2>سجّل معايا</h2>' + studentRegisterForm(t, ui.draft || {}) + '</div></div>';
  }
  /* footer: Sahlahaly mark, his links, support */
  var so3 = t.social || {};
  var soLinks = SOCIAL_KEYS.filter(function (k) { return so3[k[0]]; }).map(function (k) {
    return '<a href="' + esc(so3[k[0]]) + '" target="_blank" rel="noopener noreferrer">' + k[1] + '</a>'; }).join('');
  var sup = (window.SZ_CONTACT || { phone: '01289301046', whatsapp: '201289301046', email: 'support@sahlahaly.com' });
  html += '<footer class="pv-a-foot"><div class="pv-a-foot-brand"><img src="/assets/logo-256.png" alt="سهلها لي" width="40" height="40" /><div><b>سهلها لي</b><span>صفحة ' + esc(t.name || '') + ' على منصة سهلها لي</span></div></div>' +
    (soLinks ? '<div class="pv-a-foot-so">' + soLinks + '</div>' : '') +
    '<div class="pv-a-foot-sup"><a href="#/student/login" style="font-weight:700">تسجيل دخول الطلبة</a></div>' +
    '<div class="pv-a-foot-sup"><span>الدعم الفني</span><a href="https://wa.me/' + esc(sup.whatsapp) + '" target="_blank" rel="noopener noreferrer">واتساب ' + esc(sup.phone) + '</a>' +
    '<a href="mailto:' + esc(sup.email) + '">' + esc(sup.email) + '</a></div></footer>';
  return html + '</div>';
}

/* B — split screen: booking card held beside the content */
function pubLayoutB(t, d) {
  var h = pubHeadBits(t);
  var html = '<div class="pv pv-b"><div class="pv-b-grid">' +
    '<aside class="pv-b-side">' +
      (h.photo ? '<img class="pv-b-photo" src="' + esc(h.photo) + '" alt="" />' : '') +
      '<h2>' + esc(t.name || '') + '</h2>' +
      '<p>' + esc(h.subject || '') + (h.stage ? ' · ' + esc(h.stage) : '') + '</p>' +
      (pubPriceLine(t, d) ? '<div class="pv-b-price">' + esc(pubPriceLine(t, d)) + '<small>الشهر</small></div>' : '') +
      '<a class="pv-btn pv-b-btn" href="#pv-reg">احجز مكانك</a>' +
      (d.ways.length ? '<div class="pv-b-ways">' + d.ways.map(function (w) {
        return '<span class="pv-b-way">' + payMark(w[0], payLogoOf(t, w[0])) + '<b>' + esc(w[1]) + '</b></span>';
      }).join('') + '</div>' : '') +
    '</aside>' +
    '<main class="pv-b-main">' +
      '<h1 class="pv-b-h1">' + esc(t.name || '') + '</h1>' +
      '<p class="pv-b-lede">' + esc(t.desc ? String(t.desc).slice(0, 180) : 'حصص منظمة، ملازم، وامتحانات بتتصحح.') + '</p>' +
      (d.groups.length ? '<div class="pv-b-rows">' + d.groups.map(function (g) {
        return '<div class="pv-b-row"><b>' + esc(g.name) + '</b><span>' + groupStudents(g.id).length + ' طالب</span><a href="#pv-reg">سجّل</a></div>';
      }).join('') + '</div>' : '') +
      (d.pkgs.length ? '<div class="pv-b-pkgs">' + d.pkgs.map(function (p) {
        return '<div class="pv-b-pkg"><b>' + esc(p.name) + '</b><span>' + Number(p.price || 0) + ' ج.م · ' + esc(pkgPeriodText(p.period)) + '</span></div>';
      }).join('') + '</div>' : '') +
      (d.upcoming.length ? '<div class="pv-b-lessons">' + d.upcoming.map(function (l) {
        return '<div class="pv-b-lesson"><b>' + esc(l.title) + '</b><span>' + esc(when(l.startsAt)) + '</span></div>';
      }).join('') + '</div>' : '') +
      '<div id="pv-reg" class="pv-b-reg">' + studentRegisterForm(t, ui.draft || {}) + '</div>' +
    '</main>' +
  '</div></div>';
  return html;
}

/* C — catalogue: a grid of stage cards with colour bands */
function pubLayoutC(t, d) {
  var h = pubHeadBits(t);
  var html = '<div class="pv pv-c">' +
    '<header class="pv-c-head"><div class="pv-c-head-in">' +
      '<div class="pv-c-id">' + (h.photo ? '<img src="' + esc(h.photo) + '" alt="" />' : '') +
        '<div><b>' + esc(t.name || '') + '</b><span>' + esc(h.subject || '') + (h.stage ? ' · ' + esc(h.stage) : '') + '</span></div></div>' +
      '<a class="pv-btn" href="#pv-reg" data-goreg="1">سجّل معايا</a>' +
    '</div></header>' +
    '<h1 class="pv-c-h1">اختار مرحلتك وابدأ</h1>' +
    '<div class="pv-c-grid">' +
      (d.groups.length ? d.groups.map(function (g, i) {
        var tone = ['#0e7490', '#1d4ed8', '#7c3aed', '#b45309', '#0f766e'][i % 5];
        return '<a class="pv-c-card" href="#pv-reg"><span class="pv-c-band" style="background:' + tone + '"></span>' +
          '<b>' + esc(g.name) + '</b><span class="pv-c-count">' + groupStudents(g.id).length + ' طالب</span>' +
          '<span class="pv-c-go">سجّل في المرحلة</span></a>';
      }).join('') : '<div class="pv-c-empty">لسه مفيش مراحل مضافة.</div>') +
    '</div>' +
    (d.pkgs.length ? '<div class="pv-c-pkgs">' + d.pkgs.map(function (p) {
      return '<div class="pv-c-pkg"><b>' + esc(p.name) + '</b><span>' + Number(p.price || 0) + ' ج.م</span><i>' + esc(pkgPeriodText(p.period)) + '</i></div>';
    }).join('') + '</div>' : '') +
    '<div id="pv-reg" class="pv-c-reg">' + studentRegisterForm(t, ui.draft || {}) + '</div>' +
  '</div>';
  return html;
}

function viewPublicVariant(slug, variant) {
  var t = teacherBySlug(slug);
  if (!t) return '<section class="t-card">' + emptyBox('الصفحة مش موجودة', 'اتأكد من اللينك.') + '</section>';
  var d = pubShared(t);
  if (variant === 'b') return pubLayoutB(t, d);
  if (variant === 'c') return pubLayoutC(t, d);
  return pubLayoutA(t, d);
}

function viewPublicTeacher(slug) {
  var t = teacherBySlug(slug);
  if (t) { try { sessionStorage.setItem('sahlahaly.lastT', t.slug); } catch (e) {} }
  if (!t) {
    return '<section class="t-card">' + emptyBox('الصفحة مش موجودة', 'اتأكد من اللينك، أو اسأل المدرس يبعتهولك تاني.') +
      '<div class="form-actions"><a class="btn btn-glass btn-sm" href="#/">رجوع</a></div></section>';
  }
  var groups = myGroups(t.id);
  var lessons = myLessons(t.id).slice().sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var upcoming = lessons.filter(function (l) { return parseTS(l.startsAt) > new Date(); }).slice(0, 6);
  var past = lessons.filter(function (l) { return parseTS(l.startsAt) <= new Date(); }).slice(-3).reverse();
  var years = t.years ? String(t.years).trim() : '';
  var own = !!(sess && sess.role === 'teacher' && sess.id === t.id);
  if (!own && t.pubPhone === undefined) {
    sbRest('public_teacher_contact?select=contact_phone&id=eq.' + t.id).then(function (r) {
      t.pubPhone = (r.body && r.body[0] && r.body[0].contact_phone) || ''; render();
    });
  }
  if (t.whatsapp === undefined) {
    sbRest('public_teachers?select=whatsapp&slug=eq.' + encodeURIComponent(t.slug)).then(function (r) {
      t.whatsapp = (r.body && r.body[0] && r.body[0].whatsapp) || ''; render();
    });
  }
  var pubPhone = t.pubPhone || (own && t.showPhone ? t.phone : '');
  var wa = 'https://wa.me/20' + String(pubPhone || '').replace(/^0+/, '');
  var ownBanner = '';
  if (own && !t.showPhone && !t.phonePromptSeen) {
    ownBanner = '<section class="t-card pub-own">' +
      '<div class="card-head"><h3>دي صفحتك زي ما الطلبة بيشوفوها</h3></div>' +
      '<p class="muted-line">رقمك مش ظاهر للطلبة دلوقتي، فمحدش يقدر يكلّمك من هنا. تحب يكلّموك على واتساب؟</p>' +
      '<div class="form-actions"><button type="button" class="btn btn-solid btn-sm" data-act="phone-on">أظهر رقمي (' + esc(t.phone || '') + ')</button>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="phone-prompt-dismiss">مش دلوقتي</button></div>' +
    '</section>';
  }

  var waDigits = String(t.whatsapp || '').replace(/[^0-9]/g, '');
  var waLink = waDigits ? 'https://wa.me/' + (waDigits.indexOf('20') === 0 ? waDigits : '20' + waDigits.replace(/^0/, '')) : '';
  var faqRows = faqOf(t);
  var faqBlock = faqRows.length ? '<section class="tp-faq pv-a-faq"><h3>أسئلة قبل ما تبدأ</h3>' +
    faqRows.map(function (f) { return '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>'; }).join('') +
  '</section>' : '';
  var shareBlock = '<div class="pv-a-share">' +
    (waLink ? '<a class="pv-btn pv-btn-ghost" href="' + esc(waLink) + '" target="_blank" rel="noopener noreferrer">واتساب · ' + esc(t.whatsapp) + '</a>' : '') +
    '<button type="button" class="pv-btn pv-btn-ghost" onclick=\'return waShare(' + JSON.stringify('صفحة ' + (t.name || '') + ' على سهلها لي').replace(/'/g, '&#39;') + ')\'>شارك لينك الصفحة</button>' +
  '</div>';
  var revsBlock = '';
  /* an empty result is not an answer to keep for the whole session: a teacher who
     loads his page before publishing would never see the review appear */
  if (t.pubRevs === undefined || (!t.pubRevs.length && Date.now() - (t.pubRevsAt || 0) > 8000)) {
    sbRest('reviews?select=*&teacher_id=eq.' + t.id).then(function (r) {
      t.pubRevsAt = Date.now();
      t.pubRevs = (r.body || []).map(function (x) {
        return Object.assign({}, x.data || {}, { id: x.id, teacherId: x.teacher_id, studentId: x.student_id,
          rating: x.rating || 0, body: x.body, at: x.created_at });
      }).filter(revShown);
      render();
    }).catch(function () { t.pubRevs = []; t.pubRevsAt = Date.now(); });
    t.pubRevs = [];
  }
  if (t.pubRevs && t.pubRevs.length) {
    revsBlock = '<section class="pv-a-sec pv-a-revs"><h2>آراء الطلبة</h2>' +
      t.pubRevs.slice(0, 6).map(function (c) {
        var st = getStudent(c.studentId) || {};
        var stars = '';
        for (var i = 1; i <= 5; i++) stars += (i <= Number(c.rating || 0) ? '★' : '☆');
        return '<article class="pv-a-rev"><div class="pv-a-rev-t"><b>' + esc(c.studentName || st.name || 'طالب') + '</b>' +
          (c.rating ? '<span class="pv-a-stars">' + stars + '</span>' : '') + '</div>' +
          '<p>' + esc(c.body || '') + '</p></article>';
      }).join('') + '</section>';
  }
  return pubLayoutA(t, pubShared(t), { top: ownBanner, faq: faqBlock, share: shareBlock, waLink: waLink, reviews: revsBlock });
  return html;
}
/* ---------- teacher shell ---------- */

var T_NAV = [
  { g: 'نظرة عامة', items: [
    ['overview', 'لوحة التحكم', 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5']
  ]},
  { g: 'إدارة التعليم', items: [
    ['students', 'الطلبة', 'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-2a4 4 0 0 0-3-3.9'],
    ['reviews', 'آراء الطلبة', 'M12 4l2.4 5 5.6.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.6-.8z'],
    ['requests', 'الطلبات', 'M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0'],
    ['classrooms', 'الفصول', 'M4 6h7v12H4zM13 6h7v12h-7z'],
    ['lessons', 'الحصص', 'M4 5h16v11H4zM8 20h8'],
    ['live', 'الحصص المباشرة', 'M15 10l5-3v10l-5-3zM3 6h12v12H3z'],
    ['handouts', 'الملازم', 'M6 3h9l3 3v15H6zM9 9h6M9 13h6'],
    ['exams', 'الامتحانات', 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2'],
    ['homework', 'الواجبات', 'M12 3v12M8 11l4 4 4-4M4 20h16'],
    ['grading', 'تصحيح', 'M9 12l2 2 4-4M4 4h16v16H4z'],
    ['attendance', 'الحضور', 'M4 4h16v16H4zM8.5 12l2.5 2.5L16 9'],
    ['certs', 'الشهادات', 'M8 4h8v9a4 4 0 0 1-8 0zM12 17v3M8 21h8M16 7h3v3a3 3 0 0 1-3 3']
  ]},
  { g: 'إدارة الأعمال', items: [
    ['pay', 'المدفوعات', 'M3 7h18v10H3zM3 11h18'],
    ['subs', 'الاشتراكات', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.6-4 4.4-6 8-6s6.4 2 8 6'],
    ['announcements', 'الإعلانات', 'M4 10v4l12 5V5L4 10zM18 9v6'],
    ['reports', 'التقارير', 'M4 20V10M10 20V4M16 20v-7M22 20H2']
  ]},
  { g: 'الموقع', items: [
    ['__site', 'صفحتي على الموقع', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18']
  ]},
  { g: 'النظام', items: [
    ['staff', 'الصلاحيات', 'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 8v6M17 11h6'],
    ['help', 'المساعدة', 'M12 17h.01M9.1 9a3 3 0 1 1 4.2 2.8c-.8.4-1.3 1.2-1.3 2.2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'],
    ['settings', 'الإعدادات', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2']
  ]}
];


/* ---------- live classes ---------- */
function tLive(t) {
  var now = new Date();
  var all = myLessons(t.id).filter(function (l) { return l.kind === 'live'; });
  var liveNow = all.filter(function (l) {
    var st = parseTS(l.startsAt).getTime();
    return now.getTime() >= st && now.getTime() <= st + (Number(l.duration) || 90) * 60000;
  });
  var upcoming = all.filter(function (l) { return parseTS(l.startsAt) > now; })
    .sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var past = all.filter(function (l) { return parseTS(l.startsAt) <= now && liveNow.indexOf(l) < 0; })
    .sort(function (a, b) { return byDate(b.startsAt, a.startsAt); });
  var room = t.stream || 'https://meet.google.com/new';

  var sf = ui.statFilter || '';
  var stats = '<div class="stats s4">' +
    statFilter(liveNow.length, 'شغالة دلوقتي', 'now', sf) +
    statFilter(upcoming.length, 'حصة جاية', 'upcoming', sf) +
    statFilter(all.length, 'إجمالي المباشر', 'all', sf) +
    statFilter(past.length, 'خلصت', 'past', sf) +
  '</div>';

  function row(l, status, tone) {
    var g = l.groupId ? getGroup(l.groupId) : null;
    var link = l.streamUrl || room;
    var vis = l.publishAt ? when(l.publishAt) : (l.startsAt ? when(new Date(parseTS(l.startsAt).getTime() - 15 * 60000).toISOString()) : '');
    return '<div class="att-row"><div class="grow"><b>' + esc(l.title) + '</b>' +
      '<p>' + (g ? esc(g.name) + ' · ' : '') + esc(when(l.startsAt)) + (l.duration ? ' · ' + esc(l.duration) + ' دقيقة' : '') +
        (vis ? ' · تظهر للطلبة ' + esc(vis) : ' · ميعادها مش محدد') +
        (Number(l.capacity) ? ' · الأماكن المحجوزة ' + lessonSeatsTaken(l) + ' من ' + Number(l.capacity) : '') + '</p></div>' +
      '<span class="pill ' + tone + '">' + status + '</span>' +
      '<a class="btn btn-glass btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener">افتح الغرفة</a>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="copy-url" data-url="' + esc(link) + '">انسخ اللينك</button>' +
    '</div>';
  }

  var liveSecs = [
    { key: 'now', label: 'شغالة دلوقتي', rows: liveNow, tone: 'ok', status: 'شغالة' },
    { key: 'upcoming', label: 'الجاية', rows: upcoming.slice(0, 6), tone: 'warn', status: 'قادمة' },
    { key: 'past', label: 'خلصت', rows: past.slice(0, 6), tone: 'ghost', status: 'خلصت' }
  ];
  var livePick = (sf === 'now' || sf === 'upcoming' || sf === 'past') ? liveSecs.filter(function (x) { return x.key === sf; }) : liveSecs;
  var liveBody = livePick.map(function (x) {
    if (!x.rows.length) {
      return '<div class="fill-empty"><h4 class="sec-t">' + x.label + '</h4>' +
        emptyBox('مفيش حصص ' + x.label, 'أول ما تعمل حصة مباشرة، هتلاقيها هنا.') +
        '<div class="form-actions" style="margin:10px 0 18px"><button type="button" class="btn btn-solid btn-sm" data-act="new-lesson">اعمل حصة مباشرة</button></div></div>';
    }
    return '<h4 class="sec-t">' + x.label + '</h4>' + x.rows.map(function (l) { return row(l, x.status, x.tone); }).join('');
  }).join('');
  var list = '<section class="t-card page-fill"><div class="card-head"><h3>الحصص المباشرة</h3><span class="pill">' + all.length + '</span></div>' +
    '<p class="muted-line">كل حصة مباشرة ليها غرفة على Google Meet، واللينك بيظهر للطالب في صفحته.</p>' +
    liveBody +
  '</section>';

  var side = '<section class="t-card"><div class="card-head"><h3>غرفتك</h3><span class="pill">Meet</span></div>' +
    '<p class="muted-line">الغرفة الافتراضية اللي بتفتحها لكل حصة.</p>' +
    '<div class="form-actions"><a class="btn btn-solid btn-sm" href="' + esc(room) + '" target="_blank" rel="noopener">افتح غرفة جديدة</a>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="copy-url" data-url="' + esc(room) + '">انسخ اللينك</button></div>' +
    '<div class="row-item" style="margin-top:14px"><div class="grow"><b>ابعت اللينك للمرحلة</b><p>من صفحة الحصص، افتح الحصة وحط لينك الغرفة، والطلبة هيشوفوه في صفحتهم.</p></div></div>' +
    '<div class="row-item"><div class="grow"><b>قبل ما تبدأ</b><p>اتأكد إن الحصة منشورة للمرحلة الصح، وإن الطلبة عندهم حسابات.</p></div></div>' +
    '<div class="row-item"><div class="grow"><b>مش لاقي حصة؟</b><p>الحصص اللي نوعها «مسجل» أو «في المركز» مش بتظهر هنا.</p></div></div>' +
  '</section>';

  return stats + '<div class="t-split">' + list + side + '</div>';
}

/* ---------- reports ---------- */
function tReports(t) {
  var now = new Date();
  var studs = myStudents(t.id);
  var lessons = myLessons(t.id);
  var subs = (db.subs || []).filter(function (x) { return studs.some(function (st) { return st.id === x.studentId; }); });
  var att = (db.attendance || []).filter(function (a) { return studs.some(function (st) { return st.id === a.studentId; }); });
  var pays = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id && r.status === 'confirmed'; });
  var pend = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id && r.status === 'pending'; });

  var MN = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var keys = [], lbls = [];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(d.getFullYear() + '-' + (d.getMonth() + 1));
    lbls.push(MN[d.getMonth()]);
  }
  function mk(iso) { var x = parseTS(iso); return isNaN(x) ? '' : x.getFullYear() + '-' + (x.getMonth() + 1); }
  var revenue = keys.map(function (k) {
    return pays.filter(function (r) { return mk(r.at) === k; }).reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);
  });
  var maxRev = Math.max.apply(null, revenue.concat([1]));
  var anyRev = revenue.some(function (v) { return v > 0; });
  var chart = !anyRev ? '<div class="empty sm"><b>مفيش إيراد مسجل آخر ٦ شهور</b><span>أول دفعة تتأكد، الرسم البياني يبدأ يتحرك.</span></div>' : '<div class="chart">' + revenue.map(function (v, idx) {
    var pct = Math.round((v / maxRev) * 100);
    return '<div class="chart-col"><span class="chart-val">' + (v ? v.toLocaleString('en-US') : '0') + '</span>' +
      '<div class="chart-track"><i style="height:' + (v ? Math.max(pct, 4) : 0) + '%' + (v ? '' : ';display:none') + '"></i></div>' +
      '<span class="chart-lbl">' + esc(lbls[idx]) + '</span></div>';
  }).join('') + '</div>';

  var attTotal = att.length;
  var attPresent = att.filter(function (a) { return a.status !== 'absent'; }).length;
  var attRate = attTotal ? Math.round((attPresent / attTotal) * 100) : 0;
  var released = subs.filter(function (x) { return x.releasedAt; });
  function pctOf(x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    var max = w ? workMax(w) : 0;
    if (!max) return null;
    return Math.max(0, Math.min(100, Math.round((subTotal(x) / max) * 100)));
  }
  var scores = released.map(pctOf).filter(function (v) { return v !== null; });
  var avgScore = scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length) : 0;
  var thisMonth = revenue[5] || 0;
  var owed = pend.reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);

  var stats = '<div class="stats s4">' +
    statCell(thisMonth.toLocaleString('en-US'), 'إيراد الشهر (ج.م)', '#/teacher/pay') +
    statCell(owed.toLocaleString('en-US'), 'مستني تأكيد (ج.م)', '#/teacher/pay') +
    statCell(attRate + '%', 'نسبة الحضور', '#/teacher/attendance') +
    statCell(avgScore + '%', 'متوسط الدرجات', '#/teacher/exams') +
  '</div>';

  var byStage = {};
  studs.forEach(function (st) {
    var k = st.grade || 'بدون مرحلة';
    byStage[k] = byStage[k] || { students: 0, subs: 0, att: 0, attOk: 0 };
    byStage[k].students++;
  });
  subs.forEach(function (x) {
    var st = getStudent(x.studentId); if (!st) return;
    var k = st.grade || 'بدون مرحلة'; if (!byStage[k]) return;
    byStage[k].subs++;
  });
  att.forEach(function (a) {
    var st = getStudent(a.studentId); if (!st) return;
    var k = st.grade || 'بدون مرحلة'; if (!byStage[k]) return;
    byStage[k].att++;
    if (a.status !== 'absent') byStage[k].attOk++;
  });
  var stageKeys = Object.keys(byStage);
  var stageTable = '<div class="table-wrap"><table class="tbl"><thead><tr><th>المرحلة</th><th>طلبة</th><th>تسليمات</th><th>حضور</th></tr></thead><tbody>' +
    (stageKeys.length ? stageKeys.map(function (k) {
      var r = byStage[k];
      var pct = r.att ? Math.round((r.attOk / r.att) * 100) : 0;
      return '<tr><td><b>' + esc(k) + '</b></td><td>' + r.students + '</td><td>' + r.subs + '</td>' +
        '<td><span class="pill ' + (pct >= 75 ? 'ok' : (pct ? 'warn' : 'ghost')) + '">' + pct + '%</span></td></tr>';
    }).join('') : '<tr><td colspan="4">' + emptyBox('مفيش بيانات لسه', 'أول ما تضيف طلبة وتحضر حصص، الأرقام هتظهر هنا.') + '</td></tr>') +
  '</tbody></table></div>';

  var ranked = studs.map(function (st) {
    var mine = released.filter(function (x) { return x.studentId === st.id; });
    var vals = mine.map(pctOf).filter(function (v) { return v !== null; });
    var avg = vals.length ? Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length) : -1;
    return { st: st, avg: avg, count: vals.length };
  }).filter(function (x) { return x.avg >= 0; }).sort(function (a, b) { return b.avg - a.avg; }).slice(0, 5);

  var topCard = '<section class="t-card"><div class="card-head"><h3>أعلى الطلبة</h3><span class="pill">' + ranked.length + '</span></div>' +
    (ranked.length ? ranked.map(function (x, i) {
      return '<div class="att-row"><span class="pill">' + (i + 1) + '</span><div class="grow"><b>' + esc(x.st.name) + '</b>' +
        '<p>' + esc(x.st.grade || '') + ' · ' + x.count + ' تسليم</p></div>' +
        '<span class="pill ok">' + x.avg + '%</span></div>';
    }).join('') : emptyBox('مفيش درجات معتمدة لسه', 'اعتمد درجات أول امتحان وهتلاقي الترتيب هنا.')) +
  '</section>';

  var chartCard = '<section class="t-card"><div class="card-head"><h3>الإيراد آخر 6 شهور</h3>' +
    '<span class="pill">' + revenue.reduce(function (a, b) { return a + b; }, 0).toLocaleString('en-US') + ' ج.م</span></div>' + chart + '</section>';

  var stageCard = '<section class="t-card"><div class="card-head"><h3>أداء المراحل</h3><span class="pill">' + stageKeys.length + '</span></div>' + stageTable + '</section>';

  /* how much of each lesson the class actually watched */
  var recLessons = lessons.filter(function (l) { return l.kind === 'recorded'; });
  var watchRows = recLessons.map(function (l) {
    var durS = Math.max(0, Math.round(Number(l.duration || 0) * 60));
    var group = l.groupId ? groupStudents(l.groupId) : studs;
    var done = 0, half = 0, none = 0;
    group.forEach(function (st) {
      var v = viewOf(l.id, st.id);
      var secs = v ? v.s : 0;
      var pct = durS ? Math.min(1, secs / durS) : (secs ? 1 : 0);
      if (!v || secs < 5) none++; else if (pct >= 0.9) done++; else half++;
    });
    var total = group.length || 1;
    return { l: l, done: done, half: half, none: none, total: group.length };
  }).filter(function (x) { return x.total; }).sort(function (a, b) { return byDate(b.l.startsAt, a.l.startsAt); }).slice(0, 6);

  var watchCard = '<section class="t-card"><div class="card-head"><div><h3>مين بيتفرج فعلاً</h3>' +
      '<p class="card-sub">كل حصة مسجلة، وكام طالب خلّصها وكام وقف في النص وكام مفتحهاش.</p></div>' +
      '<span class="pill">' + watchRows.length + ' حصة</span></div>' +
    (watchRows.length ? watchRows.map(function (x) {
      var d = Math.round(x.done / x.total * 100), h = Math.round(x.half / x.total * 100), n = 100 - d - h;
      return '<div class="watch-stat"><div class="ws-head"><b>' + esc(x.l.title) + '</b>' +
          '<span class="muted sm">' + x.done + '/' + x.total + ' خلّصوها</span></div>' +
        '<div class="ws-bar"><i class="ok" style="width:' + d + '%"></i><i class="half" style="width:' + h + '%"></i><i class="none" style="width:' + n + '%"></i></div>' +
        '<div class="ws-legend"><span><i class="ok"></i>خلّصها ' + x.done + '</span><span><i class="half"></i>في النص ' + x.half + '</span><span><i class="none"></i>مافتحهاش ' + x.none + '</span></div>' +
      '</div>';
    }).join('') : emptyBox('مفيش حصص مسجلة', 'أول ما تحط حصة مسجلة، نسبة المشاهدة تظهر هنا.')) +
  '</section>';

  /* who is drifting: no watch in a week, or missing lessons */
  var weekAgo = Date.now() - 7 * 86400000;
  var drift = studs.map(function (st) {
    var lastWatch = null;
    recLessons.forEach(function (l) {
      var v = viewOf(l.id, st.id);
      if (v && v.at && parseTS(v.at).getTime() > (lastWatch || 0)) lastWatch = parseTS(v.at).getTime();
    });
    var mineAtt = att.filter(function (a) { return a.studentId === st.id; });
    var absents = mineAtt.filter(function (a) { return a.status === 'absent'; }).length;
    var rate = mineAtt.length ? Math.round((mineAtt.length - absents) / mineAtt.length * 100) : null;
    return { st: st, lastWatch: lastWatch, rate: rate, absents: absents };
  }).filter(function (x) { return (!x.lastWatch || x.lastWatch < weekAgo) || (x.rate !== null && x.rate < 60); })
    .sort(function (a, b) { return (a.lastWatch || 0) - (b.lastWatch || 0); }).slice(0, 6);

  var driftCard = '<section class="t-card"><div class="card-head"><div><h3>محتاجين متابعة</h3>' +
      '<p class="card-sub">مفتحوش حصة الأسبوع ده، أو حضورهم أقل من ٦٠٪.</p></div>' +
      '<span class="pill ' + (drift.length ? 'warn' : 'ok') + '">' + drift.length + '</span></div>' +
    (drift.length ? drift.map(function (x) {
      return '<div class="att-row"><img class="avatar" src="' + esc(x.st.photo || 'img/avatar-blank.svg') + '" alt="" />' +
        '<div class="grow"><b>' + esc(x.st.name) + '</b><p class="muted-line sm">' +
          (x.lastWatch ? 'آخر مشاهدة ' + esc(when(new Date(x.lastWatch).toISOString())) : 'مافتحش أي حصة') +
          (x.rate !== null ? ' · حضور ' + x.rate + '%' : '') + '</p></div>' +
        (String(x.st.phone || '').replace(/\D/g, '') ? '<a class="btn btn-glass btn-sm" href="https://wa.me/' + String(x.st.phone).replace(/\D/g, '') + '" target="_blank" rel="noopener">واتساب</a>' : '') + '</div>';
    }).join('') : '<p class="muted-line">مفيش حد متأخر. الكل متابع.</p>') +
  '</section>';

  return stats + '<div class="t-split">' + chartCard + topCard + '</div>' + watchCard + '<div class="t-split">' + stageCard + driftCard + '</div>';
}

/* ---------- staff and permissions ---------- */
function loadStaff(teacherId) {
  return sbRest('staff_members?select=*&teacher_id=eq.' + encodeURIComponent(teacherId) + '&order=created_at').then(function (r) {
    if (r && r.ok && Array.isArray(r.body)) { db.staffMembers = r.body; saveLocalOnly(); }
    render();
  }).catch(function () { render(); });
}

function tStaff(t) {
  var staff = db.staffMembers || [];
  var counts = { manager: 0, assistant: 0, accountant: 0 };
  staff.forEach(function (m) { if (counts[m.role] != null) counts[m.role] += 1; });

  var sf = ui.statFilter || '';
  var stats = '<div class="stats s4">' +
    statFilter(staff.length, 'في الفريق', 'all', sf) +
    statFilter(counts.manager, 'مدير', 'manager', sf) +
    statFilter(counts.assistant, 'مساعد', 'assistant', sf) +
    statFilter(counts.accountant, 'محاسب', 'accountant', sf) +
  '</div>';
  var shownStaff = (sf === 'manager' || sf === 'assistant' || sf === 'accountant') ? staff.filter(function (m) { return m.role === sf; }) : staff;

  var addCard = '<section class="t-card" id="staff-add"><div class="card-head"><h3>ضيف حد للفريق</h3>' +
      '<span class="pill ghost">' + staff.length + ' عضو</span></div>' +
    '<p class="muted-line">الفريق بيدخل بنفس زرار جوجل، كل واحد بإيميله هو. وكل واحد بيشوف الصفحات اللي إنت فاتحهاله بس.</p>' +
    '<form data-form="staff-add" novalidate style="margin-top:12px">' +
      field({ name: 'smname', label: 'الاسم', placeholder: 'محمد سعيد' }) +
      field({ name: 'semail', label: 'إيميل جوجل بتاعه', placeholder: 'name@gmail.com' }) +
      selectField({ name: 'srole', label: 'الدور', value: 'assistant', options: [
        { value: 'manager', label: 'مدير — كل الصلاحيات' },
        { value: 'assistant', label: 'مساعد — الطلبة والامتحانات والرسايل' },
        { value: 'accountant', label: 'محاسب — المدفوعات والتقارير' }
      ] }) +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">ضيفه للفريق</button></div>' +
    '</form>' +
  '</section>';

  var permRows = [['students', 'الطلبة'], ['exams', 'الامتحانات'], ['messages', 'الرسائل'], ['payments', 'المدفوعات'], ['reports', 'التقارير']];
  var listCard = '<section class="t-card page-fill"><div class="card-head"><h3>الفريق وصلاحياته</h3>' +
      '<span class="pill">' + staff.length + '</span></div>' +
    (shownStaff.length ? shownStaff.map(function (m) {
      var p = m.perms || {};
      return '<div class="att-row" style="flex-direction:column;align-items:stretch">' +
        '<div style="display:flex;align-items:center;gap:8px">' +
          '<div class="grow"><b>' + esc(m.name || m.email) + '</b><p dir="ltr">' + esc(m.email) + '</p></div>' +
          '<span class="pill">' + esc(staffRoleLabel(m.role)) + '</span>' +
          '<span class="pill ' + (m.status === 'active' ? 'ok' : 'bad') + '">' + (m.status === 'active' ? 'مفعّل' : 'موقوف') + '</span>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="staff-del" data-id="' + esc(m.id) + '">شيله</button>' +
        '</div>' +
        '<form data-form="staff-perms" data-id="' + esc(m.id) + '" style="margin-top:8px">' +
          '<div class="check-list" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">' +
            permRows.map(function (r) {
              return '<label class="check-row"><input type="checkbox" name="sp-' + r[0] + '"' + (p[r[0]] ? ' checked' : '') + ' />' +
                '<span class="grow"><b>' + r[1] + '</b></span></label>';
            }).join('') +
          '</div>' +
          '<div class="form-actions"><button class="btn btn-glass btn-sm" type="submit">احفظ صلاحياته</button></div>' +
        '</form>' +
      '</div>';
    }).join('') : '<div class="fill-empty">' + emptyBox(sf && sf !== 'all' ? 'مفيش حد بالدور ده' : 'مفيش حد في الفريق', 'ضيفه من فورم «ضيف حد للفريق» — اختار دوره وهيبان هنا.') +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-solid btn-sm" data-act="scroll-to" data-id="staff-add">ضيف حد للفريق</button></div></div>') +
  '</section>';

  return stats + '<div class="t-split even">' + addCard + listCard + '</div>';
}

/* ---------- help ---------- */
function tHelp(t) {
  var reqs = (db.support || []).filter(function (r) { return r.teacherId === t.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  var wa = 'https://wa.me/201289301046';

  var sf = ui.statFilter || '';
  var stats = '<div class="stats s4">' +
    statFilter(reqs.filter(function (r) { return r.status === 'open'; }).length, 'طلب مفتوح', 'open', sf) +
    statFilter(reqs.length, 'طلباتك', 'all', sf) +
    statCell('24 ساعة', 'وقت الرد', '#/teacher/help') +
    statCell('واتساب', 'أسرع طريق', '#/teacher/help') +
  '</div>';
  var shownReqs = sf === 'open' ? reqs.filter(function (r) { return r.status === 'open'; }) : reqs;

  var contact = '<section class="t-card"><div class="card-head"><h3>كلّمنا</h3></div>' +
    '<p class="muted-line">لو حاجة واقفة في شغلك، ابعتلنا وهنرجعلك على واتساب.</p>' +
    '<div class="form-actions" style="margin-top:12px">' +
      '<a class="btn btn-solid btn-sm" href="' + wa + '" target="_blank" rel="noopener noreferrer">واتساب سهلها لي</a>' +
    '</div>' +
    '<form data-form="support-add" id="help-form" novalidate style="margin-top:16px">' +
      selectField({ name: 'stopic', label: 'نوع المشكلة', required: true, value: '', empty: 'اختار', options: [
        { value: 'account', label: 'حساب أو دخول' },
        { value: 'students', label: 'طلبة أو طلبات' },
        { value: 'payments', label: 'مدفوعات أو اشتراك' },
        { value: 'exams', label: 'امتحانات أو تصحيح' },
        { value: 'other', label: 'حاجة تانية' }
      ] }) +
      field({ name: 'sbody', label: 'المشكلة', textarea: true, required: true, placeholder: 'اكتب اللي حصل بالتفصيل، وأي رسالة ظهرتلك.' }) +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">ابعت الطلب</button></div>' +
    '</form>' +
  '</section>';

  var faq = [
    ['إزاي الطالب يشترك؟', 'الطالب بيدخل صفحتك العامة، يختار المرحلة والباقة، ويعمل حسابه بنفسه. الطلب بيوصلك في «الطلبات» وتقبله، وبعدها بيظهر في «الطلبة» بكل بياناته.'],
    ['إزاي الطالب يشوف حصصه؟', 'الطالب بيدخل من صفحتك على الموقع بنفس الموبايل وكلمة السر، وبيشوف حصص ومهام وملازم مرحلته بس.'],
    ['إزاي أستلم فلوس؟', 'حدد طريقتك في الإعدادات (انستاباي أو محفظة أو فوري)، والطالب بيبعت إثبات التحويل وإنت بتأكده من صفحة المدفوعات.'],
    ['إزاي أصحح امتحان؟', 'الأسئلة الموضوعية بتتصحح لوحدها. المقالي بتظهر في صفحة التصحيح، بتحط الدرجة وتضغط «اعتمد الدرجة».'],
    ['إزاي أنشر صفحتي؟', 'من الإعدادات، وطالما اشتراكك ساري صفحتك بتظهر على الموقع وبتقدر تنشر حصص وملازم.']
  ];
  var faqCard = '<section class="t-card"><div class="card-head"><h3>أسئلة شائعة</h3><span class="pill">' + faq.length + '</span></div>' +
    faq.map(function (q) {
      return '<details class="faq"><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>';
    }).join('') +
  '</section>';

  var mineCard = '<section class="t-card page-fill" id="help-list"><div class="card-head"><h3>طلباتك' + (sf === 'open' ? ' · المفتوحة' : '') + '</h3><span class="pill">' + shownReqs.length + '</span></div>' +
    (shownReqs.length ? shownReqs.slice(0, 8).map(function (r) {
      var topics = { account: 'حساب أو دخول', students: 'طلبة أو طلبات', payments: 'مدفوعات أو اشتراك', exams: 'امتحانات أو تصحيح', other: 'حاجة تانية' };
      return '<div class="att-row"><div class="grow"><b>' + esc(topics[r.topic] || r.topic) + '</b>' +
        '<p>' + esc(when(r.at)) + '</p></div>' +
        '<span class="pill ' + (r.status === 'open' ? 'warn' : 'ok') + '">' + (r.status === 'open' ? 'مفتوح' : 'اترد عليه') + '</span></div>';
    }).join('') : '<div class="fill-empty">' + emptyBox(sf === 'open' ? 'مفيش طلب مفتوح' : 'مفيش طلبات', 'لو حاجة وقفت معاك، ابعت طلب من الفورم اللي فوق وهيتسجل هنا.') +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-solid btn-sm" data-act="scroll-to" data-id="help-form">ابعت طلب</button></div></div>') +
  '</section>';

  return stats + '<div class="t-split even">' + contact + faqCard + '</div>' + mineCard;
}

function drawTeacherShell(tab) {
  document.body.classList.remove('s-shell');
  var t = getTeacher(sess.id);
  /* a fresh device draws before the first pull lands: no teacher row yet */
  if (!t) {
    setTop('');
    $('#app').innerHTML = '<section class="t-card" style="margin:16px"><p class="muted-line" style="margin:0">بنجيب بيانات حسابك…</p></section>';
    return;
  }
  setTop(
    '<button type="button" class="tb-btn tb-nav-toggle" data-act="nav-toggle" aria-label="القائمة">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
    '<button type="button" class="tb-btn" data-act="nav-collapse" aria-label="اطوي القائمة">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v14H4zM10 5v14"/></svg></button>' +
    '<a class="brand tb-brand" href="#/teacher/overview" aria-label="سهلها لي"><img class="brand-mark" src="../assets/logo-256.png" alt="" /></a>' +
    '<div class="who">' + (t.photo && !isLogoPic(t.photo) ? '<img src="' + esc(t.photo) + '" alt="" />' : avatarInitials(t.name)) +
      '<div class="txt"><b>' + esc(t.name) + '</b><span>' + esc(planLine(t)) + '</span></div></div>' +
    '<div class="spacer"></div>' +
    '<span class="tb-cluster">' +
    '<button type="button" class="link-chip" data-act="copy-link" title="انسخ لينك صفحتك">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a4 4 0 0 0 6 .5l2-2a4 4 0 0 0-5.6-5.6l-1 1"/><path d="M14 11a4 4 0 0 0-6-.5l-2 2A4 4 0 0 0 11.6 18l1-1"/></svg>' +
      '<span class="lc-lbl">لينك صفحتك</span>' +
    '</button>' +
    '<button type="button" class="tb-btn" data-act="notify" aria-label="الإشعارات">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0"/></svg></button>' +
    accountChip(t) + '</span>'
  );
  var navHtml = T_NAV.map(function (grp) {
    var items = grp.items.filter(function (x) { return staffAllowed(x[0]); }).map(function (x) {
      var n = 0;
      if (x[0] === 'requests') n = pendingRequests(t.id).length;
      if (x[0] === 'grades') n = pendingMarks(t.id).length;
      if (x[0] === 'pay') n = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id && r.status === 'pending'; }).length;
      var href = x[0] === '__site' ? '#/teacher/site' : '#/teacher/' + x[0];
      var on = x[0] === tab;
      return '<button type="button" class="tab' + (on ? ' on' : '') + '" data-go="' + esc(href) + '" aria-label="' + esc(x[1]) + '">' +
        '<svg class="tab-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + x[2] + '"/></svg>' +
        '<span>' + esc(x[1]) + '</span>' + (n ? '<i class="tab-badge">' + n + '</i>' : '') + '</button>';
    }).join('');
    if (!items) return '';
    return '<div class="nav-grp"><span class="nav-grp-t">' + esc(grp.g) + '</span>' + items + '</div>';
  }).join('');
  var nav = $('#app-tabs');
  nav.hidden = false;
  nav.innerHTML = '<div class="nav-ws">' + (t.photo
      ? '<img src="' + esc(t.photo) + '" alt="" onerror="this.remove()" />'
      : avatarInitials(t.name)) + '<div class="nav-ws-t"><b>' + esc(t.name) + '</b><span>' + esc(planLine(t)) + '</span></div></div>' + navHtml;
}

/* ---------- classrooms: the classes he teaches, with their weekly slot ---------- */
function myClassrooms(t) {
  return (db.groups || []).filter(function (g) { return !g.teacherId || g.teacherId === t.id; })
    .sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
}

function tClassrooms(t) {
  var list = myClassrooms(t);
  var editing = ui.editId ? list.filter(function (g) { return g.id === ui.editId; })[0] : null;
  var C = editing || {};
  var html = '<div class="t-split">' +
    '<section class="t-card">' +
    '<div class="card-head"><h3>الفصول</h3><span class="pill">' + list.length + '</span></div>' +
    '<p class="muted-line">كل فصل بمرحلته وميعاده ومكانه وعدد أماكنه. الفصل ده هو اللي الطالب بيدخل عليه، والحصص والمذكرات بتتنشر له.</p>' +
    (list.length ? list.map(function (g) {
      var days = (g.days || []).join(' · ');
      var time = (g.from || g.time || '') + (g.to ? ' – ' + g.to : '');
      return '<div class="att-row">' +
        '<div class="grow"><b>' + esc(g.name || '') + '</b>' +
          '<p>' + esc([days, time, g.place || '', (g.capacity ? g.capacity + ' مكان' : '')].filter(Boolean).join(' · ')) + '</p></div>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="classroom-edit" data-id="' + esc(g.id) + '">تعديل</button>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="classroom-del" data-id="' + esc(g.id) + '">امسح</button>' +
      '</div>';
    }).join('') : emptyBox('مفيش فصول لسه', 'ضيف فصل واكتب ميعاده وأماكنه.')) +
  '</section>';

  html += '<section class="t-card"><h3>' + (editing ? 'تعديل الفصل' : 'فصل جديد') + '</h3>' +
    '<form data-form="classroom" novalidate>' +
      '<input type="hidden" name="cid" value="' + esc(C.id || '') + '" />' +
      field({ name: 'cname', label: 'اسم الفصل أو المرحلة', value: C.name || '', placeholder: 'تالتة ثانوي', required: true }) +
      '<div class="form-grid2">' +
        field({ name: 'cdays', label: 'الأيام', value: (C.days || []).join(', '), placeholder: 'السبت, الثلاثاء' }) +
        field({ name: 'cduration', label: 'مدة الحصة (دقيقة)', type: 'number', value: C.duration || 90 }) +
        field({ name: 'cfrom', label: 'من', value: C.from || C.time || '', placeholder: '18:00' }) +
        field({ name: 'cto', label: 'لـ', value: C.to || '', placeholder: '20:00' }) +
        field({ name: 'cplace', label: 'المكان', value: C.place || '', placeholder: 'مركز النور' }) +
        field({ name: 'ccapacity', label: 'عدد الأماكن', type: 'number', value: C.capacity || '' }) +
      '</div>' +
      field({ name: 'cmap', label: 'لينك المكان', value: C.mapUrl || '', placeholder: 'https://maps.google.com/…' }) +
      '<div class="form-actions">' +
        '<button class="btn btn-solid" type="submit">' + (editing ? 'احفظ التعديل' : 'ضيف الفصل') + '</button>' +
        (editing ? '<button type="button" class="btn btn-glass" data-act="classroom-cancel">إلغاء</button>' : '') +
      '</div>' +
    '</form></section>' +
    (list.length ? '<section class="t-card"><div class="card-head"><h3>الأماكن</h3><span class="pill">' + list.length + '</span></div>' +
      '<p class="muted-line">كام طالب في كل فصل، وكام مكان فاضي.</p>' +
      list.map(function (g) {
        var n = groupStudents(g.id).length;
        var cap = Number(g.capacity || 0);
        var pct = cap ? Math.min(100, Math.round((n / cap) * 100)) : 0;
        return '<div class="row-item"><div class="grow"><b>' + esc(g.name || '') + '</b>' +
          '<p>' + n + ' طالب' + (cap ? ' · ' + Math.max(0, cap - n) + ' مكان فاضي من ' + cap : ' · من غير حد أقصى') + '</p>' +
          (cap ? '<div class="lc-progress" style="margin-top:8px"><i style="width:' + pct + '%"></i></div>' : '') +
        '</div></div>';
      }).join('') + '</section>' : '') +
    '</div>';
  return html;
}

function viewTeacher(tab) {
  var t = getTeacher(sess.id);
  if (!t) return emptyBox('مفيش حساب', 'سجل من جديد.');
  var html = '';
  if (ui.flash) { html += '<div class="note"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg><span>' + ui.flash + '</span></div>'; ui.flash = ''; }
  if (!t.demo && planPublishBlocked(t)) { html += paywallBanner(t); }
  if (t.serverWarn) { html += '<div class="warn-line"><b>فيه تغييرات مش اتحفظت على السيرفر.</b> يعني مش هتلاقيها لو دخلت من جهاز تاني، واللي دفع دلوقتي ممكن ميبانش في حسابك. ' + (db.pushFailed ? '<span class="mono" style="opacity:.7">(' + esc(db.pushFailed) + ')</span> ' : '') + '<button type="button" class="btn btn-glass btn-sm" data-act="push-server" style="margin-inline-start:8px">جرّب ترفع تاني</button></div>'; }
  var T_HEADS = {
    classrooms: ['الفصول', 'مراحلك ومواعيدها وأماكنها'],
    requests: ['الطلبات', 'طلبة طالبين ينضموا ليك'],
    handouts: ['الملازم', 'الملفات والمذكرات اللي بتنزلها لطلبك'],
    exams: ['الامتحانات', 'امتحاناتك ومواعيدها وحالتها'],
    homework: ['الواجبات', 'الواجبات والتسليمات'],
    attendance: ['الحضور', 'حضور الطلبة في الحصص'],
    grades: ['التصحيح', 'التسليمات اللي مستنية درجاتك'],
    chat: ['الرسائل', 'كلامك مع الطلبة في مكان واحد'],
    announcements: ['الإعلانات', 'اللي بتوصل لطلبك'],
    live: ['الحصص المباشرة', 'غرفك ولينكات الحصص'],
    reports: ['التقارير', 'أرقامك في مكان واحد'],
    staff: ['الصلاحيات', 'المساعد وصلاحياته'],
    help: ['المساعدة', 'الدعم والأسئلة الشائعة'],
    reviews: ['آراء الطلبة', 'اللي بيكتبه طلبتك عن حصصك'],
    certs: ['الشهادات', 'شهادة لكل طالب تطلعها وتبعتها']
  };
  if (T_HEADS[tab]) {
    var headAct = tab === 'exams' ? '<div class="pg-actions"><button type="button" class="btn btn-solid btn-sm" data-act="new-work" data-kind="exam">امتحان جديد</button></div>'
      : tab === 'homework' ? '<div class="pg-actions"><button type="button" class="btn btn-solid btn-sm" data-act="new-work" data-kind="homework">واجب جديد</button></div>'
      : '';
    html += '<section class="pg-head"><div class="pg-head-t"><h1>' + T_HEADS[tab][0] + '</h1><p>' + T_HEADS[tab][1] + '</p></div>' + headAct + '</section>';
  }
  switch (tab) {
    case 'requests': html += tRequests(t); break;
    case 'classrooms': html += tClassrooms(t); break;
    case 'lessons': html += tLessons(t); break;
    case 'handouts': html += tHandouts(t); break;
    case 'exams': html += tWork(t, 'exam'); break;
    case 'homework': html += tWork(t, 'homework'); break;
    case 'grading': html += tGrading(t); break;
    case 'students': html += tStudents(t); break;
    case 'reviews': html += tReviews(t); break;
    case 'certs': html += tCerts(t); break;
    case 'subs': html += tSubs(t); break;
    case 'pay': html += tPay(t); break;
    case 'attendance': html += tAttendance(t); break;
    case 'grades': html += tGrades(t); break;
    case 'announcements': html += tAnns(t); break;
    case 'live': html += tLive(t); break;
    case 'reports': html += tReports(t); break;
    case 'staff': html += tStaff(t); break;
    case 'help': html += tHelp(t); break;

    case 'settings': html += tSettings(t); break;
    case 'site': html += tSettings(t); break;
    default: html += tOverview(t);
  }
  return html;
}

/* ---------- overview ---------- */

/* the profile the teacher filled on the main site, so he sees it landed */
function tProfileCard(t) {
  var colors = t.colors || {}, social = t.social || {}, pay = t.pay || {}, asst = t.assistant || {};
  var rows = [];
  if (t.educationType) rows.push(['مكان التدريس', t.educationType]);
  if (t.teamRole) rows.push(['شكل الشغل', t.teamRole]);
  if (t.subjects && t.subjects.length) rows.push(['المواد', t.subjects.join(' · ')]);
  var prices = [];
  if (pay.perLesson) prices.push('الحصة ' + pay.perLesson + ' ج.م');
  if (pay.monthly) prices.push('الشهر ' + pay.monthly + ' ج.م');
  if (pay.term && pay.term.price) prices.push('الترم ' + pay.term.price + ' ج.م');
  if (prices.length) rows.push(['أسعارك', prices.join(' · ')]);
  if (asst.name || asst.phone) rows.push(['المساعد', [asst.name, asst.phone].filter(Boolean).join(' · ')]);
  var links = [];
  if (social.facebook) links.push('Facebook');
  if (social.instagram) links.push('Instagram');
  if (social.tiktok) links.push('TikTok');
  if (social.whatsapp) links.push('واتساب');
  if (links.length) rows.push(['السوشيال', links.join(' · ')]);
  if (!rows.length && !colors.primary) return '';
  return '<section class="t-card"><div class="card-head"><h3>ملفك من الموقع</h3>' +
      '<a class="btn btn-glass btn-sm" href="#/teacher/settings">عدّل</a></div>' +
    rows.map(function (r) {
      return '<div class="row-item"><div class="grow"><p style="margin:0;font-size:.78rem;color:var(--muted)">' + esc(r[0]) + '</p>' +
        '<h4 style="margin:2px 0 0">' + esc(r[1]) + '</h4></div></div>';
    }).join('') +
    (colors.primary ? '<div class="chip-wrap" style="margin-top:10px">' +
      '<span class="pill" style="background:' + esc(colors.primary) + '22;border-color:' + esc(colors.primary) + '">' + esc(colors.primary) + '</span>' +
      (colors.accent ? '<span class="pill" style="background:' + esc(colors.accent) + '22;border-color:' + esc(colors.accent) + '">' + esc(colors.accent) + '</span>' : '') +
    '</div>' : '') +
  '</section>';
}

function statCell(n, label, href, act) {
  if (n) return '<div class="stat"><b>' + n + '</b><span>' + label + '</span></div>';
  var cta = act
    ? '<button type="button" class="stat-cta" data-act="' + esc(act) + '">ابدأ</button>'
    : '<a class="stat-cta" href="' + esc(href) + '">ابدأ</a>';
  return '<div class="stat stat-empty"><b>0</b><span>' + label + '</span>' + cta + '</div>';
}

function statFilter(n, label, key, cur) {
  var on = cur === key;
  return '<button type="button" class="stat stat-btn' + (n ? '' : ' stat-empty') + (on ? ' stat-on' : '') + '" data-act="stat-filter" data-id="' + key + '">' +
    '<b>' + n + '</b><span>' + label + '</span>' +
    '<span class="stat-cta">' + (n ? (on ? 'معروض · اضغط تشيله' : 'اعرض') : 'لسه مفيش') + '</span></button>';
}

function workStat(n, label, key, cur, kind) {
  var on = cur === key;
  var inner = '<b>' + n + '</b><span>' + label + '</span>';
  if (!n && key === 'new') {
    return '<button type="button" class="stat stat-empty stat-btn" data-act="new-work" data-kind="' + kind + '">' +
      inner + '<span class="stat-cta">' + (kind === 'exam' ? 'امتحان جديد' : 'واجب جديد') + '</span></button>';
  }
  return '<button type="button" class="stat stat-btn' + (n ? '' : ' stat-empty') + (on ? ' stat-on' : '') + '" data-act="work-filter" data-id="' + key + '">' +
    inner + '<span class="stat-cta">' + (n ? (on ? 'معروض · اضغط تشيله' : 'اعرض') : 'لسه مفيش') + '</span></button>';
}

function firstStepsCard(t) {
  var row = function (n, title, hint, href, act) {
    return '<a class="step-row" href="' + href + '"><b>' + n + '</b>' +
      '<span class="grow"><strong>' + title + '</strong><em>' + hint + '</em></span>' +
      '<span class="step-go">' + act + '</span></a>';
  };
  return '<section class="t-card"><div class="card-head"><h3>خطواتك الأولى</h3>' +
      '<span class="pill">حساب جديد</span></div>' +
      '<p class="muted-line" style="margin:0 0 12px">حسابك جاهز وفاضي. ثلاث خطوات وهيبقى عندك نظام شغّال.</p>' +
      row('1', 'ضيف أول طالب', 'الاسم والموبايل والمرحلة، والطلب بيتبعتله.', '#/teacher/students', 'ضيف') +
      row('2', 'اعمل أول حصة', 'عنوان ووقت ونوع، وارفع ورقة الحصة.', '#/teacher/lessons', 'اعمل') +
      row('3', 'حدّد أسعارك وبياناتك', 'أسعارك ومواعيدك وروابطك اللي بتظهر للطلبة.', '#/teacher/settings', 'حدّد') +
    '</section>';
}

function tOverview(t) {
  var now = new Date();
  var studs = myStudents(t.id);
  var lessons = myLessons(t.id);
  var exams = myExams(t.id), hws = myHws(t.id);
  var att = db.attendance || [];
  var pays = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id && r.status === 'confirmed'; });
  var subs = (db.subs || []).filter(function (s2) { return studs.some(function (x) { return x.id === s2.studentId; }); });
  var pendingMarksList = subs.filter(function (s2) { return s2.essayPending && s2.teacherScore === null; });
  var upcoming = lessons.filter(function (l) { return parseTS(l.startsAt) > now; })
    .sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });

  var MN = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var mKeys = [], mLbl = [];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    mKeys.push(d.getFullYear() + '-' + (d.getMonth() + 1));
    mLbl.push(MN[d.getMonth()]);
  }
  function mk(iso) { var x = parseTS(iso); return isNaN(x) ? '' : x.getFullYear() + '-' + (x.getMonth() + 1); }
  var revenue = mKeys.map(function (k) {
    return pays.filter(function (r) { return mk(r.at) === k; }).reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);
  });
  var joined = mKeys.map(function (k) {
    return studs.filter(function (s2) { return mk(s2.createdAt || s2.at) === k; }).length;
  });
  var thisMonthRevenue = revenue[5] || 0;
  var lastMonthRevenue = revenue[4] || 0;
  var revDelta = lastMonthRevenue ? Math.round(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100) : 0;

  var monthAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
  var activeIds = {};
  att.forEach(function (a) { if (a.at >= monthAgo && a.status !== 'absent') activeIds[a.studentId] = 1; });
  var activeCount = studs.filter(function (s2) { return activeIds[s2.id]; }).length;
  var upcomingExams = exams.filter(function (e) { return e.published && new Date(e.dueAt || e.opensAt || 0) > now; }).length;
  var publishedLessons = lessons.length;

  function barChart(vals, labels, money) {
    var max = Math.max.apply(null, vals.concat([1]));
    /* nothing to plot yet: say so instead of drawing six empty columns */
    if (!vals.some(function (v) { return v > 0; })) {
      return '<div class="empty sm"><b>' + (money ? 'مفيش مدفوعات مسجلة آخر ٦ شهور' : 'مفيش تسجيل جديد آخر ٦ شهور') +
        '</b><span>' + (money ? 'أول دفعة تتأكد، الأعمدة تبدأ تطلع.' : 'أول ما طلبة يسجلوا، الأعمدة تبدأ تطلع.') + '</span></div>';
    }
    return '<div class="chart">' + vals.map(function (v, idx) {
      var pct = Math.round((v / max) * 100);
      return '<div class="chart-col"><span class="chart-val">' + (v ? (money ? v.toLocaleString('en-US') : v) : '0') + '</span>' +
        '<div class="chart-track"><i style="height:' + (v ? Math.max(pct, 4) : 0) + '%' + (v ? '' : ';display:none') + '"></i></div>' +
        '<span class="chart-lbl">' + esc(labels[idx]) + '</span></div>';
    }).join('') + '</div>';
  }

  function statCard(label, value, unit, note, tone, icon) {
    return '<div class="st"><div class="st-h"><span class="st-ic ' + tone + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + icon + '"/></svg></span>' +
      '<span class="st-l">' + esc(label) + '</span></div>' +
      '<div class="st-v">' + value + (unit ? ' <small>' + esc(unit) + '</small>' : '') + '</div>' +
      '<div class="st-n">' + note + '</div></div>';
  }

  var html = '';

  /* greeting + quick actions */
  html += '<section class="pg-head">' +
    '<div class="pg-head-t"><h1>أهلاً بيك، ' + esc(String(t.name || '').replace(/^أ\.\s*/, '')) + '</h1>' +
      '<p>' + esc(now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' · ده ملخص شغلك النهاردة</p></div>' +
    '<div class="pg-actions">' +
      '<button type="button" class="btn btn-solid btn-sm" data-act="new-lesson">حصة جديدة</button>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="new-work" data-kind="exam">امتحان جديد</button>' +
    '</div></section>';

  /* five compact stats */
  html += '<section class="stats">' +
    statCard('إجمالي الطلبة', studs.length, 'طالب', '<span class="up">+ ' + (joined[5] || 0) + '</span> الشهر ده', 'b', 'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-2a4 4 0 0 0-3-3.9') +
    statCard('طلبة نشطين', activeCount, 'طالب', 'حضروا آخر ٣٠ يوم', 'g', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.6-4 4.4-6 8-6s6.4 2 8 6') +
    statCard('حصص على النظام', publishedLessons, 'حصة', upcoming.length + ' حصة جاية', 'v', 'M4 5h16v11H4zM8 20h8') +
    statCard('امتحانات قادمة', upcomingExams, 'امتحان', hws.filter(function (h) { return new Date(h.dueAt || 0) > now; }).length + ' واجب مفتوح', 'a', 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2') +
    statCard('إيراد الشهر', thisMonthRevenue.toLocaleString('en-US'), 'ج.م', (revDelta ? '<span class="' + (revDelta > 0 ? 'up' : 'down') + '">' + (revDelta > 0 ? '+' : '') + revDelta + '%</span> عن الشهر اللي فات' : 'أول شهر ليك'), 'g', 'M3 7h18v10H3zM3 11h18') +
  '</section>';

  /* charts */
  html += '<section class="grid-2">' +
    '<div class="card"><div class="card-h"><div><h3>الإيراد آخر ٦ شهور</h3><p class="card-sub">المدفوعات المؤكدة بالجنيه المصري</p></div>' +
      '<span class="tag">' + (thisMonthRevenue ? thisMonthRevenue.toLocaleString('en-US') + ' ج.م' : 'مفيش مدفوعات') + '</span></div>' +
      barChart(revenue, mLbl, true) + '</div>' +
    '<div class="card"><div class="card-h"><div><h3>طلبة جداد</h3><p class="card-sub">عدد الطلبة اللي سجلوا كل شهر</p></div>' +
      '<span class="tag">' + studs.length + ' إجمالي</span></div>' +
      barChart(joined, mLbl, false) + '</div>' +
  '</section>';

  /* schedule + activity */
  var acts = [];
  subs.slice().sort(function (a, b) { return byDate(b.submittedAt, a.submittedAt); }).slice(0, 3).forEach(function (s2) {
    var st = getStudent(s2.studentId) || {};
    acts.push({ at: s2.submittedAt, ic: 'g', txt: 'سلّم ' + (st.name || 'طالب') + ' ' + (s2.kind === 'exam' ? 'امتحان' : 'واجب') });
  });
  pays.slice().sort(function (a, b) { return byDate(b.at, a.at); }).slice(0, 2).forEach(function (r) {
    var st = getStudent(r.studentId) || {};
    acts.push({ at: r.at, ic: 'b', txt: 'دفع ' + (st.name || 'طالب') + ' ' + Number(r.amount || 0).toLocaleString('en-US') + ' ج.م' });
  });
  studs.slice().sort(function (a, b) { return byDate(b.createdAt, a.createdAt); }).slice(0, 2).forEach(function (s2) {
    acts.push({ at: s2.createdAt, ic: 'v', txt: 'انضم ' + (s2.name || 'طالب') + ' للمرحلة ' + (s2.grade || '') });
  });
  acts = acts.filter(function (a) { return a.at; }).sort(function (a, b) { return byDate(b.at, a.at); }).slice(0, 5);

  html += '<section class="grid-2">' +
    '<div class="card"><div class="card-h"><div><h3>الحصص الجاية</h3><p class="card-sub">' + (upcoming.length ? 'أقرب ' + Math.min(upcoming.length, 4) + ' حصص' : 'مفيش حصص مجدولة') + '</p></div>' +
      '<a class="link-more" href="#/teacher/lessons">كل الحصص</a></div>' +
      (upcoming.length
        ? '<ul class="list">' + upcoming.slice(0, 4).map(function (l) {
            var dt = parseTS(l.startsAt);
            return '<li><div class="li-date"><b>' + dt.getDate() + '</b><span>' + MN[dt.getMonth()] + '</span></div>' +
              '<div class="li-main"><b>' + esc(l.title) + '</b><span>' + esc(when(l.startsAt)) + ' · ' + esc(String(l.duration || 60)) + ' دقيقة</span></div>' +
              '<span class="pill-s ' + (l.kind === 'live' ? 'live' : l.kind === 'centre' ? 'centre' : '') + '">' +
                (l.kind === 'live' ? 'أونلاين' : l.kind === 'centre' ? 'في المركز' : 'مسجلة') + '</span></li>';
          }).join('') + '</ul>'
        : '<div class="empty"><b>مفيش حصص جاية</b><span>أول ما تحجز حصة هتظهر هنا.</span><button type="button" class="btn btn-solid btn-sm" data-act="new-lesson">اعمل حصة</button></div>') +
    '</div>' +
    '<div class="card"><div class="card-h"><div><h3>آخر النشاط</h3><p class="card-sub">آخر اللي حصل على النظام</p></div></div>' +
      (acts.length
        ? '<ul class="feed">' + acts.map(function (a) {
            return '<li><span class="feed-ic ' + a.ic + '"></span><span class="feed-t">' + esc(a.txt) + '</span><span class="feed-w">' + esc(when(a.at)) + '</span></li>';
          }).join('') + '</ul>'
        : '<div class="empty"><b>مفيش نشاط لسه</b><span>التسليمات والمدفوعات هتظهر هنا أول ما تبدأ.</span></div>') +
    '</div>' +
  '</section>';

  /* payments + new registrations */
  var lastPays = pays.slice().sort(function (a, b) { return byDate(b.at, a.at); }).slice(0, 4);
  var newStuds = studs.slice().sort(function (a, b) { return byDate(b.createdAt, a.createdAt); }).slice(0, 3);

  html += '<section class="grid-2">' +
    '<div class="card"><div class="card-h"><div><h3>آخر المدفوعات</h3><p class="card-sub">' + (lastPays.length ? 'آخر ' + lastPays.length + ' عمليات' : 'مفيش مدفوعات لسه') + '</p></div>' +
      '<a class="link-more" href="#/teacher/pay">كل المدفوعات</a></div>' +
      (lastPays.length
        ? '<table class="tbl"><thead><tr><th>الطالب</th><th>المبلغ</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>' +
          lastPays.map(function (r) {
            var st = getStudent(r.studentId) || {};
            return '<tr><td><div class="cell-u"><img src="' + esc(st.photo || 'img/avatar-blank.svg') + '" alt=""><span>' + esc(st.name || '—') + '</span></div></td>' +
              '<td>' + Number(r.amount || 0).toLocaleString('en-US') + ' ج.م</td>' +
              '<td class="muted">' + esc(parseTS(r.at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })) + '</td>' +
              '<td><span class="pill-s ok">مدفوع</span></td></tr>';
          }).join('') + '</tbody></table>'
        : '<div class="empty"><b>مفيش مدفوعات لسه</b><span>لما طالب يدفع، العملية تظهر هنا.</span></div>') +
    '</div>' +
    '<div class="card"><div class="card-h"><div><h3>تسجيلات جديدة</h3><p class="card-sub">آخر الطلبة اللي انضموا</p></div>' +
      '<a class="link-more" href="#/teacher/students">كل الطلبة</a></div>' +
      (newStuds.length
        ? '<ul class="people">' + newStuds.map(function (s2) {
            return '<li><img src="' + esc(s2.photo || 'img/avatar-blank.svg') + '" alt=""><div><b>' + esc(s2.name) + '</b><span>' + esc(s2.grade || '') + '</span></div>' +
              '<span class="people-w">' + esc(new Date(s2.createdAt || Date.now()).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })) + '</span></li>';
          }).join('') + '</ul>'
        : '<div class="empty"><b>مفيش تسجيلات لسه</b><span>ابعت لينك صفحتك والطلبة هيسجلوا.</span></div>') +
    '</div>' +
  '</section>';

  return html;
}
var PLANS = [
  { key: 'p30', cap: 30, monthly: 149, yearly: 1490, sub: '' },
  { key: 'p100', cap: 100, monthly: 249, yearly: 2490, sub: '' },
  { key: 'p300', cap: 300, monthly: 449, yearly: 4490, sub: '' },
  { key: 'p1000', cap: 1000, monthly: 699, yearly: 6990, sub: 'وحسابات مساعدين — لسه مش مبنية' }
];
/* the console owns the price list; this app reads the same rows, so a change
   there reaches the teacher plans here without touching code */

function applyDbPlans() {
  if (!window.SAH || !window.SAH.ready) return;
  window.SAH.ready.then(function () {
    var live = (window.SAH.byProduct && window.SAH.byProduct('teachers')) || [];
    if (!live.length) return;
    var changed = false;
    live.forEach(function (p) {
      var cap = Number(String(p.id).replace(/[^0-9]/g, ''));
      PLANS.forEach(function (x) {
        if (x.cap !== cap) return;
        var monthly = Number(p.price_egp);
        if (!isFinite(monthly) || monthly <= 0) return;
        if (x.monthly !== monthly) { x.monthly = monthly; x.yearly = monthly * 10; changed = true; }
      });
    });
    if (changed && typeof render === 'function') { try { render(); } catch (e) {} }
  });
}

/* ---------- the subscription gate ----------
   A teacher is sold the same way everything else on the site is sold: pick a
   plan, transfer, upload the receipt, and the owner approves it in the
   console. Until that approval the account exists and the plan is visible, but
   the system itself stays closed. */
function transferBox(tr) {
  tr = tr || {};
  if (!tr.bank_name && !tr.account_number && !tr.instapay) {
    return '<div class="t-card" style="padding:14px"><p class="muted-line" style="margin:0">بيانات التحويل هتظهر هنا. لو مش ظاهرة كلّمنا على واتساب.</p></div>';
  }
  function row(label, value, ltr) {
    return value ? '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed rgba(255,255,255,.08)"><span style="color:var(--muted);font-size:.78rem">' + label + '</span><b style="font-size:.88rem;font-weight:500"' + (ltr ? ' dir="ltr"' : '') + '>' + esc(value) + '</b></div>' : '';
  }
  return '<div class="t-card" style="padding:14px 16px">' +
    '<b style="display:block;margin-bottom:6px">بيانات التحويل</b>' +
    row('البنك', tr.bank_name) + row('اسم الحساب', tr.account_name) +
    row('رقم الحساب', tr.account_number, true) + row('إنستاباي', tr.instapay, true) +
  '</div>';
}

function submitTeacherPayment(t, d) {
  var planId = 'teachers_' + String(d.planKey || 'p30').replace(/[^0-9]/g, '');
  var file = ui.receiptFile || null;
  return sbRest('rpc/start_request', 'POST', {
    p_system: 'teachers', p_plan_id: planId, p_name: t.name, p_contact: t.phone,
    p_email: t.email || null, p_data: { slug: t.slug }
  }).then(function (r) {
    if (!r.ok || !r.body || !r.body.payment_id) return null;
    var req = r.body;
    var out = { requestId: req.request_id, paymentId: req.payment_id, proofPath: req.proof_path,
      planId: planId, amount: req.amount, status: 'awaiting_payment' };
    if (!file || !req.proof_path) return out;
    return sbUpload('transfer-proofs/' + req.proof_path, file).then(function (ok) {
      if (!ok) return out;
      return sbRest('rpc/attach_request_proof', 'POST', { p_request_id: req.request_id }).then(function (r2) {
        if (r2.ok) out.status = 'paid';
        return out;
      });
    });
  }).catch(function () { return null; });
}

function sbUpload(path, file) {
  return fetch(SB.url + '/storage/v1/object/' + path, {
    method: 'POST',
    headers: {
      apikey: SB.key,
      Authorization: 'Bearer ' + (SB.tok || SB.key),
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': 'false'
    },
    body: file
  }).then(function (r) { return r.ok; }).catch(function () { return false; });
}

function viewAccountBlocked(t) {
  var suspended = t.accountStatus === 'suspended';
  return '<section class="t-card" style="max-width:560px;margin:40px auto">' +
    '<div class="card-head"><h3>' + (suspended ? 'حسابك موقوف' : 'حسابك مستني موافقة') + '</h3></div>' +
    '<p class="muted-line">' + (suspended
      ? 'الحساب متوقف مؤقتاً من إدارة سهلها لي. بياناتك وطلبتك زي ما هي، وهترجع تشتغل أول ما الحساب يتفعّل تاني.'
      : 'طلبك وصل وهنراجعه. أول ما يتم الموافقة عليه، حسابك هيفتح بكل بياناته.') + '</p>' +
    '<div class="form-actions"><a class="btn btn-solid btn-sm" href="https://wa.me/201289301046" target="_blank" rel="noopener noreferrer">كلّمنا على واتساب</a>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="logout">تسجيل خروج</button></div>' +
  '</section>';
}

function viewTeacherPending(t) {
  var p = planOf(t);
  var plan = PLANS.filter(function (x) { return x.key === p.key; })[0] || PLANS[0];
  var pay = t.pay && t.pay.sub ? t.pay.sub : null;
  var tr = (window.SAH && window.SAH.settings && window.SAH.settings.transfer) || {};
  var state = !pay
    ? 'مفيش طلب دفع متسجل على الحساب ده لسه.'
    : (pay.status === 'paid'
      ? 'وصلنا إثبات التحويل ومستنيين مراجعته. أول ما يتأكد نظامك بيفتح على طول.'
      : 'الطلب متسجل ومستني إثبات التحويل.');
  function row(label, value) {
    return '<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px dashed rgba(255,255,255,.08)"><span style="color:var(--muted);font-size:.78rem">' + label + '</span><b style="font-size:.88rem;font-weight:500;text-align:end">' + value + '</b></div>';
  }
  return '<section class="t-card" style="padding:20px">' +
    '<p class="kicker">سهلها لي · نظام المدرسين</p>' +
    '<h2 style="margin:10px 0 6px;font-size:1.28rem;line-height:1.5">' +
      (p.server === 'trial_ended' ? 'التجربة المجانية خلصت، جدّد عشان تنشر من جديد'
        : p.server === 'past_due' ? 'الاشتراك محتاج تجديد عشان تنشر من جديد'
        : p.server === 'canceled' ? 'الاشتراك موقوف — جدّد عشان تنشر من جديد'
        : 'حسابك جاهز، ونظامك بيفتح بعد تأكيد التحويل') + '</h2>' +
    '<p class="muted-line" style="margin:0 0 14px">' + esc(state) + '</p>' +
    '<p class="muted-line" style="margin:0 0 12px">الباقات: ١٤٩ ج.م لـ ٣٠ طالب، ٢٤٩ لـ ١٠٠، ٤٤٩ لـ ٣٠٠، ٦٩٩ لـ ١٠٠٠. للتجديد كلّمنا على واتساب.</p>' +
    '<div style="margin-bottom:14px">' +
      row('الاسم', esc(t.name || '')) +
      row('الرقم', esc(t.phone || '')) +
      row('الباقة', plan.cap + ' طالب · ' + plan.monthly + ' ج.م في الشهر') +
      row('حالة الدفع', pay && pay.status === 'paid' ? 'التحويل وصل' : 'مستني التحويل') +
    '</div>' +
    transferBox(tr) +
    '<div class="field-block" style="margin-top:14px"><label for="pending-receipt">صورة التحويل</label>' +
      '<input type="file" id="pending-receipt" accept="image/*,application/pdf" data-receipt="1" />' +
      '<p class="muted-line" id="wiz-receipt-name" style="margin:6px 0 0">ارفع صورة التحويل، وأول ما نتأكد منه نظامك بيفتح.</p>' +
    '</div>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
      '<button type="button" class="btn btn-solid" data-act="pending-proof">ارفع الإثبات وابعته</button>' +
      (t.slug ? '<a class="btn btn-glass" href="#/t/' + esc(t.slug) + '">شوف صفحتك</a>' : '') +
    '</div>' +
  '</section>' + noteBox('نظامك مش مفتوح لحد ما التحويل يتأكد. بياناتك محفوظة ومش هتضيع.');
}

function planOf(t) {
  var cur = (t && t.plan) || {};
  var base = PLANS[0];
  PLANS.forEach(function (x) { if (x.key === cur.key) base = x; });
  var out = { key: base.key, cap: base.cap, monthly: base.monthly, yearly: base.yearly, sub: base.sub,
    active: !!cur.active, period: cur.period || 'monthly', expiresAt: cur.expiresAt || '', founding30: !!cur.founding30,
    trial: false, server: '', daysLeft: null };
  if (ENT && ENT.status) {
    out.server = ENT.status;
    out.trial = ENT.status === 'trialing';
    out.active = ENT.status === 'trialing' || ENT.status === 'active';
    out.expiresAt = ENT.renews_at || '';
    out.daysLeft = ENT.trial_days_left || null;
    var digits = String(ENT.plan_id || '').replace(/[^0-9]/g, '');
    var match = PLANS.filter(function (x) { return x.key === 'p' + digits; })[0];
    if (match) { out.key = match.key; out.cap = match.cap; out.monthly = match.monthly; out.yearly = match.yearly; }
  }
  return out;
}

/* why publishing is closed, in his words, with the way out */
function paywallBanner(t) {
  var p = planOf(t);
  var ended = p.server === 'trial_ended';
  var when = p.expiresAt ? fmtShort(p.expiresAt) : '';
  return '<section class="t-card" style="border-color:rgba(255,190,120,.45)">' +
    '<h3 style="margin:0 0 8px">النشر مقفول لحد ما الاشتراك يتجدد</h3>' +
    '<p class="muted-line" style="margin:0 0 10px">' +
      (ended ? 'التجربة المجانية خلصت. ' : '') +
      'كل اللي عندك بيفتح وبيتعدل عادي — اللي واقف بس إنك تضيف حصة أو مرحلة جديدة.' +
    '</p>' +
    '<p class="muted-line" style="margin:0 0 12px">الباقات: ١٤٩ ج.م لـ ٣٠ طالب، ٢٤٩ لـ ١٠٠، ٤٤٩ لـ ٣٠٠، ٦٩٩ لـ ١٠٠٠. جدّد من «الإعدادات»، أو كلّمنا على واتساب ونجددها لك.</p>' +
    '<div class="form-actions">' +
      '<a class="btn btn-solid btn-sm" href="https://wa.me/201289301046" target="_blank" rel="noopener noreferrer">كلّمنا على واتساب</a>' +
      '<a class="btn btn-glass btn-sm" href="#/teacher/settings">الباقات والإعدادات</a>' +
    '</div></section>';
}

/* one line that never calls a trial "paid" */
function planLine(t) {
  var p = planOf(t);
  if (p.trial) return 'مدرس · تجربة مجانية' + (p.daysLeft ? ' — باقي ' + p.daysLeft + ' يوم' : '');
  if (p.active) return 'مدرس · مشترك' + (p.expiresAt ? ' لحد ' + fmtShort(p.expiresAt) : '');
  return 'مدرس · الاشتراك مش مفعّل';
}
function planDaysLeft(t) {
  var p = planOf(t);
  if (!p.expiresAt) return null;
  return Math.ceil((parseTS(p.expiresAt).getTime() - Date.now()) / 86400000);
}
function planPublishBlocked(t) {
  var p = planOf(t);
  /* the database refuses a write the moment the entitlement is not trialing or
     active, so the screen has to agree with it instead of allowing a week more */
  if (p.server) return !(p.server === 'trialing' || p.server === 'active');
  var d = planDaysLeft(t);
  return d !== null && d < -7;
}
function planUsed(t) { return myStudents(t.id).length; }
function planAtCap(t) { return planUsed(t) >= planOf(t).cap; }

function stageList(t) { return (t && t.stages && t.stages.length) ? t.stages : (t && t.stage ? [t.stage] : []); }
function payModelLabel(m) {
  return m === 'monthly' ? 'بالشهر' : m === 'term' ? 'بالترم' : m === 'manual' ? 'دفعة يدوية' : 'بالحصة';
}
function payAmount(t) {
  var p = (t && t.pay) || {};
  if (p.model === 'monthly') return Number(p.monthly || 0);
  if (p.model === 'term') return Number((p.term || {}).price || 0);
  return Number(p.perLesson || 0);
}
function payLine(t) {
  var p = (t && t.pay) || {};
  if (p.model === 'monthly') return 'الاشتراك الشهري ' + money(p.monthly) + ' ج.م';
  if (p.model === 'term') {
    var tr = p.term || {};
    return 'الترم ' + money(tr.price) + ' ج.م' + (tr.from && tr.to ? ' · من ' + esc(tr.from) + ' لـ ' + esc(tr.to) : '');
  }
  return 'الحصة ' + money(p.perLesson) + ' ج.م';
}
function money(n) { n = Number(n || 0); return n ? String(n) : '—'; }
function studentPayState(s) {
  var mine = (db.payReqs || []).filter(function (r) { return r.studentId === s.id; });
  var pending = mine.filter(function (r) { return r.status === 'pending'; });
  var paid = mine.filter(function (r) { return r.status === 'confirmed'; }).sort(function (a, b) { return byDate(b.at, a.at); })[0];
  return { pending: pending.length, paid: !!paid, last: paid || null };
}
function groupFree(g) {
  var cap = Number(g.capacity || 0);
  if (!cap) return null;
  var used = groupStudents(g.id).length;
  return { cap: cap, used: used, left: Math.max(0, cap - used), missing: Math.max(0, cap - used) };
}
function centreLessons(t) {
  return myLessons(t.id).filter(function (l) { return l.kind === 'centre'; });
}

function lessonRank(k) { return k === 'live' ? 0 : k === 'centre' ? 1 : 2; }
function sortLessonsByKind(list) {
  return list.slice().sort(function (a, b) {
    var r = lessonRank(a.kind) - lessonRank(b.kind);
    if (r) return r;
    return byDate(b.startsAt, a.startsAt);
  });
}
function viewOf(lessonId, studentId) {
  return ((db.views || {})[lessonId + '|' + studentId]) || null;
}
function watchProgress(l, s) {
  if (!l || !s) return 0;
  return ((db.watch || {})[l.id + '|' + s.id]) || 0;
}
function saveWatch(id, cur, dur) {
  if (!sess || sess.role !== 'student' || !dur) return;
  var f = Math.min(1, Math.max(0, cur / dur));
  db.watch = db.watch || {};
  var k = id + '|' + sess.id;
  if (f > (db.watch[k] || 0)) { db.watch[k] = f; saveLocalOnly(); }
  /* the teacher can only see how far a student got if the number leaves this
     device, so it goes to lesson_views a few seconds at a time */
  var secs = Math.round(cur);
  db.watchS = db.watchS || {};
  var sent = db.watchS[k] || 0;
  if (secs > 0 && secs - sent >= 10) {
    db.watchS[k] = secs;
    sbRest('lesson_views?lesson_id=eq.' + id + '&student_id=eq.' + sess.id, 'PATCH',
      { watched_s: secs, last_opened_at: nowISO() }, { Prefer: 'return=representation' }).then(function (r) {
      if (r && r.ok && r.body && r.body.length) return null;
      return sbRest('lesson_views', 'POST', [{ lesson_id: id, student_id: sess.id, watched_s: secs, last_opened_at: nowISO() }], { Prefer: 'return=representation' });
    }).catch(function () {});
  }
}

function lessonKindLabel(k) {
  return k === 'live' ? 'بث مباشر' : k === 'recorded' ? 'حصة مسجلة' : 'في المركز';
}

function tLessons(t) {
  /* landing on الحصص pulls the lessons again: a lesson created or published in
     another tab or on another device must be in the list and in the chips, not
     missing until the next sign-in */
  if (!ui.compose && sess && sess.role === 'teacher' && Date.now() - (ui.lessonsSync || 0) > 12000) {
    ui.lessonsSync = Date.now();
    sbHydrateTeacher(sess.id).then(function () { render(); }).catch(function () {});
  }
  var lessons = sortLessonsByKind(myLessons(t.id));
  var groups = myGroups(t.id);

  if (ui.compose === 'lesson') {
    var editing = ui.editId ? getLesson(ui.editId) : null;
    var L = editing || {};
    var kind = L.kind || 'live';
    var paidMode = L.paidMode || (Number(L.price) > 0 ? 'paid' : 'sub');
    function seg(k, label, hint) {
      return '<label class="kind-card' + (kind === k ? ' on' : '') + '">' +
        '<input type="radio" name="kind" value="' + k + '"' + (kind === k ? ' checked' : '') + ' />' +
        '<b>' + label + '</b><span>' + hint + '</span></label>';
    }
    return '<section class="t-card">' +
      '<div class="card-head"><h3>' + (editing ? 'تعديل الحصة' : 'حصة جديدة') + '</h3>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="cancel">إلغاء</button></div>' +
      '<form data-form="lesson" novalidate>' +
        field({ name: 'title', label: 'عنوان الحصة', placeholder: 'الحركة الدائرية — حصة 4', value: L.title || '', required: true }) +
        '<div class="field-block" style="margin-top:14px"><label>نوع الحصة *</label>' +
          '<div class="kind-grid">' + seg('live', 'بث مباشر', 'لينك زووم أو ميت') + seg('recorded', 'حصة مسجلة', 'فيديو وصورة غلاف') + seg('centre', 'في المركز', 'مكان وميعاد') + '</div>' +
        '</div>' +
        '<div class="form-grid2" style="margin-top:14px">' +
          selectField({ name: 'audience', label: 'الحصة لمين؟', value: L.audience || 'all', empty: '', options: [{ value: 'all', label: 'جميع الطلاب' }].concat(groups.map(function (g) { return { value: g.id, label: 'الصف: ' + g.name }; })) }) +
          selectField({ name: 'groupId', label: 'المرحلة', required: groups.length > 0, value: L.groupId || (groups[0] ? groups[0].id : ''), empty: groups.length ? 'اختار المرحلة' : 'كل الطلبة', options: groups.map(function (g) { return { value: g.id, label: g.name }; }) }) +
          (groups.length ? '' : noteBox('مفيش مراحل متسجلة عندك', 'الحصة دي هتظهر لكل طلبتك. لو عايز تقسّمهم بمراحل، ضيفها من الإعدادات.')) +
          field({ name: 'startsAt', label: 'ميعاد الحصة', type: 'datetime-local', value: L.startsAt ? dtLocal(L.startsAt) : '', required: true }) +
          field({ name: 'duration', label: 'المدة بالدقايق', type: 'number', value: L.duration || 60, required: true }) +

          field({ name: 'publishAt', label: 'الحصة تظهر للطلبة امتى؟', type: 'datetime-local', value: L.publishAt ? dtLocal(L.publishAt) : '', hint: 'سيبها فاضية عشان تظهر على طول. لو حددت وقت، الطالب مش هيشوفها قبله.' }) +
          field({ name: 'capacity', label: 'أقصى عدد طلاب في الحصة', type: 'number', value: L.capacity || '', placeholder: '30', hint: 'المكان بيتحسب لما الطالب يدفع أو يحضر. سيبها فاضية لو مفيش حد أقصى، ولما الأماكن المحجوزة توصل للرقم ده الطالب بيشوف «الحصة كاملة».' }) +
        '</div>' +
        '<div data-when="live"' + (kind === 'live' ? '' : ' hidden') + '>' +
          field({ name: 'streamUrl', label: 'لينك الحصة (Zoom أو Google Meet)', placeholder: 'https://meet.google.com/…', value: L.streamUrl || '', hint: 'اللينك ده بيتحفظ على الحصة نفسها، وطالب الحصة بس هو اللي بيشوف زرار «ادخل البث».' }) +
        '</div>' +
        '<div data-when="recorded"' + (kind === 'recorded' ? '' : ' hidden') + '>' +
          selectField({ name: 'videoSource', label: 'الفيديو منين؟', value: L.videoSource || 'youtube', empty: '', options: [
            { value: 'youtube', label: 'لينك يوتيوب' }, { value: 'upload', label: 'أرفعه من الجهاز' }
          ] }) +
          '<div data-when="youtube"' + (L.videoSource === 'upload' ? ' hidden' : '') + '>' + field({ name: 'videoUrl', label: 'لينك الفيديو', placeholder: 'https://youtube.com/…', value: L.videoUrl || '', hint: 'يوتيوب أو درايف. الفيديو نفسه بيشتغل من مكانه.' }) + '</div>' +
          '<div data-when="upload"' + (L.videoSource === 'upload' ? '' : ' hidden') + '>' + fileSlot('videoFileId', 'ملف الفيديو', 'MP4، ولحد 1.5 ميجا في النسخة دي', L.videoFileId) + '</div>' +
          photoPicker('l-cover', L.cover || '', 'صورة غلاف الحصة') +
        '</div>' +
        '<div data-when="centre"' + (kind === 'centre' ? '' : ' hidden') + '>' +
          field({ name: 'location', label: 'مكان المركز', placeholder: 'مركز النور — شارع الجيش', value: L.location || '' }) +
          field({ name: 'mapUrl', label: 'لينك موقع المركز', placeholder: 'https://maps.google.com/…', value: L.mapUrl || '', hint: 'الطالب بيفتحه من حصصه عشان يوصل.' }) +
        '</div>' +
        '<div class="field-block" style="margin-top:6px"><label>الحصة دي داخلة في الاشتراك ولا بفلوس؟</label>' +
          '<div class="kind-grid">' +
            '<label class="kind-card' + (paidMode === 'sub' ? ' on' : '') + '"><input type="radio" name="paidMode" value="sub"' + (paidMode === 'sub' ? ' checked' : '') + ' />' +
              '<b>داخلة في الاشتراك</b><span>مفيش سعر، والطالب بيدخل باشتراكه</span></label>' +
            '<label class="kind-card' + (paidMode === 'paid' ? ' on' : '') + '"><input type="radio" name="paidMode" value="paid"' + (paidMode === 'paid' ? ' checked' : '') + ' />' +
              '<b>بفلوس</b><span>سعر للحصة، والطالب بيدفعه لوحده</span></label>' +
          '</div>' +
          '<div data-when="paid"' + (paidMode === 'paid' ? '' : ' hidden') + '>' +
            '<div class="field-block" style="margin-top:10px">' +
              field({ name: 'price', label: 'سعر الحصة (ج.م)', type: 'number', value: L.price || '', placeholder: '150' }) +
            '</div>' +
            '<div class="field-block" style="margin-top:10px"><label>طرق الدفع اللي تقبلها في الحصة دي</label>' +
              '<div class="check-grid">' + [['bank', 'تحويل بنكي'], ['instapay', 'إنستا باي'], ['wallet', 'محفظة إلكترونية'], ['fawry', 'فوري']].map(function (m) {
                var on = !L.payMethods || L.payMethods.indexOf(m[0]) > -1;
                return '<label class="check-row"><input type="checkbox" name="payMethod" value="' + m[0] + '"' + (on ? ' checked' : '') + ' /> ' + m[1] + '</label>';
              }).join('') + '</div>' +
              '<p class="fhint">الطالب بيدفع ويصوّر التحويل، والحصة بتفتح بعد ما توافق على الدفع.</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
        field({ name: 'desc', label: 'وصف الحصة', textarea: true, value: L.desc || '', placeholder: 'هنشرح إيه، وإيه المطلوب قبل الحصة.' }) +
        '<div class="form-grid2" style="margin-top:12px">' +
          fileSlot('handoutId', 'ورقة الحصة', 'PDF أو صورة', L.handoutId) +
          fileSlot('bookId', 'الكتاب / المذكرة', 'PDF أو صورة', L.bookId) +
        '</div>' +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">' + (editing ? 'احفظ التعديل' : 'اعمل الحصة') + '</button>' +
        '<button type="button" class="btn btn-glass" data-act="cancel">إلغاء</button></div>' +
      '</form></section>';
  }

  var kinds = [['', 'الكل'], ['live', 'بث مباشر'], ['recorded', 'مسجلة'], ['centre', 'في المركز']];
  var curKind = ui.lessonKind || '';
  var shownLessons = curKind ? lessons.filter(function (l) { return l.kind === curKind; }) : lessons;
  var html = '<section class="pg-head"><div class="pg-head-t"><h1>الحصص</h1><p>' + lessons.length + ' حصة على النظام · ' + lessons.filter(function (l) { return parseTS(l.startsAt) > new Date(); }).length + ' جاية</p></div>' +
    '<div class="pg-actions"><button type="button" class="btn btn-solid btn-sm" data-act="new-lesson">حصة جديدة</button></div></section>';
  html += '<section class="card"><div class="card-h"><div><h3>' + (curKind ? kinds.filter(function (k) { return k[0] === curKind; })[0][1] : 'كل الحصص') + '</h3><p class="card-sub">' + shownLessons.length + ' حصة</p></div>' +
    '<input class="inp" type="search" placeholder="دوّر بعنوان الحصة" data-search="#lessons-list" style="max-width:240px"></div>' +
    '<div class="seg">' + kinds.map(function (k) {
      var n = k[0] ? lessons.filter(function (l) { return l.kind === k[0]; }).length : lessons.length;
      return '<button type="button" class="seg-i' + (k[0] === curKind ? ' on' : '') + '" data-act="lesson-kind" data-id="' + k[0] + '">' + k[1] + ' <b>' + n + '</b></button>';
    }).join('') + '</div>';
  lessons = shownLessons;
  if (!lessons.length) {
    html += emptyBox('مفيش حصص', 'اعمل أول حصة: عنوان ووقت ونوع، وارفع ورقة الحصة.');
  } else {
    html += '<div id="lessons-list" class="feed">';
    lessons.forEach(function (l) {
      var g = l.groupId ? getGroup(l.groupId) : null;
      var past = parseTS(l.startsAt) < new Date();
      var cover = l.cover || '';
      var gs = l.groupId ? groupStudents(l.groupId) : [];
      var watched = gs.filter(function (x) { return watchProgress(l, x) > 0; }).length;
      var liveNow = l.kind === 'live' && lessonJoinOpen(l);
      html += '<article class="post post-lesson ' + esc(l.kind) + '">' +
        '<div class="post-media' + (cover ? ' has-img' : '') + '">' +
          (cover ? '<img src="' + esc(cover) + '" alt="" />' :
            '<div class="post-media-empty kind-' + esc(l.kind) + '">' +
              '<span class="pme-ic">' + (l.kind === 'live' ? '●' : l.kind === 'recorded' ? '▶' : '⌖') + '</span>' +
              (l.kind === 'live'
                ? (liveNow && l.streamUrl
                    ? '<a class="btn btn-solid btn-sm" href="' + esc(l.streamUrl) + '" target="_blank" rel="noopener noreferrer">ابدأ البث</a>'
                    : '<span class="pme-note">' + (l.streamUrl ? 'مفيش بث شغال دلوقتي — البث بيفتح قبل المعاد.' : 'مفيش لينك بث لسه — حطه من «تعديل».') + '</span>')
                : (l.kind === 'recorded'
                    ? '<span class="pme-note">' + (l.videoUrl ? 'الفيديو متسجل وجاهز' : 'الفيديو لسه مش مرفوع') + '</span>'
                    : '<span class="pme-note">' + esc(l.location || 'حدّد مكان المركز من «تعديل».') + '</span>')) +
            '</div>') +
          '<div class="post-media-top">' +
            '<span class="pill ' + (liveNow ? 'live' : (past ? 'ghost' : 'ok')) + '">' +
              (liveNow ? 'شغالة دلوقتي' : (past ? 'خلصت' : esc(until(l.startsAt)))) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="post-head">' +
          '<div class="grow"><h4>' + esc(l.title) + '</h4>' +
            '<p>' + (g ? esc(g.name) : 'بدون مرحلة') + ' · ' + esc(lessonKindLabel(l.kind)) + (lessonIsPaid(l) && Number(l.price) > 0 ? ' · ' + Number(l.price) + ' ج.م' : '') + '</p></div>' +
        '</div>' +
        '<div class="post-meta">' +
          '<span>🗓 ' + esc(when(l.startsAt)) + '</span>' +
          '<span>⏱ ' + esc(String(l.duration || 60)) + ' دقيقة</span>' +
          (Number(l.capacity) ? '<span>الأماكن المحجوزة ' + lessonSeatsTaken(l) + ' من ' + Number(l.capacity) + '</span>' : '') +
          (gs.length ? '<span>' + gs.length + ' طالب في المرحلة</span>' : '') +
        '</div>' +
        (l.desc ? '<div class="post-body"><p>' + esc(l.desc) + '</p></div>' : '') +
        '<div class="post-tags">' +
          (l.hidden ? '<span class="pill warn">متخفية عن الطلبة</span>' : '') +
          (l.kind === 'live' && l.streamUrl ? '<span class="pill ok">لينك الحصة · ' + esc(meetingHostLabel(l.streamUrl)) + '</span>' : '') +
          (l.kind === 'recorded' && l.videoUrl ? '<span class="pill ghost">فيه فيديو</span>' : '') +
          (l.kind === 'centre' && l.location ? '<span class="pill ghost">' + esc(l.location) + '</span>' : '') +
          (getFile(l.handoutId) ? '<a class="pill" href="' + esc(getFile(l.handoutId).url || getFile(l.handoutId).dataUrl) + '" target="_blank" rel="noopener">ورقة الحصة</a>' : '') +
          (getFile(l.bookId) ? '<a class="pill" href="' + esc(getFile(l.bookId).url || getFile(l.bookId).dataUrl) + '" target="_blank" rel="noopener">الكتاب</a>' : '') +
        '</div>' +
        (l.kind === 'recorded' && gs.length ? '<div class="post-progress"><div class="lc-progress"><i style="width:' + Math.round(watched / gs.length * 100) + '%"></i></div>' +
          '<p class="muted-line sm">' + watched + ' من ' + gs.length + ' طالب بدأوا يتفرجوا</p></div>' : '') +
        '<div class="post-foot">' +
          (l.kind === 'live' && l.streamUrl ? '<a class="btn ' + (liveNow ? 'btn-solid' : 'btn-glass') + ' btn-sm" href="' + esc(l.streamUrl) + '" target="_blank" rel="noopener noreferrer">افتح البث</a>' +
            '<button type="button" class="btn btn-glass btn-sm" data-act="copy-url" data-url="' + esc(l.streamUrl) + '">انسخ اللينك</button>' : '') +
          (l.kind === 'live' && !l.streamUrl ? '<a class="btn btn-glass btn-sm" href="#/teacher/lessons/' + esc(l.id) + '">حط لينك الحصة</a>' : '') +
          (l.kind === 'recorded' && l.videoUrl ? '<a class="btn btn-glass btn-sm" href="' + esc(l.videoUrl) + '" target="_blank" rel="noopener noreferrer">الفيديو</a>' : '') +
          (l.kind === 'live' ? (l.released
              ? '<span class="pill ok">نزلت للطلبة</span>'
              : (l.hidden ? '' : '<button type="button" class="btn btn-solid btn-sm" data-act="lesson-release" data-id="' + esc(l.id) + '">خلصت — نزّلها للطلبة</button>')) : '') +
          '<button type="button" class="btn ' + (l.hidden ? 'btn-solid' : 'btn-glass') + ' btn-sm" data-act="lesson-toggle" data-id="' + esc(l.id) + '">' + (l.hidden ? 'رجّعها للطلبة' : 'وقّفها') + '</button>' +
          '<a class="btn btn-glass btn-sm" href="#/teacher/attendance/' + esc(l.id) + '">الحضور</a>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="edit-lesson" data-id="' + esc(l.id) + '">تعديل</button>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="del-lesson" data-id="' + esc(l.id) + '">مسح</button>' +
        '</div>' +
      '</article>';
    });
    html += '</div>';
  }
  html += '</section>';
  return html;
}
/* ---------- registration requests ---------- */

function myRequests(tid) { return (db.requests || []).filter(function (r) { return r && r.teacherId === tid; }); }
/* a student gets a real login account on his own phone number, so the password
   the teacher hands him works on his device and not just on the teacher's */
function sbEnsureStudentAuth(phone, password) {
  var email = sbEmail('s', phone);
  /* signed out on purpose: a signup sent with the teacher's token is refused,
     the new account has to be created as an anonymous request */
  var hdr = { apikey: SB.key, 'Content-Type': 'application/json' };
  return fetch(SB.url + '/auth/v1/signup', { method: 'POST', headers: hdr, body: JSON.stringify({ email: email, password: password }) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
    .then(function (r) {
      if (r.ok && r.body && r.body.user) return r.body.user.id;
      return fetch(SB.url + '/auth/v1/token?grant_type=password', { method: 'POST', headers: hdr, body: JSON.stringify({ email: email, password: password }) })
        .then(function (g) { return g.json().catch(function () { return {}; }); })
        .then(function (g) { return (g && g.user) ? g.user.id : null; });
    }).catch(function () { return null; });
}
function sbLinkStudent(teacherId, phone, uidv) {
  if (!uidv) return;
  sbRest('students?teacher_id=eq.' + teacherId + '&phone=eq.' + encodeURIComponent(phone), 'PATCH',
    { user_id: uidv }, { Prefer: 'return=minimal' });
}

/* the workspace keeps itself current: the lists and badges behind the teacher
   pages are re-read on a short beat and redrawn only when something changed */
var _liveTimer = null, _liveSig = '';
function liveStart() {
  if (_liveTimer) return;
  _liveTimer = setInterval(function () {
    if (!sess || !sess.tok || sess.role !== 'teacher' || document.hidden) return;
    var tid = sess.id;
    Promise.all([
      sbRest('students?select=id,subscription_state,name,phone&teacher_id=eq.' + tid),
      sbRest('payment_requests?select=id,status&teacher_id=eq.' + tid)
    ]).then(function (a) {
      var rows = (a[0] && a[0].body) || [], pays = (a[1] && a[1].body) || [];
      var sig = JSON.stringify([rows.map(function (x) { return x.id + x.subscription_state; }).sort(),
        pays.map(function (x) { return x.id + x.status; }).sort()]);
      if (sig === _liveSig) return;
      var first = !_liveSig;
      _liveSig = sig;
      if (first) return;
      var t = getTeacher(tid);
      if (!t) return;
      sbPullModules(t).then(function () { saveLocalOnly(); render(); });
    }).catch(function () {});
  }, 6000);
}

function pendingRequests(tid) { return myRequests(tid).filter(function (r) { return r.status === 'pending'; }); }

function avatarInitials(name) {
  var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  var ini = (parts[0] || '').slice(0, 1);
  return '<span class="avatar avatar-ini" aria-hidden="true">' + esc(ini || '؟') + '</span>';
}

/* a missing photo must never render the browser's broken-image glyph: fall back
   to the initial on a solid disc, and swap to it if the url fails to load */
/* a stored "photo" that is really the site logo or an empty placeholder is not a face:
   fall back to initials instead of drawing a washed-out logo in a circle */
function isLogoPic(u) {
  var s = String(u || '').toLowerCase();
  if (!s) return true;
  return /(^|\/)(logo|brand|icon|favicon)[^\/]*\.(png|svg|jpe?g|webp|gif)(\?|$)/.test(s) ||
         /logo-\d+\.(png|svg|jpe?g|webp)/.test(s) ||
         /assets\/logo/.test(s);
}
function avaImg(photo, name, extra) {
  var cls = 'avatar' + (extra ? ' ' + extra : '');
  var ini = (String(name || '').trim().split(/\s+/)[0] || '').slice(0, 1) || '؟';
  var fb = '<span class="' + cls + ' avatar-ini" aria-hidden="true">' + esc(ini) + '</span>';
  if (!photo || isLogoPic(photo)) return fb;
  return '<img class="' + cls + '" src="' + esc(photo) + '" alt="" onerror="this.outerHTML=\'' + esc(fb) + '\'" />';
}

/* ---------- dark mode: one switch per device, remembered on this device ---------- */
var THEME_KEY = 'sahlahaly.theme.v1';
function themeNow() { try { return localStorage.getItem(THEME_KEY) === 'dark'; } catch (e) { return false; } }
function applyTheme(on) {
  document.documentElement.setAttribute('data-theme', on ? 'dark' : 'light');
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', on ? '#0A0E1C' : '#04050a');
  try { localStorage.setItem(THEME_KEY, on ? 'dark' : 'light'); } catch (e) {}
}
function toggleTheme() { applyTheme(!themeNow()); render(); }
function themeBtn() {
  var on = themeNow();
  var sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/></svg>';
  var moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.4A8.4 8.4 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4z"/></svg>';
  return '<button type="button" class="btn btn-glass btn-sm theme-btn" data-act="theme" aria-label="' +
    (on ? 'الوضع النهاري' : 'الوضع الليلي') + '" title="' + (on ? 'الوضع النهاري' : 'الوضع الليلي') + '">' +
    (on ? sun : moon) + '</button>';
}
applyTheme(themeNow());

function tRequests(t) {
  var reqs = myRequests(t.id).slice().sort(function (a, b) { return byDate(b.at, a.at); });
  db.students.forEach(function (st) {
    if (st.teacherId === t.id && st.state === 'pending' && !reqs.some(function (r) { return r.id === st.id; })) {
      reqs.push({ id: st.id, teacherId: st.teacherId, name: st.name, phone: st.phone, grade: st.grade || '',
        guardian: st.guardian || '', guardianPhone: st.guardianPhone || '', photo: st.photo || '',
        payShot: st.payShot || '', proof: st.proof || '', payFrom: st.payFrom || '', payPhone: st.payPhone || '',
        at: st.createdAt || nowISO(), status: 'pending', cloud: true });
    }
  });
  /* one card per person: the same student can arrive twice (a request row and a
     pending student row, or a double submit). Keep the newest, drop the twins. */
  var seenKey = {};
  reqs = reqs.filter(function (r) {
    if (!r.phone) return true;
    var k = String(r.phone) + '|' + (r.status === 'pending' ? 'p' : 'd');
    if (seenKey[k]) return false;
    seenKey[k] = true;
    return true;
  });
  var pending = reqs.filter(function (r) { return r.status === 'pending'; });
  var done = reqs.filter(function (r) { return r.status !== 'pending'; });

  var approvedN = done.filter(function (r) { return r.status === 'approved'; }).length;
  var rejected = done.filter(function (r) { return r.status !== 'approved'; });
  var rsf = ui.statFilter || '';
  var stats = '<div class="stats s4">' +
    statFilter(pending.length, 'مستني ردك', 'pending', rsf) +
    statCell(approvedN, 'اتقبلوا', '#/teacher/students') +
    statFilter(rejected.length, 'اترفضوا', 'rejected', rsf) +
    statCell(myStudents(t.id).length, 'طلبة عندك', '#/teacher/students') +
  '</div>';
  var accNote = '';
  if (ui.acceptNote) {
    var an = ui.acceptNote;
    accNote = '<div class="note" style="margin-bottom:14px"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg><span>' +
      'تم القبول — <b>' + esc(an.name) + '</b> بقى طالب عندك. ' +
      (an.hasLogin
        ? 'يدخل من «تسجيل الدخول» برقم موبايله وكلمة السر اللي كتبها بنفسه وقت التسجيل — مفيش باسورد تبعتهوله.'
        : 'لسه ماعملش كلمة سر: قوله يفتح صفحة الدخول ويختار «اختار كلمة السر بتاعتك»، يكتب رقمه ويحدد كلمة سر بنفسه.') +
      (an.id ? ' <a class="btn btn-solid btn-sm" style="margin-inline-start:10px" href="#/teacher/student/' + esc(an.id) + '">افتح ملف الطالب</a>' : '') +
      '</span></div>';
  }
  if (rsf === 'rejected') {
    return accNote + stats + '<section class="t-card page-fill"><div class="card-head"><h3>طلبات اترفضت</h3>' +
      '<span class="pill">' + rejected.length + '</span></div>' +
      (rejected.length ? rejected.slice(0, 20).map(function (r) {
        return '<div class="att-row"><div class="grow"><b>' + esc(r.name) + '</b><p>' + esc(when(r.at)) + '</p></div>' +
          '<span class="pill ghost">اترفض</span></div>';
      }).join('') : '<div class="fill-empty">' + emptyBox('مفيش طلبات مرفوضة', 'كل الطلبات اللي وصلتك اتقبلت.') +
        '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-solid btn-sm" data-act="stat-filter" data-id="pending">اعرض المستنية</button></div></div>') +
      '</section>';
  }
  var html = accNote + stats + '<section class="t-card page-fill">' +
    '<div class="card-head"><h3>طلبات التسجيل</h3><span class="pill ' + (pending.length ? 'warn' : 'ok') + '">' + pending.length + ' مستني</span></div>' +
    '<p class="muted-line">الطالب بيبعت طلب، وإنت اللي بتقبله. مش بيتعمل حساب غير لما توافق.</p>' +
    (planAtCap(t) ? '<p class="warn-line">وصلت لحد خطتك: ' + planOf(t).cap + ' طالب. الطلبات الجديدة بتستنى هنا، وتقدر تترقّى من <a href="#/teacher/settings">الإعدادات</a>.</p>' : '');
  if (!pending.length) {
    html += '<div class="req-empty">' +
      emptyBox('مفيش طلبات جديدة', 'لما طالب يسجل من صفحتك، طلبه هيظهر هنا.') +
      '<div class="t-card req-empty-side"><h4>إزاي الطلب بيوصلك؟</h4>' +
        '<p class="muted-line">الطالب بيدخل صفحتك العامة، يختار مرحلته، يحوّل على طريقة تحصيل من اللي حطيتها في الإعدادات، ويرفع صورة التحويل. الطلب بيقف هنا لحد ما تقبله.</p>' +
        '<p class="muted-line">لما تقبله، الحساب بيتعمل على رقمه، وتقدر تفتح ملفه على طول من نفس البانر.</p>' +
        '<div class="form-actions"><a class="btn btn-solid btn-sm" href="#/teacher/students">الطلبة عندك</a>' +
        '<a class="btn btn-glass btn-sm" href="#/teacher/settings">طرق التحصيل</a></div>' +
      '</div>' +
    '</div>';
  } else {
    html += '<div class="req-grid">';
    pending.forEach(function (r) {
      var g = r.groupId ? getGroup(r.groupId) : null;
      html += '<div class="req-card">' +
        '<div class="rq-head">' + (r.photo
          ? '<img class="avatar" src="' + esc(r.photo) + '" alt="" onerror="this.outerHTML=\'' + esc(avatarInitials(r.name)) + '\'" />'
          : avatarInitials(r.name)) +
          '<div class="grow"><b>' + esc(r.name) + '</b>' +
            '<p>' + esc(r.grade || '') + (g ? ' · ' + esc(g.name) : '') + '</p>' +
            '<p class="muted-line sm">' + esc(when(r.at)) + '</p></div></div>' +
        '<div class="rq-facts">' +
          '<div><span>موبايل الطالب</span><b>' + esc(r.phone || '') + '</b></div>' +
          '<div><span>ولي الأمر</span><b>' + esc(r.guardian || '—') + '</b></div>' +
          '<div><span>رقم ولي الأمر</span><b>' + esc(r.guardianPhone || '—') + '</b></div>' +
        '</div>' +
        ((r.payShot || r.proof) ? '<div class="pay-proof"><p class="muted-line sm">حوّل من: <b>' + esc(r.payFrom || '—') + '</b>' + (r.payPhone ? ' · ' + esc(r.payPhone) : '') + (r.payTime ? ' · ' + esc(when(r.payTime)) : '') + '</p>' +
          (r.proof || getFile(r.payShot) ? '<button type="button" class="pay-shot-btn" data-act="proof-open" data-src="' + esc(r.proof || getFile(r.payShot).url || getFile(r.payShot).dataUrl) + '">' +
            '<img class="pay-shot" src="' + esc(r.proof || getFile(r.payShot).url || getFile(r.payShot).dataUrl) + '" alt="إثبات التحويل" />' +
            '<span class="pay-shot-zoom">اضغط لعرض الصورة بالحجم الكامل</span></button>' : '') + '</div>' : '') +
        (function () {
          var gs = myGroups(t.id);
          if (!gs.length) return '<p class="fhint" style="margin:12px 0 0">لسه مفيش مراحل. اكتب مراحلك من الإعدادات الأول، وبعدها اقبل الطالب فيها.</p>';
          return '<div class="field-block" style="margin-top:12px"><label>هيدخل مرحلة إيه؟ *</label>' +
            '<select id="rg-' + esc(r.id) + '" name="rgroup" class="inp">' +
            gs.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === r.groupId ? ' selected' : '') + '>' + esc(g.name) + (g.from ? ' · ' + esc(g.from) + (g.to ? '–' + esc(g.to) : '') : '') + '</option>'; }).join('') +
            '</select><p class="fhint">الطالب هيشوف حصص ومهام ومذكرات مرحلته بس.</p></div>';
        })() +
        '<div class="form-actions">' +
          '<button type="button" class="btn btn-solid btn-sm" data-act="req-accept" data-id="' + esc(r.id) + '">اقبل الطالب</button>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="req-decline" data-id="' + esc(r.id) + '">ارفض</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
  }
  html += '</section>';

  if (done.length) {
    html += '<section class="t-card"><h3>طلبات اتراجعت</h3>' + done.slice(0, 10).map(function (r) {
      return '<div class="att-row"><div class="grow"><b>' + esc(r.name) + '</b><p>' + esc(when(r.at)) + '</p></div>' +
        '<span class="pill ' + (r.status === 'approved' ? 'ok' : 'ghost') + '">' + (r.status === 'approved' ? 'اتقبل' : 'اترفض') + '</span></div>';
    }).join('') + '</section>';
  }
  return html;
}

function acceptRequest(id, gid) {
  console.log('[accept] id=' + id + ' gid=' + gid + ' students=' + (db.students || []).length + ' requests=' + (db.requests || []).length);
  /* the server is the only truth here: one PATCH by phone accepts the person
     and every duplicate row of his at once, and nothing local can write it back */
  var cloudSt = null;
  db.students.forEach(function (x) { if (x.id === id) cloudSt = x; });
  var r = null;
  (db.requests || []).forEach(function (x) { if (x.id === id) r = x; });
  var who = cloudSt || (r && r.status === 'pending' ? { teacherId: r.teacherId, name: r.name, phone: r.phone, grade: r.grade } : null);
  if (!who) {
    console.log('[accept] bail=unknown-id');
    toast('الطلب مش موجود في الصفحة، بنحدّثها');
    var t9 = getTeacher(sess.id);
    if (t9) sbPullModules(t9).then(function () { saveLocalOnly(); render(); });
    return;
  }
  var tid = who.teacherId || sess.id;
  var tcap = getTeacher(tid);
  if (tcap && planAtCap(tcap) && !cloudSt) {
    toast('وصلت لحد خطتك: ' + planOf(tcap).cap + ' طالب. الطلب بيفضل مستني لحد ما تترقّى.');
    return;
  }
  gid = gid || who.grade || '';
  console.log('[accept] path=by-phone phone=' + who.phone + ' teacher=' + tid);
  sbRest('students?teacher_id=eq.' + tid + '&phone=eq.' + encodeURIComponent(who.phone) + '&select=id,user_id', 'PATCH',
    { subscription_state: 'active' }, { Prefer: 'return=representation' }).then(function (pr) {
    console.log('[accept] patch=' + (pr && pr.status) + ' ok=' + !!(pr && pr.ok));
    if (!pr || !pr.ok) { toast('مقدرناش نقبل الطالب، جرّب تاني'); return; }
    var hitRows = (pr.body && pr.body.length) ? pr.body : null;
    if (!hitRows) {
      /* a false success is worse than an error: without a row on the server the
         student stays pending no matter what this screen says */
      toast('مفيش طالب مسجل بالرقم ده على السيرفر — الطلب مش مكتمل');
      ui.flash = 'الطلب مش مقبول: مفيش صف للطالب بالرقم <b>' + esc(who.phone) + '</b> على السيرفر. ' +
        'يعني التسجيل وقف قبل ما يتسجل. قوله يسجل تاني من صفحتك العامة.';
      render();
      return;
    }
    var hasLogin = hitRows.some(function (x) { return !!x.user_id; });
    db.students.forEach(function (x) {
      if (x.teacherId === tid && x.phone === who.phone) { x.state = 'active'; if (gid) x.grade = gid; }
    });
    if (r) { r.status = 'approved'; r.decidedAt = nowISO(); }
    /* the decision has to land on the server row too, or the request comes back
       as pending on the next load and it looks like the accept did nothing */
    sbRest('teacher_registrations?id=eq.' + r.id, 'PATCH', { status: 'approved', decided_at: nowISO() }, { Prefer: 'return=minimal' });
    saveLocalOnly(); render();
    toast('تم القبول — ' + who.name + ' بقى طالب عندك');
    var stRow = null;
    db.students.forEach(function (x) { if (x.teacherId === tid && x.phone === who.phone) stRow = x; });
    ui.acceptNote = { name: who.name, hasLogin: hasLogin, id: stRow ? stRow.id : '' };
    var openBtn = stRow ? ' <a class="btn btn-solid btn-sm" style="margin-inline-start:10px" href="#/teacher/student/' + esc(stRow.id) + '">افتح ملف الطالب</a>' : '';
    ui.flash = hasLogin
      ? 'تم القبول — ' + esc(who.name) + ' بقى طالب عندك. يدخل من «تسجيل الدخول» برقم موبايله وكلمة السر اللي كتبها بنفسه وقت التسجيل — مفيش باسورد تبعتهوله.' + openBtn
      : 'تم القبول — ' + esc(who.name) + ' بقى طالب عندك، بس لسه ماعملش كلمة سر. قوله يفتح صفحة الدخول ويختار «اختار كلمة السر بتاعتك» ويكتب رقمه ويحددها بنفسه.' + openBtn;
    render();
  });
}

function declineRequest(id) {
  var r = null;
  (db.requests || []).forEach(function (x) { if (x.id === id) r = x; });
  if (!r) return;
  r.status = 'declined'; r.decidedAt = nowISO(); ui.acceptNote = null;
  sbRest('teacher_registrations?id=eq.' + r.id, 'PATCH', { status: 'declined', decided_at: nowISO() }, { Prefer: 'return=minimal' });
  saveDB(); toast('الطلب اترفض'); render();
}

/* ---------- groups ---------- */

/* ---------- exams + homework ---------- */

function isManual(q) {
  if (q.type === 'mcq' && (q.answer === undefined || q.answer === null || q.answer === '')) return true;
  return q.type === 'short' || q.type === 'fill' || q.type === 'long' || q.type === 'essay' || q.type === 'file';
}
function qTypeLabel(q) {
  return q.type === 'mcq' ? 'اختيار من متعدد' : q.type === 'tf' ? 'صح أو غلط' : q.type === 'short' ? 'إجابة قصيرة'
    : q.type === 'fill' ? 'أكمل' : q.type === 'file' ? 'مشروع — رفع ملف' : 'إجابة طويلة';
}
function answerLabel(q, a) {
  if (a === undefined || a === null || a === '') return '—';
  if (q.type === 'mcq') { var c = (q.choices || [])[Number(a)]; return c === undefined ? '—' : c; }
  if (q.type === 'tf') return String(a) === 'true' ? 'صح' : 'غلط';
  return String(a);
}
function qModelAnswer(q) {
  if (q.type === 'mcq') return (q.choices || [])[q.answer] || '';
  if (q.type === 'tf') return q.answer === true ? 'صح' : 'غلط';
  return q.answer || '';
}


/* the folder name travels on the handout itself: the student's view of the
   teacher does not carry the folder list, so each file knows where it sits */
function folderNameOf(t, id) {
  if (!id) return '';
  var f = ((t && t.folders) || []).filter(function (x) { return x.id === id; })[0];
  return f ? f.name : '';
}

function tHandouts(t) {
  var all = (db.handouts || []).filter(function (h) { return h.teacherId === t.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  var folders = (t.folders || []).slice();
  var cur = ui.hFolder === undefined ? '' : ui.hFolder;
  if (cur && !folders.filter(function (f) { return f.id === cur; }).length) cur = '';
  var list = cur ? all.filter(function (h) { return (h.folderId || '') === cur; }) : all;

  var rail = '<section class="t-card"><div class="card-head"><h3>الفولدرات</h3>' +
    '<button type="button" class="btn btn-solid btn-sm" data-act="folder-new">فولدر جديد</button></div>' +
    '<p class="muted-line">رتّب الملازم في فولدرات: «الفصل الأول»، «مراجعات»، «امتحانات قديمة». الطالب بيشوف نفس الترتيب.</p>' +
    '<div class="ann-rail" style="margin-top:12px">' +
      '<a class="ann-rail-i' + (cur === '' ? ' on' : '') + '" href="#/teacher/handouts" data-act="hfolder" data-id=""><b>كل الملازم</b>' +
        '<span>' + all.length + ' ملزمة</span><i>من غير تقسيم</i></a>' +
      folders.map(function (f) {
        var n = all.filter(function (h) { return h.folderId === f.id; }).length;
        return '<a class="ann-rail-i' + (cur === f.id ? ' on' : '') + '" href="#/teacher/handouts" data-act="hfolder" data-id="' + esc(f.id) + '">' +
          '<b>' + esc(f.name) + '</b><span>' + n + ' ملزمة</span>' +
          '<i><button type="button" class="btn btn-glass btn-sm" data-act="folder-del" data-id="' + esc(f.id) + '">امسح الفولدر</button></i></a>';
      }).join('') +
    '</div></section>';

  if (ui.compose === 'folder') {
    rail += '<section class="t-card"><h3>فولدر جديد</h3><form data-form="folder-add" novalidate>' +
      field({ name: 'folderName', label: 'اسم الفولدر', required: true, placeholder: 'الفصل الأول' }) +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">ضيف</button>' +
      '<button type="button" class="btn btn-glass" data-act="cancel">إلغاء</button></div></form></section>';
  }

  var html = '<section class="t-card"><div class="card-head"><h3>الملازم</h3><span class="pill">' + list.length + '</span></div>' +
    '<p class="muted-line">كل الملازم في مكان واحد: اللي رفعتها من هنا، واللي رفعتها من جوّه حصة. اضغط «التفاصيل» على أي ملزمة تشوف كل حاجة عنها.</p>' +
    '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-solid btn-sm" data-act="h-new">ارفع ملزمة</button></div>' +
    (ui.compose === 'handout' ? '<form data-form="handout-add" novalidate style="margin-top:14px">' +
      field({ name: 'htitle', label: 'اسم الملزمة', placeholder: 'مذكرة الفصل الأول — الحركة الدائرية', required: true }) +
      selectField({ name: 'hgroup', label: 'لمرحلة إيه؟', required: true, value: '', empty: 'اختار المرحلة', options: myGroups(t.id).map(function (g) { return { value: g.id, label: g.name }; }) }) +
      (folders.length ? selectField({ name: 'hfolder', label: 'الفولدر', value: cur, empty: 'من غير فولدر',
        options: folders.map(function (f) { return { value: f.id, label: f.name }; }) }) : '') +
      fileSlot('hfile', 'الملف', 'PDF أو صورة، لحد 1.5 ميجا', '') +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">ارفع الملزمة</button>' +
      '<button type="button" class="btn btn-glass" data-act="h-cancel">إلغاء</button></div>' +
    '</form>' : '') + '</section>';

  var view = ui.hView ? list.filter(function (x) { return x.id === ui.hView; })[0] : null;
  var details = '';
  if (view) {
    var vf = getFile(view.fileId) || (view.fileUrl ? { url: view.fileUrl, name: view.fileName, size: view.fileSize } : null);
    details = '<section class="t-card hview"><div class="card-head"><h3>' + esc(view.title) + '</h3>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="h-close">إغلاق</button></div>' +
      '<div class="hview-rows">' +
        '<div class="hview-row"><span>الملف</span><b>' + esc(vf ? vf.name : 'الملف مش موجود') + '</b></div>' +
        '<div class="hview-row"><span>الحجم</span><b>' + esc(vf && vf.size ? fmtSize(vf.size) : '—') + '</b></div>' +
        '<div class="hview-row"><span>المرحلة</span><b>' + esc(view.groupId || 'كل المراحل') + '</b></div>' +
        '<div class="hview-row"><span>الفولدر</span><b>' + esc(view.folderName || 'من غير فولدر') + '</b></div>' +
        '<div class="hview-row"><span>اترفعت</span><b>' + esc(when(view.at)) + '</b></div>' +
      '</div>' +
      '<div class="form-actions" style="margin-top:12px">' +
        (vf ? '<a class="btn btn-solid btn-sm" href="' + esc(vf.url || vf.dataUrl) + '" target="_blank" rel="noopener">افتحها</a>' +
             '<a class="btn btn-glass btn-sm" href="' + esc(vf.url || vf.dataUrl) + '" download="' + esc(vf.name) + '">نزّلها</a>' : '') +
        '<button type="button" class="btn btn-glass btn-sm" data-act="h-del" data-id="' + esc(view.id) + '">امسح الملزمة</button>' +
      '</div></section>';
  }

  var rows = list.length ? list.map(function (h) {
    var f = getFile(h.fileId) || (h.fileUrl ? { url: h.fileUrl, name: h.fileName, size: h.fileSize } : null);
    var fld = h.folderId ? folders.filter(function (x) { return x.id === h.folderId; })[0] : null;
    return '<div class="row-item hrow" data-hrow="' + esc(h.id) + '"><div class="grow"><h4>' + esc(h.title) + '</h4>' +
      '<p>' + (h.groupId && getGroup(h.groupId) ? esc(getGroup(h.groupId).name) + ' · ' : '') + (f ? esc(f.name) + ' · ' + fmtSize(f.size) : 'الملف مش موجود') + ' · ' + esc(when(h.at)) + '</p>' +
      (folders.length ? '<div class="form-actions" style="margin-top:8px">' +
        '<select class="inp" style="max-width:200px" data-act="h-move" data-id="' + esc(h.id) + '">' +
          '<option value=""' + (h.folderId ? '' : ' selected') + '>من غير فولدر</option>' +
          folders.map(function (x) { return '<option value="' + esc(x.id) + '"' + (h.folderId === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') +
        '</select></div>' : '') +
      '<div class="form-actions" style="margin-top:8px">' +
        (f ? '<a class="btn btn-glass btn-sm" href="' + esc(f.url || f.dataUrl) + '" target="_blank" rel="noopener">افتح</a>' +
             '<a class="btn btn-glass btn-sm" href="' + esc(f.url || f.dataUrl) + '" download="' + esc(f.name) + '">نزّل</a>' : '') +
        '<button type="button" class="btn btn-glass btn-sm" data-act="h-view" data-id="' + esc(h.id) + '">التفاصيل</button>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="h-del" data-id="' + esc(h.id) + '">امسح</button>' +
      '</div></div></div>';
  }).join('') : emptyBox(cur ? 'الفولدر فاضي' : 'مفيش ملازم لسه', cur ? 'انقل ملزمة للفولدر ده من القايمة، أو ارفع واحدة جديدة.' : 'ارفع أول ملزمة من الفورم.');

  return '<div class="t-split even">' + rail + '<div>' + details + '<section class="t-card"><h3>' + (cur ? esc((folders.filter(function (x) { return x.id === cur; })[0] || {}).name || 'الملازم') : 'كل الملازم') + '</h3>' + rows + '</section></div></div>' + html;
}
function sHandouts(s) {
  var list = (db.handouts || []).filter(function (h) { return h.teacherId === s.teacherId && (!h.groupId || studentGroupIds(s).indexOf(h.groupId) > -1); }).sort(function (a, b) { return byDate(b.at, a.at); });
  if (!list.length) return '<section class="t-card">' + emptyBox('مفيش ملازم لسه', 'المدرس لسه مارفعش ملازم.') + '</section>';
  var t = getTeacher(s.teacherId) || {};
  var order = [];
  list.forEach(function (h) {
    var nm = h.folderName || folderNameOf(t, h.folderId) || '';
    if (order.indexOf(nm) < 0) order.push(nm);
  });
  var groups = order.map(function (nm) {
    return { name: nm || 'الملازم', items: list.filter(function (h) { return (h.folderName || folderNameOf(t, h.folderId) || '') === nm; }) };
  });

  var total = list.length;
  return groups.map(function (g) {
    return '<section class="s-docs-group">' +
      '<div class="s-docs-gt"><h3>' + esc(g.name) + '</h3><span class="s-docs-count">' + g.items.length + ' ملف</span></div>' +
      '<div class="doc-grid">' +
      g.items.map(function (h) {
        var f = getFile(h.fileId) || (h.fileUrl ? { url: h.fileUrl, name: h.fileName, size: h.fileSize } : null);
        var nm = f ? String(f.name || '') : '';
        var ext = (nm.split('.').pop() || 'PDF').toUpperCase();
        if (ext.length > 4) ext = 'PDF';
        return '<article class="doc-card">' +
          '<span class="doc-ico">' + esc(ext) + '</span>' +
          '<div class="doc-main"><h4>' + esc(h.title) + '</h4>' +
            '<p>' + (f ? esc(nm) + (f.size ? ' · ' + fmtSize(f.size) : '') : 'الملف مش متاح دلوقتي') + '</p></div>' +
          (f ? '<div class="doc-acts">' +
            '<a class="btn btn-solid btn-sm" href="' + esc(f.url || f.dataUrl) + '" target="_blank" rel="noopener">افتحها</a>' +
            '<a class="btn btn-glass btn-sm" href="' + esc(f.url || f.dataUrl) + '" download="' + esc(nm) + '">نزّلها</a>' +
          '</div>' : '') +
        '</article>';
      }).join('') +
      '</div></section>';
  }).join('');
}
/* the teacher sets how many questions, then each question picks a type and
   shows only that type's fields: أكمل (text), اختيار (text + options),
   صح وغلط (text + which one is right), مقالي (text) */
function qOptHTML(i, k) {
  return '<div class="q-opt"><span class="q-opt-n">' + k + '</span>' +
    '<input type="text" name="qopt-' + i + '-' + k + '" placeholder="الاختيار ' + k + '" /></div>';
}
function qCardHTML(i) {
  return '<div class="q-card" data-qcard="' + i + '">' +
    '<div class="q-card-head"><b>سؤال ' + i + '</b>' +
      '<select name="qtype-' + i + '" class="q-type-sel" onchange="window.__qt(this)">' +
        '<option value="blank">أكمل</option><option value="mcq">اختيار</option>' +
        '<option value="tf">صح وغلط</option><option value="essay">مقالي</option>' +
      '</select></div>' +
    '<textarea class="q-text" name="qtext-' + i + '" rows="2" placeholder="اكتب السؤال"></textarea>' +
    '<div data-qf="mcq" hidden><div class="q-opts">' + qOptHTML(i, 1) + qOptHTML(i, 2) + qOptHTML(i, 3) + '</div>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="add-opt" data-q="' + i + '">إضافة اختيار</button></div>' +
    '<div data-qf="tf" hidden><div class="q-tf">' +
      '<label class="q-tf-opt"><input type="radio" name="qtf-' + i + '" value="true" checked /><span>صح</span></label>' +
      '<label class="q-tf-opt"><input type="radio" name="qtf-' + i + '" value="false" /><span>غلط</span></label>' +
    '</div></div>' +
  '</div>';
}
function qCardsHTML(n) {
  var out = '';
  for (var i = 1; i <= n; i++) out += qCardHTML(i);
  return out;
}
/* the number of questions is his to choose: the field rebuilds the cards as he
   types and keeps whatever he already wrote, and an empty card is never an error */
function qCountValue(v) {
  var n = Math.floor(Number(v) || 0);
  if (!isFinite(n) || n < 1) n = 1;
  if (n > 100) n = 100; /* a guard against a stuck key, never a limit he hits */
  return n;
}
function syncQCards(form, n) {
  var wrap = form.querySelector('#qcards');
  if (!wrap || !(n >= 1)) return; /* an emptied field never wipes what he already wrote */
  var keep = {};
  Array.prototype.forEach.call(wrap.querySelectorAll('[data-qcard]'), function (card) {
    keep[card.getAttribute('data-qcard')] = card.innerHTML;
  });
  wrap.innerHTML = qCardsHTML(n);
  Array.prototype.forEach.call(wrap.querySelectorAll('[data-qcard]'), function (card) {
    var old = keep[card.getAttribute('data-qcard')];
    if (old !== undefined) card.innerHTML = old; /* text, type, options all come back */
  });
}
window.__qt = function (sel) {
  var card = sel.closest ? sel.closest('[data-qcard]') : null;
  if (!card) return;
  var t = sel.value;
  Array.prototype.forEach.call(card.querySelectorAll('[data-qf]'), function (b) {
    b.hidden = b.getAttribute('data-qf') !== t;
  });
};
function qAddOpt(btn) {
  var i = btn.getAttribute('data-q');
  var box = btn.parentElement.querySelector('.q-opts');
  if (!box) return;
  box.insertAdjacentHTML('beforeend', qOptHTML(i, box.children.length + 1));
}

function tWork(t, kind) {
  var isExam = kind === 'exam';
  var p = routeParts();
  var id = p[2] || '';
  var list = isExam ? myExams(t.id) : myHws(t.id);

  if (id) {
    var w = isExam ? getExam(id) : getHw(id);
    if (!w || w.teacherId !== t.id) return emptyBox('مفيش', 'العنصر مش موجود.');
    return workEditor(t, w, kind);
  }

  if (ui.compose === kind) {
    var groups = myGroups(t.id);
    return '<section class="t-card">' +
      '<div class="card-head"><h3>' + (isExam ? 'امتحان جديد' : 'واجب جديد') + '</h3><button type="button" class="btn btn-glass btn-sm" data-act="cancel">إلغاء</button></div>' +
      '<form data-form="work-new" data-kind="' + kind + '" novalidate>' +
        field({ name: 'title', label: 'العنوان', placeholder: isExam ? 'امتحان الحركة الدائرية' : 'واجب مسائل الحركة الدائرية', required: true }) +
        '<div class="form-grid2" style="margin-top:12px">' +
          selectField({ name: 'type', label: 'النوع', required: true, value: 'electronic', empty: '', options: [
            { value: 'electronic', label: 'إلكتروني — أسئلة جوه النظام' },
            { value: 'paper', label: 'ورقي — ارفع الورقة والطالب يحلها ويصوّرها' }
          ] }) +
          selectField({ name: 'release', label: 'درجة الإجابات المكتوبة تظهر إمتى؟', required: true, value: 'review', empty: '', hint: 'صح وغلط والاختيار من متعدد بيتصححوا وبيظهر للطالب على طول، مهما اختارت هنا.', options: [
            { value: 'review', label: 'بعد ما أراجعها وأعتمدها' },
            { value: 'instant', label: 'على طول بعد التسليم' }
          ] }) +
          field({ name: 'opensAt', label: 'يفتح', type: 'datetime-local', value: dtLocal(nowISO()), required: true }) +
          field({ name: 'dueAt', label: 'يقفل', type: 'datetime-local', required: true }) +
          field({ name: 'paperMax', label: 'درجة الورقة (لو ورقي)', type: 'number', value: '', hint: 'الدرجة الكلية للورقة، عشان تحط درجة الطالب منها.' }) +
        '</div>' +
        '<div class="field-block" style="margin-top:12px"><label>بيروح لمين؟ *</label><div class="qtype-grid">' +
          [['stage', 'مرحلة', 'كل طلبة المرحلة'], ['students', 'طلبة معينين', 'تختار بالأسماء']].map(function (x) {
            return '<label class="qtype-card' + (x[0] === 'stage' ? ' on' : '') + '"><input type="radio" name="targetMode" value="' + x[0] + '"' + (x[0] === 'stage' ? ' checked' : '') + ' /><b>' + x[1] + '</b><span>' + x[2] + '</span></label>';
          }).join('') +
        '</div></div>' +
        '<div data-when="stage">' + selectField({ name: 'stage', label: 'المرحلة', value: '', empty: 'اختار المرحلة', options: stageList(t).map(function (x) { return { value: x, label: x }; }) }) + '</div>' +
        '<div data-when="students" hidden><div class="check-list">' + myStudents(t.id).map(function (st) {
            return '<label class="check-row"><input type="checkbox" name="targetStudent" value="' + esc(st.id) + '" /><span>' + esc(st.name) + (st.grade ? ' · ' + esc(st.grade) : '') + '</span></label>';
          }).join('') + '</div>' + errFor('targets') + '</div>' +
        '<div data-when-type="electronic">' +
          field({ name: 'qcount', label: 'عدد الأسئلة', type: 'number', value: '3', hint: 'حدد العدد اللي تحبه، وبعدها لكل سؤال تختار نوعه وتحط اللي نوعه محتاجه بس. العدد مش حد أقصى: تقدر تضيف أسئلة أكتر بعد الحفظ من صفحة الامتحان.' }) +
          '<div id="qcards">' + qCardsHTML(3) + '</div>' +
        '</div>' +
        selectField({ name: 'lessonId', label: 'تابع لحصة (اختياري)', value: '', empty: 'مش تابع لحصة',
          options: myLessons(t.id).map(function (l) { return { value: l.id, label: l.title + ' · ' + fmtShort(l.startsAt) }; }) }) +
        field({ name: 'desc', label: 'تعليمات', textarea: true, placeholder: 'امتحان على الحصص 3 و4. الأسئلة الموضوعية بتتصحح لوحدها.' }) +
        fileSlot('paperFileId', 'ورقة الامتحان الممسوحة', 'لو النوع ورقي، ارفع الصورة أو PDF هنا', '') +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">اعمل ' + (isExam ? 'الامتحان' : 'الواجب') + '</button>' +
        '<button type="button" class="btn btn-glass" data-act="cancel">إلغاء</button></div>' +
      '</form>' +
      noteBox('بعد ما تحفظ، بتضيف الأسئلة واحدة واحدة. الأسئلة الموضوعية بتتصحح لوحدها، والمقالي إنت اللي بتحطه.') +
    '</section>';
  }

  var subsTotal = 0, openNow = 0, publishedCount = 0, queue = [];
  list.forEach(function (w) {
    var subs = subsFor(kind, w.id);
    subsTotal += subs.length;
    subs.forEach(function (sub) { queue.push({ w: w, sub: sub }); });
    if (w.published) publishedCount++;
    if (parseTS(w.opensAt) <= new Date() && parseTS(w.dueAt) > new Date()) openNow++;
  });
  queue.sort(function (a, b) { return byDate(b.sub.submittedAt, a.sub.submittedAt); });
  var base = '#/teacher/' + (isExam ? 'exams' : 'homework');
  var side = '<section class="t-card"><div class="card-head"><h3>آخر التسليمات</h3>' +
      '<span class="pill ' + (queue.length ? 'ok' : 'ghost') + '">' + queue.length + '</span></div>' +
    (queue.length ? queue.slice(0, 6).map(function (x) {
      var st = getStudent(x.sub.studentId);
      return '<div class="att-row"><div class="grow"><b>' + esc(st ? st.name : 'طالب') + '</b>' +
        '<p>' + esc(x.w.title) + ' · ' + esc(when(x.sub.submittedAt)) + '</p></div>' +
        '<a class="btn btn-glass btn-sm" href="#/teacher/' + (x.sub.kind === 'exam' ? 'exams' : 'homework') + '/' + esc(x.w.id) + '">افتح</a></div>';
    }).join('') : emptyBox('مفيش تسليمات لسه', 'أول ما طالب يسلّم، التسليم هيظهر هنا.')) +
    '</section>';
  var wf = ui.workFilter || '';
  var shown = wf === 'open' ? list.filter(function (w) { return parseTS(w.opensAt) <= new Date() && parseTS(w.dueAt) > new Date(); })
    : wf === 'published' ? list.filter(function (w) { return w.published; })
    : wf === 'subs' ? list.filter(function (w) { return subsFor(kind, w.id).length > 0; })
    : list;
  var wfName = wf === 'open' ? 'مفتوح دلوقتي' : wf === 'published' ? 'منشور' : wf === 'subs' ? 'فيه تسليم' : '';
  var html = '<div class="stats s4">' +
    workStat(list.length, isExam ? 'امتحان' : 'واجب', 'new', wf, kind) +
    workStat(openNow, 'مفتوح دلوقتي', 'open', wf, kind) +
    workStat(publishedCount, 'منشور', 'published', wf, kind) +
    workStat(subsTotal, 'تسليم', 'subs', wf, kind) +
  '</div>' +
  '<div class="t-split">' +
  '<section class="t-card"><div class="card-head"><h3>' + (isExam ? 'الامتحانات' : 'الواجبات') + ' (' + shown.length + ')' +
    (wfName ? ' · ' + wfName : '') + '</h3>' +
    '<button type="button" class="btn btn-solid btn-sm" data-act="new-work" data-kind="' + kind + '">' + (isExam ? 'امتحان جديد' : 'واجب جديد') + '</button></div>';
  if (!shown.length) {
    html += wfName ? emptyBox('مفيش ' + wfName, 'اضغط على نفس الرقم تاني، وهتشوف كل اللي عندك.') : emptyBox(isExam ? 'مفيش امتحانات' : 'مفيش واجبات', isExam ? 'اعمل امتحان إلكتروني بأسئلة، أو ارفع امتحان ورقي ممسوح.' : 'اعمل واجب بأسئلة أو بملف.');
  } else {
    shown.forEach(function (w) {
      var g = w.groupId ? getGroup(w.groupId) : null;
      var qs = w.questions || [];
      var total = qs.reduce(function (a, q) { return a + (q.points || 1); }, 0);
      var subs = subsFor(kind, w.id);
      var open = parseTS(w.opensAt) <= new Date() && parseTS(w.dueAt) > new Date();
      html += '<div class="row-item" data-wrow="' + esc(w.id) + '"><div class="grow">' +
        '<h4>' + esc(w.title) + '</h4>' +
        '<p>' + (g ? esc(g.name) + ' · ' : '') + (w.type === 'paper' ? 'ورقي ممسوح' : (qs.length + ' سؤال · ' + total + ' درجة')) + ' · يقفل ' + when(w.dueAt) + '</p>' +
        '<div class="meta">' +
          '<span class="pill ' + (open ? 'ok' : 'ghost') + '">' + (open ? 'مفتوح' : (parseTS(w.opensAt) > new Date() ? 'لسه مفتحش' : 'مقفول')) + '</span>' +
          '<span class="pill ' + (w.published ? 'ok' : 'warn') + '">' + (w.published ? 'منشور' : 'مسودة') + '</span>' +
          '<span class="pill">' + subs.length + ' تسليم</span>' +
        '</div>' +
        '<div class="form-actions" style="margin-top:8px">' +
          '<a class="btn btn-glass btn-sm" href="#/teacher/' + (isExam ? 'exams' : 'homework') + '/' + esc(w.id) + '">افتح</a>' +
          '<button type="button" class="btn ' + (w.published ? 'btn-glass' : 'btn-solid') + ' btn-sm" data-act="toggle-publish" data-kind="' + kind + '" data-id="' + esc(w.id) + '">' + (w.published ? 'وقّفه' : 'نشّطه') + '</button>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="del-work" data-kind="' + kind + '" data-id="' + esc(w.id) + '">مسح</button>' +
        '</div>' +
      '</div></div>';
    });
  }
  html += '</section>' + side + '</div>';
  if (!isExam) html += workHistory(t);
  return html;
}

/* one place for everything waiting to be marked: exams and homework together */
function tGrading(t) {
  var queue = pendingMarks(t.id);
  var exams = queue.filter(function (x) { return x.sub.kind === 'exam'; }).length;
  var hws = queue.length - exams;
  var sf = ui.statFilter || '';
  var shownQ = sf === 'exam' ? queue.filter(function (x) { return x.sub.kind === 'exam'; })
    : sf === 'hw' ? queue.filter(function (x) { return x.sub.kind !== 'exam'; })
    : queue;
  var html = '<section class="t-card page-fill"><div class="card-head">' +
      '<div><h3>تصحيح</h3><p class="card-sub">كل تسليم مستني منك، امتحانات وواجبات في مكان واحد. حط الدرجة واضغط تسليم الدرجات، والطالب يشوفها على طول.</p></div>' +
      '<span class="pill ' + (queue.length ? 'warn' : 'ok') + '">' + queue.length + '</span></div>' +
    '<div class="stats s3" style="margin-top:6px">' +
      statFilter(queue.length, 'مستني تصحيح', 'all', sf) +
      statFilter(exams, 'امتحان', 'exam', sf) +
      statFilter(hws, 'واجب', 'hw', sf) +
    '</div>' +
    (shownQ.length ? '' : '<div class="fill-empty">' + emptyBox(sf === 'exam' || sf === 'hw' ? 'مفيش ' + (sf === 'exam' ? 'امتحانات' : 'واجبات') + ' مستنية' : 'مفيش حاجة مستنية', 'كل التسليمات اتصححت. أول ما طالب يسلّم إجابة مكتوبة، هتلاقيها هنا.') +
      '<div class="form-actions" style="margin-top:10px"><a class="btn btn-glass btn-sm" href="#/teacher/' + (sf === 'hw' ? 'homework' : 'exams') + '">' + (sf === 'hw' ? 'الواجبات' : 'الامتحانات') + '</a></div></div>') +
  '</section>';
  shownQ.forEach(function (item) { html += markCardHTML(item); });
  return html;
}

function workHistory(t) {
  var items = myExams(t.id).map(function (w) { return { w: w, kind: 'exam' }; })
    .concat(myHws(t.id).map(function (w) { return { w: w, kind: 'homework' }; }))
    .sort(function (a, b) { return byDate(b.w.createdAt, a.w.createdAt); });
  if (!items.length) return '';
  var html = '<section class="t-card"><div class="card-head"><h3>السجل</h3><span class="pill">' + items.length + '</span></div>' +
    '<p class="muted-line">كل امتحان وواجب عملته، الأحدث الأول، والدرجات اللي اتعمدت.</p>';
  items.forEach(function (it) {
    var w = it.w, subs = subsFor(it.kind, w.id);
    var graded = subs.filter(function (x) { return x.releasedAt; });
    var avg = '';
    if (graded.length) {
      var sum = 0, cnt = 0;
      graded.forEach(function (x) { var mx = workMax(w); if (mx) { sum += Math.min(100, Math.round((subTotal(x) / mx) * 100)); cnt++; } });
      avg = cnt ? Math.round(sum / cnt) + '%' : '';
    }
    html += '<div class="row-item"><div class="grow"><h4>' + esc(w.title) + '</h4>' +
      '<p>' + (it.kind === 'exam' ? 'امتحان' : 'واجب') + ' · ' + (w.type === 'paper' ? 'ورقي' : 'إلكتروني') + ' · ' + esc(workTargetLabel(w)) + ' · ' + esc(when(w.createdAt)) + '</p>' +
      '<div class="meta"><span class="pill ' + (w.published ? 'ok' : 'warn') + '">' + (w.published ? 'منشور' : 'مسودة') + '</span>' +
      '<span class="pill">' + subs.length + ' تسليم</span>' +
      (avg ? '<span class="pill ok">متوسط ' + avg + '</span>' : '<span class="pill ghost">مفيش درجات لتعتمدها</span>') + '</div>' +
      '<div class="form-actions" style="margin-top:8px"><a class="btn btn-glass btn-sm" href="#/teacher/' + (it.kind === 'exam' ? 'exams' : 'homework') + '/' + esc(w.id) + '">افتح</a></div>' +
      '</div></div>';
  });
  return html + '</section>';
}

function workEditor(t, w, kind) {
  var isExam = kind === 'exam';
  var qs = w.questions || [];
  var total = qs.reduce(function (a, q) { return a + (q.points || 1); }, 0);
  var subs = subsFor(kind, w.id);
  var paper = getFile(w.paperFileId);
  var base = '#/teacher/' + (isExam ? 'exams' : 'homework');

  var html = '<section class="t-card">' +
    '<a href="' + base + '" class="back-link">→ ' + (isExam ? 'الامتحانات' : 'الواجبات') + '</a>' +
    '<h3 class="view-title">' + esc(w.title) + '</h3>' +
    '<div class="lc-tags">' +
      '<span class="pill">' + (w.type === 'paper' ? 'ورقي' : 'إلكتروني') + '</span>' +
      '<span class="pill">' + esc(workTargetLabel(w)) + '</span>' +
      '<span class="pill ok">الموضوعي على طول</span>' +
      '<span class="pill ' + (w.release === 'instant' ? 'ok' : '') + '">' + (w.release === 'instant' ? 'المكتوب كمان على طول' : 'المكتوب بعد الاعتماد') + '</span>' +
      '<span class="pill">' + qs.length + ' سؤال · ' + total + ' درجة</span>' +
      '<span class="pill">' + subs.length + ' تسليم</span>' +
      '<span class="pill ' + (w.published ? 'ok' : 'warn') + '">' + (w.published ? 'منشور' : 'مسودة') + '</span>' +
    '</div>' +
    (w.desc ? '<p class="lc-desc" style="margin-top:10px">' + esc(w.desc) + '</p>' : '') +
    '<p class="muted-line" style="margin-top:8px">يفتح ' + esc(when(w.opensAt)) + ' · يقفل ' + esc(when(w.dueAt)) + '</p>' +
    (paper ? '<p style="font-size:.8rem;margin:8px 0 0"><a class="pill" href="' + esc(paper.url || paper.dataUrl) + '" target="_blank" rel="noopener">' + esc(paper.name) + '</a></p>' : '') +
    '<div class="form-actions">' +
      '<button type="button" class="btn ' + (w.published ? 'btn-glass' : 'btn-solid') + ' btn-sm" data-act="toggle-publish" data-kind="' + kind + '" data-id="' + esc(w.id) + '">' + (w.published ? 'وقّفه' : 'نشّطه') + '</button>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="del-work" data-kind="' + kind + '" data-id="' + esc(w.id) + '">امسح ' + (isExam ? 'الامتحان' : 'الواجب') + '</button>' +
    '</div>' +
  '</section>';

  html += '<section class="t-card"><div class="card-head"><h3>الأسئلة</h3><span class="pill">' + total + ' درجة</span></div>';
  if (!qs.length) html += emptyBox('مفيش أسئلة', w.type === 'paper' ? 'ده ' + (isExam ? 'امتحان' : 'واجب') + ' ورقي: الطالب بيشوف الورقة ويسلّم إجابته بصورة أو PDF.' : 'ضيف أول سؤال من تحت.');
  if (w.type === 'paper') {
    html += '<section class="t-card"><div class="card-head"><div><h3>تحب تكتب الأسئلة بنفسك؟</h3>' +
      '<p class="card-sub">حوّله لإلكتروني، وبعدها تكتب كل سؤال بنصه والطالب يجاوب جوه الموقع.</p></div>' +
      '<button type="button" class="btn btn-solid btn-sm" data-act="to-electronic" data-id="' + esc(w.id) + '" data-kind="' + esc(kind) + '">حوّله لإلكتروني وأضف أسئلة</button></div></section>';
  }
  else {
    qs.forEach(function (q, i) {
      var model = qModelAnswer(q);
      html += '<div class="q-block">' +
        '<div class="q-head"><span>سؤال ' + (i + 1) + ' · ' + qTypeLabel(q) + '</span>' +
        '<span>' + (q.points || 1) + ' درجة</span></div>' +
        '<div class="q-text">' + esc(q.text) + '</div>' +
        (q.type === 'mcq' ? '<ul class="q-choices">' + (q.choices || []).map(function (c, ci) {
          return '<li' + (ci === q.answer ? ' class="right"' : '') + '>' + esc(c) + (ci === q.answer ? ' <span class="pill ok">صح</span>' : '') + '</li>';
        }).join('') + '</ul>' : '') +
        (q.type === 'short' ? '<p class="q-model">إجابات مقبولة: ' + esc((q.accepted && q.accepted.length ? q.accepted : [q.answer]).filter(Boolean).join(' / ')) + '</p>' : '') +
        (q.type === 'long' || q.type === 'essay' ? (model ? '<p class="q-model">الإجابة النموذجية: ' + esc(model) + '</p>' : '') : '') +
        (isManual(q) ? '<p class="q-auto-note">بيتصحح بإيدك</p>' : '<p class="q-auto-note auto">بيتصحح لوحده</p>') +
        '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-glass btn-sm" data-act="del-q" data-kind="' + kind + '" data-id="' + esc(w.id) + '" data-q="' + esc(q.id) + '">امسح السؤال</button></div>' +
      '</div>';
    });
  }
  html += '</section>';

  if (w.type !== 'paper') {
    html += (!ui.qPanel
      ? '<section class="t-card"><div class="card-head"><div><h3>الأسئلة</h3>' +
          '<p class="card-sub">' + qs.length + ' سؤال · ' + total + ' درجة</p></div>' +
          '<button type="button" class="btn btn-solid btn-sm" data-act="q-panel">ضيف سؤال</button></div></section>'
      : '<section class="t-card qpanel"><div class="card-head"><h3>ضيف سؤال</h3>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="q-close">خلصت</button></div>' +
      '<form data-form="add-q" data-kind="' + kind + '" data-id="' + esc(w.id) + '" novalidate>' +
        '<div class="field-block"><label>نوع السؤال *</label><div class="qtype-grid">' +
          [['tf', 'صح وغلط', 'بتحدد الإجابة الصح'], ['mcq', 'اختيار من متعدد', 'لحد ٥ اختيارات'], ['short', 'إجابة نصية قصيرة', 'كلمة أو قانون'], ['long', 'إجابة نصية طويلة', 'شرح أو مسألة']].map(function (x) {
            return '<label class="qtype-card' + (x[0] === (ui.qtype || 'tf') ? ' on' : '') + '"><input type="radio" name="qtype" value="' + x[0] + '"' + (x[0] === (ui.qtype || 'tf') ? ' checked' : '') + ' /><b>' + x[1] + '</b><span>' + x[2] + '</span></label>';
          }).join('') +
        '</div></div>' +
        field({ name: 'qtext', label: 'نص السؤال', textarea: true, required: true }) +
        field({ name: 'points', label: 'الدرجة', type: 'number', value: 1, required: true }) +
        '<div data-when="mcq"' + ((ui.qtype || 'tf') === 'mcq' ? '' : ' hidden') + '>' +
          '<div class="choice-list">' +
            Array.apply(null, Array(ui.mcqN || 2)).map(function (_, i) { var n = i + 1;
              return '<div class="choice-row"><input type="radio" name="answer" value="' + (n - 1) + '"' + (n === 1 ? ' checked' : '') + ' title="الإجابة الصح" />' +
                '<div class="field-block"><label>الاختيار ' + n + '</label><input type="text" name="c' + n + '" placeholder="' + (n <= 2 ? 'مطلوب' : 'اختياري') + '" /></div></div>';
            }).join('') +
          '</div>' +
          '<div class="form-actions" style="margin-top:8px">' +
            ((ui.mcqN || 2) < 5 ? '<button type="button" class="btn btn-glass btn-sm" data-act="mcq-plus">+ اختيار كمان</button>' : '<span class="pill">٥ اختيارات — أقصى حاجة</span>') +
          '</div>' +
          '<p class="fhint">علّم الدايرة اللي جنب الإجابة الصح.</p>' +
        '</div>' +
        '<div data-when="tf"' + ((ui.qtype || 'tf') === 'tf' ? '' : ' hidden') + '>' + selectField({ name: 'tfanswer', label: 'الإجابة الصح', value: 'true', empty: '', options: [
          { value: 'true', label: 'صح' }, { value: 'false', label: 'غلط' }
        ] }) + '</div>' +
        '<div data-when="short"' + ((ui.qtype || 'tf') === 'short' ? '' : ' hidden') + '>' +
          '<div class="form-grid2">' +
            field({ name: 'acc1', label: 'إجابة مقبولة 1', placeholder: 'المركزية' }) +
            field({ name: 'acc2', label: 'إجابة مقبولة 2', placeholder: 'اختياري' }) +
            field({ name: 'acc3', label: 'إجابة مقبولة 3', placeholder: 'اختياري' }) +
          '</div>' +
          '<p class="fhint">بنقارن إجابة الطالب بأي واحدة منهم بعد ما نشيل التشكيل ونوحّد الألف والهاء والياء، فـ«المركزية» و«المركزيه» بيعدّوا. لو ماطابقتش ولا واحدة، السؤال بيروح لطابور التصحيح.</p>' +
        '</div>' +
        '<div data-when="file" hidden><p class="fhint">مفيش إجابة صح تتحدد هنا. الطالب بيرفع ملف المشروع وإنت بتحط الدرجة في التصحيح.</p></div>' +
        '<div data-when="long"' + ((ui.qtype || 'tf') === 'long' ? '' : ' hidden') + '>' +
          field({ name: 'lmodel', label: 'الإجابة النموذجية (اختياري)', textarea: true, hint: 'بتظهرلك وانت بتصحح، وبتساعدك تقارن. مفيش تصحيح أوتوماتيك للسؤال الطويل.' }) +
        '</div>' +
        errFor('q') +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">ضيف السؤال</button>' +
        '<button type="button" class="btn btn-glass" data-act="q-close">خلصت</button></div>' +
      '</form>' +
      noteBox('صح وغلط واختيار من متعدد بيتصححوا لوحدهم على طول. الإجابة القصيرة والطويلة بيروحوا للتصحيح عندك.') +
    '</section>');
  }
  var waiting = pendingMarks(t.id).filter(function (x) { return x.work.id === w.id; });
  html += '<section class="t-card"><div class="card-head"><h3>تسليمات مستنية منك</h3>' +
    '<span class="pill ' + (waiting.length ? 'warn' : 'ok') + '">' + waiting.length + '</span></div>' +
    '<p class="muted-line">' + (waiting.length ? 'الإجابات المكتوبة بس هي اللي مستنية منك، وصح وغلط والاختيار من متعدد بيتصححوا لوحدهم على طول.' : 'مفيش حاجة مستنية. صح وغلط والاختيار من متعدد بيتصححوا لوحدهم على طول.') + '</p>' +
  '</section>';
  waiting.forEach(function (item) { html += markCardHTML(item); });

  return html;
}
/* ---------- student file (teacher view) ---------- */

function viewStudentFile(id) {
  var t = getTeacher(sess.id);
  var st = getStudent(id);
  if (!t || !st || st.teacherId !== t.id) return '<section class="t-card">' + emptyBox('الطالب مش موجود', 'ارجع لقايمة الطلبة.') + '</section>';
  var groups = studentGroupIds(st).map(function (gid) { return getGroup(gid); }).filter(Boolean);
  var rows = db.attendance.filter(function (a) { return a.studentId === st.id; }).map(function (a) {
    return { rec: a, lesson: getLesson(a.lessonId) };
  }).filter(function (x) { return x.lesson; }).sort(function (a, b) { return byDate(b.lesson.startsAt, a.lesson.startsAt); });
  var attended = rows.filter(function (x) { return x.rec.status !== 'absent'; });
  var last = attended[0] || null;
  var subs = db.subs.filter(function (x) { return x.studentId === st.id; }).sort(function (a, b) { return byDate(b.submittedAt, a.submittedAt); });
  var avg = studentAvg(st);
  var wa = st.guardianPhone ? 'https://wa.me/2' + String(st.guardianPhone).replace(/^0+/, '') : '';

  var html = '<section class="t-card">' +
    '<a href="#/teacher/students" class="back-link">→ الطلبة</a>' +
    '<div class="sf-head">' +
      '<img class="avatar lg" src="' + esc(st.photo || '') + '" alt="" />' +
      '<div class="sf-id"><h3>' + esc(st.name) + '</h3>' +
        '<p>' + esc(st.grade || '') + (groups.length ? ' · ' + esc(groups.map(function (g) { return g.name; }).join(' و ')) : '') + '</p>' +
        '<p class="sf-phone">' + esc(st.phone || '') + '</p></div>' +
    '</div>' +
  '</section>';

  var allGroups = myGroups(t.id);
  html += '<section class="t-card"><div class="card-head"><h3>المرحلة</h3><span class="pill">' + esc(groups.length ? groups.map(function (g) { return g.name; }).join(' و ') : 'مفيش مرحلة') + '</span></div>' +
    '<form data-form="student-group" data-id="' + esc(st.id) + '" novalidate style="margin-top:12px">' +
      selectField({ name: 'groupId', label: 'نقله لمرحلة', required: true, value: groups[0] ? groups[0].id : '', empty: 'اختار المرحلة', options: allGroups.map(function (g) { return { value: g.id, label: g.name }; }) }) +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">انقله</button></div>' +
      '<p class="fhint">لما تنقله، هو يشوف حصص ومهام ومذكرات المرحلة الجديدة بس.</p>' +
    '</form></section>';

  html += '<section class="t-card"><h3>ولي الأمر</h3>' +
    (st.guardian || st.guardianPhone
      ? '<div class="sf-guardian"><div class="grow"><b>' + esc(st.guardian || 'ولي الأمر') + '</b>' +
          '<p>' + esc(st.guardianPhone || 'مفيش رقم') + '</p></div>' +
          (st.guardianPhone
            ? '<a class="btn btn-glass btn-sm" href="tel:' + esc(st.guardianPhone) + '">اتصل</a>' +
              '<a class="btn btn-glass btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">واتساب</a>'
            : '') +
        '</div>'
      : '<p class="muted-line">الطالب مسجلش بيانات ولي الأمر. اطلبها منه في أول حصة.</p>') +
  '</section>';

  html += '<section class="stat-grid" style="grid-template-columns:repeat(3,1fr)">' +
    '<div class="stat"><b>' + attended.length + '</b><span>حصة حضرها</span></div>' +
    '<div class="stat"><b>' + rows.filter(function (x) { return x.rec.status === 'absent'; }).length + '</b><span>غياب</span></div>' +
    '<div class="stat"><b>' + (avg || '—') + '</b><span>المتوسط</span></div>' +
  '</section>';

  html += '<section class="t-card"><h3>آخر حصة حضرها</h3>' +
    (last
      ? '<div class="sf-last"><b>' + esc(last.lesson.title) + '</b><p>' + esc(when(last.lesson.startsAt)) + ' · ' + (last.rec.status === 'late' ? 'وصل متأخر' : 'حاضر') + '</p></div>'
      : '<p class="muted-line">مفيش حصة مسجل فيها حضور لسه.</p>') +
  '</section>';

  html += '<section class="t-card"><h3>سجل الحضور</h3>';
  if (!rows.length) html += '<p class="muted-line">لسه مفيش حضور مسجل.</p>';
  else rows.slice(0, 10).forEach(function (x) {
    html += '<div class="att-row"><div class="grow"><b>' + esc(x.lesson.title) + '</b><p>' + esc(when(x.lesson.startsAt)) + '</p></div>' +
      '<span class="pill ' + (x.rec.status === 'absent' ? 'bad' : x.rec.status === 'late' ? 'warn' : 'ok') + '">' +
      (x.rec.status === 'present' ? 'حاضر' : x.rec.status === 'late' ? 'متأخر' : 'غايب') + '</span></div>';
  });
  html += '</section>';

  html += '<section class="t-card"><h3>الدرجات</h3>';
  if (!subs.length) html += '<p class="muted-line">مفيش تسليمات.</p>';
  else subs.slice(0, 6).forEach(function (x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    var total = (w && w.questions ? w.questions.reduce(function (a, q) { return a + (q.points || 1); }, 0) : 0);
    html += '<div class="att-row"><div class="grow"><b>' + esc(w ? w.title : '') + '</b><p>' + esc(when(x.submittedAt)) + '</p></div>' +
      '<span class="pill ' + (x.teacherScore === null && x.essayPending ? 'warn' : 'ok') + '">' +
      (x.teacherScore === null && x.essayPending ? 'بيستنى تصحيح' : (x.autoScore + (x.teacherScore || 0)) + ' / ' + total) + '</span></div>';
  });
  html += '</section>';

  html += '<section class="t-card"><div class="form-actions" style="margin:0">' +
    (String(st.phone || '').replace(/\D/g, '') ? '<a class="btn btn-solid btn-sm" href="https://wa.me/' + String(st.phone).replace(/\D/g, '') + '" target="_blank" rel="noopener">كلّم الطالب على واتساب</a>' : '') +
    '<button type="button" class="btn btn-glass btn-sm" data-act="del-student" data-id="' + esc(st.id) + '">مسح الطالب</button>' +
  '</div></section>';
  return html;
}

function sWatch(id) {
  var s = getStudent(sess.id);
  var l = getLesson(id);
  var back = '<a href="#/student/lessons" class="back-link">→ الحصص</a>';
  if (!l || l.teacherId !== s.teacherId || !lessonVisibleTo(l, s)) return '<section class="t-card">' + back + emptyBox('الحصة مش موجودة', '') + '</section>';
  /* a full lesson closes before the pay step: the seats are gone, not the money */
  var hasSeat = (db.payReqs || []).some(function (r) { return r.lessonId === l.id && r.studentId === s.id && r.status === 'confirmed'; }) ||
    (db.attendance || []).some(function (a) { return a.lessonId === l.id && a.studentId === s.id; });
  if (lessonFull(l) && !hasSeat) {
    return '<section class="t-card">' + back +
      '<div class="card-head"><h3>' + esc(l.title) + '</h3><span class="pill bad">الحصة كاملة</span></div>' +
      '<p class="lc-meta">' + esc(when(l.startsAt)) + ' · ' + esc(String(l.duration || 60)) + ' دقيقة</p>' +
      (l.desc ? '<p class="lc-desc">' + esc(l.desc) + '</p>' : '') +
      '<p class="muted-line">الأماكن المحجوزة خلصت في الحصة دي (' + lessonSeatsTaken(l) + ' من ' + lessonCapacity(l) + '). كلم المدرس لو عايز تحضر.</p>' +
      '</section>';
  }
  if (!lessonUnlocked(l, s)) return '<section class="t-card">' + back + lockedLessonCard(l, s) + '</section>';
  var cover = l.cover || '';
  var hand = getFile(l.handoutId), book = getFile(l.bookId);
  var isFile = /\.(mp4|webm|ogg)(\?|$)/i.test(l.videoUrl || '');
  var tch = null;
  try { tch = getTeacher(l.teacherId); } catch (e) { tch = null; }
  var att = attendanceFor(l.id, s.id);
  var attWord = att ? (att.status === 'present' ? 'حاضر' : att.status === 'late' ? 'متأخر' : 'غايب') : 'لسه متسجلش';
  var kindChip = l.kind === 'live' ? '<span class="pill live">بث مباشر</span>' : '<span class="pill">حصة مسجلة</span>';
  var attChip = att ? '<span class="pill ' + (att.status === 'present' ? 'ok' : att.status === 'late' ? 'warn' : 'bad') + '">' + esc(attWord) + '</span>' : '';
  var acts = '';
  if (l.kind === 'live' && l.streamUrl && lessonJoinOpen(l)) acts += '<a class="btn btn-solid" href="' + esc(l.streamUrl) + '" target="_blank" rel="noopener noreferrer">ادخل البث</a>';
  acts += '<button type="button" class="btn btn-glass" data-act="ics" data-id="' + esc(l.id) + '">ضيف للتقويم</button>' +
    '<a class="btn btn-glass" href="#/student/lessons">كل الحصص</a>';
  var filesHtml = (hand ? '<a class="lc-file" href="' + esc(hand.url || hand.dataUrl) + '" target="_blank" rel="noopener"><b>ورقة الحصة</b><span>' + esc(hand.name || 'افتح الملف') + '</span></a>' : '') +
    (book ? '<a class="lc-file" href="' + esc(book.url || book.dataUrl) + '" target="_blank" rel="noopener"><b>الكتاب / المذكرة</b><span>' + esc(book.name || 'افتح الملف') + '</span></a>' : '');

  var html = '<section class="watch-head">' + back +
    '<div class="watch-kicker">' + kindChip + attChip + '</div>' +
    '<h1 class="watch-title">' + esc(l.title) + '</h1>' +
    '<p class="watch-sub">' + esc(when(l.startsAt)) + ' · ' + esc(String(l.duration || 60)) + ' دقيقة' + (tch ? ' · ' + esc(tch.name) : '') + '</p>' +
    (l.desc ? '<p class="watch-desc">' + esc(l.desc) + '</p>' : '') +
    '<div class="watch-acts">' + acts + '</div>' +
  '</section>';

  var stage = '';
  if (isFile) {
    stage = '<video class="watch-video" controls preload="metadata" playsinline' + (cover ? ' poster="' + esc(cover) + '"' : '') +
      ' ontimeupdate="saveWatch(\'' + esc(l.id) + '\', this.currentTime, this.duration)" src="' + esc(l.videoUrl) + '"></video>';
  } else if (l.videoUrl) {
    stage = '<div class="stage-empty stage-link">' +
      (cover ? '<img src="' + esc(cover) + '" alt="" class="stage-cover" />' : '<span class="stage-ico">▶</span>') +
      '<b>الحصة على لينك خارجي</b>' +
      '<p>بتفتح في تاب جديد على المتصفح.</p>' +
      '<a class="btn btn-solid" href="' + esc(l.videoUrl) + '" target="_blank" rel="noopener noreferrer">افتح الحصة المسجلة</a>' +
    '</div>';
  } else {
    stage = '<div class="stage-empty">' +
      '<span class="stage-ico">▶</span>' +
      '<b>الفيديو لسه مش مرفوع</b>' +
      '<p>المدرس هينزله قبل الحصة. ملفات الحصة موجودة على الجنب لو محتاجها.</p>' +
    '</div>';
  }
  html += '<section class="watch-media"><div class="watch-stage">' + stage + '</div>' +
    (isFile ? noteBox('الفيديو بيتبث من مكانه على النت، محتاج اتصال عشان يتفرج. مفيش تحميل أوفلاين في النسخة دي.') : '') +
  '</section>';

  html += '<aside class="watch-side">' +
    '<h3>تفاصيل الحصة</h3>' +
    '<dl class="watch-facts">' +
      '<div><dt>الميعاد</dt><dd>' + esc(when(l.startsAt)) + '</dd></div>' +
      '<div><dt>المدة</dt><dd>' + esc(String(l.duration || 60)) + ' دقيقة</dd></div>' +
      (tch ? '<div><dt>المدرس</dt><dd>' + esc(tch.name) + '</dd></div>' : '') +
      '<div><dt>حضورك</dt><dd>' + esc(attWord) + '</dd></div>' +
    '</dl>' +
    (filesHtml ? '<h3 class="watch-side-h">ملفات الحصة</h3><div class="lc-files">' + filesHtml + '</div>' : '') +
  '</aside>';

  return '<div class="watch-grid">' + html + '</div>';
}

/* a lesson held back by its appear-time must show up by itself when the time
   comes: re-draw the lesson lists on a slow tick, never over an open form */
setInterval(function () {
  try {
    var h = location.hash || '';
    if (!/^#\/(student\/(lessons|home)|teacher\/lessons)/.test(h)) return;
    if (ui && (ui.compose || ui.askRev || ui.editId)) return;
    var f = document.querySelector('form[data-form]');
    if (f) return;
    render();
  } catch (e) {}
}, 45000);

/* ---------- students ---------- */

function studentAvg(st) {
  var subs = db.subs.filter(function (s) { return s.studentId === st.id; });
  if (!subs.length) return null;
  var got = 0, max = 0;
  subs.forEach(function (s) {
    var w = s.kind === 'exam' ? getExam(s.refId) : getHw(s.refId);
    if (!w) return;
    max += (w.questions || []).reduce(function (a, q) { return a + (q.points || 1); }, 0);
    got += s.autoScore + (s.teacherScore || 0);
  });
  return max ? Math.round((got / max) * 100) + '%' : null;
}

function tSubs(t) {
  var studs = myStudents(t.id);
  function stLabel(st) {
    var p = studentPayState(st);
    if (st.state === 'pending') return ['مستني تفعيل', ''];
    if (p.pending) return ['دفع مستني تأكيد', 'centre'];
    if (p.paid) return ['نشط', 'ok'];
    return ['مدفعش', ''];
  }
  var active = studs.filter(function (st) { return studentPayState(st).paid && st.state !== 'pending'; }).length;
  var waiting = studs.filter(function (st) { return studentPayState(st).pending; }).length;
  var plan = (t.plan && t.plan.key) ? PLANS.filter(function (x) { return x.key === t.plan.key; })[0] : null;
  var expires = t.plan && t.plan.expiresAt ? parseTS(t.plan.expiresAt) : null;

  function kpi(label, val, unit, note, tone, icon) {
    return '<div class="st"><div class="st-h"><span class="st-ic ' + tone + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + icon + '"/></svg></span>' +
      '<span class="st-l">' + esc(label) + '</span></div>' +
      '<div class="st-v">' + val + (unit ? ' <small>' + esc(unit) + '</small>' : '') + '</div>' +
      '<div class="st-n">' + note + '</div></div>';
  }

  var html = '<section class="pg-head"><div class="pg-head-t"><h1>الاشتراكات</h1>' +
    '<p>' + studs.length + ' طالب · ' + active + ' نشط · ' + waiting + ' مستني</p></div>' +
    '<div class="pg-actions"><button type="button" class="btn btn-solid btn-sm" data-act="pkg-new">باقة جديدة</button>' +
    '<a class="btn btn-glass btn-sm" href="#/teacher/pay">المدفوعات</a></div></section>';

  /* how the money is shaped: per lesson, per term with its dates, or monthly */
  var payNow = t.pay || {};
  var shape = payNow.model || 'monthly';
  html += '<section class="card"><div class="card-h"><div><h3>شكل الفاتورة</h3>' +
      '<p class="card-sub">إزاي بتحاسب طلبتك. اللي تختاره هنا هو اللي الطالب يشوفه في صفحته.</p></div></div>' +
    '<form data-form="pay-model" novalidate>' +
      '<div class="qtype-grid" style="margin-top:6px">' +
        [['perLesson', 'بالحصة', 'سعر كل حصة لوحدها'], ['term', 'بالترم', 'مبلغ واحد وميعاد الترم'], ['monthly', 'شهري', 'مبلغ ثابت كل شهر']].map(function (x) {
          return '<label class="qtype-card' + (shape === x[0] ? ' on' : '') + '"><input type="radio" name="model" value="' + x[0] + '"' + (shape === x[0] ? ' checked' : '') + ' /><b>' + x[1] + '</b><span>' + x[2] + '</span></label>';
        }).join('') +
      '</div>' +
      '<div class="form-grid2" style="margin-top:12px">' +
        field({ name: 'perLesson', label: 'سعر الحصة (ج.م)', type: 'number', value: payNow.perLesson || '' }) +
        field({ name: 'monthly', label: 'الاشتراك الشهري (ج.م)', type: 'number', value: payNow.monthly || '' }) +
        field({ name: 'termPrice', label: 'سعر الترم (ج.م)', type: 'number', value: (payNow.term || {}).price || '' }) +
        field({ name: 'termFrom', label: 'الترم من', type: 'date', value: (payNow.term || {}).from || '' }) +
        field({ name: 'termTo', label: 'الترم لـ', type: 'date', value: (payNow.term || {}).to || '' }) +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">احفظ شكل الفاتورة</button></div>' +
    '</form></section>';

  var pkgs = myPackages(t);
  html += '<section class="card"><div class="card-h"><div><h3>الباقات</h3>' +
    '<p class="card-sub">اللي بتعرضها على صفحتك وبيختار منها الطالب وقت التسجيل. باقة لكل مرحلة زي ما تحب.</p></div></div>';
  if (ui.compose === 'pkg') {
    var edp = ui.editPkg ? pkgs.filter(function (x) { return x.id === ui.editPkg; })[0] : null;
    html += '<form data-form="pkg-add" novalidate style="margin-bottom:14px">' +
      field({ name: 'pk_name', label: 'اسم الباقة', placeholder: 'باقة الترم — تالتة ثانوي', value: edp ? edp.name : '', required: true }) +
      selectField({ name: 'pk_stage', label: 'المرحلة', value: edp ? edp.stage : '', empty: 'كل المراحل',
        options: stageList(t).map(function (x) { return { value: x, label: x }; }) }) +
      '<div class="row-inline" style="gap:10px">' +
        field({ name: 'pk_price', label: 'السعر (ج.م)', placeholder: '600', value: edp ? String(edp.price) : '' }) +
        selectField({ name: 'pk_period', label: 'المدة', value: edp ? edp.period : 'monthly', empty: 'اختار', options: [
          { value: 'monthly', label: 'شهري' }, { value: 'term', label: 'بالترم' }, { value: 'perLesson', label: 'بالحصة' }] }) +
      '</div>' +
      field({ name: 'pk_lessons', label: 'عدد الحصص اللي بتغطيها (اختياري)', type: 'number', placeholder: '8', value: edp && edp.lessons ? String(edp.lessons) : '' }) +
      field({ name: 'pk_note', label: 'تفاصيل قصيرة (اختياري)', placeholder: '٨ حصص + ملازم + امتحانات', value: edp ? (edp.note || '') : '' }) +
      photoPicker('pk_img', edp ? (edp.photo || '') : '', 'صورة الباقة') +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">' + (edp ? 'احفظ التعديل' : 'ضيف الباقة') + '</button>' +
      '<button class="btn btn-glass btn-sm" type="button" data-act="pkg-cancel">إلغاء</button></div></form>';
  }
  if (!pkgs.length) {
    html += '<div class="empty"><b>مفيش باقات لسه</b><span>ضيف باقة، وحدد لكل مرحلة سعرها.</span><button type="button" class="btn btn-solid btn-sm" data-act="pkg-new">ضيف باقة</button></div>';
  } else {
    html += '<table class="tbl"><thead><tr><th>الباقة</th><th>المرحلة</th><th>السعر</th><th>المدة</th><th>عليها</th><th></th></tr></thead><tbody>' +
      pkgs.map(function (p) {
        return '<tr><td><div class="cell-u">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" style="width:44px;height:44px;border-radius:12px;object-fit:cover">' : '') +
          '<span><b>' + esc(p.name) + '</b>' + (p.note ? '<div class="muted" style="font-size:.78rem">' + esc(p.note) + '</div>' : '') + '</span></div></td>' +
          '<td class="muted">' + esc(p.stage || 'كل المراحل') + '</td>' +
          '<td>' + (Number(p.price) || 0) + ' ج.م</td>' +
          '<td class="muted">' + esc(pkgPeriodText(p.period)) + (Number(p.lessons) ? ' · ' + Number(p.lessons) + ' حصة' : '') + '</td>' +
          '<td class="muted">' + pkgStudentsCount(t, p.id) + ' طالب</td>' +
          '<td style="white-space:nowrap"><button type="button" class="btn btn-glass btn-sm" data-act="pkg-edit" data-id="' + esc(p.id) + '">تعديل</button> ' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="pkg-del" data-id="' + esc(p.id) + '">امسح</button></td></tr>';
      }).join('') + '</tbody></table>';
  }
  html += '</section>';

  html += '<section class="stats" style="grid-template-columns:repeat(3,1fr)">' +
    kpi('اشتراكات نشطة', active, 'طالب', 'دفعهم متأكد', 'g', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.6-4 4.4-6 8-6s6.4 2 8 6') +
    kpi('مستنية', waiting, 'طالب', 'دفعوا ومستنيين تأكيدك', 'a', 'M12 8v5M12 16.4v.2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z') +
    kpi('خطتك', plan ? plan.cap : '—', 'طالب', (t.plan && t.plan.active ? 'مفعّلة' : 'مش مفعّلة') + (expires ? ' · لحد ' + expires.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) : ''), 'b', 'M4 7h16v10H4zM4 11h16') +
  '</section>';

  /* who is subscribed, whose subscription ran out, and who never started */
  function subsRow(st) {
    var lab = stLabel(st);
    var p = studentPayState(st);
    var left = pkgLeftOf(st);
    var endedTxt = left.out ? (left.expired ? 'الوقت خلص' : 'الباقة خلصت') : '';
    return '<tr data-row data-text="' + esc(st.name || '') + '"><td><div class="cell-u"><img src="' + esc(st.photo || 'img/avatar-blank.svg') + '" alt=""><span>' + esc(st.name) + '</span></div></td>' +
      '<td class="muted">' + esc(st.grade || '—') + '</td>' +
      '<td><span class="pill-s ' + lab[1] + '">' + lab[0] + '</span>' + (endedTxt ? ' <span class="pill-s">' + endedTxt + '</span>' : '') + '</td>' +
      '<td>' + pkgPickerFor(t, st) + pkgBadge(st) + '</td>' +
      '<td class="muted">' + (p.last && p.last.at ? esc(parseTS(p.last.at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })) + ' · ' + Number(p.last.amount || 0).toLocaleString('en-US') + ' ج.م' : '—') + '</td>' +
      '<td style="text-align:end"><button type="button" class="btn btn-glass btn-sm" data-act="open-student" data-id="' + esc(st.id) + '">افتح</button></td></tr>';
  }
  function subsGroup(title, sub, rows, tone, emptyTxt) {
    return '<section class="card"><div class="card-h"><div><h3>' + title + '</h3><p class="card-sub">' + sub + '</p></div>' +
        '<span class="pill ' + tone + '">' + rows.length + '</span></div>' +
      (rows.length ? '<table class="tbl"><thead><tr><th>الطالب</th><th>المرحلة</th><th>الحالة</th><th>الباقة</th><th>آخر دفعة</th><th></th></tr></thead><tbody>' +
        rows.map(subsRow).join('') + '</tbody></table>' : '<div class="empty"><b>' + emptyTxt + '</b></div>') +
    '</section>';
  }
  var bucketOn = [], bucketOut = [], bucketNone = [];
  studs.forEach(function (st) {
    var p = studentPayState(st);
    var left = pkgLeftOf(st);
    if (left.out || (st.pkgEndsAt && parseTS(st.pkgEndsAt) < new Date())) bucketOut.push(st);
    else if (p.paid && st.state !== 'pending') bucketOn.push(st);
    else if (p.pending) bucketOn.push(st);
    else bucketNone.push(st);
  });
  html += subsGroup('مشتركين', 'دفعهم متأكد أو مستني تأكيدك، واشتراكهم لسه شغال.', bucketOn, 'ok', 'مفيش مشتركين لسه.');
  html += subsGroup('اشتراكهم خلص', 'الباقة خلصت أو الوقت عدّى، محتاجين تجديد.', bucketOut, 'warn', 'محدش اشتراكه خلص.');
  html += subsGroup('مش مشتركين', 'مسجلين ومعملوش اشتراك لحد دلوقتي.', bucketNone, 'ghost', 'الكل مشترك.');
  html += '</section>';
  return html;
}


/* ---------- packages: a price, a set of lessons, and who is on it ---------- */
function pkgStudentsCount(t, pkgId) {
  return myStudents(t.id).filter(function (s) { return s.pkgId === pkgId; }).length;
}
function pkgOfStudent(s) {
  if (!s || !s.pkgId) return null;
  var tt = getTeacher(s.teacherId);
  return ((tt && tt.packages) || []).filter(function (p) { return p.id === s.pkgId; })[0] || null;
}
/* a package has a balance: it starts full, one session comes off each time a
   lesson is marked done for that student, and it stops at the end of its period.
   Nothing here ever charges money on its own. */
function pkgDays(per) { return per === 'monthly' ? 30 : per === 'term' ? 120 : 0; }
function pkgTotal(p) { return Number(p && p.lessons) || 0; }
function pkgUsedOf(s) { return (s && Array.isArray(s.pkgLessons)) ? s.pkgLessons.length : 0; }
function pkgLeftOf(s) {
  var p = pkgOfStudent(s);
  var total = pkgTotal(p);
  var used = pkgUsedOf(s);
  var endsAt = (s && s.pkgEndsAt) ? parseTS(s.pkgEndsAt) : null;
  var expired = !!(endsAt && endsAt.getTime() < Date.now());
  var empty = !!(total && Math.max(0, total - used) <= 0);
  return { pkg: p, total: total, used: used, left: Math.max(0, total - used), endsAt: endsAt,
    expired: expired, empty: empty, out: !!(p && (expired || empty)) };
}
function pkgStart(st, pkgId) {
  if (!st) return;
  var p = null;
  myPackages(getTeacher(st.teacherId)).forEach(function (x) { if (x.id === pkgId) p = x; });
  st.pkgId = pkgId || '';
  st.pkgStart = pkgId ? nowISO() : '';
  st.pkgLessons = [];
  st.pkgUsed = 0;
  var d = pkgDays(p ? p.period : '');
  st.pkgEndsAt = (pkgId && d) ? new Date(Date.now() + d * 86400000).toISOString() : '';
}
function pkgTake(st, lessonId) {
  if (!st || !st.pkgId || !lessonId) return false;
  if (!Array.isArray(st.pkgLessons)) st.pkgLessons = [];
  var L = pkgLeftOf(st);
  if (L.expired) return false;
  if (L.total && L.left <= 0) return false;
  if (st.pkgLessons.indexOf(lessonId) > -1) return false;
  st.pkgLessons.push(lessonId);
  st.pkgUsed = st.pkgLessons.length;
  return true;
}
function pkgGive(st, lessonId) {
  if (!st || !Array.isArray(st.pkgLessons)) return false;
  var i = st.pkgLessons.indexOf(lessonId);
  if (i < 0) return false;
  st.pkgLessons.splice(i, 1);
  st.pkgUsed = st.pkgLessons.length;
  return true;
}
function pkgGiveLast(st) {
  if (!st || !Array.isArray(st.pkgLessons) || !st.pkgLessons.length) return false;
  st.pkgLessons.pop();
  st.pkgUsed = st.pkgLessons.length;
  return true;
}
/* what the teacher sees next to the picker: the balance, the end date, and a
   way to move it by hand when he needs to correct something */
function pkgBadge(st) {
  var L = pkgLeftOf(st);
  if (!L.pkg) return '';
  var tone = L.out ? 'bad' : ((L.total && L.left <= 2) ? 'warn' : 'ok');
  var label = L.out
    ? (L.expired ? 'الباقة خلصت وقتها' : 'الباقة خلصت')
    : (L.total ? 'متبقي <b>' + L.left + '</b> من ' + L.total + ' حصة' : 'باقة مفتوحة');
  return '<div class="pkg-bal" style="margin-top:7px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
    '<span class="pill-s ' + tone + '">' + label + '</span>' +
    (L.endsAt ? '<span class="muted" style="font-size:.72rem">لحد ' + esc(L.endsAt.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })) + '</span>' : '') +
    '<button type="button" class="btn btn-glass btn-sm" data-act="pkg-take" data-id="' + esc(st.id) + '">− حصة</button>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="pkg-give" data-id="' + esc(st.id) + '">+ حصة</button>' +
  '</div>';
}
function pkgPickerFor(t, st) {
  var list = myPackages(t);
  if (!list.length) return '<span class="muted">مفيش باقات</span>';
  var cur = st.pkgId || '';
  return '<select class="inp" style="max-width:190px" data-act="pkg-assign" data-id="' + esc(st.id) + '">' +
    '<option value=""' + (cur ? '' : ' selected') + '>مفيش باقة</option>' +
    list.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (cur === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('') + '</select>';
}

function tReviews(t) {
  var studs = myStudents(t.id);
  var feed = (db.comments || []).filter(function (c) { return c.teacherId === t.id; })
    .sort(function (a, b) { return byDate(b.at, a.at); });
  var rated = feed.filter(function (c) { return c.rating; });
  var avg = rated.length ? (rated.reduce(function (a, c) { return a + Number(c.rating); }, 0) / rated.length) : 0;
  var lessons = myLessons(t.id).filter(function (l) { return l.cover; }).slice(0, 6);

  function stars(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) out += '<span class="star' + (i <= n ? ' on' : '') + '">' + (i <= n ? '★' : '☆') + '</span>';
    return '<div class="post-stars" aria-label="' + n + ' من 5">' + out + '</div>';
  }

  var stats = '<div class="stats s4" style="margin:0 0 16px">' +
    statCell(feed.length, 'رأي من الطلبة', '#/teacher/reviews', 'ask-review') +
    statCell(avg ? avg.toFixed(1) : '—', 'متوسط التقييم', '#/teacher/reviews', 'ask-review') +
    statCell(rated.length, 'رأي بتقييم', '#/teacher/reviews', 'ask-review') +
    statCell(studs.length, 'طلبة عندك', '#/teacher/students') +
  '</div>';

  var feedHtml = '<div class="feed">';
  if (!feed.length) {
    feedHtml += '<section class="t-card">' + emptyBox('مفيش آراء لسه', 'لما طالب يكتب رأيه من صفحته هيظهر هنا كبوست.') + '</section>';
  } else {
    feed.forEach(function (c) {
      var st = getStudent(c.studentId);
      var stg = st && st.grade ? (getGroup(st.grade) || { name: st.grade }).name : '';
      feedHtml += '<article class="post post-review">' +
        '<div class="post-head">' +
          '<img class="post-avatar" src="' + esc((st && st.photo) || 'img/avatar-blank.svg') + '" alt="" />' +
          '<div class="grow"><b>' + esc(st ? st.name : 'طالب') + '</b>' +
            '<span>' + esc(stg || 'طالب') + '</span></div>' +
          (c.rating ? stars(Number(c.rating)) : '<span class="pill ghost">رأي</span>') +
        '</div>' +
        '<div class="post-body"><p>' + esc(c.body) + '</p></div>' +
        '<div class="post-foot">' +
          (stg ? '<span class="pill ghost">' + esc(stg) + '</span>' : '') +
          '<span class="post-time">' + esc(when(c.at)) + '</span>' +
          '<span class="grow"></span>' +
          '<span class="pill ' + (revShown(c) ? 'ok' : 'warn') + '">' + (revShown(c) ? 'ظاهر على صفحتك' : 'مش ظاهر') + '</span>' +
          '<button type="button" class="btn btn-solid btn-sm" data-act="rev-pub" data-id="' + esc(c.id) + '">' + (revShown(c) ? 'شيلها من الصفحة' : 'اعرضها على الصفحة') + '</button>' +
          '<button type="button" class="btn btn-glass btn-sm" data-act="open-student" data-id="' + esc(c.studentId) + '">ملف الطالب</button>' +
        '</div>' +
      '</article>';
    });
  }
  feedHtml += '</div>';

  var askHtml = '';
  if (ui.askRev) {
    var pubLink = t.slug ? location.origin + location.pathname + '#/t/' + t.slug : '';
    var askTxt = pubLink ? 'لو حابب، اكتب رأيك عن حصصي من صفحتي: ' + pubLink : 'لو حابب، اكتب رأيك عن حصصي.';
    var askRows = studs.map(function (st2) {
      var ph = String(st2.phone || '').replace(/\D/g, '');
      if (ph.charAt(0) === '0') ph = '20' + ph.slice(1);
      return '<div class="ask-row"><b>' + esc(st2.name || '') + '</b>' +
        (ph ? '<a class="btn btn-glass btn-sm" href="https://wa.me/' + esc(ph) + '?text=' + encodeURIComponent(askTxt) + '" target="_blank" rel="noopener">اطلب منه رأي</a>'
            : '<span class="pill ghost">مفيش رقم</span>') + '</div>';
    }).join('');
    askHtml = '<section class="t-card" style="margin:0 0 16px"><div class="card-head"><h3>اطلب رأي من طلابك</h3>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="ask-review-close">إغلاق</button></div>' +
      '<p class="muted-line" style="margin:0 0 12px">رأي الطالب بيوصلك هنا أول ما يبعته، وبيظهر على صفحتك بعد ما توافق عليه.</p>' +
      '<div class="row-inline" style="margin:0 0 12px;flex-wrap:wrap">' +
        '<button type="button" class="btn btn-solid btn-sm" data-act="ask-review-copy">انسخ لينك صفحتك</button>' +
        '<a class="btn btn-glass btn-sm" href="https://wa.me/?text=' + encodeURIComponent(askTxt) + '" target="_blank" rel="noopener">ابعته على واتساب</a>' +
      '</div>' +
      (askRows || '<p class="fhint" style="margin:0">لسه مفيش طلبة عندك، واللينك فوق تقدر تبعته لأي حد.</p>') + '</section>';
  }
  var html = askHtml + stats + feedHtml;
  if (lessons.length) {
    html += '<section class="t-card" style="margin-top:16px"><div class="card-head"><h3>حصص نزلتها</h3><span class="pill">' + lessons.length + '</span></div>' +
      '<div class="lesson-strip">' + lessons.map(function (l) {
        return '<a class="strip-item" href="#/teacher/lessons"><img src="' + esc(l.cover) + '" alt=""><span>' + esc(l.title) + '</span></a>';
      }).join('') + '</div></section>';
  }
  return html;
}

function tStudents(t) {
  var studs = myStudents(t.id);
  var stages = stageList(t);
  var cur = ui.rosterStage || '';
  var shown = cur ? studs.filter(function (x) { return x.grade === cur; }) : studs;

  var html = '<section class="pg-head">' +
    '<div class="pg-head-t"><h1>الطلبة</h1><p>' + studs.length + ' طالب مسجل على النظام · الطلبة بيسجلوا نفسهم من صفحتك</p></div>' +
  '</section>';

  html += '<section class="card">' +
    '<div class="card-h"><div><h3>كل الطلبة</h3><p class="card-sub">' + (shown.length ? shown.length + ' في القايمة' : 'مفيش طلبة') + '</p></div>' +
      '<input class="inp" type="search" placeholder="دوّر بالاسم أو الموبايل" data-search="#students-rows" style="max-width:240px">' +
    '</div>' +
    (stages.length ? '<div class="seg">' + [''].concat(stages).map(function (g) {
      var n = g ? studs.filter(function (x) { return x.grade === g; }).length : studs.length;
      return '<button type="button" class="seg-i' + (g === cur ? ' on' : '') + '" data-act="roster-stage" data-id="' + esc(g) + '">' + esc(g || 'الكل') + ' <b>' + n + '</b></button>';
    }).join('') + '</div>' : '') +
    (shown.length
      ? '<table class="tbl" id="students-rows"><thead><tr><th>الطالب</th><th>المرحلة</th><th>الموبايل</th><th>ولي الأمر</th><th>الدفع</th><th></th></tr></thead><tbody>' +
        shown.map(function (st) {
          var pay = studentPayState(st);
          var payPill = pay.pending ? '<span class="pill-s centre">مستني تأكيد</span>' : pay.paid ? '<span class="pill-s ok">مدفوع</span>' : '<span class="pill-s">مدفعش</span>';
          return '<tr data-row data-text="' + esc((st.name || '') + ' ' + (st.phone || '') + ' ' + (st.grade || '')) + '">' +
            '<td><div class="cell-u"><img src="' + esc(st.photo || 'img/avatar-blank.svg') + '" alt=""><span>' + esc(st.name) + '</span></div></td>' +
            '<td class="muted">' + esc(st.grade || '—') + '</td>' +
            '<td dir="ltr" class="muted">' + esc(st.phone || '—') + '</td>' +
            '<td class="muted">' + esc(st.guardian || '—') + '</td>' +
            '<td>' + payPill + '</td>' +
            '<td style="text-align:end"><button type="button" class="btn btn-glass btn-sm" data-act="open-student" data-id="' + esc(st.id) + '">افتح</button></td></tr>';
        }).join('') + '</tbody></table>'
      : '<div class="empty"><b>مفيش طلبة في المرحلة دي</b><span>لما طالب يسجل من صفحتك ويختار المرحلة دي، هيظهر هنا.</span></div>') +
  '</section>';
  return html;
}
function myPackages(t) {
  return ((t && t.packages) || []).slice();
}
function pkgPeriodText(p) {
  return p === 'monthly' ? 'شهري' : p === 'term' ? 'بالترم' : p === 'perLesson' ? 'بالحصة' : 'شهري';
}
function payMethodLabel(m) {
  return m === 'cash' ? 'كاش' : (m === 'transfer' ? 'تحويل' : (m === 'wallet' ? 'محفظة' : ''));
}
var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function arDigits(x) {
  return String(x).replace(/[0-9]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'[Number(c)]; });
}
function payPeriodLabel(p) {
  if (!p) return '';
  var m = String(p).match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(p);
  return AR_MONTHS[Number(m[2]) - 1] + ' ' + arDigits(m[1]);
}
function payMonthOptions(back, fwd) {
  var out = [], d = new Date(), y = d.getFullYear(), mo = d.getMonth() + 1;
  for (var i = -back; i <= fwd; i++) {
    var yy = y, mm = mo + i;
    while (mm < 1) { mm += 12; yy -= 1; }
    while (mm > 12) { mm -= 12; yy += 1; }
    out.push({ value: yy + '-' + (mm < 10 ? '0' + mm : '' + mm), label: AR_MONTHS[mm - 1] + ' ' + arDigits(yy) });
  }
  return out.reverse();
}

function tPay(t) {
  var reqs = (db.payReqs || []).filter(function (r) { return r.teacherId === t.id; })
    .sort(function (a, b) { return byDate(b.at, a.at); });
  var pending = reqs.filter(function (r) { return r.status === 'pending'; });
  var confirmed = reqs.filter(function (r) { return r.status === 'confirmed'; });
  var done = reqs.filter(function (r) { return r.status !== 'pending'; });
  var total = confirmed.reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);
  var monthKey = (function () { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1); })();
  var thisMonth = confirmed.filter(function (r) {
    var d = parseTS(r.at), n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }).reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);
  var filter = ui.payFilter || 'all';
  var shown = done.filter(function (r) {
    if (filter === 'confirmed') return r.status === 'confirmed';
    if (filter === 'rejected') return r.status !== 'confirmed';
    return true;
  });

  function money(n) { return Number(n || 0).toLocaleString('en-US'); }
  function shotOf(r) { return r.proof || (r.fileId && getFile(r.fileId) ? (getFile(r.fileId).url || getFile(r.fileId).dataUrl) : ''); }

  var html = '<section class="pg-head"><div class="pg-head-t"><h1>المدفوعات</h1>' +
    '<p>' + (reqs.length ? reqs.length + ' عملية · ' + pending.length + ' مستنية تأكيدك' : 'أول ما طالب يدفع، كل حاجة هتظهر هنا') + '</p></div>' +
    '<button type="button" class="btn btn-solid btn-sm" data-act="pay-new">سجّل دفعة</button></section>';

  /* one money card instead of three empty boxes: the total he cares about first */
  html += '<section class="pay-hero">' +
    '<div class="pay-hero-main"><span class="pay-hero-l">إجمالي اللي اتحصل</span>' +
      '<b class="pay-hero-v">' + money(total) + '<small>ج.م</small></b>' +
      '<span class="pay-hero-n">' + confirmed.length + ' دفعة مؤكدة</span></div>' +
    '<div class="pay-hero-side">' +
      '<div class="pay-mini"><span>الشهر ده</span><b>' + money(thisMonth) + ' ج.م</b></div>' +
      '<div class="pay-mini ' + (pending.length ? 'warn' : '') + '"><span>مستني تأكيدك</span><b>' + pending.length + (pending.length === 1 ? ' طلب' : ' طلبات') + '</b></div>' +
    '</div>' +
  '</section>';

  if (ui.compose === 'pay') {
    var studs = myStudents(t.id);
    html += '<section class="card"><div class="card-h"><div><h3>دفعة جديدة</h3>' +
      '<p class="card-sub">للدفعات اللي بتاخدها بنفسك: كاش في السنتر، تحويل، أو محفظة.</p></div></div>' +
      (studs.length ? '<form data-form="pay-manual" novalidate>' +
        (ui.err.pm_form ? '<div class="warn-line"><b>الدفعة ما اتسجلتش.</b> ' + esc(ui.err.pm_form) + '</div>' : '') +
        selectField({ name: 'pm_student', label: 'الطالب', required: true, value: '', empty: 'اختار الطالب',
          options: studs.map(function (x) { return { value: x.id, label: x.name + (x.grade ? ' · ' + x.grade : '') }; }) }) +
        '<div class="row-inline" style="gap:10px">' +
          field({ name: 'pm_amount', label: 'المبلغ (ج.م)', placeholder: '350' }) +
          selectField({ name: 'pm_period', label: 'عن شهر', empty: 'مش محدد', value: monthKey, options: payMonthOptions(6, 1) }) +
        '</div>' +
        selectField({ name: 'pm_method', label: 'طريقة الدفع', value: 'cash', options: [
          { value: 'cash', label: 'كاش' }, { value: 'transfer', label: 'تحويل بنكي أو انستاباي' }, { value: 'wallet', label: 'محفظة موبايل' }] }) +
        field({ name: 'pm_note', label: 'ملاحظة (اختياري)', placeholder: 'دفعة شهر ديسمبر' }) +
        '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit"' + (ui.paySaving ? ' disabled' : '') + '>' + (ui.paySaving ? 'بيتحفظ…' : 'احفظ الدفعة') + '</button>' +
        '<button class="btn btn-glass btn-sm" type="button" data-act="pay-cancel">إلغاء</button></div>' +
      '</form>' : '<p class="muted-line">لما طالب يشترك من صفحتك، تقدر تسجل له دفعة من هنا.</p>') +
    '</section>';
  }

  /* what is waiting on him, with the transfer picture in the row */
  html += '<section class="card"><div class="card-h"><div><h3>مستنية تأكيدك</h3>' +
      '<p class="card-sub">الطالب بيبعت صورة التحويل، وإنت تأكدها في ثانية.</p></div>' +
      '<span class="pill ' + (pending.length ? 'warn' : 'ok') + '">' + (pending.length ? pending.length + ' مستني' : 'كله متأكد') + '</span></div>';
  if (!pending.length) {
    html += '<div class="empty sm"><b>مفيش حاجة مستنية</b><span>لما طالب يبعت صورة تحويل هتلاقيها هنا على طول.</span></div>';
  } else {
    html += '<div class="pay-list">' + pending.map(function (r) {
      var st = getStudent(r.studentId) || {};
      var shot = shotOf(r);
      return '<div class="pay-row">' +
        (shot ? '<a class="pay-thumb" href="' + esc(shot) + '" target="_blank" rel="noopener"><img src="' + esc(shot) + '" alt=""></a>'
              : '<div class="pay-thumb empty"><span>مفيش صورة</span></div>') +
        '<div class="grow"><b>' + esc(st.name || 'طالب') + '</b>' +
          '<p class="muted-line sm">' + esc(payModelLabel(r.model)) + ' · ' + esc(when(r.at)) +
            (r.lessonId && getLesson(r.lessonId) ? ' · ' + esc(getLesson(r.lessonId).title) : '') + '</p></div>' +
        '<div class="pay-amount">' + money(r.amount) + '<small>ج.م</small></div>' +
        '<div class="pay-actions"><button type="button" class="btn btn-solid btn-sm" data-act="pay-confirm" data-id="' + esc(r.id) + '">أكد</button>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="pay-reject" data-id="' + esc(r.id) + '">ارفض</button></div>' +
      '</div>';
    }).join('') + '</div>';
  }
  html += '</section>';

  /* the ledger: a list, not a table, and filtered */
  html += '<section class="card"><div class="card-h"><div><h3>العمليات</h3>' +
      '<p class="card-sub">' + (done.length ? done.length + ' عملية مسجلة' : 'مفيش عمليات لسه') + '</p></div>' +
      '<div class="seg">' + [['all', 'الكل'], ['confirmed', 'متأكد'], ['rejected', 'مرفوض']].map(function (x) {
        return '<button type="button" class="' + (filter === x[0] ? 'on' : '') + '" data-act="pay-filter" data-kind="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>';
  if (!shown.length) {
    html += '<div class="empty sm"><b>' + (done.length ? 'مفيش عمليات في الفلتر ده' : 'مفيش عمليات لسه') + '</b><span>' +
      (done.length ? 'جرّب «الكل».' : 'أول دفعة تتأكد هتظهر هنا.') + '</span></div>';
  } else {
    html += '<div class="pay-ledger">' + shown.map(function (r) {
      var st = getStudent(r.studentId) || {};
      var ok = r.status === 'confirmed';
      return '<div class="pay-ledger-row">' +
        '<div class="pay-amount ' + (ok ? '' : 'muted') + '">' + money(r.amount) + '<small>ج.م</small></div>' +
        '<div class="grow"><b>' + esc(st.name || '—') + '</b><p class="muted-line sm">' +
          esc(r.manual ? 'دفعة يدوية' : payModelLabel(r.model)) +
          (r.manual && r.method ? ' · ' + esc(payMethodLabel(r.method)) : '') +
          (r.period ? ' · ' + esc(payPeriodLabel(r.period)) : '') +
          (r.lessonId && getLesson(r.lessonId) ? ' · ' + esc(getLesson(r.lessonId).title) : '') +
        '</p></div>' +
        '<span class="muted sm">' + esc(parseTS(r.at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })) + '</span>' +
        '<span class="pill ' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'متأكد' : 'مرفوض') + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }
  html += '</section>';
  return html;
}

/* ---------- student: pay + comments ---------- */

function sPay(s) {
  var t = getTeacher(s.teacherId);
  var p = (t && t.pay) || { model: 'perLesson' };
  var st = studentPayState(s);
  var col = (t && t.collect) || {};
  function line(label, obj, key) {
    if (!obj || !obj.v && !obj.code) return '';
    var val = key === 'code' ? obj.code : obj.v;
    if (!val) return '';
    if (!payValueReal(val)) return '';
    return '<div class="col-row"><span>' + esc(label) + '</span><b>' + esc(val) + '</b>' + (obj.holder ? '<i>' + esc(obj.holder) + '</i>' : '') + '</div>';
  }
  var payLessonObj = ui.payLesson ? getLesson(ui.payLesson) : null;
  if (payLessonObj && payLessonObj.payMethods && payLessonObj.payMethods.length) {
    var allowed = payLessonObj.payMethods;
    ways = ways.filter(function (w) { return allowed.indexOf(w[0]) > -1; });
  }
  var myPkg = pkgOfStudent(s);
  var myPkgL = myPkg ? pkgLeftOf(s) : null;
  var amount = payAmount(t);
  var mine = (db.payReqs || []).filter(function (r) { return r.studentId === s.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  var statusTxt = st.pending ? 'التحويل مستني تأكيد المدرس' : st.paid ? 'دفعتك متأكدة' : 'لسه مدفعتش';
  var statusTone = st.pending ? 'warn' : st.paid ? 'ok' : 'ghost';

  var main = '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>الدفع</h3><span class="pill ' + statusTone + '">' + statusTxt + '</span></div>' +
    '<div class="s-sum">' +
      '<div class="s-sum-main"><b>' + (amount ? esc(String(amount)) + '<i> ج.م</i>' : '—') + '</b>' +
        '<span>' + (myPkg ? 'قيمة ' + esc(myPkg.name) : 'الاشتراك الشهري') + '</span></div>' +
      '<div class="s-sum-cells">' +
        '<div><b>' + (st.paid ? '✓' : '—') + '</b><span>آخر دفع</span></div>' +
        '<div><b>' + (st.last && st.last.at ? esc(fmtShort(st.last.at)) : '—') + '</b><span>تاريخه</span></div>' +
        '<div><b>' + mine.length + '</b><span>طلباتك</span></div>' +
      '</div>' +
    '</div>' +
    '<p class="pay-line">' + esc(payLine(t)) + '</p>' +
    (st.pending
      ? '<div class="note"><span>الدفع مستني تأكيد المدرس. حالتك هتتغير أول ما يوافق.</span></div>'
      : st.paid
        ? '<p class="muted-line">آخر دفع اتأكد ' + esc(when(st.last.at)) + '.</p>'
        : '<p class="muted-line">حوّل على أي طريقة من اللي جنب، وارفع صورة التحويل والمدرس يأكدهالك.</p>') +
  '</section>';

  if (myPkg) {
    main += '<section class="s-panel">' +
      '<div class="s-panel-head"><h3>باقتك: ' + esc(myPkg.name) + '</h3>' +
        '<span class="s-docs-count">' + Number(myPkg.price || 0) + ' ج.م</span></div>' +
      '<p class="muted-line">' + (Number(myPkg.lessons) ? Number(myPkg.lessons) + ' حصة · ' : '') + esc(pkgPeriodText(myPkg.period)) +
        '. الحصص مفتوحة لك، ومفيش دفع لكل حصة.</p>' +
      (myPkgL && myPkgL.total
        ? '<div class="pkg-bar"><b>متبقي ' + myPkgL.left + ' من ' + myPkgL.total + ' حصة</b>' +
          '<div class="pkg-track"><i style="width:' + Math.round((myPkgL.left / myPkgL.total) * 100) + '%"></i></div>' +
          (myPkgL.endsAt ? '<span class="muted">الباقة لحد ' + esc(myPkgL.endsAt.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })) + '</span>' : '') + '</div>'
        : '') +
      (myPkgL && myPkgL.out
        ? '<div class="note"><span>الباقة خلصت. كلّم المدرس عشان يجددها أو يحدد معاك طريقة الدفع. حصصك القديمة ودرجاتك زي ما هي.</span></div>'
        : '') +
    '</section>';
  }
  if (payLessonObj) {
    main += '<section class="s-panel">' +
      '<div class="s-panel-head"><h3>دفع حصة: ' + esc(payLessonObj.title) + '</h3>' +
        '<span class="s-docs-count">' + (lessonPriceOf(payLessonObj, s) || 0) + ' ج.م</span></div>' +
      '<p class="muted-line">' + esc(when(payLessonObj.startsAt)) + '</p>' +
    '</section>';
  }
  if (mine.length) {
    main += '<section class="s-panel">' +
      '<div class="s-panel-head"><h3>سجل الدفع</h3><span class="s-docs-count">' + mine.length + '</span></div>' +
      '<div class="s-list">' + mine.map(function (r) {
        return '<div class="s-li"><div class="s-li-main"><b>' + esc(String(r.amount || 0)) + ' ج.م</b><span>' + esc(when(r.at)) + '</span></div>' +
          '<span class="pill ' + (r.status === 'confirmed' ? 'ok' : r.status === 'pending' ? 'warn' : 'bad') + '">' +
          (r.status === 'confirmed' ? 'اتأكد' : r.status === 'pending' ? 'مستني' : 'مرفوض') + '</span></div>';
      }).join('') + '</div>' +
    '</section>';
  }

  var allowWays = (payLessonObj && payLessonObj.payMethods && payLessonObj.payMethods.length) ? payLessonObj.payMethods : null;
  function allow(k) { return !allowWays || allowWays.indexOf(k) > -1; }
  var methods = ((t && t.demo) ? '<p class="muted-line">دي بيانات تجريبية للعرض. المدرس الحقيقي هو اللي بيعرض طرق التحصيل بتاعته.</p>' :
    ((allow('bank') ? line('تحويل بنكي' + (col.bank && col.bank.bank_name ? ' — ' + col.bank.bank_name : ''), col.bank) : '') + (allow('instapay') ? line('إنستاباي', col.instapay) : '') +
      (allow('wallet') ? line('فودافون كاش / محفظة', col.wallet) : '') + (allow('fawry') ? line('فوري', col.fawry) : '') ||
      '<p class="muted-line">المدرس لسه مضافش طرق تحصيل. كلمه على واتساب.</p>'));

  var gwCfg = (ui.payGwCfg && ui.payGwCfg.enabled) ? ui.payGwCfg : null;
  var cardPanel = gwCfg ? ('<section class="s-panel"><div class="s-panel-head"><h3>ادفع بالكارت</h3>' +
      '<span class="pill ok">أونلاين</span></div>' +
      '<p class="muted-line">الدفع بيتم على صفحة ' + esc(gwProv(gwCfg.provider).name) +
        '، والحصة بتفتح لوحدها أول ما الدفع يتم.</p>' +
      '<button type="button" class="btn btn-solid" data-act="pay-card"' + (ui.gwPaying ? ' disabled' : '') + '>' +
        (ui.gwPaying ? 'بنجهّز صفحة الدفع…' : 'ادفع ' + esc(String(amount || 0)) + ' ج.م بالكارت') + '</button>' +
      '<p class="fhint">بيانات الكارت بتتكتب عند البوابة، مش عندنا.</p>' +
    '</section>') : '';

  var side = cardPanel + '<section class="s-panel">' +
      '<div class="s-panel-head"><h3>طرق التحصيل</h3></div>' + methods +
    '</section>' +
    '<section class="s-panel">' +
      '<div class="s-panel-head"><h3>ابعت صورة التحويل</h3></div>' +
      '<form data-form="pay-send" novalidate>' +
        photoPicker('pay-shot', '', 'صورة التحويل') +
        field({ name: 'amount', label: 'المبلغ اللي حوّلته (ج.م)', type: 'number', value: (ui.payLesson && getLesson(ui.payLesson) ? lessonPriceOf(getLesson(ui.payLesson), s) : payAmount(t)) || '' }) +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">ابعت للمدرس</button></div>' +
      '</form>' +
    '</section>';

  return '<div class="s-cols"><div class="s-col-main">' + main + '</div><div class="s-col-side">' + side + '</div></div>';
}
function revShown(c) { return !!(c && (c.published === true || c.pub === true)); }

function sCommentBox(s) {
  var t = getTeacher(s.teacherId);
  if (!t) return '';
  var mine = (db.comments || []).filter(function (c) { return c.studentId === s.id; }).sort(function (a, b) { return byDate(b.at, a.at); })[0];
  var myRating = mine && mine.rating ? Number(mine.rating) : 0;
  var stars = '';
  for (var i = 1; i <= 5; i++) {
    stars += '<label class="rate-star' + (i <= myRating ? ' on' : '') + '"><input type="radio" name="rating" value="' + i + '"' + (i === myRating ? ' checked' : '') + ' /><span>' + i + '</span></label>';
  }
  /* copy on one side, the form on the other: a wide card should not hold a
     form squeezed against its edge */
  return '<section class="t-card full review-card">' +
    '<div class="review-copy">' +
      '<h3>رأيك في ' + esc(t.name) + '</h3>' +
      '<p class="muted-line">رأيك بيوصل للمدرس على طول، وبينشر على صفحته لما يوافق. خليه صريح ومختصر.</p>' +
      (mine ? '<div class="review-last"><b>آخر رأي كتبته</b><p>' + esc(mine.body) + '</p>' +
        (mine.rating ? '<span class="rate-show">' + '★'.repeat(Number(mine.rating)) + '<i>' + '★'.repeat(5 - Number(mine.rating)) + '</i></span>' : '') +
        '<p>' + (revShown(mine) ? '<span class="pill ok">ظاهر على صفحة المدرس</span>' : '<span class="pill warn">مستني موافقة المدرس ينشره</span>') + '</p></div>' : '') +
    '</div>' +
    '<form class="review-form" data-form="comment-add" novalidate>' +
      '<div class="field-block"><label>تقييمك</label>' +
        '<div class="rate-row">' + stars + '</div>' +
        '<div class="rate-scale"><span>1 = سيء</span><span>5 = ممتاز</span></div>' +
      '</div>' +
      '<div class="field-block"><label for="rv-body">اكتب رأيك</label>' +
        '<textarea id="rv-body" name="body" rows="5" placeholder="إيه اللي عجبك في الشرح والحصص؟ وإيه اللي ممكن يبقى أحسن؟"></textarea>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">انشر رأيي</button></div>' +
    '</form>' +
  '</section>';
}

/* ---------- attendance ---------- */

function tAttendance(t) {
  var p = routeParts();
  var all = myLessons(t.id);
  var now = new Date();
  var upcoming = all.filter(function (l) { return parseTS(l.startsAt) >= now; }).sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var past = all.filter(function (l) { return parseTS(l.startsAt) < now; }).sort(function (a, b) { return byDate(b.startsAt, a.startsAt); });
  var lessons = upcoming.concat(past);
  if (!lessons.length) return '<section class="t-card">' + emptyBox('مفيش حصص', 'اعمل حصة الأول عشان تسجل حضور.') + '</section>';
  var lessonId = p[2] || (upcoming[0] ? upcoming[0].id : lessons[0].id);
  var lesson = getLesson(lessonId) || lessons[0];
  var studs = lesson.groupId ? groupStudents(lesson.groupId) : myStudents(t.id);
  var future = parseTS(lesson.startsAt) > now;

  var counts = { present: 0, late: 0, absent: 0, none: 0 };
  studs.forEach(function (s) {
    var a = attendanceFor(lesson.id, s.id);
    if (!a) counts.none++; else counts[a.status]++;
  });

  var html = '<section class="t-card">' +
    '<div class="card-head"><h3>الحضور</h3><span class="pill">' + esc(when(lesson.startsAt)) + '</span></div>' +
    '<form data-form="pick-lesson">' +
      selectField({ name: 'lessonId', label: 'الحصة', required: true, value: lesson.id, empty: '', options: lessons.map(function (l) {
        var nx = parseTS(l.startsAt) >= now ? ' (جاية)' : '';
        return { value: l.id, label: l.title + ' — ' + fmtShort(l.startsAt) + nx };
      }) }) +
    '</form>' +
    (future ? '<p class="muted-line" style="margin-top:10px">الحصة دي لسه جاية، وبتقدر تسجل حضورها من دلوقتي.</p>' : '') +
    '<div class="form-actions"><button type="button" class="btn btn-glass btn-sm" data-act="copy-att" data-lesson="' + esc(lesson.id) + '">نسخ حضور الحصة السابقة</button></div>' +
    '<div class="stat-grid" style="grid-template-columns:repeat(3,1fr);margin-top:12px">' +
      '<div class="stat"><b id="c-present">' + counts.present + '</b><span>حاضر</span></div>' +
      '<div class="stat"><b id="c-late">' + counts.late + '</b><span>متأخر</span></div>' +
      '<div class="stat"><b id="c-absent">' + counts.absent + '</b><span>غايب</span></div>' +
    '</div>' +
  '</section>';

  /* who opened the lesson at all, who stopped halfway, who finished it */
  var durS = Math.max(0, Math.round(Number(lesson.duration || 0) * 60));
  if (!durS) { var mx = 0; studs.forEach(function (s) { var v = viewOf(lesson.id, s.id); if (v && v.s > mx) mx = v.s; }); durS = mx; }
  var notOpen = [], halfway = [], finished = [];
  studs.forEach(function (s) {
    var v = viewOf(lesson.id, s.id);
    var secs = v ? v.s : 0;
    var pct = durS ? Math.min(1, secs / durS) : 0;
    if (!v || secs < 5) notOpen.push({ s: s, pct: 0 });
    else if (pct >= 0.9) finished.push({ s: s, pct: pct });
    else halfway.push({ s: s, pct: pct });
  });
  function watchGroup(title, rows, tone, emptyTxt) {
    return '<div class="watch-col"><div class="watch-head"><b>' + title + '</b><span class="pill ' + tone + '">' + rows.length + '</span></div>' +
      (rows.length ? rows.map(function (x) {
        return '<div class="watch-row">' + avaImg(x.s.photo, x.s.name) + '' +
          '<div class="grow"><b>' + esc(x.s.name) + '</b>' +
          (x.pct ? '<div class="lc-progress" style="margin-top:6px"><i style="width:' + Math.round(x.pct * 100) + '%"></i></div>' +
            '<p class="muted-line sm">' + Math.round(x.pct * 100) + '% من الحصة</p>' : '') +
          '</div></div>';
      }).join('') : '<p class="muted-line sm">' + emptyTxt + '</p>') +
    '</div>';
  }
  html += '<section class="t-card"><div class="card-head"><div><h3>متابعة المشاهدة</h3>' +
      '<p class="card-sub">مين فتح الحصة، ومين خلّصها، ومين وقف في النص. الرقم بيتحدث من مشغّل الفيديو عند الطالب.</p></div>' +
      '<span class="pill">' + esc(lesson.kind === 'recorded' ? 'حصة مسجلة' : lessonKindLabel(lesson.kind)) + '</span></div>' +
    '<div class="watch-grid">' +
      watchGroup('مافتحهاش', notOpen, 'ghost', 'الكل فتح الحصة.') +
      watchGroup('في النص', halfway, 'warn', 'محدش واقف في النص.') +
      watchGroup('خلّصها', finished, 'ok', 'لسه محدش خلّص.') +
    '</div>' +
    (durS ? '' : '<p class="muted-line sm" style="margin-top:10px">الحصة دي مش متسجل فيها مدة الفيديو، فالنسبة بتتحسب على أطول مشاهدة وصلها حد.</p>') +
  '</section>';

  html += '<section class="t-card"><h3>الطلبة (' + studs.length + ')</h3>';
  if (!studs.length) html += emptyBox('مفيش طلبة في المرحلة دي', 'ضيف طلبة أو انقلهم للمرحلة.');
  studs.forEach(function (s) {
    var a = attendanceFor(lesson.id, s.id);
    var st = a ? a.status : '';
    html += '<div class="att-mark">' + avaImg(s.photo, s.name) + '' +
      '<div class="grow"><b>' + esc(s.name) + '</b>' +
        '<div class="seg" style="margin-top:7px" data-att="' + esc(s.id) + '">' +
          ['present:حاضر', 'late:متأخر', 'absent:غايب'].map(function (x) {
            var k = x.split(':');
            return '<button type="button" class="' + (st === k[0] ? 'on' : '') + '" data-act="att" data-lesson="' + esc(lesson.id) + '" data-student="' + esc(s.id) + '" data-status="' + k[0] + '">' + k[1] + '</button>';
          }).join('') +
        '</div>' +
      '</div></div>';
  });
  html += '</section>';
  return html;
}
/* ---------- grades ---------- */

function pendingMarks(tid) {
  var out = [];
  (db.subs || []).forEach(function (sub) {
    if (sub.releasedAt) return;
    var st = getStudent(sub.studentId);
    if (!st || st.teacherId !== tid) return;
    var w = sub.kind === 'exam' ? getExam(sub.refId) : getHw(sub.refId);
    if (!w) return;
    if (!(w.questions || []).length && w.type === 'paper') { out.push({ sub: sub, work: w, student: st, pending: ['__paper__'] }); return; }
    var pend = sub.pending && sub.pending.length ? sub.pending : (w.questions || []).filter(function (q) { return q && isManual(q); }).map(function (q) { return q.id; });
    pend = pend.filter(function (qid) { return qid && !(sub.qscores && sub.qscores[qid] !== undefined); });
    if (!pend.length) {
      /* marked on its own, waiting for one tap to reach the student */
      if (sub.aiMarked && !sub.releasedAt) {
        out.push({ sub: sub, work: w, student: st, review: true,
          pending: (w.questions || []).filter(function (q) { return q && isManual(q); }).map(function (q) { return q.id; }) });
      }
      return;
    }
    out.push({ sub: sub, work: w, student: st, pending: pend });
  });
  return out.sort(function (a, b) { return byDate(a.sub.submittedAt, b.sub.submittedAt); });
}

function persistAiSub(sub) {
  var isEx = sub.kind === 'exam';
  /* the number stays out of the database score column until he approves */
  var score = sub.releasedAt ? (Number(sub.autoScore) || 0) + (Number(sub.teacherScore) || 0) : 0;
  var patch = { score: score, state: sub.releasedAt ? 'released' : 'submitted', released_at: sub.releasedAt || null, data: sub };
  return sbRest((isEx ? 'exam_submissions' : 'homework_submissions') + '?id=eq.' + sub.id, 'PATCH', patch);
}
/* hand-ins the student's browser never got to mark are marked when the teacher opens the queue */
function aiCatchUp(t) {
  ui.aiTried = ui.aiTried || {};
  var todo = pendingMarks(t.id).filter(function (it) {
    return !it.sub.aiMarks && !it.review && !ui.aiTried[it.sub.id] && isUuid(it.sub.id) &&
      it.pending.some(function (q) { return q !== '__paper__'; });
  });
  if (!todo.length) return;
  todo.forEach(function (it) { ui.aiTried[it.sub.id] = 1; });
  Promise.all(todo.map(function (it) {
    return aiMarkSub(it.sub, it.work).then(function (did) {
      if (!did) return false;
      return persistAiSub(it.sub).then(function (r) {
        if (!(r && r.ok)) toast('التصحيح الأوتوماتيك اتعمل بس ماتسجلش (خطأ ' + (r && r.status) + ')');
        return true;
      });
    });
  })).then(function (a) {
    if (a.some(Boolean)) { saveLocalOnly(); if (/\/teacher\/grades/.test(location.hash)) render(); }
  });
}

function markCardHTML(item) {
  var sub = item.sub, w = item.work, st = item.student;
  return '<section class="t-card mark-card">' +
      '<div class="card-head"><div class="mc-title"><b>' + esc(st.name) + '</b>' +
        '<p class="muted-line sm">' + esc(w.title) + ' · ' + (sub.kind === 'exam' ? 'امتحان' : 'واجب') + ' · سلّم ' + esc(when(sub.submittedAt)) + '</p></div>' +
        (function () {
          var ob = (Number(sub.maxAuto) || 0) + (Number(sub.shortMax) || 0);
          return ob ? '<span class="pill">الموضوعي ' + ((sub.autoScore || 0) + (sub.shortScore || 0)) + ' من ' + ob + '</span>' : '';
        })() + '</div>' +
      (item.review
        ? '<p class="ai-note sure" style="margin:0 0 10px"><b>المساعد صحّح ' + (sub.aiSure || 0) + ' إجابة لوحده</b> · الدرجة جاهزة، اعتمدها تحت أو عدّل أي درجة الأول.</p>'
        : (sub.aiMarks ? '<p class="ai-note unsure" style="margin:0 0 10px"><b>المساعد مش متأكد من ' + ((sub.aiTotal || 0) - (sub.aiSure || 0)) + ' إجابة</b> · الدرجة المقترحة موجودة في الخانة، غيّرها لو مش موافق.</p>' : '')) +
      '<form data-form="release-mark" data-sub="' + esc(sub.id) + '" novalidate>' +
        item.pending.map(function (qid) {
          if (qid === '__paper__') {
            var pf = subFile(sub);
            return '<div class="mark-q"><p class="mq-text">ورقة ' + (sub.kind === 'exam' ? 'الامتحان' : 'الواجب') + ' — من ' + (w.paperMax || '—') + '</p>' +
              (sub.textAnswer ? '<div class="mq-pair"><div><span class="mq-label">إجابات الطالب</span><p class="mq-ans">' + esc(sub.textAnswer) + '</p></div></div>' : '') +
              (pf ? (function () {
                var pu = String(pf.url || pf.dataUrl || '');
                var isImg = /^data:image/i.test(pu) || /\.(jpg|jpeg|png|webp|heic)$/i.test(pu.split('?')[0]);
                return isImg
                  ? '<div class="ans-shot"><img src="' + esc(pu) + '" alt="ورقة الطالب" loading="lazy" /><a class="pill" href="' + esc(pu) + '" target="_blank" rel="noopener">افتح بالحجم الكامل</a></div>'
                  : '<p style="margin:8px 0"><a class="pill" href="' + esc(pu) + '" target="_blank" rel="noopener">افتح الورقة: ' + esc(pf.name) + '</a></p>';
              })() : '') +
              '<div class="field-block" style="max-width:170px"><label>درجة الورقة من ' + (w.paperMax || '—') + '</label><input type="number" name="qs___paper__" min="0"' + (w.paperMax ? ' max="' + w.paperMax + '"' : '') + ' step="0.5" value="' + (w.paperMax || '') + '" required /></div></div>';
          }
          var q = (w.questions || []).filter(function (x) { return x.id === qid; })[0];
          if (!q) return '';
          var accepted = q.type === 'short' ? (q.accepted && q.accepted.length ? q.accepted : [q.answer]).filter(Boolean).join(' / ') : (q.answer || '');
          return '<div class="mark-q">' +
            '<p class="mq-text">' + esc(q.text) + '</p>' +
            '<div class="mq-pair">' +
              '<div><span class="mq-label">إجابة الطالب</span><p class="mq-ans">' + esc(answerLabel(q, sub.answers[q.id])) + '</p></div>' +
              (accepted ? '<div><span class="mq-label">' + (q.type === 'short' ? 'إجابات مقبولة' : 'الإجابة النموذجية') + '</span><p class="mq-model">' + esc(accepted) + '</p></div>' : '') +
            '</div>' +
            (function () {
              var sug = (sub.aiMarks && sub.aiMarks[q.id]) ? sub.aiMarks[q.id] : null;
              var val = (sub.qscores && sub.qscores[q.id] !== undefined) ? sub.qscores[q.id] : (sug ? sug.mark : (q.points || 1));
              var note = sug
                ? '<p class="ai-note ' + (sug.confidence === 'high' && sug.flag === 'ok' ? 'sure' : 'unsure') + '">' +
                    '<b>' + (sug.confidence === 'high' && sug.flag === 'ok' ? 'المساعد صحّحها لوحده' : 'المساعد مش متأكد — راجعها') + '</b>' +
                    (sug.reason ? ' · ' + esc(sug.reason) : '') + '</p>'
                : '';
              return '<div class="field-block" style="max-width:150px"><label>من ' + (q.points || 1) + '</label>' +
                '<input type="number" name="qs_' + esc(q.id) + '" min="0" max="' + (q.points || 1) + '" step="0.5" value="' + val + '" required />' +
                '</div>' + note;
            })() +
          '</div>';
        }).join('') +
        '<div class="field-block" style="margin-top:12px"><label>تعليق للطالب (اختياري)</label>' +
          '<textarea name="comment" rows="2" placeholder="شغلك كويس في السؤال التاني، راجع القانون التالت."></textarea></div>' +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">تسليم الدرجات</button></div>' +
        '<p class="muted-line sm" style="margin-top:8px">الدرجة بتظهر للطالب في صفحته، وتقدر تبعت نسخة لولي الأمر على واتساب من تحت.</p>' +
      '</form>' +
    '</section>';
}

function tGrades(t) {
  setTimeout(function () { aiCatchUp(t); }, 50);
  var queue = pendingMarks(t.id);
  var done = (db.subs || []).filter(function (sub) {
    var st = getStudent(sub.studentId);
    return sub.releasedAt && st && st.teacherId === t.id;
  }).sort(function (a, b) { return byDate(b.releasedAt, a.releasedAt); }).slice(0, 8);

  var html = '<section class="t-card">' +
    '<div class="card-head"><h3>طابور التصحيح</h3><span class="pill ' + (queue.length ? 'warn' : 'ok') + '">' + queue.length + ' مستني</span></div>' +
    '<p class="muted-line">كل التسليمات اللي فيها إجابات مكتوبة، امتحانات وواجبات في مكان واحد، الأقدم الأول.</p>';
  if (!queue.length) {
    html += '<div style="margin-top:14px">' + emptyBox('مفيش حاجة مستنية', 'كل التسليمات اللي فيها إجابات مكتوبة اتصححت.') + '</div>';
  }
  html += '</section>';

  queue.forEach(function (item) { html += markCardHTML(item); });

  if (done.length) {
    html += '<section class="t-card"><h3>اتصححت واتعتمدت</h3>' + done.map(function (sub) {
      var st = getStudent(sub.studentId);
      var w = sub.kind === 'exam' ? getExam(sub.refId) : getHw(sub.refId);
      var total = (w && w.questions ? w.questions.reduce(function (a, q) { return a + (q.points || 1); }, 0) : 0);
      var got = (sub.autoScore || 0) + (sub.shortScore || 0) + (sub.teacherScore || 0);
      var wa = st && st.guardianPhone ? 'https://wa.me/2' + String(st.guardianPhone).replace(/^0+/, '') + '?text=' + encodeURIComponent('درجة ' + st.name + ' في ' + (w ? w.title : '') + ': ' + got + ' من ' + total) : '';
      return '<div class="att-row"><div class="grow"><b>' + esc(st ? st.name : '') + '</b>' +
        '<p>' + esc(w ? w.title : '') + ' · ' + esc(when(sub.releasedAt)) + '</p></div>' +
        '<span class="pill ok">' + got + ' / ' + total + '</span>' +
        (wa ? '<a class="btn btn-glass btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">لولي الأمر</a>' : '') +
      '</div>';
    }).join('') + '</section>';
  }
  return html;
}
/* ---------- announcements ---------- */

/* ---------- certificates: pick a student, get a certificate he can send ---------- */
function tCerts(t) {
  var studs = myStudents(t.id);
  var stages = stageList(t);
  var cur = studs.filter(function (s) { return s.id === ui.certStudent; })[0] || studs[0] || null;
  var course = ui.certCourse || (cur && cur.grade) || (stages[0] || '');
  var kind = ui.certKind || 'إتمام';

  var html = '<section class="t-card"><div class="card-head"><h3>شهادة جديدة</h3>' +
    '<span class="pill">' + (cur ? esc(cur.name) : 'اختار طالب') + '</span></div>';
  if (!studs.length) {
    return html + emptyBox('مفيش طلبة لسه', 'لما طالب يسجل، تقدر تطلع له شهادة من هنا.') + '</section>';
  }
  html += '<div class="form-grid2">' +
      selectField({ name: 'certStudent', label: 'الطالب', value: cur ? cur.id : '', empty: '',
        options: studs.map(function (s) { return { value: s.id, label: s.name + (s.grade ? ' · ' + s.grade : '') }; }) }) +
      selectField({ name: 'certCourse', label: 'على إيه', value: course, empty: '',
        options: stages.map(function (x) { return { value: x, label: x }; }) }) +
      selectField({ name: 'certKind', label: 'نوع الشهادة', value: kind, empty: '',
        options: [{ value: 'إتمام', label: 'إتمام' }, { value: 'تفوق', label: 'تفوق' }, { value: 'حضور', label: 'حضور' }, { value: 'تقدير', label: 'تقدير' }] }) +
    '</div>' +
    '<div class="form-actions"><button type="button" class="btn btn-solid" data-act="cert-draw">اعمل الشهادة</button>' +
    '<button type="button" class="btn btn-glass" data-act="cert-download">نزّل الصورة</button></div>' +
    '<p class="fhint">الشهادة بتطلع صورة PNG بجودة عالية، باسمك ولوجو حسابك، وتقدر تبعتها للطالب أو لولي أمره على واتساب.</p></section>';

  /* a certificate he already made, sent to the students he picks */
  html += '<section class="t-card"><div class="card-head"><div><h3>ارفع شهادة جاهزة</h3>' +
      '<p class="card-sub">عندك شهادة معمولة بره؟ ارفعها واختار الطلبة اللي تاخدها، وتظهر لكل واحد منهم في صفحته.</p></div></div>' +
    '<form data-form="cert-send" novalidate>' +
      '<div class="field-block" style="margin-top:10px"><label>صورة الشهادة أو ملفها</label>' +
        '<input type="file" name="certFile" accept="image/*,application/pdf" />' +
        '<p class="fhint">صورة أو PDF، لحد ١٠ ميجا.</p></div>' +
      field({ name: 'certTitle', label: 'اسم الشهادة', placeholder: 'شهادة إتمام كورس الحركة الدائرية' }) +
      '<div class="field-block"><label>تاخدها مين؟</label>' +
        '<div class="cert-pick">' + studs.map(function (st2) {
          return '<label class="cert-pick-row"><input type="checkbox" name="certStudents" value="' + esc(st2.id) + '" />' +
            '<span>' + esc(st2.name) + (st2.grade ? ' · ' + esc(st2.grade) : '') + '</span></label>';
        }).join('') + '</div>' +
        '<div class="form-actions" style="margin-top:8px"><button type="button" class="btn btn-glass btn-sm" data-act="cert-all">اختار الكل</button></div>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">ابعت الشهادات</button></div>' +
    '</form>' +
  '</section>';

  var sent = (db.certs || []).filter(function (c) { return c.teacherId === t.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  html += '<section class="t-card"><div class="card-head"><h3>الشهادات المبعوتة</h3><span class="pill">' + sent.length + '</span></div>';
  if (!sent.length) html += '<p class="muted-line">لسه مبعوتش شهادة. ارفع واحدة فوق واختار الطلبة.</p>';
  else html += sent.map(function (c) {
    var st3 = getStudent(c.studentId);
    return '<div class="att-row" data-crow="' + esc(c.id) + '"><div class="grow"><b>' + esc(c.title || 'شهادة') + '</b>' +
      '<p>' + esc(st3 ? st3.name : 'طالب') + ' · ' + esc(when(c.at)) + '</p></div>' +
      '<a class="btn btn-glass btn-sm" href="' + esc(c.url || '#') + '" target="_blank" rel="noopener">افتح</a>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="cert-del" data-id="' + esc(c.id) + '">امسح</button></div>';
  }).join('');
  html += '</section>';

  html += '<section class="t-card"><div class="card-head"><h3>زي ما هتطلع</h3><span class="pill ghost">A4 عرضي</span></div>' +
    '<canvas id="cert-canvas" style="width:100%;height:auto;border-radius:16px;box-shadow:0 18px 50px -24px rgba(15,23,42,.35)"></canvas>' +
  '</section>';
  return html;
}

/* the certificate is drawn on a canvas, so what he sees is exactly the PNG he sends */
function drawCert(t, student, course, kind) {
  var cv = document.getElementById('cert-canvas');
  if (!cv || !t || !student) return;
  var W = 1600, H = 1131;
  cv.width = W; cv.height = H;
  var x = cv.getContext('2d');
  x.direction = 'rtl';
  x.textAlign = 'center';
  x.fillStyle = '#fdfcf7'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#0f766e'; x.lineWidth = 7;
  x.strokeRect(38, 38, W - 76, H - 76);
  x.strokeStyle = 'rgba(15,118,110,.35)'; x.lineWidth = 2;
  x.strokeRect(62, 62, W - 124, H - 124);
  var g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(14,165,233,.08)'); g.addColorStop(.5, 'rgba(20,184,166,.12)'); g.addColorStop(1, 'rgba(14,165,233,.08)');
  x.fillStyle = g; x.fillRect(64, 64, W - 128, 158);

  var fam = '"IBM Plex Sans Arabic","Segoe UI",system-ui,sans-serif';
  function line(txt, y, size, weight, color, cx) {
    x.font = (weight || 400) + ' ' + size + 'px ' + fam;
    x.fillStyle = color || '#0f172a';
    x.fillText(txt, (cx === undefined ? W / 2 : cx), y);
  }
  var courseTxt = course || t.stage || (t.stages || [])[0] || '';

  line('شهادة ' + (kind || 'إتمام'), 286, 62, 700, '#0f766e');
  line('تُمنح هذه الشهادة إلى', 366, 36, 400, '#64748b');
  line(student.name || '', 474, 86, 700, '#0f172a');
  line('لإتمامه بنجاح', 552, 36, 400, '#64748b');
  if (courseTxt) line(courseTxt, 646, 62, 700, '#0f766e');
  line('مع ' + (t.name || ''), 720, 38, 600, '#334155');
  var d = new Date();
  line('التاريخ: ' + d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }), 800, 32, 400, '#64748b');

  x.strokeStyle = 'rgba(15,23,42,.22)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(W - 500, 946); x.lineTo(W - 180, 946); x.stroke();
  line(t.name || '', 936, 38, 700, '#0f172a', W - 340);
  line('المدرس', 992, 26, 400, '#94a3b8', W - 340);
  x.beginPath(); x.moveTo(180, 946); x.lineTo(500, 946); x.stroke();
  line(d.toLocaleDateString('ar-EG'), 936, 32, 600, '#334155', 340);
  line('التاريخ', 992, 26, 400, '#94a3b8', 340);
  line('سهلها لي · sahlahaly.com', H - 84, 26, 500, '#94a3b8');
  if (t.logo || t.photo) {
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      /* a white mark on a pale band disappears, so the badge behind it follows
         the logo's own brightness instead of the paper */
      var lum = 255;
      try {
        var oc = document.createElement('canvas'); oc.width = 48; oc.height = 48;
        var ox = oc.getContext('2d'); ox.drawImage(img, 0, 0, 48, 48);
        var px = ox.getImageData(0, 0, 48, 48).data, sum = 0, n = 0;
        for (var i = 0; i < px.length; i += 4) {
          if (px[i + 3] > 40) { sum += px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114; n += 1; }
        }
        if (n) lum = sum / n;
      } catch (e) {}
      var lightLogo = lum > 190;
      var bw = 380, bh = 104, bx = W / 2 - bw / 2, by = 70;
      x.save();
      x.fillStyle = lightLogo ? '#0f766e' : '#ffffff';
      if (x.roundRect) { x.beginPath(); x.roundRect(bx, by, bw, bh, 26); x.fill(); }
      else { x.fillRect(bx, by, bw, bh); }
      if (!lightLogo) { x.strokeStyle = 'rgba(15,118,110,.28)'; x.lineWidth = 2; x.stroke(); }
      x.restore();
      var k = Math.min(62 / (img.naturalHeight || 1), 280 / (img.naturalWidth || 1));
      var w = (img.naturalWidth || 1) * k, h = (img.naturalHeight || 1) * k;
      x.drawImage(img, W / 2 - w / 2, by + (bh - h) / 2, w, h);
    };
    img.src = t.logo || t.photo;
  }
}

function tAnns(t) {
  var groups = myGroups(t.id);
  var anns = myAnns(t.id);
  var studs = myStudents(t.id);
  var stages = groups.map(function (g) { return g.id; });
  var cur = stages.indexOf(ui.annStage) > -1 ? ui.annStage : (stages[0] || '');

  var asf = ui.statFilter || '';
  var stats = '<div class="stats s4">' +
    statFilter(anns.length, 'إعلان اتنشر', 'anns', asf) +
    statFilter(stages.length, 'مراحل ليها شات', 'stages', asf) +
    statCell(studs.length, 'طلبة عندك', '#/teacher/students') +
    statCell(anns.length ? when(anns[0].at).split('،')[0] : '—', 'آخر إعلان', '#/teacher/announcements') +
  '</div>';

  if (!stages.length) {
    return stats + '<section class="t-card">' + emptyBox('مفيش مراحل لسه', 'المراحل بتتظبط من الإعدادات، ولكل مرحلة شات وإعلانات في نفس المكان.') + '</section>';
  }

  var rail = '<section class="t-card"><div class="card-head"><h3>شات المراحل</h3>' +
    '<button type="button" class="btn btn-solid btn-sm" data-act="new-ann">إعلان جديد</button></div>' +
    '<p class="muted-line">لكل مرحلة شات واحد. إعلانك بيتنشر في أول الشات، والطلبة بيردوا تحته في نفس المكان — مفيش شاشتين بيعملوا نفس الحاجة.</p>' +
    '<div class="ann-rail">' + stages.map(function (nm) {
      var items = stageThreadItems(nm, t.id);
      var lastI = items.length ? items[items.length - 1] : null;
      var replies = items.filter(function (x) { return x.kind === 'msg'; }).length;
      return '<a class="ann-rail-i' + (nm === cur ? ' on' : '') + '" href="#/chat/grp:' + encodeURIComponent(nm) + '">' +
        '<b>' + esc(nm) + '</b>' +
        '<span>' + (lastI ? esc((lastI.kind === 'ann' ? lastI.a.title : lastI.m.body) || '').slice(0, 46) : 'مفيش كلام لسه') + '</span>' +
        '<i>' + groupStudents(nm).length + ' طالب · ' + replies + ' رد</i>' +
      '</a>';
    }).join('') + '</div></section>';

  var compose = '';
  if (ui.compose === 'ann') {
    compose = '<section class="t-card"><h3>إعلان جديد في شات ' + esc(cur) + '</h3>' +
      '<form data-form="ann" novalidate>' +
        '<input type="hidden" name="groupId" value="' + esc(cur) + '" />' +
        field({ name: 'title', label: 'العنوان', required: true, placeholder: 'امتحان الحركة الدائرية بكرة' }) +
        field({ name: 'body', label: 'نص الإعلان (أو سيبه فاضي وارفع صورة)', textarea: true, placeholder: 'اكتب اللي عايز توصلهم بسرعة.' }) +
        photoPicker('ann_img', '', 'صورة الإعلان (اختياري)') +
        '<p class="fhint">هيتنشر في شات ' + esc(cur) + ' (' + groupStudents(cur).length + ' طالب) ويفضل فوق، والطلبة يردوا تحته.</p>' +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">انشر</button>' +
        '<button type="button" class="btn btn-glass" data-act="cancel">إلغاء</button></div>' +
      '</form></section>';
  }

  var items = stageThreadItems(cur, t.id);
  var thread = '<section class="t-card page-fill"><div class="card-head"><h3>شات ' + esc(cur) + '</h3>' +
    '<span class="pill">' + groupStudents(cur).length + ' طالب</span></div>' +
    '<div class="chat-thread st-thread" id="ann-thread">' +
      (items.length ? items.map(function (x) { return threadItemHtml(x, 'teacher', cur); }).join('')
        : '<div class="empty" style="margin:auto 0"><b>لسه مفيش كلام في المرحلة دي</b>انشر أول إعلان، أو ابعت رسالة للطلبة.</div>') +
    '</div>' +
    '<form data-form="send-msg" data-thread="grp:' + esc(cur) + '" class="chat-input">' +
      '<div class="field-block"><label for="msg">رسالة للمرحلة</label><textarea id="msg" name="msg" placeholder="اكتب رسالتك للمرحلة…" rows="1" required></textarea></div>' +
      '<button class="btn btn-solid btn-sm" type="submit">ابعت</button>' +
    '</form></section>';

  var oldRows = anns.slice(0, 8).map(function (a) {
    return '<div class="row-item"><div class="grow"><h4>' + esc(a.title) + '</h4><p>' + esc(a.body) + '</p>' +
      '<div class="meta"><span class="pill ghost">' + (a.groupId ? esc(a.groupId) : 'كل الطلبة') + '</span><span>' + when(a.at) + '</span></div></div>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="del-ann" data-id="' + esc(a.id) + '">مسح</button></div>';
  }).join('');
  var old = anns.length ? '<section class="t-card"><h3>كل الإعلانات</h3>' + oldRows + '</section>' : '';

  /* each card shows the thing it counts */
  if (asf === 'anns') {
    return stats + '<section class="t-card page-fill"><div class="card-head"><h3>كل الإعلانات</h3><span class="pill">' + anns.length + '</span></div>' +
      (anns.length ? oldRows : '<div class="fill-empty">' + emptyBox('مفيش إعلانات لسه', 'أول إعلان تنشره هيظهر هنا، وفي شات مرحلته كمان.') +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="btn btn-solid btn-sm" data-act="new-ann">إعلان جديد</button></div></div>') +
    '</section>';
  }
  if (asf === 'stages') {
    return stats + rail;
  }

  return stats + rail + compose + thread + old;
}

/* everything that happened in one stage's thread, oldest first: the
   announcements of that stage (and the ones sent to everybody) plus the
   replies that came back on the same thread */
function stageThreadItems(stage, tid) {
  var items = [];
  myAnns(tid).forEach(function (a) {
    if (!a.groupId || a.groupId === stage) items.push({ kind: 'ann', a: a, at: a.at });
  });
  db.messages.forEach(function (m) {
    if (m.threadId === 'grp:' + stage) items.push({ kind: 'msg', m: m, at: m.at });
  });
  return items.sort(function (x, y) { return byDate(x.at, y.at); });
}
function threadItemHtml(x, viewerRole, stage) {
  if (x.kind === 'ann') {
    var a = x.a;
    var tt = getTeacher(a.teacherId) || {};
    var n = a.groupId ? groupStudents(a.groupId).length : myStudents(a.teacherId).length;
    return '<div class="ann-block"><div class="ap-head">' +
        avaImg(tt.photo, tt.name) +
        '<div class="grow"><b>إعلان</b><span>' + esc(when(a.at)) + '</span></div>' +
        (viewerRole === 'teacher' ? '<button type="button" class="btn btn-glass btn-sm" data-act="del-ann" data-id="' + esc(a.id) + '">مسح</button>' : '') +
      '</div>' +
      '<h4>' + esc(a.title) + '</h4>' + (a.body ? '<p>' + esc(a.body) + '</p>' : '') +
      (a.photo ? '<img class="ann-img" src="' + esc(a.photo) + '" alt="" />' : '') +
      '<div class="ap-foot"><span class="pill ghost">' + (a.groupId ? esc(a.groupId) : 'كل الطلبة') + '</span>' +
      (viewerRole === 'teacher' ? '<span class="pill ok">وصل ' + n + ' طالب</span>' : '') + '</div></div>';
  }
  var m = x.m;
  var mine = (m.fromRole === viewerRole);
  var who = m.fromRole === 'teacher' ? 'المدرس' : (getStudent(m.fromId) ? getStudent(m.fromId).name : 'طالب');
  return '<div class="bubble' + (mine ? ' me' : '') + '">' + esc(m.body) +
    '<span class="t">' + (mine ? '' : esc(who) + ' · ') + when(m.at) + '</span></div>';
}

function tChat(t) {
  var stages = myGroups(t.id);
  var studs = myStudents(t.id);
  var html = '<section class="t-card"><div class="card-head"><h3>شات المراحل</h3>' +
    '<a class="btn btn-solid btn-sm" href="#/teacher/announcements">افتح الإعلانات والشات</a></div>' +
    '<p class="muted-line">كلام المرحلة بقى في مكان واحد: الإعلانات والشات مع بعض. من هنا تختار مرحلة وتلاقي إعلاناتها وردود طلبتها في نفس الشات.</p>' +
    '<div class="ann-rail" style="margin-top:12px">' + (stages.length ? stages.map(function (g) {
      var items = stageThreadItems(g.id, t.id);
      var lastI = items.length ? items[items.length - 1] : null;
      return '<a class="ann-rail-i" href="#/chat/grp:' + encodeURIComponent(g.id) + '"><b>' + esc(g.name) + '</b>' +
        '<span>' + (lastI ? esc((lastI.kind === 'ann' ? lastI.a.title : lastI.m.body) || '').slice(0, 46) : 'مفيش كلام لسه') + '</span>' +
        '<i>' + groupStudents(g.id).length + ' طالب</i></a>';
    }).join('') : '<p class="muted-line">مفيش مراحل لسه.</p>') + '</div></section>';

  html += '<section class="t-card"><h3>شات مع الطلبة</h3>';
  if (!studs.length) html += emptyBox('مفيش طلبة', '');
  studs.forEach(function (s) {
    var tid = 'dm:' + t.id + ':' + s.id;
    var last = lastMsg(tid);
    html += '<div class="row-item">' + avaImg(s.photo, s.name) + '' +
      '<div class="grow"><h4>' + esc(s.name) + '</h4><p>' + (last ? esc(last.body).slice(0, 60) : 'ابعت أول رسالة') + '</p></div>' +
      '<a class="btn btn-glass btn-sm" href="#/chat/' + esc(tid) + '">افتح</a></div>';
  });
  html += '</section>';
  return html;
}

function lastMsg(threadId) {
  var list = db.messages.filter(function (m) { return m.threadId === threadId; });
  return list.length ? list[list.length - 1] : null;
}

/* ---------- settings ---------- */

function tPlans(t) {
  var p = planOf(t), used = planUsed(t), days = planDaysLeft(t);
  var html = '<div class="card-head"><h3>خطتك</h3><span class="pill ' + (p.active ? 'ok' : 'warn') + '">' + (p.active ? 'مفعّلة' : 'لسه مش مفعّلة') + '</span></div>' +
    '<p class="muted-line">لحد ' + p.cap + ' طالب · معاك ' + used + ' طالب' +
      (days !== null ? ' · ' + (days >= 0 ? 'باقي ' + days + ' يوم' : 'خلصت من ' + Math.abs(days) + ' يوم') : '') + '</p>';
  if (days !== null && days < 0 && days >= -7) {
    html += '<p class="warn-line">خطتك خلصت. عندك ' + (7 + days) + ' يوم سماح تقدر تنشر فيهم، وبعدها النشر الجديد بيقف لوحده، والطلبة اللي معاك بيفضلوا شغالين زي ما هم.</p>';
  }
  if (planPublishBlocked(t)) {
    html += '<p class="warn-line">النشر الجديد واقف لحد ما تجدد. حصصك وطلبتك ودرجاتك كلها موجودة.</p>';
  }
  if (!p.active) {
    html += '<p class="warn-line"><b>حسابك مستني التفعيل من الإدارة.</b> كل اللي بتجهّزه بيتحفظ، وأول ما الباقة تتفعّل صفحتك وطلبتك يشتغلوا للطلبة. لو محتاج تفعيل بسرعة كلمنا على واتساب.</p>';
  }
  html += '<div class="plan-rail">' + PLANS.map(function (x) {
    var cur = x.key === p.key;
    return '<div class="plan-card' + (cur ? ' on' : '') + '">' +
      '<b>' + x.cap + ' طالب</b>' + (x.sub ? '<span class="plan-sub">' + x.sub + '</span>' : '') +
      '<div class="plan-price"><b>' + x.monthly + '</b><span>ج.م / شهر</span></div>' +
      '<div class="plan-year">أو ' + x.yearly + ' ج.م في السنة (عشر شهور)</div>' +
      (cur ? '<span class="pill ok">خطتك</span>'
           : '<button type="button" class="btn btn-glass btn-sm" data-act="plan-pick" data-id="' + x.key + '">اختار الخطة دي</button>') +
    '</div>';
  }).join('') + '</div>' +
  '<p class="fhint">كل المميزات مفتوحة في كل الخطط. الفرق الوحيد بينهم عدد الطلاب.</p>';

  if (ui.planPick) {
    var want = null; PLANS.forEach(function (x) { if (x.key === ui.planPick) want = x; });
    if (want) {
      html += '<form data-form="plan-req" novalidate style="margin-top:14px">' +
        '<input type="hidden" name="planKey" value="' + esc(want.key) + '" />' +
        '<div class="field-block"><label>الخطة</label><p class="muted-line" style="margin:6px 0 0">' + want.cap + ' طالب · ' + want.monthly + ' ج.م في الشهر أو ' + want.yearly + ' ج.م في السنة</p></div>' +
        selectField({ name: 'period', label: 'الدفع', value: 'monthly', empty: '', options: [
          { value: 'monthly', label: 'شهري — ' + want.monthly + ' ج.م' }, { value: 'yearly', label: 'سنوي — ' + want.yearly + ' ج.م (عشر شهور)' }
        ] }) +
        fileSlot('plan-shot', 'صورة التحويل', 'سكرين شوت التحويل', '') +
        field({ name: 'planNote', label: 'ملاحظة (اختياري)', placeholder: 'اسم المحوّل أو رقم العملية' }) +
        '<p class="fhint">حوّل على وسيلة الدفع اللي صاحب النظام بعتهالك على واتساب، وارفع صورة التحويل هنا. الترقية بتتفعّل يدوي بعد ما التحويل يتشاف، وبتوصلك رسالة لما تتفعّل.</p>' +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">ابعت طلب الترقية</button>' +
        '<button type="button" class="btn btn-glass" data-act="plan-cancel">إلغاء</button></div>' +
      '</form>';
    }
  }

  var mine = (db.planReqs || []).filter(function (r) { return r.teacherId === t.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  if (mine.length) {
    html += '<div style="margin-top:14px">' + mine.slice(0, 5).map(function (r) {
      var pl = null; PLANS.forEach(function (x) { if (x.key === r.planKey) pl = x; });
      return '<div class="att-row"><div class="grow"><b>' + (pl ? pl.cap + ' طالب' : r.planKey) + ' · ' + (r.period === 'yearly' ? 'سنوي' : 'شهري') + '</b>' +
        '<p>' + esc(when(r.at)) + ' · ' + esc(String(r.amount || 0)) + ' ج.م</p></div>' +
        '<span class="pill ' + (r.status === 'active' ? 'ok' : r.status === 'declined' ? 'bad' : 'warn') + '">' +
        (r.status === 'active' ? 'اتفعّلت' : r.status === 'declined' ? 'مرفوضة' : 'مستنية التفعيل') + '</span></div>';
    }).join('') + '</div>';
  }
  return html;
}

var HDAYS = [['sat','السبت'],['sun','الأحد'],['mon','الاثنين'],['tue','الثلاثاء'],['wed','الأربعاء'],['thu','الخميس'],['fri','الجمعة']];

function hoursGridHtml(grid) {
  var map = {};
  (grid || []).forEach(function (x) { if (x && x.day) map[x.day] = x; });
  return '<div class="tj-hours" id="hg">' + HDAYS.map(function (dd) {
    var r = map[dd[0]] || {};
    return '<div class="tj-hrow' + (r.on ? ' on' : '') + '" data-day="' + dd[0] + '">' +
      '<label class="tj-hhead"><input type="checkbox" class="tj-hon"' + (r.on ? ' checked' : '') +
        ' onchange="this.closest(\'.tj-hrow\').classList.toggle(\'on\',this.checked)" /> <b>' + dd[1] + '</b></label>' +
      '<div class="tj-htimes">' +
        '<div class="field-block"><label>من</label><input type="time" class="tj-hfrom" value="' + esc(r.from || '16:00') + '" /></div>' +
        '<div class="field-block"><label>لـ</label><input type="time" class="tj-hto" value="' + esc(r.to || '22:00') + '" /></div>' +
        '<div class="field-block"><label>بريك من</label><input type="time" class="tj-hbfrom" value="' + esc(r.breakFrom || '') + '" /></div>' +
        '<div class="field-block"><label>بريك لـ</label><input type="time" class="tj-hbto" value="' + esc(r.breakTo || '') + '" /></div>' +
      '</div></div>';
  }).join('') + '</div>';
}

function readHoursGrid() {
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('#hg .tj-hrow'), function (row) {
    var on = row.querySelector('.tj-hon').checked;
    out.push({ day: row.getAttribute('data-day'), on: on,
      from: on ? row.querySelector('.tj-hfrom').value : '',
      to: on ? row.querySelector('.tj-hto').value : '',
      breakFrom: on ? row.querySelector('.tj-hbfrom').value : '',
      breakTo: on ? row.querySelector('.tj-hbto').value : '' });
  });
  return out;
}

/* his FAQ: what he wrote, or the three answers every page starts with until he edits */
var FAQ_DEFAULT = [["إزاي أشترك مع المدرس؟", "اختار مرحلتك من الفورم اللي تحت، اكتب اسمك ورقمك، حوّل على طريقة الدفع اللي المدرس حاططها، وارفع صورة التحويل. الطلب بيوصل للمدرس وهو بيقبله."], ["إزاي أدفع؟", "الطرق اللي المدرس بيقبلها مكتوبة في صفحته (انستاباي أو محفظة أو فوري أو تحويل بنكي). بتحوّل وتصوّر إيصال التحويل وترفعه مع الطلب."], ["بعد ما أتشترك، أشوف إيه؟", "بتدخل بحسابك برقم موبايلك، وتلاقي حصص مرحلتك، الملازم، الامتحانات والواجبات، درجاتك، وحضورك. كل ده في مكان واحد."]].map(function (x, i) { return { id: 'faq-d' + i, q: x[0], a: x[1] }; });
function faqOf(t) {
  if (t && Array.isArray(t.faq)) return t.faq.filter(function (f) { return f && f.q; });
  return FAQ_DEFAULT.slice();
}
function faqCard(t) {
  var rows = faqOf(t);
  var edit = ui.editFaq && ui.editFaq !== 'new' ? rows.filter(function (f) { return f.id === ui.editFaq; })[0] : null;
  var form = ui.editFaq ? '<form data-form="faq-save" novalidate style="margin-top:14px">' +
      field({ name: 'fq_q', label: 'السؤال', value: edit ? edit.q : '', required: true }) +
      field({ name: 'fq_a', label: 'الإجابة', textarea: true, value: edit ? edit.a : '', required: true }) +
      '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">احفظ</button>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="faq-cancel">إلغاء</button></div></form>' : '';
  return '<section class="t-card"><div class="card-head"><h3>الأسئلة الشائعة في صفحتك</h3>' +
    '<button type="button" class="btn btn-glass btn-sm" data-act="faq-new">سؤال جديد</button></div>' +
    '<p class="muted-line">دي الأسئلة اللي الزوار بيشوفوها في صفحتك العامة. عدّل أو امسح أو ضيف.</p>' +
    (rows.length ? rows.map(function (f) {
      return '<div class="att-row"><div class="grow"><b>' + esc(f.q) + '</b><p>' + esc(f.a) + '</p></div>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="faq-edit" data-id="' + esc(f.id) + '">عدّل</button>' +
        '<button type="button" class="btn btn-glass btn-sm" data-act="faq-del" data-id="' + esc(f.id) + '">امسح</button></div>';
    }).join('') : '<p class="muted-line">مفيش أسئلة. الصفحة مش هتعرض الجزء ده.</p>') + form + '</section>';
}
/* his social links: filled in here, shown in the footer of his page */
var SOCIAL_KEYS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube']];
function cleanSocialUrl(v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  try { var u = new URL(v); if (!/^https?:$/.test(u.protocol) || u.hostname.indexOf('.') < 0) return null; return u.href; } catch (e) { return null; }
}
function socialCard(t) {
  var so = t.social || {};
  return '<section class="t-card"><div class="card-head"><h3>روابط السوشيال ميديا</h3></div>' +
    '<p class="muted-line">بتظهر في أسفل صفحتك العامة. سيب الخانة فاضية لو مفيش حساب.</p>' +
    '<form data-form="social-save" novalidate>' +
    '<div class="social-grid">' + SOCIAL_KEYS.map(function (k) { return field({ name: 'so_' + k[0], label: k[1], placeholder: 'https://', value: so[k[0]] || '', attrs: 'dir="ltr" spellcheck="false" autocomplete="off"' }); }).join('') + '</div>' +
    '<div class="form-actions"><button class="btn btn-solid btn-sm" type="submit">احفظ الروابط</button></div></form></section>';
}
/* ---------- his page on the site: everything editable in one place ---------- */
function siteEditorCard(t) {
  var c = t.colors || {};
  return '<section class="t-card" id="set-page"><div class="card-head"><div><h3>صفحتي على الموقع</h3>' +
      '<p class="card-sub">كل حاجة الطالب يشوفها على صفحتك: الصور، الكلام، والألوان. التغيير يظهر على طول.</p></div>' +
      (t.slug ? '<a class="btn btn-glass btn-sm" href="#/t/' + esc(t.slug) + '" target="_blank" rel="noopener">شوف صفحتك</a>' : '<span class="muted-line" style="font-size:12px">لسه مختارش لينك صفحتك — اختاره من «صفحتي» تحت</span>') + '</div>' +
    '<form data-form="site-save" novalidate style="margin-top:12px">' +
      '<div class="site-edit-grid">' +
        '<div>' + photoPicker('site_photo', t.photo || '', 'صورتك') + '</div>' +
        '<div>' + photoPicker('site_cover', t.cover || '', 'صورة الغلاف') + '</div>' +
        '<div>' + photoPicker('site_logo', t.logo || '', 'اللوجو') + '</div>' +
      '</div>' +
      '<div class="form-grid2">' +
        field({ name: 'site_name', label: 'الاسم اللي يظهر', value: t.name || '' }) +
        field({ name: 'site_subject', label: 'المادة', value: t.subject || '' }) +
        field({ name: 'site_years', label: 'سنين الخبرة', value: t.years || '', placeholder: '12 سنة' }) +
        field({ name: 'site_phone', label: 'رقم الواتساب', value: t.whatsapp || '', attrs: 'dir="ltr"' }) +
        field({ name: 'site_address', label: 'العنوان', value: t.address || '' }) +
        field({ name: 'site_map', label: 'لينك الموقع على الخريطة', value: t.mapUrl || '', attrs: 'dir="ltr"' }) +
      '</div>' +
      '<div class="field-block" style="margin-top:10px"><label>نبذة عنك</label>' +
        '<textarea name="site_bio" rows="3" placeholder="مدرس فيزياء بخبرة ١٢ سنة، بشرح بأسلوب مبسط">' + esc(t.bio || '') + '</textarea></div>' +
      '<div class="form-grid2" style="margin-top:10px">' +
        '<div class="field-block"><label>اللون الأساسي</label>' +
          '<input type="color" name="site_primary" value="' + esc(c.primary || '#2563eb') + '" /></div>' +
        '<div class="field-block"><label>اللون التاني</label>' +
          '<input type="color" name="site_accent" value="' + esc(c.accent || '#0f766e') + '" /></div>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ صفحتي</button></div>' +
      '<p class="fhint">الصور بتتصغّر تلقائي، والألوان بتغيّر شكل صفحتك عند الطلبة.</p>' +
    '</form></section>';
}

/* the teacher's own collection methods and billing shape, in one card */
function collectCard(t) {
  var payNow = t.pay || {};
  var shape = payNow.model || 'monthly';
  return '<section class="t-card" id="set-collect"><div class="card-head"><div><h3>طرق التحصيل بتاعتك</h3>' +
      '<p class="card-sub">الطالب بيحوّل على واحدة منها، ويرفع صورة التحويل، وإنت تأكدها.</p></div></div>' +
    '<form data-form="collect" novalidate>' +
      '<div class="field-block" style="margin-top:12px"><label>تحويل بنكي</label>' +
        '<div class="form-grid2">' +
          '<input type="text" name="bkBank" placeholder="اسم البنك" value="' + esc(((t.collect || {}).bank || {}).bank_name || '') + '" />' +
          '<input type="text" name="bkName" placeholder="اسم صاحب الحساب" value="' + esc(((t.collect || {}).bank || {}).holder || '') + '" />' +
        '</div>' +
        '<input type="text" name="bkAcc" placeholder="رقم الحساب أو IBAN" style="margin-top:8px;width:100%" value="' + esc(((t.collect || {}).bank || {}).v || '') + '" />' +
      '</div>' +
      '<div class="field-block"><label>إنستاباي</label>' +
        '<div class="form-grid2">' +
          '<input type="text" name="ipV" placeholder="رقم أو يوزر أو لينك" value="' + esc(((t.collect || {}).instapay || {}).v || '') + '" />' +
          '<input type="text" name="ipH" placeholder="اسم صاحب الحساب" value="' + esc(((t.collect || {}).instapay || {}).holder || '') + '" />' +
        '</div></div>' +
      '<div class="field-block"><label>فودافون كاش / محفظة</label>' +
        '<div class="form-grid2">' +
          '<input type="text" name="wV" placeholder="رقم المحفظة" value="' + esc(((t.collect || {}).wallet || {}).v || '') + '" />' +
          '<input type="text" name="wH" placeholder="الاسم على المحفظة" value="' + esc(((t.collect || {}).wallet || {}).holder || '') + '" />' +
        '</div></div>' +
      '<div class="field-block"><label>فوري</label>' +
        '<div class="form-grid2">' +
          '<input type="text" name="fC" placeholder="كود فوري" value="' + esc(((t.collect || {}).fawry || {}).code || '') + '" />' +
          '<input type="text" name="fH" placeholder="الاسم" value="' + esc(((t.collect || {}).fawry || {}).holder || '') + '" />' +
        '</div></div>' +
      '<div class="field-block" style="margin-top:4px"><label>صورة التحويل وقت التسجيل</label>' +
        '<label class="check-row"><span>اطلب من الطالب صورة التحويل واسم اللي حوّل منه وهو بيسجل</span>' +
          '<span class="sw"><input type="checkbox" name="proofReq"' + ((((t.collect || {}).proof) ? ' checked' : '')) + ' /><i></i></span></label>' +
        '<p class="fhint">لو مقفول، الطالب بيسجل عادي وإنت بتسجّل الدفع في ملفه زي ما إنت متعوّد.</p>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ طرق التحصيل</button></div>' +
    '</form>' +
    '<form data-form="pay-model" novalidate style="margin-top:16px">' +
      '<div class="qtype-grid">' +
        [['perLesson', 'بالحصة', 'سعر كل حصة لوحدها'], ['term', 'بالترم', 'مبلغ واحد وميعاد الترم'], ['monthly', 'شهري', 'مبلغ ثابت كل شهر']].map(function (x) {
          return '<label class="qtype-card' + (shape === x[0] ? ' on' : '') + '"><input type="radio" name="model" value="' + x[0] + '"' + (shape === x[0] ? ' checked' : '') + ' /><b>' + x[1] + '</b><span>' + x[2] + '</span></label>';
        }).join('') +
      '</div>' +
      '<div class="form-grid2" style="margin-top:12px">' +
        field({ name: 'perLesson', label: 'سعر الحصة (ج.م)', type: 'number', value: payNow.perLesson || '' }) +
        field({ name: 'monthly', label: 'الاشتراك الشهري (ج.م)', type: 'number', value: payNow.monthly || '' }) +
        field({ name: 'termPrice', label: 'سعر الترم (ج.م)', type: 'number', value: (payNow.term || {}).price || '' }) +
        field({ name: 'termFrom', label: 'الترم من', type: 'date', value: (payNow.term || {}).from || '' }) +
        field({ name: 'termTo', label: 'الترم لـ', type: 'date', value: (payNow.term || {}).to || '' }) +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ شكل الفاتورة</button></div>' +
    '</form></section>';
}

/* ---------- his own payment gateway ----------
   The money lands in his Kashier / Paymob account, the card is typed on their
   hosted page, and a paid lesson opens by itself. No keys = the transfer
   proof flow he already has, untouched. */
function gwProv(id) {
  if (window.SZPay && SZPay.provider) return SZPay.provider(id);
  return { id: 'kashier', ar: 'كاشير', name: 'Kashier', logo: '', where: '', ready: true, fields: [] };
}
function gwProviders() {
  return (window.SZPay && SZPay.PROVIDERS) ? SZPay.PROVIDERS : [gwProv('kashier'), gwProv('sandbox')];
}
function gwValue(g, f) {
  if (f.k === 'merchant_id') return g.merchant_id || '';
  if (f.k === 'integration_id') return g.integration_id || '';
  if (f.k === 'iframe_id') return g.iframe_id || '';
  return (g.config && g.config[f.k]) || '';
}
function gwHas(g, f) {
  if (!f.secret) return true;
  if (f.k === 'api_key') return !!g.has_api_key;
  if (f.k === 'hmac_secret') return !!g.has_hmac_secret;
  if (f.k === 'secret_key' || f.k === 'security_key' || f.k === 'server_key' || f.k === 'api_password') return !!g.has_secret_key;
  return false;
}
function gatewayCard(t) {
  var gw = ui.payGw;
  if (gw === undefined) {
    ui.payGw = null;
    if (window.SZPay && SB.tok) {
      SZPay.account('teacher', t.id, SB.tok).then(function (a) { ui.payGw = a || false; render(); });
    } else { ui.payGw = false; }
  }
  if (ui.payGw === null) {
    return '<section class="t-card"><div class="card-head"><h3>الدفع أونلاين</h3></div>' +
      '<p class="muted-line">بنجيب إعدادات بوابة الدفع…</p></section>';
  }
  var g = ui.payGw || {};
  var on = !!g.enabled;
  var connected = g.provider || '';
  var pick = ui.gwPick || (on ? connected : '');
  var list = gwProviders();

  var rows = list.map(function (p) {
    var isOn = on && connected === p.id;
    var state = isOn ? '<span class="pill ok">متصل</span>'
      : (p.ready ? '<span class="pill warn">مش متصل</span>' : '<span class="pill">قريباً</span>');
    return '<button type="button" class="gw-row' + (pick === p.id ? ' on' : '') + '" data-act="gw-pick" data-prov="' + esc(p.id) + '">' +
        (p.logo ? '<img class="gw-logo" src="' + esc(p.logo) + '" alt="" loading="lazy" />' : '<span class="gw-logo gw-logo-txt">تجربة</span>') +
        '<span class="gw-txt"><b>' + esc(p.ar || p.name) + '</b><i>' + esc(p.where || '') + '</i></span>' +
        state +
        '<span class="gw-go">' + (isOn ? 'إدارة' : (p.ready ? 'اربط' : 'مش متاح')) + '</span>' +
      '</button>';
  }).join('');

  var p = gwProv(pick || 'kashier');
  var body = '';
  if (pick && p.id !== 'sandbox' && p.fields && p.fields.length) {
    body = p.fields.map(function (f) {
      var val = gwValue(g, f);
      var saved = gwHas(g, f);
      return '<div class="field-block"><label>' + esc(f.label) + '</label>' +
        (f.secret
          ? '<input type="password" name="gw_' + f.k + '" autocomplete="off" dir="ltr" placeholder="' + (saved ? 'محفوظ ✓ — سيبه فاضي لو مش عايز تغيّره' : '••••••••') + '" />'
          : '<input type="text" name="gw_' + f.k + '" dir="' + (f.dir || 'ltr') + '" value="' + esc(val) + '" placeholder="' + esc(f.ph || '') + '" />') +
        '</div>';
    }).join('');
  } else if (pick === 'sandbox') {
    body = '<div class="note"><span>وضع التجربة بيمشي على نفس المسار الحقيقي: جلسة دفع، صفحة دفع، تأكيد، وفتح الحصة. ' +
      'مفيش أي فلوس بتتحرك ومش محتاج حساب عند أي بوابة.</span></div>';
  }

  var testBox = '';
  if (ui.gwTest) {
    if (ui.gwTest.busy) testBox = '<p class="muted-line">بنجرب المفاتيح…</p>';
    else testBox = '<div class="note" style="margin-top:10px"><span>' + esc(ui.gwTest.msg || '') + '</span></div>' +
      (ui.gwTest.url ? '<div class="form-actions"><a class="btn btn-glass btn-sm" target="_blank" rel="noopener" href="' + esc(ui.gwTest.url) + '">افتح صفحة الدفع التجريبية</a></div>' : '');
  }

  var state = on
    ? '<span class="pill ok">مفعّل · ' + esc(gwProv(connected).ar || gwProv(connected).name) + (g.mode === 'test' ? ' · تجربة' : '') + '</span>'
    : '<span class="pill warn">مقفول</span>';

  return '<section class="t-card" id="set-gw"><div class="card-head"><div><h3>الدفع أونلاين</h3>' +
      '<p class="card-sub">اربط حسابك إنت عند كاشير أو بيموب، والطالب يدفع بالكارت على صفحتهم.</p></div>' + state + '</div>' +
    '<div class="note" style="margin-bottom:14px"><span>الفلوس بتتحول على حسابك إنت، مش على حساب سهلهالي. ' +
      'بيانات الكارت بتتكتب على صفحة البوابة، ومش بتوصل لسهلهالي ولا بتتحفظ عندنا.</span></div>' +
    '<div class="gw-list">' + rows + '</div>' +
    (pick ? ('<form data-form="gateway" novalidate class="gw-form">' +
      '<input type="hidden" name="gwProvider" value="' + esc(p.id) + '" />' +
      '<div class="gw-form-head"><b>' + esc(p.ar || p.name) + '</b>' +
        (p.ready ? '' : '<span class="pill">لسه مش موصولة — محتاجة حساب عندهم ومراجعة KYC</span>') + '</div>' +
      (p.fields && p.fields.length ? '<div class="form-grid2" style="margin-top:10px">' + body + '</div>' : body) +
      (p.id !== 'sandbox' ? ('<div class="form-grid2" style="margin-top:10px">' +
        '<div class="field-block"><label>الوضع</label><select name="gwMode">' +
          '<option value="test"' + ((ui.gwMode || g.mode || 'test') === 'test' ? ' selected' : '') + '>تجربة (test)</option>' +
          '<option value="live"' + ((ui.gwMode || g.mode) === 'live' ? ' selected' : '') + '>حقيقي (live)</option>' +
        '</select></div></div>') : '') +
      '<label class="check-row" style="margin-top:12px"><span>فعّل الدفع بالكارت للطلبة</span>' +
        '<span class="sw"><input type="checkbox" name="gwEnabled"' + (on && connected === p.id ? ' checked' : '') + ' /><i></i></span></label>' +
      '<p class="fhint">لو مقفول، الطالب بيكمل بنفس الطريقة اللي متعوّد عليها: تحويل ورفع صورة، وإنت بتأكدها.</p>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit"' + (p.ready ? '' : ' disabled') + '>احفظ إعدادات البوابة</button>' +
        (p.ready ? '<button type="button" class="btn btn-glass" data-act="gw-test">اختبر الاتصال</button>' : '') +
        '<button type="button" class="btn btn-glass" data-act="gw-close">إلغاء</button></div>' +
      testBox +
    '</form>') : '') +
    (on ? '<p class="fhint" style="margin-top:10px">آخر تحديث: ' + esc(g.updated_at ? fmtShort(g.updated_at) : '—') +
      (g.verified_at ? ' · آخر اختبار ناجح: ' + esc(fmtShort(g.verified_at)) : '') + '</p>' : '') +
  '</section>';
}

function tSettings(t) {
  var tab = (location.hash.indexOf('/teacher/site') > -1) ? 'page' : (ui.setTab || 'account');
  var tabs = [['account', 'حسابي'], ['page', 'صفحتي'], ['collect', 'التحصيل'], ['pay', 'الدفع أونلاين'],
              ['reg', 'التسجيل'], ['plan', 'الاشتراك'], ['help', 'المساعدة']];
  var body = '';
  if (tab === 'account') body = tSettingsBody(t) + socialCard(t);
  else if (tab === 'page') body = siteEditorCard(t);
  else if (tab === 'collect') body = collectCard(t);
  else if (tab === 'pay') body = gatewayCard(t);
  else if (tab === 'reg') body = regFormCard(t);
  else if (tab === 'plan') body = '<section class="t-card">' + planCardVisa(t) + '</section>';
  else body = faqCard(t);
  return '<section class="pg-head set-head"><div class="pg-head-t"><h1>الإعدادات</h1>' +
      '<p>كل حاجة في مكانها: حسابك، صفحتك، تحصيلك، وتسجيل الطلبة.</p></div>' +
    '<div class="set-tabs">' + tabs.map(function (x) {
      return '<button type="button" class="set-tab' + (tab === x[0] ? ' on' : '') + '" data-act="set-tab" data-kind="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div></section>' +
    '<div class="set-stack' + (tab === 'account' ? ' acct' : '') + '">' + body + '</div>';
}

/* the subscription as a card he carries, not a table row */
function planCardVisa(t) {
  var p = planOf(t), used = planUsed(t), days = planDaysLeft(t);
  var plan = t.plan || {};
  var ends = plan.expiresAt ? parseTS(plan.expiresAt) : null;
  var starts = plan.startedAt ? parseTS(plan.startedAt) : null;
  var fmt = function (d) { return d && !isNaN(d) ? d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear() : '—'; };
  var state = !p.active ? 'مش مفعّلة' : (days !== null && days < 0 ? 'متأخرة' : 'شغّالة');
  return '<div class="card-head"><h3>اشتراكك</h3><span class="pill ' + (p.active && !(days !== null && days < 0) ? 'ok' : 'warn') + '">' + state + '</span></div>' +
    '<div class="visa-card">' +
      '<div class="visa-top"><span class="visa-chip"></span><span class="visa-brand">سهلها لي</span></div>' +
      '<div class="visa-plan">' + esc(p.cap + ' طالب') + '</div>' +
      '<div class="visa-row"><span>من</span><b dir="ltr">' + fmt(starts) + '</b><span>لـ</span><b dir="ltr">' + fmt(ends) + '</b></div>' +
      '<div class="visa-row"><span>مستخدم</span><b>' + used + ' من ' + p.cap + ' طالب</b></div>' +
      '<div class="visa-foot"><div><span class="visa-label">صاحب الحساب</span><b>' + esc(t.name || '') + '</b></div>' +
        '<div><span class="visa-label">الرقم</span><b dir="ltr">' + esc(t.phone || '—') + '</b></div></div>' +
    '</div>' +
    (days !== null ? '<p class="muted-line" style="margin-top:10px">' + (days >= 0 ? 'باقي ' + days + ' يوم على انتهاء الاشتراك.' : 'الاشتراك خلص من ' + Math.abs(days) + ' يوم.') + '</p>' : '') +
    '<div style="margin-top:14px">' + tPlans(t) + '</div>';
}

function tSettingsBody(t) {
  var groups = myGroups(t.id);
  var used = dbSize();
  var pct = Math.min(100, Math.round((used / 5e6) * 100));
  return '' +
  '<section class="t-card"><h3>الإيميل</h3>' +
    (t.email
      ? '<p class="muted-line" style="margin:0 0 8px">إيميلك الحالي: <b dir="ltr">' + esc(t.email) + '</b></p>'
      : '<p class="muted-line" style="margin:0 0 8px">مفيش إيميل مسجّل على الحساب ده. ضيف واحد من تحت وهنبعتلك تأكيد عليه.</p>') +
    (ui.emailPending
      ? '<div class="note"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16.4" r=".9" fill="currentColor"/></svg><span>بعتنالك تأكيد على ' + esc(ui.emailPending) + '. افتح الرسالة واضغط التأكيد، وبعدها بس بيتغيّر إيميلك. إيميلك الحالي شغال لحد اللحظة دي.</span></div>' +
        '<div class="form-actions"><button type="button" class="btn btn-glass btn-sm" data-act="email-pending-reset">غيّرت رأيي</button></div>'
      : '<form data-form="email-change" novalidate>' +
          field({ name: 'newEmail', label: 'الإيميل الجديد', type: 'email', attrs: 'dir="ltr" placeholder="you@mail.com"', hint: 'بنبعت تأكيد على الإيميل الجديد، والإيميل القديم بيفضل شغال لحد ما تأكد.' }) +
          '<div class="form-actions"><button class="btn btn-glass btn-sm" type="submit">تغيير الإيميل</button></div>' +
        '</form>') +
  '</section>' +
  '<section class="t-card"><h3>بياناتك</h3>' +
    '<form data-form="teacher-edit" novalidate>' +
      '<div class="media-row">' +
        mediaSlot('te-photo', t.photo || '', 'صورتك', 'photo') +
        mediaSlot('te-logo', t.logo || '', 'اللوجو', 'logo') +
        mediaSlot('te-cover', t.cover || '', 'صورة الكفر', 'cover') +
      '</div>' +
      '<p class="mr-hint">صورة واضحة، بتتصغّر تلقائي عشان النظام يفضل سريع.</p>' +
      '<div class="form-grid2" style="margin-top:12px">' +
        field({ name: 'name', label: 'الاسم', value: t.name, required: true }) +
        field({ name: 'subject', label: 'المادة', value: t.subject, required: true }) +
        field({ name: 'phone', label: 'الموبايل', value: t.phone }) +
        field({ name: 'years', label: 'سنين الخبرة', type: 'number', value: t.years || '', hint: 'بتظهر على صفحتك للطلبة.' }) +
      '</div>' +
        field({ name: 'stage', label: 'المرحلة', value: t.stage, hint: 'المراحل اللي بتدرّسها بتتظبط تحت في «المراحل».' }) +
      field({ name: 'bio', label: 'النبذة', textarea: true, value: t.bio || '' }) +
      '<div class="form-grid2">' +
        field({ name: 'stream', label: 'لينك البث الافتراضي', value: t.stream || '', hint: 'بيتكتب تلقائي في أي حصة أونلاين جديدة.' }) +
        field({ name: 'whatsapp', label: 'رقم واتساب', value: t.whatsapp || '', attrs: 'dir="ltr" inputmode="numeric"', hint: 'بيظهر في آخر صفحتك كزرار واتساب.' }) +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ</button></div>' +
    '</form>' +
  '</section>' +

  '<section class="t-card"><h3>كلّم المدرس</h3>' +
    '<p class="muted-line">لما تفعّل الخيار ده، صفحتك بتعرض زرار «كلّم المدرس» بيفتح واتساب على الرقم اللي تحت. ولما يكون مقفول، صفحتك بتعرض زرار المشاركة بس ومحدش يشوف رقمك.</p>' +
    '<label class="check-row"><span>أظهر رقمي على صفحتي عشان الطلاب يكلّموني</span><span class="sw"><input type="checkbox" data-act="phone-toggle"' + (t.showPhone ? ' checked' : '') + ' /><i></i></span></label>' +
    '<p class="fhint">الرقم اللي هيظهر: <b>' + esc(t.phone || 'مفيش رقم محفوظ') + '</b>' +
      (t.showPhone ? ' — ظاهر دلوقتي على صفحتك.' : ' — مقفول دلوقتي.') + '</p>' +
  '</section>' +

  '<section class="t-card"><h3>المراحل اللي بتدرّسها</h3>' +
    '<p class="muted-line">اكتب المراحل بنفسك، وزوّد اللي تحبه. الطالب بيختار منها وقت التسجيل.</p>' +
    '<div class="chip-wrap" style="margin-top:12px">' +
      stageList(t).map(function (st, i) {
        return '<span class="pill">' + esc(st) + ' <button type="button" class="chip-x" data-act="stage-del" data-i="' + i + '">×</button></span>';
      }).join('') +
    '</div>' +
    '<form data-form="stage-add" novalidate style="margin-top:12px">' +
      '<div class="row-inline"><input type="text" name="stage" placeholder="بكالوريا / أولى ثانوي" /><button class="btn btn-solid btn-sm" type="submit">+ ضيف مرحلة</button></div>' +
    '</form>' +
  '</section>' +

  '<section class="t-card"><h3>طريقة دفع الطلبة</h3>' +
    '<p class="muted-line">ده اللي الطالب هيشوفه في صفحته، وتقدر تغيّره في أي وقت.</p>' +
    '<form data-form="pay-model" novalidate>' +
      '<div class="kind-grid" style="margin-top:12px">' +
        ['perLesson', 'monthly', 'term'].map(function (m) {
          var on = (t.pay || {}).model === m;
          return '<label class="kind-card' + (on ? ' on' : '') + '"><input type="radio" name="model" value="' + m + '"' + (on ? ' checked' : '') + ' />' +
            '<b>' + (m === 'perLesson' ? 'بالحصة' : m === 'monthly' ? 'بالشهر' : 'بالترم') + '</b>' +
            '<span>' + (m === 'perLesson' ? 'سعر كل حصة' : m === 'monthly' ? 'مبلغ شهري' : 'ميعاد ومبلغ الترم') + '</span></label>';
        }).join('') +
      '</div>' +
      '<div data-when="perLesson"' + ((t.pay || {}).model === 'perLesson' ? '' : ' hidden') + '>' +
        field({ name: 'perLesson', label: 'سعر الحصة (ج.م)', type: 'number', value: (t.pay || {}).perLesson || '', placeholder: 'مثال: 150' }) +
      '</div>' +
      '<div data-when="monthly"' + ((t.pay || {}).model === 'monthly' ? '' : ' hidden') + '>' +
        field({ name: 'monthly', label: 'الاشتراك الشهري (ج.م)', type: 'number', value: (t.pay || {}).monthly || '', placeholder: 'مثال: 1200' }) +
      '</div>' +
      '<div data-when="term"' + ((t.pay || {}).model === 'term' ? '' : ' hidden') + '>' +
        '<div class="form-grid2">' +
          field({ name: 'termFrom', label: 'الترم من', type: 'date', value: ((t.pay || {}).term || {}).from || '' }) +
          field({ name: 'termTo', label: 'الترم لـ', type: 'date', value: ((t.pay || {}).term || {}).to || '' }) +
          field({ name: 'termPrice', label: 'سعر الترم (ج.م)', type: 'number', value: ((t.pay || {}).term || {}).price || '', placeholder: 'مثال: 4000' }) +
        '</div>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ طريقة الدفع</button></div>' +
    '</form>' +
  '</section>' +

  '<section class="t-card"><h3>الباقة</h3>' +
    '<p style="font-size:.86rem;color:var(--muted);margin:0 0 10px">الباقة الحالية: <b style="color:#fff">' + esc(packName(t.package)) + '</b>. الأسعار بتتفق عليها مع سهلها لي على واتساب.</p>' +
    '<div class="pick-grid">' + PACKS.map(function (p) {
      return '<label class="pick-card"><input type="radio" name="pkg" value="' + p.id + '"' + (t.package === p.id ? ' checked' : '') + ' data-act="set-pack" /><b>' + esc(p.name) + '</b><ul>' + p.items.slice(0, 2).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></label>';
    }).join('') + '</div>' +
    '<div class="form-actions"><a class="btn btn-glass btn-sm" href="https://wa.me/201289301046" target="_blank" rel="noopener noreferrer">كلم سهلها لي على واتساب</a></div>' +
  '</section>' +

  '<section class="t-card"><h3>الإشعارات</h3>' +
    '<p style="font-size:.86rem;color:var(--muted);margin:0 0 10px">' + (t.notify ? 'الإشعارات مفعّلة على الجهاز ده.' : 'الإشعارات مقفولة. فعّلها عشان يوصلك تذكير بالحصة والامتحان.') + '</p>' +
    '<div class="form-actions">' +
      '<button type="button" class="btn ' + (t.notify ? 'btn-glass' : 'btn-solid') + ' btn-sm" data-act="notify">' + (t.notify ? 'اقفل الإشعارات' : 'فعّل الإشعارات') + '</button>' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="test-notify">ابعت تجربة</button>' +
    '</div>' +
    noteBox('الإشعار بيشتغل والتطبيق مفتوح أو في الخلفية شوية. الإشعارات والتطبيق مقفول محتاجة سيرفر — المرحلة الجاية.', true) +
  '</section>' +

  '<section class="t-card"><h3>البيانات على الجهاز</h3>' +
    '<p style="font-size:.84rem;color:var(--muted);margin:0">مستخدم ' + fmtSize(used) + ' من حوالي 5 ميجا في المتصفح.</p>' +
    '<div class="storage-bar"><i style="width:' + pct + '%"></i></div>' +
    '<div class="form-actions">' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="export">نزّل نسخة من بياناتك</button>' +
      '<label class="btn btn-glass btn-sm" for="import-file">استورد نسخة</label>' +
      '<input type="file" id="import-file" accept="application/json" data-import="1" style="display:none" />' +
    '</div>' +
    noteBox('النسخة الاحتياطية ملف JSON فيه كل حاجة: المدرس والطلبة والحصص والامتحانات. احتفظ بيه لو مسحت بيانات المتصفح.', true) +
  '</section>' +

  '<section class="t-card"><h3>حاجات خطيرة</h3>' +
    '<div class="form-actions">' +
      '<button type="button" class="btn btn-glass btn-sm" data-act="wipe">امسح كل حاجة على الجهاز</button>' +
    '</div>' +
    '<p style="font-size:.78rem;color:var(--muted);margin:10px 0 0">مسح البيانات مش بيرجع. نزّل نسخة الأول لو محتاجها.</p>' +
  '</section>';
}

/* ---------- student shell ---------- */

var S_TABS = [
  ['home', 'نظرة عامة', 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5'],
  ['lessons', 'دروسي', 'M4 5h16v11H4zM8 20h8'],
  ['handouts', 'الملازم', 'M6 3h9l3 3v15H6zM9 9h6M9 13h6'],
  ['work', 'الامتحانات', 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2'],
  ['grades', 'درجاتي', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
  ['attendance', 'الحضور', 'M9 12l2 2 4-4M4 5h16v16H4z'],
  ['homework', 'الواجبات', 'M7 3h10v18H7zM10 9h4M10 13h4M10 17h2'],
  ['pay', 'الدفع', 'M3 7h18v10H3zM3 11h18'],
  ['profile', 'بياناتي', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.6-4 4.4-6 8-6s6.4 2 8 6']
];

/* the teacher's approval has to reach an open app without a reload */
function startStuPoll() {
  if (ui.stuPoll) { clearInterval(ui.stuPoll); ui.stuPoll = null; }
  if (!sess || sess.role !== 'student' || !SB.tok) return;
  ui.stuPoll = setInterval(function () {
    if (document.hidden) return;
    var before = (db.subs || []).filter(function (x) { return x.studentId === sess.id && x.releasedAt; }).length;
    sbHydrateStudent().then(function (st) {
      if (!st) return;
      saveLocalOnly();
      var after = (db.subs || []).filter(function (x) { return x.studentId === sess.id && x.releasedAt; }).length;
      if (after > before) toast('وصلتلك درجة جديدة من المدرس');
      if (after !== before) render();
    }).catch(function () {});
  }, 40000);
}

function drawStudentShell(tab) {
  var s = getStudent(sess.id);
  var t = getTeacher(s.teacherId);
  document.body.classList.add('s-shell');
  ['home','lessons','handouts','work','homework','attendance','grades','pay','profile','more'].forEach(function (k) { document.body.classList.remove('s-tab-' + k); });
  document.body.classList.add('s-tab-' + (tab || 'home'));
  setTop(
    '<a class="brand" href="#/student/home" aria-label="سهلها لي"><img class="brand-mark" src="../assets/logo-256.png" alt="" /></a>' +
    '<div class="who">' + (s.photo && !isLogoPic(s.photo) ? '<img src="' + esc(s.photo) + '" alt="" />' : avatarInitials(s.name)) + '<div class="txt"><b>' + esc(s.name) + '</b><span>طالب' + (t ? ' · ' + esc(t.subject) : '') + '</span></div></div>' +
    '<div class="spacer"></div><span class="tb-cluster">' +
    (function () {
      var un = notifUnread(s);
      return '<button type="button" class="btn btn-glass btn-sm ntf-btn" data-act="s-notifs" aria-label="الإشعارات">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px"><path d="M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0"/></svg>' +
        (un ? '<i class="ntf-dot">' + (un > 9 ? '9+' : un) + '</i>' : '') + '</button>';
    })() +
    themeBtn() +
    accountChip(s) + '</span>'
  );
  /* five destinations on the bar, the rest behind «المزيد»: eight buttons on a
     phone is what made it feel crowded */
  /* his own navigation: each tab is one section, nothing repeats across tabs */
  var S_PRIMARY = ['home', 'lessons', 'grades', 'work', 'attendance', 'homework'];
  var prim = S_PRIMARY.map(function (k) { return S_TABS.filter(function (x) { return x[0] === k; })[0]; }).filter(Boolean);
  var rest = S_TABS.filter(function (x) { return S_PRIMARY.indexOf(x[0]) < 0; });
  ui.sRest = rest;
  var tabs = prim.map(function (x) { return { label: x[1], icon: x[2], href: '#/student/' + x[0], on: x[0] === tab }; });
  /* five destinations plus «المزيد», which opens the rest in a sheet */
  tabs.push({ label: 'المزيد', icon: 'M5 12h.01M12 12h.01M19 12h.01', href: '#/student/more', on: false });
  setTabs(tabs);
  /* the header is fixed and grows on a phone, so the page is pushed down by its real height */
  var topEl = document.querySelector('.app-top');
  var mainEl = document.getElementById('app');
  if (topEl && mainEl) mainEl.style.paddingTop = (topEl.getBoundingClientRect().height + 14) + 'px';
  var mt = document.querySelector('#app-tabs .tab:last-child');
  if (mt) { mt.removeAttribute('data-go'); mt.setAttribute('data-act', 's-more'); }
  startStuPoll();
}

function viewStudent(tab) {
  var s = getStudent(sess.id);
  if (!s) return emptyBox('مفيش حساب', '');
  var html = '';
  var sHead = {
    home: ['أهلاً ' + String((s.name || '').split(' ')[0] || ''), 'ده ملخص حصصك وشغلك على النظام.'],
    lessons: ['حصصي', 'الحصص المباشرة والمسجلة الخاصة بمرحلتك.'],
    handouts: ['الملازم', 'ملازم وملفات المدرس — تفتحها هنا على طول أو تنزّلها.'],
    work: ['الامتحانات', 'الامتحانات المتاحة وسجل اللي خلصته.'],
    homework: ['الواجبات', 'الواجبات المطلوبة ومواعيد التسليم.'],
    attendance: ['حضوري', 'سجل حضورك في كل حصة.'],
    grades: ['درجاتي', 'نتايجك في الامتحانات والواجبات.'],
    pay: ['الدفع', 'الاشتراك وطلبات التحويل.'],
    profile: ['بياناتي', 'بياناتك على النظام.'],
    more: ['المزيد', 'باقي أقسام حسابك.']
  }[tab];
  if (sHead) html += '<header class="s-page-head"><div><h1>' + esc(sHead[0]) + '</h1><p>' + esc(sHead[1]) + '</p></div></header>';
  if (ui.flash) { html += '<div class="note"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg><span>' + ui.flash + '</span></div>'; ui.flash = ''; }
  switch (tab) {
    case 'lessons': html += sLessons(s); break;
    case 'handouts': html += sHandouts(s); break;
    case 'work': html += sWork(s); break;
    case 'homework': html += sHomework(s); break;
    case 'attendance': html += sAttendancePage(s); break;
    case 'grades': html += sGrades(s); break;
    case 'pay': html += sPay(s); break;

    case 'profile': html += sProfile(s); break;
    case 'more': {
      /* the rail's last item used to fall through to the home view, so tapping it
         looked like nothing happened: it now opens the destinations it hides */
      var extra = S_TABS.filter(function (x) { return ['home', 'lessons', 'work', 'grades', 'profile'].indexOf(x[0]) < 0; });
      html += '<section class="t-card"><h3>المزيد</h3>' +
        extra.map(function (x) {
          return '<a class="btn btn-glass" style="display:flex;justify-content:flex-start;margin:8px 0" href="#/student/' + x[0] + '">' + esc(x[1]) + '</a>';
        }).join('') + '</section>';
      break;
    }
    default: html += sHome(s) + sCommentBox(s);
  }
  return html;
}

function sLessonsVisible(s) {
  return db.lessons.filter(function (l) { return l.teacherId === s.teacherId && lessonVisibleTo(l, s); })
    .sort(function (a, b) { return byDate(b.startsAt, a.startsAt); });
}


/* ---------- the two payment bases ----------
   monthly: the teacher collects once and every lesson is open.
   perLesson: registration is free, each lesson shows its price, the student transfers
   and the teacher approves; until that approval the lesson stays locked. */
function lessonPriceOf(l, s) {
  var t = getTeacher(s.teacherId);
  var own = Number(l && l.price);
  if (own > 0) return own;
  return Number((t && t.pay && t.pay.perLesson) || 0);
}
function lessonPaid(l, s) {
  return (db.payReqs || []).some(function (r) {
    return r.studentId === s.id && r.lessonId === l.id && r.status === 'confirmed';
  });
}
/* the teacher's own setting is the truth; a student row carries the basis too,
   and the local cache on a phone may not have the teacher's pay block at all,
   so the student's own plan is the fallback rather than a silent "monthly" */
function lessonBasis(s) {
  /* a student on a package paid once for a set of lessons: never charge him per lesson as well.
     the assignment lives on the student's own row, so it holds even when this device has not
     pulled the teacher's package list yet */
  if (s && s.pkgId) return 'package';
  if (pkgOfStudent(s)) return 'package';
  var t = getTeacher(s.teacherId) || {};
  var m = (t.pay && t.pay.model) || s.plan || '';
  return m === 'perLesson' ? 'perLesson' : 'monthly';
}
function lessonIsPaid(l) {
  if (l && l.paidMode) return l.paidMode === 'paid';
  return Number(l && l.price) > 0;
}
function lessonUnlocked(l, s) {
  if (!lessonIsPaid(l)) {
    /* covered by the subscription: nothing is charged, and the student's own
       account has to be in good standing */
    var pst = studentPayState(s);
    return s.state !== 'blocked' && !pst.pending;
  }
  return lessonPaid(l, s);
}
function lockedLessonCard(l, s) {
  var price = lessonPriceOf(l, s);
  var pending = (db.payReqs || []).some(function (r) {
    return r.studentId === s.id && r.lessonId === l.id && r.status === 'pending';
  });
  return '<section class="t-card paywall">' +
    '<span class="pill warn">الحصة مقفولة</span>' +
    '<h3 style="margin:10px 0 4px">' + esc(l.title) + '</h3>' +
    '<p class="muted-line">' + esc(when(l.startsAt)) + (price ? ' · سعر الحصة ' + price + ' ج.م' : '') + '</p>' +
    (pending
      ? '<div class="note"><span>التحويل وصل ومستني تأكيد المدرس. الحصة تفتح أول ما يوافق.</span></div>'
      : '<p class="muted-line">حوّل سعر الحصة على أي طريقة من صفحة الدفع، وارفع صورة التحويل. المدرس بيراجعها ويفتح لك الحصة.</p>' +
        '<a class="btn btn-solid" href="#/student/pay" data-act="pay-lesson" data-id="' + esc(l.id) + '">ادفع الحصة' + (price ? ' · ' + price + ' ج.م' : '') + '</a>') +
  '</section>';
}

function meetingHostLabel(url) {
  var u = String(url || '');
  if (!u) return '';
  if (/meet\.google\.com/i.test(u)) return 'Google Meet';
  if (/zoom\.us/i.test(u)) return 'Zoom';
  if (/teams\.microsoft\.com/i.test(u)) return 'Teams';
  if (/whereby\.com/i.test(u)) return 'Whereby';
  if (/jitsi|8x8\.vc/i.test(u)) return 'Jitsi';
  var m = u.match(/^https?:\/\/([^\/]+)/i);
  return m ? m[1] : '';
}
function lessonJoinOpen(l) {
  if (!l.streamUrl) return false;
  var start = parseTS(l.startsAt).getTime();
  var end = start + Number(l.duration || 60) * 60000;
  return Date.now() <= end + 30 * 60000;
}

function sStats(){
  var s = getStudent(sess.id);
  if (!s) return '';
  var lessons = sLessonsVisible(s);
  var past = lessons.filter(function(l){ return parseTS(l.startsAt) < new Date(); });
  var upcoming = lessons.filter(function(l){ return parseTS(l.startsAt) > new Date(); });
  var openExams = db.exams.filter(function(e){ return e.teacherId===s.teacherId && e.published && workVisibleTo(e,s) && parseTS(e.dueAt) > new Date(); });
  var openHws = db.homeworks.filter(function(h){ return h.teacherId===s.teacherId && h.published && workVisibleTo(h,s) && parseTS(h.dueAt) > new Date(); });
  var todo = 0;
  openExams.forEach(function(e){ if(!subFor('exam',e.id,s.id)) todo++; });
  openHws.forEach(function(h){ if(!subFor('homework',h.id,s.id)) todo++; });
  var attended = past.filter(function(l){ return !!attendanceFor(l.id, s.id); }).length;
  var attPct = past.length ? Math.round(attended/past.length*100) : 0;
  return '<section class="s-stats">' +
    '<div class="s-stat"><span>دروس خلصتها</span><b>' + past.length + '</b><i>من ' + lessons.length + ' درس</i></div>' +
    '<div class="s-stat"><span>حصص جاية</span><b>' + upcoming.length + '</b><i>في جدولك</i></div>' +
    '<div class="s-stat"><span>مستني منك</span><b>' + todo + '</b><i>سلّم قبل الموعد</i></div>' +
    '<div class="s-stat"><span>نسبة الحضور</span><b>' + attPct + '%</b><i>' + attended + ' من ' + past.length + ' حصة</i></div>' +
  '</section>';
}

function sHome(s) {
  var t = getTeacher(s.teacherId);
  var lessons = sLessonsVisible(s);
  var upcoming = lessons.filter(function (l) { return parseTS(l.startsAt) > new Date(); }).sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var next = upcoming[0];
  var groups = studentGroupIds(s).map(function (gid) { return getGroup(gid); }).filter(Boolean);
  var anns = db.announcements.filter(function (a) {
    if (a.teacherId !== s.teacherId) return false;
    if (!a.groupId) return true;
    if (studentGroupIds(s).indexOf(a.groupId) > -1) return true;
    /* announcements are addressed by stage name as well as by class */
    return String(a.groupId) === String(s.grade || '');
  }).sort(function (a, b) { return byDate(b.at, a.at); });
  var openExams = db.exams.filter(function (e) { return e.teacherId === s.teacherId && e.published && workVisibleTo(e, s) && parseTS(e.dueAt) > new Date(); });
  var openHws = db.homeworks.filter(function (h) { return h.teacherId === s.teacherId && h.published && workVisibleTo(h, s) && parseTS(h.dueAt) > new Date(); });
  var todo = 0;
  openExams.forEach(function (e) { if (!subFor('exam', e.id, s.id)) todo++; });
  openHws.forEach(function (h) { if (!subFor('homework', h.id, s.id)) todo++; });

  var doneLessons = lessons.filter(function (l) { return parseTS(l.startsAt) < new Date(); }).length;
  var pctDone = lessons.length ? Math.round(doneLessons / lessons.length * 100) : 0;
  var firstName = String(s.name || '').trim().split(' ')[0] || '';
  var ring = Math.round(pctDone * 1.13);
  /* the newest announcement opens with the page, once: it is the first thing
     the teacher wants a student to see */
  var seenAnns = {};
  try { seenAnns = JSON.parse(localStorage.getItem('sahlahaly.ann.seen.v1') || '{}') || {}; } catch (e) { seenAnns = {}; }
  var fresh = anns.filter(function (a) { return !seenAnns[a.id]; })[0];
  var annPopup = fresh ? '<div class="ann-pop" role="dialog" aria-modal="true"><div class="ann-pop-card">' +
      '<div class="ann-pop-top"><span class="pill">إعلان من ' + esc(t ? t.name : 'المدرس') + '</span>' +
        '<button type="button" class="ann-pop-x" data-act="ann-seen" data-id="' + esc(fresh.id) + '">✕</button></div>' +
      '<h3>' + esc(fresh.title) + '</h3>' +
      (fresh.body ? '<p>' + esc(fresh.body) + '</p>' : '') +
      (fresh.photo ? '<img src="' + esc(fresh.photo) + '" alt="" />' : '') +
      '<button type="button" class="btn btn-solid" data-act="ann-seen" data-id="' + esc(fresh.id) + '">تمام</button>' +
    '</div></div>' : '';

  var heroActs = '';
  if (next) {
    if (lessonUnlocked(next, s) && next.kind === 'live' && next.streamUrl && lessonJoinOpen(next)) {
      heroActs += '<a class="btn btn-solid" href="' + esc(next.streamUrl) + '" target="_blank" rel="noopener noreferrer">ادخل البث</a>';
    }
    heroActs += '<a class="btn btn-solid" href="#/student/watch/' + esc(next.id) + '">افتح الحصة</a>' +
      '<a class="btn btn-glass" href="#/student/lessons">كل الحصص</a>';
  } else {
    heroActs += '<a class="btn btn-solid" href="#/student/lessons">كمّل مذاكرة</a>' +
      (todo ? '<a class="btn btn-glass" href="#/student/work">الامتحانات</a>' : '');
  }
  var heroChips = '<span class="s-chip">خلصت ' + doneLessons + ' من ' + lessons.length + ' درس</span>' +
    (s.grade ? '<span class="s-chip">' + esc(s.grade) + '</span>' : '') +
    (todo ? '<span class="s-chip">' + todo + ' مستني تسليم</span>' : '');
  var html = annPopup + '<section class="s-hero">' +
      '<div class="s-hero-main">' +
        '<p class="s-hero-kicker">' + (next ? 'الحصة الجاية' : (t ? esc(t.subject) : 'أهلاً')) + '</p>' +
        '<h1 class="s-hero-title">' + (next ? esc(next.title) : 'مفيش حصة جاية دلوقتي') + '</h1>' +
        '<p class="s-hero-sub">' + (next
          ? esc(when(next.startsAt)) + ' · ' + esc(String(next.duration || 60)) + ' دقيقة' + (t ? ' · ' + esc(t.name) : '')
          : 'لما المدرس ينزل حصة جديدة هتلاقيها هنا.') + '</p>' +
        '<div class="s-hero-chips">' + heroChips + '</div>' +
        '<div class="s-hero-actions">' + heroActs + '</div>' +
      '</div>' +
      '<div class="s-hero-side">' +
        '<div class="s-ring" aria-hidden="true"><svg viewBox="0 0 44 44">' +
          '<circle class="s-ring-bg" cx="22" cy="22" r="18" />' +
          '<circle class="s-ring-fg" cx="22" cy="22" r="18" stroke-dasharray="' + ring + ' 113" />' +
        '</svg><b>' + pctDone + '%</b></div>' +
        '<span class="s-hero-cap">نسبة إنجاز المنهج</span>' +
      '</div>' +
    '</section>' + sStats() +
    '<section class="t-card teacher-strip">' +
    avaImg(t ? t.photo : '', t ? t.name : '', 'lg') +
    '<div class="grow"><b>' + esc(t ? t.name : '') + '</b>' +
    '<p>' + esc(t ? t.subject + ' · ' + t.stage : '') + '</p>' +
    '<p class="strip-meta">' + (next ? 'أقرب حصة: <b>' + esc(next.title) + '</b> · ' + esc(when(next.startsAt)) : 'مفيش حصة جاية لسه') +
    (t && t.slug ? ' · <a href="#/t/' + esc(t.slug) + '">صفحة المدرس</a>' : '') + '</p></div>' +
    '<div class="strip-acts">' +
    (String(t && t.phone || '').replace(/\D/g, '') ? '<a class="btn btn-glass btn-sm" href="https://wa.me/' + String(t.phone).replace(/\D/g, '') + '" target="_blank" rel="noopener">واتساب</a>' : '') +
    (t && t.slug ? '<a class="btn btn-solid btn-sm" href="#/t/' + esc(t.slug) + '">صفحة المدرس</a>' : '') + '</div></section>';

  var myCerts = (db.certs || []).filter(function (c) { return c.studentId === s.id; }).sort(function (a, b) { return byDate(b.at, a.at); });
  if (myCerts.length) {
    html += '<section class="t-card"><div class="card-head"><h3>شهاداتي</h3><span class="pill ok">' + myCerts.length + '</span></div>' +
      myCerts.map(function (c) {
        return '<div class="att-row"><div class="grow"><b>' + esc(c.title || 'شهادة') + '</b><p>' + esc(when(c.at)) + '</p></div>' +
          (c.url ? '<a class="btn btn-glass btn-sm" href="' + esc(c.url) + '" target="_blank" rel="noopener">افتح</a>' : '') + '</div>';
      }).join('') + '</section>';
  }

  if (groups.length) {
    html += '<section class="t-card"><div class="card-head"><h3>مرحلتي</h3><span class="pill">' + esc(s.grade || '—') + '</span></div>' +
      (next ? '<p class="muted-line" style="margin:8px 0 0">الحصة الجاية: <b>' + esc(next.title) + '</b> · ' + esc(when(next.startsAt)) + '</p>'
            : '<p class="muted-line" style="margin:8px 0 0">مفيش حصة جاية لمرحلتك لسه.</p>') +
      (s.blocked ? '<p class="warn-line" style="margin:10px 0 0">حسابك مقفول لحد ما الدفع يتأكد. ارفع صورة التحويل من تاب «الدفع».</p>' : '') +
    '</section>';
  }

  if (next) {
    html += '<section class="t-card s-next-card">' + lessonCard(next, s, true) + '</section>';
  } else {
    html += '<section class="t-card"><h3>الحصة الجاية</h3>' + emptyBox('مفيش حصة جاية', 'لما المدرس ينزل حصة، هتلاقيها هنا.') + '</section>';
  }

  if (todo) {
    html += '<section class="t-card"><div class="card-head"><h3>مستني منك</h3><span class="pill warn">' + todo + ' حاجة</span></div>' +
      '<p class="muted-line">عندك امتحانات أو واجبات مفتوحة لسه ماسلمتهاش.</p>' +
      '<div class="form-actions"><a class="btn btn-glass btn-sm" href="#/student/work">افتح</a></div></section>';
  }

  html += '<section class="t-card s-ann-card"><h3>إعلانات المدرس</h3>';
  if (!anns.length) html += emptyBox('مفيش إعلانات', 'إعلانات المدرس هتظهر هنا أول ما ينزلها.');
  else anns.slice(0, 4).forEach(function (a) {
    html += '<div class="row-item"><div class="grow"><h4>' + esc(a.title) + '</h4><p>' + esc(a.body) + '</p>' +
      '<div class="meta"><span>' + esc(when(a.at)) + '</span></div></div></div>';
  });
  html += '</section>';
  return html;
}

function lessonCard(l, s, big) {
  var past = parseTS(l.startsAt) < new Date();
  var hand = getFile(l.handoutId), book = getFile(l.bookId);
  var att = attendanceFor(l.id, s.id);
  var cover = l.cover || '';
  var isLive = l.kind === 'live';
  var head = '';
  if (isLive) {
    head = '<div class="lc-top"><span class="pill ' + (past ? 'ghost' : 'live') + '">بث مباشر</span>' +
      (past ? '<span class="pill ghost">خلصت</span>' : '<span class="pill">' + esc(until(l.startsAt)) + '</span>') + '</div>';
  } else if (l.kind === 'recorded') {
    head = '<div class="lc-top"><span class="pill">حصة مسجلة</span><span class="pill ghost">' + esc(String(l.duration || 60)) + ' دقيقة</span></div>';
  } else {
    head = '<div class="lc-top"><span class="pill">في المركز</span>' + (past ? '<span class="pill ghost">خلصت</span>' : '<span class="pill">' + esc(until(l.startsAt)) + '</span>') + '</div>';
  }
  var actions = '';
  var joinNote = '';
  var locked = !lessonUnlocked(l, s);
  var hasSeat = (db.payReqs || []).some(function (r) { return r.lessonId === l.id && r.studentId === s.id && r.status === 'confirmed'; }) ||
    (db.attendance || []).some(function (a) { return a.lessonId === l.id && a.studentId === s.id; });
  if (lessonFull(l) && !hasSeat) {
    actions += '<span class="pill bad">الحصة كاملة</span>';
    joinNote = '<p class="muted-line sm lc-join-note">الأماكن المحجوزة خلصت في الحصة دي. كلم المدرس لو عايز تحضر.</p>';
  } else if (locked) {
    var payPending = (db.payReqs || []).some(function (r) { return r.studentId === s.id && r.lessonId === l.id && r.status === 'pending'; });
    actions += payPending
      ? '<span class="pill warn">التحويل مستني تأكيد المدرس</span>'
      : '<a class="btn btn-solid btn-sm" href="#/student/pay" data-act="pay-lesson" data-id="' + esc(l.id) + '">افتح الحصة · ادفع ' + (lessonPriceOf(l, s) || '') + (lessonPriceOf(l, s) ? ' ج.م' : '') + '</a>';
    joinNote = '<p class="muted-line sm lc-join-note">' + (payPending ? 'الحصة تفتح أول ما المدرس يوافق على التحويل.' : 'الحصة مقفولة لحد ما المدرس يأكد تحويلها.') + '</p>';
  } else if (isLive && l.streamUrl && lessonJoinOpen(l)) {
    actions += '<a class="btn btn-solid btn-sm" href="' + esc(l.streamUrl) + '" target="_blank" rel="noopener noreferrer">ادخل البث</a>';
    joinNote = '<p class="muted-line sm lc-join-note">البث بيفتح على ' + esc(meetingHostLabel(l.streamUrl)) + ' في تاب جديد.</p>';
  } else if (isLive && !l.streamUrl) {
    joinNote = '<p class="muted-line sm lc-join-note">المدرس لسه محطّش لينك البث. هتلاقي الزرار هنا أول ما يحطه.</p>';
  }
  if (l.kind === 'recorded' && !locked) {
    actions += '<a class="btn btn-solid btn-sm" href="#/student/watch/' + esc(l.id) + '">شوف الحصة المسجلة</a>';
  }
  if (l.kind === 'centre' && l.location) actions += '<span class="pill ghost">' + esc(l.location) + '</span>';
  actions += '<button type="button" class="btn btn-glass btn-sm" data-act="ics" data-id="' + esc(l.id) + '">ضيف للتقويم</button>';
  var prog = (l.kind === 'recorded' && !locked) ? watchProgress(l, s) : 0;
  var progBlock = (l.kind === 'recorded' && !locked)
    ? '<div class="lc-progress"><i style="width:' + Math.round(prog * 100) + '%"></i></div>' +
      '<p class="muted-line sm" style="margin-top:6px">' + (prog > 0 ? 'اتفرجت على ' + Math.round(prog * 100) + '%' : 'لسه ماتفرجتش') + '</p>'
    : '';

  return '<article class="lesson-card ' + esc(l.kind) + (big ? ' big' : '') + '">' +
    '<div class="lc-body">' + head +
      '<h4>' + esc(l.title) + '</h4>' +
      '<p class="lc-meta">' + esc(when(l.startsAt)) + ' · ' + esc(String(l.duration || 60)) + ' دقيقة</p>' +
      (l.desc ? '<p class="lc-desc">' + esc(l.desc) + '</p>' : '') +
      (l.trial ? '<div class="trial-row"><span class="pill trial">حصة تجريبية</span></div>' : '') +
      (l.kind === 'centre' && (l.mapUrl || l.location) ? '<div class="centre-row"><span class="pill">📍 ' + esc(l.location || 'المركز') + '</span>' + (l.mapUrl ? '<a class="btn btn-glass btn-sm" href="' + esc(l.mapUrl) + '" target="_blank" rel="noopener noreferrer">افتح الموقع</a>' : '') + '</div>' : '') +
      '<div class="lc-tags">' +
        (att ? '<span class="pill ' + (att.status === 'absent' ? 'bad' : att.status === 'late' ? 'warn' : 'ok') + '">' + (att.status === 'present' ? 'حاضر' : att.status === 'late' ? 'متأخر' : 'غايب') + '</span>' : '') +
      '</div>' +
      progBlock +
      '<div class="lc-actions">' + actions + '</div>' +
      joinNote +
      (l.kind === 'recorded' && cover ? '<div class="lc-cover"><img src="' + esc(cover) + '" alt="" /></div>' : '') +
      ((hand || book) ? '<div class="lc-files">' +
        (hand ? '<a class="lc-file" href="' + esc(hand.url || hand.dataUrl) + '" target="_blank" rel="noopener"><b>ورقة الحصة</b><span>' + esc(hand.name || 'افتح الملف') + '</span></a>' : '') +
        (book ? '<a class="lc-file" href="' + esc(book.url || book.dataUrl) + '" target="_blank" rel="noopener"><b>الكتاب / المذكرة</b><span>' + esc(book.name || 'افتح الملف') + '</span></a>' : '') +
      '</div>' : '') +
    '</div>' +
  '</article>';
}
function sLessons(s) {
  var lessons = sLessonsVisible(s);
  var live = lessons.filter(function (l) { return l.kind !== 'recorded'; });
  var rec = lessons.filter(function (l) { return l.kind === 'recorded'; });
  var filter = ui.lessonFilter || 'all';
  var html = '<div class="s-lessons"><section class="t-card s-toolbar"><div class="card-head"><span class="s-count">' + lessons.length + ' حصة</span><span class="pill">' + lessons.length + '</span></div>' +
    '<div class="seg lesson-filter"><button type="button" class="' + (filter === 'all' ? 'on' : '') + '" data-act="lesson-filter" data-kind="all">الكل</button>' +
    '<button type="button" class="' + (filter === 'live' ? 'on' : '') + '" data-act="lesson-filter" data-kind="live">بث مباشر</button>' +
    '<button type="button" class="' + (filter === 'recorded' ? 'on' : '') + '" data-act="lesson-filter" data-kind="recorded">مسجلة</button></div></section>';
  if (!lessons.length) return html + '<section class="t-card">' + emptyBox('مفيش حصص لسه', 'المدرس لسه مانزلش حصص لمجموعتك.') + '</section>';

  /* the next lesson is the hero, the rest fill a grid so the page never sits half empty */
  var now = Date.now();
  var all = (filter === 'recorded' ? rec : filter === 'live' ? live : lessons)
    .slice().sort(function (a, b) { return byDate(a.startsAt, b.startsAt); });
  var hero = null;
  for (var i = 0; i < all.length; i += 1) {
    if (new Date(all[i].startsAt).getTime() + (Number(all[i].duration) || 60) * 60000 >= now) { hero = all[i]; break; }
  }
  if (!hero) hero = all[all.length - 1] || null;
  var rest = all;
  /* the next lessons always get a section, empty state and all, so the page never ends
     in a blank band under the hero */
  html += '<section class="t-card"><div class="card-head"><h3>الحصص الجاية</h3>' +
      (rest.length ? '<span class="pill">' + rest.length + '</span>' : '') + '</div>' +
      (rest.length
        ? '<div class="lesson-grid">' + rest.map(function (l) { return lessonCard(l, s, false); }).join('') + '</div>'
        : emptyBox('مفيش حصص جاية تانية', 'لما المدرس ينزل حصص جديدة، هتلاقيها هنا.')) +
    '</section>';
  return html + '</div>';
}
function stuFacts(s) {
  var exams = db.exams.filter(function (e) { return e.teacherId === s.teacherId && e.published && workVisibleTo(e, s); });
  var hws = db.homeworks.filter(function (h) { return h.teacherId === s.teacherId && h.published && workVisibleTo(h, s); });
  var past = sLessonsVisible(s).filter(function (l) { return parseTS(l.startsAt) < new Date(); });
  var upcoming = sLessonsVisible(s).filter(function (l) { return parseTS(l.startsAt) > new Date(); });
  var attRows = past.map(function (l) { var a = attendanceFor(l.id, s.id); return a ? { l: l, a: a } : null; }).filter(Boolean);
  var attended = attRows.filter(function (x) { return x.a.status === 'present' || x.a.status === 'late'; }).length;
  var subs = db.subs.filter(function (x) { return x.studentId === s.id; });
  var gGot = 0, gMax = 0;
  subs.forEach(function (x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    if (!w) return;
    gGot += (Number(x.autoScore) || 0) + (Number(x.teacherScore) || 0);
    gMax += (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
  });
  var reqs = (db.payReqs || []).filter(function (r) { return r.studentId === s.id; });
  var anns = db.announcements.filter(function (a) {
    if (a.teacherId !== s.teacherId) return false;
    if (!a.groupId) return true;
    if (studentGroupIds(s).indexOf(a.groupId) > -1) return true;
    return String(a.groupId) === String(s.grade || '');
  });
  return { exams: exams, hws: hws, past: past, upcoming: upcoming, attRows: attRows, attended: attended,
    attPct: past.length ? Math.round(attended / past.length * 100) : 0,
    subs: subs, gGot: gGot, gMax: gMax, reqs: reqs, anns: anns,
    pendingPay: reqs.filter(function (r) { return r.status === 'pending'; }).length };
}

/* every tab keeps the other sections one tap away as a strip of small boxes,
   instead of repeating the whole dashboard on each page */
function stuSummary(s, tab) {
  var f = stuFacts(s);
  var items = [
    { tab: 'work', href: '#/student/work', label: 'الامتحانات', n: f.exams.length },
    { tab: 'work', href: '#/student/work', label: 'الواجبات', n: f.hws.length },
    { tab: 'work', href: '#/student/work', label: 'الحضور', n: f.attPct + '%' },
    { tab: 'grades', href: '#/student/grades', label: 'الدرجات', n: f.gGot + '/' + (f.gMax || 0) },
    { tab: 'pay', href: '#/student/pay', label: 'الفواتير', n: f.reqs.length },
    { tab: 'lessons', href: '#/student/lessons', label: 'الحصص الجاية', n: f.upcoming.length },
    { tab: 'work', href: '#/student/work', label: 'الإعلانات', n: f.anns.length }
  ].filter(function (x) { return x.tab !== tab; });
  if (!items.length) return '';
  return '<section class="sum-strip">' + items.map(function (x) {
    return '<a class="sum-box" href="' + x.href + '"><b>' + esc(String(x.n)) + '</b><span>' + esc(x.label) + '</span></a>';
  }).join('') + '</section>';
}

/* one row per piece of work: what it is, how big it is, where it stands, what to do */
function stuWorkRow(w, kind, s, inHistory) {
  var sub = subFor(kind, w.id, s.id);
  var closed = parseTS(w.dueAt) < new Date();
  var notOpen = parseTS(w.opensAt) > new Date();
  var total = (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
  var score = sub ? (Number(sub.autoScore) || 0) + (Number(sub.teacherScore) || 0) : null;
  var state = sub ? (sub.teacherScore === null || sub.teacherScore === undefined ? 'سلّمت · بيتصحح' : 'متصحح')
    : notOpen ? 'لسه مفتحش' : closed ? 'فاته الميعاد' : 'مستني تسليمك';
  var tone = sub ? 'ok' : notOpen ? 'ghost' : closed ? 'bad' : 'warn';
  var href = '#/student/' + (kind === 'exam' ? 'exam' : 'hw') + '/' + esc(w.id);
  var action = sub ? '<a class="btn btn-glass btn-sm" href="' + href + '">شوف النتيجة</a>'
    : (!closed && !notOpen) ? '<a class="btn btn-solid btn-sm" href="' + href + '">' + (kind === 'exam' ? 'ابدأ الامتحان' : 'سلّم الواجب') + '</a>'
    : '';
  return '<div class="work-row">' +
    '<div class="work-head"><div class="grow"><h4>' + esc(w.title) + '</h4>' +
      '<p>' + (inHistory ? 'اتقفل ' + esc(when(w.dueAt)) : 'يقفل ' + esc(when(w.dueAt))) + '</p></div>' +
      '<span class="pill ' + tone + '">' + state + '</span></div>' +
    '<div class="mini-stats">' +
      '<div><b>' + ((w.questions || []).length || (w.type === 'paper' ? '—' : 0)) + '</b><span>سؤال</span></div>' +
      '<div><b>' + total + '</b><span>الدرجة الكاملة</span></div>' +
      '<div><b>' + (sub ? score + '/' + total : '—') + '</b><span>درجتك</span></div>' +
      '<div><b>' + (sub ? esc(fmtShort(sub.submittedAt)) : '—') + '</b><span>وقت التسليم</span></div>' +
    '</div>' +
    (action ? '<div class="form-actions" style="margin-top:10px">' + action + '</div>' : '') +
  '</div>';
}

function workSplit(list) {
  var now = new Date();
  var open = list.filter(function (w) { return parseTS(w.dueAt) >= now; }).sort(function (a, b) { return byDate(a.dueAt, b.dueAt); });
  var done = list.filter(function (w) { return parseTS(w.dueAt) < now; }).sort(function (a, b) { return byDate(b.dueAt, a.dueAt); });
  return { open: open, done: done };
}

/* ---------- student lists: one shape for every record screen ---------- */
function stuWorkLi(w, kind, s, inHistory) {
  var sub = subFor(kind, w.id, s.id);
  var closed = parseTS(w.dueAt) < new Date();
  var notOpen = parseTS(w.opensAt) > new Date();
  var total = (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
  var score = sub ? (Number(sub.autoScore) || 0) + (Number(sub.teacherScore) || 0) : null;
  var state = sub ? (sub.teacherScore === null || sub.teacherScore === undefined ? 'سلّمت · بيتصحح' : 'متصحح')
    : notOpen ? 'لسه مفتحش' : closed ? 'فاته الميعاد' : 'مستني تسليمك';
  var tone = sub ? 'ok' : notOpen ? 'ghost' : closed ? 'bad' : 'warn';
  var href = '#/student/' + (kind === 'exam' ? 'exam' : 'hw') + '/' + esc(w.id);
  var action = sub ? '<a class="btn btn-glass btn-sm" href="' + href + '">شوف النتيجة</a>'
    : (!closed && !notOpen) ? '<a class="btn btn-solid btn-sm" href="' + href + '">' + (kind === 'exam' ? 'ابدأ الامتحان' : 'سلّم الواجب') + '</a>' : '';
  return '<div class="s-li s-li-work">' +
    '<div class="s-li-main"><b>' + esc(w.title) + '</b><span>' + (inHistory ? 'اتقفل ' : 'يقفل ') + esc(when(w.dueAt)) + '</span></div>' +
    (function () {
      var st = '';
      if ((w.questions || []).length || w.type === 'paper') st += '<span><b>' + ((w.questions || []).length || '—') + '</b>سؤال</span>';
      if (total) st += '<span><b>' + total + '</b>الدرجة</span>';
      if (sub) st += '<span><b>' + (total ? score + '/' + total : score) + '</b>درجتك</span>';
      return st ? '<div class="s-li-stats">' + st + '</div>' : '';
    })() +
    '<div class="s-li-end"><span class="pill ' + tone + '">' + state + '</span>' + action + '</div>' +
  '</div>';
}

function stuList(title, count, items, emptyTitle, emptyBody) {
  return '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>' + esc(title) + '</h3>' + (count ? '<span class="s-docs-count">' + count + '</span>' : '') + '</div>' +
    (items.length ? '<div class="s-list">' + items.join('') + '</div>' : emptyBox(emptyTitle, emptyBody || '')) +
  '</section>';
}

function sWork(s) {
  var f = stuFacts(s);
  var sp = workSplit(f.exams);
  return stuList('امتحانات متاحة', sp.open.length,
      sp.open.map(function (e) { return stuWorkLi(e, 'exam', s, false); }),
      'مفيش امتحان متاح دلوقتي', 'لما المدرس ينزل امتحان، هتلاقيه هنا مع عدد الأسئلة والدرجة وآخر ميعاد.') +
    stuList('سجل الامتحانات', sp.done.length,
      sp.done.map(function (e) { return stuWorkLi(e, 'exam', s, true); }),
      'مفيش امتحانات فاتت', 'كل امتحان يعدي هيظهر هنا بدرجته وتاريخه.');
}
function sHomework(s) {
  var f = stuFacts(s);
  var sp = workSplit(f.hws);
  return stuList('واجبات مطلوبة', sp.open.length,
      sp.open.map(function (h) { return stuWorkLi(h, 'homework', s, false); }),
      'مفيش واجب مطلوب دلوقتي', 'الواجب اللي المدرس ينزله هيظهر هنا، وتسلمه من هنا على طول.') +
    stuList('سجل الواجبات', sp.done.length,
      sp.done.map(function (h) { return stuWorkLi(h, 'homework', s, true); }),
      'مفيش واجبات فاتت', 'الواجبات اللي تسلمها هتظهر هنا بحالتها ودرجتها.');
}
function sAttendancePage(s) {
  var f = stuFacts(s);
  if (!f.past.length) return stuList('حضوري', 0, [], 'مفيش حضور مسجل', 'كل حصة تحضرها أو تغيب عنها هتتسجل هنا بالنوع والتاريخ.');
  var rows = f.attRows.slice().sort(function (a, b) { return byDate(b.l.startsAt, a.l.startsAt); });
  var present = 0, late = 0, absent = 0;
  rows.forEach(function (x) {
    if (x.a.status === 'late') late++; else if (x.a.status === 'absent') absent++; else present++;
  });
  var items = rows.map(function (x) {
    var st = x.a.status === 'absent' ? ['bad', 'غايب'] : x.a.status === 'late' ? ['warn', 'متأخر'] : ['ok', 'حاضر'];
    return '<div class="s-li"><span class="s-dot ' + st[0] + '"></span>' +
      '<div class="s-li-main"><b>' + esc(x.l.title) + '</b><span>' + esc(when(x.l.startsAt)) + '</span></div>' +
      '<span class="pill ' + st[0] + '">' + st[1] + '</span></div>';
  });
  return '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>حضوري</h3><span class="s-docs-count">' + rows.length + ' حصة</span></div>' +
    '<div class="s-sum">' +
      '<div class="s-sum-main"><b>' + f.attPct + '%</b><span>نسبة الحضور</span></div>' +
      '<div class="s-sum-cells">' +
        '<div><b>' + present + '</b><span>حاضر</span></div>' +
        '<div><b>' + late + '</b><span>متأخر</span></div>' +
        '<div><b>' + absent + '</b><span>غايب</span></div>' +
      '</div>' +
      '<i class="s-bar"><u style="width:' + Math.max(3, f.attPct) + '%"></u></i>' +
    '</div>' +
    '<div class="s-list">' + items.join('') + '</div>' +
  '</section>';
}
function sGrades(s, heading, whoWord) {
  var subs = db.subs.filter(function (x) { return x.studentId === s.id; });
  var word = whoWord || 'درجاتك';
  var got = 0, max = 0, autoGot = 0, autoMax = 0, teachGot = 0, teachMax = 0, rows = [];
  subs.forEach(function (x) {
    var w = x.kind === 'exam' ? getExam(x.refId) : getHw(x.refId);
    if (!w) return;
    var auto = Number(x.autoScore) || 0;
    var teach = (x.teacherScore === null || x.teacherScore === undefined || x.teacherScore === '') ? null : (Number(x.teacherScore) || 0);
    var mAuto = Number(x.maxAuto);
    var total = (w.questions || []).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
    var essayPoints = (w.questions || []).filter(function (q) { return q.type === 'essay'; }).reduce(function (a, q) { return a + (Number(q.points) || 1); }, 0);
    got += auto + (teach || 0); max += total;
    autoGot += auto; if (!isNaN(mAuto) && mAuto) autoMax += mAuto;
    teachGot += (teach || 0); teachMax += essayPoints;
    rows.push('<div class="s-li">' +
      '<div class="s-li-main"><b>' + esc(w.title) + '</b><span>' + (x.kind === 'exam' ? 'امتحان' : 'واجب') + ' · ' + esc(fmtShort(x.submittedAt)) + '</span></div>' +
      '<div class="s-li-chips">' +
        '<span class="s-tag">موضوعي <b>' + auto + (isNaN(mAuto) || !mAuto ? '' : ' / ' + mAuto) + '</b></span>' +
        (essayPoints ? '<span class="s-tag">مقالي <b>' + (teach === null ? 'مستني' : teach + ' / ' + essayPoints) + '</b></span>' : '') +
      '</div>' +
      '<b class="s-li-score">' + (auto + (teach || 0)) + '<i>/' + total + '</i></b></div>');
  });
  if (!rows.length) return stuList(heading || 'درجاتي', 0, [], 'مفيش درجات لسه', 'لما تسلّم امتحان أو واجب، درجتك تظهر هنا.');
  var pct = max ? Math.round(got / max * 100) : 0;
  return '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>' + esc(heading || 'درجاتي') + '</h3><span class="s-docs-count">' + rows.length + ' نتيجة</span></div>' +
    '<div class="s-sum">' +
      '<div class="s-sum-main"><b>' + got + '<i>/' + max + '</i></b><span>إجمالي ' + esc(word) + '</span></div>' +
      '<div class="s-sum-cells">' +
        '<div><b>' + autoGot + (autoMax ? '<i>/' + autoMax + '</i>' : '') + '</b><span>موضوعي</span></div>' +
        '<div><b>' + (teachMax ? teachGot + '<i>/' + teachMax + '</i>' : '—') + '</b><span>مقالي</span></div>' +
        '<div><b>' + pct + '%</b><span>النسبة</span></div>' +
      '</div>' +
      '<i class="s-bar"><u style="width:' + Math.max(3, pct) + '%"></u></i>' +
    '</div>' +
    '<div class="s-list">' + rows.join('') + '</div>' +
  '</section>' + noteBox('الدرجة بتيجي من المدرس: الموضوعي بيتصحح لوحده، والمقالي المدرس بيحطه.');
}
function sChat(s) {
  var t = getTeacher(s.teacherId);
  var dm = 'dm:' + s.teacherId + ':' + s.id;
  var stages = studentGroupIds(s);
  var html = '<section class="t-card"><h3>شات مرحلتي</h3>' +
    (stages.length ? stages.map(function (nm) {
      var items = stageThreadItems(nm, s.teacherId);
      var lastI = items.length ? items[items.length - 1] : null;
      return '<div class="row-item"><div class="grow"><h4>' + esc(nm) + '</h4>' +
        '<p>' + (lastI ? esc((lastI.kind === 'ann' ? lastI.a.title : lastI.m.body) || '').slice(0, 60) : 'مفيش كلام لسه') + '</p></div>' +
        '<a class="btn btn-glass btn-sm" href="#/chat/grp:' + encodeURIComponent(nm) + '">افتح</a></div>';
    }).join('') : emptyBox('لسه مفيش مرحلة', 'المدرس بيحدد مرحلتك لما يقبل طلبك، وبعدها يبقى ليك شات للمرحلة.')) +
    '<p class="muted-line" style="margin-top:10px">إعلانات المدرس وردودك وردود زمايلك في المرحلة كلها في نفس الشات.</p></section>' +
    '<section class="t-card"><h3>شات مع المدرس</h3>' +
    '<div class="row-item">' + avaImg(t ? t.photo : '', t ? t.name : '') + '' +
    '<div class="grow"><h4>' + esc(t ? t.name : '') + '</h4><p>' + (lastMsg(dm) ? esc(lastMsg(dm).body).slice(0, 60) : 'ابعت أول رسالة') + '</p></div>' +
    '<a class="btn btn-glass btn-sm" href="#/chat/' + esc(dm) + '">افتح</a></div></section>';
  return html;
}

function sProfile(s) {
  var t = getTeacher(s.teacherId);
  var attRows = db.attendance.filter(function (a) { return a.studentId === s.id; })
    .map(function (a) { return { rec: a, lesson: getLesson(a.lessonId) }; })
    .filter(function (x) { return x.lesson; })
    .sort(function (a, b) { return byDate(b.lesson.startsAt, a.lesson.startsAt); });
  var attList = attRows.slice(0, 5).map(function (x) {
    var tone = x.rec.status === 'absent' ? 'bad' : x.rec.status === 'late' ? 'warn' : 'ok';
    return '<div class="s-li"><span class="s-dot ' + tone + '"></span>' +
      '<div class="s-li-main"><b>' + esc(x.lesson.title) + '</b><span>' + esc(when(x.lesson.startsAt)) + '</span></div>' +
      '<span class="pill ' + tone + '">' + (x.rec.status === 'present' ? 'حاضر' : x.rec.status === 'late' ? 'متأخر' : 'غايب') + '</span></div>';
  });

  var main = '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>بياناتي</h3></div>' +
    '<form data-form="student-edit" novalidate>' +
      photoPicker('se-photo', s.photo || '', 'صورتك') +
      '<div class="form-grid2" style="margin-top:12px">' +
        field({ name: 'name', label: 'اسمك', value: s.name, required: true }) +
        field({ name: 'phone', label: 'رقم الموبايل', value: s.phone }) +
        selectField({ name: 'grade', label: 'الصف', value: s.grade || '', empty: 'اختار', options: stageList(t).map(function (x) { return { value: x, label: x }; }) }) +
        '<div class="field-block"><label>المدرس</label><p style="font-size:.9rem;margin:0">' + esc(t ? t.name : '—') + '</p></div>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-solid" type="submit">احفظ</button></div>' +
    '</form>' +
  '</section>';

  var side = cardPanel + '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>المدرس</h3></div>' +
    '<div class="s-li" style="border-top:0;padding-top:0">' +
      avaImg(t ? t.photo : '', t ? t.name : '') +
      '<div class="s-li-main"><b>' + esc(t ? t.name : '—') + '</b>' +
        '<span>' + esc(t ? ((t.subject || '') + (t.stage ? ' · ' + t.stage : '')) : '') + '</span></div>' +
    '</div>' +
    '<div class="col-row"><span>مرحلتي</span><b>' +
      esc(studentGroupIds(s).map(function (id) { var g = getGroup(id); return g ? g.name : ''; }).filter(Boolean).join('، ') || s.grade || '—') +
    '</b></div>' +
    (t && String(t.phone || '').replace(/\D/g, '') ? '<a class="btn btn-glass btn-sm" style="width:100%;margin-top:6px" href="https://wa.me/' + String(t.phone).replace(/\D/g, '') + '" target="_blank" rel="noopener">كلّمه على واتساب</a>' : '') +
    (t && t.slug ? '<a class="btn btn-glass btn-sm" style="width:100%;margin-top:8px" href="#/t/' + esc(t.slug) + '">صفحة المدرس</a>' : '') +
  '</section>' +
  '<section class="s-panel">' +
    '<div class="s-panel-head"><h3>حضوري</h3>' + (attRows.length ? '<span class="s-docs-count">' + attRows.length + '</span>' : '') + '</div>' +
    (attList.length ? '<div class="s-list">' + attList.join('') + '</div>' : '<p class="muted-line">لسه مفيش حضور مسجل.</p>') +
    (attRows.length > 5 ? '<a class="btn btn-glass btn-sm" style="width:100%;margin-top:10px" href="#/student/attendance">كل الحضور</a>' : '') +
  '</section>';

  return '<div class="s-cols"><div class="s-col-main">' + main + '</div><div class="s-col-side">' + side + '</div></div>';
}
function normAnswer(v) {
  return String(v || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function acceptedFor(q) {
  var list = (q.accepted && q.accepted.length ? q.accepted : [q.answer]).filter(function (x) { return x && String(x).trim(); });
  return list.map(normAnswer).filter(Boolean);
}

function scoreSub(work, answers) {
  var auto = 0, maxAuto = 0, shortScore = 0, shortMax = 0, longPoints = 0, pending = [];
  (work.questions || []).forEach(function (q) {
    var pts = q.points || 1;
    if (q.type === 'long' || q.type === 'essay' || q.type === 'file') { longPoints += pts; pending.push(q.id); return; }
    if (q.type === 'short' || q.type === 'fill') {
      shortMax += pts;
      var acc = acceptedFor(q);
      var mine = normAnswer(answers[q.id]);
      if (mine && acc.indexOf(mine) > -1) shortScore += pts;
      else { longPoints += pts; pending.push(q.id); }
      return;
    }
    if (q.type === 'mcq' && (q.answer === undefined || q.answer === null || q.answer === '')) {
      /* no answer key: the teacher marks it */
      longPoints += pts; pending.push(q.id); return;
    }
    maxAuto += pts;
    var a = answers[q.id];
    if (q.type === 'mcq') { if (a !== null && a !== undefined && a !== '' && Number(a) === Number(q.answer)) auto += pts; }
    if (q.type === 'tf') { if (String(a) === String(q.answer)) auto += pts; }
  });
  return { autoScore: auto, maxAuto: maxAuto, shortScore: shortScore, shortMax: shortMax,
           manualPoints: longPoints, pending: pending, essayPending: pending.length > 0 };
}
/* ---------- automatic marking ----------
   After a hand-in, each written answer goes to the ai-grade function.
   A mark it is sure about is recorded on its own; the ones it is not sure about
   stay in the teacher's queue with the suggested mark already in the box, and the
   teacher can change any mark, sure or not. */
function aiGradeOne(q, answer) {
  var model = (q.type === 'short' || q.type === 'fill')
    ? (q.accepted && q.accepted.length ? q.accepted : [q.answer]).filter(Boolean).join(' / ')
    : (q.answer || '');
  return fetch(SB.url + '/functions/v1/ai-grade', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + SB.key, 'apikey': SB.key },
    body: JSON.stringify({ question: q.text || '', modelAnswer: model, answer: String(answer || ''), max: q.points || 1 })
  }).then(function (r) { return r.json().catch(function () { return null; }); })
    .catch(function () { return null; });
}
function aiMarkSub(sub, work) {
  var qids = (sub.pending || []).filter(function (qid) { return qid !== '__paper__'; });
  if (!qids.length) return Promise.resolve(false);
  var qs = work.questions || [];
  var jobs = qids.map(function (qid) {
    var q = qs.filter(function (x) { return x.id === qid; })[0];
    if (!q) return Promise.resolve(null);
    return aiGradeOne(q, sub.answers ? sub.answers[qid] : '').then(function (r) {
      if (!r || r.error || r.mark === null || r.mark === undefined) return null;
      return { qid: qid, mark: Number(r.mark), confidence: r.confidence || 'low', reason: r.reason || '', flag: r.flag || 'unsure' };
    });
  });
  return Promise.all(jobs).then(function (rows) {
    var marks = {}, total = 0, sure = 0;
    rows.forEach(function (row) {
      if (!row) return;
      marks[row.qid] = row; total++;
      if (row.confidence === 'high' && row.flag === 'ok') sure++;
    });
    if (!total) return false;
    sub.aiMarks = marks; sub.aiSure = sure; sub.aiTotal = total;
    if (sure === (sub.pending || []).length) {
      var qscores = sub.qscores || {}, sum = 0;
      Object.keys(marks).forEach(function (qid) { qscores[qid] = marks[qid].mark; sum += marks[qid].mark; });
      sub.qscores = qscores; sub.teacherScore = sum;
      sub.pending = []; sub.essayPending = false; sub.aiMarked = true; sub.markedAt = nowISO();
      if (work.release === 'instant') sub.releasedAt = nowISO();
    } else {
      sub.aiMarked = false;
    }
    return true;
  });
}

function resultBlock(work, sub, kind) {
  var total = workMax(work);
  var released = !!sub.releasedAt;
  var got = (sub.autoScore || 0) + (sub.shortScore || 0) + (sub.teacherScore || 0);
  var waiting = (sub.pending || []).length || (work.questions || []).filter(function (q) { return q && isManual(q); }).length;

  var autoPart = (Number(sub.autoScore) || 0) + (Number(sub.shortScore) || 0);
  /* only questions that really carry a key can be marked without the teacher */
  var autoMax = 0;
  (work.questions || []).forEach(function (q) {
    var acc1 = (q.type === 'short' || q.type === 'fill') ? acceptedFor(q) : [];
    var keyed = q.type === 'tf'
      || (q.type === 'mcq' && q.answer !== undefined && q.answer !== null && q.answer !== '')
      || acc1.length > 0;
    if (keyed) autoMax += (Number(q.points) || 1);
  });
  var teachPart = (sub.teacherScore === null || sub.teacherScore === undefined) ? 0 : Number(sub.teacherScore) || 0;
  var manualMax = Math.max(0, total - autoMax);
  var pct = total ? Math.round(got / total * 100) : 0;
  var html = '<section class="t-card">' +
    (released
      ? '<div class="res-head">' +
          '<div class="res-score"><b>' + got + '</b><i>من ' + total + '</i></div>' +
          '<div class="res-meta">' +
            '<div class="res-bar"><i style="width:' + Math.max(2, pct) + '%"></i></div>' +
            '<p class="res-pct">' + pct + '% من درجة ' + esc(work.title) + '</p>' +
            '<div class="res-split">' +
              (autoMax ? '<span>اتصحح لوحده <b>' + autoPart + '</b> من ' + autoMax + '</span>' : '') +
              (manualMax ? '<span>تصحيح المدرس <b>' + teachPart + '</b> من ' + manualMax + '</span>' : '') +
            '</div>' +
            '<p class="res-when">سلّمت ' + esc(when(sub.submittedAt)) + (sub.releasedAt ? ' · الدرجة اتعمدت ' + esc(when(sub.releasedAt)) : '') + '</p>' +
          '</div>' +
        '</div>'
      : (sub.instant && autoMax
        ? '<div class="res-head is-part">' +
            '<div class="res-score"><b>' + autoPart + '</b><i>من ' + autoMax + '</i></div>' +
            '<div class="res-meta">' +
              '<p class="res-pct">الموضوعي ' + Math.round(autoPart / autoMax * 100) + '% ظاهر على طول</p>' +
              '<div class="res-bar"><i style="width:' + Math.max(2, Math.round(autoPart / autoMax * 100)) + '%"></i></div>' +
              '<div class="res-split">' +
                '<span>موضوعي <b>' + autoPart + '</b> من ' + autoMax + '</span>' +
                (waiting ? '<span>مستني تصحيح المدرس <b>' + waiting + '</b> إجابة مكتوبة</span>' : '') +
              '</div>' +
              '<p class="res-when">سلّمت ' + esc(when(sub.submittedAt)) + (waiting ? ' · درجتها تتضاف لما المدرس يعتمدها' : '') + '</p>' +
            '</div>' +
          '</div>'
        : (sub.instant
          ? '<div class="pending-mark"><span class="pill ok">الموضوعي ظاهر على طول</span>' +
            '<p class="muted-line">سلّمت ' + esc(when(sub.submittedAt)) + '. الموضوعي ' + ((sub.autoScore || 0) + (sub.shortScore || 0)) + ' من ' + ((sub.maxAuto || 0) + (sub.shortMax || 0)) + '، وفيه ' + waiting + ' إجابة مكتوبة المدرس بيصححها ودرجتها تتضاف لما يعتمدها.</p></div>'
          : '<div class="pending-mark"><span class="pill warn">مستني تصحيح المدرس</span>' +
            '<p class="muted-line">سلّمت ' + esc(when(sub.submittedAt)) + '. الدرجة بتظهر لما المدرس يراجع تصحيحك ويعتمده.</p></div>'))) +
    (sub.comment ? '<div class="teacher-comment"><b>تعليق المدرس:</b> ' + esc(sub.comment) + '</div>' : '') +
    (function () {
      var sf = subFile(sub);
      if (!sf) return '';
      var u = String(sf.url || sf.dataUrl || '');
      var isImg = /^data:image/i.test(u) || /\.(jpg|jpeg|png|webp|heic)$/i.test(u.split('?')[0]);
      return '<div class="res-sheet-wrap"><span class="res-sheet-lbl">الورقة اللي سلّمتها</span>' +
        (isImg ? '<a class="res-sheet" href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="ورقتي" loading="lazy" /></a>'
               : '<a class="btn btn-glass btn-sm" href="' + esc(u) + '" target="_blank" rel="noopener">افتح الورقة</a>') +
      '</div>';
    })() +
    (sub.textAnswer ? '<div class="teacher-comment"><b>اللي كتبته:</b> ' + esc(sub.textAnswer) + '</div>' : '') +
  '</section>';

  if ((work.questions || []).length) {
    html += '<section class="t-card"><h3>إجاباتي</h3>' + work.questions.map(function (q, i) {
      var a = (sub.answers || {})[q.id];
      var ok = null;
      if (q.type === 'mcq') ok = Number(a) === Number(q.answer);
      if (q.type === 'tf') ok = String(a) === String(q.answer);
      if (q.type === 'short' || q.type === 'fill') { var acc = acceptedFor(q); ok = acc.indexOf(normAnswer(a)) > -1; }
      var myAns = q.type === 'mcq' ? ((q.choices || [])[a] !== undefined ? q.choices[a] : '—')
                : q.type === 'tf' ? (a === 'true' ? 'صح' : a === 'false' ? 'غلط' : '—')
                : q.type === 'file' ? (getFile(a) ? getFile(a).name : (a ? 'ملف مرفوع' : '—'))
                : (a || '—');
      var qs = sub.qscores && sub.qscores[q.id];
      /* what this question actually got: the teacher's mark if there is one,
         otherwise the automatic mark only when the question really has a key */
      var acc0 = (q.type === 'short' || q.type === 'fill') ? acceptedFor(q) : [];
      var hasKey = q.type === 'tf'
        || (q.type === 'mcq' && q.answer !== undefined && q.answer !== null && q.answer !== '')
        || acc0.length > 0;
      var state;
      if (qs !== undefined) state = '<span class="pill ' + (Number(qs) >= (q.points || 1) ? 'ok' : 'bad') + '">' + qs + ' / ' + (q.points || 1) + '</span>';
      else if (hasKey && sub.releasedAt) state = '<span class="pill ' + (ok ? 'ok' : 'bad') + '">' + (ok ? '+' + (q.points || 1) : '0') + '</span>';
      else if (hasKey) state = '<span class="pill warn">مستني اعتماد المدرس</span>';
      else state = '<span class="pill warn">' + (sub.releasedAt ? 'اتصححت' : 'مستني تصحيح المدرس') + '</span>';
      return '<div class="q-block"><div class="q-head"><span>سؤال ' + (i + 1) + ' · ' + qTypeLabel(q) + '</span>' + state + '</div>' +
        '<div class="q-text">' + esc(q.text) + '</div>' +
        '<p class="q-answer"><b>إجابتي:</b> ' + esc(myAns) + '</p>' +
        ((ok === false && (q.type === 'mcq' || q.type === 'tf')) ? '<p class="q-right">الصح: ' + esc(qModelAnswer(q)) + '</p>' : '') +
      '</div>';
    }).join('') + '</section>';
  }
  if (sub.textAnswer) html += '<section class="t-card"><h3>الإجابة اللي كتبتها</h3><p class="q-answer">' + esc(sub.textAnswer) + '</p></section>';
  if (sub.fileId && getFile(sub.fileId)) {
    html += '<section class="t-card"><h3>الملف اللي رفعته</h3><a class="pill" href="' + esc(getFile(sub.fileId).url || getFile(sub.fileId).dataUrl) + '" target="_blank" rel="noopener">' + esc(getFile(sub.fileId).name) + '</a></section>';
  }
  return html;
}
function takeQuestions(work) {
  var html = '';
  (work.questions || []).forEach(function (q, i) {
    html += '<div class="take-q"><div class="qn">سؤال ' + (i + 1) + ' · ' + (q.points || 1) + ' درجة · ' + qTypeLabel(q) + '</div>' +
      '<div class="qt">' + esc(q.text) + '</div>';
    if (q.type === 'mcq') {
      (q.choices || []).forEach(function (c, ci) {
        html += '<label class="take-opt"><input type="radio" name="q-' + esc(q.id) + '" value="' + ci + '" /><span>' + esc(c) + '</span></label>';
      });
    } else if (q.type === 'tf') {
      html += '<label class="take-opt"><input type="radio" name="q-' + esc(q.id) + '" value="true" /><span>صح</span></label>' +
              '<label class="take-opt"><input type="radio" name="q-' + esc(q.id) + '" value="false" /><span>غلط</span></label>';
    } else if (q.type === 'fill') {
      html += '<input class="take-text" type="text" name="q-' + esc(q.id) + '" placeholder="كمّل الفراغ" style="min-height:0;padding:12px 14px" />';
    } else if (q.type === 'file') {
      html += '<div class="upload"><label class="btn btn-glass btn-sm" for="qf-' + esc(q.id) + '">ارفع ملف المشروع</label>' +
        '<input type="file" id="qf-' + esc(q.id) + '" data-file="qf-' + esc(q.id) + '" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.zip" />' +
        '<span class="fname" id="qf-' + esc(q.id) + '-name">مفيش ملف</span></div>' +
        '<input type="hidden" name="q-' + esc(q.id) + '" id="qf-' + esc(q.id) + '-val" value="" />' +
        '<p class="fhint">PDF أو صورة أو ملف مضغوط، لحد 1.5 ميجا.</p>';
    } else {
      var rows = q.type === 'short' ? 2 : 5;
      html += '<textarea class="take-text" name="q-' + esc(q.id) + '" rows="' + rows + '" placeholder="' + (q.type === 'short' ? 'اكتب الإجابة في سطر' : 'اكتب إجابتك') + '"></textarea>';
    }
    html += '</div>';
  });
  return html;
}

function viewTakeExam(id) {
  var s = getStudent(sess.id);
  var exam = getExam(id);
  if (!exam) return emptyBox('الامتحان مش موجود', '');
  var sub = subFor('exam', exam.id, s.id);
  var back = '<a href="#/student/work" class="back-link">→ الامتحانات والواجبات</a>';

  if (sub) return '<section class="t-card">' + back + '<h2 class="view-title">' + esc(exam.title) + '</h2></section>' + resultBlock(exam, sub, 'exam');

  var now = new Date();
  if (!exam.published) return '<section class="t-card">' + back + emptyBox('الامتحان لسه مش منشور', 'المدرس هينشره قريب.') + '</section>';
  if (parseTS(exam.opensAt) > now) return '<section class="t-card">' + back + emptyBox('الامتحان لسه مفتحش', 'بيفتح ' + when(exam.opensAt) + '.') + '</section>';
  if (parseTS(exam.dueAt) < now) return '<section class="t-card">' + back + emptyBox('الميعاد فات', 'الامتحان اتقفل ' + when(exam.dueAt) + '. كلم المدرس لو محتاج تدخل.') + '</section>';

  var total = (exam.questions || []).reduce(function (a, q) { return a + (q.points || 1); }, 0);
  var html = '<section class="t-card">' + back +
    '<h2 class="view-title">' + esc(exam.title) + '</h2>' +
    '<p class="muted-line">' + (exam.questions || []).length + ' سؤال · ' + total + ' درجة · يقفل ' + esc(when(exam.dueAt)) + '</p>' +
    (exam.desc ? '<p class="lc-desc">' + esc(exam.desc) + '</p>' : '') +
  '</section>';

  if (exam.type === 'paper') {
    var paper = paperSrc(exam);
    html += '<section class="t-card paper-card"><h3 class="paper-h">ورقة الامتحان</h3>' +
      (paper ? paperHtml(paper, 'افتح ورقة الامتحان') : '<p class="muted-line" style="padding:0 16px 14px">المدرس مرفعش الورقة لسه.</p>') +
      '<form data-form="submit-exam" data-id="' + esc(exam.id) + '" novalidate style="margin-top:12px">' +
        '<div class="field-block"><label>إجابتك</label><textarea name="answerText" rows="6" placeholder="اكتب إجاباتك هنا"></textarea>' +
        '<p class="fhint">أي طريقة تنفع: تكتب هنا، أو تحل في الورق وتصوّرها وترفعها.</p></div>' +
        answerSlot('', '') +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">سلّم</button></div>' +
      '</form></section>';
    return html;
  }

  html += '<form data-form="submit-exam" data-id="' + esc(exam.id) + '" novalidate>';
  html += '<section class="t-card"><h3>الأسئلة</h3>';
  if (!(exam.questions || []).length) html += emptyBox('مفيش أسئلة', 'المدرس لسه مضافش أسئلة.');
  html += takeQuestions(exam) + '</section>';
  html += '<div class="form-actions"><button class="btn btn-solid" type="submit">سلّم الامتحان</button></div></form>';
  html += noteBox('الأسئلة الموضوعية بتتصحح على طول، والإجابات المكتوبة المدرس بيصححها. مينفعش تعدّل بعد التسليم.');
  return html;
}
function viewTakeHw(id) {
  var s = getStudent(sess.id);
  var hw = getHw(id);
  if (!hw) return emptyBox('الواجب مش موجود', '');
  var sub = subFor('homework', hw.id, s.id);
  var back = '<a href="#/student/work" class="back-link">→ الامتحانات والواجبات</a>';
  if (sub) return '<section class="t-card">' + back + '<h2 class="view-title">' + esc(hw.title) + '</h2></section>' + resultBlock(hw, sub, 'homework');

  var now = new Date();
  if (!hw.published) return '<section class="t-card">' + back + emptyBox('الواجب لسه مش منشور', '') + '</section>';
  if (parseTS(hw.opensAt) > now) return '<section class="t-card">' + back + emptyBox('الواجب لسه مفتحش', 'بيفتح ' + when(hw.opensAt) + '.') + '</section>';
  if (parseTS(hw.dueAt) < now) return '<section class="t-card">' + back + emptyBox('الميعاد فات', 'الواجب اتقفل ' + when(hw.dueAt) + '.') + '</section>';

  var total = (hw.questions || []).reduce(function (a, q) { return a + (q.points || 1); }, 0);
  var html = '<section class="t-card">' + back +
    '<h2 class="view-title">' + esc(hw.title) + '</h2>' +
    '<p class="muted-line">' + (hw.questions || []).length + ' سؤال · ' + total + ' درجة · يقفل ' + esc(when(hw.dueAt)) + '</p>' +
    (hw.desc ? '<p class="lc-desc">' + esc(hw.desc) + '</p>' : '') +
  '</section>';

  if (hw.type === 'paper') {
    var paper = paperSrc(hw);
    html += '<section class="t-card paper-card"><h3 class="paper-h">الواجب</h3>' +
      (paper ? paperHtml(paper, 'افتح ورقة الواجب') : '') +
      '<form data-form="submit-hw" data-id="' + esc(hw.id) + '" novalidate style="margin-top:12px">' +
        '<div class="field-block"><label>حلّك</label><textarea name="answerText" rows="6" placeholder="اكتب حلّك هنا"></textarea>' +
        '<p class="fhint">أي طريقة تنفع: تكتب هنا، أو تحل في الورق وتصوّرها وترفعها.</p></div>' +
        answerSlot('ورقتك المصوّرة', 'صوّر الورقة اللي حليتها، أو ارفع صورة أو PDF') +
        '<div class="form-actions"><button class="btn btn-solid" type="submit">سلّم الواجب</button></div>' +
      '</form></section>';
    return html;
  }

  html += '<form data-form="submit-hw" data-id="' + esc(hw.id) + '" novalidate><section class="t-card"><h3>الأسئلة</h3>' +
    takeQuestions(hw) + '</section><section class="t-card"><h3>ترفع صورة الحل؟</h3>' +
    fileSlot('answerFile', 'صورة أو PDF الحل', 'اختياري، لو حليت في الكشكول', '') +
    '<div class="form-actions"><button class="btn btn-solid" type="submit">سلّم الواجب</button></div></section></form>';
  return html;
}
/* ---------- chat thread ---------- */

function viewThread(threadId, role) {
  var t = role === 'teacher' ? getTeacher(sess.id) : getTeacher((getStudent(sess.id) || {}).teacherId);
  var isGrp = threadId.indexOf('grp:') === 0;
  var stage = isGrp ? threadId.slice(4) : '';
  var label = threadLabel(threadId, role);
  var photo = threadPhoto(threadId, role);
  var body = '';
  if (isGrp) {
    var items = stageThreadItems(stage, t ? t.id : '');
    body = items.length ? items.map(function (x) { return threadItemHtml(x, role, stage); }).join('')
      : '<div class="empty" style="margin:auto 0"><b>لسه مفيش كلام</b>أول إعلان أو رسالة تظهر هنا.</div>';
  } else {
    var msgs = db.messages.filter(function (m) { return m.threadId === threadId; }).sort(function (a, b) { return byDate(a.at, b.at); });
    body = msgs.length ? msgs.map(function (m) {
      var mine = (m.fromRole === role);
      return '<div class="bubble' + (mine ? ' me' : '') + '">' + esc(m.body) + '<span class="t">' + when(m.at) + '</span></div>';
    }).join('') : '<div class="empty" style="margin:auto 0"><b>مفيش رسايل لسه</b>ابعت أول رسالة.</div>';
  }

  var html = '<section class="t-card">' +
    '<div class="card-head" style="margin-bottom:6px">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
        (photo ? '<img class="avatar sm" src="' + esc(photo) + '" alt="" />' : '') +
        '<h3 style="margin:0">' + esc(label) + '</h3>' +
      '</div>' +
      '<a class="btn btn-glass btn-sm" href="#/' + (role === 'teacher' ? (isGrp ? 'teacher/announcements' : 'teacher/chat') : 'student/chat') + '">رجوع</a>' +
    '</div>' +
    (isGrp && role === 'teacher'
      ? '<div class="form-actions" style="margin:0 0 10px"><button type="button" class="btn btn-glass btn-sm" data-act="new-ann-stage" data-id="' + esc(stage) + '">إعلان جديد للمرحلة</button></div>' : '') +
    '<div class="chat-thread" id="chat-thread">' + body + '</div>' +
    '<form data-form="send-msg" data-thread="' + esc(threadId) + '" class="chat-input">' +
      '<div class="field-block"><label for="msg">رسالة</label><textarea id="msg" name="msg" placeholder="' + (isGrp ? 'اكتب ردك للمرحلة…' : 'اكتب رسالتك…') + '" rows="1" required></textarea></div>' +
      '<button class="btn btn-solid btn-sm" type="submit">ابعت</button>' +
    '</form>' +
  '</section>';
  return html;
}

function scrollThread() {
  var el = $('#chat-thread');
  if (el) el.scrollTop = el.scrollHeight;
}

/* ---------- uploads ---------- */

/* payment marks: white background removed, whitespace trimmed, PNG kept, sized to fit whole */
function readLogoFile(file, cb) {
  var fr = new FileReader();
  fr.onload = function () {
    var img = new Image();
    img.onload = function () {
      var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
      var k = Math.min(1, 640 / Math.max(W, H));
      var w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
      var d = x.getImageData(0, 0, w, h), px = d.data, minX = w, minY = h, maxX = -1, maxY = -1;
      for (var i = 0; i < px.length; i += 4) {
        var mn = Math.min(px[i], px[i + 1], px[i + 2]);
        var al = Math.min(px[i + 3], Math.max(0, Math.min(255, (250 - mn) * 255 / 40)));
        px[i + 3] = al;
        if (al > 20) { var p = i / 4, X = p % w, Y = (p - X) / w; if (X < minX) minX = X; if (X > maxX) maxX = X; if (Y < minY) minY = Y; if (Y > maxY) maxY = Y; }
      }
      if (maxX < 0) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }
      x.putImageData(d, 0, 0);
      var cw = maxX - minX + 1, ch = maxY - minY + 1, s2 = Math.min(1, 288 / cw, 144 / ch);
      var o = document.createElement('canvas'); o.width = Math.max(1, Math.round(cw * s2)); o.height = Math.max(1, Math.round(ch * s2));
      var ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
      ox.drawImage(c, minX, minY, cw, ch, 0, 0, o.width, o.height);
      cb(o.toDataURL('image/png'));
    };
    img.onerror = function () { toast('مش قادر أقرا الصورة دي. جرب صورة تانية.'); };
    img.src = fr.result;
  };
  fr.onerror = function () { toast('الملف مش راضي يقرا. جرب تاني.'); };
  fr.readAsDataURL(file);
}
function readImageFile(file, max, cb) {
  var fr = new FileReader();
  fr.onload = function () {
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var q = 0.82, url = c.toDataURL('image/jpeg', q);
      while (url.length > 340000 && q > 0.4) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
      cb(url);
    };
    img.onerror = function () { toast('مش قادر أقرا الصورة دي. جرب صورة تانية.'); };
    img.src = fr.result;
  };
  fr.onerror = function () { toast('الملف مش راضي يقرا. جرب تاني.'); };
  fr.readAsDataURL(file);
}

function sbFileUrl(path) { return SB.url + '/storage/v1/object/public/teacher-files/' + path; }

/* removing the file itself, not only its row: the storage policy only lets a
   teacher delete inside their own folder, so a wrong path is refused server-side */
function sbDeleteFile(rec) {
  if (!rec || !rec.path || !SB.tok) return Promise.resolve(false);
  return fetch(SB.url + '/storage/v1/object/teacher-files/' + rec.path, {
    method: 'DELETE',
    headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.tok }
  }).then(function (r) { return r.ok; }).catch(function () { return false; });
}

/* the file goes to Storage, its record to teacher_files, and only a small
   pointer stays on the device. If the upload cannot happen (offline, no
   session) it falls back to the old on-device copy so nothing is lost. */
function storeFile(file, cb) {
  if (file.size > 10 * 1024 * 1024) { toast('الملف كبير: الحد ١٠ ميجا.'); return; }
  /* a student filling the registration form on the public page is not signed in:
     the upload must still land instead of throwing on a missing session */
  var t = sess ? getTeacher(sess.id) : null;
  var id = uid('f-');
  var ext = (String(file.name).split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'bin';
  var path = (SB.uid || 'anon') + '/' + id + '.' + ext;
  var ready = function (blob, type) {
    /* a signed-in student uploads with their own session: the bucket policy
       only asks that the file sits in their own folder */
    if (!SB.tok) { return Promise.resolve(false); }
    return fetch(SB.url + '/storage/v1/object/teacher-files/' + path, {
      method: 'POST',
      headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.tok,
        'Content-Type': type || 'application/octet-stream', 'x-upsert': 'false' },
      body: blob
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  };
  var keepLocal = function (dataUrl) {
    var rec = { id: id, name: file.name, size: file.size, type: file.type, dataUrl: dataUrl, at: nowISO() };
    db.files[id] = rec;
    if (!saveDB()) toast('مساحة الجهاز امتلت، فالصورة مش هتتحفظ بعد ما تقفل الصفحة. ابعتها دلوقتي.');
    else toast('الملف اتحفظ على الجهاز ده بس — ارفعه تاني لما النت يرجع.');
    cb(id, rec);
  };
  var finish = function (blob, type) {
    ready(blob, type).then(function (ok) {
      if (!ok) {
        var fr0 = new FileReader();
        fr0.onload = function () { keepLocal(fr0.result); };
        fr0.readAsDataURL(file);
        return;
      }
      var url = sbFileUrl(path);
      var rec = { id: id, name: file.name, size: file.size, type: type || file.type, url: url, path: path, at: nowISO() };
      db.files[id] = rec;
      /* the file is on the server now: a full device must not make the upload
         look like it never happened */
      if (!saveDB()) toast('الملف اترفع، بس مساحة الجهاز امتلت — هيفضل على السيرفر.');
      if (!t) { cb(id, rec); return; }
      sbRest('teacher_files?on_conflict=id', 'POST', [{ id: id, teacher_id: t.id, name: file.name,
        mime: type || file.type, bytes: file.size, path: path, url: url, data: rec }],
        { Prefer: 'resolution=merge-duplicates' });
      cb(id, rec);
    });
  };
  if (/^image\//.test(file.type)) {
    /* pictures are shrunk before they leave the device */
    readImageFile(file, 1600, function (dataUrl) {
      fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
        finish(blob, 'image/jpeg');
      }).catch(function () { finish(file, file.type); });
    });
  } else {
    finish(file, file.type);
  }
}

/* ---------- notifications ---------- */

function canNotify() { return 'Notification' in window; }

function askNotify() {
  var t = getTeacher(sess.id);
  if (!t) return;
  if (!canNotify()) { toast('المتصفح ده مش بيدعم الإشعارات.'); return; }
  if (t.notify) { t.notify = false; saveDB(); toast('الإشعارات اتقفلت'); render(); return; }
  if (Notification.permission === 'granted') { t.notify = true; saveDB(); toast('الإشعارات اتفعلت'); render(); return; }
  Notification.requestPermission().then(function (p) {
    if (p === 'granted') { t.notify = true; saveDB(); toast('الإشعارات اتفعلت'); }
    else { toast('المتصفح رفض الإشعارات. تقدر تسمح بيها من إعدادات الموقع.'); }
    render();
  });
}

function testNotify() {
  if (!canNotify()) { toast('المتصفح ده مش بيدعم الإشعارات.'); return; }
  if (Notification.permission !== 'granted') { toast('لازم تفعّل الإشعارات الأول.'); return; }
  try { new Notification('سهلها لي · نظام المدرسين', { body: 'الإشعارات شغالة على الجهاز ده.', icon: 'img/icon-192.png' }); toast('اتبعت إشعار تجربة'); }
  catch (e) { toast('الإشعارات مش شغالة على المتصفح ده.'); }
}

function checkReminders() {
  if (!sess || !canNotify() || Notification.permission !== 'granted') return;
  var items = [];
  var now = Date.now(), soon = now + 24 * 36e5;
  if (sess.role === 'teacher') {
    var t = getTeacher(sess.id);
    if (!t || !t.notify) return;
    myLessons(t.id).forEach(function (l) {
      var ts = parseTS(l.startsAt).getTime();
      if (ts > now && ts < soon) items.push({ key: 'l-' + l.id, title: 'حصة قريبة', body: l.title + ' — ' + fmtTime(l.startsAt) });
    });
    myExams(t.id).forEach(function (e) {
      var ts = parseTS(e.dueAt).getTime();
      if (ts > now && ts < soon) items.push({ key: 'e-' + e.id, title: 'امتحان بيقفل قريب', body: e.title + ' — ' + fmtTime(e.dueAt) });
    });
  } else {
    var s = getStudent(sess.id);
    if (!s) return;
    sLessonsVisible(s).forEach(function (l) {
      var ts = parseTS(l.startsAt).getTime();
      if (ts > now && ts < soon) items.push({ key: 'l-' + l.id, title: 'حصة قريبة', body: l.title + ' — ' + fmtTime(l.startsAt) });
    });
    db.exams.filter(function (e) { return e.teacherId === s.teacherId && e.published && workVisibleTo(e, s); }).forEach(function (e) {
      var ts = parseTS(e.dueAt).getTime();
      if (ts > now && ts < soon && !subFor('exam', e.id, s.id)) items.push({ key: 'e-' + e.id, title: 'امتحان بيقفل قريب', body: e.title + ' — ' + fmtTime(e.dueAt) });
    });
  }
  items.slice(0, 3).forEach(function (it) {
    var k = it.key + '@' + dayKey();
    if (db.fired[k]) return;
    db.fired[k] = true;
    try { new Notification('سهلها لي · ' + it.title, { body: it.body, icon: 'img/icon-192.png' }); } catch (e) {}
  });
  saveDB();
}

/* ---------- form reading ---------- */

function readForm(form) {
  var out = {};
  Array.prototype.forEach.call(form.elements, function (el) {
    if (!el.name || el.type === 'file' || el.type === 'submit') return;
    if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; return; }
    if (el.type === 'checkbox') { out[el.name] = el.checked; return; }
    out[el.name] = (el.value || '').trim();
  });
  return out;
}
function phoneOk(v) { return /^01[0125][0-9]{8}$/.test(String(v || '').replace(/[\s-]/g, '')); }

/* ---------- clicks ---------- */

function onClick(e) {
  var tab = e.target.closest('[data-go]');
  if (tab) { e.preventDefault(); document.body.classList.remove('nav-open'); go(tab.getAttribute('data-go')); return; }
  var el = e.target.closest('[data-act]');
  if (!el) return;
  var act = el.getAttribute('data-act');
  var id = el.getAttribute('data-id');
  var s, t;
  if (newActs(el, act, id)) return;

  switch (act) {
    case 'passkey-signin': passkeySignIn(); break;
    case 'passkey-add': passkeyRegister(); break;
    case 'passkey-later': ui.passkeyAsked = false; render(); break;
    case 'email-code-toggle': ui.emailCode = true; ui.err = {}; render(); break;
    case 'email-pending-reset': ui.emailPending = ''; render(); break;
    case 'email-code-send':
      var em = (document.getElementById('ec-email') || {}).value || '';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { ui.err.emailcode = 'اكتب إيميل صحيح.'; render(); return; }
      sbSendCode(em).then(function (r) {
        if (!r.ok) { ui.err.emailcode = 'الكود ما اتبعتش. جرّب تاني.'; render(); return; }
        ui.emailTo = em; ui.codeSent = true; ui.err = {}; render();
        toast('بعتنالك كود على ' + em);
      });
      break;
    case 'email-code-check':
      var em2 = ui.emailTo || '', cd = (document.getElementById('ec-code') || {}).value || '';
      if (!cd.trim()) { ui.err.emailcode = 'اكتب الكود اللي وصلك.'; render(); return; }
      sbCheckCode(em2, cd.trim()).then(function (r) {
        if (!r.ok || !keepSession(r.body)) { ui.err.emailcode = 'الكود غلط أو خلص وقته. جرّب تاني.'; render(); return; }
        ui.codeSent = false; ui.emailCode = false; ui.err = {};
        signedIn();
      });
      break;
    case 'logout': logout(); break;
    case 'switch-account': switchAccount(); break;
    case 'theme': toggleTheme(); break;
    case 'nav-toggle': document.body.classList.toggle('nav-open'); break;
    case 'nav-collapse': document.body.classList.toggle('nav-collapsed'); break;
    case 'copy-link': {
      var lt = getTeacher(sess.id) || {};
      if (!lt.slug) { toast('لسه مختارش لينك صفحتك — اختاره من «صفحتي»'); go('#/teacher/site'); break; }
      copyText(linkFor(lt)); break;
    }
    case 'copy-url':
      var cu = e.target.closest('[data-act="copy-url"]');
      copyText(cu ? cu.getAttribute('data-url') : ''); break;
    case 'push-server': sbPush(); toast('بنحاول نرفع بياناتك تاني…'); break;
    case 'phone-toggle': break;
    case 'phone-on':
      var tp = getTeacher(sess && sess.id); if (!tp) break;
      if (!phoneOk(tp.phone)) { toast('حط رقم موبايل صحيح الأول في «بياناتك»'); go('#/teacher/settings'); break; }
      tp.showPhone = true; tp.phonePromptSeen = true; saveDB();
      toast('الطلبة هيشوفوا زرار «كلّم المدرس» على صفحتك'); render(); break;
    case 'phone-prompt-dismiss':
      var tq = getTeacher(sess && sess.id); if (!tq) break;
      tq.phonePromptSeen = true; saveDB(); render(); break;
    case 'cancel': ui.compose = null; ui.editId = null; ui.err = {}; render(); break;
    case 'new-lesson': ui.compose = 'lesson'; ui.editId = null; if (location.hash.indexOf('#/teacher/lessons') !== 0) { go('#/teacher/lessons'); setTimeout(function () { ui.compose = 'lesson'; ui.editId = null; render(); }, 150); break; } render(); break;
    case 'lesson-kind': ui.lessonKind = el.getAttribute('data-id') || ''; render(); break;
    case 'edit-lesson': ui.compose = 'lesson'; ui.editId = id; render(); break;
    case 'del-lesson':
      if (confirm('تمسح الحصة دي؟')) {
        var _lt = ((getLesson(id) || {}).title) || '';
        db.lessons = db.lessons.filter(function (l) { return l.id !== id; });
        db.attendance = db.attendance.filter(function (a) { return a.lessonId !== id; });
        sbRemove('lessons', id);
        saveDB(); toast('الحصة «' + _lt + '» اتمسحت'); render();
      }
      break;
    case 'new-work': ui.compose = el.getAttribute('data-kind'); if (location.hash.indexOf('#/teacher/exam') !== 0 && location.hash.indexOf('#/teacher/homework') !== 0) { var wk = ui.compose; go('#/teacher/' + (wk === 'exam' ? 'exams' : 'homework')); setTimeout(function () { ui.compose = wk; render(); }, 150); break; } render(); break;
    case 'del-work': {
      var kind = el.getAttribute('data-kind');
      var _wt = (((kind === 'exam' ? getExam(id) : getHw(id)) || {}).title) || '';
      if (!confirm('تمسح ' + (kind === 'exam' ? 'الامتحان' : 'الواجب') + ' ده وكل تسليماته؟')) break;
      var wRow = document.querySelector('[data-wrow="' + id + '"]') || el.closest('.t-card');
      var wBin = document.createElement('div');
      wBin.className = 'trash-bin';
      wBin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
      document.body.appendChild(wBin);
      setTimeout(function () { wBin.classList.add('open'); }, 20);
      if (wRow) {
        wRow.classList.add('into-bin');
        setTimeout(function () { wRow.classList.add('gone'); }, 620);
      }
      setTimeout(function () {
        if (kind === 'exam') db.exams = db.exams.filter(function (x) { return x.id !== id; });
        else db.homeworks = db.homeworks.filter(function (x) { return x.id !== id; });
        db.subs = db.subs.filter(function (x) { return !(x.kind === kind && x.refId === id); });
        sbRemove(kind === 'exam' ? 'exams' : 'homework', id);
        saveDB();
        if (wBin.parentNode) wBin.parentNode.removeChild(wBin);
        toast((kind === 'exam' ? 'الامتحان «' : 'الواجب «') + _wt + '» اتمسح');
        if (location.hash.indexOf('/' + (kind === 'exam' ? 'exams' : 'homework') + '/') > -1) go('#/teacher/' + (kind === 'exam' ? 'exams' : 'homework'));
        else render();
      }, 780);
      break;
    }
    case 'del-q':
      var wk = el.getAttribute('data-kind');
      var w = wk === 'exam' ? getExam(id) : getHw(id);
      if (w && confirm('تمسح السؤال ده؟')) {
        var _qn = w.questions.length;
        w.questions = w.questions.filter(function (q) { return q.id !== el.getAttribute('data-q'); });
        saveDB(); toast('السؤال اتمسح، وفاضل ' + w.questions.length + ' من ' + _qn); render();
      }
      break;
    case 'toggle-publish':
      var wk2 = el.getAttribute('data-kind');
      var w2 = wk2 === 'exam' ? getExam(id) : getHw(id);
      if (w2) {
        var publishNow = !w2.published;
        var wcard = el.closest('.row-item') || el.closest('.t-card');
        if (publishNow && wcard) {
          wcard.classList.add('rel-out');
          var wdot = document.createElement('div');
          wdot.className = 'rel-dot';
          var wr = wcard.getBoundingClientRect();
          wdot.style.left = Math.round(wr.left + wr.width / 2) + 'px';
          wdot.style.top = Math.round(wr.top + wr.height / 2) + 'px';
          document.body.appendChild(wdot);
          setTimeout(function () { if (wdot.parentNode) wdot.parentNode.removeChild(wdot); }, 1400);
          setTimeout(function () {
            w2.published = publishNow; saveDB(); toast('بقى ظاهر للطلبة'); render();
          }, 850);
          break;
        }
        w2.published = publishNow; saveDB(); toast(w2.published ? 'بقى ظاهر للطلبة' : 'اتخبى عن الطلبة'); render();
      }
      break;
    case 'del-student':
      if (confirm('تمسح الطالب ده من قايمتك؟')) {
        var _sn = ((getStudent(id) || {}).name) || '';
        db.students = db.students.filter(function (x) { return x.id !== id; });
        db.subs = db.subs.filter(function (x) { return x.studentId !== id; });
        sbRemove('students', id);
        saveDB(); toast('الطالب «' + _sn + '» اتمسح من قايمتك'); render();
      }
      break;
    case 'new-group': ui.compose = 'group'; render(); break;
    case 'del-group':
      if (confirm('تمسح المجموعة؟ الطلبة هيفضلوا في قايمتك من غير مجموعة.')) {
        var _gn = ((db.groups || []).filter(function (g) { return g.id === id; })[0] || {}).name || '';
        db.groups = db.groups.filter(function (g) { return g.id !== id; });
        db.students.forEach(function (st) { st.groupIds = (st.groupIds || []).filter(function (gid) { return gid !== id; }); });
        saveDB(); toast('المجموعة «' + _gn + '» اتمسحت، والطلبة فضلوا معاك'); render();
      }
      break;
    case 'att':
      var lessonId = el.getAttribute('data-lesson');
      var studentId = el.getAttribute('data-student');
      var status = el.getAttribute('data-status');
      var rec = attendanceFor(lessonId, studentId);
      var wasAtt = rec ? rec.status : null;
      var attId = (rec && isUuid(rec.id)) ? rec.id : uuidv4();
      if (rec) { rec.id = attId; rec.status = status; rec.at = nowISO(); }
      else db.attendance.push({ id: attId, lessonId: lessonId, studentId: studentId, status: status, at: nowISO() });
      /* marking a lesson done moves a package balance: حاضر or متأخر takes one
         session off, غايب gives it back, and a lesson from before the package
         started never touches it */
      var attStu = getStudent(studentId);
      var pkgMoved = false;
      if (attStu && attStu.pkgId) {
        var attLes = getLesson(lessonId);
        var beforePkg = !!(attStu.pkgStart && attLes && parseTS(attLes.startsAt) && parseTS(attLes.startsAt) < parseTS(attStu.pkgStart));
        if (status === 'absent') { if (pkgGive(attStu, lessonId)) { pkgMoved = true; toast('رجعت حصة للباقة'); } }
        else if (!beforePkg && pkgTake(attStu, lessonId)) {
          pkgMoved = true;
          var Latt = pkgLeftOf(attStu);
          if (Latt.total && Latt.left <= 0) toast('الباقة خلصت للطالب ده — راجع معاه التجديد');
        }
      }
      saveLocalOnly();
      /* the balance is part of the student's row, so it goes up with the mark */
      if (pkgMoved) sbSaveStudentRow(attStu);
      var wrap = el.parentNode;
      $$('button', wrap).forEach(function (b) { b.classList.toggle('on', b === el); });
      updateAttCounts(lessonId);
      /* the mark only stands once the database has it */
      sbRest('attendance?on_conflict=id', 'POST', [{ id: attId, lesson_id: lessonId, student_id: studentId,
        state: status, marked_at: nowISO(), data: { status: status } }], { Prefer: 'resolution=merge-duplicates' })
        .then(function (res) {
          if (res && res.ok) { saveLocalOnly(); return; }
          if (wasAtt) { var back = attendanceFor(lessonId, studentId); if (back) back.status = wasAtt; }
          else db.attendance = db.attendance.filter(function (a) { return a.id !== attId; });
          saveLocalOnly();
          toast('الحضور مش اتحفظ على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : '') + ' — جرب تاني');
          render();
        });
      break;
    case 'grade-kind': ui.gradeKind = el.getAttribute('data-kind'); ui.gradeId = null; render(); break;
    case 'add-opt': qAddOpt(el); break;
    case 's-notifs': notifSheet(); break;
    case 'mark': ui.markId = el.getAttribute('data-sub'); render(); break;
    case 'close-mark': ui.markId = null; render(); break;
    case 'new-ann': ui.compose = 'ann'; render(); break;
    case 'folder-new': ui.compose = 'folder'; render(); break;
    case 'h-new': ui.compose = 'handout'; render(); break;
    case 'q-panel': ui.qPanel = true; render(); break;
    case 'q-close': ui.qPanel = false; ui.mcqN = 2; render(); break;
    case 'mcq-plus': ui.mcqN = Math.min(5, (ui.mcqN || 2) + 1); render(); break;
    case 'h-cancel': ui.compose = null; render(); break;
    case 'h-view': ui.hView = id; render(); break;
    case 'h-close': ui.hView = null; render(); break;
    case 'hfolder': ui.hFolder = id || ''; render(); break;
    case 'folder-del': {
      var tfd = getTeacher(sess.id);
      if (!confirm('تمسح الفولدر؟ الملازم هتفضل موجودة من غير فولدر.')) break;
      var _fn = (((tfd.folders || []).filter(function (x) { return x.id === id; })[0]) || {}).name || '';
      tfd.folders = (tfd.folders || []).filter(function (x) { return x.id !== id; });
      (db.handouts || []).forEach(function (h) { if (h.folderId === id) { h.folderId = ''; h.folderName = ''; } });
      if (ui.hFolder === id) ui.hFolder = '';
      saveDB(); toast('الفولدر «' + _fn + '» اتمسح، والملازم فضلت'); render();
      break;
    }
    case 'h-del': {
      var hd = (db.handouts || []).filter(function (x) { return x.id === id; })[0];
      if (!hd) break;
      var hdFile = hd.fileId ? getFile(hd.fileId) : null;
      if (!confirm(hdFile && hdFile.path ? 'تمسح الملزمة وملفها من السيرفر؟ مفيش رجوع.' : 'تمسح الملزمة؟')) break;
      var rowEl = document.querySelector('[data-hrow="' + id + '"]');
      var bin = document.createElement('div');
      bin.className = 'trash-bin';
      bin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
      document.body.appendChild(bin);
      setTimeout(function () { bin.classList.add('open'); }, 20);
      if (rowEl) {
        rowEl.classList.add('into-bin');
        setTimeout(function () { rowEl.classList.add('gone'); }, 620);
      }
      setTimeout(function () {
        db.handouts = (db.handouts || []).filter(function (x) { return x.id !== id; });
        if (ui.hView === id) ui.hView = null;
        saveDB();
        if (hdFile) {
          sbDeleteFile(hdFile).then(function (ok) {
            if (!ok) { toast('الملزمة اتمسحت، بس الملف نفسه لسه على السيرفر — جرّب تمسحها تاني.'); return; }
            sbRest('teacher_files?id=eq.' + encodeURIComponent(hdFile.id), 'DELETE').catch(function () {});
            delete db.files[hdFile.id];
            saveLocalOnly();
          });
        }
        if (bin.parentNode) bin.parentNode.removeChild(bin);
        toast('الملزمة «' + ((hd || {}).title || '') + '» اتمسحت');
        render();
      }, 780);
      break;
    }
    case 'new-ann-stage': ui.compose = 'ann'; ui.annStage = id || ui.annStage; go('#/teacher/announcements'); break;
    case 'lesson-toggle': {
      var lt = getLesson(id);
      if (!lt) break;
      lt.hidden = !lt.hidden;
      saveDB();
      toast(lt.hidden ? 'الحصة اتشالت من الطلبة' : 'الحصة رجعت للطلبة');
      render();
      break;
    }
    case 'lesson-release': {
      var lr = getLesson(id);
      if (!lr) break;
      var card = el.closest('.post') || el.closest('.att-row');
      if (card) {
        card.classList.add('rel-out');
        var dot = document.createElement('div');
        dot.className = 'rel-dot';
        var r = card.getBoundingClientRect();
        dot.style.left = Math.round(r.left + r.width / 2) + 'px';
        dot.style.top = Math.round(r.top + r.height / 2) + 'px';
        document.body.appendChild(dot);
        setTimeout(function () { if (dot.parentNode) dot.parentNode.removeChild(dot); }, 1400);
      }
      setTimeout(function () {
        lr.released = true;
        lr.publishAt = nowISO();
        saveDB();
        toast('الحصة نزلت للطلبة');
        render();
      }, 850);
      break;
    }
    case 'ask-review': ui.askRev = true; render(); break;
    case 'ask-review-close': ui.askRev = false; render(); break;
    case 'ask-review-copy': {
      var tl = getTeacher(sess.id) || {};
      var link2 = tl.slug ? location.origin + location.pathname + '#/t/' + tl.slug : '';
      var txt2 = link2 ? 'لو حابب، اكتب رأيك عن حصصي من صفحتي: ' + link2 : 'لو حابب، اكتب رأيك عن حصصي.';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt2).then(function () { toast('لينك صفحتك اتنسخ — ابعته لطلابك'); }, function () { toast('مقدرناش ننسخ، جرّب تاني'); });
        } else { toast('مقدرناش ننسخ، جرّب تاني'); }
      } catch (e) { toast('مقدرناش ننسخ، جرّب تاني'); }
      break;
    }
    case 'rev-pub': {
      var rv = (db.comments || []).filter(function (x) { return x.id === id; })[0];
      if (!rv) break;
      rv.published = !revShown(rv);
      saveDB();
      toast(rv.published ? 'الرأي بقى ظاهر على صفحتك' : 'الرأي اتشال من صفحتك');
      render();
      break;
    }
    case 'pay-filter': ui.payFilter = el.getAttribute('data-kind') || 'all'; render(); break;
    case 'set-tab': ui.setTab = el.getAttribute('data-kind') || 'account'; render(); break;
    case 'ann-seen': {
      var seenNow = {};
      try { seenNow = JSON.parse(localStorage.getItem('sahlahaly.ann.seen.v1') || '{}') || {}; } catch (e2) { seenNow = {}; }
      seenNow[id] = nowISO();
      localStorage.setItem('sahlahaly.ann.seen.v1', JSON.stringify(seenNow));
      render();
      break;
    }
    case 'cert-all': {
      var boxes = [].slice.call(document.querySelectorAll('[name="certStudents"]'));
      var allOn = boxes.every(function (b) { return b.checked; });
      boxes.forEach(function (b) { b.checked = !allOn; });
      break;
    }
    case 'cert-del': {
      var crow = document.querySelector('[data-crow="' + id + '"]');
      if (!confirm('تمسح الشهادة دي من عند الطالب؟')) break;
      var _cd = ((db.certs || []).filter(function (x) { return x.id === id; })[0]) || {};
      var _cs = ((getStudent(_cd.studentId) || {}).name) || '';
      var cbin = document.createElement('div');
      cbin.className = 'trash-bin';
      cbin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
      document.body.appendChild(cbin);
      setTimeout(function () { cbin.classList.add('open'); }, 20);
      if (crow) { crow.classList.add('into-bin'); setTimeout(function () { crow.classList.add('gone'); }, 620); }
      setTimeout(function () {
        db.certs = (db.certs || []).filter(function (x) { return x.id !== id; });
        saveDB();
        sbRemove('certificates', id);
        if (cbin.parentNode) cbin.parentNode.removeChild(cbin);
        toast('شهادة ' + (_cs || 'الطالب') + ' اتمسحت');
        render();
      }, 780);
      break;
    }
    case 'cert-draw': {
      var ct = getTeacher(sess.id);
      var cs = getStudent(ui.certStudent || (myStudents(ct.id)[0] || {}).id);
      drawCert(ct, cs, ui.certCourse || (cs && cs.grade) || '', ui.certKind || 'إتمام');
      toast('الشهادة جاهزة تحت');
      break;
    }
    case 'cert-download': {
      var cc = document.getElementById('cert-canvas');
      if (!cc || !cc.width) { toast('اعمل الشهادة الأول'); break; }
      cc.toBlob(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'شهادة-' + ((getStudent(ui.certStudent) || {}).name || 'طالب') + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('الشهادة نزلت');
      }, 'image/png');
      break;
    }
    case 'classroom-edit': ui.editId = id; render(); break;
    case 'classroom-cancel': ui.editId = null; render(); break;
    case 'classroom-del':
      if (confirm('تمسح الفصل ده؟')) {
        var _cn = (((db.groups || []).filter(function (g) { return g.id === id; })[0]) || {}).name || '';
        db.groups = (db.groups || []).filter(function (g) { return g.id !== id; });
        sbRemove('classrooms', id);
        saveDB(); toast('الفصل «' + _cn + '» اتمسح'); render();
      }
      break;
    case 'del-ann':
      if (confirm('تمسح الإعلان؟')) {
        var _an = (((db.announcements || []).filter(function (a) { return a.id === id; })[0]) || {}).title || '';
        db.announcements = db.announcements.filter(function (a) { return a.id !== id; });
        sbRemove('announcements', id); saveDB();
        toast('الإعلان «' + _an + '» اتمسح'); render();
      }
      break;
    case 'notify': askNotify(); break;
    case 'test-notify': testNotify(); break;
    case 'export': exportData(); break;
    case 'wipe':
      if (confirm('ده هيمسح كل حاجة: المدرس والطلبة والحصص والامتحانات والملفات. مفيش رجوع. تكمل؟')) {
        localStorage.removeItem(DBKEY); localStorage.removeItem(SKEY);
        db = blankDB(); db.seeded = true; saveDB(); sess = null; location.hash = '#/'; render();
      }
      break;
  }
}

function updateAttCounts(lessonId) {
  var lesson = getLesson(lessonId);
  if (!lesson) return;
  var studs = lesson.groupId ? groupStudents(lesson.groupId) : [];
  var c = { present: 0, late: 0, absent: 0 };
  studs.forEach(function (s) { var a = attendanceFor(lessonId, s.id); if (a) c[a.status]++; });
  if ($('#c-present')) $('#c-present').textContent = c.present;
  if ($('#c-late')) $('#c-late').textContent = c.late;
  if ($('#c-absent')) $('#c-absent').textContent = c.absent;
}

/* ---------- new acts ---------- */

function newActs(el, act, id) {
  if (act === 'ics') { downloadIcs(id); return true; }
  if (act === 'paylogo-clear') {
    var tp5 = getTeacher(sess.id);
    var kk = el.getAttribute('data-kind');
    if (tp5.collect && tp5.collect[kk]) { tp5.collect[kk].logo = ''; saveDB(); toast('رجعت للشعار الافتراضي'); render(); }
    return true;
  }
  if (act === 'to-electronic') {
    var we = el.getAttribute('data-kind') === 'exam' ? getExam(id) : getHw(id);
    if (we) { we.type = 'electronic'; saveDB(); toast('بقى إلكتروني — ضيف أسئلتك'); render(); }
    return true;
  }
  if (act === 'faq-new') { ui.editFaq = 'new'; render(); return true; }
  if (act === 'faq-cancel') { ui.editFaq = null; render(); return true; }
  if (act === 'faq-edit') { ui.editFaq = id; render(); return true; }
  if (act === 'faq-del') {
    var tf = getTeacher(sess.id);
    var _fq = ((faqOf(tf).filter(function (x) { return x.id === id; })[0]) || {}).q || '';
    tf.faq = faqOf(tf).filter(function (x) { return x.id !== id; });
    saveDB(); toast('سؤال «' + String(_fq).slice(0, 28) + '» اتمسح'); render(); return true;
  }
  if (act === 'pkg-new') { ui.compose = 'pkg'; ui.editPkg = null; render(); return true; }
  if (act === 'pkg-cancel') { ui.compose = null; ui.editPkg = null; render(); return true; }
  if (act === 'pkg-edit') { ui.compose = 'pkg'; ui.editPkg = id; render(); return true; }
  if (act === 'pkg-del') {
    var tp3 = getTeacher(sess.id);
    var _pk = ((myPackages(tp3).filter(function (x) { return x.id === id; })[0]) || {}).name || '';
    tp3.packages = myPackages(tp3).filter(function (x) { return x.id !== id; });
    saveDB(); toast('الباقة «' + _pk + '» اتمسحت'); render(); return true;
  }
  if (act === 'work-filter') { ui.workFilter = (ui.workFilter === id) ? '' : (id || ''); render(); return true; }
  if (act === 'stat-filter') { ui.statFilter = (ui.statFilter === id) ? '' : (id || ''); render(); return true; }
  if (act === 'scroll-to') { var _sc = document.getElementById(id); if (_sc) _sc.scrollIntoView({ behavior: 'smooth', block: 'center' }); return true; }
  if (act === 'pay-new') { ui.compose = 'pay'; render(); return true; }
  if (act === 'pay-cancel') { ui.compose = null; render(); return true; }
  if (act === 'proof-open') {
    var src = el.getAttribute('data-src');
    if (src) {
      var lb = document.createElement('div');
      lb.className = 'proof-lightbox';
      lb.innerHTML = '<img src="' + esc(src) + '" alt="إثبات التحويل" onerror="this.parentNode.classList.add(\'proof-failed\')" />' +
        '<div class="proof-fallback"><p>الصورة مش راضية تفتح هنا.</p><a href="' + esc(src) + '" target="_blank" rel="noopener">افتحها في تبويب جديد</a></div>' +
        '<button type="button" class="proof-close" aria-label="اقفل">×</button>';
      lb.addEventListener('click', function () { lb.remove(); });
      document.body.appendChild(lb);
      return true;
    }
  }
  if (act === 'staff-del') {
    if (!window.confirm('تشيله من الفريق؟ مش هيقدر يدخل تاني.')) return true;
    sbRest('staff_members?id=eq.' + encodeURIComponent(id), 'DELETE').then(function (r) {
      toast(r && r.ok ? 'اتشال من الفريق' : 'مقدرناش نشيله، جرّب تاني');
      loadStaff(sess.id);
    });
    return true;
  }
  if (act === 'scroll-reg') { var reg1 = document.getElementById('reg'); if (reg1) reg1.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
  if (act === 'reg-group') {
    var sel = document.querySelector('#reg select[name="groupId"]');
    if (sel) sel.value = id;
    var reg2 = document.getElementById('reg');
    if (reg2) reg2.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('اختارت المرحلة، كمّل بياناتك');
    return true;
  }
  if (act === 'edit-group') { ui.compose = 'group'; ui.editId = id; render(); return true; }
  if (act === 'open-student') { go('#/teacher/student/' + id); return true; }
  if (act === 'pay-lesson') { ui.payLesson = id; go('#/student/pay'); return true; }
  if (act === 'gw-pick') {
    ui.gwPick = el.getAttribute('data-prov') || '';
    ui.gwTest = null;
    render();
    return true;
  }
  if (act === 'gw-close') { ui.gwPick = ''; ui.gwTest = null; render(); return true; }
  if (act === 'gw-test') {
    var tgw = getTeacher(sess.id);
    if (!tgw || !window.SZPay) return true;
    ui.gwTest = { busy: true }; render();
    SZPay.verify('teacher', tgw.id, SB.tok).then(function (r) {
      ui.gwTest = {
        busy: false, ok: !!(r && r.ok),
        msg: (r && r.ok) ? (r.note || 'المفاتيح شغالة') : SZPay.say((r && r.error) || 'offline'),
        url: (r && r.checkout_url) || ''
      };
      render();
    });
    return true;
  }
  if (act === 'pay-card') {
    var stu = getStudent(sess.id);
    if (!stu) return true;
    var tch = getTeacher(stu.teacherId);
    if (!tch || !window.SZPay || ui.gwPaying) return true;
    var lid = ui.payLesson || '';
    var what = lid && getLesson(lid) ? ('حصة: ' + (getLesson(lid).title || '')) : ('اشتراك ' + esc(tch.name || ''));
    ui.gwPaying = true; render();
    SZPay.go({
      kind: 'teacher', tenant: tch.id,
      purpose: lid ? 'lesson' : 'package',
      ref: lid ? { student_id: stu.id, lesson_id: lid } : { student_id: stu.id },
      customer: { name: stu.name || '', phone: stu.phone || '' },
      description: what,
      returnTo: location.origin + location.pathname + '#/student/pay'
    }).then(function (res) {
      ui.gwPaying = false;
      if (res && res.error) { toast(SZPay.say(res.error)); render(); }
      else if (!res || !res.url) { toast(SZPay.say('offline')); render(); }
    });
    return true;
  }

  if (act === 'pkg-assign') {
    var stuA = getStudent(id), pkgA = el.value || '';
    if (stuA) {
      var samePkg = stuA.pkgId === pkgA;
      if (!samePkg) pkgStart(stuA, pkgA);
      if (pkgA) { stuA.plan = 'package'; stuA.state = 'active'; }
      saveDB();
      toast(pkgA ? (samePkg ? 'الطالب على الباقة دي بالفعل' : 'الطالب بقى على الباقة، والرصيد بدأ من أولها') : 'الطالب خرج من الباقة');
      render();
    }
    return true;
  }
  if (act === 'pkg-take' || act === 'pkg-give') {
    var stuB = getStudent(id);
    if (stuB && stuB.pkgId) {
      if (act === 'pkg-take') {
        var Lb = pkgLeftOf(stuB);
        if (Lb.total && Lb.left <= 0) toast('الباقة خلصت بالفعل');
        else if (pkgTake(stuB, 'man:' + uuidv4())) { toast('اتخصمت حصة من الباقة'); }
      } else if (pkgGiveLast(stuB)) toast('رجعت حصة للباقة');
      saveDB(); render();
    }
    return true;
  }
  if (act === 'toggle-roster') { ui.roster = !ui.roster; render(); return true; }
  if (act === 'roster-stage') { ui.rosterStage = id; render(); return true; }
  if (act === 'wiz-next') {
    var wf = document.querySelector('form[data-form=teacher-signup]');
    var dcur = ui.wizStep || 1;
    var cur = WIZ_ORDER[dcur - 1] || 1;
    var pane = wf ? wf.querySelector('[data-step="' + cur + '"]') : null;
    var snap = {};
    if (wf) $$('input,select,textarea', wf).forEach(function (el) { if (el.name && el.type !== 'file' && !((el.type === 'radio' || el.type === 'checkbox') && !el.checked)) snap[el.name] = el.value; });
    var ok = true;
    if (pane) $$('[required]', pane).forEach(function (el) { if (!String(el.value || '').trim()) { ui.err[el.name] = 'مطلوب.'; ok = false; } });
    if (cur === 1) {
      var em = snap.email || '';
      if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { ui.err.email = 'اكتب إيميل صح.'; ok = false; }
      if (snap.password && String(snap.password).length < 6) { ui.err.password = '6 حروف أو أرقام على الأقل.'; ok = false; }
      if (snap.password !== snap.password2) { ui.err.password2 = 'كلمتين السر مش زي بعض.'; ok = false; }
    }
    if (cur === 2 && !(ui.wizStages || []).length) { ui.err.stages = 'اكتب مرحلة واحدة على الأقل، واضغط +.'; ok = false; }
    if (cur === 3 && !snap['t-photo']) { ui.err['t-photo'] = 'ارفع صورتك.'; ok = false; }
    if (cur === 6 && !ui.receiptFile) { ui.err.receipt = 'ارفع صورة التحويل.'; ok = false; }
    ui.draft = Object.assign({}, ui.draft || {}, snap);
    if (!ok) { render(); toast('كمّل الحقول المطلوبة'); return true; }
    ui.wizStep = dcur + 1; render(); return true;
  }
  if (act === 's-more') { studentMoreSheet(); return true; }
  if (act === 'parent-logout') { logout('#/parent/login'); return true; }
  if (act === 'sw-next') {
    var sf = document.querySelector('form[data-form=student-signup]');
    var scur = ui.swStep || 1;
    var spane = sf ? sf.querySelector('[data-step="' + scur + '"]') : null;
    var ssnap = {};
    if (sf) $$('input,select,textarea', sf).forEach(function (el) { if (el.name && el.type !== 'file' && !((el.type === 'radio' || el.type === 'checkbox') && !el.checked)) ssnap[el.name] = el.value; });
    var sok = true;
    if (spane) $$('[required]', spane).forEach(function (el) { if (!String(el.value || '').trim()) { ui.err[el.name] = 'مطلوب.'; sok = false; } });
    if (scur === 1) {
      if (ssnap.phone && !phoneOk(ssnap.phone)) { ui.err.phone = 'رقم مصري صحيح، 11 رقم.'; sok = false; }
      if (ssnap.guardianPhone && !phoneOk(ssnap.guardianPhone)) { ui.err.guardianPhone = 'رقم مصري صحيح، 11 رقم.'; sok = false; }
    }
    /* the photo is optional: a profile picture blocks nobody */
    var wTeach = getTeacher(sf ? (sf.querySelector('[name="teacherId"]') || {}).value : '');
    var wProof = !!((wTeach && wTeach.collect || {}).proof);
    if (wProof && scur === 5 && !ssnap.payShot) { ui.err.payShot = 'ارفع صورة التحويل.'; sok = false; }
    if (wProof && scur === 5 && !ssnap.payFrom) { ui.err.payFrom = 'اكتب الاسم اللي بتحوّل منه.'; sok = false; }
    ui.draft = Object.assign({}, ui.draft || {}, ssnap);
    if (!sok) { render(); toast('كمّل الحقول المطلوبة'); return true; }
    var sq = regSeq(getTeacher(sf ? (sf.querySelector('[name="teacherId"]') || {}).value : ''));
    ui.swStep = sq[Math.min(sq.length - 1, sq.indexOf(scur) + 1)] || 5;
    render(); return true;
  }
  if (act === 'sw-back') {
    var sfb = document.querySelector('form[data-form=student-signup]');
    var sqb = regSeq(getTeacher(sfb ? (sfb.querySelector('[name="teacherId"]') || {}).value : ''));
    var ib = sqb.indexOf(ui.swStep || 1);
    ui.swStep = sqb[Math.max(0, ib - 1)] || 1;
    render(); return true;
  }
  if (act === 'wiz-back') { ui.wizStep = Math.max(1, (ui.wizStep || 1) - 1); render(); return true; }
  if (act === 'pending-proof') {
    var pt = getTeacher(sess && sess.id);
    if (!pt) return true;
    var sub = pt.pay && pt.pay.sub ? pt.pay.sub : null;
    if (!ui.receiptFile) { toast('ارفع صورة التحويل الأول'); return true; }
    if (!sub || !sub.proofPath) { toast('مفيش طلب دفع متسجل على الحساب ده. كلّمنا على واتساب.'); return true; }
    sbUpload('transfer-proofs/' + sub.proofPath, ui.receiptFile).then(function (ok) {
      if (!ok) { toast('الرفع ماحصلش، جرّب تاني'); return; }
      return sbRest('rpc/attach_request_proof', 'POST', { p_request_id: sub.requestId }).then(function (r) {
        if (r.ok) { sub.status = 'paid'; saveDB(); toast('وصلنا الإثبات، ومستنيين المراجعة'); render(); }
        else { toast('الرفع تم بس التسجيل ماحصلش، جرّب تاني'); }
      });
    });
    return true;
  }
  if (act === 'wiz-stage-add') {
    var si = document.getElementById('wiz-stage-input');
    var sv = si ? String(si.value || '').trim() : '';
    if (!sv) { toast('اكتب اسم المرحلة الأول'); return true; }
    ui.wizStages = (ui.wizStages || []).concat([sv]);
    if (ui.draft) ui.draft.stages = ui.wizStages.join('|');
    render(); return true;
  }
  if (act === 'wiz-stage-del') {
    var ix2 = Number(el.getAttribute('data-i'));
    ui.wizStages = (ui.wizStages || []).filter(function (_, k) { return k !== ix2; });
    if (ui.draft) ui.draft.stages = ui.wizStages.join('|');
    render(); return true;
  }
  if (act === 'plan-pick') { ui.planPick = id; go('#/teacher/settings'); render(); return true; }
  if (act === 'plan-cancel') { ui.planPick = null; render(); return true; }
  if (act === 'pay-confirm' || act === 'pay-reject') {
    var pr = null;
    (db.payReqs || []).forEach(function (r) { if (r.id === id) pr = r; });
    if (!pr || ui.payBusy) return true;
    var tp = getTeacher(sess.id);
    var wasStatus = pr.status, wasDecided = pr.decidedAt;
    pr.status = act === 'pay-confirm' ? 'confirmed' : 'declined';
    pr.decidedAt = nowISO();
    var pst = getStudent(pr.studentId);
    var wasBlocked = pst ? pst.blocked : null;
    if (pst) pst.blocked = (act === 'pay-reject');
    saveLocalOnly(); ui.payBusy = true; render();
    /* the decision only stands once the database took it */
    sbRest('payment_requests?on_conflict=id', 'POST', [payRowOf(tp, pr)], { Prefer: 'resolution=merge-duplicates' })
      .then(function (res) {
        ui.payBusy = false;
        if (res && res.ok) {
          saveDB();
          toast(act === 'pay-confirm' ? 'الدفع اتأكد' : 'الدفع اترفض');
          render(); return;
        }
        pr.status = wasStatus; pr.decidedAt = wasDecided;
        if (pst) pst.blocked = wasBlocked;
        saveLocalOnly();
        toast('القرار مش اتحفظ على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : '') + ' — جرب تاني');
        render();
      });
    return true;
  }
  if (act === 'stage-del') {
    var t9 = getTeacher(sess.id);
    var ix = el.getAttribute('data-i');
    var _stg = stageList(t9)[Number(ix)] || '';
    t9.stages = stageList(t9).filter(function (_, i) { return String(i) !== String(ix); });
    saveDB(); toast('المرحلة «' + _stg + '» اتشالت'); render(); return true;
  }
  if (act === 'req-accept') {
    var rgSel = document.getElementById('rg-' + id);
    acceptRequest(id, rgSel ? rgSel.value : '');
    return true;
  }
  if (act === 'req-decline') { declineRequest(id); return true; }
  if (act === 'copy-att') {
    var lid2 = el.getAttribute('data-lesson');
    var lsn = getLesson(lid2);
    if (!lsn) return true;
    var prev = db.lessons.filter(function (l) {
      return l.teacherId === lsn.teacherId && l.groupId === lsn.groupId && parseTS(l.startsAt) < parseTS(lsn.startsAt);
    }).sort(function (a, b) { return byDate(b.startsAt, a.startsAt); })[0];
    if (!prev) { toast('مفيش حصة سابقة في المرحلة دي'); return true; }
    var n = 0;
    groupStudents(lsn.groupId).forEach(function (st) {
      var a = attendanceFor(prev.id, st.id);
      if (!a) return;
      var cur = attendanceFor(lsn.id, st.id);
      if (cur) { cur.status = a.status; cur.at = nowISO(); }
      else db.attendance.push({ id: uuidv4(), lessonId: lsn.id, studentId: st.id, status: a.status, at: nowISO() });
      n++;
    });
    saveDB();
    toast(n ? 'اتنسخ حضور ' + n + ' طالب من «' + prev.title + '»' : 'مفيش حضور مسجل في الحصة السابقة');
    render();
    return true;
  }
  if (act === 'lesson-filter') { ui.lessonFilter = el.getAttribute('data-kind'); render(); return true; }
  return false;
}

/* ---------- changes ---------- */

function onChange(e) {
  var el = e.target;
  if (el && el.matches && el.matches('[data-act="gw-provider"]')) {
    ui.gwProvider = el.value;
    ui.gwTest = null;
    render();
    return;
  }

  /* a package is picked from a select, so the change event carries the action */
  if (el && el.matches && el.matches('[data-act="h-move"]')) {
    var hMove = (db.handouts || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (hMove) {
      hMove.folderId = el.value || '';
      hMove.folderName = folderNameOf(getTeacher(sess.id), hMove.folderId);
      saveDB(); toast(hMove.folderId ? 'اتنقلت للفولدر' : 'بقت من غير فولدر'); render();
    }
    return;
  }

  if (el && el.matches && el.matches('[data-act="pkg-assign"]')) {
    var stuA2 = getStudent(el.getAttribute('data-id')), pkgA2 = el.value || '';
    if (stuA2) {
      var same2 = stuA2.pkgId === pkgA2;
      if (!same2) pkgStart(stuA2, pkgA2);
      if (pkgA2) { stuA2.plan = 'package'; stuA2.state = 'active'; }
      saveDB();
      toast(pkgA2 ? (same2 ? 'الطالب على الباقة دي بالفعل' : 'الطالب بقى على الباقة، والرصيد بدأ من أولها') : 'الطالب خرج من الباقة');
      render();
    }
    return;
  }

  if (el.matches('select[name="certStudent"],select[name="certCourse"],select[name="certKind"]')) {
    ui[el.getAttribute('name')] = el.value;
    var ct2 = getTeacher(sess.id);
    var cs2 = getStudent(ui.certStudent || (myStudents(ct2.id)[0] || {}).id);
    drawCert(ct2, cs2, ui.certCourse || (cs2 && cs2.grade) || '', ui.certKind || 'إتمام');
    return;
  }

  if (el.matches('[data-receipt]')) {
    var rc = el.files && el.files[0];
    if (!rc) return;
    if (rc.size > 8 * 1024 * 1024) { toast('الملف كبير، خليه أقل من 8 ميجا'); return; }
    ui.receiptFile = rc;
    var nm = document.getElementById('wiz-receipt-name');
    if (nm) nm.textContent = 'الملف جاهز: ' + rc.name;
    toast('الملف جاهز');
    return;
  }

  if (el.matches('[data-act="phone-toggle"]')) {
    var pt = getTeacher(sess && sess.id);
    if (pt) {
      if (el.checked && !phoneOk(pt.phone)) { el.checked = false; toast('حط رقم موبايل صحيح الأول في «بياناتك»'); return; }
      pt.showPhone = !!el.checked; pt.phonePromptSeen = true; saveDB();
      toast(el.checked ? 'الرقم ظاهر على صفحتك دلوقتي' : 'الرقم اتشال من صفحتك'); render();
    }
    return;
  }

  if (el.matches('[data-paylogo]')) {
    var pk = el.getAttribute('data-paylogo');
    var pf2 = el.files && el.files[0];
    if (!pf2) return;
    if (pf2.size > 3 * 1024 * 1024) { toast('الملف كبير، خليه أقل من 3 ميجا'); return; }
    readLogoFile(pf2, function (url) {
      var tp4 = getTeacher(sess.id);
      tp4.collect = tp4.collect || {};
      tp4.collect[pk] = tp4.collect[pk] || {};
      tp4.collect[pk].logo = url;
      saveDB(); toast('الشعار اتحفظ'); render();
    });
    return;
  }

  if (el.matches('[data-img]')) {
    var key = el.getAttribute('data-img');
    var file = el.files && el.files[0];
    if (!file) return;
    readImageFile(file, 420, function (url) {
      var hidden = $('#' + key + '-val');
      var prev = $('#' + key + '-preview');
      if (hidden) hidden.value = url;
      if (prev) { prev.src = url; prev.style.display = 'block'; }
      if (el.previousElementSibling && el.previousElementSibling.tagName === 'LABEL') el.previousElementSibling.textContent = 'غيّر الصورة';
      toast('الصورة جاهزة');
    });
    return;
  }

  if (el.matches('[data-proof]')) {
    var pf = el.files && el.files[0];
    if (!pf) return;
    if (!/^image\//.test(pf.type || '')) { toast('ارفع صورة التحويل نفسها، مش ملف.'); return; }
    /* the picture is shrunk on a canvas, which takes a moment on a phone: the
       file is kept so the submit can finish the job if he presses it right away */
    ui.proofFile = pf;
    ui.proofShot = null;
    var hidden0 = $('#payShot-val');
    if (hidden0) hidden0.value = 'proof';
    var nm0 = $('#payShot-name');
    if (nm0) nm0.textContent = 'بنجهّز صورة التحويل…';
    readImageFile(pf, 1000, function (url) {
      ui.proofShot = url;
      if (nm0) nm0.textContent = 'صورة التحويل جاهزة · بتوصل للمدرس مع الطلب';
      toast('صورة التحويل جاهزة');
    });
    return;
  }

  if (el.form && el.form.getAttribute('data-form') === 'work-new') {
    if (el.name === 'qcount') {
      var nQc = Math.floor(Number(el.value));
      if (isFinite(nQc) && nQc >= 1) syncQCards(el.form, Math.min(nQc, 100));
      return;
    }
    if (el.name === 'type') {
      var box = el.form.querySelector('[data-when-type]');
      if (box) box.hidden = el.value !== 'electronic';
      return;
    }
  }
  if (el.matches('[data-file]')) {
    var slot = el.getAttribute('data-file');
    var f = el.files && el.files[0];
    if (!f) return;
    storeFile(f, function (id, rec) {
      var hidden = $('#' + slot + '-val');
      var name = $('#' + slot + '-name');
      if (hidden) hidden.value = id;
      if (name) name.textContent = rec.name + ' · ' + fmtSize(rec.size);
      toast('الملف اترفع');
    });
    return;
  }

  if (el.matches('[data-import]')) {
    var fi = el.files && el.files[0];
    if (!fi) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var parsed = JSON.parse(fr.result);
        if (!parsed || !parsed.v || !parsed.teachers) throw new Error('bad');
        db = parsed; saveDB(); toast('البيانات اترجعت'); render();
      } catch (err) { toast('الملف مش نسخة صالحة من بيانات النظام.'); }
    };
    fr.readAsText(fi);
    return;
  }

  if (el.name === 'lessonId' && el.form && el.form.getAttribute('data-form') === 'pick-lesson') {
    go('#/teacher/attendance/' + el.value); return;
  }
  if (el.name === 'workId' && el.form && el.form.getAttribute('data-form') === 'pick-work') {
    ui.gradeId = el.value; render(); return;
  }
  if (el.name === 'videoSource' && el.form) {
    $$('[data-when]', el.form).forEach(function (b) {
      var w = b.getAttribute('data-when');
      if (w === 'youtube' || w === 'upload') b.hidden = (w !== el.value);
    });
    return;
  }
  if (el.name === 'qtype' && el.form && el.form.getAttribute('data-form') === 'add-q') {
    ui.qtype = el.value;
    $$('[data-when]', el.form).forEach(function (b) { var w = b.getAttribute('data-when'); if (w === 'mcq' || w === 'tf' || w === 'short' || w === 'long') b.hidden = w !== el.value; });
    $$('.qtype-card', el.form).forEach(function (c) { var i = c.querySelector('input[name="qtype"]'); if (i) c.classList.toggle('on', i.value === el.value); });
    return;
  }
  if (el.name === 'paidMode' && el.form && el.form.getAttribute('data-form') === 'lesson') {
    $$('[data-when="paid"]', el.form).forEach(function (b) { b.hidden = el.value !== 'paid'; });
    $$('.kind-card', el.form).forEach(function (c) { var i = c.querySelector('input[name="paidMode"]'); if (i) c.classList.toggle('on', i.value === el.value); });
    return;
  }
  if (el.name === 'kind' && el.form && el.form.getAttribute('data-form') === 'lesson') {
    $$('[data-when]', el.form).forEach(function (b) { var w = b.getAttribute('data-when'); if (w === 'youtube' || w === 'upload' || w === 'paid') return; b.hidden = w.split(' ').indexOf(el.value) < 0; });
    $$('.kind-card', el.form).forEach(function (c) { c.classList.toggle('on', c.querySelector('input').value === el.value); });
    return;
  }
  if (el.name === 'targetMode') {
    var tf = el.form;
    $$('[data-when]', tf).forEach(function (b) { b.hidden = b.getAttribute('data-when').split(' ').indexOf(el.value) < 0; });
    $$('.qtype-card', tf).forEach(function (c) { var i = c.querySelector('input'); if (i) c.classList.toggle('on', i.value === el.value); });
    return;
  }
  if (el.name === 'qtype') {
    var form = el.form;
    $$('[data-when]', form).forEach(function (b) { b.hidden = b.getAttribute('data-when').split(' ').indexOf(el.value) < 0; });
    $$('.qtype-card', form).forEach(function (c) { var i = c.querySelector('input'); if (i) c.classList.toggle('on', i.value === el.value); });
    return;
  }
  if (el.getAttribute('data-act') === 'set-pack') {
    var t = getTeacher(sess.id);
    if (t) { t.package = el.value; saveDB(); toast('الباقة اتغيرت لـ ' + packName(el.value)); }
    return;
  }
}

function paintErrors(form) {
  $$('.err', form).forEach(function (n) { n.parentNode.removeChild(n); });
  Object.keys(ui.err).forEach(function (k) {
    var el = form.querySelector('#' + k) || form.querySelector('[name="' + k + '"]');
    var block = el ? el.closest('.field-block') : null;
    if (!block) block = form.querySelector('[data-form-errors]') || form;
    var p = document.createElement('p');
    p.className = 'err';
    p.textContent = ui.err[k];
    block.appendChild(p);
  });
  var first = form.querySelector('.err');
  if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  toast('راجع الحقول المعلّمة');
}

/* ---------- submits ---------- */

function onSubmit(e) {
  var form = e.target;
  if (!form.matches('form[data-form]')) return;
  e.preventDefault();
  var kind = form.getAttribute('data-form');
  var d = readForm(form);
  ui.err = {};

  if (kind === 'teacher-signup') {
    d = Object.assign({}, ui.draft || {}, d);
    var wStages = ui.wizStages || (d.stages ? String(d.stages).split('|').filter(Boolean) : []);
    var code = autoSlug(d.name || '');
    if (!d['t-photo']) ui.err['t-photo'] = 'ارفع صورتك، هي اللي بتظهر للطلبة.';
    if (!d.name || d.name.length < 3) ui.err.name = 'اكتب اسمك كامل.';
    if (!d.subject) ui.err.subject = 'اكتب المادة.';
    if (!wStages.length) ui.err.stages = 'اكتب مرحلة واحدة على الأقل.';
    if (!phoneOk(d.phone)) ui.err.phone = 'رقم مصري صحيح، 11 رقم بيبدأ بـ 010 أو 011 أو 012 أو 015.';
    if (!d.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.email))) ui.err.email = 'اكتب إيميل صح.';
    if (!d.password || d.password.length < 6) ui.err.password = 'كلمة السر 6 حروف أو أرقام على الأقل.';
    if (d.password !== d.password2) ui.err.password2 = 'كلمتين السر مش زي بعض.';
    if (!d.planKey) ui.err.planKey = 'اختار الباقة.';
    if (Object.keys(ui.err).length) {
      ui.draft = d; render(); toast('في حاجة ناقصة، راجع الخطوات'); return;
    }
    hashPass(d.password).then(function (hash) {
      var t = {
        id: uid('t-'), slug: code, name: d.name, subject: d.subject, stage: wStages[0], stages: wStages, bio: d.bio || '',
        email: d.email || '', cover: d['t-cover'] || '',
        pay: { model: 'monthly', perLesson: 0, monthly: 0, term: { from: '', to: '', price: 0 } },
        collect: {
          bank: { v: d.bank || '', holder: d.name },
          instapay: { v: d.instapay || '', holder: d.name },
          wallet: { v: d.wallet || '', holder: d.name },
          fawry: { code: d.fawry || '', holder: d.name }
        },
        plan: { key: d.planKey || 'p30', active: false, period: 'monthly', founding30: false, expiresAt: '' },
        phone: d.phone, photo: d['t-photo'], pass: hash, package: '', stream: '', notify: false, years: d.years || '',
        createdAt: nowISO()
      };
      db.teachers.push(t);
      migrateDB();
      saveDB();
      ui.draft = null; ui.wizStep = 1; ui.wizStages = [];
      sbAuth('signup', { email: sbEmail('t', d.phone), password: d.password }).then(function (r) {
        if (!r.ok || !r.body.access_token) {
          ui.err.login = (r.body && r.body.msg) ? ('مشكلة في إنشاء الحساب: ' + r.body.msg) : 'مشكلة في إنشاء الحساب. جرب تاني.';
          render(); return;
        }
        SB.tok = r.body.access_token; SB.uid = r.body.user.id;
        sbRest('teachers?select=id&slug=eq.' + encodeURIComponent(t.slug)).then(function (sr) {
          if (sr.ok && sr.body && sr.body.length) { t.slug = t.slug + '-' + String(t.phone).slice(-4); }
          return sbRest('teachers?on_conflict=id', 'POST', [{ id: t.id, user_id: SB.uid, name: t.name, phone: t.phone,
            subject: t.subject, slug: t.slug, bio: t.bio || '', years: t.years || '', stage_label: t.stage || '',
            email: t.email || '', plan: sbPlan(t.plan && t.plan.key), data: t }], { Prefer: 'resolution=merge-duplicates' });
        })
          .then(function (r2) { t.serverWarn = !(r2 && r2.ok); saveDB(); return sbEnsureStages(t); })
          .then(function () {
            return submitTeacherPayment(t, d).then(function (pay) {
              if (pay) { t.pay = Object.assign({}, t.pay, pay); saveDB(); }
              login('teacher', t.id, SB.tok, SB.uid);
              ui.flash = t.serverWarn
                ? 'الحساب اتعمل، لكن بياناتك ما اتحفظتش على السيرفر. جرّب «ارفع تاني» من نظرة عامة، ولو حصل تاني كلّمنا على واتساب.'
                : 'حسابك اتعمل، والاشتراك مستني تأكيد التحويل. أول ما نتأكد منه نظامك بيفتح.';
              go('#/teacher/overview');
              return null;
            });
          });
      });
    });
    return;
  }

  if (kind === 'teacher-login') {
    var found = null;
    db.teachers.forEach(function (t) { if (t.phone === d.phone) found = t; });
    if (found && found.demo) {
      hashPass(d.password).then(function (hash) {
        if (hash !== found.pass) { ui.err.login = 'كلمة السر غلط.'; paintErrors(form); return; }
        login('teacher', found.id); go('#/teacher/overview');
      });
      return;
    }
    ui.err.login = 'الدخول بقى بجوجل بس. اضغط زرار جوجل فوق.';
    paintErrors(form);
    return;
  }


  if (kind === 'find-teacher') {
    var code2 = (d.code || '').toLowerCase().replace(/^.*#\/t\//, '');
    if (!teacherBySlug(code2)) { ui.err.code = 'مفيش مدرس بالكود ده.'; paintErrors(form); return; }
    go('#/student/signup?t=' + code2);
    return;
  }

  if (kind === 'student-signup') {
    /* one request per press: a second press while the first is in flight used
       to send a duplicate row and then fail with a raw server error */
    if (ui.signupBusy) { toast('بنبعت طلبك، ثانية واحدة'); return; }
    if (ui.proofFile && !ui.proofShot) {
      var pfw = ui.proofFile;
      toast('بنجهّز صورة التحويل وبعدها بنبعت الطلب');
      readImageFile(pfw, 1000, function (url) {
        ui.proofShot = url; ui.proofFile = null;
        var fw = document.querySelector('form[data-form="student-signup"]');
        if (fw) onSubmit({ target: fw, preventDefault: function () {} });
      });
      return;
    }
    d = Object.assign({}, ui.draft || {}, d);
    var t2d = getTeacher(d.teacherId);
    if (t2d && t2d.demo) {
      d = Object.assign({}, d, { name: 'طالب تجريبي', phone: '01000000000', guardian: 'ولي أمر تجريبي',
        guardianPhone: '01000000000', payFrom: 'محوّل تجريبي', payPhone: '01000000000', payShot: 'f-book', 's-photo': 'img/s-1.jpg' });
      if (!d.password) { d.password = 'demo1234'; d.password2 = 'demo1234'; }
    }
    var t2 = getTeacher(d.teacherId);
    if (!t2) { ui.err.signup = 'مفيش مدرس.'; paintErrors(form); return; }
    var rf2 = regFormOf(t2);
    if (!rf2.name.on) d.name = 'طالب ' + String(d.phone || '').slice(-4);
    if (!rf2.grade.on) d.grade = stageList(t2)[0] || '';
    var needProof = !!((t2.collect || {}).proof);
    if (rf2.name.on && (!d.name || d.name.length < 3)) ui.err.name = 'اكتب اسمك.';
    if (!phoneOk(d.phone)) ui.err.phone = 'رقم مصري صحيح، 11 رقم.';
    if (rf2.email.on && d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.email))) ui.err.email = 'الإيميل مش مظبوط.';
    if (rf2.grade.on && !d.grade) ui.err.grade = 'اختار الصف.';
    if (rf2.guardian.on && (!d.guardian || d.guardian.length < 3)) ui.err.guardian = 'اكتب اسم ولي الأمر.';
    if (rf2.guardianPhone.on && !phoneOk(d.guardianPhone)) ui.err.guardianPhone = 'رقم ولي الأمر لازم يكون رقم مصري صحيح.';
    if (needProof && !d.payShot) ui.err.payShot = 'ارفع صورة التحويل.';
    if (needProof && !d.payFrom) ui.err.payFrom = 'اكتب الاسم اللي بتحوّل منه.';
    db.students.forEach(function (s) { if (s.phone === d.phone && s.teacherId === t2.id) ui.err.phone = 'الرقم ده مسجل قبل كده.'; });
    if (!d.password || String(d.password).length < 6) ui.err.password = 'كلمة السر 6 حروف أو أرقام على الأقل.';
    if (d.password !== d.password2) ui.err.password2 = 'كلمتين السر مش زي بعض.';
    if (Object.keys(ui.err).length) {
      ui.draft = d; render();
      var nf2 = document.querySelector('form[data-form="student-signup"]');
      if (nf2) paintErrors(nf2); else toast('راجع الحقول');
      return;
    }
    var dup = (db.requests || []).some(function (r) { return r.teacherId === t2.id && r.phone === d.phone && r.status === 'pending'; });
    if (dup) { ui.err.signup = 'فيه طلب مبعوت بالرقم ده ومستني رد المدرس.'; ui.draft = d; render(); return; }
    hashPass(d.payPhone || d.phone).then(function (hash) {
      ui.signupBusy = true;
      var afterAuth = function (r) {
        ui.signupBusy = false;
        if (!r.ok || !r.body.access_token) {
          ui.err.signup = 'مش قادرين نعمل حسابك دلوقتي. جرّب تاني، ولو فضلت المشكلة كلّم المدرس.';
          render(); return;
        }
        SB.tok = r.body.access_token; SB.uid = r.body.user.id;
        /* the request is written only once the login exists, so a refused
           registration can never leave a request row behind */
        db.requests.push({
          id: uuidv4(), teacherId: t2.id, name: d.name, phone: d.phone, photo: d['s-photo'] || '',
          email: d.email || '', grade: d.grade, guardian: d.guardian || '', guardianPhone: d.guardianPhone || '',
          pass: '', at: nowISO(), status: 'pending',
          pkg: d.pkg || '', payFrom: d.payFrom || '', payPhone: d.payPhone || '', payTime: d.payTime || '',
          payShot: d.payShot === 'proof' ? '' : (d.payShot || '')
        });
        saveDB(); ui.draft = null; ui.swStep = 1;
        var rq0 = db.requests[db.requests.length - 1];
        /* plain insert: the applicant has no read rights on this table, so an
           upsert would be refused before the row is written */
        sbRest('teacher_registrations', 'POST', [{ id: rq0.id, teacher_id: rq0.teacherId, name: rq0.name,
          phone: rq0.phone, guardian: rq0.guardian || '', guardian_phone: rq0.guardianPhone || '', grade: rq0.grade || '',
          photo_url: rq0.photo || '', status: 'pending', created_at: rq0.at,
          data: { payFrom: rq0.payFrom || '', payPhone: rq0.payPhone || '', payTime: rq0.payTime || '', pkg: rq0.pkg || '',
            email: rq0.email || '', proof: ui.proofShot || '' } }]);
        var st = null;
        db.students.forEach(function (x) { if (x.teacherId === t2.id && x.phone === d.phone) st = x; });
        sbRest('stages?select=id,name&teacher_id=eq.' + t2.id).then(function (sr) {
          var stageId = null;
          (sr.body || []).forEach(function (row) { if (row.name === d.grade) stageId = row.id; });
          var row = { teacher_id: t2.id, user_id: SB.uid, name: d.name, phone: d.phone,
            guardian_phone: d.guardianPhone || '', stage_id: stageId, subscription_state: 'pending',
            data: { grade: d.grade, guardian: d.guardian || '', email: d.email || '', photo: d['s-photo'] || '',
              payShot: d.payShot === 'proof' ? '' : (d.payShot || '') } };
          if (st) row.id = st.id;
          sbRest('students?on_conflict=id', 'POST', [row], { Prefer: 'resolution=merge-duplicates' }).then(function (rr) {
            if (!rr.ok) { ui.err.signup = 'مشكلة في حفظ الطلب: ' + ((rr.body && rr.body.message) || ''); render(); return; }
            ui.proofShot = null;
            go('#/student/requested');
          });
        });
      };
      sbAuth('signup', { email: sbEmail('s', d.phone), password: d.password }).then(function (r) {
        if (r.ok && r.body.access_token) return afterAuth(r);
        /* one phone, one account: if the number already has a login then this is
           not a new student, so no second student row and no second request */
        return sbAuth('token?grant_type=password', { email: sbEmail('s', d.phone), password: d.password }).then(function (r2) {
          ui.signupBusy = false;
          ui.draft = d; ui.swStep = 5;
          ui.err.signup = (r2.ok && r2.body.access_token)
            ? 'فيه حساب على الرقم ده.'
            : 'فيه حساب على الرقم ده.';
          render();
        });
      });
    });
    return;
  }

  if (kind === 'parent-login') {
    var pph = String(d.phone || '').replace(/\D/g, '');
    if (pph.length > 11) pph = pph.replace(/^0*20/, '');
    if (pph.length === 10 && pph.charAt(0) === '1') pph = '0' + pph;
    var pbtn = form.querySelector('button[type=submit]');
    if (pbtn) { pbtn.disabled = true; pbtn.textContent = 'بندخل…'; }
    var pstop = function (msg) {
      if (pbtn) { pbtn.disabled = false; pbtn.textContent = 'دخول'; }
      var box = form.querySelector('.login-note');
      if (!box) { box = document.createElement('div'); box.className = 'login-note warn-line'; form.insertBefore(box, form.firstChild); }
      box.textContent = msg;
      if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    if (!pph || !d.password) { pstop('اكتب رقم الطالب وكلمة السر.'); return; }
    sbAuth('token?grant_type=password', { email: sbEmail('s', pph), password: d.password }).then(function (r) {
      if (!r.ok) { pstop('الرقم أو كلمة السر مش مطابقين.'); return; }
      SB.tok = r.body.access_token; SB.uid = r.body.user.id;
      sbHydrateStudent().then(function (st) {
        if (!st) { pstop('مفيش طالب بالرقم ده على السيرفر.'); return; }
        if (st.state && st.state !== 'active') { pstop('الطالب لسه مستني موافقة المدرس.'); return; }
        login('parent', st.id, SB.tok, SB.uid);
        go('#/parent/home');
      }).catch(function () { pstop('دخلنا، بس الصفحة مش قادرة تجيب بيانات الطالب.'); });
    }).catch(function () { pstop('النت قطع. جرّب تاني.'); });
    return;
  }

  if (kind === 'student-login') {
    /* +20, 0020, spaces: the login is built from the digits only, so clean the
       number here instead of failing a login he typed correctly */
    var phn = String(d.phone || '').replace(/\D/g, '');
    if (phn.length > 11) phn = phn.replace(/^0*20/, '');
    if (phn.length === 10 && phn.charAt(0) === '1') phn = '0' + phn;
    d.phone = phn;
    var lbtn = form.querySelector('button[type=submit]');
    if (lbtn) { lbtn.disabled = true; lbtn.textContent = 'بندخل…'; }
    var lstop = function (msg) {
      if (lbtn) { lbtn.disabled = false; lbtn.textContent = 'دخول'; }
      /* a faint hint under a field reads as nothing happened: put the reason in
         a bordered line at the top of the form and bring it into view */
      ui.err.login = msg; paintErrors(form);
      var lbox = form.querySelector('.login-note');
      if (!lbox) { lbox = document.createElement('div'); lbox.className = 'login-note warn-line'; form.insertBefore(lbox, form.firstChild); }
      lbox.textContent = msg;
      if (lbox.scrollIntoView) lbox.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    var lold = form.querySelector('.login-note');
    if (lold) lold.parentNode.removeChild(lold);
    if (!phn) { lstop('اكتب رقم الموبايل اللي سجلت بيه.'); return; }
    if (!d.password) { lstop('اكتب كلمة السر.'); return; }
    var st2 = null;
    db.students.forEach(function (s) { if (s.phone === d.phone) st2 = s; });
    if (st2 && st2.pass) {
      hashPass(d.password).then(function (hash) {
        if (hash !== st2.pass && hash !== st2.pin) { lstop('كلمة السر غلط.'); return; }
        login('student', st2.id); go('#/student/home');
      });
      return;
    }
    sbAuth('token?grant_type=password', { email: sbEmail('s', d.phone), password: d.password }).then(function (r) {
      if (!r.ok) {
        var why = (r.body && (r.body.error_description || r.body.msg || r.body.error)) || '';
        lstop(/invalid/i.test(why)
          ? 'الرقم أو كلمة السر مش مطابقين. لو لسه مسجلتش، سجّل من صفحة المدرس الأول.'
          : ('مش قادرين ندخلك دلوقتي' + (why ? ': ' + why : '. جرّب تاني.')));
        return;
      }
      SB.tok = r.body.access_token; SB.uid = r.body.user.id;
      sbHydrateStudent().then(function (st) {
        if (!st) { lstop('الحساب موجود بس لسه مستني موافقة المدرس، أو بياناتك مش متسجلة على السيرفر.'); return; }
        if (st.state && st.state !== 'active') { lstop('طلبك لسه عند المدرس. هتقدر تدخل لما يقبله.'); return; }
        login('student', st.id, SB.tok, SB.uid); go('#/student/home');
      }).catch(function () { lstop('دخلت، بس الصفحة مش قادرة تجيب بياناتك. جرّب تحدّث.'); });
    }).catch(function () { lstop('النت قطع. جرّب تاني.'); });
    return;
  }
  if (kind === 'lesson') {
    if (planPublishBlocked(getTeacher(sess.id))) { toast('النشر مقفول: التجربة أو الاشتراك خلص. طلبتك القديمة زي ما هي — جدّد من الإعدادات أو كلّمنا على واتساب.'); return; }
    var t3 = getTeacher(sess.id);
    if (!d.title) ui.err.title = 'اكتب عنوان الحصة.';
    var grps = myGroups(t3.id);
    if (grps.length && (!d.groupId || !getGroup(d.groupId))) ui.err.groupId = 'اختار المرحلة.';
    if (!d.startsAt) ui.err.startsAt = 'حدد الميعاد.';
    if (!d.kind) ui.err.kind = 'اختار نوع الحصة.';
    if (d.kind === 'live' && !d.streamUrl) ui.err.streamUrl = 'حصة أونلاين محتاجة لينك بث.';
    if (d.streamUrl && !/^https?:\/\/[^\s.]+\.[^\s]+/i.test(String(d.streamUrl))) ui.err.streamUrl = 'اللينك لازم يبدأ بـ https:// ويكون رابط كامل.';
    if (d.kind === 'centre' && !d.location) ui.err.location = 'اكتب مكان المركز.';
    if (Object.keys(ui.err).length) { render(); toast('كمّل الحقول'); return; }
    var payload = {
      teacherId: t3.id, title: d.title, groupId: d.groupId, kind: d.kind,
      startsAt: fromDTLocal(d.startsAt), duration: Number(d.duration || 60), desc: d.desc || '',
      streamUrl: d.streamUrl || '', videoUrl: d.videoUrl || '', location: d.location || '', cover: d['l-cover'] || '',
      mapUrl: d.mapUrl || '', trial: false, capacity: Number(d.capacity || 0),
      paidMode: d.paidMode === 'paid' ? 'paid' : 'sub',
      audience: d.audience || 'all',
      payMethods: [].slice.call(form.querySelectorAll('[name="payMethod"]:checked')).map(function (x) { return x.value; }),
      publishAt: d.publishAt ? fromDTLocal(d.publishAt) : '',
      videoSource: d.videoSource || 'youtube', videoFileId: d.videoFileId || '',
      handoutId: d.handoutId || '', bookId: d.bookId || '',
      price: (d.paidMode === 'paid' && Number(d.price) > 0) ? Number(d.price) : 0
    };
    if (!payload.id) payload.id = ui.editId || uid('l-');
    if (!payload.createdAt) payload.createdAt = nowISO();
    /* the lesson exists only once the database has it: a save that never reached the
       server must not read as saved, which is what made "بترفع" look true and be false */
    var lrow = { id: payload.id, teacher_id: t3.id, stage_id: sbStageId(t3, payload.groupId) || null,
      title: payload.title, kind: payload.kind || 'live', is_trial: !!payload.trial,
      publish_at: payload.publishAt || payload.startsAt || nowISO(),
      duration_s: Math.round((Number(payload.duration) || 60) * 60),
      video_url: payload.streamUrl || '', data: payload };
    var landLesson = function () {
      if (ui.editId) {
        var ex = getLesson(ui.editId);
        if (ex) { Object.keys(payload).forEach(function (k) { ex[k] = payload[k]; }); }
      } else {
        db.lessons.push(payload);
      }
      var lf = payload.handoutId ? getFile(payload.handoutId) : null;
      if (lf) {
        var alreadyHd = (db.handouts || []).some(function (h) { return h.fileId === payload.handoutId; });
        if (!alreadyHd) {
          db.handouts.push({ id: uid('hd-'), teacherId: t3.id, title: (payload.title || 'ورقة حصة'), groupId: payload.groupId || '',
            folderId: '', folderName: '', fileId: payload.handoutId, fileUrl: lf.url || lf.dataUrl || '',
            fileName: lf.name || '', fileSize: lf.size || 0, at: nowISO() });
        }
      }
      var stored = saveDB();
      ui.compose = null; ui.editId = null; render();
      toast(stored ? 'الحصة اتحفظت' : 'الحصة اتحفظت على السيرفر، بس مساحة الجهاز امتلت — امسح ملف كبير من الإعدادات.');
    };
    if (!(SB && SB.tok)) { landLesson(); return; }
    sbRest('lessons?on_conflict=id', 'POST', [lrow], { Prefer: 'resolution=merge-duplicates' }).then(function (res) {
      if (res && res.ok) { landLesson(); return; }
      ui.err.title = 'الحصة ما اتحفظتش على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : '') + '. جرّب تاني.';
      render(); toast('الحصة ما اتحفظتش');
    }).catch(function () {
      ui.err.title = 'مفيش اتصال بالسيرفر — الحصة ما اتحفظتش. جرّب تاني.';
      render(); toast('الحصة ما اتحفظتش');
    });
    return;
  }

  if (kind === 'work-new') {
    if (planPublishBlocked(getTeacher(sess.id))) { toast('النشر مقفول: التجربة أو الاشتراك خلص. طلبتك القديمة زي ما هي — جدّد من الإعدادات أو كلّمنا على واتساب.'); return; }
    var wk = form.getAttribute('data-kind');
    var t4 = getTeacher(sess.id);
    var workLessonId = d.lessonId || '';
    var tmode = d.targetMode || 'stage';
    var tstudents = [].slice.call(form.querySelectorAll('[name="targetStudent"]:checked')).map(function (x) { return x.value; });
    if (!d.title) ui.err.title = 'اكتب العنوان.';
    if (tmode === 'stage' && !d.stage) ui.err.stage = 'اختار المرحلة.';
    if (tmode === 'students' && !tstudents.length) ui.err.targets = 'اختار طالب واحد على الأقل.';
    if (!d.opensAt) ui.err.opensAt = 'حدد وقت الفتح.';
    if (!d.dueAt) ui.err.dueAt = 'حدد وقت القفل.';
    if (d.opensAt && d.dueAt && parseTS(d.dueAt) <= parseTS(d.opensAt)) ui.err.dueAt = 'القفل لازم يكون بعد الفتح.';
    if (d.type === 'paper' && !d.paperFileId) ui.err.paperFileId = 'ارفع ورقة الامتحان الممسوحة.';
    if (Object.keys(ui.err).length) { render(); toast('كمّل الحقول'); return; }
    var builtQs = [];
    if (d.type === 'electronic') {
      var qCards = [].slice.call(form.querySelectorAll('#qcards [data-qcard]'));
      var qn = qCountValue(d.qcount);
      for (var ci = 0; ci < qCards.length; ci++) {
        var nCard = Number(qCards[ci].getAttribute('data-qcard')) || 0;
        if (nCard > qn) qn = nCard;
      }
      for (var qi = 1; qi <= qn; qi++) {
        var tsel = form.querySelector('[name="qtype-' + qi + '"]');
        var qtxt = String(d['qtext-' + qi] || '').trim();
        if (!tsel || !qtxt) continue; /* an empty card is an unused slot, not a mistake */
        var qt = tsel.value;
        var qq = { id: uuidv4(), text: qtxt, points: 1 };
        if (qt === 'blank') qq.type = 'fill';
        else if (qt === 'mcq') {
          qq.type = 'mcq'; qq.choices = [];
          for (var oi = 1; oi <= 30; oi++) {
            var ov = String(d['qopt-' + qi + '-' + oi] || '').trim();
            if (ov) qq.choices.push(ov);
          }
          if (qq.choices.length < 2) { ui.err.title = 'سؤال الاختيار ' + qi + ' محتاج اختيارين على الأقل.'; render(); toast('ناقص اختيارات'); return; }
        } else if (qt === 'tf') { qq.type = 'tf'; qq.answer = String(d['qtf-' + qi] || 'true') === 'false' ? 'false' : 'true'; }
        else { qq.type = 'essay'; }
        builtQs.push(qq);
      }
      if (!builtQs.length) { ui.err.title = 'اكتب سؤال واحد على الأقل، أو خلّي النوع ورقي.'; render(); toast('مفيش أسئلة'); return; }
    }
    var item = {
      id: uid(wk === 'exam' ? 'e-' : 'h-'), teacherId: t4.id, groupId: '', title: d.title, type: d.type,
      target: { mode: tmode, groupId: '', stage: tmode === 'stage' ? (d.stage || '') : '', studentIds: tmode === 'students' ? tstudents : [] },
      release: d.release || 'review', paperMax: Number(d.paperMax || 0),
      desc: d.desc || '', opensAt: fromDTLocal(d.opensAt), dueAt: fromDTLocal(d.dueAt),
      published: false, paperFileId: d.paperFileId || '', paperUrl: answerUrl(d.paperFileId || ''),
      questions: builtQs, createdAt: nowISO(),
      lessonId: workLessonId
    };
    if (wk === 'exam') db.exams.push(item); else db.homeworks.push(item);
    saveLocalOnly();
    var prevCompose = ui.compose;
    ui.compose = null; render();
    var stageName = (item.target && item.target.stage) || '';
    var rowWk = wk === 'exam'
      ? { id: item.id, teacher_id: t4.id, stage_id: sbStageId(t4, stageName), title: item.title,
          mode: item.type || 'electronic', marking: item.release || 'review', total_marks: 0,
          publish_at: item.opensAt || item.createdAt || nowISO(), due_at: item.dueAt || null, data: item }
      : { id: item.id, teacher_id: t4.id, stage_id: sbStageId(t4, stageName), title: item.title,
          body: item.desc || '', due_at: item.dueAt || null, data: item };
    /* the exam only exists once the database has it */
    sbRest((wk === 'exam' ? 'exams' : 'homework') + '?on_conflict=id', 'POST', [rowWk], { Prefer: 'resolution=merge-duplicates' })
      .then(function (res) {
        if (res && res.ok) {
          saveDB();
          go('#/teacher/' + (wk === 'exam' ? 'exams' : 'homework') + '/' + item.id);
          return;
        }
        if (wk === 'exam') db.exams = db.exams.filter(function (x) { return x.id !== item.id; });
        else db.homeworks = db.homeworks.filter(function (x) { return x.id !== item.id; });
        ui.compose = prevCompose;
        ui.err = { title: 'مش اتحفظ على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : '') + '. اكتبه تاني وجرب.' };
        saveLocalOnly(); render();
        toast('ال' + (wk === 'exam' ? 'امتحان' : 'واجب') + ' مش اتحفظ على السيرفر — جرب تاني');
      });
    return;
  }

  if (kind === 'add-q') {
    var kindQ = form.getAttribute('data-kind');
    var wid = form.getAttribute('data-id');
    var work = kindQ === 'exam' ? getExam(wid) : getHw(wid);
    if (!work) return;
    if (!d.qtext) ui.err.q = 'اكتب نص السؤال.';
    var pts = Number(d.points || 1);
    if (!pts || pts <= 0) ui.err.q = 'الدرجة لازم تكون رقم أكبر من صفر.';
    var q = { id: uid('q-'), type: d.qtype, text: d.qtext, points: pts, answer: '' };
    if (d.qtype === 'mcq') {
      var raw = [d.c1, d.c2, d.c3, d.c4, d.c5];
      var picked = Number(d.answer || 0);
      var ch = [], map = [];
      raw.forEach(function (x, ix) { if (x && x.trim()) { ch.push(x.trim()); map.push(ix); } });
      if (ch.length < 2) ui.err.q = 'محتاج اختيارين على الأقل.';
      else if (map.indexOf(picked) < 0) ui.err.q = 'علّم على الإجابة الصح من الاختيارات اللي كتبتها.';
      else { q.choices = ch; q.answer = map.indexOf(picked); }
    }
    if (d.qtype === 'tf') q.answer = d.tfanswer === 'true';
    if (d.qtype === 'long' && d.lmodel && String(d.lmodel).trim()) q.answer = String(d.lmodel).trim();
    if (d.qtype === 'short' || d.qtype === 'fill') {
      var acc = [d.acc1, d.acc2, d.acc3].filter(function (x) { return x && String(x).trim(); }).map(function (x) { return String(x).trim(); });
      if (!acc.length) ui.err.q = 'اكتب إجابة مقبولة واحدة على الأقل.';
      else { q.accepted = acc; q.answer = acc[0]; }
    }
    if (Object.keys(ui.err).length) { render(); toast('راجع السؤال'); return; }
    work.questions.push(q);
    ui.mcqN = 2; ui.err = {};
    saveDB(); toast('السؤال اتضاف — ضيف اللي بعده'); render();
    return;
  }

  if (kind === 'student-group') {
    var sgid = form.getAttribute('data-id');
    var sg = getStudent(sgid);
    var sgT = getTeacher(sess.id);
    if (!sg || !sgT || sg.teacherId !== sgT.id) return;
    if (!d.groupId || !getGroup(d.groupId)) { toast('اختار المرحلة.'); return; }
    sg.grade = d.groupId;
    saveDB();
    toast('اتنقل لـ ' + ((getGroup(d.groupId) || {}).name || 'المرحلة'));
    render(); return;
  }

  if (kind === 'staff-save') {
    var tS = getTeacher(sess.id);
    if (d.sname && d.sname.length < 3) ui.err.sname = 'اكتب اسم المساعد.';
    if (d.sphone && !phoneOk(d.sphone)) ui.err.sphone = 'رقم مصري صحيح، 11 رقم.';
    if (Object.keys(ui.err).length) { render(); toast('راجع الحقول'); return; }
    tS.assistant = { name: d.sname || '', phone: d.sphone || '' };
    saveDB(); toast('بيانات المساعد اتحفظت'); render(); return;
  }

  if (kind === 'perms-save') {
    var tP = getTeacher(sess.id);
    var keys = ['students', 'exams', 'messages', 'payments', 'reports'];
    var perms = {};
    keys.forEach(function (k) { perms[k] = form.querySelector('[name="perm-' + k + '"]').checked; });
    tP.perms = perms;
    saveDB(); toast('الصلاحيات اتحفظت'); render(); return;
  }

  if (kind === 'staff-add') {
    var tS = getTeacher(sess.id);
    var mail = String(d.semail || '').trim().toLowerCase();
    if (!d.smname || String(d.smname).trim().length < 3) ui.err.smname = 'اكتب اسمه.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) ui.err.semail = 'اكتب إيميل صح، هو اللي هيخش بيه.';
    if (Object.keys(ui.err).length) { render(); return; }
    var role = d.srole || 'assistant';
    var preset = role === 'manager' ? { students: true, exams: true, messages: true, payments: true, reports: true }
      : role === 'accountant' ? { students: false, exams: false, messages: false, payments: true, reports: true }
      : { students: true, exams: true, messages: true, payments: false, reports: false };
    sbRest('staff_members', 'POST', [{ teacher_id: tS.id, name: String(d.smname).trim(), email: mail, role: role, perms: preset, status: 'active' }])
      .then(function (r) {
        if (!r || !r.ok) { toast(r && r.status === 409 ? 'الإيميل ده في الفريق بالفعل' : 'مقدرناش نضيفه، جرّب تاني'); return; }
        toast('اتضاف للفريق');
        loadStaff(tS.id);
      });
    return;
  }

  if (kind === 'staff-perms') {
    var memberId = form.getAttribute('data-id');
    var staffPerms = {};
    ['students', 'exams', 'messages', 'payments', 'reports'].forEach(function (k) {
      staffPerms[k] = !!form.querySelector('[name="sp-' + k + '"]').checked;
    });
    sbRest('staff_members?id=eq.' + encodeURIComponent(memberId), 'PATCH', { perms: staffPerms }).then(function (r) {
      toast(r && r.ok ? 'الصلاحيات اتحفظت' : 'مقدرناش نحفظ، جرّب تاني');
      loadStaff(sess.id);
    });
    return;
  }

  if (kind === 'support-add') {
    var tSup = getTeacher(sess.id);
    if (!d.stopic) ui.err.stopic = 'اختار نوع المشكلة.';
    if (!d.sbody || d.sbody.length < 10) ui.err.sbody = 'اكتب المشكلة في سطرين على الأقل.';
    if (Object.keys(ui.err).length) { render(); toast('كمّل الحقول'); return; }
    if (!db.support) db.support = [];
    db.support.push({ id: uid('sup-'), teacherId: tSup.id, topic: d.stopic, body: d.sbody, at: nowISO(), status: 'open' });
    saveDB(); toast('وصلتنا، هنرد عليك على واتساب'); render(); return;
  }

  if (kind === 'handout-add') {
    if (planPublishBlocked(getTeacher(sess.id))) { toast('النشر مقفول: التجربة أو الاشتراك خلص. طلبتك القديمة زي ما هي — جدّد من الإعدادات أو كلّمنا على واتساب.'); return; }
    var t6 = getTeacher(sess.id);
    if (!d.htitle) ui.err.htitle = 'اكتب اسم الملزمة.';
    if (!d.hgroup) ui.err.hgroup = 'اختار المرحلة.';
    if (!d.hfile) ui.err.hfile = 'ارفع الملف.';
    if (Object.keys(ui.err).length) { render(); toast('كمّل الحقول'); return; }
    var hFile = getFile(d.hfile) || {};
    db.handouts.push({ id: uid('hd-'), teacherId: t6.id, groupId: d.hgroup, folderId: d.hfolder || '',
      folderName: folderNameOf(t6, d.hfolder || ''), title: d.htitle, fileId: d.hfile,
      fileUrl: hFile.url || hFile.dataUrl || '', fileName: hFile.name || '', fileSize: hFile.size || 0, at: nowISO() });
    saveDB(); toast('الملزمة اترفعت'); render(); return;
  }

  if (kind === 'regform-save') {
    var trg = getTeacher(sess.id);
    var rfs = {};
    REG_FIELDS.forEach(function (f) {
      rfs[f.k] = { on: f.locked ? true : !!d['rf_on_' + f.k], hint: String(d['rf_hint_' + f.k] || '').trim().slice(0, 140) };
    });
    trg.regForm = rfs; saveDB(); toast('حقول الفورم اتحفظت'); render(); return;
  }

  if (kind === 'social-save') {
    var ts = getTeacher(sess.id), so2 = Object.assign({}, ts.social || {}), badSo = '';
    SOCIAL_KEYS.forEach(function (k) {
      var u = cleanSocialUrl(d['so_' + k[0]]);
      if (u === null) badSo = k[1]; else if (u === '') delete so2[k[0]]; else so2[k[0]] = u;
    });
    if (badSo) { toast('رابط ' + badSo + ' مش صحيح'); return; }
    ts.social = so2; saveDB(); toast('الروابط اتحفظت'); render(); return;
  }

  if (kind === 'faq-save') {
    var tq = getTeacher(sess.id);
    var q1 = String(d.fq_q || '').trim(), a1 = String(d.fq_a || '').trim();
    if (!q1 || !a1) { toast('اكتب السؤال والإجابة'); return; }
    var rowsq = faqOf(tq).map(function (x) { return { id: x.id, q: x.q, a: x.a }; });
    var hit = ui.editFaq && ui.editFaq !== 'new' ? rowsq.filter(function (x) { return x.id === ui.editFaq; })[0] : null;
    if (hit) { hit.q = q1; hit.a = a1; } else { rowsq.push({ id: uuidv4(), q: q1, a: a1 }); }
    tq.faq = rowsq; ui.editFaq = null;
    saveDB(); toast('اتحفظ'); render(); return;
  }

  if (kind === 'pkg-add') {
    var tp2 = getTeacher(sess.id);
    tp2.packages = myPackages(tp2);
    if (!d.pk_name || String(d.pk_name).trim().length < 2) { ui.err.pk_name = 'اكتب اسم الباقة.'; render(); return; }
    var price2 = Number(d.pk_price);
    if (!price2 || price2 <= 0) { ui.err.pk_price = 'اكتب السعر.'; render(); return; }
    var editing2 = ui.editPkg ? tp2.packages.filter(function (x) { return x.id === ui.editPkg; })[0] : null;
    if (editing2) {
      editing2.name = String(d.pk_name).trim(); editing2.stage = d.pk_stage || ''; editing2.price = price2;
      editing2.period = d.pk_period || 'monthly'; editing2.note = d.pk_note || '';
      editing2.lessons = Number(d.pk_lessons) || 0;
      if (d.pk_img) editing2.photo = d.pk_img;
    } else {
      tp2.packages.push({ id: uuidv4(), name: String(d.pk_name).trim(), stage: d.pk_stage || '', price: price2,
        period: d.pk_period || 'monthly', note: d.pk_note || '', lessons: Number(d.pk_lessons) || 0,
        photo: d.pk_img || '', at: nowISO() });
    }
    ui.compose = null; ui.editPkg = null; ui.err = {};
    saveDB(); toast(editing2 ? 'الباقة اتعدلت' : 'الباقة اتضافت'); render();
    return;
  }

  if (kind === 'pay-manual') {
    if (ui.paySaving) return;
    var tpm = getTeacher(sess.id);
    var stm = d.pm_student ? getStudent(d.pm_student) : null;
    if (!stm) ui.err.pm_student = 'اختار الطالب.';
    var amt = Number(d.pm_amount);
    if (!amt || amt <= 0) ui.err.pm_amount = 'اكتب المبلغ.';
    if (Object.keys(ui.err).length) { render(); return; }
    var prow = { id: uuidv4(), teacherId: tpm.id, studentId: stm.id,
      model: d.pm_period ? 'monthly' : 'perLesson', manual: true,
      method: d.pm_method || 'cash', period: d.pm_period || '', note: d.pm_note || '',
      amount: amt, at: nowISO(), status: 'confirmed', decidedAt: nowISO(), by: 'teacher' };
    db.payReqs.push(prow);
    saveLocalOnly();
    ui.paySaving = true; render();
    /* the payment only counts once the database has it: a rejected write takes the row back off the list */
    sbRest('payment_requests?on_conflict=id', 'POST', [payRowOf(tpm, prow)], { Prefer: 'resolution=merge-duplicates' })
      .then(function (res) {
        ui.paySaving = false;
        if (res && res.ok) {
          ui.compose = null; ui.err = {};
          saveDB();
          toast('الدفعة اتسجلت — ' + stm.name + ' · ' + amt + ' ج.م');
          render(); return;
        }
        db.payReqs = db.payReqs.filter(function (x) { return x.id !== prow.id; });
        ui.err.pm_form = 'الدفعة مش اتحفظت على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : ' — يمكن مفيش نت') + '. مفيش حاجة اتسجلت، جرّب تاني.';
        saveLocalOnly(); render();
      });
    return;
  }

  if (kind === 'comment-add') {
    var sc = getStudent(sess.id);
    if (!d.body || String(d.body).trim().length < 3) { toast('اكتب رأيك الأول'); return; }
    db.comments.push({ id: uid('cm-'), teacherId: sc.teacherId, studentId: sc.id, rating: Number(d.rating) || 0,
      body: String(d.body).trim(), published: false, at: nowISO() });
    saveDB(); toast('وصل رأيك للمدرس، وهينشر على صفحته لما يوافق'); render(); return;
  }

  if (kind === 'pay-send') {
    var sp = getStudent(sess.id);
    var t11 = getTeacher(sp.teacherId);
    if (!d['pay-shot']) { toast('ارفع صورة التحويل الأول'); return; }
    var payLessonId = ui.payLesson || '';
    var payLessonObj = payLessonId ? getLesson(payLessonId) : null;
    db.payReqs.push({ id: uuidv4(), teacherId: sp.teacherId, studentId: sp.id,
      model: (t11.pay || {}).model || 'perLesson',
      amount: Number(d.amount || (payLessonObj ? lessonPriceOf(payLessonObj, sp) : payAmount(t11))),
      lessonId: payLessonId, fileId: d['pay-shot'], at: nowISO(), status: 'pending' });
    ui.payLesson = null;
    saveDB(); toast(payLessonObj ? 'التحويل اتبعت. الحصة تفتح أول ما المدرس يوافق' : 'الصورة وصلت للمدرس، ومستني تأكيده'); render(); return;
  }

  if (kind === 'plan-req') {
    var tp0 = getTeacher(sess.id);
    var want0 = null; PLANS.forEach(function (x) { if (x.key === d.planKey) want0 = x; });
    if (!want0) { toast('اختار خطة الأول'); return; }
    if (!d['plan-shot']) { ui.err['plan-shot'] = 'ارفع صورة التحويل.'; render(); return; }
    db.planReqs.push({ id: uid('pl-'), teacherId: tp0.id, planKey: want0.key, period: d.period === 'yearly' ? 'yearly' : 'monthly',
      amount: d.period === 'yearly' ? want0.yearly : want0.monthly, fileId: d['plan-shot'], note: d.planNote || '',
      at: nowISO(), status: 'pending' });
    saveDB(); ui.planPick = null; toast('طلب الترقية اتبعت، ومستني التفعيل اليدوي'); render(); return;
  }

  if (kind === 'stage-add') {
    var ts = getTeacher(sess.id);
    var stv = (d.stage || '').trim();
    if (!stv) { toast('اكتب اسم المرحلة'); return; }
    if (stageList(ts).indexOf(stv) > -1) { toast('المرحلة موجودة بالفعل'); return; }
    ts.stages = stageList(ts).concat([stv]); saveDB(); toast('المرحلة اتضافت'); render(); return;
  }

  if (kind === 'pay-model') {
    var tp = getTeacher(sess.id);
    tp.pay = { model: d.model || 'perLesson', perLesson: Number(d.perLesson || 0), monthly: Number(d.monthly || 0),
      term: { from: d.termFrom || '', to: d.termTo || '', price: Number(d.termPrice || 0) } };
    saveDB(); toast('طريقة الدفع اتحفظت'); render(); return;
  }

  if (kind === 'site-save') {
    var stt = getTeacher(sess.id);
    if (d.site_name) stt.name = String(d.site_name).trim();
    stt.subject = d.site_subject || '';
    stt.years = d.site_years || '';
    stt.whatsapp = d.site_phone || '';
    stt.address = d.site_address || '';
    stt.mapUrl = d.site_map || '';
    stt.bio = d.site_bio || '';
    if (d.site_photo) stt.photo = d.site_photo;
    if (d.site_cover) stt.cover = d.site_cover;
    if (d.site_logo) stt.logo = d.site_logo;
    stt.colors = Object.assign({}, stt.colors || {}, { primary: d.site_primary || '#2563eb', accent: d.site_accent || '#0f766e' });
    saveDB();
    toast('صفحتك اتحفظت');
    render();
    return;
  }

  if (kind === 'cert-send') {
    var ct = getTeacher(sess.id);
    var picked = [].slice.call(form.querySelectorAll('[name="certStudents"]:checked')).map(function (x) { return x.value; });
    var finp = form.querySelector('[name="certFile"]');
    var cfile = finp && finp.files && finp.files[0];
    if (!picked.length) { toast('اختار طالب واحد على الأقل'); return; }
    if (!cfile) { toast('ارفع صورة الشهادة الأول'); return; }
    var ctitle = d.certTitle || 'شهادة';
    storeFile(cfile, function (fid, rec) {
      picked.forEach(function (sid) {
        var cid = uid('c-');
        var row = { id: cid, teacherId: ct.id, studentId: sid, title: ctitle, url: rec.url || rec.dataUrl || '', at: nowISO() };
        db.certs = (db.certs || []).concat([row]);
        if (isUuid(cid) && SB.tok) {
          sbRest('certificates?on_conflict=id', 'POST', [{ id: cid, teacher_id: ct.id, student_id: sid,
            title: ctitle, file_url: row.url, kind: 'مرفوعة', data: row }], { Prefer: 'resolution=merge-duplicates' });
        }
      });
      saveDB();
      toast('اتبعتت ' + picked.length + ' ' + arCount(picked.length, 'شهادة', 'شهادتين', 'شهادات', 'شهادة') + ' لـ ' + picked.length + ' ' + arCount(picked.length, 'طالب', 'طالبين', 'طلاب', 'طالب'));
      render();
    });
    return;
  }

  if (kind === 'collect') {
    var tc = getTeacher(sess.id);
    tc.collect = {
      proof: !!d.proofReq,
      bank: { v: d.bkAcc || '', holder: d.bkName || '', bank_name: d.bkBank || '' },
      instapay: { v: d.ipV || '', holder: d.ipH || '' },
      wallet: { v: d.wV || '', holder: d.wH || '' },
      fawry: { code: d.fC || '', holder: d.fH || '' }
    };
    saveDB(); toast('طرق التحصيل اتحفظت'); render(); return;
  }

  if (kind === 'gateway') {
    var tg = getTeacher(sess.id);
    if (!tg) return;
    var provId = d.gwProvider || ui.gwPick || 'kashier';
    var vals = {};
    var pv = gwProv(provId);
    (pv.fields || []).forEach(function (f) { vals[f.k] = d['gw_' + f.k] || ''; });
    var cfg = window.SZPay.toPayload(provId, vals, !!d.gwEnabled, d.gwMode || 'test');
    if (provId === 'kashier' && !cfg.merchantId) { toast('\u062d\u0637 \u0627\u0644\u0640 Merchant ID \u0628\u062a\u0627\u0639 \u0643\u0627\u0634\u064a\u0631 \u0627\u0644\u0623\u0648\u0644'); return; }
    if (provId === 'paymob' && (!cfg.integrationId || !cfg.iframeId)) { toast('\u0646\u0627\u0642\u0635 Integration ID \u0623\u0648 iFrame ID'); return; }
    ui.gwMode = cfg.mode;
    ui.gwTest = null;
    ui.gwBusy = true; render();
    SZPay.save('teacher', tg.id, cfg, SB.tok).then(function (r) {
      ui.gwBusy = false;
      if (r.ok) {
        ui.payGw = r.account;
        ui.gwPick = cfg.enabled ? provId : null;
        toast(cfg.enabled ? '\u0627\u0644\u062f\u0641\u0639 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064a\u0646 \u0627\u062a\u0641\u0639\u0651\u0644' : '\u0627\u0644\u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u062a\u062d\u0641\u0638\u062a\u060c \u0648\u0627\u0644\u062f\u0641\u0639 \u0645\u0642\u0641\u0648\u0644');
      } else { toast('\u0645\u0627\u062d\u0635\u0644\u0634 \u062d\u0641\u0638' + (r.error === 'forbidden' ? ': \u0645\u0644\u0643\u0634 \u0635\u0644\u0627\u062d\u064a\u0629' : '')); }
      render();
    });
    return;
  }

  if (kind === 'pick-lesson') { go('#/teacher/attendance/' + d.lessonId); return; }
  if (kind === 'pick-work') { ui.gradeId = d.workId; render(); return; }

  if (kind === 'release-mark') {
    var rid = form.getAttribute('data-sub');
    var rsub = null;
    db.subs.forEach(function (x) { if (x.id === rid) rsub = x; });
    if (!rsub) return;
    var rwork = rsub.kind === 'exam' ? getExam(rsub.refId) : getHw(rsub.refId);
    var qscores = rsub.qscores || {}, sum = 0, bad = false;
    /* an assistant-marked hand-in has nothing left in pending, but every written question is on the card */
    var relIds = (rsub.pending || []).length ? rsub.pending
      : (!(rwork.questions || []).length && rwork.type === 'paper' ? ['__paper__']
        : (rwork.questions || []).filter(function (x) { return x && isManual(x); }).map(function (x) { return x.id; }));
    relIds.forEach(function (qid) {
      if (qid === '__paper__') {
        var praw = d['qs___paper__'], pv = Number(praw), pmax = Number(rwork.paperMax || 0);
        if (praw === '' || praw === undefined || isNaN(pv) || pv < 0 || (pmax && pv > pmax)) bad = true;
        else { qscores.__paper__ = pv; sum += pv; }
        return;
      }
      var q = (rwork.questions || []).filter(function (x) { return x.id === qid; })[0];
      if (!q) return;
      var raw = d['qs_' + qid];
      var v = Number(raw);
      if (raw === '' || raw === undefined || isNaN(v) || v < 0 || v > (q.points || 1)) bad = true;
      else { qscores[qid] = v; sum += v; }
    });
    if (bad) { toast('راجع الدرجات: كل درجة من صفر لحد درجة السؤال'); return; }
    rsub.qscores = qscores;
    rsub.teacherScore = sum;
    rsub.pending = [];
    rsub.essayPending = false;
    rsub.comment = d.comment || '';
    rsub.releasedAt = nowISO();
    saveDB();
    /* the grade has to reach the student's device, not just this one */
    persistAiSub(rsub).then(function (res) {
      if (res && res.ok) toast('الدرجة اتعتمدت وظهرت للطالب');
      else toast('الدرجة اتحفظت هنا بس — النت قطع قبل ما توصل للطالب. اضغط تاني.');
    });
    render();
    return;
  }

  if (kind === 'save-mark') {
    var subId = form.getAttribute('data-sub');
    var sub = null;
    db.subs.forEach(function (x) { if (x.id === subId) sub = x; });
    if (!sub) return;
    var work2 = sub.kind === 'exam' ? getExam(sub.refId) : getHw(sub.refId);
    var manualQs = (work2.questions || []).filter(isManual);
    var qscores = {}, sum = 0, bad = false;
    manualQs.forEach(function (q) {
      var raw = d['qs_' + q.id];
      var v = Number(raw);
      if (raw === '' || raw === undefined || isNaN(v) || v < 0 || v > (q.points || 1)) bad = true;
      else { qscores[q.id] = v; sum += v; }
    });
    if (bad) { toast('راجع الدرجات: كل درجة من صفر لحد درجة السؤال'); return; }
    sub.qscores = qscores; sub.teacherScore = sum; sub.essayPending = false; sub.markedAt = nowISO();
    saveDB();
    persistAiSub(sub).then(function (res) {
      if (!(res && res.ok)) toast('الدرجة اتحفظت هنا بس — النت قطع قبل ما توصل للطالب.');
    });
    ui.markId = null; toast('الدرجة اتحفظت'); render();
    return;
  }

  if (kind === 'classroom') {
    var tc = getTeacher(sess.id);
    var nm = String(d.cname || '').trim();
    if (!nm) { ui.err.cname = 'اكتب اسم الفصل.'; paintErrors(form); return; }
    var days = String(d.cdays || '').split(/[,\u060C]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var row = ui.editId ? (db.groups || []).filter(function (g) { return g.id === ui.editId; })[0] : null;
    if (!row) { row = { id: uuidv4() }; db.groups.push(row); }
    row.teacherId = tc.id; row.name = nm; row.days = days;
    row.from = String(d.cfrom || '').trim(); row.to = String(d.cto || '').trim();
    row.time = row.from; row.duration = Number(d.cduration || 90);
    row.place = String(d.cplace || '').trim(); row.capacity = Number(d.ccapacity || 0);
    row.mapUrl = String(d.cmap || '').trim();
    saveDB(); ui.editId = null; ui.compose = null; toast('الفصل اتحفظ'); render();
    return;
  }

  if (kind === 'folder-add') {
    var tfo = getTeacher(sess.id);
    var nm = String(d.folderName || '').trim();
    if (nm.length < 2) { ui.err.folderName = 'اكتب اسم الفولدر.'; paintErrors(form); return; }
    tfo.folders = (tfo.folders || []);
    if (tfo.folders.filter(function (x) { return x.name === nm; }).length) { toast('فيه فولدر بالاسم ده'); return; }
    tfo.folders.push({ id: uuidv4(), name: nm, at: nowISO() });
    ui.compose = null; ui.err = {};
    saveDB(); toast('الفولدر اتضاف'); render();
    return;
  }

  if (kind === 'ann') {
    if (planPublishBlocked(getTeacher(sess.id))) { toast('النشر مقفول: التجربة أو الاشتراك خلص. طلبتك القديمة زي ما هي — جدّد من الإعدادات أو كلّمنا على واتساب.'); return; }
    var t6 = getTeacher(sess.id);
    if (!d.title) ui.err.title = 'اكتب عنوان الإعلان.';
    if (!d.body && !d.ann_img) ui.err.body = 'اكتب نص الإعلان أو ارفع صورة.';
    if (Object.keys(ui.err).length) { paintErrors(form); return; }
    db.announcements.push({ id: uuidv4(), teacherId: t6.id, groupId: d.groupId || '', title: d.title,
      body: d.body || '', photo: d.ann_img || '', at: nowISO() });
    saveDB(); ui.compose = null; toast('الإعلان اتنشر'); render();
    return;
  }

  if (kind === 'teacher-edit') {
    var t7 = getTeacher(sess.id);
    if (!d.name) { ui.err.name = 'الاسم مطلوب.'; paintErrors(form); return; }
    t7.name = d.name; t7.subject = d.subject || t7.subject; t7.stage = d.stage || t7.stage;
    t7.phone = d.phone || t7.phone; t7.bio = d.bio || ''; t7.stream = d.stream || '';
    t7.years = d.years || '';
    if (document.getElementById('hg')) t7.hoursGrid = readHoursGrid();
    if (d['te-photo']) t7.photo = d['te-photo'];
    if (d.whatsapp) t7.whatsapp = String(d.whatsapp).replace(/[^0-9]/g, '');
    if (d['te-logo']) t7.logo = d['te-logo'];
    if (d['te-cover']) t7.cover = d['te-cover'];
    saveDB(); toast('اتحفظ'); render();
    return;
  }

  if (kind === 'email-change') {
    var ne = String(d.newEmail || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ne)) { ui.err.newEmail = 'اكتب إيميل صحيح.'; paintErrors(form); return; }
    sbChangeEmail(ne).then(function (r) {
      if (!r.ok) {
        var msg = String((r.body && (r.body.msg || r.body.message || r.body.error_description)) || '');
        ui.err.newEmail = /already|registered|exists|duplicate/i.test(msg)
          ? 'الإيميل ده مستخدم في حساب تاني عندنا. جرّب إيميل مختلف.'
          : 'التغيير ما تمش دلوقتي. جرّب تاني، ولو حصل تاني كلّمنا على واتساب.';
        render(); return;
      }
      ui.emailPending = ne; ui.err = {}; render();
      toast('بعتنالك تأكيد على ' + ne);
    });
    return;
  }

  if (kind === 'student-edit') {
    var s2 = getStudent(sess.id);
    if (!d.name) { ui.err.name = 'الاسم مطلوب.'; paintErrors(form); return; }
    s2.name = d.name; if (d.phone) s2.phone = d.phone; if (d.grade) s2.grade = d.grade;
    if (d['se-photo']) s2.photo = d['se-photo'];
    saveDB(); toast('اتحفظ'); render();
    return;
  }

  if (kind === 'submit-exam' || kind === 'submit-hw') {
    var isExam = kind === 'submit-exam';
    var st3 = getStudent(sess.id);
    var wid2 = form.getAttribute('data-id');
    var w3 = isExam ? getExam(wid2) : getHw(wid2);
    if (!w3) return;
    var answers = {};
    (w3.questions || []).forEach(function (q) {
      var input = form.querySelector('[name="q-' + q.id + '"]:checked') || form.querySelector('[name="q-' + q.id + '"]');
      answers[q.id] = input ? input.value : '';
    });
    var sc = scoreSub(w3, answers);
    if (isExam) {
      var unanswered = (w3.questions || []).filter(function (q) { return q.type !== 'essay' && (answers[q.id] === '' || answers[q.id] === undefined); });
      if (unanswered.length && !confirm('فيه ' + unanswered.length + ' سؤال موضوعي من غير إجابة. تسلّم كده؟')) return;
    }
    var subRow = {
      id: uuidv4(), kind: isExam ? 'exam' : 'homework', refId: w3.id, studentId: st3.id,
      answers: answers, autoScore: sc.autoScore, maxAuto: sc.maxAuto,
      shortScore: sc.shortScore, shortMax: sc.shortMax, manualPoints: sc.manualPoints,
      pending: sc.pending, essayPending: sc.pending.length > 0,
      teacherScore: sc.pending.length ? null : 0,
      releasedAt: (w3.type === 'paper' || (sc.pending.length && w3.release !== 'instant')) ? null : nowISO(),
      instant: true,
      textAnswer: d.answerText || '',
      submittedAt: nowISO(), fileId: d.answerFile || ''
    };
    db.subs.push(subRow);
    saveLocalOnly();
    /* the hand-in counts only once the database has it */
    var subScore = (Number(subRow.autoScore) || 0) + (Number(subRow.teacherScore) || 0);
    var subOut = isExam
      ? { id: subRow.id, exam_id: subRow.refId, student_id: subRow.studentId, answers: subRow.answers || {},
          file_url: answerUrl(subRow.fileId), score: subScore, state: subRow.releasedAt ? 'released' : 'submitted',
          submitted_at: subRow.submittedAt, released_at: subRow.releasedAt || null, data: subRow }
      : { id: subRow.id, homework_id: subRow.refId, student_id: subRow.studentId, answer_text: subRow.textAnswer || '',
          file_url: answerUrl(subRow.fileId), score: subScore, state: subRow.releasedAt ? 'released' : 'submitted',
          submitted_at: subRow.submittedAt, released_at: subRow.releasedAt || null, data: subRow };
    ui.subSaving = true; render();
    sbRest((isExam ? 'exam_submissions' : 'homework_submissions') + '?on_conflict=id', 'POST', [subOut], { Prefer: 'resolution=merge-duplicates' })
      .then(function (res) {
        ui.subSaving = false;
        if (res && res.ok) {
          saveDB();
          ui.flash = 'تم التسليم. ' + (sc.pending.length ? 'فيه إجابات مكتوبة بتتصحح دلوقتي.' : 'درجتك ظهرت.');
          go('#/student/' + (isExam ? 'exam' : 'hw') + '/' + w3.id);
          /* the written answers get marked straight away */
          aiMarkSub(subRow, w3).then(function (did) {
            if (!did) return;
            saveDB();
            var score2 = subRow.releasedAt ? (Number(subRow.autoScore) || 0) + (Number(subRow.teacherScore) || 0) : 0;
            var patch = { id: subRow.id, score: score2, state: subRow.releasedAt ? 'released' : 'submitted',
                          released_at: subRow.releasedAt || null, data: subRow };
            sbRest((isExam ? 'exam_submissions' : 'homework_submissions') + '?id=eq.' + subRow.id, 'PATCH', patch).then(function (pr) { if (pr && !pr.ok) subRow.aiMarkUnsaved = true; });
            if (subRow.aiMarked) {
              ui.flash = 'تم التسليم. المساعد صحّح الإجابات المكتوبة' + (subRow.releasedAt ? ' ودرجتك ظهرت.' : '، والمدرس بيعتمدها.');
            } else {
              ui.flash = 'تم التسليم. فيه ' + ((subRow.aiTotal || 0) - (subRow.aiSure || 0)) + ' إجابة محتاجة مراجعة المدرس.';
            }
            render();
          });
          return;
        }
        db.subs = db.subs.filter(function (x) { return x.id !== subRow.id; });
        saveLocalOnly();
        toast('تسليمك مش اتحفظ على السيرفر' + (res && res.status ? ' (خطأ ' + res.status + ')' : '') + ' — جرب تاني');
        render();
      });
    return;
  }

  if (kind === 'send-msg') {
    var threadId = form.getAttribute('data-thread');
    if (!d.msg) return;
    var me = sess.role === 'teacher' ? getTeacher(sess.id) : getStudent(sess.id);
    db.messages.push({ id: uuidv4(), threadId: threadId, fromRole: sess.role, fromId: me.id, body: d.msg, at: nowISO() });
    saveDB(); render(); scrollThread();
    var ta = $('#msg'); if (ta) ta.focus();
    return;
  }
}

/* ---------- export ---------- */

function exportData() {
  try {
    var blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'sahlahaly-teachers-backup-' + dayKey() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('النسخة نزلت');
  } catch (e) { toast('مش قادر أعمل النسخة.'); }
}

/* ---------- after render ---------- */

function afterRender() {
  applyPoweredBy();
  if (document.body.classList.contains('p-shell')) pAnimate();
  hydratePubMaps();
  if (location.hash.indexOf('#/teacher/login') === 0) { mountGoogleButton(); maybeShowPasskey(); }
  var pkCard = document.getElementById('passkey-card');
  if (pkCard) passkeyReady().then(function (ok) { if (ok) pkCard.style.display = ''; });
  var th = $('#chat-thread');
  if (th) th.scrollTop = th.scrollHeight;
  var old = document.getElementById('sticky-bar');
  if (old) old.parentNode.removeChild(old);
  if (ui.sticky) {
    var bar = document.createElement('div');
    bar.id = 'sticky-bar';
    bar.className = 'sticky-bar';
    bar.innerHTML = '<button type="button" class="btn btn-solid" data-act="' + ui.sticky.act + '"' + (ui.sticky.id ? ' data-id="' + ui.sticky.id + '"' : '') + '>' + esc(ui.sticky.label) + '</button>';
    document.body.appendChild(bar);
  }
}

/* ---------- boot ---------- */

loadDB();
loadSession();
applyDbPlans();
if (sess && sess.tok && sess.role === 'teacher' && !getTeacher(sess.id)) {
  /* first run after the main-site onboarding: the teacher lives on the server only */
  sbHydrateTeacher().then(function (t) {
    if (!t) { render(); return; }
    /* the six module tables are read again here, so a device that already had
       a teacher row still picks up announcements, chat, payments and requests */
    sbPullModules(t).then(function () { saveLocalOnly(); render(); });
  });
} else if (sess && sess.tok && sess.role === 'staff' && !getTeacher(sess.id)) {
  sbHydrateTeacher(sess.id).then(function (t) {
    if (!t) { render(); return; }
    sbPullModules(t).then(function () { saveLocalOnly(); render(); });
  });
} else if (sess && sess.tok && sess.role === 'student' && !getStudent(sess.id)) {
  /* a student signing in on a device that has never seen this account:
     pull their row and their teacher's content before the first paint,
     otherwise the student screens had nothing to read and blew up */
  sbHydrateStudent().then(function (st) { saveLocalOnly(); render(); }).catch(function () { render(); });
} else if (sess && sess.tok && (sess.role === 'teacher' || sess.role === 'staff')) {
  /* every load asks the database for the subscription, so a cached copy of the
     row can never stand in for the real one */
  sbEntitlement().then(function () { render(); });
}
window.addEventListener('hashchange', function () { ui.err = {}; ui.compose = null; ui.editId = null; ui.markId = null; ui.codeAuto = null; ui.askRev = false; render(); });
/* any image that fails to load falls back to the site mark, never a broken icon */
document.addEventListener('error', function (ev) {
  var img = ev.target;
  if (!img || img.tagName !== 'IMG' || img.getAttribute('data-fb')) return;
  img.setAttribute('data-fb', '1');
  img.src = '../assets/logo-256.png';
}, true);
document.addEventListener('click', onClick);
document.addEventListener('change', onChange);
document.addEventListener('submit', onSubmit);
/* the way back up: a glass pill with a progress ring, not a grey square */
function ensureTopBtn() {
  if (document.getElementById('glass-top')) return;
  var b = document.createElement('button');
  b.id = 'glass-top';
  b.className = 'glass-top';
  b.setAttribute('aria-label', 'ارجع لفوق');
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  b.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  document.body.appendChild(b);
  var tick = function () {
    var el = document.scrollingElement || document.documentElement;
    var max = Math.max(1, el.scrollHeight - el.clientHeight);
    var p = Math.min(1, Math.max(0, el.scrollTop / max));
    b.style.setProperty('--p', Math.round(p * 360) + 'deg');
    b.classList.toggle('on', el.scrollTop > 220);
  };
  window.addEventListener('scroll', tick, { passive: true });
  window.addEventListener('resize', tick);
  tick();
}
document.addEventListener('input', onInput);
/* an emailed sign-in link lands here with the session in the hash */
try { if (adoptHashSession()) { /* signed in from the link */ } } catch (e) {}
render();
payReturnCheck();
ensureTopBtn();
setTimeout(checkReminders, 1200);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}

/* "سجّل معايا" opens the registration form in the blurred overlay; closing it returns to the page */
function regSet(open) {
  var y = window.scrollY;
  ui.regOpen = !!open;
  document.documentElement.classList.toggle('reg-lock', !!open);
  render();
  window.scrollTo(0, y);
  if (open) setTimeout(function () {
    var f = document.querySelector('#pv-reg input:not([type=hidden]),#pv-reg select');
    if (f) { try { f.focus({ preventScroll: true }); } catch (x) { f.focus(); } }
  }, 120);
}
document.addEventListener('click', function (e) {
  var t = e.target && e.target.closest ? e.target : null;
  if (!t) return;
  if (t.closest('[data-regclose]')) { e.preventDefault(); regSet(false); return; }
  if (t.getAttribute && t.getAttribute('data-regbg') && t === e.target) { regSet(false); return; }
  var a = t.closest('a.pv-btn[data-goreg],a.pv-a-stage[href="#pv-reg"]');
  if (a) { e.preventDefault(); e.stopPropagation(); regSet(true); }
}, true);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ui.regOpen) regSet(false); });
