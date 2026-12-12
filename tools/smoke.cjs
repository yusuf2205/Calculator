/* Автопроверка в настоящем браузере перед публикацией: открывает все разделы приложения, страницу предложения и админку
   и падает, если где-то ошибка JavaScript, пустой экран или не работает кнопка. Без сторонних пакетов:
   локальный сервер на Node и Chrome/Edge, управляемый по DevTools Protocol. Запуск: node tools/smoke.cjs */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findBrowser() {
  const list = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const found = list.find(p => p && fs.existsSync(p));
  if (!found) throw new Error('Не найден Chrome или Edge. Укажите путь в переменной CHROME_PATH.');
  return found;
}

/* ───── сервер: файлы проекта, страница предложения и поддельный API ───── */
const leads = [], reports = [];
/* заголовки из _headers для всех страниц: так проверка ловит то, что заблокирует защита (CSP) на сайте */
function siteHeaders() {
  const block = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').replace(/\r\n/g, '\n').split('\n/*\n')[1];
  if (!block) throw new Error('в _headers нет блока /*');
  return Object.fromEntries(block.split('\n').filter(l => /^\s+\S+:/.test(l)).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));
}
async function serve() {
  const HEAD = siteHeaders();
  const share = await import(pathToFileURL(path.join(ROOT, 'functions/api/share.js')).href);
  const view = await import(pathToFileURL(path.join(ROOT, 'functions/s/[id].js')).href);
  const doc = JSON.stringify(share.cleanDoc({ kind: 'est', title: 'Проверка', cur: 'сум', total: 100, sub: 100, items: [{ nm: 'Труба', q: 1, u: 'шт', p: 100, sum: 100 }] }));
  const env = { DB: { prepare: sql => ({ bind: () => ({ first: async () => (/FROM shares/.test(sql) ? { doc } : null), run: async () => {} }) }) } };
  const server = http.createServer(async (req, res) => {
    const send = (status, type, body, extra) => { res.writeHead(status, Object.assign({ 'content-type': type, 'cache-control': 'no-store' }, extra || HEAD)); res.end(body); };
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname === '/s/smoketest1') { const r = await view.onRequestGet({ params: { id: 'smoketest1' }, request: new Request('http://127.0.0.1/s/smoketest1'), env }); return send(r.status, r.headers.get('content-type'), await r.text(), { 'content-security-policy': r.headers.get('content-security-policy') || "default-src 'none'" }); }
      if (u.pathname === '/api/lead') { let b = ''; for await (const c of req) b += c; leads.push(JSON.parse(b)); return send(200, TYPES['.json'], '{"ok":true}'); }
      if (u.pathname === '/api/err') { let b = ''; for await (const c of req) b += c; reports.push(JSON.parse(b)); return send(200, TYPES['.json'], '{"ok":true}'); }
      if (u.pathname === '/api/calc') { const r = await (await import(pathToFileURL(path.join(ROOT, 'functions/api/calc.js')).href)).onRequestGet({ request: new Request('http://127.0.0.1' + req.url) }); return send(r.status, TYPES['.json'], await r.text()); }
      if (u.pathname === '/api/me') return send(200, TYPES['.json'], '{"user":null,"configured":false,"admin":false}');
      if (u.pathname === '/api/my') return send(401, TYPES['.json'], '{"error":"auth"}'); // как на сайте без входа
      if (u.pathname.startsWith('/api/')) return send(200, TYPES['.json'], '{}');
      const file = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
      if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(404, 'text/plain', 'not found');
      send(200, TYPES[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file));
    } catch (e) { send(500, 'text/plain', String(e)); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

/* ───── браузер ───── */
async function browser() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
  const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu', '--mute-audio', '--window-size=1280,900',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', // внешние адреса недоступны: проверяем свой код, а не чужие серверы
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'];
  const proc = spawn(findBrowser(), args, { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = '';
  for (let i = 0; i < 150 && !port; i++) { await sleep(200); try { port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(); } catch { /* ещё запускается */ } }
  if (!port) { proc.kill(); throw new Error('Браузер не запустился'); }
  let target;
  for (let i = 0; i < 50 && !target; i++) { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (!target) await sleep(100); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('нет связи с браузером')); });
  let seq = 0; const wait = new Map(), errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id) { const p = wait.get(m.id); if (p) { wait.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description || d.text).split('\n').slice(0, 3).join(' | ')); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 300));
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
  };
  const send = (method, params) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); setTimeout(() => { if (wait.delete(id)) rej(new Error('браузер не ответил: ' + method)); }, 30000); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  // service worker в проверке отключён (иначе переходы зависят от его кэша); его список файлов проверяется отдельно
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "delete Navigator.prototype.serviceWorker; addEventListener('securitypolicyviolation', e => console.error('CSP: ' + e.effectiveDirective + ' ' + e.blockedURI + ' ' + e.sourceFile + ':' + e.lineNumber));" });
  const js = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; };
  const until = async (expr, what, ms = 10000) => { const end = Date.now() + ms; for (;;) { try { if (await js(expr)) return; } catch { /* страница ещё грузится */ } if (Date.now() > end) throw new Error('не дождались: ' + what); await sleep(50); } };
  const close = async () => {
    try { await send('Browser.close'); } catch { proc.kill(); }
    await new Promise(r => { if (proc.exitCode !== null) return r(); proc.once('exit', r); setTimeout(() => { proc.kill(); r(); }, 5000); });
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* временная папка */ }
  };
  return { send, js, until, errors, close };
}

async function main() {
  const { server, origin } = await serve();
  const b = await browser(), fails = [];
  const check = async (name, fn) => {
    b.errors.length = 0;
    try { await fn(); await sleep(30); if (b.errors.length) throw new Error(b.errors.slice(0, 3).join('\n      ')); }
    catch (e) { fails.push(name + ': ' + e.message); console.log('✖ ' + name); }
  };
  let visit = 0;
  /* полная загрузка страницы: номер в адресе не даёт принять переход по #разделу за новую загрузку */
  const open = async url => {
    const [p, hash] = url.split('#'), n = ++visit;
    await b.send('Page.navigate', { url: `${origin}${p}?visit=${n}${hash === undefined ? '' : '#' + hash}` });
    await b.until(`location.search === '?visit=${n}' && document.readyState === 'complete'`, 'загрузка ' + url);
  };
  const go = hash => b.js(`new Promise(r => { location.hash = ${JSON.stringify(hash)}; setTimeout(r, 60) })`);
  const filled = "(document.querySelector('#view') || document.querySelector('main') || document.body).innerText.trim().length > 40";

  try {
    await check('файлы для работы без интернета', async () => {
      const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), list = JSON.parse(sw.match(/const FILES = (\[.*?\]);/)[1].replace(/'/g, '"'));
      const lost = list.filter(f => f !== './' && !fs.existsSync(path.join(ROOT, f)));
      if (lost.length) throw new Error('в sw.js есть отсутствующие файлы: ' + lost.join(', '));
    });
    await check('главная', async () => { await open('/'); await b.until("window.AppAPI && document.querySelectorAll('a[href^=\"#/\"]').length > 5", 'плитки на главной'); });
    const ids = await b.js('window.AppAPI.calcs.map(c => c.id)'), cats = await b.js('window.AppAPI.cats.map(c => c.id)');
    const routes = process.env.SMOKE_QUICK ? [] : [...cats.map(c => '#/c/' + c), ...ids.map(i => '#/' + i), ...['estimate', 'account', 'my', 'clients', 'documents', 'profile', 'offline', 'feedback'].map(i => '#/' + i)];
    for (const r of routes) await check(r, async () => { await go(r); await b.until(filled, 'содержимое раздела'); });
    await check('расчёт веса трубы', async () => {
      await go('#/'); await b.js("window.AppAPI.openWith('metal-weight', { fam: 'steel', shape: 'pipe', d: '57', t: '3.5', len: '12' })");
      await b.until("/55,4\\d/.test(document.body.innerText)", 'масса 12 м трубы 57×3,5');
    });
    await check('задача из Telegram: расчёт, договор и калькулятор', async () => {
      await open('/#/task?q=' + encodeURIComponent('труба 25х3 200 м по 20300000 за тонну'));
      await b.until("document.querySelector('.taskcheck') && /325,53/.test(document.querySelector('.taskres').innerText)", 'расчёт из бота');
      const put = v => b.js(`(() => { const i = document.querySelector('.taskcheck input[data-k=contract]'); i.value = '${v}'; i.dispatchEvent(new Event('input', { bubbles: true })) })()`);
      await put('7401292'); await b.until("document.querySelector('.taskverdict.ok')", 'сумма с НДС сходится');
      await put('8000000'); await b.until("document.querySelector('.taskverdict.bad')", 'расхождение');
      await b.js("[...document.querySelectorAll('.taskpage button.estbtn')].pop().click()");
      await b.until("location.hash === '#/metal-weight' && !document.body.classList.contains('taskmode') && /325,5/.test(document.querySelector('#view').innerText) && /6 608 29/.test(document.querySelector('#view').innerText.replace(/\\u00a0/g, ' '))", 'калькулятор с этими размерами');
    });
    await check('бот и калькулятор считают одинаково', async () => {
      const { reply } = await import(pathToFileURL(path.join(ROOT, 'functions/_lib/botcalc.js')).href);
      const phrases = ['труба 25х3 200 м по 20300000 за тонну', 'профиль 40х20х2 6 м', 'уголок 50х50х5 6 м', 'уголок 63х40х5 6 м', 'швеллер 12 24 м', 'балка 20 12 м', 'балка 20Б1 6 м', 'полоса 40х4 6 м', 'квадрат 20 6 м', 'шестигранник 24 3 м', 'круг 20 6 м', 'арматура 12 100 м по 12000', 'труба алюминий 40х2 10 м', 'труба нержавейка 57х3 6 м', 'труба 57х3,5 500 кг', 'лист 3 мм 1500х6000 2 шт'];
      await open('/'); await b.until('window.AppAPI', 'приложение');
      const bad = [];
      for (const q of phrases) {
        const r = reply(q);
        const got = await b.js(`(() => { const c = AppAPI.calcs.find(x => x.id === 'metal-weight'), a = AppAPI.applyValues(c, ${JSON.stringify(r.vals)}), p = AppAPI.preview(c, a.vals); return { ignored: a.ignored, ok: p.ok, items: p.ok ? p.items.map(i => [i.l, i.n]) : p } })()`);
        const find = l => (got.ok ? (got.items.find(i => i[0] === l) || [])[1] : undefined);
        const want = r.task.kg, have = / кг/.test(q) ? want : find('Общая масса');
        if (!got.ok || got.ignored.length || !(Math.abs(have - want) <= Math.max(0.01, want * 0.001)) || (/ кг/.test(q) && !(find('Длина') > 0))) bad.push(q + ' → ' + JSON.stringify(got).slice(0, 200) + ' ожидалось ' + want);
      }
      if (bad.length) throw new Error(bad.join('\n      '));
    });
    await check('очистить «Недавние»', async () => {
      await go('#/metal-weight'); await go('#/');
      await b.until("document.querySelector('.quickbox .quickclear') && document.querySelectorAll('.quickbox .quick a').length", 'список «Недавние»');
      await b.js("document.querySelector('.quickbox .quickclear').click()");
      if (await b.js("document.querySelectorAll('.quickbox .quick a').length || JSON.parse(localStorage.getItem('recent:v1')).length")) throw new Error('список не очистился');
      await b.js("document.querySelector('.quickundo button').click()");
      if (!(await b.js("document.querySelectorAll('.quickbox .quick a').length"))) throw new Error('список не вернулся');
    });
    await check('поиск по смыслу', async () => {
      await go('#/'); await b.until("document.querySelector('input[type=search], .search input, #search')", 'поле поиска');
      await b.js("(() => { const i = document.querySelector('input[type=search], .search input, #search'); i.value = 'склеить пдф'; i.dispatchEvent(new Event('input', { bubbles: true })) })()");
      await b.until("/Объединить PDF/i.test(document.body.innerText)", 'результат поиска');
    });
    await check('узбекский язык', async () => { await b.js("localStorage.setItem('lang', '\"uz\"')"); await open('/#/metal-weight'); await b.until("window.AppAPI && window.AppAPI.lang() === 'uz' && /Metall/i.test(document.body.innerText)", 'узбекская версия'); await b.js("localStorage.setItem('lang', '\"ru\"')"); });
    await check('английский язык', async () => {
      await b.js("localStorage.setItem('lang', '\"en\"')"); await open('/#/metal-weight');
      await b.until("window.AppAPI && window.AppAPI.lang() === 'en' && /Metal/i.test(document.body.innerText)", 'английская версия');
      await open('/'); await b.until(filled, 'главная по-английски');
      const cyr = await b.js("((document.querySelector('#view') || document.body).innerText.match(/[А-Яа-яЁё]+/g) || []).join(', ')");
      if (cyr) throw new Error('на главной остался русский текст: ' + cyr.slice(0, 200));
      for (const r of (process.env.SMOKE_QUICK ? [] : routes)) await check('en ' + r, async () => { await go(r); await b.until(filled, 'содержимое раздела (English)'); });
      await b.js("localStorage.setItem('lang', '\"ru\"')"); await open('/');
    });
    await check('телефон: главная и конфигуратор', async () => {
      await b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
      for (const u of ['/', '/#/pc-build', '/#/estimate']) {
        await open(u); await b.until(filled, u);
        const over = await b.js('document.documentElement.scrollWidth - document.documentElement.clientWidth');
        if (over > 2) throw new Error(u + ': страница шире экрана на ' + over + ' px');
      }
      await b.send('Emulation.clearDeviceMetricsOverride');
    });
    await check('страница предложения: «Согласен»', async () => {
      await open('/s/smoketest1'); await b.js("document.querySelector('[data-a=yes]').click()");
      await b.js("document.getElementById('ls').click()"); // без имени и телефона отправки быть не должно
      if (leads.length) throw new Error('пустая форма отправилась');
      await b.js("document.getElementById('ln').value = 'Тест'; document.getElementById('lp').value = '+998901234567'; document.getElementById('ls').click()");
      await b.until("document.getElementById('lm').className === 'ok'", 'подтверждение отправки');
      if (leads[0].answer !== 'yes') throw new Error('неверный ответ: ' + JSON.stringify(leads[0]));
    });
    await check('страница предложения: «Не подходит» без контактов', async () => {
      await open('/s/smoketest1'); await b.js("document.querySelector('[data-a=no]').click()");
      if (!(await b.js("document.getElementById('fn').offsetParent === null"))) throw new Error('поля контактов не скрылись');
      await b.js("document.getElementById('ls').click()"); await b.until("document.getElementById('lm').className === 'ok'", 'подтверждение отправки');
      if (leads[1].answer !== 'no' || leads[1].phone) throw new Error('неверный ответ: ' + JSON.stringify(leads[1]));
    });
    await check('сбор ошибок: сбой доходит до сервера без личных данных', async () => {
      await open('/'); await b.until('window.ErrLog && window.AppAPI', 'приложение');
      if (reports.length) throw new Error('приложение уже прислало ошибки: ' + JSON.stringify(reports.slice(0, 3)));
      await b.js("setTimeout(() => { throw new Error('проверка +998 90 123-45-67 test@mail.uz') })");
      for (let i = 0; i < 100 && !reports.length; i++) await sleep(50);
      b.errors.length = 0;
      if (!reports.length) throw new Error('отчёт не пришёл');
      if (/998|mail\.uz/.test(reports[0].m)) throw new Error('в отчёт попали личные данные: ' + reports[0].m);
    });
    await check('админка без входа', async () => { await open('/admin.html'); await b.until("/войдите/i.test(document.body.innerText)", 'приглашение войти'); });
    await check('политика конфиденциальности', async () => { await open('/privacy.html'); await b.until("document.body.innerText.length > 400", 'текст'); });
    console.log(`\nПроверено разделов: ${routes.length} и ещё 13 сценариев. Ошибок: ${fails.length}.`);
  } finally {
    await b.close(); server.closeAllConnections(); server.close();
  }
  if (fails.length) { console.error('\n' + fails.map(f => '• ' + f).join('\n')); process.exitCode = 1; }
}

main().catch(e => { console.error(e.message); process.exit(1); });
