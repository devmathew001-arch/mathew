/* ==========================================================================
   sahlahaly — console panels that change things
   Prices, site control (links, banner, broadcast), the FAQ, and the teacher
   list carried over from the old console.
   ========================================================================== */

import {
  cleanPhone,
  state, db, soft, esc, num, egp, when, todayInput, toast, productLabel,
  statusPill, emptyState, loading, failNote, signProof
} from './core.js?v=11';

export const panels = [
  { id: 'requests', label: 'الطلبات', icon: 'M4 5h16v14H4zM8 9h8M8 13h8M8 17h5', mount: requests },
  { id: 'prices', label: 'الأسعار', icon: 'M4 7h16v10H4zM9 12h6M12 9v6', mount: prices },
  { id: 'site', label: 'الموقع', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18', mount: site },
  { id: 'faq', label: 'الأسئلة الشائعة', icon: 'M12 17h.01M9 9a3 3 0 115 2c-1 1-2 1.5-2 3', mount: faq },
  { id: 'teachers', label: 'المدرسين', icon: 'M4 6h16v9H4zM9 20h6M12 15v5', mount: teachers }
];

/* -------------------------------------------------------------- requests -- */
/* everything a customer sent from the site's ابدأ flow: who, which system,
   which plan, what they typed, and where the money stands */

const DATA_LABELS = {
  business: 'اسم النشاط', kind: 'النشاط', area: 'المنطقة',
  name: 'الاسم', phone: 'الموبايل', email: 'الإيميل', notes: 'ملاحظات',
  instagram: 'إنستجرام', facebook: 'فيسبوك', tiktok: 'تيك توك',
  team_size: 'عدد الفريق', expected_orders: 'طلبات متوقعة',
  fulfilment: 'التسليم', payment_methods: 'طرق الدفع',
  logo: 'اللوجو', cover: 'صورة الغلاف',
  event_type: 'نوع المناسبة', honoree: 'صاحب المناسبة', event_date: 'تاريخ المناسبة',
  city: 'المدينة أو القاعة', guests: 'عدد الضيوف',
  date: 'التاريخ', venue: 'المكان', type: 'النوع',
  subject: 'المادة', students: 'عدد الطلاب', grades: 'الصفوف', link: 'لينك'
};

const VALUE_LABELS = {
  delivery: 'توصيل', takeaway: 'تيك أواي', pickup: 'استلام في المكان',
  cash: 'كاش', card: 'بطاقة', wallet: 'محفظة', instapay: 'انستاباي',
  dine_in: 'ترابيزة'
};

/* the console is Arabic only: a key with no Arabic label is left out rather
   than printed raw, and known values are translated before they show. */
function dataValue(v) {
  const parts = String(v).split(/\s*,\s*/).filter(Boolean);
  const txt = parts.map(p => VALUE_LABELS[p] || p).join('، ');
  const url = txt.trim();
  if (/^https?:\/\//i.test(url)) {
    const shown = url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener" dir="ltr">' + esc(shown) + '</a>';
  }
  return esc(txt);
}

function dataLines(d) {
  if (!d || typeof d !== 'object') return '<span class="muted">—</span>';
  const rows = Object.keys(d)
    .filter(k => d[k] !== null && d[k] !== '' && DATA_LABELS[k])
    .map(k => '<span class="muted">' + esc(DATA_LABELS[k]) + ':</span> ' + dataValue(d[k]));
  return rows.length ? rows.join('<br>') : '<span class="muted">—</span>';
}

async function requests(el) {
  const [rows, totals] = await Promise.all([
    soft('requests', 'select=id,system,plan_id,plan_label,amount,name,contact,email,data,status,owner_note,created_at,user_id,account_phone,payments(status,method,proof_path,proof_uploaded_at,paid_at)&order=created_at.desc&limit=200'),
    soft('v_request_totals', 'select=*')
  ]);

  const waiting = rows.filter(r => r.status === 'awaiting_payment').length;
  const approved = rows.filter(r => r.status === 'approved').length;
  const value = rows.filter(r => r.status === 'approved').reduce((n, r) => n + Number(r.amount || 0), 0);

  el.innerHTML =
    '<div class="kpis tight">' +
      '<div class="kpi"><span>طلبات مستنية</span><b>' + num(waiting) + '</b></div>' +
      '<div class="kpi"><span>طلبات مقبولة</span><b>' + num(approved) + '</b></div>' +
      '<div class="kpi"><span>قيمة المقبول</span><b>' + esc(egp(value)) + '</b></div>' +
      '<div class="kpi"><span>كل الطلبات</span><b>' + num(rows.length) + '</b></div>' +
    '</div>' +
    '<div class="card">' +
      '<div class="card-head"><h2>الطلبات الجاية من الموقع</h2>' +
        '<span class="muted">كل واحد ملأ بياناته واختار باقته من صفحة ابدأ</span></div>' +
      (rows.length ? tableRequests(rows) :
        emptyState('مفيش طلبات لسه',
          'أول ما حد يدوس ابدأ على الموقع ويكمّل بياناته، طلبه يظهر هنا بكل تفاصيله وبحالة دفعه.')) +
    '</div>' +
    (totals.length ? '<div class="card"><div class="card-head"><h2>الإجمالي لكل نظام</h2></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>النظام</th><th>الطلبات</th><th>مستني الدفع</th><th>مدفوع</th><th>مقبول</th><th>مرفوض</th><th>قيمة المقبول</th></tr></thead><tbody>' +
      totals.map(t => '<tr><td>' + esc(productLabel(t.system)) + '</td><td class="num">' + num(t.total) + '</td><td class="num">' + num(t.awaiting) + '</td><td class="num">' + num(t.paid) + '</td><td class="num">' + num(t.approved) + '</td><td class="num">' + num(t.rejected) + '</td><td class="num">' + esc(egp(t.approved_value)) + '</td></tr>').join('') +
      '</tbody></table></div></div>' : '');

  el.querySelectorAll('[data-req]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const approve = b.dataset.req === 'approve';
      /* accepting a transfer turns a subscription on and cannot be undone from
         here, so the owner gets asked once before it happens */
      const row = rows.find(r => r.id === id) || {};
      const who = (row.name || '') + (row.contact ? ' · ' + row.contact : '') + (row.amount ? ' · ' + row.amount + ' ج.م' : '');
      const ask = approve
        ? 'تقبل الطلب ده وتفعّل الاشتراك؟\n' + who
        : 'ترفض الطلب ده؟\n' + who;
      if (!window.confirm(ask)) return;
      b.disabled = true;
      try {
        await db.rpc('decide_request', { p_request_id: id, p_approve: approve, p_note: null });
        toast(approve ? 'الطلب اتقبل.' : 'الطلب اترفض.', 'ok');
        requests(el);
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

function tableRequests(rows) {
  return '<div class="table-wrap"><table class="data">' +
    '<thead><tr><th>اللي طلب</th><th>الحساب</th><th>النظام والباقة</th><th>المبلغ</th><th>بياناته</th><th>الدفع</th><th>الإثبات</th><th></th></tr></thead><tbody>' +
    rows.map(r => {
      const pay = r.payments || {};
      return '<tr>' +
        '<td><b>' + esc(r.name || '—') + '</b><br><span class="muted" dir="ltr">' + esc(cleanPhone(r.contact)) + '</span>' +
          '<br><span class="muted nowrap">' + esc(when(r.created_at)) + '</span>' +
          (r.email ? '<br><span class="muted" dir="ltr">' + esc(r.email) + '</span>' : '') + '</td>' +
        '<td>' + (r.account_phone
          ? '<span dir="ltr">' + esc(cleanPhone(r.account_phone)) + '</span>'
          : '<span class="pill">بدون حساب</span>') + '</td>' +
        '<td>' + esc(productLabel(r.system)) + '<br><span class="muted">' + esc(r.plan_label || r.plan_id || '') + '</span></td>' +
        '<td class="num nowrap"><b>' + esc(egp(r.amount)) + '</b></td>' +
        '<td class="small">' + dataLines(r.data) + '</td>' +
        '<td>' + statusPill(r.status) + (pay.method === 'card' ? '<br><span class="muted">كارت</span>' : '') + '</td>' +
        '<td>' + (pay.proof_uploaded_at && pay.proof_path
          ? '<button class="link" data-proof="' + esc(pay.proof_path) + '">افتح الإثبات</button>'
          : (pay.proof_path ? '<span class="pill warn">لسه مرفعش</span>' : '<span class="muted">—</span>')) + '</td>' +
        '<td class="nowrap">' + (r.status === 'awaiting_payment' || r.status === 'paid'
          ? '<button class="btn sm" data-req="approve" data-id="' + esc(r.id) + '">اقبل</button> ' +
            '<button class="btn ghost sm" data-req="reject" data-id="' + esc(r.id) + '">ارفض</button>'
          : '<span class="muted">' + esc(r.owner_note || '—') + '</span>') + '</td>' +
      '</tr>';
    }).join('') +
    '</tbody></table></div>';
}

/* ---------------------------------------------------------------- prices -- */

async function prices(el) {
  const rows = await soft('plans', 'select=*&order=product,sort');
  state.plans = rows;
  if (!rows.length) {
    el.innerHTML = '<div class="card">' + emptyState('مفيش أسعار متسجلة على السيرفر',
      'جدول الأسعار لسه مش موجود. أول ما يترفع، الأسعار بتتعدل من هنا وبتظهر على الموقع وفي الأنظمة.') + '</div>';
    return;
  }
  const groups = {};
  rows.forEach(r => { (groups[r.product] = groups[r.product] || []).push(r); });

  el.innerHTML =
    '<div class="card">' +
      '<div class="card-head"><h2>أسعار الباقات</h2><span class="muted">التغيير بيظهر على الموقع وفي الأنظمة على طول</span></div>' +
      Object.keys(groups).map(p =>
        '<div class="price-group">' +
          '<h3>' + esc(productLabel(p)) + '</h3>' +
          groups[p].map(r =>
            '<div class="price-row" data-id="' + esc(r.id) + '">' +
              '<div class="price-name"><b>' + esc(r.name_ar) + '</b>' +
                '<span class="muted">' + (r.billing === 'month' ? 'شهري' : 'مرة واحدة') + '</span></div>' +
              '<label class="price-input"><input type="number" min="0" step="1" value="' + esc(r.price_egp) + '" inputmode="numeric" />' +
                '<span>ج.م</span></label>' +
              '<label class="switch"><input type="checkbox" ' + (r.is_active ? 'checked' : '') + ' /> ' +
                '<span>معروض</span></label>' +
              '<button class="btn sm" data-save="' + esc(r.id) + '">حفظ</button>' +
            '</div>').join('') +
        '</div>').join('') +
      '<p class="note">السعر هنا هو المصدر الوحيد. صفحة الشراء وصفحة الدعوات والأنظمة بتقرأ من نفس الجدول، فمش محتاج تلمس كود.</p>' +
    '</div>';

  el.querySelectorAll('[data-save]').forEach(b => {
    b.addEventListener('click', async () => {
      const row = b.closest('.price-row');
      const id = b.dataset.save;
      const value = Number(row.querySelector('input[type=number]').value);
      const active = row.querySelector('input[type=checkbox]').checked;
      if (!isFinite(value) || value < 0) { toast('اكتب سعر صح.'); return; }
      b.disabled = true;
      try {
        await db.update('plans', 'id=eq.' + encodeURIComponent(id), { price_egp: value, is_active: active });
        const plan = state.plans.find(p => p.id === id);
        if (plan) { plan.price_egp = value; plan.is_active = active; }
        toast('السعر اتحدّث.', 'ok');
      } catch (e) {
        toast('الحفظ مامشيش: ' + failNote(e), 'bad');
      }
      b.disabled = false;
    });
  });
}

/* ------------------------------------------------------------------ site -- */

async function site(el) {
  const settings = {};
  (await soft('site_settings', 'select=*')).forEach(s => { settings[s.key] = s; });
  const links = (settings.links && settings.links.value) || {};
  const banner = (settings.banner && settings.banner.value) || { enabled: false, text_ar: '', text_en: '', link: '' };
  const transfer = (settings.transfer && settings.transfer.value) || {};
  const broadcastCfg = (settings.broadcast && settings.broadcast.value) || { email_configured: false, whatsapp_configured: false };
  const history = await soft('broadcasts', 'select=*&order=created_at.desc&limit=40');

  el.innerHTML =
    '<div class="grid2">' +
      '<div class="card">' +
        '<div class="card-head"><h2>اللينكات والتواصل</h2></div>' +
        '<div class="form">' +
          field('wa', 'رقم واتساب (بصيغة دولية)', links.whatsapp || '', 'ltr', '201289301046') +
          field('em', 'إيميل التواصل', links.email || '', 'ltr', 'support@sahlahaly.com') +
          field('ig', 'إنستجرام', links.instagram || '', 'ltr', 'https://instagram.com/…') +
          field('fb', 'فيسبوك', links.facebook || '', 'ltr', 'https://facebook.com/…') +
          field('tk', 'تيك توك', links.tiktok || '', 'ltr', 'https://tiktok.com/@…') +
          '<button id="save-links" class="btn">حفظ اللينكات</button>' +
        '</div>' +
        '<p class="note">اللينكات دي هي اللي بتظهر في الفوتر وزر واتساب على الموقع.</p>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>بانر أعلى الموقع</h2></div>' +
        '<label class="switch big"><input type="checkbox" id="b-on" ' + (banner.enabled ? 'checked' : '') + ' /> ' +
          '<span>البانر ظاهر على الموقع</span></label>' +
        '<div class="form">' +
          field('b-ar', 'النص بالعربي', banner.text_ar || '', '', 'مثال: أول أسبوع مجاني لكل حساب جديد') +
          field('b-en', 'النص بالإنجليزي', banner.text_en || '', 'ltr', 'Example: first week free') +
          field('b-link', 'لينك البانر (اختياري)', banner.link || '', 'ltr', 'buy.html') +
          '<button id="save-banner" class="btn">حفظ البانر</button>' +
        '</div>' +
        '<div class="banner-preview" id="b-prev"></div>' +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-head"><h2>بيانات التحويل</h2><span class="muted">اللي العميل بيحوّل عليه</span></div>' +
      '<div class="form two">' +
        field('t-bank', 'البنك', (transfer.bank_name || ''), '', 'بنك مصر') +
        field('t-acc-name', 'اسم صاحب الحساب', (transfer.account_name || ''), '', 'ماثيو ماجد') +
      '</div>' +
      '<div class="form two">' +
        field('t-acc-num', 'رقم الحساب أو IBAN', (transfer.account_number || ''), 'ltr', 'EG00 0000 0000 0000') +
        field('t-insta', 'إنستاباي / فودافون كاش', (transfer.instapay || ''), 'ltr', '01000000000') +
      '</div>' +
      '<div class="form">' +
        field('t-note', 'ملاحظة تظهر للعميل', (transfer.note || ''), '', 'اكتب رقم طلبك في خانة الملاحظات') +
        '<button id="save-transfer" class="btn">حفظ بيانات التحويل</button>' +
      '</div>' +
      '<p class="note">طول ما البيانات دي فاضية، صفحة الشراء بتقول للعميل يبعت الطلب على واتساب بدل ما يحوّل.</p>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-head"><h2>إرسال إعلان</h2><span class="muted">إيميل أو واتساب</span></div>' +
      '<div class="notice' + ((broadcastCfg.email_configured || broadcastCfg.whatsapp_configured) ? ' ok' : '') + '">' +
        '<b>حالة الإرسال:</b> ' +
        'الإيميل ' + (broadcastCfg.email_configured ? 'متوصل' : '<b>مش متوصل</b>') + ' · ' +
        'الواتساب ' + (broadcastCfg.whatsapp_configured ? 'متوصل' : '<b>مش متوصل</b>') + '. ' +
        'طول ما مفيش خدمة إرسال مربوطة، الإعلان بيتسجل في السجل بحالة «مش متوصل» ومش بيتبعت لحد.' +
      '</div>' +
      '<div class="form two">' +
        '<label>القناة <select id="bc-ch">' +
          '<option value="email">إيميل</option><option value="whatsapp">واتساب</option></select></label>' +
        '<label>المستلمين <select id="bc-aud">' +
          '<option value="active">الاشتراكات المفعّلة</option>' +
          '<option value="trialing">اللي في التجربة</option>' +
          '<option value="all_subscribers">كل المشتركين</option>' +
          '<option value="buyers">كل اللي دفعوا</option>' +
        '</select></label>' +
      '</div>' +
      '<div class="form">' +
        '<label>الموضوع (للإيميل) <input id="bc-subj" type="text" placeholder="عنوان الرسالة" /></label>' +
        '<label>الرسالة <textarea id="bc-body" rows="5" placeholder="اكتب الإعلان هنا…"></textarea></label>' +
        '<div class="row"><button id="bc-send" class="btn">جهّز نسخة جاهزة</button>' +
          '<span class="muted" id="bc-count"></span></div>' +
      '</div>' +
      '<div id="bc-manual"></div>' +
      '<div id="bc-hist"></div>' +
    '</div>';

  /* links */
  document.getElementById('save-links').addEventListener('click', async () => {
    const value = {
      whatsapp: val('wa'), email: val('em'), instagram: val('ig'),
      facebook: val('fb'), tiktok: val('tk')
    };
    try {
      await db.upsert('site_settings', [{ key: 'links', value, is_public: true }], 'key');
      toast('اللينكات اتحفظت.', 'ok');
    } catch (e) { toast('الحفظ مامشيش: ' + failNote(e), 'bad'); }
  });

  /* transfer details */
  document.getElementById('save-transfer').addEventListener('click', async () => {
    const value = {
      bank_name: val('t-bank'), account_name: val('t-acc-name'),
      account_number: val('t-acc-num'), instapay: val('t-insta'), note: val('t-note')
    };
    try {
      await db.upsert('site_settings', [{ key: 'transfer', value, is_public: true }], 'key');
      toast('بيانات التحويل اتحفظت.', 'ok');
    } catch (e) { toast('الحفظ مامشيش: ' + failNote(e), 'bad'); }
  });

  /* banner */
  const prev = document.getElementById('b-prev');
  const paintPrev = () => {
    const on = document.getElementById('b-on').checked;
    const text = val('b-ar') || val('b-en');
    prev.innerHTML = on && text
      ? '<div class="prev-bar">' + esc(text) + '</div>'
      : '<div class="prev-bar off">البانر مقفول — مفيش حاجة بتظهر على الموقع</div>';
  };
  ['b-on', 'b-ar', 'b-en'].forEach(id => {
    const node = document.getElementById(id);
    node.addEventListener('input', paintPrev);
    node.addEventListener('change', paintPrev);
  });
  paintPrev();
  document.getElementById('save-banner').addEventListener('click', async () => {
    const value = {
      enabled: document.getElementById('b-on').checked,
      text_ar: val('b-ar'), text_en: val('b-en'), link: val('b-link')
    };
    if (value.enabled && !value.text_ar && !value.text_en) { toast('اكتب نص البانر الأول.'); return; }
    try {
      await db.upsert('site_settings', [{ key: 'banner', value, is_public: true }], 'key');
      toast(value.enabled ? 'البانر اتحفظ وظاهر على الموقع.' : 'البانر اتحفظ ومقفول.', 'ok');
    } catch (e) { toast('الحفظ مامشيش: ' + failNote(e), 'bad'); }
  });

  /* broadcast */
  const audiences = {
    active: () => soft('v_subscriptions', 'select=contact,name&effective_status=eq.active'),
    trialing: () => soft('v_subscriptions', 'select=contact,name&effective_status=eq.trialing'),
    all_subscribers: () => soft('v_subscriptions', 'select=contact,name'),
    buyers: () => soft('payments', 'select=customer_contact,customer_email,customer_name&status=eq.paid')
  };
  const countEl = document.getElementById('bc-count');
  const refreshCount = async () => {
    try {
      const rows = await audiences[document.getElementById('bc-aud').value]();
      countEl.textContent = num(rows.length) + ' مستلم';
    } catch (e) { countEl.textContent = ''; }
  };
  document.getElementById('bc-aud').addEventListener('change', refreshCount);
  refreshCount();

  document.getElementById('bc-send').addEventListener('click', async () => {
    const channel = document.getElementById('bc-ch').value;
    const audience = document.getElementById('bc-aud').value;
    const subject = val('bc-subj');
    const body = val('bc-body');
    if (!body.trim()) { toast('اكتب نص الرسالة.'); return; }
    const configured = channel === 'email' ? broadcastCfg.email_configured : broadcastCfg.whatsapp_configured;
    let count = 0;
    try { count = (await audiences[audience]()).length; } catch (e) { /* leave 0 */ }

    if (!configured) {
      try {
        await db.insert('broadcasts', [{
          channel, subject: subject || null, body, audience, recipient_count: count,
          status: 'not_connected',
          error: 'مفيش خدمة إرسال مربوطة على السيرفر، فالرسالة ماتبعتتش.',
          created_by: state.user.email
        }]);
        toast('مفيش خدمة إرسال مربوطة، فالإعلان اتسجل «مش متوصل» وماتبعتش لحد.', 'bad');
        site(el);
      } catch (e) { toast('مش عارف أسجل المحاولة: ' + failNote(e), 'bad'); }
      return;
    }
    try {
      await db.insert('broadcasts', [{
        channel, subject: subject || null, body, audience, recipient_count: count,
        status: 'pending', created_by: state.user.email
      }]);
      toast('الإعلان اتسجل كمسودة. مفيش إرسال تلقائي — هتلاقي نسخة جاهزة تبعتها بنفسك.', 'ok');
      site(el);
    } catch (e) { toast('مش عارف أحفظ الإعلان: ' + failNote(e), 'bad'); }
  });

  /* Nothing sends itself yet. What does work today: the message, ready to
     copy, and a WhatsApp or mail link that opens with it already in place.
     It is labelled as not sent automatically, every time. */
  const renderManual = () => {
    const box = document.getElementById('bc-manual');
    if (!box) return;
    const channel = document.getElementById('bc-ch').value;
    const configured = channel === 'email' ? broadcastCfg.email_configured : broadcastCfg.whatsapp_configured;
    const body = val('bc-body');
    const subject = val('bc-subj') || 'سهلها لي';
    if (configured) { box.innerHTML = ''; return; }
    if (!body) {
      box.innerHTML = '<p class="note">اكتب الرسالة فوق، وهنجهزلك نسخة جاهزة تبعتها بنفسك — مفيش إرسال تلقائي لسه.</p>';
      return;
    }
    const link = channel === 'whatsapp'
      ? 'https://wa.me/?text=' + encodeURIComponent(body)
      : 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    box.innerHTML =
      '<div class="notice">' +
        '<b>مش بيتبعت تلقائي.</b> مفيش خدمة إرسال مربوطة، فالرسالة دي جاهزة تنسخها أو تفتحها في ' +
        (channel === 'whatsapp' ? 'واتساب' : 'بريدك') + ' وتبعتها بنفسك للمستلمين.' +
      '</div>' +
      '<div class="manual-msg" dir="auto">' + esc(body) + '</div>' +
      '<div class="row">' +
        '<button class="btn sm" id="bc-copy">انسخ الرسالة</button>' +
        '<a class="btn ghost sm" href="' + link + '" target="_blank" rel="noopener">' +
          (channel === 'whatsapp' ? 'افتح واتساب بالرسالة' : 'افتح بريدك بالرسالة') + '</a>' +
        '<button class="btn ghost sm" id="bc-copy-phones">انسخ أرقام المستلمين</button>' +
      '</div>';
    const copy = (text, label) => {
      const done = () => toast(label + ' اتنسخ.', 'ok');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => toast('مش عارف أنسخ من المتصفح ده.'));
      } else {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('مش عارف أنسخ من المتصفح ده.'); }
        ta.remove();
      }
    };
    document.getElementById('bc-copy').addEventListener('click', () => copy(body, 'الرسالة'));
    document.getElementById('bc-copy-phones').addEventListener('click', async () => {
      try {
        const rows = await audiences[document.getElementById('bc-aud').value]();
        const phones = rows.map(r => r.contact || r.customer_contact || r.customer_email || '').filter(Boolean);
        if (!phones.length) { toast('مفيش أرقام في المجموعة دي.'); return; }
        copy(phones.join('\n'), num(phones.length) + ' رقم');
      } catch (e) { toast('مش عارف أجيب الأرقام دلوقتي.'); }
    });
  };

  document.getElementById('bc-ch').addEventListener('change', renderManual);
  ['bc-body', 'bc-subj'].forEach(id => {
    const node = document.getElementById(id);
    if (node) node.addEventListener('input', renderManual);
  });
  renderManual();

  document.getElementById('bc-hist').innerHTML = history.length
    ? '<h3 class="sub-h">آخر الإعلانات</h3><div class="table-wrap"><table class="data"><thead>' +
      '<tr><th>الوقت</th><th>القناة</th><th>المستلمين</th><th>الرسالة</th><th>الحالة</th></tr></thead><tbody>' +
      history.map(h => '<tr>' +
        '<td class="nowrap">' + esc(when(h.created_at)) + '</td>' +
        '<td>' + (h.channel === 'email' ? 'إيميل' : 'واتساب') + '</td>' +
        '<td>' + esc(h.recipient_count == null ? '—' : num(h.recipient_count)) + '</td>' +
        '<td class="clip">' + esc((h.subject ? h.subject + ' — ' : '') + (h.body || '').slice(0, 90)) + '</td>' +
        '<td>' + statusPill(h.status) + '</td>' +
      '</tr>').join('') + '</tbody></table></div>'
    : '<p class="note">مفيش إعلانات اتبعتت لسه.</p>';

  function val(id) {
    const node = document.getElementById(id);
    return node ? node.value.trim() : '';
  }
}

function field(id, label, value, dir, placeholder) {
  return '<label>' + esc(label) +
    '<input id="' + id + '" type="text" ' + (dir ? 'dir="' + dir + '" ' : '') +
    'value="' + esc(value) + '" placeholder="' + esc(placeholder || '') + '" /></label>';
}

/* ------------------------------------------------------------------- faq -- */

async function faq(el) {
  const rows = await soft('faqs', 'select=*&order=sort');
  if (!rows.length) {
    el.innerHTML = '<div class="card">' +
      emptyState('مفيش أسئلة على السيرفر',
        'الأسئلة اللي على الموقع لسه مكتوبة في الصفحة. أول ما تضيف سؤال من هنا، القائمة دي هي اللي بتظهر للناس.') +
      '<div class="row"><button id="seed" class="btn">ابدأ بقائمة فاضية وأضف أول سؤال</button></div>' +
      '<div id="new-box"></div></div>';
    document.getElementById('seed').addEventListener('click', () => { el.querySelector('#new-box').innerHTML = faqForm(null, rows.length); wireForm(el, null); });
    return;
  }

  el.innerHTML =
    '<div class="card">' +
      '<div class="card-head"><h2>الأسئلة الشائعة</h2>' +
        '<button id="add" class="btn sm">سؤال جديد</button></div>' +
      '<div id="new-box"></div>' +
      '<div class="faq-list">' +
        rows.map((r, i) =>
          '<div class="faq-row" data-id="' + esc(r.id) + '">' +
            '<div class="faq-head">' +
              '<b>' + esc(r.question_ar) + '</b>' +
              '<div class="row">' +
                '<button class="link" data-move="up" data-id="' + esc(r.id) + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
                '<button class="link" data-move="down" data-id="' + esc(r.id) + '" ' + (i === rows.length - 1 ? 'disabled' : '') + '>↓</button>' +
                '<button class="link" data-edit="' + esc(r.id) + '">تعديل</button>' +
                '<button class="link danger" data-del="' + esc(r.id) + '">حذف</button>' +
                (r.is_published ? '' : '<span class="pill muted">مخفي</span>') +
              '</div>' +
            '</div>' +
            '<p class="muted clip">' + esc((r.answer_ar || '').slice(0, 140)) + '</p>' +
            '<div class="faq-edit" hidden></div>' +
          '</div>').join('') +
      '</div>' +
      '<p class="note">الترتيب هنا هو ترتيب الظهور على الموقع.</p>' +
    '</div>';

  document.getElementById('add').addEventListener('click', () => {
    document.getElementById('new-box').innerHTML = faqForm(null, rows.length);
    wireForm(el, null);
  });

  el.querySelectorAll('[data-edit]').forEach(b => {
    b.addEventListener('click', () => {
      const row = b.closest('.faq-row');
      const item = rows.find(r => r.id === b.dataset.edit);
      const box = row.querySelector('.faq-edit');
      box.hidden = !box.hidden;
      if (!box.hidden) { box.innerHTML = faqForm(item, item.sort); wireForm(el, item); }
    });
  });

  el.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', async () => {
      if (!confirm('تحذف السؤال ده من الموقع؟')) return;
      try { await db.remove('faqs', 'id=eq.' + b.dataset.del); toast('السؤال اتحذف.', 'ok'); faq(el); }
      catch (e) { toast('الحذف مامشيش: ' + failNote(e), 'bad'); }
    });
  });

  el.querySelectorAll('[data-move]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const i = rows.findIndex(r => r.id === id);
      const j = b.dataset.move === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= rows.length) return;
      const a = rows[i], c = rows[j];
      try {
        await db.update('faqs', 'id=eq.' + a.id, { sort: c.sort });
        await db.update('faqs', 'id=eq.' + c.id, { sort: a.sort });
        faq(el);
      } catch (e) { toast('الترتيب مامشيش: ' + failNote(e), 'bad'); }
    });
  });

  function wireForm(container, item) {
    const box = item ? container.querySelector('.faq-row[data-id="' + item.id + '"] .faq-edit') : container.querySelector('#new-box');
    if (!box) return;
    box.querySelector('[data-faq-save]').addEventListener('click', async () => {
      const data = {
        question_ar: box.querySelector('[name=q-ar]').value.trim(),
        answer_ar: box.querySelector('[name=a-ar]').value.trim(),
        question_en: box.querySelector('[name=q-en]').value.trim() || null,
        answer_en: box.querySelector('[name=a-en]').value.trim() || null,
        is_published: box.querySelector('[name=pub]').checked
      };
      if (!data.question_ar || !data.answer_ar) { toast('السؤال والجواب بالعربي لازم يكونوا مكتوبين.'); return; }
      try {
        if (item) await db.update('faqs', 'id=eq.' + item.id, data);
        else await db.insert('faqs', [Object.assign({ sort: (item ? item.sort : 999) }, data)]);
        toast('السؤال اتحفظ.', 'ok');
        faq(container);
      } catch (e) { toast('الحفظ مامشيش: ' + failNote(e), 'bad'); }
    });
  }
}

function faqForm(item, sort) {
  const v = k => esc((item && item[k]) || '');
  return '<div class="form">' +
    '<label>السؤال (عربي) <input name="q-ar" type="text" value="' + v('question_ar') + '" /></label>' +
    '<label>الجواب (عربي) <textarea name="a-ar" rows="3">' + v('answer_ar') + '</textarea></label>' +
    '<label>السؤال (إنجليزي، اختياري) <input name="q-en" type="text" dir="ltr" value="' + v('question_en') + '" /></label>' +
    '<label>الجواب (إنجليزي، اختياري) <textarea name="a-en" rows="3" dir="ltr">' + v('answer_en') + '</textarea></label>' +
    '<label class="switch"><input name="pub" type="checkbox" ' + ((!item || item.is_published) ? 'checked' : '') + ' /> <span>ظاهر على الموقع</span></label>' +
    '<button class="btn" data-faq-save>حفظ</button>' +
  '</div>';
}

/* -------------------------------------------------------------- teachers -- */

const PLAN_KEYS = ['149', '249', '449', '699'];

async function teachers(el) {
  const [rows, subsRows, stuRows, fileRows] = await Promise.all([
    soft('teachers', 'select=id,name,phone,subject,slug,plan,status,data,created_at,powered_by_hidden&order=created_at.desc').catch(() => []),
    soft('v_subscriptions', 'select=*&product=eq.teachers').catch(() => []),
    soft('students', 'select=id').catch(() => []),
    soft('teacher_files', 'select=bytes').catch(() => [])
  ]);
  if (!rows.length) {
    el.innerHTML = '<div class="card">' + emptyState('مفيش مدرسين مسجلين',
      'أول ما مدرس يعمل حساب من تطبيق المدرسين، بيظهر هنا بباقته وحالته.') + '</div>';
    return;
  }
  const subOf = id => subsRows.find(s => s.teacher_id === id) || null;

  const st = t => String(t.status || 'active');
  const activeCount = rows.filter(t => st(t) === 'active').length;
  const suspendedCount = rows.filter(t => st(t) === 'suspended').length;
  const pendingCount = rows.filter(t => st(t) === 'pending').length;
  const sites = rows.filter(t => t.slug).length;
  const bytes = fileRows.reduce((a, f) => a + Number(f.bytes || 0), 0);
  const storage = bytes >= 1073741824 ? (bytes / 1073741824).toFixed(1) + ' جيجا'
    : bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' ميجا'
    : Math.round(bytes / 1024) + ' كيلو';

  const kpi = (label, value, tone) => '<div class="kpi' + (tone ? ' ' + tone : '') + '"><b>' + value + '</b><span>' + label + '</span></div>';

  el.innerHTML =
    '<div class="card"><div class="card-head"><h2>المنصة</h2><span class="muted">أرقام حقيقية من قاعدة البيانات</span></div>' +
      '<div class="kpis">' +
        kpi('مدرسين', num(rows.length)) +
        kpi('مفعّلين', num(activeCount), 'ok') +
        kpi('موقوفين', num(suspendedCount), suspendedCount ? 'bad' : '') +
        kpi('مستنيين موافقة', num(pendingCount), pendingCount ? 'warn' : '') +
        kpi('طلبة على المنصة', num(stuRows.length)) +
        kpi('صفحات منشورة', num(sites)) +
        kpi('مساحة الملفات', storage) +
      '</div></div>' +
    '<div class="card">' +
      '<div class="card-head"><h2>المدرسين</h2><span class="muted">' + num(rows.length) + ' مدرس</span></div>' +
      '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th>المدرس</th><th>الحالة</th><th>الباقة</th><th>الاشتراك</th><th>ينتهي</th><th>تحكم</th></tr></thead><tbody>' +
        rows.map(t => {
          const s = subOf(t.id);
          const plan = String(t.plan || (t.data && t.data.plan && t.data.plan.key) || '149').replace(/[^0-9]/g, '') || '149';
          return '<tr>' +
            '<td><b>' + esc(t.name || '') + '</b><br><span class="muted">' + esc(t.phone || '') + ' · ' + esc(t.subject || '') + '</span></td>' +
            '<td>' + statusPill(st(t) === 'active' ? 'active' : st(t)) + '</td>' +
            '<td>' + esc(plan) + ' ج.م</td>' +
            '<td>' + (s ? statusPill(s.effective_status) : '<span class="muted">—</span>') + '</td>' +
            '<td class="nowrap">' + esc(s && s.renews_at ? when(s.renews_at, false) : '—') + '</td>' +
            '<td class="actions">' +
              '<button class="btn sm" data-t="activate" data-id="' + esc(t.id) + '" data-plan="' + esc(plan) + '">تفعيل</button>' +
              '<button class="btn ghost sm" data-t="extend" data-id="' + esc(t.id) + '" data-plan="' + esc(plan) + '">+30 يوم</button>' +
              '<button class="btn ghost sm" data-t="cancel" data-id="' + esc(t.id) + '" data-plan="' + esc(plan) + '">إيقاف الاشتراك</button>' +
              (st(t) === 'active'
                ? '<button class="btn ghost sm" data-s="suspended" data-id="' + esc(t.id) + '">إيقاف الحساب</button>'
                : '<button class="btn sm" data-s="active" data-id="' + esc(t.id) + '">تفعيل الحساب</button>') +
              (st(t) === 'pending' ? '<button class="btn ghost sm" data-s="rejected" data-id="' + esc(t.id) + '">رفض الطلب</button>' : '') +
            '</td></tr>';
        }).join('') + '</tbody></table></div>' +
      '<p class="note">التفعيل من هنا بيحرّك حالة الاشتراك في نفس اللحظة، وبيفتح للمدرس النشر في تطبيقه.</p>' +
    '</div>';

  el.querySelectorAll('[data-t]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const plan = b.dataset.plan;
      const act = b.dataset.t;
      const now = new Date();
      const plus30 = new Date(now.getTime() + 30 * 86400000).toISOString();
      b.disabled = true;
      try {
        const data = (rows.find(r => r.id === id) || {}).data || {};
        const planObj = Object.assign({}, data.plan || {}, {
          key: 'p' + plan,
          active: act !== 'cancel',
          expiresAt: act === 'cancel' ? now.toISOString() : plus30
        });
        await db.update('teachers', 'id=eq.' + id, {
          plan, data: Object.assign({}, data, { plan: planObj })
        });
        const s = subOf(id);
        if (s) {
          await db.update('subscriptions', 'id=eq.' + s.id, act === 'cancel'
            ? { status: 'canceled', canceled_at: now.toISOString() }
            : { status: 'active', current_period_end: plus30, trial_ends_at: now.toISOString() });
        } else {
          await db.insert('subscriptions', [{
            teacher_id: id, product: 'teachers', status: act === 'cancel' ? 'canceled' : 'active',
            current_period_end: plus30, name: (rows.find(r => r.id === id) || {}).name || null,
            contact: (rows.find(r => r.id === id) || {}).phone || null
          }]);
        }
        toast('اتعدّل.', 'ok');
        teachers(el);
      } catch (e) {
        toast('التغيير ماحصلش: ' + failNote(e), 'bad');
        b.disabled = false;
      }
    });
  });

  /* account status: approve, suspend, reactivate, reject */
  el.querySelectorAll('[data-s]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const next = b.dataset.s;
      const label = next === 'active' ? 'تفعيل الحساب' : next === 'suspended' ? 'إيقاف الحساب' : 'رفض الطلب';
      if (!confirm(label + '؟')) return;
      b.disabled = true;
      try {
        await db.update('teachers', 'id=eq.' + id, { status: next });
        toast(label + ' تم.', 'ok');
        teachers(el);
      } catch (e) {
        toast('التغيير ماحصلش: ' + failNote(e), 'bad');
        b.disabled = false;
      }
    });
  });
}
