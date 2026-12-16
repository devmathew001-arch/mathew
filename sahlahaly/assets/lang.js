/* sahlahaly — the phone menu and the Arabic/English switch, shared by every public page.
   The switch translates the page's own text through assets/i18n.json, so a new page
   only needs this script and its Arabic strings added to the dictionary. */
(function () {
  var script = document.currentScript;
  var BASE = script ? script.src.replace(/lang\.js(\?.*)?$/, '') : '/assets/';
  var KEY = 'sah-lang';
  var dict = null;
  var lang = 'ar';
  var applying = false;
  var timer = null;

  try { lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) {}
  /* a link can force the language: ?lang=en or ?lang=ar */
  try {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'ar') { lang = q; try { localStorage.setItem(KEY, lang); } catch (e2) {} }
  } catch (e3) {}

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  /* ---------------------------------------------------------- the phone menu */
  function css() {
    if (document.getElementById('sah-lang-css')) return;
    var st = document.createElement('style');
    st.id = 'sah-lang-css';
    st.textContent =
      '.sah-burger{display:none}' +
      '.sah-langbtn{display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:36px;' +
        'padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);' +
        'color:inherit;font:inherit;font-size:.8rem;letter-spacing:.04em;cursor:pointer}' +
      '.sah-langbtn:hover{background:rgba(255,255,255,.12)}' +
      '.sah-langfloat{position:fixed;top:12px;inset-inline-end:12px;z-index:60;background:rgba(8,10,18,.9)}' +
      '.sah-menu{display:none;position:fixed;top:var(--sah-nav-h,64px);inset-inline:10px;z-index:200;' +
        'flex-direction:column;gap:2px;margin:0;padding:10px;border-radius:18px;background:#0a0d16;' +
        'border:1px solid rgba(255,255,255,.16);box-shadow:0 24px 60px rgba(0,0,0,.65);' +
        'max-height:calc(100vh - var(--sah-nav-h,64px) - 20px);overflow:auto}' +
      '.sah-menu.open{display:flex}' +
      '.sah-menu a{display:block;padding:13px 14px;border-radius:12px;font-size:1rem;color:#eef1f8;text-decoration:none}' +
      '.sah-menu a:hover{background:rgba(255,255,255,.08)}' +
      '@media(max-width:759px){' +
        '.sah-burger{display:inline-flex;flex-direction:column;justify-content:center;gap:4px;width:40px;height:40px;' +
          'padding:0 10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);' +
          'color:inherit;cursor:pointer;flex:0 0 auto}' +
        '.sah-burger i{display:block;height:2px;border-radius:2px;background:currentColor;transition:transform .25s,opacity .2s}' +
        'body.sah-nav-open .sah-burger i:nth-child(1){transform:translateY(6px) rotate(45deg)}' +
        'body.sah-nav-open .sah-burger i:nth-child(2){opacity:0}' +
        'body.sah-nav-open .sah-burger i:nth-child(3){transform:translateY(-6px) rotate(-45deg)}' +
        '.nav-links{display:none}' +
      '}';
    (document.head || document.documentElement).appendChild(st);
  }

  function row(nav) {
    return nav.querySelector('.nav-in') || nav.querySelector('.wrap') || nav;
  }

  function burger() {
    var nav = document.querySelector('header.nav') || document.querySelector('header');
    if (!nav) return;
    var links = nav.querySelector('.nav-links');
    if (!links || links.querySelectorAll('a').length < 2) return;
    var actions = row(nav).querySelector('.nav-actions') || row(nav);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sah-burger';
    b.setAttribute('aria-label', lang === 'en' ? 'Menu' : 'القائمة');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'sah-menu');
    b.innerHTML = '<i></i><i></i><i></i>';
    actions.insertBefore(b, actions.firstChild);

    /* the panel lives on the body: a fixed panel inside the header would be
       trapped by the header's backdrop-filter */
    var panel = document.createElement('div');
    panel.className = 'sah-menu';
    panel.id = 'sah-menu';
    links.querySelectorAll('a').forEach(function (a) {
      var c = a.cloneNode(true);
      c.removeAttribute('id');
      panel.appendChild(c);
    });
    document.body.appendChild(panel);

    function close() {
      panel.classList.remove('open');
      document.body.classList.remove('sah-nav-open');
      b.setAttribute('aria-expanded', 'false');
    }
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !panel.classList.contains('open');
      panel.classList.toggle('open', open);
      document.body.classList.toggle('sah-nav-open', open);
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.documentElement.style.setProperty('--sah-nav-h', Math.round(nav.getBoundingClientRect().bottom) + 'px');
    });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
    document.addEventListener('click', function (e) {
      if (!nav.contains(e.target) && !panel.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', function () { if (innerWidth >= 760) close(); });
  }

  /* ------------------------------------------------------- the language switch */
  function button() {
    var nav = document.querySelector('header.nav') || document.querySelector('header');
    var actions = nav ? (row(nav).querySelector('.nav-actions') || row(nav)) : null;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sah-langbtn' + (actions ? '' : ' sah-langfloat');
    b.setAttribute('aria-label', 'Switch language');
    b.textContent = lang === 'en' ? 'عربي' : 'EN';
    if (actions) actions.insertBefore(b, actions.firstChild);
    else document.body.insertBefore(b, document.body.firstChild);
    b.addEventListener('click', function () {
      lang = lang === 'en' ? 'ar' : 'en';
      try { localStorage.setItem(KEY, lang); } catch (e) {}
      b.textContent = lang === 'en' ? 'عربي' : 'EN';
      var bgr = document.querySelector('.sah-burger');
      if (bgr) bgr.setAttribute('aria-label', lang === 'en' ? 'Menu' : 'القائمة');
      apply();
    });
    return b;
  }

  function textNodes(root) {
    var out = [];
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p) return 2;
        if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/i.test(p.tagName)) return p.tagName === 'OPTION' && norm(n.nodeValue) ? 1 : 2;
        if (p.closest('[data-no-i18n]')) return 2;
        return norm(n.nodeValue) ? 1 : 2;
      }
    });
    var n;
    while ((n = w.nextNode())) out.push(n);
    return out;
  }

  function apply() {
    if (!dict) return;
    applying = true;
    textNodes(document.body).forEach(function (n) {
      var t = norm(n.nodeValue);
      var en = dict[t];
      if (n.__sahAr === undefined) n.__sahAr = n.nodeValue;
      if (lang === 'en') {
        if (en && norm(n.nodeValue) !== en) n.nodeValue = n.nodeValue.replace(t, en);
      } else if (n.__sahAr !== undefined && n.nodeValue !== n.__sahAr) {
        n.nodeValue = n.__sahAr;
      }
    });
    ['placeholder', 'title', 'aria-label', 'alt'].forEach(function (attr) {
      document.querySelectorAll('[' + attr + ']').forEach(function (el) {
        if (el.closest('[data-no-i18n]')) return;
        var store = 'sah' + attr.replace('-', '');
        if (el.dataset[store] === undefined) el.dataset[store] = el.getAttribute(attr) || '';
        var ar = el.dataset[store];
        var en = dict[norm(ar)];
        if (lang === 'en' && en) el.setAttribute(attr, en);
        else if (lang === 'ar') el.setAttribute(attr, ar);
      });
    });
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    setTimeout(function () { applying = false; }, 80);
  }

  function watch() {
    var mo = new MutationObserver(function () {
      if (applying || !dict) return;
      clearTimeout(timer);
      timer = setTimeout(apply, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function start() {
    css();
    burger();
    /* a page that already carries its own switch (home, /buy, /menu) keeps it */
    var own = document.getElementById('lang') || document.getElementById('langBtn');
    if (own) {
      if (lang === 'en') { try { own.click(); } catch (e) {} }
      return;
    }
    button();
    fetch(BASE + 'i18n.json', { cache: 'force-cache' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        dict = d;
        watch();
        if (lang === 'en') apply();
      })
      .catch(function () { /* no dictionary: the page stays as written */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
