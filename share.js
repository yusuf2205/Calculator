/* Окно «Поделиться»: подпись (необязательно) → публичная ссылка на красивую HTML-страницу, QR-код, кнопки отправки. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => (A() ? A().tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const SKEY = 'seller:v1';

  Object.assign(window.UZ || (window.UZ = {}), {
    'Поделиться сборкой': 'Yig‘mani ulashish', 'Поделиться сметой': 'Smetani ulashish', 'Создаём ссылку…': 'Havola yaratilmoqda…', 'Наведите камеру телефона на QR-код': 'Telefon kamerasini QR-kodga qarating',
    'или отправьте ссылку': 'yoki havolani yuboring', 'Копировать': 'Nusxalash', 'Скопировано': 'Nusxalandi', 'Открыть страницу': 'Sahifani ochish', 'Отправить…': 'Yuborish…',
    'Ссылку увидит каждый, у кого она есть. Не указывайте личные данные.': 'Havolani u bor har kim ko‘ra oladi. Shaxsiy ma’lumot kiritmang.',
    'Нет интернета: ссылку создать нельзя. Скачайте Excel или PDF — они работают офлайн.': 'Internet yo‘q: havola yaratib bo‘lmaydi. Excel yoki PDF yuklab oling — ular oflayn ishlaydi.',
    'Не удалось создать ссылку. Попробуйте позже.': 'Havola yaratib bo‘lmadi. Keyinroq urinib ko‘ring.', 'Слишком много ссылок за час. Попробуйте позже.': 'Bir soatda juda ko‘p havola. Keyinroq urinib ko‘ring.',
    'Закрыть': 'Yopish', 'Подпись на странице (необязательно)': 'Sahifadagi imzo (ixtiyoriy)', 'Ваше имя или компания': 'Ismingiz yoki kompaniyangiz', 'Телефон или @telegram': 'Telefon yoki @telegram',
    'Они покажутся внизу страницы как «Подготовил(а)». Страница всегда подписана приложением «Калькулятор».': 'Ular sahifa pastida «Tayyorladi» sifatida ko‘rinadi. Sahifa har doim «Kalkulyator» ilovasi bilan imzolanadi.',
    'Создать ссылку и QR-код': 'Havola va QR-kod yaratish',
  });

  const readSeller = () => { try { const d = JSON.parse(localStorage.getItem(SKEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const writeSeller = d => { try { localStorage.setItem(SKEY, JSON.stringify(Object.assign(readSeller(), d))); } catch { /* ignore */ } };

  function open(payload, title, kind) {
    const ov = el('div', 'pcov'), box = el('div', 'pcpick shbox'); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey); ov.addEventListener('click', e => { if (e.target === ov) close(); });
    document.body.append(ov); document.body.classList.add('pcmodal');
    const head = el('div', 'pcph', `<b>🔗 ${esc(tr(kind === 'est' ? 'Поделиться сметой' : 'Поделиться сборкой'))}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.title = tr('Закрыть'); x.onclick = close; head.append(x);
    const body = el('div', 'shbody'); box.append(head, body);
    const fail = msg => { body.innerHTML = `<div class="pcmsg err"><span>✖</span><span>${esc(tr(msg))}</span></div>`; };
    if (navigator.onLine === false) { fail('Нет интернета: ссылку создать нельзя. Скачайте Excel или PDF — они работают офлайн.'); return; }

    const sv = readSeller();
    body.innerHTML = `<p class="shcap"><b>${esc(tr('Подпись на странице (необязательно)'))}</b></p>
      <label class="field shf"><span>${esc(tr('Ваше имя или компания'))}</span><input type="text" id="shn" maxlength="80" value="${esc(sv.n || '')}"></label>
      <label class="field shf"><span>${esc(tr('Телефон или @telegram'))}</span><input type="text" id="shp" maxlength="60" value="${esc(sv.ph || '')}"></label>
      <p class="shnote">${esc(tr('Они покажутся внизу страницы как «Подготовил(а)». Страница всегда подписана приложением «Калькулятор».'))}</p>
      <button type="button" class="pcbtn pr shgo" id="shgo">🔗 ${esc(tr('Создать ссылку и QR-код'))}</button>
      <p class="shnote">🔒 ${esc(tr('Ссылку увидит каждый, у кого она есть. Не указывайте личные данные.'))}</p>`;
    body.querySelector('#shgo').onclick = () => {
      const n = body.querySelector('#shn').value.trim(), ph = body.querySelector('#shp').value.trim(); writeSeller({ n, ph });
      body.innerHTML = `<div class="shload"><span class="shspin"></span>${esc(tr('Создаём ссылку…'))}</div>`;
      const data = Object.assign({}, payload, { seller: n || ph ? { n, ph } : null, kind: kind === 'est' ? 'est' : 'pc' });
      fetch('/api/share', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify(data) })
        .then(r => r.json().then(j => ({ ok: r.ok, status: r.status, j })))
        .then(({ ok, status, j }) => {
          if (!ok || !j.url) { fail(status === 429 ? 'Слишком много ссылок за час. Попробуйте позже.' : 'Не удалось создать ссылку. Попробуйте позже.'); return; }
          if (A() && A().hit) A().hit('share');
          const url = j.url, text = title || tr('Конфигуратор ПК');
          let qr = ''; try { qr = window.QR.svg(url, { size: 240, margin: 2 }); } catch { qr = ''; }
          body.innerHTML = `${qr ? `<div class="shqr">${qr}</div><p class="shcap">${esc(tr('Наведите камеру телефона на QR-код'))}</p>` : ''}
            <p class="shcap">${esc(tr('или отправьте ссылку'))}</p>
            <div class="shlink"><input type="text" readonly value="${esc(url)}"><button type="button" class="pcbtn pr" id="shcp">📋 ${esc(tr('Копировать'))}</button></div>
            <div class="shbtns"><a class="pcbtn" target="_blank" rel="noopener" href="${esc(url)}">👁 ${esc(tr('Открыть страницу'))}</a>
            <a class="pcbtn" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}">✈️ Telegram</a>
            <a class="pcbtn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}">💬 WhatsApp</a>
            ${navigator.share ? `<button type="button" class="pcbtn" id="shnat">↗ ${esc(tr('Отправить…'))}</button>` : ''}</div>`;
          if (window.Sync && window.Sync.user && window.Sync.user()) { const my = el('a', 'pcbtn', '📂 ' + esc(tr('Мои ссылки и заявки'))); my.href = '#/my'; my.onclick = close; body.querySelector('.shbtns').append(my); }
          const inp = body.querySelector('input'); inp.onfocus = () => inp.select();
          body.querySelector('#shcp').onclick = async e => { try { await navigator.clipboard.writeText(url); } catch { inp.select(); document.execCommand('copy'); } e.target.textContent = '✅ ' + tr('Скопировано'); };
          const nat = body.querySelector('#shnat'); if (nat) nat.onclick = () => navigator.share({ title: text, url }).catch(() => {});
        })
        .catch(() => fail('Не удалось создать ссылку. Попробуйте позже.'));
    };
  }
  window.Share = { open };
})();
