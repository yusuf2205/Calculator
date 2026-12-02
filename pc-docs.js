/* Документы из сборки: счёт на оплату, накладная, гарантийный талон. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => A().tr(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const SKEY = 'seller:v1';
  const readSeller = () => { try { const d = JSON.parse(localStorage.getItem(SKEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const writeSeller = d => { try { localStorage.setItem(SKEY, JSON.stringify(Object.assign(readSeller(), d))); } catch { /* ignore */ } };
  const TERMS = 'Гарантия действует при предъявлении этого талона. Она не распространяется на механические повреждения, попадание жидкости, следы вскрытия и ремонта вне сервиса продавца, повреждения от скачков напряжения.';

  Object.assign(window.UZ || (window.UZ = {}), {
    'Документы': 'Hujjatlar', 'Счёт, накладная, гарантия': 'Hisob-faktura, yuk xati, kafolat', 'Вид документа': 'Hujjat turi', 'Счёт на оплату': 'To‘lov uchun hisob', 'Накладная': 'Yuk xati', 'Гарантийный талон': 'Kafolat taloni',
    'Номер документа': 'Hujjat raqami', 'Покупатель': 'Xaridor', 'ИНН покупателя': 'Xaridor STIR', 'Продавец': 'Sotuvchi', 'ИНН': 'STIR', 'Расчётный счёт': 'Hisob raqami', 'Банк': 'Bank', 'МФО': 'MFO',
    'Выставить в сумах по курсу': 'Kurs bo‘yicha so‘mda yozish', 'Гарантия, месяцев': 'Kafolat, oy', 'Серийные номера (необязательно)': 'Seriya raqamlari (ixtiyoriy)', 'Серийный номер': 'Seriya raqami', 'Условия гарантии': 'Kafolat shartlari',
    [TERMS]: 'Kafolat ushbu talon ko‘rsatilganda amal qiladi. Mexanik shikast, suyuqlik tushishi, sotuvchi servisidan tashqarida ochish va ta’mirlash izlari, kuchlanish sakrashidan shikastlanishga tatbiq etilmaydi.',
    'Напечатать / PDF': 'Chop etish / PDF', 'от': 'dan', 'Наименование': 'Nomi', 'Ед.': 'Birlik', 'шт': 'dona', 'В том числе НДС 12%': 'Shu jumladan QQS 12%', 'НДС 12%': 'QQS 12%', 'Без НДС': 'QQSsiz', 'Всего к оплате': 'To‘lash uchun jami', 'Прописью': 'So‘z bilan',
    'Всего наименований': 'Jami nomlar', 'Руководитель': 'Rahbar', 'Бухгалтер': 'Buxgalter', 'Отпустил': 'Berdi', 'Получил': 'Oldi', 'Дата продажи': 'Sotilgan sana', 'Поставить печать и подпись': 'Muhr va imzo qo‘yilsin', 'Добавить печать и подпись в профиле': 'Profilda muhr va imzo qo‘shish', 'Отправить клиенту': 'Mijozga yuborish', 'Продавец (подпись)': 'Sotuvchi (imzo)', 'С условиями ознакомлен (покупатель)': 'Shartlar bilan tanishdim (xaridor)', 'Гарантия': 'Kafolat', 'мес.': 'oy',
  });

  /* суммы для документа: при необходимости переводим доллары в сумы построчно, чтобы строки сходились с итогом */
  function calc(d, inSum) {
    const conv = inSum && d.cur === 'usd', cents = !conv && (d.cur === 'usd' || d.items.some(it => Math.abs(it.p - Math.round(it.p)) > 1e-9)), dec = cents ? 2 : 0, k = dec ? 100 : 1;
    const items = d.items.map(it => { const p = Math.round(it.p * (conv ? d.rate : 1) * k) / k; return Object.assign({}, it, { p, sum: Math.round(p * (it.q || 0) * k) / k }); });
    const sub = Math.round(items.reduce((a, i) => a + i.sum, 0) * k) / k, vat = d.vat ? Math.round(sub * 12 / 100 * k) / k : 0;
    return { items, sub, vat, total: Math.round((sub + vat) * k) / k, dec, code: conv || d.cur !== 'usd' ? 'uzs' : 'usd' };
  }

  const TITLES = { inv: 'Счёт на оплату', way: 'Накладная', war: 'Гарантийный талон' }, FILES = { inv: 'schet-', way: 'nakladnaya-', war: 'garantiya-' };
  /* описание документа и сведения для истории */
  function build(type, f, d) {
    const s = f.seller, c = calc(d, f.inSum), unit = c.code === 'uzs' ? tr('сум') : '$', money = v => `${A().fmt(v, c.dec)}`;
    const req = [s.addr, s.ph, s.mail, s.web, s.inn ? tr('ИНН') + ' ' + s.inn : '', s.acc ? tr('Расчётный счёт') + ' ' + s.acc : '', s.bank ? tr('Банк') + ': ' + s.bank : '', s.mfo ? tr('МФО') + ' ' + s.mfo : ''].filter(Boolean).join(', ');
    const buyer = f.buyer ? window.Journal.requisites(f.buyer, f.binn) : '________________' + (f.binn ? ', ' + tr('ИНН') + ' ' + f.binn : '');
    const m = { kind: type, no: f.no, file: FILES[type] + f.no, title: `${tr(TITLES[type])} № ${f.no}`, head: 'short', stamp: f.stamp !== false, meta: [[tr('Дата'), new Date().toLocaleDateString('ru-RU')]], parties: [[tr('Продавец'), [s.n, req].filter(Boolean).join(', ')], [tr('Покупатель'), buyer]] };
    if (type === 'war') {
      Object.assign(m, {
        cols: [{ h: '№', w: 5 }, { h: tr('Наименование'), w: 45 }, { h: tr('Кол-во'), w: 12, r: 1 }, { h: tr('Серийный номер'), w: 24 }, { h: tr('Гарантия'), w: 14, r: 1 }],
        rows: d.items.map((it, i) => [String(i + 1), { t: it.nm || it.lb, b: 1, d: it.lb || '' }, String(it.q || 1), f.serials[it.id] || '', `${f.months} ${tr('мес.')}`]),
        notes: [[tr('Условия гарантии'), f.terms]],
        signs: [[{ l: tr('Продавец (подпись)'), sign: 1 }, { l: tr('М.П.'), mp: 1 }], [{ l: tr('С условиями ознакомлен (покупатель)') }]],
      });
    } else {
      const w = window.numToWords(c.total.toFixed(2), c.code), words = w && !w.error ? w[A().lang() === 'uz' ? 'uz' : 'ru'] : '';
      Object.assign(m, {
        cols: [{ h: '№', w: 5 }, { h: tr('Наименование'), w: 44 }, { h: tr('Ед.'), w: 8 }, { h: tr('Кол-во'), w: 11, r: 1 }, { h: `${tr('Цена')}, ${unit}`, w: 15, r: 1 }, { h: `${tr('Сумма')}, ${unit}`, w: 17, r: 1 }],
        rows: c.items.map((it, i) => [String(i + 1), it.nm || it.lb || '', tr(it.u || 'шт'), A().fmt(it.q, 3), money(it.p), money(it.sum)]),
        totals: [{ l: tr('Итого'), v: `${money(c.sub)} ${unit}` }, d.vat ? { l: tr('НДС 12%'), v: `${money(c.vat)} ${unit}` } : { l: tr('Без НДС') }, { l: tr('Всего к оплате'), v: `${money(c.total)} ${unit}`, big: 1 }],
        notes: [[tr('Всего наименований'), String(c.items.length)], [tr('Прописью'), words]],
        signs: [type === 'inv' ? [{ l: tr('Руководитель'), name: s.dir || '', sign: 1 }, { l: tr('Бухгалтер'), name: s.acct || '' }, { l: tr('М.П.'), mp: 1 }] : [{ l: tr('Отпустил'), sign: 1 }, { l: tr('Получил') }, { l: tr('М.П.'), mp: 1 }]],
      });
    }
    /* закупка: из истории приходит уже в сумах, из конфигуратора — в валюте сборки */
    const pr = d.profit || {}, k = pr.uzs || d.cur !== 'usd' ? 1 : d.rate, total = type === 'war' ? 0 : c.total;
    const info = { client: f.buyer, inn: f.binn, total, code: c.code, uzs: c.code === 'usd' ? total * d.rate : total, base: (pr.base || 0) * k, cost: (pr.cost || 0) * k, nocost: pr.nocost || 0, data: { items: d.items, cur: d.cur, rate: d.rate, vat: d.vat }, src: d.src || null };
    return { m, info };
  }
  /* how: 'print' или 'send' */
  function print(type, f, d, how) {
    const { m, info } = build(type, f, d);
    if (!f.typed) { m.no = window.Journal.numberFor(type, info); m.title = `${tr(TITLES[type])} № ${m.no}`; m.file = FILES[type] + m.no; }
    window.Journal.record(m, info);
    if (how === 'send') window.DocFile.send(m, window.Journal.findClient(f.buyer)); else window.DocFile.print(m);
  }

  /* saved — поля из сборки, onSave их сохраняет, d — содержимое сборки */
  function open(saved, onSave, d) {
    const sv = readSeller(), def = sv.def || {}, st = Object.assign({ type: 'inv', buyer: '', binn: '', months: def.wmonths || '12', serials: {}, terms: def.wterms || '', inSum: true }, saved || {});
    const ov = el('div', 'pcov'), box = el('div', 'pcpick'); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    const head = el('div', 'pcph', `<b>🧾 ${esc(tr('Документы'))}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.onclick = close; head.append(x);
    const body = el('div', 'pcbody'); box.append(head, body); ov.onclick = e => { if (e.target === ov) close(); };
    const field = (id, label, val, max) => `<label class="field shf"><span>${esc(tr(label))}</span><input type="text" id="${id}" maxlength="${max}" value="${esc(val || '')}"></label>`;
    const im = window.DocFile.images(), hasImg = !!(im.stamp || im.sign);
    body.innerHTML = `<label class="field shf"><span>${esc(tr('Вид документа'))}</span><select id="dt"><option value="inv">${esc(tr('Счёт на оплату'))}</option><option value="way">${esc(tr('Накладная'))}</option><option value="war">${esc(tr('Гарантийный талон'))}</option></select></label>
      <div id="dcl"></div>
      <div class="kpgrid">${field('dno', 'Номер документа', '', 30)}${field('dbn', 'Покупатель', st.buyer, 120)}${field('dbi', 'ИНН покупателя', st.binn, 20)}</div>
      <div class="kpgrid">${field('dsn', 'Ваша компания или имя', sv.n, 80)}${field('dsp', 'Телефон или @telegram', sv.ph, 60)}${field('dsa', 'Адрес', sv.addr, 120)}${field('dsi', 'ИНН', sv.inn, 20)}${field('dsc', 'Расчётный счёт', sv.acc, 30)}${field('dsb', 'Банк', sv.bank, 80)}${field('dsm', 'МФО', sv.mfo, 10)}</div>
      <label class="bgchk" id="dsumw"${d.cur === 'usd' ? '' : ' hidden'}><input type="checkbox" id="dsum"${st.inSum ? ' checked' : ''}> <span>${esc(tr('Выставить в сумах по курсу'))} (${esc(A().fmt(d.rate, 0))})</span></label>
      ${hasImg ? `<label class="bgchk"><input type="checkbox" id="dstm" checked> <span>${esc(tr('Поставить печать и подпись'))}</span></label>` : `<p class="shnote"><a href="#/profile" id="dpf">${esc(tr('Добавить печать и подпись в профиле'))}</a></p>`}
      <div id="dwar" class="kpgrid1">${field('dmo', 'Гарантия, месяцев', st.months, 3)}<p class="shcap">${esc(tr('Серийные номера (необязательно)'))}</p>${d.items.map((it, i) => `<label class="field shf"><span>${i + 1}. ${esc(it.nm || it.lb)}</span><input type="text" class="dser" data-id="${esc(it.id)}" maxlength="60" value="${esc(st.serials[it.id] || '')}"></label>`).join('')}<label class="field shf"><span>${esc(tr('Условия гарантии'))}</span><textarea id="dtm" rows="3" maxlength="600">${esc(st.terms || tr(TERMS))}</textarea></label></div>
      <div class="shbtns"><button type="button" class="pcbtn pr" id="dgo">🖨 ${esc(tr('Напечатать / PDF'))}</button><button type="button" class="pcbtn" id="dsend">✈️ ${esc(tr('Отправить клиенту'))}</button></div>`;
    document.body.append(ov); document.body.classList.add('pcmodal');
    const q = s => body.querySelector(s);
    const pick = window.Journal.picker(c => { q('#dbn').value = c.n; q('#dbi').value = c.inn || ''; }); if (pick) q('#dcl').append(pick);
    const pf = q('#dpf'); if (pf) pf.onclick = close;
    let typed = false; q('#dno').oninput = () => { typed = !!q('#dno').value.trim(); };
    const sync = () => { const t = q('#dt').value, war = t === 'war'; q('#dwar').hidden = !war; q('#dsumw').hidden = war || d.cur !== 'usd'; if (!typed) q('#dno').value = window.Journal.nextNo(t); };
    q('#dt').value = st.type; q('#dt').onchange = sync; sync();
    const go = how => {
      const seller = Object.assign(readSeller(), { n: q('#dsn').value.trim(), ph: q('#dsp').value.trim(), addr: q('#dsa').value.trim(), inn: q('#dsi').value.trim(), acc: q('#dsc').value.trim(), bank: q('#dsb').value.trim(), mfo: q('#dsm').value.trim() });
      writeSeller(seller);
      const serials = {}; body.querySelectorAll('.dser').forEach(i => { if (i.value.trim()) serials[i.dataset.id] = i.value.trim(); });
      const terms = q('#dtm').value.trim(), type = q('#dt').value, f = { type, buyer: q('#dbn').value.trim(), binn: q('#dbi').value.trim(), months: q('#dmo').value.trim() || '12', serials, terms: terms === tr(TERMS) ? '' : terms, inSum: q('#dsum').checked };
      onSave(f); close();
      print(type, Object.assign({}, f, { seller, no: q('#dno').value.trim() || window.Journal.nextNo(type), typed, stamp: q('#dstm') ? q('#dstm').checked : false, terms: terms || tr(TERMS) }), d, how);
    };
    q('#dgo').onclick = () => go('print'); q('#dsend').onclick = () => go('send');
  }

  window.PCDocs = { open, print, calc };
})();
