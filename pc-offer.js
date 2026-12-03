/* Рассрочка и коммерческое предложение (КП) для конфигуратора ПК. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => A().tr(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const num = s => { const n = Number(String(s == null ? '' : s).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const SKEY = 'seller:v1';
  const readSeller = () => { try { const d = JSON.parse(localStorage.getItem(SKEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const writeSeller = d => { try { localStorage.setItem(SKEY, JSON.stringify(Object.assign(readSeller(), d))); return true; } catch { return false; } };

  Object.assign(window.UZ || (window.UZ = {}), {
    'Рассрочка': 'Bo‘lib to‘lash', 'Первый взнос, %': 'Boshlang‘ich to‘lov, %', 'Срок, месяцев': 'Muddat, oy', 'Наценка за весь срок, %': 'Butun muddat uchun ustama, %',
    'Первый взнос': 'Boshlang‘ich to‘lov', 'Платёж в месяц': 'Oylik to‘lov', 'Всего в рассрочку': 'Bo‘lib to‘lashda jami', 'мес.': 'oy',
    'Коммерческое предложение': 'Tijorat taklifi', 'Ваша компания или имя': 'Kompaniyangiz yoki ismingiz', 'Телефон или @telegram': 'Telefon yoki @telegram', 'Адрес': 'Manzil',
    'Логотип (необязательно)': 'Logotip (ixtiyoriy)', 'Убрать логотип': 'Logotipni olib tashlash', 'Заказчик': 'Buyurtmachi', 'Цены действуют, дней': 'Narxlar amal qiladi, kun', 'Гарантия': 'Kafolat', 'Например: 12 месяцев': 'Masalan: 12 oy', 'Примечание': 'Izoh', 'Например: доставка и сборка бесплатно': 'Masalan: yetkazib berish va yig‘ish bepul',
    'Создать PDF': 'PDF yaratish', 'Сохранить': 'Saqlash', 'Срок действия и гарантия попадут и на страницу по ссылке «Поделиться».': 'Amal qilish muddati va kafolat «Ulashish» havolasidagi sahifaga ham tushadi.',
    'Не удалось прочитать картинку': 'Rasmni o‘qib bo‘lmadi', 'Цены действительны до': 'Narxlar amal qilish muddati', 'Подпись': 'Imzo', 'М.П.': 'M.O‘.', 'Предложение №': 'Taklif №', 'Фото товаров в предложении': 'Taklifdagi mahsulot rasmlari',
  });

  /* расчёт рассрочки: наценка начисляется на остаток после первого взноса, один раз за весь срок */
  function installment(inst, total, dec) {
    if (!inst || !inst.on || !(total > 0)) return null;
    const k = dec ? 100 : 1, downP = Math.max(0, Math.min(100, num(inst.down))), months = Math.max(1, Math.min(60, Math.round(num(inst.months)) || 12)), mark = Math.max(0, num(inst.mark));
    const down = Math.round(total * downP / 100 * k) / k, monthly = Math.ceil((total - down) * (1 + mark / 100) / months * k - 1e-6) / k;
    return { down, months, monthly, total: Math.round((down + monthly * months) * k) / k };
  }
  const offerOf = kp => { if (!kp) return null; const days = Math.round(num(kp.days)); const d = new Date(); d.setDate(d.getDate() + days); const o = { until: days > 0 ? d.toLocaleDateString('ru-RU') : '', warranty: String(kp.warranty || '').trim(), note: String(kp.note || '').trim() }; return o.until || o.warranty || o.note ? o : null; };

  /* уменьшаем логотип, чтобы он помещался в хранилище и синхронизацию */
  function shrinkLogo(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 360 / img.width, 160 / img.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        let d = c.toDataURL('image/png'); if (d.length > 90000) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); d = c.toDataURL('image/jpeg', .85); }
        d.length > 120000 ? rej(new Error('big')) : res(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
      img.src = url;
    });
  }

  /* окно с данными предложения. data() возвращает содержимое сборки, onSave(kp) сохраняет поля в сборку */
  function open(kp0, onSave, data) {
    const sv = readSeller(), def = sv.def || {}, kp = Object.assign({ client: '', days: def.days || '7', warranty: def.warranty || '', note: def.note || '' }, kp0 || {});
    let logo = sv.logo || '';
    const ov = el('div', 'pcov'), box = el('div', 'pcpick'); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    const head = el('div', 'pcph', `<b>📄 ${esc(tr('Коммерческое предложение'))}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.onclick = close; head.append(x);
    const body = el('div', 'pcbody'); box.append(head, body); ov.onclick = e => { if (e.target === ov) close(); };
    const field = (id, label, val, ph, max) => `<label class="field shf"><span>${esc(tr(label))}</span><input type="text" id="${id}" maxlength="${max}" value="${esc(val || '')}" placeholder="${esc(ph ? tr(ph) : '')}"></label>`;
    body.innerHTML = `<div class="kpgrid">${field('kpn', 'Ваша компания или имя', sv.n, '', 80)}${field('kpp', 'Телефон или @telegram', sv.ph, '', 60)}${field('kpa', 'Адрес', sv.addr, '', 120)}
      <label class="field shf"><span>${esc(tr('Логотип (необязательно)'))}</span><input type="file" id="kpl" accept="image/*"></label></div>
      <div class="kplogo" id="kpv"></div>
      <div class="kpgrid">${field('kpc', 'Заказчик', kp.client, '', 120)}${field('kpd', 'Цены действуют, дней', kp.days, '', 3)}${field('kpw', 'Гарантия', kp.warranty, 'Например: 12 месяцев', 80)}${field('kpm', 'Примечание', kp.note, 'Например: доставка и сборка бесплатно', 200)}</div>
      <p class="shnote">${esc(tr('Срок действия и гарантия попадут и на страницу по ссылке «Поделиться».'))}</p>
      <details class="kpphotos"><summary>📷 ${esc(tr('Фото товаров в предложении'))}</summary><div id="kpph"></div></details>
      <div id="kpst"></div>
      <div class="shbtns"><button type="button" class="pcbtn pr" id="kpgo">🖨 ${esc(tr('Создать PDF'))}</button><button type="button" class="pcbtn" id="kpsend">✈️ ${esc(tr('Отправить клиенту'))}</button><button type="button" class="pcbtn" id="kpsv">💾 ${esc(tr('Сохранить'))}</button></div>`;
    document.body.append(ov); document.body.classList.add('pcmodal');
    const q = s => body.querySelector(s);
    /* фото позиций сохраняются сразу: kp.photos = { id позиции: id фото } */
    const photos = Object.assign({}, kp.photos), items = (data().items || []).filter(it => it.id);
    if (!window.ItemPhoto || !items.length) q('.kpphotos').hidden = true;
    else items.forEach(it => {
      const line = el('div', 'kpphrow'); line.append(el('span', '', `<b>${esc(it.lb)}</b> ${esc(it.nm)}`));
      line.append(window.ItemPhoto.button(() => photos[it.id], id => { if (id) photos[it.id] = id; else delete photos[it.id]; kp.photos = Object.assign({}, photos); onSave(Object.assign({}, kp)); }));
      q('#kpph').append(line);
    });
    const drawLogo = () => { const v = q('#kpv'); v.innerHTML = ''; if (!logo) return; const i = el('img'); i.src = logo; i.alt = ''; const b = el('button', 'pclink', esc(tr('Убрать логотип'))); b.type = 'button'; b.onclick = () => { logo = ''; q('#kpl').value = ''; drawLogo(); }; v.append(i, b); };
    drawLogo();
    const im = window.DocFile.images();
    if (im.stamp || im.sign) q('#kpst').innerHTML = `<label class="bgchk"><input type="checkbox" id="kpstm" checked> <span>${esc(tr('Поставить печать и подпись'))}</span></label>`;
    else { const a = el('a', 'shnote', esc(tr('Добавить печать и подпись в профиле'))); a.href = '#/profile'; a.onclick = close; q('#kpst').append(a); }
    const pick = window.Journal.picker(c => { q('#kpc').value = c.n; }); if (pick) q('#kpst').before(pick);
    q('#kpl').onchange = e => { const f = e.target.files[0]; if (f) shrinkLogo(f).then(d => { logo = d; drawLogo(); }).catch(() => alert(tr('Не удалось прочитать картинку'))); };
    const store = () => {
      const seller = { n: q('#kpn').value.trim(), ph: q('#kpp').value.trim(), addr: q('#kpa').value.trim(), logo };
      writeSeller(seller);
      const full = readSeller();
      const k = { client: q('#kpc').value.trim(), days: q('#kpd').value.trim(), warranty: q('#kpw').value.trim(), note: q('#kpm').value.trim(), photos: Object.assign({}, photos) };
      onSave(k); return { seller: Object.assign(full, seller), kp: k };
    };
    q('#kpsv').onclick = () => { store(); close(); };
    const go = how => { const stamp = q('#kpstm') ? q('#kpstm').checked : false, s = store(); close(); print(s.seller, Object.assign({}, s.kp, { stamp }), data(), how); };
    q('#kpgo').onclick = () => go('print'); q('#kpsend').onclick = () => go('send');
  }

  /* d: { title, items: [{lb, nm, sp, q, p, sum}], money(v), cur, rate, sub, vat, vatSum, total, uzs (строка), inst, src, profit, sample } */
  function build(seller, kp, d, no) {
    const off = offerOf(kp) || {}, def = seller.def || {};
    const notes = [];
    const line = (l, v) => { if (v) notes.push([tr(l), v]); };
    if (d.inst) line('Рассрочка', `${tr('Первый взнос')} ${d.money(d.inst.down)}, ${d.inst.months} ${tr('мес.')} × ${d.money(d.inst.monthly)} = ${d.money(d.inst.total)}`);
    line('Цены действительны до', off.until); line('Гарантия', off.warranty); line('Доставка', def.delivery); line('Порядок оплаты', def.payment); line('Примечание', off.note);
    return {
      kind: 'kp', no, file: 'kp-' + no, title: tr('Коммерческое предложение') + (d.title ? ': ' + d.title : ''), head: 'req', stamp: kp.stamp !== false,
      meta: [[tr('Предложение №'), no], [tr('Дата'), new Date().toLocaleDateString('ru-RU')], ...(kp.client ? [[tr('Заказчик'), kp.client]] : [])],
      cols: [{ h: '№', w: 5 }, { h: tr('Комплектующее'), w: 19 }, { h: tr('Модель / название'), w: 38 }, { h: tr('Кол-во'), w: 9, r: 1 }, { h: tr('Цена'), w: 14, r: 1 }, { h: tr('Сумма'), w: 15, r: 1 }],
      rows: d.items.map((it, i) => [String(i + 1), it.lb || '', { t: it.nm || '', b: 1, d: it.sp || '', img: (kp.photos || {})[it.id] }, it.q ? A().fmt(it.q, 2) : '', it.p ? d.money(it.p) : '—', it.sum ? d.money(it.sum) : '—']),
      totals: [{ l: tr('Итого'), v: d.money(d.sub) }, ...(d.vat ? [{ l: tr('НДС') + ' 12%', v: d.money(d.vatSum) }] : []), { l: tr(d.vat ? 'Всего с НДС' : 'Всего'), v: d.money(d.total), big: 1 }],
      approx: d.uzs ? '≈ ' + d.uzs : '', notes, signs: [[{ l: tr('Подпись'), name: seller.dir || '', sign: 1 }, { l: tr('М.П.'), mp: 1 }]],
    };
  }
  /* how: 'print' или 'send' */
  function print(seller, kp, d, how) {
    const J = window.Journal, usd = d.cur === 'usd', k = usd ? d.rate : 1, pr = d.profit || {};
    const info = { client: kp.client, total: d.total, code: usd ? 'usd' : 'uzs', uzs: d.total * k, base: (pr.base || 0) * k, cost: (pr.cost || 0) * k, nocost: pr.nocost || 0, data: { items: d.items, cur: d.cur, rate: d.rate, vat: d.vat }, src: d.src || null };
    const m = build(seller, kp, d, d.sample ? '0' : J.numberFor('kp', info));
    if (!d.sample) J.record(m, info);
    if (how === 'send') window.DocFile.send(m, J.findClient(kp.client)); else window.DocFile.print(m);
  }

  window.PCOffer = { installment, offerOf, open, print, shrinkLogo, _readSeller: readSeller };
})();
