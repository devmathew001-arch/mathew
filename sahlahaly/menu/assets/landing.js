/* Sahlahaly Menu — landing page + auth */
import * as L from './lib.js?v=26';

const { ic, t, esc } = L;
let lang = L.store.get('lang', 'ar');
const tr = (ar, en) => (lang === 'ar' ? ar : en);

const FEATURES = [
  ['f_menu', 'book'], ['f_qr', 'qr'], ['f_loyalty', 'card'],
  ['f_orders', 'bag'], ['f_analytics', 'chart'], ['f_site', 'globe']
];
const PLANS = [
  { code: 'starter', ar: 'ستارتر', en: 'Starter', price: 0, feats: ['منيو كامل بصور', 'QR للمنيو والترابيزات', 'طلبات صالة وتيك أواي', 'لوحة تحكم كاملة'] },
  { code: 'pro', ar: 'برو', en: 'Pro', price: 349, feats: ['كل اللي في ستارتر', 'كارت ولاء بالنقاط والأختام', 'مكافآت ومستويات', 'تحليلات كاملة', 'موقع مطعم خاص'], hot: true },
  { code: 'growth', ar: 'جروث', en: 'Growth', price: 699, feats: ['كل اللي في برو', 'عروض وكوبونات', 'CRM كامل', 'سجل نشاط وفريق وصلاحيات', 'دعم أولوية'] }
];

function paint() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.getElementById('langBtn').textContent = lang === 'ar' ? 'EN' : 'ع';
  document.getElementById('loginBtn').textContent = tr('تسجيل الدخول', 'Sign in');
  document.getElementById('ctaSignup').textContent = tr('ابدأ دلوقتي', 'Get started');
  document.getElementById('heroTitle').innerHTML = lang === 'ar'
    ? 'منيو مطعمك يبقى تجربة،<br><span class="grad">مش صورة PDF</span>'
    : 'Your menu should feel<br><span class="grad">like an experience</span>';
  document.getElementById('heroSub').textContent = tr(
    'منيو رقمي بصور، طلب أونلاين بكود QR على الترابيزة، كارت ولاء بالنقاط والأختام، وتحليلات من داتا حقيقية — كل ده من لوحة واحدة.',
    'A photo-led digital menu, table QR ordering, a points and stamps loyalty card, and analytics from real records — all from one dashboard.');
  document.getElementById('whyTitle').textContent = tr('ليه سهلهالي منيو', 'Why Sahlahaly Menu');
  document.getElementById('priceTitle').textContent = tr('الباقات', 'Pricing');
  document.getElementById('featGrid').innerHTML = FEATURES.map(([k, i]) => `
    <article class="card feature">
      <span class="ico">${ic(i)}</span>
      <b>${tr(...pickPair(k))}</b>
      <p class="small muted" style="margin:0">${tr(...pickPair(k + '_d'))}</p>
    </article>`).join('');
  document.getElementById('priceGrid').innerHTML = PLANS.map(p => `
    <article class="card price" ${p.hot ? 'style="border-color:var(--accent-line);box-shadow:0 30px 70px -40px var(--accent)"' : ''}>
      <div class="spread"><b>${lang === 'ar' ? p.ar : p.en}</b>${p.hot ? `<span class="badge accent">${tr('الأكثر اختياراً', 'Most popular')}</span>` : ''}</div>
      <div class="amt">${p.price === 0 ? tr('مجاناً', 'Free') : p.price}<span class="small muted">${p.price ? tr(' ج.م/شهر', '/mo') : ''}</span></div>
      <ul>${p.feats.map(f => `<li>${ic('check')}<span>${esc(f)}</span></li>`).join('')}</ul>
      <button class="btn ${p.hot ? 'primary' : ''}" data-plan="${p.code}">${tr('اشترك دلوقتي', 'Start now')}</button>
    </article>`).join('');
  document.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => openAuth('signup'));
  const mini = L.areaChart([8, 14, 11, 19, 24, 22, 31, 28, 36, 41, 38, 47].map((v, i) => ({ label: '', value: v })), { height: 110 });
  document.getElementById('miniChart').innerHTML = mini;
}

function pickPair(k) {
  const ar = {
    f_menu: ['منيو يتبني في دقايق', 'أقسام وأطباق وأحجام وإضافات، صور متعددة، عربي وإنجليزي.'],
    f_qr: ['QR لكل ترابيزة', 'كود يفتح المنيو ويربط الطلب بالترابيزة، جاهز للطباعة.'],
    f_loyalty: ['كارت ولاء رقمي', 'نقاط أو أختام أو الاتنين، والعميل يشوف كرته من موبايله.'],
    f_orders: ['أوردرات لحظية', 'صالة وتيك أواي ودليفري توصل للوحة أول ما تتحط.'],
    f_analytics: ['تحليلات حقيقية', 'إيراد وأفضل الأطباق ومصادر الزيارات من الداتابيز.'],
    f_site: ['موقع لكل مطعم', 'لينك خاص بغلاف ولوجو ومواعيد وخريطة وتقييمات.']
  }[k] || ['', ''];
  const en = {
    f_menu: ['Menu in minutes', 'Categories, dishes, sizes and extras, photos, Arabic and English.'],
    f_qr: ['QR per table', 'A code that opens the menu and ties the order to the table.'],
    f_loyalty: ['Digital loyalty card', 'Points, stamps or both, on the customer’s phone.'],
    f_orders: ['Live orders', 'Dine-in, takeaway and delivery land instantly.'],
    f_analytics: ['Real analytics', 'Revenue, best sellers and traffic, straight from the database.'],
    f_site: ['A site per restaurant', 'Your own link with cover, logo, hours, map and reviews.']
  }[k] || ['', ''];
  return [ar[0] + '|' + en[0], ar[1] + '|' + en[1]];
}

function openAuth(mode) {
  const scrim = document.getElementById('authScrim');
  scrim.classList.remove('hide');
  const body = document.getElementById('authBody');
  document.getElementById('authTitle').textContent = mode === 'signup' ? tr('أنشئ حساب مطعم', 'Create your restaurant') : tr('تسجيل الدخول', 'Sign in');
  body.innerHTML = mode === 'signup' ? `
    <div class="f2">
      <div class="field"><label>${tr('اسمك', 'Your name')}</label><input id="a_name"></div>
      <div class="field"><label>${tr('اسم المطعم', 'Restaurant name')}</label><input id="a_rest"></div>
      <div class="field"><label>${tr('الإيميل', 'Email')}</label><input id="a_email" type="email"></div>
      <div class="field"><label>${tr('الباسورد', 'Password')}</label><input id="a_pass" type="password" placeholder="6+"></div>
      <div class="field" style="grid-column:1/-1"><label>${tr('رابط منيو مطعمك', 'Your menu link')}</label>
        <div class="row" style="gap:6px">
          <span class="badge mono tiny" dir="ltr">sahlahaly.com/menu/</span>
          <input class="input grow" id="a_slug" dir="ltr" placeholder="alsham" maxlength="42" spellcheck="false">
        </div>
        <span class="cell-sub">${tr('سيبه فاضي ونجيبه من اسم المطعم، وتقدر تغيّره بعدين.', 'Leave it empty and we build it from the name; you can change it later.')}</span>
      </div>
    </div>
    <button class="btn primary block" id="a_go">${tr('إنشاء الحساب', 'Create account')}</button>
    <p class="small muted" style="text-align:center">${tr('عندك حساب؟', 'Already have one?')} <a href="#" id="a_switch" style="color:var(--accent)">${tr('سجّل دخول', 'Sign in')}</a></p>`
    : `
    <div class="stack" style="gap:14px">
      <div class="field"><label>${tr('الإيميل', 'Email')}</label><input id="a_email" type="email"></div>
      <div class="field"><label>${tr('الباسورد', 'Password')}</label><input id="a_pass" type="password"></div>
    </div>
    <button class="btn primary block" id="a_go">${tr('دخول', 'Sign in')}</button>
    <p class="small muted" style="text-align:center">${tr('معندكش حساب؟', 'No account?')} <a href="#" id="a_switch" style="color:var(--accent)">${tr('ابدأ مجاناً', 'Start free')}</a></p>`;
  document.getElementById('a_switch').onclick = e => { e.preventDefault(); openAuth(mode === 'signup' ? 'signin' : 'signup'); };
  document.getElementById('a_go').onclick = async () => {
    const btn = document.getElementById('a_go');
    btn.disabled = true;
    try {
      if (mode === 'signup') {
        await L.signUp({
          name: document.getElementById('a_name').value,
          restaurant: document.getElementById('a_rest').value,
          email: document.getElementById('a_email').value,
          password: document.getElementById('a_pass').value,
          slug: (document.getElementById('a_slug').value || '').trim().toLowerCase()
        });
        location.href = './app.html#/publishing?first=1';
        return;
      } else {
        await L.signIn(document.getElementById('a_email').value, document.getElementById('a_pass').value);
      }
      location.href = './app.html';
    } catch (e) {
      const map = {
        wrong_credentials: tr('الإيميل أو الباسورد غلط', 'Wrong email or password'),
        email_taken: tr('الإيميل مستخدم بالفعل', 'Email already registered'),
        weak_password: tr('الباسورد قصير (٦ حروف على الأقل)', 'Password too short (6+)'),
        missing_name: tr('اكتب اسم المطعم', 'Enter the restaurant name'),
        invalid_email: tr('الإيميل غير صحيح', 'Invalid email')
      };
      L.toast(map[e.message] || e.message || t('error'), 'bad');
      btn.disabled = false;
    }
  };
}

document.getElementById('langBtn').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; L.store.set('lang', lang); paint(); };
document.getElementById('loginBtn').onclick = () => openAuth('signin');
document.getElementById('ctaSignup').onclick = () => openAuth('signup');
document.getElementById('authClose').onclick = () => document.getElementById('authScrim').classList.add('hide');
document.getElementById('authScrim').onclick = e => { if (e.target.id === 'authScrim') e.currentTarget.classList.add('hide'); };

L.initChrome();
paint();
if (L.getSession()) { document.getElementById('loginBtn').textContent = tr('لوحة المطعم', 'Dashboard'); document.getElementById('loginBtn').onclick = () => location.href = './app.html'; }
