/* ==========================================================================
   sahlahaly · teacher-join.js
   --------------------------------------------------------------------------
   The teacher onboarding on the main site: the seventeen things Mathew listed,
   in his order, over six steps, then the subscription step.

   Nothing is invented here that the teacher system does not already own:
     · the account is a real Supabase auth user (email t.<phone>@example.com,
       exactly the shape teachers/app.js signs in with),
     · the teacher is a row in the same `teachers` table, with the full profile
       in its `data` column, so the dashboard and the public page read it,
     · the first stage comes from the education type, because the dashboard
       needs one before a lesson can be published,
     · the subscription is a request in the same table the owner console reads
       (rpc start_request), and the teacher's plan starts on the free first
       week, so the dashboard opens right away.
   ========================================================================== */
(function () {
  'use strict';

  var SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var SESS_KEY = 'sahlahaly.teachers.sess.v1';
  var PEND_KEY = 'sahlahaly.pending.v1';
  var GOOGLE_CLIENT_ID = '549502960824-gmcaqmqh65s0h1bp6p6bhm367jkvntc6.apps.googleusercontent.com';
  /* the same onboarding serves every service on the site; ?service= names it */
  var SERVICES = {
    teachers: { ar: 'موقع المدرس', en: 'teacher site', arTitle: 'موقعك كمدرس', enTitle: 'teacher site', arNum: 'المدرس', enNum: "The teacher's" },
    bookings: { ar: 'نظام الحجوزات', en: 'booking system', arTitle: 'نظام الحجوزات', enTitle: 'booking system', arNum: 'المطعم', enNum: "The restaurant's" },
    menu: { ar: 'منيو وطلبات', en: 'menu and orders', arTitle: 'منيو وطلبات', enTitle: 'menu and orders', arNum: 'المطعم', enNum: "The restaurant's" },
    invitations: { ar: 'الدعوات', en: 'invitations', arTitle: 'الدعوات', enTitle: 'invitations', arNum: 'المناسبة', enNum: "The event's" }
  };
  var SERVICE = (function () {
    try {
      var k = (new URLSearchParams(location.search).get('service') || 'teachers').toLowerCase();
      return SERVICES[k] ? k : 'teachers';
    } catch (e) { return 'teachers'; }
  })();

  function paintService() {
    var svc = SERVICES[SERVICE];
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set('tj-svc-kicker', svc.ar);
    set('tj-svc-kicker-en', svc.en);
    set('tj-svc-title', svc.arTitle);
    set('tj-svc-title-en', svc.enTitle);
    set('tj-svc-slug', svc.ar);
    set('tj-svc-number', svc.arNum || 'المشروع');
    set('tj-svc-step1', svc.arNum || 'المشروع');
    set('tj-svc-step1-en', svc.arNum === 'المدرس' ? 'teacher' : 'business');
    set('tj-svc-desc', svc.arNum || 'المشروع');
    set('tj-svc-name', svc.arNum || 'المشروع');
    set('tj-svc-name-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-logo', svc.arNum || 'المشروع');
    set('tj-svc-logo-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-step4', svc.arNum === 'المدرس' ? 'المواد والأسعار' : 'الأسعار');
    set('tj-svc-step4-en', svc.arNum === 'المدرس' ? 'Subjects and prices' : 'Prices');
    set('tj-svc-dot4', svc.arNum === 'المدرس' ? 'المواد والأسعار' : 'الأسعار');
    set('tj-svc-dot4-en', svc.arNum === 'المدرس' ? 'Subjects & prices' : 'Prices');
    set('tj-svc-caps', svc.arNum === 'المدرس' ? 'الطلاب' : 'العملاء');
    set('tj-svc-caps-en', svc.arNum === 'المدرس' ? 'students' : 'customers');
    var lessonAr = svc.arNum === 'المدرس' ? 'الحصة' : 'الخدمة';
    var lessonEn = svc.arNum === 'المدرس' ? 'lesson' : 'service';
    set('tj-svc-lesson', lessonAr);
    document.querySelectorAll('.i18n-svc-lesson').forEach(function (el) { el.textContent = lessonAr; });
    document.querySelectorAll('.i18n-svc-lesson-en').forEach(function (el) { el.textContent = lessonEn; });
    set('tj-svc-lesson-en', svc.arNum === 'المدرس' ? 'lesson' : 'service');
    var eduBlock = document.getElementById('tj-edu-block');
    if (eduBlock) eduBlock.style.display = (svc.arNum === 'المدرس') ? '' : 'none';
    set('tj-svc-team', svc.arNum || 'المشروع');
    set('tj-svc-team-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-desc-en', svc.arNum === 'المدرس' ? 'Teacher' : 'Business');
    set('tj-svc-number-en', svc.enNum || "The service's");
    set('tj-svc-slug-en', svc.en.charAt(0).toUpperCase() + svc.en.slice(1));
    document.title = t('ابدأ ' + svc.ar + ' — سهلها لي', 'Start your ' + svc.en + ' — sahlahaly');
  }

  var COUNTRIES = [
    { c: 'EG', a: 'مصر', e: "Egypt", d: '+20' },
    { c: 'IS', a: 'آيسلندا', e: "Iceland", d: '+354' },
    { c: 'AZ', a: 'أذربيجان', e: "Azerbaijan", d: '+994' },
    { c: 'AM', a: 'أرمينيا', e: "Armenia", d: '+374' },
    { c: 'AW', a: 'أروبا', e: "Aruba", d: '+297' },
    { c: 'AU', a: 'أستراليا', e: "Australia", d: '+61' },
    { c: 'AF', a: 'أفغانستان', e: "Afghanistan", d: '+93' },
    { c: 'AL', a: 'ألبانيا', e: "Albania", d: '+355' },
    { c: 'DE', a: 'ألمانيا', e: "Germany", d: '+49' },
    { c: 'AG', a: 'أنتيغوا وباربودا', e: "Antigua and Barbuda", d: '+1' },
    { c: 'AD', a: 'أندورا', e: "Andorra", d: '+376' },
    { c: 'AI', a: 'أنغويلا', e: "Anguilla", d: '+1' },
    { c: 'UZ', a: 'أوزباكستان', e: "Uzbekistan", d: '+998' },
    { c: 'UG', a: 'أوغندا', e: "Uganda", d: '+256' },
    { c: 'UA', a: 'أوكرانيا', e: "Ukraine", d: '+380' },
    { c: 'IE', a: 'أيرلندا', e: "Ireland", d: '+353' },
    { c: 'ET', a: 'إثيوبيا', e: "Ethiopia", d: '+251' },
    { c: 'ER', a: 'إريتريا', e: "Eritrea", d: '+291' },
    { c: 'ES', a: 'إسبانيا', e: "Spain", d: '+34' },
    { c: 'EE', a: 'إستونيا', e: "Estonia", d: '+372' },
    { c: 'IL', a: 'إسرائيل', e: "Israel", d: '+972' },
    { c: 'SZ', a: 'إسواتيني', e: "Eswatini", d: '+268' },
    { c: 'IO', a: 'إقليم المحيط الهندي البريطاني', e: "British Indian Ocean Territory", d: '+246' },
    { c: 'ID', a: 'إندونيسيا', e: "Indonesia", d: '+62' },
    { c: 'IR', a: 'إيران', e: "Iran", d: '+98' },
    { c: 'IT', a: 'إيطاليا', e: "Italy", d: '+39' },
    { c: 'AR', a: 'الأرجنتين', e: "Argentina", d: '+54' },
    { c: 'JO', a: 'الأردن', e: "Jordan", d: '+962' },
    { c: 'UY', a: 'الأوروغواي', e: "Uruguay", d: '+598' },
    { c: 'EC', a: 'الإكوادور', e: "Ecuador", d: '+593' },
    { c: 'AE', a: 'الإمارات', e: "United Arab Emirates", d: '+971' },
    { c: 'BH', a: 'البحرين', e: "Bahrain", d: '+973' },
    { c: 'BR', a: 'البرازيل', e: "Brazil", d: '+55' },
    { c: 'PT', a: 'البرتغال', e: "Portugal", d: '+351' },
    { c: 'BS', a: 'البهاما', e: "Bahamas", d: '+1' },
    { c: 'BA', a: 'البوسنة والهرسك', e: "Bosnia and Herzegovina", d: '+387' },
    { c: 'CZ', a: 'التشيك', e: "Czechia", d: '+420' },
    { c: 'ME', a: 'الجبل الاسود', e: "Montenegro", d: '+382' },
    { c: 'DZ', a: 'الجزائر', e: "Algeria", d: '+213' },
    { c: 'BQ', a: 'الجزر الكاريبية الهولندية', e: "Caribbean Netherlands", d: '+599' },
    { c: 'DK', a: 'الدنمارك', e: "Denmark", d: '+45' },
    { c: 'SA', a: 'السعودية', e: "Saudi Arabia", d: '+966' },
    { c: 'SV', a: 'السلفادور', e: "El Salvador", d: '+503' },
    { c: 'SN', a: 'السنغال', e: "Senegal", d: '+221' },
    { c: 'SD', a: 'السودان', e: "Sudan", d: '+249' },
    { c: 'SE', a: 'السويد', e: "Sweden", d: '+46' },
    { c: 'EH', a: 'الصحراء الغربية', e: "Western Sahara", d: '+212' },
    { c: 'SO', a: 'الصومال', e: "Somalia", d: '+252' },
    { c: 'CN', a: 'الصين', e: "China", d: '+86' },
    { c: 'IQ', a: 'العراق', e: "Iraq", d: '+964' },
    { c: 'GA', a: 'الغابون', e: "Gabon", d: '+241' },
    { c: 'PH', a: 'الفلبين', e: "Philippines", d: '+63' },
    { c: 'CM', a: 'الكاميرون', e: "Cameroon", d: '+237' },
    { c: 'CD', a: 'الكونغو', e: "DR Congo", d: '+243' },
    { c: 'KW', a: 'الكويت', e: "Kuwait", d: '+965' },
    { c: 'MV', a: 'المالديف', e: "Maldives", d: '+960' },
    { c: 'HU', a: 'المجر', e: "Hungary", d: '+36' },
    { c: 'MX', a: 'المسكيك', e: "Mexico", d: '+52' },
    { c: 'MA', a: 'المغرب', e: "Morocco", d: '+212' },
    { c: 'GB', a: 'المملكة المتحدة', e: "United Kingdom", d: '+44' },
    { c: 'NO', a: 'النرويج', e: "Norway", d: '+47' },
    { c: 'AT', a: 'النمسا', e: "Austria", d: '+43' },
    { c: 'NE', a: 'النيجر', e: "Niger", d: '+227' },
    { c: 'IN', a: 'الهند', e: "India", d: '+91' },
    { c: 'US', a: 'الولايات المتحدة', e: "United States", d: '+1' },
    { c: 'JP', a: 'اليابان', e: "Japan", d: '+81' },
    { c: 'YE', a: 'اليمن', e: "Yemen", d: '+967' },
    { c: 'GR', a: 'اليونان', e: "Greece", d: '+30' },
    { c: 'PG', a: 'بابوا غينيا الجديدة', e: "Papua New Guinea", d: '+675' },
    { c: 'PY', a: 'باراغواي', e: "Paraguay", d: '+595' },
    { c: 'BB', a: 'باربادوس', e: "Barbados", d: '+1' },
    { c: 'PK', a: 'باكستان', e: "Pakistan", d: '+92' },
    { c: 'PW', a: 'بالاو', e: "Palau", d: '+680' },
    { c: 'BM', a: 'برمودا', e: "Bermuda", d: '+1' },
    { c: 'BN', a: 'بروناي', e: "Brunei", d: '+673' },
    { c: 'BE', a: 'بلجيكا', e: "Belgium", d: '+32' },
    { c: 'BG', a: 'بلغاريا', e: "Bulgaria", d: '+359' },
    { c: 'BZ', a: 'بليز', e: "Belize", d: '+501' },
    { c: 'BD', a: 'بنغلاديش', e: "Bangladesh", d: '+880' },
    { c: 'PA', a: 'بنما', e: "Panama", d: '+507' },
    { c: 'BJ', a: 'بنين', e: "Benin", d: '+229' },
    { c: 'BT', a: 'بوتان', e: "Bhutan", d: '+975' },
    { c: 'BW', a: 'بوتسوانا', e: "Botswana", d: '+267' },
    { c: 'BF', a: 'بوركينا فاسو', e: "Burkina Faso", d: '+226' },
    { c: 'BI', a: 'بوروندي', e: "Burundi", d: '+257' },
    { c: 'PL', a: 'بولندا', e: "Poland", d: '+48' },
    { c: 'BO', a: 'بوليفيا', e: "Bolivia", d: '+591' },
    { c: 'PF', a: 'بولينزيا الفرنسية', e: "French Polynesia", d: '+689' },
    { c: 'PR', a: 'بويرتوريكو', e: "Puerto Rico", d: '+1' },
    { c: 'PE', a: 'بيرو', e: "Peru", d: '+51' },
    { c: 'BY', a: 'بيلاروسيا', e: "Belarus", d: '+375' },
    { c: 'TH', a: 'تايلند', e: "Thailand", d: '+66' },
    { c: 'TW', a: 'تايوان', e: "Taiwan", d: '+886' },
    { c: 'TM', a: 'تركمانستان', e: "Turkmenistan", d: '+993' },
    { c: 'TR', a: 'تركيا', e: "Türkiye", d: '+90' },
    { c: 'TT', a: 'ترينيداد وتوباغو', e: "Trinidad and Tobago", d: '+1' },
    { c: 'TD', a: 'تشاد', e: "Chad", d: '+235' },
    { c: 'CL', a: 'تشيلي', e: "Chile", d: '+56' },
    { c: 'TZ', a: 'تنزانيا', e: "Tanzania", d: '+255' },
    { c: 'TG', a: 'توغو', e: "Togo", d: '+228' },
    { c: 'TV', a: 'توفالو', e: "Tuvalu", d: '+688' },
    { c: 'TK', a: 'توكيلاو', e: "Tokelau", d: '+690' },
    { c: 'TN', a: 'تونس', e: "Tunisia", d: '+216' },
    { c: 'TO', a: 'تونغا', e: "Tonga", d: '+676' },
    { c: 'TL', a: 'تيمور الشرقية', e: "Timor-Leste", d: '+670' },
    { c: 'JM', a: 'جامايكا', e: "Jamaica", d: '+1' },
    { c: 'GI', a: 'جبل طارق', e: "Gibraltar", d: '+350' },
    { c: 'GL', a: 'جرينلاند', e: "Greenland", d: '+299' },
    { c: 'AX', a: 'جزر أولاند', e: "Åland Islands", d: '+358' },
    { c: 'VG', a: 'جزر العذراء', e: "British Virgin Islands", d: '+1' },
    { c: 'VI', a: 'جزر العذراء الامريكية', e: "United States Virgin Islands", d: '+1' },
    { c: 'KM', a: 'جزر القمر', e: "Comoros", d: '+269' },
    { c: 'TC', a: 'جزر توركس وكايكوس', e: "Turks and Caicos Islands", d: '+1' },
    { c: 'SB', a: 'جزر سليمان', e: "Solomon Islands", d: '+677' },
    { c: 'FO', a: 'جزر فارو', e: "Faroe Islands", d: '+298' },
    { c: 'FK', a: 'جزر فوكلاند', e: "Falkland Islands", d: '+500' },
    { c: 'KY', a: 'جزر كايمان', e: "Cayman Islands", d: '+1' },
    { c: 'CK', a: 'جزر كوك', e: "Cook Islands", d: '+682' },
    { c: 'CC', a: 'جزر كوكوس', e: "Cocos (Keeling) Islands", d: '+61' },
    { c: 'MH', a: 'جزر مارشال', e: "Marshall Islands", d: '+692' },
    { c: 'MP', a: 'جزر ماريانا الشمالية', e: "Northern Mariana Islands", d: '+1' },
    { c: 'CX', a: 'جزيرة كريسماس', e: "Christmas Island", d: '+61' },
    { c: 'IM', a: 'جزيرة مان', e: "Isle of Man", d: '+44' },
    { c: 'NF', a: 'جزيرة نورفولك', e: "Norfolk Island", d: '+672' },
    { c: 'CF', a: 'جمهورية أفريقيا الوسطى', e: "Central African Republic", d: '+236' },
    { c: 'AO', a: 'جمهورية أنغولا', e: "Angola", d: '+244' },
    { c: 'DO', a: 'جمهورية الدومينيكان', e: "Dominican Republic", d: '+1' },
    { c: 'CG', a: 'جمهورية الكونغو', e: "Congo", d: '+242' },
    { c: 'ZA', a: 'جنوب أفريقيا', e: "South Africa", d: '+27' },
    { c: 'SS', a: 'جنوب السودان', e: "South Sudan", d: '+211' },
    { c: 'GE', a: 'جورجيا', e: "Georgia", d: '+995' },
    { c: 'DJ', a: 'جيبوتي', e: "Djibouti", d: '+253' },
    { c: 'JE', a: 'جيرزي', e: "Jersey", d: '+44' },
    { c: 'DM', a: 'دومينيكا', e: "Dominica", d: '+1' },
    { c: 'RW', a: 'رواندا', e: "Rwanda", d: '+250' },
    { c: 'RU', a: 'روسيا', e: "Russia", d: '+7' },
    { c: 'RO', a: 'رومانيا', e: "Romania", d: '+40' },
    { c: 'ZM', a: 'زامبيا', e: "Zambia", d: '+260' },
    { c: 'ZW', a: 'زيمبابوي', e: "Zimbabwe", d: '+263' },
    { c: 'CI', a: 'ساحل العاج', e: "Ivory Coast", d: '+225' },
    { c: 'WS', a: 'ساموا', e: "Samoa", d: '+685' },
    { c: 'AS', a: 'ساموا الأمريكية', e: "American Samoa", d: '+1' },
    { c: 'BL', a: 'سان بارتليمي', e: "Saint Barthélemy", d: '+590' },
    { c: 'PM', a: 'سان بيير وميكلون', e: "Saint Pierre and Miquelon", d: '+508' },
    { c: 'SM', a: 'سان مارينو', e: "San Marino", d: '+378' },
    { c: 'VC', a: 'سانت فينسنت والغرينادين', e: "Saint Vincent and the Grenadines", d: '+1' },
    { c: 'KN', a: 'سانت كيتس ونيفيس', e: "Saint Kitts and Nevis", d: '+1' },
    { c: 'LC', a: 'سانت لوسيا', e: "Saint Lucia", d: '+1' },
    { c: 'MF', a: 'سانت مارتن', e: "Saint Martin", d: '+590' },
    { c: 'SH', a: 'سانت هيلينا وأسينشين وتريستان دا كونا', e: "Saint Helena, Ascension and Tristan da Cunha", d: '+290' },
    { c: 'ST', a: 'ساو تومي وبرينسيب', e: "São Tomé and Príncipe", d: '+239' },
    { c: 'LK', a: 'سريلانكا', e: "Sri Lanka", d: '+94' },
    { c: 'SJ', a: 'سفالبارد ويان ماين', e: "Svalbard and Jan Mayen", d: '+47' },
    { c: 'SK', a: 'سلوفاكيا', e: "Slovakia", d: '+421' },
    { c: 'SI', a: 'سلوفينيا', e: "Slovenia", d: '+386' },
    { c: 'SG', a: 'سنغافورة', e: "Singapore", d: '+65' },
    { c: 'SY', a: 'سوريا', e: "Syria", d: '+963' },
    { c: 'SR', a: 'سورينام', e: "Suriname", d: '+597' },
    { c: 'CH', a: 'سويسرا', e: "Switzerland", d: '+41' },
    { c: 'SL', a: 'سيراليون', e: "Sierra Leone", d: '+232' },
    { c: 'SC', a: 'سيشل', e: "Seychelles", d: '+248' },
    { c: 'SX', a: 'سينت مارتن', e: "Sint Maarten", d: '+1' },
    { c: 'MK', a: 'شمال مقدونيا', e: "North Macedonia", d: '+389' },
    { c: 'RS', a: 'صيربيا', e: "Serbia", d: '+381' },
    { c: 'TJ', a: 'طاجيكستان', e: "Tajikistan", d: '+992' },
    { c: 'OM', a: 'عمان', e: "Oman", d: '+968' },
    { c: 'GM', a: 'غامبيا', e: "Gambia", d: '+220' },
    { c: 'GH', a: 'غانا', e: "Ghana", d: '+233' },
    { c: 'GD', a: 'غرينادا', e: "Grenada", d: '+1' },
    { c: 'GT', a: 'غواتيمالا', e: "Guatemala", d: '+502' },
    { c: 'GP', a: 'غوادلوب', e: "Guadeloupe", d: '+590' },
    { c: 'GU', a: 'غوام', e: "Guam", d: '+1' },
    { c: 'GF', a: 'غويانا', e: "French Guiana", d: '+594' },
    { c: 'GY', a: 'غيانا', e: "Guyana", d: '+592' },
    { c: 'GG', a: 'غيرنزي', e: "Guernsey", d: '+44' },
    { c: 'GN', a: 'غينيا', e: "Guinea", d: '+224' },
    { c: 'GQ', a: 'غينيا الاستوائية', e: "Equatorial Guinea", d: '+240' },
    { c: 'GW', a: 'غينيا بيساو', e: "Guinea-Bissau", d: '+245' },
    { c: 'VU', a: 'فانواتو', e: "Vanuatu", d: '+678' },
    { c: 'FR', a: 'فرنسا', e: "France", d: '+33' },
    { c: 'PS', a: 'فلسطين', e: "Palestine", d: '+970' },
    { c: 'VE', a: 'فنزويلا', e: "Venezuela", d: '+58' },
    { c: 'FI', a: 'فنلندا', e: "Finland", d: '+358' },
    { c: 'VN', a: 'فيتنام', e: "Vietnam", d: '+84' },
    { c: 'FJ', a: 'فيجي', e: "Fiji", d: '+679' },
    { c: 'CY', a: 'قبرص', e: "Cyprus", d: '+357' },
    { c: 'QA', a: 'قطر', e: "Qatar", d: '+974' },
    { c: 'KG', a: 'قيرغيزستان', e: "Kyrgyzstan", d: '+996' },
    { c: 'CV', a: 'كابو فيردي', e: "Cape Verde", d: '+238' },
    { c: 'KZ', a: 'كازاخستان', e: "Kazakhstan", d: '+7' },
    { c: 'NC', a: 'كاليدونيا الجديدة', e: "New Caledonia", d: '+687' },
    { c: 'HR', a: 'كرواتيا', e: "Croatia", d: '+385' },
    { c: 'KH', a: 'كمبوديا', e: "Cambodia", d: '+855' },
    { c: 'CA', a: 'كندا', e: "Canada", d: '+1' },
    { c: 'CU', a: 'كوبا', e: "Cuba", d: '+53' },
    { c: 'CW', a: 'كوراساو', e: "Curaçao", d: '+599' },
    { c: 'KR', a: 'كوريا الجنوبية', e: "South Korea", d: '+82' },
    { c: 'KP', a: 'كوريا الشمالية', e: "North Korea", d: '+850' },
    { c: 'CR', a: 'كوستاريكا', e: "Costa Rica", d: '+506' },
    { c: 'XK', a: 'كوسوفو', e: "Kosovo", d: '+383' },
    { c: 'CO', a: 'كولومبيا', e: "Colombia", d: '+57' },
    { c: 'KI', a: 'كيريباتي', e: "Kiribati", d: '+686' },
    { c: 'KE', a: 'كينيا', e: "Kenya", d: '+254' },
    { c: 'RE', a: 'لا ريونيون', e: "Réunion", d: '+262' },
    { c: 'LV', a: 'لاتفيا', e: "Latvia", d: '+371' },
    { c: 'LA', a: 'لاوس', e: "Laos", d: '+856' },
    { c: 'LB', a: 'لبنان', e: "Lebanon", d: '+961' },
    { c: 'LU', a: 'لوكسمبورغ', e: "Luxembourg", d: '+352' },
    { c: 'LY', a: 'ليبيا', e: "Libya", d: '+218' },
    { c: 'LR', a: 'ليبيريا', e: "Liberia", d: '+231' },
    { c: 'LT', a: 'ليتوانيا', e: "Lithuania", d: '+370' },
    { c: 'LI', a: 'ليختنشتاين', e: "Liechtenstein", d: '+423' },
    { c: 'LS', a: 'ليسوتو', e: "Lesotho", d: '+266' },
    { c: 'MQ', a: 'مارتينيك', e: "Martinique", d: '+596' },
    { c: 'MO', a: 'ماكاو', e: "Macau", d: '+853' },
    { c: 'MW', a: 'مالاوي', e: "Malawi", d: '+265' },
    { c: 'MT', a: 'مالطا', e: "Malta", d: '+356' },
    { c: 'ML', a: 'مالي', e: "Mali", d: '+223' },
    { c: 'MY', a: 'ماليزيا', e: "Malaysia", d: '+60' },
    { c: 'YT', a: 'مايوت', e: "Mayotte", d: '+262' },
    { c: 'MG', a: 'مدغشقر', e: "Madagascar", d: '+261' },
    { c: 'VA', a: 'مدينة الفاتيكان', e: "Vatican City", d: '+39' },
    { c: 'MN', a: 'منغوليا', e: "Mongolia", d: '+976' },
    { c: 'MR', a: 'موريتانيا', e: "Mauritania", d: '+222' },
    { c: 'MU', a: 'موريشيوس', e: "Mauritius", d: '+230' },
    { c: 'MZ', a: 'موزمبيق', e: "Mozambique", d: '+258' },
    { c: 'MD', a: 'مولدوڤا', e: "Moldova", d: '+373' },
    { c: 'MC', a: 'موناكو', e: "Monaco", d: '+377' },
    { c: 'MS', a: 'مونتسرات', e: "Montserrat", d: '+1' },
    { c: 'MM', a: 'ميانمار', e: "Myanmar", d: '+95' },
    { c: 'FM', a: 'ميكرونيسيا', e: "Micronesia", d: '+691' },
    { c: 'NA', a: 'ناميبيا', e: "Namibia", d: '+264' },
    { c: 'NR', a: 'ناورو', e: "Nauru", d: '+674' },
    { c: 'NP', a: 'نيبال', e: "Nepal", d: '+977' },
    { c: 'NG', a: 'نيجيريا', e: "Nigeria", d: '+234' },
    { c: 'NI', a: 'نيكاراغوا', e: "Nicaragua", d: '+505' },
    { c: 'NZ', a: 'نيوزيلندا', e: "New Zealand", d: '+64' },
    { c: 'NU', a: 'نييوي', e: "Niue", d: '+683' },
    { c: 'HT', a: 'هايتي', e: "Haiti", d: '+509' },
    { c: 'HN', a: 'هندوراس', e: "Honduras", d: '+504' },
    { c: 'NL', a: 'هولندا', e: "Netherlands", d: '+31' },
    { c: 'HK', a: 'هونغ كونغ', e: "Hong Kong", d: '+852' },
    { c: 'WF', a: 'واليس وفوتونا', e: "Wallis and Futuna", d: '+681' }
  ];

  /* the flag emoji comes from the country code, so nothing has to be stored */
  function flagOf(code) {
    return String(code || '').toUpperCase().replace(/[^A-Z]/g, '').replace(/./g, function (ch) {
      return String.fromCodePoint(127397 + ch.charCodeAt(0));
    });
  }

  function countryBy(code) {
    return COUNTRIES.filter(function (c) { return c.c === code; })[0] || COUNTRIES[0];
  }

  /* one searchable sheet for both phone fields: the whole world, Egypt first */
  var ccTarget = null;
  function buildCcSheet() {
    if (document.getElementById('cc-sheet')) return;
    var sheet = document.createElement('div');
    sheet.id = 'cc-sheet';
    sheet.className = 'cc-sheet';
    sheet.hidden = true;
    sheet.innerHTML =
      '<div class="cc-sheet-bg" data-cc-close="1"></div>' +
      '<div class="cc-sheet-card" role="dialog" aria-modal="true" aria-label="' + t('اختار البلد', 'Pick the country') + '">' +
        '<div class="cc-sheet-head"><b>' + t('اختار البلد', 'Pick the country') + '</b>' +
        '<button type="button" class="cc-close" data-cc-close="1">' + t('إغلاق', 'Close') + '</button></div>' +
        '<input type="search" id="cc-search" class="cc-search" autocomplete="off" ' +
          'placeholder="' + t('دوّر باسم البلد أو الكود', 'Search by country or code') + '" />' +
        '<div class="cc-list" id="cc-list"></div>' +
      '</div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-cc-close]');
      if (closer) { closeCcSheet(); return; }
      var item = e.target.closest('.cc-item');
      if (item) pickCountry(item.getAttribute('data-code'));
    });
    var search = sheet.querySelector('#cc-search');
    search.addEventListener('input', function () { paintCcList(search.value); });
    search.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCcSheet(); });
  }

  function paintCcList(q) {
    var box = document.getElementById('cc-list');
    if (!box) return;
    var needle = String(q || '').trim().toLowerCase();
    var list = COUNTRIES.filter(function (c) {
      if (!needle) return true;
      return c.a.indexOf(needle) !== -1 || c.e.toLowerCase().indexOf(needle) !== -1 ||
        c.d.indexOf(needle) !== -1 || c.c.toLowerCase() === needle || c.c.toLowerCase().indexOf(needle) === 0;
    });
    box.innerHTML = list.length ? list.map(function (c) {
      return '<button type="button" class="cc-item" data-code="' + c.c + '">' +
        '<span class="cc-flag">' + flagOf(c.c) + '</span>' +
        '<span class="cc-name">' + esc(c.a) + '</span>' +
        '<span class="cc-dial">' + c.d + '</span></button>';
    }).join('') : '<p class="cc-empty">' + t('مفيش بلد بالاسم ده.', 'No country with that name.') + '</p>';
  }

  function paintCcButton(hiddenId) {
    var hidden = document.getElementById(hiddenId);
    var btn = document.querySelector('.cc-btn[data-cc="' + hiddenId + '"]');
    if (!hidden || !btn) return;
    var c = countryBy(hidden.value);
    hidden.value = c.c;
    btn.querySelector('.cc-flag').textContent = flagOf(c.c);
    btn.querySelector('.cc-dial').textContent = c.d;
  }

  function openCcSheet(hiddenId) {
    buildCcSheet();
    ccTarget = hiddenId;
    var sheet = document.getElementById('cc-sheet');
    var search = sheet.querySelector('#cc-search');
    paintCcList('');
    search.value = '';
    sheet.hidden = false;
    document.body.classList.add('cc-open');
    setTimeout(function () { search.focus(); }, 30);
  }

  function closeCcSheet() {
    var sheet = document.getElementById('cc-sheet');
    if (sheet) sheet.hidden = true;
    document.body.classList.remove('cc-open');
    ccTarget = null;
  }

  function pickCountry(code) {
    if (!ccTarget) return;
    var hidden = document.getElementById(ccTarget);
    if (hidden) { hidden.value = code; paintCcButton(ccTarget); }
    closeCcSheet();
  }

  function initCountryPickers() {
    COUNTRIES.forEach(function () {});
    ['tj-owner-cc', 'tj-cc'].forEach(function (id) {
      var hidden = document.getElementById(id);
      if (hidden && !hidden.value) hidden.value = 'EG';
      paintCcButton(id);
    });
    document.querySelectorAll('.cc-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { openCcSheet(btn.getAttribute('data-cc')); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCcSheet(); });
  }

  function phoneValue(inputId, ccId) {
    var raw = digits(val(inputId)).replace(/^0+/, '');
    var sel = document.getElementById(ccId);
    var code = (sel && sel.value) || 'EG';
    var country = countryBy(code);
    return raw ? { ok: raw.length >= 7 && raw.length <= 11, e164: country.d + raw, country: country.c } : { ok: false, e164: '', country: country.c };
  }

  var EMAIL_CODE_READY = false;  /* the email-code way in switches on when Brevo exists */
  var gisLoading = false;
  var authTok = null, authRef = null, authUid = null, authEmail = '', authName = '';
  var APP = '/teachers/app';

  /* plans fall back to these if the price list cannot be read */
  var PLANS = [
    { id: 'teachers_30', key: 'p30', cap: 30, price: 149 },
    { id: 'teachers_100', key: 'p100', cap: 100, price: 249 },
    { id: 'teachers_300', key: 'p300', cap: 300, price: 449 },
    { id: 'teachers_1000', key: 'p1000', cap: 1000, price: 699 }
  ];

  var PRESETS = [
    ['#6ea8ff', '#a78bfa'], ['#20d9b4', '#3fa9f5'], ['#f0a6d0', '#a78bfa'],
    ['#ffb066', '#ff7a7a'], ['#8ee3a1', '#3fa9f5'], ['#c9a227', '#7a5cff']
  ];

  var AR_MAP = { 'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh',
    'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a',
    'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a',
    'ة': 'a', 'ء': '', 'ئ': 'e', 'ؤ': 'o', 'ﻻ': 'la' };

  /* ---------- small helpers ---------- */

  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }
  function num(id) { var n = Number(val(id)); return isFinite(n) ? n : 0; }
  function lang() { return (document.documentElement.lang || 'ar').indexOf('en') === 0 ? 'en' : 'ar'; }
  function t(ar, en) { return lang() === 'en' ? en : ar; }
  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function digits(v) { return String(v || '').replace(/\D/g, ''); }
  function phoneOk(v) { return /^01[0125]\d{8}$/.test(digits(v)); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 3 | 8);
      return v.toString(16);
    });
  }
  function slugify(v) {
    var out = '';
    String(v || '').split('').forEach(function (ch) {
      if (AR_MAP[ch] !== undefined) out += AR_MAP[ch];
      else if (/[a-zA-Z0-9]/.test(ch)) out += ch.toLowerCase();
      else out += ' ';
    });
    return out.replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  }

  /* ---------- supabase ---------- */

  function sb(path, method, body, tok, extra) {
    var headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    if (extra) Object.keys(extra).forEach(function (k) { headers[k] = extra[k]; });
    var opts = { method: method || 'GET', headers: headers };
    if (body !== undefined && body !== null) opts.body = JSON.stringify(body);
    return fetch(SB_URL + path, opts).then(function (r) {
      return r.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { message: txt }; }
        return { ok: r.ok, status: r.status, body: data };
      });
    }).catch(function (e) { return { ok: false, status: 0, body: { message: String(e) } }; });
  }

  function loadPlans() {
    return sb('/rest/v1/plans?select=id,name_ar,name_en,price_egp,sort&product=eq.teachers&is_active=eq.true&order=sort')
      .then(function (r) {
        if (!r.ok || !Array.isArray(r.body) || !r.body.length) return PLANS;
        return r.body.map(function (row) {
          var cap = Number(String(row.id).replace(/\D/g, '')) || 0;
          return {
            id: row.id,
            key: 'p' + cap,
            cap: cap,
            price: Number(row.price_egp) || 0,
            label: lang() === 'en' ? (row.name_en || '') : (row.name_ar || '')
          };
        }).filter(function (p) { return p.cap > 0; });
      });
  }

  /* ---------- state ---------- */

  var steps = Array.prototype.slice.call(document.querySelectorAll('.start-step'));
  var dots = Array.prototype.slice.call(document.querySelectorAll('#tj-dots > span'));
  var form = $('tj-form');
  var warn = $('tj-warn');
  var backBtn = $('tj-back');
  var nextBtn = $('tj-next');
  var sendBtn = $('tj-send');
  var doneBox = $('tj-done');
  var summaryBox = $('tj-summary');
  var current = 0;
  var sending = false;
  var subjects = [];
  var images = { logo: '', photo: '', cover: '' };
  var plans = PLANS.slice();
  var planKey = 'p30';
  var slugTouched = false;

  /* ---------- images ---------- */

  function shrink(file, maxW, maxH, preferPng) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('no file')); return; }
      if (!/^image\//.test(file.type)) { reject(new Error('not an image')); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxW / img.width, maxH / img.height);
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = preferPng ? 'rgba(0,0,0,0)' : '#ffffff';
        if (!preferPng) ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var out = preferPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82);
        var quality = 0.82;
        while (out.length > 420000 && quality > 0.4 && !preferPng) {
          quality -= 0.12;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  function wireImage(inputId, slot, maxW, maxH, preferPng) {
    var input = $(inputId);
    if (!input) return;
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var box = $('tj-' + slot + '-preview');
      var nameBox = $('tj-' + slot + '-name');
      if (file.size > 12 * 1024 * 1024) {
        showWarn(t('الصورة كبيرة أوي، اختار صورة أصغر من ١٢ ميجا.', 'That image is too big; pick one under 12 MB.'));
        input.value = '';
        return;
      }
      box.innerHTML = '<span>' + esc(t('بنصغّر الصورة…', 'Shrinking the image…')) + '</span>';
      shrink(file, maxW, maxH, preferPng).then(function (dataUrl) {
        images[slot] = dataUrl;
        $('tj-' + slot + '-val').value = dataUrl;
        box.innerHTML = '<img src="' + dataUrl + '" alt="" />';
        $('tj-tile-' + slot).classList.add('on');
        if (nameBox) nameBox.textContent = file.name;
        renderSummary();
      }).catch(function () {
        box.innerHTML = '<span>' + esc(t('الصورة مش مقروءة', 'That image cannot be read')) + '</span>';
        showWarn(t('مش قادرين نقرا الصورة دي، جرّب صورة تانية (JPG أو PNG).', 'We cannot read that image; try another JPG or PNG.'));
      });
    });
  }

  /* ---------- working days ---------- */
  var DAYS = [['sat','السبت','Saturday'],['sun','الأحد','Sunday'],['mon','الاثنين','Monday'],['tue','الثلاثاء','Tuesday'],['wed','الأربعاء','Wednesday'],['thu','الخميس','Thursday'],['fri','الجمعة','Friday']];

  function paintHoursGrid() {
    var host = document.getElementById('tj-hours-grid');
    if (!host || host.getAttribute('data-built') === '1') return;
    host.innerHTML = DAYS.map(function (d) {
      return '<div class="tj-hrow" data-day="' + d[0] + '">' +
        '<label class="tj-hhead"><input type="checkbox" class="tj-hon" /> <b>' + t(d[1], d[2]) + '</b></label>' +
        '<div class="tj-htimes">' +
          '<div class="field-block"><label>' + t('من', 'From') + '</label><input type="time" class="tj-hfrom" value="16:00" /></div>' +
          '<div class="field-block"><label>' + t('لـ', 'To') + '</label><input type="time" class="tj-hto" value="22:00" /></div>' +
          '<div class="field-block"><label>' + t('بريك من', 'Break from') + '</label><input type="time" class="tj-hbfrom" /></div>' +
          '<div class="field-block"><label>' + t('بريك لـ', 'Break to') + '</label><input type="time" class="tj-hbto" /></div>' +
        '</div>' +
      '</div>';
    }).join('');
    host.setAttribute('data-built', '1');
    host.addEventListener('change', function (e) {
      var row = e.target.closest ? e.target.closest('.tj-hrow') : null;
      if (!row) return;
      if (e.target.classList && e.target.classList.contains('tj-hon')) row.classList.toggle('on', e.target.checked);
      renderSummary();
    });
  }

  function readHours() {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('#tj-hours-grid .tj-hrow'), function (row) {
      var on = row.querySelector('.tj-hon').checked;
      out.push({
        day: row.getAttribute('data-day'),
        on: on,
        from: on ? row.querySelector('.tj-hfrom').value : '',
        to: on ? row.querySelector('.tj-hto').value : '',
        breakFrom: on ? row.querySelector('.tj-hbfrom').value : '',
        breakTo: on ? row.querySelector('.tj-hbto').value : ''
      });
    });
    return out;
  }

  function hoursSummary() {
    var open = readHours().filter(function (d) { return d.on && d.from && d.to; });
    if (!open.length) return '';
    var names = open.map(function (d) {
      var hit = DAYS.filter(function (x) { return x[0] === d.day; })[0];
      return hit ? t(hit[1], hit[2]) : d.day;
    });
    return names.join(' · ') + ' — ' + open[0].from + ' - ' + open[0].to;
  }

  /* ---------- discounts ---------- */
  /* the price he types is the list price; what gets saved is what the customer pays */
  function finalPrice(list, pct) {
    var l = Number(list) || 0;
    var p = Math.max(0, Math.min(100, Number(pct) || 0));
    if (!l) return 0;
    return Math.max(0, Math.round(l * (100 - p) / 100));
  }

  function paintDiscFinal(kind) {
    var listEl = document.getElementById(kind === 'lesson' ? 'tj-price-lesson' : 'tj-price-term');
    var pctEl = document.getElementById('tj-disc-pct-' + kind);
    var out = document.getElementById('tj-disc-final-' + kind);
    if (!listEl || !pctEl || !out) return;
    var pct = Number(pctEl.value) || 0;
    var fin = finalPrice(listEl.value, pct);
    out.textContent = fin ? t('العميل بيدفع ' + fin + ' ج.م', 'Customer pays ' + fin + ' EGP') : '';
  }

  function paintDiscRows() {
    ['lesson', 'term'].forEach(function (kind) {
      var box = document.getElementById('tj-disc-' + kind);
      var row = document.getElementById('tj-disc-row-' + kind);
      if (box && row) row.hidden = !box.checked;
      paintDiscFinal(kind);
    });
  }

  function discValue(kind) {
    var box = document.getElementById('tj-disc-' + kind);
    var pct = document.getElementById('tj-disc-pct-' + kind);
    if (!box || !box.checked) return 0;
    return Math.max(0, Math.min(100, Number(pct && pct.value) || 0));
  }

  /* ---------- how they charge ---------- */
  var billingType = 'lesson';

  function pkgRow(name, price, pct) {
    return '<div class="pkg-row">' +
      '<input class="pkg-name" type="text" placeholder="' + esc(t('اسم الباقة (٨ حصص)', 'Package name (8 lessons)')) + '" value="' + esc(name || '') + '" />' +
      '<input class="pkg-price" type="number" min="0" step="5" placeholder="' + esc(t('السعر (ج.م)', 'Price (EGP)')) + '" value="' + esc(price || '') + '" />' +
      '<label class="disc-toggle pkg-disc"><input type="checkbox" class="pkg-disc-on"' + (Number(pct) ? ' checked' : '') + ' /> ' + esc(t('خصم', 'Discount')) + '</label>' +
      '<input class="pkg-pct" type="number" min="0" max="100" step="1" placeholder="٪" value="' + esc(pct || '') + '"' + (Number(pct) ? '' : ' hidden') + ' />' +
      '<span class="disc-final pkg-final"></span>' +
      '<button type="button" class="pkg-del" aria-label="' + esc(t('احذف الباقة', 'Remove this package')) + '">' + esc(t('احذف', 'Remove')) + '</button>' +
    '</div>';
  }

  /* the final price shown live under a package row */
  function paintPkgRow(row) {
    if (!row) return;
    var on = row.querySelector('.pkg-disc-on');
    var pct = row.querySelector('.pkg-pct');
    var price = row.querySelector('.pkg-price');
    var out = row.querySelector('.pkg-final');
    if (pct) pct.hidden = !(on && on.checked);
    if (!out) return;
    if (!on || !on.checked) { out.textContent = ''; return; }
    var fin = finalPrice(price && price.value, pct && pct.value);
    out.textContent = fin ? t('العميل بيدفع ' + fin + ' ج.م', 'Customer pays ' + fin + ' EGP') : '';
  }

  function addPkg(listId, name, price) {
    var list = document.getElementById(listId);
    if (!list) return;
    list.insertAdjacentHTML('beforeend', pkgRow(name, price));
    paintPkgRow(list.lastElementChild);
    renderSummary();
  }

  function readPkgs(listId) {
    var list = document.getElementById(listId);
    if (!list) return [];
    return Array.prototype.map.call(list.querySelectorAll('.pkg-row'), function (row) {
      var n = row.querySelector('.pkg-name').value.trim();
      var listPrice = Number(row.querySelector('.pkg-price').value) || 0;
      var on = row.querySelector('.pkg-disc-on');
      var pct = (on && on.checked) ? Math.max(0, Math.min(100, Number(row.querySelector('.pkg-pct').value) || 0)) : 0;
      return { name: n, price: finalPrice(listPrice, pct), list: listPrice, discount: pct };
    });
  }

  function paintBilling() {
    document.querySelectorAll('.bill-type').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-bill') === billingType);
    });
    var panes = { lesson: 'tj-bill-lesson', month: 'tj-bill-month', term: 'tj-bill-term' };
    Object.keys(panes).forEach(function (k) {
      var el = document.getElementById(panes[k]);
      if (el) el.hidden = (k !== billingType);
    });
    renderSummary();
  }

  function initBilling() {
    var tabs = document.getElementById('tj-bill-types');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.bill-type');
        if (!b) return;
        billingType = b.getAttribute('data-bill');
        paintBilling();
      });
    }
    ['tj-month-add', 'tj-term-add'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', function () { addPkg(id === 'tj-month-add' ? 'tj-month-pkgs' : 'tj-term-pkgs'); });
    });
    ['tj-month-pkgs', 'tj-term-pkgs'].forEach(function (id) {
      var list = document.getElementById(id);
      if (list) list.addEventListener('click', function (e) {
        var del = e.target.closest('.pkg-del');
        if (del) { del.closest('.pkg-row').remove(); renderSummary(); }
      });
    });
    paintBilling();
    paintDiscRows();
  }

  /* ---------- subjects ---------- */

  function paintSubjects() {
    var box = $('tj-subjects');
    box.innerHTML = subjects.length ? subjects.map(function (s, i) {
      return '<span class="tj-chip">' + esc(s) +
        '<button type="button" data-subject-del="' + i + '" aria-label="' + esc(t('امسح', 'Remove')) + '">×</button></span>';
    }).join('') : '<span class="tj-count">' + esc(t('لسه مفيش مواد.', 'No subjects yet.')) + '</span>';
  }

  function addSubject(raw) {
    var s = String(raw || '').trim();
    if (!s) return;
    if (subjects.some(function (x) { return x === s; })) return;
    if (subjects.length >= 8) { showWarn(t('٨ مواد كفاية.', 'Eight subjects is the limit.')); return; }
    subjects.push(s);
    var typed = document.getElementById('tj-subject-input');
    if (typed && typed.value.trim() === s) typed.value = '';
    paintSubjects();
    renderSummary();
  }

  /* ---------- grades (the years he teaches) ---------- */
  var GRADES_PRESET = ['أولى إعدادي', 'تانية إعدادي', 'ثالثة إعدادي', 'أولى ثانوي', 'تانية ثانوي', 'تالتة ثانوي', 'بكالوريا'];
  var grades = [];

  function paintGrades() {
    var presets = $('tj-grade-presets');
    if (presets) {
      presets.innerHTML = GRADES_PRESET.map(function (g) {
        var on = grades.indexOf(g) !== -1;
        return '<button type="button" class="tj-chip tj-chip-pick' + (on ? ' on' : '') + '" data-grade-pick="' + esc(g) + '">' +
          (on ? '✓ ' : '+ ') + esc(g) + '</button>';
      }).join('');
    }
    var box = $('tj-grades');
    if (box) {
      box.innerHTML = grades.length ? grades.map(function (g, i) {
        return '<span class="tj-chip">' + esc(g) + '<button type="button" class="tj-chip-x" data-grade-del="' + i + '" aria-label="' + esc(t('احذف', 'Remove')) + '">×</button></span>';
      }).join('') : '<span class="tj-count">' + esc(t('لسه مختارتش صفوف.', 'No grades picked yet.')) + '</span>';
    }
  }

  function addGrade(raw) {
    var g = String(raw || '').trim();
    if (!g) return;
    if (grades.indexOf(g) !== -1) return;
    if (grades.length >= 12) { showWarn(t('١٢ صف كفاية.', 'Twelve grades is the limit.')); return; }
    grades.push(g);
    var typed = document.getElementById('tj-grade-input');
    if (typed && typed.value.trim() === g) typed.value = '';
    paintGrades();
    renderSummary();
  }

  function toggleGrade(g) {
    var i = grades.indexOf(g);
    if (i === -1) addGrade(g); else { grades.splice(i, 1); paintGrades(); renderSummary(); }
  }

  function initGrades() {
    paintGrades();
    var add = $('tj-grade-add');
    if (add) add.addEventListener('click', function () { addGrade(val('tj-grade-input')); });
    var input = $('tj-grade-input');
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addGrade(input.value); } });
    document.addEventListener('click', function (e) {
      var pick = e.target.closest('[data-grade-pick]');
      if (pick) { toggleGrade(pick.getAttribute('data-grade-pick')); return; }
      var del = e.target.closest('[data-grade-del]');
      if (del) { grades.splice(Number(del.getAttribute('data-grade-del')), 1); paintGrades(); renderSummary(); }
    });
  }

  /* ---------- colours ---------- */

  function paintSwatches() {
    var box = $('tj-swatches');
    box.innerHTML = PRESETS.map(function (pair, i) {
      return '<button type="button" class="tj-swatch" data-preset="' + i + '" style="background:linear-gradient(135deg,' +
        pair[0] + ',' + pair[1] + ')" aria-label="' + esc(t('لون جاهز', 'Preset colour')) + ' ' + (i + 1) + '"></button>';
    }).join('');
  }

  /* ---------- slug ---------- */

  function baseUrl() {
    return location.href.replace(/[^/]*$/, '');
  }

  function slugValue() {
    var typed = val('tj-slug').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return typed;
  }

  function paintSlug() {
    var slug = slugValue() || 'teacher';
    var link = location.origin + APP + '#/t/' + slug;
    $('tj-slug-preview').innerHTML = '<b>' + esc(link) + '</b>';
    return slug;
  }

  function autoSlug() {
    if (slugTouched) return;
    var base = slugify(val('tj-name')) || '';
    if (base.length < 3) base = 'teacher';
    $('tj-slug').value = base;
    paintSlug();
  }

  /* the plan cap names the service's customers, not teachers everywhere */
  function capAr() { return SERVICES[SERVICE].arNum === 'المدرس' ? 'طالب' : 'عميل'; }
  function capEn() { return SERVICES[SERVICE].arNum === 'المدرس' ? 'students' : 'customers'; }

  /* ---------- plans ---------- */

  function paintPlans() {
    var box = $('tj-plans');
    box.innerHTML = plans.map(function (p) {
      return '<label class="tj-plan' + (p.key === planKey ? ' on' : '') + '">' +
        '<input type="radio" name="tj-plan" value="' + esc(p.key) + '"' + (p.key === planKey ? ' checked' : '') + ' />' +
        '<b>' + esc(t(p.cap + ' ' + capAr(), p.cap + ' ' + capEn())) + '</b>' +
        '<span class="tj-price">' + p.price + ' <small>' + esc(t('ج.م / شهر', 'EGP / month')) + '</small></span>' +
        '<span class="tj-plan-note">' + esc(t('أول أسبوع مجاني، وبعدها ' + p.price + ' ج.م في الشهر.',
          'First week free, then ' + p.price + ' EGP a month.')) + '</span>' +
      '</label>';
    }).join('');
  }

  /* ---------- summary + review ---------- */

  /* the service's own name, so the review never calls a restaurant a project */
  function svcName() {
    var svc = SERVICES[SERVICE];
    return (svc && svc.arNum) || 'المشروع';
  }

  /* the actual links he filled, never a bare count */
  function socialSummary() {
    var pairs = [['tj-fb', t('فيسبوك', 'Facebook')], ['tj-ig', t('إنستجرام', 'Instagram')],
      ['tj-tiktok', t('تيك توك', 'TikTok')], ['tj-wa', t('واتساب', 'WhatsApp')]];
    return pairs.filter(function (p) { return val(p[0]); }).map(function (p) { return p[1]; }).join(' · ');
  }

  function rows() {
    var payment = [];
    if (val('tj-bank')) payment.push(t('بنكي', 'bank'));
    if (val('tj-instapay')) payment.push('InstaPay');
    if (val('tj-wallet')) payment.push(t('محفظة', 'wallet'));
    if (val('tj-fawry')) payment.push(t('فوري', 'Fawry'));
    var prices = [];
    if (billingType === 'lesson' && num('tj-price-lesson')) {
      var lp = finalPrice(num('tj-price-lesson'), discValue('lesson'));
      prices.push(t('الحصة ', 'lesson ') + lp + ' ' + t('ج.م', 'EGP') + (discValue('lesson') ? ' (-' + discValue('lesson') + '%)' : ''));
    } else if (billingType === 'month') {
      readPkgs('tj-month-pkgs').forEach(function (p) { if (p.name || p.price) prices.push((p.name || t('باقة', 'package')) + ' ' + p.price + ' ' + t('ج.م', 'EGP')); });
    } else if (billingType === 'term') {
      if (num('tj-price-term')) {
        var tp = finalPrice(num('tj-price-term'), discValue('term'));
        prices.push(t('الترم ', 'term ') + tp + ' ' + t('ج.م', 'EGP') + (discValue('term') ? ' (-' + discValue('term') + '%)' : ''));
      }
      readPkgs('tj-term-pkgs').forEach(function (p) { if (p.name || p.price) prices.push((p.name || t('باقة', 'package')) + ' ' + p.price + ' ' + t('ج.م', 'EGP')); });
    }
    return [
      [t('اسمك', 'Your name'), val('tj-owner-name'), 0],
      [t('رقم موبايلك', 'Your mobile'), val('tj-owner-phone'), 0],
      [t('اسم ' + svcName(), 'Name'), val('tj-name'), 0],
      [t('رقم ' + svcName(), 'Contact mobile'), val('tj-phone'), 0],
      [t('الوصف', 'Description'), val('tj-desc'), 0],
      [t('أيام العمل', 'Working days'), hoursSummary(), 0],
      [t('مدرسة أو سنتر', 'School or centre'), val('tj-edu'), 0],
      [t('صورتك', 'Your photo'), images.photo ? t('اترفعت', 'uploaded') : '', 1],
      [t('نبذة شخصية', 'Personal bio'), val('tj-bio'), 2],
      [t('سنوات الخبرة', 'Years of experience'), val('tj-years'), 2],
      [t('فرد أو فريق عمل', 'Solo or team'), val('tj-team'), 2],
      [t('الصفوف', 'Grades'), grades.join(' · '), 3],
      [t('المواد الدراسية', 'Subjects'), subjects.join(' · '), 3],
      [t('أسعار الاشتراكات', 'Subscription prices'), prices.join(' · '), 3],
      [t('طرق الدفع', 'Payment methods'), payment.join(' · '), 4],
      [t('رقم التواصل', 'Contact number'), val('tj-phone'), 4],
      [t('بيانات المساعد', 'Assistant'), [val('tj-asst-name'), val('tj-asst-phone')].filter(Boolean).join(' · '), 4],
      [t('ألوان الموقع', 'Website colours'), val('tj-color-primary') + ' · ' + val('tj-color-accent'), 5],
      [t('روابط السوشيال', 'Social links'), socialSummary(), 5],
      [t('رابط موقع ' + svcName(), 'Site link'), slugValue(), 5]
    ];
  }

  function renderSummary() {
    if (!authTok) { summaryBox.hidden = true; return; }
    var grid = $('tj-summary-grid');
    if (!grid) return;
    var filled = rows().filter(function (r) { return String(r[1] || '').length; });
    if (!filled.length) { summaryBox.hidden = true; return; }
    summaryBox.hidden = false;
    grid.innerHTML = filled.slice(0, 8).map(function (r) {
      var v = String(r[1] || '');
      if (v.length > 46) v = v.slice(0, 44) + '…';
      return '<div><span>' + esc(r[0]) + '</span><b>' + esc(v) + '</b></div>';
    }).join('');
  }

  var REVIEW_GROUPS = [
    { step: 0, ar: 'بياناتك', en: 'Your details' },
    { step: 1, ar: 'صورتك', en: 'Your photo' },
    { step: 2, ar: 'عنك', en: 'About you' },
    { step: 3, ar: 'المواد والأسعار', en: 'Subjects and prices' },
    { step: 4, ar: 'الدفع والتواصل', en: 'Payment and contact' },
    { step: 5, ar: 'الهوية والروابط', en: 'Brand and links' }
  ];

  function reviewValue(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '<span class="rv-empty">' + esc(t('مش مكتوب', 'not set')) + '</span>';
    if (s.length > 90) s = s.slice(0, 88) + '…';
    return esc(s);
  }

  /* a review screen: one tidy card per step, label and value in two columns */
  function renderReview() {
    var box = $('tj-review');
    if (!box) return;
    var all = rows();
    box.innerHTML = REVIEW_GROUPS.map(function (g) {
      var mine = all.filter(function (r) { return r[2] === g.step; });
      if (!mine.length) return '';
      var thumbs = '';
      if (g.step === 1) {
        var pics = [images.logo, images.photo, images.cover].filter(Boolean);
        thumbs = pics.length ? '<div class="rv-thumbs">' + pics.map(function (src) {
          return '<img src="' + esc(src) + '" alt="" loading="lazy" />';
        }).join('') + '</div>' : '';
      }
      var body = mine.map(function (r) {
        var isLink = g.step === 5 && r[0].indexOf(t('رابط موقع', 'Site link')) === 0;
        var val = isLink && String(r[1] || '').length
          ? '<b class="rv-link" dir="ltr">' + esc(String(r[1])) + '</b>'
          : '<b>' + reviewValue(r[1]) + '</b>';
        return '<div class="rv-row"><span class="rv-k">' + esc(r[0]) + '</span>' + val + '</div>';
      }).join('');
      return '<section class="rv-card">' +
        '<header class="rv-head"><h3>' + esc(t(g.ar, g.en)) + '</h3>' +
        '<button type="button" class="rv-edit" data-goto="' + g.step + '">' + esc(t('تعديل', 'Edit')) + '</button></header>' +
        thumbs + '<div class="rv-rows">' + body + '</div></section>';
    }).join('');
  }

  /* ---------- validation ---------- */
  var errorField = '';

  /* every message names the exact field, and we take him to it */
  function fail(msg, fieldId) { errorField = fieldId || ''; return msg; }

  function focusError() {
    var id = errorField;
    errorField = '';
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('field-bad');
    setTimeout(function () { el.classList.remove('field-bad'); }, 4000);
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); } catch (e) {}
  }

  function validate(step) {
    if (step === 0) {
      if (val('tj-owner-name').length < 3) return t('اكتب اسمك.', 'Write your name.');
      if (!phoneValue('tj-owner-phone', 'tj-owner-cc').ok) return t('اكتب رقم موبايلك صح، واختار علم بلدك.', 'Write your mobile number correctly and pick your country.');
      if (val('tj-name').length < 3) return t('اكتب الاسم زي ما الناس هيشوفوه.', 'Write the name as people will see it.');
      if (!phoneValue('tj-phone', 'tj-cc').ok) return t('اكتب رقم التواصل صح، واختار علم البلد.', 'Write the contact number correctly and pick the country.');
      if (val('tj-desc').length < 10) return t('اكتب وصف قصير للمشروع (١٠ حروف على الأقل).', 'Write a short description (10 characters or more).');
      if (!val('tj-edu')) return t('اختار مدرسة أو سنتر.', 'Choose school or centre.');
    }
    if (step === 1) {
      if (!images.photo) return fail(t('ارفع صورتك الشخصية — صورة واحدة واضحة لوشك.', 'Upload your profile photo.'), 'tj-photo');
    }
    if (step === 2) {
      if (val('tj-bio').length < 10) return t('اكتب نبذة شخصية (١٠ حروف على الأقل).', 'Write a personal bio (10 characters or more).');
      var y = val('tj-years');
      if (y === '' || Number(y) < 0 || Number(y) > 60) return t('اكتب سنوات الخبرة برقم من ٠ لـ ٦٠.', 'Write the years of experience as a number from 0 to 60.');
      if (!val('tj-team')) return t('اختار مدرس لوحده ولا فريق عمل.', 'Choose teacher alone or a team.');
    }
    if (step === 3) {
      /* what he typed but did not press «+ ضيف» on still counts */
      var typedGrade = val('tj-grade-input');
      if (typedGrade && grades.indexOf(typedGrade) === -1) addGrade(typedGrade);
      var typedSubject = val('tj-subject-input');
      if (typedSubject && subjects.indexOf(typedSubject) === -1) addSubject(typedSubject);
      if (!subjects.length) {
        return fail(t('اكتب اسم المادة في الخانة اللي فوق واضغط «+ ضيف» — محتاج مادة واحدة على الأقل.',
          'Write the subject in the box above and press "+ Add"; at least one subject is needed.'), 'tj-subject-input');
      }
      if (billingType === 'lesson') {
        if (!num('tj-price-lesson') || !finalPrice(num('tj-price-lesson'), discValue('lesson'))) {
          return fail(t('اكتب سعر الحصة بالجنيه، أو غيّر طريقة الحساب لشهري أو بالترم.',
            'Write the price per lesson in EGP, or switch the way you charge to monthly or per term.'), 'tj-price-lesson');
        }
      } else if (billingType === 'month') {
        var monthPkgs = readPkgs('tj-month-pkgs');
        if (!monthPkgs.length) {
          return fail(t('ضيف باقة شهرية واحدة على الأقل: اسمها وسعرها، من زرار «+ ضيف باقة».',
            'Add at least one monthly package with its name and price.'), 'tj-month-add');
        }
        for (var mi = 0; mi < monthPkgs.length; mi += 1) {
          if (!monthPkgs[mi].name) return fail(t('الباقة رقم ' + (mi + 1) + ' من غير اسم. اكتب اسمها، مثلاً «٨ حصص».',
            'Package ' + (mi + 1) + ' has no name.'), 'tj-month-pkgs');
          if (!monthPkgs[mi].price) return fail(t('الباقة «' + monthPkgs[mi].name + '» من غير سعر. اكتب سعرها بالجنيه.',
            'The package "' + monthPkgs[mi].name + '" has no price.'), 'tj-month-pkgs');
        }
      } else {
        var from = val('tj-term-from'), to = val('tj-term-to');
        if (!from) return fail(t('اكتب تاريخ بداية الترم.', 'Write when the term starts.'), 'tj-term-from');
        if (!to) return fail(t('اكتب تاريخ نهاية الترم.', 'Write when the term ends.'), 'tj-term-to');
        if (from > to) return fail(t('تاريخ نهاية الترم قبل بدايته. ظبط التاريخين.', 'The term ends before it starts.'), 'tj-term-to');
        if (!num('tj-price-term') || !finalPrice(num('tj-price-term'), discValue('term'))) return fail(t('اكتب سعر الترم بالجنيه.', 'Write the price for the term.'), 'tj-price-term');
        var termPkgs = readPkgs('tj-term-pkgs');
        for (var ti = 0; ti < termPkgs.length; ti += 1) {
          if (!termPkgs[ti].name) return fail(t('باقة الترم رقم ' + (ti + 1) + ' من غير اسم.', 'Term package ' + (ti + 1) + ' has no name.'), 'tj-term-pkgs');
          if (!termPkgs[ti].price) return fail(t('باقة الترم «' + termPkgs[ti].name + '» من غير سعر.', 'Term package "' + termPkgs[ti].name + '" has no price.'), 'tj-term-pkgs');
        }
      }
    }
    if (step === 4) {
      if (!val('tj-bank') && !val('tj-instapay') && !val('tj-wallet') && !val('tj-fawry')) {
        return t('اكتب طريقة دفع واحدة على الأقل عشان طلبتك يحوّلوا عليها.', 'Write at least one payment method your students can use.');
      }
      if (val('tj-asst-phone') && !phoneOk(val('tj-asst-phone'))) return t('رقم المساعد مش صحيح، أو سيب الخانة فاضية.', 'The assistant number is not valid, or leave it empty.');
    }
    if (step === 5) {
      var slug = slugValue();
      if (slug.length < 3) return t('اكتب لينك من ٣ حروف على الأقل (حروف إنجليزي وأرقام وشرطات).', 'Write a link with at least 3 characters (letters, numbers, dashes).');
    }
    if (step === 6) {
      if (!planKey) return t('اختار الباقة.', 'Choose a package.');
      if (!authTok) return t('سجّل بجوجل الأول (الخطوة اللي فوق)، وبعدها اضغط فعّل.', 'Sign in with Google first (the step above), then press activate.');
    }
    return '';
  }


  /* ---------- sign in with Google, before anything else ---------- */

  function loadGis(cb) {
    if (window.google && google.accounts && google.accounts.id) { cb(); return; }
    if (gisLoading) return;
    gisLoading = true;
    var sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true; sc.defer = true;
    sc.onload = cb;
    document.head.appendChild(sc);
  }

  function takeSession(j) {
    if (!j || !j.access_token) return false;
    authTok = j.access_token;
    authRef = j.refresh_token || authRef;
    authUid = (j.user && j.user.id) || authUid;
    var um = (j.user && j.user.user_metadata) || {};
    authEmail = (j.user && j.user.email) || um.email || authEmail;
    authName = um.full_name || um.name || authName;
    try { localStorage.setItem(PEND_KEY, JSON.stringify({ tok: authTok, ref: authRef, uid: authUid,
      email: authEmail, name: authName })); } catch (e) {}
    return true;
  }

  function googleCredential(res) {
    if (!res || !res.credential) { showWarn(t('جوجل ما رجّعش بيانات. جرّب تاني.', 'Google did not return anything. Try again.')); return; }
    fetch(SB_URL + '/auth/v1/token?grant_type=id_token', {
      method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', id_token: res.credential })
    }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
      if (!takeSession(j)) {
        showWarn(t('الدخول بجوجل ما نجحش. جرّب تاني.', 'Signing in with Google did not work. Try again.'));
        return;
      }
      signedInBox();
    }).catch(function () {
      showWarn(t('مشكلة في الاتصال بجوجل. جرّب تاني.', 'Could not reach Google. Try again.'));
    });
  }

  function mountGoogle() {
    if (!GOOGLE_CLIENT_ID) return;
    loadGis(function () {
      var host = document.getElementById('tj-gsi');
      if (!host || !window.google || !google.accounts || !google.accounts.id) return;
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: googleCredential, ux_mode: 'popup', auto_select: false, prompt: 'select_account' });
      host.innerHTML = '';
      google.accounts.id.renderButton(host, { theme: 'filled_black', size: 'large', shape: 'pill',
        text: 'continue_with', locale: 'ar', width: 320 });
      var hint = document.getElementById('tj-gsi-wait');
      if (hint && host.querySelector('iframe, div[role=button]')) hint.hidden = true;
    });
  }

  /* what the Google session already proves: his email, and his name as a suggestion */
  function prefillFromGoogle() {
    var emailEl = document.getElementById('tj-google-email');
    if (!emailEl && authEmail) {
      var nameEl0 = document.getElementById('tj-name');
      if (nameEl0 && nameEl0.parentNode) {
        var box = document.createElement('div');
        box.className = 'field-block';
        box.innerHTML = '<label>' + t('الإيميل', 'Email') + '</label>' +
          '<p class="tj-note-line" style="margin:0"><b id="tj-google-email">' + authEmail + '</b></p>' +
          '<p class="tj-note-line">' + t('الإيميل اللي سجّلت بيه بجوجل، ومش بيتغير.',
            'The email you signed in with through Google; it does not change.') + '</p>';
        nameEl0.parentNode.parentNode.insertBefore(box, nameEl0.parentNode.nextSibling);
        emailEl = document.getElementById('tj-google-email');
      }
    }
    if (emailEl) emailEl.textContent = authEmail || '—';
    var ownerEl = document.getElementById('tj-owner-name');
    if (ownerEl && authName && !ownerEl.value.trim()) {
      ownerEl.value = authName;
      ownerEl.dataset.fromGoogle = '1';
    }
    renderSummary();
    syncAcctChip();
  }

  /* who is signed in, at the top of the page, with the way to change him */
  function syncAcctChip() {
    var box = document.getElementById('tj-acct');
    if (!box) return;
    if (!authEmail) { box.hidden = true; return; }
    var m = document.getElementById('tj-acct-mail');
    if (m) m.textContent = authEmail;
    box.hidden = false;
  }

  /* sign out for real: the pending session and the app session both go, and the
     next Google sign-in asks which account instead of reusing this one */
  function switchAccount() {
    try { localStorage.removeItem(PEND_KEY); } catch (e) {}
    try { localStorage.removeItem(SESS_KEY); } catch (e) {}
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) {}
    authTok = null; authRef = null; authUid = null; authEmail = ''; authName = '';
    location.hash = '#signin';
    location.reload();
  }

  /* If the page itself arrived from an old cache, it has no gate in its markup.
     Build one, so nobody ever lands on the form without signing in first. */
  function ensureGate() {
    if (document.getElementById('tj-gate')) return;
    var form = document.getElementById('tj-form');
    if (!form) return;
    var gate = document.createElement('div');
    gate.className = 'tj-gate';
    gate.id = 'tj-gate';
    gate.innerHTML =
      '<h2>' + t('ادخل بحساب جوجل', 'Sign in with Google') + '</h2>' +
      '<p class="start-hint">' + t('جوجل هو الطريقة الوحيدة للدخول. مفيش كلمة سر ولا كود على الموبايل. سجّل الأول، وبعدها بنكمّل بيانات نظامك.',
        'Google is the only way in. No password, no phone code. Sign in first, then we fill in your system\'s details.') + '</p>' +
      '<div id="tj-gsi" class="tj-gsi"></div>' +
      '<p class="tj-note-line" id="tj-gsi-who" hidden></p>' +
      '<p class="tj-note-line" id="tj-gsi-wait">' + t('لو زرار جوجل مش ظاهر، الدخول بيتظبط دلوقتي — جرّب تحديث الصفحة بعد شوية.',
        'If the Google button is not showing, sign-in is being set up; refresh in a moment.') + '</p>';
    form.parentNode.insertBefore(gate, form);
    var actions = document.querySelector('.start-actions');
    if (actions) actions.hidden = true;
    var summary = document.getElementById('tj-summary');
    if (summary) summary.hidden = true;
  }


  /* ---------- the way in without Google, and getting a lost password back ---------- */

  function altBox(which) {
    var box = document.getElementById('tj-email-box');
    if (box) box.hidden = which !== 'email';
    if (which === 'email' && box) {
      var e = document.getElementById('tj-ec-email');
      if (e) e.focus();
    }
  }

  function say(id, message) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  }

  /* a code on the email, then straight in. No password anywhere. */
  function emailCodeSend() {
    var em = val('tj-ec-email');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say('tj-ec-msg', t('اكتب إيميل صحيح.', 'Write a valid email.')); return; }
    if (!EMAIL_CODE_READY) {
      say('tj-ec-msg', t('إرسال الكود بالإيميل لسه مش متفعّل عندنا. ادخل بجوجل دلوقتي، أو كلّمنا على واتساب ونظبطها معاك.',
        'Sending the code by email is not switched on yet. Use Google for now, or message us on WhatsApp and we will sort it out.'));
      return;
    }
    say('tj-ec-msg', t('بنبعت الكود…', 'Sending the code…'));
    fetch(SB_URL + '/auth/v1/otp', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: em, create_user: true }) })
      .then(function (r) { return r.ok; })
      .then(function (ok) {
        if (!ok) { say('tj-ec-msg', t('مقدرناش نبعت الكود. اتأكد من الإيميل.', 'We could not send the code. Check the email.')); return; }
        say('tj-ec-msg', t('بعتنالك كود على ' + em, 'We sent a code to ' + em));
        var s2 = document.getElementById('tj-ec-step2');
        if (s2) s2.hidden = false;
        var c = document.getElementById('tj-ec-code');
        if (c) c.focus();
      })
      .catch(function () { say('tj-ec-msg', t('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  function emailCodeVerify() {
    var em = val('tj-ec-email'), code = val('tj-ec-code');
    if (!code) { say('tj-ec-msg', t('اكتب الكود اللي وصلك.', 'Write the code you received.')); return; }
    fetch(SB_URL + '/auth/v1/verify', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email: em, token: code }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (res) {
        if (!res.ok || !takeSession(res.body)) {
          say('tj-ec-msg', t('الكود غلط أو خلص وقته.', 'The code is wrong or has expired.')); return;
        }
        altBox('');
        signedInBox();
      })
      .catch(function () { say('tj-ec-msg', t('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  /* the way out of the wrong account: drop the session, keep what he typed,
     and put the chooser back in front of him */
  function switchAccount() {
    authTok = null; authUid = null; authRef = null; authEmail = ''; authName = '';
    try { localStorage.removeItem(PEND_KEY); } catch (e) {}
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) {}
    var gate = document.getElementById('tj-gate');
    var form = document.getElementById('tj-form');
    var actions = document.querySelector('.start-actions');
    var sw = document.getElementById('tj-switch-line');
    if (sw) sw.remove();
    if (gate) gate.hidden = false;
    if (form) form.hidden = true;
    if (actions) actions.hidden = true;
    mountGoogle();
    var g = document.getElementById('tj-gate');
    if (g) g.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function signedInBox() {
    var gate = document.getElementById('tj-gate');
    var form = document.getElementById('tj-form');
    var who = document.getElementById('tj-gsi-who');
    var me = document.getElementById('tj-gsi-me');
    var label = authEmail ? t('مسجّل بجوجل: ' + authEmail, 'Signed in with Google: ' + authEmail)
      : t('مسجّل بجوجل.', 'Signed in with Google.');
    if (who) { who.hidden = false; who.textContent = label; }
    if (who && !document.getElementById('tj-switch-line')) {
      var line = document.createElement('p');
      line.className = 'tj-note-line';
      line.id = 'tj-switch-line';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = t('مش الحساب ده؟ غيّر الحساب', 'Not this account? Use another one');
      btn.style.cssText = 'background:none;border:0;padding:0;font:inherit;color:#9fb2d6;text-decoration:underline;text-underline-offset:3px;cursor:pointer';
      btn.addEventListener('click', switchAccount);
      line.appendChild(btn);
      who.parentNode.insertBefore(line, who.nextSibling);
    }
    if (me) { me.hidden = false; me.textContent = label; }
    var actions = document.querySelector('.start-actions');
    if (gate) gate.hidden = true;
    if (form) form.hidden = false;
    if (actions) actions.hidden = false;
    prefillFromGoogle();
  }

  function showWarn(message) {
    warn.textContent = message;
    warn.hidden = false;
    warn.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function show(index) {
    current = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, i) { step.hidden = i !== current; });
    dots.forEach(function (dot, i) {
      dot.classList.toggle('on', i === current);
      dot.classList.toggle('done', i < current);
    });
    var bar = $('tj-progress');
    if (bar) bar.style.width = Math.round(((current + 1) / steps.length) * 100) + '%';
    backBtn.hidden = current === 0;
    nextBtn.hidden = current === steps.length - 1;
    sendBtn.hidden = current !== steps.length - 1;
    warn.hidden = true;
    if (current === steps.length - 1) { paintPlans(); renderReview(); }
    renderSummary();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- submit ---------- */

  function buildData(plan, trialEnd) {
    var edu = val('tj-edu');
    var monthPkgs = readPkgs('tj-month-pkgs');
    var termPkgs = readPkgs('tj-term-pkgs');
    return {
      v: 1,
      fromMainSite: true,
      ownerName: val('tj-owner-name'),
      ownerPhone: phoneValue('tj-owner-phone', 'tj-owner-cc').e164,
      ownerCountry: phoneValue('tj-owner-phone', 'tj-owner-cc').country,
      name: val('tj-name'),
      desc: val('tj-desc'),
      hours: hoursSummary(),
      hoursGrid: readHours(),
      educationType: edu,
      logo: images.logo,
      photo: images.photo,
      cover: images.cover,
      bio: val('tj-bio'),
      years: val('tj-years'),
      teamRole: val('tj-team'),
      subjects: subjects.slice(),
      grades: grades.slice(),
      pay: {
        model: billingType === 'month' ? 'monthly' : (billingType === 'term' ? 'term' : 'perLesson'),
        billingType: billingType,
        perLesson: billingType === 'lesson' ? finalPrice(num('tj-price-lesson'), discValue('lesson')) : 0,
        perLessonList: billingType === 'lesson' ? num('tj-price-lesson') : 0,
        perLessonDiscount: billingType === 'lesson' ? discValue('lesson') : 0,
        packages: billingType === 'month' ? monthPkgs : [],
        term: { from: val('tj-term-from'), to: val('tj-term-to'),
          price: finalPrice(num('tj-price-term'), discValue('term')),
          list: num('tj-price-term'), discount: discValue('term'), packages: termPkgs }
      },
      collect: {
        bank: { v: val('tj-bank'), holder: val('tj-name') },
        instapay: { v: val('tj-instapay'), holder: val('tj-name') },
        wallet: { v: val('tj-wallet'), holder: val('tj-name') },
        fawry: { code: val('tj-fawry'), holder: val('tj-name') }
      },
      phone: phoneValue('tj-phone', 'tj-cc').e164,
      phoneCountry: phoneValue('tj-phone', 'tj-cc').country,
      showPhone: false,
      assistant: { name: val('tj-asst-name'), phone: digits(val('tj-asst-phone')) },
      colors: { primary: val('tj-color-primary'), accent: val('tj-color-accent') },
      social: {
        facebook: val('tj-fb'), instagram: val('tj-ig'),
        tiktok: val('tj-tiktok'), whatsapp: digits(val('tj-wa'))
      },
      slug: slugValue(),
      websiteUrl: location.origin + APP + '#/t/' + slugValue(),
      /* which package he asked for, for display only. Whether the subscription
         is active, and until when, is decided by the database
         (rpc teacher_entitlement / v_subscriptions) and never by this page. */
      plan: { key: plan.key, price: plan.price, cap: plan.cap, requested: true },
      createdAt: new Date().toISOString()
    };
  }

  function submit() {
    if (sending) return;
    for (var s = 0; s < steps.length; s += 1) {
      var problem = validate(s);
      if (problem) { show(s); showWarn(problem); focusError(); return; }
    }

    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = t('بنجهّز نظامك…', 'Setting your system up…');

    var phoneInfo = phoneValue('tj-phone', 'tj-cc');
    var phone = digits(val('tj-phone')).replace(/^0+/, '');
    phone = phoneInfo.ok ? '0' + phone : digits(val('tj-phone'));
    var plan = plans.filter(function (p) { return p.key === planKey; })[0] || plans[0];
    var slug = slugValue();
    var id = uuid();
    var trialEnd = new Date(Date.now() + 7 * 86400000).toISOString();

    if (!authTok) {
      showWarn(t('سجّل بجوجل الأول، وبعدها اضغط فعّل.', 'Sign in with Google first, then press activate.'));
      resetSend();
      return;
    }
    (function () {
      var tok = authTok;
      var uid = authUid;
      return sb('/rest/v1/teachers?select=id,slug&user_id=eq.' + uid, 'GET', null, tok).then(function (mine) {
        if (mine.ok && Array.isArray(mine.body) && mine.body.length) {
          showWarn(t('الإيميل ده عليه حساب بالفعل، والحساب الواحد بيبقى لنظام واحد. فتحنالك نظامك الموجود بدل ما نعمل واحد تاني.',
            'That email already has an account, and one account is one system. We opened your existing system instead of making a second one.'));
          try {
            localStorage.setItem(SESS_KEY, JSON.stringify({ role: 'teacher', id: mine.body[0].id, tok: tok, uid: uid, ref: authRef || null }));
            setTimeout(function () { location.href = APP + '#/teacher/overview'; }, 1200);
          } catch (e) {}
          return null;
        }
        return sb('/rest/v1/public_teachers?select=slug&slug=eq.' + encodeURIComponent(slug)).then(function (taken) {
        if (taken.ok && Array.isArray(taken.body) && taken.body.length) {
          slug = slug + '-' + phone.slice(-4);
        }
        var data = buildData(plan, trialEnd);
        data.slug = slug;
        data.websiteUrl = location.origin + APP + '#/t/' + slug;

        var row = {
          id: id, user_id: uid,
          name: val('tj-name'),
          phone: phone,
          subject: subjects.join(' · '),
          slug: slug,
          bio: val('tj-bio'),
          years: String(val('tj-years')),
          stage_label: val('tj-edu'),
          email: authEmail || '',
          hours: readHours(),
          whatsapp: digits(val('tj-whatsapp')),
          contact_phone: null,
          powered_by_hidden: false,
          plan: String(plan.price),
          data: data
        };

        return sb('/rest/v1/teachers', 'POST', [row], tok, { Prefer: 'return=representation' }).then(function (ins) {
          if (!ins.ok) {
            showWarn(t('الحساب اتعمل بس البيانات ما اتحفظتش: ' + ((ins.body && (ins.body.message || ins.body.hint)) || ''),
              'The account was created but the details did not save: ' + ((ins.body && (ins.body.message || ins.body.hint)) || '')));
            resetSend();
            return null;
          }

          /* one stage, so the dashboard can publish a first lesson right away */
          var stageNames = grades.length ? grades : [val('tj-edu')];
          var stageRows = stageNames.filter(Boolean).map(function (n, i) { return { teacher_id: id, name: n, sort_order: i }; });
          return sb('/rest/v1/stages', 'POST', stageRows, tok).then(function () {
            /* the subscription request the owner console reads */
            return sb('/rest/v1/rpc/start_request', 'POST', {
              p_system: 'teachers',
              p_plan_id: plan.id,
              p_name: val('tj-name'),
              p_contact: phone,
              p_email: null,
              p_data: { slug: slug, source: 'main-site', trial_ends_at: trialEnd }
            }, tok).then(function () {
              finish(id, tok, uid, slug, plan);
              return null;
            });
          });
        });
      });
      });
    })().catch(function (e) {
      showWarn(t('حصلت مشكلة في الاتصال. جرّب تاني.', 'Something went wrong with the connection. Try again.') + ' ' + String(e).slice(0, 80));
      resetSend();
    });
  }

  function resetSend() {
    sending = false;
    sendBtn.disabled = false;
    sendBtn.textContent = t('فعّل وافتح نظامي', 'Activate and open my system');
  }

  function finish(id, tok, uid, slug, plan) {
    try { localStorage.removeItem(PEND_KEY); } catch (e) {}
    try {
      localStorage.setItem(SESS_KEY, JSON.stringify({ role: 'teacher', id: id, tok: tok, uid: uid,
        ref: authRef || null }));
    } catch (e) { /* private mode: he can still log in with his number and password */ }

    /* read the subscription the server just opened for him, not one this page made up */
    var trialEnd = '';
    sb('/rest/v1/rpc/teacher_entitlement', 'POST', {}, tok).then(function (r) {
      var ent = (r.ok && r.body) || {};
      trialEnd = ent.trial_ends_at ? new Date(ent.trial_ends_at) : null;
      paintDone(plan, trialEnd, slug);
    }).catch(function () { paintDone(plan, null, slug); });
  }

  function paintDone(plan, trialEnd, slug) {

    var target = APP + '#/teacher/overview';
    form.hidden = true;
    document.querySelector('.start-actions').hidden = true;
    summaryBox.hidden = true;
    doneBox.hidden = false;
    var until = trialEnd && !isNaN(trialEnd)
      ? trialEnd.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'long' })
      : '';
    $('tj-done-body').textContent = t(
      'اشتراكك بدأ بتجربة مجانية ٧ أيام على باقة ' + plan.cap + ' ' + capAr() + (until ? ' لحد ' + until : '') +
        '. التجربة مش دفع، وبعدها بنبعتلك طريقة التجديد. بنفتحلك نظامك دلوقتي، وهتلاقي فيه حصصك وطلبك ومدفوعاتك. صفحتك للعملاء على اللينك اللي تحت.',
      'Your subscription started with a free 7-day trial on the ' + plan.cap + '-' + (capEn() === 'students' ? 'student' : 'customer') + ' package' + (until ? ', until ' + until : '') +
        '. A trial is not a payment; we send you the renewal details before it ends. Opening your system now, with your lessons, students and payments. Your customer page is on the link below.'
    );
    $('tj-done-open').href = target;
    $('tj-done-page').href = APP + '#/t/' + slug;
    window.setTimeout(function () { location.href = target; }, 1400);
  }

  /* ---------- wiring ---------- */

  paintHoursGrid();
  wireImage('tj-logo', 'logo', 320, 320, true);
  wireImage('tj-photo', 'photo', 560, 560, false);
  wireImage('tj-cover', 'cover', 1200, 675, false);

  paintSubjects();
  paintSwatches();
  paintSlug();

  $('tj-subject-add').addEventListener('click', function () {
    addSubject(val('tj-subject-input'));
    $('tj-subject-input').value = '';
    $('tj-subject-input').focus();
  });
  $('tj-subject-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('tj-subject-add').click(); }
  });

  form.addEventListener('click', function (e) {
    var del = e.target.closest('[data-subject-del]');
    if (del) { subjects.splice(Number(del.getAttribute('data-subject-del')), 1); paintSubjects(); renderSummary(); return; }
    var preset = e.target.closest('[data-preset]');
    if (preset) {
      var pair = PRESETS[Number(preset.getAttribute('data-preset'))];
      $('tj-color-primary').value = pair[0];
      $('tj-color-accent').value = pair[1];
      Array.prototype.forEach.call(document.querySelectorAll('.tj-swatch'), function (b) { b.classList.remove('on'); });
      preset.classList.add('on');
      renderSummary();
      return;
    }
    var goto = e.target.closest('[data-goto]');
    if (goto) { show(Number(goto.getAttribute('data-goto'))); return; }
    var planCard = e.target.closest('.tj-plan');
    if (planCard) {
      var input = planCard.querySelector('input');
      if (input) {
        planKey = input.value;
        Array.prototype.forEach.call(document.querySelectorAll('.tj-plan'), function (c) { c.classList.remove('on'); });
        planCard.classList.add('on');
      }
    }
  });

  form.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-disc-toggle')) paintDiscRows();
    if (e.target && e.target.classList && e.target.classList.contains('pkg-disc-on')) paintPkgRow(e.target.closest('.pkg-row'));
  });

  form.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'tj-slug') { slugTouched = true; paintSlug(); }
    if (e.target && (e.target.id === 'tj-price-lesson' || e.target.id === 'tj-disc-pct-lesson')) paintDiscFinal('lesson');
    if (e.target && (e.target.id === 'tj-price-term' || e.target.id === 'tj-disc-pct-term')) paintDiscFinal('term');
    if (e.target && e.target.closest && e.target.closest('.pkg-row')) paintPkgRow(e.target.closest('.pkg-row'));
    if (e.target && e.target.id === 'tj-name') autoSlug();
    renderSummary();
  });

  nextBtn.addEventListener('click', function () {
    var problem = validate(current);
    if (problem) { showWarn(problem); focusError(); return; }
    show(current + 1);
  });

  backBtn.addEventListener('click', function () { show(current - 1); });

  sendBtn.addEventListener('click', submit);

  loadPlans().then(function (list) {
    if (list && list.length) plans = list;
    paintPlans();
  });

  /* a session handed over from the teacher app means he already signed in there */
  try {
    var pend = JSON.parse(localStorage.getItem(PEND_KEY) || 'null');
    if (pend && pend.tok) {
      authTok = pend.tok; authRef = pend.ref || null; authUid = pend.uid || null;
      authEmail = pend.email || ''; authName = pend.name || '';
    }
  } catch (e) { /* nothing pending */ }
  paintService();
  initCountryPickers();
  initBilling();
  initGrades();
  ensureGate();
  /* delegated, so it works no matter when the boxes are drawn or redrawn */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('#tj-alt-email, #tj-ec-send, #tj-ec-go, #tj-acct-switch') : null;
    if (!el) return;
    if (el.id === 'tj-alt-email') altBox('email');
    else if (el.id === 'tj-ec-send') emailCodeSend();
    else if (el.id === 'tj-ec-go') emailCodeVerify();
    else if (el.id === 'tj-acct-switch') switchAccount();
  });
  if (authTok) { signedInBox(); syncAcctChip(); } else {
    var f0 = document.getElementById('tj-form');
    if (f0) f0.hidden = true;
    var a0 = document.querySelector('.start-actions');
    if (a0) a0.hidden = true;
    mountGoogle();
  }

  try {
    if (new URLSearchParams(location.search).get('diag') === '1') {
      window.__tjShow = show;
      window.__tjState = function () { return { step: current, billing: billingType, subjects: subjects.slice() }; };
    }
  } catch (e) {}

  show(0);
})();
