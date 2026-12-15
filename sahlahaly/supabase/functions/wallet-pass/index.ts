// Sahlahaly — issue a Google Wallet loyalty pass for a menu card.
// POST { token } -> { ok, saveUrl }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const ISSUER = "3388000000023251323";
const CLASS_ID = `${ISSUER}.sahlahaly_loyalty`;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const enc = new TextEncoder();
const b64u = (v: Uint8Array | string) => {
  const bytes = typeof v === "string" ? enc.encode(v) : v;
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function importKey(pem: string): Promise<CryptoKey> {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

async function signJwt(claims: Record<string, unknown>, key: CryptoKey, kid: string) {
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(claims));
  const data = `${head}.${body}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, key, enc.encode(data)));
  return `${data}.${b64u(sig)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  let token = "";
  try {
    token = String((await req.json())?.token ?? "").trim();
  } catch { /* fallthrough */ }
  if (!/^[a-f0-9]{16,64}$/i.test(token)) return json({ ok: false, error: "bad_token" }, 400);

  const raw = Deno.env.get("WALLET_SA_KEY");
  if (!raw) return json({ ok: false, error: "no_key" }, 500);
  const sa = JSON.parse(raw);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    db: { schema: "menu" },
  });

  const { data: card } = await db
    .from("loyalty_cards")
    .select("token, card_no, status, customer_id, restaurant_id")
    .eq("token", token)
    .maybeSingle();
  if (!card) return json({ ok: false, error: "card_not_found" }, 404);
  if (card.status !== "active") return json({ ok: false, error: "card_frozen" }, 409);

  const [{ data: cust }, { data: rest }, { data: cfg }] = await Promise.all([
    db.from("customers").select("name, phone, points, stamps").eq("id", card.customer_id).maybeSingle(),
    db.from("restaurants").select("name_ar, name_en, slug, is_active").eq("id", card.restaurant_id).maybeSingle(),
    db.from("loyalty_settings").select("stamp_goal").eq("restaurant_id", card.restaurant_id).maybeSingle(),
  ]);
  if (!cust || !rest) return json({ ok: false, error: "card_incomplete" }, 404);

  const key = await importKey(sa.private_key);
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(
    {
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    },
    key,
    sa.private_key_id,
  );
  const tokRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const access = (await tokRes.json()).access_token;
  if (!access) return json({ ok: false, error: "wallet_auth" }, 502);

  const obj = {
    id: `${ISSUER}.${card.token}`,
    classId: CLASS_ID,
    state: "ACTIVE",
    accountName: cust.name,
    accountId: cust.phone,
    barcode: { type: "QR_CODE", value: card.token, alternateText: card.card_no },
    loyaltyPoints: { balance: { string: String(cust.points ?? 0) }, label: "نقاط" },
    textModulesData: [
      { id: "stamps", header: "الأختام", body: `${cust.stamps ?? 0} من ${cfg?.stamp_goal ?? 10}` },
      { id: "restaurant", header: "المطعم", body: rest.name_ar || rest.name_en || "" },
    ],
    hexBackgroundColor: "#04050A",
  };

  const api = "https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject";
  const headers = { Authorization: `Bearer ${access}`, "Content-Type": "application/json" };
  let res = await fetch(api, { method: "POST", headers, body: JSON.stringify(obj) });
  if (res.status === 409) {
    res = await fetch(`${api}/${obj.id}`, { method: "PUT", headers, body: JSON.stringify(obj) });
  }
  if (!res.ok && res.status !== 409) {
    const detail = await res.text();
    return json({ ok: false, error: "wallet_object", status: res.status, detail: detail.slice(0, 400) }, 502);
  }

  const saveJwt = await signJwt(
    { iss: sa.client_email, aud: "google", typ: "savetowallet", iat: now, payload: { loyaltyObjects: [obj] } },
    key,
    sa.private_key_id,
  );

  return json({ ok: true, objectId: obj.id, saveUrl: `https://pay.google.com/gp/v/save/${saveJwt}` });
});
