/* Конфигуратор ПК: выбор комплектующих из списка, проверка совместимости, мощность блока питания, итог, Excel и PDF.
   Работает офлайн, данные и запомненные цены хранятся на устройстве (и синхронизируются при входе). */
(function () {
  const A = () => window.AppAPI;
  const C = () => window.PCCAT;
  const tr = s => A().tr(s);
  const fmt = (x, d) => A().fmt(x, d);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const KEY = 'pc:v1', PKEY = 'pc:prices', CKEY = 'pc:costs';
  const VAT = 12;
  const START = ['cpu', 'mb', 'ram', 'gpu', 'ssd', 'hdd', 'psu', 'case', 'cooler', 'monitor', 'keyboard', 'mouse'];

  Object.assign(window.UZ || (window.UZ = {}), {
    'Компьютеры': 'Kompyuterlar', 'Сборка ПК: комплектующие, цены, итог': 'PK yig‘ish: komplektlar, narxlar, jami',
    'Конфигуратор ПК': 'PK konfiguratori', 'Выберите комплектующие из списка, проверьте совместимость и посчитайте итог': 'Komplektlarni ro‘yxatdan tanlang, mosligini tekshiring va jamini hisoblang',
    'Название сборки': 'Yig‘ma nomi', 'Например: Рабочая станция': 'Masalan: Ish stansiyasi', 'Валюта цен': 'Narxlar valyutasi', 'Доллары ($)': 'Dollar ($)', 'Сумы (сум)': 'So‘m', 'Курс, сум за 1 $': '1 $ kursi, so‘m',
    'Основные комплектующие': 'Asosiy komplektlar', 'Периферия и прочее': 'Periferiya va boshqa', 'Выбрать': 'Tanlash', 'Изменить': 'O‘zgartirish', 'Модель вручную': 'Modelni qo‘lda kiritish', 'Выберите или введите модель': 'Modelni tanlang yoki kiriting',
    'Кол-во': 'Miqdori', 'Цена': 'Narxi', 'Сумма': 'Summa', 'Удалить': 'O‘chirish', '＋ Добавить': '＋ Qo‘shish', 'Добавить в сборку': 'Yig‘maga qo‘shish',
    'Процессор': 'Protsessor', 'Материнская плата': 'Ona plata', 'Оперативная память': 'Operativ xotira', 'Видеокарта': 'Videokarta', 'Блок питания': 'Quvvat bloki', 'Корпус': 'Korpus', 'Кулер процессора': 'Protsessor kuleri', 'Кулер корпуса': 'Korpus kuleri',
    'Монитор': 'Monitor', 'Клавиатура': 'Klaviatura', 'Мышь': 'Sichqoncha', 'Наушники': 'Quloqchin', 'Коврик': 'Kovrik', 'Принтер': 'Printer', 'ИБП / сетевой фильтр': 'UPS / tarmoq filtri', 'Кабели и прочее': 'Kabellar va boshqa',
    'Поиск по названию': 'Nomi bo‘yicha qidirish', 'Показать все': 'Hammasini ko‘rsatish', 'Показаны подходящие к выбранной сборке': 'Tanlangan yig‘maga mos keladiganlar ko‘rsatilgan', 'Ничего не найдено': 'Hech narsa topilmadi',
    'Бренд': 'Brend', 'Сокет': 'Soket', 'Память': 'Xotira', 'Форм-фактор': 'Forma-faktor', 'Тип': 'Turi', 'Объём': 'Hajm', 'Видеопамять': 'Videoxotira', 'Интерфейс': 'Interfeys', 'Ёмкость': 'Sig‘im', 'Мощность': 'Quvvat', 'Сертификат': 'Sertifikat', 'Диагональ': 'Diagonal', 'Разрешение': 'Ruxsat',
    'Цена сохранится для этой модели': 'Narx shu model uchun saqlanadi', 'запомнена': 'eslab qolingan',
    'Готовые сборки': 'Tayyor yig‘malar', 'Мои сборки': 'Mening yig‘malarim', 'Использовать': 'Foydalanish', 'Сохранить текущую': 'Joriysini saqlash', 'Открыть': 'Ochish', 'Копия': 'Nusxa', 'копия': 'nusxa', 'Сборка': 'Yig‘ma', 'поз.': 'poz.',
    'Сравнить': 'Solishtirish', 'Сравнить выбранные': 'Tanlanganlarni solishtirish', 'Сравнение сборок': 'Yig‘malarni solishtirish', 'дешевле': 'arzonroq', 'Удалить сохранённую сборку?': 'Saqlangan yig‘ma o‘chirilsinmi?', 'Можно хранить до 20 сборок. Удалите ненужные.': '20 tagacha yig‘ma saqlash mumkin. Keraksizlarini o‘chiring.',
    'Выберите готовый набор — комплектующие подставятся сами и уже совместимы. Потом можно заменить любую деталь и ввести цены.': 'Tayyor to‘plamni tanlang — komplektlar o‘zi qo‘yiladi va o‘zaro mos. Keyin istalgan detalni almashtirib, narxlarni kiritishingiz mumkin.',
    'Пока нет сохранённых сборок. Нажмите «Сохранить текущую» — сборка останется на устройстве и появится на других при входе в аккаунт.': 'Hozircha saqlangan yig‘malar yo‘q. «Joriysini saqlash» ni bosing — yig‘ma qurilmada qoladi va akkauntga kirganda boshqalarida ham paydo bo‘ladi.',
    'Заменить текущую сборку выбранным шаблоном? Текущую можно сохранить в «Мои сборки».': 'Joriy yig‘ma tanlangan shablonga almashtirilsinmi? Joriysini «Mening yig‘malarim» ga saqlash mumkin.',
    'Офисный': 'Ofis uchun', 'Бюджетный игровой': 'Byudjetli o‘yin', 'Игровой (оптимальный)': 'O‘yin (optimal)', 'Игровой топ': 'O‘yin (top)', 'Монтаж и 3D (станция)': 'Montaj va 3D (stansiya)',
    'Документы, браузер, видеозвонки. Тихий и экономичный, без видеокарты.': 'Hujjatlar, brauzer, video qo‘ng‘iroqlar. Sokin va tejamkor, videokartasiz.', 'Современные игры в Full HD на средних настройках, недорого.': 'Zamonaviy o‘yinlar Full HD da o‘rtacha sozlamalarda, arzon.',
    'Full HD и QHD на высоких настройках, запас на будущее.': 'Full HD va QHD yuqori sozlamalarda, kelajak uchun zaxira bilan.', 'QHD и 4K, максимальный FPS, стриминг.': 'QHD va 4K, maksimal FPS, striming.', 'Видеомонтаж, рендер, проектирование: много ядер и памяти.': 'Video montaj, render, loyihalash: ko‘p yadro va xotira.',
    'Сборка под бюджет': 'Byudjetga yig‘ma', 'Ваш бюджет': 'Byudjetingiz', 'Для чего компьютер': 'Kompyuter nima uchun', 'Офис и учёба': 'Ofis va o‘qish', 'Игры': 'O‘yinlar', 'Монтаж, 3D, проектирование': 'Montaj, 3D, loyihalash', 'Добавить монитор, клавиатуру и мышь': 'Monitor, klaviatura va sichqoncha qo‘shish', 'Подобрать': 'Tanlash',
    'Подбираются только модели с известной ценой: из каталога администратора или введённые вами раньше.': 'Faqat narxi ma’lum modellar tanlanadi: administrator katalogidan yoki siz avval kiritganlaringiz.', 'Моделей с ценой': 'Narxi bor modellar', 'Введите бюджет': 'Byudjetni kiriting',
    'Не хватает цен для: ': 'Quyidagilar uchun narx yetishmaydi: ', 'Бюджета не хватает. Самая дешёвая подходящая сборка стоит': 'Byudjet yetmaydi. Eng arzon mos yig‘ma narxi', 'Из моделей с ценой нельзя собрать совместимый компьютер. Добавьте цены другим моделям.': 'Narxi bor modellardan mos kompyuter yig‘ib bo‘lmaydi. Boshqa modellarga ham narx qo‘shing.',
    'Заменить текущую сборку подобранной? Текущую можно сохранить в «Мои сборки».': 'Joriy yig‘ma tanlanganiga almashtirilsinmi? Joriysini «Mening yig‘malarim» ga saqlash mumkin.',
    'Закупка и прибыль (видно только вам)': 'Xarid narxi va foyda (faqat sizga ko‘rinadi)', 'Закупка': 'Xarid narxi', 'Закупка всего': 'Jami xarid', 'Прибыль': 'Foyda', 'Маржа': 'Marja', 'Без закупочной цены': 'Xarid narxisiz', 'Наценка, %': 'Ustama, %', 'Цены = закупка + наценка': 'Narx = xarid + ustama', 'Сначала введите закупочные цены': 'Avval xarid narxlarini kiriting', 'Заменить цены продажи по наценке?': 'Sotuv narxlari ustama bo‘yicha almashtirilsinmi?',
    'в наличии': 'mavjud', 'под заказ': 'buyurtma asosida', 'нет в наличии': 'mavjud emas', 'Только то, что есть в наличии': 'Faqat mavjud tovarlar',
    'Совместимость и мощность': 'Moslik va quvvat', 'Выберите процессор и плату, чтобы проверить совместимость': 'Moslikni tekshirish uchun protsessor va ona platani tanlang',
    'Потребление системы': 'Tizim iste’moli', 'Рекомендуемый блок питания': 'Tavsiya etilgan quvvat bloki', 'от': 'dan', 'Вт': 'Vt', 'ориентир': 'taxminiy',
    'шаг': 'qadam', 'Пропустить этот шаг': 'Bu qadamni o‘tkazib yuborish', 'Сначала дешёвые': 'Avval arzonlari', 'Основные детали': 'Asosiy qismlar', 'Дальше': 'Keyingisi', 'Собрать по шагам': 'Qadam-baqadam yig‘ish', 'Основные детали выбраны. Проверьте совместимость и цены.': 'Asosiy qismlar tanlandi. Moslik va narxlarni tekshiring.', 'Не подходит': 'Mos emas', 'Замечания': 'Eslatmalar', 'Совместимо': 'Mos', 'Выберите детали': 'Qismlarni tanlang',
    'Список комплектующих, цены, итог, экспорт в Excel и PDF': 'Qismlar ro‘yxati, narxlar, jami, Excel va PDF ga eksport', 'Конфиденциальность': 'Maxfiylik',
    'Заполнено': 'To‘ldirilgan', 'Итого': 'Jami', 'Итого в сумах': 'So‘mda jami', 'Прибавить НДС 12%': 'QQS 12% qo‘shish', 'НДС': 'QQS', 'Всего': 'Jami', 'Всего с НДС': 'QQS bilan jami',
    'Скачать Excel': 'Excel yuklab olish', 'PDF / Печать': 'PDF / Chop etish', 'Поделиться': 'Ulashish', 'Очистить сборку': 'Yig‘mani tozalash', 'Очистить сборку?': 'Yig‘ma tozalansinmi?',
    'Сборка пуста — введите цены': 'Yig‘ma bo‘sh — narxlarni kiriting', 'Составлено в приложении «Калькулятор»': 'Kalkulyator ilovasida tuzilgan', 'Дата': 'Sana', 'Комплектующее': 'Komplekt', 'Модель / название': 'Model / nomi', 'Характеристики': 'Xususiyatlari',
    'Процессор и материнская плата совместимы': 'Protsessor va ona plata mos', 'Память совместима с платой': 'Xotira plataga mos', 'Плата помещается в корпус': 'Plata korpusga sig‘adi', 'Мощности блока питания достаточно': 'Quvvat bloki quvvati yetarli',
  });

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const typeOf = id => C().types.find(t => t.id === id) || C().types[C().types.length - 1];
  const labelToType = lab => (C().types.find(t => t.name === lab) || { id: 'other' }).id;
  const pdef = () => (window.Profile ? window.Profile.defaults() : {});
  const blank = () => ({ title: '', cur: 'usd', rate: '', vat: !!pdef().vat, items: START.map(t => ({ id: uid(), type: t, model: '', name: '', qty: '', price: '' })) });
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.items)) {
        const s = Object.assign(blank(), d);
        s.items = s.items.map(it => { const known = C().types.some(t => t.id === it.type); return { id: it.id || uid(), type: known ? it.type : labelToType(it.type), model: it.model || '', name: it.name || '', qty: it.qty || '', price: it.price || '', cost: it.cost || '', ...(known ? {} : { custom: it.type }) }; });
        return s;
      }
    } catch { /* пусто */ }
    return blank();
  }
  let S = load();

  /* правки каталога от админа (справочные цены в $, скрытые и добавленные модели): грузятся с сервера, кэшируются на устройстве */
  const RKEY = 'pc:cat';
  let REF = {}, HIDDEN = new Set(), STOCK = {};
  const STOCKN = { 1: 'в наличии', 2: 'под заказ', 3: 'нет в наличии' };
  function applyRemote(data) {
    const list = Array.isArray(data) ? data : data && data.items;
    REF = {}; HIDDEN = new Set(); STOCK = (data && data.stock) || {};
    (list || []).forEach(r => {
      if (r.hidden) HIDDEN.add(r.id);
      if (r.price != null) REF[r.id] = r.price;
      if (r.custom && r.custom.id && C().types.some(t => t.id === r.custom.t) && !C().byId[r.custom.id]) { C().items.push(r.custom); C().byId[r.custom.id] = r.custom; }
    });
  }
  try { applyRemote(JSON.parse(localStorage.getItem(RKEY))); } catch { /* нет кэша */ }
  function refreshRemote() {
    if (navigator.onLine === false) return;
    fetch('/api/catalog').then(r => r.ok ? r.json() : null).then(j => { if (!j || !Array.isArray(j.items)) return; try { localStorage.setItem(RKEY, JSON.stringify(j)); } catch { /* ignore */ } applyRemote(j); }).catch(() => {});
  }
  const refPrice = id => { const p = REF[id]; if (!p) return ''; return S.cur === 'usd' ? String(p) : String(Math.round(p * rate() / 1000) * 1000); };
  const prices = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch { return {}; } };
  const savePrice = (model, v) => { if (!model) return; const p = prices(); p[S.cur] = p[S.cur] || {}; if (v === '' || v == null) delete p[S.cur][model]; else p[S.cur][model] = v; try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch { /* ignore */ } };
  const savedPrice = model => (prices()[S.cur] || {})[model] || '';
  const costs = () => { try { return JSON.parse(localStorage.getItem(CKEY)) || {}; } catch { return {}; } };
  const saveCost = (model, v) => { if (!model) return; const p = costs(); p[S.cur] = p[S.cur] || {}; if (v === '' || v == null) delete p[S.cur][model]; else p[S.cur][model] = v; try { localStorage.setItem(CKEY, JSON.stringify(p)); } catch { /* ignore */ } };
  const savedCost = model => (costs()[S.cur] || {})[model] || '';
  /* прибыль считается только по строкам, где известны и цена продажи, и закупка; без НДС */
  function profit() {
    let buy = 0, sell = 0, no = 0;
    S.items.forEach(it => { const q = qtyOf(it); if (!(rowSum(it) > 0)) return; if (num(it.cost) > 0) { buy += q * num(it.cost); sell += rowSum(it); } else no++; });
    return { buy, sell, gain: sell - buy, margin: sell ? (sell - buy) / sell * 100 : 0, no };
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ignore */ } };
  const num = s => { const n = Number(String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const qtyOf = it => (it.qty === '' ? (it.price !== '' ? 1 : 0) : num(it.qty));
  const rowSum = it => qtyOf(it) * num(it.price);
  const rate = () => num(S.rate) > 0 ? num(S.rate) : ((window.RATES && window.RATES.r && window.RATES.r.USD) || 12500);
  const cs = () => S.cur === 'usd' ? '$' : tr('сум');
  const dec = () => S.cur === 'usd' ? 2 : 0;
  const cat = it => (it.model && C().byId[it.model]) || null;
  const first = t => S.items.find(it => it.type === t && cat(it));
  function totals() {
    const sub = S.items.reduce((a, it) => a + rowSum(it), 0), vat = S.vat ? Math.round(sub * VAT * 100) / 10000 : 0, total = sub + vat;
    return { sub, vat, total, uzs: S.cur === 'usd' ? total * rate() : total, filled: S.items.filter(it => rowSum(it) > 0).length };
  }

  /* ───── совместимость и мощность ───── */
  function analyze() {
    const c = first('cpu'), m = first('mb'), r = first('ram'), g = first('gpu'), p = first('psu'), k = first('case'), cl = first('cooler');
    const cc = c && cat(c), mc = m && cat(m), rc = r && cat(r), gc = g && cat(g), pc = p && cat(p), kc = k && cat(k), clc = cl && cat(cl);
    const msgs = [];
    const push = (lvl, text) => msgs.push({ lvl, text });
    if (cc && mc) { if (cc.socket !== mc.socket) push('err', `Процессор (${cc.socket}) не подходит к материнской плате (${mc.socket}).`); else push('ok', `${tr('Процессор и материнская плата совместимы')} (${cc.socket})`); }
    if (rc && mc) { if (rc.ddr !== mc.mem) push('err', `Память ${rc.ddr} не подходит: плата поддерживает ${mc.mem}.`); else push('ok', `${tr('Память совместима с платой')} (${rc.ddr})`); }
    else if (rc && cc && cc.mem !== 'DDR4/DDR5' && !cc.mem.includes(rc.ddr)) push('err', `Процессор поддерживает ${cc.mem}, а выбрана память ${rc.ddr}.`);
    if (mc && kc) { if (C().formRank[mc.form] > C().formRank[kc.form]) push('err', `Плата ${mc.form} не помещается в корпус ${kc.form}.`); else push('ok', tr('Плата помещается в корпус')); }
    if (cc && !cc.igpu && !gc) push('warn', 'У процессора нет встроенной графики: нужна видеокарта.');
    if (gc && gc.integrated && cc && !cc.igpu) push('err', 'Выбрана встроенная графика, но у процессора нет видеоядра.');
    if (cc && cc.nocool && !clc && !S.items.some(it => it.type === 'cooler' && (it.name || '').trim())) push('warn', 'Этот процессор продаётся без кулера: добавьте кулер.');
    if (cc && clc && clc.rating && cc.p > clc.rating * 1.15) push('warn', `Кулер рассчитан примерно до ${clc.rating} Вт, процессор может потреблять до ${cc.p} Вт.`);
    if (cc && clc && clc.boxed && cc.nocool) push('warn', 'Боксового кулера в комплекте этого процессора нет.');
    const cpuP = cc ? cc.p : 0, gpuP = gc ? gc.p : 0, total = cpuP && (cpuP + gpuP + 80);
    const rec = total ? Math.max(450, Math.ceil(total * 1.3 / 50) * 50) : 0;
    if (rec && pc) { if (pc.w < rec) push(pc.w < total ? 'err' : 'warn', `Блок питания ${pc.w} Вт меньше рекомендуемого (от ${rec} Вт).`); else push('ok', `${tr('Мощности блока питания достаточно')} (${pc.w} ${tr('Вт')}, ~${Math.round((1 - total / pc.w) * 100)}% запаса)`); }
    return { msgs, power: total || 0, rec, cpuP, gpuP, has: !!(cc || mc || rc || gc) };
  }

  /* ───── выбор комплектующих ───── */
  function presets(type) {
    const f = {}, cc = first('cpu') && cat(first('cpu')), mc = first('mb') && cat(first('mb'));
    if (type === 'cpu' && mc) f.socket = mc.socket;
    if (type === 'mb') { if (cc) f.socket = cc.socket; }
    if (type === 'ram') { if (mc) f.ddr = mc.mem; else if (cc && cc.mem !== 'DDR4/DDR5') f.ddr = cc.mem; }
    return f;
  }
  /* отсев несовместимого, чего не выразить одним значением фильтра: мощность, размер корпуса, кулер, встроенная графика */
  function fitOf(type) {
    const c = first('cpu'), m = first('mb'), cc = c && cat(c), mc = m && cat(m), rank = C().formRank;
    if (type === 'psu') { const rec = analyze().rec; return rec ? i => !i.w || i.w >= rec : null; }
    if (type === 'case') return mc && mc.form ? i => !i.form || rank[i.form] >= rank[mc.form] : null;
    if (type === 'cooler') return cc ? i => (i.boxed ? !cc.nocool : !i.rating || i.rating * 1.15 >= cc.p) : null;
    if (type === 'gpu') return cc && !cc.igpu ? i => !i.integrated : null;
    return null;
  }
  /* step — {n, total, skip}: подбор по шагам */
  function openPicker(it, onPick, step) {
    const T = typeOf(it.type), items = C().items.filter(x => x.t === it.type && (!HIDDEN.has(x.id) || it.model === x.id));
    const pre = presets(it.type), sel = Object.assign({}, pre), fit = fitOf(it.type);
    let fitOn = !!fit, cheap = false;
    const ov = el('div', 'pcov'); const box = el('div', 'pcpick'); ov.append(box);
    const head = el('div', 'pcph', `<b>${esc(T.icon)} ${esc(tr(T.name))}${step ? ` <small>· ${esc(tr('шаг'))} ${step.n} / ${step.total}</small>` : ''}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; head.append(x); box.append(head);
    const q = el('input'); q.type = 'search'; q.placeholder = tr('Поиск по названию'); box.append(q);
    const fbox = el('div', 'pcf'); box.append(fbox);
    const note = el('div', 'pcnote'); box.append(note);
    const acts = el('div', 'pcpacts'); box.append(acts);
    const own = el('button', 'pcown', '✎ ' + esc(tr('Модель вручную'))); own.type = 'button'; acts.append(own);
    if (step) { const sk = el('button', 'pcown pcskip', esc(tr('Пропустить этот шаг')) + ' →'); sk.type = 'button'; sk.onclick = () => { close(); step.skip(); }; acts.append(sk); }
    const priceOf = i => num(savedPrice(i.id) || refPrice(i.id));
    if (items.some(priceOf)) { const so = el('button', 'chip', '↑ ' + esc(tr('Сначала дешёвые'))); so.type = 'button'; so.onclick = () => { cheap = !cheap; so.classList.toggle('on', cheap); draw(); }; acts.append(so); }
    const list = el('div', 'pclistpick'); box.append(list);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    x.onclick = close; ov.onclick = e => { if (e.target === ov) close(); };
    own.onclick = () => { close(); onPick(null); };
    function draw() {
      fbox.innerHTML = '';
      T.filters.forEach(k => {
        const toN = v => { const m = /^([\d.,]+)\s*(ТБ|ГБ|Вт|МГц)?/.exec(String(v)); return m ? parseFloat(m[1].replace(',', '.')) * (m[2] === 'ТБ' ? 1000 : 1) : NaN; };
        let vals = [...new Set(items.map(i => i[k]).filter(v => v !== undefined && v !== ''))];
        if (vals.every(v => !isNaN(toN(v)))) vals.sort((x, y) => toN(x) - toN(y));
        if (vals.length < 2) return;
        const row = el('div', 'pcfr'); row.append(el('small', '', esc(tr(C().filters[k]))));
        const chips = el('div', 'pcchips'); const mk = (label, v) => { const b = el('button', 'chip' + ((sel[k] || '') === v ? ' on' : ''), esc(label)); b.type = 'button'; b.onclick = () => { if (v) sel[k] = v; else delete sel[k]; draw(); }; chips.append(b); };
        mk(tr('Все'), ''); vals.forEach(v => mk(String(v), v)); row.append(chips); fbox.append(row);
      });
      const hasPre = Object.keys(pre).some(k => sel[k] === pre[k]);
      note.innerHTML = ''; if (hasPre || fitOn) { note.append(document.createTextNode('✓ ' + tr('Показаны подходящие к выбранной сборке') + ' ')); const b = el('button', 'pclink', esc(tr('Показать все'))); b.type = 'button'; b.onclick = () => { Object.keys(pre).forEach(k => delete sel[k]); fitOn = false; draw(); }; note.append(b); }
      const text = q.value.trim().toLowerCase();
      const shown = items.filter(i => (!fitOn || i.id === it.model || fit(i)) && Object.keys(sel).every(k => !sel[k] || i[k] === sel[k]) && (!text || (i.n + ' ' + i.sp).toLowerCase().includes(text)));
      if (cheap) shown.sort((a, b) => (priceOf(a) || Infinity) - (priceOf(b) || Infinity));
      list.innerHTML = '';
      if (!shown.length) list.append(el('p', 'empty', esc(tr('Ничего не найдено'))));
      shown.slice(0, 250).forEach(i => {
        const sp = savedPrice(i.id) || refPrice(i.id);
        const b = el('button', 'pcopt' + (it.model === i.id ? ' on' : ''), `<span><b>${esc(i.n)}</b><small>${esc(i.sp)}</small>${STOCKN[STOCK[i.id]] ? `<small class="stk s${Number(STOCK[i.id])}">● ${esc(tr(STOCKN[STOCK[i.id]]))}</small>` : ''}</span>${sp ? `<em>${esc(fmt(num(sp), dec()))} ${esc(cs())}</em>` : ''}`); b.type = 'button';
        b.onclick = () => { close(); onPick(i); }; list.append(b);
      });
    }
    q.oninput = draw; draw();
    document.body.append(ov); document.body.classList.add('pcmodal');
    setTimeout(() => { if (matchMedia('(hover:hover)').matches) q.focus(); }, 50);
  }

  /* ───── готовые сборки и сохранённые сборки ───── */
  const SAVED = 'pc:saved';
  let curView = null;
  const readSaved = () => { try { const d = JSON.parse(localStorage.getItem(SAVED)); return Array.isArray(d) ? d : []; } catch { return []; } };
  const writeSaved = a => { try { localStorage.setItem(SAVED, JSON.stringify(a.slice(0, 20))); } catch { /* ignore */ } };
  const clone = o => JSON.parse(JSON.stringify(o));
  const withState = (snap, fn) => { const old = S; S = snap; try { return fn(); } finally { S = old; } };
  const sumOf = snap => { const sub = snap.items.reduce((a, it) => a + qtyOf(it) * num(it.price), 0); return { sub, total: sub + (snap.vat ? Math.round(sub * VAT * 100) / 10000 : 0) }; };
  const money = (snap, v) => withState(snap, () => `${fmt(v, dec())} ${cs()}`);
  function modal(titleHtml, wide) {
    const ov = el('div', 'pcov'), box = el('div', 'pcpick' + (wide ? ' pcwide' : '')); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    const head = el('div', 'pcph', `<b>${titleHtml}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.onclick = close; head.append(x);
    const body = el('div', 'pcbody'); box.append(head, body); ov.onclick = e => { if (e.target === ov) close(); };
    document.body.append(ov); document.body.classList.add('pcmodal'); return { body, close };
  }
  const reopen = () => { if (curView) { curView.innerHTML = ''; open(curView); } };

  const TEMPLATES = [
    { id: 'office', icon: '🏢', name: 'Офисный', desc: 'Документы, браузер, видеозвонки. Тихий и экономичный, без видеокарты.', ids: ['cpu-5-7600', 'mb-a620-ddr5-matx', 'ram-ddr5-16-5200', 'gpu-integrated', 'ssd-nvme4-512', 'psu-450-80', 'case-matx', 'cooler-боксовый-кулер-в-комплекте-процессора-', 'mon-0', 'kb-2'] },
    { id: 'budget', icon: '💡', name: 'Бюджетный игровой', desc: 'Современные игры в Full HD на средних настройках, недорого.', ids: ['cpu-i3-12100f', 'mb-h610-ddr4-matx', 'ram-ddr4-16-3200', 'gpu-nvidia-geforce-rtx-3050-6', 'ssd-nvme3-512', 'psu-450-80', 'case-matx', 'cooler-боксовый-кулер-в-комплекте-процессора-', 'mon-1', 'kb-0', 'ms-0'] },
    { id: 'gaming', icon: '🎮', name: 'Игровой (оптимальный)', desc: 'Full HD и QHD на высоких настройках, запас на будущее.', ids: ['cpu-5-7500f', 'mb-b650-ddr5-matx', 'ram-ddr5-32-6000', 'gpu-nvidia-geforce-rtx-5060-ti-16', 'ssd-nvme4-1000', 'psu-650-80gold', 'case-atx', 'cooler-башенный-кулер-120-мм', 'mon-3', 'kb-1', 'ms-2'] },
    { id: 'top', icon: '🚀', name: 'Игровой топ', desc: 'QHD и 4K, максимальный FPS, стриминг.', ids: ['cpu-7-9800x3d', 'mb-b650e-ddr5-atx', 'ram-ddr5-32-6000', 'gpu-nvidia-geforce-rtx-5080-16', 'ssd-nvme4-2000', 'psu-850-80gold', 'case-atx', 'cooler-сжо-360-мм', 'mon-7', 'kb-3', 'ms-2'] },
    { id: 'work', icon: '🎬', name: 'Монтаж и 3D (станция)', desc: 'Видеомонтаж, рендер, проектирование: много ядер и памяти.', ids: ['cpu-9-7950x', 'mb-x670e-ddr5-atx', 'ram-ddr5-64-5600', 'gpu-nvidia-geforce-rtx-4070-super-12', 'ssd-nvme4-2000', 'hdd-4000', 'psu-850-80gold', 'case-atx', 'cooler-сжо-360-мм', 'mon-5', 'kb-1', 'ms-1'] },
  ];
  window.PC_TEMPLATES = TEMPLATES;
  function applyTemplate(t) {
    const rows = [];
    t.ids.forEach(id => { const c = C().byId[id]; if (!c) return; rows.push({ id: uid(), type: c.t, model: id, name: c.n, qty: '1', price: savedPrice(id) || refPrice(id) || '', cost: savedCost(id) }); });
    const out = []; START.forEach(tp => { const r = rows.filter(x => x.type === tp); if (r.length) out.push(...r); else out.push({ id: uid(), type: tp, model: '', name: '', qty: '', price: '' }); });
    rows.filter(r => !START.includes(r.type)).forEach(r => out.push(r));
    S.items = out; if (!S.title) S.title = tr(t.name); save(); reopen();
  }
  function openTemplates() {
    const m = modal('🎯 ' + esc(tr('Готовые сборки')), true);
    m.body.append(el('p', 'hint', esc(tr('Выберите готовый набор — комплектующие подставятся сами и уже совместимы. Потом можно заменить любую деталь и ввести цены.'))));
    const list = el('div', 'pctpls'); m.body.append(list);
    TEMPLATES.forEach(t => {
      const parts = t.ids.map(id => C().byId[id]).filter(Boolean), pick = ty => { const c = parts.find(p => p.t === ty); return c ? c.n : ''; };
      const cpu = parts.find(p => p.t === 'cpu'), gpu = parts.find(p => p.t === 'gpu'), watt = cpu ? Math.max(450, Math.ceil((cpu.p + (gpu ? gpu.p : 0) + 80) * 1.3 / 50) * 50) : 0;
      const card = el('div', 'pctpl', `<span class="pctico">${t.icon}</span><div><b>${esc(tr(t.name))}</b><p>${esc(tr(t.desc))}</p><small>🧠 ${esc(pick('cpu'))}<br>🎮 ${esc(pick('gpu') || '')}<br>🧩 ${esc(pick('ram'))} · 💾 ${esc(pick('ssd'))}<br>🔌 ${esc(tr('от'))} ${watt} ${esc(tr('Вт'))}</small></div>`);
      const b = el('button', 'pcbtn pr', esc(tr('Использовать'))); b.type = 'button';
      b.onclick = () => { const filled = S.items.some(it => it.name || num(it.price)); if (filled && !confirm(tr('Заменить текущую сборку выбранным шаблоном? Текущую можно сохранить в «Мои сборки».'))) return; m.close(); applyTemplate(t); };
      card.append(b); list.append(card);
    });
  }

  const BUDGET = [['office', 'Офис и учёба'], ['gaming', 'Игры'], ['work', 'Монтаж, 3D, проектирование']];
  function openBudget() {
    const m = modal('💰 ' + esc(tr('Сборка под бюджет')));
    const price = id => (HIDDEN.has(id) ? 0 : num(savedPrice(id) || refPrice(id)));
    const priced = C().items.filter(i => price(i.id) > 0).length;
    m.body.innerHTML = `<label class="field shf"><span>${esc(tr('Ваш бюджет'))}, ${esc(cs())}</span><input type="text" inputmode="decimal" id="bgs"></label>
      <label class="field shf"><span>${esc(tr('Для чего компьютер'))}</span><select id="bgp">${BUDGET.map(([v, n]) => `<option value="${v}">${esc(tr(n))}</option>`).join('')}</select></label>
      <label class="bgchk"><input type="checkbox" id="bge"> <span>${esc(tr('Добавить монитор, клавиатуру и мышь'))}</span></label>
      <label class="bgchk"${Object.values(STOCK).includes(1) ? '' : ' hidden'}><input type="checkbox" id="bgk"> <span>${esc(tr('Только то, что есть в наличии'))}</span></label>
      <button type="button" class="pcbtn pr shgo" id="bgo">✨ ${esc(tr('Подобрать'))}</button><div id="bgm"></div>
      <p class="shnote">${esc(tr('Подбираются только модели с известной ценой: из каталога администратора или введённые вами раньше.'))} ${esc(tr('Моделей с ценой'))}: ${priced}.</p>`;
    const q = s => m.body.querySelector(s); let budget = '';
    A().groupInput(q('#bgs'), c0 => { budget = c0; }); q('#bgp').value = 'gaming';
    const say = t => { q('#bgm').innerHTML = `<div class="pcmsg warn"><span>⚠</span><span>${esc(t)}</span></div>`; };
    q('#bgo').onclick = () => {
      if (!(num(budget) > 0)) { say(tr('Введите бюджет')); return; }
      const vatK = S.vat ? 1 + VAT / 100 : 1;
      const only = q('#bgk').checked, avail = id => (only ? STOCK[id] === 1 : STOCK[id] !== 3);
      const r = window.PCAuto.build({ items: C().items, price: id => (avail(id) ? price(id) : 0), budget: num(budget) / vatK, purpose: q('#bgp').value, extras: q('#bge').checked, formRank: C().formRank });
      if (!r.ok) { say(r.missing ? tr('Не хватает цен для: ') + r.missing.map(t => tr(typeOf(t).name)).join(', ') : r.min ? `${tr('Бюджета не хватает. Самая дешёвая подходящая сборка стоит')} ${fmt(r.min * vatK, dec())} ${cs()}` : tr('Из моделей с ценой нельзя собрать совместимый компьютер. Добавьте цены другим моделям.')); return; }
      if (S.items.some(it => it.name || num(it.price)) && !confirm(tr('Заменить текущую сборку подобранной? Текущую можно сохранить в «Мои сборки».'))) return;
      m.close(); applyTemplate({ ids: r.ids, name: 'Сборка под бюджет' });
    };
  }

  function openSaved() {
    const m = modal('📁 ' + esc(tr('Мои сборки')), true); const picked = new Set();
    const bar = el('div', 'pcsavebar'); const nm = el('input'); nm.type = 'text'; nm.placeholder = tr('Название сборки'); nm.value = S.title || '';
    const sv = el('button', 'pcbtn pr', '💾 ' + esc(tr('Сохранить текущую'))); sv.type = 'button'; bar.append(nm, sv); m.body.append(bar);
    const list = el('div', 'pcsaved'); m.body.append(list);
    const cmp = el('button', 'pcbtn', '⚖ ' + esc(tr('Сравнить выбранные'))); cmp.type = 'button'; cmp.hidden = true; m.body.append(cmp);
    function draw() {
      const arr = readSaved(); list.innerHTML = ''; cmp.hidden = picked.size < 2;
      if (!arr.length) list.append(el('p', 'hint', esc(tr('Пока нет сохранённых сборок. Нажмите «Сохранить текущую» — сборка останется на устройстве и появится на других при входе в аккаунт.'))));
      arr.forEach(b => {
        const t = sumOf(b.snap), n = b.snap.items.filter(i => i.name || num(i.price)).length;
        const row = el('div', 'pcsrow'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = picked.has(b.id); cb.title = tr('Сравнить');
        cb.onchange = () => { if (cb.checked) { if (picked.size >= 4) { cb.checked = false; return; } picked.add(b.id); } else picked.delete(b.id); cmp.hidden = picked.size < 2; };
        const info = el('div', 'pcsinfo', `<b>${esc(b.name)}</b><small>${esc(new Date(b.ts).toLocaleDateString('ru-RU'))} · ${n} ${esc(tr('поз.'))} · ${esc(money(b.snap, t.total))}</small>`);
        const op = el('button', 'pcbtn pr', esc(tr('Открыть'))); op.type = 'button';
        op.onclick = () => { S = Object.assign(blank(), clone(b.snap)); save(); m.close(); reopen(); };
        const du = el('button', 'pcbtn', '⧉'); du.type = 'button'; du.title = tr('Копия');
        du.onclick = () => { const a = readSaved(); a.unshift({ id: uid(), name: b.name + ' (' + tr('копия') + ')', ts: Date.now(), snap: clone(b.snap) }); writeSaved(a); draw(); };
        const de = el('button', 'pcbtn', '🗑'); de.type = 'button'; de.title = tr('Удалить');
        de.onclick = () => { if (!confirm(tr('Удалить сохранённую сборку?'))) return; writeSaved(readSaved().filter(x => x.id !== b.id)); picked.delete(b.id); draw(); };
        row.append(cb, info, op, du, de); list.append(row);
      });
    }
    sv.onclick = () => { const a = readSaved(); if (a.length >= 20) { alert(tr('Можно хранить до 20 сборок. Удалите ненужные.')); return; } a.unshift({ id: uid(), name: nm.value.trim() || (tr('Сборка') + ' ' + (a.length + 1)), ts: Date.now(), snap: clone(S) }); writeSaved(a); nm.value = ''; draw(); };
    cmp.onclick = () => openCompare(readSaved().filter(b => picked.has(b.id)));
    draw();
  }
  function openCompare(builds) {
    const m = modal('⚖ ' + esc(tr('Сравнение сборок')), true);
    const types = C().types.filter(t => builds.some(b => b.snap.items.some(i => i.type === t.id && (i.name || num(i.price)))));
    const cell = (b, t) => { const its = b.snap.items.filter(i => i.type === t.id && (i.name || num(i.price))); return its.length ? its.map(i => `<div>${esc(i.name || '—')}${qtyOf(i) > 1 ? ' ×' + qtyOf(i) : ''}<small>${num(i.price) ? esc(money(b.snap, qtyOf(i) * num(i.price))) : ''}</small></div>`).join('') : '<span class="mut">—</span>'; };
    const pw = builds.map(b => withState(clone(b.snap), () => analyze()));
    const totals0 = builds.map(b => sumOf(b.snap).total), pos = totals0.filter(x => x > 0), min = pos.length ? Math.min(...pos) : 0;
    let h = `<div class="pccmp"><table><thead><tr><th></th>${builds.map(b => `<th>${esc(b.name)}</th>`).join('')}</tr></thead><tbody>`;
    types.forEach(t => { h += `<tr><th>${esc(t.icon)} ${esc(tr(t.name))}</th>${builds.map(b => `<td>${cell(b, t)}</td>`).join('')}</tr>`; });
    h += `<tr><th>⚡ ${esc(tr('Потребление системы'))}</th>${pw.map(a => `<td>${a.power ? '≈ ' + a.power + ' ' + esc(tr('Вт')) : '—'}</td>`).join('')}</tr>`;
    h += `<tr class="pcmt"><th>${esc(tr('Всего'))}</th>${builds.map((b, i) => `<td><b>${esc(money(b.snap, totals0[i]))}</b>${totals0[i] > 0 && totals0[i] === min && pos.length > 1 ? ' <span class="tag-ok">' + esc(tr('дешевле')) + '</span>' : ''}</td>`).join('')}</tr></tbody></table></div>`;
    m.body.innerHTML = h;
  }

  /* ───── страница ───── */
  function open(view) {
    S = load(); refreshRemote(); curView = view;
    const wrap = el('div', 'pcwrap'); view.append(wrap);
    const main = el('div', 'pcmain'), side = el('div', 'pcside'); wrap.append(main, side);
    const guide = el('div', 'panel pcguide'), dock = el('button', 'pcdock'); dock.type = 'button'; wrap.append(dock);
    const toSummary = () => side.scrollIntoView({ behavior: 'smooth', block: 'start' });
    dock.onclick = toSummary;
    /* когда итог и так на экране, нижняя полоса не нужна */
    if (window.IntersectionObserver) new IntersectionObserver(es => dock.classList.toggle('away', es[es.length - 1].isIntersecting), { rootMargin: '0px 0px -90px 0px' }).observe(side);

    /* основные детали по порядку: от каждой зависит выбор следующих */
    const STEPS = ['cpu', 'mb', 'ram', 'gpu', 'ssd', 'psu', 'case', 'cooler'];
    const chosen = t => S.items.some(it => it.type === t && (it.model || (it.name || '').trim()));
    function choose(it, choice) {
      if (!choice) { it.model = ''; it.manual = true; save(); drawRows(); paintSide(); focusRow(it); return; }
      it.model = choice.id; it.name = choice.n; if (it.qty === '') it.qty = '1'; const sp = savedPrice(choice.id) || refPrice(choice.id); if (sp) it.price = sp; it.cost = savedCost(choice.id); save(); drawRows(); paintSide();
    }
    function focusRow(it) { const r = wrap.querySelector('[data-row="' + it.id + '"]'); if (!r) return; r.scrollIntoView({ block: 'center' }); const i = r.querySelector('.pcname'); if (i) i.focus(); }
    function rowOf(type) {
      let it = S.items.find(x => x.type === type && !x.model && !(x.name || '').trim());
      if (!it) { it = { id: uid(), type, model: '', name: '', qty: '', price: '' }; S.items.push(it); }
      return it;
    }
    function wizard(from, single) {
      let k = from; while (k < STEPS.length && chosen(STEPS[k])) k++;
      if (k >= STEPS.length) { drawRows(); paintSide(); if (!single) toSummary(); return; }
      const it = rowOf(STEPS[k]), next = () => wizard(k + 1);
      openPicker(it, choice => { choose(it, choice); if (choice && !single) next(); }, single ? null : { n: k + 1, total: STEPS.length, skip: next });
    }
    function paintGuide() {
      const done = STEPS.filter(chosen).length, k = STEPS.findIndex(t => !chosen(t));
      guide.innerHTML = `<div class="pcprog"><span>${esc(tr('Основные детали'))}: <b>${done} / ${STEPS.length}</b></span><i><em style="width:${done / STEPS.length * 100}%"></em></i></div>`;
      const row = el('div', 'pcgrow');
      if (k >= 0) {
        const T = typeOf(STEPS[k]), one = el('button', 'pcbtn pr', `${esc(T.icon)} ${esc(tr('Дальше'))}: ${esc(tr(T.name))} →`); one.type = 'button'; one.onclick = () => wizard(k, true);
        const all = el('button', 'pcbtn', '🧭 ' + esc(tr('Собрать по шагам'))); all.type = 'button'; all.onclick = () => wizard(k);
        row.append(one, all);
      } else row.append(el('p', 'pcdone', '✓ ' + esc(tr('Основные детали выбраны. Проверьте совместимость и цены.'))));
      guide.append(row);
    }
    function paintDock(t, a) {
      const bad = a.msgs.filter(m => m.lvl === 'err').length, warn = a.msgs.filter(m => m.lvl === 'warn').length;
      const state = bad ? ['err', '✖ ' + tr('Не подходит') + ': ' + bad] : warn ? ['warn', '⚠ ' + tr('Замечания') + ': ' + warn] : a.has ? ['ok', '✓ ' + tr('Совместимо')] : ['', tr('Выберите детали')];
      dock.innerHTML = `<span><small>${esc(tr(S.vat ? 'Всего с НДС' : 'Всего'))} · ${STEPS.filter(chosen).length}/${STEPS.length}</small><b>${esc(fmt(t.total, dec()))} ${esc(cs())}</b></span><em class="${state[0]}">${esc(state[1])}</em>`;
    }

    const top = el('div', 'panel pctop');
    const mkIn = (label, key, ph, isNum) => { const l = el('label', 'field'); l.append(el('span', '', esc(tr(label)))); const i = el('input'); i.type = 'text'; i.placeholder = tr(ph || ''); i.value = S[key] || ''; if (isNum) { i.inputMode = 'decimal'; A().groupInput(i, c0 => { S[key] = c0; save(); paintSide(); }); } else i.oninput = () => { S[key] = i.value; save(); }; l.append(i); return l; };
    const curL = el('label', 'field'); curL.append(el('span', '', esc(tr('Валюта цен'))));
    const sel = el('select'); [['usd', 'Доллары ($)'], ['uzs', 'Сумы (сум)']].forEach(([v, n]) => { const o = el('option', '', esc(tr(n))); o.value = v; sel.append(o); }); sel.value = S.cur;
    sel.onchange = () => { S.cur = sel.value; save(); drawRows(); paintSide(); rateL.hidden = S.cur !== 'usd'; }; curL.append(sel);
    const rateL = mkIn('Курс, сум за 1 $', 'rate', String(Math.round(rate())), true); rateL.hidden = S.cur !== 'usd';
    top.append(mkIn('Название сборки', 'title', 'Например: Рабочая станция'), curL, rateL);
    const tools = el('div', 'pctools'); const bT = el('button', 'pcbtn', '🎯 ' + esc(tr('Готовые сборки'))), bS = el('button', 'pcbtn', '📁 ' + esc(tr('Мои сборки')) + (readSaved().length ? ' (' + readSaved().length + ')' : '')); bT.type = bS.type = 'button'; bT.onclick = openTemplates; bS.onclick = openSaved; const bB = el('button', 'pcbtn', '💰 ' + esc(tr('Сборка под бюджет'))); bB.type = 'button'; bB.onclick = openBudget; tools.append(bT, bB, bS);
    main.append(guide, tools, top);

    const secMain = el('section'), secExtra = el('section'); main.append(secMain, secExtra);
    const sideBox = el('div', 'panel esttot pcsidebox'); side.append(sideBox);
    const acts = el('div', 'estexp pcacts'); side.append(acts);

    function paintSide() {
      const t = totals(), a = analyze(); sideBox.innerHTML = ''; paintGuide(); paintDock(t, a);
      const line = (l, v, cls) => el('div', 'tl ' + (cls || ''), `<span>${esc(tr(l))}</span><b>${v}</b>`);
      sideBox.append(line('Заполнено', `${t.filled} / ${S.items.length}`), line('Итого', `${esc(fmt(t.sub, dec()))} ${esc(cs())}`));
      const vl = el('label', 'tl chk'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.vat; cb.onchange = () => { S.vat = cb.checked; save(); paintSide(); }; vl.append(cb, el('span', '', esc(tr('Прибавить НДС 12%')))); sideBox.append(vl);
      if (S.vat) sideBox.append(line('НДС', `${esc(fmt(t.vat, dec()))} ${esc(cs())}`));
      sideBox.append(line(S.vat ? 'Всего с НДС' : 'Всего', `${esc(fmt(t.total, dec()))} ${esc(cs())}`, 'grand'));
      if (S.cur === 'usd' && t.total > 0) sideBox.append(line('Итого в сумах', `≈ ${esc(fmt(Math.round(t.uzs), 0))} ${esc(tr('сум'))}`));
      if (!t.filled) sideBox.append(el('div', 'tw', esc(tr('Сборка пуста — введите цены'))));
      paintInst();
      paintProfit();
      const cbox = el('div', 'pccompat'); cbox.append(el('h3', '', esc(tr('Совместимость и мощность'))));
      if (!a.has) cbox.append(el('p', 'hint', esc(tr('Выберите процессор и плату, чтобы проверить совместимость'))));
      if (a.power) cbox.append(el('div', 'pcpow', `<span>${esc(tr('Потребление системы'))}: <b>≈ ${a.power} ${esc(tr('Вт'))}</b> <small>(${esc(tr('ориентир'))})</small></span><span>${esc(tr('Рекомендуемый блок питания'))}: <b>${esc(tr('от'))} ${a.rec} ${esc(tr('Вт'))}</b></span>`));
      a.msgs.sort((x, y) => ({ err: 0, warn: 1, ok: 2 }[x.lvl] - { err: 0, warn: 1, ok: 2 }[y.lvl])).forEach(m => cbox.append(el('div', 'pcmsg ' + m.lvl, `<span>${m.lvl === 'ok' ? '✓' : m.lvl === 'err' ? '✖' : '⚠'}</span><span>${esc(m.lvl === 'ok' ? m.text : tr(m.text))}</span>`)));
      sideBox.append(cbox);
    }

    /* рассрочка: поля перерисовываются вместе с панелью, а при вводе обновляется только результат */
    function paintInst() {
      const wrapI = el('div', 'pcinst'); sideBox.append(wrapI);
      const l = el('label', 'tl chk'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!(S.inst && S.inst.on); l.append(cb, el('span', '', esc(tr('Рассрочка')))); wrapI.append(l);
      cb.onchange = () => { S.inst = Object.assign({ down: pdef().down || '20', months: pdef().months || '12', mark: pdef().mark || '' }, S.inst, { on: cb.checked }); save(); paintSide(); };
      if (!cb.checked) return;
      const grid = el('div', 'pcinstg'), res = el('div', 'pcinstr'); wrapI.append(grid, res);
      const show = () => { const r = window.PCOffer.installment(S.inst, totals().total, dec()); res.innerHTML = r ? `<div class="tl grand"><span>${esc(tr('Платёж в месяц'))}</span><b>${esc(fmt(r.monthly, dec()))} ${esc(cs())}</b></div><div class="tl"><span>${esc(tr('Первый взнос'))}</span><b>${esc(fmt(r.down, dec()))} ${esc(cs())}</b></div><div class="tl"><span>${esc(tr('Всего в рассрочку'))} (${r.months} ${esc(tr('мес.'))})</span><b>${esc(fmt(r.total, dec()))} ${esc(cs())}</b></div>` : ''; };
      [['down', 'Первый взнос, %'], ['months', 'Срок, месяцев'], ['mark', 'Наценка за весь срок, %']].forEach(([k, n]) => { const c = el('label', 'pccell'); const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = S.inst[k] || ''; i.placeholder = '0'; i.onfocus = () => i.select(); i.oninput = () => { S.inst[k] = i.value; save(); show(); }; c.append(el('small', '', esc(tr(n))), i); grid.append(c); });
      show();
    }

    function paintProfit() {
      const wrapP = el('div', 'pcinst'); sideBox.append(wrapP);
      const l = el('label', 'tl chk'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.showCost; l.append(cb, el('span', '', '🔒 ' + esc(tr('Закупка и прибыль (видно только вам)')))); wrapP.append(l);
      cb.onchange = () => { S.showCost = cb.checked; save(); drawRows(); paintSide(); };
      if (!cb.checked) return;
      const p = profit(), line = (n, v, cls) => wrapP.append(el('div', 'tl ' + (cls || ''), `<span>${esc(tr(n))}</span><b>${v}</b>`));
      line('Закупка всего', `${esc(fmt(p.buy, dec()))} ${esc(cs())}`); line('Прибыль', `${esc(fmt(p.gain, dec()))} ${esc(cs())}`, 'grand' + (p.gain < 0 ? ' neg' : '')); line('Маржа', `${esc(fmt(p.margin, 1))} %`);
      if (p.no) line('Без закупочной цены', `${p.no} ${esc(tr('поз.'))}`);
      const bar = el('div', 'pcmark'); const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; if (S.markup == null && pdef().markup) S.markup = pdef().markup; i.value = S.markup || ''; i.placeholder = tr('Наценка, %'); i.oninput = () => { S.markup = i.value; save(); };
      const b = el('button', 'pcbtn', esc(tr('Цены = закупка + наценка'))); b.type = 'button';
      b.onclick = () => { const have = S.items.filter(it => num(it.cost) > 0); if (!have.length) { alert(tr('Сначала введите закупочные цены')); return; } if (have.some(it => num(it.price) > 0) && !confirm(tr('Заменить цены продажи по наценке?'))) return; const k = dec() ? 100 : 1; have.forEach(it => { it.price = String(Math.round(num(it.cost) * (1 + num(S.markup) / 100) * k) / k); if (it.qty === '') it.qty = '1'; savePrice(it.model, it.price); }); save(); drawRows(); paintSide(); };
      bar.append(i, b); wrapP.append(bar);
    }

    function rowFor(it) {
      const T = typeOf(it.type), row = el('div', 'pcitem'), c = cat(it);
      row.dataset.row = it.id;
      const head = el('div', 'pcih'); head.append(el('span', 'pcn', esc(T.icon)), el('b', '', esc(it.custom || tr(T.name))));
      const pick = el('button', 'pcbtn pr', esc(c || it.name ? tr('Изменить') : tr('Выбрать'))); pick.type = 'button';
      const del = el('button', 'erdel', '✕'); del.type = 'button'; del.title = tr('Удалить');
      head.append(pick, del);
      const remove = () => { S.items.splice(S.items.indexOf(it), 1); save(); drawRows(); paintSide(); };
      /* пустая позиция занимает одну строку: страница не растягивается незаполненными карточками */
      if (!c && !it.name && !it.price && !it.cost && !it.custom && !it.manual && !it.qty) {
        row.classList.add('pcempty'); pick.textContent = '＋ ' + tr('Выбрать'); pick.onclick = e => { e.stopPropagation(); openPicker(it, choice => choose(it, choice)); }; del.onclick = e => { e.stopPropagation(); remove(); };
        row.onclick = () => openPicker(it, choice => choose(it, choice)); row.append(head); return row;
      }
      const nm = el('input', 'pcname'); nm.type = 'text'; nm.value = it.name; nm.placeholder = tr('Выберите или введите модель');
      const spec = el('div', 'pcspec', c ? esc(c.sp) : '');
      const g = el('div', 'pcg');
      const mk = (label, node) => { const l = el('label', 'pccell'); l.append(el('small', '', esc(tr(label))), node); return l; };
      const q = el('input'); q.type = 'text'; q.inputMode = 'decimal'; q.value = it.qty; q.placeholder = '1'; q.onfocus = () => q.select();
      const p = el('input'); p.type = 'text'; p.inputMode = 'decimal'; p.value = it.price; p.placeholder = '0'; p.onfocus = () => p.select();
      const sm = el('div', 'pcsumcell'); const paint = () => { const v = rowSum(it); sm.innerHTML = `<small>${esc(tr('Сумма'))}, ${esc(cs())}</small><b>${v ? esc(fmt(v, dec())) : '—'}</b>`; };
      A().groupInput(q, c0 => { it.qty = c0; save(); paint(); paintSide(); }); A().groupInput(p, c0 => { it.price = c0; savePrice(it.model, c0); save(); paint(); paintSide(); });
      g.append(mk('Кол-во', q), mk('Цена', p), sm);
      nm.oninput = () => { it.name = nm.value; if (it.model && (!c || nm.value !== c.n)) { /* название изменено вручную — привязка к каталогу остаётся для проверки совместимости */ } save(); };
      pick.onclick = () => openPicker(it, choice => choose(it, choice));
      del.onclick = remove;
      paint(); row.append(head, nm, spec, g);
      if (S.showCost) { const c0 = el('input'); c0.type = 'text'; c0.inputMode = 'decimal'; c0.value = it.cost || ''; c0.placeholder = '0'; c0.onfocus = () => c0.select(); A().groupInput(c0, v => { it.cost = v; saveCost(it.model, v); save(); paintSide(); }); const cw = el('label', 'pccost'); cw.append(el('small', '', '🔒 ' + esc(tr('Закупка')) + ', ' + esc(cs())), c0); row.append(cw); }
      return row;
    }
    function section(host, group, title) {
      host.innerHTML = ''; host.append(el('h2', 'cat plain', esc(tr(title))));
      const wrapList = el('div', 'pclist');
      S.items.filter(it => typeOf(it.type).g === group).forEach(it => wrapList.append(rowFor(it)));
      host.append(wrapList);
      const bar = el('div', 'pcaddbar'); bar.append(el('small', '', esc(tr('＋ Добавить')) + ':'));
      C().types.filter(t => t.g === group).forEach(t => { const b = el('button', 'chip', `${esc(t.icon)} ${esc(tr(t.name))}`); b.type = 'button'; b.onclick = () => { const row = { id: uid(), type: t.id, model: '', name: '', qty: '', price: '' }; let at = -1; S.items.forEach((x, i) => { if (x.type === t.id) at = i; }); if (at < 0) S.items.forEach((x, i) => { if (typeOf(x.type).g === group) at = i; }); S.items.splice(at + 1, 0, row); save(); drawRows(); paintSide(); openPicker(row, choice => choose(row, choice)); }; bar.append(b); });
      host.append(bar);
    }
    function drawRows() { section(secMain, 'main', 'Основные комплектующие'); section(secExtra, 'extra', 'Периферия и прочее'); }

    const bx = el('button', 'estbtn pr', '⬇ ' + esc(tr('Скачать Excel'))); bx.type = 'button'; bx.onclick = () => downloadXlsx();
    const bp = el('button', 'estbtn', '🖨 ' + esc(tr('PDF / Печать'))); bp.type = 'button'; bp.onclick = () => output('print');
    const bt = el('button', 'estbtn', '✈️ ' + esc(tr('PDF клиенту'))); bt.type = 'button'; bt.onclick = () => { if (!usable().length) { alert(tr('Сборка пуста — введите цены')); return; } output('send'); };
    const bh = el('a', 'estbtn', '🗂️ ' + esc(tr('История документов'))); bh.href = '#/documents';
    const bk = el('button', 'estbtn', '📄 ' + esc(tr('Коммерческое предложение'))); bk.type = 'button';
    bk.onclick = () => { if (!usable().length) { alert(tr('Сборка пуста — введите цены')); return; } window.PCOffer.open(S.kp, k => { S.kp = k; save(); }, offerData); };
    const bd = el('button', 'estbtn', '🧾 ' + esc(tr('Счёт, накладная, гарантия'))); bd.type = 'button';
    bd.onclick = () => { if (!usable().length) { alert(tr('Сборка пуста — введите цены')); return; } window.PCDocs.open(S.docs, f => { S.docs = f; save(); }, offerData()); };
    acts.append(bx, bp, bt, bk, bd, bh);
    { const bs = el('button', 'estbtn', '↗ ' + esc(tr('Поделиться'))); bs.type = 'button'; bs.onclick = () => shareLink(); acts.append(bs); }
    const bc = el('button', 'estbtn danger', esc(tr('Очистить сборку'))); bc.type = 'button';
    bc.onclick = () => { if (!confirm(tr('Очистить сборку?'))) return; const keep = { cur: S.cur, rate: S.rate }; S = Object.assign(blank(), keep); save(); view.innerHTML = ''; window.dispatchEvent(new HashChangeEvent('hashchange')); };
    acts.append(bc);
    drawRows(); paintSide();
  }

  /* ───── экспорт ───── */
  const label = it => it.custom || tr(typeOf(it.type).name);
  const specOf = it => { const c = cat(it); return c ? c.sp : ''; };
  const dateStr = () => new Date().toLocaleDateString('ru-RU');
  const usable = () => S.items.filter(it => it.name || rowSum(it) > 0);
  const instNow = () => window.PCOffer.installment(S.inst, totals().total, dec());
  const instText = i => `${tr('Первый взнос')} ${fmt(i.down, dec())} ${cs()}, ${i.months} ${tr('мес.')} × ${fmt(i.monthly, dec())} ${cs()} = ${fmt(i.total, dec())} ${cs()}`;
  function offerData() {
    const t = totals();
    return {
      title: S.title, cur: S.cur, rate: rate(), src: { t: 'pc', state: clone(S) }, profit: (g => ({ base: g.sell, cost: g.buy, nocost: g.no }))(profit()), items: usable().map(it => ({ id: it.id, lb: label(it), nm: it.name, sp: specOf(it), q: qtyOf(it), p: num(it.price), sum: rowSum(it) })),
      money: v => `${fmt(v, dec())} ${cs()}`, sub: t.sub, vat: S.vat, vatSum: t.vat, total: t.total, uzs: S.cur === 'usd' && t.total > 0 ? `${fmt(Math.round(t.uzs), 0)} ${tr('сум')} (${fmt(rate(), 0)})` : '', inst: instNow(),
    };
  }
  /* how: 'print' или 'send' */
  function output(how) {
    const t = totals(), inst = instNow();
    const m = {
      kind: 'pcb', file: 'pc-build-' + new Date().toISOString().slice(0, 10), title: tr('Конфигуратор ПК') + (S.title ? ': ' + S.title : ''), head: 'full', stamp: false, meta: [[tr('Дата'), dateStr()]],
      cols: [{ h: '№', w: 5 }, { h: tr('Комплектующее'), w: 19 }, { h: tr('Модель / название'), w: 38 }, { h: tr('Кол-во'), w: 9, r: 1 }, { h: `${tr('Цена')}, ${cs()}`, w: 14, r: 1 }, { h: `${tr('Сумма')}, ${cs()}`, w: 15, r: 1 }],
      rows: usable().map((it, i) => [String(i + 1), label(it), { t: it.name || '', b: 1, d: specOf(it) }, qtyOf(it) ? fmt(qtyOf(it), 2) : '', num(it.price) ? fmt(num(it.price), dec()) : '—', rowSum(it) ? fmt(rowSum(it), dec()) : '—']),
      totals: [{ l: tr('Итого'), v: `${fmt(t.sub, dec())} ${cs()}` }, ...(S.vat ? [{ l: `${tr('НДС')} ${VAT}%`, v: `${fmt(t.vat, dec())} ${cs()}` }] : []), { l: tr(S.vat ? 'Всего с НДС' : 'Всего'), v: `${fmt(t.total, dec())} ${cs()}`, big: 1 }],
      approx: S.cur === 'usd' && t.total > 0 ? `≈ ${fmt(Math.round(t.uzs), 0)} ${tr('сум')} (${fmt(rate(), 0)})` : '', notes: inst ? [[tr('Рассрочка'), instText(inst)]] : [],
    };
    if (how === 'send') window.DocFile.send(m); else window.DocFile.print(m);
  }
  function buildXlsx() {
    const X = window.Estimate && window.Estimate._x; if (!X) return null;
    const t = totals(), xe = X.xe; let r = 0; const rows = [];
    const Sx = (c, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    const Nx = (c, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
    const Fx = (c, f, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''}><f>${f}</f><v>${v}</v></c>`;
    const push = cells => rows.push(`<row r="${r}">${cells.join('')}</row>`);
    r++; push([Sx('A', tr('Конфигуратор ПК') + (S.title ? ': ' + S.title : ''), 6)]);
    r++; push([Sx('A', tr('Дата') + ': ' + dateStr() + '   ' + tr('Валюта цен') + ': ' + cs(), 0)]);
    r += 2; push(['№', tr('Комплектующее'), tr('Модель / название'), tr('Характеристики'), tr('Кол-во'), tr('Цена') + ', ' + cs(), tr('Сумма') + ', ' + cs()].map((h, i) => Sx(String.fromCharCode(65 + i), h, 4)));
    const firstRow = r + 1, list = usable();
    list.forEach((it, i) => { r++; const q = qtyOf(it), p = num(it.price); push([Nx('A', i + 1, 0), Sx('B', label(it), 7), Sx('C', it.name, 7), Sx('D', specOf(it), 7), Nx('E', q, 3), Nx('F', p, 2), Fx('G', `E${r}*F${r}`, q * p, 2)]); });
    const last = r; r += 2; const sub = r; push([Sx('C', tr('Итого'), 1), Fx('G', `SUM(G${firstRow}:G${last})`, t.sub, 5)]);
    if (S.vat) { r++; push([Sx('C', tr('НДС') + ' ' + VAT + '%', 0), Fx('G', `ROUND(G${sub}*${VAT}/100,2)`, t.vat, 2)]); r++; push([Sx('C', tr('Всего с НДС'), 1), Fx('G', `G${sub}+G${r - 1}`, t.total, 5)]); }
    if (S.cur === 'usd' && t.total > 0) { r++; push([Sx('C', tr('Итого в сумах') + ' (' + fmt(rate(), 0) + ')', 0), Nx('G', Math.round(t.uzs), 2)]); }
    if (instNow()) { r += 2; push([Sx('B', tr('Рассрочка'), 1), Sx('C', instText(instNow()), 0)]); }
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="5" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="3" width="42" customWidth="1"/><col min="4" max="4" width="38" customWidth="1"/><col min="5" max="5" width="9" customWidth="1"/><col min="6" max="6" width="14" customWidth="1"/><col min="7" max="7" width="16" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
    return X.zip(sheet, tr('Конфигуратор ПК'));
  }
  const fileName = () => 'pc-build-' + new Date().toISOString().slice(0, 10) + '.xlsx';
  function downloadXlsx() { const b = buildXlsx(); if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fileName(); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  /* публичная страница со сборкой: данные уходят на сервер только когда пользователь сам нажал «Поделиться» */
  function sharePayload() {
    const t = totals(), a = analyze(), L = {};
    ['Всего', 'Всего с НДС', 'Итого', 'НДС', 'Итого в сумах', 'Потребление системы', 'Рекомендуемый блок питания', 'от', 'Вт', 'ориентир', 'Совместимость и мощность', 'Печать / PDF', 'Составлено в приложении «Калькулятор»', 'Комплектующие', 'не выбрано', 'Копировать ссылку', 'Ссылка скопирована', 'Открыть в приложении', 'Конфигуратор ПК'].forEach(k => { L[k] = tr(k); });
    const ru = { 'Всего': 'grand', 'Всего с НДС': 'grandVat', 'Итого': 'subtotal', 'НДС': 'vat', 'Итого в сумах': 'uzs', 'Потребление системы': 'power', 'Рекомендуемый блок питания': 'rec', 'от': 'from', 'Вт': 'w', 'ориентир': 'hintW', 'Совместимость и мощность': 'compat', 'Печать / PDF': 'print', 'Составлено в приложении «Калькулятор»': 'made', 'Комплектующие': 'parts', 'не выбрано': 'empty', 'Копировать ссылку': 'copy', 'Ссылка скопирована': 'copied', 'Открыть в приложении': 'open', 'Конфигуратор ПК': 'title' };
    const LL = {}; Object.keys(ru).forEach(k => { if (A().lang() === 'ru' || L[k] !== k) LL[ru[k]] = L[k]; }); LL.sum_cur = tr('сум');
    return {
      lang: A().lang(), title: S.title, date: dateStr(), cur: cs(), rate: S.cur === 'usd' ? rate() : 0, vat: !!S.vat, dec: dec(),
      sub: t.sub, vatSum: t.vat, total: t.total, uzs: Math.round(t.uzs), power: a.power, rec: a.rec, inst: instNow(), offer: window.PCOffer.offerOf(S.kp),
      msgs: a.msgs.slice().sort((x, y) => ({ err: 0, warn: 1, ok: 2 }[x.lvl] - { err: 0, warn: 1, ok: 2 }[y.lvl])).map(m => ({ l: m.lvl, t: m.lvl === 'ok' ? m.text : tr(m.text) })),
      items: usable().map(it => ({ ic: typeOf(it.type).icon, lb: label(it), nm: it.name, sp: specOf(it), q: qtyOf(it), p: num(it.price), sum: rowSum(it) })), L: LL,
    };
  }
  function shareLink() { const p = sharePayload(); if (!p.items.length) { alert(tr('Сборка пуста — введите цены')); return; } window.Share.open(p, (S.title ? S.title + ' — ' : '') + tr('Конфигуратор ПК'), 'pc'); }

  window.PCBuild = { open, _state: () => S, _totals: totals, _analyze: analyze, _buildXlsx: buildXlsx, reload: () => { S = load(); } };
})();
