/* Проверка живого сайта после публикации: та ли версия, все ли файлы, защитные заголовки, сервер и таблицы базы.
   Только читает, ничего не меняет.  Запуск:  node tools/check-live.cjs [https://toppro.uz]  */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SITE = (process.argv[2] || 'https://toppro.uz').replace(/\/+$/, '');
const norm = s => s.replace(/\r\n/g, '\n');
const local = f => norm(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const get = (p, opt) => fetch(SITE + p, Object.assign({ redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'cache-control': 'no-cache' } }, opt));

async function main() {
  const bad = [], notes = [];
  const check = async (name, fn) => { try { const r = await fn(); console.log('✔ ' + name + (r ? ' — ' + r : '')); } catch (e) { bad.push(name + ': ' + e.message); console.log('✖ ' + name + ': ' + e.message); } };
  const need = (ok, msg) => { if (!ok) throw new Error(msg); };

  await check('главная страница', async () => { const r = await get('/'); need(r.ok, 'ответ ' + r.status); need((await r.text()).includes('app.js'), 'нет приложения на странице'); });
  const sw = local('sw.js'), want = /calc-v\d+/.exec(sw)[0];
  await check('версия ' + want, async () => { const got = (/calc-v\d+/.exec(await (await get('/sw.js?' + Date.now())).text()) || ['нет'])[0]; need(got === want, 'на сайте ' + got); });
  await check('файлы совпадают с репозиторием', async () => {
    const files = JSON.parse(sw.match(/const FILES = (\[.*?\]);/)[1].replace(/'/g, '"')).filter(f => /\.(js|css)$/.test(f)).concat('sw.js');
    const differ = [];
    for (let i = 0; i < files.length; i += 8) await Promise.all(files.slice(i, i + 8).map(async f => { const r = await get('/' + f + '?' + Date.now()); if (!r.ok || norm(await r.text()) !== local(f)) differ.push(f); }));
    need(!differ.length, 'отличаются: ' + differ.sort().join(', '));
    return files.length + ' шт.';
  });
  await check('защитные заголовки', async () => {
    const h = (await get('/')).headers, miss = ['content-security-policy', 'strict-transport-security', 'x-frame-options', 'x-content-type-options', 'referrer-policy'].filter(k => !h.get(k));
    need(!miss.length, 'нет: ' + miss.join(', '));
  });
  /* хостинг может сам вставить свой скрипт (например, статистику Cloudflare): защита не должна его блокировать */
  await check('скрипты на странице разрешены защитой', async () => {
    const r = await get('/', { headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (check-live) Chrome/130 Safari/537.36' } }), html = await r.text();
    const rule = /(?:^|;)\s*script-src ([^;]+)/.exec(r.headers.get('content-security-policy') || '');
    if (!rule) return 'правил нет';
    const lost = [...new Set([...html.matchAll(/<script[^>]*\ssrc="(https:\/\/[^"\/]+)/g)].map(m => m[1]))].filter(o => !rule[1].split(/\s+/).includes(o));
    need(!lost.length, 'заблокированы: ' + lost.join(', ') + ' — добавьте в _headers');
  });
  await check('страница предложения (сервер)', async () => { const r = await get('/s/zzzzzzzz'); need(r.status === 404 && /Havola|404/.test(await r.text()), 'ответ ' + r.status); });
  await check('вход и сервер', async () => { const r = await get('/api/me'); need(r.ok, 'ответ ' + r.status); need((await r.json()).configured, 'вход через Telegram не настроен'); });
  await check('таблицы базы', async () => {
    const r = await get('/api/health'), j = await r.json().catch(() => null);
    need(j && 'missing' in j, 'сервер не ответил (' + r.status + '): новая версия ещё не опубликована?');
    need(j.db, 'база не подключена');
    need(!j.missing.length, 'не хватает таблиц: ' + j.missing.join(', ') + '. Выполните: npx wrangler d1 execute calculator-sync --remote --file=schema.sql');
    if (!j.bot) notes.push('Telegram-бот: не заданы TELEGRAM_BOT_TOKEN или WEBHOOK_SECRET');
  });

  notes.forEach(n => console.log('⚠ ' + n));
  console.log(bad.length ? `\nПроблем: ${bad.length}` : `\n${SITE}: всё в порядке.`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, (bad.length ? `## ✖ Проверка ${SITE}\n` + bad.map(b => '- ' + b).join('\n') : `## ✅ ${SITE}: версия ${want}, сервер и база в порядке`) + '\n');
  if (bad.length) process.exitCode = 1;
}
main().catch(e => { console.error(e.message); process.exit(1); });
