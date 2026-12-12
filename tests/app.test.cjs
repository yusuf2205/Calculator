/* Автопроверка расчётов. Запуск:  node --test tests/ */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), { pathToFileURL } = require('url');
const { load, ROOT } = require('../tools/load.cjs');
const app = load(), { window, run } = app;

const val = (id, input, label) => { const r = run(id, input).res; assert.ok(Array.isArray(r), `${id}: ${r.error}`); const o = r.find(x => (label ? x.l === label : x.main)); assert.ok(o, `${id}: нет строки ${label}`); return o.v; };
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `ожидалось ${b}, получено ${a}`);
const plain = x => JSON.parse(JSON.stringify(x)); // объекты из другой vm-области

test('каждый калькулятор считает со значениями по умолчанию', () => {
  const bad = [];
  for (const c of window.CALCS.filter(c => c.compute)) {
    try { const r = run(c.id).res; if (!Array.isArray(r) && !/не заполнено/.test(r.error)) bad.push(`${c.id}: ${r.error}`); else if (Array.isArray(r) && r.some(x => x.main && typeof x.v === 'number' && !isFinite(x.v))) bad.push(c.id + ': не число'); }
    catch (e) { bad.push(`${c.id}: ${e.message}`); }
  }
  assert.deepEqual(bad, []);
});

test('номера калькуляторов не повторяются', () => {
  const ids = window.CALCS.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('проценты и НДС', () => {
  near(val('percent-of', { p: 20, y: 500 }), 100);
  near(val('vat', { mode: 'add', s: 1000000, r: 12 }), 1120000);
  near(val('vat', { mode: 'extract', s: 1120000, r: 12 }), 1000000);
});

test('числа прописью', () => {
  const w = window.numToWords('1250000', 'uzs');
  assert.equal(w.ru, 'Один миллион двести пятьдесят тысяч сумов 00 тийинов');
  assert.equal(w.uz, 'Bir million ikki yuz ellik ming sõm 00 tiyin');
});

test('компьютерные калькуляторы', () => {
  near(val('pc-power-cost', { w: 300, mon: 0, h: 8, days: 30, qty: 1, price: 1000 }), 72000);
  near(val('raid', { lvl: 'none', n: 1, size: 1 }, 'Покажет Windows, в ГБ'), 931.32);
  near(val('raid', { lvl: '5', n: 4, size: 4 }, 'Полезный объём по коробке'), 12);
  assert.equal(val('ip-subnet', { ip: '10.5.7.200/20' }), '10.5.0.1 – 10.5.15.254');
  near(val('monitor-ppi', { diag: 27, res: '2560x1440' }), 108.79);
});

test('строительные калькуляторы', () => {
  assert.equal(val('brick', { type: 'single', th: '1', len: 10, h: 1, open: 0, res: 0 }, 'Без запаса'), 513);
  assert.equal(val('brick', { type: 'single', th: '2', len: 10, h: 1, open: 0, res: 0 }, 'Без запаса'), 1026);
  assert.equal(val('tile', { len: 3, wid: 2, open: 0, a: 60, b: 60, j: 0, res: 0 }), 17);
  near(val('paint', { len: 5, wid: 4, h: 2.7, what: 'ceil', layers: 2, cov: 10 }), 4.2);
  assert.equal(val('wallpaper', { len: 5, wid: 4, h: 2.7, open: 2, rw: '1.06', rl: '10.05', rep: 0 }), 6);
  assert.equal(val('laminate', { len: 5, wid: 4, pack: 2.4, lay: '5' }), 9);
  near(val('roof', { type: 'shed', len: 10, wid: 8, over: 0, ang: 0 }), 80);
  assert.equal(val('drywall', { type: 'wall', len: 4, h: 3, layers: '1', res: 0 }), 4);
  assert.ok(run('roof', { len: 10, wid: 8, ang: 89 }).res.error);
});

test('узбекский: латиница и кириллица', () => {
  const T = window.TextTools;
  assert.equal(T.toLatin('Ўзбекистон Республикаси, Шаҳар ва ШАҲАР'), 'Õzbekiston Respublikasi, Şahar va ŞAHAR');
  assert.equal(T.toLatin('ер, етти, объект, маъно, компьютер, лицей, цирк, бульон'), 'yer, yetti, obyekt, ma’no, kompyuter, litsey, sirk, bulyon');
  assert.equal(T.toCyrillic("O'zbekiston, g‘alaba, yo‘l, yil, Yevropa, eshik, ketsa, litsey, ma'no, Is'hoq, SHAHAR"), 'Ўзбекистон, ғалаба, йўл, йил, Европа, эшик, кетса, лицей, маъно, Исҳоқ, ШАҲАР');
});

test('раскладка, очистка текста, SMS и шаблоны', () => {
  const T = window.TextTools;
  assert.equal(T.fixLayout('Ghbdtn vbh'), 'Привет мир');
  assert.equal(T.fixLayout('руддщ'), 'hello');
  assert.equal(T.clean('  один   два ,три  \n\n\nОдин два,три', { spaces: true, empty: true, dup: true }), 'один два,три');
  assert.equal(T.clean('перенесён-\nное слово\nи строка.\nНовая', { join: true }), 'перенесённое слово и строка.\nНовая');
  assert.equal(T.CASES.sentence('ПРИВЕТ. КАК ДЕЛА?'), 'Привет. Как дела?');
  assert.deepEqual([T.stats('a'.repeat(160)).sms, T.stats('a'.repeat(161)).sms, T.stats('я'.repeat(71)).sms, T.stats('').sms], [1, 2, 2, 0]);
  assert.equal(T.stats('Привет, мир! Это тест.').words, 4);
  assert.deepEqual(plain(T.marks('{имя}, {сумма} и {имя}')), ['имя', 'сумма']);
  assert.equal(T.fill('{имя}: {сумма}', { 'имя': 'Али' }), 'Али: {сумма}');
});

test('расписка и доверенность', () => {
  const T = window.TextTools;
  const m = T.formModel('receipt', { who: 'Алиев А.', from: 'Валиев В.', sum: '1500000', cur: 'uzs' }, 'ru');
  assert.equal(m.title, 'РАСПИСКА');
  assert.ok(m.body.some(p => /1\s500\s000 сум \(Один миллион пятьсот тысяч/.test(p.t)));
  assert.equal(T.formModel('proxy', {}, 'uz').title, 'IŞONÇNOMA');
  assert.ok(window.DocFile.html(m).includes('class="dbody'));
});

test('фото: перспектива, раскладка снимков, подбор объёма, 300 dpi', async () => {
  const P = window.PhotoTools;
  const h = P.homography([[0, 0], [100, 0], [100, 50], [0, 50]], [[10, 20], [210, 30], [190, 140], [5, 120]]);
  const [x, y] = P.project(h, 100, 50); near(x, 190, 1e-6); near(y, 140, 1e-6);
  assert.deepEqual(plain(P.flatSize([[0, 0], [1000, 0], [1000, 500], [0, 500]], 0)), [1000, 500]);
  assert.equal(P.sheetLayout(1205, 1795, 413, 531, 24).n, 8);
  const r = await P.fitToLimit(async (s, q) => ({ size: Math.round(1e6 * s * s * q) }), 300000);
  assert.ok(r.ok && r.blob.size <= 300000 && r.blob.size > 250000, String(r.blob.size));
  const jpg = P.setDpi(Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), 300);
  assert.deepEqual([jpg[13], jpg[14] * 256 + jpg[15]], [1, 300]);
});

const rank = { 'Mini-ITX': 1, mATX: 2, ATX: 3, 'E-ATX': 4 };
const fakePrice = id => { const i = window.PCCAT.byId[id]; if (!i || i.integrated || i.boxed) return 0; const f = { cpu: () => 40 + i.p, mb: () => 80, ram: () => i.gbn * 3, gpu: () => 60 + i.p * 2, ssd: () => 50, psu: () => i.w / 10, case: () => 40, cooler: () => i.rating / 4 }[i.t]; return f ? f() : 0; };

test('подбор под бюджет даёт совместимую сборку в пределах суммы', () => {
  for (const [purpose, budget] of [['office', 600], ['gaming', 1200], ['work', 2500]]) {
    const r = window.PCAuto.build({ items: window.PCCAT.items, price: fakePrice, budget, purpose, formRank: rank });
    assert.ok(r.ok, purpose);
    const p = {}; plain(r.ids).forEach(id => { p[window.PCCAT.byId[id].t] = window.PCCAT.byId[id]; });
    assert.ok(r.total <= budget);
    assert.equal(p.cpu.socket, p.mb.socket); assert.equal(p.ram.ddr, p.mb.mem); assert.ok(rank[p.mb.form] <= rank[p.case.form]);
    assert.ok(p.psu.w >= (p.cpu.p + (p.gpu ? p.gpu.p : 0) + 80) * 1.3);
    if (p.cpu.nocool) assert.ok(p.cooler);
  }
  assert.equal(window.PCAuto.build({ items: window.PCCAT.items, price: () => 0, budget: 1000, purpose: 'gaming', formRank: rank }).ok, false);
});

test('рассрочка и суммы в документах', () => {
  const i = window.PCOffer.installment({ on: true, down: '20', months: '12', mark: '15' }, 1497, 2);
  assert.deepEqual(plain(i), { down: 299.4, months: 12, monthly: 114.77, total: 1676.64 });
  assert.equal(window.PCOffer.installment({ on: false }, 100, 0), null);
  const d = { cur: 'usd', rate: 12000.4, vat: true, items: [{ p: 10.5, q: 3 }, { p: 1, q: 1 }] };
  const c = window.PCDocs.calc(d, true);
  assert.equal(c.code, 'uzs'); assert.equal(c.sub, c.items.reduce((a, x) => a + x.sum, 0)); assert.equal(c.total, c.sub + c.vat);
});

const mod = f => import(pathToFileURL(path.join(ROOT, f)).href);

test('расчёты в боте', async () => {
  const { answer, evalMath } = await mod('functions/_lib/botcalc.js');
  assert.match(answer('труба 57х3,5 12 м'), /1 метр: 4,618 кг[\s\S]*Масса 12 м: 55,41 кг/);
  assert.match(answer('арматура 12 100 м'), /Масса 100 м: 88,7[89] кг/);
  assert.match(answer('лист 3 мм 1500х6000 2 шт'), /1 лист: 211,95 кг[\s\S]*423,9 кг/);
  assert.match(answer('20% от 500000'), /= 100 000/);
  assert.match(answer('500000 + 12%'), /= 560 000/);
  assert.match(answer('прописью 1250000'), /Один миллион двести пятьдесят тысяч/);
  assert.match(answer('100 usd', { USD: 12000, EUR: 13000, RUB: 150 }), /1 200 000 сум/);
  assert.match(answer('курс', { USD: 12000, EUR: 13000, RUB: 150 }), /\$1 = 12 000/);
  assert.equal(evalMath('2500*12+300'), 30300);
  assert.equal(evalMath('process.exit()'), null);
  assert.equal(answer('привет'), null);
});

test('страница по ссылке принимает только известные поля', async () => {
  const { cleanDoc } = await mod('functions/api/share.js');
  const d = cleanDoc({ kind: 'pc', owner: '1', cost: 5, items: [{ nm: 'x', cost: 100, p: 1, q: 1, sum: 1 }], offer: { warranty: 'год' }, inst: { monthly: 5, months: 3 } });
  assert.equal(d.owner, undefined); assert.equal(d.items[0].cost, undefined); assert.equal(d.offer.warranty, 'год'); assert.equal(d.inst.months, 3);
  const { isBot } = await mod('functions/_lib/views.js');
  assert.ok(isBot('TelegramBot (like TwitterBot)')); assert.ok(!isBot('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36'));
});

test('страницы для поиска соответствуют калькуляторам', () => {
  const fs = require('fs'), out = require('../tools/gen-seo.cjs').build();
  assert.ok(out.size > window.CALCS.length * 2);
  const stale = [...out].filter(([f, t]) => { const p = path.join(ROOT, f); return !fs.existsSync(p) || fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') !== t; }).map(x => x[0]);
  assert.deepEqual(stale.slice(0, 5), [], 'выполните: node tools/gen-seo.cjs');
});

test('все файлы офлайн-кэша существуют, а скрипты страницы в нём есть', () => {
  const fs = require('fs'), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const files = [...sw.match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
  files.forEach(f => assert.ok(fs.existsSync(path.join(ROOT, f)), f));
  [...html.matchAll(/<script src="([^"]+)"/g)].forEach(m => assert.ok(files.includes(m[1]), 'нет в sw.js: ' + m[1]));
});

test('у каждого калькулятора есть значок', () => {
  assert.deepEqual(plain(window.CALCS.filter(c => !window.CALC_ICONS[c.id]).map(c => c.id)), []);
});

test('проверка устройств', async () => {
  const d = window.DevTests;
  assert.ok(d.TESTS.every(x => window.CALCS.some(c => c.id === x[0] && c.cat === 'test')));
  near(d.wear(50000, 40000).wear, 20); assert.equal(d.wear(0, 40000), null);
  assert.deepEqual(plain(d.system('Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/130 Mobile Safari/537.36')), { os: 'Android 14', browser: 'Chrome 130' });
  assert.equal(d.system('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit Version/18.0 Mobile Safari/604.1').browser, 'Safari 18');
  const speed = await mod('functions/api/speed.js'), h = { 'x-requested-with': 'app' };
  const r = speed.onRequestGet({ request: new Request('http://x/api/speed?mb=99', { headers: h }) });
  assert.equal((await r.arrayBuffer()).byteLength, 5 * 1048576);
  assert.equal(speed.onRequestGet({ request: new Request('http://x/api/speed?mb=1') }).status, 403);
  assert.equal(await (await speed.onRequestPost({ request: new Request('http://x/api/speed', { method: 'POST', headers: h, body: 'abc' }) })).text(), '3');
});

test('характеристики компьютера из вывода команды', () => {
  const d = window.DevTests;
  const hw = d.parseHw(JSON.stringify({ toppro: 1, sys: { Manufacturer: 'LENOVO', Model: 'T480' }, bios: { SerialNumber: 'X1' }, cpu: [{ Name: 'Intel Core i5-8350U', Manufacturer: 'GenuineIntel', NumberOfCores: 4, NumberOfLogicalProcessors: 8, MaxClockSpeed: 1896, L2CacheSize: 1024, L3CacheSize: 6144 }], ram: [{ Capacity: 8589934592, SMBIOSMemoryType: 26, ConfiguredClockSpeed: 2400, FormFactor: 12, Manufacturer: 'Samsung', PartNumber: 'M471 ' }], slots: [{ MemoryDevices: 2, MaxCapacityEx: 33554432 }], bat: [{ DesignCapacity: '50000', FullChargeCapacity: '40000', CycleCount: '120' }] }));
  const text = JSON.stringify(plain(hw.groups));
  assert.equal(hw.model, 'LENOVO T480'); assert.equal(hw.serial, 'X1');
  assert.match(text, /8 ГБ · DDR4 · 2400 МГц · SO-DIMM · Samsung M471/); assert.match(text, /1 из 2/); assert.match(text, /32 ГБ/); assert.match(text, /4 \/ 8/); assert.match(text, /20.0 %/); assert.match(text, /"120"/);
  assert.equal(d.parseHw('привет'), null); assert.equal(d.parseHw('{"a":1}'), null); assert.equal(d.parseHw('{oops'), null);
  assert.equal(d.parseHw('Hardware:\n\n    Hardware Overview:\n\n      Model Name: MacBook Air\n      Chip: Apple M2\n').model, 'MacBook Air');
  assert.equal(d.cleanGpu('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A8) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel(R) Iris(R) Xe Graphics');
  assert.equal(d.cleanGpu('Adreno (TM) 740'), 'Adreno (TM) 740');
  assert.ok(!/[\r\n"]/.test(d.WIN_CMD));
});

test('профиль продавца и резервная копия', () => {
  const p = window.Profile;
  assert.equal(p.filled({}), 0);
  assert.equal(p.filled({ n: 'a', ph: 'b', addr: 'c', inn: 'd', acc: 'e', bank: 'f', mfo: 'g', logo: 'h', def: { warranty: 'i', payment: 'j' } }), 100);
  assert.match(p.header({ n: '<b>ООО</b>', mail: 'a@b.uz' }), /&lt;b&gt;ООО[\s\S]*a@b\.uz/);
  assert.equal(p.header({}), '');
  assert.deepEqual(plain(p.parseBackup(JSON.stringify({ toppro: 'backup', data: { 'seller:v1': '{}', 'sync:user': 'x', 'agent:key': 'y' } }))), [['seller:v1', '{}']]);
  assert.equal(p.parseBackup('{}'), null); assert.equal(p.parseBackup('x'), null);
});

test('шкала спидометра', () => {
  const p = window.DevTests.gaugePos;
  assert.equal(p(0), 0); assert.equal(p(-5), 0); assert.equal(p(1e9), 1);
  assert.ok(p(10) > p(1) && p(100) > p(10));
});

test('клиенты, номера документов, оплаты и отчёт', () => {
  const J = window.Journal;
  J.saveClient({ n: 'ООО «Альфа»', inn: '111', addr: 'Ташкент', bank: 'Банк' });
  assert.match(J.requisites('ооо альфа', ''), /111.*Ташкент.*Банк/);
  J.remember('Бета', '222'); J.remember('бета', ''); assert.equal(J.clients().length, 2);
  const now = Date.now(), yy = String(new Date(now).getFullYear()).slice(2);
  assert.equal(J.nextNo('inv'), yy + '-001');
  const info = { client: 'Бета', total: 112, code: 'uzs', uzs: 1120000, base: 1000000, cost: 700000, data: { items: [{ nm: 'x', q: 1, p: 1 }], vat: true } };
  const r = J.record({ kind: 'inv', no: J.numberFor('inv', info) }, info);
  assert.equal(J.numberFor('inv', info), r.no);
  assert.equal(J.nextNo('inv'), yy + '-002'); assert.equal(J.nextNo('kp'), yy + '-001');
  assert.deepEqual(plain(J.report()), { months: [], wait: 1, waitSum: 1120000 });
  J.setPaid(r, true, new Date(2026, 2, 5).getTime());
  const rp = J.report(); assert.equal(rp.months[0].key, '2026-03'); assert.equal(rp.months[0].profit, 300000); assert.equal(rp.wait, 0);
  J.record({ kind: 'inv', no: r.no }, info); assert.equal(J.records().length, 1); assert.ok(J.records()[0].paid);
  J.setCost(J.records()[0], '800 000'); assert.equal(J.report().months[0].profit, 200000);
});

test('PDF-файл: структура, ссылки и таблица смещений', () => {
  const D = window.DocFile;
  const bytes = D.pdfBytes([{ jpeg: new Uint8Array([255, 216, 255, 217]), w: 1240, h: 1754, links: [{ x: 10, y: 20, w: 100, h: 30, url: 'https://toppro.uz' }] }, { jpeg: new Uint8Array([255, 216]), w: 1240, h: 1754, links: [] }]);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.endsWith('%%EOF'));
  assert.match(text, /\/Count 2/); assert.match(text, /\/URI \(https:\/\/toppro\.uz\)/);
  const xref = +/startxref\n(\d+)/.exec(text)[1]; assert.ok(text.slice(xref).startsWith('xref'));
  [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => assert.ok(text.slice(+m[1]).startsWith(`${i + 1} 0 obj`), 'объект ' + (i + 1)));
});

test('QR внизу документов и прозрачный фон печати', () => {
  const D = window.DocFile;
  assert.equal(D.tgName({ tg: 'ivan_shop' }), 'ivan_shop'); assert.equal(D.tgName({ ph: '+998 90 000 00 00, @ivan_shop' }), 'ivan_shop'); assert.equal(D.tgName({ ph: 'mail@site.uz' }), '');
  assert.deepEqual(plain(D.qrTargets({ tg: '@ivan_shop' }).map(x => x.url)), ['https://t.me/ivan_shop', 'https://toppro.uz']);
  assert.equal(D.qrTargets({ def: { noqr: true } }).length, 0);
  const px = new Uint8ClampedArray(10 * 10 * 4).fill(240); for (let i = 3; i < px.length; i += 4) px[i] = 255;
  const at = (5 * 10 + 4) * 4; px.set([20, 40, 160, 255], at);
  assert.deepEqual(plain(window.Profile.clearLight(px, 10, 10)), { x: 4, y: 5, w: 1, h: 1 });
  assert.equal(px[3], 0); assert.equal(px[at + 3], 255);
});

test('PDF в Telegram: только свой чат, только PDF, лимит в час', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'functions/api/senddoc.js')));
  const meta = new Map(); let user = { id: '5' }; const sent = [];
  const env = { TELEGRAM_BOT_TOKEN: 't', DB: { prepare: sql => ({ bind: (...a) => ({ first: async () => (/FROM sessions/.test(sql) ? user : meta.has(a[0]) ? { v: meta.get(a[0]) } : null), run: async () => { meta.set(a[0], a[1]); } }) }) } };
  const real = global.fetch; global.fetch = async (url, o) => { sent.push([url, o.body.get('chat_id'), o.body.get('document').type]); return { json: async () => ({ ok: true }) }; };
  const req = (body, h = {}) => new Request('https://x.uz/api/senddoc?name=schet-1&title=t', { method: 'POST', body, headers: Object.assign({ origin: 'https://x.uz', 'x-requested-with': 'app', cookie: 'sid=' + 'a'.repeat(64) }, h) });
  try {
    const st = async r => (await mod.onRequestPost({ request: r, env })).status;
    assert.equal(await st(req('%PDF-1.4 x')), 200); assert.deepEqual(sent[0].slice(1), ['5', 'application/pdf']);
    assert.equal(await st(req('<html>')), 400);
    assert.equal(await st(req('%PDF-1.4', { origin: 'https://evil.com' })), 403);
    assert.equal(await st(req('%PDF-1.4', { cookie: '' })), 401);
    meta.set('send:5', JSON.stringify(Array(30).fill(Date.now()))); assert.equal(await st(req('%PDF-1.4')), 429);
  } finally { global.fetch = real; }
  assert.equal(mod.fileName('../a b.pdf'), '..-a-b.pdf');
});

test('Markdown: разметка и защита от внедрения HTML', () => {
  const md = window.AI.markdown;
  assert.match(md('# Заголовок\n\n- раз\n- **два**'), /<h3>Заголовок<\/h3><ul><li>раз<\/li><li><b>два<\/b><\/li><\/ul>/);
  assert.match(md('| a | b |\n|---|---|\n| 1 | <img> |'), /<th>a<\/th>.*<td>&lt;img&gt;<\/td>/);
  assert.match(md('```js\nif (a < 1) {}\n```'), /<pre><code>if \(a &lt; 1\) \{\}<\/code><\/pre>/);
  assert.match(md('Формула: $$a^2$$ тут'), /<p>Формула: <span class="math" data-tex="a\^2">/);
  assert.match(md('см. https://toppro.uz.'), /<a href="https:\/\/toppro\.uz" [^>]*>https:\/\/toppro\.uz<\/a>\./);
  const bad = md('<script>x()</script> [x](javascript:alert(1)) [y](https://a.uz/"onmouseover="z) $$<b>$$');
  assert.ok(!/<script|href="javascript|"onmouseover|<b>/.test(bad), bad);
});

test('поток ответа ИИ: текст, источники, остановка', () => {
  let seen = '';
  const c = window.AI.collector({ text: d => { seen += d; } });
  const ev = e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
  const raw = ev({ type: 'message_start', message: { usage: {} } }) + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'При' } }) + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'вет' } }) + ev({ type: 'content_block_delta', index: 0, delta: { type: 'citations_delta', citation: { url: 'https://a.uz', title: 'A', cited_text: 'q' } } }) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: {} });
  for (let i = 0; i < raw.length; i += 7) c.push(raw.slice(i, i + 7));
  assert.equal(seen, 'Привет'); assert.equal(window.AI.textOf(c.blocks), 'Привет'); assert.equal(c.stop, 'end_turn');
  assert.deepEqual(plain(window.AI.sourcesOf(c.blocks)), [{ url: 'https://a.uz', title: 'A', quote: 'q' }]);
  const b = window.AI.requestBody({ model: 'claude-opus-5-5', messages: [], web: true });
  assert.equal(b.stream, true); assert.equal(b.tools[0].name, 'web_search'); assert.ok(!('temperature' in b));
});

test('сравнение текстов восстанавливает обе версии', () => {
  const a = 'Цена 100 сум за штуку.\nСрок 5 дней.', b = 'Цена 120 сум за одну штуку.\nСрок 5 дней!';
  const d = plain(window.AI.diff(a, b));
  assert.equal(d.filter(x => x[0] <= 0).map(x => x[1]).join(''), a);
  assert.equal(d.filter(x => x[0] >= 0).map(x => x[1]).join(''), b);
  assert.ok(d.some(x => x[0] === 1 && x[1].includes('120')));
});

test('Text Assistant: таблицы без ИИ, задания и чат', () => {
  const T = window.TextAI;
  assert.equal(T.parseTable('Я пришел, увидел\nОн ушел, всё'), null);
  const rows = T.parseTable('имя;цена\n"Труба; 57";=1+1');
  assert.deepEqual(JSON.parse(T.convert(rows, 'json')), [{ имя: 'Труба; 57', цена: '=1+1' }]);
  assert.equal(T.convert(rows, 'csv'), 'имя;цена\n"Труба; 57";\'=1+1');
  assert.match(T.convert(rows, 'html'), /<td>Труба; 57<\/td>/);
  assert.equal(T.parseTable(T.convert(rows, 'md')).length, 2);
  const op = id => T.OPS.find(o => o.id === id);
  assert.equal(new Set(T.OPS.map(o => o.id)).size, T.OPS.length);
  assert.ok(T.OPS.every(o => o.local || o.task || o.id === 'own'));
  assert.equal(T.localRun(op('spell'), 'a;b\n1;2'), null);
  const p = T.prompt(op('translate'), { text: 'Salom', to: 'русский', keep: true });
  assert.match(p, /Переведи на: русский/); assert.match(p, /<text>\nSalom\n<\/text>/); assert.ok(!/как у оригинала/.test(p));
  const C = window.AIChat, chat = C.newChat();
  const msgs = plain(C.toMessages([{ role: 'user', text: 'a' }, { role: 'assistant', text: '' }, { role: 'user', text: 'b', files: [{ kind: 'text', name: 'x.txt', text: 'z' }] }]));
  assert.equal(msgs.length, 1); assert.equal(msgs[0].content.length, 3); assert.ok(msgs[0].content[2].cache_control);
  const list = [{ ...chat, id: '1', t: 1, pin: true, msgs: [] }, { ...chat, id: '2', t: 5, msgs: [{ text: 'бетон М300' }] }, { ...chat, id: '3', t: 9, arch: true, msgs: [] }];
  assert.deepEqual(plain(C.visible(list, '', false).map(x => x.id)), ['1', '2']);
  assert.deepEqual(plain(C.visible(list, 'м300', false).map(x => x.id)), ['2']);
  assert.deepEqual(plain(C.visible(list, '', true).map(x => x.id)), ['3']);
  assert.deepEqual(plain(window.CALCS.filter(c => c.cat === 'ai').map(c => c.id)), ['ai-agent', 'ai-chat', 'ai-text', 'ai-auto']);
});

test('рабочий стол: задачи, деньги, страницы, таблицы, картинки, ссылки', async () => {
  const W = window.Work;
  assert.equal(W.num('1 000,5'), 1000.5); assert.equal(W.num('1,000.50'), 1000.5); assert.ok(isNaN(W.num('12 шт')));
  assert.equal(W.nextDate('2026-01-31', 'month'), '2026-02-28'); assert.equal(W.nextDate('2026-12-31', 'day'), '2027-01-01');
  assert.throws(() => W.addTask({ title: 'x', due: '2026-02-30' }));
  const t = W.addTask({ title: 'Отчёт; сдать', due: '2026-03-01', time: '10:00', repeat: 'week' });
  assert.equal(W.dueTasks(new Date(2026, 2, 1, 9, 0)).length, 0); assert.equal(W.dueTasks(new Date(2026, 2, 1, 10, 1)).length, 1);
  assert.match(W.ics(W.tasks()), /DTSTART:20260301T100000\r\nSUMMARY:Отчёт\\; сдать\r\nRRULE:FREQ=WEEKLY/);
  W.doneTask(t.id); assert.equal(W.tasks()[0].due, '2026-03-08'); W.delTask(t.id); assert.equal(W.tasks().length, 0);
  assert.throws(() => W.addMoney({ sum: '-5' }));
  W.addMoney({ type: 'in', sum: '1 000', date: '2026-03-02' }); const r = W.addMoney({ type: 'out', sum: 300, cat: 'Транспорт', date: '2026-03-03' });
  assert.deepEqual(plain(W.totals(W.records('2026-03'))), { in: 1000, out: 300, cats: [['Транспорт', 300]], balance: 700 });
  W.delMoney('2026-03', r.id); assert.equal(W.records('2026-03').length, 1);
  assert.deepEqual(plain(W.pageList('1-3, 5', 6)), [0, 1, 2, 4]); assert.throws(() => W.pageList('7', 6)); assert.throws(() => W.pageList('3-1', 6));
  assert.equal(W.findIn([{ name: 'a', text: 'Цена. ЦЕНА' }], 'цена').length, 2);
  const rows = [['a', '10'], ['b', '5'], ['a', '2,5']];
  assert.deepEqual(plain(W.groupBy(rows, 0, 1, 'sum')), [['a', 12.5], ['b', 5]]);
  assert.deepEqual(plain(W.sortRows(rows, 1, false).map(x => x[1])), ['2,5', '5', '10']);
  assert.equal(W.colStats(['n', 'v'], rows)[1].sum, 17.5);
  const px = new Uint8ClampedArray(5 * 5 * 4).fill(255); px.set([0, 0, 0, 255], 12 * 4);
  assert.equal(W.clearBg(px, 5, 5, 20), 24); assert.equal(px[12 * 4 + 3], 255);
  assert.equal(W.svgOf('вот: <svg viewBox="0 0 1 1"></svg> готово'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'); assert.equal(W.svgOf('нет'), null);
  const l = W.links({ to: 'a@b.uz', subject: 'Тема', text: 'x&y' });
  assert.match(l.email, /^mailto:a@b\.uz\?subject=%D0.*&body=x%26y$/); assert.match(W.links({ to: '@ivan_shop', text: 'a' }).telegram, /^https:\/\/t\.me\/ivan_shop\?text=a$/);
});

test('ИИ-агент: инструменты, разрешения и многоэтапная работа', async () => {
  const A = window.AIAgent, W = window.Work;
  /* расчётный API живёт в app.js (нужен браузер): здесь подменяем его */
  Object.assign(window.AppAPI, { applyValues: (c, v) => ({ vals: v, applied: [], ignored: [] }), preview: () => ({ ok: true, items: [{ l: 'Результат', v: '1', u: '' }] }) });
  assert.equal(new Set(A.TOOLS.map(t => t.name)).size, A.TOOLS.length);
  assert.ok(A.TOOLS.every(t => A.RUN[t.name]) && !A.TOOLS.some(t => /delete|send|pay/.test(t.name)));
  assert.ok(!A.READONLY.some(t => /_add|_done|draft|create/.test(t.name)));
  const b = window.AI.requestBody({ model: 'm', messages: [], web: 15, fetch: true, tools: A.TOOLS, cache: true });
  assert.equal(b.tools[0].max_uses, 15); assert.equal(b.tools[1].name, 'web_fetch'); assert.equal(b.tools.length, A.TOOLS.length + 2); assert.ok(b.cache_control);
  /* модель просит инструменты, получает результаты и заканчивает */
  const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
  const script = [
    [use('1', 'set_plan', { steps: [{ title: 'посчитать', status: 'doing' }] }), use('2', 'calculate', { id: 'vat', values: { s: 1000 } }), use('3', 'task_add', { title: 'Позвонить' })],
    [use('4', 'money_add', { type: 'out', sum: 7 }), use('5', 'tasks_list', {}), use('6', 'nope', {})],
    [{ type: 'text', text: 'Готово' }],
  ];
  const seen = [], asked = [], s = A.newSession('agent');
  A.addUser(s.api, [{ type: 'text', text: 'сделай' }]);
  const stream = async o => { seen.push(plain(o.messages)); const blocks = script.shift(); return { blocks, text: blocks.map(x => x.text || '').join(''), sources: [], stop: blocks[0].type === 'text' ? 'end_turn' : 'tool_use' }; };
  const before = W.tasks().length;
  await A.loop({ session: s, stream, system: 's', tools: A.TOOLS, update() {}, save: async () => {}, confirm: async what => { asked.push(what); return what === 'Добавить задачу'; } });
  assert.equal(seen.length, 3);
  const res = seen[2][4].content;
  assert.deepEqual(res.map(x => [x.tool_use_id, !!x.is_error]), [['4', true], ['5', true], ['6', true]]);
  assert.equal(W.tasks().length, before + 1); assert.deepEqual(asked, ['Добавить задачу', 'Записать в учёт денег', 'Разрешить читать ваши записи?']);
  assert.match(seen[1][2].content[1].content, /result/); assert.equal(s.plan[0].status, 'doing');
  assert.ok(s.log.some(e => e.k === 'calc') && s.log.some(e => e.k === 'text' && e.text === 'Готово'));
  /* только чтение: не спрашиваем и не меняем */
  const ro = Object.assign(A.newSession('assistant'), { perm: 'read' }), ctx = { session: ro, out() {}, plan() {}, update() {}, confirm: async () => { throw new Error('не должен спрашивать'); } };
  assert.ok((await A.useTool(use('7', 'task_add', { title: 'x' }), ctx)).is_error);
  /* автоматизацию подтверждают всегда, даже при «без вопросов» */
  let n = 0; const auto = Object.assign(A.newSession('agent'), { perm: 'auto' }), c2 = { session: auto, out() {}, plan() {}, update() {}, confirm: async () => { n++; return false; } };
  await A.useTool(use('8', 'automation_add', { title: 't', prompt: 'p', every: 'day' }), c2); assert.equal(n, 1); assert.equal(A.autos().length, 0);
  /* после остановки на вызове инструмента история остаётся правильной */
  const api = [{ role: 'user', content: [{ type: 'text', text: 'a' }] }, { role: 'assistant', content: [use('9', 'calculate', {})] }];
  A.addUser(api, [{ type: 'text', text: 'продолжай' }]);
  assert.deepEqual(plain(api[2].content.map(x => x.type)), ['tool_result', 'text']);
  A.addUser(api, [{ type: 'text', text: 'ещё' }]); assert.equal(api.length, 3);
  const a = A.addAuto({ title: 't', prompt: 'p', every: 'day' }); assert.ok(A.autoDue(a, Date.now())); assert.ok(!A.autoDue({ ...a, last: Date.now() }, Date.now())); assert.ok(!A.autoDue({ ...a, on: false }, Date.now()));
  assert.deepEqual(plain(A.csvRows('a;"b;c"\n007;=1+1')), [['a', 'b;c'], ['007', '=1+1']]);
  const xml = A.sheetXml(A.csvRows('007;12,5;=1+1')); assert.ok(!/<f>/.test(xml)); assert.match(xml, /<c r="B1"><v>12\.5<\/v>/); assert.match(xml, />007</);
  assert.equal(A.cleanName('../a/b.txt'), '_a_b.txt');
});

test('PDF: номера страниц и разделение', () => {
  const P = window.PDF;
  assert.deepEqual(plain(P.pages('1-3, 5, 8-', 9)), [0, 1, 2, 4, 7, 8]);
  assert.deepEqual(plain(P.pages('3-1', 3)), [2, 1, 0]);
  assert.deepEqual(plain(P.pages('', 3, true)), [0, 1, 2]);
  for (const bad of ['0', '4', 'a', '']) assert.throws(() => P.pages(bad, 3));
  assert.deepEqual(plain(P.splitPlan(5, 'every', 2)), [[0, 1], [2, 3], [4]]);
  assert.deepEqual(plain(P.splitPlan(4, 'ranges', '1-2; 4')), [[0, 1], [3]]);
  assert.equal(P.splitPlan(3, 'each').length, 3);
  assert.throws(() => P.splitPlan(3, 'every', 0));
  assert.equal(P.ui.toSpec([4, 0, 1, 2, 7]), '1-3, 5, 8');
});

test('PDF: координаты, перспектива, переносы страниц', () => {
  const P = window.PDF, box = { x: 0, y: 0, width: 200, height: 300 };
  assert.deepEqual(plain(P.toPdf(box, 0, 10, 20)), { x: 10, y: 280 });
  assert.deepEqual(plain(P.toPdf(box, 90, 10, 20)), { x: 20, y: 10 });
  assert.deepEqual(plain(P.toPdf(box, 180, 10, 20)), { x: 190, y: 20 });
  assert.deepEqual(plain(P.toPdf(box, -90, 10, 20)), { x: 180, y: 290 });
  const from = [[0, 0], [100, 0], [100, 100], [0, 100]], to = [[10, 20], [90, 15], [95, 110], [5, 100]], h = P.homography(from, to);
  from.forEach(([x, y], i) => P.apply(h, x, y).forEach((v, k) => near(v, to[i][k], 1e-6)));
  assert.deepEqual(plain(P.breaks(250, 100, [{ y: 90, h: 20 }])), [0, 90, 190, 250]);
});

test('PDF: структура текста и Markdown', () => {
  const P = window.PDF, t = (s, x, base, size = 10, w = s.length * 5) => ({ s, x, base, size, w, angle: 0 });
  const ls = P.lines([t('Отчёт', 50, 40, 20), t('Товар', 50, 80), t('Цена', 300, 80), t('Лист', 50, 95), t('1 200', 300, 95), t('• пункт', 50, 140)]);
  assert.equal(ls.length, 4);
  const blocks = P.blocks(ls, 10, 500);
  assert.deepEqual(plain(blocks.map(b => b.type)), ['h', 'table', 'li']);
  assert.deepEqual(plain(blocks[1].rows), [['Товар', 'Цена'], ['Лист', '1 200']]);
  const md = P.markdown([{ blocks }]);
  assert.match(md, /^# Отчёт/); assert.match(md, /\| Товар \| Цена \|\n\| --- \| --- \|/); assert.match(md, /- пункт/);
  assert.equal(P.paragraphs(ls).length, 6 - 1);
  assert.deepEqual(plain(P.parseList('вот: ["a","b"]', 2)), ['a', 'b']);
  assert.throws(() => P.parseList('["a"]', 2));
});

test('PDF: zip и документы Office', async () => {
  const P = window.PDF, read = async (z, n) => new TextDecoder().decode(await P.unzip(z).get(n)());
  const long = 'Привет, мир! '.repeat(50), z = await P.zip([{ name: 'а.txt', data: long }]);
  assert.ok(z.length < long.length); assert.equal(await read(z, 'а.txt'), long);
  assert.equal(P.cellNumber('1 200,5'), 1200.5); assert.equal(P.cellNumber('1,234,567.5'), 1234567.5);
  for (const text of ['007', '1234567890123456', '12 34', 'abc']) assert.equal(P.cellNumber(text), null);
  assert.equal(P.colName(0), 'A'); assert.equal(P.colName(27), 'AB');
  const x = await P.xlsx([{ name: 'Лист/1', rows: [['007', '12,5', '=1+1', '<b>']] }]), sheet = await read(x, 'xl/worksheets/sheet1.xml');
  assert.ok(!sheet.includes('<f>')); assert.match(sheet, /<v>12\.5<\/v>/); assert.match(sheet, /&lt;b&gt;/);
  const d = await P.docx([{ w: 595, h: 842, blocks: [{ type: 'p', size: 11, runs: [{ text: 'A & B' }] }] }]);
  assert.match(await read(d, 'word/document.xml'), /A &amp; B/);
  const s = await P.pptx([{ w: 720, h: 405, texts: [{ x: 1, y: 1, w: 100, h: 20, text: 'Слайд', size: 14 }] }]);
  assert.match(await read(s, 'ppt/slides/slide1.xml'), /<a:t>Слайд<\/a:t>/);
  const icc = P.srgbProfile(), view = new DataView(icc.buffer);
  assert.equal(view.getUint32(0), icc.length); assert.equal(new TextDecoder().decode(icc.subarray(36, 40)), 'acsp');
});

test('PDF: все инструменты на месте и переведены', () => {
  const tools = window.CALCS.filter(c => c.cat === 'pdf');
  assert.equal(tools.length, 34);
  assert.deepEqual(plain(tools.filter(c => !window.UZ[c.title] || !window.UZ[c.desc]).map(c => c.id)), []);
});

test('общий ключ ИИ: только вошедшие, лимиты, ключ не уходит в браузер', async () => {
  const load = f => import(pathToFileURL(path.join(ROOT, 'functions', f)));
  const [ai, admin] = await Promise.all([load('api/ai.js'), load('api/aikey.js')]);
  const meta = new Map(); let user = { id: '7' };
  const env = { ADMIN_TG_IDS: '1', DB: { prepare: sql => { let a = []; const st = { bind: (...v) => { a = v; return st; }, first: async () => (/FROM sessions/.test(sql) ? user : meta.has(a[0]) ? { v: meta.get(a[0]) } : null), run: async () => { if (/CAST/.test(sql)) meta.set(a[0], String((Number(meta.get(a[0])) || 0) + (meta.has(a[0]) ? a[1] : a[1]))); else if (/^INSERT/.test(sql)) meta.set(a[0], a[1]); else if (/k = \?1/.test(sql)) meta.delete(a[0]); } }; return st; } } };
  const KEY = 'sk-ant-' + 'x'.repeat(40), sent = []; let upstream = () => new Response('data: ok\n\n', { headers: { 'content-type': 'text/event-stream' } });
  const real = global.fetch; global.fetch = async (url, o) => { sent.push([url, o]); return upstream(); };
  const req = (url, body, h = {}) => new Request('https://x.uz' + url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: Object.assign({ origin: 'https://x.uz', 'x-requested-with': 'app', cookie: 'sid=' + 'a'.repeat(64) }, h) });
  const msg = { model: 'claude-haiku-5-5', messages: [{ role: 'user', content: 'a' }], stream: true, max_tokens: 999999, mcp_servers: [{}], tools: [{ type: 'web_search_20260209', max_uses: 500 }] };
  const post = async (body = msg, h) => { const r = await ai.onRequestPost({ request: req('/api/ai', body, h), env }); const text = await r.text(); return [r.status, text]; };
  const setKey = b => admin.onRequestPost({ request: req('/api/aikey', b), env });
  try {
    assert.equal((await post())[0], 503);                                   // ключа ещё нет
    assert.equal((await setKey({ a: 'save', key: KEY })).status, 403);      // не администратор
    user = { id: '1' };
    assert.equal((await setKey({ a: 'save', key: 'abc' })).status, 400);
    const saved = await (await setKey({ a: 'save', key: KEY, perUser: 2, total: 3 })).text();
    assert.ok(!saved.includes(KEY)); assert.match(saved, /sk-ant-…xxxx/);
    user = { id: '7' }; sent.length = 0;
    const status = await (await ai.onRequestGet({ request: req('/api/ai'), env })).text();
    assert.ok(!status.includes('sk-ant')); assert.deepEqual(plain(JSON.parse(status)), { server: true, ready: true, user: true, admin: false, used: 0, limit: 2, models: ['claude-sonnet-5-5', 'claude-haiku-5-5'] });
    assert.equal((await post(msg, { origin: 'https://evil.com' }))[0], 403);
    assert.equal((await post({ ...msg, model: 'other' }))[0], 400);
    assert.equal((await post({ ...msg, tools: [{ type: 'code_execution_20250825' }] }))[0], 400);
    assert.deepEqual(await post(), [200, 'data: ok\n\n']);
    const out = JSON.parse(sent[0][1].body); assert.equal(sent[0][1].headers['x-api-key'], KEY);
    assert.equal(out.max_tokens, 64000); assert.equal(out.tools[0].max_uses, 15); assert.ok(!('mcp_servers' in out));
    upstream = () => new Response(JSON.stringify({ error: { message: 'Your credit balance is too low' } }), { status: 400 });
    const broke = await post(); assert.equal(broke[0], 503); assert.match(broke[1], /bad_key/);   // неудачный запрос лимит не тратит
    upstream = () => new Response('ok');
    assert.equal((await post())[0], 200);
    const over = await post(); assert.equal(over[0], 429); assert.match(over[1], /"limit"/);
    user = { id: '8' }; assert.equal((await post())[0], 200);
    const all = await post(); assert.equal(all[0], 429); assert.match(all[1], /limit_all/);
    user = { id: '1' }; assert.equal((await post())[0], 200);               // администратора лимиты не останавливают
    user = null; assert.equal((await post())[0], 401);
    assert.equal(JSON.parse(await (await ai.onRequestGet({ request: req('/api/ai'), env })).text()).user, false);
    user = { id: '9' }; [...meta.keys()].filter(k => k.startsWith('ai_use:')).forEach(k => meta.delete(k)); sent.length = 0;
    await post({ ...msg, model: 'claude-opus-5-5', fallbacks: 'default' }); assert.equal(JSON.parse(sent[0][1].body).model, 'claude-sonnet-5-5');   // запрещённая участнику модель подменяется
    user = { id: '1' }; await setKey({ a: 'save', models: ['claude-haiku-5-5'] }); user = { id: '9' }; sent.length = 0;
    await post({ ...msg, model: 'claude-opus-5-5', fallbacks: 'default' }); const small = JSON.parse(sent[0][1].body); assert.equal(small.model, 'claude-haiku-5-5'); assert.ok(!small.fallbacks);
    user = { id: '1' }; sent.length = 0; await post({ ...msg, model: 'claude-opus-5-5' }); assert.equal(JSON.parse(sent[0][1].body).model, 'claude-opus-5-5');   // администратору доступны все
  } finally { global.fetch = real; }
});

test('QR: все версии, содержимое и разбор', () => {
  const Q = window.QR, T = window.QRT;
  assert.deepEqual([Q.capacity(1, 'M'), Q.capacity(6, 'M'), Q.capacity(40, 'L'), Q.capacity(40, 'H')], [14, 106, 2953, 1273]);
  assert.equal(Q.matrix('a').length, 21); assert.equal(Q.matrix('x'.repeat(2953), 'L').length, 177);
  assert.throws(() => Q.matrix('x'.repeat(2954), 'L'));
  const wifi = T.payload('wifi', { ssid: 'Cafe;1', pass: 'a:b"c\\', sec: 'WPA' });
  assert.deepEqual(plain(T.parse(wifi).rows.slice(0, 2)), [['Название сети', 'Cafe;1'], ['Пароль', 'a:b"c\\']]);
  const card = T.parse(T.payload('card', { name: 'Иван Петров', org: 'ООО; Альфа', tel: '+998 90 123 45 67' }));
  assert.equal(card.kind, 'card'); assert.ok(card.rows.some(r => r[1] === '+998901234567')); assert.ok(card.rows.some(r => r[1] === 'ООО; Альфа'));
  assert.equal(T.payload('url', { url: 'toppro.uz' }), 'https://toppro.uz');
  assert.throws(() => T.payload('url', { url: 'javascript:alert(1)' }));
  assert.equal(T.parse('javascript:alert(1)').link, '');
  assert.equal(T.payload('whatsapp', { tel: '+998 90 123-45-67', text: 'a b' }), 'https://wa.me/998901234567?text=a%20b');
  const pay = T.payload('payme', { merchant: 'abcdef1234567890', amount: '15 000', order: '7' });
  assert.equal(Buffer.from(pay.split('/').pop(), 'base64').toString(), 'm=abcdef1234567890;ac.order_id=7;a=1500000');
  assert.match(T.payload('click', { service: '1', merchant: '2', amount: '100' }), /service_id=1&merchant_id=2&amount=100$/);
  const d = T.draw('<x>', { caption: '<script>', fg: 'red"/>', logo: 'data:text/html,x' });
  assert.ok(!d.svg.includes('<script') && !d.svg.includes('red"') && !d.svg.includes('<image'));
  assert.deepEqual(plain(T.rows('A | https://a.uz\nB\tтекст\n\nпросто')), [{ label: 'A', text: 'https://a.uz' }, { label: 'B', text: 'текст' }, { label: '', text: 'просто' }]);
  const tools = window.CALCS.filter(c => c.cat === 'qr');
  assert.equal(tools.length, 8); assert.ok(tools.every(c => window.UZ[c.title] && window.UZ[c.desc]));
});

test('динамические QR: только свои ссылки, только веб-адреса, счётчик', async () => {
  const load = f => import(pathToFileURL(path.join(ROOT, 'functions', f)));
  const [api, go] = await Promise.all([load('api/qr.js'), load('q/[id].js')]);
  const links = new Map(); let user = { id: '5' }, counted = 0;
  const DB = { batch: async l => { counted += l.length; }, prepare: sql => { let a = []; const st = { bind: (...v) => { a = v; return st; }, all: async () => ({ results: [] }),
    first: async () => (/FROM sessions/.test(sql) ? user : /COUNT/.test(sql) ? { total: links.size, recent: 0 } : links.get(a[0]) || null),
    run: async () => { if (/^INSERT INTO qr_links/.test(sql)) links.set(a[0], { user_id: a[1], title: a[2], url: a[3], off: 0 }); else if (/^UPDATE qr_links SET title/.test(sql)) Object.assign(links.get(a[0]), { title: a[1], url: a[2], off: a[3] }); else if (/^DELETE FROM qr_links/.test(sql)) links.delete(a[0]); } }; return st; } };
  const env = { DB, ADMIN_TG_IDS: '1' };
  const post = body => api.onRequestPost({ env, request: new Request('https://x.uz/api/qr', { method: 'POST', body: JSON.stringify(body), headers: { origin: 'https://x.uz', 'x-requested-with': 'app', cookie: 'sid=' + 'a'.repeat(64) } }) });
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'https://x.uz/q/abc', 'https://a:b@evil.com', 'http://localhost']) assert.equal((await post({ a: 'create', url })).status, 400, url);
  const id = (await (await post({ a: 'create', url: 'https://a.uz/menu', title: 'Меню' })).json()).id;
  const visit = (ua = 'Mozilla/5.0') => go.onRequestGet({ env, params: { id }, request: new Request('https://x.uz/q/' + id, { headers: { 'user-agent': ua } }) });
  const r = await visit(); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://a.uz/menu'); assert.equal(counted, 2);
  await visit('TelegramBot'); assert.equal(counted, 2);
  user = { id: '6' }; assert.equal((await post({ a: 'update', id, url: 'https://evil.com' })).status, 404); assert.equal((await post({ a: 'delete', id })).status, 404);
  user = { id: '5' }; assert.equal((await post({ a: 'update', id, off: true })).status, 200); assert.equal((await visit()).status, 404);
  user = { id: '1' }; assert.equal((await post({ a: 'delete', id })).status, 200); assert.equal(links.size, 0);
  user = null; assert.equal((await post({ a: 'create', url: 'https://a.uz' })).status, 401);
});

test('расход ИИ: счётчики из потока, стоимость и сводка', async () => {
  const U = await import(pathToFileURL(path.join(ROOT, 'functions/_lib/aiusage.js')));
  const sse = ['event: message_start', 'data: {"type":"message_start","message":{"model":"claude-sonnet-5-5","usage":{"input_tokens":1000000,"cache_read_input_tokens":0,"output_tokens":1}}}', '', 'data: {"type":"content_block_delta","delta":{"text":"секрет"}}', 'data: {"type":"message_delta","usage":{"output_tokens":100000,"server_tool_use":{"web_search_requests":2}}}', ''].join('\n');
  const bytes = new TextEncoder().encode(sse);
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } });
  const u = await U.readUsage(stream, 'claude-haiku-5-5');
  assert.deepEqual(plain(u), { model: 'claude-sonnet-5-5', tin: 1000000, tout: 100000, cw: 0, cr: 0, ws: 2, big: 0 });
  assert.ok(Math.abs(U.cost(u) - (2 + 1 + 0.02)) < 1e-9);
  const json = await U.readUsage(new Response(JSON.stringify({ model: 'claude-haiku-5-5', usage: { input_tokens: 200000, output_tokens: 10 } })).body, 'claude-haiku-5-5');
  assert.equal(json.big, 1); assert.ok(Math.abs(U.cost(json) - (200000 * 0.5 + 10 * 2.5) / 1e6) < 1e-12);
  const day = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const rows = [{ day, user_id: '7', model: 'claude-sonnet-5-5', big: 0, n: 3, tin: 1000000, tout: 0, cw: 0, cr: 0, ws: 0, name: 'А' }, { day, user_id: '8', model: 'claude-opus-5-5', big: 0, n: 1, tin: 1000000, tout: 0, cw: 0, cr: 0, ws: 0, name: 'Б' }];
  const r = await U.report({ DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }) } }, 7);
  assert.deepEqual(plain(r.users.map(x => [x.user_id, x.n, x.usd])), [['8', 1, 4], ['7', 3, 2]]);
  assert.equal(r.daily.length, 7); assert.equal(r.total.usd, 6);
});

test('отзывы: только свой сайт, ограничение частоты, уведомление админу', async () => {
  const api = await import(pathToFileURL(path.join(ROOT, 'functions/api/feedback.js')));
  const rows = [], meta = new Map(), sent = []; let broken = false;
  const DB = { prepare: sql => { let a = []; const st = { bind: (...v) => { a = v; return st; }, first: async () => (/FROM meta/.test(sql) ? { v: meta.get(a[0]) } : /FROM feedback/.test(sql) ? { c: rows.length } : null), run: async () => { if (/INTO meta/.test(sql)) meta.set(a[0], (meta.get(a[0]) || 0) + 1); else if (/INTO feedback/.test(sql)) { if (broken) throw new Error('no table'); rows.push(a); } } }; return st; } };
  const env = { DB, TELEGRAM_BOT_TOKEN: 't', ADMIN_TG_IDS: '1' };
  const real = global.fetch; global.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return new Response('{}'); };
  const post = (body, origin = 'https://x.uz') => api.onRequestPost({ env, request: new Request('https://x.uz/api/feedback', { method: 'POST', body: JSON.stringify(body), headers: { origin, 'x-requested-with': 'app' } }) });
  try {
    assert.equal((await post({ text: 'всё сломалось' }, 'https://evil.com')).status, 403);
    assert.equal((await post({ text: 'ой' })).status, 400);
    assert.equal((await post({ kind: 'bug', text: 'не считает\nтрубу', contact: '@abcd', page: 'pipe' })).status, 200);
    assert.equal(rows.length, 1); assert.match(sent[0].text, /Ошибка[\s\S]*гость[\s\S]*@abcd[\s\S]*не считает\nтрубу/);
    for (let i = 0; i < 4; i++) await post({ text: 'ещё сообщение' });
    assert.equal((await post({ text: 'шестое подряд' })).status, 429);
    rows.length = 0; broken = true; sent.length = 0;
    assert.equal((await post({ text: 'без таблицы' })).status, 200); assert.equal(sent.length, 1);
  } finally { global.fetch = real; }
});

test('поиск по смыслу: синонимы, окончания, опечатки, раскладка', () => {
  const top = (q, n = 5) => window.Search.find(window.CALCS, q).slice(0, n).map(c => c.id);
  const has = (q, id, n) => assert.ok(top(q, n).includes(id), q + ' → ' + top(q, n).join(', '));
  has('склеить пдф', 'pdf-merge', 3); has('пароль вай фай', 'qr-wifi', 3); has('сжать pdf', 'pdf-compress', 3);
  has('визитка', 'qr-card', 3); has('трубу вес', top('вес трубы', 1)[0], 3); has('крдит', top('кредит', 1)[0], 3);
  assert.deepEqual(plain(top('rhtlbn', 3)), plain(top('кредит', 3)));
  assert.equal(top('фывапролдж йцукен').length + top('   ').length, 0); has('скдка', 'discount', 5); has('zarplata', 'salary', 3);
});

const fs = require('fs');
test('быстрый старт: список отложенных разделов актуален и ничего не потеряно', () => {
  const G = require('../tools/gen-lazy.cjs');
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('lazy.js'), G.build().replace(/\r\n/g, '\n'), 'выполните: node tools/gen-lazy.cjs');
  const html = read('index.html'), sw = read('sw.js');
  for (const f of Object.values(G.FILES).flat()) { assert.ok(!html.includes('src="' + f + '"'), f + ' не должен грузиться сразу'); assert.ok(sw.includes("'" + f + "'"), f + ' должен быть в офлайн-кэше'); }
  for (const m of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(sw.includes("'" + m[1] + "'"), m[1] + ' нет в офлайн-кэше');
});

test('офлайн: библиотеки из списка скачивания сохраняет service worker', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const isLib = new Function('return ' + /const isLib = (.*);\r?\n/.exec(sw)[1])();
  const urls = window.Extras.PACKS.flatMap(p => p.urls);
  assert.ok(urls.length > 20); assert.deepEqual(plain(urls.filter(u => !isLib(new URL(u)))), []);
  assert.ok(!isLib(new URL('https://cbu.uz/ru/arkhiv-kursov-valyut/json/')));
});

test('бот: сортамент, масса в метры, цена, стройка, кредит, узбекский', async () => {
  const { reply, answer, needsRates } = await mod('functions/_lib/botcalc.js');
  assert.match(answer('уголок 50х50х5 6 м'), /1 метр: 3,77 кг[\s\S]*Масса 6 м: 22,62 кг[\s\S]*ГОСТ 8509-93/);
  assert.match(answer('швеллер 12 24 м'), /Швеллер 12У[\s\S]*Масса 24 м: 249,6 кг/);
  assert.match(answer('балка 20 12 м'), /Двутавр 20 \(ГОСТ 8239-89\)[\s\S]*252 кг/);
  assert.match(answer('балка 20Б1'), /ГОСТ 26020-83/);
  assert.match(answer('швеллер 999'), /не найден/);
  assert.match(answer('труба 57х3,5 500 кг'), /500 кг = 108,2\d м/);
  assert.match(answer('арматура 12 100 м по 12 000'), /Сумма \(12 000 сум\/кг\): 1 065 \d{3} сум/);
  assert.match(answer('лист 10 1000х1000 1 шт по 12000000 за тонну'), /Сумма: 942 000 сум/);
  assert.match(answer('труба алюминий 40х2 10 м'), /алюминий[\s\S]*1 метр: 0,64\d? кг/);
  assert.match(answer('квадрат 20'), /1 метр: 3,14 кг/);
  assert.match(answer('полоса 40х4 6 м'), /Масса 6 м: 7,5\d? кг/);
  assert.match(answer('бетон 6х4х0,2'), /Объём: 4,8 м³/);
  assert.match(answer('площадь 4х5'), /Площадь: 20 м²/);
  assert.match(answer('кредит 10 000 000 24% 12'), /Платёж в месяц: 945 596/);
  assert.match(answer('quvur 57x3,5 12 m'), /Dumaloq quvur[\s\S]*Massa 12 m: 55,41 kg/);
  assert.equal(reply('arматура 12', null), null);
  assert.equal(reply('бетон 6х4х0,2').route, 'concrete');
  assert.equal(needsRates('арматура 12 100 м по 12000 сум'), false);
  assert.equal(needsRates('100 usd'), true);
  const { window } = load();
  for (const q of ['уголок 50х5', 'бетон 1х1х1', 'площадь 1х1', 'кредит 100 10% 2', 'ндс 100', '10% от 5', 'прописью 5', 'курс', '2+2']) {
    const r = reply(q, { USD: 1, EUR: 1, RUB: 1 });
    assert.ok(window.CALCS.some(c => c.id === r.route), 'нет раздела ' + r.route);
  }
});

test('ответ клиента: согласие, вопрос, отказ и проверка полей', async () => {
  const { onRequestPost } = await mod('functions/api/lead.js');
  const rows = [];
  const env = { DB: { prepare: sql => ({ bind: (...b) => ({ first: async () => (/FROM shares/.test(sql) ? { doc: '{"kind":"est","total":5}' } : { c: 0 }), run: async () => { rows.push([sql, b]); } }) }) } };
  const send = body => onRequestPost({ env, request: new Request('https://toppro.uz/api/lead', { method: 'POST', headers: { origin: 'https://toppro.uz', 'x-requested-with': 'app' }, body: JSON.stringify(body) }) });
  const into = t => rows.filter(r => r[0].includes('INSERT INTO ' + t)).length;
  assert.equal((await send({ id: 'abcdef12', answer: 'yes', name: 'Али', phone: '+998901234567' })).status, 200);
  assert.equal(into('leads'), 1); assert.equal(into('replies'), 1);
  assert.equal((await send({ id: 'abcdef12', answer: 'no', msg: 'дорого' })).status, 200);
  assert.equal(into('leads'), 1); assert.equal(into('replies'), 2);
  assert.equal((await send({ id: 'abcdef12', answer: 'ask', name: 'Али', phone: '+998901234567' })).status, 400);
  assert.equal((await send({ id: 'abcdef12', answer: 'toString', name: 'Али', phone: '+998901234567' })).status, 400);
  assert.equal((await send({ id: 'abcdef12', name: 'Али', phone: '+998901234567' })).status, 200); // старая страница
});

test('страница предложения: три ответа, отметка «принято», скрипт без ошибок', async () => {
  const { onRequestGet } = await mod('functions/s/[id].js');
  const { cleanDoc } = await mod('functions/api/share.js');
  for (const lang of ['ru', 'uz']) {
    const doc = JSON.stringify(cleanDoc({ kind: 'est', lang, items: [{ nm: 'x', q: 1, p: 2, sum: 2 }], total: 2 }));
    const env = { DB: { prepare: sql => ({ bind: () => ({ first: async () => (/FROM shares/.test(sql) ? { doc } : /FROM replies/.test(sql) ? { answer: 'yes', created: Date.UTC(2026, 11, 4) } : null), run: async () => {} }) }) } };
    const res = await onRequestGet({ params: { id: 'abcdef12' }, request: new Request('https://toppro.uz/s/abcdef12'), env });
    const html = await res.text();
    for (const a of ['yes', 'ask', 'no']) assert.ok(html.includes(`data-a="${a}"`));
    assert.match(html, lang === 'uz' ? /Taklif qabul qilingan/ : /Предложение принято/);
    assert.match(html, /04\.12\.2026/);
    new Function(html.split('<script>').pop().split('</script>')[0]);
  }
});

test('статистика: все разделы и действия проходят фильтр, чужие строки — нет', async () => {
  const { onRequestPost } = await mod('functions/api/hit.js');
  const seen = [];
  const env = { DB: { prepare: () => ({ bind: (d, k) => k }), batch: async list => seen.push(...list) } };
  const send = k => onRequestPost({ env, request: new Request('https://toppro.uz/api/hit', { method: 'POST', headers: { origin: 'https://toppro.uz', 'x-requested-with': 'app' }, body: JSON.stringify({ k }) }) });
  await send(['page:cat-metal', 'page:offline', 'act:share', 'act:search_miss']);
  assert.equal(seen.length, 4);
  assert.equal((await send(['act:что искали', 'page:../x', 'bot:metal'])).status, 400);
});

test('ошибки приложения: одинаковые складываются, потолок строк, чужие запросы не проходят', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:'), schema = fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8');
  db.exec(schema); db.exec(schema);
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...num(sql, args)).changes) } }), all: async () => ({ results: db.prepare(sql).all(...num(sql, args)) }) });
  /* D1 понимает ?1 ?2 по номерам, node:sqlite — тоже, но значения передаются объектом */
  const num = (sql, args) => (args.length ? [Object.fromEntries(args.map((v, i) => ['?' + (i + 1), v]))] : []);
  const env = { DB: { prepare: sql => stmt(sql) } };
  const { onRequestPost, MAX_ROWS } = await mod('functions/api/err.js');
  const send = (body, h = { origin: 'https://toppro.uz', 'x-requested-with': 'app' }) => onRequestPost({ env, request: new Request('https://toppro.uz/api/err', { method: 'POST', headers: h, body: JSON.stringify(body) }) });
  const e = { m: 'x is not defined', src: 'app.js:1', route: 'home', v: 'calc-v68', dev: 'mobile' };
  await send(e); await send(e);
  assert.deepEqual(db.prepare('SELECT n, ver, dev FROM errors').all().map(r => ({ ...r })), [{ n: 2, ver: 'calc-v68', dev: 'mobile' }]);
  assert.equal((await send(e, { origin: 'https://evil.example', 'x-requested-with': 'app' })).status, 403);
  assert.equal((await send({ m: '' })).status, 400);
  for (let i = 0; i < MAX_ROWS + 5; i++) await send({ m: 'ошибка ' + i });
  assert.equal(Number(db.prepare('SELECT COUNT(*) AS c FROM errors').get().c), MAX_ROWS);
  /* проверка сайта видит все таблицы из schema.sql */
  const health = await mod('functions/api/health.js');
  assert.deepEqual([...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map(m => m[1]).sort(), [...health.TABLES].sort());
  const j = await (await health.onRequestGet({ env })).json();
  assert.equal(j.ok, true); db.exec('DROP TABLE errors');
  assert.deepEqual((await (await health.onRequestGet({ env })).json()).missing, ['errors']);
});

test('ошибки приложения: из текста убираются личные данные, чужие скрипты не считаются', () => {
  const src = fs.readFileSync(path.join(ROOT, 'errlog.js'), 'utf8');
  const w = { addEventListener: () => {} }, loc = new URL('https://toppro.uz/#/x');
  new Function('window', 'location', 'navigator', src)(w, loc, {});
  const c = w.ErrLog.clean('Bad "Иван Петров, ул. Навои" ivan@mail.uz +998 90 123-45-67 https://toppro.uz/s/abc?k=1');
  assert.doesNotMatch(c, /Иван|mail|998|toppro/);
  assert.equal(w.ErrLog.place('https://toppro.uz/app.js', 12), 'app.js:12');
  assert.equal(w.ErrLog.place('chrome-extension://abc/x.js', 1), null);
});

test('задача из бота: разбор фразы и проверка суммы договора', async () => {
  const { reply } = await mod('functions/_lib/botcalc.js');
  const phrases = ['труба 25х3 200 м по 20300000 за тонну'];
  const { onRequestGet } = await mod('functions/api/calc.js');
  const get = q => onRequestGet({ request: new Request('https://toppro.uz/api/calc?q=' + encodeURIComponent(q)) });
  assert.equal((await get('')).status, 400); assert.equal((await get('что-то непонятное')).status, 404);
  const j = await (await get(phrases[0])).json(); near(j.task.kg, 325.53, 0.01);
  const T = window.Task, c0 = T.check(j.task.kg, 20300000);
  near(c0.net, 6608296, 2); near(c0.gross, 7401292, 3);
  assert.equal(T.check(j.task.kg, 20300000, 7401292).ok, true); assert.equal(T.check(j.task.kg, 20300000, 7401292).withVat, true);
  assert.equal(T.check(j.task.kg, 20300000, 6608300).withVat, false);
  const bad = T.check(j.task.kg, 20300000, 8000000); assert.equal(bad.ok, false); assert.ok(bad.diff > 590000);
});

test('договор в боте: ИИ только читает, массу и суммы считаем сами', async () => {
  const C = await mod('functions/_lib/contract.js');
  const row = (o) => Object.assign({ name: 'Труба 25х3', phrase: 'труба 25х3', length_m: 200, qty: 0, mass_kg: 0, price: 20300000, price_unit: 't', line_sum: 7401292 }, o);
  const good = C.analyze({ items: [row()], total: 7401292, vat: 'included' });
  near(good.items[0].calc, 325.53, 0.01); assert.equal(good.items[0].cmp.ok, true); assert.equal(good.items[0].cmp.withVat, true); assert.equal(good.totalCmp.ok, true);
  assert.match(C.report(good), /325,53 кг[\s\S]*✅ Сумма в договоре 7 401 292 сходится \(с НДС\)[\s\S]*Расхождений не нашёл/);
  const url = C.buttons(good, 'https://toppro.uz')[0][0].url;
  assert.equal(decodeURIComponent(url), 'https://toppro.uz/#/task?q=труба 25х3 200 м по 20300000 за тонну&s=7401292');
  /* завышенная масса: сумма «сходится» с массой поставщика, но не с расчётной */
  const fat = C.analyze({ items: [row({ mass_kg: 360, line_sum: 8184960 })], total: 9000000 });
  assert.equal(fat.items[0].cmp.ok, false);
  assert.match(C.report(fat), /Масса в договоре больше расчётной на 10,6%[\s\S]*⚠️ В договоре 8 184 960[\s\S]*не равно сумме строк[\s\S]*Расхождений: 3/);
  const other = C.analyze({ items: [row({ name: 'Краска', phrase: '', length_m: 0, qty: 5, price: 1000, price_unit: 'pcs', line_sum: 5000 }), row({ phrase: '', length_m: 0, price_unit: 'unknown' })] });
  assert.equal(other.items[0].cmp.ok, true); assert.match(C.report(other), /проверить не смог[\s\S]*проверено не всё/);
  assert.equal(C.looksLikeContract('труба 25х3 200 м по 20300000 за тонну'), false);
  assert.equal(C.looksLikeContract('Договор поставки. ' + 'Труба стальная 25х3, 200 м, сумма 7401292. '.repeat(6)), true);
});

test('договор в боте: чтение Word, запрос к Claude, лимиты и доступ', async () => {
  const C = await mod('functions/_lib/contract.js');
  const zlib = require('zlib');
  const xml = Buffer.from('<w:document><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Труба 25х3</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>200 м &amp; НДС</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:document>');
  const name = Buffer.from('word/document.xml'), z = zlib.deflateRawSync(xml);
  const le = (n, s) => { const b = Buffer.alloc(s); b.writeUIntLE(n, 0, s); return b; };
  const local = Buffer.concat([le(0x04034b50, 4), le(20, 2), le(0, 2), le(8, 2), le(0, 4), le(0, 4), le(z.length, 4), le(xml.length, 4), le(name.length, 2), le(0, 2), name, z]);
  const central = Buffer.concat([le(0x02014b50, 4), le(20, 2), le(20, 2), le(0, 2), le(8, 2), le(0, 4), le(0, 4), le(z.length, 4), le(xml.length, 4), le(name.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(0, 4), name]);
  const end = Buffer.concat([le(0x06054b50, 4), le(0, 4), le(1, 2), le(1, 2), le(central.length, 4), le(local.length, 4), le(0, 2)]);
  const bytes = new Uint8Array(Buffer.concat([local, central, end]));
  const block = await C.fileBlock(bytes, '', 'dogovor.docx');
  assert.match(block.text, /Труба 25х3 \| 200 м & НДС/);
  assert.equal((await C.fileBlock(new Uint8Array([37, 80, 68, 70]), 'application/pdf', 'a.pdf')).source.data, 'JVBERg==');
  assert.equal(await C.fileBlock(new Uint8Array(4), 'application/zip', 'a.zip'), null);

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8'));
  const args = a => (a.length ? [Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))] : []);
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), first: async () => db.prepare(sql).get(...args(a)) || null, run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args(a)).changes) } }), all: async () => ({ results: db.prepare(sql).all(...args(a)) }) });
  const env = { DB: { prepare: s => stmt(s) }, ANTHROPIC_API_KEY: 'test-key', TELEGRAM_BOT_TOKEN: 't', ADMIN_TG_IDS: '1' };
  const { contract } = await mod('functions/api/tg/webhook.js');
  const sent = [], asked = [], real = global.fetch;
  global.fetch = async (u, o) => {
    if (String(u).includes('api.anthropic.com')) { asked.push(JSON.parse(o.body)); return new Response(JSON.stringify({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ is_contract: true, currency: 'сум', items: [{ name: 'Труба 25х3', phrase: 'труба 25х3', length_m: 200, qty: 0, mass_kg: 0, price: 20300000, price_unit: 't', line_sum: 7401292 }], total: 7401292, vat: 'included', notes: '' }) }] })); }
    sent.push(JSON.parse(o.body)); return new Response('{"ok":true}');
  };
  try {
    const msg = id => ({ from: { id }, chat: { id, type: 'private' }, text: 'Договор: труба 25х3, 200 м, сумма 7401292' });
    await contract(env, msg(555), 1);
    assert.equal(asked.length, 0); assert.match(sent.at(-1).text, /войдите на toppro\.uz/);
    await contract(env, msg(1), 2); await contract(env, msg(1), 2);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].output_config.format.type, 'json_schema'); assert.equal(asked[0].tool_choice, undefined); assert.equal(asked[0].thinking, undefined);
    assert.match(sent.at(-1).text, /сходится \(с НДС\)/); assert.match(sent.at(-1).reply_markup.inline_keyboard[0][0].url, /#\/task\?q=/);
    assert.equal(db.prepare('SELECT SUM(n) AS n FROM ai_usage').get().n, 1);
  } finally { global.fetch = real; }
});

test('дата прописью (русский и узбекский)', () => {
  const r = window.dateToWords('2026-12-12');
  assert.equal(r.ruNom, 'Двенадцатое декабря две тысячи двадцать шестого года');
  assert.equal(r.ruGen, 'двенадцатого декабря две тысячи двадцать шестого года');
  assert.equal(r.uz, 'Ikki ming yigirma oltinçi yil õn ikkinçi dekabr');
  assert.equal(r.digits, '12.12.2026');
  assert.equal(window.dateToWords('2000-01-01').ruGen, 'первого января двухтысячного года');
  assert.equal(window.dateToWords('2025-03-23').ruGen, 'двадцать третьего марта две тысячи двадцать пятого года');
  assert.equal(window.dateToWords('1999-09-03').ruGen, 'третьего сентября тысяча девятьсот девяносто девятого года');
  assert.ok(window.dateToWords('2026-02-30').error);
  assert.ok(window.dateToWords('').error);
});

test('сумма прописью: тенге и юань', () => {
  const k = window.numToWords('1250000.50', 'kzt');
  assert.equal(k.ru, 'Один миллион двести пятьдесят тысяч тенге 50 тиынов');
  const c = window.numToWords('22', 'cny');
  assert.equal(c.ru, 'Двадцать два юаня 00 фэней');
  assert.equal(c.uz, 'Yigirma ikki yuan 00 fen');
});

test('«Мой IP-адрес»: функция возвращает адрес и ничего не хранит', async () => {
  const { onRequestGet } = await mod('functions/api/ip.js');
  const r = await onRequestGet({ request: { headers: new Headers({ 'cf-connecting-ip': '203.0.113.7' }), cf: { country: 'UZ', asn: 8193, asOrganization: 'Test ISP' } } });
  assert.deepEqual(await r.json(), { ip: '203.0.113.7', v6: false, country: 'UZ', asn: 8193, org: 'Test ISP' });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const r6 = await onRequestGet({ request: { headers: new Headers({ 'cf-connecting-ip': '2001:db8::1' }) } });
  assert.equal((await r6.json()).v6, true);
});

test('инструменты разработчика: JSON, Base64, URL, хэши, UUID, пароли, цвета, время, регулярки', async () => {
  const D = window.DevKit;
  assert.equal(D.jsonFormat('{"b":1,"a":[1,2]}', 'min').out, '{"b":1,"a":[1,2]}');
  assert.equal(D.jsonFormat('{"b":1,"a":2}', 'sort', '2').out, '{\n  "a": 2,\n  "b": 1\n}');
  assert.ok(D.jsonFormat('{"a":', 'pretty').error);
  assert.equal(D.b64enc('Привет, мир'), '0J/RgNC40LLQtdGCLCDQvNC40YA=');
  assert.equal(D.b64dec('0J/RgNC40LLQtdGCLCDQvNC40YA=').out, 'Привет, мир');
  assert.equal(D.b64enc('???>>>', true), 'Pz8_Pj4-');
  assert.equal(D.b64dec('Pz8_Pj4-').out, '???>>>');
  assert.ok(D.b64dec('не base64!').error);
  assert.equal(D.urlDec('%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82').out, 'привет');
  assert.ok(D.urlDec('%E0%A4%A').error);
  /* известные значения хэшей */
  assert.equal(D.md5(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(D.md5('abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(D.md5('The quick brown fox jumps over the lazy dog'), '9e107d9d372bb6826bd81d3542a419d6');
  assert.equal(D.md5('a'.repeat(100)), '36a92cc94a9e0fa21f625f8bfb007adf');
  assert.equal(await D.digest('SHA-256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await D.digest('SHA-1', 'abc'), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.match(D.uuid4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const u7 = D.uuid7(0x0123456789ab);
  assert.match(u7, /^01234567-89ab-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const p = D.genPassword({ length: 20, lower: 1, upper: 1, digits: 1, symbols: 1, noAmbiguous: 1 });
  assert.equal(p.out.length, 20);
  assert.ok(/[a-z]/.test(p.out) && /[A-Z]/.test(p.out) && /\d/.test(p.out) && /[!@#$%^&*\-_=+?]/.test(p.out) && !/[0OlI1]/.test(p.out));
  assert.ok(D.genPassword({ length: 10 }).error);
  assert.equal(D.genPassword({ length: 1000, digits: 1 }).out.length, 128);
  assert.deepEqual(plain(D.colorParse('#0ea5e9')), { r: 14, g: 165, b: 233 });
  assert.deepEqual(plain(D.colorParse('#fff')), { r: 255, g: 255, b: 255 });
  assert.deepEqual(plain(D.colorParse('rgb(14, 165, 233)')), { r: 14, g: 165, b: 233 });
  assert.equal(D.colorParse('rgb(300,0,0)'), null);
  assert.equal(D.colorOut({ r: 255, g: 0, b: 0 }).hsl, 'hsl(0, 100%, 50%)');
  assert.equal(D.colorOut(D.colorParse('hsl(120, 100%, 25%)')).hex, '#008000');
  assert.equal(D.tsOut(D.tsFromInput('1700000000')).iso, '2023-11-14T22:13:20.000Z');
  assert.equal(D.tsOut(D.tsFromInput('1700000000123')).sec, 1700000000);
  assert.equal(D.tsFromInput('мусор'), null);
  const r = D.regexRun('(\\d+)-(\\d+)', 'i', 'a 12-34 b 5-6');
  assert.equal(r.matches.length, 2); assert.deepEqual(plain(r.matches[0].groups), ['12', '34']);
  assert.ok(D.regexRun('(', '', 'x').error);
  assert.equal(D.regexRun('x*', '', 'ab').matches.length, 3);
  assert.equal(D.CASE_FORMS.camel(D.caseWords('user first_name')), 'userFirstName');
  assert.equal(D.CASE_FORMS.snake(D.caseWords('helloWorldFoo')), 'hello_world_foo');
  assert.equal(D.CASE_FORMS.constant(D.caseWords('my-var name')), 'MY_VAR_NAME');
});

test('английская версия: перевод есть для каждой строки узбекского словаря и для всех калькуляторов', () => {
  const miss = Object.keys(window.UZ).filter(k => !window.EN[k] && !/^[\d\s.,:;·×\-—+=%/()°²³A-Za-z]*$/.test(k));
  assert.deepEqual(plain(miss), [], 'нет английского перевода (добавьте в i18n-en.js): ' + miss.slice(0, 5).join(' | '));
  app.setLang('en');
  assert.equal(app.tr('Калькулятор'), 'Calculator');
  assert.equal(app.tr('Делим на 12'), 'Divide by 12');
  assert.equal(app.tr('ГОСТ 8509-93'), 'GOST 8509-93');
  assert.match(app.fmt(1250000.5, 2), /^1,250,000\.5$/);
  const noTitle = window.CALCS.filter(c => /[А-Яа-я]/.test(app.tr(c.title)) || /[А-Яа-я]/.test(app.tr(c.desc))).map(c => c.id);
  assert.deepEqual(plain(noTitle), []);
  app.setLang('ru');
});

test('секундомер и таймер: формат времени, разбор ввода, круги', () => {
  const T = window.TimeKit;
  assert.equal(T.fmtTime(0), '00:00.00'); assert.equal(T.fmtTime(3723450), '1:02:03.45'); assert.equal(T.fmtTime(125000, false), '02:05');
  assert.equal(T.fmtTime(-5), '00:00.00');
  const ms = s => T.parseDuration(s);
  assert.equal(ms('5'), 300000); assert.equal(ms('1:30'), 90000); assert.equal(ms('1:02:03'), 3723000);
  assert.equal(ms('90 с'), 90000); assert.equal(ms('2 ч 5 мин'), 7500000); assert.equal(ms('1,5 мин'), 90000); assert.equal(ms(''), 0); assert.equal(ms('abc'), 0);
  const s = plain(T.lapStats([1000, 3500, 4000]));
  assert.deepEqual(s.laps.map(l => l.lap), [1000, 2500, 500]); assert.equal(s.best, 2); assert.equal(s.worst, 1);
  assert.equal(plain(T.lapStats([1000])).best, -1);
  for (const id of ['time-stopwatch', 'time-timer', 'ph-convert']) assert.ok(window.CALCS.some(c => c.id === id), id);
});

test('калории и часовые пояса', () => {
  const r = run('calories', { sex: 'm', age: 30, w: 70, h: 175, act: '1.2', goal: '0' }).res;
  near(r.find(x => x.l === 'Основной обмен').v, 1648.75, .01); near(r.find(x => x.l === 'Калорий в день по цели').v, 1978.5, .01);
  near(run('calories', { sex: 'f', age: 30, w: 60, h: 165, act: '1.2', goal: '-0.2' }).res.find(x => x.l === 'Основной обмен').v, 1320.25, .01);
  const T = window.TimeKit, ts = Date.UTC(2026, 0, 15, 12, 0);
  assert.equal(T.offsetMin(ts, 'Asia/Tashkent'), 300); assert.equal(T.offsetMin(ts, 'Europe/Moscow'), 180); assert.equal(T.offsetMin(Date.UTC(2026, 6, 1), 'America/New_York'), -240);
  assert.equal(T.wallToUtc(2026, 1, 15, 17, 0, 'Asia/Tashkent'), ts); assert.equal(T.wallToUtc(2026, 7, 1, 8, 0, 'America/New_York'), Date.UTC(2026, 6, 1, 12, 0));
  assert.equal(T.fmtOff(330), 'UTC+05:30'); assert.equal(T.fmtOff(-300), 'UTC−05');
});

test('даты, дроби, чаевые, накопления, римские цифры, новые единицы', () => {
  const g = (id, input, l) => run(id, input).res.find(x => x.l === l);
  assert.equal(g('age', { b: '1990-05-20', on: '2026-03-10' }, 'Возраст').v, '35 г. 9 мес. 18 дн.'); assert.equal(g('age', { b: '2000-02-29', on: '2026-02-28' }, 'Всего лет').v, 25);
  assert.equal(g('date-add', { d: '2026-01-31', mode: '1', y: 0, m: 1, w: 0, n: 0 }, 'Дата').v, '28.02.2026'); assert.equal(g('date-add', { d: '2026-03-01', mode: '-1', y: 0, m: 0, w: 1, n: 1 }, 'Дата').v, '21.02.2026');
  assert.equal(g('time-diff', { a: '22:00', b: '06:30', br: 30 }, 'Разница').v, '8 ч 0 мин'); assert.ok(run('time-diff', { a: '25:00', b: '1:00', br: 0 }).res.error);
  assert.equal(g('fraction', { a: '1/2', op: '+', b: '1/3' }, 'Результат').v, '5/6'); assert.equal(g('fraction', { a: '1 1/2', op: '*', b: '2' }, 'Результат').v, '3');
  assert.equal(g('fraction', { a: '3/4', op: '/', b: '0,25' }, 'Результат').v, '3'); assert.equal(g('fraction', { a: '7/3', op: '-', b: '1/3' }, 'Смешанное число').v, '2');
  assert.ok(run('fraction', { a: '1/2', op: '/', b: '0' }).res.error);
  near(g('tip', { bill: 200000, tip: 10, n: 4 }, 'С каждого').v, 55000); near(g('simple-interest', { p: 1000, r: 10, y: 2 }, 'Доход').v, 200);
  assert.equal(g('savings', { mode: 'time', goal: 1000, start: 0, rate: 0, pay: 100, months: 1 }, 'Срок, месяцев').v, 10);
  near(g('savings', { mode: 'pay', goal: 1200, start: 0, rate: 0, pay: 0, months: 12 }, 'Откладывать в месяц').v, 100);
  const R = window.CalcExtra; assert.equal(R.toRoman(2026), 'MMXXVI'); assert.equal(R.toRoman(1994), 'MCMXCIV'); assert.equal(R.fromRoman('MCMXCIV'), 1994);
  assert.ok(run('roman', { x: 'IIII' }).res.error); assert.equal(g('roman', { x: '49' }, 'Римская запись').v, 'XLIX');
  const cv = (cat, x, from, to) => run('converter', { cat, x, from, to }).res[0].v;
  near(cv('angle', 180, 'deg', 'rad'), Math.PI, 1e-9); near(cv('energy', 1, 'kwh', 'kj'), 3600, 1e-6); near(cv('power', 1, 'hp', 'kw'), .7354987, 1e-6);
  near(cv('data', 1, 'gb', 'mb'), 1024, 1e-9); near(cv('rate', 100, 'mbps', 'mBs'), 12.5, 1e-9); near(cv('freq', 3000, 'rpm', 'hz'), 50, 1e-9);
});

test('штрихкоды, сравнение текстов, Markdown, CSV и JSON, Lorem ipsum', () => {
  const M = window.MoreKit;
  assert.equal(M.C128.length, 107); M.C128.forEach((p, i) => assert.equal([...p].reduce((s, d) => s + Number(d), 0), i === 106 ? 13 : 11, 'шаблон ' + i)); assert.equal(new Set(M.C128).size, 107);
  assert.deepEqual(plain(M.code128('A').codes), [104, 33, 34, 106]);
  assert.equal(M.code128('A').widths.reduce((a, b) => a + b, 0), 11 * 3 + 13); assert.ok(M.code128('Привет').error);
  assert.equal(M.eanCheck('400638133393'), 1); const e = M.ean13('400638133393'); assert.equal(e.digits, '4006381333931'); assert.equal(e.modules.length, 95);
  assert.equal(e.modules.slice(0, 3), '101'); assert.equal(e.modules.slice(45, 50), '01010'); assert.equal(M.ean13('4006381333930').error.startsWith('Контрольная'), true); assert.ok(M.ean13('123').error);
  const d = M.diffWords('кот сидит на крыше', 'кот лежит на крыше дома'); assert.equal(d.removed, 1); assert.equal(d.added, 2); assert.equal(d.parts.map(p => p.s).join('').includes('кот'), true);
  assert.equal(M.diffWords('a b', 'a b').added, 0);
  assert.equal(M.markdown('# Привет\n\n**жирный** и *курсив*'), '<h1>Привет</h1>\n<p><strong>жирный</strong> и <em>курсив</em></p>');
  assert.equal(M.markdown('- а\n- б'), '<ul><li>а</li><li>б</li></ul>'); assert.equal(M.markdown('<script>x</script>'), '<p>&lt;script&gt;x&lt;/script&gt;</p>');
  assert.ok(!M.markdown('[x](javascript:alert(1))').includes('href')); assert.ok(M.markdown('[x](https://a.uz)').includes('href="https://a.uz"')); assert.equal(M.markdown('```\n<b>\n```'), '<pre><code>&lt;b&gt;</code></pre>');
  const j = JSON.parse(M.csvToJson('name;qty\n"Болт, М8";100\nГайка;2,5', null).json); assert.deepEqual(plain(j), [{ name: 'Болт, М8', qty: 100 }, { name: 'Гайка', qty: '2,5' }]);
  assert.equal(M.jsonToCsv('[{"a":1,"b":"x,y"},{"a":2,"c":"q\\"r"}]').csv, 'a,b,c\n1,"x,y",\n2,,"q""r"'); assert.ok(M.jsonToCsv('{').error);
  assert.deepEqual(plain(M.parseCsv('a,b\r\n"1\n2",3', ',')), [['a', 'b'], ['1\n2', '3']]);
  assert.equal(M.lorem('paragraphs', 3).split('\n\n').length, 3); assert.ok(M.lorem('words', 5).startsWith('Lorem ipsum')); assert.equal(M.lorem('words', 5), M.lorem('words', 5));
  for (const id of ['gen-barcode', 'tx-diff', 'dev-markdown', 'dev-csv-json', 'dev-base64-img', 'ph-svg2png', 'dev-lorem']) assert.ok(window.CALCS.some(c => c.id === id), id);
});

test('OGG → MP3 и Excel → CSV: кодирование блоками и экранирование CSV', async () => {
  const F = window.FileKit; assert.deepEqual(plain([...F.toInt16(new Float32Array([0, 1, -1, 2, -2, .5]))]), [0, 32767, -32768, 32767, -32768, 16383]);
  const calls = []; class Enc { constructor(ch, rate, kbps) { calls.push([ch, rate, kbps]); } encodeBuffer(l, r) { calls.push(['b', l.length, r ? r.length : 0]); return new Int8Array([1, 2]); } flush() { return new Int8Array([9]); } }
  const L = new Float32Array(1152 * 45 + 5), mp3 = await F.encodeMp3({ Mp3Encoder: Enc }, [L, L, L], 48000, 192);
  assert.deepEqual(calls[0], [2, 48000, 192]); assert.equal(calls.filter(c => c[0] === 'b').length, 3); assert.equal(calls[1][1], 1152 * 20); assert.equal(calls[1][2], 1152 * 20);
  assert.deepEqual(plain([...mp3]), [1, 2, 1, 2, 1, 2, 9]);
  calls.length = 0; await F.encodeMp3({ Mp3Encoder: Enc }, [L], 44100, 128); assert.deepEqual(calls[0], [1, 44100, 128]); assert.equal(calls[1][2], 0);
  assert.equal(F.rowsToCsv([['Имя', 'Сумма'], ['Болт, М8', 1500], ['Гайка "М8"', null], ['a\nb', '']], ';'), 'Имя;Сумма\r\nБолт, М8;1500\r\n"Гайка ""М8""";\r\n"a\nb";');
  assert.equal(F.rowsToCsv([['a;b', 'c']], ';'), '"a;b";c');
  for (const id of ['fl-ogg2mp3', 'fl-xlsx2csv']) assert.ok(window.CALCS.some(c => c.id === id), id);
});

test('расход топлива', () => {
  const f = (x, from, to, extra = {}) => run('fuel', { x, from, to, km: 0, price: 0, ...extra }).res;
  near(f(8, 'l100', 'kml')[0].v, 12.5, 1e-9); near(f(8, 'l100', 'mpgus')[0].v, 29.4018, .001); near(f(30, 'mpgus', 'l100')[0].v, 7.8405, .001);
  near(f(10, 'kml', 'l100')[0].v, 10, 1e-9); near(f(40, 'mpguk', 'mpgus')[0].v, 33.3, .05);
  const t = f(8, 'l100', 'kml', { km: 250, price: 9000 }); near(t.find(r => r.l === 'Топлива на поездку, л').v, 20); near(t.find(r => r.l === 'Стоимость поездки').v, 180000);
  assert.ok(f(0, 'l100', 'kml').error);
});

test('основной обмен и помодоро', () => {
  const r = run('bmr', { sex: 'm', age: 30, w: 70, h: 175 }).res; near(r[0].v, 1648.75, .01); near(r[1].v, 88.362 + 13.397 * 70 + 4.799 * 175 - 5.677 * 30, .01);
  near(run('bmr', { sex: 'f', age: 30, w: 60, h: 165 }).res[1].v, 447.593 + 9.247 * 60 + 3.098 * 165 - 4.33 * 30, .01);
  const cfg = { work: 25, short: 5, long: 15, every: 4 }, P = i => plain(window.TimeKit.pomoPhase(i, cfg));
  assert.deepEqual(P(0), { kind: 'work', n: 1, min: 25 }); assert.deepEqual(P(1), { kind: 'short', n: 1, min: 5 }); assert.equal(P(6).kind, 'work'); assert.deepEqual(P(7), { kind: 'long', n: 4, min: 15 }); assert.equal(P(9).kind, 'short');
});

test('рабочие дни: выходные, праздники по ТК, переносы и ручные даты', () => {
  const w = (input, l) => run('workdays', { mode: 'between', week: '5', xoff: '', xwork: '', ...input }).res.find(x => x.l === l).v;
  // январь 2026: 1 января (чт) — праздник; рабочих 21 (31 день − 9 выходных − 1 праздник)
  assert.equal(w({ d1: '2026-01-01', d2: '2026-01-31' }, 'Рабочих дней'), 21); assert.equal(w({ d1: '2026-01-01', d2: '2026-01-31' }, 'Праздничных'), 1);
  // 21 марта 2026 — суббота: выходной переносится на понедельник 23 марта
  assert.equal(w({ d1: '2026-03-20', d2: '2026-03-24' }, 'Рабочих дней'), 2); assert.equal(w({ d1: '2026-03-20', d2: '2026-03-24' }, 'Праздничных'), 1);
  // доп. выходной и рабочая суббота
  assert.equal(w({ d1: '2026-03-20', d2: '2026-03-24', xoff: '24.03.2026' }, 'Рабочих дней'), 1); assert.equal(w({ d1: '2026-03-20', d2: '2026-03-24', xwork: '21.03.2026' }, 'Рабочих дней'), 3);
  assert.equal(w({ d1: '2026-03-02', d2: '2026-03-08', week: '6' }, 'Рабочих дней'), 6);
  const a = run('workdays', { mode: 'add', d1: '2026-02-27', n: 5, week: '5', xoff: '', xwork: '' }).res; assert.equal(a[0].v, '06.03.2026');
  assert.equal(run('workdays', { mode: 'add', d1: '2026-03-06', n: 1, week: '5', xoff: '', xwork: '' }).res[0].v, '10.03.2026'); // 8 марта — воскресенье → 9 марта выходной
  assert.ok(run('workdays', { mode: 'between', d1: '2026-02-01', d2: '2026-01-01', week: '5' }).res.error);
});

test('сумма прописью на новом узбекском алфавите, старый вариант рядом', () => {
  const w = window.numToWords('1321532', 'uzs');
  assert.equal(w.uz, 'Bir million uç yuz yigirma bir ming beş yuz õttiz ikki sõm 00 tiyin');
  assert.equal(w.uzOld, "Bir million uch yuz yigirma bir ming besh yuz o'ttiz ikki so'm 00 tiyin");
  assert.equal(window.numToWords('9', 'usd').uz, 'Tõqqiz AQŞ dollari 00 sent');
});

test('новый узбекский алфавит: бот, поиск и переписывание понимают и новое, и старое написание', async () => {
  const B = await mod('functions/_lib/botcalc.js');
  for (const [a, b] of [['shveller 12 6 m', 'şveller 12 6 m'], ["qo'shtavr 20 6 m", 'qõştavr 20 6 m'], ["1250000 so'm", '1250000 sõm']]) {
    const x = B.reply(a, null, 'uz'), y = B.reply(b, null, 'uz');
    assert.ok(x, a); assert.equal(y && y.text, x.text, b);
  }
  const T = window.TextTools;
  assert.equal(T.toCyrillic('Õzbekiston, şahar, çoy, toğ'), T.toCyrillic("O'zbekiston, shahar, choy, tog'"));
  assert.equal(T.toLatin('Чой, шаҳар, тоғ'), 'Çoy, şahar, toğ');
});

test('повторы скрыты из списков, их замена есть и умеет то же', () => {
  for (const [id, by] of Object.entries(window.DUPS)) {
    assert.ok(window.CALCS.some(c => c.id === id), id);
    assert.ok(window.CALCS.some(c => c.id === by) && !window.DUPS[by], by);
  }
  near(run('calories', { sex: 'm', age: 30, w: 70, h: 175 }).res[2].v, 88.362 + 13.397 * 70 + 4.799 * 175 - 5.677 * 30, .01);
  const home = require('fs').readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!home.includes('/k/sheet-hot"') && home.includes('/k/metal-weight"'));
});

test('сумма прописью: копейки, НДС, предоплата и формулировки', () => {
  const A = window.Amount, o = { cur: 'uzs', lang: 'ru', kase: 'first', minorWords: false };
  assert.equal(A.toCents('1 250 000,505'), 125000051n);
  assert.equal(A.toCents('абв'), null);
  assert.equal(A.vat(54345334500n, 'incl', 12).tax, 5822714411n);
  assert.equal(A.vat(10000n, 'add', 12).total, 11200n);
  assert.deepEqual(plain(A.split(10001n, 30).map(String)), ['3000', '7001']);
  assert.equal(A.say(100n, o).contract, '1,00 (Один) сум 00 тийинов');
  assert.equal(A.say(100202n, { ...o, cur: 'rub', minorWords: true }).words, 'Одна тысяча два рубля две копейки');
  assert.equal(A.say(900n, { ...o, lang: 'cyr' }).words, 'Тўққиз сўм 00 тийин');
});
