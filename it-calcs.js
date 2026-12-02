/* Калькуляторы раздела «Компьютеры»: электричество, ИБП, скачивание, видеонаблюдение, диски и RAID, монитор, локальная сеть, IP-подсети. */
(function () {
  const N = (id, label, def, o = {}) => ({ id, label, type: 'number', def, ...o });
  const S = (id, label, options, def, o = {}) => ({ id, label, type: 'select', options, def, ...o });
  const T = (id, label, def, o = {}) => ({ id, label, type: 'text', def, ...o });
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const nf = (x, d = 2) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: d }).format(x);
  const add = (id, title, desc, fields, compute, keys) => window.CALCS.push({ id, cat: 'it', title, desc, fields, compute, keys });
  const bad = (...a) => a.some(x => !(x > 0));
  const POS = { error: 'Значения должны быть больше нуля' };

  /* ───── электричество ПК ───── */
  add('pc-power-cost', 'Электричество ПК: расход и стоимость', 'Сколько кВт·ч и сумов тратит компьютер за день, месяц и год', [
    N('w', 'Потребление системного блока, Вт', 300),
    N('mon', 'Мониторы и прочее, Вт', 30, { emptyAs: 0 }),
    N('h', 'Часов работы в день', 8),
    N('days', 'Дней в месяц', 30, { emptyAs: 30 }),
    N('qty', 'Количество компьютеров', 1, { emptyAs: 1 }),
    N('price', 'Тариф, сум за 1 кВт·ч (проверьте свой)', 1000),
  ], v => {
    if (bad(v.w, v.h, v.days, v.qty) || v.price < 0 || v.mon < 0) return POS;
    if (v.h > 24 || v.days > 31) return { error: 'В сутках 24 часа, в месяце не больше 31 дня' };
    const day = (v.w + v.mon) * v.h * v.qty / 1000, month = day * v.days, year = month * 12;
    return [
      { l: 'Стоимость в месяц', v: month * v.price, u: 'сум', d: 0, main: 1 },
      { l: 'Стоимость в год', v: year * v.price, u: 'сум', d: 0 },
      { l: 'Стоимость в день', v: day * v.price, u: 'сум', d: 0 },
      { l: 'Расход в день', v: day, u: 'кВт·ч', d: 2 },
      { l: 'Расход в месяц', v: month, u: 'кВт·ч', d: 1 },
      { l: 'Расход в год', v: year, u: 'кВт·ч', d: 0 },
    ];
  }, 'электричество свет расход энергии квт тариф компьютер elektr tok sarfi');

  /* ───── ИБП ───── */
  const UPS = { u650: [650, 12, 7, 1], u1000: [1000, 12, 7, 2], u1500: [1500, 12, 9, 2], u2000: [2000, 12, 9, 4], u3000: [3000, 12, 9, 6] };
  add('ups-time', 'ИБП: подбор и время работы', 'Какой мощности нужен ИБП и сколько минут компьютер проработает без света', vals => {
    const f = [
      N('w', 'Нагрузка (всё, что подключено к ИБП), Вт', 300),
      S('model', 'ИБП', [['u650', '650 ВА (1 аккумулятор 12 В 7 А·ч)'], ['u1000', '1000 ВА (2 аккумулятора 12 В 7 А·ч)'], ['u1500', '1500 ВА (2 аккумулятора 12 В 9 А·ч)'], ['u2000', '2000 ВА (4 аккумулятора 12 В 9 А·ч)'], ['u3000', '3000 ВА (6 аккумуляторов 12 В 9 А·ч)'], ['own', 'Свои параметры']], 'u650', { re: 1 }),
    ];
    if (vals.model === 'own') f.push(N('va', 'Мощность ИБП, ВА', 1000), N('ah', 'Ёмкость одного аккумулятора, А·ч', 9), N('n', 'Количество аккумуляторов 12 В', 2));
    f.push(S('pf', 'Коэффициент мощности ИБП', [['0.6', '0,6 — обычный (line-interactive)'], ['0.8', '0,8'], ['0.9', '0,9 — онлайн ИБП']], '0.6'),
      N('health', 'Состояние аккумуляторов, % (новые — 100)', 100, { emptyAs: 100 }));
    return f;
  }, v => {
    const own = v.model === 'own', p = UPS[v.model] || UPS.u650;
    const va = own ? v.va : p[0], ah = own ? v.ah : p[2], n = own ? v.n : p[3], pf = +v.pf;
    if (bad(v.w, va, ah, n, v.health)) return POS;
    const need = v.w / pf * 1.2, std = [650, 850, 1000, 1200, 1500, 2000, 3000, 5000, 6000, 10000].find(x => x >= need);
    const out = [];
    if (v.w > va * pf) out.push({ l: 'Время работы', v: 'ИБП перегружен: нагрузка больше его мощности', main: 1 });
    else {
      /* формула Пейкерта: свинцовый аккумулятор при большом токе отдаёт меньше паспортной ёмкости (паспорт — при разряде за 20 часов) */
      const I = v.w / (n * 12 * 0.85), cap = ah * Math.min(v.health, 100) / 100;
      const hours = 20 * Math.pow(cap / (I * 20), 1.2);
      out.push({ l: 'Примерное время работы', v: Math.min(hours, cap / I) * 60, u: 'мин', d: 0, main: 1 });
    }
    out.push({ l: 'Нужный ИБП (с запасом 20%)', v: std ? `${tr('от')} ${std} ${tr('ВА')}` : tr('больше 10 000 ВА — нужен специальный расчёт') },
      { l: 'Выбранный ИБП выдаёт', v: va * pf, u: 'Вт', d: 0 },
      { l: 'Загрузка ИБП', v: v.w / (va * pf) * 100, u: '%', d: 0 });
    return out;
  }, 'ибп бесперебойник ups аккумулятор автономная работа ва свет отключили');

  /* ───── время скачивания ───── */
  const duration = sec => {
    if (sec < 1) return tr('меньше секунды');
    let s = Math.round(sec); const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
    return [d ? `${d} ${tr('дн')}` : '', h ? `${h} ${tr('ч')}` : '', m ? `${m} ${tr('мин')}` : '', s && !d ? `${s} ${tr('с')}` : ''].filter(Boolean).join(' ');
  };
  add('download-time', 'Время скачивания файла', 'Размер файла и скорость интернета → сколько ждать; перевод Мбит/с в МБ/с', [
    N('size', 'Размер файла', 50),
    S('su', 'Единица размера', [['2', 'МБ'], ['3', 'ГБ'], ['4', 'ТБ']], '3'),
    N('speed', 'Скорость', 100),
    S('vu', 'Единица скорости', [['mbit', 'Мбит/с (как в тарифе)'], ['gbit', 'Гбит/с'], ['mbyte', 'МБ/с (как в программе загрузки)']], 'mbit'),
    N('eff', 'Реальная скорость от тарифа, %', 90, { emptyAs: 90 }),
  ], v => {
    if (bad(v.size, v.speed, v.eff)) return POS;
    const bytes = v.size * Math.pow(1024, +v.su);
    const rated = v.vu === 'mbit' ? v.speed * 1e6 / 8 : v.vu === 'gbit' ? v.speed * 1e9 / 8 : v.speed * 1048576;
    const real = rated * v.eff / 100;
    return [
      { l: 'Время скачивания', v: duration(bytes / real), main: 1 },
      { l: 'Реальная скорость', v: real / 1048576, u: 'МБ/с', d: 2 },
      { l: 'Тариф в МБ/с', v: rated / 1048576, u: 'МБ/с', d: 2 },
      { l: 'Тариф в Мбит/с', v: rated * 8 / 1e6, u: 'Мбит/с', d: 2 },
      { l: 'Можно скачать за час', v: real * 3600 / 1073741824, u: 'ГБ', d: 1 },
    ];
  }, 'скачать загрузка интернет скорость мбит мегабайт yuklab olish tezlik');

  /* ───── видеонаблюдение ───── */
  const BR = { '2': 4096, '4': 6144, '5': 8192, '8': 12288 };
  add('cctv-storage', 'Видеонаблюдение: объём архива', 'Число камер, качество и дни хранения → какой нужен жёсткий диск', [
    N('cams', 'Количество камер', 4),
    S('res', 'Разрешение камер', [['2', '2 Мп (Full HD)'], ['4', '4 Мп'], ['5', '5 Мп'], ['8', '8 Мп (4K)']], '2'),
    S('codec', 'Кодек', [['0.5', 'H.265'], ['1', 'H.264'], ['0.35', 'H.265+ (умный кодек)']], '0.5'),
    N('br', 'Свой битрейт одной камеры, Кбит/с (необязательно)', '', { opt: 1 }),
    N('h', 'Часов записи в сутки', 24, { emptyAs: 24 }),
    N('days', 'Хранить архив, дней', 14),
  ], v => {
    if (bad(v.cams, v.h, v.days) || v.br < 0) return POS;
    if (v.h > 24) return { error: 'В сутках 24 часа' };
    const br = v.br > 0 ? v.br : BR[v.res] * +v.codec;
    const perDay = v.cams * br * 1000 / 8 * 3600 * v.h, total = perDay * v.days, need = total * 1.1 / 1e12;
    const std = [1, 2, 4, 6, 8, 10, 12, 16, 18, 20, 22, 24].find(x => x >= need);
    return [
      { l: 'Объём архива', v: total / 1e12, u: 'ТБ', d: 2, main: 1 },
      { l: 'Диск (с запасом 10%)', v: std ? `${std} ${tr('ТБ')}` : `${Math.ceil(need / 20)} × 20 ${tr('ТБ')}` },
      { l: 'Записывается в сутки', v: perDay / 1e9, u: 'ГБ', d: 1 },
      { l: 'Битрейт одной камеры', v: br, u: 'Кбит/с', d: 0 },
      { l: 'Поток всех камер в сети', v: v.cams * br / 1000, u: 'Мбит/с', d: 1 },
    ];
  }, 'камера видеонаблюдение регистратор архив диск nvr dvr kamera');

  /* ───── диски и RAID ───── */
  add('raid', 'Диски и RAID: полезный объём', 'Почему «1 ТБ» показывается как 931 ГБ и сколько места остаётся в RAID', [
    S('lvl', 'Схема', [['none', 'Один диск или диски по отдельности'], ['0', 'RAID 0 — скорость, без защиты'], ['1', 'RAID 1 — зеркало'], ['5', 'RAID 5 — один диск на чётность'], ['6', 'RAID 6 — два диска на чётность'], ['10', 'RAID 10 — зеркало и чередование']], 'none'),
    N('n', 'Количество дисков', 1, { emptyAs: 1 }),
    N('size', 'Объём одного диска, ТБ (как на коробке)', 1),
  ], v => {
    const n = v.n, s = v.size, lvl = v.lvl;
    if (bad(n, s) || n !== Math.floor(n)) return POS;
    const min = { none: 1, 0: 2, 1: 2, 5: 3, 6: 4, 10: 4 }[lvl];
    if (n < min) return { error: 'Для этой схемы нужно больше дисков (RAID 0 и 1 — от 2, RAID 5 — от 3, RAID 6 и 10 — от 4)' };
    if (lvl === '10' && n % 2) return { error: 'Для RAID 10 нужно чётное количество дисков' };
    const data = { none: n, 0: n, 1: 1, 5: n - 1, 6: n - 2, 10: n / 2 }[lvl], use = data * s;
    const safe = { none: 'нет', 0: 'нет: отказ любого диска теряет всё', 1: `${n - 1}`, 5: '1', 6: '2', 10: '1 гарантированно (больше — если в разных парах)' }[lvl];
    return [
      { l: 'Покажет Windows', v: use * 1e12 / 1099511627776, u: 'ТБ', d: 2, main: 1 },
      { l: 'Покажет Windows, в ГБ', v: use * 1e12 / 1073741824, u: 'ГБ', d: 0 },
      { l: 'Полезный объём по коробке', v: use, u: 'ТБ', d: 2 },
      { l: 'Уходит на защиту', v: (n - data) * s, u: 'ТБ', d: 2 },
      { l: 'Можно потерять дисков', v: safe },
      { l: 'Важно', v: 'RAID не заменяет резервную копию' },
    ];
  }, 'raid рейд диск hdd ssd объём терабайт 931 гб');

  /* ───── монитор ───── */
  add('monitor-ppi', 'Монитор: плотность пикселей и расстояние', 'PPI по диагонали и разрешению, размеры экрана, удобное расстояние', vals => {
    const f = [N('diag', 'Диагональ, дюймы', 27), S('res', 'Разрешение', [['1366x768', '1366×768 (HD)'], ['1920x1080', '1920×1080 (Full HD)'], ['2560x1080', '2560×1080 (UW Full HD)'], ['2560x1440', '2560×1440 (QHD)'], ['3440x1440', '3440×1440 (UWQHD)'], ['3840x2160', '3840×2160 (4K)'], ['own', 'Своё']], '2560x1440', { re: 1 })];
    if (vals.res === 'own') f.push(N('w', 'Пикселей по ширине', 1920), N('h', 'Пикселей по высоте', 1200));
    return f;
  }, v => {
    const [w, h] = v.res === 'own' ? [v.w, v.h] : v.res.split('x').map(Number);
    if (bad(v.diag, w, h)) return POS;
    const dp = Math.hypot(w, h), ppi = dp / v.diag, wc = v.diag * 2.54 * w / dp, hc = v.diag * 2.54 * h / dp, pitch = 25.4 / ppi;
    const scale = ppi < 110 ? '100%' : ppi < 140 ? '125%' : ppi < 175 ? '150%' : '175–200%';
    return [
      { l: 'Плотность пикселей', v: ppi, u: 'PPI', d: 1, main: 1 },
      { l: 'Ширина экрана', v: wc, u: 'см', d: 1 },
      { l: 'Высота экрана', v: hc, u: 'см', d: 1 },
      { l: 'Размер пикселя', v: pitch, u: 'мм', d: 3 },
      { l: 'Пиксели неразличимы с расстояния', v: pitch * 3438 / 10, u: 'см', d: 0 },
      { l: 'Удобное расстояние', v: `${nf(v.diag * 2.54, 0)}–${nf(v.diag * 2.54 * 1.4, 0)} ${tr('см')}` },
      { l: 'Масштаб в Windows (ориентир)', v: scale },
    ];
  }, 'монитор экран ppi dpi диагональ разрешение расстояние ekran');

  /* ───── локальная сеть ───── */
  add('lan-cable', 'Локальная сеть: кабель и материалы', 'Метры кабеля, коннекторы, розетки, порты коммутатора и стоимость для офиса', [
    N('pts', 'Количество рабочих мест', 10),
    N('lines', 'Линий на одно место', 1, { emptyAs: 1 }),
    N('extra', 'Ещё точки: камеры, Wi-Fi, принтеры', 0, { emptyAs: 0 }),
    N('len', 'Средняя длина одной линии, м', 20),
    N('res', 'Запас кабеля, %', 15, { emptyAs: 15 }),
    N('pm', 'Цена кабеля, сум за метр (необязательно)', 4000, { opt: 1 }),
    N('pc', 'Цена коннектора RJ-45, сум (необязательно)', 1000, { opt: 1 }),
    N('ps', 'Цена розетки, сум (необязательно)', 25000, { opt: 1 }),
    N('psw', 'Цена коммутатора, сум (необязательно)', 500000, { opt: 1 }),
  ], v => {
    if (bad(v.pts, v.lines, v.len) || v.extra < 0 || v.res < 0) return POS;
    const lines = Math.ceil(v.pts * v.lines + v.extra), meters = Math.ceil(lines * v.len * (1 + v.res / 100));
    const conn = Math.ceil(lines * 4 * 1.2), sockets = Math.ceil(lines), need = lines + 2;
    const port = [5, 8, 16, 24, 48].find(x => x >= need), sw = port ? 1 : Math.ceil(lines / 46);
    const out = [
      { l: 'Нужно кабеля UTP', v: meters, u: 'м', d: 0, main: 1 },
      { l: 'Бухт по 305 м', v: Math.ceil(meters / 305), u: 'шт', d: 0 },
      { l: 'Кабельных линий', v: lines, u: 'шт', d: 0 },
      { l: 'Коннекторы RJ-45 (с запасом 20%)', v: conn, u: 'шт', d: 0 },
      { l: 'Розетки RJ-45', v: sockets, u: 'шт', d: 0 },
      { l: 'Коммутатор', v: port ? `1 × ${port} ${tr('портов')}` : `${sw} × 48 ${tr('портов')}` },
    ];
    const cost = meters * v.pm + conn * v.pc + sockets * v.ps + sw * v.psw;
    if (cost > 0) out.push({ l: 'Стоимость материалов', v: cost, u: 'сум', d: 0 });
    if (v.len > 90) out.push({ l: 'Внимание', v: 'Линия длиннее 90 м: нужен промежуточный коммутатор или оптика' });
    return out;
  }, 'сеть кабель витая пара utp rj45 коммутатор свитч офис tarmoq kabel');

  /* ───── IP-подсети ───── */
  const ip2n = s => { const m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(s); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] << 24 >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]); };
  const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  add('ip-subnet', 'IP-подсети: маска и диапазон', 'Адрес сети, маска, диапазон адресов и число устройств', [
    T('ip', 'IP-адрес', '192.168.1.10'),
    N('p', 'Префикс маски (после «/»)', 24, { emptyAs: 24 }),
  ], v => {
    let s = String(v.ip).trim(), p = v.p; const sl = /^(.*)\/(\d{1,2})$/.exec(s); if (sl) { s = sl[1]; p = +sl[2]; }
    const ip = ip2n(s.replace(/,/g, '.'));
    if (ip === null) return { error: 'Введите IP-адрес вида 192.168.1.10' };
    if (!(p >= 0 && p <= 32) || p !== Math.floor(p)) return { error: 'Префикс должен быть целым числом от 0 до 32' };
    const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0, net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0, size = Math.pow(2, 32 - p);
    const hosts = p >= 31 ? size : size - 2, a = ip >>> 24, b = (ip >>> 16) & 255;
    const kind = a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ? 'Частный (локальный)' : a === 127 ? 'Петля (этот же компьютер)' : a === 169 && b === 254 ? 'Автоадрес: нет связи с DHCP' : a >= 224 ? 'Служебный (multicast и резерв)' : 'Публичный (интернет)';
    return [
      { l: 'Диапазон для устройств', v: p >= 31 ? `${n2ip(net)} – ${n2ip(bc)}` : `${n2ip(net + 1)} – ${n2ip(bc - 1)}`, main: 1 },
      { l: 'Адресов для устройств', v: hosts, d: 0 },
      { l: 'Маска подсети', v: n2ip(mask) },
      { l: 'Адрес сети', v: `${n2ip(net)}/${p}` },
      { l: 'Широковещательный адрес', v: n2ip(bc) },
      { l: 'Обратная маска (wildcard)', v: n2ip(~mask >>> 0) },
      { l: 'Тип адреса', v: kind },
    ];
  }, 'ip адрес подсеть маска cidr сеть dhcp роутер');

  Object.assign(window.UZ || (window.UZ = {}), {
    'Значения должны быть больше нуля': 'Qiymatlar noldan katta bo‘lishi kerak',
    'Электричество ПК: расход и стоимость': 'PK elektr sarfi va narxi', 'Сколько кВт·ч и сумов тратит компьютер за день, месяц и год': 'Kompyuter kunda, oyda va yilda qancha kVt·soat va so‘m sarflaydi',
    'Потребление системного блока, Вт': 'Tizim bloki iste’moli, Vt', 'Мониторы и прочее, Вт': 'Monitorlar va boshqalar, Vt', 'Часов работы в день': 'Kuniga ish soati', 'Дней в месяц': 'Oyda kun', 'Количество компьютеров': 'Kompyuterlar soni', 'Тариф, сум за 1 кВт·ч (проверьте свой)': 'Tarif, 1 kVt·soat uchun so‘m (o‘zingiznikini tekshiring)',
    'В сутках 24 часа, в месяце не больше 31 дня': 'Sutkada 24 soat, oyda 31 kundan ko‘p emas', 'В сутках 24 часа': 'Sutkada 24 soat',
    'Стоимость в месяц': 'Oylik narx', 'Стоимость в год': 'Yillik narx', 'Стоимость в день': 'Kunlik narx', 'Расход в день': 'Kunlik sarf', 'Расход в месяц': 'Oylik sarf', 'Расход в год': 'Yillik sarf', 'кВт·ч': 'kVt·soat',
    'ИБП: подбор и время работы': 'UPS: tanlash va ishlash vaqti', 'Какой мощности нужен ИБП и сколько минут компьютер проработает без света': 'Qanday quvvatli UPS kerak va kompyuter chiroqsiz necha daqiqa ishlaydi',
    'Нагрузка (всё, что подключено к ИБП), Вт': 'Yuklama (UPS ga ulangan hamma narsa), Vt', 'ИБП': 'UPS', 'Свои параметры': 'O‘z parametrlarim',
    '650 ВА (1 аккумулятор 12 В 7 А·ч)': '650 VA (1 ta 12 V 7 A·soat akkumulyator)', '1000 ВА (2 аккумулятора 12 В 7 А·ч)': '1000 VA (2 ta 12 V 7 A·soat akkumulyator)', '1500 ВА (2 аккумулятора 12 В 9 А·ч)': '1500 VA (2 ta 12 V 9 A·soat akkumulyator)', '2000 ВА (4 аккумулятора 12 В 9 А·ч)': '2000 VA (4 ta 12 V 9 A·soat akkumulyator)', '3000 ВА (6 аккумуляторов 12 В 9 А·ч)': '3000 VA (6 ta 12 V 9 A·soat akkumulyator)',
    'Мощность ИБП, ВА': 'UPS quvvati, VA', 'Ёмкость одного аккумулятора, А·ч': 'Bitta akkumulyator sig‘imi, A·soat', 'Количество аккумуляторов 12 В': '12 V akkumulyatorlar soni', 'Коэффициент мощности ИБП': 'UPS quvvat koeffitsiyenti', '0,6 — обычный (line-interactive)': '0,6 — oddiy (line-interactive)', '0,9 — онлайн ИБП': '0,9 — onlayn UPS', 'Состояние аккумуляторов, % (новые — 100)': 'Akkumulyator holati, % (yangisi — 100)',
    'Время работы': 'Ishlash vaqti', 'ИБП перегружен: нагрузка больше его мощности': 'UPS ortiqcha yuklangan: yuklama quvvatidan katta', 'Примерное время работы': 'Taxminiy ishlash vaqti', 'Нужный ИБП (с запасом 20%)': 'Kerakli UPS (20% zaxira bilan)', 'ВА': 'VA', 'больше 10 000 ВА — нужен специальный расчёт': '10 000 VA dan katta — maxsus hisob kerak', 'Выбранный ИБП выдаёт': 'Tanlangan UPS beradi', 'Загрузка ИБП': 'UPS yuklanishi', 'мин': 'daq', 'Вт': 'Vt',
    'Время скачивания файла': 'Faylni yuklab olish vaqti', 'Размер файла и скорость интернета → сколько ждать; перевод Мбит/с в МБ/с': 'Fayl hajmi va internet tezligi → qancha kutish; Mbit/s ni MB/s ga o‘tkazish',
    'Размер файла': 'Fayl hajmi', 'Единица размера': 'Hajm birligi', 'МБ': 'MB', 'ГБ': 'GB', 'ТБ': 'TB', 'Скорость': 'Tezlik', 'Единица скорости': 'Tezlik birligi', 'Мбит/с (как в тарифе)': 'Mbit/s (tarifdagidek)', 'Гбит/с': 'Gbit/s', 'МБ/с (как в программе загрузки)': 'MB/s (yuklash dasturidagidek)', 'Реальная скорость от тарифа, %': 'Tarifdan real tezlik, %',
    'Время скачивания': 'Yuklab olish vaqti', 'Реальная скорость': 'Real tezlik', 'Тариф в МБ/с': 'Tarif MB/s da', 'Тариф в Мбит/с': 'Tarif Mbit/s da', 'Можно скачать за час': 'Bir soatda yuklash mumkin', 'МБ/с': 'MB/s', 'Мбит/с': 'Mbit/s', 'Кбит/с': 'Kbit/s', 'меньше секунды': 'bir soniyadan kam', 'дн': 'kun', 'ч': 'soat', 'с': 's',
    'Видеонаблюдение: объём архива': 'Videokuzatuv: arxiv hajmi', 'Число камер, качество и дни хранения → какой нужен жёсткий диск': 'Kameralar soni, sifat va saqlash kunlari → qanday disk kerak',
    'Количество камер': 'Kameralar soni', 'Разрешение камер': 'Kamera ruxsati', '2 Мп (Full HD)': '2 Mp (Full HD)', '4 Мп': '4 Mp', '5 Мп': '5 Mp', '8 Мп (4K)': '8 Mp (4K)', 'Кодек': 'Kodek', 'H.265+ (умный кодек)': 'H.265+ (aqlli kodek)', 'Свой битрейт одной камеры, Кбит/с (необязательно)': 'Bitta kamera bitreyti, Kbit/s (ixtiyoriy)', 'Часов записи в сутки': 'Sutkada yozuv soati', 'Хранить архив, дней': 'Arxivni saqlash, kun',
    'Объём архива': 'Arxiv hajmi', 'Диск (с запасом 10%)': 'Disk (10% zaxira bilan)', 'Записывается в сутки': 'Sutkada yoziladi', 'Битрейт одной камеры': 'Bitta kamera bitreyti', 'Поток всех камер в сети': 'Barcha kameralar oqimi',
    'Диски и RAID: полезный объём': 'Disklar va RAID: foydali hajm', 'Почему «1 ТБ» показывается как 931 ГБ и сколько места остаётся в RAID': 'Nega «1 TB» 931 GB ko‘rinadi va RAID da qancha joy qoladi',
    'Схема': 'Sxema', 'Один диск или диски по отдельности': 'Bitta yoki alohida disklar', 'RAID 0 — скорость, без защиты': 'RAID 0 — tezlik, himoyasiz', 'RAID 1 — зеркало': 'RAID 1 — ko‘zgu', 'RAID 5 — один диск на чётность': 'RAID 5 — bitta disk juftlikka', 'RAID 6 — два диска на чётность': 'RAID 6 — ikkita disk juftlikka', 'RAID 10 — зеркало и чередование': 'RAID 10 — ko‘zgu va navbatlash', 'Количество дисков': 'Disklar soni', 'Объём одного диска, ТБ (как на коробке)': 'Bitta disk hajmi, TB (qutidagidek)',
    'Для этой схемы нужно больше дисков (RAID 0 и 1 — от 2, RAID 5 — от 3, RAID 6 и 10 — от 4)': 'Bu sxema uchun ko‘proq disk kerak (RAID 0 va 1 — 2 tadan, RAID 5 — 3 tadan, RAID 6 va 10 — 4 tadan)', 'Для RAID 10 нужно чётное количество дисков': 'RAID 10 uchun disklar soni juft bo‘lishi kerak',
    'Покажет Windows': 'Windows ko‘rsatadi', 'Покажет Windows, в ГБ': 'Windows ko‘rsatadi, GB', 'Полезный объём по коробке': 'Qutidagi hisobda foydali hajm', 'Уходит на защиту': 'Himoyaga ketadi', 'Можно потерять дисков': 'Yo‘qotish mumkin bo‘lgan disklar', 'нет': 'yo‘q', 'нет: отказ любого диска теряет всё': 'yo‘q: istalgan disk ishdan chiqsa hammasi yo‘qoladi', '1 гарантированно (больше — если в разных парах)': '1 ta kafolatli (ko‘proq — turli juftliklarda bo‘lsa)', 'Важно': 'Muhim', 'RAID не заменяет резервную копию': 'RAID zaxira nusxa o‘rnini bosmaydi',
    'Монитор: плотность пикселей и расстояние': 'Monitor: piksel zichligi va masofa', 'PPI по диагонали и разрешению, размеры экрана, удобное расстояние': 'Diagonal va ruxsat bo‘yicha PPI, ekran o‘lchami, qulay masofa',
    'Диагональ, дюймы': 'Diagonal, dyuym', 'Своё': 'O‘zimniki', 'Пикселей по ширине': 'Eni bo‘yicha piksel', 'Пикселей по высоте': 'Bo‘yi bo‘yicha piksel', 'Плотность пикселей': 'Piksel zichligi', 'Ширина экрана': 'Ekran eni', 'Высота экрана': 'Ekran bo‘yi', 'Размер пикселя': 'Piksel o‘lchami', 'Пиксели неразличимы с расстояния': 'Piksellar ko‘rinmaydigan masofa', 'Удобное расстояние': 'Qulay masofa', 'Масштаб в Windows (ориентир)': 'Windows masshtabi (taxminiy)', 'см': 'sm', 'мм': 'mm',
    'Локальная сеть: кабель и материалы': 'Lokal tarmoq: kabel va materiallar', 'Метры кабеля, коннекторы, розетки, порты коммутатора и стоимость для офиса': 'Ofis uchun kabel metri, konnektor, rozetka, kommutator portlari va narx',
    'Количество рабочих мест': 'Ish o‘rinlari soni', 'Линий на одно место': 'Bir o‘ringa liniya', 'Ещё точки: камеры, Wi-Fi, принтеры': 'Qo‘shimcha nuqtalar: kamera, Wi-Fi, printer', 'Средняя длина одной линии, м': 'Bitta liniyaning o‘rtacha uzunligi, m', 'Запас кабеля, %': 'Kabel zaxirasi, %', 'Цена кабеля, сум за метр (необязательно)': 'Kabel narxi, so‘m/m (ixtiyoriy)', 'Цена коннектора RJ-45, сум (необязательно)': 'RJ-45 konnektor narxi, so‘m (ixtiyoriy)', 'Цена розетки, сум (необязательно)': 'Rozetka narxi, so‘m (ixtiyoriy)', 'Цена коммутатора, сум (необязательно)': 'Kommutator narxi, so‘m (ixtiyoriy)',
    'Нужно кабеля UTP': 'Kerakli UTP kabel', 'Бухт по 305 м': '305 m lik o‘ramlar', 'Кабельных линий': 'Kabel liniyalari', 'Коннекторы RJ-45 (с запасом 20%)': 'RJ-45 konnektorlar (20% zaxira bilan)', 'Розетки RJ-45': 'RJ-45 rozetkalar', 'Коммутатор': 'Kommutator', 'портов': 'port', 'Стоимость материалов': 'Materiallar narxi', 'Внимание': 'Diqqat', 'Линия длиннее 90 м: нужен промежуточный коммутатор или оптика': 'Liniya 90 m dan uzun: oraliq kommutator yoki optika kerak', 'м': 'm', 'шт': 'dona',
    'IP-подсети: маска и диапазон': 'IP tarmoqosti: maska va diapazon', 'Адрес сети, маска, диапазон адресов и число устройств': 'Tarmoq manzili, maska, manzillar diapazoni va qurilmalar soni',
    'IP-адрес': 'IP manzil', 'Префикс маски (после «/»)': 'Maska prefiksi («/» dan keyin)', 'Введите IP-адрес вида 192.168.1.10': '192.168.1.10 ko‘rinishidagi IP manzil kiriting', 'Префикс должен быть целым числом от 0 до 32': 'Prefiks 0 dan 32 gacha butun son bo‘lishi kerak',
    'Диапазон для устройств': 'Qurilmalar uchun diapazon', 'Адресов для устройств': 'Qurilmalar uchun manzillar', 'Маска подсети': 'Tarmoq maskasi', 'Адрес сети': 'Tarmoq manzili', 'Широковещательный адрес': 'Keng tarqatish manzili', 'Обратная маска (wildcard)': 'Teskari maska (wildcard)', 'Тип адреса': 'Manzil turi', 'Частный (локальный)': 'Xususiy (lokal)', 'Петля (этот же компьютер)': 'Halqa (shu kompyuter)', 'Автоадрес: нет связи с DHCP': 'Avtomanzil: DHCP bilan aloqa yo‘q', 'Служебный (multicast и резерв)': 'Xizmat (multicast va zaxira)', 'Публичный (интернет)': 'Ommaviy (internet)',
    'Конфигуратор ПК, ИБП, сеть, диски': 'PK konfiguratori, UPS, tarmoq, disklar',
  });
})();
