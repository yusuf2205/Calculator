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
  assert.equal(w.uz, "Bir million ikki yuz ellik ming so'm 00 tiyin");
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
