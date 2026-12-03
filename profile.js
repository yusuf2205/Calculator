/* Профиль продавца: реквизиты и условия, которые сами подставляются в коммерческое предложение, счета, смету и гарантию.
   Здесь же меню личных разделов и резервная копия данных. Работает и без входа; после входа синхронизируется. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => (A() ? A().tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const SKEY = 'seller:v1';
  const BACKUP = /^(estimate:v1|pc:v1|pc:prices|pc:costs|pc:saved|seller:v1|seller:img|cl:[\w-]{1,40}|jr:[\w-]{1,40}|pi:[\w-]{1,40}|msg:v1|dt:v1|dt:hw|v2:[\w-]{1,60}|hist2:[\w-]{1,60}|order:[\w:-]{1,70}|estPrice:[\w-]{1,60}|lang|theme|hist)$/;
  const read = () => { try { const d = JSON.parse(localStorage.getItem(SKEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const write = d => { try { localStorage.setItem(SKEY, JSON.stringify(d)); return true; } catch { return false; } };
  const defaults = () => read().def || {};

  const SELLER = [['n', 'Ваша компания или имя', 80], ['ph', 'Телефон или @telegram', 60], ['tg', 'Telegram', 60], ['mail', 'Эл. почта', 80], ['web', 'Сайт', 80], ['addr', 'Адрес', 120], ['dir', 'Руководитель (Ф. И. О.)', 80], ['acct', 'Бухгалтер (Ф. И. О.)', 80]];
  const BANK = [['inn', 'ИНН', 20], ['acc', 'Расчётный счёт', 30], ['bank', 'Банк', 80], ['mfo', 'МФО', 10]];
  const OFFER = [['days', 'Цены действуют, дней', 3, '7'], ['warranty', 'Гарантия', 80, 'Например: 12 месяцев'], ['delivery', 'Доставка', 160, 'Например: по городу бесплатно'], ['payment', 'Порядок оплаты', 160, 'Например: предоплата 50%'], ['note', 'Примечание', 200, 'Например: доставка и сборка бесплатно']];
  const MONEY = [['markup', 'Наценка на закупку, %', 6, '15'], ['down', 'Рассрочка: первый взнос, %', 6, '20'], ['months', 'Рассрочка: срок, месяцев', 3, '12'], ['mark', 'Рассрочка: наценка за весь срок, %', 6, '0'], ['wmonths', 'Гарантийный талон: срок, месяцев', 3, '12']];

  const filled = s => { const d = s.def || {}, all = [s.n, s.ph, s.addr, s.inn, s.acc, s.bank, s.mfo, s.logo, d.warranty, d.payment]; return Math.round(all.filter(x => String(x || '').trim()).length / all.length * 100); };
  const contacts = s => [s.ph, s.tg, s.mail, s.web, s.addr].map(x => String(x || '').trim()).filter(Boolean);
  /* шапка печатных документов: логотип слева, продавец и контакты справа */
  const header = (s, req) => (s.n || s.logo ? `<div class="kph">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<span></span>'}<div><b>${esc(s.n)}</b>${contacts(s).map(x => `<div>${esc(x)}</div>`).join('')}${req && s.inn ? `<div>${esc(tr('ИНН'))} ${esc(s.inn)}</div>` : ''}</div></div>` : '');

  /* ───── меню личных разделов ───── */
  function menu(user) {
    const items = [
      ['#/profile', '🏢', 'Профиль продавца', 'Реквизиты, логотип и условия для КП, счетов и смет'],
      ['#/pc-build', '🖥️', 'Конфигуратор ПК', 'Сборки, коммерческое предложение, документы'],
      ['#/estimate', '🧾', 'Смета', 'Позиции, итог с НДС, Excel и PDF'],
      ['#/documents', '🗂️', 'Документы и оплаты', 'История, номера, отметки об оплате'],
      ['#/clients', '👥', 'Клиенты', 'База с реквизитами для счетов и предложений'],
      ['#/documents/report', '📈', 'Отчёт по продажам', 'Выручка и прибыль по месяцам'],
      user && ['#/my', '📂', 'Мои ссылки и заявки', 'Кто открыл ваши ссылки и кто оставил заявку'],
      ['#/dt-report', '🩺', 'Проверка устройства', 'Тесты и отчёт для б/у техники'],
      ['#/profile/backup', '💾', 'Резервная копия', 'Сохранить все данные в файл и восстановить'],
      user && user.admin && ['/admin.html', '🛠️', 'Админ-панель', 'Статистика, каталог и цены'],
    ].filter(Boolean);
    const g = el('div', 'pfmenu');
    items.forEach(([href, ic, name, desc]) => { const a = el('a', 'pfitem', `<span class="ico" style="--c:#6366f1" aria-hidden="true">${ic}</span><span><b>${esc(tr(name))}</b><small>${esc(tr(desc))}</small></span>`); a.href = href; g.append(a); });
    return g;
  }

  /* ───── резервная копия ───── */
  const collect = () => { const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (BACKUP.test(k)) data[k] = localStorage.getItem(k); } return { toppro: 'backup', t: new Date().toISOString(), data }; };
  function parseBackup(text) {
    let d; try { d = JSON.parse(text); } catch { return null; }
    if (!d || d.toppro !== 'backup' || !d.data || typeof d.data !== 'object') return null;
    const out = Object.entries(d.data).filter(([k, v]) => BACKUP.test(k) && typeof v === 'string' && v.length <= 200000);
    return out.length ? out : null;
  }

  function open(view, tab) {
    document.title = tr('Профиль продавца') + ' — ' + tr('Калькулятор'); view.innerHTML = '';
    const back = el('a', 'back', tr('← Аккаунт')); back.href = '#/account';
    const head = el('div', 'head', `<span class="ico big" style="--c:#6366f1" aria-hidden="true">🏢</span><div><h1>${esc(tr('Профиль продавца'))}</h1><p class="sub">${esc(tr('Заполните один раз — подставится в предложения, счета, смету и гарантию'))}</p></div>`);
    const box = el('div', 'pfbox'); view.append(back, head, box);

    const bar = el('div', 'panel pfbar'), saved = el('span', 'pfsaved');
    const paint = () => { const p = filled(read()); bar.innerHTML = `<div><b>${esc(tr('Профиль заполнен на'))} ${p}%</b><div class="pfline"><i style="width:${p}%"></i></div></div>`; bar.append(saved); };
    let timer = null;
    const store = (key, value, def) => {
      const s = read(); if (def) s.def = Object.assign({}, s.def, { [key]: value }); else s[key] = value;
      const ok = write(s); paint(); saved.textContent = tr(ok ? '✓ Сохранено' : 'Не удалось сохранить: память браузера переполнена'); clearTimeout(timer); timer = setTimeout(() => { saved.textContent = ''; }, 2500);
    };
    const section = (title, hint) => { const p = el('section', 'panel pfsec', `<h2>${esc(tr(title))}</h2>${hint ? `<p class="hint">${esc(tr(hint))}</p>` : ''}`); box.append(p); return p; };
    const grid = (p, list, def) => {
      const g = el('div', 'pfgrid'); const s = read();
      list.forEach(([k, label, max, ph]) => { const l = el('label', 'field', `<span>${esc(tr(label))}</span>`), i = el('input'); i.type = 'text'; i.maxLength = max; i.name = k; i.value = (def ? (s.def || {})[k] : s[k]) || ''; if (ph) i.placeholder = tr(ph); i.oninput = () => store(k, i.value.trim(), def); l.append(i); g.append(l); });
      p.append(g);
    };
    paint(); box.append(bar);

    const p1 = section('Продавец и контакты'); grid(p1, SELLER);
    const logoBox = el('div', 'kplogo'), file = el('input'); file.type = 'file'; file.accept = 'image/*';
    const drawLogo = () => { logoBox.innerHTML = ''; const s = read(); if (!s.logo) return; const i = el('img'); i.src = s.logo; i.alt = ''; const b = el('button', 'pclink', esc(tr('Убрать логотип'))); b.type = 'button'; b.onclick = () => { store('logo', ''); file.value = ''; drawLogo(); }; logoBox.append(i, b); };
    file.onchange = () => { const f = file.files[0]; if (f) window.PCOffer.shrinkLogo(f).then(d => { store('logo', d); drawLogo(); }).catch(() => alert(tr('Не удалось прочитать картинку'))); };
    const fl = el('label', 'field', `<span>${esc(tr('Логотип (необязательно)'))}</span>`); fl.append(file); p1.append(fl, logoBox); drawLogo();

    const ps = section('Печать, подпись и QR-код', 'Сфотографируйте печать и подпись на белом листе: белый фон уберётся сам. Они ставятся в предложение, счёт, накладную и гарантию.');
    const pg = el('div', 'pfgrid'); ps.append(pg);
    [['stamp', 'Печать (картинка)', 340], ['sign', 'Подпись (картинка)', 360]].forEach(([key, label, side]) => {
      const l = el('label', 'field', `<span>${esc(tr(label))}</span>`), i = el('input'), prev = el('div', 'kplogo pfstamp'); i.type = 'file'; i.accept = 'image/*';
      const draw = () => { prev.innerHTML = ''; const src = window.DocFile.images()[key]; if (!src) return; const im = el('img'); im.src = src; im.alt = ''; const b = el('button', 'pclink', esc(tr('Убрать'))); b.type = 'button'; b.onclick = () => { window.DocFile.saveImage(key, ''); i.value = ''; draw(); }; prev.append(im, b); };
      i.onchange = () => { const f = i.files[0]; if (f) cutBackground(f, side).then(d => { const ok = window.DocFile.saveImage(key, d); saved.textContent = tr(ok ? '✓ Сохранено' : 'Не удалось сохранить: память браузера переполнена'); draw(); }).catch(() => alert(tr('Не удалось прочитать картинку'))); };
      l.append(i); const w = el('div'); w.append(l, prev); pg.append(w); draw();
    });
    const ql = el('label', 'bgchk', `<input type="checkbox"> <span>${esc(tr('QR-коды внизу документов: ваш Telegram (или сайт) и toppro.uz'))}</span>`), qc = ql.querySelector('input'); qc.checked = !defaults().noqr; qc.onchange = () => store('noqr', !qc.checked, true); ps.append(ql);

    const p2 = section('Банковские реквизиты', 'Нужны для счёта на оплату и накладной.'); grid(p2, BANK);
    const p3 = section('Условия коммерческого предложения', 'Подставляются в каждое новое предложение. В самом предложении их можно изменить.'); grid(p3, OFFER, true);
    const pv = el('button', 'pcbtn pr', '👁 ' + esc(tr('Посмотреть пример предложения'))); pv.type = 'button'; pv.onclick = sample; p3.append(pv);
    const p4 = section('Расчёты по умолчанию'); grid(p4, MONEY, true);
    const l = el('label', 'field', `<span>${esc(tr('Условия гарантии для талона'))}</span>`), ta = el('textarea'); ta.rows = 3; ta.maxLength = 600; ta.value = defaults().wterms || ''; ta.placeholder = tr('Пусто — стандартный текст'); ta.oninput = () => store('wterms', ta.value.trim(), true); l.append(ta); p4.append(l);
    const vl = el('label', 'bgchk', `<input type="checkbox"> <span>${esc(tr('В новых сборках прибавлять НДС 12%'))}</span>`), vc = vl.querySelector('input'); vc.checked = !!defaults().vat; vc.onchange = () => store('vat', vc.checked, true); p4.append(vl);

    const p5 = section('Резервная копия', 'Профиль, сметы, сборки, цены, история и настройки в одном файле. Закупочные цены тоже попадают в файл — не передавайте его посторонним.');
    const msg = el('p', 'err'), inp = el('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.hidden = true;
    const dl = el('button', 'pcbtn pr', '⬇ ' + esc(tr('Скачать копию'))); dl.type = 'button';
    dl.onclick = () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(collect())], { type: 'application/json' })); a.download = 'kalkulyator-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
    const up = el('button', 'pcbtn', '⬆ ' + esc(tr('Восстановить из файла'))); up.type = 'button'; up.onclick = () => inp.click();
    inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (!f) return; msg.textContent = ''; const list = f.size < 2e7 ? parseBackup(await f.text()) : null; if (!list) { msg.textContent = tr('Это не файл резервной копии этого приложения.'); return; } if (!confirm(tr('Заменить данные на этом устройстве данными из файла?'))) return; try { list.forEach(([k, v]) => localStorage.setItem(k, v)); } catch { msg.textContent = tr('Не удалось сохранить: память браузера переполнена'); return; } location.reload(); };
    const row = el('div', 'dtrow'); row.append(dl, up, inp); p5.append(row, msg);
    if (tab === 'backup') setTimeout(() => p5.scrollIntoView({ block: 'start' }), 50);
  }

  /* белый и светло-серый фон делаем прозрачным, обрезаем пустые поля и уменьшаем картинку, чтобы она помещалась в хранилище */
  function cutBackground(file, side) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height), box = clearLight(d.data, c.width, c.height);
        if (!box) return rej(new Error('empty'));
        g.putImageData(d, 0, 0);
        for (let max = side; max >= 100; max = Math.round(max * .8)) {
          const z = Math.min(1, max / Math.max(box.w, box.h)), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(box.w * z)); o.height = Math.max(1, Math.round(box.h * z));
          o.getContext('2d').drawImage(c, box.x, box.y, box.w, box.h, 0, 0, o.width, o.height);
          const out = o.toDataURL('image/png'); if (out.length <= 85000) return res(out);
        }
        rej(new Error('big'));
      };
      img.src = url;
    });
  }
  /* px — RGBA; фон определяется по яркости самого светлого большинства точек; возвращает рамку видимой части или null */
  function clearLight(px, w, h) {
    const hist = new Array(256).fill(0), lum = i => Math.round(px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11);
    let solid = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { hist[lum(i)]++; solid++; }
    let seen = 0, paper = 255; for (let v = 255; v >= 0; v--) { seen += hist[v]; if (seen >= solid * .3) { paper = v; break; } }
    const clean = Math.max(150, paper - 28), ink = clean - 45;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, v = lum(i), colour = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
      if (colour < 45) { if (v >= clean) px[i + 3] = 0; else if (v > ink) px[i + 3] = Math.round(px[i + 3] * (clean - v) / (clean - ink)); }
      if (px[i + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /* пример предложения с вымышленной позицией, чтобы увидеть шапку и условия */
  function sample() {
    const d = defaults(), money = v => v + ' $', inst = window.PCOffer.installment({ on: true, down: d.down || '20', months: d.months || '12', mark: d.mark || '' }, 500, 2);
    window.PCOffer.print(read(), { client: tr('Пример заказчика'), days: d.days || '7', warranty: d.warranty || '', note: d.note || '' }, { sample: true, title: tr('образец'), items: [{ lb: tr('Процессор'), nm: tr('Пример позиции'), q: 1, p: 500, sum: 500 }], money, sub: 500, vat: false, vatSum: 0, total: 500, inst });
  }

  window.Profile = { open, menu, read, defaults, header, filled, parseBackup, collect, clearLight };

  Object.assign(window.UZ || (window.UZ = {}), {
    'История, номера, отметки об оплате': 'Tarix, raqamlar, to‘lov belgilari', 'База с реквизитами для счетов и предложений': 'Hisob va takliflar uchun rekvizitli baza', 'Выручка и прибыль по месяцам': 'Oyma-oy tushum va foyda',
    'Печать, подпись и QR-код': 'Muhr, imzo va QR-kod', 'Сфотографируйте печать и подпись на белом листе: белый фон уберётся сам. Они ставятся в предложение, счёт, накладную и гарантию.': 'Muhr va imzoni oq qog‘ozda suratga oling: oq fon o‘zi olib tashlanadi. Ular taklif, hisob, yuk xati va kafolatga qo‘yiladi.', 'Печать (картинка)': 'Muhr (rasm)', 'Подпись (картинка)': 'Imzo (rasm)', 'Убрать': 'Olib tashlash', 'QR-коды внизу документов: ваш Telegram (или сайт) и toppro.uz': 'Hujjat pastida QR-kodlar: Telegramingiz (yoki saytingiz) va toppro.uz',
    'Профиль продавца': 'Sotuvchi profili', 'Реквизиты, логотип и условия для КП, счетов и смет': 'Taklif, hisob va smeta uchun rekvizitlar, logotip va shartlar', 'Сборки, коммерческое предложение, документы': 'Yig‘malar, tijorat taklifi, hujjatlar', 'Позиции, итог с НДС, Excel и PDF': 'Pozitsiyalar, QQS bilan jami, Excel va PDF', 'Проверка устройства': 'Qurilma tekshiruvi', 'Тесты и отчёт для б/у техники': 'Ishlatilgan texnika uchun testlar va hisobot', 'Резервная копия': 'Zaxira nusxa', 'Сохранить все данные в файл и восстановить': 'Barcha ma’lumotlarni faylga saqlash va tiklash', 'Статистика, каталог и цены': 'Statistika, katalog va narxlar', 'Админ-панель': 'Admin panel',
    '← Аккаунт': '← Akkaunt', 'Заполните один раз — подставится в предложения, счета, смету и гарантию': 'Bir marta to‘ldiring — takliflar, hisoblar, smeta va kafolatga qo‘yiladi', 'Профиль заполнен на': 'Profil to‘ldirilgan:', '✓ Сохранено': '✓ Saqlandi', 'Не удалось сохранить: память браузера переполнена': 'Saqlab bo‘lmadi: brauzer xotirasi to‘lgan',
    'Продавец и контакты': 'Sotuvchi va kontaktlar', 'Эл. почта': 'E-pochta', 'Сайт': 'Sayt', 'Руководитель (Ф. И. О.)': 'Rahbar (F. I. Sh.)', 'Бухгалтер (Ф. И. О.)': 'Buxgalter (F. I. Sh.)', 'Банковские реквизиты': 'Bank rekvizitlari', 'Нужны для счёта на оплату и накладной.': 'To‘lov hisobi va yuk xati uchun kerak.',
    'Условия коммерческого предложения': 'Tijorat taklifi shartlari', 'Подставляются в каждое новое предложение. В самом предложении их можно изменить.': 'Har bir yangi taklifga qo‘yiladi. Taklifning o‘zida o‘zgartirish mumkin.', 'Доставка': 'Yetkazib berish', 'Например: по городу бесплатно': 'Masalan: shahar bo‘ylab bepul', 'Порядок оплаты': 'To‘lov tartibi', 'Например: предоплата 50%': 'Masalan: 50% oldindan to‘lov', 'Посмотреть пример предложения': 'Taklif namunasini ko‘rish', 'Пример заказчика': 'Buyurtmachi namunasi', 'образец': 'namuna', 'Пример позиции': 'Pozitsiya namunasi',
    'Расчёты по умолчанию': 'Standart hisob-kitoblar', 'Наценка на закупку, %': 'Xarid narxiga ustama, %', 'Рассрочка: первый взнос, %': 'Bo‘lib to‘lash: boshlang‘ich to‘lov, %', 'Рассрочка: срок, месяцев': 'Bo‘lib to‘lash: muddat, oy', 'Рассрочка: наценка за весь срок, %': 'Bo‘lib to‘lash: butun muddat uchun ustama, %', 'Гарантийный талон: срок, месяцев': 'Kafolat taloni: muddat, oy', 'Условия гарантии для талона': 'Talon uchun kafolat shartlari', 'Пусто — стандартный текст': 'Bo‘sh — standart matn', 'В новых сборках прибавлять НДС 12%': 'Yangi yig‘malarda QQS 12% qo‘shilsin',
    'Профиль, сметы, сборки, цены, история и настройки в одном файле. Закупочные цены тоже попадают в файл — не передавайте его посторонним.': 'Profil, smetalar, yig‘malar, narxlar, tarix va sozlamalar bitta faylda. Xarid narxlari ham faylga tushadi — begonalarga bermang.', 'Скачать копию': 'Nusxani yuklab olish', 'Восстановить из файла': 'Fayldan tiklash', 'Это не файл резервной копии этого приложения.': 'Bu ushbu ilovaning zaxira fayli emas.', 'Заменить данные на этом устройстве данными из файла?': 'Ushbu qurilmadagi ma’lumotlar fayldagi bilan almashtirilsinmi?',
  });
})();
