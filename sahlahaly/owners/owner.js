(function () {
  var U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var S = { tok: '', uid: '', email: '' };
  var app = document.getElementById('app');
  var PLANS = { '99': 99, '199': 199, '399': 399, '599': 599 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(n) { return Number(n || 0).toLocaleString('en-US'); }
  function api(path, opts) {
    opts = opts || {};
    var h = { apikey: K, Authorization: 'Bearer ' + (S.tok || K) };
    if (opts.body) h['Content-Type'] = 'application/json';
    if (opts.prefer) h.Prefer = opts.prefer;
    return fetch(U + '/rest/v1/' + path, { method: opts.method || 'GET', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); })
      .catch(function () { return { ok: false, status: 0, body: null }; });
  }
  function auth(path, body) {
    return fetch(U + '/auth/v1/' + path, { method: 'POST', headers: { apikey: K, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, body: j }; }); });
  }

  function loginView(msg, sent) {
    app.innerHTML = '<div class="wrap"><div class="deny">' +
      '<h1>لوحة المالك</h1><p class="muted">دخول المالك بس. بنبعت لينك على إيميلك، ومفيش كلمة سر بتتكتب هنا.</p>' +
      '<div class="card" style="text-align:right;margin-top:18px">' +
        '<label for="em">إيميل المالك</label><input id="em" type="email" autocomplete="email" placeholder="dev.mathew001@gmail.com" />' +
        '<div class="row" style="margin-top:14px"><button id="go">ابعتلي لينك الدخول</button></div>' +
        (sent ? '<p class="muted" style="margin-top:10px">بعتنالك لينك على الإيميل. افتحه من نفس الجهاز وهتدخل على طول.</p>' : '') +
        (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
      '</div></div></div>';
    document.getElementById('go').addEventListener('click', signIn);
    document.getElementById('em').addEventListener('keydown', function (e) { if (e.key === 'Enter') signIn(); });
  }

  function signIn() {
    var em = (document.getElementById('em').value || '').trim();
    if (!em || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { loginView('اكتب إيميل صح.'); return; }
    var redirect = location.href.split('#')[0];
    fetch(U + '/auth/v1/otp?redirect_to=' + encodeURIComponent(redirect), { method: 'POST', headers: { apikey: K, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em, create_user: false }) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (r) {
        if (!r.ok) { loginView('مش عارف أبعت اللينك دلوقتي. جرب تاني بعد شوية.'); return; }
        loginView('', true);
      });
  }

  function takeTokensFromUrl() {
    var h = String(location.hash || '').replace(/^#/, '');
    if (!h) return false;
    var q = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    if (!q.access_token) return false;
    S.tok = q.access_token; S.uid = ''; S.email = '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    return true;
  }

  function denyView(why) {
    app.innerHTML = '<div class="wrap"><div class="deny"><h1>مش مسموح</h1>' +
      '<p class="muted">' + esc(why || 'الحساب ده مش مالك. اللوحة دي للمالك بس.') + '</p>' +
      '<div class="row" style="justify-content:center;margin-top:16px"><button class="ghost" id="out">خروج</button></div></div></div>';
    document.getElementById('out').addEventListener('click', signOut);
  }

  function signOut() { S = { tok: '', uid: '', email: '' }; try { sessionStorage.removeItem('sah.owner'); } catch (e) {} loginView(); }

  function resolveUser() {
    return fetch(U + '/auth/v1/user', { headers: { apikey: K, Authorization: 'Bearer ' + S.tok } })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (r) {
        if (!r.ok || !r.body || !r.body.id) { signOut(); return; }
        S.uid = r.body.id; S.email = r.body.email || '';
        try { sessionStorage.setItem('sah.owner', JSON.stringify(S)); } catch (e) {}
        checkOwner();
      });
  }

  function checkOwner() {
    return api('owners?select=user_id,email&user_id=eq.' + S.uid).then(function (r) {
      if (!r.ok) { denyView('مش عارف أتحقق من صلاحيتك (' + r.status + ').'); return; }
      if (!r.body || !r.body.length) { denyView('الحساب ده مش مالك. اللوحة دي للمالك بس.'); return; }
      load();
    });
  }

  function daysLeft(iso) { if (!iso) return null; return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000); }

  function load() {
    app.innerHTML = '<div class="boot">بيجيب الأرقام من السيرفر…</div>';
    Promise.all([
      api('teachers?select=id,name,phone,subject,slug,plan,data,created_at&order=created_at.desc'),
      api('students?select=id,teacher_id,subscription_state,created_at'),
      api('lessons?select=id,teacher_id'),
      api('subscription_events?select=id,teacher_id,payload,created_at&order=created_at.desc&limit=30'),
      api('venues?select=id,name_ar,kind,currency'),
      api('orders?select=id,status,total,created_at'),
      api('payment_requests?select=*&order=created_at.desc&limit=30')
    ]).then(function (a) { draw(a); });
  }

  function tPlan(t) { var p = (t.data && t.data.plan) || {}; return { key: String(t.plan || p.key || '99').replace(/[^0-9]/g, '') || '99', active: !!p.active, expiresAt: p.expiresAt || '' }; }

  function draw(a) {
    var teachers = a[0].ok ? (a[0].body || []) : [];
    var students = a[1].ok ? (a[1].body || []) : [];
    var lessons = a[2].ok ? (a[2].body || []) : [];
    var events = a[3].ok ? (a[3].body || []) : [];
    var venues = a[4].ok ? (a[4].body || []) : [];
    var orders = a[5].ok ? (a[5].body || []) : [];
    var payReqs = a[6].ok ? (a[6].body || []) : [];
    var refused = [];
    if (!a[4].ok) refused.push('المطاعم');
    if (!a[5].ok) refused.push('الطلبات');
    if (!a[6].ok) refused.push('طلبات الترقية');

    var active = teachers.filter(function (t) { return tPlan(t).active; });
    var late = teachers.filter(function (t) { var d = daysLeft(tPlan(t).expiresAt); return d !== null && d < 0; });
    var revenue = active.reduce(function (s, t) { return s + (PLANS[tPlan(t).key] || 0); }, 0);
    var pending = students.filter(function (s) { return s.subscription_state === 'pending'; });
    var activeStu = students.filter(function (s) { return s.subscription_state === 'active'; });
    var mix = {}; teachers.forEach(function (t) { var k = tPlan(t).key; mix[k] = (mix[k] || 0) + 1; });
    var conv = teachers.length ? Math.round(active.length / teachers.length * 100) : 0;
    var cold = pending.filter(function (s) { return s.created_at && (Date.now() - new Date(s.created_at).getTime()) > 3 * 86400000; });

    var html = '<div class="wrap">' +
      '<div class="row" style="justify-content:space-between"><div><h1>لوحة المالك</h1><p class="muted">' + esc(S.email) + '</p></div>' +
      '<button class="ghost sm" id="out">خروج</button></div>' +

      '<div class="card"><h2>المدرسين</h2><div class="grid">' +
        stat(teachers.length, 'مدرس مسجل') +
        stat(active.length, 'باقة مفعّلة') +
        stat(teachers.length - active.length, 'لسه مستني التفعيل') +
        stat(late.length, 'متأخر عن التجديد') +
      '</div></div>' +

      '<div class="card"><h2>الفلوس شهريًا من الباقات المفعّلة</h2>' +
        '<div class="stat"><b>' + money(revenue) + ' ج.م</b><span>مجموع سعر الباقات المفعّلة دلوقتي (مش مدفوعات مسجّلة)</span></div>' +
        '<p class="muted" style="margin-top:10px">التوزيع: ' + Object.keys(mix).sort().map(function (k) { return esc(k) + ' ج.م × ' + mix[k]; }).join(' · ') + '</p>' +
      '</div>' +

      '<div class="card"><h2>الطلبة</h2><div class="grid">' +
        stat(students.length, 'طالب مسجل') + stat(activeStu.length, 'مفعّل') + stat(pending.length, 'مستني موافقة المدرس') +
        stat(cold.length, 'مستني أكتر من 3 أيام') +
      '</div><p class="muted" style="margin-top:10px">الدروس المنشورة: ' + lessons.length + '</p></div>' +

      '<div class="card"><h2>التحويل من تسجيل لتفعيل</h2>' +
        '<div class="row" style="justify-content:space-between"><span class="muted">' + active.length + ' من ' + teachers.length + '</span><b>' + conv + '%</b></div>' +
        '<div class="bar"><i style="width:' + conv + '%"></i></div>' +
      '</div>' +

      '<div class="card"><h2>المطاعم</h2><div class="grid">' +
        stat(venues.length, 'مطعم') + stat(orders.length, 'طلب') +
        stat(money(orders.reduce(function (s2, o) { return s2 + Number(o.total || 0); }, 0)) + ' ج.م', 'مجموع قيمة الطلبات (مش مدفوعات مسجّلة)') +
      '</div>' + (refused.length ? '<p class="muted" style="margin-top:10px">مش مقروء من اللوحة دلوقتي: ' + esc(refused.join(' · ')) + ' — محتاج صلاحية قراءة للمالك على الجداول دي.</p>' : '') + '</div>' +

      '<div class="card"><h2>طلبات الترقية</h2>' +
        (payReqs.length ? '<table><tr><th>مدرس</th><th>حالة</th><th>إيصال</th><th>وقت</th></tr>' + payReqs.map(function (p) {
          return '<tr><td>' + esc(p.teacher_id || '') + '</td><td>' + esc(p.status || '') + '</td><td>' + (p.shot ? '<a href="' + esc(p.shot) + '" target="_blank" rel="noopener">صورة</a>' : '—') + '</td><td>' + esc(p.created_at || '') + '</td></tr>';
        }).join('') + '</table>' : '<p class="muted">مفيش طلبات ترقية لحد دلوقتي.</p>') + '</div>' +

      '<div class="card"><h2>المدرسين وأزرار التفعيل</h2>' +
        (teachers.length ? '<table><tr><th>المدرس</th><th>الباقة</th><th>الحالة</th><th>ينتهي</th><th>تحكم</th></tr>' + teachers.map(function (t) {
          var p = tPlan(t), d = daysLeft(p.expiresAt);
          var st = p.active ? (d !== null && d < 0 ? '<span class="pill bad">متأخر ' + Math.abs(d) + ' يوم</span>' : '<span class="pill ok">مفعّل</span>') : '<span class="pill warn">مستني</span>';
          return '<tr><td><b>' + esc(t.name) + '</b><br><span class="muted">' + esc(t.phone || '') + ' · ' + esc(t.subject || '') + '</span></td>' +
            '<td>' + esc(p.key) + ' ج.م</td><td>' + st + '</td><td>' + esc(p.expiresAt ? String(p.expiresAt).slice(0, 10) : '—') + '</td>' +
            '<td><div class="row">' +
              '<button class="sm" data-act="activate" data-id="' + esc(t.id) + '" data-plan="' + esc(p.key) + '">تفعيل</button>' +
              '<button class="sm ghost" data-act="extend" data-id="' + esc(t.id) + '" data-plan="' + esc(p.key) + '">+30 يوم</button>' +
              '<button class="sm ghost" data-act="downgrade" data-id="' + esc(t.id) + '" data-plan="' + esc(p.key) + '">تغيير الباقة</button>' +
              '<button class="sm ghost" data-act="cancel" data-id="' + esc(t.id) + '" data-plan="' + esc(p.key) + '">إيقاف</button>' +
            '</div></td></tr>';
        }).join('') + '</table>' : '<p class="muted">مفيش مدرسين مسجلين على السيرفر لسه.</p>') + '</div>' +

      '<div class="card"><h2>آخر تغييرات الاشتراك</h2>' +
        (events.length ? '<table><tr><th>وقت</th><th>مدرس</th><th>تغيير</th></tr>' + events.map(function (e) {
          var p = e.payload || {};
          return '<tr><td>' + esc(String(e.created_at || '').slice(0, 16).replace('T', ' ')) + '</td><td>' + esc(p.teacher_name || e.teacher_id || '') + '</td><td>' + esc((p.action || '') + (p.to_plan ? ' → ' + p.to_plan : '')) + '</td></tr>';
        }).join('') + '</table>' : '<p class="muted">مفيش تغييرات مسجلة.</p>') + '</div>' +
    '</div>';

    app.innerHTML = html;
    document.getElementById('out').addEventListener('click', signOut);
    Array.prototype.forEach.call(document.querySelectorAll('[data-act]'), function (b) {
      b.addEventListener('click', function () { act(b.getAttribute('data-act'), b.getAttribute('data-id'), b.getAttribute('data-plan')); });
    });
  }

  function stat(v, l) { return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }

  function act(kind, id, planKey) {
    var patch = null, action = kind, to = planKey;
    var base = Date.now();
    if (kind === 'activate') { patch = { plan: planKey, data_plan: { key: 'p' + planKey, active: true, expiresAt: new Date(base + 30 * 86400000).toISOString() } }; action = 'activate'; }
    if (kind === 'extend') { patch = { data_plan: { key: 'p' + planKey, active: true, expiresAt: new Date(base + 30 * 86400000).toISOString() } }; action = 'extend'; }
    if (kind === 'cancel') { patch = { data_plan: { key: 'p' + planKey, active: false, expiresAt: new Date().toISOString() } }; action = 'cancel'; }
    if (kind === 'downgrade') { action = 'downgrade'; patch = { data_plan: { key: 'p' + planKey, active: true, expiresAt: new Date(base + 30 * 86400000).toISOString() } }; }
    if (!patch) return;
    var note = window.prompt(action === 'downgrade' ? 'الباقة الجديدة (99 / 199 / 399 / 599):' : 'ملاحظة (اختياري):', kind === 'downgrade' ? planKey : '');
    if (note === null) return;
    if (kind === 'downgrade') { to = String(note).replace(/[^0-9]/g, ''); if (!PLANS[to]) { alert('باقة غير معروفة.'); return; } patch.plan = to; patch.data_plan.key = 'p' + to; }
    api('teachers?id=eq.' + encodeURIComponent(id) + '&select=data', 'GET').then(function (r) {
      var row = (r.body && r.body[0]) || {};
      var data = row.data || {};
      data.plan = Object.assign({}, data.plan || {}, { key: patch.data_plan.key, active: patch.data_plan.active, expiresAt: patch.data_plan.expiresAt });
      var body = { plan: patch.plan || planKey, data: data };
      return api('teachers?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body, prefer: 'return=minimal' });
    }).then(function (w) {
      if (!w.ok) { alert('التغيير ماحصلش: ' + (w.status || '') + ' ' + JSON.stringify(w.body || {}).slice(0, 120)); return; }
      return api('subscription_events', { method: 'POST', body: [{ teacher_id: id, payload: { action: action, from_plan: planKey, to_plan: to, by: S.email } }], prefer: 'return=minimal' })
        .then(function () { load(); });
    });
  }

  try {
    if (takeTokensFromUrl()) { resolveUser(); return; }
    var saved = JSON.parse(sessionStorage.getItem('sah.owner') || 'null');
    if (saved && saved.tok) { S = saved; checkOwner(); } else loginView();
  } catch (e) { loginView(); }
})();
