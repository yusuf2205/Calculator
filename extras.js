/* Две служебные страницы: «Работа без интернета» (заранее скачать библиотеки) и «Сообщить об ошибке». */
(function () {
  const K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;

  /* ───── работа без интернета ───── */
  const CACHE = 'calc-lib-v1', J = 'https://cdn.jsdelivr.net/npm/';
  const fonts = ['FoxitDingbats.pfb', 'FoxitFixed.pfb', 'FoxitFixedBold.pfb', 'FoxitFixedBoldItalic.pfb', 'FoxitFixedItalic.pfb', 'FoxitSerif.pfb', 'FoxitSerifBold.pfb', 'FoxitSerifBoldItalic.pfb', 'FoxitSerifItalic.pfb', 'FoxitSymbol.pfb', 'LiberationSans-Bold.ttf', 'LiberationSans-BoldItalic.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-Regular.ttf'];
  const PACKS = [
    { id: 'pdf', icon: '📄', name: 'PDF-инструменты', size: 6, urls: ['pdf-lib@1.17.1/dist/pdf-lib.min.js', '@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js', 'pdfjs-dist@4.4.168/build/pdf.min.mjs', 'pdfjs-dist@4.4.168/build/pdf.worker.min.mjs', 'dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf', 'dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf', '@neslinesli93/qpdf-wasm@0.3.0/dist/qpdf.js', '@neslinesli93/qpdf-wasm@0.3.0/dist/qpdf.wasm', ...fonts.map(f => 'pdfjs-dist@4.4.168/standard_fonts/' + f)] },
    { id: 'office', icon: '📊', name: 'Файлы Word, Excel и PowerPoint', size: 2, urls: ['jszip@3.10.1/dist/jszip.min.js', 'docx-preview@0.3.5/dist/docx-preview.min.js', 'html2canvas@1.4.1/dist/html2canvas.min.js', 'xlsx@0.18.5/dist/xlsx.full.min.js', 'mammoth@1.8.0/mammoth.browser.min.js'] },
    { id: 'qr', icon: '🔳', name: 'Сканер QR', size: 0.3, urls: ['jsqr@1.4.0/dist/jsQR.js'] },
    { id: 'ocr', icon: '🔎', name: 'Распознавание текста с фото (русский, узбекский, английский)', size: 13, urls: ['tesseract.js@5.1.1/dist/tesseract.min.js', 'tesseract.js@v5.1.1/dist/worker.min.js', 'tesseract.js-core@v5.1.1/tesseract-core-simd-lstm.wasm.js', ...['rus', 'eng', 'uzb', 'uzb_cyrl'].map(l => `@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`)] },
  ];
  PACKS.forEach(p => { p.urls = p.urls.map(u => J + u); });

  async function missing(cache, pack) { const out = []; for (const u of pack.urls) if (!(await cache.match(u))) out.push(u); return out; }
  async function download(pack, progress) {
    const cache = await window.caches.open(CACHE), list = await missing(cache, pack);
    let done = pack.urls.length - list.length;
    for (const u of list) {
      progress(done, pack.urls.length);
      const r = await window.fetch(u, { mode: 'cors', credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      await cache.put(u, r); done++;
    }
    progress(done, pack.urls.length);
  }

  function offline(box) {
    box.append(el('p', 'hint', esc(tr('Калькуляторы работают без интернета сразу. PDF, Word и Excel, сканер QR и распознавание текста используют дополнительные библиотеки: скачайте их заранее, пока есть интернет.'))));
    if (!window.caches) { box.append(el('p', 'hint', '⚠ ' + esc(tr('Этот браузер не умеет сохранять файлы для работы без интернета')))); return; }
    const list = el('div', 'offlist'), status = el('p', 'hint'); status.setAttribute('role', 'status');
    const rows = PACKS.map(p => {
      const state = el('small'), b = K.btn('⬇ Скачать', () => run([p]), 'pr'), row = el('div', 'offrow', `<span class="offico" aria-hidden="true">${p.icon}</span>`), body = el('div', 'offbody', `<b>${esc(tr(p.name))}</b>`);
      body.append(state); row.append(body, b); list.append(row);
      return { p, state, b };
    });
    async function paint() {
      const cache = await window.caches.open(CACHE);
      for (const r of rows) { const left = (await missing(cache, r.p)).length; r.state.textContent = left ? `${tr('примерно')} ${r.p.size} ${tr('МБ')}` : '✓ ' + tr('Готово: работает без интернета'); r.state.classList.toggle('ok', !left); r.b.hidden = !left; }
    }
    let busy = false;
    async function run(packs) {
      if (busy) return; busy = true; status.textContent = '';
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      let failed = false;
      for (const p of packs) {
        const r = rows.find(x => x.p === p);
        try { await download(p, (n, all) => { r.state.textContent = `${tr('Скачиваю…')} ${n} / ${all}`; }); }
        catch { failed = true; }
      }
      busy = false; await paint();
      status.textContent = failed ? '⚠ ' + tr('Не всё скачалось. Проверьте интернет и свободное место, затем повторите.') : '✓ ' + tr('Готово');
    }
    box.append(list, K.row(K.btn('⬇ Скачать всё', () => run(PACKS), 'pr'), K.btn('Освободить место', async () => { if (busy || !confirm(tr('Удалить скачанные библиотеки?'))) return; await window.caches.delete(CACHE); status.textContent = ''; paint(); })), status,
      el('p', 'hint', esc(tr('ИИ, курсы валют, вход и динамические QR работают только с интернетом.'))));
    paint();
  }

  /* ───── сообщить об ошибке ───── */
  const DRAFT = 'fb:draft';
  function feedback(box, from) {
    box.append(el('p', 'hint', esc(tr('Что сломалось или чего не хватает? Сообщение придёт администратору.'))));
    const kind = K.select([['bug', 'Ошибка'], ['idea', 'Предложение'], ['other', 'Другое']], 'bug'), text = K.area(6, 'Опишите, что вы делали и что пошло не так'), contact = K.input('', 'Telegram или телефон, если хотите получить ответ', 80), status = el('p', 'hint');
    text.maxLength = 2000; status.setAttribute('role', 'status');
    try { text.value = localStorage.getItem(DRAFT) || ''; } catch { /* пусто */ }
    text.oninput = () => { try { localStorage.setItem(DRAFT, text.value); } catch { /* пусто */ } };
    const errors = { empty: 'Напишите хотя бы несколько слов', rate_limited: 'Слишком много сообщений. Попробуйте позже', not_configured: 'Отправка пока не настроена на сервере' };
    const send = K.btn('✈️ Отправить', async () => {
      if (text.value.trim().length < 5) { status.textContent = '⚠ ' + tr(errors.empty); return; }
      send.disabled = true; status.textContent = tr('Отправляю…');
      try {
        const r = await window.fetch('/api/feedback', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify({ kind: kind.value, text: text.value, contact: contact.value, page: from || '', lang: window.AppAPI.lang() }) });
        let j = {}; try { j = await r.json(); } catch { /* не наш сервер */ }
        if (!r.ok || !j.ok) throw new Error(errors[j.error] || 'Не удалось отправить. Проверьте интернет и повторите.');
        text.value = ''; contact.value = ''; try { localStorage.removeItem(DRAFT); } catch { /* пусто */ }
        status.textContent = '✓ ' + tr('Спасибо! Сообщение отправлено.');
      } catch (e) { status.textContent = '⚠ ' + tr(e instanceof TypeError ? 'Не удалось отправить. Проверьте интернет и повторите.' : e.message); }
      send.disabled = false;
    }, 'pr');
    box.append(K.field('Тема', kind), K.field('Сообщение', text), K.field('Как с вами связаться (необязательно)', contact), K.row(send), status,
      el('p', 'hint', esc(tr('Вместе с сообщением отправляются название страницы, язык и тип устройства. Если вы вошли, то и ваше имя из Telegram.'))));
  }

  const PAGES = {
    offline: ['📥', 'Работа без интернета', 'Скачайте нужное заранее', offline],
    feedback: ['🐞', 'Сообщить об ошибке', 'Напишите, что исправить или добавить', feedback],
  };
  function open(id, view, from) {
    const [icon, title, sub, draw] = PAGES[id];
    document.title = tr(title) + ' — ' + tr('Калькулятор');
    view.innerHTML = '';
    const back = el('a', 'back', esc(tr('← Все категории'))); back.href = '#/';
    const head = el('div', 'head', `<span class="ico big" style="--c:#4f46e5" aria-hidden="true">${icon}</span><div><h1>${esc(tr(title))}</h1><p class="sub">${esc(tr(sub))}</p></div>`);
    const wrap = el('div', 'wrap dtwrap'), box = el('div', 'panel dtbox'); wrap.append(box); view.append(back, head, wrap);
    draw(box, from);
  }
  window.Extras = { open, PACKS };

  K.words({
    'Работа без интернета': 'Internetsiz ishlash', 'Скачайте нужное заранее': 'Keraklisini oldindan yuklab oling', 'Сообщить об ошибке': 'Xato haqida xabar berish', 'Напишите, что исправить или добавить': 'Nimani tuzatish yoki qo‘shish kerakligini yozing',
    'Калькуляторы работают без интернета сразу. PDF, Word и Excel, сканер QR и распознавание текста используют дополнительные библиотеки: скачайте их заранее, пока есть интернет.': 'Kalkulyatorlar internetsiz darhol ishlaydi. PDF, Word va Excel, QR skaner va matnni tanish qo‘shimcha kutubxonalardan foydalanadi: internet borida ularni oldindan yuklab oling.',
    'Этот браузер не умеет сохранять файлы для работы без интернета': 'Bu brauzer fayllarni internetsiz ishlash uchun saqlay olmaydi', 'PDF-инструменты': 'PDF vositalari', 'Файлы Word, Excel и PowerPoint': 'Word, Excel va PowerPoint fayllari', 'Сканер QR': 'QR skaner', 'Распознавание текста с фото (русский, узбекский, английский)': 'Fotodan matnni tanish (rus, o‘zbek, ingliz)',
    '⬇ Скачать': '⬇ Yuklash', '⬇ Скачать всё': '⬇ Hammasini yuklash', 'примерно': 'taxminan', 'МБ': 'MB', 'Готово: работает без интернета': 'Tayyor: internetsiz ishlaydi', 'Скачиваю…': 'Yuklanmoqda…', 'Не всё скачалось. Проверьте интернет и свободное место, затем повторите.': 'Hammasi yuklanmadi. Internet va bo‘sh joyni tekshirib, qayta urinib ko‘ring.', 'Готово': 'Tayyor', 'Освободить место': 'Joyni bo‘shatish', 'Удалить скачанные библиотеки?': 'Yuklangan kutubxonalar o‘chirilsinmi?', 'ИИ, курсы валют, вход и динамические QR работают только с интернетом.': 'AI, valyuta kurslari, kirish va dinamik QR faqat internet bilan ishlaydi.',
    'Что сломалось или чего не хватает? Сообщение придёт администратору.': 'Nima buzildi yoki nima yetishmayapti? Xabar administratorga boradi.', 'Ошибка': 'Xato', 'Предложение': 'Taklif', 'Другое': 'Boshqa', 'Опишите, что вы делали и что пошло не так': 'Nima qilganingizni va nima noto‘g‘ri bo‘lganini yozing', 'Telegram или телефон, если хотите получить ответ': 'Javob olmoqchi bo‘lsangiz, Telegram yoki telefon', 'Тема': 'Mavzu', 'Сообщение': 'Xabar', 'Как с вами связаться (необязательно)': 'Siz bilan qanday bog‘lanish (ixtiyoriy)', '✈️ Отправить': '✈️ Yuborish', 'Отправляю…': 'Yuborilmoqda…', 'Спасибо! Сообщение отправлено.': 'Rahmat! Xabar yuborildi.', 'Напишите хотя бы несколько слов': 'Kamida bir necha so‘z yozing', 'Слишком много сообщений. Попробуйте позже': 'Xabarlar juda ko‘p. Keyinroq urinib ko‘ring', 'Отправка пока не настроена на сервере': 'Yuborish serverda hali sozlanmagan', 'Не удалось отправить. Проверьте интернет и повторите.': 'Yuborib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.', 'Вместе с сообщением отправляются название страницы, язык и тип устройства. Если вы вошли, то и ваше имя из Telegram.': 'Xabar bilan birga sahifa nomi, til va qurilma turi yuboriladi. Kirgan bo‘lsangiz, Telegramdagi ismingiz ham.',
    'Очистить': 'Tozalash', 'Очистить недавние': 'Oxirgilarni tozalash', 'Список «Недавние» очищен': '«Oxirgilar» roʻyxati tozalandi', 'Вернуть': 'Qaytarish',
    'Избранное': 'Sevimlilar', 'Недавние': 'Oxirgilar', 'Убрать из избранного': 'Sevimlilardan olib tashlash', 'Добавить в избранное': 'Sevimlilarga qo‘shish', 'Добавлено в избранное': 'Sevimlilarga qo‘shildi', 'Убрано из избранного': 'Sevimlilardan olib tashlandi', 'Нажмите ☆ на странице инструмента, чтобы он всегда был здесь': 'Vosita sahifasidagi ☆ ni bosing, u doim shu yerda turadi', 'Найдено': 'Topildi', 'Чего не хватает? Напишите нам': 'Nima yetishmayapti? Bizga yozing', 'Загружаю раздел…': 'Bo‘lim yuklanmoqda…', 'Не удалось загрузить раздел. Проверьте интернет.': 'Bo‘limni yuklab bo‘lmadi. Internetni tekshiring.', 'Повторить': 'Takrorlash',
  });
})();
