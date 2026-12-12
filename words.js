/* Числа прописью: русский, узбекский (латиница), английский. Сумма в UZS/USD/RUB/EUR. */
(function () {
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const plural = (n, f) => { n %= 100; if (n > 10 && n < 20) return f[2]; const d = n % 10; return d === 1 ? f[0] : d > 1 && d < 5 ? f[1] : f[2]; };

  /* ── русский ── */
  const R = {
    m: ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'],
    f: ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'],
    teen: ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'],
    tens: ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'],
    hund: ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'],
    sc: [null, ['тысяча', 'тысячи', 'тысяч', 1], ['миллион', 'миллиона', 'миллионов'], ['миллиард', 'миллиарда', 'миллиардов'], ['триллион', 'триллиона', 'триллионов']],
  };
  function ruTriple(n, fem) {
    const h = Math.floor(n / 100), t = Math.floor(n % 100 / 10), o = n % 10, w = [];
    if (h) w.push(R.hund[h]);
    if (t === 1) w.push(R.teen[o]); else { if (t) w.push(R.tens[t]); if (o) w.push((fem ? R.f : R.m)[o]); }
    return w.join(' ');
  }
  function ruInt(big, fem) {
    if (big === 0n) return 'ноль';
    const g = []; let b = big; while (b > 0n) { g.push(Number(b % 1000n)); b /= 1000n; }
    if (g.length > 5) return null;
    const out = [];
    for (let i = g.length - 1; i >= 0; i--) {
      if (!g[i]) continue;
      const sc = R.sc[i];
      out.push(ruTriple(g[i], i === 0 ? fem : !!(sc && sc[3])));
      if (sc) out.push(plural(g[i], sc));
    }
    return out.join(' ');
  }

  /* ── узбекский (латиница) ── */
  const U = {
    o: ['', 'bir', 'ikki', 'uch', "to'rt", 'besh', 'olti', 'yetti', 'sakkiz', "to'qqiz"],
    t: ['', "o'n", 'yigirma', "o'ttiz", 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', "to'qson"],
    sc: ['', 'ming', 'million', 'milliard', 'trillion'],
  };
  function uzTriple(n) {
    const h = Math.floor(n / 100), t = Math.floor(n % 100 / 10), o = n % 10, w = [];
    if (h) w.push(U.o[h] + ' yuz'); if (t) w.push(U.t[t]); if (o) w.push(U.o[o]);
    return w.join(' ');
  }
  function uzInt(big) {
    if (big === 0n) return 'nol';
    const g = []; let b = big; while (b > 0n) { g.push(Number(b % 1000n)); b /= 1000n; }
    if (g.length > 5) return null;
    const out = [];
    for (let i = g.length - 1; i >= 0; i--) if (g[i]) { out.push(uzTriple(g[i])); if (U.sc[i]) out.push(U.sc[i]); }
    return out.join(' ');
  }

  /* новый узбекский алфавит (закон 2026 года): o‘ → õ, g‘ → ğ, sh → ş, ch → ç. Только для слов, которые пишем мы сами. */
  const NEW_AZ = { "o'": 'õ', "g'": 'ğ', sh: 'ş', ch: 'ç' };
  const uzNew = s => s.replace(/o'|g'|sh|ch/gi, m => { const n = NEW_AZ[m.toLowerCase()]; return m[0] === m[0].toLowerCase() ? n : n.toUpperCase(); });

  /* ── английский ── */
  const E = {
    o: ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
    t: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
    sc: ['', 'thousand', 'million', 'billion', 'trillion'],
  };
  function enTriple(n) {
    const h = Math.floor(n / 100), r = n % 100, w = [];
    if (h) w.push(E.o[h] + ' hundred');
    if (r) w.push(r < 20 ? E.o[r] : E.t[Math.floor(r / 10)] + (r % 10 ? '-' + E.o[r % 10] : ''));
    return w.join(' ');
  }
  function enInt(big) {
    if (big === 0n) return 'zero';
    const g = []; let b = big; while (b > 0n) { g.push(Number(b % 1000n)); b /= 1000n; }
    if (g.length > 5) return null;
    const out = [];
    for (let i = g.length - 1; i >= 0; i--) if (g[i]) { out.push(enTriple(g[i])); if (E.sc[i]) out.push(E.sc[i]); }
    return out.join(' ');
  }

  /* ── валюты: [ru major forms, ru minor forms, minor feminine?, uz major, uz minor, en major (one, many), en minor] ── */
  const CUR = {
    uzs: { ru: [['сум', 'сума', 'сумов'], ['тийин', 'тийина', 'тийинов'], false], uz: ["so'm", 'tiyin'], en: [['soum', 'soums'], ['tiyin', 'tiyin']] },
    usd: { ru: [['доллар США', 'доллара США', 'долларов США'], ['цент', 'цента', 'центов'], false], uz: ['AQSH dollari', 'sent'], en: [['US dollar', 'US dollars'], ['cent', 'cents']] },
    rub: { ru: [['рубль', 'рубля', 'рублей'], ['копейка', 'копейки', 'копеек'], true], uz: ['rubl', 'tiyin'], en: [['ruble', 'rubles'], ['kopeck', 'kopecks']] },
    eur: { ru: [['евро', 'евро', 'евро'], ['цент', 'цента', 'центов'], false], uz: ['yevro', 'sent'], en: [['euro', 'euros'], ['cent', 'cents']] },
    kzt: { ru: [['тенге', 'тенге', 'тенге'], ['тиын', 'тиына', 'тиынов'], false], uz: ['tenge', 'tiyin'], en: [['tenge', 'tenge'], ['tiyn', 'tiyn']] },
    cny: { ru: [['юань', 'юаня', 'юаней'], ['фэнь', 'фэня', 'фэней'], false], uz: ['yuan', 'fen'], en: [['yuan', 'yuan'], ['fen', 'fen']] },
  };


  /* ── дата прописью (русский: именительный и родительный; узбекский: порядковые числительные) ── */
  const RU_DAY = ['', 'первое', 'второе', 'третье', 'четвёртое', 'пятое', 'шестое', 'седьмое', 'восьмое', 'девятое', 'десятое', 'одиннадцатое', 'двенадцатое', 'тринадцатое', 'четырнадцатое', 'пятнадцатое', 'шестнадцатое', 'семнадцатое', 'восемнадцатое', 'девятнадцатое', 'двадцатое', 'двадцать первое', 'двадцать второе', 'двадцать третье', 'двадцать четвёртое', 'двадцать пятое', 'двадцать шестое', 'двадцать седьмое', 'двадцать восьмое', 'двадцать девятое', 'тридцатое', 'тридцать первое'];
  const RU_MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const UZ_MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  /* порядковое (родительный падеж) вместо последнего слова количественного числительного */
  const RU_GEN = { 'один': 'первого', 'два': 'второго', 'три': 'третьего', 'четыре': 'четвёртого', 'пять': 'пятого', 'шесть': 'шестого', 'семь': 'седьмого', 'восемь': 'восьмого', 'девять': 'девятого', 'десять': 'десятого', 'одиннадцать': 'одиннадцатого', 'двенадцать': 'двенадцатого', 'тринадцать': 'тринадцатого', 'четырнадцать': 'четырнадцатого', 'пятнадцать': 'пятнадцатого', 'шестнадцать': 'шестнадцатого', 'семнадцать': 'семнадцатого', 'восемнадцать': 'восемнадцатого', 'девятнадцать': 'девятнадцатого', 'двадцать': 'двадцатого', 'тридцать': 'тридцатого', 'сорок': 'сорокового', 'пятьдесят': 'пятидесятого', 'шестьдесят': 'шестидесятого', 'семьдесят': 'семидесятого', 'восемьдесят': 'восьмидесятого', 'девяносто': 'девяностого', 'сто': 'сотого', 'двести': 'двухсотого', 'триста': 'трёхсотого', 'четыреста': 'четырёхсотого', 'пятьсот': 'пятисотого', 'шестьсот': 'шестисотого', 'семьсот': 'семисотого', 'восемьсот': 'восьмисотого', 'девятьсот': 'девятисотого' };
  const RU_THOUS = { 1: 'тысячного', 2: 'двухтысячного', 3: 'трёхтысячного', 4: 'четырёхтысячного', 5: 'пятитысячного', 6: 'шеститысячного', 7: 'семитысячного', 8: 'восьмитысячного', 9: 'девятитысячного' };
  function ruYearGen(y) {
    if (y % 1000 === 0) return RU_THOUS[y / 1000];
    const ws = ruInt(BigInt(y), false).replace(/^одна тысяча/, 'тысяча').split(' '), last = ws.pop();
    return [...ws, RU_GEN[last]].join(' ');
  }
  /* узбекский порядковый суффикс: после гласной -nchi, после согласной -inchi (olti → oltinchi, besh → beshinchi) */
  const uzOrd = ws => { const a = ws.split(' '), l = a.pop(); return [...a, l + (/[aeiouAEIOU]$/.test(l) ? 'nchi' : 'inchi')].join(' '); };
  window.dateToWords = function (iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return { error: 'Выберите дату' };
    const y = +m[1], mo = +m[2], d = +m[3], t = new Date(Date.UTC(y, mo - 1, d));
    if (y < 1000 || y > 9999 || t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return { error: 'Такой даты нет (поддерживаются годы 1000–9999)' };
    const dayNom = RU_DAY[d], dayGen = dayNom.replace(/ое$/, 'ого').replace(/ье$/, 'ьего'), yearGen = ruYearGen(y);
    const dd = String(d).padStart(2, '0'), mm = String(mo).padStart(2, '0');
    return {
      ruNom: cap(`${dayNom} ${RU_MON[mo - 1]} ${yearGen} года`),
      ruGen: `${dayGen} ${RU_MON[mo - 1]} ${yearGen} года`,
      uz: uzNew(cap(`${uzOrd(uzInt(BigInt(y)))} yil ${uzOrd(uzInt(BigInt(d)))} ${UZ_MON[mo - 1]}`)),
      uzOld: cap(`${uzOrd(uzInt(BigInt(y)))} yil ${uzOrd(uzInt(BigInt(d)))} ${UZ_MON[mo - 1]}`),
      digits: `${dd}.${mm}.${y}`,
      digitsUz: `${y}-yil ${d}-${UZ_MON[mo - 1]}`,
    };
  };

  window.numToWords = function (input, cur) {
    let s = String(input).trim().replace(/\s/g, '').replace(',', '.');
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    if (!/^\d+(\.\d+)?$/.test(s)) return { error: 'Введите число, например 1250000.50' };
    const [ip, fp = ''] = s.split('.');
    let cents = BigInt(ip + (fp + '00').slice(0, 2));
    if (fp[2] >= '5') cents += 1n;
    const big = cents / 100n, minor = Number(cents % 100n);
    const wr = ruInt(big, false), wu = uzInt(big), we = enInt(big);
    if (wr === null) return { error: 'Слишком большое число (максимум — квадриллион)' };
    const digits = new Intl.NumberFormat('ru-RU').format(big) + (minor ? ',' + String(minor).padStart(2, '0') : '');
    const mn = neg ? ['минус ', 'minus ', 'minus '] : ['', '', ''];
    const mm = String(minor).padStart(2, '0');
    let ru, uz, en;
    const c = CUR[cur];
    if (c) {
      const last = Number(big % 100n);
      ru = `${wr} ${plural(last, c.ru[0])} ${mm} ${plural(minor, c.ru[1])}`;
      uz = `${wu} ${c.uz[0]} ${mm} ${c.uz[1]}`;
      en = `${we} ${big === 1n ? c.en[0][0] : c.en[0][1]} ${mm} ${minor === 1 ? c.en[1][0] : c.en[1][1]}`;
    } else {
      const fr = minor ? ` целых ${ruInt(BigInt(minor), true)} сотых` : '';
      ru = wr + fr;
      uz = wu + (minor ? ` butun yuzdan ${uzInt(BigInt(minor))}` : '');
      en = we + (minor ? ` point ${mm.split('').map(d => d === '0' ? 'zero' : E.o[+d]).join(' ')}` : '');
    }
    return { ru: cap(mn[0] + ru), uz: uzNew(cap(mn[1] + uz)), uzOld: cap(mn[1] + uz), en: cap(mn[2] + en), digits: (neg ? '−' : '') + digits };
  };

  /* ── курсы валют ЦБ Узбекистана (кэш для офлайна) ── */
  const FALLBACK = { USD: 12500, EUR: 14500, RUB: 155, KZT: 24, CNY: 1750, GBP: 16500, TRY: 300 };
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('rates')); } catch { /* ignore */ }
  window.RATES = saved && saved.r ? saved : { r: FALLBACK, date: null, ts: 0 };
  window.refreshRates = async function () {
    if (!navigator.onLine || Date.now() - (window.RATES.ts || 0) < 3 * 3600e3) return;
    try {
      const res = await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/', { cache: 'no-store' });
      const j = await res.json(), r = {}; let date = '';
      j.forEach(x => { r[x.Ccy] = parseFloat(x.Rate) / (parseFloat(x.Nominal) || 1); date = x.Date || date; });
      if (r.USD) {
        window.RATES = { r: { ...FALLBACK, ...r }, date, ts: Date.now() };
        try { localStorage.setItem('rates', JSON.stringify(window.RATES)); } catch { /* ignore */ }
      }
    } catch { /* офлайн или CORS — остаёмся на сохранённых курсах */ }
  };
})();
