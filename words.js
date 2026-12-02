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
    return { ru: cap(mn[0] + ru), uz: cap(mn[1] + uz), en: cap(mn[2] + en), digits: (neg ? '−' : '') + digits };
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
