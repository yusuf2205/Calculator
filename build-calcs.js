/* Строительные калькуляторы: кирпич и блоки, плитка, краска, обои, ламинат, кровля, гипсокартон. */
(function () {
  const N = (id, label, def, o = {}) => ({ id, label, type: 'number', def, ...o });
  const S = (id, label, options, def, o = {}) => ({ id, label, type: 'select', options, def, ...o });
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const add = (id, title, desc, fields, compute, keys) => window.CALCS.push({ id, cat: 'build', title, desc, fields, compute, keys });
  const up = x => Math.ceil(x - 1e-9);
  const bad = (...a) => a.some(x => !(x > 0));
  const POS = { error: 'Значения должны быть больше нуля' };
  const NEG = { error: 'Значения не могут быть отрицательными' };
  const cost = (out, v, label = 'Стоимость') => { if (v > 0) out.push({ l: label, v, u: 'сум', d: 0 }); return out; };
  const RES = def => N('res', 'Запас, %', def, { emptyAs: def });
  const PR = (label, def) => N('price', label, def, { opt: 1 });

  /* ───── кирпич и блоки: [название, длина, ширина, высота (м), шов (м), блок?] ───── */
  const BR = {
    single: ['Кирпич одинарный 250×120×65', .25, .12, .065, .01],
    half: ['Кирпич полуторный 250×120×88', .25, .12, .088, .01],
    double: ['Кирпич двойной 250×120×138', .25, .12, .138, .01],
    gas200: ['Газоблок 600×200×300', .6, .3, .2, .003, 1],
    gas100: ['Газоблок перегородочный 600×100×300', .6, .1, .3, .003, 1],
    cinder: ['Шлакоблок 390×190×188', .39, .19, .188, .01, 1],
  };
  add('brick', 'Кирпич и блоки на стену', 'Сколько кирпича или блоков и раствора нужно на стену с учётом проёмов', vals => {
    const b = BR[vals.type || 'single'];
    const f = [S('type', 'Материал', Object.keys(BR).map(k => [k, BR[k][0]]), 'single', { re: 1 })];
    if (!b[5]) f.push(S('th', 'Толщина стены', [['1', 'В полкирпича (120 мм)'], ['2', 'В один кирпич (250 мм)'], ['3', 'В полтора кирпича (380 мм)'], ['4', 'В два кирпича (510 мм)']], '2'));
    f.push(N('len', 'Общая длина стен, м', 20), N('h', 'Высота стен, м', 3), N('open', 'Площадь окон и дверей, м²', 0, { emptyAs: 0 }), RES(5), PR('Цена за 1 штуку, сум (необязательно)', 1500));
    return f;
  }, v => {
    const b = BR[v.type] || BR.single, [, l, w, h, j] = b;
    if (bad(v.len, v.h)) return POS; if (v.open < 0 || v.res < 0) return NEG;
    const area = v.len * v.h - v.open; if (!(area > 0)) return { error: 'Проёмы больше площади стен' };
    const k = b[5] ? 1 : +v.th, thick = b[5] ? w : [0, .12, .25, .38, .51][k], perM2 = k / ((l + j) * (h + j));
    const net = area * perM2, pcs = up(net * (1 + v.res / 100)), mortar = Math.max(0, area * thick - net * l * w * h);
    const out = [
      { l: 'Нужно штук (с запасом)', v: pcs, u: 'шт', d: 0, main: 1 },
      { l: 'Без запаса', v: up(net), u: 'шт', d: 0 },
      { l: 'Площадь кладки', v: area, u: 'м²', d: 2 },
      { l: 'Объём кладки', v: area * thick, u: 'м³', d: 2 },
      { l: b[5] && j < .005 ? 'Клей (ориентир)' : 'Раствор (ориентир)', v: b[5] && j < .005 ? mortar * 1500 : mortar, u: b[5] && j < .005 ? 'кг' : 'м³', d: b[5] && j < .005 ? 0 : 2 },
      { l: 'Штук на 1 м² стены', v: perM2, u: 'шт', d: 1 },
    ];
    return cost(out, pcs * v.price);
  }, 'кирпич блок газоблок шлакоблок кладка стена раствор gʻisht g‘isht devor');

  /* ───── плитка ───── */
  add('tile', 'Плитка, клей и затирка', 'Количество плитки, коробок, клея и затирки на пол или стену', [
    N('len', 'Длина поверхности, м', 4), N('wid', 'Ширина (или высота) поверхности, м', 3), N('open', 'Вычесть площадь проёмов, м²', 0, { emptyAs: 0 }),
    N('a', 'Длина плитки, см', 60), N('b', 'Ширина плитки, см', 30), N('t', 'Толщина плитки, мм', 8, { emptyAs: 8 }), N('j', 'Шов, мм', 2, { emptyAs: 2 }),
    RES(10), N('box', 'Плиток в коробке (необязательно)', 8, { opt: 1 }), N('glue', 'Расход клея, кг/м²', 4, { emptyAs: 4 }), PR('Цена плитки, сум за м² (необязательно)', 90000),
  ], v => {
    if (bad(v.len, v.wid, v.a, v.b)) return POS; if (v.open < 0 || v.res < 0 || v.j < 0) return NEG;
    const area = v.len * v.wid - v.open; if (!(area > 0)) return { error: 'Проёмы больше площади стен' };
    const one = v.a * v.b / 1e4, cell = (v.a / 100 + v.j / 1000) * (v.b / 100 + v.j / 1000), pcs = up(area / cell * (1 + v.res / 100));
    const grout = area * ((v.a * 10 + v.b * 10) / (v.a * 10 * v.b * 10)) * v.t * v.j * 1.6;
    const out = [{ l: 'Плиток (с запасом)', v: pcs, u: 'шт', d: 0, main: 1 }, { l: 'Купить площадь', v: pcs * one, u: 'м²', d: 2 }, { l: 'Площадь поверхности', v: area, u: 'м²', d: 2 }];
    let buy = pcs * one;
    if (v.box > 0) { const boxes = up(pcs / v.box); buy = boxes * v.box * one; out.push({ l: 'Коробок', v: boxes, u: 'шт', d: 0 }); }
    out.push({ l: 'Клей', v: area * v.glue, u: 'кг', d: 0 }, { l: 'Мешков клея по 25 кг', v: up(area * v.glue / 25), u: 'шт', d: 0 }, { l: 'Затирка (ориентир)', v: grout * 1.1, u: 'кг', d: 1 });
    return cost(out, buy * v.price, 'Стоимость плитки');
  }, 'плитка кафель керамогранит клей затирка ванная пол kafel');

  /* ───── краска ───── */
  add('paint', 'Краска на стены и потолок', 'Сколько литров и банок краски нужно', [
    N('len', 'Длина комнаты, м', 5), N('wid', 'Ширина комнаты, м', 4), N('h', 'Высота, м', 2.7),
    S('what', 'Что красим', [['walls', 'Стены'], ['ceil', 'Потолок'], ['both', 'Стены и потолок']], 'walls'),
    N('open', 'Площадь окон и дверей, м²', 4, { emptyAs: 0 }), N('layers', 'Слоёв', 2, { emptyAs: 2 }),
    N('cov', 'Укрывистость, м² на 1 литр (на банке)', 10, { emptyAs: 10 }), N('can', 'Объём банки, л', 9, { emptyAs: 9 }), PR('Цена банки, сум (необязательно)', 350000),
  ], v => {
    if (bad(v.len, v.wid, v.h, v.layers, v.cov, v.can)) return POS; if (v.open < 0) return NEG;
    const walls = Math.max(0, 2 * (v.len + v.wid) * v.h - v.open), ceil = v.len * v.wid, area = v.what === 'walls' ? walls : v.what === 'ceil' ? ceil : walls + ceil;
    if (!(area > 0)) return { error: 'Проёмы больше площади стен' };
    const litres = area * v.layers / v.cov * 1.05, cans = up(litres / v.can);
    return cost([{ l: 'Нужно краски (с запасом 5%)', v: litres, u: 'л', d: 1, main: 1 }, { l: 'Банок', v: cans, u: 'шт', d: 0 }, { l: 'Площадь окраски', v: area, u: 'м²', d: 1 }], cans * v.price);
  }, 'краска покраска стены потолок эмульсия boʻyoq bo‘yoq');

  /* ───── обои ───── */
  add('wallpaper', 'Обои: сколько рулонов', 'Рулоны по периметру комнаты с учётом раппорта и проёмов', [
    N('len', 'Длина комнаты, м', 5), N('wid', 'Ширина комнаты, м', 4), N('h', 'Высота стен, м', 2.7), N('open', 'Общая ширина дверей и окон, м', 2, { emptyAs: 0 }),
    S('rw', 'Ширина рулона', [['0.53', '0,53 м'], ['1.06', '1,06 м']], '1.06'), S('rl', 'Длина рулона', [['10.05', '10,05 м'], ['15', '15 м'], ['25', '25 м']], '10.05'),
    N('rep', 'Раппорт (повтор рисунка), см', 0, { emptyAs: 0 }), PR('Цена рулона, сум (необязательно)', 150000),
  ], v => {
    if (bad(v.len, v.wid, v.h)) return POS; if (v.open < 0 || v.rep < 0) return NEG;
    let strip = v.h + .1; if (v.rep > 0) strip = up(strip / (v.rep / 100)) * (v.rep / 100);
    const per = Math.floor(+v.rl / strip + 1e-9); if (!per) return { error: 'Полоса длиннее рулона' };
    const need = up((2 * (v.len + v.wid) - v.open) / +v.rw); if (!(need > 0)) return { error: 'Проёмы больше площади стен' };
    const rolls = up(need / per);
    return cost([{ l: 'Нужно рулонов', v: rolls, u: 'шт', d: 0, main: 1 }, { l: 'Полос', v: need, u: 'шт', d: 0 }, { l: 'Полос из одного рулона', v: per, u: 'шт', d: 0 }, { l: 'Длина полосы', v: strip, u: 'м', d: 2 }], rolls * v.price);
  }, 'обои рулон оклейка стены gulqogʻoz gulqog‘oz');

  /* ───── ламинат ───── */
  add('laminate', 'Ламинат, подложка и плинтус', 'Упаковки ламината, подложка и плинтус на комнату', [
    N('len', 'Длина комнаты, м', 5), N('wid', 'Ширина комнаты, м', 4), N('pack', 'Площадь в одной упаковке, м²', 2.4),
    S('lay', 'Укладка', [['5', 'Прямая (запас 5%)'], ['10', 'Диагональная (запас 10%)'], ['15', '«Ёлочка» (запас 15%)']], '5'),
    N('door', 'Ширина дверных проёмов, м', 0.9, { emptyAs: 0 }), N('pl', 'Длина одной планки плинтуса, м', 2.5, { emptyAs: 2.5 }), PR('Цена ламината, сум за м² (необязательно)', 120000),
  ], v => {
    if (bad(v.len, v.wid, v.pack, v.pl)) return POS; if (v.door < 0) return NEG;
    const area = v.len * v.wid, packs = up(area * (1 + +v.lay / 100) / v.pack), plinth = Math.max(0, 2 * (v.len + v.wid) - v.door);
    return cost([{ l: 'Упаковок ламината', v: packs, u: 'шт', d: 0, main: 1 }, { l: 'Купить площадь', v: packs * v.pack, u: 'м²', d: 2 }, { l: 'Площадь комнаты', v: area, u: 'м²', d: 2 }, { l: 'Подложка (с запасом 5%)', v: area * 1.05, u: 'м²', d: 1 }, { l: 'Плинтус', v: plinth, u: 'м', d: 1 }, { l: 'Планок плинтуса', v: up(plinth * 1.05 / v.pl), u: 'шт', d: 0 }], packs * v.pack * v.price, 'Стоимость ламината');
  }, 'ламинат паркет пол подложка плинтус laminat pol');

  /* ───── кровля ───── */
  add('roof', 'Кровля: площадь и листы', 'Площадь односкатной или двускатной крыши, листы профнастила или металлочерепицы', [
    S('type', 'Крыша', [['gable', 'Двускатная'], ['shed', 'Односкатная']], 'gable'),
    N('len', 'Длина дома, м', 10), N('wid', 'Ширина дома, м', 8), N('over', 'Свес крыши, м', 0.5, { emptyAs: 0 }), N('ang', 'Угол наклона, градусов', 30),
    N('uw', 'Полезная ширина листа, м', 1.1, { emptyAs: 1.1 }), PR('Цена кровли, сум за м² (необязательно)', 85000),
  ], v => {
    if (bad(v.len, v.wid, v.uw)) return POS; if (v.over < 0) return NEG;
    if (!(v.ang >= 0 && v.ang <= 75)) return { error: 'Угол наклона — от 0 до 75 градусов' };
    const c = Math.cos(v.ang * Math.PI / 180), sides = v.type === 'gable' ? 2 : 1, L = v.len + 2 * v.over;
    const slope = (v.type === 'gable' ? v.wid / 2 + v.over : v.wid + 2 * v.over) / c, area = L * slope * sides, sheets = up(L / v.uw) * sides, buy = sheets * v.uw * slope;
    const out = [{ l: 'Площадь крыши', v: area, u: 'м²', d: 1, main: 1 }, { l: 'Листов', v: sheets, u: 'шт', d: 0 }, { l: 'Длина листа', v: slope, u: 'м', d: 2 }, { l: 'Площадь листов (полезная)', v: buy, u: 'м²', d: 1 }, { l: 'Саморезы (8 на м²)', v: up(area * 8), u: 'шт', d: 0 }, { l: v.type === 'gable' ? 'Конёк' : 'Верхняя планка', v: L, u: 'м', d: 1 }];
    if (v.type === 'gable') out.push({ l: 'Высота конька над стенами', v: v.wid / 2 * Math.tan(v.ang * Math.PI / 180), u: 'м', d: 2 });
    if (slope > 8) out.push({ l: 'Внимание', v: 'Скат длиннее 8 м: листы придётся стыковать по длине' });
    return cost(out, buy * v.price);
  }, 'крыша кровля профнастил металлочерепица скат конёк tom');

  /* ───── гипсокартон ───── */
  add('drywall', 'Гипсокартон: листы и профиль', 'Перегородка, обшивка стены или потолок: листы, профиль, саморезы', [
    S('type', 'Конструкция', [['wall', 'Обшивка стены (одна сторона)'], ['part', 'Перегородка (две стороны)'], ['ceil', 'Подвесной потолок']], 'wall'),
    N('len', 'Длина, м', 4), N('h', 'Высота стены (или ширина потолка), м', 2.7), S('layers', 'Слоёв на сторону', [['1', '1'], ['2', '2']], '1'),
    N('step', 'Шаг профиля, м', 0.6, { emptyAs: 0.6 }), RES(10), PR('Цена листа, сум (необязательно)', 55000),
  ], v => {
    if (bad(v.len, v.h, v.step)) return POS; if (v.res < 0) return NEG;
    const area = v.len * v.h, sides = v.type === 'part' ? 2 : 1, board = area * sides * +v.layers, sheets = up(board * (1 + v.res / 100) / 3);
    const posts = up(v.len / v.step) + 1;
    const guide = v.type === 'ceil' ? 2 * (v.len + v.h) : 2 * v.len, main = posts * v.h;
    return cost([{ l: 'Листов 1,2×2,5 м', v: sheets, u: 'шт', d: 0, main: 1 }, { l: 'Площадь обшивки', v: board, u: 'м²', d: 1 },
      { l: v.type === 'ceil' ? 'Профиль направляющий ПН 28×27' : 'Профиль направляющий ПН (UW)', v: guide, u: 'м', d: 1 },
      { l: v.type === 'ceil' ? 'Профиль потолочный ПП 60×27' : 'Профиль стоечный ПС (CW)', v: main, u: 'м', d: 1 },
      { l: 'Саморезы по гипсокартону', v: up(board * 25), u: 'шт', d: 0 }, { l: 'Лента для швов', v: up(board * 1.2), u: 'м', d: 0 }, { l: 'Шпаклёвка для швов', v: board * .35, u: 'кг', d: 1 }], sheets * v.price, 'Стоимость листов');
  }, 'гипсокартон гкл перегородка потолок профиль knauf gipsokarton');

  Object.assign(window.UZ || (window.UZ = {}), {
    'Значения не могут быть отрицательными': 'Qiymatlar manfiy bo‘lishi mumkin emas', 'Запас, %': 'Zaxira, %', 'Стоимость': 'Narxi', 'Значения должны быть больше нуля': 'Qiymatlar noldan katta bo‘lishi kerak', 'Проёмы больше площади стен': 'Teshiklar devor yuzasidan katta',
    'Кирпич и блоки на стену': 'Devorga g‘isht va bloklar', 'Сколько кирпича или блоков и раствора нужно на стену с учётом проёмов': 'Teshiklarni hisobga olib devorga qancha g‘isht yoki blok va qorishma kerak',
    'Материал': 'Material', 'Кирпич одинарный 250×120×65': 'Yakka g‘isht 250×120×65', 'Кирпич полуторный 250×120×88': 'Bir yarim g‘isht 250×120×88', 'Кирпич двойной 250×120×138': 'Qo‘sh g‘isht 250×120×138', 'Газоблок 600×200×300': 'Gazoblok 600×200×300', 'Газоблок перегородочный 600×100×300': 'To‘siq gazobloki 600×100×300', 'Шлакоблок 390×190×188': 'Shlakoblok 390×190×188',
    'Толщина стены': 'Devor qalinligi', 'В полкирпича (120 мм)': 'Yarim g‘isht (120 mm)', 'В один кирпич (250 мм)': 'Bir g‘isht (250 mm)', 'В полтора кирпича (380 мм)': 'Bir yarim g‘isht (380 mm)', 'В два кирпича (510 мм)': 'Ikki g‘isht (510 mm)',
    'Общая длина стен, м': 'Devorlarning umumiy uzunligi, m', 'Высота стен, м': 'Devor balandligi, m', 'Площадь окон и дверей, м²': 'Deraza va eshiklar yuzasi, m²', 'Цена за 1 штуку, сум (необязательно)': '1 dona narxi, so‘m (ixtiyoriy)',
    'Нужно штук (с запасом)': 'Kerakli dona (zaxira bilan)', 'Без запаса': 'Zaxirasiz', 'Площадь кладки': 'Terish yuzasi', 'Объём кладки': 'Terish hajmi', 'Клей (ориентир)': 'Yelim (taxminiy)', 'Раствор (ориентир)': 'Qorishma (taxminiy)', 'Штук на 1 м² стены': '1 m² devorga dona',
    'Плитка, клей и затирка': 'Kafel, yelim va chok to‘ldirgich', 'Количество плитки, коробок, клея и затирки на пол или стену': 'Pol yoki devorga kafel, quti, yelim va to‘ldirgich miqdori',
    'Длина поверхности, м': 'Yuza uzunligi, m', 'Ширина (или высота) поверхности, м': 'Yuza eni (yoki balandligi), m', 'Вычесть площадь проёмов, м²': 'Teshiklar yuzasini ayirish, m²', 'Длина плитки, см': 'Kafel uzunligi, sm', 'Ширина плитки, см': 'Kafel eni, sm', 'Толщина плитки, мм': 'Kafel qalinligi, mm', 'Шов, мм': 'Chok, mm', 'Плиток в коробке (необязательно)': 'Qutidagi kafel soni (ixtiyoriy)', 'Расход клея, кг/м²': 'Yelim sarfi, kg/m²', 'Цена плитки, сум за м² (необязательно)': 'Kafel narxi, so‘m/m² (ixtiyoriy)',
    'Плиток (с запасом)': 'Kafel (zaxira bilan)', 'Купить площадь': 'Sotib olinadigan yuza', 'Площадь поверхности': 'Yuza maydoni', 'Коробок': 'Qutilar', 'Клей': 'Yelim', 'Мешков клея по 25 кг': '25 kg lik yelim qoplari', 'Затирка (ориентир)': 'To‘ldirgich (taxminiy)', 'Стоимость плитки': 'Kafel narxi',
    'Краска на стены и потолок': 'Devor va shiftga bo‘yoq', 'Сколько литров и банок краски нужно': 'Necha litr va banka bo‘yoq kerak',
    'Длина комнаты, м': 'Xona uzunligi, m', 'Ширина комнаты, м': 'Xona eni, m', 'Высота, м': 'Balandlik, m', 'Что красим': 'Nimani bo‘yaymiz', 'Стены': 'Devorlar', 'Потолок': 'Shift', 'Стены и потолок': 'Devor va shift', 'Слоёв': 'Qatlamlar', 'Укрывистость, м² на 1 литр (на банке)': 'Sarf: 1 litrga m² (bankada yozilgan)', 'Объём банки, л': 'Banka hajmi, l', 'Цена банки, сум (необязательно)': 'Banka narxi, so‘m (ixtiyoriy)',
    'Нужно краски (с запасом 5%)': 'Kerakli bo‘yoq (5% zaxira bilan)', 'Банок': 'Bankalar', 'Площадь окраски': 'Bo‘yaladigan yuza', 'л': 'l',
    'Обои: сколько рулонов': 'Gulqog‘oz: necha o‘ram', 'Рулоны по периметру комнаты с учётом раппорта и проёмов': 'Xona perimetri bo‘yicha o‘ramlar, naqsh takrori va teshiklar hisobi bilan',
    'Общая ширина дверей и окон, м': 'Eshik va derazalar umumiy eni, m', 'Ширина рулона': 'O‘ram eni', 'Длина рулона': 'O‘ram uzunligi', 'Раппорт (повтор рисунка), см': 'Rapport (naqsh takrori), sm', 'Цена рулона, сум (необязательно)': 'O‘ram narxi, so‘m (ixtiyoriy)', 'Полоса длиннее рулона': 'Tasma o‘ramdan uzun', 'Нужно рулонов': 'Kerakli o‘ramlar', 'Полос': 'Tasmalar', 'Полос из одного рулона': 'Bir o‘ramdan tasma', 'Длина полосы': 'Tasma uzunligi',
    'Ламинат, подложка и плинтус': 'Laminat, tagliq va plintus', 'Упаковки ламината, подложка и плинтус на комнату': 'Xonaga laminat qadoqlari, tagliq va plintus',
    'Площадь в одной упаковке, м²': 'Bir qadoqdagi yuza, m²', 'Укладка': 'Yotqizish', 'Прямая (запас 5%)': 'To‘g‘ri (5% zaxira)', 'Диагональная (запас 10%)': 'Diagonal (10% zaxira)', '«Ёлочка» (запас 15%)': '«Archa» (15% zaxira)', 'Ширина дверных проёмов, м': 'Eshik o‘rinlari eni, m', 'Длина одной планки плинтуса, м': 'Bitta plintus uzunligi, m', 'Цена ламината, сум за м² (необязательно)': 'Laminat narxi, so‘m/m² (ixtiyoriy)',
    'Упаковок ламината': 'Laminat qadoqlari', 'Площадь комнаты': 'Xona yuzasi', 'Подложка (с запасом 5%)': 'Tagliq (5% zaxira bilan)', 'Плинтус': 'Plintus', 'Планок плинтуса': 'Plintus donasi', 'Стоимость ламината': 'Laminat narxi',
    'Кровля: площадь и листы': 'Tom: yuza va listlar', 'Площадь односкатной или двускатной крыши, листы профнастила или металлочерепицы': 'Bir yoki ikki nishabli tom yuzasi, profnastil yoki metall cherepitsa listlari',
    'Крыша': 'Tom', 'Двускатная': 'Ikki nishabli', 'Односкатная': 'Bir nishabli', 'Длина дома, м': 'Uy uzunligi, m', 'Ширина дома, м': 'Uy eni, m', 'Свес крыши, м': 'Tom chiqig‘i, m', 'Угол наклона, градусов': 'Nishab burchagi, gradus', 'Полезная ширина листа, м': 'Listning foydali eni, m', 'Цена кровли, сум за м² (необязательно)': 'Tom qoplamasi narxi, so‘m/m² (ixtiyoriy)', 'Угол наклона — от 0 до 75 градусов': 'Nishab burchagi 0 dan 75 gradusgacha',
    'Площадь крыши': 'Tom yuzasi', 'Листов': 'Listlar', 'Длина листа': 'List uzunligi', 'Площадь листов (полезная)': 'Listlar yuzasi (foydali)', 'Саморезы (8 на м²)': 'Shuruplar (1 m² ga 8)', 'Конёк': 'Tom uchi', 'Верхняя планка': 'Yuqori planka', 'Высота конька над стенами': 'Tom uchining devordan balandligi', 'Скат длиннее 8 м: листы придётся стыковать по длине': 'Nishab 8 m dan uzun: listlarni uzunasiga ulash kerak',
    'Гипсокартон: листы и профиль': 'Gipsokarton: list va profil', 'Перегородка, обшивка стены или потолок: листы, профиль, саморезы': 'To‘siq, devor qoplamasi yoki shift: list, profil, shurup',
    'Конструкция': 'Konstruksiya', 'Обшивка стены (одна сторона)': 'Devor qoplamasi (bir tomon)', 'Перегородка (две стороны)': 'To‘siq (ikki tomon)', 'Подвесной потолок': 'Osma shift', 'Длина, м': 'Uzunlik, m', 'Высота стены (или ширина потолка), м': 'Devor balandligi (yoki shift eni), m', 'Слоёв на сторону': 'Har tomonga qatlam', 'Шаг профиля, м': 'Profil qadami, m', 'Цена листа, сум (необязательно)': 'List narxi, so‘m (ixtiyoriy)',
    'Листов 1,2×2,5 м': '1,2×2,5 m listlar', 'Площадь обшивки': 'Qoplama yuzasi', 'Профиль направляющий ПН 28×27': 'Yo‘naltiruvchi profil PN 28×27', 'Профиль направляющий ПН (UW)': 'Yo‘naltiruvchi profil PN (UW)', 'Профиль потолочный ПП 60×27': 'Shift profili PP 60×27', 'Профиль стоечный ПС (CW)': 'Ustun profil PS (CW)', 'Саморезы по гипсокартону': 'Gipsokarton shuruplari', 'Лента для швов': 'Chok lentasi', 'Шпаклёвка для швов': 'Chok shpaklyovkasi', 'Стоимость листов': 'Listlar narxi',
    'м²': 'm²', 'м³': 'm³', 'кг': 'kg',
    'Бетон, кирпич, плитка, краска, обои, кровля': 'Beton, g‘isht, kafel, bo‘yoq, gulqog‘oz, tom',
  });
})();
