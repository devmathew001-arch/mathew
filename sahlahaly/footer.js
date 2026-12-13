/* Powered by Sahlahaly — one quiet line at the bottom of every published page.
   A page that knows its account is on the top package sets window.SZ_HIDE_POWERED
   before this runs (or calls window.szHidePowered()) and the line stays away. */
(function () {
  var BASE = '/sahlahaly/';
  var i = location.pathname.indexOf(BASE);
  var home = i > -1 ? location.pathname.slice(0, i + BASE.length) + '/' : '/';

  var CSS = '.sz-powered{display:block;text-align:center;padding:16px 12px calc(14px + env(safe-area-inset-bottom));' +
    'font-size:11px;letter-spacing:.03em;color:currentColor;opacity:.45;text-decoration:none;line-height:1.7;' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;transition:opacity .2s}' +
    '.sz-powered:hover,.sz-powered:focus-visible{opacity:.8}' +
    '.sz-powered.sz-clear{margin-bottom:70px}';

  var el = null;

  function mount() {
    if (window.SZ_HIDE_POWERED) return;
    if (document.querySelector('.sz-powered')) return;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var bar = document.createElement('div');
    bar.className = 'sz-powered';
    bar.style.cssText = 'display:block;text-align:center;padding:16px 12px calc(14px + env(safe-area-inset-bottom));font-size:11px;letter-spacing:.03em;opacity:.45;line-height:1.7';
    var sup = document.createElement('a');
    sup.href = '/support';
    sup.textContent = 'الدعم الفني';
    sup.style.cssText = 'color:inherit;text-decoration:none;margin-inline-end:10px';
    var dot = document.createElement('span');
    dot.textContent = '·';
    dot.style.cssText = 'margin-inline-end:10px';
    el = document.createElement('a');
    el.className = 'sz-powered';
    el.href = home;
    el.textContent = 'Powered by Sahlahaly';
    el.setAttribute('aria-label', 'Powered by Sahlahaly');
    el.style.cssText = 'color:inherit;text-decoration:none';
    bar.appendChild(sup); bar.appendChild(dot); bar.appendChild(el);
    document.body.appendChild(bar);

    /* a fixed bar at the bottom of the screen would sit on top of the line */
    var bottomBar = Array.prototype.some.call(document.body.children, function (c) {
      if (c === el) return false;
      var cs = getComputedStyle(c);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
      var r = c.getBoundingClientRect();
      return r.height > 0 && r.bottom >= window.innerHeight - 4 && r.top > window.innerHeight / 2;
    });
    if (bottomBar) el.classList.add('sz-clear');
  }

  window.szHidePowered = function () {
    window.SZ_HIDE_POWERED = true;
    if (el && el.parentNode) el.parentNode.removeChild(el);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
