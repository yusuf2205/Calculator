/* «Мои ссылки и заявки»: страница для вошедшего пользователя. */
(function () {
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const dt = t => (t ? new Date(t).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const money = (v, cur) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(v || 0)} ${cur || ''}`;

  Object.assign(window.UZ || (window.UZ = {}), {
    'Мои ссылки и заявки': 'Havolalarim va arizalar', 'Кто открыл ваши ссылки и кто оставил заявку': 'Havolalaringizni kim ochdi va kim ariza qoldirdi', 'Войдите через Telegram, чтобы видеть свои ссылки и заявки.': 'Havola va arizalaringizni ko‘rish uchun Telegram orqali kiring.', 'Войти': 'Kirish',
    'Заявки': 'Arizalar', 'Ссылки': 'Havolalar', 'Заявок пока нет': 'Hozircha ariza yo‘q', 'Ссылок пока нет. Они появятся после «Поделиться» в конфигураторе или смете, пока вы вошли в аккаунт.': 'Hozircha havola yo‘q. Akkauntga kirgan holda konfigurator yoki smetada «Ulashish» dan keyin paydo bo‘ladi.',
    'новая': 'yangi', 'Обработана': 'Bajarildi', 'Вернуть': 'Qaytarish', 'Удалить': 'O‘chirish', 'Удалить заявку?': 'Ariza o‘chirilsinmi?', 'Удалить ссылку? Страница перестанет открываться.': 'Havola o‘chirilsinmi? Sahifa ochilmay qoladi.',
    'Просмотров': 'Ko‘rishlar', 'ещё не открывали': 'hali ochilmagan', 'последний': 'oxirgisi', 'Копировать': 'Nusxalash', 'Скопировано': 'Nusxalandi', 'Смета': 'Smeta', 'Сборка ПК': 'PK yig‘ma', 'ссылка удалена': 'havola o‘chirilgan', 'Нет связи с сервером': 'Server bilan aloqa yo‘q', 'Обновить': 'Yangilash',
    'Клиент согласен': 'Mijoz rozi', 'Клиент задал вопрос': 'Mijoz savol berdi', 'Клиенту не подходит': 'Mijozga to‘g‘ri kelmadi', 'ответа пока нет': 'hozircha javob yo‘q',
  });

  async function api(body) {
    const r = await fetch('/api/my', body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status }); return j;
  }

  function open(view) {
    document.title = tr('Мои ссылки и заявки') + ' — ' + tr('Калькулятор'); view.innerHTML = '';
    const back = el('a', 'back', tr('← Все категории')); back.href = '#/';
    const head = el('div', 'head'); head.innerHTML = `<span class="ico big" style="--c:#6366f1">📂</span><div><h1>${esc(tr('Мои ссылки и заявки'))}</h1><p class="sub">${esc(tr('Кто открыл ваши ссылки и кто оставил заявку'))}</p></div>`;
    const box = el('div', 'mybox'); view.append(back, head, box);
    load(box);
  }

  async function load(box) {
    box.innerHTML = '<div class="shload"><span class="shspin"></span></div>';
    let d;
    try { d = await api(); } catch (e) {
      box.innerHTML = '';
      if (e.status === 401) { box.append(el('p', 'hint', esc(tr('Войдите через Telegram, чтобы видеть свои ссылки и заявки.')))); const a = el('a', 'estbtn pr', esc(tr('Войти'))); a.href = '#/account'; a.style.textDecoration = 'none'; box.append(a); } else box.append(el('p', 'err', esc(tr('Нет связи с сервером'))));
      return;
    }
    if (!box.isConnected) return;
    box.innerHTML = '';
    const act = async (body, ask) => { if (ask && !confirm(tr(ask))) return; try { await api(body); } catch { alert(tr('Нет связи с сервером')); } load(box); };
    const btn = (label, cls, fn) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), esc(label)); b.type = 'button'; b.onclick = () => fn(b); return b; };

    box.append(el('h2', 'cat plain', esc(tr('Заявки')) + (d.leads.length ? ` <em>${d.leads.filter(l => !l.done).length}</em>` : '')));
    if (!d.leads.length) box.append(el('p', 'hint', esc(tr('Заявок пока нет'))));
    d.leads.forEach(l => {
      const phone = String(l.phone), href = /^@\w{4,}$/.test(phone) ? 'https://t.me/' + phone.slice(1) : 'tel:' + phone.replace(/[^\d+]/g, '');
      const c = el('div', 'panel mycard' + (l.done ? ' done' : ''), `<span class="ico" style="--c:#10b981" aria-hidden="true">🛒</span><div><b>${esc(l.name)}</b> ${l.done ? '' : `<span class="tag-ok">${esc(tr('новая'))}</span>`}<br><a href="${esc(href)}" target="_blank" rel="noopener">${esc(phone)}</a>${l.msg ? `<p>${esc(l.msg)}</p>` : ''}<small>${esc(dt(l.created))} · <a href="/s/${esc(l.share)}" target="_blank" rel="noopener">${esc(l.title || '/s/' + l.share)}</a></small></div>`);
      const row = el('div', 'myrow'); row.append(btn(tr(l.done ? 'Вернуть' : 'Обработана'), l.done ? '' : 'pr', () => act({ a: 'lead_done', id: l.id, done: !l.done })), btn(tr('Удалить'), '', () => act({ a: 'lead_delete', id: l.id }, 'Удалить заявку?'))); c.append(row); box.append(c);
    });

    box.append(el('h2', 'cat plain', esc(tr('Ссылки'))));
    if (!d.shares.length) box.append(el('p', 'hint', esc(tr('Ссылок пока нет. Они появятся после «Поделиться» в конфигураторе или смете, пока вы вошли в аккаунт.'))));
    d.shares.forEach(s => {
      const url = location.origin + '/s/' + s.id;
      const r = s.reply, state = r ? { yes: ['✅', 'Клиент согласен', 'ok'], ask: ['❓', 'Клиент задал вопрос', 'ask'], no: ['✖', 'Клиенту не подходит', 'no'] }[r.answer] : null;
      const answer = state ? `<p class="myreply ${state[2]}">${state[0]} <b>${esc(tr(state[1]))}</b>${r.name ? ' · ' + esc(r.name) : ''}${r.msg ? ': ' + esc(r.msg) : ''}<br><small>${esc(dt(r.created))}</small></p>` : (s.views ? `<p class="myreply">⏳ ${esc(tr('ответа пока нет'))}</p>` : '');
      const c = el('div', 'panel mycard', `<span class="ico" style="--c:#6366f1" aria-hidden="true">${s.kind === 'est' ? '🧾' : '🖥️'}</span><div><b><a href="/s/${esc(s.id)}" target="_blank" rel="noopener">${esc(s.title || tr(s.kind === 'est' ? 'Смета' : 'Сборка ПК'))}</a></b><br>${esc(money(s.total, s.cur))}<br><small>${esc(dt(s.created))} · 👁 ${s.views ? `${esc(tr('Просмотров'))}: <b>${s.views}</b>, ${esc(tr('последний'))} ${esc(dt(s.seen))}` : esc(tr('ещё не открывали'))}</small>${answer}</div>`);
      const row = el('div', 'myrow'); row.append(btn(tr('Копировать'), '', async b => { try { await navigator.clipboard.writeText(url); b.textContent = '✅ ' + tr('Скопировано'); } catch { prompt('', url); } }), btn(tr('Удалить'), '', () => act({ a: 'share_delete', id: s.id }, 'Удалить ссылку? Страница перестанет открываться.'))); c.append(row); box.append(c);
    });
    box.append(btn('⟳ ' + tr('Обновить'), '', () => load(box)));
  }

  window.My = { open };
})();
