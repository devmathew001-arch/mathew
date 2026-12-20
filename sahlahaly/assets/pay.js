/* ==========================================================================
   Sahlahaly · بطاقات الدفع لكل صاحب نظام
   One small client for the pay edge function. It never sees a card number:
   the customer pays on the gateway's own hosted page.

   The provider list is data, not code: adding a gateway is one entry here
   plus one branch in the pay function. A provider with ready:false shows as
   "مش متوصل" and cannot be switched on yet.
   ========================================================================== */
(function () {
  var SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var FN = SB_URL + '/functions/v1/pay';

  /* a product on its own Supabase project (the menu) points the client at it */
  function useProject(url, key) {
    SB_URL = String(url || SB_URL).replace(/\/+$/, '');
    SB_KEY = key || SB_KEY;
    FN = SB_URL + '/functions/v1/pay';
  }

  var PROVIDERS = [
    { id: 'kashier', name: 'Kashier', ar: 'كاشير', logo: '/assets/paylogos/kashier.png',
      where: 'مصر · كروت ومحافظ', ready: true,
      fields: [
        { k: 'merchant_id', label: 'Merchant ID', ph: 'MID-XXXX-XXX', dir: 'ltr' },
        { k: 'api_key', label: 'API key', secret: true },
        { k: 'secret_key', label: 'Secret key', secret: true }
      ] },
    { id: 'paymob', name: 'Paymob', ar: 'بيموب', logo: '/assets/paylogos/paymob.svg',
      where: 'مصر · كروت ومحافظ', ready: true,
      fields: [
        { k: 'integration_id', label: 'Integration ID', ph: '123456', dir: 'ltr' },
        { k: 'iframe_id', label: 'iFrame ID', ph: '123456', dir: 'ltr' },
        { k: 'api_key', label: 'API key', secret: true },
        { k: 'hmac_secret', label: 'HMAC secret', secret: true }
      ] },
    { id: 'fawry', name: 'Fawry', ar: 'فوري', logo: '/assets/paylogos/fawry.png',
      where: 'مصر · كاش وكروت', ready: false,
      fields: [
        { k: 'merchant_code', label: 'Merchant code', dir: 'ltr' },
        { k: 'security_key', label: 'Security key', secret: true }
      ] },
    { id: 'tap', name: 'Tap', ar: 'تاب', logo: '/assets/paylogos/tap.svg',
      where: 'الخليج · كروت ومحافظ', ready: false,
      fields: [
        { k: 'public_key', label: 'Public key', dir: 'ltr' },
        { k: 'secret_key', label: 'Secret key', secret: true }
      ] },
    { id: 'paytabs', name: 'PayTabs', ar: 'باي تابس', logo: '/assets/paylogos/paytabs.png',
      where: 'السعودية · قطر · البحرين', ready: false,
      fields: [
        { k: 'profile_id', label: 'Profile ID', dir: 'ltr' },
        { k: 'server_key', label: 'Server key', secret: true }
      ] },
    { id: 'geidea', name: 'Geidea', ar: 'جيديا', logo: '/assets/paylogos/geidea.svg',
      where: 'السعودية · كروت ومدى', ready: false,
      fields: [
        { k: 'merchant_id', label: 'Merchant ID', dir: 'ltr' },
        { k: 'public_key', label: 'Public key', dir: 'ltr' },
        { k: 'api_password', label: 'API password', secret: true }
      ] },
    { id: 'sandbox', name: 'وضع التجربة', ar: 'وضع التجربة', logo: '',
      where: 'من غير أي حساب — تجربة كاملة', ready: true, fields: [] }
  ];

  function provider(id) {
    for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === id) return PROVIDERS[i];
    return PROVIDERS[0];
  }

  function hdr(token) {
    /* the functions gateway wants an Authorization header even for a public
       call, so a visitor's request carries the publishable key */
    var h = { apikey: SB_KEY, Authorization: 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json' };
    return h;
  }
  function rpc(name, args, token) {
    return fetch(SB_URL + '/rest/v1/rpc/' + name, {
      method: 'POST', headers: hdr(token), body: JSON.stringify(args || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        var b = null;
        try { b = JSON.parse(t); } catch (e) { b = t; }
        return { ok: r.ok, status: r.status, body: b };
      });
    }).catch(function () { return { ok: false, status: 0, body: null }; });
  }

  /* what the customer side needs: is there a gateway, and which one */
  function config(kind, tenant) {
    if (!kind || !tenant) return Promise.resolve({ enabled: false });
    return rpc('config_public', { p_kind: kind, p_tenant: tenant }, null)
      .then(function (r) { return (r.ok && r.body) || { enabled: false }; });
  }

  /* what the owner side needs: his settings, minus every secret */
  function account(kind, tenant, token) {
    if (!token) return Promise.resolve(null);
    return rpc('account_get', { p_kind: kind, p_tenant: tenant }, token)
      .then(function (r) { return (r.ok && r.body && !r.body.error) ? r.body : null; });
  }

  /* fields are split: three go to their own columns, three to the secret slots,
     and anything a provider adds later rides in config without a migration */
  function toPayload(provId, values, enabled, mode) {
    var p = provider(provId);
    var cols = { merchant_id: 'merchantId', integration_id: 'integrationId', iframe_id: 'iframeId' };
    var secrets = ['apiKey', 'secretKey', 'hmacSecret'];
    var out = { provider: provId, mode: mode || 'test', enabled: enabled !== false, config: {} };
    var secretAt = 0;
    p.fields.forEach(function (f) {
      var v = String(values[f.k] == null ? '' : values[f.k]).trim();
      if (cols[f.k]) { out[cols[f.k]] = v; return; }
      if (f.secret) { out[secrets[secretAt++] || 'secretKey'] = v; return; }
      if (v) out.config[f.k] = v;
    });
    return out;
  }

  function save(kind, tenant, cfg, token) {
    if (!token) return Promise.resolve({ ok: false, error: 'no_session' });
    return rpc('account_save', {
      p_kind: kind, p_tenant: tenant,
      p_provider: cfg.provider, p_mode: cfg.mode,
      p_merchant_id: cfg.merchantId || '', p_public_key: cfg.publicKey || '',
      p_iframe_id: cfg.iframeId || '', p_integration_id: cfg.integrationId || '',
      p_api_key: cfg.apiKey || '', p_secret_key: cfg.secretKey || '',
      p_hmac_secret: cfg.hmacSecret || '', p_enabled: cfg.enabled !== false,
      p_config: cfg.config || {}
    }, token).then(function (r) {
      if (r.ok && r.body && r.body.error) return { ok: false, error: r.body.error };
      return r.ok ? { ok: true, account: r.body } : { ok: false, error: 'save_failed' };
    });
  }

  function disable(kind, tenant, token) {
    return rpc('account_disable', { p_kind: kind, p_tenant: tenant }, token);
  }

  /* "اختبر المفاتيح" */
  function verify(kind, tenant, token) {
    return fetch(FN + '?action=verify', {
      method: 'POST', headers: hdr(token), body: JSON.stringify({ kind: kind, tenant: tenant })
    }).then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'offline' }; });
  }

  /* create a session and hand the browser to the gateway's page */
  function checkout(o) {
    return fetch(FN + '?action=create', {
      method: 'POST', headers: hdr(o.token), body: JSON.stringify({
        kind: o.kind, tenant: o.tenant, purpose: o.purpose, ref: o.ref || {},
        customer: o.customer || {}, description: o.description || '',
        return_to: o.returnTo || (location.origin + location.pathname + location.hash)
      })
    }).then(function (r) { return r.json(); });
  }

  function go(o) {
    return checkout(o).then(function (res) {
      if (res && res.url) { location.href = res.url; return res; }
      return res || { error: 'offline' };
    });
  }

  /* both products have their own Supabase project, and a session lives in
     exactly one of them: try this one, then the other, so a return page never
     has to be told which project paid. */
  var OTHER = { url: 'https://jnyyjbezwmmliosktxsa.supabase.co', key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J' };
  function both(fn) {
    return fn(SB_URL, SB_KEY).then(function (a) {
      if (a && a.id) return a;
      if (OTHER.url === SB_URL) return a;
      return fn(OTHER.url, OTHER.key).then(function (b) { return (b && b.id) ? b : a; });
    });
  }
  function status(id) {
    return both(function (base, key) {
      return fetch(base + '/functions/v1/pay?action=status&s=' + encodeURIComponent(id), { headers: { apikey: key, Authorization: 'Bearer ' + key } })
        .then(function (r) { return r.json(); }).catch(function () { return null; });
    });
  }

  function simulate(id, result) {
    return both(function (base, key) {
      return fetch(base + '/functions/v1/pay?action=simulate', {
        method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ s: id, result: result || 'paid' })
      }).then(function (r) { return r.json(); }).catch(function () { return null; });
    });
  }

  /* the page we come back to: ?pay=<id> (our apps) or ?s=<id> (done page) */
  function returnedSession() {
    try {
      var q = new URLSearchParams(location.search);
      return q.get('pay') || q.get('s') || '';
    } catch (e) { return ''; }
  }

  var ERRORS = {
    gateway_off: 'البوابة مش مفعّلة على النظام ده.',
    provider_not_ready: 'البوابة دي لسه مش متوصلة. اختار كاشير أو بيموب أو وضع التجربة.',
    no_price: 'السعر مش متحدد. كلّم صاحب النظام.',
    no_amount: 'الإجمالي مش متحدد.',
    already_paid: 'الطلب ده متدفوع بالفعل.',
    student_not_yours: 'الطالب مش تابع للمدرس ده.',
    lesson_not_found: 'الحصة مش موجودة.',
    order_not_found: 'الطلب مش موجود.',
    kashier_rejected: 'كاشير رفض المفاتيح. راجع الـ API key والـ Secret.',
    kashier_no_url: 'كاشير مردش بلينك دفع. جرّب تاني.',
    paymob_auth_failed: 'بيموب رفض مفتاح الـ API.',
    paymob_missing_fields: 'ناقص Integration ID أو iFrame ID.',
    paymob_order_failed: 'بيموب ماقدرش يعمل الطلب.',
    paymob_key_failed: 'بيموب ماقدرش يعمل مفتاح الدفع.',
    offline: 'مفيش اتصال. جرّب تاني.'
  };
  function say(code) { return ERRORS[code] || 'الدفع ماحصلش. جرّب تاني.'; }

  window.SZPay = {
    PROVIDERS: PROVIDERS, provider: provider, toPayload: toPayload, useProject: useProject,
    config: config, account: account, save: save, disable: disable,
    verify: verify, checkout: checkout, go: go, status: status,
    simulate: simulate, returnedSession: returnedSession, say: say,
    fnUrl: function () { return FN; }
  };
})();
