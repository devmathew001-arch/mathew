/* ==========================================================================
   sahlahaly — what the public pages read from the database
   --------------------------------------------------------------------------
   One small script on every public page. It does four things:
     1. counts the visit (one row in page_views, no cookies, no third party)
     2. puts the owner's banner at the top when he switches it on
     3. takes the prices, the contact links and the FAQ from the database so
        the owner can change them from the console without touching code
     4. hands all of it to the page through window.SAH
   If the database is unreachable the page keeps the copy it shipped with.
   ========================================================================== */
(function () {
  var U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var H = { apikey: K, Authorization: 'Bearer ' + K };

  var SAH = window.SAH = {
    ready: null,
    plans: {},
    plan: {},
    settings: {},
    faqs: [],
    price: function (id) {
      var p = this.plan[id];
      return p && p.is_active !== false ? Number(p.price_egp) : null;
    },
    byProduct: function (product) {
      return (this.plans[product] || []).filter(function (p) { return p.is_active !== false; });
    }
  };

  function get(path) {
    return fetch(U + '/rest/v1/' + path, { headers: H })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  /* ---------------------------------------------------------- 1. counting */
  function countVisit() {
    try {
      var seen = sessionStorage.getItem('sah.seen');
      sessionStorage.setItem('sah.seen', '1');
      if (seen) return; /* one row per visit, not one per page */
    } catch (e) { /* private mode: still count, the visitor id is just absent */ }

    var id = null;
    try {
      id = localStorage.getItem('sah.vid');
      if (!id) {
        id = 'v' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem('sah.vid', id);
      }
    } catch (e) { /* no storage, no id */ }

    var path = location.pathname.replace(/^\/mathew/, '').slice(0, 190);
    var body = JSON.stringify([{
      path: path || '/',
      referrer: (document.referrer || '').slice(0, 190) || null,
      visitor: id,
      device: (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) ? 'mobile' : 'desktop'
    }]);

    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(U + '/rest/v1/page_views?apikey=' + encodeURIComponent(K), new Blob([body], { type: 'application/json' }));
        return;
      }
    } catch (e) { /* fall through to fetch */ }
    fetch(U + '/rest/v1/page_views', {
      method: 'POST',
      headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' },
      body: body,
      keepalive: true
    }).catch(function () {});
  }

  /* -------------------------------------------------------------- 2. banner */
  function style() {
    if (document.getElementById('sah-style')) return;
    var st = document.createElement('style');
    st.id = 'sah-style';
    st.textContent =
      '.sah-banner{display:block;position:relative;z-index:60;background:linear-gradient(135deg,#3b82f6 0%,#8b5cf6 52%,#ec4899 100%);' +
      'color:#fff;text-align:center;font-size:13.5px;line-height:1.6;padding:10px 46px 10px 16px;' +
      'font-family:"Noto Sans Arabic",system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:500;letter-spacing:.01em}' +
      '.sah-banner a{color:#fff;text-decoration:underline;text-underline-offset:3px}' +
      '.sah-banner .sah-x{position:absolute;inset-inline-end:8px;top:50%;transform:translateY(-50%);background:none;border:0;' +
      'color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:6px 10px;opacity:.85}' +
      '.sah-banner .sah-x:hover{opacity:1}';
    document.head.appendChild(st);
  }

  function banner(cfg) {
    if (!cfg || !cfg.enabled) return;
    var lang = (document.documentElement.lang || 'ar').indexOf('en') === 0 ? 'en' : 'ar';
    var text = lang === 'en' ? (cfg.text_en || cfg.text_ar) : (cfg.text_ar || cfg.text_en);
    if (!text) return;
    style();
    var bar = document.createElement('div');
    bar.className = 'sah-banner';
    bar.setAttribute('role', 'status');
    bar.innerHTML = (cfg.link ? '<a href="' + String(cfg.link).replace(/"/g, '&quot;') + '">' : '') +
      String(text).replace(/[<>&]/g, function (c) { return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]; }) +
      (cfg.link ? '</a>' : '') +
      '<button class="sah-x" aria-label="إغلاق">×</button>';
    bar.querySelector('.sah-x').addEventListener('click', function () { bar.remove(); });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* --------------------------------------------------------------- 3. links */
  function links(cfg) {
    if (!cfg) return;
    if (cfg.whatsapp) {
      var wa = 'https://wa.me/' + String(cfg.whatsapp).replace(/[^0-9]/g, '');
      document.querySelectorAll('a[href*="wa.me/"]').forEach(function (a) {
        var m = a.href.match(/wa\.me\/(\d+)(.*)$/);
        a.href = wa + (m ? m[2] : '');
      });
    }
    if (cfg.email) {
      document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
        a.href = 'mailto:' + cfg.email;
        if (/@/.test(a.textContent) && a.textContent.trim().indexOf('@') > 0) a.textContent = cfg.email;
      });
    }
    var social = { instagram: cfg.instagram, facebook: cfg.facebook, tiktok: cfg.tiktok };
    document.querySelectorAll('.socials a[aria-label]').forEach(function (a) {
      var key = a.getAttribute('aria-label').toLowerCase();
      if (social[key]) a.href = social[key];
    });
  }

  /* ----------------------------------------------------------------- 4. FAQ */
  function faq(rows) {
    var list = document.getElementById('faq-list');
    if (!list || !rows || !rows.length) return;
    list.innerHTML = rows.map(function (r) {
      return '<details class="faq-item">' +
        '<summary>' +
          '<span class="i18n-ar">' + esc(r.question_ar) + '</span>' +
          (r.question_en ? '<span class="i18n-en">' + esc(r.question_en) + '</span>' : '') +
        '</summary>' +
        '<p>' +
          '<span class="i18n-ar">' + esc(r.answer_ar) + '</span>' +
          (r.answer_en ? '<span class="i18n-en">' + esc(r.answer_en) + '</span>' : '') +
        '</p>' +
      '</details>';
    }).join('');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  /* ------------------------------------------------------------------ run */
  countVisit();

  SAH.ready = Promise.all([
    get('site_settings?select=key,value&is_public=eq.true'),
    get('plans?select=id,product,name_ar,name_en,price_egp,billing,sort,is_active,features&is_active=eq.true&order=sort'),
    get('faqs?select=question_ar,answer_ar,question_en,answer_en,sort&is_published=eq.true&order=sort')
  ]).then(function (res) {
    var settings = res[0] || [];
    settings.forEach(function (s) {
      SAH.settings[s.key] = s.value;
      if (s.key === 'links') links(s.value);
      if (s.key === 'banner') banner(s.value);
    });
    (res[1] || []).forEach(function (p) {
      SAH.plan[p.id] = p;
      (SAH.plans[p.product] = SAH.plans[p.product] || []).push(p);
    });
    SAH.faqs = res[2] || [];
    return SAH;
  }).catch(function () { return SAH; });

  /* the FAQ list is drawn by the page's own script first; replace it once the
     database answers, and only if there is something to replace it with */
  SAH.ready.then(function () {
    /* the shipped questions stay in place unless the database has some to put
       there; injected items are not scroll-revealed, so they are visible the
       moment they land */
    if (SAH.faqs.length) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { faq(SAH.faqs); });
      else faq(SAH.faqs);
    }
  });
})();
