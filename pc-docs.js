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
    'Всего наименований': 'Jami nomlar', 'Руководитель': 'Rahbar', 'Бухгалтер': 'Buxgalter', 'Отпустил': 'Berdi', 'Получил': 'Oldi', 'Дата продажи': 'Sotilgan sana', 'Продавец (подпись)': 'Sotuvchi (imzo)', 'С условиями ознакомлен (покупатель)': 'Shartlar bilan tanishdim (xaridor)', 'Гарантия': 'Kafolat', 'мес.': 'oy',
  });

  /* суммы для документа: при необходимости переводим доллары в сумы построчно, чтобы строки сходились с итогом */
  function calc(d, inSum) {
    const conv = inSum && d.cur === 'usd', dec = conv || d.cur !== 'usd' ? 0 : 2, k = dec ? 100 : 1;
    const items = d.items.map(it => { const p = Math.round(it.p * (conv ? d.rate : 1) * k) / k; return Object.assign({}, it, { p, sum: Math.round(p * (it.q || 0) * k) / k }); });
    const sub = Math.round(items.reduce((a, i) => a + i.sum, 0) * k) / k, vat = d.vat ? Math.round(sub * 12 / 100 * k) / k : 0;
    return { items, sub, vat, total: Math.round((sub + vat) * k) / k, dec, code: conv || d.cur !== 'usd' ? 'uzs' : 'usd' };
  }

  function print(type, f, d) {
    const old = document.getElementById('printSheet'); if (old) old.remove();
    const sh = el('div'); sh.id = 'printSheet';
    const s = f.seller, c = calc(d, f.inSum), unit = c.code === 'uzs' ? tr('сум') : '$', money = v => `${A().fmt(v, c.dec)}`;
    const title = { inv: 'Счёт на оплату', way: 'Накладная', war: 'Гарантийный талон' }[type];
    const req = [s.addr, s.ph, s.mail, s.web, s.inn ? tr('ИНН') + ' ' + s.inn : '', s.acc ? tr('Расчётный счёт') + ' ' + s.acc : '', s.bank ? tr('Банк') + ': ' + s.bank : '', s.mfo ? tr('МФО') + ' ' + s.mfo : ''].filter(Boolean).join(', ');
    let h = `<div class="kph">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<span></span>'}<div><b>${esc(s.n)}</b>${s.ph ? `<div>${esc(s.ph)}</div>` : ''}</div></div>
      <h1>${esc(tr(title))} № ${esc(f.no)}</h1><div class="meta"><span>${esc(tr('Дата'))}: <b>${new Date().toLocaleDateString('ru-RU')}</b></span></div>
      <p><b>${esc(tr('Продавец'))}:</b> ${esc(s.n)}${req ? ', ' + esc(req) : ''}</p><p><b>${esc(tr('Покупатель'))}:</b> ${esc(f.buyer || '________________')}${f.binn ? ', ' + esc(tr('ИНН') + ' ' + f.binn) : ''}</p>`;
    if (type === 'war') {
      h += `<table><thead><tr><th>№</th><th>${esc(tr('Наименование'))}</th><th>${esc(tr('Кол-во'))}</th><th>${esc(tr('Серийный номер'))}</th><th>${esc(tr('Гарантия'))}</th></tr></thead><tbody>${d.items.map((it, i) => `<tr><td>${i + 1}</td><td><b>${esc(it.nm || it.lb)}</b><div class="d">${esc(it.lb)}</div></td><td class="r">${it.q || 1}</td><td style="min-width:140px">${esc(f.serials[it.id] || '')}</td><td class="r">${esc(f.months)} ${esc(tr('мес.'))}</td></tr>`).join('')}</tbody></table>
        <div class="kpterms"><p><b>${esc(tr('Условия гарантии'))}:</b> ${esc(f.terms)}</p></div>
        <div class="kpsign"><span>${esc(tr('Продавец (подпись)'))} ______________</span><span>${esc(tr('М.П.'))}</span></div>
        <div class="kpsign"><span>${esc(tr('С условиями ознакомлен (покупатель)'))} ______________</span></div>`;
    } else {
      const w = window.numToWords(c.total.toFixed(2), c.code), words = w && !w.error ? w[A().lang() === 'uz' ? 'uz' : 'ru'] : '';
      h += `<table><thead><tr><th>№</th><th>${esc(tr('Наименование'))}</th><th>${esc(tr('Ед.'))}</th><th>${esc(tr('Кол-во'))}</th><th>${esc(tr('Цена'))}, ${esc(unit)}</th><th>${esc(tr('Сумма'))}, ${esc(unit)}</th></tr></thead><tbody>${c.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.nm || it.lb)}</td><td>${esc(tr('шт'))}</td><td class="r">${esc(A().fmt(it.q, 2))}</td><td class="r">${money(it.p)}</td><td class="r">${money(it.sum)}</td></tr>`).join('')}</tbody></table>
        <div class="tot"><div>${esc(tr('Итого'))}: <b>${money(c.sub)} ${esc(unit)}</b></div><div>${d.vat ? `${esc(tr('НДС 12%'))}: <b>${money(c.vat)} ${esc(unit)}</b>` : esc(tr('Без НДС'))}</div><div class="g">${esc(tr('Всего к оплате'))}: <b>${money(c.total)} ${esc(unit)}</b></div></div>
        <div class="kpterms"><p>${esc(tr('Всего наименований'))}: ${c.items.length}</p><p><b>${esc(tr('Прописью'))}:</b> ${esc(words)}</p></div>
        <div class="kpsign">${type === 'inv' ? `<span>${esc(tr('Руководитель'))} ______________ ${esc(s.dir)}</span><span>${esc(tr('Бухгалтер'))} ______________ ${esc(s.acct)}</span>` : `<span>${esc(tr('Отпустил'))} ______________</span><span>${esc(tr('Получил'))} ______________</span>`}<span>${esc(tr('М.П.'))}</span></div>`;
    }
    sh.innerHTML = h; document.body.append(sh);
    const prev = document.title; document.title = ({ inv: 'schet-', way: 'nakladnaya-', war: 'garantiya-' }[type]) + f.no;
    document.body.classList.add('print-est');
    const done = () => { document.body.classList.remove('print-est'); document.title = prev; sh.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    const img = sh.querySelector('img'), ready = img && img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    ready.then(() => setTimeout(() => window.print(), 300));
  }

  /* saved — поля из сборки, onSave их сохраняет, d — содержимое сборки */
  function open(saved, onSave, d) {
    const sv = readSeller(), def = sv.def || {}, st = Object.assign({ type: 'inv', buyer: '', binn: '', months: def.wmonths || '12', serials: {}, terms: def.wterms || '', inSum: true }, saved || {});
    const ov = el('div', 'pcov'), box = el('div', 'pcpick'); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    const head = el('div', 'pcph', `<b>🧾 ${esc(tr('Документы'))}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.onclick = close; head.append(x);
    const body = el('div', 'pcbody'); box.append(head, body); ov.onclick = e => { if (e.target === ov) close(); };
    const field = (id, label, val, max) => `<label class="field shf"><span>${esc(tr(label))}</span><input type="text" id="${id}" maxlength="${max}" value="${esc(val || '')}"></label>`;
    const now = new Date(), no = now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    body.innerHTML = `<label class="field shf"><span>${esc(tr('Вид документа'))}</span><select id="dt"><option value="inv">${esc(tr('Счёт на оплату'))}</option><option value="way">${esc(tr('Накладная'))}</option><option value="war">${esc(tr('Гарантийный талон'))}</option></select></label>
      <div class="kpgrid">${field('dno', 'Номер документа', no, 30)}${field('dbn', 'Покупатель', st.buyer, 120)}${field('dbi', 'ИНН покупателя', st.binn, 20)}</div>
      <div class="kpgrid">${field('dsn', 'Ваша компания или имя', sv.n, 80)}${field('dsp', 'Телефон или @telegram', sv.ph, 60)}${field('dsa', 'Адрес', sv.addr, 120)}${field('dsi', 'ИНН', sv.inn, 20)}${field('dsc', 'Расчётный счёт', sv.acc, 30)}${field('dsb', 'Банк', sv.bank, 80)}${field('dsm', 'МФО', sv.mfo, 10)}</div>
      <label class="bgchk" id="dsumw"${d.cur === 'usd' ? '' : ' hidden'}><input type="checkbox" id="dsum"${st.inSum ? ' checked' : ''}> <span>${esc(tr('Выставить в сумах по курсу'))} (${esc(A().fmt(d.rate, 0))})</span></label>
      <div id="dwar" class="kpgrid1">${field('dmo', 'Гарантия, месяцев', st.months, 3)}<p class="shcap">${esc(tr('Серийные номера (необязательно)'))}</p>${d.items.map((it, i) => `<label class="field shf"><span>${i + 1}. ${esc(it.nm || it.lb)}</span><input type="text" class="dser" data-id="${esc(it.id)}" maxlength="60" value="${esc(st.serials[it.id] || '')}"></label>`).join('')}<label class="field shf"><span>${esc(tr('Условия гарантии'))}</span><textarea id="dtm" rows="3" maxlength="600">${esc(st.terms || tr(TERMS))}</textarea></label></div>
      <div class="shbtns"><button type="button" class="pcbtn pr" id="dgo">🖨 ${esc(tr('Напечатать / PDF'))}</button></div>`;
    document.body.append(ov); document.body.classList.add('pcmodal');
    const q = s => body.querySelector(s);
    const sync = () => { const war = q('#dt').value === 'war'; q('#dwar').hidden = !war; q('#dsumw').hidden = war || d.cur !== 'usd'; };
    q('#dt').value = st.type; q('#dt').onchange = sync; sync();
    q('#dgo').onclick = () => {
      const seller = Object.assign(readSeller(), { n: q('#dsn').value.trim(), ph: q('#dsp').value.trim(), addr: q('#dsa').value.trim(), inn: q('#dsi').value.trim(), acc: q('#dsc').value.trim(), bank: q('#dsb').value.trim(), mfo: q('#dsm').value.trim() });
      writeSeller(seller);
      const serials = {}; body.querySelectorAll('.dser').forEach(i => { if (i.value.trim()) serials[i.dataset.id] = i.value.trim(); });
      const terms = q('#dtm').value.trim(), f = { type: q('#dt').value, buyer: q('#dbn').value.trim(), binn: q('#dbi').value.trim(), months: q('#dmo').value.trim() || '12', serials, terms: terms === tr(TERMS) ? '' : terms, inSum: q('#dsum').checked };
      onSave(f); close();
      print(f.type, Object.assign({}, f, { seller, no: q('#dno').value.trim() || no, terms: terms || tr(TERMS) }), d);
    };
  }

  window.PCDocs = { open, print, calc };
})();
