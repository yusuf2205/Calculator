// Расчёты прямо в Telegram-боте: разбор короткой фразы и ответ. Без доступа к базе, легко проверяется тестами.
import './shim.js';
import '../../words.js';

const num = s => Number(String(s).replace(/\s/g, '').replace(',', '.'));
const fmt = (x, d = 2) => { const p = (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, ''); const [i, f] = (d ? p : String(Math.round(x))).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? ',' + f : ''); };
const N = '(\\d+(?:[.,]\\d+)?)';
const X = '\\s*[xх×*]\\s*';
const RHO = 7850;

export const HELP = `🧮 Считаю прямо в чате. Примеры:
• труба 57х3,5 12 м
• профиль 40х20х2 6 м
• лист 3 мм 1500х6000 2 шт
• арматура 12 100 м
• круг 20 6 м
• 20% от 500000
• 500000 + 12%
• ндс 1000000
• прописью 1250000
• 100 usd  (курс ЦБ)
• 2500*12+300

Все калькуляторы: toppro.uz
Вопрос или удалить свои данные: /support и текст сообщения.`;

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

/* длина в метрах и количество из «хвоста» фразы */
function tail(t) {
  const len = new RegExp(N + '\\s*(?:м|m|метр\\S*|metr)(?![a-zа-я²2])', 'i').exec(t), qty = new RegExp(N + '\\s*(?:шт\\S*|dona|ta)(?![a-zа-я])', 'i').exec(t);
  return { len: len ? num(len[1]) : null, qty: qty ? num(qty[1]) : 1 };
}
function metal(title, perM, t) {
  if (!(perM > 0)) return null;
  const { len, qty } = tail(t), out = [`🔩 ${title}`, `1 метр: ${fmt(perM, 3)} кг`, `В тонне: ${fmt(1000 / perM, 1)} м`];
  if (len) out.push(`Масса ${fmt(len)} м${qty > 1 ? ` × ${fmt(qty, 0)} шт` : ''}: ${fmt(perM * len * qty, 2)} кг`);
  return out.join('\n') + '\n\nСталь 7850 кг/м³, по номинальным размерам.';
}

export function answer(text, rates) {
  const t = String(text || '').trim().toLowerCase().replace(/ё/g, 'е').slice(0, 200);
  if (!t) return null;
  let m;
  if ((m = new RegExp('(?:профиль|профильная|profil)\\D*?' + N + X + N + X + N).exec(t))) {
    const [a, b, s] = m.slice(1).map(num); if (s * 2 >= Math.min(a, b)) return 'Стенка слишком толстая для этого профиля.';
    return metal(`Профильная труба ${fmt(a)}×${fmt(b)}×${fmt(s)}`, 2 * s * (a + b - 2 * s) * RHO * 1e-6, t.slice(m.index + m[0].length));
  }
  if ((m = new RegExp('(?:труб\\S*|quvur)\\D*?' + N + X + N + '(?:' + X + N + ')?').exec(t))) {
    const rest = t.slice(m.index + m[0].length);
    if (m[3]) { const [a, b, s] = m.slice(1).map(num); return metal(`Профильная труба ${fmt(a)}×${fmt(b)}×${fmt(s)}`, 2 * s * (a + b - 2 * s) * RHO * 1e-6, rest); }
    const D = num(m[1]), s = num(m[2]); if (s * 2 >= D) return 'Стенка должна быть меньше половины диаметра.';
    return metal(`Труба круглая ${fmt(D)}×${fmt(s)}`, Math.PI * (D - s) * s * RHO * 1e-6, rest);
  }
  if ((m = new RegExp('(?:лист|list)\\D*?' + N + '\\s*(?:мм|mm)?\\s+' + N + X + N).exec(t))) {
    const [s, a, b] = m.slice(1).map(num), one = s * a * b * RHO * 1e-9, { qty } = tail(t.slice(m.index + m[0].length));
    if (!(one > 0)) return null;
    return `🟦 Лист ${fmt(s)} мм, ${fmt(a)}×${fmt(b)}\n1 лист: ${fmt(one, 2)} кг\n1 м²: ${fmt(s * RHO / 1000, 2)} кг${qty > 1 ? `\n${fmt(qty, 0)} шт: ${fmt(one * qty, 2)} кг` : ''}\n\nСталь 7850 кг/м³.`;
  }
  if ((m = new RegExp('(арматур\\S*|armatura|круг|пруток)\\D*?' + N).exec(t))) {
    const d = num(m[2]); return metal(`${/^арм|^arm/.test(m[1]) ? 'Арматура' : 'Круг'} Ø${fmt(d)} мм`, Math.PI * d * d / 4 * RHO * 1e-6, t.slice(m.index + m[0].length));
  }
  if ((m = /^(?:прописью|сумма прописью|so'z bilan|soz bilan)\s+(-?[\d\s]+(?:[.,]\d+)?)/.exec(t))) {
    const w = globalThis.window.numToWords(m[1], 'uzs'); return w.error ? w.error : `✍️ ${w.digits}\n\n${w.ru}\n\n${w.uz}`;
  }
  if ((m = /^(?:ндс|qqs)\s+([\d\s]+(?:[.,]\d+)?)$/.exec(t))) {
    const s = num(m[1]);
    return `🧾 НДС 12%\n\nЕсли ${fmt(s)} — без НДС:\nНДС ${fmt(s * .12)}, всего ${fmt(s * 1.12)}\n\nЕсли ${fmt(s)} — с НДС:\nНДС ${fmt(s - s / 1.12)}, без НДС ${fmt(s / 1.12)}`;
  }
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*%\s*(?:от|из|of)?\s+([\d\s]+(?:[.,]\d+)?)$/.exec(t))) return `％ ${fmt(num(m[1]))}% от ${fmt(num(m[2]))} = ${fmt(num(m[2]) * num(m[1]) / 100)}`;
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*([+-])\s*([\d\s]*\d(?:[.,]\d+)?)\s*%$/.exec(t))) {
    const a = num(m[1]), p = num(m[3]), r = m[2] === '+' ? a * (1 + p / 100) : a * (1 - p / 100);
    return `％ ${fmt(a)} ${m[2]} ${fmt(p)}% = ${fmt(r)}\nРазница: ${fmt(Math.abs(r - a))}`;
  }
  if ((m = /^(?:курс\s*)?([\d\s]+(?:[.,]\d+)?)?\s*(usd|\$|доллар\S*|eur|€|евро|rub|₽|руб\S*)$/.exec(t) || (/^(курс|kurs)$/.test(t) ? ['', '', ''] : null))) {
    if (!rates || !rates.USD) return 'Не удалось получить курс ЦБ. Попробуйте позже.';
    if (!m[2]) return `💱 Курс ЦБ Узбекистана${rates.date ? ' на ' + rates.date : ''}\n$1 = ${fmt(rates.USD)} сум\n€1 = ${fmt(rates.EUR)} сум\n₽1 = ${fmt(rates.RUB)} сум`;
    const c = /usd|\$|долл/.test(m[2]) ? 'USD' : /eur|€|евро/.test(m[2]) ? 'EUR' : 'RUB', a = m[1] ? num(m[1]) : 1;
    return `💱 ${fmt(a)} ${c} = ${fmt(a * rates[c])} сум\nКурс ЦБ${rates.date ? ' на ' + rates.date : ''}: ${fmt(rates[c])}`;
  }
  if ((m = /^([\d\s]+(?:[.,]\d+)?)\s*(?:сум|сўм|so'm|som|uzs)$/.exec(t))) {
    if (!rates || !rates.USD) return 'Не удалось получить курс ЦБ. Попробуйте позже.';
    return `💱 ${fmt(num(m[1]))} сум = ${fmt(num(m[1]) / rates.USD)} $\nКурс ЦБ: ${fmt(rates.USD)}`;
  }
  const v = evalMath(t.replace(/=\s*\??$/, ''));
  return v === null ? null : `🟰 ${fmt(v, 6)}`;
}

export async function fetchRates() {
  try {
    const r = await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/', { cf: { cacheTtl: 3600 } });
    const j = await r.json(), out = {};
    j.forEach(x => { out[x.Ccy] = parseFloat(x.Rate) / (parseFloat(x.Nominal) || 1); out.date = x.Date || out.date; });
    return out.USD ? out : null;
  } catch { return null; }
}
