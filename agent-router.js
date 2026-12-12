/* Локальный (офлайн) разборщик запросов: текст → подходящие калькуляторы + значения полей.
   Работает без интернета и без ключей. Используется помощником; результат при необходимости уточняет Claude. */
(function (root) {
  const R = {};
  const NUM = '(\\d+(?:\\.\\d+)?)';
  const num = s => parseFloat(s);
  const firstNum = (t, re) => { const m = re.exec(t); return m ? num(m[1]) : null; };
  const all = (t, re) => [...t.matchAll(new RegExp(re.source, 'g'))].map(m => num(m[1]));

  /* ───── числа словами (русский и узбекский) и разные форматы записи чисел ───── */
  const W_UNITS = { ноль: 0, нуль: 0, один: 1, одна: 1, одно: 1, одну: 1, два: 2, две: 2, двух: 2, три: 3, трех: 3, четыре: 4, четырех: 4, пять: 5, пяти: 5, шесть: 6, шести: 6, семь: 7, семи: 7, восемь: 8, восьми: 8, девять: 9, девяти: 9,
    десять: 10, десяти: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19,
    двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90,
    полтора: 1.5, полторы: 1.5, сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900,
    nol: 0, bir: 1, ikki: 2, uch: 3, "to'rt": 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9, "o'n": 10, yigirma: 20, "o'ttiz": 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, "to'qson": 90, yuz: 100 };
  const W_MULT = { тысяча: 1e3, тысячи: 1e3, тысяч: 1e3, миллион: 1e6, миллиона: 1e6, миллионов: 1e6, миллиард: 1e9, миллиарда: 1e9, миллиардов: 1e9, ming: 1e3, million: 1e6, milliard: 1e9 };
  const W_FRAC = { десятых: 10, десятая: 10, сотых: 100, сотая: 100, тысячных: 1000 };
  const oldAz = s => s.replace(/[õğşç]/g, c => ({ 'õ': "o'", 'ğ': "g'", 'ş': 'sh', 'ç': 'ch' }[c]));   // новый узбекский алфавит → старый, на котором написаны правила
  function wordsToDigits(text) {
    const tok = String(text).replace(/[õğşçÕĞŞÇ]/g, c => oldAz(c.toLowerCase())).match(/[a-zа-яё'ʻ’`]+|\s+|[^a-zа-яё'ʻ’`\s]+/gi) || [];
    const nw = w => w.toLowerCase().replace(/ё/g, 'е').replace(/[ʻ’`]/g, "'");
    const ws = s => s != null && /^\s+$/.test(s);
    const isNum = i => i < tok.length && /^[a-zа-яё'ʻ’`]+$/i.test(tok[i]) && (nw(tok[i]) in W_UNITS || nw(tok[i]) in W_MULT);
    const readRun = i => {
      let total = 0, cur = 0, j = i, last = -1, prev = 0;
      while (j < tok.length) {
        if (isNum(j)) {
          const k = nw(tok[j]);
          if (k in W_MULT) { total += (cur || 1) * W_MULT[k]; cur = 0; prev = 0; }
          else if (k === 'yuz' && prev >= 1 && prev <= 9) { cur += prev * 99; prev = 0; }   // «ikki yuz» = 200
          else { cur += W_UNITS[k]; prev = W_UNITS[k] < 10 ? W_UNITS[k] : 0; }
          last = j; j++;
        }
        else if (ws(tok[j]) && isNum(j + 1)) j++;
        else break;
      }
      return last < 0 ? null : { val: total + cur, end: last + 1 };
    };
    const out = []; let i = 0;
    while (i < tok.length) {
      if (isNum(i)) {
        const run = readRun(i); let val = run.val, end = run.end;
        if (ws(tok[end]) && tok[end + 1] && nw(tok[end + 1]) === 'с' && ws(tok[end + 2]) && tok[end + 3] && /^половин/.test(nw(tok[end + 3]))) { val += 0.5; end += 4; }
        else {
          let j = end; if (ws(tok[j])) j++;
          if (tok[j] && /^(целых|целая|целое|butun)$/.test(nw(tok[j]))) {
            j++; if (ws(tok[j])) j++;
            const fr = readRun(j);
            if (fr) { let e2 = fr.end; if (ws(tok[e2])) e2++; const q = tok[e2] && nw(tok[e2]); if (q && q in W_FRAC) { val += fr.val / W_FRAC[q]; end = e2 + 1; } }
          }
        }
        out.push(String(+val.toFixed(6))); i = end; continue;
      }
      if (/^пол(?:тора|торы)$/.test(nw(tok[i]))) { out.push('1.5'); i++; continue; }
      out.push(tok[i]); i++;
    }
    return out.join('');
  }
  function normalizeNumbers(t) {
    t = t.replace(/(\d)['’ʼ](?=\d{3}(?!\d))/g, '$1');                                                          // 1'000'000
    t = t.replace(/\b\d{1,3}(?:\.\d{3}){2,}(?:,\d+)?(?!\d)/g, m => m.replace(/\./g, '').replace(',', '.'));    // 1.000.000,50
    t = t.replace(/\b\d{1,3}(?:,\d{3}){2,}(?:\.\d+)?(?!\d)/g, m => m.replace(/,/g, ''));                       // 1,000,000.50
    t = t.replace(/\b(\d+(?:\.\d+)?)e(\d{1,2})\b/g, (m, a, b) => String(+a * Math.pow(10, +b)));              // 1e6
    t = t.replace(/([$€₽￥£])\s*(\d+(?:[.,]\d+)?)/g, (m, s, n) => n + ({ '$': ' usd ', '€': ' eur ', '₽': ' rub ', '￥': ' cny ', '£': ' gbp ' }[s]));
    t = t.replace(/(\d)\s*([$€₽￥£])/g, (m, n, s) => n + ({ '$': ' usd ', '€': ' eur ', '₽': ' rub ', '￥': ' cny ', '£': ' gbp ' }[s]));
    return t;
  }

  /* нормализация: «1 млн», «57х3,5», «1 000 000» → числа и разделители */
  function prep(text) {
    let t = oldAz(String(text).toLowerCase()).replace(/ё/g, 'е').replace(/[  ]/g, ' ');
    t = normalizeNumbers(wordsToDigits(t));
    t = t.replace(/(?<![a-zа-я\d.\-])(\d{1,3})\s(?=\d{3}(?!\d))/g, '$1').replace(/(?<![a-zа-я\d.\-])(\d{1,3})\s(?=\d{3}(?!\d))/g, '$1');
    t = t.replace(/(\d),(\d)/g, '$1.$2');
    t = t.replace(/(\d)\s*[хx×*]\s*(?=\d)/g, '$1x');
    [[/(\d+(?:\.\d+)?)\s*(?:млрд|миллиард[а-яa-z0-9_]*|mlrd)/g, 1e9], [/(\d+(?:\.\d+)?)\s*(?:млн|миллион[а-яa-z0-9_]*|mln|million)/g, 1e6], [/(\d+(?:\.\d+)?)\s*(?:тыс\.?|тысяч[а-яa-z0-9_]*|ming|k)(?![a-zа-я])/g, 1e3]]
      .forEach(([re, k]) => { t = t.replace(re, (m, n) => String(Math.round(parseFloat(n) * k))); });
    return t;
  }

  /* ───── единицы ───── */
  const UNITS = {
    km: ['length', 'km', /^(км|km|километр[а-яa-z0-9_]*)$/], m: ['length', 'm', /^(м|m|метр[а-яa-z0-9_]*|metr[а-яa-z0-9_]*)$/], dm: ['length', 'dm', /^(дм)$/], cm: ['length', 'cm', /^(см|cm|sm|сантиметр[а-яa-z0-9_]*)$/], mm: ['length', 'mm', /^(мм|mm|миллиметр[а-яa-z0-9_]*)$/],
    mi: ['length', 'mi', /^(миль|миля|мили|mi|mil)$/], yd: ['length', 'yd', /^(ярд[а-яa-z0-9_]*|yd)$/], ft: ['length', 'ft', /^(фут[а-яa-z0-9_]*|ft)$/], in: ['length', 'in', /^(дюйм[а-яa-z0-9_]*|inch|in)$/],
    kg: ['mass', 'kg', /^(кг|kg|килограмм[а-яa-z0-9_]*)$/], g: ['mass', 'g', /^(г|g|гр|грамм[а-яa-z0-9_]*|gramm)$/], mg: ['mass', 'mg', /^(мг|mg)$/], t: ['mass', 't', /^(т|t|тонн[а-яa-z0-9_]*|tonna)$/], c: ['mass', 'c', /^(ц|центнер[а-яa-z0-9_]*)$/], lb: ['mass', 'lb', /^(фунт[а-яa-z0-9_]*|lb|lbs)$/], oz: ['mass', 'oz', /^(унци[а-яa-z0-9_]*|oz)$/],
    m2: ['area', 'm2', /^(м2|м²|m2|кв\.?м|квадратн[а-яa-z0-9_]* метр[а-яa-z0-9_]*)$/], km2: ['area', 'km2', /^(км2|км²)$/], ha: ['area', 'ha', /^(га|гектар[а-яa-z0-9_]*|ha)$/], sot: ['area', 'sot', /^(сотк[а-яa-z0-9_]*|sotix)$/], cm2: ['area', 'cm2', /^(см2|см²)$/],
    l: ['volume', 'l', /^(л|l|литр[а-яa-z0-9_]*|litr)$/], ml: ['volume', 'ml', /^(мл|ml)$/], m3: ['volume', 'm3', /^(м3|м³|m3|куб\.?м)$/],
    kmh: ['speed', 'kmh', /^(км\/ч|km\/h|kmh)$/], ms: ['speed', 'ms', /^(м\/с|m\/s)$/], mph: ['speed', 'mph', /^(миль\/ч|mph)$/],
    s: ['time', 's', /^(с|сек[а-яa-z0-9_]*|sec[а-яa-z0-9_]*)$/], min: ['time', 'min', /^(мин[а-яa-z0-9_]*|min)$/], h: ['time', 'h', /^(ч|час[а-яa-z0-9_]*|soat|h)$/], d: ['time', 'd', /^(сут[а-яa-z0-9_]*|дн[а-яa-z0-9_]*|день|kun)$/], w: ['time', 'w', /^(нед[а-яa-z0-9_]*|hafta)$/],
    bar: ['pressure', 'bar', /^(бар|bar)$/], atm: ['pressure', 'atm', /^(атм|атмосфер[а-яa-z0-9_]*|atm)$/], mpa: ['pressure', 'mpa', /^(мпа|mpa)$/], kpa: ['pressure', 'kpa', /^(кпа|kpa)$/], pa: ['pressure', 'pa', /^(па|pa|паскал[а-яa-z0-9_]*)$/], psi: ['pressure', 'psi', /^(psi)$/], kgf: ['pressure', 'kgf', /^(кгс\/см2|кгс\/см²)$/],
    n: ['force', 'n', /^(н|n|ньютон[а-яa-z0-9_]*)$/], kn: ['force', 'kn', /^(кн|kn|килоньютон[а-яa-z0-9_]*)$/], kgfF: ['force', 'kgf', /^(кгс)$/], tf: ['force', 'tf', /^(тс)$/],
    c_: ['temp', 'c', /^(°c|°с|c|с|градус[а-яa-z0-9_]* цельси[а-яa-z0-9_]*|цельси[а-яa-z0-9_]*)$/], f_: ['temp', 'f', /^(°f|f|фаренгейт[а-яa-z0-9_]*)$/], k_: ['temp', 'k', /^(k|к|кельвин[а-яa-z0-9_]*)$/],
  };
  function unitOf(w, cat) {
    const x = String(w).trim();
    const hits = Object.values(UNITS).filter(u => u[2].test(x));
    return (cat ? hits.find(h => h[0] === cat) : hits[0]) || null;
  }

  /* ───── материалы ───── */
  function materialOf(t) {
    if (/нержав|aisi|12х18|08х18|zanglamay|inox/.test(t)) {
      const g = /aisi\s*316|316/.test(t) ? 'AISI 316' : /aisi\s*430|430/.test(t) ? 'AISI 430' : /aisi\s*201|201/.test(t) ? 'AISI 201' : /aisi\s*304|08х18н10|304/.test(t) ? 'AISI 304' : /12х18н10т|321/.test(t) ? '12Х18Н10Т' : null;
      return { fam: 'stainless', mat: g };
    }
    if (/алюмин|alyumin|амг|д16|ад31|duralyum|дюрал/.test(t)) {
      const g = /амг\s*6/.test(t) ? 'АМг6' : /амг\s*5/.test(t) ? 'АМг5' : /амг\s*3/.test(t) ? 'АМг3' : /амг\s*2/.test(t) ? 'АМг2' : /д16|дюрал/.test(t) ? 'Д16' : /амц/.test(t) ? 'АМц' : null;
      return { fam: 'alum', mat: g };
    }
    if (/медн|медь|\bmis\b/.test(t)) return { fam: 'copper' };
    if (/латун|jez/.test(t)) return { fam: 'brass', mat: /л68/.test(t) ? 'Л68' : /л63/.test(t) ? 'Л63' : null };
    if (/бронз|bronza/.test(t)) return { fam: 'bronze' };
    if (/титан|titan/.test(t)) return { fam: 'titan' };
    if (/чугун|cho.yan/.test(t)) return { fam: 'iron' };
    if (/свинц|цинк|никел/.test(t)) return { fam: 'other', mat: /свинц/.test(t) ? 'Свинец' : /цинк/.test(t) ? 'Цинк' : 'Никель' };
    return null;
  }

  /* ───── общие извлечения ───── */
  function common(t) {
    const o = {};
    const len = firstNum(t, new RegExp(NUM + '\\s*(?:метр[а-яa-z0-9_]*|metr[а-яa-z0-9_]*|м|m)(?![a-zа-я0-9²³])')); if (len != null) o.len = len;
    const q = firstNum(t, new RegExp(NUM + '\\s*(?:шт|штук[а-яa-z0-9_]*|dona|pcs)(?![a-zа-я])')); if (q != null) o.qty = q;
    const mm = new RegExp(NUM + '\\s*(кг|kg|тонн[а-яa-z0-9_]*|тонна|т)(?![a-zа-я])').exec(t); if (mm) o.mass = /^т/.test(mm[2]) ? num(mm[1]) * 1000 : num(mm[1]);
    const price = firstNum(t, new RegExp(NUM + '\\s*(?:сум[а-яa-z0-9_]*|so.?m)?\\s*(?:за|\\/|per)\\s*(?:1\\s*)?(?:кг|kg)')); if (price != null) o.price = price;
    return o;
  }
  const dimsOf = t => { const m = /(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(?:x(\d+(?:\.\d+)?))?(?:x(\d+(?:\.\d+)?))?/.exec(t); return m ? m.slice(1).filter(x => x != null).map(num) : []; };
  const lab = (t, words) => firstNum(t, new RegExp('(?:' + words + ')\\s*(?:=|:|-|—)?\\s*' + NUM));
  const cand = (id, vals, score, why) => ({ id, vals, score, why });

  /* ───── детекторы ───── */
  const D = [];

  // числа прописью
  D.push(t => {
    if (!/прописью|словами|в слова|so.?z\s*bilan|yozuvda|yozib|number to words|сумма прописью/.test(t)) return null;
    const m = /(\d+(?:\.\d+)?)/.exec(t); if (!m) return cand('num2words', {}, 8, 'прописью');
    const cur = /доллар|usd|\$|dollar/.test(t) ? 'usd' : /рубл|rub/.test(t) ? 'rub' : /евро|eur|yevro/.test(t) ? 'eur' : /сум|so.?m|uzs/.test(t) ? 'uzs' : /число|без валют/.test(t) ? 'none' : 'uzs';
    return cand('num2words', { n: m[1], cur }, 10, 'прописью');
  });

  // проценты
  D.push(t => {
    if (!/%|процент|foiz|percent/.test(t)) return null;
    const out = [], pcts = all(t, new RegExp(NUM + '\\s*(?:%|процент[а-яa-z0-9_]*|foiz)')), others = n => all(t, new RegExp(NUM)).filter(x => !pcts.includes(x) || n);
    const p = pcts[0];
    let m;
    if (/ндс|qqs|vat/.test(t)) return null;
    if ((m = new RegExp('(?:сколько|какой)\\s*процент[а-яa-z0-9_]*[^\\d]{0,30}' + NUM + '\\D{1,25}?' + NUM).exec(t)) || (m = new RegExp(NUM + '\\s*(?:это|составляет)\\s*(?:сколько|какой)\\s*процент[а-яa-z0-9_]*\\s*от\\s*' + NUM).exec(t)))
      out.push(cand('what-percent', { x: m[1], y: m[2] }, 10, 'сколько процентов'));
    if ((m = new RegExp(NUM + '\\s*(?:это|составляет|равно)\\s*' + NUM + '\\s*(?:%|процент[а-яa-z0-9_]*)').exec(t)) && /число|целое|всего|100\s*%/.test(t))
      out.push(cand('find-whole', { x: m[1], p: m[2] }, 9, 'число по проценту'));
    if (/скидк|chegirma|sale|discount/.test(t) && p != null) {
      const price = all(t, new RegExp(NUM)).find(x => !pcts.includes(x));
      out.push(cand('discount', { price, d1: pcts[0], ...(pcts[1] != null ? { d2: pcts[1] } : {}) }, 9, 'скидка'));
    }
    if (/наценк|ustama|маржа|markup/.test(t) && p != null) {
      const cost = all(t, new RegExp(NUM)).find(x => !pcts.includes(x));
      out.push(cand('markup', { cost, m: p }, 9, 'наценка'));
    }
    if (/сложн[а-яa-z0-9_]*\s*процент|капитализац|murakkab/.test(t) && p != null) {
      const sum = all(t, new RegExp(NUM)).find(x => x > 100 && !pcts.includes(x)), y = firstNum(t, new RegExp(NUM + '\\s*(?:лет|год[а-яa-z0-9_]*|yil)'));
      out.push(cand('compound', { p: sum, r: p, y, n: /ежедневн/.test(t) ? '365' : /ежеквартальн/.test(t) ? '4' : /раз в год|ежегодн|ежегод/.test(t) ? '1' : '12' }, 9, 'сложные проценты'));
    }
    if (/(\d+(?:\.\d+)?)\s*(?:%|процент[а-яa-z0-9_]*)\s*от\s*(\d+(?:\.\d+)?)/.test(t)) { m = new RegExp(NUM + '\\s*(?:%|процент[а-яa-z0-9_]*)\\s*от\\s*' + NUM).exec(t); out.push(cand('percent-of', { p: m[1], y: m[2] }, 9, '% от числа')); }
    if (p != null && /(прибав[а-яa-z0-9_]*|добав[а-яa-z0-9_]*|увелич[а-яa-z0-9_]*|плюс|надбавк[а-яa-z0-9_]*|qo.shish|oshir[а-яa-z0-9_]*)/.test(t) && !out.length) { const n = all(t, new RegExp(NUM)).find(x => !pcts.includes(x)); if (n != null) out.push(cand('increase', { n, p }, 8, 'прибавить процент')); }
    if (p != null && /(вычест[а-яa-z0-9_]*|убав[а-яa-z0-9_]*|уменьш[а-яa-z0-9_]*|минус|снизит[а-яa-z0-9_]*|ayir[а-яa-z0-9_]*|kamayt[а-яa-z0-9_]*)/.test(t) && !out.length) { const n = all(t, new RegExp(NUM)).find(x => !pcts.includes(x)); if (n != null) out.push(cand('decrease', { n, p }, 8, 'вычесть процент')); }
    return out;
  });
  D.push(t => { // изменение «с A до B»
    const m = new RegExp('с\\s*' + NUM + '\\s*до\\s*' + NUM).exec(t);
    if (m && /вырос|упал|изменил|рост|падени|динамик|прирост|разниц|процент|%/.test(t)) return cand('change', { a: m[1], b: m[2] }, 9, 'изменение в процентах');
    return null;
  });
  D.push(t => { // НДС
    if (!/ндс|qqs|vat/.test(t)) return null;
    const pcts = all(t, new RegExp(NUM + '\\s*(?:%|процент[а-яa-z0-9_]*)')), r = pcts[0] != null ? pcts[0] : 12;
    const sum = all(t, new RegExp(NUM)).find(x => !pcts.includes(x));
    const extract = /выдел|включа|в том числе|в т\.?\s*ч|ajrat|ichida|с ндс\s*(?:сумм|\d)|сумма с ндс/.test(t) && !/добав|начисл|плюс|прибав|qo.shish/.test(t);
    return cand('vat', { mode: extract ? 'extract' : 'add', s: sum, r }, 10, 'НДС');
  });

  // кредит / вклад / зарплата / валюта
  D.push(t => {
    if (!/кредит|ипотек|займ|заем|рассрочк|kredit|ssuda|ipoteka/.test(t)) return null;
    const pcts = all(t, new RegExp(NUM + '\\s*(?:%|процент[а-яa-z0-9_]*|годов[а-яa-z0-9_]*|foiz)')), months = firstNum(t, new RegExp(NUM + '\\s*(?:мес[а-яa-z0-9_]*|oy)')), years = firstNum(t, new RegExp(NUM + '\\s*(?:лет|год[а-яa-z0-9_]*|yil)(?!ов)'));
    const used = [pcts[0], months, years];
    const s = all(t, new RegExp(NUM)).filter(x => !used.includes(x)).sort((a, b) => b - a)[0];
    return cand('loan', { s, r: pcts[0], n: months != null ? months : years != null ? years * 12 : undefined, t: /дифференц/.test(t) ? 'd' : 'a' }, 10, 'кредит');
  });
  D.push(t => {
    if (!/вклад|депозит|omonat|накоплен/.test(t)) return null;
    const pcts = all(t, new RegExp(NUM + '\\s*(?:%|процент[а-яa-z0-9_]*|годов[а-яa-z0-9_]*|foiz)')), months = firstNum(t, new RegExp(NUM + '\\s*(?:мес[а-яa-z0-9_]*|oy)')), years = firstNum(t, new RegExp(NUM + '\\s*(?:лет|год[а-яa-z0-9_]*|yil)(?!ов)'));
    const used = [pcts[0], months, years];
    const s = all(t, new RegExp(NUM)).filter(x => !used.includes(x)).sort((a, b) => b - a)[0];
    const add = firstNum(t, new RegExp('(?:пополнени[а-яa-z0-9_]*|ежемесячно)\\D{0,15}' + NUM));
    return cand('deposit', { s, r: pcts[0], n: months != null ? months : years != null ? years * 12 : undefined, ...(add != null && add !== s ? { add } : {}) }, 9, 'вклад');
  });
  D.push(t => {
    if (!/зарплат|оклад|ish\s*haqi|maosh|на руки|начисленн|ндфл|jshds/.test(t)) return null;
    const x = all(t, new RegExp(NUM)).sort((a, b) => b - a)[0];
    const net = /на руки/.test(t) && /хочу|нужно|чтобы|получ|получать|надо|kerak/.test(t);
    return cand('salary', { mode: net ? 'net' : 'gross', x, tax: 12, inps: 0.1, soc: 12 }, 9, 'зарплата');
  });
  D.push(t => {
    const CC = [['USD', /доллар|usd|\$|dollar/], ['EUR', /евро|eur\b|yevro/], ['RUB', /рубл|rub\b|rubl/], ['KZT', /тенге|kzt|tenge/], ['CNY', /юан|cny|yuan/], ['GBP', /фунт[а-яa-z0-9_]* стерлинг|gbp/], ['TRY', /турецк[а-яa-z0-9_]* лир|try\b|lira/]];
    const c = CC.find(([, re]) => re.test(t)); if (!c || !/сум|so.?m|курс|конверт|kurs|переведи|перевести|сколько/.test(t) || /прописью|словами/.test(t)) return null;
    const x = firstNum(t, new RegExp(NUM)); if (x == null) return null;
    const from = new RegExp(NUM + '\\s*(?:сум[а-яa-z0-9_]*|so.?m|uzs)\\s*(?:в|->|to|=)?').test(t) && !new RegExp(NUM + '\\s*(?:доллар[а-яa-z0-9_]*|usd|\\$|евро|eur|рубл[а-яa-z0-9_]*)').test(t);
    return cand('currency', { dir: from ? 'from' : 'to', ccy: c[0], x }, 9, 'валюта');
  });

  // металлопрокат и фланцы
  D.push(t => {
    const shapeWords = [
      ['flange', /фланец|фланц|flanets/], ['elbow', /отвод|burilma/], ['channel', /швеллер|shveller/], ['ibeam', /двутавр|балк[аиу]|qo.shtavr/], ['angle', /уголок|уголк|burchak/],
      ['rebar', /арматур|armatura/], ['hex', /шестигран|olti\s*qirrali/], ['strip', /полос[аыу]|лент[аыу]|шин[аыу]|polosa|shina/], ['sheet', /лист(?![а-яa-z0-9_])|листа|листов|листы|плит[аыу]|list\b|plita/],
      ['tube', /профильн|прямоугольн[а-яa-z0-9_]*\s*труб|квадратн[а-яa-z0-9_]*\s*труб|профтруб/], ['pipe', /труб[аыуе]|quvur|pipe/], ['circle', /круг(?![а-яa-z0-9_])|круга|пруток|прутка|проволок|doira|sterjen|катанк/], ['square', /квадрат/],
    ];
    if (/площад|объ[её]м|периметр|yuza|hajm|perimetr/.test(t) && !/гост|кг|вес|масс|труб|лист|нержав/.test(t)) return null;
    const hit = shapeWords.find(([, re]) => re.test(t)); if (!hit) return null;
    let shape = hit[0];
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const com = common(t), dims = dimsOf(t), mat = materialOf(t);
    const vals = {};
    if (mat) { vals.fam = mat.fam; if (mat.mat) vals.mat = mat.mat; }
    let id = 'metal-weight', score = 6;
    // ФЛАНЦЫ
    if (shape === 'flange') {
      const dy = firstNum(t, /(?:ду|dn|dy)\s*[-=:]?\s*(\d+)/);
      let py = firstNum(t, new RegExp('(?:ру|pn|py)\\s*[-=:]?\\s*' + NUM)), mpa = firstNum(t, new RegExp(NUM + '\\s*мпа'));
      if (mpa != null) py = mpa; else if (py != null && [1, 2.5, 6, 10, 16, 25, 40, 63, 100, 160, 200].includes(py) && !/pn/.test(t)) py = py / 10;
      else if (py != null && /pn/.test(t)) py = py / 10;
      const out = { std: /встык|воротник|12821/.test(t) ? 'f12821' : 'f12820' };
      if (dy != null) out.dy = String(dy);
      if (py != null) out.py = (py === 0.1 || py === 0.25) ? '0.1/0.25' : py.toFixed(1);
      if (com.qty != null) out.qty = com.qty;
      if (com.price != null) out.price = com.price;
      if (mat) out.mat = { stainless: '7900', alum: '2700', copper: '8940', brass: '8500', bronze: '8800' }[mat.fam] || '7850';
      return cand('flange-gost', out, 8 + (dy != null ? 1 : 0) + (py != null ? 1 : 0), 'фланец');
    }
    const gost = /8732|8734|10704|10705|20295|3262|8645|8639|8509|8510|8240|8239|26020|17375|2590|2591|2879|103\b|34028|5781|19903|19904/.exec(t);
    let sv = null;
    switch (shape) {
      case 'pipe':
        if (/8732|бесшовн[а-яa-z0-9_]*\s*горячедеф|горячедеформ/.test(t)) { shape = 'p8732'; sv = { od: dims[0], wall: dims[1] }; }
        else if (/8734|холоднодеформ/.test(t)) { shape = 'p8734'; sv = { od: dims[0], wall: dims[1] }; }
        else if (/20295|магистральн|нефтегаз/.test(t)) { shape = 'p20295'; sv = { od: dims[0], wall: dims[1] }; }
        else if (/10705/.test(t)) { shape = 'p10705'; sv = { od: dims[0], wall: dims[1] }; }
        else if (/10704|электросвар/.test(t)) { shape = 'p10704'; sv = { od: dims[0], wall: dims[1] }; }
        else if (/3262|водогаз|вгп/.test(t)) { shape = 'p3262'; const dn = firstNum(t, /(?:ду|dn)\s*(\d+)/); sv = { size: dn != null ? 'DN ' + dn : undefined }; }
        else if (dims.length >= 3) { shape = 'tube'; sv = { a: dims[0], b: dims[1], t: dims[2] }; }
        else { sv = { d: dims[0] != null ? dims[0] : lab(t, 'диаметр[а-яa-z0-9_]*|diametr|ø|ф|d'), t: dims[1] != null ? dims[1] : lab(t, 'стенк[а-яa-z0-9_]*|толщин[а-яa-z0-9_]*|devor|s|t') }; }
        break;
      case 'tube': if (/8645/.test(t)) { shape = 'r8645'; sv = { size: dims.join('x') }; } else if (/8639/.test(t)) { shape = 'q8639'; sv = { a: dims[0], wall: dims[1] }; } else sv = dims.length >= 3 ? { a: dims[0], b: dims[1], t: dims[2] } : { a: dims[0], b: dims[0], t: dims[1] }; break;
      case 'sheet': {
        const t3 = dims.length >= 3 ? [...dims].sort((a, b) => a - b) : null, th = firstNum(t, new RegExp(NUM + '\\s*мм'));
        if (/19904|холоднокат/.test(t)) shape = 'sh19904'; else if (/19903|горячекат/.test(t)) shape = 'sh19903';
        if (t3) sv = { t: t3[0], w: t3[1], l: t3[2] }; else if (dims.length === 2) sv = { t: th != null ? th : lab(t, 'толщин[а-яa-z0-9_]*|t'), w: Math.min(...dims), l: Math.max(...dims) }; else sv = { t: th };
        if (shape !== 'sheet') { sv = { t: sv.t, fmt: 'custom', w: sv.w, l: sv.l }; }
        break;
      }
      case 'circle': { if (/2590/.test(t)) shape = 'c2590'; const dd = dims[0] != null ? dims[0] : (lab(t, 'диаметр[а-яa-z0-9_]*|diametr|ø|ф|d') != null ? lab(t, 'диаметр[а-яa-z0-9_]*|diametr|ø|ф|d') : (firstNum(t, new RegExp(NUM + '\\s*мм')) != null ? firstNum(t, new RegExp(NUM + '\\s*мм')) : firstNum(t, new RegExp('(?:круг[а-яa-z0-9_]*|пруток|прутка|проволок[а-яa-z0-9_]*|катанк[а-яa-z0-9_]*)\\s*(?:ø|ф|d|№)?\\s*' + NUM + '(?!\\d*\\s*(?:кг|т|тонн|шт|м(?![а-я])))')))); sv = shape === 'c2590' ? { size: dd } : { d: dd }; break; }
      case 'rebar': shape = /5781/.test(t) ? 'rb5781' : 'rb34028'; sv = { size: dims[0] != null ? dims[0] : (lab(t, 'диаметр[а-яa-z0-9_]*|ø|ф|d|№') != null ? lab(t, 'диаметр[а-яa-z0-9_]*|ø|ф|d|№') : firstNum(t, new RegExp(NUM + '\\s*мм'))) }; if (sv.size == null) { const n = all(t, new RegExp(NUM)).find(x => [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40].includes(x)); sv.size = n; } break;
      case 'square': sv = { a: dims[0] != null ? dims[0] : firstNum(t, new RegExp(NUM + '\\s*мм')) }; if (/2591/.test(t)) { shape = 'sq2591'; sv = { size: sv.a }; } break;
      case 'hex': sv = { s: dims[0] != null ? dims[0] : firstNum(t, new RegExp(NUM + '\\s*мм')) }; if (/2879/.test(t)) { shape = 'hx2879'; sv = { size: sv.s }; } break;
      case 'strip': sv = { w: dims[0], t: dims[1] }; if (/103\b/.test(t)) { shape = 'st103'; } break;
      case 'angle':
        if (/8510|неравнополочн/.test(t)) { shape = 'ang8510'; sv = { size: dims.join('x') }; }
        else if (/8509|равнополочн/.test(t)) { shape = 'ang8509'; sv = { size: (dims.length === 2 ? [dims[0], dims[0], dims[1]] : dims).join('x') }; }
        else sv = dims.length >= 3 ? { a: dims[0], b: dims[1], t: dims[2] } : { a: dims[0], b: dims[0], t: dims[1] };
        break;
      case 'channel': { const m = /швеллер[а-яa-z0-9_]*\s*(?:№|n)?\s*(\d+(?:\.\d+)?)\s*([упэлс])?/.exec(t); shape = 'ch8240'; sv = { size: m ? m[1] + (m[2] || 'п') : undefined }; break; }
      case 'ibeam': { const m = /(?:двутавр[а-яa-z0-9_]*|балк[а-яa-z0-9_]*|qo.shtavr)\s*(?:№|n)?\s*(\d+)\s*([бшкхд][а-яa-z0-9_]?\d?)?/.exec(t); if (m && m[2]) { shape = 'ib26020'; sv = { size: m[1] + m[2] }; } else { shape = 'ib8239'; sv = { size: m ? m[1] : undefined }; } break; }
      case 'elbow': sv = { d: dims[0], t: dims[1], ang: firstNum(t, new RegExp(NUM + '\\s*(?:°|град)')) }; if (/17375/.test(t)) { shape = 'el17375'; sv = {}; } break;
    }
    vals.shape = shape;
    Object.entries(sv || {}).forEach(([k, v]) => { if (v != null && !(typeof v === 'number' && isNaN(v))) vals[k] = v; });
    if (com.mass != null && /сколько\s*метр|найти длин|длин[а-яa-z0-9_]* по (?:весу|массе)|метров в|metr/.test(t)) { vals.mode = 'mass'; vals.m = com.mass; }
    else if (com.len != null) { vals.mode = 'len'; vals.len = com.len; }
    else if (com.mass != null && !/сколько\s*метр/.test(t)) vals.mode = 'len';
    if (com.qty != null) vals.qty = com.qty;
    if (com.price != null) vals.price = com.price;
    score += (dims.length ? 2 : 0) + (mat ? 1 : 0) + (com.len != null ? 1 : 0) + (gost ? 1 : 0);
    return cand(id, vals, Math.min(score, 10), 'металлопрокат');
  });

  // алюминий по ГОСТ (листы, плиты, прутки, трубы)
  D.push(t => {
    if (!/алюмин|alyumin|амг|д16|ад1(?![0-9])|ад31|амц|в95/.test(t)) return null;
    if (!/гост\s*(21631|17232|21488|18482|18475)|прессован|холоднодеформ|21631|17232|21488|18482|18475/.test(t)) return null;
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const dims = dimsOf(t), com = common(t), pm = /прессован|18482/.test(t), dr = /холоднодеформ|18475/.test(t);
    let prod = null; const v = {};
    if (/21631|лист/.test(t)) prod = 'sheet'; else if (/17232|плит/.test(t)) prod = 'plate';
    else if (/21488|пруток|прутк|круг/.test(t)) prod = /квадрат/.test(t) ? 'rodS' : /шестигран/.test(t) ? 'rodH' : 'rodR';
    else if (/труб/.test(t)) prod = dr ? (/квадрат/.test(t) ? 'pipeDS' : 'pipeDR') : 'pipeP';
    if (!prod) return null;
    v.prod = prod;
    const grade = /амг\s*6/.test(t) ? 'АМг6' : /амг\s*5/.test(t) ? 'АМг5' : /амг\s*3/.test(t) ? 'АМг3' : /амг\s*2/.test(t) ? 'АМг2' : /д16/.test(t) ? 'Д16' : /в95/.test(t) ? 'В95' : /амц/.test(t) ? 'АМц' : /ак4/.test(t) ? 'АК4-1' : /ад31|ад33|ад35/.test(t) ? 'АД31' : /ад1|ад0/.test(t) ? 'АД0' : null;
    if (grade) v.alloy = grade;
    if (prod === 'sheet' || prod === 'plate') {
      const d3 = dims.length >= 3 ? [...dims].sort((a, b) => a - b) : null;
      if (d3) { v.t = d3[0]; v.w = d3[1]; v.l = d3[2]; } else { const th = firstNum(t, new RegExp(NUM + '\\s*мм')); if (th != null) v.t = th; if (dims.length === 2) { v.w = Math.min(...dims); v.l = Math.max(...dims); } }
    } else if (prod === 'rodR' || prod === 'rodS' || prod === 'rodH') { const s = dims[0] != null ? dims[0] : firstNum(t, new RegExp(NUM + '\\s*мм')); if (s != null) v.size = s; if (com.len != null) v.len = com.len; }
    else { if (dims[0] != null) v.od = dims[0]; if (dims[1] != null) v.wall = dims[1]; if (com.len != null) v.len = com.len; }
    if (com.qty != null) v.qty = com.qty; if (com.price != null) v.price = com.price;
    return cand('aluminum-gost', v, 11, 'алюминий по ГОСТ');
  });

  // алюминиевые профили по номеру (ГОСТ 13737, 13738, 13622, 13621)
  D.push(t => {
    const m = /(?<![\d.,])(4[0-5]\d{4}|[7]1\d{4}|5[14]\d{4})(?![\d])/.exec(t); if (!m || !/алюмин|профил|13737|13738|13622|13621|13623|13624|13620|13619|13617|17575|17576|13616|13618|alyumin/.test(t)) return null;
    const P = window.ALU && window.ALU.prof; if (!P) return null;
    const num = +m[1]; let kind = null, row = null;
    for (const [k, prod] of [['angle', 'pAngle'], ['angleU', 'pAngleU'], ['tee', 'pTee'], ['ibeam', 'pIbeam'], ['chan', 'pChan'], ['chanF', 'pChanF'], ['zed', 'pZed'], ['zedF', 'pZedF'], ['bulb', 'pBulb'], ['tch', 'pTch'], ['trap', 'pTrap'], ['strip', 'pStrip'], ['fit', 'pFit']]) { const r = P[k].rows.find(x => x[0] === num); if (r) { kind = prod; row = r; break; } }
    if (!row) return null;
    const com = common(t), v = { prod: kind, ph: row[1], pn: num };
    if (com.len != null) v.len = com.len; if (com.qty != null) v.qty = com.qty; if (com.price != null) v.price = com.price;
    return cand('aluminum-gost', v, 11, 'алюминиевый профиль по ГОСТ');
  });

  // нержавеющая сталь по ГОСТ
  D.push(t => {
    if (!/нержав|aisi|12х18н10т|08х18н10|nerjav/.test(t)) return null;
    if (!/гост\s*(9940|9941|11068|7350|5949)|9940|9941|11068|7350|5949/.test(t)) return null;
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const dims = dimsOf(t), com = common(t); const v = {};
    if (/9941/.test(t)) v.prod = 'p9941'; else if (/9940/.test(t)) v.prod = 'p9940'; else if (/11068|электросвар/.test(t)) v.prod = 'p11068';
    else if (/7350|лист/.test(t)) v.prod = /холоднокат|19904/.test(t) ? 'shC' : 'shH';
    else if (/5949|круг|пруток/.test(t)) v.prod = /квадрат/.test(t) ? 'rS' : /шестигран/.test(t) ? 'rH' : 'rC';
    if (!v.prod) return null;
    if (/^p/.test(v.prod)) { if (dims[0] != null) v.od = dims[0]; if (dims[1] != null) v.wall = dims[1]; if (com.len != null) v.len = com.len; }
    else if (/^sh/.test(v.prod)) { const d3 = dims.length >= 3 ? [...dims].sort((a, b) => a - b) : null; if (d3) { v.t = d3[0]; v.fmt = 'custom'; v.w = d3[1]; v.l = d3[2]; } else { const th = firstNum(t, new RegExp(NUM + '\\s*мм')); if (th != null) v.t = th; } }
    else { const s = dims[0] != null ? dims[0] : firstNum(t, new RegExp(NUM + '\\s*мм')); if (s != null) v.size = s; if (com.len != null) v.len = com.len; }
    if (com.qty != null) v.qty = com.qty; if (com.price != null) v.price = com.price;
    return cand('stainless-gost', v, 11, 'нержавеющая сталь по ГОСТ');
  });

  // новые ГОСТ металлопроката: гнутые профили, профильные трубы 30245, полоса 82-70, калиброванная сталь, рифлёный лист, рельсы, чугун
  D.push(t => {
    const G = root.GOSTS; if (!G) return null;
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const com = common(t), dims = dimsOf(t), v = {}; let shape = null;
    const near = (rows, pred) => { const i = rows.findIndex(pred); return i < 0 ? null : i; };
    if (/8278/.test(t) && dims.length >= 3) { const i = near(G.bent8278.rows, r => r.h === dims[0] && r.b === dims[1] && r.s === dims[2]); if (i != null) { shape = 'bent8278'; v.size = 'bent8278:' + i; } }
    else if (/8281/.test(t) && dims.length >= 3) { const i = near(G.bent8281.rows, r => r.h === dims[0] && r.b === dims[1] && (dims.length >= 4 ? r.c === dims[2] && r.s === dims[3] : r.s === dims[2])); if (i != null) { shape = 'bent8281'; v.size = 'bent8281:' + i; } }
    else if (/8282/.test(t) && dims.length >= 4) { const i = near(G.bent8282.rows, r => r.h === dims[0] && r.b === dims[1] && r.a === dims[2] && r.s === dims[3]); if (i != null) { shape = 'bent8282'; v.size = 'bent8282:' + i; } }
    else if (/8283/.test(t) && dims.length >= 4) { const i = near(G.bent8283.rows, r => r.h === dims[0] && r.b === dims[1] && r.a === dims[2] && r.s === dims[3]); if (i != null) { shape = 'bent8283'; v.size = 'bent8283:' + i; } }
    else if (/13229/.test(t) && dims.length >= 3) { const eq = dims.length === 3, i = eq ? near(G.bentZ.rows, r => r.h === dims[0] && r.b === dims[1] && r.s === dims[2]) : near(G.bentZu.rows, r => r.h === dims[0] && r.b === dims[1] && r.c === dims[2] && r.s === dims[3]); if (i != null) { shape = eq ? 'bentZ' : 'bentZu'; v.size = shape + ':' + i; } }
    else if (/19771/.test(t) && dims.length >= 2) { const s = dims[dims.length - 1], b = dims[0], i = near(G.bent19771.rows, r => r.b === b && r.s === s); if (i != null) { shape = 'bent19771'; v.size = 'bent19771:' + i; } }
    else if (/19772/.test(t) && dims.length >= 3) { const i = near(G.bent19772.rows, r => r.B === dims[0] && r.b === dims[1] && r.s === dims[2]); if (i != null) { shape = 'bent19772'; v.size = 'bent19772:' + i; } }
    else if (/30245/.test(t) && dims.length >= 3) { const key = dims[0] === dims[1] ? 'sq30245' : 'rc30245', i = near(G[key].rows, r => r.A === dims[0] && r.B === dims[1] && r.s === dims[2]); if (i != null) { shape = key; v.size = key + ':' + i; } }
    else if (/(?:^|[^0-9])82-70|широкополосн/.test(t) && dims.length >= 2) { const w = Math.max(dims[0], dims[1]), th = Math.min(dims[0], dims[1]), r = G.strip82.rows.find(x => x.w === w); if (r && r.t.includes(th)) { shape = 'strip82'; v.w = w; v.t = th; } }
    else if (/7417|калиброванн[а-яa-z0-9_]*\s*(?:круг|пруток)|круг[а-яa-z0-9_]*\s*калиброванн/.test(t)) { const d = dims[0] != null ? dims[0] : (firstNum(t, new RegExp(NUM + '\\s*мм')) ?? firstNum(t, new RegExp('(?:круг|пруток)[а-яa-z0-9_]*\\s*' + NUM))); if (d != null && G.cal7417.sizes.includes(d)) { shape = 'cal7417'; v.size = String(d); } }
    else if (/8560|калиброванн[а-яa-z0-9_]*\s*шестигран|шестигран[а-яa-z0-9_]*\s*калиброванн/.test(t)) { const d = firstNum(t, new RegExp(NUM + '\\s*мм')) ?? firstNum(t, new RegExp('шестигран[а-яa-z0-9_]*\\s*' + NUM)); if (d != null && G.cal8560.sizes.includes(d)) { shape = 'cal8560'; v.size = String(d); } }
    else if (/8568|рифл[её]н|чечевиц|ромбическ/.test(t) && /лист/.test(t) && dims.length >= 3) { const th = Math.min(...dims), kind = /чечевиц/.test(t) ? 'чечевица' : 'ромб', i = near(G.rifl8568.rows, r => r.k === kind && r.t === th); if (i != null) { const s = [...dims].sort((a, b) => a - b); shape = 'rifl8568'; v.rf = String(i); v.w = s[1]; v.l = s[2]; } }
    else if (/6368|7173|7174|8161|рельс/.test(t)) { const m = /(?:^|[^a-zа-я0-9])р\s?(8|11|18|24)(?![0-9])/.exec(t), w = /(?:^|[^a-zа-я0-9])р\s?(43|50|65)(?![0-9])/.exec(t); if (m) { const i = near(G.rail6368.rows, r => r.n === 'Р' + m[1]); if (i != null) { shape = 'rail6368'; v.size = 'rail6368:' + i; } } else if (w) { const i = near(G.railMain.rows, r => r.n.startsWith('Р' + w[1])); if (i != null) { shape = 'railMain'; v.size = 'railMain:' + i; } } }
    else if (/30136|катанк/.test(t)) { const d = firstNum(t, new RegExp(NUM + '\\s*мм')) ?? firstNum(t, new RegExp('катанк[а-яa-z0-9_]*\\s*' + NUM)) ?? dims[0]; if (d != null && G.wire30136.sizes.includes(d)) { shape = 'wire30136'; v.size = String(d); } }
    else if (/3282|проволок/.test(t) && !/нержав|алюмин|сварочн|колюч|вязальн/.test(t)) { const d = firstNum(t, new RegExp(NUM + '\\s*мм')) ?? firstNum(t, new RegExp('проволок[а-яa-z0-9_]*\\s*' + NUM)) ?? dims[0]; if (d != null && G.wire3282.sizes.includes(d)) { shape = 'wire3282'; v.size = String(d); } }
    else if (/4781|шпунт/.test(t)) { const m = /ш\s?([пк])\s?-?\s?1/.exec(t); if (m) { const i = near(G.pile4781.rows, r => r.n.startsWith('Ш' + m[1].toUpperCase())); if (i != null) { shape = 'pile4781'; v.size = 'pile4781:' + i; } } }
    else if (/труб/.test(t) && /9583|чугун/.test(t)) { const dn = firstNum(t, /(?:ду|dn)\s*(\d+)/) ?? dims[0]; const cls = /класс[а-яa-z0-9_]*\s*(ла|а|б)(?![а-яa-z])/.exec(t), rows = G.cast9583.rows; let i = near(rows, r => r.dn === dn && (!cls || r.c.toLowerCase() === cls[1])); if (i == null) i = near(rows, r => r.dn === dn); if (i != null) { shape = 'cast9583'; v.size = String(i); } }
    if (!shape) return null;
    v.shape = shape; if (com.len != null && !/^(rifl)/.test(shape)) v.len = com.len;
    if (com.qty != null) v.qty = com.qty; if (com.price != null) v.price = com.price;
    return cand('metal-weight', v, 11, 'металлопрокат по ГОСТ');
  });

  // штифт конический (ГОСТ 3129 / DIN 1)
  D.push(t => {
    if (!/конический[а-яa-z0-9_]*\s*штифт|штифт[а-яa-z0-9_]*\s*конически|3129|din\s*1\b/.test(t)) return null;
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const dims = dimsOf(t), com = common(t), v = {};
    if (dims.length >= 2) { v.d = dims[0]; v.l = dims[1]; }
    if (com.qty != null) v.qty = com.qty; if (com.price != null) v.price = com.price;
    return cand('pin-taper', v, 11, 'конический штифт');
  });

  // объём ↔ масса: литры, м³, см³ → кг (жидкости и металлы)
  D.push(t => {
    const vm = /(\d+(?:\.\d+)?)\s*(литр[а-я]*|л(?![а-яa-z])|м3|м³|куб[а-я.]*\s*(?:метр[а-я]*|м(?![а-я]))?|см3|см³|мл(?![а-яa-z])|миллилитр[а-я]*)/.exec(t);
    const LIQ = [[/вод[аыуе]\b|воды/, 'Вода'], [/молок/, 'Молоко'], [/бензин/, 'Бензин'], [/дизел|солярк/, 'Дизельное'], [/керосин/, 'Керосин'], [/подсолнечн|растительн[а-я]*\s*масл/, 'Масло подсолнечное'], [/масл/, 'Масло моторное'], [/спирт/, 'Спирт']];
    const BLD = [[/щеб(?:[её]н|н)/, /известняк/.test(t) ? 'Щебень известняковый' : 'Щебень гранитный'], [/гравий|гравия|гравие/, 'Гравий'], [/песок|песка|песку|песком|песчан/, /влажн/.test(t) ? 'Песок влажный' : 'Песок строительный'], [/керамзитобетон|лёгк[а-я]*\s*бетон|легк[а-я]*\s*бетон/, 'Бетон лёгкий'], [/бетон/, 'Бетон тяжёлый'], [/цемент/, 'Цемент']];
    const bld = BLD.find(([re]) => re.test(t));
    const liq0 = LIQ.find(([re]) => re.test(t)), liq = bld ? null : liq0, mat0 = materialOf(t) || (/стал[ьиюе]|стальн|желез|металл/.test(t) ? { fam: 'steel' } : null), mat = bld ? null : mat0, mass = massOf(t);
    const askMass = /сколько\s*(?:вес|кг|килограмм|тонн)|вес\b|масса|в\s*кг|в\s*тонн/.test(t), askVol = /сколько\s*(?:литр|л\b|куб|м3|м³|см3|мл)|какой\s*объ[её]м|объ[её]м\s*получ/.test(t);
    if (!liq && !bld && !(mat && (vm || mass) && (askMass || askVol)) ) return null;
    const v = {}; if (bld) { v.fam = 'build'; v.mat = bld[1]; } else if (liq) { v.fam = 'liquid'; v.mat = liq[1]; } else { v.fam = mat.fam; if (mat.mat) v.mat = mat.mat; }
    const uf = u => /^(литр|л)/.test(u) ? '0.001' : /^(м3|м³|куб)/.test(u) ? '1' : '1e-6';
    if (mass && askVol) {
      v.mode = 'mv'; v.m = mass.m; v.mu = mass.mu;
      const ask = /сколько\s*(литр|л\b|куб|м3|м³|см3|мл)/.exec(t); if (ask) v.ou = uf(ask[1]);
      return cand('by-volume', v, 11, 'объём ↔ масса');
    }
    if (vm) { v.vol = num(vm[1]); v.u = uf(vm[2]); return cand('by-volume', v, (liq || bld) ? 11 : 9, 'объём → масса'); }
    return null;
  });

  // бетон по объёму конструкции: плита, лента, колонны, стяжка
  D.push(t => {
    if (!/бетон|фундамент|плит[аыуео]|стяжк|колонн|столб|заливк|залить/.test(t)) return null;
    if (!/сколько|нужно|надо|рассчита|посчита|объ[её]м|залить|заливк|кубов|кубометр|бетон/.test(t)) return null;
    t = t.replace(/(\d+(?:\.\d+)?)\s+на\s+(?=\d)/g, '$1x');
    const dimsRaw = dimsOf(t), com = common(t), v = {};
    const fac = /\d\s*мм(?![а-я])/.test(t) && dimsRaw.some(d => d >= 100) ? 0.001 : /\d\s*см(?![а-я])/.test(t) && dimsRaw.some(d => d >= 10) ? 0.01 : 1;
    const dims = dimsRaw.map(d => +(d * fac).toFixed(4));
    const w = lab(t, 'ширин[а-я]*'), h = lab(t, 'высот[а-я]*|глубин[а-я]*|толщин[а-я]*'), d = lab(t, 'диаметр[а-я]*|d');
    let ok = false;
    if (/стяжк|подготовк/.test(t)) {
      const ar = AREA_RE.exec(t), th = firstNum(t, new RegExp(NUM + '\\s*мм')) ?? (h != null ? (h < 1 ? h * 1000 : h) : null);
      if (ar && th != null) { v.shape = 'screed'; v.area = num(ar[1]); v.t = th; ok = true; }
    } else if (/ленточн/.test(t)) {
      if (dims.length >= 4) { v.shape = 'strip'; v.a = dims[0]; v.b = dims[1]; v.w = dims[2]; v.h = dims[3]; ok = true; }
      else if (dims.length === 2 && w != null && h != null) { v.shape = 'strip'; v.a = dims[0]; v.b = dims[1]; v.w = w; v.h = h; ok = true; }
      else { const L = lab(t, 'длин[а-я]*\\s*(?:ленты|ленточн[а-я]*)|ленты|периметр[а-я]*'); if (L != null && w != null && h != null) { v.shape = 'striplen'; v.len = L; v.w = w; v.h = h; ok = true; } }
    } else if (/колонн|столб|опор/.test(t)) {
      if (/кругл|диаметр|d\s*[=:]/.test(t) && (d != null || dims.length)) { v.shape = 'round'; v.d = d != null ? d : dims[0]; const hh = h != null ? h : dims[1]; if (hh != null) { v.h = hh; ok = true; } }
      else if (dims.length >= 3) { v.shape = 'rect'; v.a = dims[0]; v.b = dims[1]; v.h = dims[2]; ok = true; }
      const cnt = /(\d+)\s*(?:[а-я]+\s+){0,2}(?:колонн|столб|опор)/.exec(t);
      if (ok && (cnt || com.qty != null)) v.n = cnt ? num(cnt[1]) : com.qty;
    } else if (/плит|перекрыти|фундамент/.test(t) && dims.length >= 3) { v.shape = 'slab'; v.l = dims[0]; v.w = dims[1]; v.h = dims[2]; ok = true; }
    if (!ok) return null;
    const res = /запас[а-я]*\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*%\s*запас/.exec(t); if (res) v.res = num(res[1] || res[2]);
    return cand('concrete', v, 11, 'бетон по объёму конструкции');
  });

  // метизы
  D.push(t => {
    const types = [
      ['rivet10300', /(?:заклеп|заклёп|клепк)[а-яa-z0-9_]*[^.]*потайн|10300/], ['rivet10299', /заклеп|заклёп|10299|klepka/], ['pin3128', /штифт|3128|shtift/], ['bolt24379b', /(?:(?:фундаментн|анкерн)[а-яa-z0-9_]*\s*болт[а-яa-z0-9_]*|болт[а-яa-z0-9_]*\s*(?:фундаментн|анкерн)[а-яa-z0-9_]*)\s*прям/], ['bolt24379a', /(?:фундаментн|анкерн)[а-яa-z0-9_]*\s*болт|болт[а-яa-z0-9_]*\s*(?:фундаментн|анкерн)|24379/], ['cotter397', /шплинт|shplint|397/], ['bolt15589', /15589/], ['nail4028', /гвозд|mix\b|mixlar/], ['stud22032a', /шпильк|shpilka/], ['wood1144', /шуруп|саморез|shurup/], ['washer6402', /(?:пружин[а-яa-z0-9_]*|гровер|prujin[а-яa-z0-9_]*)\s*шайб|шайб[а-яa-z0-9_]*\s*(?:пружин[а-яa-z0-9_]*|гровер)|6402/],
      ['washer6958', /увеличенн[а-яa-z0-9_]*\s*шайб|шайб[а-яa-z0-9_]*\s*увеличенн|6958/], ['washer11371', /шайб|shayba/], ['nut5927', /5927/], ['nut5915', /гайк|gayka/], ['screw17473', /полукругл[а-яa-z0-9_]*\s*винт|винт[а-яa-z0-9_]*\s*полукругл|17473/], ['screw17475', /потайн[а-яa-z0-9_]*\s*винт|винт[а-яa-z0-9_]*\s*потайн|17475/],
      ['screw11738', /винт[а-яa-z0-9_]*[^.]*(?:внутренн[а-яa-z0-9_]*\s*шестигран|шестигранн[а-яa-z0-9_]*\s*углублен)|11738|din\s*912/], ['screw1491', /винт|vint/], ['bolt7805', /7805/], ['bolt7798', /болт|bolt/],
    ];
    const hit = types.find(([, re]) => re.test(t)); if (!hit) return null;
    const type = hit[0], com = common(t), dims = dimsOf(t);
    const vals = { type };
    if (type === 'nail4028') { if (dims.length >= 2) vals.nail = dims[0] + 'x' + dims[1]; }
    else if (type === 'wood1144') { if (dims.length >= 2) { vals.d = dims[0]; vals.l = dims[1]; } }
    else {
      const m = /(?:^|[^a-zа-я])[мm]\s?(\d+(?:\.\d+)?)(?:x(\d+(?:\.\d+)?))?/.exec(t);
      if (m) { vals.d = m[1]; if (m[2]) vals.l = m[2]; }
      else if (dims.length >= 2) { vals.d = dims[0]; vals.l = dims[1]; }
      else { const d = firstNum(t, new RegExp('(?:диаметр[а-яa-z0-9_]*|d)\\s*' + NUM)); if (d != null) vals.d = d; }
    }
    // подбор ближайшей длины из таблицы ГОСТ
    const F = root.FASTENERS && root.FASTENERS[type];
    if (F && F.kind === 'matrix' && vals.d != null) {
      const arr = F.m[String(parseFloat(vals.d))];
      if (arr && arr.length) { vals.d = String(parseFloat(vals.d)); if (vals.l != null) { const want = parseFloat(vals.l); vals.l = String(arr.reduce((b, x) => Math.abs(x[0] - want) < Math.abs(b[0] - want) ? x : b)[0]); } }
    }
    if (com.mass != null && /сколько\s*штук|штук в|dona/.test(t)) { vals.mode = 'mass'; vals.kg = com.mass; }
    else if (com.qty != null) vals.qty = com.qty;
    if (/шайб/.test(t) && !/пружин|увелич/.test(t)) { vals.d = vals.d != null ? vals.d : firstNum(t, new RegExp(NUM)); }
    if (com.price != null) vals.price = com.price;
    return cand('fastener-gost', vals, 8 + (vals.d != null ? 1 : 0) + (vals.l != null || vals.nail ? 1 : 0), 'метизы');
  });

  // геометрия
  D.push(t => {
    const isArea = /площад|perimetr|периметр|yuza/.test(t), isVol = /объ[её]м|hajm|вместимост/.test(t);
    if (!isArea && !isVol) return null;
    const ns = all(t, new RegExp(NUM)), rad = lab(t, 'радиус[а-яa-z0-9_]*|radius|r'), dia = lab(t, 'диаметр[а-яa-z0-9_]*|diametr|d'), h = lab(t, 'высот[а-яa-z0-9_]*|balandlik|h');
    const r = rad != null ? rad : dia != null ? dia / 2 : ns[0];
    if (isVol) {
      if (/куб(?!ическ)/.test(t)) return cand('volume', { shape: 'cube', a: ns[0] }, 9, 'объём куба');
      if (/параллелепипед|кирпич|коробк|бассейн|ящик/.test(t)) return cand('volume', { shape: 'box', a: ns[0], b: ns[1], c: ns[2] }, 9, 'объём параллелепипеда');
      if (/цилиндр|бочк|silindr/.test(t)) return cand('volume', { shape: 'cyl', r, h: h != null ? h : ns[1] }, 9, 'объём цилиндра');
      if (/конус|konus/.test(t)) return cand('volume', { shape: 'cone', r, h: h != null ? h : ns[1] }, 9, 'объём конуса');
      if (/шар|сфер|shar/.test(t)) return cand('volume', { shape: 'sphere', r }, 9, 'объём шара');
      if (/пирамид|piramida/.test(t)) return cand('volume', { shape: 'pyr', sb: lab(t, 'основани[а-яa-z0-9_]*|площад[а-яa-z0-9_]*\\s*основани[а-яa-z0-9_]*') != null ? lab(t, 'основани[а-яa-z0-9_]*|площад[а-яa-z0-9_]*\\s*основани[а-яa-z0-9_]*') : ns[0], h: h != null ? h : ns[1] }, 9, 'объём пирамиды');
      return null;
    }
    if (/круг|окружност|doira/.test(t)) return cand('area', { shape: 'circle', r }, 9, 'площадь круга');
    if (/треугольник|uchburchak/.test(t)) return ns.length >= 3 && /сторон/.test(t) ? cand('area', { shape: 'tri3', a: ns[0], b: ns[1], c: ns[2] }, 9, 'площадь треугольника') : cand('area', { shape: 'tri', a: lab(t, 'основани[а-яa-z0-9_]*|a') != null ? lab(t, 'основани[а-яa-z0-9_]*|a') : ns[0], h: h != null ? h : ns[1] }, 9, 'площадь треугольника');
    if (/трапеци/.test(t)) return cand('area', { shape: 'trap', a: ns[0], b: ns[1], h: h != null ? h : ns[2] }, 9, 'площадь трапеции');
    if (/ромб/.test(t)) return cand('area', { shape: 'rhomb', d1: ns[0], d2: ns[1] }, 9, 'площадь ромба');
    if (/эллипс|ellips/.test(t)) return cand('area', { shape: 'ellipse', a: ns[0], b: ns[1] }, 9, 'площадь эллипса');
    if (/прямоугольник|квадрат|to.rtburchak|kvadrat/.test(t)) return cand('area', { shape: 'rect', a: ns[0], b: /квадрат|kvadrat/.test(t) && ns.length === 1 ? ns[0] : ns[1] }, 9, 'площадь прямоугольника');
    return null;
  });
  D.push(t => {
    if (!/пифагор|гипотенуз|катет|pifagor|gipotenuza/.test(t)) return null;
    const c = lab(t, 'гипотенуз[а-яa-z0-9_]*|gipotenuza|c'), ns = all(t, new RegExp(NUM)).filter(x => x !== c);
    return cand('pythagoras', c != null ? { a: ns[0], c } : { a: ns[0], b: ns[1] }, 9, 'теорема Пифагора');
  });
  D.push((t, raw) => { // квадратное уравнение
    const eq = /([+\-\d.\sx\^²*]+?)\s*=\s*0/.exec(raw.toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/х/g, 'x'));
    if (!eq || !/x/.test(eq[1])) return null;
    const s = eq[1].replace(/\s/g, '').replace(/²/g, '^2').replace(/\*\*/g, '^').replace(/\*/g, '');
    let a = 0, b = 0, c = 0, m; const re = /([+\-]?)(\d*\.?\d*)(x\^2|x2|x|)/g;
    while ((m = re.exec(s)) && m[0] !== '') { const k = (m[2] === '' ? 1 : num(m[2])) * (m[1] === '-' ? -1 : 1); if (m[3] === 'x^2' || m[3] === 'x2') a += k; else if (m[3] === 'x') b += k; else if (m[2] !== '') c += k; }
    return a !== 0 ? cand('quadratic', { a, b, c }, 10, 'квадратное уравнение') : null;
  });
  D.push((t, raw) => {
    const ints = (raw.match(/\d+/g) || []).map(Number);
    if (/нод|нок|общ[а-яa-z0-9_]*\s*делител|общ[а-яa-z0-9_]*\s*кратн|gcd|lcm|ekub|ekuk/.test(t) && ints.length >= 2) return cand('gcd-lcm', { list: ints.join(' ') }, 10, 'НОД / НОК');
    if (/разлож[а-яa-z0-9_]*|множител|простое ли|простое число|tub\s*son|factor/.test(t) && ints.length >= 1) return cand('factor', { n: ints[0] }, 10, 'разложение на множители');
    return null;
  });
  D.push((t, raw) => {
    if (!/средн[а-яa-z0-9_]*|медиан|o.rtacha|average|mean/.test(t)) return null;
    const ns = (raw.replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) || []);
    return ns.length >= 2 ? cand('average', { list: ns.join(' ') }, 9, 'среднее значение') : null;
  });
  D.push(t => {
    let m;
    if (!/корен|степен|sqrt|√|\^|квадрате|в кубе|ildiz|daraja/.test(t) || /x\^?2|=\s*0/.test(t)) return null;
    if ((m = new RegExp('корен[а-яa-z0-9_]*\\s*' + NUM + '\\s*степен[а-яa-z0-9_]*\\s*из\\s*' + NUM).exec(t))) return cand('power-root', { n: m[1], x: m[2] }, 9, 'корень n-й степени');
    if ((m = new RegExp('(?:корен[а-яa-z0-9_]*\\s*(?:квадратн[а-яa-z0-9_]*\\s*)?из|sqrt\\(?|√)\\s*' + NUM).exec(t))) return cand('power-root', { x: m[1], n: 2 }, 9, 'квадратный корень');
    if ((m = new RegExp(NUM + '\\s*(?:в степени|\\^)\\s*' + NUM).exec(t))) return cand('power-root', { x: m[1], n: m[2] }, 9, 'степень');
    if ((m = new RegExp(NUM + '\\s*в\\s*(квадрате|кубе)').exec(t))) return cand('power-root', { x: m[1], n: m[2] === 'кубе' ? 3 : 2 }, 9, 'степень');
    return null;
  });
  D.push((t, raw) => {
    const m = new RegExp(NUM + '\\s*:\\s*' + NUM + '\\s*=\\s*' + NUM + '\\s*:\\s*[xх]').exec(raw.toLowerCase().replace(/(\d),(\d)/g, '$1.$2'));
    if (m) return cand('proportion', { a: m[1], b: m[2], c: m[3] }, 10, 'пропорция');
    if (/пропорци|proporsiya/.test(t)) { const ns = all(t, new RegExp(NUM)); if (ns.length >= 3) return cand('proportion', { a: ns[0], b: ns[1], c: ns[2] }, 8, 'пропорция'); }
    return null;
  });
  D.push((t, raw) => {
    if (!/двоичн|шестнадцатерич|восьмерич|binary|hexadecimal|\bhex\b|систем[а-яa-z0-9_]*\s*счислен|ikkilik|o.n oltilik/.test(t)) return null;
    const tok = (raw.match(/\b[0-9a-fA-F]+\b/g) || []).filter(x => /\d/.test(x))[0]; if (!tok) return null;
    const from = /из\s*двоичн|binary to|ikkilik[а-яa-z0-9_]*dan/.test(t) ? '2' : /из\s*шестнадцатерич|hex to/.test(t) ? '16' : /из\s*восьмерич/.test(t) ? '8' : '10';
    return cand('base', { s: tok, b: from }, 9, 'системы счисления');
  });

  // единицы
  D.push(t => {
    const m = new RegExp(NUM + '\\s*([a-zа-я°²³\\/\\.]+)\\s*(?:в|->|=>|to|=|это сколько в|qancha)\\s*([a-zа-я°²³\\/\\.]+)').exec(t); if (!m) return null;
    const from = unitOf(m[2]); if (!from) return null; const to = unitOf(m[3], from[0]); if (!to) return null;
    const fromU = unitOf(m[2], from[0]);
    return cand('converter', { cat: from[0], x: m[1], from: fromU[1], to: to[1] }, 9, 'перевод единиц');
  });

  // ИМТ и даты
  D.push(t => {
    if (!/имт|bmi|индекс массы|tana vazni/.test(t) && !(/вес/.test(t) && /рост/.test(t))) return null;
    const w = firstNum(t, new RegExp(NUM + '\\s*(?:кг|kg)')) ?? lab(t, 'вес|vazn'), h = firstNum(t, new RegExp(NUM + '\\s*(?:см|sm|cm)')) ?? lab(t, 'рост|bo.y');
    return cand('bmi', { w, h }, 9, 'индекс массы тела');
  });
  D.push((t, raw) => {
    const ds = [...raw.matchAll(/(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\.(\d{1,2})\.(\d{4})/g)].map(m => m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${String(m[5]).padStart(2, '0')}-${String(m[4]).padStart(2, '0')}`);
    if (ds.length >= 2) return cand('dates', { d1: ds[0], d2: ds[1] }, 9, 'разница дат');
    return /сколько дней|разниц[а-яa-z0-9_]* между датами|kun qoldi/.test(t) ? cand('dates', {}, 6, 'даты') : null;
  });

  /* ───── запасной поиск по названию и ключевым словам ───── */
  function search(t, calcs) {
    const words = (t.match(/[a-zа-я]{4,}/g) || []).map(w => w.slice(0, Math.max(4, w.length - 2)));
    if (!words.length) return [];
    return calcs.map(c => {
      const hay = (c.title + ' ' + c.desc + ' ' + (c.keys || '') + ' ' + (root.AppAPI ? root.AppAPI.tr(c.title) : '')).toLowerCase();
      const score = words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
      return { id: c.id, vals: {}, score: Math.min(5, score), why: 'поиск по названию', weak: true };
    }).filter(x => x.score > 0);
  }

  /* режимы «м² → масса», «масса → м²», «масса → штуки» и единицы массы (кг, т, г) */
  const AREA_RE = /(\d+(?:\.\d+)?)\s*(?:м²|м2|m²|m2|кв\.?\s*м(?![а-яa-z])|квадратн[а-я]*\s*метр[а-я]*|kv\.?\s*m(?![a-z]))/;
  const MASS_RE = /(\d+(?:\.\d+)?)\s*(кг|kg|тонн[а-яa-z0-9_]*|т(?![а-яa-z])|грамм[а-я]*|гр(?![а-яa-z])|г(?![а-яa-z]))/;
  function massOf(t) { const m = MASS_RE.exec(t); if (!m) return null; const u = m[2]; return { m: num(m[1]), mu: /^(т|тонн)/.test(u) ? '1000' : /^(г|гр)/.test(u) ? '0.001' : '1', kg: num(m[1]) * (/^(т|тонн)/.test(u) ? 1000 : /^(г|гр)/.test(u) ? 0.001 : 1) }; }
  function applyModes(t, x) {
    if (x.weak || x.score < 5) return;
    const v = x.vals, area = AREA_RE.exec(t), mass = massOf(t);
    const askPcs = /сколько\s*(?:штук|шт\b|листов|единиц|dona)|штук\s*в\s|количество\s*штук|nechta/.test(t);
    const askArea = /сколько\s*(?:квадратн|кв\.?\s*м|м²|м2)|какая\s*площадь|площадь\s*получ|nechta\s*kv/.test(t);
    const isSheet = x.id === 'sheet-hot' || x.id === 'sheet-cold' || (x.id === 'metal-weight' && /^(sheet|sh19903|sh19904|rifl8568)$/.test(v.shape || '')) || (x.id === 'aluminum-gost' && /^(sheet|plate)$/.test(v.prod || 'sheet')) || (x.id === 'stainless-gost' && /^sh[HC]$/.test(v.prod || ''));
    if (isSheet) {
      if (mass && askArea) { v.mode = 'parea'; v.m = mass.m; v.mu = mass.mu; x.score = Math.max(x.score, /^(aluminum|stainless)/.test(x.id) ? 12 : 11); return; }
      if (area && !askPcs) { v.mode = 'area'; v.area = num(area[1]); x.score = Math.max(x.score, /^(aluminum|stainless)/.test(x.id) ? 12 : 11); return; }
      if (mass && askPcs) { v.mode = 'pcs'; v.m = mass.m; v.mu = mass.mu; x.score = Math.max(x.score, 10); return; }
      return;
    }
    const isLinear = (x.id === 'metal-weight' && !/^(sheet|elbow|flange|sh19903|sh19904|rifl8568|cast9583)/.test(v.shape || '') && v.shape) || (x.id === 'aluminum-gost' && !/^(sheet|plate)$/.test(v.prod || 'sheet')) || (x.id === 'stainless-gost' && v.prod && !/^sh[HC]$/.test(v.prod));
    if (isLinear) {
      const tl = /(?:общ[а-я]*\s*длин[а-я]*|всего|итого|погонн[а-я]*\s*метр[а-я]*)\s*[:=-]?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:погонн[а-я]*\s*метр[а-я]*|пог\.?\s*м(?![а-я])|п\.\s*м(?![а-я]))/.exec(t);
      if (tl && !askPcs && !(mass && /сколько\s*метр/.test(t))) { v.mode = 'meters'; v.tl = num(tl[1] || tl[2]); x.score = Math.max(x.score, /^(aluminum|stainless)/.test(x.id) ? 12 : 11); return; }
    }
    if (x.id === 'fastener-gost') { if (mass && (v.mode === 'mass' || askPcs)) { v.mode = 'mass'; v.kg = mass.m; v.mu = mass.mu; } return; }
    if (x.id === 'metal-weight' && askPcs && mass && !/^(sheet|elbow|flange)/.test(v.shape || '')) { v.mode = 'pcs'; v.m = mass.m; v.mu = mass.mu; return; }
    if (x.id === 'metal-weight' && askPcs && mass) { v.mode = 'pcs'; v.m = mass.m; v.mu = mass.mu; }
  }
  R.route = function (text, calcs) {
    const raw = String(text || ''), t = prep(raw), out = [];
    D.forEach(d => { try { const r = d(t, raw); (Array.isArray(r) ? r : r ? [r] : []).forEach(x => { if (x) out.push(x); }); } catch (e) { if (root.AGENT_DEBUG) console.warn('detector error', e.message); } });
    const best = new Map();
    out.concat(search(t, calcs || [])).forEach(x => { const prev = best.get(x.id); if (!prev || x.score > prev.score) best.set(x.id, x); });
    best.forEach(x => { try { applyModes(t, x); } catch (e) { /* режимы не критичны */ } });
    // убрать пустые значения
    return [...best.values()].map(x => ({ ...x, vals: Object.fromEntries(Object.entries(x.vals).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'number' && isNaN(v)))) })).sort((a, b) => b.score - a.score).slice(0, 5);
  };
  R.prep = prep; R._D = D; R.wordsToDigits = wordsToDigits;
  root.AgentRouter = R;
})(typeof window !== 'undefined' ? window : globalThis);
