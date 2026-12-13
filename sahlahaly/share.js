/* سهلها لي — مشاركة واتساب. wa.me بدون أي API مدفوع. */
(function () {
  window.waShare = function (text, url) {
    url = url || location.href;
    text = text || document.title;
    var full = text + '\n' + url;
    try {
      if (navigator.share) { navigator.share({ title: document.title, text: text, url: url })['catch'](function () {}); return false; }
    } catch (e) {}
    window.open('https://wa.me/?text=' + encodeURIComponent(full), 'wa', 'width=640,height=680,noopener');
    return false;
  };
  window.waButton = function (label, text, url, style) {
    var b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" style="vertical-align:-3px;margin-inline-end:5px"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15c-1.5 0-2.97-.4-4.25-1.16l-.3-.18-3.12.82.83-3.04-.2-.31a8.22 8.22 0 0 1-1.26-4.37c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.19 8.19 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.8-.23-.09-.39-.13-.56.12-.16.25-.64.8-.79.96-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.11-.22-.17-.47-.29z"/></svg>' + label;
    b.setAttribute('aria-label', label);
    if (style) b.style.cssText = style;
    b.addEventListener('click', function (e) { e.preventDefault(); waShare(typeof text === 'function' ? text() : text, url); });
    return b;
  };
})();
