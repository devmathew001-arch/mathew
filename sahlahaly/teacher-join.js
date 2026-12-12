/* ==========================================================================
   sahlahaly · teacher-join.js
   --------------------------------------------------------------------------
   The teacher onboarding on the main site: the seventeen things Mathew listed,
   in his order, over six steps, then the subscription step.

   Nothing is invented here that the teacher system does not already own:
     · the account is a real Supabase auth user (email t.<phone>@example.com,
       exactly the shape teachers/app.js signs in with),
     · the teacher is a row in the same `teachers` table, with the full profile
       in its `data` column, so the dashboard and the public page read it,
     · the first stage comes from the education type, because the dashboard
       needs one before a lesson can be published,
     · the subscription is a request in the same table the owner console reads
       (rpc start_request), and the teacher's plan starts on the free first
       week, so the dashboard opens right away.
   ========================================================================== */
(function () {
  'use strict';

  var SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var SESS_KEY = 'sahlahaly.teachers.sess.v1';
  var PEND_KEY = 'sahlahaly.pending.v1';
  var GOOGLE_CLIENT_ID = '549502960824-gmcaqmqh65s0h1bp6p6bhm367jkvntc6.apps.googleusercontent.com';
  /* the same onboarding serves every service on the site; ?service= names it */
  var SERVICES = {
    teachers: { ar: 'موقع المدرس', en: 'teacher site', arTitle: 'موقعك كمدرس', enTitle: 'teacher site', arNum: 'المدرس', enNum: "The teacher's" },
    bookings: { ar: 'نظام الحجوزات', en: 'booking system', arTitle: 'نظام الحجوزات', enTitle: 'booking system', arNum: 'المطعم', enNum: "The restaurant's" },
    menu: { ar: 'منيو وطلبات', en: 'menu and orders', arTitle: 'منيو وطلبات', enTitle: 'menu and orders', arNum: 'المطعم', enNum: "The restaurant's" },
    invitations: { ar: 'الدعوات', en: 'invitations', arTitle: 'الدعوات', enTitle: 'invitations', arNum: 'المناسبة', enNum: "The event's" }
  };
  var SERVICE = (function () {
    try {
      var k = (new URLSearchParams(location.search).get('service') || 'teachers').toLowerCase();
      return SERVICES[k] ? k : 'teachers';
    } catch (e) { return 'teachers'; }
  })();

  function paintService() {
    var svc = SERVICES[SERVICE];
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set('tj-svc-kicker', svc.ar);
    set('tj-svc-kicker-en', svc.en);
    set('tj-svc-title', svc.arTitle);
    set('tj-svc-title-en', svc.enTitle);
    set('tj-svc-slug', svc.ar);
    set('tj-svc-number', svc.arNum || 'المشروع');
    set('tj-svc-step1', svc.arNum || 'المشروع');
    set('tj-svc-step1-en', svc.arNum === 'المدرس' ? 'teacher' : 'business');
    set('tj-svc-desc', svc.arNum || 'المشروع');
    set('tj-svc-logo', svc.arNum || 'المشروع');
    set('tj-svc-logo-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-step4', svc.arNum === 'المدرس' ? 'المواد والأسعار' : 'الأسعار');
    set('tj-svc-step4-en', svc.arNum === 'المدرس' ? 'Subjects and prices' : 'Prices');
    set('tj-svc-dot4', svc.arNum === 'المدرس' ? 'المواد والأسعار' : 'الأسعار');
    set('tj-svc-dot4-en', svc.arNum === 'المدرس' ? 'Subjects & prices' : 'Prices');
    set('tj-svc-caps', svc.arNum === 'المدرس' ? 'الطلاب' : 'العملاء');
    set('tj-svc-caps-en', svc.arNum === 'المدرس' ? 'students' : 'customers');
    set('tj-svc-lesson', svc.arNum === 'المدرس' ? 'الحصة' : 'الخدمة');
    set('tj-svc-lesson-en', svc.arNum === 'المدرس' ? 'lesson' : 'service');
    var eduBlock = document.getElementById('tj-edu-block');
    if (eduBlock) eduBlock.style.display = (svc.arNum === 'المدرس') ? '' : 'none';
    set('tj-svc-team', svc.arNum || 'المشروع');
    set('tj-svc-team-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-desc-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-number-en', svc.enNum || "The service's");
    set('tj-svc-slug-en', svc.en.charAt(0).toUpperCase() + svc.en.slice(1));
    document.title = t('ابدأ ' + svc.ar + ' — سهلهالي', 'Start your ' + svc.en + ' — sahlahaly');
  }

  var COUNTRIES = [
    { code: 'EG', dial: '+20', flag: '🇪🇬', len: [10], label: 'مصر' },
    { code: 'SA', dial: '+966', flag: '🇸🇦', len: [9], label: 'السعودية' },
    { code: 'QA', dial: '+974', flag: '🇶🇦', len: [8], label: 'قطر' },
    { code: 'BH', dial: '+973', flag: '🇧🇭', len: [8], label: 'البحرين' }
  ];

  function fillCountries() {
    ['tj-owner-cc', 'tj-cc'].forEach(function (id) {
      var sel = document.getElementById(id);
      if (!sel || sel.options.length) return;
      sel.innerHTML = COUNTRIES.map(function (c) {
        return '<option value="' + c.code + '"' + (c.code === 'EG' ? ' selected' : '') + '>' + c.flag + ' ' + c.dial + '</option>';
      }).join('');
    });
  }

  function phoneValue(inputId, ccId) {
    var raw = digits(val(inputId)).replace(/^0+/, '');
    var sel = document.getElementById(ccId);
    var code = (sel && sel.value) || 'EG';
    var country = COUNTRIES.filter(function (c) { return c.code === code; })[0] || COUNTRIES[0];
    return raw ? { ok: raw.length >= 7 && raw.length <= 11, e164: country.dial + raw, country: country.code } : { ok: false, e164: '', country: code };
  }

  var EMAIL_CODE_READY = false;  /* the email-code way in switches on when Brevo exists */
  /* ---------- the robot check ----------
     One thin layer over whichever provider is switched on: a reCAPTCHA v2
     checkbox, or Cloudflare Turnstile while that is still the live one. The
     booking app's server holds the secret and makes the decision; this page
     only carries the token there. A provider with no site key renders nothing
     and never blocks the flow. */
  var CAPTCHA = {
    turnstileKey: '0x4AAAAAAGsUzUICZM8Ufoo8',
    recaptchaKey: '',   /* his reCAPTCHA v2 checkbox site key goes here */
    verifyUrl: 'https://sahlahaly-booking.vercel.app/api/public/turnstile/verify'
  };
  var TURNSTILE_TEST_KEY = '1x00000000000000000000AA';  /* Cloudflare's public visible-widget test key */
  function captchaProvider() {
    if (CAPTCHA.recaptchaKey) return 'recaptcha';
    if (CAPTCHA.turnstileKey) return 'turnstile';
    return '';
  }
  function captchaKey() {
    var p = captchaProvider();
    if (!p) return '';
    try { if (p === 'turnstile' && new URLSearchParams(location.search).get('turnstile') === 'test') return TURNSTILE_TEST_KEY; } catch (e) {}
    return p === 'recaptcha' ? CAPTCHA.recaptchaKey : CAPTCHA.turnstileKey;
  }
  var captchaToken = '';
  var captchaOkFor = '';
  var captchaRendered = false;
  var captchaWidget = null;
  var gisLoading = false;
  var authTok = null, authRef = null, authUid = null, authEmail = '', authName = '';
  var APP = 'teachers/app.html';

  /* plans fall back to these if the price list cannot be read */
  var PLANS = [
    { id: 'teachers_30', key: 'p30', cap: 30, price: 149 },
    { id: 'teachers_100', key: 'p100', cap: 100, price: 249 },
    { id: 'teachers_300', key: 'p300', cap: 300, price: 449 },
    { id: 'teachers_1000', key: 'p1000', cap: 1000, price: 699 }
  ];

  var PRESETS = [
    ['#6ea8ff', '#a78bfa'], ['#20d9b4', '#3fa9f5'], ['#f0a6d0', '#a78bfa'],
    ['#ffb066', '#ff7a7a'], ['#8ee3a1', '#3fa9f5'], ['#c9a227', '#7a5cff']
  ];

  var AR_MAP = { 'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh',
    'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a',
    'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a',
    'ة': 'a', 'ء': '', 'ئ': 'e', 'ؤ': 'o', 'ﻻ': 'la' };

  /* ---------- small helpers ---------- */

  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }
  function num(id) { var n = Number(val(id)); return isFinite(n) ? n : 0; }
  function lang() { return (document.documentElement.lang || 'ar').indexOf('en') === 0 ? 'en' : 'ar'; }
  function t(ar, en) { return lang() === 'en' ? en : ar; }
  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function digits(v) { return String(v || '').replace(/\D/g, ''); }
  function phoneOk(v) { return /^01[0125]\d{8}$/.test(digits(v)); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 3 | 8);
      return v.toString(16);
    });
  }
  function slugify(v) {
    var out = '';
    String(v || '').split('').forEach(function (ch) {
      if (AR_MAP[ch] !== undefined) out += AR_MAP[ch];
      else if (/[a-zA-Z0-9]/.test(ch)) out += ch.toLowerCase();
      else out += ' ';
    });
    return out.replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  }

  /* ---------- supabase ---------- */

  function sb(path, method, body, tok, extra) {
    var headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    if (extra) Object.keys(extra).forEach(function (k) { headers[k] = extra[k]; });
    var opts = { method: method || 'GET', headers: headers };
    if (body !== undefined && body !== null) opts.body = JSON.stringify(body);
    return fetch(SB_URL + path, opts).then(function (r) {
      return r.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { message: txt }; }
        return { ok: r.ok, status: r.status, body: data };
      });
    }).catch(function (e) { return { ok: false, status: 0, body: { message: String(e) } }; });
  }

  function loadPlans() {
    return sb('/rest/v1/plans?select=id,name_ar,name_en,price_egp,sort&product=eq.teachers&is_active=eq.true&order=sort')
      .then(function (r) {
        if (!r.ok || !Array.isArray(r.body) || !r.body.length) return PLANS;
        return r.body.map(function (row) {
          var cap = Number(String(row.id).replace(/\D/g, '')) || 0;
          return {
            id: row.id,
            key: 'p' + cap,
            cap: cap,
            price: Number(row.price_egp) || 0,
            label: lang() === 'en' ? (row.name_en || '') : (row.name_ar || '')
          };
        }).filter(function (p) { return p.cap > 0; });
      });
  }

  /* ---------- state ---------- */

  var steps = Array.prototype.slice.call(document.querySelectorAll('.start-step'));
  var dots = Array.prototype.slice.call(document.querySelectorAll('#tj-dots > span'));
  var form = $('tj-form');
  var warn = $('tj-warn');
  var backBtn = $('tj-back');
  var nextBtn = $('tj-next');
  var sendBtn = $('tj-send');
  var doneBox = $('tj-done');
  var summaryBox = $('tj-summary');
  var current = 0;
  var sending = false;
  var subjects = [];
  var images = { logo: '', photo: '', cover: '' };
  var plans = PLANS.slice();
  var planKey = 'p30';
  var slugTouched = false;

  /* ---------- images ---------- */

  function shrink(file, maxW, maxH, preferPng) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('no file')); return; }
      if (!/^image\//.test(file.type)) { reject(new Error('not an image')); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxW / img.width, maxH / img.height);
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = preferPng ? 'rgba(0,0,0,0)' : '#ffffff';
        if (!preferPng) ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var out = preferPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82);
        var quality = 0.82;
        while (out.length > 420000 && quality > 0.4 && !preferPng) {
          quality -= 0.12;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  function wireImage(inputId, slot, maxW, maxH, preferPng) {
    var input = $(inputId);
    if (!input) return;
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var box = $('tj-' + slot + '-preview');
      var nameBox = $('tj-' + slot + '-name');
      if (file.size > 12 * 1024 * 1024) {
        showWarn(t('الصورة كبيرة أوي، اختار صورة أصغر من ١٢ ميجا.', 'That image is too big; pick one under 12 MB.'));
        input.value = '';
        return;
      }
      box.innerHTML = '<span>' + esc(t('بنصغّر الصورة…', 'Shrinking the image…')) + '</span>';
      shrink(file, maxW, maxH, preferPng).then(function (dataUrl) {
        images[slot] = dataUrl;
        $('tj-' + slot + '-val').value = dataUrl;
        box.innerHTML = '<img src="' + dataUrl + '" alt="" />';
        $('tj-tile-' + slot).classList.add('on');
        if (nameBox) nameBox.textContent = file.name;
        renderSummary();
      }).catch(function () {
        box.innerHTML = '<span>' + esc(t('الصورة مش مقروءة', 'That image cannot be read')) + '</span>';
        showWarn(t('مش قادرين نقرا الصورة دي، جرّب صورة تانية (JPG أو PNG).', 'We cannot read that image; try another JPG or PNG.'));
      });
    });
  }

  /* ---------- subjects ---------- */

  function paintSubjects() {
    var box = $('tj-subjects');
    box.innerHTML = subjects.length ? subjects.map(function (s, i) {
      return '<span class="tj-chip">' + esc(s) +
        '<button type="button" data-subject-del="' + i + '" aria-label="' + esc(t('امسح', 'Remove')) + '">×</button></span>';
    }).join('') : '<span class="tj-count">' + esc(t('لسه مفيش مواد.', 'No subjects yet.')) + '</span>';
  }

  function addSubject(raw) {
    var s = String(raw || '').trim();
    if (!s) return;
    if (subjects.some(function (x) { return x === s; })) return;
    if (subjects.length >= 8) { showWarn(t('٨ مواد كفاية.', 'Eight subjects is the limit.')); return; }
    subjects.push(s);
    paintSubjects();
    renderSummary();
  }

  /* ---------- colours ---------- */

  function paintSwatches() {
    var box = $('tj-swatches');
    box.innerHTML = PRESETS.map(function (pair, i) {
      return '<button type="button" class="tj-swatch" data-preset="' + i + '" style="background:linear-gradient(135deg,' +
        pair[0] + ',' + pair[1] + ')" aria-label="' + esc(t('لون جاهز', 'Preset colour')) + ' ' + (i + 1) + '"></button>';
    }).join('');
  }

  /* ---------- slug ---------- */

  function baseUrl() {
    return location.href.replace(/[^/]*$/, '');
  }

  function slugValue() {
    var typed = val('tj-slug').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return typed;
  }

  function paintSlug() {
    var slug = slugValue() || 'teacher';
    var link = baseUrl() + APP + '#/t/' + slug;
    $('tj-slug-preview').innerHTML = '<b>' + esc(link) + '</b>';
    return slug;
  }

  function autoSlug() {
    if (slugTouched) return;
    var base = slugify(val('tj-name')) || '';
    if (base.length < 3) base = 'teacher';
    $('tj-slug').value = base;
    paintSlug();
  }

  /* the plan cap names the service's customers, not teachers everywhere */
  function capAr() { return SERVICES[SERVICE].arNum === 'المدرس' ? 'طالب' : 'عميل'; }
  function capEn() { return SERVICES[SERVICE].arNum === 'المدرس' ? 'students' : 'customers'; }

  /* ---------- plans ---------- */

  function paintPlans() {
    var box = $('tj-plans');
    box.innerHTML = plans.map(function (p) {
      return '<label class="tj-plan' + (p.key === planKey ? ' on' : '') + '">' +
        '<input type="radio" name="tj-plan" value="' + esc(p.key) + '"' + (p.key === planKey ? ' checked' : '') + ' />' +
        '<b>' + esc(t(p.cap + ' ' + capAr(), p.cap + ' ' + capEn())) + '</b>' +
        '<span class="tj-price">' + p.price + ' <small>' + esc(t('ج.م / شهر', 'EGP / month')) + '</small></span>' +
        '<span class="tj-plan-note">' + esc(t('أول أسبوع مجاني، وبعدها ' + p.price + ' ج.م في الشهر.',
          'First week free, then ' + p.price + ' EGP a month.')) + '</span>' +
      '</label>';
    }).join('');
  }

  /* ---------- summary + review ---------- */

  function rows() {
    var payment = [];
    if (val('tj-bank')) payment.push(t('بنكي', 'bank'));
    if (val('tj-instapay')) payment.push('InstaPay');
    if (val('tj-wallet')) payment.push(t('محفظة', 'wallet'));
    if (val('tj-fawry')) payment.push(t('فوري', 'Fawry'));
    var prices = [];
    if (num('tj-price-lesson')) prices.push(t('الحصة ', 'lesson ') + num('tj-price-lesson'));
    if (num('tj-price-month')) prices.push(t('الشهر ', 'month ') + num('tj-price-month'));
    if (num('tj-price-term')) prices.push(t('الترم ', 'term ') + num('tj-price-term'));
    return [
      [t('اسمك', 'Your name'), val('tj-owner-name'), 0],
      [t('رقم موبايلك', 'Your mobile'), val('tj-owner-phone'), 0],
      [t('اسم المشروع', 'Project name'), val('tj-name'), 0],
      [t('رقم موبايل المشروع', 'Project mobile'), val('tj-phone'), 0],
      [t('وصف المدرس', 'Description'), val('tj-desc'), 0],
      [t('مدرسة أو سنتر', 'School or centre'), val('tj-edu'), 0],
      [t('اللوجو', 'Logo'), images.logo ? t('اترفع', 'uploaded') : '', 1],
      [t('الصورة الشخصية', 'Profile photo'), images.photo ? t('اترفعت', 'uploaded') : '', 1],
      [t('صورة الغلاف', 'Cover photo'), images.cover ? t('اترفعت', 'uploaded') : '', 1],
      [t('نبذة شخصية', 'Personal bio'), val('tj-bio'), 2],
      [t('سنوات الخبرة', 'Years of experience'), val('tj-years'), 2],
      [t('مدرس أو فريق عمل', 'Teacher or team'), val('tj-team'), 2],
      [t('المواد الدراسية', 'Subjects'), subjects.join(' · '), 3],
      [t('أسعار الاشتراكات', 'Subscription prices'), prices.join(' · '), 3],
      [t('طرق الدفع', 'Payment methods'), payment.join(' · '), 4],
      [t('رقم التواصل', 'Contact number'), val('tj-phone'), 4],
      [t('بيانات المساعد', 'Assistant'), [val('tj-asst-name'), val('tj-asst-phone')].filter(Boolean).join(' · '), 4],
      [t('ألوان الموقع', 'Website colours'), val('tj-color-primary') + ' · ' + val('tj-color-accent'), 5],
      [t('روابط السوشيال', 'Social links'),
        ['tj-fb', 'tj-ig', 'tj-tiktok', 'tj-wa'].map(val).filter(Boolean).length + ' ' + t('روابط', 'links'), 5],
      [t('رابط موقع المدرس', 'Teacher site link'), slugValue(), 5]
    ];
  }

  function renderSummary() {
    if (!authTok) { summaryBox.hidden = true; return; }
    var grid = $('tj-summary-grid');
    if (!grid) return;
    var filled = rows().filter(function (r) { return String(r[1] || '').length; });
    if (!filled.length) { summaryBox.hidden = true; return; }
    summaryBox.hidden = false;
    grid.innerHTML = filled.slice(0, 8).map(function (r) {
      var v = String(r[1] || '');
      if (v.length > 46) v = v.slice(0, 44) + '…';
      return '<div><span>' + esc(r[0]) + '</span><b>' + esc(v) + '</b></div>';
    }).join('');
  }

  function renderReview() {
    var box = $('tj-review');
    box.innerHTML = rows().map(function (r) {
      return '<div class="tj-review-row">' +
        '<span>' + esc(r[0]) + '</span>' +
        '<b>' + (String(r[1] || '').length ? esc(String(r[1]).slice(0, 90)) : '—') + '</b>' +
        '<button type="button" data-goto="' + r[2] + '">' + esc(t('تعديل', 'Edit')) + '</button>' +
      '</div>';
    }).join('');
  }

  /* ---------- validation ---------- */

  function validate(step) {
    if (step === 0) {
      if (val('tj-owner-name').length < 3) return t('اكتب اسمك.', 'Write your name.');
      if (!phoneValue('tj-owner-phone', 'tj-owner-cc').ok) return t('اكتب رقم موبايلك صح، واختار علم بلدك.', 'Write your mobile number correctly and pick your country.');
      if (val('tj-name').length < 3) return t('اكتب اسم المشروع زي ما الطلبة هتشوفه.', 'Write the project name students will see.');
      if (!phoneValue('tj-phone', 'tj-cc').ok) return t('اكتب رقم التواصل صح، واختار علم البلد.', 'Write the contact number correctly and pick the country.');
      if (val('tj-desc').length < 10) return t('اكتب وصف قصير للمشروع (١٠ حروف على الأقل).', 'Write a short description (10 characters or more).');
      if (!val('tj-edu')) return t('اختار مدرسة أو سنتر.', 'Choose school or centre.');
    }
    if (step === 1) {
      if (!images.logo) return t('ارفع لوجو المدرس.', 'Upload the teacher logo.');
      if (!images.photo) return t('ارفع الصورة الشخصية.', 'Upload the profile photo.');
    }
    if (step === 2) {
      if (val('tj-bio').length < 10) return t('اكتب نبذة شخصية (١٠ حروف على الأقل).', 'Write a personal bio (10 characters or more).');
      var y = val('tj-years');
      if (y === '' || Number(y) < 0 || Number(y) > 60) return t('اكتب سنوات الخبرة برقم من ٠ لـ ٦٠.', 'Write the years of experience as a number from 0 to 60.');
      if (!val('tj-team')) return t('اختار مدرس لوحده ولا فريق عمل.', 'Choose teacher alone or a team.');
    }
    if (step === 3) {
      if (!subjects.length) return t('ضيف مادة واحدة على الأقل.', 'Add at least one subject.');
      if (!num('tj-price-lesson') && !num('tj-price-month') && !num('tj-price-term')) {
        return t('اكتب سعر واحد على الأقل: الحصة أو الشهر أو الترم.', 'Write at least one price: per lesson, monthly or per term.');
      }
      var from = val('tj-term-from'), to = val('tj-term-to');
      if (from && to && from > to) return t('ميعاد نهاية الترم قبل بدايته.', 'The term ends before it starts.');
    }
    if (step === 4) {
      if (!val('tj-bank') && !val('tj-instapay') && !val('tj-wallet') && !val('tj-fawry')) {
        return t('اكتب طريقة دفع واحدة على الأقل عشان طلبتك يحوّلوا عليها.', 'Write at least one payment method your students can use.');
      }
      if (val('tj-asst-phone') && !phoneOk(val('tj-asst-phone'))) return t('رقم المساعد مش صحيح، أو سيب الخانة فاضية.', 'The assistant number is not valid, or leave it empty.');
    }
    if (step === 5) {
      var slug = slugValue();
      if (slug.length < 3) return t('اكتب لينك من ٣ حروف على الأقل (حروف إنجليزي وأرقام وشرطات).', 'Write a link with at least 3 characters (letters, numbers, dashes).');
    }
    if (step === 6) {
      if (!planKey) return t('اختار الباقة.', 'Choose a package.');
      if (!authTok) return t('سجّل بجوجل الأول (الخطوة اللي فوق)، وبعدها اضغط فعّل.', 'Sign in with Google first (the step above), then press activate.');
      if (captchaRendered && !captchaToken) return t('علّم على «أنا مش روبوت» الأول.', 'Tick the "I am not a robot" check first.');
    }
    return '';
  }


  /* the server, not this page, decides whether the robot check passed */
  function verifyCaptcha(token) {
    if (!captchaKey()) return Promise.resolve({ ok: true, skipped: true });
    if (!token) return Promise.resolve({ ok: false });
    return fetch(CAPTCHA.verifyUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      /* the wrapper takes the token under either name; the site key's own
         provider decides which one it reads */
      body: JSON.stringify({ token: token, response: token })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok && j && j.ok === true, status: r.status };
      });
    }).catch(function () { return { ok: false, network: true }; });
  }

  function captchaRefused(v) {
    showWarn(v.network
      ? t('مش قادرين نتأكد من فحص «أنا مش روبوت» دلوقتي. جرّب تاني.',
          'We could not confirm the "I am not a robot" check just now. Try again.')
      : t('فحص «أنا مش روبوت» ما نجحش. علّم عليه تاني وجرّب.',
          'The "I am not a robot" check did not pass. Tick it again and retry.'));
    resetCaptcha();
  }

  /* ---------- sign in with Google, before anything else ---------- */

  function loadGis(cb) {
    if (window.google && google.accounts && google.accounts.id) { cb(); return; }
    if (gisLoading) return;
    gisLoading = true;
    var sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true; sc.defer = true;
    sc.onload = cb;
    document.head.appendChild(sc);
  }

  function takeSession(j) {
    if (!j || !j.access_token) return false;
    authTok = j.access_token;
    authRef = j.refresh_token || authRef;
    authUid = (j.user && j.user.id) || authUid;
    var um = (j.user && j.user.user_metadata) || {};
    authEmail = (j.user && j.user.email) || um.email || authEmail;
    authName = um.full_name || um.name || authName;
    try { localStorage.setItem(PEND_KEY, JSON.stringify({ tok: authTok, ref: authRef, uid: authUid,
      email: authEmail, name: authName })); } catch (e) {}
    return true;
  }

  function googleCredential(res) {
    if (!res || !res.credential) { showWarn(t('جوجل ما رجّعش بيانات. جرّب تاني.', 'Google did not return anything. Try again.')); return; }
    fetch(SB_URL + '/auth/v1/token?grant_type=id_token', {
      method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', id_token: res.credential })
    }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
      if (!takeSession(j)) {
        showWarn(t('الدخول بجوجل ما نجحش. جرّب تاني.', 'Signing in with Google did not work. Try again.'));
        return;
      }
      signedInBox();
    }).catch(function () {
      showWarn(t('مشكلة في الاتصال بجوجل. جرّب تاني.', 'Could not reach Google. Try again.'));
    });
  }

  function mountGoogle() {
    if (!GOOGLE_CLIENT_ID) return;
    loadGis(function () {
      var host = document.getElementById('tj-gsi');
      if (!host || !window.google || !google.accounts || !google.accounts.id) return;
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: googleCredential, ux_mode: 'popup' });
      host.innerHTML = '';
      google.accounts.id.renderButton(host, { theme: 'filled_black', size: 'large', shape: 'pill',
        text: 'continue_with', locale: 'ar', width: 320 });
      var hint = document.getElementById('tj-gsi-wait');
      if (hint && host.querySelector('iframe, div[role=button]')) hint.hidden = true;
    });
  }

  /* what the Google session already proves: his email, and his name as a suggestion */
  function prefillFromGoogle() {
    var emailEl = document.getElementById('tj-google-email');
    if (!emailEl && authEmail) {
      var nameEl0 = document.getElementById('tj-name');
      if (nameEl0 && nameEl0.parentNode) {
        var box = document.createElement('div');
        box.className = 'field-block';
        box.innerHTML = '<label>' + t('الإيميل', 'Email') + '</label>' +
          '<p class="tj-note-line" style="margin:0"><b id="tj-google-email">' + authEmail + '</b></p>' +
          '<p class="tj-note-line">' + t('الإيميل اللي سجّلت بيه بجوجل، ومش بيتغير.',
            'The email you signed in with through Google; it does not change.') + '</p>';
        nameEl0.parentNode.parentNode.insertBefore(box, nameEl0.parentNode.nextSibling);
        emailEl = document.getElementById('tj-google-email');
      }
    }
    if (emailEl) emailEl.textContent = authEmail || '—';
    var ownerEl = document.getElementById('tj-owner-name');
    if (ownerEl && authName && !ownerEl.value.trim()) {
      ownerEl.value = authName;
      ownerEl.dataset.fromGoogle = '1';
    }
    renderSummary();
  }

  /* If the page itself arrived from an old cache, it has no gate in its markup.
     Build one, so nobody ever lands on the form without signing in first. */
  function ensureGate() {
    if (document.getElementById('tj-gate')) return;
    var form = document.getElementById('tj-form');
    if (!form) return;
    var gate = document.createElement('div');
    gate.className = 'tj-gate';
    gate.id = 'tj-gate';
    gate.innerHTML =
      '<h2>' + t('ادخل بحساب جوجل', 'Sign in with Google') + '</h2>' +
      '<p class="start-hint">' + t('جوجل هو الطريقة الوحيدة للدخول. مفيش كلمة سر ولا كود على الموبايل. سجّل الأول، وبعدها بنكمّل بيانات نظامك.',
        'Google is the only way in. No password, no phone code. Sign in first, then we fill in your system\'s details.') + '</p>' +
      '<div id="tj-gsi" class="tj-gsi"></div>' +
      '<p class="tj-note-line" id="tj-gsi-who" hidden></p>' +
      '<p class="tj-note-line" id="tj-gsi-wait">' + t('لو زرار جوجل مش ظاهر، الدخول بيتظبط دلوقتي — جرّب تحديث الصفحة بعد شوية.',
        'If the Google button is not showing, sign-in is being set up; refresh in a moment.') + '</p>';
    form.parentNode.insertBefore(gate, form);
    var actions = document.querySelector('.start-actions');
    if (actions) actions.hidden = true;
    var summary = document.getElementById('tj-summary');
    if (summary) summary.hidden = true;
  }


  /* ---------- the way in without Google, and getting a lost password back ---------- */

  function altBox(which) {
    var box = document.getElementById('tj-email-box');
    if (box) box.hidden = which !== 'email';
    if (which === 'email' && box) {
      var e = document.getElementById('tj-ec-email');
      if (e) e.focus();
    }
  }

  function say(id, message) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  }

  /* a code on the email, then straight in. No password anywhere. */
  function emailCodeSend() {
    var em = val('tj-ec-email');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say('tj-ec-msg', t('اكتب إيميل صحيح.', 'Write a valid email.')); return; }
    if (!EMAIL_CODE_READY) {
      say('tj-ec-msg', t('إرسال الكود بالإيميل لسه مش متفعّل عندنا. ادخل بجوجل دلوقتي، أو كلّمنا على واتساب ونظبطها معاك.',
        'Sending the code by email is not switched on yet. Use Google for now, or message us on WhatsApp and we will sort it out.'));
      return;
    }
    say('tj-ec-msg', t('بنبعت الكود…', 'Sending the code…'));
    fetch(SB_URL + '/auth/v1/otp', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: em, create_user: true }) })
      .then(function (r) { return r.ok; })
      .then(function (ok) {
        if (!ok) { say('tj-ec-msg', t('مقدرناش نبعت الكود. اتأكد من الإيميل.', 'We could not send the code. Check the email.')); return; }
        say('tj-ec-msg', t('بعتنالك كود على ' + em, 'We sent a code to ' + em));
        var s2 = document.getElementById('tj-ec-step2');
        if (s2) s2.hidden = false;
        var c = document.getElementById('tj-ec-code');
        if (c) c.focus();
      })
      .catch(function () { say('tj-ec-msg', t('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  function emailCodeVerify() {
    var em = val('tj-ec-email'), code = val('tj-ec-code');
    if (!code) { say('tj-ec-msg', t('اكتب الكود اللي وصلك.', 'Write the code you received.')); return; }
    fetch(SB_URL + '/auth/v1/verify', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email: em, token: code }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (res) {
        if (!res.ok || !takeSession(res.body)) {
          say('tj-ec-msg', t('الكود غلط أو خلص وقته.', 'The code is wrong or has expired.')); return;
        }
        altBox('');
        signedInBox();
      })
      .catch(function () { say('tj-ec-msg', t('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  function signedInBox() {
    var gate = document.getElementById('tj-gate');
    var form = document.getElementById('tj-form');
    var who = document.getElementById('tj-gsi-who');
    var me = document.getElementById('tj-gsi-me');
    var label = authEmail ? t('مسجّل بجوجل: ' + authEmail, 'Signed in with Google: ' + authEmail)
      : t('مسجّل بجوجل.', 'Signed in with Google.');
    if (who) { who.hidden = false; who.textContent = label; }
    if (me) { me.hidden = false; me.textContent = label; }
    var actions = document.querySelector('.start-actions');
    if (gate) gate.hidden = true;
    if (form) form.hidden = false;
    if (actions) actions.hidden = false;
    prefillFromGoogle();
  }

  /* the box sits on the last step, just before the account is created */
  function captchaHost() { return document.getElementById('tj-captcha'); }

  function loadScript(src, cb) {
    var sc = document.createElement('script');
    sc.src = src; sc.async = true; sc.defer = true; sc.onload = cb;
    document.head.appendChild(sc);
  }

  function mountCaptcha() {
    var host = captchaHost();
    var key = captchaKey();
    var p = captchaProvider();
    if (!host || !key || captchaRendered) return;
    host.hidden = false;
    if (p === 'recaptcha') {
      if (!(window.grecaptcha && window.grecaptcha.render)) {
        loadScript('https://www.google.com/recaptcha/api.js?render=explicit&hl=ar', mountCaptcha);
        return;
      }
      captchaRendered = true;
      try {
        captchaWidget = window.grecaptcha.render(host, {
          sitekey: key, theme: 'dark', hl: 'ar',
          callback: function (tk) { captchaToken = tk; },
          'expired-callback': function () { captchaToken = ''; }
        });
      } catch (e) { captchaRendered = false; }
      return;
    }
    /* appearance always: the checkbox is visible, not the silent managed mode */
    if (window.turnstile) {
      captchaRendered = true;
      captchaWidget = window.turnstile.render(host, { sitekey: key, hl: 'ar', theme: 'dark',
        size: 'normal', appearance: 'always', callback: function (tk) { captchaToken = tk; } });
      return;
    }
    loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', mountCaptcha);
  }

  function resetCaptcha() {
    captchaToken = '';
    try {
      if (captchaProvider() === 'recaptcha' && window.grecaptcha && captchaWidget !== null) window.grecaptcha.reset(captchaWidget);
      else if (window.turnstile && captchaWidget !== null) window.turnstile.reset(captchaWidget);
    } catch (e) { /* nothing to reset */ }
  }

  function showWarn(message) {
    warn.textContent = message;
    warn.hidden = false;
    warn.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function show(index) {
    current = Math.max(0, Math.min(steps.length - 1, index));
    /* the box only renders once its step is on screen */
    if (current === steps.length - 1) mountCaptcha();
    steps.forEach(function (step, i) { step.hidden = i !== current; });
    dots.forEach(function (dot, i) {
      dot.classList.toggle('on', i === current);
      dot.classList.toggle('done', i < current);
    });
    var bar = $('tj-progress');
    if (bar) bar.style.width = Math.round(((current + 1) / steps.length) * 100) + '%';
    backBtn.hidden = current === 0;
    nextBtn.hidden = current === steps.length - 1;
    sendBtn.hidden = current !== steps.length - 1;
    warn.hidden = true;
    if (current === steps.length - 1) { paintPlans(); renderReview(); }
    renderSummary();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- submit ---------- */

  function buildData(plan, trialEnd) {
    var edu = val('tj-edu');
    var model = num('tj-price-month') ? 'monthly' : (num('tj-price-lesson') ? 'perLesson' : 'term');
    return {
      v: 1,
      fromMainSite: true,
      ownerName: val('tj-owner-name'),
      ownerPhone: phoneValue('tj-owner-phone', 'tj-owner-cc').e164,
      ownerCountry: phoneValue('tj-owner-phone', 'tj-owner-cc').country,
      name: val('tj-name'),
      desc: val('tj-desc'),
      educationType: edu,
      logo: images.logo,
      photo: images.photo,
      cover: images.cover,
      bio: val('tj-bio'),
      years: val('tj-years'),
      teamRole: val('tj-team'),
      subjects: subjects.slice(),
      pay: {
        model: model,
        perLesson: num('tj-price-lesson'),
        monthly: num('tj-price-month'),
        term: { from: val('tj-term-from'), to: val('tj-term-to'), price: num('tj-price-term') }
      },
      collect: {
        bank: { v: val('tj-bank'), holder: val('tj-name') },
        instapay: { v: val('tj-instapay'), holder: val('tj-name') },
        wallet: { v: val('tj-wallet'), holder: val('tj-name') },
        fawry: { code: val('tj-fawry'), holder: val('tj-name') }
      },
      phone: phoneValue('tj-phone', 'tj-cc').e164,
      phoneCountry: phoneValue('tj-phone', 'tj-cc').country,
      showPhone: false,
      assistant: { name: val('tj-asst-name'), phone: digits(val('tj-asst-phone')) },
      colors: { primary: val('tj-color-primary'), accent: val('tj-color-accent') },
      social: {
        facebook: val('tj-fb'), instagram: val('tj-ig'),
        tiktok: val('tj-tiktok'), whatsapp: digits(val('tj-wa'))
      },
      slug: slugValue(),
      websiteUrl: baseUrl() + APP + '#/t/' + slugValue(),
      /* which package he asked for, for display only. Whether the subscription
         is active, and until when, is decided by the database
         (rpc teacher_entitlement / v_subscriptions) and never by this page. */
      plan: { key: plan.key, price: plan.price, cap: plan.cap, requested: true },
      createdAt: new Date().toISOString()
    };
  }

  function submit() {
    if (sending) return;
    for (var s = 0; s < steps.length; s += 1) {
      var problem = validate(s);
      if (problem) { show(s); showWarn(problem); return; }
    }

    /* the token is checked on the server before anything is created */
    if (captchaRendered && captchaOkFor !== captchaToken) {
      var label0 = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = t('بنتأكد إنك مش روبوت…', 'Checking the robot box…');
      verifyCaptcha(captchaToken).then(function (v) {
        sendBtn.disabled = false;
        sendBtn.textContent = label0;
        if (!v.ok) { captchaRefused(v); return; }
        captchaOkFor = captchaToken;
        submit();
      });
      return;
    }

    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = t('بنجهّز نظامك…', 'Setting your system up…');

    var phoneE164 = phoneValue('tj-phone', 'tj-cc').e164;
    var phone = phoneE164 || digits(val('tj-phone'));
    var plan = plans.filter(function (p) { return p.key === planKey; })[0] || plans[0];
    var slug = slugValue();
    var id = uuid();
    var trialEnd = new Date(Date.now() + 7 * 86400000).toISOString();

    if (!authTok) {
      showWarn(t('سجّل بجوجل الأول، وبعدها اضغط فعّل.', 'Sign in with Google first, then press activate.'));
      resetSend();
      return;
    }
    (function () {
      var tok = authTok;
      var uid = authUid;
      return sb('/rest/v1/teachers?select=id,slug&user_id=eq.' + uid, 'GET', null, tok).then(function (mine) {
        if (mine.ok && Array.isArray(mine.body) && mine.body.length) {
          showWarn(t('الإيميل ده عليه حساب بالفعل، والحساب الواحد بيبقى لنظام واحد. فتحنالك نظامك الموجود بدل ما نعمل واحد تاني.',
            'That email already has an account, and one account is one system. We opened your existing system instead of making a second one.'));
          try {
            localStorage.setItem(SESS_KEY, JSON.stringify({ role: 'teacher', id: mine.body[0].id, tok: tok, uid: uid, ref: authRef || null }));
            setTimeout(function () { location.href = APP + '#/teacher/overview'; }, 1200);
          } catch (e) {}
          return null;
        }
        return sb('/rest/v1/public_teachers?select=slug&slug=eq.' + encodeURIComponent(slug)).then(function (taken) {
        if (taken.ok && Array.isArray(taken.body) && taken.body.length) {
          slug = slug + '-' + phone.slice(-4);
        }
        var data = buildData(plan, trialEnd);
        data.slug = slug;
        data.websiteUrl = baseUrl() + APP + '#/t/' + slug;

        var row = {
          id: id, user_id: uid,
          name: val('tj-name'),
          phone: phone,
          subject: subjects.join(' · '),
          slug: slug,
          bio: val('tj-bio'),
          years: String(val('tj-years')),
          stage_label: val('tj-edu'),
          email: authEmail || '',
          contact_phone: null,
          powered_by_hidden: false,
          plan: String(plan.price),
          data: data
        };

        return sb('/rest/v1/teachers', 'POST', [row], tok, { Prefer: 'return=representation' }).then(function (ins) {
          if (!ins.ok) {
            showWarn(t('الحساب اتعمل بس البيانات ما اتحفظتش: ' + ((ins.body && (ins.body.message || ins.body.hint)) || ''),
              'The account was created but the details did not save: ' + ((ins.body && (ins.body.message || ins.body.hint)) || '')));
            resetSend();
            return null;
          }

          /* one stage, so the dashboard can publish a first lesson right away */
          return sb('/rest/v1/stages', 'POST', [{ teacher_id: id, name: val('tj-edu'), sort_order: 0 }], tok).then(function () {
            /* the subscription request the owner console reads */
            return sb('/rest/v1/rpc/start_request', 'POST', {
              p_system: 'teachers',
              p_plan_id: plan.id,
              p_name: val('tj-name'),
              p_contact: phone,
              p_email: null,
              p_data: { slug: slug, source: 'main-site', trial_ends_at: trialEnd }
            }, tok).then(function () {
              finish(id, tok, uid, slug, plan);
              return null;
            });
          });
        });
      });
      });
    })().catch(function (e) {
      showWarn(t('حصلت مشكلة في الاتصال. جرّب تاني.', 'Something went wrong with the connection. Try again.') + ' ' + String(e).slice(0, 80));
      resetSend();
    });
  }

  function resetSend() {
    sending = false;
    sendBtn.disabled = false;
    sendBtn.textContent = t('فعّل وافتح نظامي', 'Activate and open my system');
  }

  function finish(id, tok, uid, slug, plan) {
    try { localStorage.removeItem(PEND_KEY); } catch (e) {}
    try {
      localStorage.setItem(SESS_KEY, JSON.stringify({ role: 'teacher', id: id, tok: tok, uid: uid,
        ref: authRef || null }));
    } catch (e) { /* private mode: he can still log in with his number and password */ }

    /* read the subscription the server just opened for him, not one this page made up */
    var trialEnd = '';
    sb('/rest/v1/rpc/teacher_entitlement', 'POST', {}, tok).then(function (r) {
      var ent = (r.ok && r.body) || {};
      trialEnd = ent.trial_ends_at ? new Date(ent.trial_ends_at) : null;
      paintDone(plan, trialEnd, slug);
    }).catch(function () { paintDone(plan, null, slug); });
  }

  function paintDone(plan, trialEnd, slug) {

    var target = APP + '#/teacher/overview';
    form.hidden = true;
    document.querySelector('.start-actions').hidden = true;
    summaryBox.hidden = true;
    doneBox.hidden = false;
    var until = trialEnd && !isNaN(trialEnd)
      ? trialEnd.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'long' })
      : '';
    $('tj-done-body').textContent = t(
      'اشتراكك بدأ بتجربة مجانية ٧ أيام على باقة ' + plan.cap + ' ' + capAr() + (until ? ' لحد ' + until : '') +
        '. التجربة مش دفع، وبعدها بنبعتلك طريقة التجديد. بنفتحلك نظامك دلوقتي، وهتلاقي فيه حصصك وطلبك ومدفوعاتك. صفحتك للطلبة على اللينك اللي تحت.',
      'Your subscription started with a free 7-day trial on the ' + plan.cap + '-' + (capEn() === 'students' ? 'student' : 'customer') + ' package' + (until ? ', until ' + until : '') +
        '. A trial is not a payment; we send you the renewal details before it ends. Opening your system now, with your lessons, students and payments. Your student page is on the link below.'
    );
    $('tj-done-open').href = target;
    $('tj-done-page').href = APP + '#/t/' + slug;
    window.setTimeout(function () { location.href = target; }, 1400);
  }

  /* ---------- wiring ---------- */

  wireImage('tj-logo', 'logo', 320, 320, true);
  wireImage('tj-photo', 'photo', 560, 560, false);
  wireImage('tj-cover', 'cover', 1200, 675, false);

  paintSubjects();
  paintSwatches();
  paintSlug();

  $('tj-subject-add').addEventListener('click', function () {
    addSubject(val('tj-subject-input'));
    $('tj-subject-input').value = '';
    $('tj-subject-input').focus();
  });
  $('tj-subject-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('tj-subject-add').click(); }
  });

  form.addEventListener('click', function (e) {
    var del = e.target.closest('[data-subject-del]');
    if (del) { subjects.splice(Number(del.getAttribute('data-subject-del')), 1); paintSubjects(); renderSummary(); return; }
    var preset = e.target.closest('[data-preset]');
    if (preset) {
      var pair = PRESETS[Number(preset.getAttribute('data-preset'))];
      $('tj-color-primary').value = pair[0];
      $('tj-color-accent').value = pair[1];
      Array.prototype.forEach.call(document.querySelectorAll('.tj-swatch'), function (b) { b.classList.remove('on'); });
      preset.classList.add('on');
      renderSummary();
      return;
    }
    var goto = e.target.closest('[data-goto]');
    if (goto) { show(Number(goto.getAttribute('data-goto'))); return; }
    var planCard = e.target.closest('.tj-plan');
    if (planCard) {
      var input = planCard.querySelector('input');
      if (input) {
        planKey = input.value;
        Array.prototype.forEach.call(document.querySelectorAll('.tj-plan'), function (c) { c.classList.remove('on'); });
        planCard.classList.add('on');
      }
    }
  });

  form.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'tj-slug') { slugTouched = true; paintSlug(); }
    if (e.target && e.target.id === 'tj-name') autoSlug();
    renderSummary();
  });

  nextBtn.addEventListener('click', function () {
    var problem = validate(current);
    if (problem) { showWarn(problem); return; }
    show(current + 1);
  });

  backBtn.addEventListener('click', function () { show(current - 1); });

  sendBtn.addEventListener('click', submit);

  loadPlans().then(function (list) {
    if (list && list.length) plans = list;
    paintPlans();
  });

  /* a session handed over from the teacher app means he already signed in there */
  try {
    var pend = JSON.parse(localStorage.getItem(PEND_KEY) || 'null');
    if (pend && pend.tok) {
      authTok = pend.tok; authRef = pend.ref || null; authUid = pend.uid || null;
      authEmail = pend.email || ''; authName = pend.name || '';
    }
  } catch (e) { /* nothing pending */ }
  paintService();
  fillCountries();
  ensureGate();
  /* delegated, so it works no matter when the boxes are drawn or redrawn */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('#tj-alt-email, #tj-ec-send, #tj-ec-go') : null;
    if (!el) return;
    if (el.id === 'tj-alt-email') altBox('email');
    else if (el.id === 'tj-ec-send') emailCodeSend();
    else if (el.id === 'tj-ec-go') emailCodeVerify();
  });
  if (authTok) { signedInBox(); } else {
    var f0 = document.getElementById('tj-form');
    if (f0) f0.hidden = true;
    var a0 = document.querySelector('.start-actions');
    if (a0) a0.hidden = true;
    mountGoogle();
  }

  if (captchaKey()) mountCaptcha();
  try {
    if (new URLSearchParams(location.search).get('diag') === '1') {
      window.__tjMountCaptcha = mountCaptcha;
      window.__tjRobotCheck = function (token) {
        return verifyCaptcha(token).then(function (v) { if (!v.ok) captchaRefused(v); return v; });
      };
    }
  } catch (e) {}

  show(0);
})();
