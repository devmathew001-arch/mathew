// STATUS: this is a reference implementation, NOT what is deployed.
// The live issuer is already deployed in project jnyyjbezwmmliosktxsa as `wallet-pass`
// (secret WALLET_SA_KEY), and its contract is:
//   POST /functions/v1/wallet-pass  body {"token": "<card token>"}
//   headers: apikey + Authorization: Bearer <publishable key>
//   -> {"ok": true, "objectId": "3388000000023251323.<token>", "saveUrl": "https://pay.google.com/gp/v/save/<jwt>"}
// The client (assets/lib.js walletSaveLink) calls that contract. If this file is ever
// deployed, align the secret name (GOOGLE_WALLET_SA -> WALLET_SA_KEY) and the method first.
//
// Supabase Edge Function: wallet-pass
// Issues (creates or updates) a Google Wallet generic pass for a loyalty card token
// and returns a signed "Save to Google Wallet" link.
//
// Deploy: Supabase dashboard -> Edge Functions -> Deploy new function -> name: wallet-pass
// Secrets: GOOGLE_WALLET_SA (the service account JSON, one line), plus the built-in
//          SUPABASE_URL and SUPABASE_ANON_KEY.
// Class:   3388000000023251323.sahlahaly_loyalty (already created and proven)

import { create } from 'https://deno.land/x/djwt@v3.0.1/mod.ts';

const SA = JSON.parse(Deno.env.get('GOOGLE_WALLET_SA') ?? '{}');
const CLASS_ID = '3388000000023251323.sahlahaly_loyalty';
const ISSUER_ID = '3388000000023251323';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const ORIGIN = 'https://sahlahaly.com';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

async function signingKey(): Promise<CryptoKey> {
  const pem = String(SA.private_key ?? '').replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const assertion = await create(
    { alg: 'RS256', typ: 'JWT' },
    {
      iss: SA.client_email,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    },
    await signingKey(),
  );
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('token exchange failed: ' + JSON.stringify(j));
  return j.access_token;
}

async function card(token: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/card_by_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify({ p_token: token }),
  });
  const j = await res.json();
  if (!j || j.ok !== true) throw new Error('card not found');
  return j;
}

function passObject(token: string, d: any) {
  const rest = d.restaurant ?? {};
  const c = d.customer ?? {};
  const s = d.loyalty ?? {};
  const goal = s.stamp_goal || 8;
  return {
    id: `${ISSUER_ID}.${token}`,
    classId: CLASS_ID,
    genericType: 'GENERIC_TYPE_LOYALTY',
    state: 'ACTIVE',
    cardTitle: { defaultValue: { language: 'ar', value: rest.name_ar || 'كارت الولاء' } },
    header: { defaultValue: { language: 'ar', value: c.name || '' } },
    subheader: { defaultValue: { language: 'ar', value: `${c.points ?? 0} نقطة · ${c.stamps ?? 0}/${goal} أختام` } },
    barcode: { type: 'QR_CODE', value: token, alternateText: d.card?.card_no || token },
    hexBackgroundColor: rest.primary_color || '#7c5cff',
    logo: { sourceUri: { uri: `${ORIGIN}/assets/logo-wallet.png` } },
    textModulesData: [
      { id: 'points', header: 'النقاط', body: String(c.points ?? 0) },
      { id: 'stamps', header: 'الأختام', body: `${c.stamps ?? 0}/${goal}` },
      { id: 'cardno', header: 'رقم الكارت', body: d.card?.card_no || '' },
    ],
    linksModuleData: {
      uris: [{ uri: `${ORIGIN}/menu/card.html#/c/${token}`, description: 'كارتـي' }],
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const token = new URL(req.url).searchParams.get('token') ?? '';
    if (!token) return new Response(JSON.stringify({ error: 'token required' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });

    const d = await card(token);
    const obj = passObject(token, d);
    const at = await accessToken();

    // create the object; if it already exists, patch it so points/stamps stay current
    const createRes = await fetch('https://walletobjects.googleapis.com/walletobjects/v1/genericObject', {
      method: 'POST',
      headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(obj),
    });
    if (createRes.status === 409) {
      await fetch(`https://walletobjects.googleapis.com/walletobjects/v1/genericObject/${obj.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(obj),
      });
    } else if (!createRes.ok) {
      const t = await createRes.text();
      return new Response(JSON.stringify({ error: 'object create failed', detail: t }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    const saveJwt = await create(
      { alg: 'RS256', typ: 'JWT' },
      {
        iss: SA.client_email,
        aud: 'google',
        typ: 'savetowallet',
        iat: Math.floor(Date.now() / 1000),
        origins: [ORIGIN],
        payload: { genericObjects: [obj] },
      },
      await signingKey(),
    );

    return new Response(JSON.stringify({ saveUrl: `https://pay.google.com/gp/v/save/${saveJwt}` }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
});
