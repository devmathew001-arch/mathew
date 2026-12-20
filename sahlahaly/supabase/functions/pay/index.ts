// sahlahaly — per-tenant payment gateways
// One function, several actions:
//   create    -> a hosted-checkout session for one tenant (Kashier / Paymob / sandbox)
//   callback  -> the provider's webhook + browser redirect (Kashier, Paymob)
//   simulate  -> the sandbox checkout page's "pay / fail" button
//   status    -> what the return page reads
//   verify    -> "test my keys" from the manager's settings screen
//
// Every tenant uses his own merchant account: the money lands in his gateway,
// the card is typed on the gateway's hosted page, and no card data ever
// reaches Sahlahaly. Secrets stay in pay.secrets (service role only).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE = (Deno.env.get("SITE_URL") || "https://sahlahaly.com").replace(/\/+$/, "");
// publishable key of this project, so the return pages can read this project's sessions
const PUB_KEY = Deno.env.get("PAY_PUBLISHABLE_KEY") || "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function svc(path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    "Accept-Profile": "pay",
    "Content-Profile": "pay",
    ...(init.headers as Record<string, string> || {}),
  };
  return fetch(`${SUPABASE_URL}${path}`, { ...init, headers });
}

async function one(path: string) {
  const r = await svc(path);
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) ? rows[0] || null : rows;
}

// the products' own tables live in `public`
async function onePublic(path: string, schema = "public") {
  const r = await fetch(`${SUPABASE_URL}${path}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Accept-Profile": schema },
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) ? rows[0] || null : rows;
}

async function rpc(name: string, args: Record<string, unknown>, schema = "pay") {
  const r = await svc(`/rest/v1/rpc/${name}?`, {
    method: "POST",
    body: JSON.stringify(args),
    headers: { "Content-Profile": schema, "Accept-Profile": schema },
  });
  if (!r.ok) return { ok: false, status: r.status, body: await r.text() };
  return { ok: true, body: await r.json() };
}

// which project this session lives in, so /pay/done.html can read it back
const projQS = () => `&p=${encodeURIComponent(SUPABASE_URL)}${PUB_KEY ? `&k=${encodeURIComponent(PUB_KEY)}` : ""}`;

const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

async function accountOf(kind: string, tenant: string) {
  const rows = await (await svc(
    `/rest/v1/accounts?tenant_kind=eq.${kind}&tenant_id=eq.${tenant}&select=*,secrets(*)`,
  )).json().catch(() => []);
  const a = Array.isArray(rows) ? rows[0] : null;
  if (!a) return null;
  const s = Array.isArray(a.secrets) ? a.secrets[0] : a.secrets;
  return { ...a, secrets: s || {} };
}

async function patchSession(id: string, patch: Record<string, unknown>) {
  await svc(`/rest/v1/sessions?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

/* ------------------------------------------------------------ price checks */
// The amount is never taken from the browser: it is read from the thing being
// bought, so a crafted request cannot open a 150 EGP lesson for 1 EGP.
async function teacherPrice(tenant: string, ref: any, purpose: string) {
  const studentId = String(ref?.student_id || "");
  if (!studentId) return { error: "missing_ref" };

  const s = await onePublic(`/rest/v1/students?select=id,teacher_id&id=eq.${studentId}&limit=1`);
  if (!s || s.teacher_id !== tenant) return { error: "student_not_yours" };

  const t = await onePublic(`/rest/v1/teachers?select=id,data&id=eq.${tenant}&limit=1`);
  const pay = t?.data?.pay || {};

  if (purpose === "package") {
    const model = String(pay.model || "monthly");
    const price = model === "term" ? Number(pay?.term?.price || 0)
      : model === "perLesson" ? Number(pay.perLesson || 0)
      : Number(pay.monthly || 0);
    if (!(price > 0)) return { error: "no_price" };
    return { price, model };
  }

  const lessonId = String(ref?.lesson_id || "");
  if (!lessonId) return { error: "missing_ref" };
  const l = await onePublic(`/rest/v1/lessons?select=id,teacher_id,data&id=eq.${lessonId}&limit=1`);
  if (!l || l.teacher_id !== tenant) return { error: "lesson_not_found" };

  let price = Number(l?.data?.price || 0);
  if (!(price > 0)) price = Number(pay.perLesson || 0);
  if (!(price > 0)) return { error: "no_price" };
  return { price };
}

async function planPrice(ref: any) {
  const planId = String(ref?.plan_id || "");
  if (!planId) return { error: "missing_plan" };
  const plan = await onePublic(
    `/rest/v1/plans?select=id,product,price_egp,billing,is_active&id=eq.${encodeURIComponent(planId)}&limit=1`,
  );
  if (!plan || plan.is_active === false) return { error: "plan_not_found" };
  let price = Number(plan.price_egp || 0);
  if (!(price > 0)) return { error: "no_price" };

  const wanted: string[] = Array.isArray(ref?.addons) ? ref.addons.map((x: unknown) => String(x)) : [];
  let addonTotal = 0;
  if (wanted.length) {
    const rows = await (await fetch(
      `${SUPABASE_URL}/rest/v1/pay_addons?select=code,price_egp,is_active&code=in.(${wanted.map(encodeURIComponent).join(",")})`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Accept-Profile": "public" } },
    )).json().catch(() => []);
    const list = Array.isArray(rows) ? rows : [];
    for (const code of wanted) {
      const row = list.find((r: any) => r.code === code && r.is_active !== false);
      if (!row) return { error: "unknown_addon", addon: code };
      addonTotal += Number(row.price_egp || 0);
    }
  }
  return { price: Math.round((price + addonTotal) * 100) / 100, plan_id: plan.id, product: plan.product, addons: wanted };
}

async function orderTotal(tenant: string, ref: any) {
  const orderId = String(ref?.order_id || "");
  if (!orderId) return { error: "missing_ref" };
  const o = await onePublic(
    `/rest/v1/orders?select=id,restaurant_id,total,payment_status&id=eq.${orderId}&limit=1`, "menu",
  );
  if (!o || o.restaurant_id !== tenant) return { error: "order_not_found" };
  if (o.payment_status === "paid") return { error: "already_paid" };
  const total = Number(o.total || 0);
  if (!(total > 0)) return { error: "no_amount" };
  return { price: total };
}

/* ------------------------------------------------------------- providers */
async function kashierSession(acc: any, sessionId: string, amount: number, desc: string, customer: any) {
  const host = acc.mode === "live" ? "https://api.kashier.io" : "https://test-api.kashier.io";
  const body = {
    expireAt: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    maxFailureAttempts: 3,
    paymentType: "credit",
    amount: money(amount),
    currency: "EGP",
    order: sessionId,
    merchantId: acc.merchant_id,
    merchantRedirect: `${SITE}/pay/done.html?s=${sessionId}${projQS()}`,
    serverWebhook: `${SUPABASE_URL}/functions/v1/pay?action=callback&provider=kashier`,
    display: "ar",
    type: "one-time",
    allowedMethods: "card,wallet",
    description: desc.slice(0, 120),
    customer: {
      email: String(customer?.email || "").trim() || "customer@sahlahaly.com",
      reference: String(customer?.phone || customer?.name || sessionId).slice(0, 60),
    },
    interactionSource: "ECOMMERCE",
  };
  const r = await fetch(`${host}/v3/payment/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: String(acc.secrets.secret_key || ""),
      "api-key": String(acc.secrets.api_key || acc.public_key || ""),
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let data: any = {};
  try { data = JSON.parse(text); } catch { /* keep raw */ }
  if (!r.ok) {
    return { error: "kashier_rejected", detail: (data?.message || data?.error || text).slice(0, 300), status: r.status };
  }
  const url = data.sessionUrl || data.sessionURL || data.url;
  if (!url) return { error: "kashier_no_url", detail: text.slice(0, 300) };
  return { url, provider_ref: data.sessionId || data.session || "" };
}

async function paymobSession(acc: any, sessionId: string, amount: number, desc: string, customer: any) {
  const apiKey = String(acc.secrets.api_key || "");
  const integration = String(acc.integration_id || "");
  const iframe = String(acc.iframe_id || "");
  if (!apiKey || !integration || !iframe) return { error: "paymob_missing_fields" };

  const auth = await (await fetch("https://accept.paymob.com/api/auth/tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: apiKey }),
  })).json().catch(() => ({}));
  if (!auth?.token) return { error: "paymob_auth_failed" };

  const order = await (await fetch("https://accept.paymob.com/api/ecommerce/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      auth_token: auth.token,
      delivery_needed: false,
      amount_cents: Math.round(amount * 100),
      currency: "EGP",
      merchant_order_id: sessionId,
      items: [],
    }),
  })).json().catch(() => ({}));
  if (!order?.id) return { error: "paymob_order_failed" };

  const name = String(customer?.name || "Customer").trim().split(/\s+/);
  const key = await (await fetch("https://accept.paymob.com/api/acceptance/payment_keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      auth_token: auth.token,
      amount_cents: Math.round(amount * 100),
      expiration: 3600,
      order_id: order.id,
      currency: "EGP",
      integration_id: Number(integration),
      billing_data: {
        first_name: name[0] || "Customer",
        last_name: name[1] || "Sahlahaly",
        phone_number: String(customer?.phone || "01000000000"),
        email: String(customer?.email || "").trim() || "customer@sahlahaly.com",
        country: "EGY", city: "Cairo", street: "-", building: "-", floor: "-", apartment: "-",
      },
    }),
  })).json().catch(() => ({}));
  if (!key?.token) return { error: "paymob_key_failed" };

  return {
    url: `https://accept.paymob.com/api/acceptance/iframes/${iframe}?payment_token=${key.token}`,
    provider_ref: String(order.id),
  };
}

/* -------------------------------------------------------------- webhooks */
async function kashierCallback(acc: any, url: URL) {
  const q = url.searchParams;
  const f = (k: string) => q.get(k) ?? "null";
  const body =
    `paymentStatus=${f("paymentStatus")}&cardDataToken=${f("cardDataToken")}&maskedCard=${f("maskedCard")}` +
    `&merchantOrderId=${f("merchantOrderId")}&orderId=${f("orderId")}&cardBrand=${f("cardBrand")}` +
    `&orderReference=${f("orderReference")}&transactionId=${f("transactionId")}` +
    `&amount=${f("amount")}&currency=${f("currency")}`;
  const key = String(acc.secrets.api_key || "");
  const sig = await hmacHex(key, body, "SHA-256");
  if (!q.get("signature") || sig !== String(q.get("signature")).toLowerCase()) {
    return { ok: false, error: "bad_signature" };
  }
  const sessionId = String(q.get("merchantOrderId") || "");
  const paid = String(q.get("paymentStatus") || "").toUpperCase() === "SUCCESS";
  const got = Number(q.get("amount") || 0);
  return finish(sessionId, paid, got, Object.fromEntries(q.entries()));
}

async function finish(sessionId: string, paid: boolean, got: number, raw: unknown) {
  if (!sessionId) return { ok: false, error: "no_session" };
  const s = await one(`/rest/v1/sessions?select=id,amount,status&id=eq.${sessionId}&limit=1`);
  if (!s) return { ok: false, error: "unknown_session" };
  if (paid && Math.abs(Number(s.amount) - got) > 0.02) {
    await patchSession(sessionId, { status: "failed", callback: raw as any });
    return { ok: false, error: "amount_mismatch" };
  }
  if (paid) {
    const r = await rpc("fulfil", { p_id: sessionId, p_callback: raw });
    return { ok: true, fulfilled: r.ok };
  }
  await patchSession(sessionId, { status: "failed", callback: raw as any });
  return { ok: true, fulfilled: false };
}

async function hmacHex(key: string, msg: string, algo: "SHA-256" | "SHA-512") {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw", enc.encode(key), { name: "HMAC", hash: algo }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(msg));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ main */
serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "";
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "not_configured" }, 500);

  try {
    /* ---------------------------------------------------------- create */
    if (action === "create") {
      if (req.method !== "POST") return json({ error: "post_only" }, 405);
      const b = await req.json().catch(() => null);
      if (!b) return json({ error: "bad_json" }, 400);
      const kind = String(b.kind || "");
      const tenant = String(b.tenant || "");
      const purpose = String(b.purpose || "");
      if (!["teacher", "restaurant", "platform"].includes(kind)) return json({ error: "bad_kind" }, 400);
      if (!/^[0-9a-f-]{36}$/i.test(tenant)) return json({ error: "bad_tenant" }, 400);
      if (!["lesson", "package", "order", "plan"].includes(purpose)) return json({ error: "bad_purpose" }, 400);

      const acc = await accountOf(kind, tenant);
      if (!acc || !acc.enabled) return json({ error: "gateway_off" }, 400);
      if (!["kashier", "paymob", "sandbox"].includes(acc.provider)) {
        return json({ error: "provider_not_ready", provider: acc.provider }, 400);
      }

      // price comes from the thing being bought, never from the caller
      const check = purpose === "order" ? await orderTotal(tenant, b.ref || {})
        : purpose === "plan" ? await planPrice(b.ref || {})
        : await teacherPrice(tenant, b.ref || {}, purpose);
      if ((check as any).error) return json({ error: (check as any).error }, 400);
      const amount = Number((check as any).price);

      const ins = await svc("/rest/v1/sessions", {
        method: "POST",
        body: JSON.stringify({
          account_id: acc.id, tenant_kind: kind, tenant_id: tenant,
          provider: acc.provider, mode: acc.mode, amount, currency: "EGP",
          purpose, ref: b.ref || {}, customer: b.customer || {},
          description: String(b.description || "").slice(0, 160),
          return_to: String(b.return_to || "").slice(0, 500),
          status: "created",
        }),
        headers: { Prefer: "return=representation" },
      });
      if (!ins.ok) return json({ error: "session_failed", detail: await ins.text() }, 500);
      const session = (await ins.json())[0];
      if (!session) return json({ error: "session_failed" }, 500);

      const desc = String(b.description || "Sahlahaly payment");
      let built: any;
      if (acc.provider === "sandbox") {
        built = { url: `${SITE}/pay/test.html?s=${session.id}${projQS()}`, provider_ref: "sandbox" };
      } else if (acc.provider === "kashier") {
        built = await kashierSession(acc, session.id, amount, desc, b.customer || {});
      } else {
        built = await paymobSession(acc, session.id, amount, desc, b.customer || {});
      }
      if (built.error) {
        await patchSession(session.id, { status: "failed" });
        return json({ error: built.error, detail: built.detail || "" }, 400);
      }
      await patchSession(session.id, {
        status: "pending", checkout_url: built.url, provider_ref: built.provider_ref || null,
      });
      return json({ ok: true, id: session.id, url: built.url, amount, provider: acc.provider, mode: acc.mode });
    }

    /* -------------------------------------------------------- callback */
    if (action === "callback") {
      const provider = url.searchParams.get("provider") || "";
      // the session id rides in the callback; read the account from it first
      let sessionId = url.searchParams.get("merchantOrderId") || "";
      let payload: any = null;
      if (provider === "paymob") {
        payload = await req.clone().json().catch(() => null);
        sessionId = String(payload?.obj?.order?.merchant_order_id || "");
      }
      if (!sessionId) return new Response("no session", { status: 400 });
      const s = await one(`/rest/v1/sessions?select=id,account_id&id=eq.${sessionId}&limit=1`);
      if (!s) return new Response("unknown session", { status: 404 });
      const acc = await accountOf2(s.account_id);
      if (!acc) return new Response("no account", { status: 404 });

      let res: any;
      if (provider === "paymob") res = await paymobCallbackWith(acc, payload, url);
      else res = await kashierCallback(acc, url);
      if (!res.ok) return new Response(String(res.error || "failed"), { status: 400 });
      return new Response("ok", { status: 200, headers: CORS });
    }

    /* -------------------------------------------------------- simulate */
    if (action === "simulate") {
      if (req.method !== "POST") return json({ error: "post_only" }, 405);
      const b = await req.json().catch(() => null);
      const id = String(b?.s || "");
      const outcome = String(b?.result || "paid");
      const s = await one(`/rest/v1/sessions?select=id,provider,status,amount&id=eq.${id}&limit=1`);
      if (!s) return json({ error: "unknown_session" }, 404);
      if (s.provider !== "sandbox") return json({ error: "not_sandbox" }, 400);
      if (s.status === "paid") return json({ ok: true, status: "paid" });
      if (outcome === "paid") {
        const r = await rpc("fulfil", { p_id: id, p_callback: { sandbox: true } });
        return json({ ok: r.ok, status: "paid" });
      }
      await patchSession(id, { status: "failed" });
      return json({ ok: true, status: "failed" });
    }

    /* ---------------------------------------------------------- status */
    if (action === "status") {
      const id = url.searchParams.get("s") || "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "bad_id" }, 400);
      const r = await rpc("session_status", { p_id: id });
      if (!r.ok) return json({ error: "lookup_failed" }, 500);
      return json(r.body || {});
    }

    /* ---------------------------------------------------------- verify */
    if (action === "verify") {
      if (req.method !== "POST") return json({ error: "post_only" }, 405);
      const auth = req.headers.get("Authorization") || "";
      if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
      const me = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { Authorization: auth, apikey: SERVICE_KEY },
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!me?.id) return json({ error: "unauthorized" }, 401);

      const b = await req.json().catch(() => null);
      const kind = String(b?.kind || "");
      const tenant = String(b?.tenant || "");
      const owns = await fetch(`${SUPABASE_URL}/rest/v1/rpc/owns_tenant`, {
        method: "POST",
        headers: {
          Authorization: auth, apikey: SERVICE_KEY, "Content-Type": "application/json",
          "Content-Profile": "pay", "Accept-Profile": "pay",
        },
        body: JSON.stringify({ p_kind: kind, p_tenant: tenant }),
      }).then((r) => (r.ok ? r.json() : false)).catch(() => false);
      if (!owns) return json({ error: "forbidden" }, 403);

      const acc = await accountOf(kind, tenant);
      if (!acc) return json({ error: "not_configured" }, 400);

      if (acc.provider === "paymob") {
        const t = await fetch("https://accept.paymob.com/api/auth/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ api_key: acc.secrets.api_key || "" }),
        });
        if (!t.ok) return json({ ok: false, error: "paymob_key_rejected" }, 200);
        await svc(`/rest/v1/accounts?id=eq.${acc.id}`, {
          method: "PATCH", body: JSON.stringify({ verified_at: new Date().toISOString() }),
        });
        return json({ ok: true, checked: "paymob_auth" });
      }

      if (acc.provider === "sandbox") {
        return json({ ok: true, checked: "sandbox", note: "وضع التجربة شغال من غير أي حساب." });
      }

      if (acc.mode === "live") {
        if (!/^MID-/.test(String(acc.merchant_id || ""))) {
          return json({ ok: false, error: "merchant_id_format" }, 200);
        }
        return json({ ok: true, checked: "format_only", note: "مفتاح لايف: أول دفعة حقيقية هي اللي بتأكد الاتصال." });
      }

      // test mode: make a real 1 EGP test session; paying it proves the loop
      const probe = await kashierSession(
        acc, `probe-${crypto.randomUUID()}`, 1, "اختبار اتصال — سهلهالي", {},
      );
      if (probe.error) return json({ ok: false, error: probe.error, detail: probe.detail || "" }, 200);
      return json({
        ok: true, checked: "kashier_test_session", checkout_url: probe.url,
        note: "ادفع 1 ج.م بكارت التجربة 5123 4500 0000 0008 (06/25 · CVV 100) وهتلاقي الدفعة وصلت.",
      });
    }

    return json({ error: "unknown_action" }, 404);
  } catch (e) {
    return json({ error: "exception", detail: String((e as Error)?.message || e) }, 500);
  }
});

/* the callback path knows the account id, not the tenant */
async function accountOf2(accountId: string) {
  const rows = await (await svc(
    `/rest/v1/accounts?id=eq.${accountId}&select=*,secrets(*)`,
  )).json().catch(() => []);
  const a = Array.isArray(rows) ? rows[0] : null;
  if (!a) return null;
  const s = Array.isArray(a.secrets) ? a.secrets[0] : a.secrets;
  return { ...a, secrets: s || {} };
}

/* paymob needs the parsed body, which was consumed above */
async function paymobCallbackWith(acc: any, payload: any, url: URL) {
  const obj = payload?.obj || {};
  const fields = [
    "amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction",
    "id", "integration_id", "is_3d_secure", "is_auth", "is_capture", "is_refunded",
    "is_standalone_payment", "is_voided", "order.id", "owner", "pending",
    "source_data.pan", "source_data.sub_type", "source_data.type", "success",
  ];
  const val = (path: string) => {
    if (path === "order.id") return obj?.order?.id ?? "";
    if (path.startsWith("source_data.")) return obj?.source_data?.[path.split(".")[1]] ?? "";
    if (path === "owner") return obj?.owner ?? "";
    return obj?.[path] ?? "";
  };
  const body = fields.map((k) => String(val(k))).join("");
  const sig = await hmacHex(String(acc.secrets.hmac_secret || ""), body, "SHA-512");
  const sent = String(url.searchParams.get("hmac") || "").toLowerCase();
  if (!sent || sig !== sent) return { ok: false, error: "bad_signature" };

  const sessionId = String(obj?.order?.merchant_order_id || "");
  const paid = obj?.success === true && obj?.pending === false && obj?.is_voided !== true;
  const got = Number(obj?.amount_cents || 0) / 100;
  return finish(sessionId, paid, got, payload);
}
