/* ==========================================================================
   sahlahaly — the setup wizard a buyer fills on the website
   --------------------------------------------------------------------------
   Seven steps, then one call to the booking system that creates the business,
   the owner account, the settings, the working hours, the first service and the
   published website, and hands back a one-time link that signs the new owner in.
   The booking system owns all validation; this file only catches the obvious
   mistakes before the call so nobody waits for a round trip to learn he forgot
   his password.
   ========================================================================== */
(function () {
  var API = 'https://sahlahaly-booking.vercel.app/api/public/signup';

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  function lang() {
    return (document.documentElement.lang || 'ar').indexOf('en') === 0 ? 'en' : 'ar';
  }
  function t(ar, en) {
    return lang() === 'en' ? en : ar;
  }
  function arNum(value) {
    return String(value).replace(/[0-9]/g, function (d) { return AR_DIGITS[Number(d)]; });
  }
  function clockLabel(value) {
    var parts = String(value).split(':');
    var hour = Number(parts[0]);
    var minute = parts[1] || '00';
    if (lang() === 'en') {
      var suffixEn = hour < 12 ? 'AM' : 'PM';
      var h12en = hour % 12 === 0 ? 12 : hour % 12;
      return h12en + ':' + minute + ' ' + suffixEn;
    }
    var suffix = hour < 12 ? 'ص' : 'م';
    var h12 = hour % 12 === 0 ? 12 : hour % 12;
    return arNum(h12) + (minute === '00' ? '' : ':' + arNum(Number(minute))) + ' ' + suffix;
  }

  var TIMES = [];
  for (var i = 0; i < 48; i += 1) {
    var minutes = i * 30;
    TIMES.push(
      String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
    );
  }

  var WEEKDAYS = [
    { ar: 'الأحد', en: 'Sunday' },
    { ar: 'الاثنين', en: 'Monday' },
    { ar: 'الثلاثاء', en: 'Tuesday' },
    { ar: 'الأربعاء', en: 'Wednesday' },
    { ar: 'الخميس', en: 'Thursday' },
    { ar: 'الجمعة', en: 'Friday' },
    { ar: 'السبت', en: 'Saturday' }
  ];

  function timeOptions(selected, allowEmpty) {
    var html = allowEmpty
      ? '<option value="">' + t('بدون', 'None') + '</option>'
      : '';
    TIMES.forEach(function (time) {
      html +=
        '<option value="' + time + '"' + (time === selected ? ' selected' : '') + '>' +
        clockLabel(time) +
        '</option>';
    });
    return html;
  }

  var form = document.getElementById('setup-form');
  var steps = Array.prototype.slice.call(form.querySelectorAll('.start-step'));
  var dots = Array.prototype.slice.call(document.querySelectorAll('#setup-dots > span'));
  var warn = document.getElementById('setup-warn');
  var backBtn = document.getElementById('setup-back');
  var nextBtn = document.getElementById('setup-next');
  var sendBtn = document.getElementById('setup-send');
  var doneBox = document.getElementById('setup-done');
  var doneBody = document.getElementById('setup-done-body');
  var doneOpen = document.getElementById('setup-done-open');
  var current = 0;
  var sending = false;

  /* ---------- working hours ---------- */
  function buildHours() {
    var box = document.getElementById('setup-hours');
    box.innerHTML = WEEKDAYS.map(function (day, weekday) {
      var open = weekday !== 5;
      return (
        '<div class="field-block" style="border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:12px 14px">' +
          '<div style="display:flex;align-items:center;gap:10px">' +
            '<input type="checkbox" class="h-open" data-weekday="' + weekday + '"' + (open ? ' checked' : '') + ' />' +
            '<b style="font-weight:600">' + (lang() === 'en' ? day.en : day.ar) + '</b>' +
          '</div>' +
          '<div class="h-times" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px' + (open ? '' : ';display:none') + '">' +
            '<select class="h-from" data-weekday="' + weekday + '" style="width:auto">' + timeOptions(weekday === 6 ? '10:00' : '09:00', false) + '</select>' +
            '<span style="font-size:.82rem;color:rgba(214,224,244,.7)">' + t('إلى', 'to') + '</span>' +
            '<select class="h-to" data-weekday="' + weekday + '" style="width:auto">' + timeOptions(weekday === 6 ? '16:00' : '18:00', false) + '</select>' +
            '<span style="font-size:.82rem;color:rgba(214,224,244,.7);margin-inline-start:8px">' + t('راحة', 'Break') + '</span>' +
            '<select class="h-b1" data-weekday="' + weekday + '" style="width:auto">' + timeOptions(weekday === 6 ? '' : '13:00', true) + '</select>' +
            '<span style="font-size:.82rem;color:rgba(214,224,244,.7)">' + t('إلى', 'to') + '</span>' +
            '<select class="h-b2" data-weekday="' + weekday + '" style="width:auto">' + timeOptions(weekday === 6 ? '' : '14:00', true) + '</select>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    box.querySelectorAll('.h-open').forEach(function (box_) {
      box_.addEventListener('change', function () {
        var row = box_.closest('.field-block').querySelector('.h-times');
        row.style.display = box_.checked ? 'flex' : 'none';
      });
    });
  }

  /* ---------- service windows ---------- */
  var MONTHS = [
    { ar: 'يناير', en: 'January' }, { ar: 'فبراير', en: 'February' }, { ar: 'مارس', en: 'March' },
    { ar: 'أبريل', en: 'April' }, { ar: 'مايو', en: 'May' }, { ar: 'يونيو', en: 'June' },
    { ar: 'يوليو', en: 'July' }, { ar: 'أغسطس', en: 'August' }, { ar: 'سبتمبر', en: 'September' },
    { ar: 'أكتوبر', en: 'October' }, { ar: 'نوفمبر', en: 'November' }, { ar: 'ديسمبر', en: 'December' }
  ];

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  // Arabic day / month / year selects, kept in a hidden ISO field for the API.
  function buildDateFields() {
    var thisYear = new Date().getFullYear();
    var years = [thisYear, thisYear + 1, thisYear + 2];
    document.querySelectorAll('[data-date-for]').forEach(function (host) {
      var id = host.getAttribute('data-date-for');
      var days = '';
      for (var day = 1; day <= 31; day += 1) {
        days += '<option value="' + pad2(day) + '">' + arNum(day) + '</option>';
      }
      host.innerHTML =
        '<select class="d-day" aria-label="' + t('اليوم', 'Day') + '"><option value="">' + t('يوم', 'Day') + '</option>' + days + '</select>' +
        '<select class="d-month" aria-label="' + t('الشهر', 'Month') + '"><option value="">' + t('شهر', 'Month') + '</option>' +
          MONTHS.map(function (month, index) {
            return '<option value="' + pad2(index + 1) + '">' + (lang() === 'en' ? month.en : month.ar) + '</option>';
          }).join('') +
        '</select>' +
        '<select class="d-year" aria-label="' + t('السنة', 'Year') + '"><option value="">' + t('سنة', 'Year') + '</option>' +
          years.map(function (year) {
            return '<option value="' + year + '">' + arNum(year) + '</option>';
          }).join('') +
        '</select>';
      host.addEventListener('change', function () { composeDate(host, id); });
    });
  }

  function dateRangeLabel(from, to) {
    function one(value) {
      if (!value) return '';
      var parts = String(value).split('-');
      var month = MONTHS[Number(parts[1]) - 1];
      var day = arNum(Number(parts[2]));
      var year = arNum(parts[0]);
      return lang() === 'en'
        ? month.en + ' ' + Number(parts[2]) + ', ' + parts[0]
        : day + ' ' + month.ar + ' ' + year;
    }
    if (from && to) return one(from) + ' – ' + one(to);
    if (from) return t('من ', 'from ') + one(from);
    return t('لحد ', 'until ') + one(to);
  }

  function composeDate(host, id) {
    var day = host.querySelector('.d-day').value;
    var month = host.querySelector('.d-month').value;
    var year = host.querySelector('.d-year').value;
    var field = document.getElementById(id);
    if (!field) return;
    field.value = day && month && year ? year + '-' + month + '-' + day : '';
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function buildWindows() {
    var box = document.getElementById('setup-windows');
    box.innerHTML = [0, 1].map(function (index) {
      return (
        '<div class="field-block" style="border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:12px 14px">' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
            '<select class="w-from" style="width:auto">' + timeOptions(index === 0 ? '10:00' : '', true) + '</select>' +
            '<span style="font-size:.82rem;color:rgba(214,224,244,.7)">' + t('إلى', 'to') + '</span>' +
            '<select class="w-to" style="width:auto">' + timeOptions(index === 0 ? '12:00' : '', true) + '</select>' +
            '<input class="w-cap" type="number" min="1" max="999" value="3" style="width:96px" />' +
            '<span style="font-size:.82rem;color:rgba(214,224,244,.7)">' + t('أشخاص', 'people') + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  /* ---------- read the form ---------- */
  function value(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  }
  function checked(id) {
    var el = document.getElementById(id);
    return el ? Boolean(el.checked) : false;
  }

  function collect() {
    var hours = WEEKDAYS.map(function (_, weekday) {
      var openBox = form.querySelector('.h-open[data-weekday="' + weekday + '"]');
      var isOpen = openBox ? openBox.checked : false;
      var from = form.querySelector('.h-from[data-weekday="' + weekday + '"]');
      var to = form.querySelector('.h-to[data-weekday="' + weekday + '"]');
      var b1 = form.querySelector('.h-b1[data-weekday="' + weekday + '"]');
      var b2 = form.querySelector('.h-b2[data-weekday="' + weekday + '"]');
      return {
        weekday: weekday,
        isOpen: isOpen,
        opensAt: from ? from.value : '09:00',
        closesAt: to ? to.value : '18:00',
        breakStart: b1 ? b1.value : '',
        breakEnd: b2 ? b2.value : ''
      };
    });

    var windows = Array.prototype.slice.call(document.querySelectorAll('#setup-windows .w-from')).map(function (fromBox) {
      var row = fromBox.closest('.field-block');
      var toBox = row.querySelector('.w-to');
      var capBox = row.querySelector('.w-cap');
      if (!fromBox.value || !toBox.value) return null;
      return {
        startsAt: fromBox.value,
        endsAt: toBox.value,
        capacity: Number(capBox.value || 1)
      };
    }).filter(Boolean);

    var payments = [];
    if (value('pay-label')) {
      payments.push({ kind: 'instapay', label: value('pay-label'), handle: value('pay-handle') });
    }

    return {
      owner: { name: value('acc-name'), email: value('acc-email'), password: document.getElementById('acc-pass').value },
      business: {
        name: value('biz-name'),
        type: value('biz-type'),
        description: value('biz-desc'),
        phone: value('biz-phone'),
        whatsapp: value('biz-whatsapp'),
        city: value('biz-city'),
        address: value('biz-address'),
        country: 'مصر'
      },
      booking: {
        requiresApproval: value('book-approval') === 'manual',
        confirmationMethod: value('book-confirm'),
        minNoticeMin: Number(value('book-notice') || 60),
        maxAdvanceDays: Number(value('book-advance') || 90),
        cancellationWindowHours: Number(value('book-cancel') || 24),
        currency: value('book-currency') || 'EGP',
        timezone: 'Africa/Cairo',
        allowGuestBookings: checked('book-guest'),
        requirePhone: checked('book-phone'),
        requireEmail: checked('book-email'),
        allowNotes: checked('book-notes'),
        waitingList: checked('book-wait')
      },
      hours: hours,
      service: {
        name: value('svc-name'),
        price: Number(value('svc-price') || 0),
        durationMin: Number(value('svc-duration') || 60),
        availableFrom: value('svc-from'),
        availableTo: value('svc-to'),
        windows: windows
      },
      payments: payments,
      website: {
        title: value('site-title') || value('biz-name'),
        tagline: value('site-tagline'),
        description: value('site-desc'),
        slug: value('site-slug'),
        brandColor: value('site-color') || '#20d9b4',
        publish: checked('site-publish')
      }
    };
  }

  /* ---------- validation ---------- */
  function validate(step) {
    if (step === 0) {
      if (value('acc-name').length < 2) return t('اكتب اسمك.', 'Write your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value('acc-email'))) return t('الإيميل مش صحيح.', 'That email is not valid.');
      var pass = document.getElementById('acc-pass').value;
      if (pass.length < 8 || !/[a-zA-Z\u0600-\u06FF]/.test(pass) || !/[0-9]/.test(pass)) {
        return t('كلمة السر لازم ٨ حروف على الأقل وفيها حرف ورقم.', 'The password needs 8 characters, with a letter and a number.');
      }
      if (pass !== document.getElementById('acc-pass2').value) return t('كلمة السر والتأكيد مش زي بعض.', 'The two passwords do not match.');
    }
    if (step === 1 && value('biz-name').length < 2) return t('اكتب اسم النشاط.', 'Write the business name.');
    if (step === 4) {
      if (value('svc-name').length < 2) return t('اكتب اسم أول خدمة عندك.', 'Write the name of your first service.');
      var from = value('svc-from');
      var to = value('svc-to');
      if (from && to && to < from) return t('تاريخ النهاية قبل البداية.', 'The end date is before the start date.');
    }
    return '';
  }

  /* ---------- the summary under the form ---------- */
  function renderSummary() {
    var box = document.getElementById('setup-summary');
    var grid = document.getElementById('setup-summary-grid');
    if (!box || !grid) return;
    var data = collect();
    var rows = [];

    rows.push([t('الاسم', 'Name'), data.owner.name || '—']);
    rows.push([t('الإيميل', 'Email'), data.owner.email || '—']);
    if (current >= 1) {
      rows.push([t('النشاط', 'Business'), data.business.name || '—']);
      if (data.business.type) rows.push([t('النوع', 'Type'), data.business.type]);
      if (data.business.city) rows.push([t('المدينة', 'City'), data.business.city]);
    }
    if (current >= 2) {
      rows.push([t('التأكيد', 'Confirmation'), data.booking.requiresApproval ? t('موافقة يدوية', 'I approve') : t('تلقائي', 'Automatic')]);
      rows.push([t('العملة', 'Currency'), data.booking.currency]);
    }
    if (current >= 3) {
      var openDays = data.hours.filter(function (row) { return row.isOpen; });
      rows.push([
        t('أيام مفتوحة', 'Open days'),
        t(arNum(openDays.length) + ' من ٧', openDays.length + ' of 7')
      ]);
    }
    if (current >= 4 && data.service.name) {
      rows.push([t('الخدمة', 'Service'), data.service.name]);
      rows.push([t('السعر', 'Price'), arNum(data.service.price) + ' ' + data.booking.currency]);
      if (data.service.availableFrom || data.service.availableTo) {
        rows.push([t('متاحة', 'Available'), dateRangeLabel(data.service.availableFrom, data.service.availableTo)]);
      }
      if (data.service.windows.length) {
        rows.push([
          t('المواعيد', 'Windows'),
          data.service.windows.map(function (row) {
            return clockLabel(row.startsAt) + ' – ' + clockLabel(row.endsAt);
          }).join('، ')
        ]);
      }
    }
    if (current >= 5) {
      var slug = (data.website.slug || '').trim();
      rows.push([
        t('لينك موقعك', 'Your site'),
        slug ? 'sahlahaly-booking.vercel.app/book/' + slug : t('بيتولد تلقائي', 'automatic')
      ]);
    }

    grid.innerHTML = rows.map(function (row) {
      return '<div><span>' + row[0] + '</span><b dir="auto">' + row[1] + '</b></div>';
    }).join('');
    box.hidden = current === steps.length - 1 || rows.length === 0;
  }

  /* ---------- review ---------- */
  function renderReview() {
    var data = collect();
    var openDays = data.hours.filter(function (row) { return row.isOpen; });
    var hoursText = openDays.length
      ? openDays.map(function (row) {
          var day = lang() === 'en' ? WEEKDAYS[row.weekday].en : WEEKDAYS[row.weekday].ar;
          return day + ' ' + clockLabel(row.opensAt) + ' – ' + clockLabel(row.closesAt);
        }).join('، ')
      : t('مفيش أيام مفتوحة', 'No open days');

    var windowsText = data.service.windows.length
      ? data.service.windows.map(function (row) {
          return clockLabel(row.startsAt) + ' – ' + clockLabel(row.endsAt) + ' · ' + t(arNum(row.capacity) + ' أشخاص', row.capacity + ' people');
        }).join('، ')
      : t('بدون مواعيد نافذة', 'No windows');

    var rows = [
      {
        title: t('الحساب', 'Account'),
        value: data.owner.name + ' · ' + data.owner.email,
        step: 0
      },
      {
        title: t('النشاط', 'Business'),
        value: [data.business.name, data.business.type, data.business.city].filter(Boolean).join(' · ') || '—',
        step: 1
      },
      {
        title: t('الحجز', 'Booking'),
        value:
          (data.booking.requiresApproval ? t('موافقة يدوية', 'I approve each booking') : t('تأكيد تلقائي', 'Confirms itself')) +
          ' · ' + data.booking.currency,
        step: 2
      },
      { title: t('المواعيد', 'Hours'), value: hoursText, step: 3 },
      {
        title: t('الخدمة', 'Service'),
        value: data.service.name + ' · ' + windowsText,
        step: 4
      },
      {
        title: t('الموقع', 'Website'),
        value: (data.website.title || data.business.name) + ' · ' + (data.website.slug || t('لينك تلقائي', 'automatic link')),
        step: 5
      }
    ];

    var box = document.getElementById('setup-review');
    box.innerHTML = rows.map(function (row) {
      return (
        '<div class="field-block" style="border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:12px 14px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px">' +
          '<div><div style="font-size:.76rem;color:rgba(214,224,244,.6)">' + row.title + '</div>' +
          '<div style="margin-top:4px;font-size:.9rem">' + row.value + '</div></div>' +
          '<button type="button" data-goto="' + row.step + '" style="flex-shrink:0;font-size:.78rem;background:none;border:0;padding:0;color:#8fb6ff;font:inherit;cursor:pointer">' + t('تعديل', 'Edit') + '</button>' +
        '</div>'
      );
    }).join('');

    box.querySelectorAll('[data-goto]').forEach(function (button) {
      button.addEventListener('click', function () {
        show(Number(button.getAttribute('data-goto')));
      });
    });
  }

  /* ---------- steps ---------- */
  function show(index) {
    current = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, i) {
      step.hidden = i !== current;
    });
    dots.forEach(function (dot, i) {
      dot.classList.toggle('on', i === current);
      dot.classList.toggle('done', i < current);
    });
    var bar = document.getElementById('setup-progress');
    if (bar) bar.style.width = Math.round(((current + 1) / steps.length) * 100) + '%';
    backBtn.hidden = current === 0;
    nextBtn.hidden = current === steps.length - 1;
    sendBtn.hidden = current !== steps.length - 1;
    warn.hidden = true;
    if (current === steps.length - 1) renderReview();
    renderSummary();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showWarn(message) {
    warn.textContent = message;
    warn.hidden = false;
    warn.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  nextBtn.addEventListener('click', function () {
    var problem = validate(current);
    if (problem) {
      showWarn(problem);
      return;
    }
    if (current === 1) {
      var title = document.getElementById('site-title');
      if (title && !title.value) title.value = value('biz-name');
    }
    show(current + 1);
  });

  backBtn.addEventListener('click', function () {
    show(current - 1);
  });

  sendBtn.addEventListener('click', function () {
    if (sending) return;
    for (var step = 0; step < steps.length - 1; step += 1) {
      var problem = validate(step);
      if (problem) {
        show(step);
        showWarn(problem);
        return;
      }
    }

    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = t('بنجهّز نظامك…', 'Setting your system up…');

    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(collect())
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return { status: response.status, data: data };
        });
      })
      .then(function (result) {
        var data = result.data || {};
        if (!result.status || result.status >= 400 || !data.ok) {
          sending = false;
          sendBtn.disabled = false;
          sendBtn.textContent = t('أنشئ نظامي', 'Create my system');
          showWarn(data.message || t('حصلت مشكلة. جرّب تاني.', 'Something went wrong. Try again.'));
          return;
        }
        form.hidden = true;
        document.querySelector('.start-actions').hidden = true;
        doneBox.hidden = false;
        doneBody.textContent = t(
          'حسابك وموقعك جاهزين. بندخّلك على نظامك دلوقتي…',
          'Your account and website are ready. Taking you into your system…'
        );
        doneOpen.href = data.siteUrl || '#';
        window.location.href = data.redirectUrl;
      })
      .catch(function () {
        sending = false;
        sendBtn.disabled = false;
        sendBtn.textContent = t('أنشئ نظامي', 'Create my system');
        showWarn(t('مش قادرين نوصل للنظام دلوقتي. جرّب تاني.', 'We could not reach the system. Try again.'));
      });
  });

  buildHours();
  buildDateFields();
  buildWindows();
  show(0);

  // Keep the summary honest while he types.
  var summaryTimer = null;
  form.addEventListener('input', function () {
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(renderSummary, 250);
  });
  form.addEventListener('change', function () { renderSummary(); });
})();
