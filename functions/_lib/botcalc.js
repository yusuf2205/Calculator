// Расчёты прямо в Telegram-боте: разбор короткой фразы и ответ. Без доступа к базе, легко проверяется тестами.
import './shim.js';
import '../../words.js';
import '../../gost-data.js';

const num = s => Number(String(s).replace(/\s/g, '').replace(',', '.'));
const fmt = (x, d = 2) => { const p = (Math.round(x * 10 ** d) / 10 ** d).toFixed(d); const [i, f] = p.split('.'); const frac = (f || '').replace(/0+$/, ''); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (frac ? ',' + frac : ''); };
const N = '(\\d+(?:[.,]\\d+)?)';
const X = '\\s*[xх×*]\\s*';
/* число с пробелами между тысячами: «12 000» */
const BIG = '(\\d{1,3}(?:[ \\u00a0]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)';
const GOSTS = () => globalThis.window.GOSTS || {};

const MATERIALS = [
  [/нерж\S*|zanglamas\S*/, 'нержавейка', 'zanglamas põlat', 7900], [/алюм\S*|alyumin\S*/, 'алюминий', 'alyuminiy', 2700], [/медн?\S*|\bmis\b/, 'медь', 'mis', 8900],
  [/латун\S*|jez\b/, 'латунь', 'jez', 8500], [/бронз\S*|bronza/, 'бронза', 'bronza', 8800], [/титан\S*|titan/, 'титан', 'titan', 4500],
];
const STEEL = [null, 'сталь', 'põlat', 7850];

const UZ_HINT = /(quvur|burchak|shveller|qo'shtavr|balka\b|armatura|\blist\b|doira|kvadrat|polosa|olti qirra|beton|maydon|kredit|\bqqs\b|so'?m\b|\bkg\b|\bdona\b|narx|so'z bilan|soz bilan|\bkurs\b)/;

export const HELP = `🧮 Считаю прямо в чате. Примеры:

📄 Проверка договора: пришлите PDF, фото, Word или текст — сверю массу и суммы (нужен вход на toppro.uz через Telegram; документ читает ИИ Anthropic)

🔩 Металл
• труба 57х3,5 12 м
• профиль 40х20х2 6 м
• уголок 50х50х5 6 м
• швеллер 12 24 м
• балка 20 12 м
• лист 3 мм 1500х6000 2 шт
• арматура 12 100 м
• круг 20 6 м · квадрат 20 · шестигранник 24
• полоса 40х4 6 м

Добавьте к любой строке:
• материал: труба алюминий 40х2 6 м
• массу, чтобы узнать метры: труба 57х3,5 500 кг
• цену за кг или тонну: арматура 12 100 м по 12 000

🏗 Стройка
• бетон 6х4х0,2
• площадь 4х5

💰 Деньги
• 20% от 500000 · 500000 + 12%
• ндс 1000000
• кредит 10 000 000 24% 12
• прописью 1250000
• 100 usd (курс ЦБ)
• 2500*12+300

🇺🇿 Õzbekça: quvur 57x3,5 12 m
Все калькуляторы: toppro.uz
Вопрос или удалить свои данные: /support и текст сообщения.`;

export const HELP_UZ = `🧮 Çatning õzida hisoblayman. Misollar:

📄 Şartnomani tekşiriş: PDF, foto, Word yoki matn yuboring — massa va summalarni soliştiraman (toppro.uz’ga Telegram orqali kiriş kerak; hujjatni Anthropic AI õqiydi)

🔩 Metall
• quvur 57x3,5 12 m
• profil 40x20x2 6 m
• burçak 50x50x5 6 m
• şveller 12 24 m
• balka 20 12 m
• list 3 mm 1500x6000 2 dona
• armatura 12 100 m
• doira 20 6 m · kvadrat 20 · polosa 40x4 6 m

Qõşimça: massa (quvur 57x3,5 500 kg) yoki narx (armatura 12 100 m narx 12 000)

🏗 beton 6x4x0,2 · maydon 4x5
💰 20% 500000 · qqs 1000000 · kredit 10000000 24% 12 · sõz bilan 1250000 · 100 usd

Barça kalkulyatorlar: toppro.uz`;

/* простой разбор арифметики без eval */
export function evalMath(src) {
  const s = src.replace(/\s/g, '').replace(/,/g, '.').replace(/[×х]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!/^[\d.+\-*/()^]+$/.test(s) || !/\d[+\-*/^]|\)/.test(s)) return null;
  let i = 0; const fail = () => { throw new Error('syntax'); };
  const expr = d => { let v = term(d); while (s[i] === '+' || s[i] === '-') { const o = s[i++], r = term(d); v = o === '+' ? v + r : v - r; } return v; };
  const term = d => { let v = pow(d); while (s[i] === '*' || s[i] === '/') { const o = s[i++], r = pow(d); v = o === '*' ? v * r : v / r; } return v; };
  const pow = d => { if (d > 40) fail(); if (s[i] === '-') { i++; return -pow(d + 1); } const b = prim(d); if (s[i] === '^') { i++; return b ** pow(d + 1); } return b; };
  const prim = d => { if (s[i] === '(') { i++; const v = expr(d + 1); if (s[i++] !== ')') fail(); return v; } const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) fail(); i += m[0].length; return Number(m[0]); };
  try { const v = expr(0); return i === s.length && isFinite(v) ? v : null; } catch { return null; }
}

/* «хвост» фразы после размеров: длина, количество, масса и цена */
function tail(t) {
  let price = null, perTon = false;
  const pm = new RegExp('(?:^|\\s)(?:по|цена|narxi?)\\s*' + BIG + "\\s*(?:сум|сўм|so'?m|som)?\\s*(\\/\\s*(?:кг|kg|т|t)|за\\s+(?:кг|тонну|т)|tonnasi)?", 'i').exec(t);
  if (pm) { price = num(pm[1]); perTon = /т|ton|\/\s*t/i.test(pm[2] || ''); t = t.slice(0, pm.index) + ' ' + t.slice(pm.index + pm[0].length); }
  const len = new RegExp(N + '\\s*(?:м|m|метр\\S*|metr)(?![a-zа-я²2/])', 'i').exec(t), qty = new RegExp(N + '\\s*(?:шт\\S*|dona|ta)(?![a-zа-я])', 'i').exec(t);
  const kg = new RegExp(BIG + '\\s*(?:кг|kg)(?![a-zа-я])', 'i').exec(t), ton = new RegExp(N + '\\s*(?:т|тн|тонн\\S*|tonna|t)(?![a-zа-я])', 'i').exec(t);
  return { len: len ? num(len[1]) : null, qty: qty ? num(qty[1]) : 1, mass: kg ? num(kg[1]) : ton ? num(ton[1]) * 1000 : null, price: price > 0 ? price : null, perTon };
}

/* названия материалов бота → семейства металлов калькулятора */
const FAMILY = { 'сталь': 'steel', 'нержавейка': 'stainless', 'алюминий': 'alum', 'медь': 'copper', 'латунь': 'brass', 'бронза': 'bronze', 'титан': 'titan' };
function calcVals(c, shape, extra) {
  const v = { fam: FAMILY[c.mat[1]], shape, ...extra };
  if (c.mat[1] !== 'сталь') v.rho = c.mat[3];
  return v;
}

function metal(c, title, perM7850, rest, note, shape) {
  if (!(perM7850 > 0)) return null;
  const [, mru, muz, rho] = c.mat, perM = perM7850 * rho / 7850, { len, qty, mass, price, perTon } = tail(rest);
  const U = c.uz, kg = U ? 'kg' : 'кг', mt = U ? 'm' : 'м', pcs = U ? 'dona' : 'шт', sum = U ? 'sõm' : 'сум';
  const out = [`🔩 ${title}${mru !== 'сталь' ? ', ' + (U ? muz : mru) : ''}`, `${U ? '1 metr' : '1 метр'}: ${fmt(perM, 3)} ${kg}`, `${U ? 'Bir tonnada' : 'В тонне'}: ${fmt(1000 / perM, 1)} ${mt}`];
  let total = null;
  if (shape) c.vals = calcVals(c, shape[0], { ...shape[1], ...(len ? { mode: 'len', len, qty } : mass ? { mode: 'mass', m: mass } : {}), ...(price ? { price: perTon ? price / 1000 : price } : {}) });
  if (len) { total = perM * len * qty; out.push(`${U ? 'Massa' : 'Масса'} ${fmt(len)} ${mt}${qty > 1 ? ` × ${fmt(qty, 0)} ${pcs}` : ''}: ${fmt(total, 2)} ${kg}`); }
  else if (mass) { total = mass; out.push(`${fmt(mass, 2)} ${kg} = ${fmt(mass / perM, 2)} ${mt}`); }
  if (price) {
    const perKg = perTon ? price / 1000 : price, label = `${fmt(price, 2)} ${sum}/${perTon ? (U ? 't' : 'т') : kg}`;
    if (total) out.push(`💵 ${U ? 'Summa' : 'Сумма'} (${label}): ${fmt(total * perKg, 0)} ${sum}`);
    else out.push(`💵 ${U ? '1 metr narxi' : 'Цена 1 метра'} (${label}): ${fmt(perM * perKg, 0)} ${sum}`);
  }
  c.task = { title, kg: total, price, perTon };
  const foot = note || (U ? `${muz}, ${rho} kg/m³, nominal õlçamlar bõyiça.` : `${mru.charAt(0).toUpperCase() + mru.slice(1)} ${rho} кг/м³, по номинальным размерам.`);
  return out.join('\n') + '\n\n' + foot;
}

/* швеллер и двутавр берутся из таблиц ГОСТ */
const normN = s => String(s).toUpperCase().replace(/\s/g, '').replace('.', ',').replace(/Y/g, 'У').replace(/U/g, 'У').replace(/P/g, 'П');
function fromTable(c, key, wanted, title, rest) {
  const tables = key === 'channel' ? [GOSTS().channel] : [GOSTS().ibeam8239, GOSTS().ibeam26020];
  const SH = key === 'channel' ? [['ch8240', 'channel']] : [['ib8239', 'ibeam8239'], ['ib26020', 'ibeam26020']];
  const w = normN(wanted);
  for (const t of tables) {
    if (!t) continue;
    const r = t.rows.find(x => normN(x.n) === w) || (key === 'channel' && t.rows.find(x => normN(x.n) === w + 'У'));
    if (r) return metal(c, `${title} ${r.n} (${t.gost})`, r.m, rest, c.uz ? `${t.gost} jadvali bõyiça.` : `Масса по таблице ${t.gost}${c.mat[1] === 'сталь' ? '' : ', пересчитана по плотности'}.`, (() => { const [shape, table] = SH[tables.indexOf(t)]; return [shape, { size: table + ':' + t.rows.indexOf(r) }]; })());
  }
  return c.uz ? `${title} ${wanted} jadvalda topilmadi. Masalan: şveller 12, balka 20, balka 20Б1.` : `${title} № ${wanted} не найден в таблицах ГОСТ. Например: швеллер 12, швеллер 12П, балка 20, балка 20Б1.`;
}

/* возвращает { text, route, kind } или null */
const oldAz = s => s.replace(/[õğşç]/g, c => ({ 'õ': "o'", 'ğ': "g'", 'ş': 'sh', 'ç': 'ch' }[c]));   // новый узбекский алфавит → старый, на котором написаны правила
export function reply(text, rates, lang) {
  let t = oldAz(String(text || '').trim().toLowerCase()).replace(/ё/g, 'е').replace(/[‘’ʻʼ`]/g, "'").slice(0, 200);
  if (!t) return null;
  const uz = lang === 'uz' || UZ_HINT.test(t);
  const hit = MATERIALS.find(x => x[0].test(t)), c = { uz, mat: hit || STEEL };
  if (hit) t = t.replace(hit[0], ' ').replace(/\s+/g, ' ').trim();
  const done = (text, route, kind) => (text ? { text, route, kind, ...(c.task ? { task: c.task } : {}), ...(c.vals ? { vals: c.vals } : {}) } : null);
  const M = (text) => done(text, 'metal-weight', 'metal');
  let m;
  if ((m = new RegExp('(?:профиль|профильная|profil)\\D*?' + N + X + N + X + N).exec(t))) {
    const [a, b, s] = m.slice(1).map(num); if (s * 2 >= Math.min(a, b)) return M(uz ? 'Devor bu profil uçun juda qalin.' : 'Стенка слишком толстая для этого профиля.');
    return M(metal(c, `${uz ? 'Profil quvur' : 'Профильная труба'} ${fmt(a)}×${fmt(b)}×${fmt(s)}`, 2 * s * (a + b - 2 * s) * 7850e-6, t.slice(m.index + m[0].length), null, ['tube', { a, b, t: s }]));
  }
  if ((m = new RegExp('(?:труб\\S*|quvur)\\D*?' + N + X + N + '(?:' + X + N + ')?').exec(t))) {
    const rest = t.slice(m.index + m[0].length);
    if (m[3]) { const [a, b, s] = m.slice(1).map(num); return M(metal(c, `${uz ? 'Profil quvur' : 'Профильная труба'} ${fmt(a)}×${fmt(b)}×${fmt(s)}`, 2 * s * (a + b - 2 * s) * 7850e-6, rest, null, ['tube', { a, b, t: s }])); }
    const D = num(m[1]), s = num(m[2]); if (s * 2 >= D) return M(uz ? 'Devor diametrning yarmidan kiçik bõlişi kerak.' : 'Стенка должна быть меньше половины диаметра.');
    return M(metal(c, `${uz ? 'Dumaloq quvur' : 'Труба круглая'} ${fmt(D)}×${fmt(s)}`, Math.PI * (D - s) * s * 7850e-6, rest, null, ['pipe', { d: D, t: s }]));
  }
  if ((m = new RegExp('(?:уголок|уголка|burchak)\\D*?' + N + X + N + '(?:' + X + N + ')?').exec(t))) {
    const rest = t.slice(m.index + m[0].length), a = num(m[1]), b = m[3] ? num(m[2]) : a, s = num(m[3] || m[2]);
    if (s >= Math.min(a, b)) return M(uz ? 'Qalinlik tokçadan kiçik bõlişi kerak.' : 'Толщина должна быть меньше полки.');
    const tb = a === b ? GOSTS().angleEq : null, row = tb && tb.rows.find(r => r.b === a && r.t === s);
    const name = `${uz ? 'Burçak' : 'Уголок'} ${fmt(a)}×${fmt(b)}×${fmt(s)}`;
    if (row) return M(metal(c, name, row.m, rest, uz ? `${tb.gost} jadvali bõyiça.` : `Масса по таблице ${tb.gost}${hit ? ', пересчитана по плотности' : ''}.`, ['ang8509', { size: 'angleEq:' + tb.rows.indexOf(row) }]));
    return M(metal(c, name, s * (a + b - s) * 7850e-6, rest, null, ['angle', { a, b, t: s }]));
  }
  if ((m = /(?:швеллер\S*|shveller)\s*(?:№|n)?\s*(\d+(?:[.,]\d+)?\s?[уупpuy]?)(?![a-zа-я\d])/.exec(t))) return M(fromTable(c, 'channel', m[1], uz ? 'Şveller' : 'Швеллер', t.slice(m.index + m[0].length)));
  if ((m = /(?:двутавр\S*|балк\S*|balka|qo'shtavr)\s*(?:№|n)?\s*(\d+(?:[бшкхдм]\d?)?)(?![a-zа-я\d])/.exec(t))) return M(fromTable(c, 'ibeam', m[1], uz ? 'Qõştavr' : 'Двутавр', t.slice(m.index + m[0].length)));
  if ((m = new RegExp('(?:^|\\s)(?:лист|list)\\D*?' + N + '\\s*(?:мм|mm)?\\s+' + N + X + N).exec(t))) {
    const [s, a, b] = m.slice(1).map(num), rho = c.mat[3], one = s * a * b * rho * 1e-9, { qty, price, perTon } = tail(t.slice(m.index + m[0].length));
    if (!(one > 0)) return null;
    c.task = { kg: one * qty, price, perTon };
    c.vals = calcVals(c, 'sheet', { l: a, w: b, t: s, qty, ...(price ? { price: perTon ? price / 1000 : price } : {}) });
    const kg = uz ? 'kg' : 'кг', out = [`🟦 ${uz ? 'List' : 'Лист'} ${fmt(s)} ${uz ? 'mm' : 'мм'}, ${fmt(a)}×${fmt(b)}${hit ? ', ' + (uz ? c.mat[2] : c.mat[1]) : ''}`, `${uz ? '1 list' : '1 лист'}: ${fmt(one, 2)} ${kg}`, `1 ${uz ? 'm²' : 'м²'}: ${fmt(s * rho / 1000, 2)} ${kg}`];
    if (qty > 1) out.push(`${fmt(qty, 0)} ${uz ? 'dona' : 'шт'}: ${fmt(one * qty, 2)} ${kg}`);
    if (price) out.push(`💵 ${uz ? 'Summa' : 'Сумма'}: ${fmt(one * qty * (perTon ? price / 1000 : price), 0)} ${uz ? 'sõm' : 'сум'}`);
    return done(out.join('\n') + `\n\n${rho} ${uz ? 'kg/m³' : 'кг/м³'}.`, 'metal-weight', 'metal');
  }
  if ((m = new RegExp('(?:полос\\S*|polosa)\\D*?' + N + X + N).exec(t))) {
    const a = num(m[1]), s = num(m[2]); return M(metal(c, `${uz ? 'Polosa' : 'Полоса'} ${fmt(a)}×${fmt(s)}`, a * s * 7850e-6, t.slice(m.index + m[0].length), null, ['strip', { w: a, t: s }]));
  }
  if ((m = new RegExp('(квадрат|kvadrat|шестигранник|olti qirra)\\D*?' + N).exec(t))) {
    const a = num(m[2]), hex = /шест|olti/.test(m[1]);
    return M(metal(c, `${hex ? (uz ? 'Olti qirrali' : 'Шестигранник') : (uz ? 'Kvadrat' : 'Квадрат')} ${fmt(a)} ${uz ? 'mm' : 'мм'}`, (hex ? Math.sqrt(3) / 2 : 1) * a * a * 7850e-6, t.slice(m.index + m[0].length), null, hex ? ['hex', { s: a }] : ['square', { a }]));
  }
  if ((m = new RegExp('(арматур\\S*|armatura|круг|пруток|doira)\\D*?' + N).exec(t))) {
    const d = num(m[2]); return M(metal(c, `${/^арм|^arm/.test(m[1]) ? (uz ? 'Armatura' : 'Арматура') : (uz ? 'Doira' : 'Круг')} Ø${fmt(d)} ${uz ? 'mm' : 'мм'}`, Math.PI * d * d / 4 * 7850e-6, t.slice(m.index + m[0].length), null, ['circle', { d }]));
  }
  if ((m = new RegExp('^(?:бетон|beton)\\s+' + N + X + N + X + N).exec(t))) {
    const [a, b, h] = m.slice(1).map(num), v = a * b * h;
    return done(uz ? `🏗 Beton ${fmt(a)}×${fmt(b)}×${fmt(h)} m\nHajmi: ${fmt(v, 3)} m³\nTaxminiy massa: ${fmt(v * 2.4, 2)} t\n5% zaxira bilan: ${fmt(v * 1.05, 3)} m³` : `🏗 Бетон ${fmt(a)}×${fmt(b)}×${fmt(h)} м\nОбъём: ${fmt(v, 3)} м³\nМасса примерно: ${fmt(v * 2.4, 2)} т\nС запасом 5%: ${fmt(v * 1.05, 3)} м³\n\nЦемент, песок и щебень — в калькуляторе по ссылке.`, 'concrete', 'build');
  }
  if ((m = new RegExp('^(?:площадь|maydon)\\s+' + N + X + N).exec(t))) {
    const [a, b] = m.slice(1).map(num);
    return done(uz ? `📐 ${fmt(a)}×${fmt(b)}\nMaydon: ${fmt(a * b, 3)} m²\nPerimetr: ${fmt(2 * (a + b), 3)} m` : `📐 ${fmt(a)}×${fmt(b)}\nПлощадь: ${fmt(a * b, 3)} м²\nПериметр: ${fmt(2 * (a + b), 3)} м`, 'area', 'build');
  }
  if ((m = new RegExp('^(?:кредит|kredit|рассрочка)\\s+' + BIG + '\\s+' + N + '\\s*%\\s*(?:на\\s+)?(\\d{1,3})\\s*(?:мес\\S*|oy)?$').exec(t))) {
    const sum = num(m[1]), rate = num(m[2]) / 1200, n = Number(m[3]); if (!(sum > 0) || !(n > 0)) return null;
    const pay = rate ? sum * rate / (1 - (1 + rate) ** -n) : sum / n;
    return done(uz ? `🏦 Kredit ${fmt(sum, 0)} sõm, ${m[2]}%, ${n} oy\nOylik tõlov: ${fmt(pay, 0)}\nJami tõlov: ${fmt(pay * n, 0)}\nOrtiqcha tõlov: ${fmt(pay * n - sum, 0)}` : `🏦 Кредит ${fmt(sum, 0)} сум, ${m[2]}% годовых, ${n} мес.\nПлатёж в месяц: ${fmt(pay, 0)}\nВсего выплат: ${fmt(pay * n, 0)}\nПереплата: ${fmt(pay * n - sum, 0)}\n\nАннуитетный расчёт без комиссий и страховок.`, 'loan', 'money');
  }
  if ((m = /^(?:прописью|сумма прописью|so'z bilan|soz bilan)\s+(-?[\d\s]+(?:[.,]\d+)?)/.exec(t))) {
    const w = globalThis.window.numToWords(m[1], 'uzs'); return done(w.error ? w.error : `✍️ ${w.digits}\n\n${w.ru}\n\n${w.uz}`, 'num2words', 'text');
  }
  if ((m = /^(?:ндс|qqs)\s+([\d\s]+(?:[.,]\d+)?)$/.exec(t))) {
    const s = num(m[1]);
    return done(uz ? `🧾 QQS 12%\n\nAgar ${fmt(s)} — QQSsiz:\nQQS ${fmt(s * .12)}, jami ${fmt(s * 1.12)}\n\nAgar ${fmt(s)} — QQS bilan:\nQQS ${fmt(s - s / 1.12)}, QQSsiz ${fmt(s / 1.12)}` : `🧾 НДС 12%\n\nЕсли ${fmt(s)} — без НДС:\nНДС ${fmt(s * .12)}, всего ${fmt(s * 1.12)}\n\nЕсли ${fmt(s)} — с НДС:\nНДС ${fmt(s - s / 1.12)}, без НДС ${fmt(s / 1.12)}`, 'vat', 'money');
  }
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*%\s*(?:от|из|of|dan)?\s+([\d\s]+(?:[.,]\d+)?)$/.exec(t))) return done(`％ ${fmt(num(m[1]))}% ${uz ? '×' : 'от'} ${fmt(num(m[2]))} = ${fmt(num(m[2]) * num(m[1]) / 100)}`, 'percent-of', 'money');
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*([+-])\s*([\d\s]*\d(?:[.,]\d+)?)\s*%$/.exec(t))) {
    const a = num(m[1]), p = num(m[3]), r = m[2] === '+' ? a * (1 + p / 100) : a * (1 - p / 100);
    return done(`％ ${fmt(a)} ${m[2]} ${fmt(p)}% = ${fmt(r)}\n${uz ? 'Farq' : 'Разница'}: ${fmt(Math.abs(r - a))}`, 'percent-of', 'money');
  }
  const noRate = uz ? 'MB kursini olib bõlmadi. Keyinroq urinib kõring.' : 'Не удалось получить курс ЦБ. Попробуйте позже.';
  if ((m = /^(?:(?:курс|kurs)\s*)?([\d\s]+(?:[.,]\d+)?)?\s*(usd|\$|доллар\S*|dollar|eur|€|евро|yevro|rub|₽|руб\S*)$/.exec(t) || (/^(курс|kurs)$/.test(t) ? ['', '', ''] : null))) {
    if (!rates || !rates.USD) return done(noRate, 'currency', 'rate');
    const sum = uz ? 'sõm' : 'сум', head = (uz ? 'Õzbekiston MB kursi' : 'Курс ЦБ Узбекистана') + (rates.date ? (uz ? ', ' : ' на ') + rates.date : '');
    if (!m[2]) return done(`💱 ${head}\n$1 = ${fmt(rates.USD)} ${sum}\n€1 = ${fmt(rates.EUR)} ${sum}\n₽1 = ${fmt(rates.RUB)} ${sum}`, 'currency', 'rate');
    const k = /usd|\$|долл|dollar/.test(m[2]) ? 'USD' : /eur|€|евро|yevro/.test(m[2]) ? 'EUR' : 'RUB', a = m[1] ? num(m[1]) : 1;
    return done(`💱 ${fmt(a)} ${k} = ${fmt(a * rates[k])} ${sum}\n${head}: ${fmt(rates[k])}`, 'currency', 'rate');
  }
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*(?:сум|сўм|so'm|som|uzs)$/.exec(t))) {
    if (!rates || !rates.USD) return done(noRate, 'currency', 'rate');
    return done(`💱 ${fmt(num(m[1]))} ${uz ? 'sõm' : 'сум'} = ${fmt(num(m[1]) / rates.USD)} $\n${uz ? 'MB kursi' : 'Курс ЦБ'}: ${fmt(rates.USD)}`, 'currency', 'rate');
  }
  const v = evalMath(t.replace(/=\s*\??$/, ''));
  return v === null ? null : { text: `🟰 ${fmt(v, 6)}`, route: 'calc', kind: 'math' };
}

export const answer = (text, rates, lang) => { const r = reply(text, rates, lang); return r ? r.text : null; };

export const needsRates = q => /usd|\$|долл|dollar|eur|€|евро|rub|₽|руб|курс|kurs|сум|so['‘’]?m|uzs/i.test(q) && !/по\s*\d|цена|narx|кредит|kredit|рассрочка|прописью|bilan/i.test(q);

export async function fetchRates() {
  try {
    const r = await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/', { cf: { cacheTtl: 3600 } });
    const j = await r.json(), out = {};
    j.forEach(x => { out[x.Ccy] = parseFloat(x.Rate) / (parseFloat(x.Nominal) || 1); out.date = x.Date || out.date; });
    return out.USD ? out : null;
  } catch { return null; }
}
