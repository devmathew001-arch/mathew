/* ==========================================================================
   public teacher page · v2 "cinematic" (layout D)
   A separate script so the existing page, the dashboard and the sign-up form
   are untouched: it only answers the variant route #/tv/d/<slug>.
   Everything on the page comes from what the teacher already filled in.
   An empty field removes its block; nothing is ever printed as a placeholder.
   ========================================================================== */
(function () {
  'use strict';
  if (typeof window.viewPublicVariant !== 'function') return;

  /* ---------- small helpers ---------- */
  function ok(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    /* an unbroken run of letters is not a sentence (keyboard mash): keep it off the page */
    if (!/\s/.test(s) && s.length > 22) return '';
    if (/[^\s]{30,}/.test(s)) return '';
    return s;
  }
  function num(v) { var n = parseInt(String(v == null ? '' : v).replace(/[^\d]/g, ''), 10); return isFinite(n) && n > 0 ? n : 0; }
  function digits(v) { return String(v == null ? '' : v).replace(/[^\d]/g, ''); }
  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '؟';
    return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : '')).toUpperCase();
  }
  function arNum(n) { return Number(n || 0).toLocaleString('en-US'); }
  function safe(s) { return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }); }
  function attr(s) { return safe(s).replace(/`/g, '&#96;'); }

  /* what he charges, in one line, from his packages first and then his own shape */
  function priceInfo(t) {
    var pk = (t.packages || []).filter(function (p) { return p && Number(p.price) > 0; });
    if (pk.length) {
      var low = pk.slice().sort(function (a, b) { return Number(a.price) - Number(b.price); })[0];
      return { n: Number(low.price), per: (typeof pkgPeriodText === 'function' ? pkgPeriodText(low.period) : ''), from: pk.length > 1 };
    }
    var p = t.pay || {};
    var model = p.model || 'monthly';
    if (model === 'perLesson' && Number(p.perLesson) > 0) return { n: Number(p.perLesson), per: 'الحصة', from: false };
    if (model === 'term' && Number((p.term || {}).price) > 0) return { n: Number((p.term || {}).price), per: 'الترم', from: false };
    if (Number(p.monthly) > 0) return { n: Number(p.monthly), per: 'الشهر', from: false };
    if (Number(p.perLesson) > 0) return { n: Number(p.perLesson), per: 'الحصة', from: false };
    return null;
  }
  function priceFor(stage, t) {
    var hit = (t.packages || []).filter(function (p) { return p && p.stage === stage && Number(p.price) > 0; })[0];
    if (hit) return { n: Number(hit.price), per: (typeof pkgPeriodText === 'function' ? pkgPeriodText(hit.period) : '') };
    return null;
  }

  /* ---------- icons ---------- */
  function ic(name) {
    var p = {
      live: '<path d="M15 10.5 20 7v10l-5-3.5"/><rect x="3" y="6" width="12" height="12" rx="2.5"/>',
      exam: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h3"/>',
      pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h4"/>',
      check: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M8 12l2.6 2.6L16 9"/>',
      chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
      pay: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M2.5 10h19"/>',
      pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      cap: '<path d="M3 9l9-4 9 4-9 4z"/><path d="M7 11v5c0 1.6 2.2 3 5 3s5-1.4 5-3v-5"/>',
      star: '<path d="M12 4l2.4 5 5.6.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.6-.8z"/>'
    }[name] || '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  }
  window.pvdIc = ic;

  /* ---------- the page ---------- */
  function pvdLayout(t, extra) {
    extra = extra || {};
    document.documentElement.classList.add('pvd');
    var slug = t.slug || '';
    var name = ok(t.name) || 'صفحة المدرس';
    var subject = ok(t.subject);
    var stages = (typeof stageList === 'function' ? stageList(t) : (t.stages || [])) || [];
    stages = stages.filter(function (s) { return ok(s); });
    var years = num(t.years);
    var photo = String(t.photo || '').trim();
    var bio = ok(t.bio) || ok(t.desc);
    var hours = ok(t.hours);
    var address = ok(t.address);
    var mapUrl = String(t.mapUrl || '').trim();
    var waD = digits(t.whatsapp);
    var wa = waD ? ('https://wa.me/' + (waD.indexOf('20') === 0 ? waD : '20' + waD.replace(/^0/, ''))) : '';
    var price = priceInfo(t);
    var socials = t.social || {};
    var soLinks = (typeof SOCIAL_KEYS !== 'undefined' ? SOCIAL_KEYS : [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']])
      .filter(function (k) { return String(socials[k[0]] || '').trim(); });
    var showcase = (t.showLessons || []).filter(function (l) { return l && ok(l.title); });
    var revs = (t.pubRevs || []).filter(function (r) { return r && ok(r.body); });
    var faqs = (typeof faqOf === 'function' ? faqOf(t) : []).filter(function (f) { return f && ok(f.q); });
    var pageUrl = location.origin + location.pathname + '#/t/' + slug;
    var st2 = stages.slice(0, 2).join(' و ') + (stages.length > 2 ? ' وغيرها' : '');
    var lede = bio || (subject && st2
      ? 'حصص ' + subject + ' لـ ' + st2 + ' — ملازم وامتحانات ومتابعة في مكان واحد.'
      : (subject ? 'حصص ' + subject + ' — ملازم وامتحانات ومتابعة في مكان واحد.'
        : (st2 ? 'حصص لـ ' + st2 + ' — ملازم وامتحانات ومتابعة في مكان واحد.' : 'حصص وامتحانات وملازم في مكان واحد.')));

    var H = [];
    /* ---- nav ---- */
    var navLinks = [];
    if (stages.length) navLinks.push(['stages', 'المراحل']);
    if (faqs.length) navLinks.push(['faq', 'الأسئلة']);
    if (bio || hours || address) navLinks.push(['about', 'عن المدرس']);
    navLinks.push(['feats', 'المنصة']);
    H.push('<header class="pvd-nav" id="pvd-nav"><div class="pvd-nav-in">' +
      '<a class="pvd-brand" href="#/" aria-label="سهلها لي">' +
        '<img src="/assets/logo-256.png" alt="سهلها لي" width="34" height="34" />' +
        '<span><b>' + safe(name) + '</b><span>' + safe(subject || (stages[0] || 'منصة سهلها لي')) + '</span></span>' +
      '</a>' +
      '<nav class="pvd-links">' + navLinks.map(function (l) {
        return '<button type="button" data-pvd-go="' + l[0] + '">' + safe(l[1]) + '</button>';
      }).join('') + '</nav>' +
      '<div class="pvd-nav-cta">' +
        '<a class="pvd-btn pvd-btn-sm" href="#/student/login">تسجيل الدخول</a>' +
        '<a class="pvd-btn pvd-btn-main pvd-btn-sm" href="#pv-reg" data-goreg="1">سجّل معايا</a>' +
        '<button type="button" class="pvd-burger" data-pvd-menu="1" aria-label="القائمة"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
      '</div>' +
    '</div></header>');

    /* his own page: the same gentle prompt the old page carried, so he knows it is a preview */
    var own = (typeof sess !== 'undefined' && sess && sess.role === 'teacher' && sess.id === t.id);
    if (own && !t.showPhone && !t.phonePromptSeen) {
      H.push('<section class="pvd-ownbanner"><div class="pvd-in"><div class="pvd-owncard">' +
        '<div><b>دي صفحتك زي ما الطلبة بيشوفوها</b>' +
        '<p>رقمك مش ظاهر للطلبة دلوقتي، فمحدش يقدر يكلّمك من هنا. تحب يكلّموك على واتساب؟</p></div>' +
        '<div class="pvd-ownbtns">' +
          '<button type="button" class="pvd-btn pvd-btn-main pvd-btn-sm" data-act="phone-on">أظهر رقمي (' + safe(t.phone || '') + ')</button>' +
          '<button type="button" class="pvd-btn pvd-btn-sm" data-act="phone-prompt-dismiss">مش دلوقتي</button>' +
        '</div></div></div></section>');
    }

    /* ---- hero ---- */
    var hs = [];
    if (years) hs.push([years + (years >= 10 ? '+' : ''), 'سنة خبرة']);
    if (stages.length) hs.push([stages.length, stages.length === 1 ? 'مرحلة' : 'مراحل']);
    if (price) hs.push([arNum(price.n) + ' ج.م', 'من · ' + price.per]);
    if (showcase.length) hs.push([showcase.length, 'حصة على المنصة']);

    H.push('<section class="pvd-hero" id="pvd-top">' +
      '<div class="pvd-grid-bg"></div>' +
      '<svg class="pvd-rings" viewBox="0 0 600 600" fill="none" aria-hidden="true">' +
        '<circle cx="300" cy="300" r="120" stroke="rgba(90,150,255,.28)" stroke-dasharray="4 8"/>' +
        '<circle cx="300" cy="300" r="196" stroke="rgba(90,150,255,.20)" stroke-dasharray="2 10"/>' +
        '<circle cx="300" cy="300" r="272" stroke="rgba(90,150,255,.13)" stroke-dasharray="2 12"/>' +
        '<circle cx="300" cy="300" r="18" fill="rgba(90,150,255,.55)"/>' +
        '<circle cx="420" cy="180" r="5" fill="#5cabff"/><circle cx="176" cy="392" r="4" fill="#7d6bff"/>' +
      '</svg>' +
      '<div class="pvd-in pvd-hero-in">' +
        '<div class="pvd-hero-copy">' +
          '<span class="pvd-eyebrow"><i></i>' + safe(subject || (stages[0] || 'صفحة المدرس')) +
            (stages.length > 1 ? ' · ' + safe(stages.slice(0, 2).join(' · ')) : '') + '</span>' +
          '<h1 class="pvd-h1"><span dir="auto">' + safe(name) + '</span>' +
            (subject ? '<em dir="auto">' + safe(subject) + '</em>' : (stages[0] ? '<em>' + safe(stages[0]) + '</em>' : '')) + '</h1>' +
          '<p class="pvd-lede">' + safe(lede) + '</p>' +
          (stages.length ? '<div class="pvd-chips">' + stages.map(function (s) { return '<span class="pvd-chip">' + safe(s) + '</span>'; }).join('') + '</div>' : '') +
          '<div class="pvd-cta">' +
            '<a class="pvd-btn pvd-btn-main" href="#pv-reg" data-goreg="1">سجّل معايا</a>' +
            '<a class="pvd-btn" href="#/student/login">تسجيل الدخول</a>' +
            (wa ? '<a class="pvd-btn" href="' + attr(wa) + '" target="_blank" rel="noopener noreferrer">كلّم المدرس على واتساب</a>' : '') +
          '</div>' +
          (hs.length ? '<div class="pvd-herostats">' + hs.map(function (h) {
            return '<div class="pvd-hs"><b>' + safe(String(h[0])) + '</b><span>' + safe(h[1]) + '</span></div>';
          }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="pvd-art">' +
          '<div class="pvd-frame">' +
            '<div class="pvd-frame-in">' +
              (photo ? '<img src="' + attr(photo) + '" alt="' + attr(name) + '" loading="eager" />' : '<div class="pvd-mono">' + safe(initials(name)) + '</div>') +
            '</div>' +
            (years ? '<span class="pvd-badge pvd-badge-tl">' + safe(years + (years >= 10 ? '+' : '')) + ' سنة خبرة</span>' : '') +
            (price ? '<span class="pvd-badge pvd-badge-br">من ' + safe(arNum(price.n)) + ' ج.م · ' + safe(price.per) + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="pvd-scroll" aria-hidden="true"><i></i><span>مرّر</span></div>' +
    '</section>');

    /* ---- ticker: only what the platform really does ---- */
    var tick = [];
    if (subject) tick.push(subject);
    stages.forEach(function (s) { tick.push(s); });
    tick = tick.concat(['حصص مباشرة', 'حصص مسجلة', 'امتحانات وواجبات', 'ملازم PDF', 'حضور وغياب', 'تقارير لولي الأمر', 'الدفع والاشتراكات']);
    var one = tick.map(function (x) { return '<span class="pvd-tick-item">' + safe(x) + '</span>'; }).join('');
    H.push('<div class="pvd-tick" aria-hidden="true"><div class="pvd-tick-track">' + one + one + '</div></div>');
    H.push(pvdRest(t));
    H.push(pvdRest2(t));
    return H.join('');
  }
  window.pvdParts = { ok: ok, num: num, digits: digits, initials: initials, safe: safe, attr: attr, ic: ic, priceInfo: priceInfo, priceFor: priceFor, pvdLayout: pvdLayout };

  /* ---------- everything under the hero ---------- */
  function pvdRest(t) {
    var P = window.pvdParts;
    var safe = P.safe, attr = P.attr, ok = P.ok, num = P.num, ic = P.ic;
    var name = ok(t.name) || 'المدرس';
    var subject = ok(t.subject);
    var stages = ((typeof stageList === 'function' ? stageList(t) : (t.stages || [])) || []).filter(function (s) { return ok(s); });
    var years = num(t.years);
    var bio = ok(t.bio) || ok(t.desc);
    var hours = ok(t.hours);
    var address = ok(t.address);
    var mapUrl = String(t.mapUrl || '').trim();
    var waD = P.digits(t.whatsapp);
    var wa = waD ? ('https://wa.me/' + (waD.indexOf('20') === 0 ? waD : '20' + waD.replace(/^0/, ''))) : '';
    var price = P.priceInfo(t);
    var socials = t.social || {};
    var soLinks = (typeof SOCIAL_KEYS !== 'undefined' ? SOCIAL_KEYS : [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']])
      .filter(function (k) { return String(socials[k[0]] || '').trim(); });
    var showcase = (t.showLessons || []).filter(function (l) { return l && ok(l.title); });
    var revs = (t.pubRevs || []).filter(function (r) { return r && ok(r.body); });
    var faqs = (typeof faqOf === 'function' ? faqOf(t) : []).filter(function (f) { return f && ok(f.q); });
    var pageUrl = location.origin + location.pathname + '#/t/' + (t.slug || '');
    var photo = String(t.photo || '').trim();
    var out = '';
    var i;

    /* ---- numbers ---- */
    var stats = [];
    if (years) stats.push([years, years >= 10 ? '+' : '', 'سنة خبرة', 'cap']);
    if (stages.length) stats.push([stages.length, '', stages.length === 1 ? 'مرحلة بيدرّسها' : 'مراحل بيدرّسها', 'cap']);
    if (showcase.length) stats.push([showcase.length, '', 'حصة على المنصة', 'live']);
    if (revs.length) stats.push([revs.length, '', 'رأي من الطلبة', 'star']);
    if (price) stats.push([price.n, ' ج.م', 'من · ' + price.per, 'pay']);
    if (stats.length >= 2) {
      out += '<section class="pvd-sec pvd-tight"><div class="pvd-in"><div class="pvd-stats">' +
        stats.slice(0, 4).map(function (s, k) {
          return '<div class="pvd-stat" data-rv style="--i:' + k + '">' + ic(s[3]) +
            '<b><span data-count="' + s[0] + '">0</span><i>' + safe(s[1]) + '</i></b>' +
            '<span>' + safe(s[2]) + '</span></div>';
        }).join('') + '</div></div></section>';
    }

    /* ---- what the platform gives his students ---- */
    var feats = [
      ['live', 'حصص مباشرة ومسجلة', 'الحصة المباشرة بتفتح في ميعادها، والمسجلة بتتفرج عليها وقت ما تحب.'],
      ['exam', 'امتحانات وواجبات', 'أسئلة اختيار من متعدد ومقالية، الطالب يسلّم من الموقع والتصحيح تلقائي.'],
      ['pdf', 'ملازم وكتب', 'الملازم تتفتح على المنصة أو تتحمّل PDF، وكل مرحلة بتشوف ملازمها بس.'],
      ['check', 'حضور وغياب', 'الحضور بيتسجل قبل كل حصة، وولي الأمر بيشوف ابنه حاضر ولا غايب.'],
      ['chart', 'درجات ومتابعة', 'درجات الطالب وتقدمه في مكان واحد، وولي الأمر يتابع من حسابه.'],
      ['pay', 'الدفع والاشتراك', 'بيحوّل على طريقة الدفع اللي إنت محدّدها ويرفع صورة التحويل، وإنت تأكدها.']
    ];
    out += '<section class="pvd-sec" id="pvd-feats"><div class="pvd-in">' +
      '<div class="pvd-head" data-rv><span class="pvd-kicker">' + ic('cap') + 'المنصة</span>' +
        '<h2>مزايا <em>المنصة</em></h2>' +
        '<p>كل اللي الطالب محتاجه في مكان واحد، وكل اللي إنت محتاجه عشان تدير حصصك من الموبايل.</p>' +
      '<div class="pvd-rule"></div></div>' +
      '<div class="pvd-feats">' + feats.map(function (f, k) {
        return '<article class="pvd-feat" data-rv style="--i:' + (k % 3) + '">' +
          '<span class="pvd-feat-n">0' + (k + 1) + '</span>' +
          '<div class="pvd-feat-ic">' + ic(f[0]) + '</div>' +
          '<h3>' + safe(f[1]) + '</h3><p>' + safe(f[2]) + '</p></article>';
      }).join('') + '</div></div></section>';

    /* ---- about him: only the fields he actually filled ---- */
    if (bio || hours || address || soLinks.length || years) {
      var facts = [];
      if (years) facts.push(['cap', 'الخبرة', years + ' سنة']);
      if (subject) facts.push(['star', 'المادة', subject]);
      if (stages.length) facts.push(['check', 'المراحل', stages.join(' · ')]);
      if (hours) facts.push(['clock', 'المواعيد', hours]);
      if (address) facts.push(['pin', 'العنوان', address]);
      out += '<section class="pvd-sec" id="pvd-about"><div class="pvd-in pvd-about">' +
        '<div class="pvd-about-art" data-rv><div class="pvd-frame"><div class="pvd-frame-in">' +
          (photo ? '<img src="' + attr(photo) + '" alt="' + attr(name) + '" loading="lazy" />' : '<div class="pvd-mono">' + safe(P.initials(name)) + '</div>') +
        '</div></div></div>' +
        '<div class="pvd-about-copy" data-rv style="--i:1">' +
          '<span class="pvd-kicker">بطاقة تعريف</span>' +
          '<h2>مين <bdi>' + safe(name) + '</bdi>؟</h2>' +
          (bio ? '<p>' + safe(bio) + '</p>' : '') +
          '<div class="pvd-facts">' + facts.slice(0, 4).map(function (f) {
            return '<div class="pvd-fact">' + ic(f[0]) + '<div><b>' + safe(f[1]) + '</b><span>' + safe(f[2]) + '</span></div></div>';
          }).join('') + '</div>' +
          (soLinks.length ? '<div class="pvd-soc">' + soLinks.map(function (k) {
            return '<a href="' + attr(socials[k[0]]) + '" target="_blank" rel="noopener noreferrer">' + safe(k[1]) + '</a>';
          }).join('') + '</div>' : '') +
          (mapUrl ? '<div class="pvd-soc"><a href="' + attr(mapUrl) + '" target="_blank" rel="noopener noreferrer">افتح الموقع على الخريطة</a></div>' : '') +
        '</div></div></section>';
    }
    return out;
  }

  function pvdRest2(t) {
    var P = window.pvdParts;
    var safe = P.safe, attr = P.attr, ok = P.ok, ic = P.ic;
    var name = ok(t.name) || 'المدرس';
    var subject = ok(t.subject);
    var stages = ((typeof stageList === 'function' ? stageList(t) : (t.stages || [])) || []).filter(function (s) { return ok(s); });
    var price = P.priceInfo(t);
    var waD = P.digits(t.whatsapp);
    var wa = waD ? ('https://wa.me/' + (waD.indexOf('20') === 0 ? waD : '20' + waD.replace(/^0/, ''))) : '';
    var showcase = (t.showLessons || []).filter(function (l) { return l && ok(l.title); });
    var revs = (t.pubRevs || []).filter(function (r) { return r && ok(r.body); });
    var faqs = (typeof faqOf === 'function' ? faqOf(t) : []).filter(function (f) { return f && ok(f.q); });
    var pageUrl = location.origin + location.pathname + '#/t/' + (t.slug || '');
    var out = '';

    /* ---- stages, with whatever price he set ---- */
    if (stages.length) {
      out += '<section class="pvd-sec" id="pvd-stages"><div class="pvd-in">' +
        '<div class="pvd-head" data-rv><span class="pvd-kicker">' + ic('cap') + 'المراحل</span>' +
          '<h2>اختار <em>مرحلتك</em></h2>' +
          '<p>كل مرحلة ليها حصصها وملازمها وامتحاناتها، والسعر واضح من الأول.</p>' +
        '<div class="pvd-rule"></div></div>' +
        '<div class="pvd-stages">' + stages.map(function (s, k) {
          var pp = P.priceFor(s, t) || price;
          return '<article class="pvd-stage" data-rv style="--i:' + (k % 3) + '">' +
            '<span class="pvd-stage-i">0' + (k + 1) + '</span>' +
            '<h3>' + safe(s) + '</h3>' +
            '<div class="pvd-stage-meta">' + (subject ? '<span>' + safe(subject) + '</span>' : '') +
              '<span>حصص · ملازم · امتحانات</span></div>' +
            (pp ? '<div class="pvd-stage-price"><b>' + safe(P.num(pp.n).toLocaleString('en-US')) + '</b><span>ج.م / ' + safe(pp.per || 'الحصة') + '</span></div>' : '') +
            '<a class="pvd-stage-go" href="#pv-reg" data-goreg="1">سجّل في المرحلة ←</a>' +
          '</article>';
        }).join('') + '</div></div></section>';
    }

    /* ---- lessons he chose to show ---- */
    if (showcase.length) {
      out += '<section class="pvd-sec" id="pvd-lessons"><div class="pvd-in">' +
        '<div class="pvd-head" data-rv><span class="pvd-kicker">' + ic('live') + 'حصص</span>' +
          '<h2>شوف الحصص <em>عاملة إزاي</em></h2><div class="pvd-rule"></div></div>' +
        '<div class="pvd-lessons">' + showcase.map(function (l, k) {
          var kind = (typeof lessonKindLabel === 'function' ? lessonKindLabel(l.kind) : '') || '';
          return '<article class="pvd-lesson" data-rv style="--i:' + (k % 3) + '">' +
            (kind ? '<span class="k">' + safe(kind) + '</span>' : '') +
            '<b>' + safe(l.title) + '</b>' +
            '<div class="m">' + (l.stage_name ? '<span>' + safe(l.stage_name) + '</span>' : '') +
              (Number(l.capacity) > 0 ? '<span>' + safe(String(Number(l.taken) || 0) + ' / ' + String(Number(l.capacity))) + ' طالب</span>' : '') +
              (Number(l.price) > 0 ? '<span>' + safe(String(Number(l.price)) + ' ج.م') + '</span>' : '') + '</div>' +
          '</article>';
        }).join('') + '</div></div></section>';
    }

    /* ---- what students said ---- */
    if (revs.length) {
      out += '<section class="pvd-sec" id="pvd-revs"><div class="pvd-in">' +
        '<div class="pvd-head" data-rv><span class="pvd-kicker">' + ic('star') + 'آراء</span>' +
          '<h2>الطلبة <em>بيقولوا إيه</em></h2><div class="pvd-rule"></div></div>' +
        '<div class="pvd-revs">' + revs.slice(0, 6).map(function (r, k) {
          var stars = '';
          for (var j = 1; j <= 5; j++) stars += (j <= Number(r.rating || 0) ? '★' : '☆');
          return '<article class="pvd-rev" data-rv style="--i:' + (k % 3) + '">' +
            '<div class="pvd-rev-t"><b>' + safe(r.studentName || 'طالب') + '</b>' + (Number(r.rating) ? '<i>' + stars + '</i>' : '') + '</div>' +
            '<p>' + safe(r.body) + '</p></article>';
        }).join('') + '</div></div></section>';
    }

    /* ---- questions ---- */
    if (faqs.length) {
      out += '<section class="pvd-sec" id="pvd-faq"><div class="pvd-in">' +
        '<div class="pvd-head" data-rv><span class="pvd-kicker">أسئلة</span>' +
          '<h2>أسئلة <em>قبل ما تبدأ</em></h2><div class="pvd-rule"></div></div>' +
        '<div class="pvd-faq">' + faqs.slice(0, 10).map(function (f, k) {
          return '<details data-rv style="--i:' + (k % 4) + '"><summary>' + safe(f.q) + '</summary><p>' + safe(f.a) + '</p></details>';
        }).join('') + '</div></div></section>';
    }

    /* ---- the last call ---- */
    out += '<section class="pvd-sec"><div class="pvd-in"><div class="pvd-band" data-rv>' +
      '<h2>ابدأ مع ' + safe(name) + ' النهاردة</h2>' +
      '<p>سجّل بياناتك، والمدرس يقبل طلبك، وبعدها الحصص والملازم والامتحانات كلها على حسابك.</p>' +
      '<div class="pvd-band-cta">' +
        '<a class="pvd-btn pvd-btn-main" href="#pv-reg" data-goreg="1">سجّل معايا</a>' +
        (wa ? '<a class="pvd-btn" href="' + attr(wa) + '" target="_blank" rel="noopener noreferrer">واتساب</a>' : '') +
        '<button type="button" class="pvd-btn" data-pvd-share="' + attr(pageUrl) + '">شارك الصفحة</button>' +
      '</div></div></div></section>';

    /* ---- footer ---- */
    var sup = (window.SZ_CONTACT || { phone: '01289301046', whatsapp: '201289301046', email: 'support@sahlahaly.com' });
    var socials = t.social || {};
    var soLinks = (typeof SOCIAL_KEYS !== 'undefined' ? SOCIAL_KEYS : [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']])
      .filter(function (k) { return String(socials[k[0]] || '').trim(); });
    out += '<footer class="pvd-foot"><div class="pvd-in">' +
      '<div class="pvd-foot-in">' +
        '<div class="pvd-foot-brand"><img src="/assets/logo-256.png" alt="سهلها لي" width="42" height="42" />' +
          '<div><b>سهلها لي</b><p>صفحة ' + safe(name) + ' على منصة سهلها لي — حصص، ملازم، امتحانات، ومتابعة لولي الأمر.</p></div></div>' +
        '<div><h4>الصفحة</h4><ul>' +
          (stages.length ? '<li><a href="#pvd-stages" data-pvd-go="stages">المراحل</a></li>' : '') +
          (faqs.length ? '<li><a href="#pvd-faq" data-pvd-go="faq">الأسئلة</a></li>' : '') +
          '<li><a href="#/student/login">تسجيل الدخول</a></li>' +
          '<li><a href="#/parent/login">دخول ولي الأمر</a></li>' +
          '<li><a href="#/" >عن سهلها لي</a></li>' +
        '</ul></div>' +
        '<div><h4>تواصل</h4><ul>' +
          (wa ? '<li><a href="' + attr(wa) + '" target="_blank" rel="noopener noreferrer">واتساب المدرس</a></li>' : '') +
          '<li><a href="https://wa.me/' + attr(sup.whatsapp) + '" target="_blank" rel="noopener noreferrer">دعم سهلها لي</a></li>' +
          '<li><a href="mailto:' + attr(sup.email) + '">' + safe(sup.email) + '</a></li>' +
          soLinks.map(function (k) { return '<li><a href="' + attr(socials[k[0]]) + '" target="_blank" rel="noopener noreferrer">' + safe(k[1]) + '</a></li>'; }).join('') +
        '</ul></div>' +
      '</div>' +
      '<div class="pvd-copy"><span>© ' + new Date().getFullYear() + ' سهلها لي</span><span>الصفحة دي بتتحدث من إعدادات المدرس على المنصة</span></div>' +
    '</div></footer>';
    return out;
  }

  /* ---------- motion: reveal, counters, nav, share ---------- */

  var _bound = false;

  function pvdRoot() { return document.querySelector('.pvd'); }

  function pvdCount(el) {
    if (el.getAttribute('data-done')) return;
    el.setAttribute('data-done', '1');
    var to = Number(el.getAttribute('data-count')) || 0;
    if (!to) { el.textContent = '0'; return; }
    var t0 = Date.now(), dur = 1100;
    var iv = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US');
      if (k >= 1) clearInterval(iv);
    }, 16);
  }

  /* one pass over the live DOM: nothing is cached, so a re-render can never
     leave a block invisible. Anything at or above the fold line is revealed. */
  function pvdSweep() {
    var root = pvdRoot();
    if (!root) return;
    var vh = window.innerHeight || 800;
    var i, r;
    var hidden = root.querySelectorAll('[data-rv]:not(.in)');
    for (i = 0; i < hidden.length; i++) {
      r = hidden[i].getBoundingClientRect();
      if (r.top < vh * 0.94) hidden[i].classList.add('in');
    }
    var nums = root.querySelectorAll('[data-count]:not([data-done])');
    for (i = 0; i < nums.length; i++) {
      r = nums[i].getBoundingClientRect();
      if (r.top < vh * 0.96) pvdCount(nums[i]);
    }
    var nav = root.querySelector('.pvd-nav');
    var art = root.querySelector('.pvd-art');
    var y = window.scrollY || 0;
    if (nav) nav.classList.toggle('stuck', y > 40);
    if (art && y < vh * 1.2) art.style.transform = 'translateY(' + (y * -0.06).toFixed(2) + 'px)';
  }

  function pvdInit() {
    var root = pvdRoot();
    if (!root) return;
    if (!_bound) {
      _bound = true;
      window.addEventListener('scroll', pvdSweep, { passive: true });
      window.addEventListener('resize', pvdSweep);
      document.addEventListener('keydown', function () {});
    }
    if (root.getAttribute('data-init')) { pvdSweep(); return; }
    root.setAttribute('data-init', '1');
    root.addEventListener('click', function (e) {
      /* «سجّل معايا» opens the platform's own blurred overlay form */
      var reg = e.target.closest ? e.target.closest('[data-goreg]') : null;
      if (reg) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window.regSet === 'function') window.regSet(true);
        return;
      }
      var menu = e.target.closest ? e.target.closest('[data-pvd-menu]') : null;
      if (menu) {
        e.preventDefault();
        var nv = root.querySelector('.pvd-nav');
        if (nv) nv.classList.toggle('open');
        return;
      }
      var goBtn = e.target.closest ? e.target.closest('[data-pvd-go]') : null;
      if (goBtn) {
        e.preventDefault();
        var nv2 = root.querySelector('.pvd-nav');
        if (nv2) nv2.classList.remove('open');
        var dest = document.getElementById('pvd-' + goBtn.getAttribute('data-pvd-go'));
        if (dest) { try { dest.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (x) { dest.scrollIntoView(); } }
        return;
      }
      var sh = e.target.closest ? e.target.closest('[data-pvd-share]') : null;
      if (sh) {
        e.preventDefault();
        var url = sh.getAttribute('data-pvd-share');
        if (navigator.share) { navigator.share({ title: document.title || 'صفحة المدرس', url: url }).catch(function () {}); return; }
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(function () {
            sh.textContent = 'اتنسخ ✓';
            setTimeout(function () { sh.textContent = 'شارك الصفحة'; }, 1800);
          }).catch(function () {});
        }
      }
    });
    pvdSweep();
    setTimeout(pvdSweep, 300);
    setTimeout(pvdSweep, 1200);
  }
  window.pvdInit = pvdInit;

  /* ---------- wiring ---------- */
  /* one review pull per teacher, and an empty list is not cached for the session */
  function ensureRevs(t) {
    if (!(t.pubRevs === undefined || (!t.pubRevs.length && Date.now() - (t.pubRevsAt || 0) > 8000))) return;
    t.pubRevsAt = Date.now();
    t.pubRevs = t.pubRevs || [];
    if (typeof sbRest !== 'function' || !t.id) return;
    sbRest('reviews?select=*&teacher_id=eq.' + t.id).then(function (r) {
      t.pubRevs = (r.body || []).map(function (x) {
        return { id: x.id, rating: x.rating || 0, body: x.body, at: x.created_at, studentName: (x.data || {}).studentName };
      }).filter(function (x) { return typeof revShown === 'function' ? revShown(x) : true; });
      try { render(); } catch (e) {}
    }).catch(function () {});
  }

  /* the whole public page, whichever route asked for it */
  function pvdPage(t) {
    ensureRevs(t);
    try { sessionStorage.setItem('sahlahaly.lastT', t.slug); } catch (e) {}
    var html = pvdLayout(t, {});
    var open = (typeof ui !== 'undefined' && ui && ui.regOpen);
    if (open && typeof studentRegisterForm === 'function') {
      html += '<div class="reg-ov" id="pv-reg" data-regbg="1"><div class="reg-card" role="dialog" aria-modal="true" aria-label="سجّل معايا">' +
        '<button type="button" class="reg-x" data-regclose="1" aria-label="اقفل">×</button>' +
        '<h2>سجّل معايا</h2>' + studentRegisterForm(t, ui.draft || {}) + '</div></div>';
    }
    setTimeout(pvdInit, 0);
    return '<div class="pvd">' + html + '</div>';
  }

  /* #/t/<slug> — the public page for every teacher */
  var prevTeacher = window.viewPublicTeacher;
  window.viewPublicTeacher = function (slug) {
    var t = (typeof teacherBySlug === 'function') ? teacherBySlug(slug) : null;
    if (!t) return prevTeacher.apply(this, arguments);
    try { return pvdPage(t); } catch (err) { return prevTeacher.apply(this, arguments); }
  };

  /* #/tv/d/<slug> — the same page on its preview route */
  var prevVariant = window.viewPublicVariant;
  window.viewPublicVariant = function (slug, variant) {
    if (variant !== 'd') return prevVariant.apply(this, arguments);
    var t = (typeof teacherBySlug === 'function') ? teacherBySlug(slug) : null;
    if (!t) return prevVariant.apply(this, arguments);
    try { return pvdPage(t); } catch (err) { return prevVariant.apply(this, arguments); }
  };

  function isPublicHash(h) {
    return h.indexOf('#/t/') === 0 || h.indexOf('#/tv/d/') === 0 || h.indexOf('#/t2/') === 0;
  }

  /* if the app had already painted before this file ran, paint again with the new layout */
  if (isPublicHash(location.hash || '')) {
    setTimeout(function () { try { if (typeof window.render === 'function') window.render(); } catch (e) {} }, 40);
  }

  /* afterRender runs after every paint: re-arm the motion on the fresh nodes */
  var prevAfter = window.afterRender;
  if (typeof prevAfter === 'function') {
    window.afterRender = function () {
      var r = prevAfter.apply(this, arguments);
      try { pvdInit(); } catch (e) {}
      return r;
    };
  }

  /* the page shell belongs to the public page only, and the tab carries the teacher's name */
  var prevRender = window.render;
  if (typeof prevRender === 'function') {
    window.render = function () {
      var h = location.hash || '';
      var pub = isPublicHash(h);
      if (!pub) document.documentElement.classList.remove('pvd');
      var r = prevRender.apply(this, arguments);
      try {
        if (pub) {
          var parts = h.replace(/^#\/?/, '').split('?')[0].split('/');
          var sl = (parts[0] === 't') ? (parts[1] || '') : (parts[2] || '');
          var t = (typeof teacherBySlug === 'function') ? teacherBySlug(sl) : null;
          if (t) document.title = (t.name || '') + ' — سهلها لي';
        } else if (/نظام المدرسين/.test(document.title || '')) {
          document.title = 'نظام المدرسين — سهلها لي';
        }
      } catch (e) {}
      return r;
    };
  }
})();

/* ==========================================================================
   the login screen: one page, three doors (student · parent · teacher)
   the three original views keep their own forms and handlers; this only
   wraps them in one shell so the palette and the layout match the new page
   ========================================================================== */
(function () {
  if (window.__pvdAuth) return;
  if (typeof window.viewStudentLogin !== 'function' || typeof window.viewParentLogin !== 'function' || typeof window.viewTeacherLogin !== 'function') return;
  window.__pvdAuth = 1;

  var orig = {
    student: window.viewStudentLogin,
    parent: window.viewParentLogin,
    teacher: window.viewTeacherLogin
  };

  var COPY = {
    student: {
      t: 'دخول الطالب',
      s: 'برقم موبايلك، وكلمة السر اللي كتبتها وقت التسجيل.',
      f: 'لسه معندكش حساب؟ التسجيل بيتم من صفحة المدرس اللي هتدرس معاه.'
    },
    parent: {
      t: 'دخول ولي الأمر',
      s: 'برقم ابنك اللي سجل بيه وكلمة السر بتاعته. بتشوف تقدمه وحضوره ودرجاته، ومش بتعدّل حاجة.',
      f: 'ولي الأمر بيدخل بحساب ابنه نفسه، شاشة عرض من غير أي تعديل.'
    }
  };

  var TABS = [
    ['student', 'طالب', '#/student/login'],
    ['parent', 'ولي أمر', '#/parent/login']
  ];

  var POINTS = [
    ['صفحة باسمك', 'لينك واحد تبعته لأي طالب، فيها حصصك وأسعارك.'],
    ['حساب لكل طالب وولي أمر', 'كل واحد يدخل بحسابه ويشوف اللي يخصه بس.'],
    ['حصص وامتحانات ودرجات', 'كل حاجة متسجلة، ومفيش ورق يضيع.']
  ];

  /* the original views carry their own title and back link; the shell has both */
  function strip(h) {
    return String(h == null ? '' : h)
      .replace(/<a href="[^"]*" style="font-size:\.8rem;color:var\(--muted\)">[^<]*<\/a>/, '')
      .replace(/<h2[^>]*>[\s\S]*?<\/h2>/, '')
      .replace(/<p style="color:var\(--muted\);font-size:\.86rem;[^"]*">[\s\S]*?<\/p>/, '');
  }

  function shell(mode) {
    var c = COPY[mode] || COPY.student;
    var body;
    try { body = strip(orig[mode]()); } catch (e) { body = orig[mode](); }
    var tabs = TABS.map(function (t) {
      return '<a href="' + t[2] + '"' + (t[0] === mode ? ' class="on" aria-current="page"' : '') + '>' + t[1] + '</a>';
    }).join('');
    var pts = POINTS.map(function (p, i) {
      return '<li><i>' + (i + 1) + '</i><div><b>' + p[0] + '</b><span>' + p[1] + '</span></div></li>';
    }).join('');
    return '<div class="pva pva-' + mode + '">' +
      '<main class="pva-main"><div class="pva-card">' +
        '<div class="pva-tabs" role="tablist" aria-label="نوع الحساب">' + tabs + '</div>' +
        '<h2 class="pva-title">' + c.t + '</h2>' +
        '<p class="pva-note">' + c.s + '</p>' +
        '<div class="pva-body">' + body + '</div>' +
        '<p class="pva-foot">' + c.f + '</p>' +
      '</div></main>' +
      '<aside class="pva-side">' +
        '<div class="pva-side-top">' +
          '<a class="pva-brand" href="#/"><img src="../assets/logo-256.png" alt="" /><span>سهلها لي</span></a>' +
          '<a class="pva-home" href="#/">الصفحة الرئيسية</a>' +
        '</div>' +
        '<div class="pva-side-mid">' +
          '<p class="pva-kicker">منصة المدرسين</p>' +
          '<h1>كل حاجة المدرس محتاجها<br /><span>في مكان واحد</span></h1>' +
          '<p class="pva-lead">صفحة عامة، طلاب، حصص، امتحانات، وفلوس. من غير ما تفتح خمس برامج.</p>' +
          '<ul class="pva-points">' + pts + '</ul>' +
        '</div>' +
        '<div class="pva-side-foot">سهلها لي · منصة المدرسين</div>' +
      '</aside>' +
    '</div>';
  }

  window.viewStudentLogin = function () { try { return shell('student'); } catch (e) { return orig.student.apply(this, arguments); } };
  window.viewParentLogin = function () { try { return shell('parent'); } catch (e) { return orig.parent.apply(this, arguments); } };

  function authMode(h) {
    if (h.indexOf('#/parent/login') === 0) return 'parent';
    if (h.indexOf('#/student/login') === 0) return 'student';
    return '';
  }

  var prevRender = window.render;
  if (typeof prevRender === 'function') {
    window.render = function () {
      var h = location.hash || '';
      var m = authMode(h);
      var r = prevRender.apply(this, arguments);
      try {
        if (m) {
          document.documentElement.classList.add('pvd', 'pvd-auth');
          document.title = (m === 'parent' ? 'دخول ولي الأمر' : 'دخول الطالب') + ' — سهلها لي';
        } else {
          document.documentElement.classList.remove('pvd-auth');
        }
      } catch (e) {}
      return r;
    };
  }

  if (authMode(location.hash || '')) {
    setTimeout(function () { try { window.render(); } catch (e) {} }, 40);
  }
})();
