/* Sahlahaly Menu — staff loyalty scanner (needs a signed-in staff session) */
import * as L from './lib.js?v=5';

const { ic, esc, money, num, t } = L;
const app = document.getElementById('app');
let rid = null, cur = 'EGP';

async function boot() {
  L.initChrome();
  if (!L.getSession()) {
    app.innerHTML = `<div class="card card-pad" style="text-align:center">
      <div class="empty">${ic('shield')}<b>${t('signin')}</b>
        <p>سجّل دخول بحساب الموظف الأول عشان تسجل نقاط.</p>
        <a class="btn primary" href="./index.html">${t('signin')}</a></div></div>`;
    return;
  }
  const r = await L.api.rpc('my_restaurants');
  if (!r.ok || !r.body?.length) {
    app.innerHTML = `<div class="card card-pad"><div class="empty">${ic('alert')}<b>مفيش مطعم على الحساب ده</b></div></div>`;
    return;
  }
  rid = r.body[0].restaurant_id;
  const rest = await L.api.one('restaurants', { id: `eq.${rid}`, select: 'name_ar,currency,logo_url,primary_color,accent_color' });
  cur = rest.currency || 'EGP';
  document.documentElement.style.setProperty('--accent', rest.primary_color || '#8b5cf6');
  document.documentElement.style.setProperty('--accent-2', rest.accent_color || '#22d3ee');
  app.innerHTML = `
    <div class="spread" style="margin-bottom:18px">
      <div class="row" style="gap:10px">
        ${rest.logo_url ? `<img src="${esc(rest.logo_url)}" style="width:38px;height:38px;border-radius:12px;object-fit:cover">` : ''}
        <div><b>${esc(rest.name_ar)}</b><div class="cell-sub">${t('scan_title')}</div></div>
      </div>
      <a class="btn sm ghost" href="./app.html">${ic('grid')} ${t('overview')}</a>
    </div>
    <div class="card card-pad">
      <div class="search">${ic('scan')}<input id="q" placeholder="${t('scan_hint')}…" autofocus></div>
      <div class="row" style="gap:8px;margin-top:12px">
        <button class="btn primary" id="find">${ic('search')} ${t('search')}</button>
        <button class="btn" id="cam">${ic('scan')} كاميرا</button>
      </div>
      <div id="result" class="mt"></div>
    </div>`;
  const q = document.getElementById('q');
  const doFind = () => find(q.value.trim());
  document.getElementById('find').onclick = doFind;
  q.onkeydown = e => { if (e.key === 'Enter') doFind(); };
  document.getElementById('cam').onclick = startCamera;
}

async function find(query) {
  const box = document.getElementById('result');
  if (!query) return;
  box.innerHTML = `<div class="skel" style="height:60px"></div>`;
  const r = await L.api.rpc('staff_customer', { p_restaurant: rid, p_query: query });
  if (!r.ok || r.body?.ok === false) {
    box.innerHTML = `<div class="card flat card-pad"><div class="empty">${ic('alert')}
      <b>${r.body?.error === 'not_found' ? 'مفيش عميل بالكود ده' : t('error')}</b>
      <p>${esc(r.body?.error || '')}</p>
      <a class="btn sm" href="./site.html#/r/x" style="display:none"></a></div></div>`;
    return;
  }
  const c = r.body.customer, card = r.body.card;
  box.innerHTML = `
    <div class="card flat card-pad stack" style="gap:12px">
      <div class="spread">
        <div><b>${esc(c.name)}</b><div class="cell-sub mono">${esc(c.phone)} · ${esc(c.membership_no)}</div></div>
        <span class="badge accent">${num(c.points)} ${t('points')} · ${num(c.stamps)} ${t('stamps')}</span>
      </div>
      <div class="f2">
        <div class="field"><label>${t('amount')} (${cur})</label><input id="amt" type="number" placeholder="250" autofocus></div>
        <div class="field"><label>${t('record_purchase')}</label>
          <button class="btn primary" id="rec">${ic('plus')} ${t('record_purchase')}</button></div>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn sm" data-redeem>${ic('gift')} ${t('redeem')}</button>
        <button class="btn sm" data-verify>${ic('check')} ${t('verify_code')}</button>
      </div>
      <div class="t-wrap" style="max-height:200px"><table><tbody>
        ${(r.body.points_history || []).map(h => `<tr><td class="mono">${h.delta > 0 ? '+' : ''}${h.delta}</td>
          <td class="small">${esc(h.reason || h.kind)}</td><td class="cell-sub">${L.ago(h.created_at)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
  document.getElementById('rec').onclick = async () => {
    const amt = Number(document.getElementById('amt').value);
    if (!amt) return L.toast(t('amount'), 'bad');
    const key = 'scan-' + card.token + '-' + Math.round(amt * 100) + '-' + Math.floor(Date.now() / 1000);
    const res = await L.api.rpc('record_purchase', { p_token: card.token, p_amount: amt, p_idempotency: key });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    L.toast(`+${res.body.points_earned} ${t('points')} · +${res.body.stamps_earned} ${t('stamps')}`);
    find(query);
  };
  box.querySelector('[data-redeem]').onclick = () => openRedeem(card.token, query);
  box.querySelector('[data-verify]').onclick = () => openVerify(query);
}

async function openRedeem(token, query) {
  const r = await L.api.rpc('card_by_token', { p_token: token });
  const rewards = (r.body?.rewards || []);
  const m = L.modal({
    title: t('redeem'),
    body: `<div class="stack" style="gap:10px">${rewards.map(w => `
      <div class="spread card flat card-pad">
        <div><b class="small">${esc(w.name_ar)}</b><div class="cell-sub">${num(w.points_cost)} ${t('points')}</div></div>
        <button class="btn sm primary" data-r="${w.id}">${t('redeem')}</button></div>`).join('') || `<p class="muted">مفيش مكافآت</p>`}</div>`,
    footer: `<button class="btn" data-x2>${t('close')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const key = 'rd-' + token + '-' + b.dataset.r + '-' + Math.floor(Date.now() / 1000);
    const res = await L.api.rpc('redeem_reward', { p_token: token, p_reward: b.dataset.r, p_idempotency: key });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    m.close();
    L.modal({ title: t('redeem'), body: `<div class="empty">${ic('check')}<b>${esc(res.body.code)}</b>
      <p>${esc(res.body.reward || '')}</p></div>`, footer: `<button class="btn primary" data-ok>${t('ok')}</button>` })
      .el.querySelector('[data-ok]').onclick = () => { document.querySelector('.scrim')?.remove(); find(query); };
  });
}

function openVerify(query) {
  const m = L.modal({
    title: t('verify_code'),
    body: `<div class="field"><label>${t('code')}</label><input id="code" placeholder="A1B2C3D4" style="text-transform:uppercase"></div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-ok>${t('verify_code')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = async () => {
    const code = m.el.querySelector('#code').value.trim();
    const res = await L.api.rpc('verify_redemption', { p_code: code });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    L.toast(`${res.body.customer} ✓`);
    m.close(); find(query);
  };
}

async function startCamera() {
  const box = document.getElementById('result');
  box.innerHTML = `<div class="card flat card-pad"><video id="v" style="width:100%;border-radius:12px" playsinline></video>
    <p class="small muted" style="margin-top:8px">وجّه الكاميرا على كود العميل</p></div>`;
  const v = document.getElementById('v');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    v.srcObject = stream; v.play();
    if (!('BarcodeDetector' in window)) {
      box.insertAdjacentHTML('beforeend', `<p class="small muted">المتصفح ده مش بيدعم قراءة QR — استخدم البحث بالرقم.</p>`);
      return;
    }
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    const tick = async () => {
      try {
        const codes = await det.detect(v);
        if (codes.length) {
          stream.getTracks().forEach(t2 => t2.stop());
          const val = codes[0].rawValue || '';
          const m = val.match(/[?&]t=([^&]+)/) || val.match(/#\/c\/([^?&]+)/);
          document.getElementById('q').value = m ? m[1] : val;
          find(document.getElementById('q').value);
          return;
        }
      } catch {}
      requestAnimationFrame(tick);
    };
    tick();
  } catch { box.innerHTML = `<div class="empty">${ic('alert')}<b>الكاميرا مش متاحة</b></div>`; }
}

boot();
