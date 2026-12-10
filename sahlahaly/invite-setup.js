/* ==========================================================================
   sahlahaly — the invitation builder
   --------------------------------------------------------------------------
   One invitation per accepted payment. The buyer paid through buy.html (the
   transfer with its receipt), the owner approved the transfer, and only then
   does invite_entitlement() return anything for this account. The price and
   the package always come from the payment's plan row; nothing here types a
   number. The invitation is created as a draft, and publishing it is the
   customer's own act on the last step.
   ========================================================================== */
(function () {
  var SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var sb = (window.supabase && window.supabase.createClient)
    ? window.supabase.createClient(SB_URL, SB_KEY)
    : null;

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(v) { return String(v).replace(/[0-9]/g, function (d) { return AR[Number(d)]; }); }
  function phoneEmail(phone) { return String(phone || '').replace(/\D/g, '') + '@phone.sahlahaly.app'; }
  function digits(v) { return String(v || '').replace(/\D/g, ''); }

  var HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  var GREG_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function gregToJD(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var y2 = y + 4800 - a;
    var m2 = m + 12 * a - 3;
    return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
  }
  function jdToHijri(jd) {
    var l = jd - 1948440 + 10632;
    var n = Math.floor((l - 1) / 10631);
    l = l - 10631 * n + 354;
    var j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
    var m = Math.floor((24 * l) / 709);
    var d = l - Math.floor((709 * m) / 24);
    var y = 30 * n + j - 30;
    return { y: y, m: m, d: d };
  }
  function hijriLabel(date) {
    var h = jdToHijri(gregToJD(date.getFullYear(), date.getMonth() + 1, date.getDate()));
    return ar(h.d) + ' ' + HIJRI_MONTHS[h.m - 1] + ' ' + ar(h.y) + 'هـ';
  }
  function gregLabel(date) {
    return ar(date.getDate()) + ' ' + GREG_MONTHS[date.getMonth()] + ' ' + ar(date.getFullYear());
  }
  function timeLabel(value) {
    var p = String(value || '').split(':');
    var hour = Number(p[0]);
    var minute = p[1] || '00';
    var suffix = hour < 12 ? 'ص' : 'م';
    var h12 = hour % 12 === 0 ? 12 : hour % 12;
    return ar(h12) + (minute === '00' ? '' : ':' + ar(Number(minute))) + ' ' + suffix;
  }

  var el = function (id) { return document.getElementById(id); };
  var form = el('iform');
  var gate = el('igate');
  var actions = el('iactions');
  var done = el('idone');
  var warnBox = el('iwarn');
  var prog = el('iprog');
  var nextBtn = el('i-next');
  var backBtn = el('i-back');
  var createBtn = el('i-create');

  var state = { step: 0, session: null, ent: null, slug: '', status: '' };

  function warn(msg) {
    if (!msg) { warnBox.hidden = true; warnBox.textContent = ''; return; }
    warnBox.textContent = msg;
    warnBox.hidden = false;
  }

  function steps() {
    return Array.prototype.slice.call(document.querySelectorAll('.start-step'));
  }
  function firstStep() { return state.session ? 1 : 0; }

  function setStep(n) {
    var all = steps();
    state.step = n;
    all.forEach(function (s) { s.hidden = Number(s.getAttribute('data-step')) !== n; });
    var dots = document.querySelectorAll('#setup-dots span');
    Array.prototype.forEach.call(dots, function (d) {
      var i = Number(d.getAttribute('data-step'));
      d.classList.toggle('on', i === n);
      d.classList.toggle('done', i < n);
    });
    backBtn.hidden = n <= firstStep();
    nextBtn.hidden = n >= all.length - 1;
    createBtn.hidden = n !== all.length - 1;
    prog.style.width = Math.round(((n + 1) / all.length) * 100) + '%';
    if (n === all.length - 1) renderReview();
    warn('');
  }

  function timeOptions() {
    var html = '';
    for (var m = 12 * 60; m <= 23 * 60 + 30; m += 30) {
      var v = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
      html += '<option value="' + v + '"' + (v === '20:00' ? ' selected' : '') + '>' + timeLabel(v) + '</option>';
    }
    return html;
  }

  function eventDate() {
    var d = (el('i-date').value || '').split('-').map(Number);
    var t = (el('i-time').value || '20:00').split(':').map(Number);
    if (d.length !== 3 || !d[0]) return null;
    return new Date(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0, 0);
  }

  function renderReview() {
    var box = el('i-review');
    var date = eventDate();
    var kindEl = el('i-kind');
    var kindText = kindEl.options[kindEl.selectedIndex].text;
    var rows = [
      ['المناسبة', kindText],
      ['الأسماء', el('i-names').value || '—'],
      ['التاريخ', date ? gregLabel(date) + ' · ' + hijriLabel(date) : '—'],
      ['الوقت', timeLabel(el('i-time').value)],
      ['المكان', el('i-venue').value || '—'],
      ['الباقة', (state.ent && state.ent.plan_label ? state.ent.plan_label : (state.ent && state.ent.package) || '—') +
        (state.ent && state.ent.amount != null ? ' · ' + ar(Number(state.ent.amount)) + ' ج.م' : '')]
    ];
    box.innerHTML = rows.map(function (r) {
      return '<div class="field-block"><label>' + r[0] + '</label><input type="text" value="' +
        String(r[1]).replace(/"/g, '&quot;') + '" readonly /></div>';
    }).join('');
  }

  function showDone(slug, status) {
    state.slug = slug;
    state.status = status || 'draft';
    form.hidden = true;
    actions.hidden = true;
    gate.hidden = true;
    done.hidden = false;
    var url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'invite.html?v=' + slug;
    el('i-link').value = url;
    el('i-open').href = url;
    paintState();
    paintSummary();
    done.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function paintSummary() {
    var box = el('i-summary');
    if (!box || !state.slug) return;
    var res = await sb.from('invitations')
      .select('host_names,event_at,venue_name,package,price_egp,status')
      .eq('slug', state.slug).maybeSingle();
    if (res.error || !res.data) { box.innerHTML = ''; return; }
    var i = res.data;
    var d = i.event_at ? new Date(i.event_at) : null;
    var packs = { basic: 'أساسي', full: 'كامل', premium: 'بريميوم' };
    var rows = [
      ['الأسماء', i.host_names || '—'],
      ['التاريخ', d ? gregLabel(d) + ' · ' + hijriLabel(d) : '—'],
      ['المكان', i.venue_name || '—'],
      ['الباقة', (packs[i.package] || i.package || '—') + (i.price_egp != null ? ' · ' + ar(Number(i.price_egp)) + ' ج.م' : '')],
      ['الحالة', i.status === 'active' ? 'منشورة' : 'مسودة']
    ];
    box.innerHTML = '<span class="idone-label">الدعوة</span>' + rows.map(function (r) {
      return '<div class="isum-row"><span>' + r[0] + '</span><b>' + String(r[1]).replace(/</g, '&lt;') + '</b></div>';
    }).join('');
  }

  function paintState() {
    var live = state.status === 'active';
    var pub = el('i-publish');
    pub.hidden = live;
    pub.disabled = false;
    pub.innerHTML = '<span class="i18n-ar">انشر الدعوة</span><span class="i18n-en">Publish the invitation</span>';
    el('i-state').innerHTML = live
      ? '<b>الدعوة منشورة.</b> اللينك ده شغال دلوقتي وأي حد يفتحه يشوف الأسماء والتاريخ ويأكد حضوره. تقدر توقفه في أي وقت من ردود الضيوف.'
      : '<b>الدعوة لسه مسودة.</b> اللينك مش شغال للضيوف لحد ما تنشرها. اضغط «انشر الدعوة» وابعت اللينك بعدها.';
  }

  function showGate(reason) {
    form.hidden = true;
    actions.hidden = true;
    done.hidden = true;
    gate.hidden = false;
    var body = el('igate-body');
    if (reason === 'plan_unpriced') {
      body.textContent = 'الباقة اللي على الحساب ده لسه من غير سعر متسجّل عندنا، ومش هنبيعها بسعر مخترع. كلّمنا ونظبطها في دقايق.';
    } else {
      body.textContent = 'الباقة بتتحدد من الدفع المقبول على حسابك، مش من الصفحة دي. اختار باقة الدعوة، حوّل المبلغ، ارفع صورة التحويل، وأول ما نأكد التحويل الصفحة دي هتفتح لك.';
    }
    el('igate-out').hidden = !state.session;
  }

  async function entitlement() {
    if (!sb) { warn('الصفحة محتاجة تحمّل من الإنترنت تاني. جرّب تحديث الصفحة.'); return null; }
    var res = await sb.rpc('invite_entitlement');
    if (res.error) { warn('مش عارف أتأكد من باقة الدعوة دلوقتي. جرّب تحديث الصفحة.'); return null; }
    return res.data;
  }

  async function existingInvitation() {
    var res = await sb.from('invitations').select('slug,status,host_names').order('created_at', { ascending: false }).limit(1);
    if (res.error || !res.data || !res.data.length) return null;
    return res.data[0];
  }

  async function boot() {
    el('i-time').innerHTML = timeOptions();
    el('i-date').min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    el('i-date').addEventListener('change', function () {
      var d = eventDate();
      el('i-hijri-hint').textContent = d ? hijriLabel(d) : '';
    });

    if (!sb) { showGate('no_client'); return; }

    var sess = await sb.auth.getSession();
    state.session = sess.data && sess.data.session ? sess.data.session : null;

    if (!state.session) {
      form.hidden = false;
      actions.hidden = false;
      setStep(0);
      return;
    }

    var mine = await existingInvitation();
    if (mine) { showDone(mine.slug, mine.status); return; }

    var ent = await entitlement();
    if (ent && ent.entitled) {
      state.ent = ent;
      form.hidden = false;
      actions.hidden = false;
      setStep(1);
    } else {
      showGate(ent && ent.reason);
    }
  }

  async function signInOrUp() {
    var phone = digits(el('i-phone').value);
    var pass = el('i-pass').value || '';
    if (phone.length < 8) { warn('اكتب رقم موبايل صحيح.'); return; }
    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/[0-9]/.test(pass)) {
      warn('كلمة السر لازم ٨ حروف على الأقل وفيها حرف ورقم.');
      return;
    }
    nextBtn.disabled = true;
    warn('');
    var email = phoneEmail(phone);
    var res = await sb.auth.signInWithPassword({ email: email, password: pass });
    if (res.error) {
      var up = await sb.auth.signUp({ email: email, password: pass });
      if (up.error) {
        nextBtn.disabled = false;
        var msg = String((up.error && up.error.message) || '');
        warn(msg.indexOf('already') > -1 || msg.indexOf('registered') > -1
          ? 'الرقم ده عليه حساب بالفعل، وكلمة السر مش مطابقة. جرّب كلمة السر القديمة بتاعتك.'
          : 'مش عارف أفتح الحساب دلوقتي. جرّب تاني بعد شوية.');
        return;
      }
      if (!up.data || !up.data.session) {
        nextBtn.disabled = false;
        warn('الحساب اتعمل بس محتاج تأكيد. كلّمنا ونفتحه لك على طول.');
        return;
      }
      res = up;
    }
    nextBtn.disabled = false;
    state.session = res.data.session;
    var mine = await existingInvitation();
    if (mine) { showDone(mine.slug, mine.status); return; }
    var ent = await entitlement();
    if (ent && ent.entitled) {
      state.ent = ent;
      setStep(1);
    } else {
      showGate(ent && ent.reason);
    }
  }

  function checkStep(n) {
    if (n === 1) {
      if (String(el('i-names').value || '').trim().length < 3) { warn('اكتب الأسماء اللي تظهر للضيف.'); return false; }
    }
    if (n === 2) {
      var d = eventDate();
      if (!d || isNaN(d.getTime())) { warn('اختار تاريخ المناسبة.'); return false; }
      if (d.getTime() < Date.now() - 86400000) { warn('التاريخ ده فات. اختار تاريخ جاي.'); return false; }
    }
    return true;
  }

  nextBtn.addEventListener('click', function () {
    if (state.step === 0) { signInOrUp(); return; }
    if (!checkStep(state.step)) return;
    setStep(Math.min(state.step + 1, steps().length - 1));
  });

  backBtn.addEventListener('click', function () {
    setStep(Math.max(state.step - 1, firstStep()));
  });

  createBtn.addEventListener('click', async function () {
    if (!checkStep(1) || !checkStep(2)) { setStep(state.step); return; }
    var date = eventDate();
    createBtn.disabled = true;
    warn('');
    var res = await sb.rpc('create_my_invitation', {
      p_kind: el('i-kind').value,
      p_host_names: String(el('i-names').value || '').trim(),
      p_bride_name: String(el('i-bride').value || '').trim() || null,
      p_event_at: date.toISOString(),
      p_venue_name: String(el('i-venue').value || '').trim() || null,
      p_map_url: String(el('i-map').value || '').trim() || null,
      p_hijri: hijriLabel(date)
    });
    createBtn.disabled = false;
    if (res.error) {
      var m = String((res.error && res.error.message) || '');
      if (m.indexOf('plan_unpriced') > -1) { showGate('plan_unpriced'); return; }
      if (m.indexOf('not_entitled') > -1) { showGate('no_paid_invite'); return; }
      if (m.indexOf('names_required') > -1) { warn('اكتب الأسماء اللي تظهر للضيف.'); return; }
      if (m.indexOf('date_required') > -1) { warn('اختار تاريخ المناسبة.'); return; }
      warn('مش عارف أعمل الدعوة دلوقتي. جرّب تاني بعد شوية.');
      return;
    }
    showDone(res.data.slug, res.data.status);
  });

  el('i-publish').addEventListener('click', async function () {
    var btn = el('i-publish');
    btn.disabled = true;
    var res = await sb.rpc('set_my_invitation_state', { p_slug: state.slug, p_live: true });
    btn.disabled = false;
    if (res.error) { warn('مش عارف أنشر الدعوة دلوقتي. جرّب تاني.'); return; }
    state.status = res.data.status;
    paintState();
    paintSummary();
  });

  el('i-copy').addEventListener('click', async function () {
    var input = el('i-link');
    var btn = el('i-copy');
    var ok = false;
    try { await navigator.clipboard.writeText(input.value); ok = true; } catch (e) { ok = false; }
    if (!ok) { input.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
    btn.innerHTML = ok
      ? '<span class="i18n-ar">اتنسخ</span><span class="i18n-en">Copied</span>'
      : '<span class="i18n-ar">حدد اللينك وانسخه</span><span class="i18n-en">Select and copy</span>';
    setTimeout(function () {
      btn.innerHTML = '<span class="i18n-ar">انسخ اللينك</span><span class="i18n-en">Copy the link</span>';
    }, 2200);
  });

  el('igate-out').addEventListener('click', async function () {
    await sb.auth.signOut();
    location.reload();
  });

  boot();
})();
