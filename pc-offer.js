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
    'Не удалось прочитать картинку': 'Rasmni o‘qib bo‘lmadi', 'Цены действительны до': 'Narxlar amal qilish muddati', 'Подпись': 'Imzo', 'М.П.': 'M.O‘.', 'Предложение №': 'Taklif №',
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
      <div class="shbtns"><button type="button" class="pcbtn pr" id="kpgo">🖨 ${esc(tr('Создать PDF'))}</button><button type="button" class="pcbtn" id="kpsv">💾 ${esc(tr('Сохранить'))}</button></div>`;
    document.body.append(ov); document.body.classList.add('pcmodal');
    const q = s => body.querySelector(s);
    const drawLogo = () => { const v = q('#kpv'); v.innerHTML = ''; if (!logo) return; const i = el('img'); i.src = logo; i.alt = ''; const b = el('button', 'pclink', esc(tr('Убрать логотип'))); b.type = 'button'; b.onclick = () => { logo = ''; q('#kpl').value = ''; drawLogo(); }; v.append(i, b); };
    drawLogo();
    q('#kpl').onchange = e => { const f = e.target.files[0]; if (f) shrinkLogo(f).then(d => { logo = d; drawLogo(); }).catch(() => alert(tr('Не удалось прочитать картинку'))); };
    const store = () => {
      const seller = { n: q('#kpn').value.trim(), ph: q('#kpp').value.trim(), addr: q('#kpa').value.trim(), logo };
      writeSeller(seller);
      const full = readSeller();
      const k = { client: q('#kpc').value.trim(), days: q('#kpd').value.trim(), warranty: q('#kpw').value.trim(), note: q('#kpm').value.trim() };
      onSave(k); return { seller: Object.assign(full, seller), kp: k };
    };
    q('#kpsv').onclick = () => { store(); close(); };
    q('#kpgo').onclick = () => { const s = store(); close(); print(s.seller, s.kp, data()); };
  }

  /* d: { title, items: [{lb, nm, sp, q, p, sum}], money(v), sub, vat, vatSum, total, uzs (строка), inst } */
  function print(seller, kp, d) {
    const old = document.getElementById('printSheet'); if (old) old.remove();
    const sh = el('div'); sh.id = 'printSheet';
    const now = new Date(), no = now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    const off = offerOf(kp) || {};
    const rows = d.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.lb)}</td><td><b>${esc(it.nm)}</b>${it.sp ? `<div class="d">${esc(it.sp)}</div>` : ''}</td><td class="r">${it.q ? esc(A().fmt(it.q, 2)) : ''}</td><td class="r">${it.p ? esc(d.money(it.p)) : '—'}</td><td class="r">${it.sum ? esc(d.money(it.sum)) : '—'}</td></tr>`).join('');
    const line = (l, v) => (v ? `<p><b>${esc(tr(l))}:</b> ${esc(v)}</p>` : '');
    const def = seller.def || {};
    sh.innerHTML = `${window.Profile.header(seller, true)}
      <h1>${esc(tr('Коммерческое предложение'))}${d.title ? ': ' + esc(d.title) : ''}</h1>
      <div class="meta"><span>${esc(tr('Предложение №'))} <b>${no}</b></span><span>${esc(tr('Дата'))}: <b>${now.toLocaleDateString('ru-RU')}</b></span>${kp.client ? `<span>${esc(tr('Заказчик'))}: <b>${esc(kp.client)}</b></span>` : ''}</div>
      <table><thead><tr><th>№</th><th>${esc(tr('Комплектующее'))}</th><th>${esc(tr('Модель / название'))}</th><th>${esc(tr('Кол-во'))}</th><th>${esc(tr('Цена'))}</th><th>${esc(tr('Сумма'))}</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="tot"><div>${esc(tr('Итого'))}: <b>${esc(d.money(d.sub))}</b></div>${d.vat ? `<div>${esc(tr('НДС'))} 12%: <b>${esc(d.money(d.vatSum))}</b></div>` : ''}<div class="g">${esc(tr(d.vat ? 'Всего с НДС' : 'Всего'))}: <b>${esc(d.money(d.total))}</b></div>${d.uzs ? `<div class="w">≈ ${esc(d.uzs)}</div>` : ''}</div>
      <div class="kpterms">${d.inst ? `<p><b>${esc(tr('Рассрочка'))}:</b> ${esc(tr('Первый взнос'))} ${esc(d.money(d.inst.down))}, ${d.inst.months} ${esc(tr('мес.'))} × ${esc(d.money(d.inst.monthly))} = ${esc(d.money(d.inst.total))}</p>` : ''}${line('Цены действительны до', off.until)}${line('Гарантия', off.warranty)}${line('Доставка', def.delivery)}${line('Порядок оплаты', def.payment)}${line('Примечание', off.note)}</div>
      <div class="kpsign"><span>${esc(tr('Подпись'))} ______________${seller.dir ? ' ' + esc(seller.dir) : ''}</span><span>${esc(tr('М.П.'))}</span></div>
      <div class="ft">${esc(tr('Составлено в приложении «Калькулятор»'))} · <a href="https://toppro.uz">toppro.uz</a></div>`;
    document.body.append(sh);
    const prev = document.title; document.title = 'kp-' + no;
    document.body.classList.add('print-est');
    const done = () => { document.body.classList.remove('print-est'); document.title = prev; sh.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    const img = sh.querySelector('img'), ready = img && img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    ready.then(() => setTimeout(() => window.print(), 300));
  }

  window.PCOffer = { installment, offerOf, open, print, shrinkLogo, _readSeller: readSeller };
})();
