/* Sahlahaly Menu — customer loyalty card */
import * as L from './lib.js?v=12';

const { ic, esc, money, num, t, L: pick } = L;
const app = document.getElementById('app');
let lang = 'ar';

const tr = (ar, en) => (lang === 'ar' ? ar : en);

function token() {
  const m = (location.hash || '').match(/^#\/c\/([^?]+)/);
  return m ? decodeURIComponent(m[1]) : new URLSearchParams(location.search).get('c');
}

async function boot() {
  L.initChrome();
  const tk = token();
  if (!tk) { app.innerHTML = `<div class="card card-pad"><h2>الكارت غير موجود</h2></div>`; return; }
  const r = await L.api.rpc('card_by_token', { p_token: tk });
  if (!r.ok || !r.body?.ok) { app.innerHTML = `<div class="card card-pad"><h2>${tr('الكارت غير موجود', 'Card not found')}</h2></div>`; return; }
  const d = r.body, c = d.customer, rest = d.restaurant, s = d.loyalty || {};
  lang = L.store.get('site_lang', 'ar');
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.style.setProperty('--accent', rest.primary_color || '#8b5cf6');
  document.documentElement.style.setProperty('--accent-2', rest.accent_color || '#22d3ee');
  const level = d.level || {};
  const goal = s.stamp_goal || 8;
  const stamps = c.stamps || 0;
  const nextLevel = (d.levels || []).find(l => l.min_points > c.points);
  const toNext = nextLevel ? nextLevel.min_points - c.points : 0;

  app.innerHTML = `
  <div class="spread" style="margin-bottom:18px">
    <div class="row" style="gap:10px">
      ${rest.logo_url ? `<img src="${esc(rest.logo_url)}" style="width:40px;height:40px;border-radius:12px;object-fit:cover">` : ''}
      <div><b>${esc(pick(rest, 'name'))}</b><div class="cell-sub">${tr('كارت الولاء', 'Loyalty card')}</div></div>
    </div>
    <button class="btn sm" id="langBtn">${lang === 'ar' ? 'EN' : 'ع'}</button>
  </div>

  <div class="lcard" style="background:linear-gradient(135deg,${esc(rest.primary_color || '#8b5cf6')},${esc(rest.accent_color || '#22d3ee')})">
    <div class="l-top">
      <div class="grow"><div class="tiny" style="opacity:.8">${esc(pick(rest, 'name'))}</div>
        <b style="font-size:18px">${esc(c.name)}</b></div>
      ${level.name_ar ? `<span class="badge" style="background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.3);color:#fff">${esc(pick(level, 'name'))}</span>` : ''}
    </div>
    <div class="spread" style="position:relative;z-index:2">
      <div><div class="tiny" style="opacity:.75">${tr('النقاط', 'Points')}</div><b class="num" style="font-size:30px">${num(c.points)}</b></div>
      <div style="text-align:end"><div class="tiny" style="opacity:.75">${tr('أختام', 'Stamps')}</div><b class="num" style="font-size:30px">${num(stamps)}/${goal}</b></div>
    </div>
    <div class="l-num">${esc(c.membership_no)}</div>
  </div>

  <div class="grid g2 mt">
    <div class="card card-pad">
      <div class="spread"><h3>${tr('الأختام', 'Stamps')}</h3><span class="badge accent">${esc((s.stamp_reward_ar || '').trim() || tr(`${goal} أختام = مكافأة`, `${goal} stamps = reward`))}</span></div>
      <div class="stamp-grid mt">
        ${Array.from({ length: goal }).map((_, i) => `<div class="stamp ${i < stamps ? 'on' : ''}">${ic('flame')}</div>`).join('')}
      </div>
      <p class="small muted" style="margin-top:12px">${tr(`فاضل ${Math.max(goal - stamps, 0)} أختام على المكافأة`, `${Math.max(goal - stamps, 0)} stamps to your reward`)}</p>
    </div>
    <div class="card card-pad">
      <h3>${tr('المستوى', 'Level')}</h3>
      <div class="mt stack" style="gap:10px">
        ${(d.levels || []).map(l => `<div class="spread" style="padding:8px 0;border-bottom:1px solid var(--line)">
          <span class="badge" style="border-color:${esc(l.color)};color:${esc(l.color)}">${esc(pick(l, 'name'))}</span>
          <span class="cell-sub">${num(l.min_points)}+ ${tr('نقطة', 'pts')}</span></div>`).join('')}
      </div>
      ${nextLevel ? `<p class="small muted" style="margin-top:10px">${tr(`فاضل ${toNext} نقطة لمستوى ${pick(nextLevel, 'name')}`, `${toNext} points to ${pick(nextLevel, 'name')}`)}</p>` : ''}
    </div>
  </div>

  <div class="card card-pad mt">
    <div class="spread"><h3>${tr('المكافآت', 'Rewards')}</h3><span class="badge">${num(c.points)} ${tr('نقطة', 'pts')}</span></div>
    <div class="grid g2 mt">
      ${(d.rewards || []).map(w => {
        const can = c.points >= w.points_cost;
        return `<div class="card flat card-pad stack" style="gap:6px">
          <div class="spread"><b class="small">${esc(pick(w, 'name'))}</b><span class="badge ${can ? 'ok' : ''}">${num(w.points_cost)} ${tr('نقطة', 'pts')}</span></div>
          <div class="cell-sub">${esc(pick(w, 'description') || '')}</div>
          <span class="badge ${can ? 'accent' : ''}">${can ? tr('متاحة — اعرضها على الكاشير', 'Available — show it to staff') : tr('ناقص نقاط', 'Not enough points')}</span>
        </div>`;
      }).join('') || `<p class="muted small">${tr('مفيش مكافآت لسه', 'No rewards yet')}</p>`}
    </div>
  </div>

  <div class="grid g2 mt">
    <div class="card card-pad" style="text-align:center">
      <h3>${tr('كارتك للكاشير', 'Your card for staff')}</h3>
      <p class="small muted" style="margin:6px 0 12px">${tr('خلي الموظف يمسح الكود ده عشان يحسب نقاطك.', 'Staff scan this code to add your points.')}</p>
      <div class="qr-box" id="qr"></div>
    </div>
    <div class="card card-pad">
      <h3>${tr('السجل', 'History')}</h3>
      <div class="t-wrap" style="max-height:300px"><table><tbody>
        ${(d.points_history || []).map(h => `<tr><td class="mono">${h.delta > 0 ? '+' : ''}${h.delta}</td>
          <td class="small">${esc(h.reason || h.kind)}</td><td class="cell-sub">${L.ago(h.created_at)}</td></tr>`).join('')
          || `<tr><td class="muted small">${tr('مفيش حركات لسه', 'No activity yet')}</td></tr>`}
      </tbody></table></div>
      ${(d.redemptions || []).length ? `<div class="divider" style="margin:12px 0"></div>
        <h4 class="small">${tr('المكافآت المستلمة', 'Redeemed')}</h4>
        ${d.redemptions.map(r2 => `<div class="spread small" style="padding:6px 0"><span class="mono">${esc(r2.code)}</span>
          <span class="badge ${r2.status === 'redeemed' ? 'ok' : 'warn'}">${esc(tr(r2.status === 'redeemed' ? 'مستخدمة' : 'بانتظار الاستخدام', r2.status === 'redeemed' ? 'Used' : 'Ready to use'))}</span></div>`).join('')}` : ''}
    </div>
  </div>

  <div class="site-foot"><a class="btn sm" href="./site.html#/r/${esc(rest.slug)}">${ic('book')} ${tr('المنيو', 'Menu')}</a>
    <span class="row" style="gap:6px">${ic('sparkle')} Sahlahaly</span></div>`;

  document.getElementById('langBtn').onclick = () => { L.store.set('site_lang', lang === 'ar' ? 'en' : 'ar'); location.reload(); };
  L.makeQR(document.getElementById('qr'), tk, 200);
}

boot();
