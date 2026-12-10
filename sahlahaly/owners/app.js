/* ==========================================================================
   sahlahaly — owner console
   Sign in, the shell, and the panels that read the live database:
   overview, money, subscriptions, subscribers. Prices, site control, FAQ and
   the teacher list live in panels.js.
   ========================================================================== */

import {
  U, K, state, db, soft, esc, num, egp, pct, when, dayKey, daysBetween,
  isoDaysAgo, todayInput, inputDaysAgo, startOfInput, endOfInput,
  toast, productLabel, statusPill, csv, download, emptyState, loading,
  failNote, loadSession, saveSession, clearSession, tokensFromUrl,
  refreshSession, signProof
} from './core.js?v=9';

import { panels as morePanels } from './panels.js?v=9';

const root = document.getElementById('app');

/* --------------------------------------------------------------- panels -- */

const PANELS = [
  { id: 'overview', label: 'نظرة عامة', icon: 'M3 12h4l3-7 4 14 3-7h4', mount: overview },
  { id: 'money', label: 'الفلوس', icon: 'M4 7h16v10H4zM8 12h8', mount: money },
  { id: 'subs', label: 'الاشتراكات', icon: 'M4 6h16v5H4zM4 13h16v5H4z', mount: subs },
  { id: 'people', label: 'المشتركين', icon: 'M8 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 2.4-5 5-5s5 2 5 5M17 11a3 3 0 100-6 3 3 0 000 6z', mount: people },
  ...morePanels
];

state.range = { preset: 30, from: isoDaysAgo(29), to: new Date().toISOString() };

/* ----------------------------------------------------------------- boot -- */

async function boot() {
  const fromUrl = tokensFromUrl();
  if (fromUrl && fromUrl.error) {
    const map = {
      'Provider is not enabled': 'الدخول بجوجل لسه مش مفعّل على السيرفر. محتاج تفعيله في Supabase مرة واحدة.',
      'access_denied': 'الدخول بجوجل اتلغى.'
    };
    loginView(map[fromUrl.description] || map[fromUrl.error] || 'الدخول بجوجل مامشيش. جرّب تاني.');
    return;
  }
  if (fromUrl && fromUrl.access_token) {
    saveSession(fromUrl);
    return enter();
  }
  const saved = loadSession();
  if (saved) { state.session = saved; return enter(); }
  loginView();
}

async function enter() {
  if (!state.session) return loginView();
  const t = state.session.access_token;
  let me = null;
  try {
    const r = await fetch(U + '/auth/v1/user', { headers: { apikey: K, Authorization: 'Bearer ' + t } });
    if (r.status === 401 && await refreshSession()) {
      const r2 = await fetch(U + '/auth/v1/user', {
        headers: { apikey: K, Authorization: 'Bearer ' + state.session.access_token }
      });
      me = r2.ok ? await r2.json() : null;
    } else {
      me = r.ok ? await r.json() : null;
    }
  } catch (e) {
    loginView('النت قطع. جرّب تاني.');
    return;
  }
  if (!me || !me.id) { clearSession(); return loginView(); }
  state.user = { id: me.id, email: me.email || '' };

  let owner = [];
  try {
    owner = await db.select('owners', 'select=user_id&user_id=eq.' + me.id);
  } catch (e) {
    denyView('مش عارف أتحقق من صلاحيتك دلوقتي.');
    return;
  }
  if (!owner.length) return denyView('الحساب ده مش مالك. اللوحة دي للمالك بس.');
  state.owners = true;

  /* the plan names and the site settings are read once here, after the owner
     check, so every panel can name a plan instead of showing its id */
  try {
    const [plans, settings] = await Promise.all([
      soft('plans', 'select=*&order=product,sort'),
      soft('site_settings', 'select=*')
    ]);
    state.plans = plans;
    settings.forEach(row => { state.settings[row.key] = row.value; });
  } catch (e) { /* the panels read what they need again */ }

  shell();
}

/* ----------------------------------------------------------------- auth -- */

function loginView(message) {
  root.innerHTML =
    '<div class="gate">' +
      '<div class="gate-card" id="gate-card">' +
        '<div class="gate-mark">سهلهالي</div>' +
        '<h1>لوحة المالك</h1>' +
        '<p class="muted">دخول المالك بس. بنبعت كود على إيميل المالك، والكود بيتكتب هنا. مفيش كلمة سر.</p>' +
        '<label for="em">إيميل المالك</label>' +
        '<input id="em" type="email" inputmode="email" autocomplete="email" placeholder="dev.mathew001@gmail.com" />' +
        '<button id="go" class="btn wide">ابعتلي كود الدخول</button>' +
        '<p class="hint" id="note" ' + (message ? '' : 'hidden') + '>' + esc(message || '') + '</p>' +
      '</div>' +
      '<p class="gate-foot">لوحة المالك · سهلهالي</p>' +
    '</div>';

  const input = document.getElementById('em');
  const note = document.getElementById('note');
  document.getElementById('go').addEventListener('click', sendCode);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') sendCode(); });

  function say(text, ok) {
    note.hidden = false;
    note.textContent = text;
    note.className = ok ? 'hint ok' : 'hint';
  }

  async function sendCode() {
    const email = (input.value || '').trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('اكتب إيميل صح.'); return; }
    const btn = document.getElementById('go');
    btn.disabled = true;
    btn.textContent = 'بيبعت…';
    try {
      const r = await fetch(U + '/auth/v1/otp', {
        method: 'POST',
        headers: { apikey: K, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, create_user: false })
      });
      if (r.ok) { codeStep(email); return; }
      const j = await r.json().catch(() => null);
      const msg = (j && (j.msg || j.message)) || '';
      say(/rate|too many/i.test(msg) ? 'بعتناه كذا مرة. استنى دقيقة وجرّب تاني.' : 'مش عارف أبعت الكود دلوقتي. جرّب تاني بعد شوية.');
    } catch (e) {
      say('النت قطع. جرّب تاني.');
    }
    btn.disabled = false;
    btn.textContent = 'ابعتلي كود الدخول';
  }

  function codeStep(email) {
    const card = document.getElementById('gate-card');
    card.innerHTML =
      '<div class="gate-mark">سهلهالي</div>' +
      '<h1>اكتب الكود</h1>' +
      '<p class="muted">بعتنا كود من ٦ أرقام على <b dir="ltr">' + esc(email) + '</b>. اكتبه هنا وهتدخل.</p>' +
      '<label for="code">الكود</label>' +
      '<input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="000000" />' +
      '<button id="verify" class="btn wide">دخول</button>' +
      '<button id="again" class="btn ghost wide">ابعت كود تاني</button>' +
      '<p class="hint" id="note2" hidden></p>' +
      '<p class="hint"><button class="link" id="other">إيميل تاني</button></p>';

    const code = document.getElementById('code');
    const note2 = document.getElementById('note2');
    code.focus();
    document.getElementById('verify').addEventListener('click', verify);
    code.addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
    document.getElementById('again').addEventListener('click', async () => {
      const r = await fetch(U + '/auth/v1/otp', {
        method: 'POST',
        headers: { apikey: K, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, create_user: false })
      }).catch(() => null);
      note2.hidden = false;
      note2.textContent = r && r.ok ? 'بعتنا كود جديد.' : 'مش عارف أبعت كود دلوقتي. استنى شوية وجرّب.';
    });
    document.getElementById('other').addEventListener('click', () => loginView());

    async function verify() {
      const token = (code.value || '').replace(/\D/g, '');
      const btn = document.getElementById('verify');
      if (token.length !== 6) {
        note2.hidden = false;
        note2.textContent = 'الكود ٦ أرقام.';
        return;
      }
      btn.disabled = true;
      btn.textContent = 'بيدخل…';
      try {
        const r = await fetch(U + '/auth/v1/verify', {
          method: 'POST',
          headers: { apikey: K, 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'email', email, token })
        });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.access_token) {
          note2.hidden = false;
          note2.textContent = (j && /expired|invalid/i.test(j.msg || j.error_description || ''))
            ? 'الكود غلط أو انتهت صلاحيته. اطلب كود جديد.'
            : 'مش عارف أدخلك بالكود ده. جرّب كود جديد.';
          btn.disabled = false;
          btn.textContent = 'دخول';
          return;
        }
        saveSession({
          access_token: j.access_token,
          refresh_token: j.refresh_token || '',
          expires_at: Date.now() + Number(j.expires_in || 3600) * 1000
        });
        enter();
      } catch (e) {
        note2.hidden = false;
        note2.textContent = 'النت قطع. جرّب تاني.';
        btn.disabled = false;
        btn.textContent = 'دخول';
      }
    }
  }
}

function denyView(why) {
  root.innerHTML =
    '<div class="gate"><div class="gate-card">' +
      '<h1>مش مسموح</h1>' +
      '<p class="muted">' + esc(why || 'الحساب ده مش مالك.') + '</p>' +
      '<button id="out" class="btn ghost wide">خروج</button>' +
    '</div></div>';
  document.getElementById('out').addEventListener('click', signOut);
}

function signOut() { clearSession(); loginView(); }

/* ---------------------------------------------------------------- shell -- */

function shell() {
  root.innerHTML =
    '<div class="shell">' +
      '<aside class="side">' +
        '<div class="side-brand"><b>سهلهالي</b><span>لوحة المالك</span></div>' +
        '<nav class="tabs" id="tabs">' + PANELS.map(p =>
          '<a class="tab" data-tab="' + p.id + '" href="#' + p.id + '">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="' + p.icon + '"/></svg>' +
            '<span>' + esc(p.label) + '</span></a>').join('') +
        '</nav>' +
        '<div class="side-foot">' +
          '<span class="who">' + esc(state.user.email) + '</span>' +
          '<button id="out" class="link">خروج</button>' +
        '</div>' +
      '</aside>' +
      '<main class="main">' +
        '<header class="topbar">' +
          '<div class="top-title"><h1 id="title">…</h1><p id="sub" class="muted"></p></div>' +
          '<div class="top-actions">' +
            '<div class="range" id="range">' +
              '<button data-preset="7">7 أيام</button>' +
              '<button data-preset="30">30 يوم</button>' +
              '<button data-preset="90">90 يوم</button>' +
              '<button data-preset="custom">مخصص</button>' +
            '</div>' +
            '<button id="refresh" class="btn ghost sm" title="تحديث">تحديث</button>' +
          '</div>' +
          '<div class="custom-range" id="custom" hidden>' +
            '<label>من <input type="date" id="r-from" /></label>' +
            '<label>لـ <input type="date" id="r-to" /></label>' +
            '<button id="apply-range" class="btn sm">تطبيق</button>' +
          '</div>' +
        '</header>' +
        '<section id="view" class="view"></section>' +
      '</main>' +
    '</div>';

  document.getElementById('out').addEventListener('click', signOut);
  document.getElementById('refresh').addEventListener('click', () => route(true));
  document.querySelectorAll('#tabs .tab').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); location.hash = a.dataset.tab; });
  });
  document.querySelectorAll('#range button').forEach(b => {
    b.addEventListener('click', () => {
      const preset = b.dataset.preset;
      const custom = document.getElementById('custom');
      if (preset === 'custom') {
        custom.hidden = !custom.hidden;
        if (!custom.hidden) {
          document.getElementById('r-from').value = inputDaysAgo(29);
          document.getElementById('r-to').value = todayInput();
        }
        return;
      }
      state.range = { preset: Number(preset), from: isoDaysAgo(Number(preset) - 1), to: new Date().toISOString() };
      paintRange();
      route(true);
    });
  });
  document.getElementById('apply-range').addEventListener('click', () => {
    const f = startOfInput(document.getElementById('r-from').value);
    const t = endOfInput(document.getElementById('r-to').value);
    if (!f || !t) { toast('اختار تاريخ البداية والنهاية.'); return; }
    if (new Date(f) > new Date(t)) { toast('تاريخ البداية بعد النهاية.'); return; }
    state.range = { preset: 'custom', from: f, to: t };
    paintRange();
    route(true);
  });

  paintRange();
  window.addEventListener('hashchange', () => route());
  route();
}

function paintRange() {
  document.querySelectorAll('#range button').forEach(b => {
    b.classList.toggle('on', String(state.range.preset) === b.dataset.preset);
  });
}

async function route(force) {
  const id = (location.hash || '#overview').replace('#', '') || 'overview';
  const panel = PANELS.find(p => p.id === id) || PANELS[0];
  document.querySelectorAll('#tabs .tab').forEach(a => a.classList.toggle('on', a.dataset.tab === panel.id));
  const view = document.getElementById('view');
  document.getElementById('title').textContent = panel.label;
  const sub = document.getElementById('sub');
  sub.textContent = rangeText();
  const withRange = ['overview', 'money', 'subs', 'people'].indexOf(panel.id) > -1;
  document.getElementById('range').style.display = withRange ? '' : 'none';
  document.getElementById('custom').hidden = state.range.preset !== 'custom';
  if (!force && view.dataset.panel === panel.id) return;
  view.dataset.panel = panel.id;
  view.innerHTML = loading();
  try {
    await panel.mount(view);
  } catch (e) {
    view.innerHTML = '<div class="card"><p class="err">' + esc(failNote(e)) + '</p></div>';
  }
}

function rangeText() {
  const f = when(state.range.from, false);
  const t = when(state.range.to, false);
  return 'من ' + f + ' لـ ' + t;
}

/* ------------------------------------------------------------- charts --- */

function barChart(series, opts) {
  opts = opts || {};
  const h = opts.height || 170;
  const w = 640;
  const max = Math.max(1, ...series.map(s => s.value));
  const bw = w / series.length;
  const bars = series.map((s, i) => {
    const bh = Math.round((s.value / max) * (h - 34));
    const x = i * bw + bw * 0.18;
    const bwid = Math.max(2, bw * 0.64);
    return '<rect x="' + x.toFixed(1) + '" y="' + (h - 22 - bh) + '" width="' + bwid.toFixed(1) +
      '" height="' + bh + '" rx="3" class="bar"><title>' + esc(s.label + ': ' + num(s.value)) + '</title></rect>';
  }).join('');
  const step = Math.ceil(series.length / 6);
  const labels = series.map((s, i) => (i % step === 0)
    ? '<text x="' + (i * bw + bw / 2).toFixed(1) + '" y="' + (h - 4) + '" class="ax" text-anchor="middle">' + esc(s.label) + '</text>'
    : '').join('');
  return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img">' +
    bars + labels + '</svg>';
}

function lineChart(series, opts) {
  opts = opts || {};
  const h = opts.height || 170;
  const w = 640;
  const max = Math.max(1, ...series.map(s => s.value));
  const step = series.length > 1 ? w / (series.length - 1) : w;
  const pts = series.map((s, i) => [i * step, h - 22 - (s.value / max) * (h - 40)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = d + ' L' + w + ' ' + (h - 22) + ' L0 ' + (h - 22) + ' Z';
  const dots = pts.filter((p, i) => series[i].value > 0).map(p =>
    '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6" class="dot"/>').join('');
  const stepL = Math.ceil(series.length / 6);
  const labels = series.map((s, i) => (i % stepL === 0)
    ? '<text x="' + (i * step).toFixed(1) + '" y="' + (h - 4) + '" class="ax" text-anchor="middle">' + esc(s.label) + '</text>'
    : '').join('');
  return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img">' +
    '<path d="' + area + '" class="area"/><path d="' + d + '" class="line"/>' + dots + labels + '</svg>';
}

function daySeries(rows, valueOf, fromISO, toISO) {
  const days = [];
  const start = new Date(fromISO); start.setHours(0, 0, 0, 0);
  const end = new Date(toISO); end.setHours(0, 0, 0, 0);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    days.push(dayKey(d.toISOString()));
  }
  const map = {};
  rows.forEach(r => {
    const k = dayKey(r.created_at || r.ts);
    if (!k) return;
    map[k] = (map[k] || 0) + valueOf(r);
  });
  const series = days.map(k => ({ label: k.slice(5), value: map[k] || 0 }));
  return { series, map };
}

/* ------------------------------------------------------------ overview -- */

async function overview(el) {
  const { from, to } = state.range;
  const rangeQ = 'created_at=gte.' + encodeURIComponent(from) + '&created_at=lte.' + encodeURIComponent(to);

  const [payments, subsRows, views, teachers, students] = await Promise.all([
    soft('payments', 'select=id,amount,status,product,plan_id,created_at,paid_at&' + rangeQ + '&order=created_at.desc'),
    soft('v_subscriptions', 'select=*&order=created_at.desc'),
    soft('page_views', 'select=created_at,path,visitor,device&' + rangeQ + '&limit=5000'),
    soft('teachers', 'select=id,created_at,plan,data').catch(() => []),
    soft('students', 'select=id,created_at').catch(() => [])
  ]);

  const paid = payments.filter(p => p.status === 'paid');
  const amountOf = p => Number(p.approved_amount != null ? p.approved_amount : (p.amount || 0));
  const revenue = paid.reduce((s, p) => s + amountOf(p), 0);
  const pending = payments.filter(p => p.status === 'pending');
  const activeSubs = subsRows.filter(s => s.effective_status === 'active');
  const trials = subsRows.filter(s => s.effective_status === 'trialing');
  const trialEnded = subsRows.filter(s => s.effective_status === 'trial_ended');
  const newSubs = subsRows.filter(s => s.created_at >= from && s.created_at <= to);
  const visitors = views.length;
  const uniq = new Set(views.map(v => v.visitor).filter(Boolean)).size;

  const revSeries = daySeries(paid, p => amountOf(p), from, to);
  const visSeries = daySeries(views, () => 1, from, to);

  const mix = {};
  subsRows.forEach(s => { const k = s.plan_id || 'غير محدد'; mix[k] = (mix[k] || 0) + 1; });
  const mixRows = Object.keys(mix).map(k => ({ key: k, count: mix[k] }))
    .sort((a, b) => b.count - a.count);
  const maxMix = Math.max(1, ...mixRows.map(m => m.count));

  const payByProduct = {};
  paid.forEach(p => { payByProduct[p.product || 'غير محدد'] = (payByProduct[p.product || 'غير محدد'] || 0) + amountOf(p); });

  el.innerHTML =
    '<div class="kpis">' +
      kpi(egp(revenue), 'الإيراد في الفترة', paid.length ? paid.length + ' دفعة مدفوعة' : 'مفيش مدفوعات مسجّلة في الفترة') +
      kpi(num(paid.length), 'عدد المدفوعات', pending.length ? pending.length + ' مستنية موافقتك' : 'مفيش مدفوعات معلّقة') +
      kpi(num(activeSubs.length), 'اشتراكات مفعّلة', subsRows.length ? 'من ' + num(subsRows.length) + ' اشتراك مسجّل' : 'مفيش اشتراكات مسجّلة') +
      kpi(num(trials.length), 'تجارب جارية', trialEnded.length ? trialEnded.length + ' تجربة خلصت ومستنية قرار' : 'مفيش تجارب خلصت') +
      kpi(num(views), 'زيارات الموقع', uniq ? num(uniq) + ' زائر مختلف' : 'مفيش زيارات متسجلة') +
      kpi(num(newSubs.length), 'مشتركين جداد', 'اتسجلوا في الفترة') +
    '</div>' +

    '<div class="grid2">' +
      '<div class="card">' +
        '<div class="card-head"><h2>الإيراد يوم بيوم</h2><span class="muted">' + esc(egp(revenue)) + '</span></div>' +
        (paid.length
          ? barChart(revSeries.series) + '<p class="note">المجموع على المدفوعات اللي حالتها «مدفوع» بس.</p>'
          : emptyState('مفيش إيراد مسجّل في الفترة دي',
              'الرسم مش هيظهر أرقام لحد ما يبقى فيه دفعة حالتها «مدفوع». مدفوعات التحويل بتظهر هنا أول ما توافق عليها.')) +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>زوار الموقع</h2><span class="muted">' + num(visitors) + ' زيارة</span></div>' +
        (views.length
          ? lineChart(visSeries.series) + '<p class="note">عدّاد خفيف على صفحات الموقع، مش بيانات جوجل أناليتكس.</p>'
          : emptyState('مفيش زيارات متسجلة في الفترة',
              'العدّاد بيبدأ من أول ما الصفحات تتحمّل بالنسخة الجديدة من الموقع.')) +
      '</div>' +
    '</div>' +

    '<div class="grid2">' +
      '<div class="card">' +
        '<div class="card-head"><h2>توزيع الباقات</h2><span class="muted">' + num(subsRows.length) + ' اشتراك</span></div>' +
        (mixRows.length
          ? '<div class="mixlist">' + mixRows.map(m =>
              '<div class="mixrow"><span class="mixname">' + esc(planName(m.key)) + '</span>' +
              '<span class="mixbar"><i style="width:' + Math.round(m.count / maxMix * 100) + '%"></i></span>' +
              '<b>' + num(m.count) + '</b></div>').join('') + '</div>'
          : emptyState('مفيش باقات متسجلة بعد', 'أول ما يبقى فيه اشتراك، توزيع الباقات هيظهر هنا.')) +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>الإيراد حسب النظام</h2></div>' +
        (Object.keys(payByProduct).length
          ? '<table class="mini"><tbody>' + Object.keys(payByProduct).sort((a, b) => payByProduct[b] - payByProduct[a]).map(k =>
              '<tr><td>' + esc(productLabel(k)) + '</td><td class="num">' + esc(egp(payByProduct[k])) + '</td></tr>').join('') +
            '</tbody></table>'
          : emptyState('مفيش إيراد مقسّم بعد', 'لما تبقى فيه مدفوعات مدفوعة، بتتقسّم هنا حسب النظام.')) +
        '<p class="note">مسجل على السيرفر: ' + num(teachers.length) + ' مدرس · ' + num(students.length) + ' طالب.</p>' +
      '</div>' +
    '</div>';
}

function kpi(value, label, note) {
  return '<div class="kpi"><b>' + esc(value) + '</b><span>' + esc(label) + '</span>' +
    (note ? '<i>' + esc(note) + '</i>' : '') + '</div>';
}

function planName(id) {
  const p = state.plans.find(x => x.id === id);
  if (p) return p.name_ar + ' · ' + productLabel(p.product);
  return id || 'غير محدد';
}

/* --------------------------------------------------------------- money -- */

const moneyFilter = { status: '', product: '' };

async function money(el) {
  const { from, to } = state.range;
  let q = 'select=*&order=created_at.desc&created_at=gte.' + encodeURIComponent(from) +
    '&created_at=lte.' + encodeURIComponent(to);
  if (moneyFilter.status) q += '&status=eq.' + moneyFilter.status;
  if (moneyFilter.product) q += '&product=eq.' + moneyFilter.product;

  const rows = await soft('payments', q);
  const total = rows.filter(r => r.status === 'paid')
    .reduce((s, r) => s + Number(r.approved_amount != null ? r.approved_amount : (r.amount || 0)), 0);
  const pendingTotal = rows.filter(r => r.status === 'pending').reduce((s, r) => s + Number(r.amount || 0), 0);

  el.innerHTML =
    '<div class="card">' +
      '<div class="filters">' +
        '<label>الحالة <select id="f-status">' +
          ['', 'paid', 'pending', 'rejected', 'refunded'].map(v =>
            '<option value="' + v + '"' + (moneyFilter.status === v ? ' selected' : '') + '>' +
            ({ '': 'كل الحالات', paid: 'مدفوع', pending: 'مستني موافقة', rejected: 'مرفوض', refunded: 'مترجع' })[v] +
            '</option>').join('') + '</select></label>' +
        '<label>النظام <select id="f-product">' +
          ['', 'invites', 'teachers', 'menu', 'bookings', 'bulk'].map(v =>
            '<option value="' + v + '"' + (moneyFilter.product === v ? ' selected' : '') + '>' +
            (v ? productLabel(v) : 'كل الأنظمة') + '</option>').join('') + '</select></label>' +
        '<div class="totals"><span>مجموع المدفوع: <b>' + esc(egp(total)) + '</b></span>' +
          (pendingTotal ? '<span class="warn">مستني موافقة: <b>' + esc(egp(pendingTotal)) + '</b></span>' : '') +
          '<span class="muted">' + num(rows.length) + ' حركة</span></div>' +
      '</div>' +

      (rows.length ? tableMoney(rows) :
        emptyState('مفيش حركات دفع في الفترة دي',
          'كل دفعة بتتسجل هنا: التحويلات اللي العميل بيعملها بإثبات، والدفع بالكارت أول ما يتربط.')) +
    '</div>';

  document.getElementById('f-status').addEventListener('change', e => { moneyFilter.status = e.target.value; money(el); });
  document.getElementById('f-product').addEventListener('change', e => { moneyFilter.product = e.target.value; money(el); });

  el.querySelectorAll('[data-decide]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const decision = b.dataset.decide;
      const row = rows.find(r => r.id === id) || {};
      b.disabled = true;
      try {
        await db.update('payments', 'id=eq.' + id, {
          status: decision,
          approved_amount: decision === 'paid' ? Number(row.amount || 0) : null,
          decided_by: state.user.email,
          decided_at: new Date().toISOString(),
          paid_at: decision === 'paid' ? new Date().toISOString() : null
        });
        toast(decision === 'paid' ? 'الدفعة اتقبلت.' : 'الدفعة اترفضت.', 'ok');
        money(el);
      } catch (e) {
        toast('التغيير ماحصلش: ' + failNote(e), 'bad');
        b.disabled = false;
      }
    });
  });

  el.querySelectorAll('[data-proof]').forEach(b => {
    b.addEventListener('click', async () => {
      b.disabled = true;
      const url = await signProof(b.dataset.proof);
      b.disabled = false;
      if (!url) { toast('مش عارف أفتح الصورة دلوقتي.'); return; }
      window.open(url, '_blank', 'noopener');
    });
  });
}

function tableMoney(rows) {
  return '<div class="table-wrap"><table class="data">' +
    '<thead><tr><th>الوقت</th><th>العميل</th><th>النظام والباقة</th><th>المبلغ</th><th>الطريقة</th><th>الحالة</th><th>الإثبات</th><th></th></tr></thead><tbody>' +
    rows.map(r =>
      '<tr>' +
        '<td class="nowrap">' + esc(when(r.paid_at || r.created_at)) + '</td>' +
        '<td><b>' + esc(r.customer_name || '—') + '</b><br><span class="muted">' + esc(r.customer_contact || r.customer_email || '') + '</span>' +
          (r.identity_verified ? '' : '<br><span class="pill muted">مش متحقق من الحساب</span>') + '</td>' +
        '<td>' + esc(productLabel(r.product)) + '<br><span class="muted">' + esc(r.plan_label || planName(r.plan_id)) + '</span></td>' +
        '<td class="num nowrap"><b>' + esc(egp(r.amount)) + '</b></td>' +
        '<td>' + (r.method === 'card' ? 'كارت' : 'تحويل') + '</td>' +
        '<td>' + statusPill(r.status) + '</td>' +
        '<td>' + (r.proof_uploaded_at && r.proof_path
          ? '<button class="link" data-proof="' + esc(r.proof_path) + '">افتح الإثبات</button>'
          : (r.proof_path ? '<span class="pill warn">لسه مرفعش</span>' : '<span class="muted">—</span>')) + '</td>' +
        '<td class="nowrap">' + (r.status === 'pending'
          ? '<button class="btn sm" data-decide="paid" data-id="' + esc(r.id) + '">اقبل</button> ' +
            '<button class="btn ghost sm" data-decide="rejected" data-id="' + esc(r.id) + '">ارفض</button>'
          : '<span class="muted">—</span>') + '</td>' +
      '</tr>').join('') +
    '</tbody></table></div>';
}

/* -------------------------------------------------------- subscriptions -- */

async function subs(el) {
  const rows = await soft('v_subscriptions', 'select=*&order=created_at.desc');
  const active = rows.filter(r => r.effective_status === 'active');
  const trial = rows.filter(r => r.effective_status === 'trialing');
  const ended = rows.filter(r => r.effective_status === 'trial_ended');

  el.innerHTML =
    '<div class="kpis tight">' +
      kpi(num(active.length), 'مفعّل', 'اشتراك بيدفع') +
      kpi(num(trial.length), 'في التجربة', 'أسبوع مجاني') +
      kpi(num(ended.length), 'التجربة خلصت', 'مستني قرار') +
      kpi(num(rows.filter(r => r.effective_status === 'canceled').length), 'موقوف', '') +
    '</div>' +
    '<div class="card">' +
      '<div class="card-head"><h2>كل الاشتراكات</h2><span class="muted">' + num(rows.length) + ' اشتراك</span></div>' +
      (rows.length ? '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th>الاسم</th><th>النظام</th><th>الباقة</th><th>الحالة</th><th>بدأ</th><th>التجربة</th><th>بيتجدد</th><th>تحكم</th></tr></thead><tbody>' +
        rows.map(r => {
          const st = r.effective_status;
          const trialNote = st === 'trialing' && r.trial_days_left != null
            ? 'فاضل ' + num(r.trial_days_left) + ' يوم'
            : (r.trial_ends_at ? when(r.trial_ends_at, false) : '—');
          return '<tr>' +
            '<td><b>' + esc(r.name || '—') + '</b><br><span class="muted">' + esc(r.contact || '') + '</span></td>' +
            '<td>' + esc(productLabel(r.product)) + '</td>' +
            '<td>' + esc(planName(r.plan_id)) + '</td>' +
            '<td>' + statusPill(st) + '</td>' +
            '<td class="nowrap">' + esc(when(r.started_at || r.created_at, false)) + '</td>' +
            '<td class="nowrap">' + esc(trialNote) + '</td>' +
            '<td class="nowrap">' + esc(when(r.renews_at, false)) + '</td>' +
            '<td class="actions">' +
              '<button class="btn sm" data-sub="activate" data-id="' + esc(r.id) + '">تفعيل 30 يوم</button>' +
              '<button class="btn ghost sm" data-sub="renew" data-id="' + esc(r.id) + '">تجديد</button>' +
              '<button class="btn ghost sm" data-sub="cancel" data-id="' + esc(r.id) + '">إيقاف</button>' +
              '<button class="btn ghost sm" data-sub="plan" data-id="' + esc(r.id) + '" data-product="' + esc(r.product) + '">تغيير الباقة</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : emptyState('مفيش اشتراكات مسجّلة',
            'كل حساب جديد بيبدأ أسبوع تجربة مجاني، وبيظهر هنا من أول ما يتسجل.')) +
    '</div>';

  el.querySelectorAll('[data-sub]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const act = b.dataset.sub;
      const row = rows.find(r => r.id === id);
      const patch = {};
      const now = new Date();
      const plus30 = new Date(now.getTime() + 30 * 86400000).toISOString();
      if (act === 'activate') {
        patch.status = 'active';
        patch.trial_ends_at = now.toISOString();
        patch.started_at = row.started_at || now.toISOString();
        patch.current_period_end = plus30;
        patch.canceled_at = null;
      } else if (act === 'renew') {
        const base = row.current_period_end && new Date(row.current_period_end) > now ? new Date(row.current_period_end) : now;
        patch.status = 'active';
        patch.current_period_end = new Date(base.getTime() + 30 * 86400000).toISOString();
      } else if (act === 'cancel') {
        if (!confirm('توقف اشتراك ' + (row.name || '') + '؟')) return;
        patch.status = 'canceled';
        patch.canceled_at = now.toISOString();
      } else if (act === 'plan') {
        const options = state.plans.filter(p => p.product === b.dataset.product);
        if (!options.length) { toast('مفيش باقات للنظام ده.'); return; }
        const pick = prompt('اكتب رقم الباقة:\n' + options.map((p, i) => (i + 1) + ') ' + p.name_ar + ' — ' + p.price_egp + ' ج.م').join('\n'), '1');
        const chosen = options[Number(pick) - 1];
        if (!chosen) return;
        patch.plan_id = chosen.id;
        patch.price_egp = chosen.price_egp;
      }
      b.disabled = true;
      try {
        await db.update('subscriptions', 'id=eq.' + id, patch);
        toast('الاشتراك اتعدّل.', 'ok');
        subs(el);
      } catch (e) {
        toast('التغيير ماحصلش: ' + failNote(e), 'bad');
        b.disabled = false;
      }
    });
  });
}

/* ----------------------------------------------------------- subscribers -- */

async function people(el) {
  const [subsRows, payments] = await Promise.all([
    soft('v_subscriptions', 'select=*&order=created_at.desc'),
    soft('payments', 'select=*&order=created_at.desc')
  ]);

  const byKey = {};
  const keyOf = (name, contact) => String(contact || name || '').trim().toLowerCase();

  subsRows.forEach(s => {
    const k = keyOf(s.name, s.contact) || s.id;
    byKey[k] = byKey[k] || { name: s.name || '', contact: s.contact || '', subs: [], paid: 0, last: null };
    byKey[k].subs.push(s);
  });
  payments.forEach(p => {
    const k = keyOf(p.customer_name, p.customer_contact || p.customer_email);
    if (!k) return;
    byKey[k] = byKey[k] || { name: p.customer_name || '', contact: p.customer_contact || p.customer_email || '', subs: [], paid: 0, last: null };
    if (p.status === 'paid') {
      byKey[k].paid += Number(p.amount || 0);
      if (!byKey[k].last || p.paid_at > byKey[k].last) byKey[k].last = p.paid_at || p.created_at;
    }
  });

  const list = Object.keys(byKey).map(k => byKey[k]);

  el.innerHTML =
    '<div class="card">' +
      '<div class="filters">' +
        '<label class="grow">بحث <input id="q" type="search" placeholder="اسم أو رقم أو إيميل" /></label>' +
        '<button id="exp" class="btn ghost sm">نزّل CSV</button>' +
        '<span class="muted" id="count">' + num(list.length) + ' مشترك</span>' +
      '</div>' +
      '<div id="plist"></div>' +
    '</div>';

  const listEl = document.getElementById('plist');
  const draw = term => {
    const t = String(term || '').trim().toLowerCase();
    const rows = list.filter(r => !t || (r.name + ' ' + r.contact).toLowerCase().indexOf(t) > -1);
    document.getElementById('count').textContent = num(rows.length) + ' مشترك';
    if (!rows.length) {
      listEl.innerHTML = emptyState('مفيش مشتركين مطابقين',
        list.length ? 'جرّب كلمة تانية.' : 'أول ما حد يسجل أو يدفع، بيظهر هنا.');
      return;
    }
    listEl.innerHTML = '<div class="table-wrap"><table class="data">' +
      '<thead><tr><th>الاسم</th><th>التواصل</th><th>الأنظمة</th><th>الباقة</th><th>الحالة</th><th>بدأ</th><th>دفع</th><th>آخر دفعة</th></tr></thead><tbody>' +
      rows.map(r => {
        const s = r.subs[0];
        return '<tr>' +
          '<td><b>' + esc(r.name || '—') + '</b></td>' +
          '<td dir="ltr">' + esc(r.contact || '—') + '</td>' +
          '<td>' + esc(r.subs.map(x => productLabel(x.product)).filter((v, i, a) => a.indexOf(v) === i).join(' · ') || '—') + '</td>' +
          '<td>' + esc(s ? planName(s.plan_id) : '—') + '</td>' +
          '<td>' + (s ? statusPill(s.effective_status) : '<span class="muted">—</span>') + '</td>' +
          '<td class="nowrap">' + esc(s ? when(s.started_at || s.created_at, false) : '—') + '</td>' +
          '<td class="num nowrap">' + esc(egp(r.paid)) + '</td>' +
          '<td class="nowrap">' + esc(r.last ? when(r.last, false) : '—') + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
  };
  draw('');

  document.getElementById('q').addEventListener('input', e => draw(e.target.value));
  document.getElementById('exp').addEventListener('click', () => {
    const header = ['الاسم', 'التواصل', 'الأنظمة', 'الباقة', 'الحالة', 'بدأ', 'إجمالي المدفوع', 'آخر دفعة'];
    const body = list.map(r => {
      const s = r.subs[0];
      return [r.name, r.contact, r.subs.map(x => productLabel(x.product)).join(' · '),
        s ? planName(s.plan_id) : '', s ? (s.effective_status || '') : '',
        s ? when(s.started_at || s.created_at, false) : '', r.paid, r.last ? when(r.last, false) : ''];
    });
    download('sahlahaly-subscribers-' + todayInput() + '.csv', csv([header, ...body]));
  });
}

/* ------------------------------------------------------------------ go --- */

boot();
