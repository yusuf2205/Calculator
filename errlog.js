/* Сбор ошибок: если в приложении что-то сломалось, админ увидит это в панели, не дожидаясь жалоб.
   Отправляются только текст ошибки, файл и строка, раздел, версия и тип устройства: без имени, cookie и введённых данных.
   Подключается самым первым, чтобы ловить и ошибки загрузки остальных скриптов. */
(function () {
  const MAX = 5, seen = new Set();

  /* из текста ошибки убираем всё, что могло прийти от пользователя: адреса, почту, строки в кавычках, длинные числа */
  const clean = s => String(s == null ? '' : s)
    .replace(/\b(?:https?|blob|data):[^\s)'"]+/g, '…')
    .replace(/[\w.+-]+@[\w-]+\.\w+/g, '…')
    .replace(/"[^"]{12,}"|'[^']{24,}'|«[^»]{12,}»/g, '"…"')
    .replace(/\d[\d\s()+-]{5,}\d/g, '…')
    .replace(/\s+/g, ' ').trim().slice(0, 200);

  /* «https://toppro.uz/app.js:12:5» → «app.js:12»; чужие скрипты (расширения браузера) не наши ошибки */
  function place(file, line) {
    let u; try { u = new URL(file, location.href); } catch { return ''; }
    if (u.origin === location.origin) return (u.pathname.slice(1) || 'index.html') + (line ? ':' + line : '');
    if (u.origin === 'https://cdn.jsdelivr.net') return u.pathname.split('/').slice(2, 4).join('/').slice(0, 60);
    return null;
  }
  const fromStack = stack => { const m = /((?:https?|chrome-extension|moz-extension):\/\/[^\s)]+?):(\d+):\d+/.exec(String(stack || '')); return m ? place(m[1], m[2]) : ''; };

  const version = () => (window.caches ? caches.keys().then(k => k.find(x => /^calc-v\d+$/.test(x)) || '') : Promise.resolve('')).catch(() => '');

  function report(message, src) {
    const m = clean(message);
    if (!m || src === null || /^Script error\.?$/i.test(m) || /ResizeObserver loop/.test(m) || navigator.onLine === false) return;
    const key = m + '|' + src;
    if (seen.has(key) || seen.size >= MAX) return;
    seen.add(key);
    const route = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home').slice(0, 40);
    const dev = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    version().then(v => fetch('/api/err', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify({ m, src: src || '', route, v, dev }) })).catch(() => {});
  }

  window.addEventListener('error', e => {
    const t = e.target;
    if (t && t !== window) { if (t.tagName === 'SCRIPT') { const p = place(t.src); if (p) report('Не загрузился скрипт', p); } return; }
    report(e.message, e.filename ? place(e.filename, e.lineno) : fromStack(e.error && e.error.stack));
  }, true);
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    if (!r || r.name === 'AbortError' || /Failed to fetch|NetworkError|Load failed/i.test(r.message || r)) return; // нет связи — не ошибка приложения
    if (!(r instanceof Error)) return;
    report(r.message, fromStack(r.stack));
  });
  /* защитные заголовки что-то заблокировали: значит, в списке разрешённых адресов чего-то не хватает */
  window.addEventListener('securitypolicyviolation', e => {
    let what = e.blockedURI || '';
    try { what = new URL(what).origin; } catch { /* inline, eval */ }
    if (/extension/.test(what + e.sourceFile)) return;
    report('Заблокировано защитой: ' + e.effectiveDirective + ' ' + what.replace(/^https:\/\//, ''), place(e.sourceFile || location.href, e.lineNumber) || '');
  });

  window.ErrLog = { clean, place, report };
})();
