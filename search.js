/* Поиск по смыслу: понимает синонимы («склеить пдф» → объединить PDF), окончания слов, опечатки,
   забытую раскладку и запросы на русском и узбекском. Работает без интернета. window.Search.find(список, запрос, tr). */
(function () {
  /* группы слов с одним смыслом: любое слово группы находит инструменты по остальным */
  const GROUPS = [
    'pdf пдф', 'qr куар кюар штрихкод', 'wifi вайфай', 'объединить склеить соединить слить birlashtirish', 'разделить разрезать разбить ajratish bo‘lish',
    'сжать уменьшить сжатие siqish kichraytirish', 'конвертировать перевести преобразовать переделать aylantirish', 'картинка фото изображение снимок скриншот jpg jpeg png rasm surat',
    'ворд word docx', 'эксель excel xlsx таблица jadval', 'презентация powerpoint pptx слайды', 'подпись подписать расписаться imzo', 'пароль parol', 'защитить запаролить зашифровать himoyalash', 'разблокировать снять расшифровать',
    'зарплата оклад maosh oylik', 'кредит ипотека займ kredit', 'рассрочка nasiya', 'вклад депозит omonat', 'процент foiz', 'налог ндс soliq qqs', 'скидка chegirma', 'наценка маржа прибыль ustama foyda',
    'прописью словами so‘z bilan', 'курс доллар валюта обмен usd valyuta kurs dollar', 'деньги расходы доходы бюджет pul xarajat', 'задача напоминание план дела vazifa reja eslatma',
    'вес масса весит тяжесть ogirlik vazn og‘irlik', 'труба трубы quvur', 'лист листовой tunuka list', 'металл сталь железо прокат metall po‘lat', 'болт винт гайка шайба метиз крепеж bolt gayka',
    'бетон фундамент раствор цемент beton poydevor sement', 'кирпич кладка g‘isht', 'плитка кафель керамика plitka kafel', 'краска покраска красить bo‘yoq', 'обои gulqog‘oz', 'крыша кровля tom',
    'площадь квадратура maydon', 'объем кубатура литры hajm', 'длина расстояние метр uzunlik masofa', 'дробь дроби kasr', 'уравнение корень tenglama ildiz', 'возраст дата дни срок yosh sana kun',
    'компьютер комп пк системник ноутбук kompyuter noutbuk', 'сборка собрать конфигуратор комплектующие yig‘ish', 'клавиатура клавиши клава кнопки klaviatura', 'мышь мышка тачпад sichqoncha',
    'экран монитор дисплей пиксели ekran', 'звук динамик колонки наушники ovoz karnay', 'микрофон mikrofon', 'камера вебка вебкамера kamera', 'батарея аккумулятор akkumulyator quvvat', 'скорость speedtest быстрота tezlik', 'интернет сеть lan локальная tarmoq', 'электричество свет энергия квт elektr', 'бесперебойник ибп ups', 'диск накопитель raid хранилище',
    'визитка контакт vizitka', 'оплата платеж платить click клик payme пейми tolov to‘lov', 'сканировать сканер прочитать считать skaner', 'распознать ocr текст', 'транслит латиница кириллица раскладка lotin kirill', 'расписка доверенность заявление образец ariza tilxat', 'клиент заказчик mijoz', 'смета коммерческое предложение счет накладная smeta hisob',
    'ии ai нейросеть чат claude помощник агент', 'заклепка заклепки parchin', 'рельс рельсы rels', 'анкер дюбель anker',
  ];
  const STOP = new Set('как какой сколько для из в во на по и или мне надо нужно нужен нужна хочу можно сделать что это мой моя мои the a to of va uchun qanday qancha kerak qilish menga bilan'.split(' '));
  const PHRASES = [[/вай[\s-]?фай|wi[\s-]fi/g, 'wifi'], [/ку[\s-]?ар/g, 'qr'], [/штрих[\s-]?код/g, 'штрихкод'], [/спид[\s-]?тест/g, 'speedtest']];

  const oldAz = s => s.replace(/[õğşç]/g, c => ({ 'õ': "o'", 'ğ': "g'", 'ş': 'sh', 'ç': 'ch' }[c]));   // новый узбекский алфавит → старый, на котором написаны правила
  const norm = s => oldAz(String(s == null ? '' : s).toLowerCase()).replace(/ё/g, 'е').replace(/[‘’ʻʼ′`']/g, '');
  const clean = s => PHRASES.reduce((t, [re, to]) => t.replace(re, to), norm(s));
  const words = s => clean(s).match(/[a-zа-яўқғҳ0-9]+|%/g) || [];
  /* грубо отрезаем окончания, чтобы «трубы», «трубу» и «труба» совпадали */
  const RU = /(иями|ями|ами|ией|иях|ого|его|ому|ему|ыми|ими|ешь|ить|ать|ять|еть|ов|ев|ей|ой|ый|ий|ая|яя|ое|ее|ые|ие|ую|юю|ом|ем|ам|ям|ах|ях|ию|ия|а|я|ы|и|у|ю|о|е|ь|й)$/;
  const UZ = /(larning|larni|larga|lardan|lar|ning|dan|ni|ga|da|ish|moq)$/;
  function stem(w) {
    if (w === '%') return 'процент';
    if (w.length < 4) return w;
    const re = /[а-я]/.test(w) ? RU : UZ, cut = w.replace(re, '');
    return cut.length >= 3 ? cut : w;
  }
  const SYN = new Map();
  GROUPS.forEach(g => { const stems = [...new Set(words(g).map(stem))]; stems.forEach(s => SYN.set(s, [...new Set([...(SYN.get(s) || []), ...stems.filter(x => x !== s)])])); });

  /* одна опечатка: замена, пропуск, лишняя буква или перестановка соседних */
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  /* насколько слово запроса подходит слову описания */
  const hit = (q, w) => (q === w ? 1 : q.length >= 3 && w.startsWith(q) ? 0.9 : w.length >= 4 && q.startsWith(w) && q.length - w.length <= 2 ? 0.8 : 0);

  const cache = new WeakMap();
  function docOf(c, tr) {
    const uz = (window.UZ || {})[c.title] || '', sign = tr(c.title) + '|' + tr(c.desc) + '|' + uz;
    let d = cache.get(c);
    if (d && d.sign === sign) return d;
    const part = (text, weight) => words(text).map(w => [stem(w), weight]);
    d = { sign, title: clean(c.title + ' | ' + tr(c.title) + ' | ' + uz), list: [...part(c.title + ' ' + tr(c.title) + ' ' + uz, 6), ...part(c.keys || '', 4), ...part(c.desc + ' ' + tr(c.desc), 2), ...part(c.id.replace(/-/g, ' '), 2)] };
    cache.set(c, d); return d;
  }
  function score(d, q) {
    const variants = [[q.stem, 1], ...(SYN.get(q.stem) || []).map(s => [s, 0.75])];
    let best = 0;
    for (const [w, weight] of d.list) {
      for (const [v, k] of variants) { const h = hit(v, w); if (h && h * k * weight > best) best = h * k * weight; }
      if (!best && q.raw.length >= 5 && q.stem.length >= 4 &&w.length >= 4 && (near(q.stem, w) || (w.length > q.stem.length + 1 && near(q.stem, w.slice(0, q.stem.length + 1))))) best = 0.4 * weight;
    }
    if (!best && q.raw.length >= 3 && d.title.includes(q.raw)) best = 2;
    return best;
  }
  function run(list, query, tr) {
    const raw = words(query); if (!raw.length) return [];
    const useful = raw.filter(w => !STOP.has(w)), tokens = (useful.length ? useful : raw).map(w => ({ raw: w, stem: stem(w) }));
    const phrase = clean(query).trim();
    const found = [];
    list.forEach((c, order) => {
      const d = docOf(c, tr);
      let total = 0, matched = 0;
      for (const t of tokens) { const s = score(d, t); if (s) { total += s; matched++; } }
      if (!matched || matched * 2 < tokens.length) return;
      if (phrase.length >= 3 && d.title.includes(phrase)) total += 10;
      found.push({ c, order, matched, score: total });
    });
    const full = found.filter(f => f.matched === tokens.length);
    return (full.length ? full : found).sort((a, b) => b.matched - a.matched || b.score - a.score || a.order - b.order);
  }
  /* «ghbdtn» ↔ «привет»: запрос набран не в той раскладке */
  const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.", RUK = 'йцукенгшщзхъфывапролджэячсмитьбю';
  const swap = (s, from, to) => [...String(s).toLowerCase()].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
  /* «zarplata» → «зарплата», «маош» → «maosh»: набрано другими буквами */
  const PAIRS = [['shch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'ё'], ['ts', 'ц'], ...[...'abvgdezi'].map((c, i) => [c, 'абвгдези'[i]]), ...[...'yklmnoprstufhxcqjw'].map((c, i) => [c, 'йклмнопрстуфххцкжв'[i]])];
  const translit = s => { s = String(s).toLowerCase(); if (/[а-я]/.test(s)) { const back = new Map(PAIRS.slice().reverse().map(([l, c]) => [c, l])); return [...s].map(c => back.get(c) || c).join(''); } return PAIRS.reduce((t, [l, c]) => t.split(l).join(c), s); };

  function find(list, query, tr, limit) {
    tr = tr || (s => s);
    let res = run(list, query, tr);
    const weak = !res.length || res[0].score < 3;
    if (weak) for (const alt of [/[а-я]/i.test(query) ? swap(query, RUK, EN) : swap(query, EN, RUK), translit(query)]) {
      const other = run(list, alt, tr);
      if (other.length && other[0].score >= 3 && (!res.length || other[0].score > res[0].score * 2)) res = other;
    }
    return res.slice(0, limit || 30).map(f => f.c);
  }
  window.Search = { find, stem, near };
})();
